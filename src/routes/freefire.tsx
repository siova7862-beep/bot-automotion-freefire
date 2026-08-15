import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Flame, Search, Send, Wifi, Coins, Loader2, Square, Globe2, Cpu, RotateCcw, Shield } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { SectionNav } from "@/components/SectionNav";
import { SiteShell } from "@/components/SiteShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NumberField } from "@/components/NumberField";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { supabase } from "@/integrations/supabase/client";
import { useSiteConfig } from "@/lib/site-config";
import {
  getWallet,
  lookupPlayer,
  lookupGuild,
  startVisitJob,
  getJobStatus,
  getActiveJob,
  cancelVisitJob,
  getNetworkInfo,
} from "@/lib/ff.functions";


export const Route = createFileRoute("/freefire")({
  head: () => ({
    meta: [
      { title: "Visitas Free Fire — Nexus" },
      {
        name: "description",
        content: "Digite o ID do jogador, escolha a região e envie visitas reais que continuam rodando no servidor.",
      },
      { property: "og:title", content: "Visitas Free Fire — Nexus" },
      { property: "og:description", content: "Envio de visitas em segundo plano, com contagem ao vivo e troca de IP." },
    ],
    links: [{ rel: "manifest", href: "/manifest-freefire.webmanifest" }],
  }),
  component: FreeFirePage,
});

type Player = {
  accountId: string;
  nickname: string;
  level: number;
  exp: number;
  region: string;
  likes: number;
  rank: number;
  releaseVersion: string;
  bio: string;
};

type ThreadStat = { n: number; ip: string; sent: number; failed: number; rotations: number; status: string };

type Clan = {
  clanId: string;
  name: string;
  level: number;
  members: number;
  capacity: number;
  region: string;
  announcement: string;
  leader: string;
};

type Mode = "visit" | "friend" | "guild";

type Job = {
  id: string;
  uid: string;
  mode?: Mode;
  requested: number;
  sent: number;
  failed: number;
  status: string;
  region: string;
  currentIp: string | null;
  ipRotations: number;
  threads: number;
  threadStats: ThreadStat[];
  refundedCredits: number;
  refundedVisits: number;
  creditsSpent: number;
  lastError: string | null;
  player: Player | null;
  clan?: Clan | null;
};


/** Barra que sobe suavemente (animação a cada frame) até o valor real. */
function useSmooth(target: number) {
  const [value, setValue] = useState(target);
  const ref = useRef(target);
  useEffect(() => {
    let raf = 0;
    const step = () => {
      const diff = target - ref.current;
      ref.current = Math.abs(diff) < 0.05 ? target : ref.current + diff * 0.18;
      setValue(ref.current);
      if (ref.current !== target) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target]);
  return value;
}

function FreeFirePage() {
  const navigate = useNavigate();
  const { user, loading } = useAuth();
  const { config } = useSiteConfig();
  const wallet = useServerFn(getWallet);
  const lookup = useServerFn(lookupPlayer);
  const guildLookup = useServerFn(lookupGuild);

  const start = useServerFn(startVisitJob);
  const status = useServerFn(getJobStatus);
  const active = useServerFn(getActiveJob);
  const cancel = useServerFn(cancelVisitJob);
  const net = useServerFn(getNetworkInfo);

  const [uid, setUid] = useState("");
  const [mode, setMode] = useState<Mode>("visit");
  const [amount, setAmount] = useState<number | null>(10);
  const [threads, setThreads] = useState(4);
  const [region, setRegion] = useState("BR");
  const [player, setPlayer] = useState<Player | null>(null);
  const [clan, setClan] = useState<Clan | null>(null);

  const [busy, setBusy] = useState<"" | "lookup" | "send">("");
  const [job, setJob] = useState<Job | null>(null);
  const [balance, setBalance] = useState<{
    total: number;
    freeCredits: number;
    paidCredits: number;
    visitsAvailable: number;
    visitsPerCredit: number;
    ipBlocked: boolean;
    banned: boolean;
    banReason: string;
  } | null>(null);
  const [ip, setIp] = useState<{ clientIp: string; serverIp: string; country: string } | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const isFriend = mode === "friend";
  const isGuild = mode === "guild";
  const unit = isGuild ? "pedidos de guilda" : isFriend ? "pedidos" : "visitas";
  const perCredit = isGuild
    ? (config?.guildsPerCredit ?? 10)
    : isFriend
      ? (config?.friendsPerCredit ?? 10)
      : (balance?.visitsPerCredit ?? config?.visitsPerCredit ?? 10);
  const maxPerJob = isGuild
    ? (config?.maxGuildsPerJob ?? 500)
    : isFriend
      ? (config?.maxFriendsPerJob ?? 500)
      : (config?.maxVisitsPerJob ?? 500);

  const maxThreads = Math.min(30, config?.maxThreads ?? 30);
  const safeAmount = Math.min(maxPerJob, Math.max(1, amount ?? 1));

  useEffect(() => {
    if (!loading && !user) navigate({ to: "/auth", search: { next: "/freefire" } as never });
  }, [loading, user, navigate]);

  useEffect(() => {
    if (config?.defaultRegion) setRegion(config.defaultRegion);
  }, [config?.defaultRegion]);

  const refreshWallet = useCallback(() => {
    wallet({})
      .then(setBalance)
      .catch(() => undefined);
  }, [wallet]);

  useEffect(() => {
    if (!user) return;
    refreshWallet();
    net({}).then(setIp).catch(() => undefined);
    supabase.rpc("has_role", { _user_id: user.id, _role: "admin" }).then(({ data }) => setIsAdmin(Boolean(data)));
    active({})
      .then((r) => {
        const live = (r.activeVisit ?? r.activeFriend ?? r.activeGuild) as Job | null;
        if (live) {
          setJob(live);
          setUid(live.uid);
          if (live.mode) setMode(live.mode);
          if (live.mode === "guild") setClan((live.clan ?? null) as Clan | null);
          else if (live.player) setPlayer(live.player as Player);
        }
      })
      .catch(() => undefined);

  }, [user, refreshWallet, net, active]);

  // acompanhamento ao vivo (o envio roda no servidor mesmo com o site fechado)
  const jobId = job?.id ?? null;
  const jobLive = job?.status === "running" || job?.status === "queued";
  useEffect(() => {
    if (!jobId || !jobLive) {
      if (timer.current) clearInterval(timer.current);
      return;
    }
    let alive = true;
    const poll = () => {
      status({ data: { jobId } })
        .then((j) => {
          if (!alive || !j) return;
          setJob(j as Job);
          if (j.player && j.mode !== "guild") setPlayer(j.player as Player);
          if (j.mode === "guild" && j.clan) setClan(j.clan as Clan);
          if (j.status !== "running" && j.status !== "queued") {
            refreshWallet();
            if (j.status === "done") toast.success(`${j.sent} ${unit} entregues`);

          }
        })
        .catch(() => undefined);
    };
    poll();
    timer.current = setInterval(poll, 1000);
    // navegadores congelam timers em abas de fundo: ao voltar, atualiza na hora
    const onWake = () => {
      if (document.visibilityState === "visible") poll();
    };
    document.addEventListener("visibilitychange", onWake);
    window.addEventListener("focus", onWake);
    return () => {
      alive = false;
      if (timer.current) clearInterval(timer.current);
      document.removeEventListener("visibilitychange", onWake);
      window.removeEventListener("focus", onWake);
    };
  }, [jobId, jobLive, status, refreshWallet]);

  // atualização instantânea via realtime do banco (barra enche em tempo real)
  useEffect(() => {
    if (!jobId) return;
    const apply = (payload: { new: unknown }) => {
      const row = payload.new as Record<string, unknown>;
      setJob((prev) =>
        prev && prev.id === row["id"]
          ? {
              ...prev,
              sent: Number(row["sent"] ?? prev.sent),
              failed: Number(row["failed"] ?? prev.failed),
              status: String(row["status"] ?? prev.status),
              currentIp: (row["current_ip"] as string | null) ?? prev.currentIp,
              ipRotations: Number(row["ip_rotations"] ?? prev.ipRotations),
              threadStats: (row["thread_stats"] as ThreadStat[] | null) ?? prev.threadStats,
              refundedCredits: Number(row["refunded_credits"] ?? prev.refundedCredits),
              refundedVisits: Number(row["refunded_visits"] ?? prev.refundedVisits),
              lastError: (row["last_error"] as string | null) ?? prev.lastError,
            }
          : prev,
      );
    };
    // o envio pode estar na tabela de visitas, de pedidos de amizade OU de guilda
    const channel = supabase
      .channel(`job-${jobId}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "visit_jobs", filter: `id=eq.${jobId}` },
        apply,
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "friend_jobs", filter: `id=eq.${jobId}` },
        apply,
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "guild_jobs", filter: `id=eq.${jobId}` },
        apply,
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [jobId]);

  const doLookup = async () => {
    if (!/^\d{6,15}$/.test(uid)) {
      toast.error(isGuild ? "Digite um ID de guilda válido (só números)" : "Digite um ID válido (só números)");
      return;
    }
    setBusy("lookup");
    try {
      if (isGuild) {
        const r = await guildLookup({ data: { clanId: uid, region } });
        if (!r.ok || !r.clan) throw new Error(r.error ?? "Guilda não encontrada");
        setClan(r.clan as Clan);
        toast.success("Guilda encontrada");
      } else {
        const r = await lookup({ data: { uid, region } });
        if (!r.ok || !r.player) throw new Error(r.error ?? "Perfil não encontrado");
        setPlayer(r.player as Player);
        toast.success("Perfil encontrado");
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro ao buscar");
    } finally {
      setBusy("");
    }
  };


  const doSend = async () => {
    if (!/^\d{6,15}$/.test(uid)) {
      toast.error("Digite um ID válido");
      return;
    }
    setBusy("send");
    try {
      const r = await start({ data: { uid, amount: safeAmount, region, threads, mode } });
      if (!r.ok || !r.jobId) throw new Error(r.error ?? "Falhou");
      const j = await status({ data: { jobId: r.jobId } });
      if (j) setJob(j as Job);
      toast.success("Envio iniciado — roda no servidor, pode fechar o site");
      refreshWallet();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro ao iniciar envio");
    } finally {
      setBusy("");
    }
  };

  const doCancel = async () => {
    if (!job) return;
    await cancel({ data: { jobId: job.id } });
    setJob({ ...job, status: "canceled" });
    refreshWallet();
    toast("Envio cancelado");
  };

  const running = job?.status === "running" || job?.status === "queued";
  const regions = (config?.regions ?? { BR: "Brasil" }) as Record<string, string>;

  return (
    <SiteShell variant="ff">
      <SectionNav admin={isAdmin} />
      <main className="mx-auto max-w-3xl space-y-5 px-4 py-6">
        <div className="flex items-center gap-3">
          <img src="/icon-freefire.png" alt="Free Fire" width={48} height={48} className="h-12 w-12" loading="lazy" />
          <div>
            <h1 className="text-2xl font-black">
              {isGuild ? "Pedidos de Guilda" : isFriend ? "Pedidos de Amizade" : "Visitas Free Fire"}
            </h1>
            <p className="text-sm text-muted-foreground">
              1 crédito = {perCredit}{" "}
              {isGuild ? "pedidos de entrada em guilda" : isFriend ? "pedidos de amizade" : "visitas reais"}.
            </p>

          </div>
        </div>

        {balance?.banned && (
          <div className="rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
            Sua conta está banida: {balance.banReason}
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-border bg-card p-4">
            <p className="flex items-center gap-2 text-xs text-muted-foreground">
              <Coins className="h-3.5 w-3.5" /> Saldo
            </p>
            <p className="mt-1 text-2xl font-bold">{balance?.total ?? "—"} créditos</p>
            <p className="text-xs text-muted-foreground">
              {balance
                ? `${balance.freeCredits} grátis · ${balance.paidCredits} pagos · ${balance.visitsAvailable} visitas`
                : "carregando…"}
            </p>
            {balance?.ipBlocked && (
              <p className="mt-1 text-xs text-destructive">Crédito grátis bloqueado neste IP.</p>
            )}
          </div>
          <div className="rounded-xl border border-border bg-card p-4">
            <p className="flex items-center gap-2 text-xs text-muted-foreground">
              <Wifi className="h-3.5 w-3.5" /> Conexão
            </p>
            <p className="mt-1 text-sm">
              Seu IP: <b>{ip?.clientIp ?? "—"}</b>
            </p>
            <p className="text-sm">
              IP do bot: <b>{job?.currentIp ?? "gerado por região"}</b>
            </p>
          </div>
        </div>

        <div className="space-y-3 rounded-xl border border-border bg-card p-4">
          <div className="space-y-1.5">
            <Label htmlFor="uid">{isGuild ? "ID da guilda" : "ID do jogador"}</Label>
            <Input
              id="uid"
              inputMode="numeric"
              placeholder={isGuild ? "Ex: 2048779178" : "Ex: 1234567890"}
              value={uid}
              onChange={(e) => setUid(e.target.value.replace(/\D/g, ""))}
            />
            {isGuild && (
              <p className="text-xs text-muted-foreground">
                Aqui não é o ID do jogador: cole o ID da GUILDA que vai receber os pedidos de entrada.
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label>Tipo de envio</Label>
            <div className="grid grid-cols-3 gap-2">
              {(["visit", "friend", "guild"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    setMode(m);
                    setPlayer(null);
                    setClan(null);
                  }}
                  className={
                    "h-9 rounded-md border px-2 text-xs font-medium transition-colors sm:text-sm " +
                    (mode === m
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-input bg-background hover:bg-accent")
                  }
                >
                  {m === "visit" ? "Visitas" : m === "friend" ? "Amizade" : "Guilda"}
                </button>
              ))}
            </div>
          </div>


          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="amount">Quantidade de {unit}</Label>
              <NumberField
                id="amount"
                min={1}
                max={maxPerJob}
                value={amount}
                onChange={setAmount}
                placeholder="Ex: 10"
              />
              <p className="text-xs text-muted-foreground">Custo: {Math.ceil(safeAmount / perCredit)} crédito(s)</p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="region">
                <Globe2 className="mr-1 inline h-3.5 w-3.5" />{" "}
                {isGuild || isFriend ? "Região das contas" : "Região dos visitantes"}

              </Label>
              <select
                id="region"
                value={region}
                onChange={(e) => setRegion(e.target.value)}
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                {Object.entries(regions).map(([code, label]) => (
                  <option key={code} value={code}>
                    {label} ({code})
                  </option>
                ))}
              </select>
              <p className="text-xs text-muted-foreground">
                Apelidos: {config?.nickMode === "prefix" ? `prefixo "${config.nickPrefix}"` : "aleatórios"}
              </p>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="threads">
              <Cpu className="mr-1 inline h-3.5 w-3.5" /> Threads simultâneas ({threads})
            </Label>
            <input
              id="threads"
              type="range"
              min={1}
              max={maxThreads}
              step={1}
              value={Math.min(threads, maxThreads)}
              onChange={(e) => setThreads(Number(e.target.value))}
              className="h-2 w-full cursor-pointer appearance-none rounded-full bg-secondary accent-primary"
            />
            <p className="text-xs text-muted-foreground">
              Cada thread usa o próprio IP e troca sozinha se der erro. Máximo permitido: {maxThreads} (IPs reais da região, os bloqueados são descartados).
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={doLookup} disabled={busy !== "" || running}>
              <Search className="h-4 w-4" />{" "}
              {busy === "lookup" ? "Buscando…" : isGuild ? "Ver guilda" : "Ver estatísticas"}
            </Button>
            {running ? (
              <Button variant="destructive" onClick={doCancel}>
                <Square className="h-4 w-4" /> Parar envio
              </Button>
            ) : (
              <Button onClick={doSend} disabled={busy !== "" || balance?.banned}>
                <Send className="h-4 w-4" /> {busy === "send" ? "Iniciando…" : `Enviar ${unit}`}
              </Button>
            )}

          </div>
        </div>

        {job && (
          <div className="space-y-3 rounded-xl border border-border bg-card p-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="flex items-center gap-2 font-bold">
                {running ? <Loader2 className="h-4 w-4 animate-spin text-primary" /> : null}
                {running ? "Rodando no servidor" : `Envio ${job.status}`}
              </h2>
              <span className="text-sm text-muted-foreground">
                {job.sent}/{job.requested}
              </span>
            </div>
            <SmoothBar sent={job.sent} requested={job.requested} />
            <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground sm:grid-cols-4">
              <span>
                Entregues: <b className="text-foreground">{job.sent}</b>
              </span>
              <span>Falhas: {job.failed}</span>
              <span>Trocas de IP: {job.ipRotations}</span>
              <span>Região: {job.region}</span>
              <span>Threads: {job.threads}</span>
              <span>Custo: {job.creditsSpent} créd.</span>
              {job.refundedCredits > 0 && (
                <span className="text-primary">
                  <RotateCcw className="mr-1 inline h-3 w-3" />
                  {job.refundedCredits} créd. devolvidos
                </span>
              )}
            </div>

            {job.threadStats?.length > 0 && (
              <div className="grid gap-2 sm:grid-cols-2">
                {job.threadStats.map((t) => (
                  <div key={t.n} className="rounded-lg bg-secondary px-3 py-2 text-xs">
                    <div className="flex items-center justify-between">
                      <b>Thread {t.n}</b>
                      <span className="text-muted-foreground">{t.status}</span>
                    </div>
                    <p className="text-muted-foreground">
                      IP {t.ip} · {t.sent} {unit} · {t.failed} falhas · {t.rotations} trocas
                    </p>
                  </div>
                ))}
              </div>
            )}

            {job.refundedVisits > 0 && job.status !== "running" && job.status !== "queued" && (
              <p className="text-xs text-primary">
                Faltaram {job.refundedVisits} {unit} — devolvemos {job.refundedCredits} crédito(s) para você.
              </p>
            )}

            {running && (
              <p className="text-xs text-muted-foreground">
                Pode fechar o site: o envio continua no servidor e a contagem atualiza sozinha quando você voltar.
              </p>
            )}
            {job.lastError && <p className="text-xs text-destructive">Último erro: {job.lastError}</p>}
          </div>
        )}

        {isGuild && clan && (
          <div className="space-y-3 rounded-xl border border-border bg-card p-4">
            <div className="flex items-center gap-2">
              <Shield className="h-5 w-5 text-primary" />
              <h2 className="text-lg font-bold">{clan.name || "Guilda sem nome"}</h2>
            </div>
            <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
              <Stat label="ID da guilda" value={clan.clanId} />
              <Stat label="Level" value={String(clan.level)} />
              <Stat label="Membros" value={`${clan.members}/${clan.capacity || "—"}`} />
              <Stat label="Líder" value={clan.leader || "—"} />
              <Stat label="Região" value={clan.region || "—"} />
            </div>
            {clan.announcement && (
              <p className="whitespace-pre-line text-sm text-muted-foreground">{clan.announcement}</p>
            )}
          </div>
        )}

        {!isGuild && player && (

          <div className="space-y-3 rounded-xl border border-border bg-card p-4">
            <div className="flex items-center gap-2">
              <Flame className="h-5 w-5 text-primary" />
              <h2 className="text-lg font-bold">{player.nickname || "Sem nome"}</h2>
            </div>
            <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
              <Stat label="ID" value={player.accountId} />
              <Stat label="Level" value={String(player.level)} />
              <Stat label="XP" value={player.exp.toLocaleString("pt-BR")} />
              <Stat label="Curtidas" value={player.likes.toLocaleString("pt-BR")} />
              <Stat label="Região" value={player.region || "—"} />
              <Stat label="Versão" value={player.releaseVersion || "—"} />
            </div>
            {player.bio && <p className="whitespace-pre-line text-sm text-muted-foreground">{player.bio}</p>}
          </div>
        )}
      </main>
    </SiteShell>
  );
}

function SmoothBar({ sent, requested }: { sent: number; requested: number }) {
  const pct = useSmooth((Math.min(sent, requested) / Math.max(1, requested)) * 100);
  return (
    <div className="space-y-1">
      <Progress value={pct} />
      <p className="text-right text-xs font-semibold text-primary">{pct.toFixed(1)}%</p>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-secondary px-3 py-2">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="font-semibold">{value}</p>
    </div>
  );
}
