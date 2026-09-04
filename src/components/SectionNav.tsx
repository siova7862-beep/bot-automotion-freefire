import { Link, useRouterState } from "@tanstack/react-router";
import { Flame, LayoutGrid, CreditCard, Shield, LogOut, Sparkles, Gavel, Cpu } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";

const tabs = [
  { to: "/painel", label: "Indus", icon: LayoutGrid },
  { to: "/freefire", label: "Free Fire", icon: Flame },
  { to: "/tcp", label: "TCP", icon: Cpu },
  { to: "/planos", label: "Planos", icon: CreditCard },
  { to: "/atualizacoes", label: "Atualizações", icon: Sparkles },
  { to: "/banidos", label: "Banidos", icon: Gavel },
] as const;


export function SectionNav({ admin = false }: { admin?: boolean }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { user, signOut } = useAuth();

  return (
    <header className="sticky top-0 z-40 border-b border-border/60 bg-background/85 backdrop-blur">
      <div className="mx-auto flex max-w-5xl items-center gap-1 px-3 py-2.5">
        <nav className="flex flex-1 items-center gap-1 overflow-x-auto">
          {tabs.map((t) => {
            const active = pathname.startsWith(t.to);
            return (
              <Link
                key={t.to}
                to={t.to}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${
                  active
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground"
                }`}
              >
                <t.icon className="h-4 w-4" />
                {t.label}
              </Link>
            );
          })}
          {admin && (
            <Link
              to="/admin"
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${
                pathname.startsWith("/admin")
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-accent hover:text-foreground"
              }`}
            >
              <Shield className="h-4 w-4" />
              Admin
            </Link>
          )}
        </nav>
        {user && (
          <Button variant="ghost" size="sm" onClick={() => signOut()} title="Sair">
            <LogOut className="h-4 w-4" />
          </Button>
        )}
      </div>
    </header>
  );
}
