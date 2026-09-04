import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

/** Configuração pública (contato, tema, manutenção). */
export const getPublicConfig = createServerFn({ method: "GET" }).handler(async () => {
  const { loadSettings, REGION_LABELS } = await import("./ff-runner.server");
  const s = await loadSettings();
  return {
    whatsapp: s.whatsapp,
    maxThreads: s.maxThreads,
    maintenance: s.maintenanceEnabled,
    maintenanceTitle: s.maintenanceTitle,
    maintenanceMessage: s.maintenanceMessage,
    maintenanceTheme: s.maintenanceTheme,
    panelTheme: s.panelTheme,
    indusTheme: s.indusTheme,
    releaseVersion: s.releaseVersion,
    visitsPerCredit: s.visitsPerCredit,
    maxVisitsPerJob: s.maxVisitsPerJob,
    friendsPerCredit: s.friendsPerCredit,
    maxFriendsPerJob: s.maxFriendsPerJob,
    guildsPerCredit: s.guildsPerCredit,
    maxGuildsPerJob: s.maxGuildsPerJob,
    accountsPerCredit: s.accountsPerCredit,
    maxAccountsPerJob: s.maxAccountsPerJob,

    defaultRegion: s.defaultRegion,
    nickMode: s.nickMode,
    nickPrefix: s.nickPrefix,
    regions: REGION_LABELS,
    autoRefund: s.autoRefund,
  };
});

/** IP residencial de quem acessa + IP de saída do servidor. */
export const getNetworkInfo = createServerFn({ method: "GET" }).handler(async () => {
  let serverIp = "desconhecido";
  try {
    const r = await fetch("https://api.ipify.org?format=json");
    serverIp = ((await r.json()) as { ip?: string }).ip ?? serverIp;
  } catch {
    /* offline */
  }
  return { clientIp: (await import("./ff-web.server")).clientIp(), serverIp, country: (await import("./ff-web.server")).clientCountry() };
});

/** Consulta o perfil (nome, level, xp...). */
export const lookupPlayer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ uid: z.string().regex(/^\d{6,15}$/), region: z.string().optional() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { rateLimit, clientIp } = await import("./security.server");
    const perUser = await rateLimit(`lookup:user:${context.userId}`, 30, 60, 60);
    if (!perUser.allowed) return { ok: false, error: "Muitas consultas seguidas. Aguarde um pouco." } as never;
    const perIp = await rateLimit(`lookup:ip:${clientIp()}`, 60, 60, 120);
    if (!perIp.allowed) return { ok: false, error: "Muitas consultas deste IP. Aguarde um pouco." } as never;
    const { runLookup } = await import("./ff-runner.server");
    return runLookup(data.uid, data.region ?? "BR");
  });

/** Consulta uma guilda pelo ID (nome, nível, membros). */
export const lookupGuild = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ clanId: z.string().regex(/^\d{6,15}$/), region: z.string().optional() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { rateLimit, clientIp } = await import("./security.server");
    const perUser = await rateLimit(`guild:user:${context.userId}`, 30, 60, 60);
    if (!perUser.allowed) return { ok: false, error: "Muitas consultas seguidas. Aguarde um pouco.", clan: null };
    const perIp = await rateLimit(`guild:ip:${clientIp()}`, 60, 60, 120);
    if (!perIp.allowed) return { ok: false, error: "Muitas consultas deste IP. Aguarde um pouco.", clan: null };
    const { runGuildLookup } = await import("./ff-runner.server");
    return runGuildLookup(data.clanId, data.region ?? "BR");
  });


/** Cria um envio de visitas que roda no servidor (pode fechar o site). */
export const startVisitJob = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        uid: z.string().regex(/^\d{6,15}$/),
        amount: z.number().int().min(1).max(5000),
        region: z.string().min(2).max(10),
        threads: z.number().int().min(1).max(50).optional(),
        mode: z.enum(["visit", "friend", "guild"]).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { rateLimit, clientIp, logSecurity } = await import("./security.server");
    const perUser = await rateLimit(`job:user:${context.userId}`, 12, 3_600, 1_800);
    if (!perUser.allowed) return { ok: false, error: "Limite de envios por hora atingido. Tente mais tarde." };
    const perIp = await rateLimit(`job:ip:${clientIp()}`, 20, 3_600, 1_800);
    if (!perIp.allowed) {
      await logSecurity("job_ip_limit", { ip: clientIp(), userId: context.userId });
      return { ok: false, error: "Muitos envios deste IP. Tente mais tarde." };
    }
    const { createJob } = await import("./ff-runner.server");
    const r = await createJob({
      userId: context.userId,
      uid: data.uid,
      amount: data.amount,
      region: data.region,
      threads: data.threads ?? 1,
      mode: data.mode ?? "visit",
    });
    if (r.ok && r.jobId) {
      try {
        await (await import("./ff-web.server")).kickWorker(r.jobId);
      } catch {
        // O job já existe e será retomado pelo polling da tela; não cobre novamente.
      }
    }
    return r;
  });

/** Estado ao vivo de um envio. */
export const getJobStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ jobId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { getJob, isStalled } = await import("./ff-runner.server");
    const job = await getJob(data.jobId, context.userId);
    // Se o worker do servidor parou (deploy, timeout...), reacende na hora:
    // assim a contagem continua subindo sem precisar sair e voltar na aba.
    if (job && (job.status === "running" || job.status === "queued") && (await isStalled(data.jobId))) {
      try {
        await (await import("./ff-web.server")).kickWorker(data.jobId);
      } catch {
        // A próxima consulta tenta novamente; o estado do job continua preservado.
      }
    }
    return job;
  });

/** Envios ativos do usuário (visitas, pedidos e guilda — cada um no seu lugar). */
export const getActiveJob = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { activeJobFor, getJob, listJobs } = await import("./ff-runner.server");
    const [visitId, friendId, guildId] = await Promise.all([
      activeJobFor(context.userId, "visit"),
      activeJobFor(context.userId, "friend"),
      activeJobFor(context.userId, "guild"),
    ]);
    const [activeVisit, activeFriend, activeGuild, visitHistory, friendHistory, guildHistory] = await Promise.all([
      visitId ? getJob(visitId, context.userId) : null,
      friendId ? getJob(friendId, context.userId) : null,
      guildId ? getJob(guildId, context.userId) : null,
      listJobs(context.userId, "visit"),
      listJobs(context.userId, "friend"),
      listJobs(context.userId, "guild"),
    ]);
    const { kickWorker } = await import("./ff-web.server");
    if (visitId) await kickWorker(visitId);
    if (friendId) await kickWorker(friendId);
    if (guildId) await kickWorker(guildId);
    return {
      active: activeVisit ?? activeFriend ?? activeGuild,
      activeVisit,
      activeFriend,
      activeGuild,
      visitHistory,
      friendHistory,
      guildHistory,
      history: [...visitHistory, ...friendHistory, ...guildHistory].sort((a, b) =>
        String(b.created_at).localeCompare(String(a.created_at)),
      ),
    };
  });


export const cancelVisitJob = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ jobId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { cancelJob } = await import("./ff-runner.server");
    return cancelJob(data.jobId, context.userId);
  });

/** Saldo do usuário + estado do bloqueio por IP. */
export const getWallet = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { loadWallet } = await import("./ff-runner.server");
    return loadWallet(context.userId, (await import("./ff-web.server")).clientIp());
  });

/* ---------------------------- Admin ---------------------------- */

export const adminGrantCredits = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ email: z.string().email(), amount: z.number().int().min(-10000).max(10000) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { assertAdmin } = await import("./ff-web.server");
    await assertAdmin(context);
    const { grantCredits } = await import("./ff-runner.server");
    return grantCredits(data.email, data.amount);
  });

export const adminListUsers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { assertAdmin } = await import("./ff-web.server");
    await assertAdmin(context);
    const { listUsers, adminStats } = await import("./ff-runner.server");
    return { users: await listUsers(), stats: await adminStats() };
  });

export const adminSetBan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({ userId: z.string().uuid(), banned: z.boolean(), reason: z.string().max(300).optional() })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { assertAdmin } = await import("./ff-web.server");
    await assertAdmin(context);
    const { setBan } = await import("./ff-runner.server");
    return setBan(data.userId, data.banned, data.reason || "Violação das regras", context.userId);
  });

export const adminSaveSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        maintenance_enabled: z.boolean().optional(),
        maintenance_title: z.string().max(120).optional(),
        maintenance_message: z.string().max(500).optional(),
        maintenance_theme: z.record(z.string(), z.string()).optional(),
        panel_theme: z.record(z.string(), z.string()).optional(),
        indus_theme: z.record(z.string(), z.string()).optional(),
        release_version: z.string().min(2).max(20).optional(),
        visits_per_credit: z.number().int().min(1).max(1000).optional(),
        max_visits_per_job: z.number().int().min(1).max(10000).optional(),
        friends_per_credit: z.number().int().min(1).max(1000).optional(),
        max_friends_per_job: z.number().int().min(1).max(100000).optional(),
        guilds_per_credit: z.number().int().min(1).max(1000).optional(),
        max_guilds_per_job: z.number().int().min(1).max(100000).optional(),
        accounts_per_credit: z.number().int().min(1).max(1000).optional(),
        max_accounts_per_job: z.number().int().min(1).max(200).optional(),

        nick_mode: z.enum(["random", "prefix"]).optional(),
        nick_prefix: z.string().max(12).optional(),
        default_region: z.string().min(2).max(10).optional(),
        rotate_ip_on_fail: z.boolean().optional(),
        max_threads: z.number().int().min(1).max(50).optional(),
        whatsapp: z.string().max(30).optional(),
        auto_refund: z.boolean().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { assertAdmin } = await import("./ff-web.server");
    await assertAdmin(context);
    const { saveSettings } = await import("./ff-runner.server");
    return saveSettings(data);
  });

export const adminGetSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { assertAdmin } = await import("./ff-web.server");
    await assertAdmin(context);
    const { loadSettings } = await import("./ff-runner.server");
    return loadSettings();
  });

/* ------------------------- Atualizações ------------------------- */

/** Changelog público (aba "Atualizações"). */
export const listPublicUpdates = createServerFn({ method: "GET" }).handler(async () => {
  const { listUpdates } = await import("./ff-runner.server");
  return listUpdates(false);
});

/** Lista pública de contas banidas (sem dados sensíveis). */
export const listPublicBans = createServerFn({ method: "GET" }).handler(async () => {
  const { listBans } = await import("./ff-runner.server");
  return listBans();
});

export const adminListUpdates = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { assertAdmin } = await import("./ff-web.server");
    await assertAdmin(context);
    const { listUpdates } = await import("./ff-runner.server");
    return listUpdates(true);
  });

export const adminSaveUpdate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        id: z.string().uuid().nullable().optional(),
        title: z.string().min(2).max(120),
        body: z.string().max(4000),
        version: z.string().max(20),
        kind: z.enum(["novidade", "melhoria", "correcao", "aviso"]),
        succeeded: z.boolean(),
        published: z.boolean(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { assertAdmin } = await import("./ff-web.server");
    await assertAdmin(context);
    const { saveUpdate } = await import("./ff-runner.server");
    return saveUpdate(data);
  });

export const adminDeleteUpdate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { assertAdmin } = await import("./ff-web.server");
    await assertAdmin(context);
    const { deleteUpdate } = await import("./ff-runner.server");
    return deleteUpdate(data.id);
  });

/* ---------------------------- TCP ---------------------------- */

/** Liga N contas de verdade (login completo + servidores reais). */
export const startTcpJob = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        accounts: z.number().int().min(1).max(200),
        region: z.string().min(2).max(10),
        threads: z.number().int().min(1).max(50),
        fixedUid: z.string().regex(/^\d{6,15}$/).or(z.literal("")),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { rateLimit } = await import("./security.server");
    const perUser = await rateLimit(`tcp:user:${context.userId}`, 10, 3_600, 1_800);
    if (!perUser.allowed) return { ok: false, error: "Limite de ativações por hora atingido.", jobId: null };
    const { createTcpJob } = await import("./ff-tcp.server");
    const r = await createTcpJob({
      userId: context.userId,
      accounts: data.accounts,
      region: data.region,
      threads: data.threads,
      fixedUid: data.fixedUid,
    });
    if (r.ok && r.jobId) {
      try {
        await (await import("./ff-web.server")).kickWorker(r.jobId, "tcp");
      } catch {
        // o polling da tela reacende
      }
    }
    return r;
  });

/** Estado ao vivo das contas TCP. */
export const getTcpJob = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ jobId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { getTcpJob: read, isTcpStalled } = await import("./ff-tcp.server");
    const job = await read(data.jobId, context.userId);
    if (job && (job.status === "running" || job.status === "queued") && (await isTcpStalled(data.jobId))) {
      try {
        await (await import("./ff-web.server")).kickWorker(data.jobId, "tcp");
      } catch {
        // tenta de novo no próximo polling
      }
    }
    return job;
  });

/** Job TCP mais recente + histórico. */
export const getTcpOverview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { activeTcpJob, getTcpJob: read, listTcpJobs, listTcpCommands } = await import("./ff-tcp.server");
    const id = await activeTcpJob(context.userId);
    const job = id ? await read(id, context.userId) : null;
    return {
      job,
      history: await listTcpJobs(context.userId),
      commands: id ? await listTcpCommands(id, context.userId) : [],
    };
  });

export const stopTcpJob = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ jobId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { stopTcpJob: stop } = await import("./ff-tcp.server");
    return stop(data.jobId, context.userId);
  });

/** Executa um comando real com todas as contas online do job. */
export const runTcpCommand = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        jobId: z.string().uuid(),
        command: z.enum(["visit", "friend", "guild", "info", "ping"]),
        targetUid: z.string().regex(/^\d{6,15}$/).or(z.literal("")),
        accountsToUse: z.number().int().min(1).max(50).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { rateLimit } = await import("./security.server");
    const lim = await rateLimit(`tcpcmd:user:${context.userId}`, 60, 60, 60);
    if (!lim.allowed) return { ok: false, error: "Muitos comandos seguidos. Aguarde.", okCount: 0, failCount: 0, result: "" };
    const { runTcpCommand: run } = await import("./ff-tcp.server");
    return run({
      userId: context.userId,
      jobId: data.jobId,
      command: data.command,
      targetUid: data.targetUid,
      ...(data.accountsToUse === undefined ? {} : { accountsToUse: data.accountsToUse }),
    });
  });
