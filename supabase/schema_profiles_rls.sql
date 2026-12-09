-- ============================================================================
-- Caminhões à Venda — Schema Supabase (Perfis, Redes Sociais & Segurança RLS)
-- Execute no SQL Editor do seu projeto Supabase para preservar os dados com RLS.
-- ============================================================================

create extension if not exists pgcrypto;

-- 1. Tabela de Perfis (usuários, tipo de conta e redes sociais vinculadas)
create table if not exists public.profiles (
  id uuid primary key default gen_random_uuid(),
  email text unique not null,
  nome text not null check (char_length(nome) between 3 and 120),
  telefone text not null default '',
  whatsapp text,
  facebook_url text check (facebook_url is null or facebook_url ~* '^https?://'),
  instagram_url text check (instagram_url is null or instagram_url ~* '^https?://'),
  youtube_url text check (youtube_url is null or youtube_url ~* '^https?://'),
  tiktok_url text check (tiktok_url is null or tiktok_url ~* '^https?://'),
  linkedin_url text check (linkedin_url is null or linkedin_url ~* '^https?://'),
  empresa_nome text,
  empresa_url text check (empresa_url is null or empresa_url ~* '^https?://'),
  bio text,
  cidade text,
  estado text check (estado is null or char_length(estado) = 2),
  role text not null default 'comprador' check (role in ('comprador', 'vendedor', 'revenda', 'admin')),
  avatar_url text check (avatar_url is null or avatar_url ~* '^(https?://|/api/media/)'),
  google_email text,
  google_linked_at timestamptz,
  ativo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Adiciona colunas novas caso a tabela profiles já exista no seu Supabase
alter table public.profiles add column if not exists whatsapp text;
alter table public.profiles add column if not exists facebook_url text;
alter table public.profiles add column if not exists instagram_url text;
alter table public.profiles add column if not exists youtube_url text;
alter table public.profiles add column if not exists tiktok_url text;
alter table public.profiles add column if not exists linkedin_url text;
alter table public.profiles add column if not exists empresa_nome text;
alter table public.profiles add column if not exists empresa_url text;
alter table public.profiles add column if not exists bio text;
alter table public.profiles add column if not exists cidade text;
alter table public.profiles add column if not exists estado text;
alter table public.profiles add column if not exists avatar_url text;
alter table public.profiles add column if not exists google_email text;
alter table public.profiles add column if not exists google_linked_at timestamptz;
alter table public.profiles add column if not exists ativo boolean not null default true;

-- 2. Trigger de proteção contra auto-promoção para Administrador (Privilege Escalation)
create or replace function public.prevent_profile_role_escalation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Se o usuário comum tentar trocar o próprio cargo para admin, bloqueia
  if auth.role() = 'authenticated' and new.role = 'admin' and old.role is distinct from 'admin' then
    raise exception 'Alteração para perfil administrador não permitida.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_prevent_profile_role_escalation on public.profiles;
create trigger trg_prevent_profile_role_escalation
before update on public.profiles
for each row
execute function public.prevent_profile_role_escalation();

-- 3. Ativar Row Level Security (RLS) na tabela profiles
alter table public.profiles enable row level security;

-- Usuário autenticado lê apenas o próprio perfil (protege e-mail e dados privados)
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own"
on public.profiles
for select
to authenticated
using (auth.uid() = id);

-- Usuário autenticado cria apenas o próprio perfil e nunca como admin
drop policy if exists "profiles_insert_own_non_admin" on public.profiles;
create policy "profiles_insert_own_non_admin"
on public.profiles
for insert
to authenticated
with check (
  auth.uid() = id
  and role in ('comprador', 'vendedor', 'revenda')
);

-- Usuário autenticado edita apenas o próprio perfil (sem virar admin)
drop policy if exists "profiles_update_own_non_admin" on public.profiles;
create policy "profiles_update_own_non_admin"
on public.profiles
for update
to authenticated
using (auth.uid() = id)
with check (
  auth.uid() = id
  and (role in ('comprador', 'vendedor', 'revenda') or role = (select p.role from public.profiles p where p.id = auth.uid()))
);

-- 4. Visão Pública Segura de Vendedores/Revendas (omite e-mail e dados sensíveis)
create or replace view public.public_seller_profiles as
select
  id,
  nome,
  role,
  whatsapp,
  facebook_url,
  instagram_url,
  youtube_url,
  tiktok_url,
  linkedin_url,
  empresa_nome,
  empresa_url,
  bio,
  cidade,
  estado,
  avatar_url,
  (google_email is not null) as google_verificado
from public.profiles
where ativo = true
  and role in ('vendedor', 'revenda', 'admin');

grant select on public.public_seller_profiles to anon, authenticated;

-- 4b. Bucket público de Avatares (Fotos de Perfil) com RLS por pasta do usuário
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 1572864, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists "avatars_public_read" on storage.objects;
create policy "avatars_public_read"
on storage.objects for select
to public
using (bucket_id = 'avatars');

drop policy if exists "avatars_user_insert" on storage.objects;
create policy "avatars_user_insert"
on storage.objects for insert
to authenticated
with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "avatars_user_update" on storage.objects;
create policy "avatars_user_update"
on storage.objects for update
to authenticated
using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text)
with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "avatars_user_delete" on storage.objects;
create policy "avatars_user_delete"
on storage.objects for delete
to authenticated
using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

-- 5. Tabela completa de Anúncios de Veículos Pesados (alinhada a schema_anuncios.sql)
-- Nota: se já tiver executado schema_anuncios.sql (user_id TEXT), o CREATE IF NOT EXISTS mantém a tabela existente
-- e os ALTER TABLE abaixo garantem que todas as colunas e restrições permaneçam compatíveis.
create table if not exists public.anuncios (
  id text primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  revenda_id text,
  titulo text not null check (char_length(titulo) between 3 and 180),
  perfil text not null default 'caminhoes',
  categoria text default 'caminhoes',
  marca text not null default '',
  modelo text not null default '',
  ano_fabricacao integer not null check (ano_fabricacao between 1950 and 2035),
  ano_modelo integer not null check (ano_modelo between 1950 and 2035),
  preco numeric(14,2) not null check (preco >= 0),
  preco_fipe numeric(14,2),
  quilometragem integer not null default 0 check (quilometragem >= 0),
  combustivel text,
  cambio text,
  tracao text,
  motor text,
  carroceria text,
  cor text,
  cidade text not null default '',
  estado char(2) not null default 'SP',
  descricao text not null default '',
  whatsapp text not null default '',
  status text not null default 'pendente',
  status_publicacao text not null default 'pendente' check (status_publicacao in ('rascunho', 'pendente', 'aprovado', 'reprovado', 'arquivado')),
  motivo_reprovacao text,
  status_negociacao text not null default 'disponivel' check (status_negociacao in ('disponivel', 'reservado', 'em_negociacao', 'vendido')),
  vendido boolean not null default false,
  reservado boolean not null default false,
  destaque boolean not null default false,
  verificado boolean not null default false,
  abaixo_fipe boolean not null default false,
  imagem_principal text,
  galeria_imagens jsonb not null default '[]'::jsonb,
  views integer not null default 0,
  cliques_whatsapp integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz
);

alter table public.anuncios add column if not exists categoria text default 'caminhoes';
alter table public.anuncios add column if not exists motor text;
alter table public.anuncios add column if not exists status text not null default 'pendente';
alter table public.anuncios add column if not exists imagem_principal text;
alter table public.anuncios add column if not exists galeria_imagens jsonb not null default '[]'::jsonb;
alter table public.anuncios add column if not exists published_at timestamptz;
alter table public.anuncios drop constraint if exists anuncios_status_publicacao_check;
alter table public.anuncios add constraint anuncios_status_publicacao_check
  check (status_publicacao in ('rascunho', 'pendente', 'aprovado', 'reprovado', 'arquivado'));
alter table public.anuncios drop constraint if exists anuncios_status_negociacao_check;
alter table public.anuncios add constraint anuncios_status_negociacao_check
  check (status_negociacao in ('disponivel', 'reservado', 'em_negociacao', 'vendido'));

create index if not exists idx_anuncios_public_busca
  on public.anuncios (status_publicacao, vendido, perfil, estado, preco);
create index if not exists idx_anuncios_user_id on public.anuncios (user_id);
create index if not exists idx_anuncios_revenda_id on public.anuncios (revenda_id);

alter table public.anuncios enable row level security;

drop policy if exists "anuncios_public_read_approved" on public.anuncios;
create policy "anuncios_public_read_approved"
on public.anuncios
for select
using (status_publicacao = 'aprovado' or auth.uid() = user_id);

drop policy if exists "anuncios_owner_manage" on public.anuncios;
create policy "anuncios_owner_manage"
on public.anuncios
for all
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

-- 6. Imagens dos Anúncios (Storage URLs / CDN)
create table if not exists public.anuncio_imagens (
  id text primary key,
  anuncio_id text not null references public.anuncios(id) on delete cascade,
  image_url text not null,
  principal boolean not null default false,
  ordem integer not null default 1,
  created_at timestamptz not null default now()
);

create index if not exists idx_anuncio_imagens_anuncio_id on public.anuncio_imagens (anuncio_id, ordem);

alter table public.anuncio_imagens enable row level security;

drop policy if exists "anuncio_imagens_public_read" on public.anuncio_imagens;
create policy "anuncio_imagens_public_read"
on public.anuncio_imagens
for select
using (
  exists (
    select 1 from public.anuncios a
    where a.id = anuncio_imagens.anuncio_id
      and (a.status_publicacao = 'aprovado' or a.user_id = auth.uid())
  )
);

drop policy if exists "anuncio_imagens_owner_manage" on public.anuncio_imagens;
create policy "anuncio_imagens_owner_manage"
on public.anuncio_imagens
for all
to authenticated
using (
  exists (
    select 1 from public.anuncios a
    where a.id = anuncio_imagens.anuncio_id and a.user_id = auth.uid()
  )
)
with check (
  exists (
    select 1 from public.anuncios a
    where a.id = anuncio_imagens.anuncio_id and a.user_id = auth.uid()
  )
);

-- 7. Favoritos, Buscas Salvas e Chat Interno (RLS privado por usuário)
create table if not exists public.favoritos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  anuncio_id text not null references public.anuncios(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id, anuncio_id)
);

alter table public.favoritos enable row level security;
drop policy if exists "favoritos_own_all" on public.favoritos;
create policy "favoritos_own_all"
on public.favoritos for all to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

create table if not exists public.buscas_salvas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  termo text not null default '',
  filtros jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.buscas_salvas enable row level security;
drop policy if exists "buscas_salvas_own_all" on public.buscas_salvas;
create policy "buscas_salvas_own_all"
on public.buscas_salvas for all to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

create table if not exists public.mensagens (
  id uuid primary key default gen_random_uuid(),
  anuncio_id text not null references public.anuncios(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  receiver_id uuid not null references public.profiles(id) on delete cascade,
  mensagem text not null check (char_length(mensagem) between 1 and 2000),
  lida boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_mensagens_anuncio on public.mensagens (anuncio_id, created_at);

alter table public.mensagens enable row level security;
drop policy if exists "mensagens_participants_read" on public.mensagens;
create policy "mensagens_participants_read"
on public.mensagens for select to authenticated
using (auth.uid() = sender_id or auth.uid() = receiver_id);

drop policy if exists "mensagens_sender_insert" on public.mensagens;
create policy "mensagens_sender_insert"
on public.mensagens for insert to authenticated
with check (auth.uid() = sender_id);

