import { SiteShell } from "@/components/SiteShell";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { MessageCircle } from "lucide-react";
import { SectionNav } from "@/components/SectionNav";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/planos")({
  head: () => ({
    meta: [
      { title: "Planos e créditos — Nexus" },
      { name: "description", content: "Compre pacotes de créditos para enviar mais visitas no Free Fire. Atendimento por WhatsApp." },
      { property: "og:title", content: "Planos e créditos — Nexus" },
      { property: "og:description", content: "Pacotes de créditos com liberação manual via WhatsApp." },
    ],
    links: [{ rel: "manifest", href: "/manifest-indus.webmanifest" }],
  }),
  component: PlanosPage,
});

const WPP = "14389423427";
const plans = [
  { name: "Starter", credits: 10, price: "R$ 10", desc: "100 visitas" },
  { name: "Pro", credits: 50, price: "R$ 40", desc: "500 visitas" },
  { name: "Ultra", credits: 150, price: "R$ 100", desc: "1500 visitas" },
];

function PlanosPage() {
  const { user } = useAuth();
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    if (!user) return;
    supabase.rpc("has_role", { _user_id: user.id, _role: "admin" }).then(({ data }) => setIsAdmin(Boolean(data)));
  }, [user]);

  return (
    <SiteShell variant="indus">
      <SectionNav admin={isAdmin} />
      <main className="mx-auto max-w-3xl space-y-5 px-4 py-6">
        <div>
          <h1 className="text-2xl font-black">Planos e créditos</h1>
          <p className="text-sm text-muted-foreground">
            Você ganha 1 crédito grátis por dia. Para mais volume, fale no WhatsApp — a liberação é feita na hora.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          {plans.map((p) => (
            <div key={p.name} className="flex flex-col rounded-xl border border-border bg-card p-4">
              <h2 className="text-lg font-bold">{p.name}</h2>
              <p className="text-3xl font-black text-primary">{p.price}</p>
              <p className="text-sm text-muted-foreground">
                {p.credits} créditos · {p.desc}
              </p>
              <Button asChild className="mt-4">
                <a
                  href={`https://wa.me/${WPP}?text=${encodeURIComponent(
                    `Olá! Quero o plano ${p.name} (${p.credits} créditos). Meu e-mail: ${user?.email ?? ""}`,
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <MessageCircle className="h-4 w-4" /> Comprar
                </a>
              </Button>
            </div>
          ))}
        </div>

        <p className="text-xs text-muted-foreground">
          Pagamento e liberação manual pelo WhatsApp +1 438 942 3427.
        </p>
      </main>
    </SiteShell>
  );
}
