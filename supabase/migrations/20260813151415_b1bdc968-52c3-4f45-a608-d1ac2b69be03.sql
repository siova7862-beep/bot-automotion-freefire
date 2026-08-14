
ALTER TABLE public.app_settings ALTER COLUMN max_threads SET DEFAULT 30;
UPDATE public.app_settings SET max_threads = 30 WHERE id = 1;

ALTER TABLE public.visit_jobs ADD COLUMN IF NOT EXISTS last_tick_at timestamptz;

CREATE TABLE public.proxy_pool (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  url text NOT NULL UNIQUE,
  host text NOT NULL,
  port integer NOT NULL,
  scheme text NOT NULL DEFAULT 'http',
  country text NOT NULL DEFAULT 'BR',
  region text NOT NULL DEFAULT 'BR',
  source text NOT NULL DEFAULT 'auto',
  active boolean NOT NULL DEFAULT true,
  blocked boolean NOT NULL DEFAULT false,
  latency_ms integer,
  ok_count integer NOT NULL DEFAULT 0,
  fail_count integer NOT NULL DEFAULT 0,
  last_ok_at timestamptz,
  last_fail_at timestamptz,
  checked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.proxy_pool TO authenticated;
GRANT ALL ON public.proxy_pool TO service_role;
ALTER TABLE public.proxy_pool ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admin proxies read" ON public.proxy_pool FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'admin'));
CREATE INDEX proxy_pool_pick_idx ON public.proxy_pool (region, active, blocked, latency_ms);
