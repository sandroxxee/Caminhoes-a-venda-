-- ============================================================================
-- Caminhões à Venda — Extensões SQL do Control Plane (Painel Admin & Dev Separado)
-- Execute no Supabase Dashboard -> SQL Editor após:
--   1. supabase/schema_profiles_rls.sql
--   2. supabase/schema_site_appearance_storage.sql
--   3. supabase/schema_laudos_inspecao.sql
-- Script 100% idempotente: pode ser reexecutado com segurança.
-- ============================================================================

create extension if not exists pgcrypto;

-- 0. Função auxiliar segura para verificação de administrador ativo em RLS
create or replace function public.is_active_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.role = 'admin'
      and p.ativo = true
  );
$$;

-- 1. Atualiza leitura pública de public.portal_config para incluir seo_config
do $$
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'portal_config'
  ) then
    execute 'drop policy if exists "portal_config_public_read" on public.portal_config';
    execute $pol$
      create policy "portal_config_public_read"
        on public.portal_config
        for select
        using (key in ('site_settings', 'global_banner', 'adsense_config', 'seo_config'))
    $pol$;
  end if;
end $$;

-- 2. Tabela de Planos Comerciais (gerenciada pelo Control Plane, lida pelo portal público)
create table if not exists public.planos (
  id text primary key,
  nome text not null check (char_length(nome) between 2 and 100),
  preco numeric(12,2) not null default 0 check (preco >= 0),
  limite_anuncios integer not null default 1 check (limite_anuncios >= 1),
  destaque_automatico boolean not null default false,
  blindagem_vip boolean not null default false,
  recursos jsonb not null default '[]'::jsonb,
  ativo boolean not null default true,
  ordem integer not null default 0,
  updated_at timestamptz not null default now()
);

alter table public.planos enable row level security;

drop policy if exists "planos_public_read_active" on public.planos;
create policy "planos_public_read_active"
  on public.planos
  for select
  using (ativo = true or public.is_active_admin());

drop policy if exists "planos_admin_manage" on public.planos;
create policy "planos_admin_manage"
  on public.planos
  for all
  to authenticated
  using (public.is_active_admin())
  with check (public.is_active_admin());

-- 3. Tabela de Revendas / Lojas Parceiras (vínculo conta -> loja -> revenda_id)
create table if not exists public.revendas (
  id text primary key,
  owner_user_id uuid references public.profiles(id) on delete set null,
  nome text not null check (char_length(nome) between 2 and 140),
  slug text unique,
  cnpj text,
  cidade text not null default '',
  estado char(2) not null default 'SP',
  whatsapp text not null default '',
  telefone text not null default '',
  email text,
  logo_url text,
  descricao text not null default '',
  verificada boolean not null default false,
  vip boolean not null default false,
  ativo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_revendas_owner_user_id on public.revendas (owner_user_id);
create index if not exists idx_revendas_estado_ativo on public.revendas (estado, ativo);

alter table public.revendas enable row level security;

drop policy if exists "revendas_public_read_active" on public.revendas;
create policy "revendas_public_read_active"
  on public.revendas
  for select
  using (ativo = true or owner_user_id = auth.uid() or public.is_active_admin());

drop policy if exists "revendas_owner_update" on public.revendas;
create policy "revendas_owner_update"
  on public.revendas
  for update
  to authenticated
  using (owner_user_id = auth.uid() or public.is_active_admin())
  with check (
    public.is_active_admin()
    or (
      owner_user_id = auth.uid()
      and verificada = (select r.verificada from public.revendas r where r.id = revendas.id)
      and vip = (select r.vip from public.revendas r where r.id = revendas.id)
    )
  );

drop policy if exists "revendas_admin_all" on public.revendas;
create policy "revendas_admin_all"
  on public.revendas
  for all
  to authenticated
  using (public.is_active_admin())
  with check (public.is_active_admin());

-- 4. Leads de Parceiros com Consentimento LGPD (Financiamento, Seguro/Rastreador e Laudo)
create table if not exists public.partner_leads (
  id text primary key,
  protocolo text unique not null,
  tipo text not null check (tipo in ('financiamento', 'seguro_rastreador', 'laudo_cautelar')),
  anuncio_id text references public.anuncios(id) on delete set null,
  owner_user_id uuid references public.profiles(id) on delete set null,
  revenda_id text,
  nome_cliente text not null check (char_length(nome_cliente) between 2 and 120),
  telefone_whatsapp text not null,
  email_cliente text,
  cidade_uf text,
  observacoes text,
  detalhes jsonb not null default '{}'::jsonb,
  lgpd_consentimento boolean not null default false check (lgpd_consentimento = true),
  lgpd_consentimento_em timestamptz not null default now(),
  status text not null default 'novo'
    check (status in ('novo', 'em_atendimento', 'encaminhado', 'concluido', 'arquivado')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_partner_leads_owner on public.partner_leads (owner_user_id, created_at desc);
create index if not exists idx_partner_leads_revenda on public.partner_leads (revenda_id, created_at desc);
create index if not exists idx_partner_leads_status on public.partner_leads (status);

alter table public.partner_leads enable row level security;

-- Isolamento estrito: apenas dono do anúncio, revenda vinculada ou admin pode consultar leads
drop policy if exists "partner_leads_scoped_read" on public.partner_leads;
create policy "partner_leads_scoped_read"
  on public.partner_leads
  for select
  to authenticated
  using (
    owner_user_id = auth.uid()
    or public.is_active_admin()
    or exists (
      select 1 from public.revendas r
      where r.id = partner_leads.revenda_id and r.owner_user_id = auth.uid()
    )
  );

drop policy if exists "partner_leads_scoped_update" on public.partner_leads;
create policy "partner_leads_scoped_update"
  on public.partner_leads
  for update
  to authenticated
  using (
    owner_user_id = auth.uid()
    or public.is_active_admin()
    or exists (
      select 1 from public.revendas r
      where r.id = partner_leads.revenda_id and r.owner_user_id = auth.uid()
    )
  );

drop policy if exists "partner_leads_admin_delete" on public.partner_leads;
create policy "partner_leads_admin_delete"
  on public.partner_leads
  for delete
  to authenticated
  using (public.is_active_admin());

-- 5. Feeds XML de Revendas (DMS) e Agendador de Sincronização
create table if not exists public.xml_feeds (
  id text primary key,
  nome text not null,
  url text not null check (url ~* '^https?://'),
  revenda_id text,
  formato text not null default 'generico',
  ativo boolean not null default true,
  baixar_vendidos_ausentes boolean not null default true,
  intervalo_horas integer not null default 6 check (intervalo_horas in (1, 6, 12, 24)),
  ultimo_sync_em timestamptz,
  ultimo_status text,
  ultimo_resumo jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.xml_feeds enable row level security;

drop policy if exists "xml_feeds_admin_only" on public.xml_feeds;
create policy "xml_feeds_admin_only"
  on public.xml_feeds
  for all
  to authenticated
  using (public.is_active_admin())
  with check (public.is_active_admin());

-- 6. Solicitações de Preenchimento Remoto de Documentos via WhatsApp
-- Leitura/envio público por token ocorre exclusivamente via backend (service_role), nunca direto no anon.
create table if not exists public.document_requests (
  id text primary key,
  token_hash text unique not null,
  tipo_documento text not null
    check (tipo_documento in ('recibo', 'contrato', 'autorizacao_intermediacao', 'carta_avaliacao')),
  anuncio_id text references public.anuncios(id) on delete set null,
  owner_user_id uuid references public.profiles(id) on delete set null,
  destinatario_nome text,
  destinatario_whatsapp text,
  status text not null default 'aguardando_cliente'
    check (status in ('aguardando_cliente', 'preenchido', 'finalizado', 'expirado', 'cancelado')),
  dados_iniciais jsonb not null default '{}'::jsonb,
  dados_preenchidos jsonb not null default '{}'::jsonb,
  expires_at timestamptz not null,
  filled_at timestamptz,
  finalized_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_document_requests_owner on public.document_requests (owner_user_id, created_at desc);

alter table public.document_requests enable row level security;

drop policy if exists "document_requests_owner_or_admin" on public.document_requests;
create policy "document_requests_owner_or_admin"
  on public.document_requests
  for all
  to authenticated
  using (owner_user_id = auth.uid() or public.is_active_admin())
  with check (owner_user_id = auth.uid() or public.is_active_admin());

-- 7. Trilha Imutável de Auditoria Administrativa (Control Plane)
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid references public.profiles(id) on delete set null,
  actor_email text,
  action text not null check (char_length(action) between 2 and 120),
  target_type text,
  target_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_audit_logs_created_at on public.audit_logs (created_at desc);
create index if not exists idx_audit_logs_action on public.audit_logs (action);

alter table public.audit_logs enable row level security;

drop policy if exists "audit_logs_admin_read" on public.audit_logs;
create policy "audit_logs_admin_read"
  on public.audit_logs
  for select
  to authenticated
  using (public.is_active_admin());

drop policy if exists "audit_logs_admin_insert" on public.audit_logs;
create policy "audit_logs_admin_insert"
  on public.audit_logs
  for insert
  to authenticated
  with check (public.is_active_admin());
