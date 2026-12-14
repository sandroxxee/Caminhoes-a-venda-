import React, { useState, useEffect, useRef } from 'react';
import {
  Image as ImageIcon,
  Upload,
  Save,
  Check,
  Sparkles,
  Package,
  Plus,
  Trash2,
  RotateCcw,
  Database,
  Copy,
  RefreshCw,
  Sliders,
  ExternalLink,
  AlertCircle,
  CheckCircle2,
  Loader2,
  Link as LinkIcon,
  Palette,
  Type,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { DynamicSiteIcon } from './Icons3D';
import { HeroCoverComposition } from './HeroCoverComposition';
import { AdminTypographyStudio } from './AdminTypographyStudio';
import {
  ALL_SITE_ICON_KEYS,
  DEFAULT_SITE_SETTINGS,
  HERO_COVER_PRESETS,
  ICON_COLOR_HEX,
  ICON_PACK_CATALOG,
  MAX_UPLOAD_ASSET_BYTES,
  SITE_ICON_DEFINITIONS,
  sanitizeAppearanceAssetUrl,
  validateIconifyPrefix,
  type HeroImagePosition,
  type IconColorMode,
  type InstalledIconPack,
  type SiteIconKey,
  type SiteSettings,
} from '../utils/siteAppearance';
import { uploadSiteAppearanceAssetApi } from '../services/siteAppearanceService';
import { requestDevSessionApi, setServerAuthToken } from '../services/authService';

type EditorTab = 'capa' | 'letras' | 'icones' | 'identidade' | 'supabase';

const PREVIEW_ICON_KEYS: SiteIconKey[] = [
  'home',
  'anunciar',
  'favoritos',
  'caminhoes',
  'carretas',
  'implementos',
  'maquinas',
  'agricola',
  'onibus',
  'utilitarios',
  'pecas',
  'pdfs',
  'avaliacao',
  'proposta',
  'publicidade',
  'chat',
];

const HERO_POSITION_OPTIONS: Array<{ value: HeroImagePosition; label: string }> = [
  { value: 'right', label: 'Direita (Padrão)' },
  { value: 'center', label: 'Centro' },
  { value: 'left', label: 'Esquerda' },
  { value: 'top', label: 'Topo' },
  { value: 'bottom', label: 'Base' },
];

const COLOR_MODE_OPTIONS: Array<{ value: IconColorMode; label: string; swatch: string }> = [
  { value: 'brand', label: 'Azul Marca', swatch: ICON_COLOR_HEX.brand },
  { value: 'gold', label: 'Dourado', swatch: ICON_COLOR_HEX.gold },
  { value: 'emerald', label: 'Esmeralda', swatch: ICON_COLOR_HEX.emerald },
  { value: 'mono', label: 'Grafite', swatch: ICON_COLOR_HEX.mono },
];

const SUPABASE_SQL_SNIPPET = `-- Execute no Supabase Dashboard -> SQL Editor (arquivo: supabase/schema_site_appearance_storage.sql)
create table if not exists public.portal_config (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);

alter table public.portal_config enable row level security;

drop policy if exists "portal_config_public_read" on public.portal_config;
create policy "portal_config_public_read"
  on public.portal_config for select
  using (key in ('site_settings', 'global_banner', 'adsense_config'));

drop policy if exists "portal_config_admin_insert" on public.portal_config;
create policy "portal_config_admin_insert"
  on public.portal_config for insert to authenticated
  with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin' and p.ativo = true));

drop policy if exists "portal_config_admin_update" on public.portal_config;
create policy "portal_config_admin_update"
  on public.portal_config for update to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin' and p.ativo = true))
  with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin' and p.ativo = true));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('site-assets', 'site-assets', true, 2621440, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update
set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "site_assets_public_select" on storage.objects;
create policy "site_assets_public_select"
  on storage.objects for select using (bucket_id = 'site-assets');

drop policy if exists "site_assets_admin_insert" on storage.objects;
create policy "site_assets_admin_insert"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'site-assets' and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin' and p.ativo = true));`;

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Falha ao ler arquivo selecionado.'));
    reader.readAsDataURL(file);
  });
}

async function optimizeImageFileForUpload(
  file: File,
  options: { maxWidth: number; maxHeight: number; preserveAlpha?: boolean }
): Promise<string> {
  const rawDataUrl = await readFileAsDataUrl(file);
  // Small files (< 600 KB) in valid raster format can pass straight through without re-encoding
  if (file.size <= 600 * 1024 && ['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
    return rawDataUrl;
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const scale = Math.min(1, options.maxWidth / img.width, options.maxHeight / img.height);
        const targetW = Math.max(1, Math.round(img.width * scale));
        const targetH = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawDataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);
        const preferredMime = options.preserveAlpha ? 'image/webp' : 'image/jpeg';
        const compressed = canvas.toDataURL(preferredMime, 0.86);
        if (compressed && compressed.startsWith('data:image/')) {
          resolve(compressed);
          return;
        }
        resolve(rawDataUrl);
      } catch {
        resolve(rawDataUrl);
      }
    };
    img.onerror = () => resolve(rawDataUrl);
    img.src = rawDataUrl;
  });
}

export const AdminAppearanceEditor: React.FC = () => {
  const {
    currentUser,
    siteSettings,
    siteAppearanceMeta,
    updateSiteSettings,
    refreshSiteSettings,
    navigate,
    showToast,
  } = useApp();

  const [tab, setTab] = useState<EditorTab>('capa');
  const [form, setForm] = useState<SiteSettings>(siteSettings);
  const [saving, setSaving] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [coverUrlInput, setCoverUrlInput] = useState(siteSettings.heroImageUrl);
  const [uploadNotice, setUploadNotice] = useState<{ type: 'success' | 'warning' | 'error'; text: string } | null>(
    null
  );
  const [saveFeedback, setSaveFeedback] = useState<{ type: 'success' | 'warning' | 'error'; text: string } | null>(
    null
  );
  const [confirmReset, setConfirmReset] = useState(false);

  // Custom Iconify pack installer state
  const [customPrefix, setCustomPrefix] = useState('');
  const [customPackName, setCustomPackName] = useState('');
  const [customPackMulticolor, setCustomPackMulticolor] = useState(false);
  const [customPackError, setCustomPackError] = useState('');

  // Per-slot individual icon override state
  const [selectedIconSlot, setSelectedIconSlot] = useState<SiteIconKey>('caminhoes');
  const [slotUrlInput, setSlotUrlInput] = useState('');
  const [uploadingSlotIcon, setUploadingSlotIcon] = useState(false);

  // Supabase SQL copy state
  const [copiedSql, setCopiedSql] = useState(false);
  const [checkingSupabase, setCheckingSupabase] = useState(false);

  const coverFileInputRef = useRef<HTMLInputElement | null>(null);
  const slotIconFileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setForm(siteSettings);
    setCoverUrlInput(siteSettings.heroImageUrl);
  }, [siteSettings]);

  useEffect(() => {
    setSlotUrlInput(form.customIconOverrides?.[selectedIconSlot] || '');
  }, [selectedIconSlot, form.customIconOverrides]);

  const isDirty = JSON.stringify(form) !== JSON.stringify(siteSettings);

  const handleSave = async (nextOverride?: SiteSettings) => {
    if (saving) return;
    const payload = nextOverride || form;
    setSaving(true);
    setSaveFeedback(null);
    try {
      const res = await updateSiteSettings(payload);
      if (res.ok) {
        setSaveFeedback({
          type: 'success',
          text: res.syncedToSupabase
            ? 'Publicado no site e sincronizado com o Supabase!'
            : 'Publicado no site com sucesso!',
        });
      } else {
        setSaveFeedback({
          type: 'warning',
          text: res.error || 'Aplicado neste navegador. Faça login como admin no servidor para persistir globalmente.',
        });
      }
    } finally {
      setSaving(false);
    }
  };

  const uploadAssetWithDevRetry = async (payload: { dataUrl: string; folder: 'covers' | 'icons' }) => {
    let res = await uploadSiteAppearanceAssetApi(payload);
    if (
      !res.ok &&
      res.status === 401 &&
      import.meta.env.DEV &&
      currentUser?.role === 'admin'
    ) {
      const refreshed = await requestDevSessionApi('admin');
      if (refreshed.token) {
        setServerAuthToken(refreshed.token);
        res = await uploadSiteAppearanceAssetApi(payload);
      }
    }
    return res;
  };

  const handleCoverFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setUploadNotice({
        type: 'error',
        text: 'Formato não permitido. Envie uma foto PNG, JPG ou WEBP (SVG não é permitido).',
      });
      return;
    }

    setUploadingCover(true);
    setUploadNotice(null);
    try {
      const dataUrl = await optimizeImageFileForUpload(file, {
        maxWidth: 1920,
        maxHeight: 1080,
        preserveAlpha: false,
      });
      if (dataUrl.length > 3_500_000) {
        setUploadNotice({
          type: 'error',
          text: 'Mesmo otimizada, a imagem passou de 2,5 MB. Escolha uma foto um pouco menor.',
        });
        return;
      }

      const res = await uploadAssetWithDevRetry({ dataUrl, folder: 'covers' });
      if (res.ok && res.url) {
        const nextForm: SiteSettings = { ...form, heroImageUrl: res.url };
        setForm(nextForm);
        setCoverUrlInput(res.url);
        await handleSave(nextForm);
        setUploadNotice({
          type: 'success',
          text:
            res.storage === 'supabase'
              ? 'Foto de capa enviada para o Supabase Storage e publicada na Home!'
              : 'Foto de capa enviada e publicada na Home com sucesso!',
        });
      } else {
        setUploadNotice({
          type: 'error',
          text: res.error || 'Não foi possível enviar a imagem para o servidor.',
        });
      }
    } catch (err: any) {
      setUploadNotice({
        type: 'error',
        text: err?.message || 'Erro ao processar a foto selecionada.',
      });
    } finally {
      setUploadingCover(false);
    }
  };

  const handleApplyCoverUrl = async () => {
    const checked = sanitizeAppearanceAssetUrl(coverUrlInput);
    if (!checked.ok) {
      setUploadNotice({ type: 'error', text: checked.error });
      return;
    }
    const nextForm: SiteSettings = { ...form, heroImageUrl: checked.url };
    setForm(nextForm);
    await handleSave(nextForm);
    setUploadNotice({
      type: 'success',
      text: 'URL da capa aplicada e publicada na Home!',
    });
  };

  const handleInstallPack = async (pack: InstalledIconPack, activateImmediately = true) => {
    const alreadyInstalled = form.installedIconPacks.some((p) => p.id === pack.id);
    const nextPacks = alreadyInstalled
      ? form.installedIconPacks
      : [...form.installedIconPacks, { ...pack, installedAt: new Date().toISOString() }];
    const nextForm: SiteSettings = {
      ...form,
      installedIconPacks: nextPacks,
      activeIconPackId: activateImmediately ? pack.id : form.activeIconPackId,
    };
    setForm(nextForm);
    await handleSave(nextForm);
  };

  const handleActivatePack = async (packId: string) => {
    const nextForm: SiteSettings = { ...form, activeIconPackId: packId };
    setForm(nextForm);
    await handleSave(nextForm);
  };

  const handleUninstallPack = async (packId: string) => {
    const target = form.installedIconPacks.find((p) => p.id === packId);
    if (!target || target.builtin) return;
    const nextPacks = form.installedIconPacks.filter((p) => p.id !== packId);
    const nextForm: SiteSettings = {
      ...form,
      installedIconPacks: nextPacks,
      activeIconPackId: form.activeIconPackId === packId ? '3d-realista' : form.activeIconPackId,
    };
    setForm(nextForm);
    await handleSave(nextForm);
  };

  const handleInstallCustomIconifyPack = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedPrefix = customPrefix.trim().toLowerCase();
    if (!validateIconifyPrefix(cleanedPrefix)) {
      setCustomPackError(
        'Informe um prefixo Iconify válido (2 a 32 caracteres: letras minúsculas, números ou hífen). Ex: mdi, ri, heroicons, bx.'
      );
      return;
    }
    const id = `custom-${cleanedPrefix}`;
    if (form.installedIconPacks.some((p) => p.id === id || p.prefix === cleanedPrefix)) {
      setCustomPackError('Este pacote já está instalado na sua biblioteca.');
      return;
    }
    setCustomPackError('');
    const newPack: InstalledIconPack = {
      id,
      name: customPackName.trim() || `Pacote ${cleanedPrefix.toUpperCase()}`,
      description: `Pacote personalizado instalado via Iconify CDN (coleção "${cleanedPrefix}").`,
      source: 'iconify',
      prefix: cleanedPrefix,
      multicolor: customPackMulticolor,
      builtin: false,
      installedAt: new Date().toISOString(),
    };
    setCustomPrefix('');
    setCustomPackName('');
    setCustomPackMulticolor(false);
    await handleInstallPack(newPack, true);
  };

  const handleSlotIconFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      showToast('Use apenas PNG, JPG ou WEBP para ícones personalizados.', 'error');
      return;
    }
    if (file.size > MAX_UPLOAD_ASSET_BYTES) {
      showToast('O ícone deve ter no máximo 2,5 MB.', 'error');
      return;
    }

    setUploadingSlotIcon(true);
    try {
      const dataUrl = await optimizeImageFileForUpload(file, {
        maxWidth: 256,
        maxHeight: 256,
        preserveAlpha: true,
      });
      const res = await uploadAssetWithDevRetry({ dataUrl, folder: 'icons' });
      const finalUrl = res.ok && res.url ? res.url : dataUrl;
      const nextForm: SiteSettings = {
        ...form,
        customIconOverrides: {
          ...form.customIconOverrides,
          [selectedIconSlot]: finalUrl,
        },
      };
      setForm(nextForm);
      setSlotUrlInput(finalUrl);
      await handleSave(nextForm);
    } finally {
      setUploadingSlotIcon(false);
    }
  };

  const handleApplySlotUrl = async () => {
    if (!slotUrlInput.trim()) {
      const nextOverrides = { ...form.customIconOverrides };
      delete nextOverrides[selectedIconSlot];
      const nextForm: SiteSettings = { ...form, customIconOverrides: nextOverrides };
      setForm(nextForm);
      await handleSave(nextForm);
      return;
    }
    const checked = sanitizeAppearanceAssetUrl(slotUrlInput);
    if (!checked.ok) {
      showToast(checked.error, 'error');
      return;
    }
    const nextForm: SiteSettings = {
      ...form,
      customIconOverrides: {
        ...form.customIconOverrides,
        [selectedIconSlot]: checked.url,
      },
    };
    setForm(nextForm);
    await handleSave(nextForm);
  };

  const handleClearSlotOverride = async (key: SiteIconKey) => {
    const nextOverrides = { ...form.customIconOverrides };
    delete nextOverrides[key];
    const nextForm: SiteSettings = { ...form, customIconOverrides: nextOverrides };
    setForm(nextForm);
    await handleSave(nextForm);
  };

  const handleCopySql = async () => {
    try {
      await navigator.clipboard.writeText(SUPABASE_SQL_SNIPPET);
      setCopiedSql(true);
      showToast('SQL do Supabase copiado para a área de transferência!', 'success');
      setTimeout(() => setCopiedSql(false), 2500);
    } catch {
      showToast('Não foi possível copiar automaticamente. Selecione o bloco SQL manualmente.', 'warning');
    }
  };

  const handleRefreshSupabaseCheck = async () => {
    setCheckingSupabase(true);
    try {
      await refreshSiteSettings();
      showToast('Diagnóstico de persistência atualizado.', 'info');
    } finally {
      setCheckingSupabase(false);
    }
  };

  const handleResetDefaults = async () => {
    setConfirmReset(false);
    setForm(DEFAULT_SITE_SETTINGS);
    setCoverUrlInput(DEFAULT_SITE_SETTINGS.heroImageUrl);
    await handleSave(DEFAULT_SITE_SETTINGS);
  };

  const catalogNotInstalled = ICON_PACK_CATALOG.filter(
    (pack) => !form.installedIconPacks.some((inst) => inst.id === pack.id)
  );

  const customPreviewPack: InstalledIconPack | null = validateIconifyPrefix(customPrefix)
    ? {
        id: `preview-${customPrefix.trim().toLowerCase()}`,
        name: customPackName.trim() || customPrefix.trim(),
        description: '',
        source: 'iconify',
        prefix: customPrefix.trim().toLowerCase(),
        multicolor: customPackMulticolor,
      }
    : null;

  return (
    <div className="space-y-6">
      {/* Top Action & Status Bar */}
      <div className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 rounded-3xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setTab('capa')}
            className={`px-4 py-2.5 rounded-2xl text-xs font-bold flex items-center gap-2 transition cursor-pointer ${
              tab === 'capa'
                ? 'bg-[#08142c] dark:bg-[#1877f2] text-white shadow'
                : 'bg-slate-100 dark:bg-[#060f24] text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-blue-950/60'
            }`}
          >
            <ImageIcon className="w-4 h-4" /> Capa do Site
          </button>
          <button
            type="button"
            onClick={() => setTab('letras')}
            className={`px-4 py-2.5 rounded-2xl text-xs font-bold flex items-center gap-2 transition cursor-pointer ${
              tab === 'letras'
                ? 'bg-[#08142c] dark:bg-[#1877f2] text-white shadow'
                : 'bg-slate-100 dark:bg-[#060f24] text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-blue-950/60'
            }`}
          >
            <Type className="w-4 h-4" /> Letras & Texto na Capa
          </button>
          <button
            type="button"
            onClick={() => setTab('icones')}
            className={`px-4 py-2.5 rounded-2xl text-xs font-bold flex items-center gap-2 transition cursor-pointer ${
              tab === 'icones'
                ? 'bg-[#08142c] dark:bg-[#1877f2] text-white shadow'
                : 'bg-slate-100 dark:bg-[#060f24] text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-blue-950/60'
            }`}
          >
            <Package className="w-4 h-4" /> Pacotes de Ícones
            <span className="px-1.5 py-0.5 rounded-md bg-amber-400/20 text-amber-700 dark:text-amber-300 text-[10px]">
              {form.installedIconPacks.length}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setTab('identidade')}
            className={`px-4 py-2.5 rounded-2xl text-xs font-bold flex items-center gap-2 transition cursor-pointer ${
              tab === 'identidade'
                ? 'bg-[#08142c] dark:bg-[#1877f2] text-white shadow'
                : 'bg-slate-100 dark:bg-[#060f24] text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-blue-950/60'
            }`}
          >
            <Palette className="w-4 h-4" /> Identidade & Contato
          </button>
          <button
            type="button"
            onClick={() => setTab('supabase')}
            className={`px-4 py-2.5 rounded-2xl text-xs font-bold flex items-center gap-2 transition cursor-pointer ${
              tab === 'supabase'
                ? 'bg-[#08142c] dark:bg-[#1877f2] text-white shadow'
                : 'bg-slate-100 dark:bg-[#060f24] text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-blue-950/60'
            }`}
          >
            <Database className="w-4 h-4" /> Supabase & Storage
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="px-3.5 py-2.5 rounded-2xl border border-slate-200 dark:border-blue-500/30 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-blue-950/50 flex items-center gap-1.5 cursor-pointer"
          >
            <ExternalLink className="w-3.5 h-3.5" /> Ver Home
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className={`px-5 py-2.5 rounded-2xl text-xs font-black flex items-center gap-2 shadow transition cursor-pointer disabled:opacity-60 ${
              isDirty
                ? 'bg-[#facc15] hover:bg-[#eab308] text-[#08142c]'
                : 'bg-[#1877f2] hover:bg-[#0f5fc8] text-white'
            }`}
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            {saving ? 'Salvando...' : isDirty ? 'Salvar Alterações no Site' : 'Salvar no Site'}
          </button>
        </div>
      </div>

      {saveFeedback && (
        <div
          className={`rounded-2xl px-4 py-3 text-xs font-semibold flex items-center gap-2.5 border ${
            saveFeedback.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-200'
              : saveFeedback.type === 'warning'
                ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-500/30 text-amber-800 dark:text-amber-200'
                : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-500/30 text-red-700 dark:text-red-200'
          }`}
        >
          {saveFeedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span className="flex-1">{saveFeedback.text}</span>
          {saveFeedback.type !== 'success' && saveFeedback.text.toLowerCase().includes('sessão') && (
            <button
              type="button"
              onClick={() => navigate('/login?redirect=/admin/aparencia')}
              className="px-3 py-1.5 rounded-xl bg-[#08142c] dark:bg-[#1877f2] text-white text-[11px] font-bold shrink-0 cursor-pointer"
            >
              Fazer login novamente
            </button>
          )}
        </div>
      )}

      {/* =====================================================================
          TAB 1: CAPA DO SITE (HERO BANNER)
         ===================================================================== */}
      {tab === 'capa' && (
        <div className="space-y-6">
          {/* Live Hero Preview */}
          <div className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 rounded-3xl overflow-hidden shadow-sm">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-blue-500/20 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-500" />
                <span className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                  Prévia ao Vivo da Capa (Página Inicial)
                </span>
              </div>
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Foco: {HERO_POSITION_OPTIONS.find((o) => o.value === form.heroImagePosition)?.label} • Contraste: {form.heroOverlayOpacity}%
              </span>
            </div>

            <HeroCoverComposition settings={form} previewMode>
              <p className="text-xs sm:text-sm text-white/95 font-bold max-w-md leading-snug">
                {form.heroSubtitle}
              </p>
            </HeroCoverComposition>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Upload + External URL + Focal / Contrast controls */}
            <div className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 rounded-3xl p-6 space-y-5 shadow-sm">
              <div>
                <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <Upload className="w-4 h-4 text-[#1877f2]" /> Enviar Nova Foto de Capa
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Recomendado: imagem horizontal (1920×700 ou 16:9), PNG, JPG ou WEBP até 2,5 MB.
                </p>
              </div>

              <input
                ref={coverFileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleCoverFileUpload}
                className="hidden"
              />

              <button
                type="button"
                disabled={uploadingCover}
                onClick={() => coverFileInputRef.current?.click()}
                className="w-full py-4 px-4 rounded-2xl border-2 border-dashed border-blue-400/50 dark:border-blue-400/35 bg-blue-50/50 dark:bg-blue-950/30 hover:bg-blue-50 dark:hover:bg-blue-950/50 transition flex flex-col items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {uploadingCover ? (
                  <Loader2 className="w-6 h-6 text-[#1877f2] animate-spin" />
                ) : (
                  <Upload className="w-6 h-6 text-[#1877f2]" />
                )}
                <span className="text-xs font-black text-[#08142c] dark:text-white">
                  {uploadingCover ? 'Otimizando e publicando foto de capa...' : 'Escolher Foto do Computador ou Celular'}
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Otimiza automaticamente e publica direto na Home (PNG, JPG ou WEBP)
                </span>
              </button>

              {uploadNotice && (
                <div
                  className={`rounded-xl px-3.5 py-2.5 text-xs font-semibold flex items-start gap-2 border ${
                    uploadNotice.type === 'success'
                      ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-200'
                      : uploadNotice.type === 'warning'
                        ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-500/30 text-amber-800 dark:text-amber-200'
                        : 'bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-500/30 text-red-700 dark:text-red-200'
                  }`}
                >
                  {uploadNotice.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  )}
                  <span>{uploadNotice.text}</span>
                </div>
              )}

              {/* External HTTPS URL */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <LinkIcon className="w-3.5 h-3.5" /> Ou cole a URL pública (HTTPS) da imagem
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={coverUrlInput}
                    onChange={(e) => setCoverUrlInput(e.target.value)}
                    placeholder="https://seu-projeto.supabase.co/storage/v1/object/public/site-assets/..."
                    className="flex-1 bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={handleApplyCoverUrl}
                    className="px-4 py-2.5 rounded-xl bg-[#08142c] dark:bg-[#1877f2] text-white text-xs font-bold hover:opacity-90 cursor-pointer shrink-0"
                  >
                    Aplicar URL
                  </button>
                </div>
              </div>

              {/* Focal Point & Overlay Contrast */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <Sliders className="w-3.5 h-3.5" /> Enquadramento da Foto
                  </label>
                  <select
                    value={form.heroImagePosition}
                    onChange={(e) =>
                      setForm({ ...form, heroImagePosition: e.target.value as HeroImagePosition })
                    }
                    className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white"
                  >
                    {HERO_POSITION_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      Escurecimento p/ Leitura
                    </label>
                    <span className="text-xs font-black text-[#1877f2]">{form.heroOverlayOpacity}%</span>
                  </div>
                  <input
                    type="range"
                    min={35}
                    max={95}
                    value={form.heroOverlayOpacity}
                    onChange={(e) => setForm({ ...form, heroOverlayOpacity: Number(e.target.value) })}
                    className="w-full accent-[#1877f2] cursor-pointer mt-2"
                  />
                </div>
              </div>
            </div>

            {/* Hero Headlines & Subtitle */}
            <div className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 rounded-3xl p-6 space-y-4 shadow-sm">
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                Textos sobre a Capa (Hero)
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                    Linha 1 (Branco)
                  </label>
                  <input
                    type="text"
                    maxLength={60}
                    value={form.heroTitleTop}
                    onChange={(e) => setForm({ ...form, heroTitleTop: e.target.value })}
                    className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 rounded-xl px-3 py-2.5 text-xs text-slate-900 dark:text-white"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-amber-600 dark:text-amber-400">
                    Destaque (Amarelo)
                  </label>
                  <input
                    type="text"
                    maxLength={60}
                    value={form.heroTitleHighlight}
                    onChange={(e) => setForm({ ...form, heroTitleHighlight: e.target.value })}
                    className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 rounded-xl px-3 py-2.5 text-xs text-slate-900 dark:text-white"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                    Linha 3 (Branco)
                  </label>
                  <input
                    type="text"
                    maxLength={60}
                    value={form.heroTitleBottom}
                    onChange={(e) => setForm({ ...form, heroTitleBottom: e.target.value })}
                    className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 rounded-xl px-3 py-2.5 text-xs text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Subtítulo da Capa
                </label>
                <textarea
                  rows={3}
                  maxLength={320}
                  value={form.heroSubtitle}
                  onChange={(e) => setForm({ ...form, heroSubtitle: e.target.value })}
                  className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 rounded-xl p-3.5 text-xs text-slate-900 dark:text-white"
                />
              </div>

              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Dica: ajuste o slider de escurecimento para garantir leitura confortável mesmo em fotos claras.
              </p>
            </div>
          </div>

          {/* Built-in Cover Presets Gallery */}
          <div className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 rounded-3xl p-6 space-y-4 shadow-sm">
            <div>
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                Galeria de Capas Prontas do Portal
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Clique em qualquer capa pronta para testar na hora sem precisar subir arquivo.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {HERO_COVER_PRESETS.map((preset) => {
                const selected = form.heroImageUrl === preset.url;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setForm((prev) => ({
                        ...prev,
                        heroImageUrl: preset.url,
                        heroImagePosition: preset.recommendedPosition,
                      }));
                      setCoverUrlInput(preset.url);
                    }}
                    className={`group text-left rounded-2xl overflow-hidden border-2 transition cursor-pointer ${
                      selected
                        ? 'border-[#1877f2] ring-2 ring-blue-500/25'
                        : 'border-slate-200 dark:border-blue-500/20 hover:border-blue-400'
                    }`}
                  >
                    <div className="relative h-28 bg-slate-900 overflow-hidden">
                      <img
                        src={preset.url}
                        alt={preset.label}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                      {selected && (
                        <span className="absolute top-2 right-2 bg-[#1877f2] text-white text-[10px] font-black px-2 py-0.5 rounded-lg flex items-center gap-1 shadow">
                          <Check className="w-3 h-3" /> Selecionada
                        </span>
                      )}
                    </div>
                    <div className="p-3 bg-slate-50 dark:bg-[#060f24]">
                      <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                        {preset.label}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {preset.subtitle}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 1.5: LETRAS, FONTES & TEXTO NA CAPA (ESTÚDIO TIPOGRÁFICO)
         ===================================================================== */}
      {tab === 'letras' && (
        <AdminTypographyStudio
          form={form}
          saving={saving}
          onChangeForm={setForm}
          onSaveAndPublish={handleSave}
          onNotify={showToast}
        />
      )}

      {/* =====================================================================
          TAB 2: PACOTES DE ÍCONES (INSTALÁVEIS + PERSONALIZADOS)
         ===================================================================== */}
      {tab === 'icones' && (
        <div className="space-y-6">
          {/* Active Icon Pack Live Strip & Color Mode */}
          <div className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 rounded-3xl p-6 space-y-5 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-black text-slate-900 dark:text-white">
                  Prévia dos Ícones Ativos no Site
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Alterar o pacote troca automaticamente os ícones do menu superior, categorias da Home e painéis.
                </p>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                  Cor (vetoriais):
                </span>
                {COLOR_MODE_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setForm({ ...form, iconColorMode: opt.value })}
                    className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1.5 border cursor-pointer transition ${
                      form.iconColorMode === opt.value
                        ? 'border-[#1877f2] bg-blue-50 dark:bg-blue-950/50 text-[#08142c] dark:text-white'
                        : 'border-slate-200 dark:border-blue-500/20 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <span
                      className="w-3 h-3 rounded-full inline-block border border-black/10"
                      style={{ backgroundColor: opt.swatch }}
                    />
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-4 sm:grid-cols-8 gap-3">
              {PREVIEW_ICON_KEYS.map((iconKey) => (
                <div
                  key={iconKey}
                  className="p-2 flex flex-col items-center justify-center gap-2"
                >
                  <span className="icon-3d-stage w-11 h-11">
                    <DynamicSiteIcon iconKey={iconKey} settingsOverride={form} className="w-11 h-11" />
                  </span>
                  <span className="text-[10px] font-bold text-slate-600 dark:text-slate-300 text-center leading-tight">
                    {SITE_ICON_DEFINITIONS[iconKey].label}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Installed Packs */}
          <div className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 rounded-3xl p-6 space-y-4 shadow-sm">
            <h3 className="text-sm font-black text-slate-900 dark:text-white">
              Pacotes Instalados ({form.installedIconPacks.length})
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {form.installedIconPacks.map((pack) => {
                const isActive = form.activeIconPackId === pack.id;
                const previewSettings: SiteSettings = {
                  ...form,
                  activeIconPackId: pack.id,
                  customIconOverrides: {},
                };
                return (
                  <div
                    key={pack.id}
                    className={`rounded-2xl p-4 border-2 transition space-y-3 ${
                      isActive
                        ? 'border-[#1877f2] bg-blue-50/40 dark:bg-blue-950/30'
                        : 'border-slate-200 dark:border-blue-500/20 bg-slate-50/60 dark:bg-[#060f24]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="text-xs font-black text-slate-900 dark:text-white">
                            {pack.name}
                          </h4>
                          {isActive && (
                            <span className="px-2 py-0.5 rounded-md bg-[#1877f2] text-white text-[10px] font-black">
                              ATIVO NO SITE
                            </span>
                          )}
                          <span className="px-2 py-0.5 rounded-md bg-slate-200/70 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[10px] font-bold">
                            {pack.source === 'iconify' ? `Iconify: ${pack.prefix}` : 'Nativo Offline'}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                          {pack.description}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 px-2 py-2">
                      {(['caminhoes', 'carretas', 'implementos', 'onibus', 'maquinas', 'pecas'] as SiteIconKey[]).map(
                        (key) => (
                          <DynamicSiteIcon
                            key={key}
                            iconKey={key}
                            settingsOverride={previewSettings}
                            className="w-10 h-10"
                          />
                        )
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        disabled={isActive || saving}
                        onClick={() => void handleActivatePack(pack.id)}
                        className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition ${
                          isActive
                            ? 'bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 cursor-default'
                            : 'bg-[#08142c] dark:bg-[#1877f2] text-white hover:opacity-90'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" />
                        {isActive ? 'Em Uso Agora' : 'Ativar no Site'}
                      </button>

                      {!pack.builtin && (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void handleUninstallPack(pack.id)}
                          className="px-3 py-2 rounded-xl text-xs font-bold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Desinstalar
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* One-Click Icon Pack Store */}
          {catalogNotInstalled.length > 0 && (
            <div className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 rounded-3xl p-6 space-y-4 shadow-sm">
              <div>
                <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-amber-500" /> Loja de Pacotes Prontos (Instalar com 1 Clique)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Instale pacotes completos da rede Iconify CDN sem recompilar código e com fallback automático para os ícones 3D se o usuário estiver offline.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {catalogNotInstalled.map((pack) => {
                  const previewSettings: SiteSettings = {
                    ...form,
                    installedIconPacks: [...form.installedIconPacks, pack],
                    activeIconPackId: pack.id,
                    customIconOverrides: {},
                  };
                  return (
                    <div
                      key={pack.id}
                      className="rounded-2xl p-4 border border-slate-200 dark:border-blue-500/20 bg-slate-50/70 dark:bg-[#060f24] flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-2.5">
                        <div>
                          <div className="text-xs font-black text-slate-900 dark:text-white">
                            {pack.name}
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {pack.description}
                          </p>
                        </div>
                        <div className="flex items-center justify-between bg-white dark:bg-[#0b162f] rounded-xl px-3 py-2 border border-slate-200/80 dark:border-blue-500/20">
                          {(['home', 'favoritos', 'caminhoes', 'pecas', 'chat'] as SiteIconKey[]).map(
                            (key) => (
                              <DynamicSiteIcon
                                key={key}
                                iconKey={key}
                                settingsOverride={previewSettings}
                                className="w-6 h-6"
                              />
                            )
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void handleInstallPack(pack, true)}
                        className="w-full py-2 px-3 rounded-xl bg-[#1877f2] hover:bg-[#0f5fc8] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                      >
                        <Plus className="w-3.5 h-3.5" /> Instalar e Ativar
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Install Custom Iconify Collection + Individual Slot Override */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Custom Iconify Collection Installer */}
            <form
              onSubmit={handleInstallCustomIconifyPack}
              className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 rounded-3xl p-6 space-y-4 shadow-sm"
            >
              <div>
                <h3 className="text-sm font-black text-slate-900 dark:text-white">
                  Instalar Pacote Personalizado (Qualquer coleção Iconify)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Digite o prefixo de qualquer biblioteca em icon-sets.iconify.design (ex.: <code className="font-mono">mdi</code>, <code className="font-mono">ri</code>, <code className="font-mono">heroicons</code>, <code className="font-mono">bx</code>, <code className="font-mono">fa6-solid</code>).
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                    Prefixo Iconify *
                  </label>
                  <input
                    type="text"
                    value={customPrefix}
                    onChange={(e) => setCustomPrefix(e.target.value)}
                    placeholder="ex: mdi, ri, bx, heroicons"
                    className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white font-mono"
                    required
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                    Nome do Pacote
                  </label>
                  <input
                    type="text"
                    value={customPackName}
                    onChange={(e) => setCustomPackName(e.target.value)}
                    placeholder="ex: Material Design Icons"
                    className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={customPackMulticolor}
                  onChange={(e) => setCustomPackMulticolor(e.target.checked)}
                  className="rounded"
                />
                Pacote colorido original (não sobrescrever cor)
              </label>

              {customPreviewPack && (
                <div className="bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/20 rounded-xl p-3 space-y-2">
                  <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                    Prévia ao vivo do prefixo "{customPreviewPack.prefix}":
                  </div>
                  <div className="flex items-center gap-4">
                    {(['home', 'favoritos', 'caminhoes', 'pecas', 'chat'] as SiteIconKey[]).map(
                      (key) => (
                        <DynamicSiteIcon
                          key={key}
                          iconKey={key}
                          settingsOverride={{
                            ...form,
                            installedIconPacks: [...form.installedIconPacks, customPreviewPack],
                            activeIconPackId: customPreviewPack.id,
                            customIconOverrides: {},
                          }}
                          className="w-7 h-7"
                        />
                      )
                    )}
                  </div>
                </div>
              )}

              {customPackError && (
                <p className="text-xs font-semibold text-red-600 dark:text-red-400">
                  {customPackError}
                </p>
              )}

              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2.5 rounded-xl bg-[#08142c] dark:bg-[#1877f2] text-white text-xs font-bold flex items-center gap-1.5 hover:opacity-90 cursor-pointer disabled:opacity-60"
              >
                <Plus className="w-4 h-4" /> Instalar Pacote Personalizado
              </button>
            </form>

            {/* Individual Icon Slot Custom Upload / URL */}
            <div className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 rounded-3xl p-6 space-y-4 shadow-sm">
              <div>
                <h3 className="text-sm font-black text-slate-900 dark:text-white">
                  Trocar Ícone Individual (Upload PNG/WEBP ou URL)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Substitua um ícone específico do portal (ex.: Caminhões, Implementos, Favoritos) mantendo o pacote no restante.
                </p>
              </div>

              <div className="flex items-center gap-3">
                <div className="icon-3d-stage w-14 h-14 shrink-0">
                  <DynamicSiteIcon iconKey={selectedIconSlot} settingsOverride={form} className="w-12 h-12" />
                </div>
                <div className="flex-1 space-y-1">
                  <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                    Escolha qual ícone alterar
                  </label>
                  <select
                    value={selectedIconSlot}
                    onChange={(e) => setSelectedIconSlot(e.target.value as SiteIconKey)}
                    className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 rounded-xl px-3 py-2.5 text-xs text-slate-900 dark:text-white"
                  >
                    {ALL_SITE_ICON_KEYS.map((key) => (
                      <option key={key} value={key}>
                        {SITE_ICON_DEFINITIONS[key].label}
                        {form.customIconOverrides?.[key] ? ' (Personalizado)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <input
                ref={slotIconFileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleSlotIconFileUpload}
                className="hidden"
              />

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={uploadingSlotIcon}
                  onClick={() => slotIconFileInputRef.current?.click()}
                  className="px-4 py-2.5 rounded-xl bg-[#1877f2] hover:bg-[#0f5fc8] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {uploadingSlotIcon ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )}
                  Enviar Arquivo de Ícone
                </button>
                {form.customIconOverrides?.[selectedIconSlot] && (
                  <button
                    type="button"
                    onClick={() => void handleClearSlotOverride(selectedIconSlot)}
                    className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-blue-500/25 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-blue-950/50 flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Restaurar do Pacote
                  </button>
                )}
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={slotUrlInput}
                  onChange={(e) => setSlotUrlInput(e.target.value)}
                  placeholder="https://... (URL HTTPS do ícone PNG/WEBP)"
                  className="flex-1 bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  onClick={() => void handleApplySlotUrl()}
                  className="px-3.5 py-2 rounded-xl bg-[#08142c] dark:bg-blue-700 text-white text-xs font-bold cursor-pointer shrink-0"
                >
                  Salvar Ícone
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 3: IDENTIDADE & CONTATO
         ===================================================================== */}
      {tab === 'identidade' && (
        <div className="bg-white dark:bg-[#0b162f] p-6 sm:p-8 rounded-3xl border border-slate-200 dark:border-blue-500/25 shadow-sm space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                Telefone de Atendimento
              </label>
              <input
                type="text"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 rounded-xl px-4 py-3 text-xs text-slate-900 dark:text-white"
                required
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                E-mail de Contato
              </label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 rounded-xl px-4 py-3 text-xs text-slate-900 dark:text-white"
                required
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
              Frase da Barra Superior
            </label>
            <input
              type="text"
              value={form.tagline}
              onChange={(e) => setForm({ ...form, tagline: e.target.value })}
              className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 rounded-xl px-4 py-3 text-xs text-slate-900 dark:text-white"
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                Nome da Marca (Parte Principal no Topo/Rodapé)
              </label>
              <input
                type="text"
                value={form.brandNameTop || 'CAMINHÕES'}
                onChange={(e) => setForm({ ...form, brandNameTop: e.target.value })}
                placeholder="Ex: CAMINHÕES"
                className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 rounded-xl px-4 py-3 text-xs text-slate-900 dark:text-white"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                Nome da Marca (Destaque Colorido)
              </label>
              <input
                type="text"
                value={form.brandNameHighlight || 'À VENDA'}
                onChange={(e) => setForm({ ...form, brandNameHighlight: e.target.value })}
                placeholder="Ex: À VENDA"
                className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 rounded-xl px-4 py-3 text-xs text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
              URL da Logo Personalizada (opcional — deixe em branco para usar a logo padrão)
            </label>
            <input
              type="text"
              value={form.brandLogoUrl || ''}
              onChange={(e) => setForm({ ...form, brandLogoUrl: e.target.value })}
              placeholder="https://... ou /assets/..."
              className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 rounded-xl px-4 py-3 text-xs text-slate-900 dark:text-white"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
              Subtítulo da Marca (Rodapé)
            </label>
            <input
              type="text"
              value={form.brandSubtitle}
              onChange={(e) => setForm({ ...form, brandSubtitle: e.target.value })}
              className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 rounded-xl px-4 py-3 text-xs text-slate-900 dark:text-white"
              required
            />
          </div>

          <div className="pt-4 border-t border-slate-200 dark:border-blue-500/20 space-y-3">
            <div>
              <h4 className="text-xs font-black text-slate-900 dark:text-white">
                Menus &amp; Seções Públicas (Lançamento)
              </h4>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Controle quais links aparecem no topo, rodapé e Home para visitantes e usuários comuns.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {[
                { key: 'showPartnersNav' as const, label: 'Menu: Revendas Parceiras' },
                { key: 'showFreightNav' as const, label: 'Menu: Calculadora de Frete' },
                { key: 'showPlansNav' as const, label: 'Menu: Planos' },
                { key: 'showMapNav' as const, label: 'Menu: Mapa por Estados' },
              ].map((item) => {
                const currentModules = form.launchModules || {
                  showFreightNav: true,
                  showMapNav: true,
                  showPlansNav: true,
                  showPartnersNav: true,
                  showCommercialShowcase: false,
                };
                const checked = currentModules[item.key];
                return (
                  <label
                    key={item.key}
                    className="flex items-center gap-2.5 p-3 rounded-2xl border border-slate-200 dark:border-blue-500/25 bg-slate-50 dark:bg-[#060f24] text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          launchModules: {
                            ...currentModules,
                            [item.key]: e.target.checked,
                          },
                        })
                      }
                      className="w-4 h-4 accent-[#1877f2] rounded cursor-pointer"
                    />
                    <span>{item.label}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 dark:border-blue-500/20 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave()}
              className="bg-[#1877f2] hover:bg-[#0f5fc8] text-white px-6 py-3 rounded-2xl text-xs font-bold shadow flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <Save className="w-4 h-4" /> Salvar Identidade &amp; Menus
            </button>

            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="px-4 py-2.5 rounded-2xl border border-slate-200 dark:border-blue-500/25 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-blue-950/50 flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Restaurar Padrão de Fábrica
              </button>
            ) : (
              <div className="flex items-center gap-2 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-500/30 rounded-2xl px-3 py-2">
                <span className="text-xs font-bold text-red-700 dark:text-red-300">
                  Restaurar capa e ícones padrão?
                </span>
                <button
                  type="button"
                  onClick={() => void handleResetDefaults()}
                  className="px-3 py-1 rounded-xl bg-red-600 text-white text-xs font-bold cursor-pointer"
                >
                  Confirmar
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="px-2.5 py-1 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
                >
                  Cancelar
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 4: SUPABASE (DIAGNÓSTICO + SQL PRONTO)
         ===================================================================== */}
      {tab === 'supabase' && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 rounded-3xl p-6 space-y-4 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <Database className="w-4 h-4 text-[#1877f2]" /> Status da Integração com Supabase
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Mesmo sem Supabase o editor já funciona no servidor local; conectando o Supabase, a capa e os pacotes de ícones ficam salvos na nuvem.
                </p>
              </div>
              <button
                type="button"
                disabled={checkingSupabase}
                onClick={() => void handleRefreshSupabaseCheck()}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-blue-500/25 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-blue-950/50 flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${checkingSupabase ? 'animate-spin' : ''}`} />
                Reverificar
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="rounded-2xl p-4 bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/20">
                <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                  Credenciais no Servidor
                </div>
                <div className="text-sm font-black mt-1 text-slate-900 dark:text-white">
                  {siteAppearanceMeta.supabaseConfigured ? 'Conectado' : 'Não configurado'}
                </div>
              </div>
              <div className="rounded-2xl p-4 bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/20">
                <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                  Tabela public.portal_config
                </div>
                <div className="text-sm font-black mt-1 text-slate-900 dark:text-white">
                  {siteAppearanceMeta.supabaseTableReady ? 'Pronta (sincronizando)' : 'Aguardando SQL'}
                </div>
              </div>
              <div className="rounded-2xl p-4 bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/20">
                <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                  Bucket Storage "site-assets"
                </div>
                <div className="text-sm font-black mt-1 text-slate-900 dark:text-white">
                  {siteAppearanceMeta.supabaseBucketReady ? 'Ativo para uploads' : 'Aguardando criação'}
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 rounded-3xl p-6 space-y-4 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-black text-slate-900 dark:text-white">
                  SQL para Rodar no Supabase (SQL Editor)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Arquivo salvo no repositório em <code className="font-mono">supabase/schema_site_appearance_storage.sql</code>.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleCopySql()}
                className="px-4 py-2 rounded-xl bg-[#08142c] dark:bg-[#1877f2] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                {copiedSql ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedSql ? 'Copiado!' : 'Copiar SQL'}
              </button>
            </div>

            <pre className="bg-[#040a18] text-blue-100 rounded-2xl p-4 text-[11px] leading-relaxed overflow-x-auto border border-blue-500/20 font-mono">
              {SUPABASE_SQL_SNIPPET}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
};
