import { useEffect, useState } from "react";
import { getPublicConfig } from "@/lib/ff.functions";

export type SiteConfig = Awaited<ReturnType<typeof getPublicConfig>>;

let cache: SiteConfig | null = null;
let inflight: Promise<SiteConfig> | null = null;

export async function fetchSiteConfig(force = false): Promise<SiteConfig> {
  if (cache && !force) return cache;
  if (!inflight || force) {
    inflight = (getPublicConfig as unknown as (a: Record<string, never>) => Promise<SiteConfig>)({}).then((c) => {
      cache = c;
      inflight = null;
      return c;
    });
  }
  return inflight;
}

export function useSiteConfig() {
  const [config, setConfig] = useState<SiteConfig | null>(cache);
  const [loading, setLoading] = useState(!cache);

  useEffect(() => {
    let alive = true;
    fetchSiteConfig()
      .then((c) => {
        if (!alive) return;
        setConfig(c);
        setLoading(false);
      })
      .catch(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, []);

  return { config, loading, refresh: () => fetchSiteConfig(true).then(setConfig) };
}

/** Converte o tema salvo no admin em variáveis CSS do design system. */
export function themeVars(theme: Record<string, string> | undefined): React.CSSProperties {
  if (!theme) return {};
  const v: Record<string, string> = {};
  if (theme["bg"]) v["--background"] = theme["bg"];
  if (theme["fg"]) v["--foreground"] = theme["fg"];
  if (theme["card"]) {
    v["--card"] = theme["card"];
    v["--popover"] = theme["card"];
    v["--secondary"] = theme["card"];
  }
  if (theme["fg"]) {
    v["--card-foreground"] = theme["fg"];
    v["--popover-foreground"] = theme["fg"];
    v["--secondary-foreground"] = theme["fg"];
    v["--accent-foreground"] = theme["fg"];
  }
  if (theme["muted"]) v["--muted-foreground"] = theme["muted"];
  if (theme["primary"]) {
    v["--primary"] = theme["primary"];
    v["--ring"] = theme["primary"];
  }
  if (theme["primaryFg"]) v["--primary-foreground"] = theme["primaryFg"];
  if (theme["border"]) {
    v["--border"] = theme["border"];
    v["--input"] = theme["border"];
  }
  if (theme["accent"]) {
    v["--accent"] = theme["accent"];
    v["--muted"] = theme["accent"];
  }
  return v as React.CSSProperties;
}
