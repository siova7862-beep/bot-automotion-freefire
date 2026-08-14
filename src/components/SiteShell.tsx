import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import { Wrench, ShieldAlert, MessageCircle, Clock, Loader2 } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { useSiteConfig, themeVars } from "@/lib/site-config";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";

function waLink(number: string) {
  return `https://wa.me/${(number || "").replace(/[^\d]/g, "")}`;
}

/** Botão de contato do dono do site. */
export function WhatsAppButton({ number, label = "Falar no WhatsApp" }: { number: string; label?: string }) {
  if (!number) return null;
  return (
    <a
      href={waLink(number)}
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center justify-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-lg transition-transform hover:scale-[1.03]"
    >
      <MessageCircle className="h-4 w-4" />
      {label}
    </a>
  );
}

function Clockish() {
  const [now, setNow] = useState<string>("");
  useEffect(() => {
    const t = setInterval(() => setNow(new Date().toLocaleTimeString("pt-BR")), 1000);
    return () => clearInterval(t);
  }, []);
  if (!now) return null;
  return (
    <p className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
      <Clock className="h-3.5 w-3.5" /> {now}
    </p>
  );
}

/**
 * Aplica o tema configurado no painel admin, mostra a tela de manutenção
 * (admins continuam com acesso normal) e a tela de conta banida.
 */
export function SiteShell({
  variant = "ff",
  children,
  bypassMaintenance = false,
}: {
  variant?: "ff" | "indus";
  children: ReactNode;
  bypassMaintenance?: boolean;
}) {
  const { config, loading: configLoading } = useSiteConfig();
  const { user } = useAuth();
  const [isAdmin, setIsAdmin] = useState(false);
  const [checked, setChecked] = useState(false);
  const [ban, setBan] = useState<{ reason: string; created_at: string } | null>(null);

  useEffect(() => {
    if (!user) {
      setIsAdmin(false);
      setBan(null);
      setChecked(true);
      return;
    }
    let alive = true;
    setChecked(false);
    supabase.rpc("has_role", { _user_id: user.id, _role: "admin" }).then(({ data }) => {
      if (!alive) return;
      setIsAdmin(Boolean(data));
      setChecked(true);
    });
    supabase
      .from("bans")
      .select("reason, banned_at")
      .eq("user_id", user.id)
      .maybeSingle()
      .then(({ data }) => alive && setBan(data ? { reason: data.reason, created_at: data.banned_at } : null));
    return () => {
      alive = false;
    };
  }, [user]);

  const wa = config?.whatsapp ?? "";

  // Trava de carregamento: nada do site aparece antes de sabermos se está em
  // manutenção e se quem entrou é admin. Evita a tela piscar e impede navegar.
  if (!bypassMaintenance && (configLoading || !config || !checked)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background text-foreground">
        <Loader2 className="h-7 w-7 animate-spin text-primary" />
        <span className="sr-only">Carregando…</span>
      </div>
    );
  }

  if (ban && !isAdmin) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-5 py-10 text-foreground">
        <div className="w-full max-w-md space-y-5 rounded-3xl border border-destructive/40 bg-card p-8 text-center shadow-2xl">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-destructive/15">
            <ShieldAlert className="h-8 w-8 text-destructive" />
          </div>
          <div>
            <h1 className="text-2xl font-black">Conta banida</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Seu acesso ao sistema foi suspenso por um administrador.
            </p>
          </div>
          <div className="rounded-xl bg-secondary p-4 text-left">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Motivo</p>
            <p className="mt-1 text-sm">{ban.reason}</p>
            <p className="mt-2 text-xs text-muted-foreground">
              Desde {new Date(ban.created_at).toLocaleDateString("pt-BR")}
            </p>
          </div>
          <WhatsAppButton number={wa} label="Pedir revisão no WhatsApp" />
          <p className="text-xs text-muted-foreground">
            <Link to="/atualizacoes" className="underline">
              Ver atualizações do sistema
            </Link>
          </p>
        </div>
      </div>
    );
  }

  if (config?.maintenance && !isAdmin && !bypassMaintenance) {
    return (
      <div
        className="relative flex min-h-screen items-center justify-center overflow-hidden bg-background px-5 py-10 text-foreground"
        style={themeVars(config.maintenanceTheme as Record<string, string>)}
      >
        <div className="pointer-events-none absolute -top-32 left-1/2 h-72 w-72 -translate-x-1/2 rounded-full bg-primary/25 blur-3xl" />
        <div className="relative w-full max-w-lg space-y-6 rounded-3xl border border-border bg-card p-9 text-center shadow-2xl">
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-3xl bg-primary/15">
            <Wrench className="h-10 w-10 animate-pulse text-primary" />
          </div>
          <div className="space-y-2">
            <h1 className="text-3xl font-black tracking-tight">{config.maintenanceTitle}</h1>
            <p className="whitespace-pre-line text-sm text-muted-foreground">{config.maintenanceMessage}</p>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
            <div className="h-full w-1/3 animate-[shimmer_1.6s_ease-in-out_infinite] rounded-full bg-primary" />
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <WhatsAppButton number={wa} />
            <Link
              to="/atualizacoes"
              className="inline-flex items-center justify-center rounded-full border border-border px-5 py-2.5 text-sm font-semibold transition-colors hover:bg-accent"
            >
              Ver atualizações
            </Link>
          </div>
          <Clockish />
        </div>
      </div>
    );
  }

  const theme = variant === "indus" ? config?.indusTheme : config?.panelTheme;
  return (
    <div
      className={`${variant === "indus" ? "theme-indus" : "theme-ff"} min-h-screen bg-background text-foreground`}
      style={themeVars(theme as Record<string, string> | undefined)}
    >
      {children}
    </div>
  );
}
