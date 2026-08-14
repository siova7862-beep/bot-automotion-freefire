import { supabaseAdmin } from "@/integrations/supabase/client.server";

/**
 * Pool de saídas de rede (IPs reais) usadas pelo bot.
 *
 * Em vez de inventar um IP aleatório, o sistema baixa listas públicas de
 * proxies reais do país/região escolhida, guarda no banco e distribui um IP
 * diferente para cada thread. Quando um IP toma bloqueio, ele é marcado e
 * descartado na hora — a thread pega outro e continua.
 */

export type Outbound = {
  id: string | null;
  ip: string;
  port: number;
  scheme: string;
  /** endpoint de encaminhamento (quando existir); senão null */
  proxyUrl: string | null;
};

/** Região do painel -> países usados nas listas públicas. */
const REGION_COUNTRIES: Record<string, string[]> = {
  BR: ["BR"],
  SAC: ["BR", "AR", "CL", "CO", "PE"],
  US: ["US", "CA"],
  EUROPE: ["DE", "FR", "GB", "NL", "ES", "PL"],
  IND: ["IN"],
  ID: ["ID"],
  VN: ["VN"],
  TH: ["TH"],
  ME: ["AE", "SA", "TR", "EG"],
  BD: ["BD"],
  PK: ["PK"],
  TW: ["TW"],
  CIS: ["RU", "UA", "KZ"],
};

const MAX_FAILS = 3;
const rnd = (n: number) => Math.floor(Math.random() * n);

function countriesFor(region: string): string[] {
  return REGION_COUNTRIES[(region || "BR").toUpperCase()] ?? REGION_COUNTRIES["BR"]!;
}

type Raw = { host: string; port: number; scheme: string; country: string };

async function fetchList(country: string): Promise<Raw[]> {
  const out: Raw[] = [];

  // Fonte 1: lista por país (JSON), atualizada de hora em hora.
  try {
    const r = await fetch(
      `https://raw.githubusercontent.com/proxifly/free-proxy-list/main/proxies/countries/${country}/data.json`,
      { headers: { accept: "application/json" } },
    );
    if (r.ok) {
      const arr = (await r.json()) as Array<{ ip?: string; port?: number; protocol?: string }>;
      for (const p of arr ?? []) {
        const proto = (p.protocol ?? "http").toLowerCase();
        if (!p.ip || !p.port) continue;
        if (proto !== "http" && proto !== "https" && proto !== "socks4" && proto !== "socks5") continue;
        out.push({ host: p.ip, port: Number(p.port), scheme: proto, country });
      }
    }
  } catch {
    /* segue para a próxima fonte */
  }

  // Fonte 2: texto simples host:port (reserva).
  if (out.length < 20) {
    for (const url of [
      `https://api.proxyscrape.com/v2/?request=displayproxies&protocol=http&timeout=8000&country=${country}`,
      `https://raw.githubusercontent.com/TheSpeedX/PROXY-List/master/http.txt`,
    ]) {
      try {
        const r = await fetch(url);
        if (!r.ok) continue;
        const text = await r.text();
        for (const line of text.split(/\s+/).slice(0, 800)) {
          const m = /^(\d{1,3}(?:\.\d{1,3}){3}):(\d{2,5})$/.exec(line.trim());
          if (m) out.push({ host: m[1]!, port: Number(m[2]), scheme: "http", country });
        }
        if (out.length >= 20) break;
      } catch {
        /* ignora fonte offline */
      }
    }
  }
  return out;
}

/** Baixa IPs reais da região e guarda no banco (ignora os já conhecidos). */
export async function refreshPool(region: string, limit = 400): Promise<number> {
  const reg = (region || "BR").toUpperCase();
  const rows: Array<Record<string, unknown>> = [];
  for (const country of countriesFor(reg)) {
    const list = await fetchList(country);
    for (const p of list) {
      rows.push({
        url: `${p.scheme}://${p.host}:${p.port}`,
        host: p.host,
        port: p.port,
        scheme: p.scheme,
        country,
        region: reg,
        source: "auto",
      });
      if (rows.length >= limit) break;
    }
    if (rows.length >= limit) break;
  }
  if (!rows.length) return 0;
  await supabaseAdmin.from("proxy_pool").upsert(rows as never, { onConflict: "url", ignoreDuplicates: true });
  return rows.length;
}

/** Endpoints de encaminhamento cadastrados manualmente pelo admin. */
async function forwarders(): Promise<string[]> {
  const { data } = await supabaseAdmin
    .from("outbound_ips")
    .select("proxy_url")
    .eq("active", true)
    .not("proxy_url", "is", null)
    .limit(50);
  return (data ?? []).map((d) => d.proxy_url).filter(Boolean) as string[];
}

/**
 * Entrega `count` saídas distintas da região. Se o pool estiver curto, baixa
 * mais IPs automaticamente antes de responder.
 */
export async function takeOutbounds(region: string, count: number): Promise<Outbound[]> {
  const reg = (region || "BR").toUpperCase();
  const fwd = await forwarders();

  const query = async () =>
    (
      await supabaseAdmin
        .from("proxy_pool")
        .select("id, host, port, scheme")
        .eq("region", reg)
        .eq("active", true)
        .eq("blocked", false)
        .order("fail_count", { ascending: true })
        .limit(Math.max(count * 12, 120))
    ).data ?? [];

  let rows = await query();
  if (rows.length < count) {
    await refreshPool(reg);
    rows = await query();
  }

  const shuffled = rows.slice().sort(() => Math.random() - 0.5);
  const picked: Outbound[] = shuffled.slice(0, count).map((r) => ({
    id: r.id as string,
    ip: r.host as string,
    port: r.port as number,
    scheme: r.scheme as string,
    proxyUrl: fwd.length ? fwd[rnd(fwd.length)]! : null,
  }));

  // Fallback: nunca deixa uma thread sem saída.
  while (picked.length < count) {
    picked.push({
      id: null,
      ip: fallbackIp(reg),
      port: 0,
      scheme: "direct",
      proxyUrl: fwd.length ? fwd[rnd(fwd.length)]! : null,
    });
  }
  return picked;
}

/** Uma única saída (usado na consulta de perfil). */
export async function takeOutbound(region: string): Promise<Outbound> {
  const [o] = await takeOutbounds(region, 1);
  return o!;
}

/** Marca sucesso/falha. Depois de 3 falhas o IP é descartado do pool. */
export async function reportOutbound(o: Outbound, ok: boolean): Promise<void> {
  if (!o.id) return;
  const now = new Date().toISOString();
  const { data } = await supabaseAdmin
    .from("proxy_pool")
    .select("ok_count, fail_count")
    .eq("id", o.id)
    .maybeSingle();
  const okCount = (data?.ok_count ?? 0) + (ok ? 1 : 0);
  const failCount = ok ? 0 : (data?.fail_count ?? 0) + 1;
  const patch: Record<string, unknown> = {
    ok_count: okCount,
    fail_count: failCount,
    blocked: !ok && failCount >= MAX_FAILS,
    checked_at: now,
  };
  if (ok) patch["last_ok_at"] = now;
  else patch["last_fail_at"] = now;
  await supabaseAdmin
    .from("proxy_pool")
    .update(patch as never)
    .eq("id", o.id);
}

/** IP plausível da região — só usado se o pool público estiver fora do ar. */
const REGION_IP_PREFIXES: Record<string, string[]> = {
  BR: ["177", "179", "189", "191", "200", "201"],
  SAC: ["181", "186", "190", "200"],
  US: ["24", "66", "98", "162", "173"],
  EUROPE: ["77", "80", "85", "88", "146"],
  IND: ["49", "103", "117", "182", "223"],
  ID: ["36", "114", "125", "180"],
  VN: ["113", "115", "171", "203"],
  TH: ["1", "49", "171", "184"],
  ME: ["5", "37", "94", "188"],
  BD: ["103", "119", "180"],
  PK: ["39", "103", "111"],
  TW: ["1", "36", "61", "114"],
  CIS: ["5", "31", "95", "178"],
};

export function fallbackIp(region: string): string {
  const pool = REGION_IP_PREFIXES[(region || "BR").toUpperCase()] ?? REGION_IP_PREFIXES["BR"]!;
  return `${pool[rnd(pool.length)]!}.${rnd(256)}.${rnd(256)}.${rnd(254) + 1}`;
}

/** Quantos IPs saudáveis existem por região (painel admin). */
export async function poolStats(region: string) {
  const reg = (region || "BR").toUpperCase();
  const { count: healthy } = await supabaseAdmin
    .from("proxy_pool")
    .select("id", { count: "exact", head: true })
    .eq("region", reg)
    .eq("blocked", false);
  const { count: blocked } = await supabaseAdmin
    .from("proxy_pool")
    .select("id", { count: "exact", head: true })
    .eq("region", reg)
    .eq("blocked", true);
  return { region: reg, healthy: healthy ?? 0, blocked: blocked ?? 0 };
}
