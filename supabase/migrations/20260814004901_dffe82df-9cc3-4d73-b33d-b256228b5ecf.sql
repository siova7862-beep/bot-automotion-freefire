
CREATE TYPE public.app_role AS ENUM ('admin','user');

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text,
  username text,
  birth_date date,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own profile read" ON public.profiles FOR SELECT TO authenticated USING (auth.uid() = id);
CREATE POLICY "own profile write" ON public.profiles FOR INSERT TO authenticated WITH CHECK (auth.uid() = id);
CREATE POLICY "own profile update" ON public.profiles FOR UPDATE TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own roles read" ON public.user_roles FOR SELECT TO authenticated USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;

CREATE TABLE public.credits (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  free_credits integer NOT NULL DEFAULT 0,
  paid_credits integer NOT NULL DEFAULT 0,
  ip_blocked boolean NOT NULL DEFAULT false,
  signup_ip text,
  last_reset date NOT NULL DEFAULT (now() AT TIME ZONE 'America/Belem')::date,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.credits TO authenticated;
GRANT ALL ON public.credits TO service_role;
ALTER TABLE public.credits ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own credits read" ON public.credits FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "admin credits read" ON public.credits FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'admin'));

CREATE TABLE public.ip_locks (
  ip text PRIMARY KEY,
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.ip_locks TO service_role;
ALTER TABLE public.ip_locks ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.visit_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  target_uid text NOT NULL,
  requested integer NOT NULL,
  sent integer NOT NULL DEFAULT 0,
  failed integer NOT NULL DEFAULT 0,
  credits_spent integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'done',
  player jsonb,
  used_ip text,
  region text NOT NULL DEFAULT 'BR',
  nick_prefix text NOT NULL DEFAULT '',
  last_error text,
  current_ip text,
  ip_rotations integer NOT NULL DEFAULT 0,
  threads integer NOT NULL DEFAULT 1,
  thread_stats jsonb NOT NULL DEFAULT '[]'::jsonb,
  refunded_credits integer NOT NULL DEFAULT 0,
  refunded_visits integer NOT NULL DEFAULT 0,
  last_tick_at timestamptz,
  mode text NOT NULL DEFAULT 'visit',
  started_at timestamptz,
  finished_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.visit_jobs TO authenticated;
GRANT ALL ON public.visit_jobs TO service_role;
ALTER TABLE public.visit_jobs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own jobs read" ON public.visit_jobs FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "admin jobs read" ON public.visit_jobs FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'admin'));
CREATE INDEX visit_jobs_status_idx ON public.visit_jobs (status, updated_at);
CREATE INDEX visit_jobs_user_idx ON public.visit_jobs (user_id, created_at DESC);
ALTER TABLE public.visit_jobs REPLICA IDENTITY FULL;
ALTER PUBLICATION supabase_realtime ADD TABLE public.visit_jobs;

CREATE TABLE public.friend_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  target_uid text NOT NULL,
  requested integer NOT NULL,
  sent integer NOT NULL DEFAULT 0,
  failed integer NOT NULL DEFAULT 0,
  credits_spent integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'done',
  player jsonb,
  used_ip text,
  region text NOT NULL DEFAULT 'BR',
  nick_prefix text NOT NULL DEFAULT '',
  last_error text,
  current_ip text,
  ip_rotations integer NOT NULL DEFAULT 0,
  threads integer NOT NULL DEFAULT 1,
  thread_stats jsonb NOT NULL DEFAULT '[]'::jsonb,
  refunded_credits integer NOT NULL DEFAULT 0,
  refunded_visits integer NOT NULL DEFAULT 0,
  last_tick_at timestamptz,
  mode text NOT NULL DEFAULT 'friend',
  started_at timestamptz,
  finished_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.friend_jobs TO authenticated;
GRANT ALL ON public.friend_jobs TO service_role;
ALTER TABLE public.friend_jobs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own friend jobs read" ON public.friend_jobs FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "admin friend jobs read" ON public.friend_jobs FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'admin'));
CREATE INDEX friend_jobs_status_idx ON public.friend_jobs (status, updated_at);
CREATE INDEX friend_jobs_user_idx ON public.friend_jobs (user_id, created_at DESC);
ALTER TABLE public.friend_jobs REPLICA IDENTITY FULL;
ALTER PUBLICATION supabase_realtime ADD TABLE public.friend_jobs;

CREATE TABLE public.outbound_ips (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  label text NOT NULL,
  proxy_url text,
  region text NOT NULL DEFAULT 'AUTO',
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.outbound_ips TO authenticated;
GRANT ALL ON public.outbound_ips TO service_role;
ALTER TABLE public.outbound_ips ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admin manage ips" ON public.outbound_ips FOR ALL TO authenticated USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
INSERT INTO public.outbound_ips (label, proxy_url, region) VALUES ('Servidor (padrão)', NULL, 'AUTO');

CREATE TABLE public.app_settings (
  id integer PRIMARY KEY DEFAULT 1,
  maintenance_enabled boolean NOT NULL DEFAULT false,
  maintenance_title text NOT NULL DEFAULT 'Em manutenção',
  maintenance_message text NOT NULL DEFAULT 'Estamos melhorando o sistema. Voltamos já!',
  maintenance_theme jsonb NOT NULL DEFAULT '{"bg":"#0b0b0f","card":"#15151d","fg":"#f5f5f7","muted":"#9a9aa8","primary":"#ff6a00","border":"#26262f"}'::jsonb,
  panel_theme jsonb NOT NULL DEFAULT '{"bg":"#08080c","card":"#12121a","fg":"#f5f5f7","muted":"#9a9aa8","primary":"#ff6a00","primaryFg":"#0b0b0f","border":"#23232d","accent":"#1c1c26"}'::jsonb,
  indus_theme jsonb NOT NULL DEFAULT '{"bg":"#070d14","card":"#0f1a26","fg":"#eaf2ff","muted":"#8ba3bd","primary":"#3ea6ff","primaryFg":"#04121f","border":"#1b2b3d","accent":"#152436"}'::jsonb,
  release_version text NOT NULL DEFAULT 'OB54',
  visits_per_credit integer NOT NULL DEFAULT 10,
  max_visits_per_job integer NOT NULL DEFAULT 500,
  friends_per_credit integer NOT NULL DEFAULT 10,
  max_friends_per_job integer NOT NULL DEFAULT 500,
  nick_mode text NOT NULL DEFAULT 'random',
  nick_prefix text NOT NULL DEFAULT '',
  default_region text NOT NULL DEFAULT 'BR',
  rotate_ip_on_fail boolean NOT NULL DEFAULT true,
  whatsapp text NOT NULL DEFAULT '+14389423427',
  max_threads integer NOT NULL DEFAULT 30,
  auto_refund boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT app_settings_singleton CHECK (id = 1)
);
GRANT SELECT ON public.app_settings TO authenticated;
GRANT ALL ON public.app_settings TO service_role;
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "settings auth read" ON public.app_settings FOR SELECT TO authenticated USING (true);
CREATE POLICY "settings admin write" ON public.app_settings FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
INSERT INTO public.app_settings (id) VALUES (1);

CREATE TABLE public.bans (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  reason text NOT NULL DEFAULT 'Violação das regras',
  banned_at timestamptz NOT NULL DEFAULT now(),
  banned_by uuid
);
GRANT SELECT ON public.bans TO authenticated;
GRANT ALL ON public.bans TO service_role;
ALTER TABLE public.bans ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own ban read" ON public.bans FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "admin ban read" ON public.bans FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'admin'));

CREATE TABLE public.rate_buckets (
  bucket text PRIMARY KEY,
  hits integer NOT NULL DEFAULT 0,
  window_start timestamptz NOT NULL DEFAULT now(),
  blocked_until timestamptz
);
GRANT ALL ON public.rate_buckets TO service_role;
ALTER TABLE public.rate_buckets ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.security_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL,
  ip text,
  email text,
  user_id uuid,
  detail jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.security_events TO authenticated;
GRANT ALL ON public.security_events TO service_role;
ALTER TABLE public.security_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admin events read" ON public.security_events FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'admin'));
CREATE INDEX security_events_created_idx ON public.security_events (created_at DESC);

CREATE OR REPLACE FUNCTION public.rate_limit_hit(
  _bucket text, _limit integer, _window_seconds integer, _block_seconds integer DEFAULT 0
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.rate_buckets%ROWTYPE;
BEGIN
  INSERT INTO public.rate_buckets (bucket, hits, window_start)
  VALUES (_bucket, 0, now())
  ON CONFLICT (bucket) DO NOTHING;

  SELECT * INTO r FROM public.rate_buckets WHERE bucket = _bucket FOR UPDATE;

  IF r.blocked_until IS NOT NULL AND r.blocked_until > now() THEN
    RETURN jsonb_build_object('allowed', false, 'retry_after',
      GREATEST(1, EXTRACT(EPOCH FROM (r.blocked_until - now()))::int));
  END IF;

  IF r.window_start < now() - make_interval(secs => _window_seconds) THEN
    UPDATE public.rate_buckets SET hits = 1, window_start = now(), blocked_until = NULL
     WHERE bucket = _bucket;
    RETURN jsonb_build_object('allowed', true, 'remaining', _limit - 1);
  END IF;

  IF r.hits + 1 > _limit THEN
    UPDATE public.rate_buckets
       SET blocked_until = now() + make_interval(secs => GREATEST(_block_seconds, _window_seconds))
     WHERE bucket = _bucket;
    RETURN jsonb_build_object('allowed', false, 'retry_after',
      GREATEST(_block_seconds, _window_seconds));
  END IF;

  UPDATE public.rate_buckets SET hits = r.hits + 1 WHERE bucket = _bucket;
  RETURN jsonb_build_object('allowed', true, 'remaining', _limit - (r.hits + 1));
END; $$;

CREATE OR REPLACE FUNCTION public.rate_limit_reset(_bucket text)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  DELETE FROM public.rate_buckets WHERE bucket = _bucket;
$$;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE is_owner boolean;
BEGIN
  is_owner := lower(COALESCE(NEW.email,'')) = 'thaysonsilvacavalcante555@gmail.com';

  INSERT INTO public.profiles (id, email, username, birth_date)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data ->> 'username', split_part(COALESCE(NEW.email,''),'@',1)),
    NULLIF(NEW.raw_user_meta_data ->> 'birth_date','')::date
  ) ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.credits (user_id, free_credits, paid_credits)
  VALUES (NEW.id, 1, CASE WHEN is_owner THEN 100000 ELSE 0 END)
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'user') ON CONFLICT DO NOTHING;
  IF is_owner THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'admin') ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END; $$;

CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

CREATE OR REPLACE FUNCTION public.reset_daily_credits()
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE public.credits
     SET free_credits = CASE WHEN ip_blocked THEN 0 ELSE 1 END,
         last_reset = (now() AT TIME ZONE 'America/Belem')::date,
         updated_at = now()
   WHERE last_reset < (now() AT TIME ZONE 'America/Belem')::date;
$$;

REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.reset_daily_credits() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.rate_limit_hit(text,integer,integer,integer) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.rate_limit_reset(text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated;

CREATE TABLE public.app_updates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  version text NOT NULL DEFAULT '',
  body text NOT NULL DEFAULT '',
  kind text NOT NULL DEFAULT 'novidade',
  succeeded boolean NOT NULL DEFAULT true,
  published boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.app_updates TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.app_updates TO authenticated;
GRANT ALL ON public.app_updates TO service_role;
ALTER TABLE public.app_updates ENABLE ROW LEVEL SECURITY;
CREATE POLICY "updates public read" ON public.app_updates FOR SELECT TO anon, authenticated USING (published = true);
CREATE POLICY "updates admin read" ON public.app_updates FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'admin'));
CREATE POLICY "updates admin write" ON public.app_updates FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE INDEX app_updates_created_idx ON public.app_updates (created_at DESC);

INSERT INTO public.app_updates (title, version, body, kind, succeeded) VALUES
  ('Visitas e pedidos separados', 'v3.0', 'Agora visitas e pedidos de amizade têm motores e registros separados: cada envio fica no seu próprio lugar e as contagens nunca se misturam.', 'novidade', true),
  ('Envio em até 30 threads', 'v2.0', 'Você escolhe quantas threads usar. Cada thread usa um IP próprio e troca de IP sozinha se der erro.', 'melhoria', true),
  ('Contagem exata + devolução de crédito', 'v2.0', 'Se você pedir 10 envios, chegam exatamente 10. O que não conseguir enviar volta como crédito automaticamente.', 'correcao', true);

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
