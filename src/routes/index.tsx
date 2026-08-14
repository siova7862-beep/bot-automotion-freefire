import { SiteShell } from "@/components/SiteShell";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Flame, LayoutGrid, Wifi } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getNetworkInfo } from "@/lib/ff.functions";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Nexus — Visitas Free Fire e Painel Indus" },
      {
        name: "description",
        content:
          "Envie visitas reais e pedidos de amizade para qualquer ID do Free Fire e gerencie sua conta no painel Indus. 1 crédito grátis por dia.",
      },
      { property: "og:title", content: "Nexus — Visitas Free Fire e Painel Indus" },
      {
        property: "og:description",
        content:
          "Envie visitas reais e pedidos de amizade para qualquer ID do Free Fire e gerencie sua conta no painel Indus.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "manifest", href: "/manifest-freefire.webmanifest" }],
  }),
  component: Home,
});

function Home() {
  const navigate = useNavigate();
  const net = useServerFn(getNetworkInfo);
  const [ip, setIp] = useState<{ clientIp: string; serverIp: string; country: string } | null>(null);

  useEffect(() => {
    net({}).then(setIp);
  }, [net]);

  return (
    <SiteShell variant="ff">
      <main className="mx-auto flex min-h-screen max-w-3xl flex-col items-center justify-center gap-8 px-5 py-14 text-center">
        <img src="/icon-freefire.png" alt="Logo Nexus Free Fire" width={112} height={112} className="h-28 w-28" />
        <div>
          <h1 className="text-4xl font-black tracking-tight sm:text-5xl">NEXUS</h1>
          <p className="mt-3 text-muted-foreground">
            Visitas reais e pedidos de amizade no Free Fire + painel Indus.
          </p>
        </div>

        <div className="grid w-full gap-3 sm:grid-cols-2">
          <Button size="lg" className="h-auto flex-col gap-1 py-6" onClick={() => navigate({ to: "/freefire" })}>
            <Flame className="h-6 w-6" />
            <span className="text-base font-bold">Free Fire</span>
            <span className="text-xs font-normal opacity-80">Visitas, amigos e estatísticas</span>
          </Button>
          <Button
            size="lg"
            variant="secondary"
            className="h-auto flex-col gap-1 py-6"
            onClick={() => navigate({ to: "/painel" })}
          >
            <LayoutGrid className="h-6 w-6" />
            <span className="text-base font-bold">Indus</span>
            <span className="text-xs font-normal opacity-80">Conta, créditos e planos</span>
          </Button>
        </div>

        {ip && (
          <p className="flex items-center gap-2 text-xs text-muted-foreground">
            <Wifi className="h-3.5 w-3.5" />
            Seu IP residencial: <b>{ip.clientIp}</b> ({ip.country}) · IP do servidor: <b>{ip.serverIp}</b>
          </p>
        )}
        <Link to="/planos" className="text-xs text-muted-foreground underline">
          Ver planos pagos
        </Link>
      </main>
    </SiteShell>
  );
}
