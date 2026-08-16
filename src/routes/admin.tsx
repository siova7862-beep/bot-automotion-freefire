import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Ban, Check, Palette, Settings2, Users, Wrench, Activity, Sparkles, Trash2, Cpu, MessageCircle } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { SectionNav } from "@/components/SectionNav";
import { SiteShell } from "@/components/SiteShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NumberField } from "@/components/NumberField";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { fetchSiteConfig } from "@/lib/site-config";
import {
  adminGrantCredits,
  adminListUsers,
  adminSetBan,
  adminGetSettings,
  adminSaveSettings,
  adminListUpdates,
  adminSaveUpdate,
  adminDeleteUpdate,
} from "@/lib/ff.functions";

export const Route = createFileRoute("/admin")({
  head: () => ({
    meta: [
      { title: "Admin — Nexus" },
      { name: "description", content: "Painel administrativo: manutenção, banimentos, cores, release e créditos." },
      { property: "og:title", content: "Admin — Nexus" },
      { property: "og:description", content: "Gestão completa do Nexus: usuários, temas, manutenção e envio." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AdminPage,
});

type Row = {
  id: string;
  email: string | null;
  username: string | null;
  freeCredits: number;
  paidCredits: number;
  ipBlocked: boolean;
  banned: boolean;
  banReason: string;
  isAdmin: boolean;
};

type Settings = Awaited<ReturnType<typeof adminGetSettings>>;
type UpdateRow = Awaited<ReturnType<typeof adminListUpdates>>[number];

const EMPTY_UPDATE = {
  id: null as string | null,
  title: "",
  body: "",
  version: "",
  kind: "melhoria" as "novidade" | "melhoria" | "correcao" | "aviso",
  succeeded: true,
  published: true,
};

const THEME_FIELDS: Array<[string, string]> = [
  ["bg", "Fundo"],
  ["card", "Cartão"],
  ["fg", "Texto"],
  ["muted", "Texto suave"],
  ["primary", "Destaque"],
  ["primaryFg", "Texto do destaque"],
  ["border", "Bordas"],
  ["accent", "Acento"],
];

function AdminPage() {
  const navigate = useNavigate();
  const { user, loading } = useAuth();
  const grant = useServerFn(adminGrantCredits);
  const list = useServerFn(adminListUsers);
  const setBan = useServerFn(adminSetBan);
  const loadSettings = useServerFn(adminGetSettings);
  const saveSettings = useServerFn(adminSaveSettings);
  const loadUpdates = useServerFn(adminListUpdates);
  const saveUpdateFn = useServerFn(adminSaveUpdate);
  const deleteUpdateFn = useServerFn(adminDeleteUpdate);

  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [stats, setStats] = useState<{
    users: number;
    jobs: number;
    sent: number;
    failed: number;
    running: number;
    visits: { jobs: number; sent: number; failed: number; running: number };
    friends: { jobs: number; sent: number; failed: number; running: number };
    guilds: { jobs: number; sent: number; failed: number; running: number };
  } | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [email, setEmail] = useState("");
  const [amount, setAmount] = useState<number | null>(10);
  const [filter, setFilter] = useState("");
  const [busy, setBusy] = useState(false);
  const [updates, setUpdates] = useState<UpdateRow[]>([]);
  const [draft, setDraft] = useState({ ...EMPTY_UPDATE });

  useEffect(() => {
    if (!loading && !user) navigate({ to: "/auth", search: { next: "/admin" } as never });
  }, [loading, user, navigate]);

  const refresh = useCallback(() => {
    list({})
      .then((r) => {
        setRows(r.users as Row[]);
        setStats(r.stats);
      })
      .catch(() => undefined);
    loadSettings({})
      .then(setSettings)
      .catch(() => undefined);
    loadUpdates({})
      .then((u) => setUpdates(u as UpdateRow[]))
      .catch(() => undefined);
  }, [list, loadSettings, loadUpdates]);

  useEffect(() => {
    if (!user) return;
    supabase.rpc("has_role", { _user_id: user.id, _role: "admin" }).then(({ data }) => {
      setIsAdmin(Boolean(data));
      if (data) refresh();
    });
  }, [user, refresh]);

  if (isAdmin === false) {
    return (
      <SiteShell variant="indus" bypassMaintenance>
        <div className="flex min-h-screen items-center justify-center">
          <p className="text-sm text-muted-foreground">Acesso restrito a administradores.</p>
        </div>
      </SiteShell>
    );
  }

  const patch = async (data: Record<string, unknown>, msg = "Salvo") => {
    setBusy(true);
    try {
      const s = await saveSettings({ data });
      setSettings(s);
      await fetchSiteConfig(true);
      toast.success(msg);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro ao salvar");
    } finally {
      setBusy(false);
    }
  };

  const doGrant = async () => {
    setBusy(true);
    try {
      const r = await grant({ data: { email, amount: amount ?? 0 } });
      if (!r.ok) throw new Error(r.error ?? "Falhou");
      toast.success("Créditos atualizados");
      setEmail("");
      refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro");
    } finally {
      setBusy(false);
    }
  };

  const submitUpdate = async () => {
    if (draft.title.trim().length < 2) {
      toast.error("Escreva um título");
      return;
    }
    setBusy(true);
    try {
      const r = await saveUpdateFn({ data: { ...draft, title: draft.title.trim() } });
      setUpdates(r as UpdateRow[]);
      setDraft({ ...EMPTY_UPDATE });
      toast.success("Atualização publicada");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro ao salvar");
    } finally {
      setBusy(false);
    }
  };

  const removeUpdate = async (id: string) => {
    const r = await deleteUpdateFn({ data: { id } });
    setUpdates(r as UpdateRow[]);
    toast("Atualização removida");
  };

  const toggleBan = async (row: Row) => {
    const reason = row.banned ? "" : window.prompt("Motivo do ban:", "Violação das regras") ?? "";
    if (!row.banned && !reason) return;
    await setBan({ data: { userId: row.id, banned: !row.banned, reason } });
    toast.success(row.banned ? "Usuário desbanido" : "Usuário banido");
    refresh();
  };

  const visible = rows.filter((r) =>
    filter ? `${r.email ?? ""} ${r.username ?? ""}`.toLowerCase().includes(filter.toLowerCase()) : true,
  );

  const themeEditor = (key: "panel_theme" | "indus_theme" | "maintenance_theme", value: Record<string, string>) => (
    <div className="grid gap-3 sm:grid-cols-2">
      {THEME_FIELDS.map(([field, label]) => (
        <div key={field} className="flex items-center justify-between gap-2 rounded-lg bg-secondary px-3 py-2">
          <span className="text-sm">{label}</span>
          <input
            type="color"
            aria-label={label}
            value={value[field] ?? "#000000"}
            onChange={(e) => setSettings((s) => (s ? patchLocal(s, key, field, e.target.value) : s))}
            onBlur={() => patch({ [key]: { ...value } }, "Cores salvas")}
            className="h-8 w-12 cursor-pointer rounded border border-border bg-transparent"
          />
        </div>
      ))}
    </div>
  );

  return (
    <SiteShell variant="indus" bypassMaintenance>
      <SectionNav admin />
      <main className="mx-auto max-w-4xl space-y-5 px-4 py-6">
        <h1 className="text-2xl font-black">Painel Admin</h1>

        {stats && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Card title="Usuários" value={stats.users} />
              <Card title="Envios (total)" value={stats.jobs} />
              <Card title="Falhas (total)" value={stats.failed} />
              <Card title="Rodando" value={stats.running} icon={<Activity className="h-4 w-4 text-primary" />} />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-border bg-card p-4">
                <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-muted-foreground">Visitas</h2>
                <div className="grid grid-cols-2 gap-3">
                  <Card title="Envios" value={stats.visits.jobs} />
                  <Card title="Visitas enviadas" value={stats.visits.sent} />
                  <Card title="Falhas" value={stats.visits.failed} />
                  <Card title="Rodando" value={stats.visits.running} />
                </div>
              </div>
              <div className="rounded-xl border border-border bg-card p-4">
                <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-muted-foreground">
                  Pedidos de amizade
                </h2>
                <div className="grid grid-cols-2 gap-3">
                  <Card title="Envios" value={stats.friends.jobs} />
                  <Card title="Pedidos enviados" value={stats.friends.sent} />
                  <Card title="Falhas" value={stats.friends.failed} />
                  <Card title="Rodando" value={stats.friends.running} />
                </div>
              </div>
              <div className="rounded-xl border border-border bg-card p-4">
                <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-muted-foreground">
                  Pedidos de guilda
                </h2>
                <div className="grid grid-cols-2 gap-3">
                  <Card title="Envios" value={stats.guilds.jobs} />
                  <Card title="Pedidos enviados" value={stats.guilds.sent} />
                  <Card title="Falhas" value={stats.guilds.failed} />
                  <Card title="Rodando" value={stats.guilds.running} />
                </div>
              </div>
            </div>
          </div>
        )}

        {settings && (
          <>
            <Section title="Manutenção" icon={<Wrench className="h-4 w-4" />}>
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="font-medium">Modo manutenção</p>
                  <p className="text-xs text-muted-foreground">Bloqueia o site para todos, menos admins.</p>
                </div>
                <Switch
                  checked={settings.maintenanceEnabled}
                  onCheckedChange={(v) => patch({ maintenance_enabled: v }, v ? "Manutenção ligada" : "Site liberado")}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="mtitle">Título</Label>
                <Input
                  id="mtitle"
                  value={settings.maintenanceTitle}
                  onChange={(e) => setSettings({ ...settings, maintenanceTitle: e.target.value })}
                  onBlur={(e) => patch({ maintenance_title: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="mmsg">Mensagem</Label>
                <Textarea
                  id="mmsg"
                  value={settings.maintenanceMessage}
                  onChange={(e) => setSettings({ ...settings, maintenanceMessage: e.target.value })}
                  onBlur={(e) => patch({ maintenance_message: e.target.value })}
                />
              </div>
              <p className="text-sm font-medium">Cores da tela de manutenção</p>
              {themeEditor("maintenance_theme", settings.maintenanceTheme)}
            </Section>

            <Section title="Cores do painel" icon={<Palette className="h-4 w-4" />}>
              <p className="text-sm font-medium">Área Free Fire</p>
              {themeEditor("panel_theme", settings.panelTheme)}
              <p className="mt-3 text-sm font-medium">Área Indus</p>
              {themeEditor("indus_theme", settings.indusTheme)}
            </Section>

            <Section title="Envio e release" icon={<Settings2 className="h-4 w-4" />}>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Release do jogo (ex: OB54)">
                  <Input
                    value={settings.releaseVersion}
                    onChange={(e) => setSettings({ ...settings, releaseVersion: e.target.value })}
                    onBlur={(e) => patch({ release_version: e.target.value.trim().toUpperCase() })}
                  />
                </Field>
                <Field label="Região padrão">
                  <Input
                    value={settings.defaultRegion}
                    onChange={(e) => setSettings({ ...settings, defaultRegion: e.target.value })}
                    onBlur={(e) => patch({ default_region: e.target.value.trim().toUpperCase() })}
                  />
                </Field>
                <Field label="Visitas por crédito">
                  <NumberField
                    min={1}
                    max={1000}
                    value={settings.visitsPerCredit}
                    onChange={(v) => setSettings({ ...settings, visitsPerCredit: v ?? 1 })}
                    onCommit={(v) => patch({ visits_per_credit: v })}
                  />
                </Field>
                <Field label="Máx. visitas por envio">
                  <NumberField
                    min={1}
                    max={100000}
                    value={settings.maxVisitsPerJob}
                    onChange={(v) => setSettings({ ...settings, maxVisitsPerJob: v ?? 1 })}
                    onCommit={(v) => patch({ max_visits_per_job: v })}
                  />
                </Field>
                <Field label="Amizades por crédito">
                  <NumberField
                    min={1}
                    max={1000}
                    value={settings.friendsPerCredit}
                    onChange={(v) => setSettings({ ...settings, friendsPerCredit: v ?? 1 })}
                    onCommit={(v) => patch({ friends_per_credit: v })}
                  />
                </Field>
                <Field label="Máx. amizades por envio">
                  <NumberField
                    min={1}
                    max={100000}
                    value={settings.maxFriendsPerJob}
                    onChange={(v) => setSettings({ ...settings, maxFriendsPerJob: v ?? 1 })}
                    onCommit={(v) => patch({ max_friends_per_job: v })}
                  />
                 </Field>
                <Field label="Guildas por crédito">
                  <NumberField
                    min={1}
                    max={1000}
                    value={settings.guildsPerCredit}
                    onChange={(v) => setSettings({ ...settings, guildsPerCredit: v ?? 1 })}
                    onCommit={(v) => patch({ guilds_per_credit: v })}
                  />
                </Field>
                <Field label="Máx. pedidos de guilda por envio">
                  <NumberField
                    min={1}
                    max={100000}
                    value={settings.maxGuildsPerJob}
                    onChange={(v) => setSettings({ ...settings, maxGuildsPerJob: v ?? 1 })}
                    onCommit={(v) => patch({ max_guilds_per_job: v })}
                  />
                </Field>
                <Field label="Apelido dos bots">
                  <select
                    value={settings.nickMode}
                    onChange={(e) => patch({ nick_mode: e.target.value })}
                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                  >
                    <option value="random">Aleatório (gerado pelo jogo)</option>
                    <option value="prefix">Com prefixo fixo</option>
                  </select>
                </Field>
                <Field label="Prefixo do apelido">
                  <Input
                    value={settings.nickPrefix}
                    placeholder="Ex: NEXUS"
                    onChange={(e) => setSettings({ ...settings, nickPrefix: e.target.value })}
                    onBlur={(e) => patch({ nick_prefix: e.target.value.trim() })}
                  />
                </Field>
                <Field label="Máx. de threads (1-15)">
                  <NumberField
                    min={1}
                    max={15}
                    value={settings.maxThreads}
                    onChange={(v) => setSettings({ ...settings, maxThreads: v ?? 1 })}
                    onCommit={(v) => patch({ max_threads: Math.min(15, Math.max(1, v ?? 1)) })}
                  />
                </Field>
                <Field label="WhatsApp de contato">
                  <Input
                    value={settings.whatsapp}
                    placeholder="+5511999999999"
                    onChange={(e) => setSettings({ ...settings, whatsapp: e.target.value })}
                    onBlur={(e) => patch({ whatsapp: e.target.value.trim() })}
                  />
                </Field>
              </div>
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="font-medium">
                    <Cpu className="mr-1 inline h-4 w-4" /> Devolver crédito automático
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Se faltarem visitas, o crédito não usado volta para o usuário.
                  </p>
                </div>
                <Switch checked={settings.autoRefund} onCheckedChange={(v) => patch({ auto_refund: v })} />
              </div>
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="font-medium">Trocar IP quando falhar</p>
                  <p className="text-xs text-muted-foreground">
                    Em erro 400/500 o bot gera outro IP da região e continua.
                  </p>
                </div>
                <Switch
                  checked={settings.rotateIpOnFail}
                  onCheckedChange={(v) => patch({ rotate_ip_on_fail: v })}
                />
              </div>
            </Section>
          </>
        )}

        <Section title="Atualizações do sistema" icon={<Sparkles className="h-4 w-4" />}>
          <p className="text-xs text-muted-foreground">
            O que você escrever aqui aparece na aba pública “Atualizações”. Não escreva chaves, tokens ou detalhes
            internos do admin.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Título">
              <Input value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
            </Field>
            <Field label="Versão (ex: v2.1)">
              <Input value={draft.version} onChange={(e) => setDraft({ ...draft, version: e.target.value })} />
            </Field>
          </div>
          <Field label="Descrição">
            <Textarea
              rows={4}
              value={draft.body}
              onChange={(e) => setDraft({ ...draft, body: e.target.value })}
              placeholder="O que mudou para o usuário…"
            />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Tipo">
              <select
                value={draft.kind}
                onChange={(e) => setDraft({ ...draft, kind: e.target.value as typeof draft.kind })}
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="novidade">Novidade</option>
                <option value="melhoria">Melhoria</option>
                <option value="correcao">Correção</option>
                <option value="aviso">Aviso</option>
              </select>
            </Field>
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3 rounded-lg bg-secondary px-3 py-2">
                <span className="text-sm">Atualização bem-sucedida</span>
                <Switch checked={draft.succeeded} onCheckedChange={(v) => setDraft({ ...draft, succeeded: v })} />
              </div>
              <div className="flex items-center justify-between gap-3 rounded-lg bg-secondary px-3 py-2">
                <span className="text-sm">Publicar agora</span>
                <Switch checked={draft.published} onCheckedChange={(v) => setDraft({ ...draft, published: v })} />
              </div>
            </div>
          </div>
          <Button onClick={submitUpdate} disabled={busy}>
            {draft.id ? "Salvar alteração" : "Publicar atualização"}
          </Button>

          <ul className="divide-y divide-border">
            {updates.map((u) => (
              <li key={u.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <div className="min-w-0">
                  <p className="truncate font-medium">
                    {u.title} {u.version && <span className="text-primary">· {u.version}</span>}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {u.kind} · {u.succeeded ? "bem-sucedida" : "com pendências"} ·{" "}
                    {u.published ? "publicada" : "rascunho"}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      setDraft({
                        id: u.id,
                        title: u.title,
                        body: u.body,
                        version: u.version,
                        kind: (u.kind as typeof draft.kind) ?? "melhoria",
                        succeeded: u.succeeded,
                        published: u.published,
                      })
                    }
                  >
                    Editar
                  </Button>
                  <Button size="sm" variant="destructive" onClick={() => removeUpdate(u.id)}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </Section>

        <Section title="Contato" icon={<MessageCircle className="h-4 w-4" />}>
          <p className="text-sm text-muted-foreground">
            O botão de WhatsApp aparece na tela de manutenção, na tela de banimento e nas abas públicas.
          </p>
          <p className="text-sm">
            Número atual: <b>{settings?.whatsapp ?? "—"}</b>
          </p>
        </Section>

        <Section title="Créditos" icon={<Check className="h-4 w-4" />}>
          <div className="grid gap-3 sm:grid-cols-[1fr_140px_auto] sm:items-end">
            <Field label="E-mail do usuário">
              <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </Field>
            <Field label="Créditos (use negativo para tirar)">
              <NumberField min={-1000000} max={1000000} value={amount} onChange={setAmount} placeholder="Ex: 10" />
            </Field>
            <Button onClick={doGrant} disabled={busy || !email}>
              Aplicar
            </Button>
          </div>
        </Section>

        <Section title={`Usuários (${visible.length})`} icon={<Users className="h-4 w-4" />}>
          <Input placeholder="Buscar por e-mail…" value={filter} onChange={(e) => setFilter(e.target.value)} />
          <ul className="divide-y divide-border">
            {visible.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <div className="min-w-0">
                  <p className="truncate font-medium">
                    {r.email ?? r.username ?? r.id} {r.isAdmin && <span className="text-primary">· admin</span>}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {r.freeCredits} grátis · {r.paidCredits} pagos {r.ipBlocked ? "· IP bloq." : ""}
                    {r.banned ? ` · BANIDO (${r.banReason})` : ""}
                  </p>
                </div>
                <Button size="sm" variant={r.banned ? "secondary" : "destructive"} onClick={() => toggleBan(r)}>
                  <Ban className="h-3.5 w-3.5" /> {r.banned ? "Desbanir" : "Banir"}
                </Button>
              </li>
            ))}
          </ul>
        </Section>
      </main>
    </SiteShell>
  );
}

function patchLocal(s: Settings, key: "panel_theme" | "indus_theme" | "maintenance_theme", field: string, value: string): Settings {
  const map = {
    panel_theme: "panelTheme",
    indus_theme: "indusTheme",
    maintenance_theme: "maintenanceTheme",
  } as const;
  const prop = map[key];
  return { ...s, [prop]: { ...(s[prop] as Record<string, string>), [field]: value } };
}

function Section({ title, icon, children }: { title: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="space-y-3 rounded-xl border border-border bg-card p-4">
      <h2 className="flex items-center gap-2 font-bold">
        {icon} {title}
      </h2>
      {children}
    </section>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      {children}
    </div>
  );
}

function Card({ title, value, icon }: { title: string; value: number; icon?: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-border bg-card p-3">
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        {icon} {title}
      </p>
      <p className="text-xl font-bold">{value}</p>
    </div>
  );
}
