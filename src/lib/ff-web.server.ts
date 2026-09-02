import { getRequestHeader, getRequestUrl } from "@tanstack/react-start/server";

/** IP real de quem chamou o servidor. */
export function clientIp(): string {
  return (
    getRequestHeader("cf-connecting-ip") ??
    (getRequestHeader("x-forwarded-for") ?? "").split(",")[0]?.trim() ??
    "0.0.0.0"
  );
}

function origin(): string {
  try {
    return new URL(getRequestUrl()).origin;
  } catch {
    return "";
  }
}

/** País informado pelo CDN. */
export function clientCountry(): string {
  return getRequestHeader("cf-ipcountry") ?? "--";
}

/** Dispara o worker de fundo (o cron reencaminha se falhar). */
export async function kickWorker(jobId: string, kind: "job" | "tcp" = "job"): Promise<void> {
  const base = origin();
  if (!base) throw new Error("Não foi possível iniciar o processador");
  const key = process.env["WORKER_SECRET"] ?? "";
  if (!key) throw new Error("Processador não configurado");
  try {
    const response = await fetch(`${base}/api/public/worker/tick`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-worker-key": key },
      body: JSON.stringify(kind === "tcp" ? { tcpJobId: jobId, nowait: true } : { jobId, nowait: true }),
    });
    if (!response.ok) throw new Error(`Processador respondeu HTTP ${response.status}`);
  } catch (error) {
    console.error("Falha ao iniciar worker", { jobId, error });
    throw error;
  }
}

/** Garante que quem chamou é administrador. */
export async function assertAdmin(context: { supabase: unknown; userId: string }): Promise<void> {
  const rpc = (context.supabase as { rpc: (n: string, a: unknown) => Promise<{ data: unknown }> }).rpc;
  const { data } = await rpc.call(context.supabase, "has_role", { _user_id: context.userId, _role: "admin" });
  if (!data) throw new Error("Acesso restrito a administradores");
}
