
ALTER TABLE public.visit_jobs
  ADD COLUMN threads integer NOT NULL DEFAULT 1,
  ADD COLUMN thread_stats jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN refunded_credits integer NOT NULL DEFAULT 0,
  ADD COLUMN refunded_visits integer NOT NULL DEFAULT 0;

ALTER TABLE public.app_settings
  ADD COLUMN whatsapp text NOT NULL DEFAULT '+14389423427',
  ADD COLUMN max_threads integer NOT NULL DEFAULT 15,
  ADD COLUMN auto_refund boolean NOT NULL DEFAULT true;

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
  ('Envio em até 15 threads', 'v2.0', 'Agora você escolhe quantas threads usar (1 a 15). Cada thread usa um IP próprio e troca de IP sozinha se der erro, deixando o envio muito mais rápido.', 'novidade', true),
  ('Envio continua com o site fechado', 'v2.0', 'O envio roda no servidor. Pode fechar o navegador ou desligar o celular que as visitas continuam sendo enviadas até terminar.', 'melhoria', true),
  ('Contagem exata + devolução de crédito', 'v2.0', 'Se você pedir 10 visitas, chegam exatamente 10. O que não conseguir enviar volta como crédito automaticamente.', 'correcao', true);
