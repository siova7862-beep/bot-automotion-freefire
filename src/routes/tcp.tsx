import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Cpu, Loader2, Play, Square, Terminal, Users, Wifi } from "lucide-react";
import { SectionNav } from "@/components/SectionNav";
import { SiteShell } from "@/components/SiteShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NumberField } from "@/components/NumberField";
import { Progress } from "@/components/ui/progress";
import { useSiteConfig } from "@/lib/site-config";
import { getTcpJob, getTcpOverview, runTcpCommand, startTcpJob, stopTcpJob } from "@/lib/ff.functions";

export const Route = createFileRoute("/tcp")({
  head: () => ({
    meta: [
      { title: "Bot TCP — contas online e console de comandos" },
      {
        name: "description",
        content:
          "Escolha quantas contas criar, coloque-as online nos servidores reais do jogo e execute comandos em todas ao mesmo tempo.",
      },
      { property: "og:title", content: "Bot TCP — contas online e console" },
      {
        property: "og:description",
        content: "Contas com UID, nome, região, servidor de jogo e de chat reais, com console de comandos.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: TcpPage,
});

type Account = {
  id: string;
  slot: number;
  uid: string;
  nickname: string;
  region: string;
  status: string;
  game_server: string;
  chat_server: string;
  clan_id: string;
  tcp_ok: boolean;
  last_error: string | null;
};

type TcpJob = {
  id: string;
  status: string;
  requested: number;
  online: number;
  failed: number;
  region: string;
  threads: number;
  fixedUid: string;
  creditsSpent: number;
  lastError: string | null;
  accounts: Account[];
};

type CommandRow = {
  id: string;
  command: string;
  target_uid: string;
  status: string;
  ok_count: number;
  fail_count: number;
  result: string;
  created_at: string;
};

const COMMANDS = [
  { id: "visit", label: "/visita", needs: "uid", help: "Todas as contas abrem o perfil (conta como visita)." },
  { id: "friend", label: "/amizade", needs: "uid", help: "Todas as contas enviam pedido de amizade." },
  { id: "guild", label: "/guilda", needs: "clan", help: "Todas as contas pedem entrada na guilda." },
  { id: "info", label: "/info", needs: "uid", help: "Mostra nome, nível, likes e região do UID." },
  { id: "ping", label: "/ping", needs: "none", help: "Reconecta os sockets e confere quem está online." },
] as const;

type CommandId = (typeof COMMANDS)[number]["id"];

function TcpPage() {
  const { config } = useSiteConfig();
  const start = useServerFn(startTcpJob);
  const status = useServerFn(getTcpJob);
  const overview = useServerFn(getTcpOverview);
  const stop = useServerFn(stopTcpJob);
  const runCommand = useServerFn(runTcpCommand);

  const [accounts, setAccounts] = useState(10);
  const [threads, setThreads] = useState(10);
  const [region, setRegion] = useState("BR");
  const [fixedUid, setFixedUid] = useState("");
  const [job, setJob] = useState<TcpJob | null>(null);
  const [commands, setCommands] = useState<CommandRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [running, setRunning] = useState<CommandId | null>(null);
  const [tab, setTab] = useState<"setup" | "console" | "accounts">("setup");
  const [target, setTarget] = useState("");
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (config?.defaultRegion) setRegion(config.defaultRegion);
  }, [config?.defaultRegion]);

  const refresh = useCallback(
    async (id: string) => {
      const data = (await status({ data: { jobId: id } })) as TcpJob | null;
      if (data) setJob(data);
      return data;
    },
    [status],
  );

  useEffect(() => {
    void (async () => {
      const data = (await overview({})) as { job: TcpJob | null; commands: CommandRow[] };
      if (data.job) {
        setJob(data.job);
        setTarget(data.job.fixedUid ?? "");
        if (data.job.online > 0) setTab("console");
      }
      setCommands(data.commands ?? []);
    })();
  }, [overview]);

  useEffect(() => {
    if (!job || (job.status !== "running" && job.status !== "queued")) {
      if (timer.current) clearInterval(timer.current);
      return;
    }
    timer.current = setInterval(() => {
      void (async () => {
        const fresh = await refresh(job.id);
        if (fresh && fresh.status !== "running" && fresh.status !== "queued" && fresh.online > 0) {
          setTab("console");
        }
      })();
    }, 2000);
    return () => {
      if (timer.current) clearInterval(timer.current);
    };
  }, [job, refresh]);

  const onStart = async () => {
    setBusy(true);
    try {
      const r = (await start({ data: { accounts, region, threads, fixedUid } })) as {
        ok: boolean;
        error: string | null;
        jobId: string | null;
      };
      if (!r.ok || !r.jobId) {
        toast.error(r.error ?? "Não foi possível iniciar");
        return;
      }
      toast.success(`Ligando ${accounts} contas…`);
      setTarget(fixedUid);
      setTab("accounts");
      await refresh(r.jobId);
    } finally {
      setBusy(false);
    }
  };

  const onStop = async () => {
    if (!job) return;
    await stop({ data: { jobId: job.id } });
    toast.info("Contas desligadas");
    await refresh(job.id);
  };

  const onCommand = async (id: CommandId) => {
    if (!job) return;
    const spec = COMMANDS.find((c) => c.id === id)!;
    const uid = (target || job.fixedUid || "").trim();
    if (spec.needs !== "none" && !/^\d{6,15}$/.test(uid)) {
      toast.error(spec.needs === "clan" ? "Coloque o ID da guilda" : "Coloque o UID do jogador");
      return;
    }
    setRunning(id);
    try {
      const r = (await runCommand({ data: { jobId: job.id, command: id, targetUid: uid } })) as {
        ok: boolean;
        error?: string | null;
        result: string;
      };
      if (r.ok) toast.success(`${spec.label}: ${r.result}`);
      else toast.error(r.error ?? r.result ?? "Comando falhou");
      const data = (await overview({})) as { commands: CommandRow[] };
      setCommands(data.commands ?? []);
      await refresh(job.id);
    } finally {
      setRunning(null);
    }
  };

  const active = job && (job.status === "running" || job.status === "queued");
  const maxAccounts = config?.maxAccountsPerJob ?? 50;
  const maxThreads = config?.maxThreads ?? 50;
  const regions = config?.regions ?? { BR: "Brasil" };

  return (
    <SiteShell>
      <SectionNav />
      <main className="mx-auto w-full max-w-5xl px-3 py-6">
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <Cpu className="h-6 w-6 text-primary" /> Bot TCP
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Cria contas de verdade, faz login completo, pega o servidor de jogo e de chat e deixa tudo online para os
          comandos.
        </p>

        <div className="mt-4 flex gap-1 overflow-x-auto">
          {(
            [
              { id: "setup", label: "Ligar contas", icon: Play },
              { id: "console", label: "Comandos", icon: Terminal },
              { id: "accounts", label: "Contas", icon: Users },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${
                tab === t.id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent"
              }`}
            >
              <t.icon className="h-4 w-4" />
              {t.label}
            </button>
          ))}
        </div>

        {tab === "setup" && (
          <section className="mt-4 space-y-4 rounded-2xl border border-border/60 bg-card p-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label>Número de contas (até {maxAccounts})</Label>
                <NumberField value={accounts} onChange={(v) => setAccounts(v ?? 1)} min={1} max={maxAccounts} />
              </div>
              <div>
                <Label>Threads (até {maxThreads})</Label>
                <NumberField value={threads} onChange={(v) => setThreads(v ?? 1)} min={1} max={maxThreads} />
              </div>
              <div>
                <Label>Região</Label>
                <select
                  value={region}
                  onChange={(e) => setRegion(e.target.value)}
                  className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                >
                  {Object.entries(regions).map(([code, label]) => (
                    <option key={code} value={code}>
                      {label as string}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <Label>UID fixo para os comandos (opcional)</Label>
                <Input
                  value={fixedUid}
                  onChange={(e) => setFixedUid(e.target.value.replace(/\D/g, "").slice(0, 15))}
                  placeholder="17023557918"
                  inputMode="numeric"
                />
              </div>
            </div>
            <div className="flex gap-2">
              <Button onClick={onStart} disabled={busy || Boolean(active)}>
                {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Play className="mr-2 h-4 w-4" />}
                Ligar contas
              </Button>
              {active && (
                <Button variant="destructive" onClick={onStop}>
                  <Square className="mr-2 h-4 w-4" /> Parar
                </Button>
              )}
            </div>
            {job && (
              <div className="space-y-2">
                <Progress value={((job.online + job.failed) / Math.max(1, job.requested)) * 100} />
                <p className="text-sm text-muted-foreground">
                  {job.online} online • {job.failed} falhas • pedido de {job.requested} • status {job.status}
                </p>
                {job.lastError && <p className="text-sm text-destructive">{job.lastError}</p>}
              </div>
            )}
          </section>
        )}

        {tab === "console" && (
          <section className="mt-4 space-y-4">
            <div className="rounded-2xl border border-border/60 bg-card p-4">
              <div className="flex items-center gap-2 text-sm">
                <Wifi className="h-4 w-4 text-primary" />
                {job ? `${job.online} contas online` : "Nenhuma conta ligada ainda"}
              </div>
              <div className="mt-3">
                <Label>UID alvo (jogador ou guilda)</Label>
                <Input
                  value={target}
                  onChange={(e) => setTarget(e.target.value.replace(/\D/g, "").slice(0, 15))}
                  placeholder="17023557918"
                  inputMode="numeric"
                />
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {COMMANDS.map((c) => (
                  <Button
                    key={c.id}
                    variant="secondary"
                    disabled={!job || job.online === 0 || running !== null}
                    onClick={() => onCommand(c.id)}
                    title={c.help}
                  >
                    {running === c.id ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                    {c.label}
                  </Button>
                ))}
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                Cada comando roda em TODAS as contas online deste job ao mesmo tempo.
              </p>
            </div>

            <div className="rounded-2xl border border-border/60 bg-card p-4">
              <h2 className="text-sm font-semibold">Saída do console</h2>
              <div className="mt-2 space-y-1 font-mono text-xs">
                {commands.length === 0 && <p className="text-muted-foreground">Nenhum comando executado ainda.</p>}
                {commands.map((c) => (
                  <p key={c.id} className={c.status === "ok" ? "text-foreground" : "text-destructive"}>
                    <span className="text-muted-foreground">{new Date(c.created_at).toLocaleTimeString()} </span>/
                    {c.command} {c.target_uid} → {c.result}
                  </p>
                ))}
              </div>
            </div>
          </section>
        )}

        {tab === "accounts" && (
          <section className="mt-4 space-y-2">
            {(job?.accounts ?? []).length === 0 && (
              <p className="text-sm text-muted-foreground">Nenhuma conta ainda. Ligue as contas na primeira aba.</p>
            )}
            {(job?.accounts ?? []).map((a) => (
              <div key={a.id} className="rounded-xl border border-border/60 bg-card p-3 font-mono text-xs">
                <div className="grid gap-1 sm:grid-cols-2">
                  <span>👤 UID : {a.uid || "—"}</span>
                  <span>📝 NAME : {a.nickname || "—"}</span>
                  <span>🌍 REGION : {a.region || "—"}</span>
                  <span className={a.tcp_ok ? "text-green-500" : "text-yellow-500"}>
                    {a.tcp_ok ? "🟢" : "🟡"} STATUS : {a.status.toUpperCase()}
                  </span>
                  <span>💬 CHAT SERVER : {a.chat_server || "—"}</span>
                  <span>📡 GAME SERVER : {a.game_server || "—"}</span>
                </div>
                {a.last_error && <p className="mt-1 text-destructive">{a.last_error}</p>}
              </div>
            ))}
          </section>
        )}
      </main>
    </SiteShell>
  );
}
