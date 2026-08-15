CREATE TABLE public.guild_jobs (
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
  mode text NOT NULL DEFAULT 'guild',
  started_at timestamptz,
  finished_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.guild_jobs TO authenticated;
GRANT ALL ON public.guild_jobs TO service_role;

ALTER TABLE public.guild_jobs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "own guild jobs read" ON public.guild_jobs
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "admin guild jobs read" ON public.guild_jobs
  FOR SELECT TO authenticated USING (has_role(auth.uid(), 'admin'::app_role));

CREATE INDEX guild_jobs_user_created_idx ON public.guild_jobs (user_id, created_at DESC);
CREATE INDEX guild_jobs_status_idx ON public.guild_jobs (status, updated_at);

ALTER TABLE public.guild_jobs REPLICA IDENTITY FULL;
ALTER PUBLICATION supabase_realtime ADD TABLE public.guild_jobs;

ALTER TABLE public.app_settings
  ADD COLUMN IF NOT EXISTS guilds_per_credit integer NOT NULL DEFAULT 10,
  ADD COLUMN IF NOT EXISTS max_guilds_per_job integer NOT NULL DEFAULT 500;

DELETE FROM public.app_updates;
INSERT INTO public.app_updates (title, version, body, kind, succeeded, published) VALUES
('Pedidos de Guilda liberados', 'OB54', 'Novo serviço: envie pedidos de entrada em guilda usando apenas o ID da guilda. As contas são geradas na hora e o envio roda no servidor.', 'novidade', true, true),
('Motores separados por serviço', 'OB54', 'Visitas, pedidos de amizade e pedidos de guilda agora têm cada um o seu próprio motor e histórico. Nada mais se mistura.', 'melhoria', true, true),
('Painel admin com números por serviço', 'OB54', 'O painel administrativo mostra visitas, pedidos de amizade e pedidos de guilda em blocos separados.', 'melhoria', true, true);