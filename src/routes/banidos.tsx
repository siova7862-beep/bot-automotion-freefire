import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { ShieldAlert, ShieldCheck } from "lucide-react";
import { SiteShell, WhatsAppButton } from "@/components/SiteShell";
import { SectionNav } from "@/components/SectionNav";
import { listPublicBans } from "@/lib/ff.functions";
import { useSiteConfig } from "@/lib/site-config";

export const Route = createFileRoute("/banidos")({
  head: () => ({
    meta: [
      { title: "Contas banidas — Nexus Visitas" },
      { name: "description", content: "Lista pública de contas suspensas por uso indevido do painel de visitas." },
      { property: "og:title", content: "Contas banidas — Nexus Visitas" },
      { property: "og:description", content: "Contas suspensas por uso indevido do painel de visitas Free Fire." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: BansPage,
});

type Ban = Awaited<ReturnType<typeof listPublicBans>>[number];

function BansPage() {
  const load = useServerFn(listPublicBans);
  const { config } = useSiteConfig();
  const [items, setItems] = useState<Ban[] | null>(null);

  useEffect(() => {
    load({})
      .then((r) => setItems(r as Ban[]))
      .catch(() => setItems([]));
  }, [load]);

  return (
    <SiteShell variant="indus" bypassMaintenance>
      <SectionNav />
      <main className="mx-auto max-w-3xl space-y-6 px-4 py-8">
        <header className="space-y-2">
          <p className="inline-flex items-center gap-2 rounded-full bg-destructive/15 px-3 py-1 text-xs font-semibold text-destructive">
            <ShieldAlert className="h-3.5 w-3.5" /> Moderação
          </p>
          <h1 className="text-3xl font-black tracking-tight">Contas banidas</h1>
          <p className="text-sm text-muted-foreground">
            Contas suspensas por burlar limites, abusar de créditos ou usar o painel de forma indevida.
          </p>
        </header>

        {items === null && <p className="text-sm text-muted-foreground">Carregando…</p>}
        {items?.length === 0 && (
          <div className="flex items-center gap-3 rounded-2xl border border-border bg-card p-6">
            <ShieldCheck className="h-6 w-6 text-primary" />
            <p className="text-sm text-muted-foreground">Nenhuma conta banida no momento. Comunidade limpa!</p>
          </div>
        )}

        <ul className="space-y-3">
          {(items ?? []).map((b) => (
            <li key={b.id} className="rounded-2xl border border-border bg-card p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold">{b.label}</p>
                <span className="text-xs text-muted-foreground">
                  {new Date(b.createdAt).toLocaleDateString("pt-BR")}
                </span>
              </div>
              <p className="mt-1 text-sm text-muted-foreground">{b.reason}</p>
            </li>
          ))}
        </ul>

        <div className="flex justify-center pt-2">
          <WhatsAppButton number={config?.whatsapp ?? ""} label="Contestar banimento" />
        </div>
      </main>
    </SiteShell>
  );
}
