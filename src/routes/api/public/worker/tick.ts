import { createFileRoute } from "@tanstack/react-router";

/**
 * Worker de fundo: processa um pedaço de um envio de visitas e se auto-reagenda
 * até terminar. Como roda no servidor, o usuário pode fechar o site.
 */
export const Route = createFileRoute("/api/public/worker/tick")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const secret = process.env["WORKER_SECRET"] ?? "";
        const anonKey = process.env["SUPABASE_PUBLISHABLE_KEY"] ?? "";
        const body = (await request.json().catch(() => ({}))) as { jobId?: string; tcpJobId?: string };
        const isWorker = Boolean(secret) && request.headers.get("x-worker-key") === secret;
        // O cron do banco só pode pedir a retomada de envios travados (sem jobId).
        const isCron = !body.jobId && !body.tcpJobId && Boolean(anonKey) && request.headers.get("apikey") === anonKey;
        if (!isWorker && !isCron) {
          return new Response("unauthorized", { status: 401 });
        }

        const { tickJob, stalledJobs } = await import("@/lib/ff-runner.server");
        const { tickTcpJob, stalledTcpJobs } = await import("@/lib/ff-tcp.server");
        const origin = new URL(request.url).origin;

        const requeue = async (id: string, kind: "job" | "tcp" = "job") => {
          try {
            await fetch(`${origin}/api/public/worker/tick`, {
              method: "POST",
              headers: { "Content-Type": "application/json", "x-worker-key": secret },
              body: JSON.stringify(kind === "tcp" ? { tcpJobId: id } : { jobId: id }),
            });
          } catch {
            /* cron reencaminha */
          }
        };

        if (body.tcpJobId) {
          const { more } = await tickTcpJob(body.tcpJobId);
          if (more) void requeue(body.tcpJobId, "tcp");
          return Response.json({ ok: true, more });
        }

        if (!body.jobId) {
          const ids = await stalledJobs();
          const tcpIds = await stalledTcpJobs();
          await Promise.all([...ids.map((id) => requeue(id)), ...tcpIds.map((id) => requeue(id, "tcp"))]);
          return Response.json({ resumed: ids.length + tcpIds.length });
        }

        const { more } = await tickJob(body.jobId);
        if (more) void requeue(body.jobId);
        return Response.json({ ok: true, more });
      },
    },
  },
});
