/**
 * Motor TCP: cria N contas reais, faz o login completo (MajorLogin + GetLoginData),
 * guarda o servidor de jogo e o de chat de cada conta e mantém a lista de contas
 * online. Depois disso o console executa comandos reais com essas mesmas contas.
 *
 * Cada serviço tem o seu lugar: este motor grava SÓ em tcp_jobs / tcp_accounts /
 * tcp_commands — não mistura com visitas, amizade ou guilda.
 */
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { takeOutbound, reportOutbound } from "./ff-proxy.server";
import { ctxFor, loadSettings, type AppSettings } from "./ff-runner.server";
import {
  authStartupPacket,
  bootTcpAccount,
  clanMainPageInfo,
  parseClan,
  parsePlayer,
  personalShow,
  requestAddingFriend,
  requestJoinClan,
  tcpHandshake,
  type FFSession,
} from "./ff-core.server";

export type TcpCommand = "visit" | "friend" | "guild" | "info" | "ping";

export const TCP_COMMANDS: Array<{ id: TcpCommand; label: string; needs: "uid" | "clan" | "none"; help: string }> = [
  { id: "visit", label: "/visita", needs: "uid", help: "Todas as contas abrem o perfil do UID (conta visita)." },
  { id: "friend", label: "/amizade", needs: "uid", help: "Todas as contas mandam pedido de amizade para o UID." },
  { id: "guild", label: "/guilda", needs: "clan", help: "Todas as contas pedem para entrar na guilda informada." },
  { id: "info", label: "/info", needs: "uid", help: "Mostra nome, nível, likes e região do UID." },
  { id: "ping", label: "/ping", needs: "none", help: "Reconecta o socket TCP e confere quem continua online." },
];

const nowIso = () => new Date().toISOString();

/* ------------------------------------------------------------------ */
/* Criação do job                                                      */
/* ------------------------------------------------------------------ */

export async function createTcpJob(args: {
  userId: string;
  accounts: number;
  region: string;
  threads: number;
  fixedUid: string;
}) {
  const settings = await loadSettings();
  const { data: ban } = await supabaseAdmin.from("bans").select("reason").eq("user_id", args.userId).maybeSingle();
  if (ban) return { ok: false as const, error: `Conta banida: ${ban.reason}`, jobId: null };
  if (settings.maintenanceEnabled) return { ok: false as const, error: "Sistema em manutenção", jobId: null };

  const max = settings.maxAccountsPerJob;
  const accounts = Math.min(Math.max(1, args.accounts), max);
  const threads = Math.min(settings.maxThreads, Math.max(1, args.threads), accounts);
  const needed = Math.ceil(accounts / Math.max(1, settings.accountsPerCredit));

  const { data: running } = await supabaseAdmin
    .from("tcp_jobs")
    .select("id")
    .eq("user_id", args.userId)
    .in("status", ["queued", "running"])
    .limit(1);
  if (running && running.length) {
    return { ok: false as const, error: "Você já tem contas TCP ligando. Pare antes de iniciar outro.", jobId: null };
  }

  const { data: wallet } = await supabaseAdmin
    .from("credits")
    .select("free_credits, paid_credits")
    .eq("user_id", args.userId)
    .maybeSingle();
  const free = wallet?.free_credits ?? 0;
  const paid = wallet?.paid_credits ?? 0;
  if (free + paid < needed) {
    return { ok: false as const, error: `Créditos insuficientes (precisa de ${needed}).`, jobId: null };
  }
  const paidSpend = Math.min(paid, needed);
  await supabaseAdmin
    .from("credits")
    .update({
      paid_credits: paid - paidSpend,
      free_credits: Math.max(0, free - (needed - paidSpend)),
      updated_at: nowIso(),
    })
    .eq("user_id", args.userId);

  const { data: job, error } = await supabaseAdmin
    .from("tcp_jobs")
    .insert({
      user_id: args.userId,
      requested: accounts,
      region: args.region || settings.defaultRegion,
      threads,
      fixed_uid: args.fixedUid,
      credits_spent: needed,
      status: "queued",
    })
    .select("id")
    .single();
  if (error || !job) return { ok: false as const, error: "Não foi possível criar o job TCP", jobId: null };
  return { ok: true as const, error: null, jobId: job.id as string, credits: needed, accounts, threads };
}

/* ------------------------------------------------------------------ */
/* Tick: liga as contas                                                */
/* ------------------------------------------------------------------ */

async function bootOne(job: { id: string; user_id: string; region: string }, slot: number, settings: AppSettings) {
  const out = await takeOutbound(job.region);
  const ctx = ctxFor(job.region, settings, out);
  const { data: row } = await supabaseAdmin
    .from("tcp_accounts")
    .insert({ job_id: job.id, user_id: job.user_id, slot, region: job.region, status: "starting" })
    .select("id")
    .single();
  const accountId = row?.id as string | undefined;
  try {
    const boot = await bootTcpAccount(ctx);
    void reportOutbound(out, true);
    if (accountId) {
      await supabaseAdmin
        .from("tcp_accounts")
        .update({
          uid: boot.servers.accountUid,
          nickname: boot.servers.accountName,
          region: boot.servers.region || job.region,
          status: boot.tcp.ok ? "online" : "auth",
          game_server: boot.servers.gameServer,
          chat_server: boot.servers.chatServer,
          clan_id: boot.servers.clanId,
          tcp_ok: boot.tcp.ok,
          last_error: boot.tcp.ok ? null : boot.tcp.error,
          last_seen: nowIso(),
          updated_at: nowIso(),
        })
        .eq("id", accountId);
      await supabaseAdmin.from("tcp_secrets").insert({
        account_id: accountId,
        jwt: boot.session.jwt,
        access_token: boot.session.accessToken,
        open_id: boot.session.openId,
        server_url: boot.session.serverUrl,
        key_hex: boot.key.toString("hex"),
        iv_hex: boot.iv.toString("hex"),
        ts: boot.ts,
      });
    }
    return { ok: true as const, error: "" };
  } catch (e) {
    void reportOutbound(out, false);
    const msg = e instanceof Error ? e.message : String(e);
    if (accountId) {
      await supabaseAdmin
        .from("tcp_accounts")
        .update({ status: "erro", last_error: msg, updated_at: nowIso() })
        .eq("id", accountId);
    }
    return { ok: false as const, error: msg };
  }
}

/** Liga um lote de contas; o worker se reagenda até completar o pedido. */
export async function tickTcpJob(jobId: string): Promise<{ more: boolean }> {
  const started = Date.now();
  const settings = await loadSettings();
  const { data: job } = await supabaseAdmin.from("tcp_jobs").select("*").eq("id", jobId).maybeSingle();
  if (!job || ["done", "canceled", "failed"].includes(job.status)) return { more: false };

  const threads = Math.min(settings.maxThreads, Math.max(1, job.threads ?? 1));
  await supabaseAdmin
    .from("tcp_jobs")
    .update({
      status: "running",
      started_at: job.started_at ?? nowIso(),
      last_tick_at: nowIso(),
      updated_at: nowIso(),
    })
    .eq("id", jobId);

  let online = job.online;
  let failed = job.failed;
  let lastError: string | null = job.last_error;

  while (online + failed < job.requested && Date.now() - started < 20_000) {
    const { data: fresh } = await supabaseAdmin.from("tcp_jobs").select("status").eq("id", jobId).maybeSingle();
    if (fresh?.status === "canceled") break;

    const left = job.requested - online - failed;
    const batch = Math.min(threads, left);
    const results = await Promise.all(
      Array.from({ length: batch }, (_, i) => bootOne(job, online + failed + i + 1, settings)),
    );
    for (const r of results) {
      if (r.ok) online++;
      else {
        failed++;
        lastError = r.error;
      }
    }
    await supabaseAdmin
      .from("tcp_jobs")
      .update({ online, failed, last_error: lastError, last_tick_at: nowIso(), updated_at: nowIso() })
      .eq("id", jobId);
  }

  const { data: state } = await supabaseAdmin.from("tcp_jobs").select("status").eq("id", jobId).maybeSingle();
  const canceled = state?.status === "canceled";
  const finished = canceled || online + failed >= job.requested;
  if (finished) {
    await supabaseAdmin
      .from("tcp_jobs")
      .update({
        status: canceled ? "canceled" : online > 0 ? "done" : "failed",
        online,
        failed,
        last_error: lastError,
        finished_at: nowIso(),
        updated_at: nowIso(),
      })
      .eq("id", jobId);
  }
  return { more: !finished };
}

/* ------------------------------------------------------------------ */
/* Leitura                                                             */
/* ------------------------------------------------------------------ */

export async function getTcpJob(jobId: string, userId: string) {
  const { data } = await supabaseAdmin
    .from("tcp_jobs")
    .select("*")
    .eq("id", jobId)
    .eq("user_id", userId)
    .maybeSingle();
  if (!data) return null;
  const { data: accounts } = await supabaseAdmin
    .from("tcp_accounts")
    .select("id, slot, uid, nickname, region, status, game_server, chat_server, clan_id, tcp_ok, last_error, last_seen")
    .eq("job_id", jobId)
    .order("slot", { ascending: true });
  return {
    id: data.id,
    status: data.status,
    requested: data.requested,
    online: data.online,
    failed: data.failed,
    region: data.region,
    threads: data.threads,
    fixedUid: data.fixed_uid,
    creditsSpent: data.credits_spent,
    lastError: data.last_error,
    createdAt: data.created_at,
    finishedAt: data.finished_at,
    accounts: accounts ?? [],
  };
}

export async function activeTcpJob(userId: string) {
  const { data } = await supabaseAdmin
    .from("tcp_jobs")
    .select("id")
    .eq("user_id", userId)
    .in("status", ["queued", "running", "done"])
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data?.id ?? null;
}

export async function listTcpJobs(userId: string) {
  const { data } = await supabaseAdmin
    .from("tcp_jobs")
    .select("id, status, requested, online, failed, region, threads, fixed_uid, credits_spent, created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(20);
  return data ?? [];
}

export async function stopTcpJob(jobId: string, userId: string) {
  await supabaseAdmin
    .from("tcp_jobs")
    .update({ status: "canceled", finished_at: nowIso(), updated_at: nowIso() })
    .eq("id", jobId)
    .eq("user_id", userId);
  await supabaseAdmin
    .from("tcp_accounts")
    .update({ status: "offline", tcp_ok: false, updated_at: nowIso() })
    .eq("job_id", jobId);
  return { ok: true as const };
}

export async function isTcpStalled(jobId: string, seconds = 15) {
  const { data } = await supabaseAdmin
    .from("tcp_jobs")
    .select("status, last_tick_at, updated_at")
    .eq("id", jobId)
    .maybeSingle();
  if (!data) return false;
  if (data.status !== "running" && data.status !== "queued") return false;
  const last = new Date(data.last_tick_at ?? data.updated_at ?? 0).getTime();
  return Date.now() - last > seconds * 1000;
}

export async function stalledTcpJobs() {
  const cutoff = new Date(Date.now() - 45_000).toISOString();
  const { data } = await supabaseAdmin
    .from("tcp_jobs")
    .select("id")
    .in("status", ["queued", "running"])
    .lt("updated_at", cutoff)
    .limit(10);
  return (data ?? []).map((d) => d.id as string);
}

/* ------------------------------------------------------------------ */
/* Console de comandos                                                 */
/* ------------------------------------------------------------------ */

type Loaded = { accountId: string; uid: string; nickname: string; session: FFSession; gameServer: string; keyHex: string; ivHex: string; ts: number };

async function loadSessions(jobId: string, limit: number): Promise<Loaded[]> {
  const { data: accounts } = await supabaseAdmin
    .from("tcp_accounts")
    .select("id, uid, nickname, region, game_server")
    .eq("job_id", jobId)
    .in("status", ["online", "auth"])
    .order("slot", { ascending: true })
    .limit(limit);
  if (!accounts?.length) return [];
  const { data: secrets } = await supabaseAdmin
    .from("tcp_secrets")
    .select("account_id, jwt, access_token, open_id, server_url, key_hex, iv_hex, ts")
    .in(
      "account_id",
      accounts.map((a) => a.id as string),
    );
  const map = new Map((secrets ?? []).map((s) => [s.account_id as string, s]));
  const out: Loaded[] = [];
  for (const a of accounts) {
    const s = map.get(a.id as string);
    if (!s) continue;
    out.push({
      accountId: a.id as string,
      uid: a.uid as string,
      nickname: a.nickname as string,
      gameServer: a.game_server as string,
      keyHex: s.key_hex as string,
      ivHex: s.iv_hex as string,
      ts: Number(s.ts ?? 0),
      session: {
        uid: Number(a.uid) || 0,
        password: "",
        openId: s.open_id as string,
        accessToken: s.access_token as string,
        jwt: s.jwt as string,
        accountId: Number(a.uid) || 0,
        region: (a.region as string) || "BR",
        serverUrl: s.server_url as string,
      },
    });
  }
  return out;
}

export async function runTcpCommand(args: {
  userId: string;
  jobId: string;
  command: TcpCommand;
  targetUid: string;
  accountsToUse?: number;
}) {
  const { data: job } = await supabaseAdmin
    .from("tcp_jobs")
    .select("id, region, fixed_uid")
    .eq("id", args.jobId)
    .eq("user_id", args.userId)
    .maybeSingle();
  if (!job) return { ok: false as const, error: "Job não encontrado", okCount: 0, failCount: 0, result: "" };

  const settings = await loadSettings();
  const sessions = await loadSessions(args.jobId, Math.min(args.accountsToUse ?? 50, settings.maxThreads));
  if (!sessions.length) {
    return { ok: false as const, error: "Nenhuma conta online neste job", okCount: 0, failCount: 0, result: "" };
  }

  const target = (args.targetUid || job.fixed_uid || "").trim();
  const out = await takeOutbound(job.region);
  const ctx = ctxFor(job.region, settings, out);

  const results = await Promise.all(
    sessions.map(async (acc) => {
      try {
        if (args.command === "visit" || args.command === "info") {
          const r = await personalShow(target, acc.session, ctx);
          if (!r.ok || !r.data) return { ok: false, text: r.error ?? "falhou" };
          const p = parsePlayer(r.data);
          return {
            ok: true,
            text: args.command === "info" ? `${p.nickname} • nível ${p.level} • ${p.likes} likes • ${p.region}` : "visita ok",
          };
        }
        if (args.command === "friend") {
          const r = await requestAddingFriend(target, acc.session, ctx);
          return { ok: r.ok, text: r.ok ? "pedido enviado" : (r.error ?? "falhou") };
        }
        if (args.command === "guild") {
          const info = await clanMainPageInfo(target, acc.session, ctx);
          const r = await requestJoinClan(target, acc.session, ctx);
          const clan = info.ok && info.data ? parseClan(info.data, target) : null;
          return { ok: r.ok, text: r.ok ? `pedido para ${clan?.name || target}` : (r.error ?? "falhou") };
        }
        // ping: refaz o handshake TCP real
        const key = Buffer.from(acc.keyHex, "hex");
        const iv = Buffer.from(acc.ivHex, "hex");
        if (!acc.gameServer || key.length !== 16 || iv.length !== 16) return { ok: false, text: "sem servidor" };
        const packet = authStartupPacket(acc.session.accountId, acc.session.jwt, acc.ts, key, iv);
        const t = await tcpHandshake(acc.gameServer, packet);
        await supabaseAdmin
          .from("tcp_accounts")
          .update({
            tcp_ok: t.ok,
            status: t.ok ? "online" : "auth",
            last_seen: nowIso(),
            last_error: t.ok ? null : t.error,
            updated_at: nowIso(),
          })
          .eq("id", acc.accountId);
        return { ok: t.ok, text: t.ok ? `online (${t.bytes} bytes)` : t.error };
      } catch (e) {
        return { ok: false, text: e instanceof Error ? e.message : String(e) };
      }
    }),
  );

  const okCount = results.filter((r) => r.ok).length;
  const failCount = results.length - okCount;
  void reportOutbound(out, okCount > 0);
  const sample = results.find((r) => r.ok)?.text ?? results[0]?.text ?? "";
  const result = `${okCount}/${results.length} contas • ${sample}`;

  await supabaseAdmin.from("tcp_commands").insert({
    job_id: args.jobId,
    user_id: args.userId,
    command: args.command,
    target_uid: target,
    args: "",
    status: okCount > 0 ? "ok" : "erro",
    ok_count: okCount,
    fail_count: failCount,
    result,
  });

  return { ok: okCount > 0, error: null, okCount, failCount, result };
}

export async function listTcpCommands(jobId: string, userId: string) {
  const { data } = await supabaseAdmin
    .from("tcp_commands")
    .select("id, command, target_uid, status, ok_count, fail_count, result, created_at")
    .eq("job_id", jobId)
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(30);
  return data ?? [];
}
