import { SiteShell } from "@/components/SiteShell";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
import { useAuth } from "@/hooks/useAuth";
import { signInSecure, signUpSecure, resetPasswordSecure } from "@/lib/auth.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Entrar — Nexus" },
      {
        name: "description",
        content: "Área de acesso da Nexus, com limite de tentativas e proteção contra abusos.",
      },
      { property: "og:title", content: "Entrar — Nexus" },
      { property: "og:description", content: "Acesse sua conta Nexus com Google ou e-mail e senha." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AuthPage,
});

type Mode = "login" | "signup" | "reset";

function safeNext(value: string | null): string {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return "/freefire";
  return value;
}

function AuthPage() {
  const navigate = useNavigate();
  const { user, loading } = useAuth();
  const doSignIn = useServerFn(signInSecure);
  const doSignUp = useServerFn(signUpSecure);
  const doReset = useServerFn(resetPasswordSecure);

  const [mode, setMode] = useState<Mode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [next, setNext] = useState("/freefire");

  useEffect(() => {
    setNext(safeNext(new URLSearchParams(window.location.search).get("next")));
  }, []);

  useEffect(() => {
    if (!loading && user) navigate({ to: next });
  }, [loading, user, next, navigate]);

  const withGoogle = async () => {
    setBusy(true);
    const result = await lovable.auth.signInWithOAuth("google", {
      redirect_uri: window.location.origin,
    });
    if (result.error) {
      setBusy(false);
      toast.error("Não foi possível entrar com o Google");
      return;
    }
    if (result.redirected) return;
    navigate({ to: next });
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === "reset") {
        const r = await doReset({ data: { email, redirectTo: `${window.location.origin}/auth` } });
        if (!r.ok) throw new Error(r.error);
        toast.success(r.message);
        setMode("login");
        return;
      }

      const r =
        mode === "login"
          ? await doSignIn({ data: { email, password } })
          : await doSignUp({ data: { email, password } });

      if (!r.ok) throw new Error(r.error);

      if (r.session) {
        const { error } = await supabase.auth.setSession(r.session);
        if (error) throw new Error("Não foi possível abrir a sessão.");
        toast.success(r.message);
        navigate({ to: next });
        return;
      }
      toast.success(r.message);
      setMode("login");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro inesperado");
    } finally {
      setBusy(false);
    }
  };

  const title = mode === "login" ? "Entrar" : mode === "signup" ? "Criar conta" : "Recuperar senha";

  return (
    <SiteShell variant="ff" bypassMaintenance>
      <div className="flex min-h-screen items-center justify-center px-4 py-10">
        <div className="w-full max-w-sm space-y-5 rounded-2xl border border-border bg-card p-6">
          <div className="text-center">
            <img src="/icon-freefire.png" alt="Logo Nexus" width={64} height={64} className="mx-auto h-16 w-16" loading="lazy" />
            <h1 className="mt-3 text-2xl font-bold">{title}</h1>
            <p className="text-sm text-muted-foreground">Ganhe 1 crédito grátis por dia.</p>
          </div>

          <Button className="w-full" variant="secondary" onClick={withGoogle} disabled={busy}>
            Continuar com Google
          </Button>

          <div className="flex items-center gap-3 text-xs text-muted-foreground">
            <span className="h-px flex-1 bg-border" /> ou <span className="h-px flex-1 bg-border" />
          </div>

          <form onSubmit={submit} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="email">E-mail</Label>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            {mode !== "reset" && (
              <div className="space-y-1.5">
                <Label htmlFor="password">Senha</Label>
                <Input
                  id="password"
                  type="password"
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                  minLength={mode === "signup" ? 8 : 1}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
                {mode === "signup" && (
                  <p className="text-xs text-muted-foreground">Mínimo de 8 caracteres, com letras e números.</p>
                )}
              </div>
            )}

            <Button type="submit" className="w-full" disabled={busy}>
              {busy ? "Aguarde…" : title}
            </Button>
          </form>

          <div className="space-y-1 text-center text-sm text-muted-foreground">
            <button
              type="button"
              className="w-full underline"
              onClick={() => setMode(mode === "login" ? "signup" : "login")}
            >
              {mode === "login" ? "Não tenho conta" : "Já tenho conta"}
            </button>
            {mode !== "reset" && (
              <button type="button" className="w-full underline" onClick={() => setMode("reset")}>
                Esqueci minha senha
              </button>
            )}
          </div>
        </div>
      </div>
    </SiteShell>
  );
}
