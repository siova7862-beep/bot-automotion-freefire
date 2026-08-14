import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { clientIp, clientCountry, logSecurity, rateLimit, clearLimit, safe, looksAutomated } from "./security.server";
import { getRequestHeader } from "@tanstack/react-start/server";

/** Cliente público do servidor (respeita RLS, usado só para autenticar). */
function publicClient() {
  const url = process.env["SUPABASE_URL"]!;
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"]!;
  return createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => {
        const h = new Headers(init?.headers);
        if (key.startsWith("sb_") && h.get("Authorization") === `Bearer ${key}`) h.delete("Authorization");
        h.set("apikey", key);
        return fetch(input, { ...init, headers: h });
      },
    },
  });
}

const DISPOSABLE = [
  "mailinator.com","tempmail.com","10minutemail.com","guerrillamail.com","yopmail.com","trashmail.com",
  "sharklasers.com","getnada.com","dispostable.com","fakeinbox.com","maildrop.cc","temp-mail.org",
  "moakt.com","emailondeck.com","mohmal.com","throwawaymail.com","tempr.email","spam4.me",
];

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function assertStrongPassword(password: string): void {
  if (password.length < 8) safe("A senha precisa ter pelo menos 8 caracteres.");
  if (password.length > 128) safe("Senha muito longa.");
  if (!/[a-zA-Z]/.test(password) || !/[0-9]/.test(password))
    safe("A senha precisa ter letras e números.");
}

function assertRealEmail(email: string): void {
  const domain = email.split("@")[1] ?? "";
  if (!domain.includes(".")) safe("E-mail inválido.");
  if (DISPOSABLE.some((d) => domain === d || domain.endsWith(`.${d}`)))
    safe("E-mails temporários não são aceitos. Use um e-mail real.");
}

async function guardRequest(kind: string, email: string): Promise<string> {
  const ip = clientIp();
  const ua = getRequestHeader("user-agent") ?? "";
  if (looksAutomated(ua)) {
    await logSecurity(`${kind}_bot_ua`, { ip, email, detail: { ua: ua.slice(0, 200) } });
    safe("Requisição bloqueada pela proteção anti-robô.");
  }
  const burst = await rateLimit(`auth:ip:${ip}`, 20, 300, 900);
  if (!burst.allowed) {
    await logSecurity("auth_ip_flood", { ip, email });
    safe(`Muitas tentativas deste IP. Tente de novo em ${Math.ceil(burst.retryAfter / 60)} min.`);
  }
  return ip;
}

export type AuthOk = {
  ok: true;
  session: { access_token: string; refresh_token: string } | null;
  needsConfirmation: boolean;
  message: string;
};

/** Cadastro protegido: limite por IP e por e-mail. */
export async function secureSignUp(input: {
  email: string;
  password: string;
  username?: string | undefined;
}): Promise<AuthOk> {
  const email = normalizeEmail(input.email);
  const ip = await guardRequest("signup", email);

  assertRealEmail(email);
  assertStrongPassword(input.password);

  const perIpDay = await rateLimit(`signup:ip:${ip}`, 3, 86_400, 86_400);
  if (!perIpDay.allowed) {
    await logSecurity("signup_ip_limit", { ip, email });
    safe("Limite de contas criadas por este IP atingido. Tente novamente amanhã.");
  }
  const perEmail = await rateLimit(`signup:email:${email}`, 3, 3_600, 3_600);
  if (!perEmail.allowed) safe("Muitas tentativas para este e-mail. Aguarde alguns minutos.");

  const supabase = publicClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password: input.password,
    options: {
      data: { username: (input.username ?? email.split("@")[0] ?? "jogador").slice(0, 24) },
    },
  });

  if (error) {
    await logSecurity("signup_error", { ip, email, detail: { message: error.message } });
    safe(
      /already/i.test(error.message)
        ? "Este e-mail já tem conta. Faça login."
        : "Não foi possível criar a conta agora.",
    );
  }

  if (data.user?.id) {
    await supabaseAdmin
      .from("credits")
      .update({ signup_ip: ip })
      .eq("user_id", data.user.id);
    await logSecurity("signup_ok", {
      ip,
      email,
      userId: data.user.id,
      detail: { country: clientCountry() },
    });
  }

  const session = data.session
    ? { access_token: data.session.access_token, refresh_token: data.session.refresh_token }
    : null;

  return {
    ok: true,
    session,
    needsConfirmation: !session,
    message: session ? "Conta criada!" : "Conta criada! Confirme o e-mail que enviamos para entrar.",
  };
}

/** Login protegido: trava progressiva por IP+e-mail. */
export async function secureSignIn(input: {
  email: string;
  password: string;
}): Promise<AuthOk> {
  const email = normalizeEmail(input.email);
  const ip = await guardRequest("login", email);

  const bucket = `login:${ip}:${email}`;
  const attempt = await rateLimit(bucket, 5, 900, 900);
  if (!attempt.allowed) {
    await logSecurity("login_locked", { ip, email });
    safe(`Muitas tentativas erradas. Tente de novo em ${Math.ceil(attempt.retryAfter / 60)} min.`);
  }

  const supabase = publicClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password: input.password });

  if (error || !data.session) {
    await logSecurity("login_failed", { ip, email });
    safe("E-mail ou senha incorretos.");
  }

  const { data: ban } = await supabaseAdmin
    .from("bans")
    .select("reason")
    .eq("user_id", data.user!.id)
    .maybeSingle();
  if (ban) {
    await supabase.auth.signOut();
    await logSecurity("login_banned", { ip, email, userId: data.user!.id });
    safe(`Conta banida: ${ban.reason}`);
  }

  await clearLimit(bucket);
  await logSecurity("login_ok", { ip, email, userId: data.user!.id });

  return {
    ok: true,
    session: { access_token: data.session.access_token, refresh_token: data.session.refresh_token },
    needsConfirmation: false,
    message: "Bem-vindo de volta!",
  };
}

/** Envia o e-mail de recuperação de senha (com limite por e-mail). */
export async function secureResetPassword(input: {
  email: string;
  redirectTo: string;
}): Promise<{ ok: true; message: string }> {
  const email = normalizeEmail(input.email);
  const ip = await guardRequest("reset", email);
  const limit = await rateLimit(`reset:${email}`, 3, 3_600, 3_600);
  if (!limit.allowed) safe("Muitos pedidos de recuperação. Tente mais tarde.");
  const supabase = publicClient();
  await supabase.auth.resetPasswordForEmail(email, { redirectTo: input.redirectTo });
  await logSecurity("reset_requested", { ip, email });
  return { ok: true, message: "Se o e-mail existir, enviamos o link de recuperação." };
}
