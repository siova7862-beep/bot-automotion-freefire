import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Sparkles, Wrench, Bug, Megaphone, CheckCircle2, AlertTriangle, Rocket } from "lucide-react";
import { SiteShell, WhatsAppButton } from "@/components/SiteShell";
import { SectionNav } from "@/components/SectionNav";
import { listPublicUpdates } from "@/lib/ff.functions";
import { useSiteConfig } from "@/lib/site-config";

export const Route = createFileRoute("/atualizacoes")({
  head: () => ({
    meta: [
      { title: "Atualizações do sistema — Nexus Visitas" },
      {
        name: "description",
        content: "Veja tudo o que foi implementado, melhorado e corrigido no painel de visitas Free Fire.",
      },
      { property: "og:title", content: "Atualizações do sistema — Nexus Visitas" },
      {
        property: "og:description",
        content: "Novidades, melhorias e correções aplicadas no painel de visitas Free Fire.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: UpdatesPage,
});

type Update = Awaited<ReturnType<typeof listPublicUpdates>>[number];

const KIND: Record<string, { label: string; icon: typeof Sparkles }> = {
  novidade: { label: "Novidade", icon: Sparkles },
  melhoria: { label: "Melhoria", icon: Rocket },
  correcao: { label: "Correção", icon: Bug },
  aviso: { label: "Aviso", icon: Megaphone },
};

function UpdatesPage() {
  const load = useServerFn(listPublicUpdates);
  const { config } = useSiteConfig();
  const [items, setItems] = useState<Update[] | null>(null);

  useEffect(() => {
    load({})
      .then((r) => setItems(r as Update[]))
      .catch(() => setItems([]));
  }, [load]);

  return (
    <SiteShell variant="indus" bypassMaintenance>
      <SectionNav />
      <main className="mx-auto max-w-3xl space-y-6 px-4 py-8">
        <header className="space-y-2">
          <p className="inline-flex items-center gap-2 rounded-full bg-primary/15 px-3 py-1 text-xs font-semibold text-primary">
            <Wrench className="h-3.5 w-3.5" /> Changelog
          </p>
          <h1 className="text-3xl font-black tracking-tight">Atualizações</h1>
          <p className="text-sm text-muted-foreground">
            Tudo que foi implementado, melhorado ou corrigido no sistema — e se a atualização foi bem-sucedida.
          </p>
        </header>

        {items === null && <p className="text-sm text-muted-foreground">Carregando…</p>}
        {items?.length === 0 && (
          <p className="rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground">
            Nenhuma atualização publicada ainda.
          </p>
        )}

        <ol className="relative space-y-4 border-l border-border pl-5">
          {(items ?? []).map((u) => {
            const meta = KIND[u.kind] ?? KIND["melhoria"]!;
            const Icon = meta.icon;
            return (
              <li key={u.id} className="relative rounded-2xl border border-border bg-card p-5">
                <span className="absolute -left-[27px] top-6 flex h-4 w-4 items-center justify-center rounded-full border-2 border-background bg-primary" />
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-2.5 py-1 text-xs font-semibold">
                    <Icon className="h-3.5 w-3.5" /> {meta.label}
                  </span>
                  {u.version && (
                    <span className="rounded-full bg-primary/15 px-2.5 py-1 text-xs font-semibold text-primary">
                      {u.version}
                    </span>
                  )}
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${
                      u.succeeded ? "bg-primary/15 text-primary" : "bg-destructive/15 text-destructive"
                    }`}
                  >
                    {u.succeeded ? <CheckCircle2 className="h-3.5 w-3.5" /> : <AlertTriangle className="h-3.5 w-3.5" />}
                    {u.succeeded ? "Bem-sucedida" : "Com pendências"}
                  </span>
                  <span className="ml-auto text-xs text-muted-foreground">
                    {new Date(u.createdAt).toLocaleDateString("pt-BR")}
                  </span>
                </div>
                <h2 className="mt-3 text-lg font-bold">{u.title}</h2>
                <p className="mt-1 whitespace-pre-line text-sm text-muted-foreground">{u.body}</p>
              </li>
            );
          })}
        </ol>

        <div className="flex justify-center pt-2">
          <WhatsAppButton number={config?.whatsapp ?? ""} label="Sugerir melhoria" />
        </div>
      </main>
    </SiteShell>
  );
}
