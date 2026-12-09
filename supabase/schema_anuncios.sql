-- ============================================================================
-- Caminhões à Venda — Schema Principal de Anúncios & Imagens (Supabase)
-- Execute este script uma única vez no SQL Editor do seu projeto Supabase.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.anuncios (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  revenda_id TEXT,
  titulo TEXT NOT NULL,
  perfil TEXT NOT NULL DEFAULT 'caminhoes',
  categoria TEXT DEFAULT 'caminhoes',
  marca TEXT NOT NULL DEFAULT '',
  modelo TEXT NOT NULL DEFAULT '',
  ano_fabricacao INTEGER NOT NULL DEFAULT 2023,
  ano_modelo INTEGER NOT NULL DEFAULT 2023,
  preco NUMERIC(14, 2) NOT NULL DEFAULT 0,
  preco_fipe NUMERIC(14, 2),
  quilometragem INTEGER NOT NULL DEFAULT 0,
  combustivel TEXT,
  cambio TEXT,
  tracao TEXT,
  motor TEXT,
  carroceria TEXT,
  cor TEXT,
  cidade TEXT NOT NULL DEFAULT '',
  estado CHAR(2) NOT NULL DEFAULT 'SP',
  descricao TEXT NOT NULL DEFAULT '',
  whatsapp TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pendente',
  status_publicacao TEXT NOT NULL DEFAULT 'pendente'
    CHECK (status_publicacao IN ('rascunho', 'pendente', 'aprovado', 'reprovado', 'arquivado')),
  status_negociacao TEXT NOT NULL DEFAULT 'disponivel'
    CHECK (status_negociacao IN ('disponivel', 'reservado', 'em_negociacao', 'vendido')),
  motivo_reprovacao TEXT,
  vendido BOOLEAN NOT NULL DEFAULT FALSE,
  reservado BOOLEAN NOT NULL DEFAULT FALSE,
  destaque BOOLEAN NOT NULL DEFAULT FALSE,
  verificado BOOLEAN NOT NULL DEFAULT FALSE,
  abaixo_fipe BOOLEAN NOT NULL DEFAULT FALSE,
  imagem_principal TEXT,
  galeria_imagens JSONB NOT NULL DEFAULT '[]'::jsonb,
  views INTEGER NOT NULL DEFAULT 0,
  cliques_whatsapp INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  published_at TIMESTAMPTZ
);

-- Migrações idempotentes caso public.anuncios já tenha sido criada anteriormente
ALTER TABLE public.anuncios ADD COLUMN IF NOT EXISTS categoria TEXT DEFAULT 'caminhoes';
ALTER TABLE public.anuncios ADD COLUMN IF NOT EXISTS motor TEXT;
ALTER TABLE public.anuncios ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'pendente';
ALTER TABLE public.anuncios ADD COLUMN IF NOT EXISTS imagem_principal TEXT;
ALTER TABLE public.anuncios ADD COLUMN IF NOT EXISTS galeria_imagens JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.anuncios ADD COLUMN IF NOT EXISTS published_at TIMESTAMPTZ;
ALTER TABLE public.anuncios DROP CONSTRAINT IF EXISTS anuncios_status_publicacao_check;
ALTER TABLE public.anuncios ADD CONSTRAINT anuncios_status_publicacao_check
  CHECK (status_publicacao IN ('rascunho', 'pendente', 'aprovado', 'reprovado', 'arquivado'));
ALTER TABLE public.anuncios DROP CONSTRAINT IF EXISTS anuncios_status_negociacao_check;
ALTER TABLE public.anuncios ADD CONSTRAINT anuncios_status_negociacao_check
  CHECK (status_negociacao IN ('disponivel', 'reservado', 'em_negociacao', 'vendido'));

CREATE TABLE IF NOT EXISTS public.anuncio_imagens (
  id TEXT PRIMARY KEY,
  anuncio_id TEXT NOT NULL REFERENCES public.anuncios(id) ON DELETE CASCADE,
  image_url TEXT NOT NULL,
  ordem INTEGER NOT NULL DEFAULT 1,
  principal BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_anuncios_created_at ON public.anuncios (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_anuncios_user_id ON public.anuncios (user_id);
CREATE INDEX IF NOT EXISTS idx_anuncios_revenda_id ON public.anuncios (revenda_id);
CREATE INDEX IF NOT EXISTS idx_anuncios_status_pub ON public.anuncios (status_publicacao, vendido);
CREATE INDEX IF NOT EXISTS idx_anuncio_imagens_anuncio_id ON public.anuncio_imagens (anuncio_id, ordem);

ALTER TABLE public.anuncios ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.anuncio_imagens ENABLE ROW LEVEL SECURITY;

-- Leitura pública apenas de anúncios aprovados (donos e admins veem todos os seus)
DROP POLICY IF EXISTS "anuncios_public_read" ON public.anuncios;
CREATE POLICY "anuncios_public_read" ON public.anuncios
  FOR SELECT
  USING (
    status_publicacao = 'aprovado'
    OR auth.uid()::text = user_id
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id::text = auth.uid()::text AND p.role = 'admin'
    )
  );

-- Criação autenticada apenas pelo próprio dono ou admin
DROP POLICY IF EXISTS "anuncios_owner_insert" ON public.anuncios;
CREATE POLICY "anuncios_owner_insert" ON public.anuncios
  FOR INSERT
  WITH CHECK (
    auth.uid()::text = user_id
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id::text = auth.uid()::text AND p.role = 'admin'
    )
  );

-- Edição apenas pelo dono ou admin
DROP POLICY IF EXISTS "anuncios_owner_update" ON public.anuncios;
CREATE POLICY "anuncios_owner_update" ON public.anuncios
  FOR UPDATE
  USING (
    auth.uid()::text = user_id
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id::text = auth.uid()::text AND p.role = 'admin'
    )
  );

-- Exclusão apenas pelo dono ou admin
DROP POLICY IF EXISTS "anuncios_owner_delete" ON public.anuncios;
CREATE POLICY "anuncios_owner_delete" ON public.anuncios
  FOR DELETE
  USING (
    auth.uid()::text = user_id
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id::text = auth.uid()::text AND p.role = 'admin'
    )
  );

-- Imagens herdam leitura pública e controle pelo dono/admin
DROP POLICY IF EXISTS "anuncio_imagens_public_read" ON public.anuncio_imagens;
CREATE POLICY "anuncio_imagens_public_read" ON public.anuncio_imagens
  FOR SELECT
  USING (TRUE);

DROP POLICY IF EXISTS "anuncio_imagens_owner_manage" ON public.anuncio_imagens;
CREATE POLICY "anuncio_imagens_owner_manage" ON public.anuncio_imagens
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.anuncios a
      WHERE a.id = anuncio_id AND (
        a.user_id = auth.uid()::text
        OR EXISTS (
          SELECT 1 FROM public.profiles p
          WHERE p.id::text = auth.uid()::text AND p.role = 'admin'
        )
      )
    )
  );
