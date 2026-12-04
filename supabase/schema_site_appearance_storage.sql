-- ============================================================================
-- Caminhões à Venda — Aparência Dinâmica, Capa do Site, Pacotes de Ícones e Storage
-- Execute este script no Supabase Dashboard -> SQL Editor (idempotente).
-- Pré-requisito: tabela public.profiles já criada (schema_profiles_rls.sql).
-- ============================================================================

-- 1) Tabela central de configurações do portal (capa, ícones, banner global, AdSense)
create table if not exists public.portal_config (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);

alter table public.portal_config enable row level security;

-- Leitura pública apenas para chaves seguras de vitrine/aparência
drop policy if exists "portal_config_public_read" on public.portal_config;
create policy "portal_config_public_read"
  on public.portal_config
  for select
  using (key in ('site_settings', 'global_banner', 'adsense_config'));

-- Escrita (INSERT/UPDATE/DELETE) restrita a administradores verificados em public.profiles
drop policy if exists "portal_config_admin_insert" on public.portal_config;
create policy "portal_config_admin_insert"
  on public.portal_config
  for insert
  to authenticated
  with check (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role = 'admin' and p.ativo = true
    )
  );

drop policy if exists "portal_config_admin_update" on public.portal_config;
create policy "portal_config_admin_update"
  on public.portal_config
  for update
  to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role = 'admin' and p.ativo = true
    )
  )
  with check (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role = 'admin' and p.ativo = true
    )
  );

drop policy if exists "portal_config_admin_delete" on public.portal_config;
create policy "portal_config_admin_delete"
  on public.portal_config
  for delete
  to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role = 'admin' and p.ativo = true
    )
  );

-- 2) Bucket público no Supabase Storage para capas do site e ícones personalizados
-- Apenas PNG, JPG e WEBP (SVG bloqueado por segurança contra XSS) e limite de 2,5 MB
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'site-assets',
  'site-assets',
  true,
  2621440,
  array['image/png', 'image/jpeg', 'image/webp']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Políticas de acesso do Storage para o bucket 'site-assets'
drop policy if exists "site_assets_public_select" on storage.objects;
create policy "site_assets_public_select"
  on storage.objects
  for select
  using (bucket_id = 'site-assets');

drop policy if exists "site_assets_admin_insert" on storage.objects;
create policy "site_assets_admin_insert"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'site-assets'
    and exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role = 'admin' and p.ativo = true
    )
  );

drop policy if exists "site_assets_admin_update" on storage.objects;
create policy "site_assets_admin_update"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'site-assets'
    and exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role = 'admin' and p.ativo = true
    )
  )
  with check (
    bucket_id = 'site-assets'
    and exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role = 'admin' and p.ativo = true
    )
  );

drop policy if exists "site_assets_admin_delete" on storage.objects;
create policy "site_assets_admin_delete"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'site-assets'
    and exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role = 'admin' and p.ativo = true
    )
  );

-- 3) Paridade do chat interno: permitir que participantes ou admin apaguem mensagens
do $$
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'mensagens'
  ) then
    execute 'drop policy if exists "mensagens_delete_participant_or_admin" on public.mensagens';
    execute $pol$
      create policy "mensagens_delete_participant_or_admin"
        on public.mensagens
        for delete
        to authenticated
        using (
          sender_id = auth.uid()
          or receiver_id = auth.uid()
          or exists (
            select 1 from public.profiles p
            where p.id = auth.uid() and p.role = 'admin' and p.ativo = true
          )
        )
    $pol$;
  end if;
end $$;
