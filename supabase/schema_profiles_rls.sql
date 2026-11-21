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
  empresa_nome text,
  empresa_url text check (empresa_url is null or empresa_url ~* '^https?://'),
  cidade text,
  estado text check (estado is null or char_length(estado) = 2),
  role text not null default 'comprador' check (role in ('comprador', 'vendedor', 'revenda', 'admin')),
  avatar_url text check (avatar_url is null or avatar_url ~* '^https?://'),
  ativo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Adiciona colunas novas caso a tabela profiles já exista no seu Supabase
alter table public.profiles add column if not exists whatsapp text;
alter table public.profiles add column if not exists facebook_url text;
alter table public.profiles add column if not exists instagram_url text;
alter table public.profiles add column if not exists empresa_nome text;
alter table public.profiles add column if not exists empresa_url text;
alter table public.profiles add column if not exists cidade text;
alter table public.profiles add column if not exists estado text;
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
  empresa_nome,
  empresa_url,
  cidade,
  estado,
  avatar_url
from public.profiles
where ativo = true
  and role in ('vendedor', 'revenda', 'admin');

grant select on public.public_seller_profiles to anon, authenticated;

-- 5. Políticas RLS recomendadas para tabela de anúncios (caso exista)
do $$
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'anuncios'
  ) then
    execute 'alter table public.anuncios enable row level security';
    execute 'drop policy if exists "anuncios_public_read_approved" on public.anuncios';
    execute 'create policy "anuncios_public_read_approved" on public.anuncios for select using (status_publicacao = ''aprovado'' or auth.uid() = user_id)';
    execute 'drop policy if exists "anuncios_owner_manage" on public.anuncios';
    execute 'create policy "anuncios_owner_manage" on public.anuncios for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id)';
  end if;
end $$;
