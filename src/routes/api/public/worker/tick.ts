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
        const body = (await request.json().catch(() => ({}))) as { jobId?: string };
        const isWorker = Boolean(secret) && request.headers.get("x-worker-key") === secret;
        // O cron do banco só pode pedir a retomada de envios travados (sem jobId).
        const isCron = !body.jobId && Boolean(anonKey) && request.headers.get("apikey") === anonKey;
        if (!isWorker && !isCron) {
          return new Response("unauthorized", { status: 401 });
        }

        const { tickJob, stalledJobs } = await import("@/lib/ff-runner.server");
        const origin = new URL(request.url).origin;

        const requeue = async (id: string) => {
          try {
            await fetch(`${origin}/api/public/worker/tick`, {
              method: "POST",
              headers: { "Content-Type": "application/json", "x-worker-key": secret },
              body: JSON.stringify({ jobId: id }),
            });
          } catch {
            /* cron reencaminha */
          }
        };

        if (!body.jobId) {
          const ids = await stalledJobs();
          await Promise.all(ids.map((id) => requeue(id)));
          return Response.json({ resumed: ids.length });
        }

        const { more } = await tickJob(body.jobId);
        if (more) void requeue(body.jobId);
        return Response.json({ ok: true, more });
      },
    },
  },
});
