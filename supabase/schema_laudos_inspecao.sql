-- ============================================================================
-- Caminhões à Venda — Schema de Laudos de Inspeção Comercial (Supabase)
-- Armazena laudos vinculados a anúncios existentes sem duplicar o cadastro.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.laudos_inspecao (
  id TEXT PRIMARY KEY,
  codigo_documento TEXT NOT NULL UNIQUE,
  anuncio_id TEXT NOT NULL REFERENCES public.anuncios(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  revenda_id TEXT,
  status TEXT NOT NULL DEFAULT 'rascunho'
    CHECK (status IN ('rascunho', 'emitido', 'arquivado')),
  versao_atual INTEGER NOT NULL DEFAULT 1,
  dados_importados JSONB NOT NULL DEFAULT '{}'::jsonb,
  identificacao JSONB NOT NULL DEFAULT '{}'::jsonb,
  inspecao_mecanica JSONB NOT NULL DEFAULT '[]'::jsonb,
  cabine_estrutura JSONB NOT NULL DEFAULT '[]'::jsonb,
  pneus_eixos JSONB NOT NULL DEFAULT '{}'::jsonb,
  implemento JSONB NOT NULL DEFAULT '{}'::jsonb,
  documentacao JSONB NOT NULL DEFAULT '[]'::jsonb,
  fotografias JSONB NOT NULL DEFAULT '[]'::jsonb,
  observacoes_originais JSONB NOT NULL DEFAULT '{}'::jsonb,
  sugestoes_ia JSONB NOT NULL DEFAULT '[]'::jsonb,
  sugestoes_aprovadas JSONB NOT NULL DEFAULT '[]'::jsonb,
  conclusao JSONB NOT NULL DEFAULT '{}'::jsonb,
  historico_versoes JSONB NOT NULL DEFAULT '[]'::jsonb,
  audit_log JSONB NOT NULL DEFAULT '[]'::jsonb,
  pdf_metadata JSONB,
  plano_origem TEXT DEFAULT 'gratuito',
  lgpd_retencao_ate TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_laudos_anuncio_id ON public.laudos_inspecao (anuncio_id);
CREATE INDEX IF NOT EXISTS idx_laudos_user_id ON public.laudos_inspecao (user_id);
CREATE INDEX IF NOT EXISTS idx_laudos_revenda_id ON public.laudos_inspecao (revenda_id);
CREATE INDEX IF NOT EXISTS idx_laudos_updated_at ON public.laudos_inspecao (updated_at DESC);

ALTER TABLE public.laudos_inspecao ENABLE ROW LEVEL SECURITY;

-- Isolamento estrito: apenas o proprietário, revenda vinculada ou admin pode ler
DROP POLICY IF EXISTS "laudos_owner_read" ON public.laudos_inspecao;
CREATE POLICY "laudos_owner_read" ON public.laudos_inspecao
  FOR SELECT
  USING (
    auth.uid()::text = user_id
    OR (revenda_id IS NOT NULL AND auth.uid()::text = revenda_id)
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id::text = auth.uid()::text AND p.role = 'admin'
    )
  );

-- Criação autenticada apenas para anúncios próprios ou por admin
DROP POLICY IF EXISTS "laudos_owner_insert" ON public.laudos_inspecao;
CREATE POLICY "laudos_owner_insert" ON public.laudos_inspecao
  FOR INSERT
  WITH CHECK (
    (
      auth.uid()::text = user_id
      AND EXISTS (
        SELECT 1 FROM public.anuncios a
        WHERE a.id = anuncio_id
          AND (a.user_id = auth.uid()::text OR a.revenda_id = auth.uid()::text)
      )
    )
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id::text = auth.uid()::text AND p.role = 'admin'
    )
  );

-- Atualização apenas pelo dono, revenda vinculada ou admin
DROP POLICY IF EXISTS "laudos_owner_update" ON public.laudos_inspecao;
CREATE POLICY "laudos_owner_update" ON public.laudos_inspecao
  FOR UPDATE
  USING (
    auth.uid()::text = user_id
    OR (revenda_id IS NOT NULL AND auth.uid()::text = revenda_id)
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id::text = auth.uid()::text AND p.role = 'admin'
    )
  );

-- Exclusão (LGPD / retenção) apenas pelo dono, revenda vinculada ou admin
DROP POLICY IF EXISTS "laudos_owner_delete" ON public.laudos_inspecao;
CREATE POLICY "laudos_owner_delete" ON public.laudos_inspecao
  FOR DELETE
  USING (
    auth.uid()::text = user_id
    OR (revenda_id IS NOT NULL AND auth.uid()::text = revenda_id)
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id::text = auth.uid()::text AND p.role = 'admin'
    )
  );
