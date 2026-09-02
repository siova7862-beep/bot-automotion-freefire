import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  fallbackIp,
  reportOutbound,
  takeOutbound,
  takeOutbounds,
  type Outbound,
} from "./ff-proxy.server";
import {
  clanMainPageInfo,
  createBotSession,
  makeCtx,
  parseClan,
  parsePlayer,
  personalShow,
  requestAddingFriend,
  requestJoinClan,
  type BotCtx,
  type ClanInfo,
  type FetchLike,
  type PlayerInfo,
} from "./ff-core.server";

/** Tipo de envio: visitas no perfil, pedidos de amizade ou pedidos de guilda. */
export type JobMode = "visit" | "friend" | "guild";

/**
 * Cada serviço tem o SEU lugar: visitas em `visit_jobs`, pedidos de amizade em
 * `friend_jobs` e pedidos de guilda em `guild_jobs`. Nada se mistura — nem
 * contagem, nem histórico, nem motor.
 */
export type JobTable = "visit_jobs" | "friend_jobs" | "guild_jobs";
export const ALL_JOB_TABLES: JobTable[] = ["visit_jobs", "friend_jobs", "guild_jobs"];
export const tableFor = (mode: JobMode): JobTable =>
  mode === "friend" ? "friend_jobs" : mode === "guild" ? "guild_jobs" : "visit_jobs";
export const modeOf = (table: JobTable): JobMode =>
  table === "friend_jobs" ? "friend" : table === "guild_jobs" ? "guild" : "visit";

/** As três tabelas têm exatamente as mesmas colunas. */
const jobs = (table: JobTable) => supabaseAdmin.from(table as "visit_jobs");

/** Descobre em qual tabela o envio está (visitas, pedidos ou guilda). */
async function resolveTable(jobId: string): Promise<JobTable> {
  for (const table of ALL_JOB_TABLES) {
    const { data } = await jobs(table).select("id").eq("id", jobId).maybeSingle();
    if (data) return table;
  }
  return "visit_jobs";
}





export type AppSettings = {
  maintenanceEnabled: boolean;
  maintenanceTitle: string;
  maintenanceMessage: string;
  maintenanceTheme: Record<string, string>;
  panelTheme: Record<string, string>;
  indusTheme: Record<string, string>;
  releaseVersion: string;
  visitsPerCredit: number;
  maxVisitsPerJob: number;
  friendsPerCredit: number;
  maxFriendsPerJob: number;
  guildsPerCredit: number;
  maxGuildsPerJob: number;
  accountsPerCredit: number;
  maxAccountsPerJob: number;

  nickMode: string;
  nickPrefix: string;
  defaultRegion: string;
  rotateIpOnFail: boolean;
  maxThreads: number;
  whatsapp: string;
  autoRefund: boolean;
};

const FALLBACK: AppSettings = {
  maintenanceEnabled: false,
  maintenanceTitle: "Em manutenção",
  maintenanceMessage: "Estamos melhorando o sistema. Voltamos já!",
  maintenanceTheme: {},
  panelTheme: {},
  indusTheme: {},
  releaseVersion: "OB54",
  visitsPerCredit: 10,
  maxVisitsPerJob: 500,
  friendsPerCredit: 10,
  maxFriendsPerJob: 500,
  guildsPerCredit: 10,
  maxGuildsPerJob: 500,
  accountsPerCredit: 5,
  maxAccountsPerJob: 50,

  nickMode: "random",
  nickPrefix: "",
  defaultRegion: "BR",
  rotateIpOnFail: true,
  maxThreads: 50,
  whatsapp: "+14389423427",
  autoRefund: true,
};

export async function loadSettings(): Promise<AppSettings> {
  const { data } = await supabaseAdmin.from("app_settings").select("*").eq("id", 1).maybeSingle();
  if (!data) return FALLBACK;
  return {
    maintenanceEnabled: data.maintenance_enabled,
    maintenanceTitle: data.maintenance_title,
    maintenanceMessage: data.maintenance_message,
    maintenanceTheme: (data.maintenance_theme ?? {}) as Record<string, string>,
    panelTheme: (data.panel_theme ?? {}) as Record<string, string>,
    indusTheme: (data.indus_theme ?? {}) as Record<string, string>,
    releaseVersion: data.release_version,
    visitsPerCredit: data.visits_per_credit,
    maxVisitsPerJob: data.max_visits_per_job,
    friendsPerCredit: data.friends_per_credit ?? FALLBACK.friendsPerCredit,
    maxFriendsPerJob: data.max_friends_per_job ?? FALLBACK.maxFriendsPerJob,
    guildsPerCredit:
      (data as { guilds_per_credit?: number }).guilds_per_credit ?? FALLBACK.guildsPerCredit,
    maxGuildsPerJob:
      (data as { max_guilds_per_job?: number }).max_guilds_per_job ?? FALLBACK.maxGuildsPerJob,
    accountsPerCredit:
      (data as { accounts_per_credit?: number }).accounts_per_credit ?? FALLBACK.accountsPerCredit,
    maxAccountsPerJob:
      (data as { max_accounts_per_job?: number }).max_accounts_per_job ?? FALLBACK.maxAccountsPerJob,

    nickMode: data.nick_mode,
    nickPrefix: data.nick_prefix,
    defaultRegion: data.default_region,
    rotateIpOnFail: data.rotate_ip_on_fail,
    maxThreads: Math.min(50, Math.max(1, data.max_threads ?? 50)),
    whatsapp: data.whatsapp ?? FALLBACK.whatsapp,
    autoRefund: data.auto_refund ?? true,
  };
}


/* ------------------------------------------------------------------ */
/* IPs por região                                                      */
/* ------------------------------------------------------------------ */

export const REGION_LABELS: Record<string, string> = {
  BR: "Brasil",
  SAC: "América do Sul",
  US: "Estados Unidos",
  EUROPE: "Europa",
  IND: "Índia",
  ID: "Indonésia",
  VN: "Vietnã",
  TH: "Tailândia",
  ME: "Oriente Médio",
  BD: "Bangladesh",
  PK: "Paquistão",
  TW: "Taiwan",
  CIS: "Rússia / CIS",
};

/** IP de reserva quando as listas públicas estão fora do ar. */
export function generateIp(region: string): string {
  return fallbackIp(region);
}

/** fetch que anuncia um IP/região específicos e opcionalmente sai por um proxy. */
export function makeFetch(ip: string, proxyUrl: string | null): FetchLike {
  return (input, init) => {
    const target = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    const headers = new Headers(init?.headers);
    headers.set("X-Forwarded-For", ip);
    headers.set("X-Real-IP", ip);
    headers.set("Client-IP", ip);
    headers.set("CF-Connecting-IP", ip);
    if (proxyUrl) {
      headers.set("x-target-url", target);
      return fetch(proxyUrl, { ...init, headers });
    }
    return fetch(input, { ...init, headers });
  };
}

/** Monta o contexto do bot usando uma saída (IP real) do pool. */
export function ctxFor(region: string, settings: AppSettings, out: Outbound): BotCtx {
  return makeCtx({
    f: makeFetch(out.ip, out.proxyUrl),
    release: settings.releaseVersion,
    region,
    nickPrefix: settings.nickMode === "prefix" ? settings.nickPrefix : "",
  });
}

export async function makeBotCtx(region: string, settings: AppSettings, ip?: string) {
  const out = ip
    ? ({ id: null, ip, port: 0, scheme: "direct", proxyUrl: null } satisfies Outbound)
    : await takeOutbound(region);
  return { ctx: ctxFor(region, settings, out), usedIp: out.ip, outbound: out };
}

/* ------------------------------------------------------------------ */
/* Carteira / créditos                                                 */
/* ------------------------------------------------------------------ */

const today = () => new Date(Date.now() - 3 * 3600 * 1000).toISOString().slice(0, 10);

export async function isBanned(userId: string) {
  const { data } = await supabaseAdmin.from("bans").select("reason").eq("user_id", userId).maybeSingle();
  return data ? { banned: true as const, reason: data.reason } : { banned: false as const, reason: "" };
}

export async function loadWallet(userId: string, ip: string) {
  await supabaseAdmin
    .from("credits")
    .update({ free_credits: 1, last_reset: today(), updated_at: new Date().toISOString() })
    .eq("user_id", userId)
    .eq("ip_blocked", false)
    .lt("last_reset", today());
  await supabaseAdmin
    .from("credits")
    .update({ free_credits: 0, last_reset: today(), updated_at: new Date().toISOString() })
    .eq("user_id", userId)
    .eq("ip_blocked", true)
    .lt("last_reset", today());

  const { data: lock } = await supabaseAdmin.from("ip_locks").select("user_id").eq("ip", ip).maybeSingle();
  if (!lock) {
    await supabaseAdmin.from("ip_locks").insert({ ip, user_id: userId });
  } else if (lock.user_id && lock.user_id !== userId) {
    await supabaseAdmin
      .from("credits")
      .update({ ip_blocked: true, free_credits: 0, updated_at: new Date().toISOString() })
      .eq("user_id", userId);
  }

  const { data: credits } = await supabaseAdmin
    .from("credits")
    .select("free_credits, paid_credits, ip_blocked")
    .eq("user_id", userId)
    .maybeSingle();

  const settings = await loadSettings();
  const free = credits?.free_credits ?? 0;
  const paid = credits?.paid_credits ?? 0;
  const ban = await isBanned(userId);
  return {
    freeCredits: free,
    paidCredits: paid,
    total: free + paid,
    ipBlocked: Boolean(credits?.ip_blocked),
    visitsAvailable: (free + paid) * settings.visitsPerCredit,
    visitsPerCredit: settings.visitsPerCredit,
    maxVisitsPerJob: settings.maxVisitsPerJob,
    banned: ban.banned,
    banReason: ban.reason,
  };
}

async function spendCredits(userId: string, credits: number) {
  const { data } = await supabaseAdmin
    .from("credits")
    .select("free_credits, paid_credits")
    .eq("user_id", userId)
    .maybeSingle();
  const paid = data?.paid_credits ?? 0;
  const free = data?.free_credits ?? 0;
  if (paid + free < credits) return false;
  const paidSpend = Math.min(paid, credits);
  const freeSpend = credits - paidSpend;
  await supabaseAdmin
    .from("credits")
    .update({
      paid_credits: paid - paidSpend,
      free_credits: Math.max(0, free - freeSpend),
      updated_at: new Date().toISOString(),
    })
    .eq("user_id", userId);
  return true;
}

async function refundCredits(userId: string, credits: number) {
  if (credits <= 0) return;
  const { data } = await supabaseAdmin.from("credits").select("paid_credits").eq("user_id", userId).maybeSingle();
  await supabaseAdmin
    .from("credits")
    .update({ paid_credits: (data?.paid_credits ?? 0) + credits, updated_at: new Date().toISOString() })
    .eq("user_id", userId);
}

/* ------------------------------------------------------------------ */
/* Consulta de perfil                                                  */
/* ------------------------------------------------------------------ */

export async function runLookup(uid: string, region: string) {
  const settings = await loadSettings();
  let lastError = "Não foi possível abrir o perfil";
  for (let attempt = 0; attempt < 4; attempt++) {
    const out = await takeOutbound(region || settings.defaultRegion);
    const ctx = ctxFor(region || settings.defaultRegion, settings, out);
    try {
      const session = await createBotSession(ctx);
      const res = await personalShow(uid, session, ctx);
      if (res.ok && res.data) {
        void reportOutbound(out, true);
        return { ok: true as const, error: null, player: parsePlayer(res.data), ipLabel: out.ip };
      }
      void reportOutbound(out, false);
      lastError = res.error ?? lastError;
    } catch (e) {
      void reportOutbound(out, false);
      lastError = e instanceof Error ? e.message : String(e);
    }
  }
  return { ok: false as const, error: lastError, player: null as PlayerInfo | null, ipLabel: "" };
}

/** Consulta uma GUILDA pelo ID (nome, nível, membros...). */
export async function runGuildLookup(clanId: string, region: string) {
  const settings = await loadSettings();
  let lastError = "Não foi possível abrir a guilda";
  for (let attempt = 0; attempt < 4; attempt++) {
    const out = await takeOutbound(region || settings.defaultRegion);
    const ctx = ctxFor(region || settings.defaultRegion, settings, out);
    try {
      const session = await createBotSession(ctx);
      const res = await clanMainPageInfo(clanId, session, ctx);
      if (res.ok && res.data) {
        void reportOutbound(out, true);
        return { ok: true as const, error: null, clan: parseClan(res.data, clanId), ipLabel: out.ip };
      }
      void reportOutbound(out, false);
      lastError = res.error ?? lastError;
    } catch (e) {
      void reportOutbound(out, false);
      lastError = e instanceof Error ? e.message : String(e);
    }
  }
  return { ok: false as const, error: lastError, clan: null as ClanInfo | null, ipLabel: "" };
}


/* ------------------------------------------------------------------ */
/* Jobs em segundo plano                                               */
/* ------------------------------------------------------------------ */

export async function createJob(args: {
  userId: string;
  uid: string;
  amount: number;
  region: string;
  threads?: number;
  mode?: JobMode;
}) {
  const settings = await loadSettings();
  const ban = await isBanned(args.userId);
  if (ban.banned) return { ok: false as const, error: `Conta banida: ${ban.reason}`, jobId: null };
  if (settings.maintenanceEnabled) return { ok: false as const, error: "Sistema em manutenção", jobId: null };

  const mode: JobMode =
    args.mode === "friend" ? "friend" : args.mode === "guild" ? "guild" : "visit";
  const limit =
    mode === "friend"
      ? settings.maxFriendsPerJob
      : mode === "guild"
        ? settings.maxGuildsPerJob
        : settings.maxVisitsPerJob;
  const perCredit =
    mode === "friend"
      ? settings.friendsPerCredit
      : mode === "guild"
        ? settings.guildsPerCredit
        : settings.visitsPerCredit;
  const amount = Math.min(args.amount, limit);
  const needed = Math.ceil(amount / Math.max(1, perCredit));
  const threads = Math.min(settings.maxThreads, Math.max(1, args.threads ?? 1), amount);

  const table = tableFor(mode);

  // Um envio por vez POR SERVIÇO: os três serviços podem rodar em paralelo.
  const { data: running } = await jobs(table)
    .select("id")
    .eq("user_id", args.userId)
    .in("status", ["queued", "running"])
    .limit(1);
  if (running && running.length) {
    return {
      ok: false as const,
      error:
        mode === "friend"
          ? "Você já tem um envio de pedidos rodando."
          : mode === "guild"
            ? "Você já tem um envio de pedidos de guilda rodando."
            : "Você já tem um envio de visitas rodando.",
      jobId: running[0]!.id as string,
    };

  }

  const paid = await spendCredits(args.userId, needed);
  if (!paid) return { ok: false as const, error: `Você precisa de ${needed} crédito(s).`, jobId: null };

  const region = (args.region || settings.defaultRegion).toUpperCase();
  const { data, error } = await jobs(table)
    .insert({
      user_id: args.userId,
      target_uid: args.uid,
      requested: amount,
      credits_spent: needed,
      status: "queued",
      mode,
      region,
      threads,
      thread_stats: emptyThreadStats(threads, region),
      nick_prefix: settings.nickMode === "prefix" ? settings.nickPrefix : "",
      current_ip: generateIp(region),
    })
    .select("id")
    .single();
  if (error || !data) {
    await refundCredits(args.userId, needed);
    return { ok: false as const, error: "Não foi possível criar o envio", jobId: null };
  }
  return { ok: true as const, error: null, jobId: data.id as string };
}

export type ThreadStat = {
  n: number;
  ip: string;
  sent: number;
  failed: number;
  rotations: number;
  status: string;
};

function emptyThreadStats(threads: number, region: string): ThreadStat[] {
  return Array.from({ length: threads }, (_, i) => ({
    n: i + 1,
    ip: generateIp(region),
    sent: 0,
    failed: 0,
    rotations: 0,
    status: "aguardando",
  }));
}

const TICK_BUDGET_MS = 20_000;
const FLUSH_MS = 300;

/**
 * Processa um pedaço do job usando várias threads em paralelo — cada thread com
 * o próprio IP, trocando de IP sozinha quando dá erro. Nunca envia mais do que
 * o total pedido. Retorna true se ainda falta trabalho.
 */
export async function tickJob(jobId: string): Promise<{ more: boolean }> {
  const started = Date.now();
  const settings = await loadSettings();

  const table = await resolveTable(jobId);
  const { data: job } = await jobs(table).select("*").eq("id", jobId).maybeSingle();
  if (!job || job.status === "done" || job.status === "failed" || job.status === "canceled") return { more: false };

  const mode: JobMode = modeOf(table);

  const threadCount = Math.min(
    settings.maxThreads,
    Math.max(1, job.threads ?? 1),
    Math.max(1, job.requested - job.sent),
  );

  await jobs(table)
    .update({
      status: "running",
      threads: threadCount,
      started_at: job.started_at ?? new Date().toISOString(),
      last_tick_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("id", jobId);

  let sent = job.sent;
  let failed = job.failed;
  let claimed = job.sent; // vagas reservadas: garante a contagem exata
  let rotations = job.ip_rotations;
  let player = job.player as unknown as PlayerInfo | ClanInfo | null;
  let lastError: string | null = job.last_error;
  let canceled = false;
  let terminalFailure = false;

  const previous = (job.thread_stats ?? []) as unknown as ThreadStat[];
  // uma saída real (IP) por thread — vindas do pool da região
  const outbounds = await takeOutbounds(job.region, threadCount);
  const stats: ThreadStat[] = Array.from({ length: threadCount }, (_, i) => {
    const old = previous[i];
    return {
      n: i + 1,
      ip: outbounds[i]?.ip ?? old?.ip ?? fallbackIp(job.region),
      sent: old?.sent ?? 0,
      failed: old?.failed ?? 0,
      rotations: old?.rotations ?? 0,
      status: "rodando",
    };
  });

  const flush = async () => {
    await jobs(table)
      .update({
        sent,
        failed,
        ip_rotations: rotations,
        current_ip: stats[0]?.ip ?? job.current_ip,
        thread_stats: JSON.parse(JSON.stringify(stats)),
        last_error: lastError,
        player: player ? JSON.parse(JSON.stringify(player)) : null,
        last_tick_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("id", jobId);
  };

  const flusher = setInterval(() => {
    void flush();
  }, FLUSH_MS);

  const cancelWatcher = setInterval(() => {
    void jobs(table)
      .select("status")
      .eq("id", jobId)
      .maybeSingle()
      .then(({ data }) => {
        if (data?.status === "canceled") canceled = true;
      });
  }, 1_500);

  const maxFailures = job.requested * 4 + 20;

  const runThread = async (slot: number) => {
    const stat = stats[slot]!;
    let out: Outbound = outbounds[slot] ?? {
      id: null,
      ip: stat.ip,
      port: 0,
      scheme: "direct",
      proxyUrl: null,
    };
    stat.ip = out.ip;
    while (!canceled && !terminalFailure && Date.now() - started < TICK_BUDGET_MS && failed < maxFailures) {
      if (claimed >= job.requested) break;
      claimed++; // reserva a vaga antes de tentar (nunca passa do pedido)
      let ok = false;
      try {
        const ctx = ctxFor(job.region, settings, out);
        const session = await createBotSession(ctx);
        if (mode === "guild") {
          // pedido de guilda: protobuf { 1: clan_id } (igual à captura RequestJoinClan)
          const res = await requestJoinClan(job.target_uid, session, ctx);
          if (res.ok) {
            ok = true;
            lastError = null;
            if (!player) {
              const info = await clanMainPageInfo(job.target_uid, session, ctx).catch(() => null);
              if (info?.ok && info.data) player = parseClan(info.data, job.target_uid);
            }
          } else {
            lastError = `HTTP ${res.status}: ${res.error ?? "falha"}`;
            if (String(res.error ?? "").includes("CLAN_IS_FULL")) terminalFailure = true;
          }
        } else if (mode === "friend") {
          // pedido de amizade: protobuf { 1: self, 2: alvo, 3: 11 } (igual à captura)
          const res = await requestAddingFriend(job.target_uid, session, ctx);
          if (res.ok) {
            ok = true;
            lastError = null;
            if (!player) {
              const show = await personalShow(job.target_uid, session, ctx).catch(() => null);
              if (show?.ok && show.data) player = parsePlayer(show.data);
            }
          } else {
            lastError = `HTTP ${res.status}: ${res.error ?? "falha"}`;
          }
        } else {
          const res = await personalShow(job.target_uid, session, ctx);
          if (res.ok && res.data) {
            ok = true;
            if (!player) player = parsePlayer(res.data);
            lastError = null;
          } else {
            lastError = `HTTP ${res.status}: ${res.error ?? "falha"}`;
          }
        }

      } catch (e) {
        lastError = e instanceof Error ? e.message : String(e);
      }


      if (ok) {
        sent++;
        stat.sent++;
        void reportOutbound(out, true);
      } else {
        claimed--; // devolve a vaga: outra tentativa vai cobrir esta visita
        failed++;
        stat.failed++;
        if (terminalFailure) break;
        // IP bloqueado/queimado: descarta e pega outro do pool na hora
        void reportOutbound(out, false);
        if (settings.rotateIpOnFail) {
          const [next] = await takeOutbounds(job.region, 1);
          out = next ?? { id: null, ip: fallbackIp(job.region), port: 0, scheme: "direct", proxyUrl: null };
          stat.ip = out.ip;
          stat.rotations++;
          rotations++;
        }
      }
    }
    stat.status = canceled ? "cancelada" : sent >= job.requested ? "concluída" : "pausada";
  };

  try {
    await Promise.all(stats.map((_, i) => runThread(i)));
  } finally {
    clearInterval(flusher);
    clearInterval(cancelWatcher);
    await flush();
  }

  if (canceled) {
    await finalizeJob(table, jobId, "canceled", { sent, failed, requested: job.requested, creditsSpent: job.credits_spent, userId: job.user_id, mode }, settings);
    return { more: false };
  }

  const finished = sent >= job.requested || failed >= maxFailures || terminalFailure;
  if (finished) {
    await finalizeJob(
      table,
      jobId,
      sent > 0 ? "done" : "failed",
      { sent, failed, requested: job.requested, creditsSpent: job.credits_spent, userId: job.user_id, mode },
      settings,
    );
    return { more: false };
  }
  return { more: true };
}

/** Fecha o job: devolve o crédito do que não foi entregue. */
async function finalizeJob(
  table: JobTable,
  jobId: string,
  status: string,
  info: {
    sent: number;
    failed: number;
    requested: number;
    creditsSpent: number;
    userId: string;
    mode?: JobMode;
  },
  settings: AppSettings,
) {
  const perCredit =
    info.mode === "friend"
      ? Math.max(1, settings.friendsPerCredit)
      : info.mode === "guild"
        ? Math.max(1, settings.guildsPerCredit)
        : Math.max(1, settings.visitsPerCredit);

  const usedCredits = Math.ceil(Math.max(info.sent, 0) / perCredit);
  const giveBack = settings.autoRefund ? Math.max(0, info.creditsSpent - usedCredits) : 0;
  if (giveBack > 0) await refundCredits(info.userId, giveBack);
  await jobs(table)
    .update({
      status,
      sent: info.sent,
      failed: info.failed,
      credits_spent: info.creditsSpent - giveBack,
      refunded_credits: giveBack,
      refunded_visits: Math.max(0, info.requested - info.sent),
      finished_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("id", jobId);
}

export async function getJob(jobId: string, userId: string | null) {
  const table = await resolveTable(jobId);
  const q = jobs(table).select("*").eq("id", jobId);
  const { data } = await (userId ? q.eq("user_id", userId) : q).maybeSingle();
  if (!data) return null;
  return {
    id: data.id,
    uid: data.target_uid,
    mode: (data.mode === "friend" ? "friend" : data.mode === "guild" ? "guild" : "visit") as JobMode,
    requested: data.requested,
    sent: data.sent,
    failed: data.failed,
    status: data.status,
    region: data.region,
    currentIp: data.current_ip,
    ipRotations: data.ip_rotations,
    threads: data.threads,
    threadStats: (data.thread_stats ?? []) as unknown as ThreadStat[],
    refundedCredits: data.refunded_credits,
    refundedVisits: data.refunded_visits,
    creditsSpent: data.credits_spent,
    lastError: data.last_error,
    player: data.player as unknown as PlayerInfo | null,
    clan: (data.mode === "guild" ? data.player : null) as unknown as ClanInfo | null,

    createdAt: data.created_at,
    startedAt: data.started_at,
    finishedAt: data.finished_at,
  };
}


export async function cancelJob(jobId: string, userId: string) {
  const table = await resolveTable(jobId);
  await jobs(table)
    .update({ status: "canceled", finished_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq("id", jobId)
    .eq("user_id", userId)
    .in("status", ["queued", "running"]);
  return { ok: true as const };
}

/** Envio ativo do usuário em um dos serviços. */
export async function activeJobFor(userId: string, mode: JobMode = "visit") {
  const { data } = await jobs(tableFor(mode))
    .select("id")
    .eq("user_id", userId)
    .in("status", ["queued", "running"])
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data?.id ?? null;
}

const JOB_COLS =
  "id, target_uid, mode, requested, sent, failed, status, region, created_at, threads, refunded_credits, refunded_visits, credits_spent";

/** Histórico de um serviço só (visitas OU pedidos). */
export async function listJobs(userId: string, mode: JobMode = "visit") {
  const { data } = await jobs(tableFor(mode))
    .select(JOB_COLS)
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(20);
  return data ?? [];
}

/** Reencaminha jobs parados dos TRÊS serviços (cron + após cada tick). */
export async function stalledJobs() {
  const cutoff = new Date(Date.now() - 45_000).toISOString();
  const pick = async (table: JobTable) => {
    const { data } = await jobs(table)
      .select("id")
      .in("status", ["queued", "running"])
      .lt("updated_at", cutoff)
      .limit(10);
    return (data ?? []).map((d) => d.id as string);
  };
  const lists = await Promise.all(ALL_JOB_TABLES.map((t) => pick(t)));
  return lists.flat();
}


/** Diz se um envio deixou de dar sinal de vida (worker caiu). */
export async function isStalled(jobId: string, seconds = 12) {
  const table = await resolveTable(jobId);
  const { data } = await jobs(table)
    .select("status, last_tick_at, updated_at")
    .eq("id", jobId)
    .maybeSingle();
  if (!data) return false;
  if (data.status !== "running" && data.status !== "queued") return false;
  const last = new Date(data.last_tick_at ?? data.updated_at ?? 0).getTime();
  return Date.now() - last > seconds * 1000;
}

/* ------------------------------------------------------------------ */
/* Admin                                                               */
/* ------------------------------------------------------------------ */

export async function grantCredits(email: string, amount: number) {
  const { data: profile } = await supabaseAdmin.from("profiles").select("id").eq("email", email).maybeSingle();
  if (!profile) return { ok: false as const, error: "Usuário não encontrado" };
  const { data: current } = await supabaseAdmin
    .from("credits")
    .select("paid_credits")
    .eq("user_id", profile.id)
    .maybeSingle();
  await supabaseAdmin.from("credits").upsert({
    user_id: profile.id,
    paid_credits: Math.max(0, (current?.paid_credits ?? 0) + amount),
    updated_at: new Date().toISOString(),
  });
  return { ok: true as const, error: null };
}

export async function setBan(userId: string, banned: boolean, reason: string, adminId: string) {
  if (banned) {
    await supabaseAdmin.from("bans").upsert({ user_id: userId, reason, banned_by: adminId });
    for (const table of ALL_JOB_TABLES) {
      await jobs(table)
        .update({ status: "canceled", updated_at: new Date().toISOString() })
        .eq("user_id", userId)
        .in("status", ["queued", "running"]);
    }
  } else {
    await supabaseAdmin.from("bans").delete().eq("user_id", userId);
  }
  return { ok: true as const };
}

export async function listUsers() {
  const { data: profiles } = await supabaseAdmin
    .from("profiles")
    .select("id, email, username, created_at")
    .order("created_at", { ascending: false })
    .limit(300);
  const { data: credits } = await supabaseAdmin
    .from("credits")
    .select("user_id, free_credits, paid_credits, ip_blocked");
  const { data: bans } = await supabaseAdmin.from("bans").select("user_id, reason");
  const { data: roles } = await supabaseAdmin.from("user_roles").select("user_id, role");
  const map = new Map((credits ?? []).map((c) => [c.user_id, c]));
  const banMap = new Map((bans ?? []).map((b) => [b.user_id, b.reason]));
  const adminSet = new Set((roles ?? []).filter((r) => r.role === "admin").map((r) => r.user_id));
  return (profiles ?? []).map((p) => ({
    id: p.id,
    email: p.email,
    username: p.username,
    createdAt: p.created_at,
    freeCredits: map.get(p.id)?.free_credits ?? 0,
    paidCredits: map.get(p.id)?.paid_credits ?? 0,
    ipBlocked: map.get(p.id)?.ip_blocked ?? false,
    banned: banMap.has(p.id),
    banReason: banMap.get(p.id) ?? "",
    isAdmin: adminSet.has(p.id),
  }));
}

export async function saveSettings(patch: Record<string, unknown>) {
  await supabaseAdmin
    .from("app_settings")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", 1);
  return loadSettings();
}

/** Números do painel admin, SEMPRE separados por serviço. */
export async function adminStats() {
  const { count: users } = await supabaseAdmin.from("profiles").select("id", { count: "exact", head: true });

  const per = async (table: JobTable) => {
    const { data } = await jobs(table).select("sent, failed, status, requested");
    const rows = data ?? [];
    return {
      jobs: rows.length,
      sent: rows.reduce((a, b) => a + (b.sent ?? 0), 0),
      failed: rows.reduce((a, b) => a + (b.failed ?? 0), 0),
      requested: rows.reduce((a, b) => a + (b.requested ?? 0), 0),
      running: rows.filter((j) => j.status === "running" || j.status === "queued").length,
      done: rows.filter((j) => j.status === "done").length,
    };
  };

  const [visits, friends, guilds] = await Promise.all([
    per("visit_jobs"),
    per("friend_jobs"),
    per("guild_jobs"),
  ]);
  return {
    users: users ?? 0,
    visits,
    friends,
    guilds,
    // totais gerais (soma dos três serviços)
    jobs: visits.jobs + friends.jobs + guilds.jobs,
    sent: visits.sent + friends.sent + guilds.sent,
    failed: visits.failed + friends.failed + guilds.failed,
    running: visits.running + friends.running + guilds.running,
  };

}

/* ------------------------------------------------------------------ */
/* Aba de atualizações (changelog público)                             */
/* ------------------------------------------------------------------ */

export type AppUpdate = {
  id: string;
  title: string;
  body: string;
  version: string;
  kind: string;
  succeeded: boolean;
  published: boolean;
  createdAt: string;
};

function mapUpdate(row: Record<string, unknown>): AppUpdate {
  return {
    id: String(row["id"]),
    title: String(row["title"] ?? ""),
    body: String(row["body"] ?? ""),
    version: String(row["version"] ?? ""),
    kind: String(row["kind"] ?? "melhoria"),
    succeeded: row["succeeded"] !== false,
    published: Boolean(row["published"]),
    createdAt: String(row["created_at"] ?? ""),
  };
}

export async function listUpdates(includeDrafts: boolean): Promise<AppUpdate[]> {
  let q = supabaseAdmin.from("app_updates").select("*").order("created_at", { ascending: false }).limit(60);
  if (!includeDrafts) q = q.eq("published", true);
  const { data } = await q;
  return (data ?? []).map((d) => mapUpdate(d as Record<string, unknown>));
}

export async function saveUpdate(input: {
  id?: string | null | undefined;
  title: string;
  body: string;
  version: string;
  kind: string;
  succeeded: boolean;
  published: boolean;
}) {
  const row = {
    title: input.title,
    body: input.body,
    version: input.version,
    kind: input.kind,
    succeeded: input.succeeded,
    published: input.published,
  };
  if (input.id) {
    await supabaseAdmin.from("app_updates").update(row).eq("id", input.id);
  } else {
    await supabaseAdmin.from("app_updates").insert(row);
  }
  return listUpdates(true);
}

export async function deleteUpdate(id: string) {
  await supabaseAdmin.from("app_updates").delete().eq("id", id);
  return listUpdates(true);
}

/** Lista de contas banidas para a tela pública de banimentos. */
export async function listBans() {
  const { data } = await supabaseAdmin
    .from("bans")
    .select("user_id, reason, banned_at")
    .order("banned_at", { ascending: false })
    .limit(100);
  const ids = (data ?? []).map((b) => b.user_id);
  const { data: profiles } = ids.length
    ? await supabaseAdmin.from("profiles").select("id, username, email").in("id", ids)
    : { data: [] as Array<{ id: string; username: string | null; email: string | null }> };
  const map = new Map((profiles ?? []).map((p) => [p.id, p]));
  return (data ?? []).map((b) => {
    const p = map.get(b.user_id);
    const label = p?.username || (p?.email ? maskEmail(p.email) : "usuário");
    return { id: b.user_id, label, reason: b.reason as string, createdAt: b.banned_at as string };
  });
}

function maskEmail(email: string) {
  const [name, domain] = email.split("@");
  if (!name || !domain) return "usuário";
  const head = name.slice(0, 2);
  return `${head}${"*".repeat(Math.max(2, name.length - 2))}@${domain}`;
}
