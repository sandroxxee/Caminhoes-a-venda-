import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Building2,
  Check,
  Code2,
  Copy,
  ExternalLink,
  Eye,
  ImagePlus,
  LayoutGrid,
  Maximize2,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { SlotPreviewInspector } from './SlotPreviewInspector';
import type {
  AdSenseFormat,
  AdSensePlacement,
  AdSenseSettings,
  AdSenseSlotConfig,
  AdTargetingContext,
  CategoriaVeiculo,
  DirectSponsorBanner,
  DirectSponsorCategory,
  DirectSponsorMode,
  DirectSponsorPlacement,
} from '../types';
import {
  ADSENSE_FORMAT_OPTIONS,
  ADSENSE_PLACEMENT_OPTIONS,
  DIRECT_SPONSOR_CATEGORY_OPTIONS,
  DIRECT_SPONSOR_MODE_OPTIONS,
  VEHICLE_CATEGORY_TARGETING_OPTIONS,
  buildListingsFeedWithAds,
  generateAdSenseHeadSnippet,
  generateAdsTxtSnippet,
  isValidAdSlotId,
  isValidPublisherId,
  isVipAdFreeProtected,
  normalizePublisherId,
  selectDirectSponsorForSlot,
  validateAdSenseSettings,
  validateAdSenseSlot,
  validateDirectSponsorBanner,
} from '../utils/adSenseSlots';
import {
  analyzeAdSenseOptimization,
  computeRecommendedAdSenseSettings,
} from '../utils/adSenseIntelligence';
import {
  AdSenseScriptLoadStatus,
  ensureAdSenseScriptLoaded,
  getAdSenseScriptStatus,
} from '../utils/adSenseLoader';

interface AdSenseSlotManagerProps {
  settings: AdSenseSettings;
  catalogCount?: number;
  onSaveSettings: (next: AdSenseSettings) => Promise<{ ok: boolean; error?: string; syncedToSupabase?: boolean }>;
  onOpenListingsPreview: () => void;
  onNotify: (message: string, type?: 'success' | 'error' | 'info' | 'warning') => void;
}

const PLACEMENT_LABEL_MAP: Record<AdSensePlacement, string> = {
  listings_in_feed: 'Entre listagens (In-Feed)',
  listings_top: 'Topo das listagens',
  home_between_sections: 'Home (pós-destaques)',
  listing_detail: 'Página do anúncio (não-VIP)',
};

const FORMAT_LABEL_MAP: Record<AdSenseFormat, string> = {
  auto: 'Responsivo (auto)',
  fluid: 'In-Feed (fluid)',
  horizontal: 'Horizontal',
  rectangle: 'Retângulo',
};

const SPONSOR_PLACEMENT_LABEL_MAP: Record<DirectSponsorPlacement, string> = {
  all: 'Todos os slots ativos',
  listings_in_feed: 'Entre listagens (In-Feed)',
  listings_top: 'Topo das listagens',
  home_between_sections: 'Home (pós-destaques)',
  listing_detail: 'Página do anúncio (não-VIP)',
};

const SPONSOR_CATEGORY_LABEL_MAP = new Map<DirectSponsorCategory, string>(
  DIRECT_SPONSOR_CATEGORY_OPTIONS.map((opt) => [opt.id, opt.label])
);

const VEHICLE_CATEGORY_LABEL_MAP = new Map<CategoriaVeiculo, string>(
  VEHICLE_CATEGORY_TARGETING_OPTIONS.map((opt) => [opt.id, opt.label])
);

function toggleCategorySelection(
  current: CategoriaVeiculo[] | undefined,
  category: CategoriaVeiculo
): CategoriaVeiculo[] {
  const list = Array.isArray(current) ? current : [];
  return list.includes(category)
    ? list.filter((c) => c !== category)
    : [...list, category];
}

function formatCompactPriceBrl(value: number): string {
  if (value >= 1_000_000) return `R$ ${(value / 1_000_000).toFixed(1).replace('.0', '')}M`;
  if (value >= 1_000) return `R$ ${Math.round(value / 1_000)}k`;
  return `R$ ${value.toLocaleString('pt-BR')}`;
}

function formatTargetingSummary(
  categoriasAlvo?: CategoriaVeiculo[],
  precoMin?: number,
  precoMax?: number
): string | null {
  const parts: string[] = [];
  if (Array.isArray(categoriasAlvo) && categoriasAlvo.length > 0) {
    parts.push(
      categoriasAlvo.map((c) => VEHICLE_CATEGORY_LABEL_MAP.get(c) || c).join(', ')
    );
  }
  if (precoMin && precoMax) {
    parts.push(`${formatCompactPriceBrl(precoMin)}–${formatCompactPriceBrl(precoMax)}`);
  } else if (precoMin) {
    parts.push(`≥ ${formatCompactPriceBrl(precoMin)}`);
  } else if (precoMax) {
    parts.push(`≤ ${formatCompactPriceBrl(precoMax)}`);
  }
  return parts.length > 0 ? parts.join(' · ') : null;
}

const SPONSOR_THEME_OPTIONS: ReadonlyArray<{
  id: DirectSponsorBanner['temaCor'];
  label: string;
  previewClass: string;
  ctaClass: string;
}> = [
  {
    id: 'azul',
    label: 'Azul Portal',
    previewClass: 'bg-gradient-to-r from-[#0a1c42] via-[#0e2a62] to-[#123d8a] text-white border-blue-400/35',
    ctaClass: 'bg-white text-[#0e2a62]',
  },
  {
    id: 'verde',
    label: 'Verde Financiamento',
    previewClass: 'bg-gradient-to-r from-[#062d20] via-[#0b4733] to-[#116448] text-white border-emerald-400/35',
    ctaClass: 'bg-white text-[#0b4733]',
  },
  {
    id: 'dourado',
    label: 'Dourado Consórcio',
    previewClass: 'bg-gradient-to-r from-[#3a2605] via-[#593a09] to-[#7c510d] text-white border-amber-400/40',
    ctaClass: 'bg-amber-300 text-slate-950',
  },
  {
    id: 'escuro',
    label: 'Grafite Corporativo',
    previewClass: 'bg-gradient-to-r from-slate-950 via-slate-900 to-slate-800 text-white border-slate-600/45',
    ctaClass: 'bg-[#1877f2] text-white',
  },
];

function createEmptySlotDraft(nextOrder: number): AdSenseSlotConfig {
  return {
    id: `slot-${Date.now().toString(36)}`,
    nome: '',
    slotId: '',
    placement: 'listings_in_feed',
    formato: 'auto',
    layoutKey: '',
    fullWidthResponsive: true,
    ativo: true,
    ordem: nextOrder,
    intervaloCards: 4,
    maxPorPagina: 3,
    rotuloPatrocinado: 'Publicidade',
  };
}

function createEmptySponsorDraft(nextPriority: number): DirectSponsorBanner {
  return {
    id: `sponsor-${Date.now().toString(36)}`,
    nomeAnunciante: '',
    categoria: 'financiadora',
    titulo: '',
    subtitulo: '',
    ctaTexto: 'Simular Agora',
    destinoUrl: '',
    imagemUrl: '',
    placement: 'all',
    modoExibicao: 'fallback_only',
    prioridade: nextPriority,
    temaCor: 'azul',
    ativo: true,
    dataInicio: '',
    dataFim: '',
    impressoes: 0,
    cliques: 0,
  };
}

function compressBannerImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Não foi possível ler o arquivo de imagem.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Arquivo de imagem inválido ou corrompido.'));
      img.onload = () => {
        const maxWidth = 960;
        const maxHeight = 420;
        let width = img.naturalWidth || maxWidth;
        let height = img.naturalHeight || maxHeight;
        const ratio = Math.min(1, maxWidth / width, maxHeight / height);
        width = Math.max(1, Math.round(width * ratio));
        height = Math.max(1, Math.round(height * ratio));

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Navegador sem suporte a processamento de imagem.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);

        let dataUrl = canvas.toDataURL('image/webp', 0.82);
        if (!dataUrl.startsWith('data:image/webp')) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        }
        if (dataUrl.length > 440_000) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.65);
        }
        if (dataUrl.length > 460_000) {
          reject(new Error('Imagem ainda muito pesada após compressão. Escolha uma arte menor.'));
          return;
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export const AdSenseSlotManager: React.FC<AdSenseSlotManagerProps> = ({
  settings,
  catalogCount = 12,
  onSaveSettings,
  onOpenListingsPreview,
  onNotify,
}) => {
  const [draft, setDraft] = useState<AdSenseSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<'script' | 'adstxt' | null>(null);
  const [scriptStatus, setScriptStatus] = useState<AdSenseScriptLoadStatus>(() =>
    getAdSenseScriptStatus(settings.publisherId)
  );
  const [testingScript, setTestingScript] = useState(false);
  const [dailyPageviews, setDailyPageviews] = useState<number>(1500);

  // Slot editor state
  const [editingSlotId, setEditingSlotId] = useState<string | null>(null);
  const [slotDraft, setSlotDraft] = useState<AdSenseSlotConfig | null>(null);
  const [slotFormError, setSlotFormError] = useState<string | null>(null);

  // Direct Sponsor editor state
  const sponsorImageInputRef = useRef<HTMLInputElement | null>(null);
  const [editingSponsorId, setEditingSponsorId] = useState<string | null>(null);
  const [sponsorDraft, setSponsorDraft] = useState<DirectSponsorBanner | null>(null);
  const [sponsorFormError, setSponsorFormError] = useState<string | null>(null);
  const [uploadingSponsorImage, setUploadingSponsorImage] = useState(false);
  const [showPreviewInspector, setShowPreviewInspector] = useState(false);

  useEffect(() => {
    setDraft(settings);
    setScriptStatus(getAdSenseScriptStatus(settings.publisherId));
  }, [settings]);

  const normalizedPub = useMemo(
    () => normalizePublisherId(draft.publisherId),
    [draft.publisherId]
  );
  const pubValid = isValidPublisherId(normalizedPub);
  const headSnippet = useMemo(() => generateAdSenseHeadSnippet(normalizedPub), [normalizedPub]);
  const adsTxtLine = useMemo(() => generateAdsTxtSnippet(normalizedPub), [normalizedPub]);

  const activeSlotsCount = useMemo(
    () => draft.slots.filter((s) => s.ativo).length,
    [draft.slots]
  );

  const directSponsors = useMemo(
    () => (Array.isArray(draft.directSponsors) ? draft.directSponsors : []),
    [draft.directSponsors]
  );

  const activeDirectSponsorsCount = useMemo(
    () => directSponsors.filter((s) => s.ativo).length,
    [directSponsors]
  );

  const hasUnsavedChanges = useMemo(
    () => JSON.stringify(draft) !== JSON.stringify(settings),
    [draft, settings]
  );

  const [simCategory, setSimCategory] = useState<CategoriaVeiculo | 'todos'>('todos');
  const [simPrice, setSimPrice] = useState<string>('');
  const [simVipMode, setSimVipMode] = useState<boolean>(false);

  const simTargetingContext = useMemo<AdTargetingContext>(() => {
    const parsed = Number(simPrice);
    return {
      categoria: simCategory,
      precoReferencia: Number.isFinite(parsed) && parsed > 0 ? parsed : undefined,
      isVipAdFree: simVipMode,
    };
  }, [simCategory, simPrice, simVipMode]);

  // Simulate distribution over a 12-item listings page using the real interleaver + targeting context
  const simulatedFeed = useMemo(() => {
    const sampleItems = Array.from({ length: 12 }, (_, idx) => ({ id: `sample-${idx + 1}` }));
    return buildListingsFeedWithAds(
      sampleItems,
      {
        ...draft,
        publisherId: normalizedPub,
      },
      simTargetingContext
    );
  }, [draft, normalizedPub, simTargetingContext]);

  const optimizationReport = useMemo(
    () =>
      analyzeAdSenseOptimization(
        { ...draft, publisherId: normalizedPub },
        catalogCount,
        dailyPageviews
      ),
    [draft, normalizedPub, catalogCount, dailyPageviews]
  );

  const handleApplyAutoOptimize = () => {
    const optimized = computeRecommendedAdSenseSettings(
      { ...draft, publisherId: normalizedPub },
      catalogCount
    );
    setDraft(optimized);
    void handlePersistAll(optimized);
    onNotify(
      `Cadência otimizada para estoque de ${catalogCount} veículos (1 banner a cada ${optimizationReport.recommendedInterval} cards, máx. ${optimizationReport.recommendedMaxPerPage}/página).`,
      'success'
    );
  };

  const handleCopyText = async (text: string, key: 'script' | 'adstxt', label: string) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      }
      setCopiedKey(key);
      onNotify(`${label} copiado para a área de transferência.`, 'success');
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 2000);
    } catch {
      onNotify(`Não foi possível copiar automaticamente. Selecione o texto manualmente.`, 'warning');
    }
  };

  const handleTestAsyncScript = async () => {
    if (!pubValid) {
      onNotify('Informe um Publisher ID válido (ex.: ca-pub-1234567890123456) antes de testar o script.', 'warning');
      return;
    }
    setTestingScript(true);
    setScriptStatus('loading');
    const result = await ensureAdSenseScriptLoaded(normalizedPub);
    setScriptStatus(result);
    setTestingScript(false);

    if (result === 'loaded') {
      onNotify('Script assíncrono adsbygoogle.js carregado corretamente no <head>.', 'success');
    } else if (result === 'error') {
      onNotify(
        'O script foi inserido no <head>, mas foi bloqueado pelo navegador/rede (ex.: AdBlock ou ambiente offline).',
        'warning'
      );
    }
  };

  const handlePersistAll = async (overrideSettings?: AdSenseSettings) => {
    const target = overrideSettings ?? { ...draft, publisherId: normalizedPub };
    const validated = validateAdSenseSettings(target);
    if (!validated.ok) {
      setFormError(validated.error);
      onNotify(validated.error, 'error');
      return;
    }

    setFormError(null);
    setSaving(true);
    const res = await onSaveSettings(validated.value);
    setSaving(false);

    if (!res.ok) {
      setFormError(res.error || 'Falha ao salvar configuração do Google AdSense.');
      return;
    }

    if (validated.value.habilitado && isValidPublisherId(validated.value.publisherId)) {
      const loadState = await ensureAdSenseScriptLoaded(validated.value.publisherId);
      setScriptStatus(loadState);
    }
  };

  const handleOpenNewSlot = () => {
    setSlotFormError(null);
    setEditingSlotId('__new__');
    setSlotDraft(createEmptySlotDraft(draft.slots.length + 1));
  };

  const handleEditSlot = (slot: AdSenseSlotConfig) => {
    setSlotFormError(null);
    setEditingSlotId(slot.id);
    setSlotDraft({ ...slot });
  };

  const handleCancelSlotEditor = () => {
    setEditingSlotId(null);
    setSlotDraft(null);
    setSlotFormError(null);
  };

  const handleCommitSlot = (e: React.FormEvent) => {
    e.preventDefault();
    if (!slotDraft) return;

    const validated = validateAdSenseSlot(slotDraft, draft.slots.length);
    if (!validated.ok) {
      setSlotFormError(validated.error);
      return;
    }

    const updatedSlot = validated.value;
    const exists = draft.slots.some((s) => s.id === updatedSlot.id);
    const nextSlots = exists
      ? draft.slots.map((s) => (s.id === updatedSlot.id ? updatedSlot : s))
      : [...draft.slots, updatedSlot];

    nextSlots.sort((a, b) => a.ordem - b.ordem);
    const nextSettings: AdSenseSettings = { ...draft, publisherId: normalizedPub, slots: nextSlots };
    setDraft(nextSettings);
    handleCancelSlotEditor();
    void handlePersistAll(nextSettings);
  };

  const handleToggleSlotActive = (slotId: string) => {
    const nextSlots = draft.slots.map((s) =>
      s.id === slotId ? { ...s, ativo: !s.ativo, updated_at: new Date().toISOString() } : s
    );
    const nextSettings: AdSenseSettings = { ...draft, publisherId: normalizedPub, slots: nextSlots };
    setDraft(nextSettings);
    void handlePersistAll(nextSettings);
  };

  const handleDeleteSlot = (slotId: string) => {
    const nextSlots = draft.slots.filter((s) => s.id !== slotId);
    const nextSettings: AdSenseSettings = { ...draft, publisherId: normalizedPub, slots: nextSlots };
    setDraft(nextSettings);
    if (editingSlotId === slotId) {
      handleCancelSlotEditor();
    }
    void handlePersistAll(nextSettings);
  };

  // Direct Sponsor handlers
  const handleOpenNewSponsor = () => {
    setSponsorFormError(null);
    setEditingSponsorId('__new__');
    setSponsorDraft(createEmptySponsorDraft(directSponsors.length + 1));
  };

  const handleEditSponsor = (sponsor: DirectSponsorBanner) => {
    setSponsorFormError(null);
    setEditingSponsorId(sponsor.id);
    setSponsorDraft({
      ...sponsor,
      subtitulo: sponsor.subtitulo || '',
      imagemUrl: sponsor.imagemUrl || '',
      dataInicio: sponsor.dataInicio || '',
      dataFim: sponsor.dataFim || '',
    });
  };

  const handleCancelSponsorEditor = () => {
    setEditingSponsorId(null);
    setSponsorDraft(null);
    setSponsorFormError(null);
  };

  const handleSponsorImageFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !sponsorDraft) return;
    if (!/^image\/(jpeg|jpg|png|webp|gif)$/i.test(file.type)) {
      setSponsorFormError('Envie uma imagem no formato JPG, PNG ou WebP.');
      return;
    }
    setSponsorFormError(null);
    setUploadingSponsorImage(true);
    try {
      const compressed = await compressBannerImageFile(file);
      setSponsorDraft((prev) => (prev ? { ...prev, imagemUrl: compressed } : prev));
      onNotify('Arte do banner otimizada e anexada com sucesso.', 'success');
    } catch (err: any) {
      setSponsorFormError(err?.message || 'Não foi possível processar a imagem.');
    } finally {
      setUploadingSponsorImage(false);
    }
  };

  const handleCommitSponsor = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sponsorDraft) return;

    const validated = validateDirectSponsorBanner(sponsorDraft, directSponsors.length);
    if (!validated.ok) {
      setSponsorFormError(validated.error);
      return;
    }

    const updated = validated.value;
    const exists = directSponsors.some((s) => s.id === updated.id);
    const nextSponsors = exists
      ? directSponsors.map((s) => (s.id === updated.id ? updated : s))
      : [...directSponsors, updated];

    nextSponsors.sort((a, b) => a.prioridade - b.prioridade);
    const nextSettings: AdSenseSettings = {
      ...draft,
      publisherId: normalizedPub,
      directSponsors: nextSponsors,
    };
    setDraft(nextSettings);
    handleCancelSponsorEditor();
    void handlePersistAll(nextSettings);
  };

  const handleToggleSponsorActive = (sponsorId: string) => {
    const nextSponsors = directSponsors.map((s) =>
      s.id === sponsorId ? { ...s, ativo: !s.ativo, updated_at: new Date().toISOString() } : s
    );
    const nextSettings: AdSenseSettings = {
      ...draft,
      publisherId: normalizedPub,
      directSponsors: nextSponsors,
    };
    setDraft(nextSettings);
    void handlePersistAll(nextSettings);
  };

  const handleDeleteSponsor = (sponsorId: string) => {
    const nextSponsors = directSponsors.filter((s) => s.id !== sponsorId);
    const nextSettings: AdSenseSettings = {
      ...draft,
      publisherId: normalizedPub,
      directSponsors: nextSponsors,
    };
    setDraft(nextSettings);
    if (editingSponsorId === sponsorId) {
      handleCancelSponsorEditor();
    }
    void handlePersistAll(nextSettings);
  };

  const scriptStatusText =
    scriptStatus === 'loaded'
      ? 'Carregado no <head>'
      : scriptStatus === 'loading'
        ? 'Carregando assíncrono...'
        : scriptStatus === 'error'
          ? 'Bloqueado no navegador'
          : 'Aguardando ativação';

  const scriptStatusClass =
    scriptStatus === 'loaded'
      ? 'text-emerald-700 dark:text-[#4ade80]'
      : scriptStatus === 'error'
        ? 'text-amber-700 dark:text-amber-300'
        : 'text-slate-600 dark:text-slate-300';

  const inputCls =
    'w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#1877f2]';

  return (
    <section
      data-testid="adsense-slot-manager"
      aria-label="Gerenciador de Slots Google AdSense"
      className="space-y-6"
    >
      {/* Top Configuration Panel */}
      <div className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 rounded-3xl p-6 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-blue-500/20">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>Monetização Display</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {activeSlotsCount} de {draft.slots.length} slots ativos
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {activeDirectSponsorsCount} patrocinador(es) direto(s)
              </span>
              <span aria-hidden="true">·</span>
              <span className={`font-semibold ${scriptStatusClass}`}>{scriptStatusText}</span>
            </div>
            <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white">
              Gerenciador de Slots Google AdSense
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 max-w-2xl">
              Configure seu Publisher ID, gerencie os blocos in-feed inseridos automaticamente entre
              os anúncios de caminhões e valide o script assíncrono oficial do Google AdSense.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowPreviewInspector(true)}
              className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shadow"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span>Preview Slot Leaderboard (1920x300)</span>
            </button>
            <button
              type="button"
              data-testid="adsense-open-listings-btn"
              onClick={onOpenListingsPreview}
              className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#060f24] dark:hover:bg-white/10 border border-slate-300 dark:border-blue-500/30 text-slate-800 dark:text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Eye className="w-3.5 h-3.5 text-[#1877f2] dark:text-[#38bdf8]" />
              <span>Ver nas Listagens</span>
            </button>
            <button
              type="button"
              data-testid="adsense-save-config-btn"
              disabled={saving}
              onClick={() => void handlePersistAll()}
              className="px-4 py-2.5 rounded-xl bg-[#1877f2] hover:bg-[#0f5fc8] disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5" />
              <span>
                {saving
                  ? 'Salvando...'
                  : hasUnsavedChanges
                    ? 'Salvar Alterações'
                    : 'Salvar Configuração'}
              </span>
            </button>
          </div>
        </div>

        {showPreviewInspector && (
          <div className="pt-4 border-t border-slate-200 dark:border-blue-500/25">
            <SlotPreviewInspector onClose={() => setShowPreviewInspector(false)} />
          </div>
        )}

        {formError && (
          <div
            role="alert"
            className="rounded-xl border border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs font-semibold text-red-700 dark:text-red-300"
          >
            {formError}
          </div>
        )}

        {/* Global AdSense Fields */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5 sm:col-span-2">
                <label
                  htmlFor="adsense-publisher-id"
                  className="block text-xs font-bold text-slate-700 dark:text-slate-200"
                >
                  Publisher ID do Google AdSense (data-ad-client)
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    id="adsense-publisher-id"
                    data-testid="adsense-publisher-input"
                    type="text"
                    placeholder="ca-pub-1234567890123456"
                    value={draft.publisherId}
                    onChange={(e) => {
                      setDraft((prev) => ({ ...prev, publisherId: e.target.value }));
                      if (formError) setFormError(null);
                    }}
                    className={`${inputCls} font-mono tabular-nums`}
                  />
                  <button
                    type="button"
                    data-testid="adsense-test-script-btn"
                    disabled={testingScript || !pubValid}
                    onClick={() => void handleTestAsyncScript()}
                    className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#060f24] dark:hover:bg-white/10 disabled:opacity-50 border border-slate-300 dark:border-blue-500/30 text-slate-800 dark:text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${testingScript ? 'animate-spin' : ''}`} />
                    <span>Carregar Script</span>
                  </button>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {draft.publisherId.trim()
                    ? pubValid
                      ? `Formato válido (${normalizedPub}). O script assíncrono será injetado uma única vez no <head>.`
                      : 'Informe 10 a 20 dígitos no padrão ca-pub-XXXXXXXXXXXXXXXX.'
                    : 'Encontre em Google AdSense > Conta > Informações da conta.'}
                </p>
              </div>
            </div>

            {/* Behavior Switches */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-blue-500/20 bg-slate-50/70 dark:bg-[#060f24] cursor-pointer">
                <input
                  type="checkbox"
                  data-testid="adsense-master-toggle"
                  checked={draft.habilitado}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, habilitado: e.target.checked }))
                  }
                  className="mt-0.5 rounded w-4 h-4 text-[#1877f2]"
                />
                <span className="space-y-0.5">
                  <span className="block text-xs font-bold text-slate-900 dark:text-white">
                    Ativar banners AdSense no site
                  </span>
                  <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                    Habilita os slots ativos entre as listagens e na Home.
                  </span>
                </span>
              </label>

              <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-blue-500/20 bg-slate-50/70 dark:bg-[#060f24] cursor-pointer">
                <input
                  type="checkbox"
                  data-testid="adsense-preview-toggle"
                  checked={draft.modoPreviewAdmin}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, modoPreviewAdmin: e.target.checked }))
                  }
                  className="mt-0.5 rounded w-4 h-4 text-[#1877f2]"
                />
                <span className="space-y-0.5">
                  <span className="block text-xs font-bold text-slate-900 dark:text-white">
                    Modo Prévia / Teste (data-adtest)
                  </span>
                  <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                    Exibe marcação visual dos espaços sem gerar cliques inválidos.
                  </span>
                </span>
              </label>

              <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-blue-500/20 bg-slate-50/70 dark:bg-[#060f24] cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.autoAds}
                  onChange={(e) => setDraft((prev) => ({ ...prev, autoAds: e.target.checked }))}
                  className="mt-0.5 rounded w-4 h-4 text-[#1877f2]"
                />
                <span className="space-y-0.5">
                  <span className="block text-xs font-bold text-slate-900 dark:text-white">
                    Anúncios Automáticos (Auto Ads)
                  </span>
                  <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                    Carrega o script global assim que o visitante abre qualquer rota.
                  </span>
                </span>
              </label>

              <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-blue-500/20 bg-slate-50/70 dark:bg-[#060f24] cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.respeitarCookies}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, respeitarCookies: e.target.checked }))
                  }
                  className="mt-0.5 rounded w-4 h-4 text-[#1877f2]"
                />
                <span className="space-y-0.5">
                  <span className="block text-xs font-bold text-slate-900 dark:text-white">
                    Respeitar consentimento LGPD
                  </span>
                  <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                    Só dispara o script após aceite do aviso de cookies no rodapé.
                  </span>
                </span>
              </label>

              <label className="sm:col-span-2 flex items-start gap-2.5 p-3 rounded-xl border border-amber-300/60 dark:border-amber-500/35 bg-amber-50/60 dark:bg-amber-950/20 cursor-pointer">
                <input
                  type="checkbox"
                  data-testid="adsense-vip-block-toggle"
                  checked={draft.bloquearAnunciosEmDestaqueVip !== false}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      bloquearAnunciosEmDestaqueVip: e.target.checked,
                    }))
                  }
                  className="mt-0.5 rounded w-4 h-4 text-amber-600"
                />
                <span className="space-y-0.5">
                  <span className="block text-xs font-bold text-slate-900 dark:text-white">
                    Bloquear banners em anúncios Destaque VIP (sem concorrência)
                  </span>
                  <span className="block text-[11px] text-slate-600 dark:text-slate-300">
                    Suprime automaticamente Google AdSense e patrocinadores na página de clientes com Destaque VIP ou Plano Revenda Pro.
                  </span>
                </span>
              </label>
            </div>
          </div>

          {/* Async Script & ads.txt Reference Column */}
          <div className="lg:col-span-5 space-y-4 lg:border-l lg:border-slate-200 dark:lg:border-blue-500/20 lg:pl-6">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5">
                  <Code2 className="w-3.5 h-3.5 text-[#1877f2] dark:text-[#38bdf8]" />
                  Script Assíncrono Injetado Automaticamente
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyText(headSnippet, 'script', 'Script AdSense')}
                  className="text-[11px] font-bold text-[#1877f2] dark:text-[#38bdf8] hover:underline inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  {copiedKey === 'script' ? (
                    <Check className="w-3 h-3" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                  <span>{copiedKey === 'script' ? 'Copiado' : 'Copiar tag'}</span>
                </button>
              </div>
              <pre className="p-3 rounded-xl bg-slate-900 text-slate-100 text-[11px] font-mono overflow-x-auto leading-relaxed">
                {headSnippet}
              </pre>
            </div>

            <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-blue-500/20">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  Arquivo /ads.txt Automático
                </span>
                <div className="flex items-center gap-3">
                  {adsTxtLine && (
                    <button
                      type="button"
                      onClick={() => void handleCopyText(adsTxtLine, 'adstxt', 'Linha ads.txt')}
                      className="text-[11px] font-bold text-[#1877f2] dark:text-[#38bdf8] hover:underline inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      {copiedKey === 'adstxt' ? (
                        <Check className="w-3 h-3" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      <span>{copiedKey === 'adstxt' ? 'Copiado' : 'Copiar'}</span>
                    </button>
                  )}
                  <a
                    href="/ads.txt"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[11px] font-bold text-slate-600 dark:text-slate-300 hover:underline inline-flex items-center gap-1 whitespace-nowrap"
                  >
                    <span>Abrir /ads.txt</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/25 text-[11px] font-mono text-slate-700 dark:text-slate-200 break-all">
                {adsTxtLine || 'Informe um Publisher ID válido para publicar automaticamente em /ads.txt.'}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Smart Monetization Intelligence & 1-Click Auto-Optimizer */}
      <div
        data-testid="adsense-smart-optimizer"
        className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 rounded-3xl p-6 space-y-5"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-blue-500/20">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-bold text-[#1877f2] dark:text-[#38bdf8]">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Inteligência de Monetização &amp; Viewability</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums text-slate-700 dark:text-slate-200">
                Índice {optimizationReport.score}/100 ({optimizationReport.statusLabel})
              </span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Análise automática baseada nos <strong className="text-slate-900 dark:text-white">{catalogCount}</strong> veículos do portal.
              Os banners utilizam carregamento lazy por viewport (<span className="font-mono">IntersectionObserver</span>) para elevar o RPM.
            </p>
          </div>
          <button
            type="button"
            data-testid="adsense-auto-optimize-btn"
            disabled={saving}
            onClick={handleApplyAutoOptimize}
            className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap self-start lg:self-auto"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Auto-Otimizar Cadência ({optimizationReport.recommendedInterval} cards)</span>
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 space-y-2">
            {optimizationReport.diagnostics.map((item) => (
              <div
                key={item.id}
                className={`rounded-xl px-3.5 py-2.5 border text-xs ${
                  item.level === 'ok'
                    ? 'bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-200 dark:border-emerald-500/30 text-emerald-900 dark:text-emerald-200'
                    : item.level === 'warning'
                      ? 'bg-amber-50/70 dark:bg-amber-950/25 border-amber-200 dark:border-amber-500/30 text-amber-900 dark:text-amber-200'
                      : 'bg-slate-50 dark:bg-[#060f24] border-slate-200 dark:border-blue-500/25 text-slate-800 dark:text-slate-200'
                }`}
              >
                <div className="font-bold">{item.title}</div>
                <div className="text-[11px] opacity-85 mt-0.5">{item.detail}</div>
              </div>
            ))}
          </div>

          <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-blue-500/20 bg-slate-50/80 dark:bg-[#060f24] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-bold text-slate-800 dark:text-slate-200">
                Simulador de Receita Mensal (Nicho Pesados)
              </span>
              <span className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                Densidade: {optimizationReport.adDensityPercent}%
              </span>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300">
                <label htmlFor="adsense-daily-pv">Visualizações de página / dia</label>
                <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                  {dailyPageviews.toLocaleString('pt-BR')} / dia
                </span>
              </div>
              <input
                id="adsense-daily-pv"
                type="range"
                min={300}
                max={20000}
                step={100}
                value={dailyPageviews}
                onChange={(e) => setDailyPageviews(Number(e.target.value))}
                className="w-full accent-[#1877f2] cursor-pointer"
              />
            </div>
            <div className="grid grid-cols-2 gap-3 pt-1">
              <div className="rounded-xl bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/20 p-3">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Estimativa conservadora</div>
                <div className="text-base font-black text-slate-900 dark:text-white font-mono tabular-nums mt-0.5">
                  R$ {optimizationReport.estimatedMonthlyRevenueBrl.conservative.toLocaleString('pt-BR')}
                </div>
              </div>
              <div className="rounded-xl bg-white dark:bg-[#0b162f] border border-emerald-200 dark:border-emerald-500/30 p-3">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Potencial otimizado</div>
                <div className="text-base font-black text-emerald-700 dark:text-[#4ade80] font-mono tabular-nums mt-0.5">
                  R$ {optimizationReport.estimatedMonthlyRevenueBrl.target.toLocaleString('pt-BR')}
                </div>
              </div>
            </div>
            <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-relaxed">
              Estimativa referencial (RPM médio R$ 9–19 no segmento de caminhões no Brasil). Os valores reais dependem de CPC, sazonalidade e aprovação da conta Google AdSense.
            </p>
          </div>
        </div>
      </div>

      {/* Slots CRUD Table */}
      <div className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 rounded-3xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-black text-slate-900 dark:text-white">
              Slots Publicitários Configurados
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Defina os blocos do Google AdSense, formatos e a frequência de inserção entre os cards de caminhões.
            </p>
          </div>
          <button
            type="button"
            data-testid="adsense-add-slot-btn"
            onClick={handleOpenNewSlot}
            className="px-4 py-2 rounded-xl bg-[#1877f2] hover:bg-[#0f5fc8] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            <span>Novo Slot</span>
          </button>
        </div>

        {/* Inline Slot Editor Form */}
        {slotDraft && (
          <form
            data-testid="adsense-slot-editor-form"
            onSubmit={handleCommitSlot}
            className="p-5 rounded-2xl border border-blue-200 dark:border-blue-400/35 bg-slate-50 dark:bg-[#060f24] space-y-4"
          >
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-blue-500/20">
              <h4 className="text-sm font-black text-slate-900 dark:text-white">
                {editingSlotId === '__new__' ? 'Cadastrar Novo Slot AdSense' : `Editar Slot: ${slotDraft.nome}`}
              </h4>
              <button
                type="button"
                aria-label="Fechar editor de slot"
                onClick={handleCancelSlotEditor}
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {slotFormError && (
              <div
                role="alert"
                className="rounded-xl border border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs font-semibold text-red-700 dark:text-red-300"
              >
                {slotFormError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="space-y-1">
                <label htmlFor="slot-name" className="block text-[11px] font-bold text-slate-700 dark:text-slate-200">
                  Nome do Slot
                </label>
                <input
                  id="slot-name"
                  data-testid="adsense-slot-name-input"
                  type="text"
                  required
                  placeholder="Ex.: In-Feed Caminhões Pesados"
                  value={slotDraft.nome}
                  onChange={(e) => setSlotDraft({ ...slotDraft, nome: e.target.value })}
                  className={inputCls}
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="slot-id" className="block text-[11px] font-bold text-slate-700 dark:text-slate-200">
                  ID do Bloco (data-ad-slot)
                </label>
                <input
                  id="slot-id"
                  data-testid="adsense-slot-id-input"
                  type="text"
                  placeholder="Ex.: 8429104512"
                  value={slotDraft.slotId}
                  onChange={(e) => setSlotDraft({ ...slotDraft, slotId: e.target.value })}
                  className={`${inputCls} font-mono tabular-nums`}
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="slot-placement" className="block text-[11px] font-bold text-slate-700 dark:text-slate-200">
                  Posicionamento
                </label>
                <select
                  id="slot-placement"
                  data-testid="adsense-slot-placement-select"
                  value={slotDraft.placement}
                  onChange={(e) =>
                    setSlotDraft({ ...slotDraft, placement: e.target.value as AdSensePlacement })
                  }
                  className={`${inputCls} cursor-pointer`}
                >
                  {ADSENSE_PLACEMENT_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label htmlFor="slot-format" className="block text-[11px] font-bold text-slate-700 dark:text-slate-200">
                  Formato (data-ad-format)
                </label>
                <select
                  id="slot-format"
                  data-testid="adsense-slot-format-select"
                  value={slotDraft.formato}
                  onChange={(e) =>
                    setSlotDraft({ ...slotDraft, formato: e.target.value as AdSenseFormat })
                  }
                  className={`${inputCls} cursor-pointer`}
                >
                  {ADSENSE_FORMAT_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              {slotDraft.placement === 'listings_in_feed' && (
                <div className="space-y-1">
                  <label htmlFor="slot-interval" className="block text-[11px] font-bold text-slate-700 dark:text-slate-200">
                    Inserir a cada N caminhões
                  </label>
                  <input
                    id="slot-interval"
                    data-testid="adsense-slot-interval-input"
                    type="number"
                    min={2}
                    max={24}
                    value={slotDraft.intervaloCards}
                    onChange={(e) =>
                      setSlotDraft({ ...slotDraft, intervaloCards: Number(e.target.value) || 4 })
                    }
                    className={`${inputCls} font-mono tabular-nums`}
                  />
                </div>
              )}

              <div className="space-y-1">
                <label htmlFor="slot-max" className="block text-[11px] font-bold text-slate-700 dark:text-slate-200">
                  Máximo de repetições por página
                </label>
                <input
                  id="slot-max"
                  type="number"
                  min={1}
                  max={6}
                  value={slotDraft.maxPorPagina}
                  onChange={(e) =>
                    setSlotDraft({ ...slotDraft, maxPorPagina: Number(e.target.value) || 1 })
                  }
                  className={`${inputCls} font-mono tabular-nums`}
                />
              </div>

              {slotDraft.formato === 'fluid' && (
                <div className="space-y-1">
                  <label htmlFor="slot-layout-key" className="block text-[11px] font-bold text-slate-700 dark:text-slate-200">
                    Layout Key (data-ad-layout-key)
                  </label>
                  <input
                    id="slot-layout-key"
                    type="text"
                    placeholder="-fb+5w+4e-db+86"
                    value={slotDraft.layoutKey || ''}
                    onChange={(e) => setSlotDraft({ ...slotDraft, layoutKey: e.target.value })}
                    className={`${inputCls} font-mono`}
                  />
                </div>
              )}

              <div className="space-y-1">
                <label htmlFor="slot-label" className="block text-[11px] font-bold text-slate-700 dark:text-slate-200">
                  Rótulo de Transparência
                </label>
                <input
                  id="slot-label"
                  type="text"
                  maxLength={32}
                  placeholder="Publicidade"
                  value={slotDraft.rotuloPatrocinado}
                  onChange={(e) =>
                    setSlotDraft({ ...slotDraft, rotuloPatrocinado: e.target.value })
                  }
                  className={inputCls}
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="slot-order" className="block text-[11px] font-bold text-slate-700 dark:text-slate-200">
                  Ordem de Prioridade
                </label>
                <input
                  id="slot-order"
                  type="number"
                  min={1}
                  max={99}
                  value={slotDraft.ordem}
                  onChange={(e) =>
                    setSlotDraft({ ...slotDraft, ordem: Number(e.target.value) || 1 })
                  }
                  className={`${inputCls} font-mono tabular-nums`}
                />
              </div>

              {/* Optional Category & Price Targeting for Slot */}
              <div className="sm:col-span-2 lg:col-span-3 pt-2 border-t border-slate-200 dark:border-blue-500/20 space-y-3">
                <div className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                  Segmentação Inteligente do Slot (opcional — vazio exibe em todas as categorias/faixas)
                </div>
                <div className="flex flex-wrap gap-2">
                  {VEHICLE_CATEGORY_TARGETING_OPTIONS.map((cat) => {
                    const selected = (slotDraft.categoriasAlvo || []).includes(cat.id);
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() =>
                          setSlotDraft({
                            ...slotDraft,
                            categoriasAlvo: toggleCategorySelection(slotDraft.categoriasAlvo, cat.id),
                          })
                        }
                        className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer transition-colors ${
                          selected
                            ? 'bg-[#1877f2] border-[#1877f2] text-white'
                            : 'bg-white dark:bg-[#0b162f] border-slate-200 dark:border-blue-500/25 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {cat.label}
                      </button>
                    );
                  })}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-md">
                  <div className="space-y-1">
                    <label htmlFor="slot-min-price" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      Preço Mínimo (R$)
                    </label>
                    <input
                      id="slot-min-price"
                      type="number"
                      min={0}
                      step={10000}
                      placeholder="Ex.: 250000"
                      value={slotDraft.precoMin ?? ''}
                      onChange={(e) =>
                        setSlotDraft({
                          ...slotDraft,
                          precoMin: e.target.value ? Number(e.target.value) : undefined,
                        })
                      }
                      className={`${inputCls} font-mono tabular-nums`}
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="slot-max-price" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      Preço Máximo (R$)
                    </label>
                    <input
                      id="slot-max-price"
                      type="number"
                      min={0}
                      step={10000}
                      placeholder="Ex.: 800000"
                      value={slotDraft.precoMax ?? ''}
                      onChange={(e) =>
                        setSlotDraft({
                          ...slotDraft,
                          precoMax: e.target.value ? Number(e.target.value) : undefined,
                        })
                      }
                      className={`${inputCls} font-mono tabular-nums`}
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
              <div className="flex flex-wrap items-center gap-5">
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={slotDraft.ativo}
                    onChange={(e) => setSlotDraft({ ...slotDraft, ativo: e.target.checked })}
                    className="rounded w-4 h-4 text-[#1877f2]"
                  />
                  <span>Slot ativo</span>
                </label>
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={slotDraft.fullWidthResponsive}
                    onChange={(e) =>
                      setSlotDraft({ ...slotDraft, fullWidthResponsive: e.target.checked })
                    }
                    className="rounded w-4 h-4 text-[#1877f2]"
                  />
                  <span>Responsivo largura total</span>
                </label>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCancelSlotEditor}
                  className="px-4 py-2 rounded-xl bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  data-testid="adsense-slot-submit-btn"
                  className="px-4 py-2 rounded-xl bg-[#1877f2] hover:bg-[#0f5fc8] text-white text-xs font-extrabold cursor-pointer"
                >
                  Salvar Slot
                </button>
              </div>
            </div>
          </form>
        )}

        {/* Slots Table */}
        {draft.slots.length === 0 ? (
          <div className="py-10 text-center space-y-3 border border-dashed border-slate-200 dark:border-blue-500/25 rounded-2xl">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Nenhum slot publicitário cadastrado. Crie o primeiro slot para exibir banners entre as listagens de caminhões.
            </p>
            <button
              type="button"
              onClick={handleOpenNewSlot}
              className="px-4 py-2 rounded-xl bg-[#1877f2] hover:bg-[#0f5fc8] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Criar Primeiro Slot</span>
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-blue-500/20 text-[11px] font-bold text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pr-4">Slot</th>
                  <th className="py-2.5 px-3">Posicionamento</th>
                  <th className="py-2.5 px-3">ID AdSense</th>
                  <th className="py-2.5 px-3">Formato</th>
                  <th className="py-2.5 px-3">Frequência</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 pl-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-blue-500/15 text-xs">
                {draft.slots.map((slot) => {
                  const hasSlotId = isValidAdSlotId(slot.slotId);
                  return (
                    <tr
                      key={slot.id}
                      data-testid={`adsense-slot-row-${slot.id}`}
                      className="hover:bg-slate-50/80 dark:hover:bg-[#060f24]/60 transition-colors"
                    >
                      <td className="py-3 pr-4">
                        <div className="font-bold text-slate-900 dark:text-white">{slot.nome}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                          ordem #{slot.ordem} · {slot.rotuloPatrocinado}
                        </div>
                        {(() => {
                          const seg = formatTargetingSummary(
                            slot.categoriasAlvo,
                            slot.precoMin,
                            slot.precoMax
                          );
                          return seg ? (
                            <div className="text-[10px] font-bold text-[#1877f2] dark:text-[#38bdf8] mt-0.5">
                              Segmento: {seg}
                            </div>
                          ) : null;
                        })()}
                      </td>
                      <td className="py-3 px-3 text-slate-700 dark:text-slate-200 whitespace-nowrap">
                        {PLACEMENT_LABEL_MAP[slot.placement]}
                      </td>
                      <td className="py-3 px-3 font-mono tabular-nums whitespace-nowrap">
                        {hasSlotId ? (
                          <span className="text-slate-800 dark:text-slate-200">{slot.slotId}</span>
                        ) : (
                          <span className="text-amber-700 dark:text-amber-300">Não informado</span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-slate-700 dark:text-slate-200 whitespace-nowrap">
                        {FORMAT_LABEL_MAP[slot.formato]}
                      </td>
                      <td className="py-3 px-3 font-mono tabular-nums text-slate-700 dark:text-slate-200 whitespace-nowrap">
                        {slot.placement === 'listings_in_feed'
                          ? `A cada ${slot.intervaloCards} · máx. ${slot.maxPorPagina}`
                          : `Fixo · máx. ${slot.maxPorPagina}`}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <button
                          type="button"
                          data-testid={`adsense-toggle-slot-${slot.id}`}
                          onClick={() => handleToggleSlotActive(slot.id)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer transition-colors ${
                            slot.ativo
                              ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/35 text-emerald-700 dark:text-[#4ade80]'
                              : 'bg-slate-100 dark:bg-[#050c1d] border-slate-200 dark:border-blue-500/20 text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          {slot.ativo ? 'Ativo' : 'Pausado'}
                        </button>
                      </td>
                      <td className="py-3 pl-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            aria-label={`Editar ${slot.nome}`}
                            onClick={() => handleEditSlot(slot)}
                            className="p-2 rounded-lg text-slate-600 hover:text-[#1877f2] hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10 cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Excluir ${slot.nome}`}
                            onClick={() => handleDeleteSlot(slot.id)}
                            className="p-2 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 dark:text-slate-400 dark:hover:text-red-400 dark:hover:bg-red-950/40 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Direct Sponsors (AdSense Fallback & Direct Deals) */}
      <div
        data-testid="adsense-direct-sponsors-section"
        className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 rounded-3xl p-6 space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-bold text-[#1877f2] dark:text-[#38bdf8]">
              <Building2 className="w-3.5 h-3.5" />
              <span>Receita Direta &amp; Proteção Anti-AdBlock</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                {activeDirectSponsorsCount} ativo(s)
              </span>
            </div>
            <h3 className="text-base font-black text-slate-900 dark:text-white">
              Patrocinadores Diretos (Fallback do AdSense)
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 max-w-2xl">
              Cadastre banners próprios de seguradoras, consórcios, financiadoras ou revendas parceiras.
              No modo <strong>Fallback</strong>, eles entram automaticamente nos mesmos slots quando o Google AdSense não preencher ou quando o visitante usar bloqueador de anúncios.
            </p>
          </div>
          <button
            type="button"
            data-testid="adsense-add-sponsor-btn"
            onClick={handleOpenNewSponsor}
            className="px-4 py-2 rounded-xl bg-[#1877f2] hover:bg-[#0f5fc8] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            <span>Novo Patrocinador</span>
          </button>
        </div>

        {/* Inline Direct Sponsor Editor Form */}
        {sponsorDraft && (
          <form
            data-testid="adsense-sponsor-editor-form"
            onSubmit={handleCommitSponsor}
            className="p-5 rounded-2xl border border-blue-200 dark:border-blue-400/35 bg-slate-50 dark:bg-[#060f24] space-y-5"
          >
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-blue-500/20">
              <h4 className="text-sm font-black text-slate-900 dark:text-white">
                {editingSponsorId === '__new__'
                  ? 'Cadastrar Novo Patrocinador Direto'
                  : `Editar Patrocinador: ${sponsorDraft.nomeAnunciante}`}
              </h4>
              <button
                type="button"
                aria-label="Fechar editor de patrocinador"
                onClick={handleCancelSponsorEditor}
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {sponsorFormError && (
              <div
                role="alert"
                className="rounded-xl border border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs font-semibold text-red-700 dark:text-red-300"
              >
                {sponsorFormError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="space-y-1">
                <label htmlFor="sponsor-brand" className="block text-[11px] font-bold text-slate-700 dark:text-slate-200">
                  Anunciante / Parceiro
                </label>
                <input
                  id="sponsor-brand"
                  data-testid="adsense-sponsor-brand-input"
                  type="text"
                  required
                  placeholder="Ex.: Banco Rodoviário / Porto Pesados"
                  value={sponsorDraft.nomeAnunciante}
                  onChange={(e) =>
                    setSponsorDraft({ ...sponsorDraft, nomeAnunciante: e.target.value })
                  }
                  className={inputCls}
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="sponsor-category" className="block text-[11px] font-bold text-slate-700 dark:text-slate-200">
                  Segmento
                </label>
                <select
                  id="sponsor-category"
                  data-testid="adsense-sponsor-category-select"
                  value={sponsorDraft.categoria}
                  onChange={(e) =>
                    setSponsorDraft({
                      ...sponsorDraft,
                      categoria: e.target.value as DirectSponsorCategory,
                    })
                  }
                  className={`${inputCls} cursor-pointer`}
                >
                  {DIRECT_SPONSOR_CATEGORY_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label htmlFor="sponsor-mode" className="block text-[11px] font-bold text-slate-700 dark:text-slate-200">
                  Regra de Exibição
                </label>
                <select
                  id="sponsor-mode"
                  data-testid="adsense-sponsor-mode-select"
                  value={sponsorDraft.modoExibicao}
                  onChange={(e) =>
                    setSponsorDraft({
                      ...sponsorDraft,
                      modoExibicao: e.target.value as DirectSponsorMode,
                    })
                  }
                  className={`${inputCls} cursor-pointer`}
                >
                  {DIRECT_SPONSOR_MODE_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1 sm:col-span-2">
                <label htmlFor="sponsor-title" className="block text-[11px] font-bold text-slate-700 dark:text-slate-200">
                  Título do Banner
                </label>
                <input
                  id="sponsor-title"
                  data-testid="adsense-sponsor-title-input"
                  type="text"
                  required
                  maxLength={110}
                  placeholder="Ex.: Financiamento de Caminhões com 1ª parcela em 90 dias"
                  value={sponsorDraft.titulo}
                  onChange={(e) => setSponsorDraft({ ...sponsorDraft, titulo: e.target.value })}
                  className={inputCls}
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="sponsor-cta" className="block text-[11px] font-bold text-slate-700 dark:text-slate-200">
                  Texto do Botão (CTA)
                </label>
                <input
                  id="sponsor-cta"
                  data-testid="adsense-sponsor-cta-input"
                  type="text"
                  maxLength={32}
                  placeholder="Simular Agora"
                  value={sponsorDraft.ctaTexto}
                  onChange={(e) => setSponsorDraft({ ...sponsorDraft, ctaTexto: e.target.value })}
                  className={inputCls}
                />
              </div>

              <div className="space-y-1 sm:col-span-2 lg:col-span-3">
                <label htmlFor="sponsor-subtitle" className="block text-[11px] font-bold text-slate-700 dark:text-slate-200">
                  Descrição / Oferta (opcional)
                </label>
                <input
                  id="sponsor-subtitle"
                  type="text"
                  maxLength={180}
                  placeholder="Ex.: Taxas especiais para autônomos e frotistas com aprovação rápida pelo WhatsApp."
                  value={sponsorDraft.subtitulo || ''}
                  onChange={(e) => setSponsorDraft({ ...sponsorDraft, subtitulo: e.target.value })}
                  className={inputCls}
                />
              </div>

              <div className="space-y-1 sm:col-span-2">
                <label htmlFor="sponsor-url" className="block text-[11px] font-bold text-slate-700 dark:text-slate-200">
                  Link de Destino (URL HTTPS ou rota interna /...)
                </label>
                <input
                  id="sponsor-url"
                  data-testid="adsense-sponsor-url-input"
                  type="text"
                  required
                  placeholder="https://parceiro.com.br/financiamento ou /financiamento"
                  value={sponsorDraft.destinoUrl}
                  onChange={(e) => setSponsorDraft({ ...sponsorDraft, destinoUrl: e.target.value })}
                  className={inputCls}
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="sponsor-placement" className="block text-[11px] font-bold text-slate-700 dark:text-slate-200">
                  Slots Elegíveis
                </label>
                <select
                  id="sponsor-placement"
                  value={sponsorDraft.placement}
                  onChange={(e) =>
                    setSponsorDraft({
                      ...sponsorDraft,
                      placement: e.target.value as DirectSponsorPlacement,
                    })
                  }
                  className={`${inputCls} cursor-pointer`}
                >
                  <option value="all">Todos os slots ativos</option>
                  {ADSENSE_PLACEMENT_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1 sm:col-span-2">
                <label htmlFor="sponsor-image" className="block text-[11px] font-bold text-slate-700 dark:text-slate-200">
                  Imagem / Arte do Banner (opcional — URL HTTPS ou envio local)
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    id="sponsor-image"
                    type="text"
                    placeholder="https://.../banner-parceiro.webp (ou envie um arquivo ao lado)"
                    value={
                      sponsorDraft.imagemUrl?.startsWith('data:image/')
                        ? '[Imagem local anexada e otimizada]'
                        : sponsorDraft.imagemUrl || ''
                    }
                    onChange={(e) => setSponsorDraft({ ...sponsorDraft, imagemUrl: e.target.value })}
                    readOnly={Boolean(sponsorDraft.imagemUrl?.startsWith('data:image/'))}
                    className={inputCls}
                  />
                  <input
                    ref={sponsorImageInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => void handleSponsorImageFileChange(e)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={uploadingSponsorImage}
                    onClick={() => sponsorImageInputRef.current?.click()}
                    className="px-3.5 py-2 rounded-xl bg-white dark:bg-[#0b162f] border border-slate-300 dark:border-blue-500/30 text-slate-800 dark:text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <ImagePlus className="w-3.5 h-3.5 text-[#1877f2] dark:text-[#38bdf8]" />
                    <span>{uploadingSponsorImage ? 'Otimizando...' : 'Enviar Arte'}</span>
                  </button>
                  {sponsorDraft.imagemUrl && (
                    <button
                      type="button"
                      onClick={() => setSponsorDraft({ ...sponsorDraft, imagemUrl: '' })}
                      className="px-3 py-2 rounded-xl border border-slate-300 dark:border-blue-500/30 text-slate-600 dark:text-slate-300 text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Remover
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-1">
                <label htmlFor="sponsor-theme" className="block text-[11px] font-bold text-slate-700 dark:text-slate-200">
                  Tema Visual do Card
                </label>
                <select
                  id="sponsor-theme"
                  value={sponsorDraft.temaCor}
                  onChange={(e) =>
                    setSponsorDraft({
                      ...sponsorDraft,
                      temaCor: e.target.value as DirectSponsorBanner['temaCor'],
                    })
                  }
                  className={`${inputCls} cursor-pointer`}
                >
                  {SPONSOR_THEME_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label htmlFor="sponsor-priority" className="block text-[11px] font-bold text-slate-700 dark:text-slate-200">
                  Prioridade de Rodízio (1 = maior)
                </label>
                <input
                  id="sponsor-priority"
                  type="number"
                  min={1}
                  max={99}
                  value={sponsorDraft.prioridade}
                  onChange={(e) =>
                    setSponsorDraft({ ...sponsorDraft, prioridade: Number(e.target.value) || 1 })
                  }
                  className={`${inputCls} font-mono tabular-nums`}
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="sponsor-start" className="block text-[11px] font-bold text-slate-700 dark:text-slate-200">
                  Início da Veiculação (opcional)
                </label>
                <input
                  id="sponsor-start"
                  type="date"
                  value={sponsorDraft.dataInicio || ''}
                  onChange={(e) => setSponsorDraft({ ...sponsorDraft, dataInicio: e.target.value })}
                  className={inputCls}
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="sponsor-end" className="block text-[11px] font-bold text-slate-700 dark:text-slate-200">
                  Fim da Veiculação (opcional)
                </label>
                <input
                  id="sponsor-end"
                  type="date"
                  value={sponsorDraft.dataFim || ''}
                  onChange={(e) => setSponsorDraft({ ...sponsorDraft, dataFim: e.target.value })}
                  className={inputCls}
                />
              </div>

              {/* Smart Category & Price Targeting for Direct Sponsor */}
              <div className="sm:col-span-2 lg:col-span-3 pt-2 border-t border-slate-200 dark:border-blue-500/20 space-y-3">
                <div className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                  Segmentação por Categoria e Faixa de Preço (opcional — banners segmentados têm prioridade automática)
                </div>
                <div className="flex flex-wrap gap-2">
                  {VEHICLE_CATEGORY_TARGETING_OPTIONS.map((cat) => {
                    const selected = (sponsorDraft.categoriasAlvo || []).includes(cat.id);
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        data-testid={`adsense-sponsor-cat-${cat.id}`}
                        onClick={() =>
                          setSponsorDraft({
                            ...sponsorDraft,
                            categoriasAlvo: toggleCategorySelection(
                              sponsorDraft.categoriasAlvo,
                              cat.id
                            ),
                          })
                        }
                        className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer transition-colors ${
                          selected
                            ? 'bg-[#1877f2] border-[#1877f2] text-white'
                            : 'bg-white dark:bg-[#0b162f] border-slate-200 dark:border-blue-500/25 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {cat.label}
                      </button>
                    );
                  })}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-md">
                  <div className="space-y-1">
                    <label htmlFor="sponsor-min-price" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      Ticket Mínimo do Veículo (R$)
                    </label>
                    <input
                      id="sponsor-min-price"
                      data-testid="adsense-sponsor-min-price"
                      type="number"
                      min={0}
                      step={10000}
                      placeholder="Ex.: 300000"
                      value={sponsorDraft.precoMin ?? ''}
                      onChange={(e) =>
                        setSponsorDraft({
                          ...sponsorDraft,
                          precoMin: e.target.value ? Number(e.target.value) : undefined,
                        })
                      }
                      className={`${inputCls} font-mono tabular-nums`}
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="sponsor-max-price" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      Ticket Máximo do Veículo (R$)
                    </label>
                    <input
                      id="sponsor-max-price"
                      data-testid="adsense-sponsor-max-price"
                      type="number"
                      min={0}
                      step={10000}
                      placeholder="Ex.: 900000"
                      value={sponsorDraft.precoMax ?? ''}
                      onChange={(e) =>
                        setSponsorDraft({
                          ...sponsorDraft,
                          precoMax: e.target.value ? Number(e.target.value) : undefined,
                        })
                      }
                      className={`${inputCls} font-mono tabular-nums`}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Live Sponsor Card Preview */}
            {(() => {
              const theme =
                SPONSOR_THEME_OPTIONS.find((t) => t.id === sponsorDraft.temaCor) ||
                SPONSOR_THEME_OPTIONS[0];
              return (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                    Prévia visual do banner no slot:
                  </div>
                  <div
                    className={`flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 rounded-xl border p-4 ${theme.previewClass}`}
                  >
                    <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 min-w-0 flex-1">
                      {sponsorDraft.imagemUrl && (
                        <div className="w-full sm:w-36 h-24 sm:h-20 rounded-lg overflow-hidden bg-black/25 shrink-0 border border-white/15">
                          <img
                            src={sponsorDraft.imagemUrl}
                            alt="Prévia do patrocinador"
                            className="w-full h-full object-cover"
                          />
                        </div>
                      )}
                      <div className="space-y-1 min-w-0">
                        <div className="text-[11px] font-bold uppercase tracking-wide opacity-80">
                          {SPONSOR_CATEGORY_LABEL_MAP.get(sponsorDraft.categoria) || 'Parceiro'} ·{' '}
                          {sponsorDraft.nomeAnunciante || 'Nome do Anunciante'}
                        </div>
                        <div className="text-sm font-black leading-snug">
                          {sponsorDraft.titulo || 'Título chamativo da oferta para motoristas e frotistas'}
                        </div>
                        {sponsorDraft.subtitulo && (
                          <div className="text-xs opacity-85 line-clamp-2">{sponsorDraft.subtitulo}</div>
                        )}
                      </div>
                    </div>
                    <span
                      className={`inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold whitespace-nowrap shrink-0 ${theme.ctaClass}`}
                    >
                      <span>{sponsorDraft.ctaTexto || 'Saiba Mais'}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </div>
              );
            })()}

            <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sponsorDraft.ativo}
                  onChange={(e) => setSponsorDraft({ ...sponsorDraft, ativo: e.target.checked })}
                  className="rounded w-4 h-4 text-[#1877f2]"
                />
                <span>Patrocinador ativo para veiculação</span>
              </label>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCancelSponsorEditor}
                  className="px-4 py-2 rounded-xl bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  data-testid="adsense-sponsor-submit-btn"
                  className="px-4 py-2 rounded-xl bg-[#1877f2] hover:bg-[#0f5fc8] text-white text-xs font-extrabold cursor-pointer"
                >
                  Salvar Patrocinador
                </button>
              </div>
            </div>
          </form>
        )}

        {/* Direct Sponsors Table */}
        {directSponsors.length === 0 ? (
          <div className="py-10 text-center space-y-3 border border-dashed border-slate-200 dark:border-blue-500/25 rounded-2xl">
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Nenhum patrocinador direto cadastrado. Cadastre banners de seguradoras, financiadoras ou consórcios para monetizar automaticamente mesmo quando o AdSense não preencher ou houver AdBlock.
            </p>
            <button
              type="button"
              onClick={handleOpenNewSponsor}
              className="px-4 py-2 rounded-xl bg-[#1877f2] hover:bg-[#0f5fc8] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Cadastrar Primeiro Patrocinador</span>
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-blue-500/20 text-[11px] font-bold text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pr-4">Anunciante / Banner</th>
                  <th className="py-2.5 px-3">Modo</th>
                  <th className="py-2.5 px-3">Slots</th>
                  <th className="py-2.5 px-3">Desempenho</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 pl-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-blue-500/15 text-xs">
                {directSponsors.map((sponsor) => {
                  const ctr =
                    sponsor.impressoes > 0
                      ? ((sponsor.cliques / sponsor.impressoes) * 100).toFixed(1)
                      : '0.0';
                  return (
                    <tr
                      key={sponsor.id}
                      data-testid={`adsense-sponsor-row-${sponsor.id}`}
                      className="hover:bg-slate-50/80 dark:hover:bg-[#060f24]/60 transition-colors"
                    >
                      <td className="py-3 pr-4">
                        <div className="flex items-center gap-3">
                          {sponsor.imagemUrl && (
                            <img
                              src={sponsor.imagemUrl}
                              alt={sponsor.nomeAnunciante}
                              className="w-12 h-9 rounded-lg object-cover border border-slate-200 dark:border-blue-500/25 shrink-0"
                            />
                          )}
                          <div className="min-w-0">
                            <div className="font-bold text-slate-900 dark:text-white truncate max-w-[240px]">
                              {sponsor.nomeAnunciante}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[260px]">
                              {SPONSOR_CATEGORY_LABEL_MAP.get(sponsor.categoria) || 'Parceiro'} ·{' '}
                              {sponsor.titulo}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={`text-[11px] font-bold ${
                            sponsor.modoExibicao === 'priority_direct'
                              ? 'text-[#1877f2] dark:text-[#38bdf8]'
                              : 'text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          {sponsor.modoExibicao === 'priority_direct'
                            ? 'Prioridade Direta'
                            : 'Fallback AdSense'}
                        </span>
                        <div className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          prioridade #{sponsor.prioridade}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-slate-700 dark:text-slate-200 whitespace-nowrap">
                        <div>{SPONSOR_PLACEMENT_LABEL_MAP[sponsor.placement]}</div>
                        {(() => {
                          const seg = formatTargetingSummary(
                            sponsor.categoriasAlvo,
                            sponsor.precoMin,
                            sponsor.precoMax
                          );
                          return (
                            <div className="text-[10px] font-semibold text-[#1877f2] dark:text-[#38bdf8]">
                              {seg || 'Todas as categorias'}
                            </div>
                          );
                        })()}
                        {(sponsor.dataInicio || sponsor.dataFim) && (
                          <div className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                            {sponsor.dataInicio || 'início'} → {sponsor.dataFim || 'sem fim'}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 font-mono tabular-nums text-slate-700 dark:text-slate-200 whitespace-nowrap">
                        <div>
                          {sponsor.impressoes.toLocaleString('pt-BR')} imp. ·{' '}
                          {sponsor.cliques.toLocaleString('pt-BR')} cliques
                        </div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">
                          CTR {ctr}%
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <button
                          type="button"
                          data-testid={`adsense-toggle-sponsor-${sponsor.id}`}
                          onClick={() => handleToggleSponsorActive(sponsor.id)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer transition-colors ${
                            sponsor.ativo
                              ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/35 text-emerald-700 dark:text-[#4ade80]'
                              : 'bg-slate-100 dark:bg-[#050c1d] border-slate-200 dark:border-blue-500/20 text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          {sponsor.ativo ? 'Ativo' : 'Pausado'}
                        </button>
                      </td>
                      <td className="py-3 pl-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            aria-label={`Editar ${sponsor.nomeAnunciante}`}
                            onClick={() => handleEditSponsor(sponsor)}
                            className="p-2 rounded-lg text-slate-600 hover:text-[#1877f2] hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10 cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Excluir ${sponsor.nomeAnunciante}`}
                            onClick={() => handleDeleteSponsor(sponsor.id)}
                            className="p-2 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 dark:text-slate-400 dark:hover:text-red-400 dark:hover:bg-red-950/40 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Live Interleaving & Smart Segmentation Simulator */}
      <div className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 rounded-3xl p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-black text-slate-900 dark:text-white inline-flex items-center gap-2">
              <LayoutGrid className="w-4 h-4 text-[#1877f2] dark:text-[#38bdf8]" />
              <span>Simulador de Distribuição &amp; Segmentação (12 veículos)</span>
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              Teste como os slots e patrocinadores respondem ao filtrar categoria, faixa de preço ou página Destaque VIP.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Simular categoria filtrada"
              data-testid="adsense-sim-category"
              value={simCategory}
              onChange={(e) => setSimCategory(e.target.value as CategoriaVeiculo | 'todos')}
              className="bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-800 dark:text-white cursor-pointer"
            >
              <option value="todos">Todas as Categorias</option>
              {VEHICLE_CATEGORY_TARGETING_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
            <input
              type="number"
              min={0}
              step={50000}
              aria-label="Simular preço de referência"
              data-testid="adsense-sim-price"
              placeholder="Preço R$ (ex: 350000)"
              value={simPrice}
              onChange={(e) => setSimPrice(e.target.value)}
              className="w-40 bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-1.5 text-xs font-mono tabular-nums text-slate-800 dark:text-white placeholder:text-slate-400"
            />
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300/60 dark:border-amber-500/35 text-[11px] font-bold text-amber-900 dark:text-amber-200 cursor-pointer">
              <input
                type="checkbox"
                data-testid="adsense-sim-vip-toggle"
                checked={simVipMode}
                onChange={(e) => setSimVipMode(e.target.checked)}
                className="rounded w-3.5 h-3.5 text-amber-600"
              />
              <span>Página Destaque VIP</span>
            </label>
          </div>
        </div>

        {isVipAdFreeProtected({ ...draft, publisherId: normalizedPub }, simTargetingContext) ? (
          <div
            data-testid="adsense-sim-vip-blocked"
            className="rounded-2xl border border-amber-300/70 dark:border-amber-500/35 bg-amber-50/70 dark:bg-amber-950/25 px-4 py-4 text-xs font-semibold text-amber-900 dark:text-amber-200"
          >
            Blindagem Destaque VIP ativa: 0 banners exibidos — página 100% livre de anúncios concorrentes.
          </div>
        ) : (
          <div className="space-y-2">
            <div className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
              {simulatedFeed.filter((e) => e.type === 'ad').length} banner(s) inserido(s) neste cenário
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {simulatedFeed.map((entry) => {
                if (entry.type === 'item') {
                  return (
                    <div
                      key={entry.key}
                      className="rounded-xl border border-slate-200 dark:border-blue-500/20 bg-slate-50 dark:bg-[#060f24] px-3 py-2.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300 font-mono tabular-nums"
                    >
                      Veículo #{entry.itemIndex + 1}
                    </div>
                  );
                }
                const matchedSponsor =
                  selectDirectSponsorForSlot(
                    { ...draft, publisherId: normalizedPub },
                    entry.slot.placement,
                    entry.occurrenceIndex,
                    'priority_direct',
                    new Date(),
                    simTargetingContext
                  ) ||
                  selectDirectSponsorForSlot(
                    { ...draft, publisherId: normalizedPub },
                    entry.slot.placement,
                    entry.occurrenceIndex,
                    'fallback_only',
                    new Date(),
                    simTargetingContext
                  );
                return (
                  <div
                    key={entry.key}
                    className="col-span-2 sm:col-span-4 rounded-xl border border-dashed border-blue-400 dark:border-[#38bdf8]/50 bg-blue-50/70 dark:bg-blue-950/30 px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <span className="font-bold text-blue-800 dark:text-[#38bdf8]">
                      {entry.slot.nome}
                      {matchedSponsor
                        ? ` → ${matchedSponsor.nomeAnunciante} (${matchedSponsor.modoExibicao === 'priority_direct' ? 'Direto' : 'Fallback'})`
                        : ' · Google AdSense'}
                    </span>
                    <span className="text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      {entry.slot.formato} · ocorrência #{entry.occurrenceIndex}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
