import { SiteShell } from "@/components/SiteShell";
import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { Coins, Flame, Wifi, CalendarClock } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { SectionNav } from "@/components/SectionNav";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { getWallet, getNetworkInfo } from "@/lib/ff.functions";

export const Route = createFileRoute("/painel")({
  head: () => ({
    meta: [
      { title: "Painel Indus — Nexus" },
      { name: "description", content: "Sua conta Indus: créditos diários, histórico de visitas e status da conexão." },
      { property: "og:title", content: "Painel Indus — Nexus" },
      { property: "og:description", content: "Créditos, histórico e conexão da sua conta Nexus." },
    ],
    links: [{ rel: "manifest", href: "/manifest-indus.webmanifest" }],
  }),
  component: PainelPage,
});

type Job = {
  id: string;
  target_uid: string;
  sent: number;
  failed: number;
  credits_spent: number;
  created_at: string;
};

function PainelPage() {
  const navigate = useNavigate();
  const { user, loading } = useAuth();
  const wallet = useServerFn(getWallet);
  const net = useServerFn(getNetworkInfo);
  const [balance, setBalance] = useState<{ total: number; freeCredits: number; paidCredits: number; ipBlocked: boolean } | null>(null);
  const [ip, setIp] = useState<{ clientIp: string; serverIp: string; country: string } | null>(null);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [friendJobs, setFriendJobs] = useState<Job[]>([]);
  const [guildJobs, setGuildJobs] = useState<Job[]>([]);
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    if (!loading && !user) navigate({ to: "/auth", search: { next: "/painel" } as never });
  }, [loading, user, navigate]);

  useEffect(() => {
    if (!user) return;
    wallet({}).then(setBalance).catch(() => undefined);
    net({}).then(setIp);
    supabase.rpc("has_role", { _user_id: user.id, _role: "admin" }).then(({ data }) => setIsAdmin(Boolean(data)));
    const cols = "id, target_uid, sent, failed, credits_spent, created_at";
    supabase
      .from("visit_jobs")
      .select(cols)
      .order("created_at", { ascending: false })
      .limit(20)
      .then(({ data }) => setJobs((data ?? []) as Job[]));
    supabase
      .from("friend_jobs")
      .select(cols)
      .order("created_at", { ascending: false })
      .limit(20)
      .then(({ data }) => setFriendJobs((data ?? []) as Job[]));
    supabase
      .from("guild_jobs")
      .select(cols)
      .order("created_at", { ascending: false })
      .limit(20)
      .then(({ data }) => setGuildJobs((data ?? []) as Job[]));
  }, [user, wallet, net]);

  return (
    <SiteShell variant="indus">
      <SectionNav admin={isAdmin} />
      <main className="mx-auto max-w-3xl space-y-5 px-4 py-6">
        <div className="flex items-center gap-3">
          <img src="/icon-indus.png" alt="Indus" width={48} height={48} className="h-12 w-12" loading="lazy" />
          <div>
            <h1 className="text-2xl font-black">Painel Indus</h1>
            <p className="text-sm text-muted-foreground">{user?.email}</p>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <Card icon={<Coins className="h-4 w-4" />} label="Créditos" value={String(balance?.total ?? "—")}>
            {balance ? `${balance.freeCredits} grátis · ${balance.paidCredits} pagos` : "carregando…"}
          </Card>
          <Card icon={<CalendarClock className="h-4 w-4" />} label="Crédito diário" value={balance?.ipBlocked ? "Bloqueado" : "1 / dia"}>
            {balance?.ipBlocked ? "IP já usado por outra conta" : "Renova à meia-noite"}
          </Card>
          <Card icon={<Wifi className="h-4 w-4" />} label="Seu IP" value={ip?.clientIp ?? "—"}>
            {`Servidor: ${ip?.serverIp ?? "—"}`}
          </Card>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button asChild>
            <Link to="/freefire">
              <Flame className="h-4 w-4" /> Abrir Free Fire
            </Link>
          </Button>
          <Button asChild variant="secondary">
            <Link to="/planos">Comprar créditos</Link>
          </Button>
        </div>

        <JobHistory title="Histórico de visitas" unit="visitas" items={jobs} />
        <JobHistory title="Histórico de pedidos de amizade" unit="pedidos" items={friendJobs} />
        <JobHistory title="Histórico de pedidos de guilda" unit="pedidos" items={guildJobs} />
      </main>
    </SiteShell>
  );
}

/** Lista de envios de um serviço só — visitas e pedidos nunca se misturam. */
function JobHistory({ title, unit, items }: { title: string; unit: string; items: Job[] }) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <h2 className="mb-3 text-lg font-bold">{title}</h2>
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nenhum envio ainda.</p>
      ) : (
        <ul className="divide-y divide-border">
          {items.map((j) => (
            <li key={j.id} className="flex items-center justify-between py-2 text-sm">
              <span>
                ID <b>{j.target_uid}</b>
                <span className="ml-2 text-muted-foreground">
                  {new Date(j.created_at).toLocaleString("pt-BR")}
                </span>
              </span>
              <span className="text-muted-foreground">
                {j.sent} {unit} · {j.credits_spent} cr.
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}


function Card({
  icon,
  label,
  value,
  children,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <p className="flex items-center gap-2 text-xs text-muted-foreground">
        {icon} {label}
      </p>
      <p className="mt-1 text-2xl font-bold">{value}</p>
      <p className="text-xs text-muted-foreground">{children}</p>
    </div>
  );
}
