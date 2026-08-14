import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { clientIp, clientCountry } from "./ff-web.server";

/** Resultado de uma checagem de limite. */
export type LimitResult = { allowed: boolean; retryAfter: number };

/**
 * Contador de tentativas com janela deslizante (feito no banco, então vale
 * para todas as instâncias do servidor ao mesmo tempo).
 */
export async function rateLimit(
  bucket: string,
  limit: number,
  windowSeconds: number,
  blockSeconds = 0,
): Promise<LimitResult> {
  const { data, error } = await supabaseAdmin.rpc("rate_limit_hit", {
    _bucket: bucket,
    _limit: limit,
    _window_seconds: windowSeconds,
    _block_seconds: blockSeconds,
  });
  if (error) return { allowed: true, retryAfter: 0 };
  const r = (data ?? {}) as { allowed?: boolean; retry_after?: number };
  return { allowed: r.allowed !== false, retryAfter: Number(r.retry_after ?? 0) };
}

export async function clearLimit(bucket: string): Promise<void> {
  await supabaseAdmin.rpc("rate_limit_reset", { _bucket: bucket });
}

/** Registra um evento de segurança para auditoria no painel admin. */
export async function logSecurity(
  kind: string,
  info: { ip?: string; email?: string; userId?: string; detail?: Record<string, unknown> } = {},
): Promise<void> {
  try {
    await supabaseAdmin.from("security_events").insert({
      kind,
      ip: info.ip ?? null,
      email: info.email ? info.email.toLowerCase() : null,
      user_id: info.userId ?? null,
      detail: (info.detail ?? {}) as never,
    });
  } catch {
    /* auditoria nunca pode quebrar o fluxo */
  }
}

/** Erro de negócio (mensagem segura para mostrar ao cliente). */
export class SafeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SafeError";
  }
}

export function safe(message: string): never {
  throw new SafeError(message);
}

/** Bloqueia agentes automatizados óbvios pelo cabeçalho do navegador. */
export function looksAutomated(userAgent: string): boolean {
  const ua = userAgent.toLowerCase();
  if (!ua || ua.length < 15) return true;
  return /(curl|wget|python-requests|httpx|axios\/|go-http|java\/|okhttp|scrapy|headlesschrome|phantomjs|puppeteer|selenium|bot\b|spider)/.test(
    ua,
  );
}

export { clientIp, clientCountry };
