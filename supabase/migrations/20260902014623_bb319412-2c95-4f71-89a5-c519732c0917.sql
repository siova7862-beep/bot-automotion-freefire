CREATE TABLE public.tcp_jobs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued',
  requested INTEGER NOT NULL DEFAULT 1,
  online INTEGER NOT NULL DEFAULT 0,
  failed INTEGER NOT NULL DEFAULT 0,
  region TEXT NOT NULL DEFAULT 'BR',
  threads INTEGER NOT NULL DEFAULT 5,
  fixed_uid TEXT NOT NULL DEFAULT '',
  credits_spent INTEGER NOT NULL DEFAULT 0,
  refunded_credits INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  last_tick_at TIMESTAMPTZ,
  started_at TIMESTAMPTZ,
  finished_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tcp_jobs TO authenticated;
GRANT ALL ON public.tcp_jobs TO service_role;
ALTER TABLE public.tcp_jobs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "tcp_jobs_own" ON public.tcp_jobs FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE TABLE public.tcp_accounts (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  job_id UUID NOT NULL REFERENCES public.tcp_jobs(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  slot INTEGER NOT NULL DEFAULT 0,
  uid TEXT NOT NULL DEFAULT '',
  nickname TEXT NOT NULL DEFAULT '',
  region TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'starting',
  game_server TEXT NOT NULL DEFAULT '',
  chat_server TEXT NOT NULL DEFAULT '',
  clan_id TEXT NOT NULL DEFAULT '',
  tcp_ok BOOLEAN NOT NULL DEFAULT false,
  last_error TEXT,
  last_seen TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, DELETE ON public.tcp_accounts TO authenticated;
GRANT ALL ON public.tcp_accounts TO service_role;
ALTER TABLE public.tcp_accounts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "tcp_accounts_own" ON public.tcp_accounts FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "tcp_accounts_own_del" ON public.tcp_accounts FOR DELETE TO authenticated USING (user_id = auth.uid());
CREATE INDEX tcp_accounts_job_idx ON public.tcp_accounts(job_id, slot);

CREATE TABLE public.tcp_secrets (
  account_id UUID NOT NULL PRIMARY KEY REFERENCES public.tcp_accounts(id) ON DELETE CASCADE,
  jwt TEXT NOT NULL DEFAULT '',
  access_token TEXT NOT NULL DEFAULT '',
  open_id TEXT NOT NULL DEFAULT '',
  server_url TEXT NOT NULL DEFAULT '',
  key_hex TEXT NOT NULL DEFAULT '',
  iv_hex TEXT NOT NULL DEFAULT '',
  ts BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT ALL ON public.tcp_secrets TO service_role;
ALTER TABLE public.tcp_secrets ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.tcp_commands (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  job_id UUID NOT NULL REFERENCES public.tcp_jobs(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  command TEXT NOT NULL,
  target_uid TEXT NOT NULL DEFAULT '',
  args TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'done',
  ok_count INTEGER NOT NULL DEFAULT 0,
  fail_count INTEGER NOT NULL DEFAULT 0,
  result TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, DELETE ON public.tcp_commands TO authenticated;
GRANT ALL ON public.tcp_commands TO service_role;
ALTER TABLE public.tcp_commands ENABLE ROW LEVEL SECURITY;
CREATE POLICY "tcp_commands_own" ON public.tcp_commands FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "tcp_commands_own_del" ON public.tcp_commands FOR DELETE TO authenticated USING (user_id = auth.uid());

ALTER TABLE public.app_settings
  ADD COLUMN IF NOT EXISTS accounts_per_credit INTEGER NOT NULL DEFAULT 5,
  ADD COLUMN IF NOT EXISTS max_accounts_per_job INTEGER NOT NULL DEFAULT 50;
UPDATE public.app_settings SET max_threads = 50 WHERE id = 1;

DELETE FROM public.app_updates;
INSERT INTO public.app_updates (title, body, created_at) VALUES
  ('Nova aba TCP: contas online de verdade', 'Escolha quantas contas quer criar, a região e o número de threads (até 50). O sistema gera as contas, faz login real, pega o servidor de jogo e o servidor de chat e mostra tudo na lista de contas com UID, nome, região e status ONLINE.', now()),
  ('Console de comandos', 'Depois que as contas ficam online você é levado ao console, com UID fixo e comandos reais (visita, amizade, guilda, informações e spam de pedidos) executados por todas as contas ao mesmo tempo.', now() - interval '1 minute'),
  ('Limite de threads agora é 50', 'Todos os serviços (visitas, amizade, guilda e TCP) aceitam até 50 threads em paralelo.', now() - interval '2 minutes'),
  ('Motores separados', 'Visitas, pedidos de amizade, pedidos de guilda e contas TCP têm cada um a sua própria fila, histórico e contagem — nada se mistura.', now() - interval '3 minutes');