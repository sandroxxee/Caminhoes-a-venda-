-- Schema complementar para Evolucao Operacional: Metas Diarias, Automacoes e Aprendizado Continuo
-- Compativel com Supabase PostgreSQL (preserva tabelas e indices existentes)

CREATE TABLE IF NOT EXISTS public.growth_automation_config (
  id text PRIMARY KEY DEFAULT 'global',
  mode text NOT NULL DEFAULT 'assistido' CHECK (mode IN ('manual', 'assistido', 'automatico')),
  allowed_hours_start integer NOT NULL DEFAULT 7 CHECK (allowed_hours_start BETWEEN 0 AND 23),
  allowed_hours_end integer NOT NULL DEFAULT 21 CHECK (allowed_hours_end BETWEEN 0 AND 23),
  max_daily_auto_publications integer NOT NULL DEFAULT 8 CHECK (max_daily_auto_publications BETWEEN 1 AND 50),
  max_daily_budget_brl numeric(12,2) NOT NULL DEFAULT 250.00,
  cooldown_hours_same_truck integer NOT NULL DEFAULT 24 CHECK (cooldown_hours_same_truck BETWEEN 1 AND 168),
  allowed_auto_platforms jsonb NOT NULL DEFAULT '["facebook_organic","instagram_organic","social_extra"]'::jsonb,
  rules_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  goal_target_overrides jsonb NOT NULL DEFAULT '{}'::jsonb,
  authorized_by_uid text NOT NULL DEFAULT 'system',
  authorized_by_email text NOT NULL DEFAULT 'system',
  authorized_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.growth_daily_goal_snapshots (
  id text PRIMARY KEY,
  snapshot_date date NOT NULL,
  scope text NOT NULL, -- 'admin' ou user_id do vendedor
  published_total integer NOT NULL DEFAULT 0,
  target_total integer NOT NULL DEFAULT 0,
  completion_pct integer NOT NULL DEFAULT 0,
  clicks integer NOT NULL DEFAULT 0,
  leads integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (snapshot_date, scope)
);

CREATE INDEX IF NOT EXISTS idx_growth_snapshots_scope_date
  ON public.growth_daily_goal_snapshots (scope, snapshot_date DESC);

CREATE TABLE IF NOT EXISTS public.growth_automation_logs (
  id text PRIMARY KEY,
  rule_id text NOT NULL,
  level text NOT NULL CHECK (level IN ('info', 'warning', 'error', 'ok')),
  truck_id text,
  task_id text,
  platform_id text,
  actor_id text,
  message text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_growth_logs_created_at
  ON public.growth_automation_logs (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_growth_logs_truck_id
  ON public.growth_automation_logs (truck_id)
  WHERE truck_id IS NOT NULL;
