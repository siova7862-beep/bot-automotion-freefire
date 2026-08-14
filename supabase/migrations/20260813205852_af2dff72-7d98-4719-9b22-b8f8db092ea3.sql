
ALTER TABLE public.visit_jobs ADD COLUMN IF NOT EXISTS mode text NOT NULL DEFAULT 'visit';

ALTER TABLE public.app_settings
  ADD COLUMN IF NOT EXISTS friends_per_credit integer NOT NULL DEFAULT 10,
  ADD COLUMN IF NOT EXISTS max_friends_per_job integer NOT NULL DEFAULT 500;
