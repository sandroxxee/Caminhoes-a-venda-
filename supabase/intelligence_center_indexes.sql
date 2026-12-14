-- Central de Inteligência — Extensão de Colunas e Índices de Desempenho (Idempotente)
-- Execute no SQL Editor do Supabase quando desejar espelhar os campos adicionais no Postgres.

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'anuncios') THEN
    ALTER TABLE public.anuncios
      ADD COLUMN IF NOT EXISTS repasse boolean DEFAULT false,
      ADD COLUMN IF NOT EXISTS quality_score integer,
      ADD COLUMN IF NOT EXISTS quality_band text,
      ADD COLUMN IF NOT EXISTS suspenso boolean DEFAULT false,
      ADD COLUMN IF NOT EXISTS suspenso_motivo text,
      ADD COLUMN IF NOT EXISTS confirmado_em timestamptz,
      ADD COLUMN IF NOT EXISTS aviso_confirmacao_enviado_em timestamptz,
      ADD COLUMN IF NOT EXISTS prioridade_reduzida boolean DEFAULT false,
      ADD COLUMN IF NOT EXISTS republished_at timestamptz,
      ADD COLUMN IF NOT EXISTS republish_count integer DEFAULT 0;

    CREATE INDEX IF NOT EXISTS idx_anuncios_catalogo_distribuicao
      ON public.anuncios (status_publicacao, vendido, destaque DESC, republished_at DESC, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_anuncios_owner_status
      ON public.anuncios (user_id, status_publicacao, vendido);
    CREATE INDEX IF NOT EXISTS idx_anuncios_preco_comparativo
      ON public.anuncios (perfil, marca, ano_fabricacao, preco)
      WHERE status_publicacao = 'aprovado' AND vendido = false;
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'profiles') THEN
    ALTER TABLE public.profiles
      ADD COLUMN IF NOT EXISTS cadastro_conferido boolean DEFAULT false,
      ADD COLUMN IF NOT EXISTS cadastro_conferido_em timestamptz,
      ADD COLUMN IF NOT EXISTS cadastro_perfil text,
      ADD COLUMN IF NOT EXISTS cadastro_tipo_veiculo text,
      ADD COLUMN IF NOT EXISTS cadastro_autorizacao_anunciar boolean DEFAULT true,
      ADD COLUMN IF NOT EXISTS cadastro_origem_fotos text;

    CREATE INDEX IF NOT EXISTS idx_profiles_cadastro_conferido
      ON public.profiles (cadastro_conferido, role);
  END IF;
END $$;
