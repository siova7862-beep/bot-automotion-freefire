/**
 * Núcleo Free Fire (porte fiel do bot_visitor/ffcore.py para TypeScript).
 * Fluxo: guest:register -> token:grant -> GenerateNickname -> MajorRegister
 *        -> MajorLogin -> GetLoginData -> GetPlayerPersonalShow (conta como visita).
 * Payloads: AES-128-CBC + PKCS7 com protobuf por dentro.
 */
import crypto from "node:crypto";

const AES_KEY = Buffer.from("Yg&tc%DEuh6%Zc^8");
const AES_IV = Buffer.from("6oyZDr22E3ychjM%");

const APP_ID = 100067;
const CLIENT_TYPE = 2;
const SOURCE = 2;
const CLIENT_SECRET = "2ee44819e9b4598845141067b281621874d0d5d7af9d8f7e00c1e54715b7d1e3";

const CONNECT = "https://100067.connect.garena.com";
const LOGINBP = "https://loginbp.ggpolarbear.com";

const UA_MSDK = "GarenaMSDK/4.0.42(SM-A155M ;Android 16;pt;BR;app 1.130.1 2019121040;)";
const UA_UNITY = "UnityPlayer/2022.3.47f1 (UnityWebRequest/1.0, libcurl/8.5.0-DEV)";
export const DEFAULT_RELEASE = "OB54";

/** Contexto de execução: fetch (com IP/proxy), versão do jogo e região. */
export type BotCtx = {
  f: FetchLike;
  release: string;
  region: string;
  nickPrefix: string;
};

export function makeCtx(partial: Partial<BotCtx> = {}): BotCtx {
  return {
    f: partial.f ?? fetch,
    release: partial.release || DEFAULT_RELEASE,
    region: (partial.region || "BR").toUpperCase(),
    nickPrefix: partial.nickPrefix ?? "",
  };
}

const GEN_TEMPLATE_HEX =
  "1a13323032352d30372d33302031313a30323a3531220966726565206669726528013a07312e3131342e32422c416e64726f6964204f5320372e312e32202f204150492d323320284e32473438482f373030323530323234294a0848616e6468656c645207416e64726f69645a045749464960c00c68840772033332307a1f41524d7637205646507633204e454f4e20564d48207c2032343635207c203480019a1b8a010f416472656e6f2028544d292036343092010d4f70656e474c20455320332e319a012b476f6f676c657c31663361643662372d636562342d343934622d383730622d623164616364373230393131a2010c3139372e312e31322e313335aa0102656eb201203939366136323964626364623339363462653662363937386635643831346462ba010134c2010848616e6468656c64ca011073616d73756e6720534d2d473935354eea014066663930633037656239383135616633306134336234613966363031393531366530653463373033623434303932353136643064656661346365663531663261f00101ca0207416e64726f6964d2020457494649ca03203734323862323533646566633136343031386336303461316562626665626466e003daa907e803899b07f003bf0ff803ae088004999b078804daa9079004999b079804daa907c80403d204262f646174612f6170702f636f6d2e6474732e667265656669726574682d312f6c69622f61726de00401ea044832303837663631633139663537663261663465376665666630623234643964397c2f646174612f6170702f636f6d2e6474732e667265656669726574682d312f626173652e61706bf00403f804018a050233329a050a32303139313138363933a80503b205094f70656e474c455332b805ff7fc00504e005dac901ea0507616e64726f6964f2055c4b71734854394748625876574c6668437950416c52526873626d43676542557562555551317375746d525536634e30524f3751453141486e496474385963784d614c575437636d4851322b7374745279377830663935542b6456593d8806019006019a060134a2060134b2061e40001147550d0c074f530b4d5c584d57416657545a065f2a091d6a0d5033";
const GEN_OLD_OPEN_ID = "996a629dbcdb3964be6b6978f5d814db";
const GEN_OLD_TOKEN = "ff90c07eb9815af30a43b4a9f6019516e0e4c703b44092516d0defa4cef51f2a";
const GEN_OLD_TS = "2025-07-30 11:02:51";
const GEN_OLD_SIG_MD5 = "7428b253defc164018c604a1ebbfebdf";

const KEYSTREAM = [
  0x30, 0x30, 0x30, 0x32, 0x30, 0x31, 0x37, 0x30, 0x30, 0x30, 0x30, 0x30, 0x32, 0x30, 0x31, 0x37,
  0x30, 0x30, 0x30, 0x30, 0x30, 0x32, 0x30, 0x31, 0x37, 0x30, 0x30, 0x30, 0x30, 0x30, 0x32, 0x30,
];

const REGION_LANG: Record<string, string> = {
  BR: "pt", IND: "hi", ME: "ar", ID: "id", VN: "vi", TH: "th",
  BD: "bn", PK: "ur", TW: "zh", CIS: "ru", SAC: "es",
};

const CLIENT_HOSTS: Record<string, string> = {
  EUROPE: "https://clientbp.ggpolarbear.com",
  BR: "https://clientbp.ggpolarbear.com",
  US: "https://client.us.freefiremobile.com",
  NA: "https://client.us.freefiremobile.com",
  SAC: "https://client.us.freefiremobile.com",
  IND: "https://client.ind.freefiremobile.com",
  ME: "https://clientbp.common.ggbluefox.com",
  TH: "https://clientbp.common.ggbluefox.com",
};

export type ProtoValue = string | number | ProtoDict | ProtoValue[];
export type ProtoDict = { [key: number]: ProtoValue };

export type FFSession = {
  uid: number;
  password: string;
  openId: string;
  accessToken: string;
  jwt: string;
  accountId: number;
  region: string;
  serverUrl: string;
};

function encryptBody(data: Buffer): Buffer {
  const cipher = crypto.createCipheriv("aes-128-cbc", AES_KEY, AES_IV);
  return Buffer.concat([cipher.update(data), cipher.final()]);
}

export function varint(n: number): Buffer {
  const out: number[] = [];
  let v = BigInt(n);
  do {
    let b = Number(v & 0x7fn);
    v >>= 7n;
    if (v) b |= 0x80;
    out.push(b);
  } while (v);
  return Buffer.from(out);
}

function fieldVarint(num: number, val: number): Buffer {
  return Buffer.concat([varint(num << 3), varint(val)]);
}

function fieldBytes(num: number, val: string | Buffer): Buffer {
  const b = Buffer.isBuffer(val) ? val : Buffer.from(val);
  return Buffer.concat([varint((num << 3) | 2), varint(b.length), b]);
}

function readVarint(buf: Buffer, i: number): [bigint, number] {
  let r = 0n;
  let s = 0n;
  while (i < buf.length) {
    const b = buf[i++]!;
    r |= BigInt(b & 0x7f) << s;
    if (!(b & 0x80)) return [r, i];
    s += 7n;
  }
  throw new Error("varint truncado");
}

function reencodeOk(raw: Buffer): boolean {
  let i = 0;
  try {
    while (i < raw.length) {
      let key: bigint;
      [key, i] = readVarint(raw, i);
      const wt = Number(key & 7n);
      if (Number(key >> 3n) === 0) return false;
      if (wt === 0) [, i] = readVarint(raw, i);
      else if (wt === 2) {
        let ln: bigint;
        [ln, i] = readVarint(raw, i);
        const len = Number(ln);
        if (i + len > raw.length) return false;
        i += len;
      } else if (wt === 5) i += 4;
      else if (wt === 1) i += 8;
      else return false;
    }
  } catch {
    return false;
  }
  return i === raw.length;
}

export function decodeProto(buf: Buffer, depth = 0): ProtoDict {
  const out: ProtoDict = {};
  let i = 0;
  while (i < buf.length) {
    let key: bigint;
    try {
      [key, i] = readVarint(buf, i);
    } catch {
      break;
    }
    const num = Number(key >> 3n);
    const wt = Number(key & 7n);
    if (num === 0) break;
    let val: ProtoValue;
    if (wt === 0) {
      let v: bigint;
      [v, i] = readVarint(buf, i);
      val = v <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(v) : v.toString();
    } else if (wt === 2) {
      let ln: bigint;
      [ln, i] = readVarint(buf, i);
      const len = Number(ln);
      const raw = buf.subarray(i, i + len);
      i += len;
      if (raw.length !== len) break;
      const s = raw.toString("utf8");
      if (s === "" || (Buffer.from(s, "utf8").equals(raw) && !/[\u0000-\u0008\u000e-\u001f\u007f\ufffd]/.test(s))) {
        val = s;
      } else if (depth < 8 && reencodeOk(raw)) {
        const sub = decodeProto(raw, depth + 1);
        val = Object.keys(sub).length ? sub : raw.toString("hex");
      } else {
        val = raw.toString("hex");
      }
    } else if (wt === 5) {
      val = buf.readUInt32LE(i);
      i += 4;
    } else if (wt === 1) {
      val = Number(buf.readBigUInt64LE(i));
      i += 8;
    } else break;

    const existing = out[num];
    if (existing !== undefined) {
      if (Array.isArray(existing)) existing.push(val);
      else out[num] = [existing, val];
    } else {
      out[num] = val;
    }
  }
  return out;
}

function nowTs(): string {
  return new Date().toISOString().slice(0, 19).replace("T", " ");
}

export type FetchLike = typeof fetch;

export async function guestRegister(ctx: BotCtx) {
  const f = ctx.f;
  const password = crypto.randomBytes(32).toString("hex").toUpperCase();
  const body = JSON.stringify({ app_id: APP_ID, client_type: CLIENT_TYPE, password, source: SOURCE });
  const sig = crypto.createHmac("sha256", CLIENT_SECRET).update(body).digest("hex");
  const r = await f(`${CONNECT}/api/v2/oauth/guest:register`, {
    method: "POST",
    headers: {
      "User-Agent": UA_MSDK,
      Authorization: `Signature ${sig}`,
      Accept: "application/json",
      "Content-Type": "application/json; charset=utf-8",
    },
    body,
  });
  const j = (await r.json()) as { data?: { uid?: number } };
  if (!r.ok || !j?.data?.uid) throw new Error(`guest:register falhou (${r.status})`);
  return { uid: j.data.uid, password };
}

export async function tokenGrant(uid: number, password: string, ctx: BotCtx) {
  const f = ctx.f;
  const body = JSON.stringify({
    client_id: APP_ID,
    client_secret: CLIENT_SECRET,
    client_type: CLIENT_TYPE,
    password,
    response_type: "token",
    uid: Number(uid),
  });
  const r = await f(`${CONNECT}/api/v2/oauth/guest/token:grant`, {
    method: "POST",
    headers: {
      "User-Agent": UA_MSDK,
      Accept: "application/json",
      "Content-Type": "application/json; charset=utf-8",
    },
    body,
  });
  const j = (await r.json()) as { data?: { open_id?: string; access_token?: string } };
  if (!j?.data?.open_id || !j.data.access_token) throw new Error(`token:grant falhou (${r.status})`);
  return { openId: j.data.open_id, accessToken: j.data.access_token };
}

async function postGame(host: string, name: string, body: Buffer, jwt: string, ctx: BotCtx) {
  return ctx.f(`${host}/${name}`, {
    method: "POST",
    headers: {
      "User-Agent": UA_UNITY,
      Accept: "*/*",
      Authorization: `Bearer ${jwt}`.trim(),
      "X-GA": "v1 1",
      ReleaseVersion: ctx.release,
      "Content-Type": "application/x-www-form-urlencoded",
      "X-Unity-Version": "2022.3.47f1",
    },
    body: new Uint8Array(encryptBody(body)),
  });
}

function patchTemplate(replacements: Array<[string, string]>): Buffer {
  let raw = Buffer.from(GEN_TEMPLATE_HEX, "hex").toString("latin1");
  for (const [from, to] of replacements) raw = raw.split(from).join(to);
  return Buffer.from(raw, "latin1");
}

export function jwtClaims(jwt: string): Record<string, unknown> {
  try {
    const part = jwt.split(".")[1] ?? "";
    return JSON.parse(Buffer.from(part, "base64url").toString()) as Record<string, unknown>;
  } catch {
    return {};
  }
}

function openIdField(openId: string): Buffer {
  const out: number[] = [];
  for (let i = 0; i < openId.length; i++) out.push(openId.charCodeAt(i) ^ KEYSTREAM[i % KEYSTREAM.length]!);
  return Buffer.from(out);
}

export async function generateNickname(openId: string, ctx: BotCtx) {
  const lang = REGION_LANG[ctx.region] ?? "en";
  const body = Buffer.concat([fieldBytes(1, `${lang}-${ctx.region.toLowerCase()}`), fieldBytes(2, openId)]);
  const r = await postGame(LOGINBP, "GenerateNickname", body, "", ctx);
  const buf = Buffer.from(await r.arrayBuffer());
  const d = decodeProto(buf);
  return typeof d[1] === "string" && d[1] ? d[1] : null;
}

export async function majorRegister(nickname: string, openId: string, token: string, ctx: BotCtx) {
  const lang = REGION_LANG[ctx.region] ?? "en";
  const body = Buffer.concat([
    fieldBytes(1, nickname),
    fieldBytes(2, token),
    fieldBytes(3, openId),
    fieldVarint(5, 102000007),
    fieldVarint(6, 4),
    fieldVarint(7, 1),
    fieldVarint(13, 1),
    fieldBytes(14, openIdField(openId)),
    fieldBytes(15, lang),
    fieldVarint(16, 1),
    fieldVarint(17, 1),
  ]);
  const r = await postGame(LOGINBP, "MajorRegister", body, "", ctx);
  return r.status;
}

export async function majorLogin(openId: string, accessToken: string, ctx: BotCtx) {
  const body = patchTemplate([
    [GEN_OLD_OPEN_ID, openId],
    [GEN_OLD_TOKEN, accessToken],
    [GEN_OLD_TS, nowTs()],
  ]);
  const r = await postGame(LOGINBP, "MajorLogin", body, "", ctx);
  const buf = Buffer.from(await r.arrayBuffer());
  if (!r.ok) throw new Error(`MajorLogin ${r.status}: ${buf.toString().slice(0, 120)}`);
  const d = decodeProto(buf);
  const values = Object.values(d);
  const jwt =
    typeof d[8] === "string" && d[8].startsWith("eyJ")
      ? d[8]
      : (values.find((v) => typeof v === "string" && v.startsWith("eyJ")) as string | undefined);
  if (!jwt) throw new Error("MajorLogin sem JWT (IP/região bloqueada)");
  let serverUrl = typeof d[10] === "string" ? d[10] : "";
  if (serverUrl && !serverUrl.startsWith("http")) serverUrl = `https://${serverUrl}`;
  const claims = jwtClaims(jwt);
  return {
    jwt,
    accountId: Number(d[1] ?? claims["account_id"] ?? 0),
    serverUrl: serverUrl.replace(/\/$/, ""),
    region: String(claims["noti_region"] ?? claims["lock_region"] ?? ""),
  };
}

export const REGIONS = Object.keys(REGION_LANG);

export function clientHost(session: Pick<FFSession, "serverUrl" | "region">): string {
  return (
    session.serverUrl || CLIENT_HOSTS[(session.region || "").toUpperCase()] || "https://clientbp.ggpolarbear.com"
  );
}

export async function getLoginData(session: FFSession, ctx: BotCtx) {
  const c = jwtClaims(session.jwt);
  const body = patchTemplate([
    [GEN_OLD_TS, nowTs()],
    [GEN_OLD_TOKEN, session.accessToken],
    [GEN_OLD_OPEN_ID, String(c["external_id"] ?? "")],
    [GEN_OLD_SIG_MD5, String(c["signature_md5"] ?? "")],
  ]);
  const r = await postGame(clientHost(session), "GetLoginData", body, session.jwt, ctx);
  return r.status;
}

export async function personalShow(targetId: string | number, session: FFSession, ctx: BotCtx) {
  const body = Buffer.concat([
    fieldVarint(1, Number(targetId)),
    fieldVarint(2, 9),
    fieldVarint(3, 1),
    fieldVarint(4, 1),
  ]);
  const r = await postGame(clientHost(session), "GetPlayerPersonalShow", body, session.jwt, ctx);
  const buf = Buffer.from(await r.arrayBuffer());
  if (!r.ok) return { ok: false as const, status: r.status, error: buf.toString().slice(0, 160), data: null };
  if (!buf.length)
    return { ok: false as const, status: r.status, error: "ID inexistente ou perfil fechado", data: null };
  return { ok: true as const, status: r.status, error: null, data: decodeProto(buf) };
}

/* ------------------------------------------------------------------ */
/* Pedidos de amizade (porte fiel de bot_visitor/friends.py)           */
/* ------------------------------------------------------------------ */

/** Origem do pedido vista na captura: 11 = adicionar pelo ID. */
export const FRIEND_SOURCE_SEARCH_ID = 11;

const FRIEND_ENDPOINT = "RequestAddingFriend";
const FRIEND_ACCEPT_ENDPOINT = "AcceptFriendRequest";
const FRIEND_LIST_ENDPOINT = "GetFriendRequestList";

/** protobuf { 1: self_id, 2: target_id, 3: source } — igual à captura do jogo. */
export function friendRequestBody(
  targetId: string | number,
  selfId?: number,
  source: number = FRIEND_SOURCE_SEARCH_ID,
): Buffer {
  const parts: Buffer[] = [];
  if (selfId) parts.push(fieldVarint(1, Number(selfId)));
  parts.push(fieldVarint(2, Number(targetId)));
  parts.push(fieldVarint(3, Number(source)));
  return Buffer.concat(parts);
}

/** account_id de quem envia: da sessão, senão do próprio JWT. */
function selfAccountId(session: FFSession): number | undefined {
  if (session.accountId) return Number(session.accountId);
  const claims = jwtClaims(session.jwt);
  const id = Number(claims["account_id"] ?? 0);
  return id || undefined;
}

/** Envia UM pedido de amizade para o UID alvo. */
export async function requestAddingFriend(
  targetId: string | number,
  session: FFSession,
  ctx: BotCtx,
  source: number = FRIEND_SOURCE_SEARCH_ID,
) {
  const body = friendRequestBody(targetId, selfAccountId(session), source);
  const r = await postGame(clientHost(session), FRIEND_ENDPOINT, body, session.jwt, ctx);
  const buf = Buffer.from(await r.arrayBuffer());
  if (!r.ok) return { ok: false as const, status: r.status, error: buf.toString().slice(0, 160), data: null };
  return { ok: true as const, status: r.status, error: null, data: buf.length ? decodeProto(buf) : {} };
}

/** Aceita o pedido de amizade de um UID (mesmo formato de payload). */
export async function acceptFriendRequest(targetId: string | number, session: FFSession, ctx: BotCtx) {
  const body = friendRequestBody(targetId, selfAccountId(session));
  const r = await postGame(clientHost(session), FRIEND_ACCEPT_ENDPOINT, body, session.jwt, ctx);
  const buf = Buffer.from(await r.arrayBuffer());
  if (!r.ok) return { ok: false as const, status: r.status, error: buf.toString().slice(0, 160), data: null };
  return { ok: true as const, status: r.status, error: null, data: buf.length ? decodeProto(buf) : {} };
}

/** Lista os pedidos de amizade recebidos pela conta logada. */
export async function getFriendRequestList(session: FFSession, ctx: BotCtx) {
  const r = await postGame(clientHost(session), FRIEND_LIST_ENDPOINT, Buffer.alloc(0), session.jwt, ctx);
  const buf = Buffer.from(await r.arrayBuffer());
  if (!r.ok) return { ok: false as const, status: r.status, error: buf.toString().slice(0, 160), data: null };
  return { ok: true as const, status: r.status, error: null, data: buf.length ? decodeProto(buf) : {} };
}

/** Lista de amigos da conta logada. */
export async function getFriendList(session: FFSession, ctx: BotCtx) {
  const r = await postGame(clientHost(session), "GetFriend", Buffer.alloc(0), session.jwt, ctx);
  const buf = Buffer.from(await r.arrayBuffer());
  if (!r.ok) return { ok: false as const, status: r.status, error: buf.toString().slice(0, 160), data: null };
  return { ok: true as const, status: r.status, error: null, data: buf.length ? decodeProto(buf) : {} };
}

/* ------------------------------------------------------------------ */
/* Guilda (porte fiel da captura "entrar em guildas")                  */
/* ------------------------------------------------------------------ */

const CLAN_JOIN_ENDPOINT = "RequestJoinClan";
const CLAN_INFO_ENDPOINT = "GetClanMainPageInfo";

/** protobuf { 1: clan_id } — igual à captura do jogo. */
export function joinClanBody(clanId: string | number): Buffer {
  return fieldVarint(1, Number(clanId));
}

/** Envia UM pedido de entrada na guilda informada. */
export async function requestJoinClan(clanId: string | number, session: FFSession, ctx: BotCtx) {
  const r = await postGame(clientHost(session), CLAN_JOIN_ENDPOINT, joinClanBody(clanId), session.jwt, ctx);
  const buf = Buffer.from(await r.arrayBuffer());
  if (!r.ok) return { ok: false as const, status: r.status, error: buf.toString().slice(0, 160), data: null };
  return { ok: true as const, status: r.status, error: null, data: buf.length ? decodeProto(buf) : {} };
}

/** Página principal da guilda: protobuf { 1: clan_id, 2: 1 }. */
export async function clanMainPageInfo(clanId: string | number, session: FFSession, ctx: BotCtx) {
  const body = Buffer.concat([fieldVarint(1, Number(clanId)), fieldVarint(2, 1)]);
  const r = await postGame(clientHost(session), CLAN_INFO_ENDPOINT, body, session.jwt, ctx);
  const buf = Buffer.from(await r.arrayBuffer());
  if (!r.ok) return { ok: false as const, status: r.status, error: buf.toString().slice(0, 160), data: null };
  if (!buf.length) return { ok: false as const, status: r.status, error: "Guilda não encontrada", data: null };
  return { ok: true as const, status: r.status, error: null, data: decodeProto(buf) };
}

export type ClanInfo = {
  clanId: string;
  name: string;
  level: number;
  members: number;
  capacity: number;
  region: string;
  announcement: string;
  leader: string;
};

/** Extrai os campos bonitos do GetClanMainPageInfo. */
export function parseClan(data: ProtoDict, clanId: string): ClanInfo {
  const c = (data[1] ?? {}) as ProtoDict;
  const num = (v: ProtoValue | undefined) => (typeof v === "number" ? v : Number(v ?? 0) || 0);
  const str = (v: ProtoValue | undefined) => (typeof v === "string" ? v : "");
  return {
    clanId,
    name: str(c[2]),
    level: num(c[3]),
    members: num(c[7]),
    capacity: num(c[6]),
    region: str(c[13]),
    announcement: str(c[11]),
    leader: str(c[12]),
  };
}





/** Cria uma conta guest completa e loga (cada conta = um visitante único). */
export async function createBotSession(ctx: BotCtx): Promise<FFSession> {
  const { uid, password } = await guestRegister(ctx);
  const { openId, accessToken } = await tokenGrant(uid, password, ctx);
  const generated = (await generateNickname(openId, ctx)) ?? `FF${uid}`;
  const nickname = ctx.nickPrefix
    ? `${ctx.nickPrefix}${Math.floor(Math.random() * 9000 + 1000)}`.slice(0, 16)
    : generated;
  await majorRegister(nickname, openId, accessToken, ctx);
  const login = await majorLogin(openId, accessToken, ctx);
  const session: FFSession = {
    uid,
    password,
    openId,
    accessToken,
    jwt: login.jwt,
    accountId: login.accountId,
    region: login.region,
    serverUrl: login.serverUrl,
  };
  await getLoginData(session, ctx);
  return session;
}

export type PlayerInfo = {
  accountId: string;
  nickname: string;
  level: number;
  exp: number;
  region: string;
  likes: number;
  rank: number;
  lastLogin: number | null;
  releaseVersion: string;
  bio: string;
};

/** Extrai os campos bonitos do GetPlayerPersonalShow. */
export function parsePlayer(data: ProtoDict): PlayerInfo {
  const basic = (data[1] ?? {}) as ProtoDict;
  const num = (v: ProtoValue | undefined) => (typeof v === "number" ? v : Number(v ?? 0) || 0);
  return {
    accountId: String(basic[1] ?? ""),
    nickname: typeof basic[3] === "string" ? basic[3] : "",
    level: num(basic[6]),
    exp: num(basic[7]),
    region: typeof basic[5] === "string" ? basic[5] : "",
    likes: num(basic[20]),
    rank: num(basic[14]),
    lastLogin: num(basic[24]) || null,
    releaseVersion: typeof basic[50] === "string" ? basic[50] : "",
    bio: typeof basic[63] === "string" ? basic[63] : "",
  };
}

/* ------------------------------------------------------------------ */
/* TCP: login completo + servidores reais (porte do main.py/xC4.py)     */
/* ------------------------------------------------------------------ */

/** Lê os campos de nível 1 em bytes crus (necessário para key/iv binários). */
export function rawFields(buf: Buffer): Record<number, Buffer[]> {
  const out: Record<number, Buffer[]> = {};
  let i = 0;
  while (i < buf.length) {
    let key: bigint;
    try {
      [key, i] = readVarint(buf, i);
    } catch {
      break;
    }
    const num = Number(key >> 3n);
    const wt = Number(key & 7n);
    if (num === 0) break;
    let val: Buffer;
    if (wt === 0) {
      let v: bigint;
      const start = i;
      [v, i] = readVarint(buf, i);
      void v;
      val = buf.subarray(start, i);
    } else if (wt === 2) {
      let ln: bigint;
      [ln, i] = readVarint(buf, i);
      const len = Number(ln);
      val = buf.subarray(i, i + len);
      i += len;
    } else if (wt === 5) {
      val = buf.subarray(i, i + 4);
      i += 4;
    } else if (wt === 1) {
      val = buf.subarray(i, i + 8);
      i += 8;
    } else break;
    (out[num] ??= []).push(val);
  }
  return out;
}

export type MajorLoginFull = {
  jwt: string;
  accountId: number;
  serverUrl: string;
  region: string;
  key: Buffer;
  iv: Buffer;
  ts: number;
};

/** MajorLogin com key/iv/timestamp (campos 22/23/21) usados no handshake TCP. */
export async function majorLoginFull(openId: string, accessToken: string, ctx: BotCtx): Promise<MajorLoginFull> {
  const body = patchTemplate([
    [GEN_OLD_OPEN_ID, openId],
    [GEN_OLD_TOKEN, accessToken],
    [GEN_OLD_TS, nowTs()],
  ]);
  const r = await postGame(LOGINBP, "MajorLogin", body, "", ctx);
  const buf = Buffer.from(await r.arrayBuffer());
  if (!r.ok) throw new Error(`MajorLogin ${r.status}: ${buf.toString().slice(0, 120)}`);
  const fields = rawFields(buf);
  const str = (n: number) => (fields[n]?.[0] ? fields[n]![0]!.toString("utf8") : "");
  const int = (n: number) => {
    const b = fields[n]?.[0];
    if (!b) return 0;
    let v = 0n;
    let s = 0n;
    for (const byte of b) {
      v |= BigInt(byte & 0x7f) << s;
      s += 7n;
    }
    return Number(v);
  };
  const jwt = str(8);
  if (!jwt.startsWith("eyJ")) throw new Error("MajorLogin sem JWT (IP/região bloqueada)");
  let serverUrl = str(10);
  if (serverUrl && !serverUrl.startsWith("http")) serverUrl = `https://${serverUrl}`;
  const claims = jwtClaims(jwt);
  return {
    jwt,
    accountId: int(1) || Number(claims["account_id"] ?? 0),
    serverUrl: serverUrl.replace(/\/$/, ""),
    region: str(2) || String(claims["noti_region"] ?? ""),
    key: fields[22]?.[0] ?? Buffer.alloc(0),
    iv: fields[23]?.[0] ?? Buffer.alloc(0),
    ts: int(21),
  };
}

export type LoginServers = {
  accountUid: string;
  region: string;
  accountName: string;
  gameServer: string;
  chatServer: string;
  clanId: string;
};

/** GetLoginData decodificado: nome da conta + IP:porta do jogo e do chat. */
export async function loginDataFull(session: FFSession, ctx: BotCtx): Promise<LoginServers> {
  const c = jwtClaims(session.jwt);
  const body = patchTemplate([
    [GEN_OLD_TS, nowTs()],
    [GEN_OLD_TOKEN, session.accessToken],
    [GEN_OLD_OPEN_ID, String(c["external_id"] ?? "")],
    [GEN_OLD_SIG_MD5, String(c["signature_md5"] ?? "")],
  ]);
  const r = await postGame(clientHost(session), "GetLoginData", body, session.jwt, ctx);
  const buf = Buffer.from(await r.arrayBuffer());
  if (!r.ok || !buf.length) throw new Error(`GetLoginData ${r.status}`);
  const d = decodeProto(buf);
  const s = (v: ProtoValue | undefined) => (typeof v === "string" ? v : v === undefined ? "" : String(v));
  return {
    accountUid: s(d[1]) || String(session.accountId),
    region: s(d[3]) || session.region,
    accountName: s(d[4]),
    gameServer: s(d[14]),
    chatServer: s(d[32]),
    clanId: d[20] ? s(d[20]) : "",
  };
}

/** Pacote de autenticação dos sockets TCP (porte fiel de xAuThSTarTuP). */
export function authStartupPacket(uid: number, token: string, timestamp: number, key: Buffer, iv: Buffer): Buffer {
  const uidHex = uid.toString(16);
  const padded = uidHex.padStart(16, "0");
  let tsHex = timestamp.toString(16);
  if (tsHex.length % 2) tsHex = `0${tsHex}`;
  const cipher = crypto.createCipheriv("aes-128-cbc", key, iv);
  const enc = Buffer.concat([cipher.update(Buffer.from(token, "utf8")), cipher.final()]).toString("hex");
  const lenHex = (enc.length / 2).toString(16);
  return Buffer.from(`0115${padded}${tsHex}00000${lenHex}${enc}`, "hex");
}

/** Abre um socket TCP real (Node em dev, cloudflare:sockets em produção). */
export async function tcpHandshake(
  address: string,
  payload: Buffer,
  timeoutMs = 6000,
): Promise<{ ok: boolean; bytes: number; error: string }> {
  const [host, portStr] = address.split(":");
  const port = Number(portStr);
  if (!host || !port) return { ok: false, bytes: 0, error: "endereço inválido" };
  try {
    const net = await import("node:net").catch(() => null);
    if (net?.connect) {
      return await new Promise((resolve) => {
        const socket = net.connect({ host, port });
        let bytes = 0;
        const done = (ok: boolean, error: string) => {
          try {
            socket.destroy();
          } catch {
            /* ignore */
          }
          resolve({ ok, bytes, error });
        };
        socket.setTimeout(timeoutMs);
        socket.on("connect", () => socket.write(new Uint8Array(payload)));
        socket.on("data", (d: Buffer) => {
          bytes += d.length;
          done(true, "");
        });
        socket.on("timeout", () => done(bytes > 0, bytes > 0 ? "" : "timeout"));
        socket.on("error", (e: Error) => done(false, e.message));
        socket.on("close", () => resolve({ ok: bytes > 0, bytes, error: bytes ? "" : "fechado" }));
      });
    }
  } catch {
    /* segue para o caminho edge */
  }
  try {
    const spec = "cloudflare:sockets";
    const mod = (await import(/* @vite-ignore */ spec)) as {
      connect: (a: string) => { writable: WritableStream; readable: ReadableStream; close: () => void };
    };
    const sock = mod.connect(`${host}:${port}`);
    const writer = sock.writable.getWriter();
    await writer.write(new Uint8Array(payload));
    writer.releaseLock();
    const reader = sock.readable.getReader();
    const first = (await Promise.race([
      reader.read(),
      new Promise((r) => setTimeout(() => r({ value: undefined, done: true }), timeoutMs)),
    ])) as { value?: Uint8Array };
    const bytes = first?.value?.length ?? 0;
    try {
      sock.close();
    } catch {
      /* ignore */
    }
    return { ok: bytes > 0, bytes, error: bytes ? "" : "sem resposta" };
  } catch (e) {
    return { ok: false, bytes: 0, error: e instanceof Error ? e.message : String(e) };
  }
}

export type TcpBoot = {
  session: FFSession;
  servers: LoginServers;
  key: Buffer;
  iv: Buffer;
  ts: number;
  tcp: { ok: boolean; bytes: number; error: string };
};

/** Cria uma conta, faz login completo e conecta nos servidores reais. */
export async function bootTcpAccount(ctx: BotCtx): Promise<TcpBoot> {
  const { uid, password } = await guestRegister(ctx);
  const { openId, accessToken } = await tokenGrant(uid, password, ctx);
  const generated = (await generateNickname(openId, ctx)) ?? `FF${uid}`;
  const nickname = ctx.nickPrefix
    ? `${ctx.nickPrefix}${Math.floor(Math.random() * 9000 + 1000)}`.slice(0, 16)
    : generated;
  await majorRegister(nickname, openId, accessToken, ctx);
  const login = await majorLoginFull(openId, accessToken, ctx);
  const session: FFSession = {
    uid,
    password,
    openId,
    accessToken,
    jwt: login.jwt,
    accountId: login.accountId,
    region: login.region,
    serverUrl: login.serverUrl,
  };
  const servers = await loginDataFull(session, ctx);
  let tcp = { ok: false, bytes: 0, error: "sem servidor" };
  if (servers.gameServer && login.key.length === 16 && login.iv.length === 16) {
    const packet = authStartupPacket(login.accountId, login.jwt, login.ts, login.key, login.iv);
    tcp = await tcpHandshake(servers.gameServer, packet);
  }
  return { session, servers, key: login.key, iv: login.iv, ts: login.ts, tcp };
}
