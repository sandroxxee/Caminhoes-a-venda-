import React, { useEffect, useMemo, useState } from 'react';
import {
  Sparkles,
  RefreshCw,
  Copy,
  Check,
  Download,
  FileSpreadsheet,
  Link2,
  Target,
  Youtube,
  Megaphone,
  Search,
  Video,
  AlertCircle,
  CheckCircle2,
  MessageCircle,
  Image as ImageIcon,
  ExternalLink,
  RotateCcw,
  BookmarkCheck,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { BroadcastChannel, TruckItem } from '../types';
import {
  PaidAdsScope,
  PaidAdsObjective,
  PaidAdsAngle,
  PaidAdsPlatformKey,
  PaidAdsAiCampaignResult,
  summarizeTruckForPaidAds,
  buildAdTrackingUrl,
  buildMetaProductFeedCsv,
  buildGoogleVehicleFeedCsv,
  buildRecommendedTargetingPlan,
  buildSmartBudgetGuidance,
  buildClickToWhatsAppKit,
  buildInstantPaidAdsPack,
  buildGoogleSearchImportCsv,
  formatPaidAdsBriefTxt,
} from '../utils/paidAdsIntelligence';
import {
  renderPaidAdCreativeDataUrl,
  type PaidAdCreativeFormat,
} from '../utils/paidAdsCreativeCanvas';
import { generatePaidAdsCampaignWithAi } from '../services/geminiService';

interface PaidAdsIntelligencePanelProps {
  selectedTrucks: TruckItem[];
  allTrucks: TruckItem[];
  campaignName: string;
  sitePhone: string;
  onNotify: (message: string, type?: 'success' | 'error' | 'info' | 'warning') => void;
  onOpenVideoStudio: (photoUrl?: string) => void;
  onRegisterCampaign: (payload: {
    nome: string;
    canal: BroadcastChannel;
    destinatarios_count: number;
    mensagem: string;
  }) => void;
  embedded?: boolean;
  canOpenVideoStudio?: boolean;
}

type StudioTab = 'meta' | 'google' | 'video' | 'creative';

const MAJOR_FREIGHT_STATES = ['SP', 'PR', 'MG', 'RS', 'SC', 'MT', 'GO', 'BA'] as const;

function triggerTextDownload(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function triggerDataUrlDownload(dataUrl: string, filename: string) {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export const PaidAdsIntelligencePanel: React.FC<PaidAdsIntelligencePanelProps> = ({
  selectedTrucks,
  allTrucks,
  campaignName,
  sitePhone,
  onNotify,
  onOpenVideoStudio,
  onRegisterCampaign,
  embedded = false,
  canOpenVideoStudio = false,
}) => {
  const [scope, setScope] = useState<PaidAdsScope>(selectedTrucks.length > 0 ? 'veiculos' : 'portal');
  const [objective, setObjective] = useState<PaidAdsObjective>('leads_whatsapp');
  const [angle, setAngle] = useState<PaidAdsAngle>('abaixo_fipe');
  const [dailyBudgetBrl, setDailyBudgetBrl] = useState<number>(80);
  const [selectedStates, setSelectedStates] = useState<string[]>([]);
  const [activeStudioTab, setActiveStudioTab] = useState<StudioTab>('meta');
  const [metaTextVariant, setMetaTextVariant] = useState<'A' | 'B'>('A');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [showUtmDetails, setShowUtmDetails] = useState(false);

  // Optional AI refinement state (panel works 100% immediately without AI)
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [customPack, setCustomPack] = useState<PaidAdsAiCampaignResult | null>(null);
  const [packSource, setPackSource] = useState<'instant' | 'edited' | 'ai'>('instant');

  // Local PNG Creative Studio state (zero API)
  const [creativeFormat, setCreativeFormat] = useState<PaidAdCreativeFormat>('feed_square');
  const [creativeBadge, setCreativeBadge] = useState('');
  const [creativeHeadline, setCreativeHeadline] = useState('');
  const [creativeCta, setCreativeCta] = useState('CHAMAR NO WHATSAPP E CONSULTAR');
  const [creativePreviewUrl, setCreativePreviewUrl] = useState<string | null>(null);
  const [creativeRendering, setCreativeRendering] = useState(false);

  const originUrl =
    typeof window !== 'undefined' && window.location.origin
      ? window.location.origin
      : 'https://caminhoesavenda.com';

  const effectiveVehicles = useMemo(
    () =>
      selectedTrucks.length > 0
        ? selectedTrucks
        : allTrucks.filter((t) => !t.vendido).slice(0, 3),
    [selectedTrucks, allTrucks]
  );

  const primaryTruck = effectiveVehicles[0];
  const primaryPhoto = useMemo(() => {
    if (!primaryTruck) return '';
    return (
      primaryTruck.imagens?.find((i) => i.principal)?.image_url ||
      primaryTruck.imagens?.[0]?.image_url ||
      ''
    );
  }, [primaryTruck]);

  const vehicleSummaries = useMemo(
    () => effectiveVehicles.slice(0, 4).map(summarizeTruckForPaidAds),
    [effectiveVehicles]
  );

  const plan = useMemo(
    () =>
      buildRecommendedTargetingPlan({
        objective,
        dailyBudgetBrl,
        states: selectedStates,
        vehicleCount: scope === 'portal' ? allTrucks.length : effectiveVehicles.length,
      }),
    [objective, dailyBudgetBrl, selectedStates, scope, allTrucks.length, effectiveVehicles.length]
  );

  const budgetGuidance = useMemo(
    () => buildSmartBudgetGuidance(dailyBudgetBrl, objective),
    [dailyBudgetBrl, objective]
  );

  const trackingUrls = useMemo<Record<PaidAdsPlatformKey, string>>(() => {
    const primaryTruckId =
      scope === 'veiculos' && effectiveVehicles.length === 1 ? effectiveVehicles[0].id : undefined;
    const ufHint = selectedStates.length === 1 ? selectedStates[0] : undefined;
    return {
      meta: buildAdTrackingUrl(originUrl, {
        platform: 'meta',
        campaignSlug: campaignName,
        scope,
        truckId: primaryTruckId,
        uf: ufHint,
      }),
      youtube: buildAdTrackingUrl(originUrl, {
        platform: 'youtube',
        campaignSlug: campaignName,
        scope,
        truckId: primaryTruckId,
        uf: ufHint,
      }),
      google: buildAdTrackingUrl(originUrl, {
        platform: 'google',
        campaignSlug: campaignName,
        scope,
        truckId: primaryTruckId,
        uf: ufHint,
      }),
      tiktok: buildAdTrackingUrl(originUrl, {
        platform: 'tiktok',
        campaignSlug: campaignName,
        scope,
        truckId: primaryTruckId,
        uf: ufHint,
      }),
    };
  }, [originUrl, campaignName, scope, effectiveVehicles, selectedStates]);

  const instantPack = useMemo(
    () =>
      buildInstantPaidAdsPack({
        scope,
        objective,
        angle,
        dailyBudgetBrl,
        targetStates: selectedStates,
        campaignSlug: campaignName || 'campanha-trafego-pago',
        portalUrl: originUrl,
        whatsapp: primaryTruck?.whatsapp || sitePhone,
        vehicles: vehicleSummaries,
      }),
    [
      scope,
      objective,
      angle,
      dailyBudgetBrl,
      selectedStates,
      originUrl,
      primaryTruck?.whatsapp,
      sitePhone,
      vehicleSummaries,
    ]
  );

  const activePack = customPack ?? instantPack;

  // Reset custom overrides if user switches selected vehicle, scope, objective or angle
  const vehicleKey = effectiveVehicles.map((t) => t.id).join(',');
  useEffect(() => {
    setCustomPack(null);
    setPackSource('instant');
    setAiError(null);
    if (primaryTruck) {
      setCreativeBadge(
        primaryTruck.abaixo_fipe
          ? 'ABAIXO DA FIPE'
          : primaryTruck.destaque
            ? 'DESTAQUE NO PORTAL'
            : 'ANÚNCIO DISPONÍVEL'
      );
      setCreativeHeadline(primaryTruck.titulo);
    }
  }, [vehicleKey, scope, objective, angle, primaryTruck]);

  // Click-to-WhatsApp kit (100% local, instant)
  const whatsappKit = useMemo(
    () =>
      buildClickToWhatsAppKit(
        scope === 'veiculos' ? vehicleSummaries[0] : undefined,
        trackingUrls.meta,
        primaryTruck?.whatsapp || sitePhone
      ),
    [scope, vehicleSummaries, trackingUrls.meta, primaryTruck?.whatsapp, sitePhone]
  );

  // Render local PNG creative when Creative tab is active
  useEffect(() => {
    if (activeStudioTab !== 'creative' || !primaryTruck) return;
    let active = true;
    setCreativeRendering(true);
    const timer = window.setTimeout(() => {
      void renderPaidAdCreativeDataUrl(primaryTruck, {
        format: creativeFormat,
        badgeText: creativeBadge,
        headlineOverride: creativeHeadline,
        ctaText: creativeCta,
        sitePhone: primaryTruck.telefone || sitePhone,
      })
        .then((url) => {
          if (active) setCreativePreviewUrl(url);
        })
        .catch(() => {
          if (active) setCreativePreviewUrl(null);
        })
        .finally(() => {
          if (active) setCreativeRendering(false);
        });
    }, 180);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [
    activeStudioTab,
    primaryTruck,
    creativeFormat,
    creativeBadge,
    creativeHeadline,
    creativeCta,
    sitePhone,
  ]);

  const toggleState = (uf: string) => {
    setSelectedStates((prev) =>
      prev.includes(uf) ? prev.filter((item) => item !== uf) : [...prev, uf]
    );
  };

  const handleCopy = async (text: string, key: string, label: string) => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      }
      setCopiedKey(key);
      onNotify(`${label} copiado!`, 'success');
      window.setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      onNotify('Selecione o texto manualmente para copiar.', 'warning');
    }
  };

  const updateMetaField = (
    field: 'primaryText' | 'primaryTextAlt' | 'headline' | 'linkDescription' | 'ctaButton',
    value: string
  ) => {
    setPackSource('edited');
    setCustomPack((prev) => {
      const base = prev ?? instantPack;
      return {
        ...base,
        metaAds: {
          ...base.metaAds,
          [field]: value,
        },
      };
    });
  };

  const updateGoogleItem = (field: 'headlines' | 'descriptions', index: number, value: string) => {
    setPackSource('edited');
    setCustomPack((prev) => {
      const base = prev ?? instantPack;
      const list = [...base.googleAds[field]];
      list[index] = value;
      return {
        ...base,
        googleAds: {
          ...base.googleAds,
          [field]: list,
        },
      };
    });
  };

  const handleRefineWithAi = async () => {
    if (scope === 'veiculos' && effectiveVehicles.length === 0) {
      onNotify('Selecione ao menos 1 veículo no catálogo para refinar com IA.', 'warning');
      return;
    }

    setAiLoading(true);
    setAiError(null);

    const res = await generatePaidAdsCampaignWithAi({
      scope,
      objective,
      angle,
      dailyBudgetBrl,
      targetStates: selectedStates,
      campaignSlug: campaignName || 'campanha-trafego-pago',
      portalUrl: originUrl,
      whatsapp: primaryTruck?.whatsapp || sitePhone,
      vehicles: vehicleSummaries,
    });

    setAiLoading(false);

    if (res.error || !res.metaAds || !res.youtubeAds || !res.googleAds || !res.tiktokAds) {
      setAiError(
        res.error ||
          'IA indisponível no momento — seus textos prontos continuam funcionando normalmente.'
      );
      onNotify('IA indisponível; continuando com o kit pronto imediato.', 'info');
      return;
    }

    const normalized: PaidAdsAiCampaignResult = {
      strategySummary: res.strategySummary || activePack.strategySummary,
      metaAds: res.metaAds,
      youtubeAds: res.youtubeAds,
      googleAds: res.googleAds,
      tiktokAds: res.tiktokAds,
      model: res.model,
      usedPhotoVision: res.usedPhotoVision,
    };

    setCustomPack(normalized);
    setPackSource('ai');
    onNotify('Textos refinados com IA! Você pode editar qualquer campo abaixo.', 'success');
  };

  const handleExportMetaFeed = () => {
    const targetList =
      scope === 'portal'
        ? allTrucks.filter((t) => !t.vendido)
        : effectiveVehicles.length > 0
          ? effectiveVehicles
          : allTrucks.filter((t) => !t.vendido);
    if (targetList.length === 0) {
      onNotify('Nenhum anúncio disponível para exportar.', 'warning');
      return;
    }
    const csv = buildMetaProductFeedCsv(targetList, originUrl);
    triggerTextDownload(csv, 'catalogo-meta-ads-caminhoes.csv', 'text/csv;charset=utf-8');
    onNotify(`Catálogo Meta Ads exportado (${targetList.length} anúncio(s)).`, 'success');
  };

  const handleExportGoogleFeed = () => {
    const targetList =
      scope === 'portal'
        ? allTrucks.filter((t) => !t.vendido)
        : effectiveVehicles.length > 0
          ? effectiveVehicles
          : allTrucks.filter((t) => !t.vendido);
    if (targetList.length === 0) {
      onNotify('Nenhum anúncio disponível para exportar.', 'warning');
      return;
    }
    const csv = buildGoogleVehicleFeedCsv(targetList, originUrl);
    triggerTextDownload(csv, 'catalogo-google-ads-caminhoes.csv', 'text/csv;charset=utf-8');
    onNotify(`Feed Google Ads exportado (${targetList.length} anúncio(s)).`, 'success');
  };

  const handleExportGoogleSearchCsv = () => {
    const csv = buildGoogleSearchImportCsv(
      activePack.googleAds,
      trackingUrls.google,
      campaignName || (primaryTruck ? `Pesquisa ${primaryTruck.marca} ${primaryTruck.modelo}` : 'Pesquisa Caminhoes')
    );
    triggerTextDownload(csv, 'google-ads-pesquisa-importar.csv', 'text/csv;charset=utf-8');
    onNotify('Planilha de Pesquisa Google Ads (.CSV) baixada!', 'success');
  };

  const handleDownloadPlaybook = () => {
    const txt = formatPaidAdsBriefTxt(plan, activePack, trackingUrls);
    triggerTextDownload(txt, 'kit-trafego-pago-caminhoes.txt', 'text/plain;charset=utf-8');
    onNotify('Kit completo (.TXT) baixado com sucesso!', 'success');
  };

  const handleRegisterToHistory = () => {
    const label =
      campaignName.trim() ||
      (primaryTruck ? `Tráfego Pago — ${primaryTruck.titulo}` : 'Campanha Tráfego Pago');
    onRegisterCampaign({
      nome: label,
      canal: 'trafego_pago',
      destinatarios_count: 0,
      mensagem: `${budgetGuidance.headline} | Verba: R$ ${dailyBudgetBrl}/dia | Título Meta: ${activePack.metaAds.headline}`,
    });
  };

  const currentMetaBody =
    metaTextVariant === 'A' ? activePack.metaAds.primaryText : activePack.metaAds.primaryTextAlt;

  const wrapperClass = embedded
    ? 'space-y-5'
    : 'bg-white dark:bg-[#0b1936] rounded-2xl border border-slate-200 dark:border-blue-500/25 shadow-sm overflow-hidden p-5 space-y-5';

  return (
    <section id="inteligencia-trafego-pago" className={wrapperClass}>
      {/* Compact Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-200 dark:border-blue-500/20">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Pronto sem API
            </span>
            {packSource === 'ai' && (
              <span className="inline-flex items-center gap-1 text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30">
                <Sparkles className="w-3 h-3" />
                Refinado com IA
              </span>
            )}
            {packSource === 'edited' && (
              <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300">
                Editado manualmente
              </span>
            )}
          </div>
          <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white mt-1.5">
            Estúdio de Anúncios Pagos (Meta, WhatsApp, Google e Criativo PNG)
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
            Anúncios montados instantaneamente com prévia visual, texto editável, kit
            Click-to-WhatsApp, criativo PNG 1080px e CSV para importar no gerenciador — sem precisar
            de API externa.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="generate-paid-ads-ai-btn"
            onClick={handleRefineWithAi}
            disabled={aiLoading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-200 border border-indigo-200 dark:border-indigo-500/35 disabled:opacity-50 transition cursor-pointer"
          >
            {aiLoading ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" />
            )}
            <span>{aiLoading ? 'Refinando...' : 'Refinar textos com IA (opcional)'}</span>
          </button>
          {packSource !== 'instant' && (
            <button
              type="button"
              onClick={() => {
                setCustomPack(null);
                setPackSource('instant');
                onNotify('Textos originais restaurados.', 'info');
              }}
              className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Restaurar</span>
            </button>
          )}
        </div>
      </div>

      {aiError && (
        <div className="bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 text-amber-800 dark:text-amber-200 rounded-xl px-3.5 py-2.5 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{aiError}</span>
        </div>
      )}

      {/* Campaign Setup Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="space-y-1">
          <label className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            O que divulgar
          </label>
          <select
            value={scope}
            onChange={(e) => setScope(e.target.value as PaidAdsScope)}
            className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 dark:text-white cursor-pointer"
          >
            <option value="veiculos">
              Anúncio selecionado ({effectiveVehicles.length})
            </option>
            <option value="portal">Catálogo completo do portal</option>
          </select>
        </div>

        <div className="space-y-1">
          <label className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Objetivo principal
          </label>
          <select
            value={objective}
            onChange={(e) => setObjective(e.target.value as PaidAdsObjective)}
            className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 dark:text-white cursor-pointer"
          >
            <option value="leads_whatsapp">Conversas no WhatsApp</option>
            <option value="trafego_catalogo">Buscas no Google / Visitas</option>
            <option value="video_views_youtube">Vídeo Curto (Reels / Shorts)</option>
            <option value="remarketing_fipe">Remarketing (Abaixo da FIPE)</option>
          </select>
        </div>

        <div className="space-y-1">
          <label className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Ângulo da chamada
          </label>
          <select
            value={angle}
            onChange={(e) => setAngle(e.target.value as PaidAdsAngle)}
            className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 dark:text-white cursor-pointer"
          >
            <option value="abaixo_fipe">Abaixo da FIPE / Preço</option>
            <option value="frota_revenda">Frotistas & Transportadoras</option>
            <option value="urgencia_feirao">Feirão / Oportunidade</option>
            <option value="institucional_portal">Institucional do Portal</option>
          </select>
        </div>

        <div className="space-y-1">
          <label className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Verba diária (R$/dia)
          </label>
          <div className="flex items-center gap-1.5">
            <input
              type="number"
              min={15}
              max={5000}
              step={5}
              value={dailyBudgetBrl}
              onChange={(e) => setDailyBudgetBrl(Math.max(15, Number(e.target.value) || 30))}
              className="w-24 bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs font-extrabold text-slate-900 dark:text-white tabular-nums"
            />
            {[40, 80, 200].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setDailyBudgetBrl(preset)}
                className={`px-2 py-2 rounded-lg text-[11px] font-extrabold transition cursor-pointer ${
                  dailyBudgetBrl === preset
                    ? 'bg-[#1877f2] text-white'
                    : 'bg-slate-100 dark:bg-[#060f24] text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-blue-500/20'
                }`}
              >
                R${preset}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Regional filter pills */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 mr-1">
          Região do anúncio:
        </span>
        <button
          type="button"
          onClick={() => setSelectedStates([])}
          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
            selectedStates.length === 0
              ? 'bg-[#1877f2] text-white'
              : 'bg-slate-100 dark:bg-[#060f24] text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-blue-500/20'
          }`}
        >
          Brasil inteiro
        </button>
        {MAJOR_FREIGHT_STATES.map((uf) => {
          const active = selectedStates.includes(uf);
          return (
            <button
              key={uf}
              type="button"
              onClick={() => toggleState(uf)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                active
                  ? 'bg-[#1877f2] text-white'
                  : 'bg-slate-100 dark:bg-[#060f24] text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-blue-500/20 hover:border-blue-400'
              }`}
            >
              {uf}
            </button>
          );
        })}
      </div>

      {/* Smart Anti-Dilution Budget Card */}
      <div className="rounded-2xl border border-blue-200 dark:border-blue-500/30 bg-blue-50/70 dark:bg-[#060f24] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Target className="w-4 h-4 text-[#1877f2] shrink-0" />
            <span className="text-xs font-extrabold text-slate-900 dark:text-white">
              {budgetGuidance.headline}
            </span>
          </div>
          <span className="text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-[#1877f2]/15 text-[#1877f2] dark:text-blue-300">
            {budgetGuidance.tierLabel} · Orientativo
          </span>
        </div>
        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          {budgetGuidance.advice}
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
          {budgetGuidance.channelSplit.map((ch) => (
            <div
              key={ch.platform}
              className="rounded-xl bg-white dark:bg-[#0b1936] border border-slate-200 dark:border-blue-500/20 px-3 py-2 flex items-center justify-between gap-2"
            >
              <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200 truncate">
                {ch.label}
              </span>
              <span className="text-xs font-extrabold text-emerald-700 dark:text-emerald-300 whitespace-nowrap tabular-nums">
                R$ {ch.dailyBudgetBrl}/dia
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Studio Platform Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 dark:border-blue-500/20 pb-3">
        {(
          [
            { id: 'meta', label: 'Meta Ads + WhatsApp', icon: Megaphone },
            { id: 'google', label: 'Google Pesquisa', icon: Search },
            { id: 'video', label: 'YouTube & TikTok', icon: Youtube },
            { id: 'creative', label: 'Criativo PNG (1:1 / 9:16)', icon: ImageIcon },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeStudioTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveStudioTab(tab.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer ${
                active
                  ? 'bg-[#0a1633] dark:bg-[#1877f2] text-white shadow-sm'
                  : 'bg-slate-100 dark:bg-[#060f24] text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-blue-950/60'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: META ADS LIVE MOCKUP + CLICK-TO-WHATSAPP KIT */}
      {activeStudioTab === 'meta' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Left: Live Meta Feed Mockup */}
          <div className="xl:col-span-5 rounded-2xl border border-slate-200 dark:border-blue-500/25 bg-white dark:bg-[#060f24] overflow-hidden shadow-sm">
            <div className="px-3.5 py-2.5 flex items-center justify-between border-b border-slate-100 dark:border-blue-500/15">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-full bg-[#1877f2] text-white flex items-center justify-center text-xs font-black">
                  CV
                </div>
                <div>
                  <p className="text-xs font-extrabold text-slate-900 dark:text-white leading-tight">
                    Caminhões à Venda
                  </p>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400">
                    Patrocinado · Prévia do Feed
                  </p>
                </div>
              </div>
              <div className="inline-flex rounded-lg bg-slate-100 dark:bg-[#0b1936] p-0.5 text-[10px] font-extrabold">
                {(['A', 'B'] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setMetaTextVariant(v)}
                    className={`px-2 py-0.5 rounded-md cursor-pointer transition ${
                      metaTextVariant === v
                        ? 'bg-[#1877f2] text-white'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    Texto {v}
                  </button>
                ))}
              </div>
            </div>

            <div className="px-3.5 py-2.5 text-xs text-slate-800 dark:text-slate-200 whitespace-pre-line line-clamp-5 leading-relaxed">
              {currentMetaBody}
            </div>

            <div className="relative aspect-video bg-slate-900 overflow-hidden">
              {primaryPhoto ? (
                <img
                  src={primaryPhoto}
                  alt={primaryTruck?.titulo || 'Prévia do anúncio'}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-slate-400 text-xs font-bold">
                  Selecione um veículo com foto ao lado
                </div>
              )}
              {primaryTruck && primaryTruck.preco > 0 && (
                <span className="absolute bottom-2.5 left-2.5 bg-emerald-600 text-white text-xs font-black px-2.5 py-1 rounded-lg shadow">
                  R$ {primaryTruck.preco.toLocaleString('pt-BR')}
                </span>
              )}
            </div>

            <div className="px-3.5 py-3 bg-slate-50 dark:bg-[#0b1936] flex items-center justify-between gap-3 border-t border-slate-100 dark:border-blue-500/20">
              <div className="min-w-0">
                <p className="text-[10px] uppercase text-slate-500 dark:text-slate-400 truncate">
                  {originUrl.replace(/^https?:\/\//i, '')}
                </p>
                <p className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                  {activePack.metaAds.headline}
                </p>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 truncate">
                  {activePack.metaAds.linkDescription}
                </p>
              </div>
              <span className="shrink-0 px-3 py-1.5 rounded-lg bg-[#1877f2] text-white text-[11px] font-extrabold">
                {activePack.metaAds.ctaButton.includes('WhatsApp') ? 'WhatsApp' : activePack.metaAds.ctaButton}
              </span>
            </div>
          </div>

          {/* Right: Inline Editable Meta Fields + Click-to-WhatsApp Kit */}
          <div className="xl:col-span-7 space-y-4">
            <div className="rounded-2xl border border-slate-200 dark:border-blue-500/25 bg-slate-50 dark:bg-[#060f24] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-extrabold text-slate-900 dark:text-white">
                  Textos Editáveis do Anúncio Meta (Variação {metaTextVariant})
                </h3>
                <button
                  type="button"
                  onClick={() =>
                    handleCopy(
                      `TÍTULO: ${activePack.metaAds.headline}\nDESCRIÇÃO: ${activePack.metaAds.linkDescription}\nBOTÃO: ${activePack.metaAds.ctaButton}\nURL: ${trackingUrls.meta}\n\nTEXTO PRINCIPAL:\n${currentMetaBody}`,
                      'meta-full',
                      'Anúncio Meta completo'
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-extrabold bg-[#1877f2] hover:bg-[#0f5fc8] text-white transition cursor-pointer"
                >
                  {copiedKey === 'meta-full' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>Copiar Tudo pro Meta Ads</span>
                </button>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  Texto Principal ({metaTextVariant})
                </label>
                <textarea
                  rows={5}
                  value={currentMetaBody}
                  onChange={(e) =>
                    updateMetaField(
                      metaTextVariant === 'A' ? 'primaryText' : 'primaryTextAlt',
                      e.target.value
                    )
                  }
                  className="w-full rounded-xl bg-white dark:bg-[#0b1936] border border-slate-200 dark:border-blue-500/30 p-3 text-xs text-slate-900 dark:text-white leading-relaxed"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-bold text-slate-600 dark:text-slate-300">
                      Título (Headline)
                    </span>
                    <span
                      className={`font-bold tabular-nums ${
                        activePack.metaAds.headline.length > 40 ? 'text-rose-500' : 'text-slate-400'
                      }`}
                    >
                      {activePack.metaAds.headline.length}/40
                    </span>
                  </div>
                  <input
                    type="text"
                    value={activePack.metaAds.headline}
                    onChange={(e) => updateMetaField('headline', e.target.value)}
                    className="w-full rounded-xl bg-white dark:bg-[#0b1936] border border-slate-200 dark:border-blue-500/30 px-3 py-2 text-xs font-bold text-slate-900 dark:text-white"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-bold text-slate-600 dark:text-slate-300">
                      Descrição curta
                    </span>
                    <span
                      className={`font-bold tabular-nums ${
                        activePack.metaAds.linkDescription.length > 30
                          ? 'text-rose-500'
                          : 'text-slate-400'
                      }`}
                    >
                      {activePack.metaAds.linkDescription.length}/30
                    </span>
                  </div>
                  <input
                    type="text"
                    value={activePack.metaAds.linkDescription}
                    onChange={(e) => updateMetaField('linkDescription', e.target.value)}
                    className="w-full rounded-xl bg-white dark:bg-[#0b1936] border border-slate-200 dark:border-blue-500/30 px-3 py-2 text-xs font-bold text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5 pt-1">
                {activePack.metaAds.interests.map((interest) => (
                  <button
                    key={interest}
                    type="button"
                    onClick={() => handleCopy(interest, `int-${interest}`, `Interesse "${interest}"`)}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-white dark:bg-[#0b1936] border border-slate-200 dark:border-blue-500/20 text-slate-700 dark:text-slate-300 hover:border-blue-400 transition cursor-pointer"
                    title="Clique para copiar este interesse"
                  >
                    + {interest}
                  </button>
                ))}
              </div>
            </div>

            {/* Kit Click-to-WhatsApp */}
            <div className="rounded-2xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/70 dark:bg-emerald-950/20 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <MessageCircle className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <h3 className="text-xs font-extrabold text-slate-900 dark:text-white">
                    Kit Click-to-WhatsApp (Modelo de Mensagem no Meta Ads)
                  </h3>
                </div>
                <a
                  href={whatsappKit.waMeTestUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-extrabold bg-emerald-600 hover:bg-emerald-700 text-white transition"
                >
                  <ExternalLink className="w-3 h-3" />
                  <span>Testar no WhatsApp</span>
                </a>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-xl bg-white dark:bg-[#0b1936] border border-emerald-200/80 dark:border-emerald-500/20 p-3 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-extrabold uppercase text-emerald-700 dark:text-emerald-300">
                      Saudação inicial
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopy(whatsappKit.greetingMessage, 'wa-greet', 'Saudação WhatsApp')
                      }
                      className="text-[10px] font-bold text-[#1877f2] hover:underline cursor-pointer"
                    >
                      {copiedKey === 'wa-greet' ? 'Copiado' : 'Copiar'}
                    </button>
                  </div>
                  <p className="text-slate-700 dark:text-slate-200 leading-relaxed">
                    {whatsappKit.greetingMessage}
                  </p>
                </div>

                <div className="rounded-xl bg-white dark:bg-[#0b1936] border border-emerald-200/80 dark:border-emerald-500/20 p-3 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-extrabold uppercase text-emerald-700 dark:text-emerald-300">
                      Mensagem pré-preenchida do comprador
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopy(whatsappKit.prefilledMessage, 'wa-pre', 'Mensagem pré-preenchida')
                      }
                      className="text-[10px] font-bold text-[#1877f2] hover:underline cursor-pointer"
                    >
                      {copiedKey === 'wa-pre' ? 'Copiado' : 'Copiar'}
                    </button>
                  </div>
                  <p className="text-slate-700 dark:text-slate-200 leading-relaxed">
                    {whatsappKit.prefilledMessage}
                  </p>
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="text-[10px] font-extrabold uppercase text-slate-600 dark:text-slate-300">
                  3 Perguntas rápidas para colar no Gerenciador Meta (clique para copiar)
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {whatsappKit.quickQuestions.map((q, idx) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => handleCopy(q, `wa-q-${idx}`, `Pergunta ${idx + 1}`)}
                      className="text-left px-3 py-1.5 rounded-xl bg-white dark:bg-[#0b1936] border border-emerald-200 dark:border-emerald-500/25 text-[11px] font-bold text-slate-800 dark:text-slate-200 hover:border-emerald-500 transition cursor-pointer"
                    >
                      {idx + 1}. {q}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Direct Meta Actions */}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                data-testid="export-meta-feed-btn"
                onClick={handleExportMetaFeed}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold bg-slate-900 dark:bg-blue-950 hover:bg-slate-800 text-white transition cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Baixar Catálogo Meta (.CSV)</span>
              </button>
              <a
                href="https://adsmanager.facebook.com/adsmanager/manage/campaigns"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-[#060f24] hover:bg-slate-200 dark:hover:bg-blue-950/60 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-blue-500/25 transition"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Abrir Gerenciador Meta Ads</span>
              </a>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: GOOGLE SEARCH LIVE MOCKUP + CSV IMPORT */}
      {activeStudioTab === 'google' && (
        <div className="space-y-4">
          {/* Live Google Search Result Mockup */}
          <div className="rounded-2xl border border-slate-200 dark:border-blue-500/25 bg-white dark:bg-[#060f24] p-4 space-y-1.5">
            <div className="flex items-center gap-2 text-[11px]">
              <span className="font-extrabold text-slate-900 dark:text-white">Patrocinado</span>
              <span className="text-slate-400">·</span>
              <span className="text-slate-500 dark:text-slate-400 truncate">
                {trackingUrls.google.split('?')[0]}
              </span>
            </div>
            <p className="text-base font-bold text-[#1a0dab] dark:text-blue-400 leading-snug">
              {activePack.googleAds.headlines.slice(0, 3).filter(Boolean).join(' | ')}
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">
              {activePack.googleAds.descriptions.slice(0, 2).filter(Boolean).join(' ')}
            </p>
            <div className="flex flex-wrap gap-3 pt-1 text-[11px] font-semibold text-[#1a0dab] dark:text-blue-400">
              {activePack.googleAds.sitelinks.map((sl) => (
                <span key={sl}>{sl}</span>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Editable Headlines */}
            <div className="rounded-2xl border border-slate-200 dark:border-blue-500/25 bg-slate-50 dark:bg-[#060f24] p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-extrabold text-slate-900 dark:text-white">
                  Títulos de Pesquisa (máx. 30 caracteres)
                </h3>
                <button
                  type="button"
                  onClick={() =>
                    handleCopy(
                      activePack.googleAds.headlines.join('\n'),
                      'gg-heads',
                      'Títulos Google'
                    )
                  }
                  className="text-[11px] font-bold text-[#1877f2] hover:underline cursor-pointer"
                >
                  {copiedKey === 'gg-heads' ? 'Copiado!' : 'Copiar todos'}
                </button>
              </div>
              {activePack.googleAds.headlines.map((h, i) => (
                <div key={i} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={h}
                    onChange={(e) => updateGoogleItem('headlines', i, e.target.value)}
                    className="flex-1 rounded-xl bg-white dark:bg-[#0b1936] border border-slate-200 dark:border-blue-500/30 px-3 py-1.5 text-xs font-semibold text-slate-900 dark:text-white"
                  />
                  <span
                    className={`text-[10px] font-bold w-9 text-right tabular-nums ${
                      h.length > 30 ? 'text-rose-500' : 'text-slate-400'
                    }`}
                  >
                    {h.length}/30
                  </span>
                </div>
              ))}
            </div>

            {/* Editable Descriptions & Keywords */}
            <div className="rounded-2xl border border-slate-200 dark:border-blue-500/25 bg-slate-50 dark:bg-[#060f24] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-extrabold text-slate-900 dark:text-white">
                  Descrições (máx. 90 caracteres)
                </h3>
                <button
                  type="button"
                  onClick={() =>
                    handleCopy(
                      activePack.googleAds.descriptions.join('\n'),
                      'gg-descs',
                      'Descrições Google'
                    )
                  }
                  className="text-[11px] font-bold text-[#1877f2] hover:underline cursor-pointer"
                >
                  {copiedKey === 'gg-descs' ? 'Copiado!' : 'Copiar todas'}
                </button>
              </div>
              {activePack.googleAds.descriptions.map((d, i) => (
                <div key={i} className="space-y-1">
                  <textarea
                    rows={2}
                    value={d}
                    onChange={(e) => updateGoogleItem('descriptions', i, e.target.value)}
                    className="w-full rounded-xl bg-white dark:bg-[#0b1936] border border-slate-200 dark:border-blue-500/30 px-3 py-1.5 text-xs text-slate-900 dark:text-white"
                  />
                  <div className="text-right text-[10px] font-bold tabular-nums text-slate-400">
                    <span className={d.length > 90 ? 'text-rose-500' : ''}>{d.length}/90</span>
                  </div>
                </div>
              ))}

              <div className="pt-2 border-t border-slate-200 dark:border-blue-500/20 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-extrabold text-slate-700 dark:text-slate-200">
                    Palavras-chave exatas
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      handleCopy(
                        activePack.googleAds.keywordsExact.join('\n'),
                        'gg-kw',
                        'Palavras-chave'
                      )
                    }
                    className="text-[11px] font-bold text-[#1877f2] hover:underline cursor-pointer"
                  >
                    {copiedKey === 'gg-kw' ? 'Copiado!' : 'Copiar lista'}
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {activePack.googleAds.keywordsExact.map((kw) => (
                    <span
                      key={kw}
                      className="px-2 py-0.5 rounded-md text-[11px] font-mono bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20"
                    >
                      {kw}
                    </span>
                  ))}
                </div>

                <div className="flex items-center justify-between pt-1">
                  <span className="text-[11px] font-extrabold text-rose-700 dark:text-rose-300">
                    Palavras-chave negativas (evita clique curioso)
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      handleCopy(
                        [...plan.googleNegativeKeywords, ...activePack.googleAds.negativeKeywords]
                          .filter((v, idx, arr) => arr.indexOf(v) === idx)
                          .join('\n'),
                        'gg-neg',
                        'Palavras negativas'
                      )
                    }
                    className="text-[11px] font-bold text-rose-600 dark:text-rose-300 hover:underline cursor-pointer"
                  >
                    {copiedKey === 'gg-neg' ? 'Copiado!' : 'Copiar negativas'}
                  </button>
                </div>
                <div className="flex flex-wrap gap-1">
                  {[...plan.googleNegativeKeywords, ...activePack.googleAds.negativeKeywords]
                    .filter((v, idx, arr) => arr.indexOf(v) === idx)
                    .slice(0, 10)
                    .map((neg) => (
                      <span
                        key={neg}
                        className="px-2 py-0.5 rounded-md text-[10px] font-mono bg-rose-500/10 text-rose-700 dark:text-rose-300"
                      >
                        {neg}
                      </span>
                    ))}
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleExportGoogleSearchCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold bg-[#1877f2] hover:bg-[#0f5fc8] text-white transition cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Baixar CSV Pesquisa (Google Ads Editor)</span>
            </button>
            <button
              type="button"
              onClick={handleExportGoogleFeed}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold bg-slate-900 dark:bg-blue-950 hover:bg-slate-800 text-white transition cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Baixar Feed de Veículos (.CSV)</span>
            </button>
            <a
              href="https://ads.google.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-[#060f24] hover:bg-slate-200 dark:hover:bg-blue-950/60 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-blue-500/25 transition"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Abrir Google Ads</span>
            </a>
          </div>
        </div>
      )}

      {/* TAB 3: YOUTUBE & TIKTOK VIDEO SCRIPTS */}
      {activeStudioTab === 'video' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-2xl border border-slate-200 dark:border-blue-500/25 bg-slate-50 dark:bg-[#060f24] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Youtube className="w-4 h-4 text-rose-600" />
                <span>Roteiro YouTube In-Stream / Shorts (30s)</span>
              </h3>
              <button
                type="button"
                onClick={() =>
                  handleCopy(
                    `TÍTULO: ${activePack.youtubeAds.videoTitle}\n[0-5s] ${activePack.youtubeAds.hook0to5s}\n[5-20s] ${activePack.youtubeAds.body5to20s}\n[20-30s] ${activePack.youtubeAds.cta20to30s}`,
                    'yt-script',
                    'Roteiro YouTube'
                  )
                }
                className="text-[11px] font-bold text-[#1877f2] hover:underline cursor-pointer"
              >
                {copiedKey === 'yt-script' ? 'Copiado!' : 'Copiar roteiro'}
              </button>
            </div>
            <div className="space-y-2 text-xs">
              <div className="rounded-xl bg-white dark:bg-[#0b1936] border border-slate-200 dark:border-blue-500/20 p-3">
                <p className="text-[10px] font-extrabold uppercase text-rose-600 dark:text-rose-400">
                  0s a 5s · Gancho (antes do botão Pular)
                </p>
                <p className="text-slate-800 dark:text-slate-200 mt-1">
                  {activePack.youtubeAds.hook0to5s}
                </p>
              </div>
              <div className="rounded-xl bg-white dark:bg-[#0b1936] border border-slate-200 dark:border-blue-500/20 p-3">
                <p className="text-[10px] font-extrabold uppercase text-blue-600 dark:text-blue-400">
                  5s a 20s · Ficha e diferencial
                </p>
                <p className="text-slate-800 dark:text-slate-200 mt-1">
                  {activePack.youtubeAds.body5to20s}
                </p>
              </div>
              <div className="rounded-xl bg-white dark:bg-[#0b1936] border border-slate-200 dark:border-blue-500/20 p-3">
                <p className="text-[10px] font-extrabold uppercase text-emerald-600 dark:text-emerald-400">
                  20s a 30s · Chamada para ação
                </p>
                <p className="text-slate-800 dark:text-slate-200 mt-1">
                  {activePack.youtubeAds.cta20to30s}
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-blue-500/25 bg-slate-50 dark:bg-[#060f24] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Video className="w-4 h-4 text-sky-600" />
                <span>TikTok / Reels Vertical (9:16)</span>
              </h3>
              <button
                type="button"
                onClick={() =>
                  handleCopy(
                    `${activePack.tiktokAds.caption}\n\n${activePack.tiktokAds.hashtags.join(' ')}`,
                    'tt-caption',
                    'Legenda TikTok/Reels'
                  )
                }
                className="text-[11px] font-bold text-[#1877f2] hover:underline cursor-pointer"
              >
                {copiedKey === 'tt-caption' ? 'Copiado!' : 'Copiar legenda'}
              </button>
            </div>
            <div className="rounded-xl bg-white dark:bg-[#0b1936] border border-slate-200 dark:border-blue-500/20 p-3 text-xs space-y-1">
              <p className="text-[10px] font-extrabold uppercase text-sky-600 dark:text-sky-400">
                Direção de cena (2 primeiros segundos)
              </p>
              <p className="text-slate-800 dark:text-slate-200">{activePack.tiktokAds.sparkHook}</p>
            </div>
            <div className="rounded-xl bg-white dark:bg-[#0b1936] border border-slate-200 dark:border-blue-500/20 p-3 text-xs space-y-2">
              <p className="text-slate-800 dark:text-slate-200">{activePack.tiktokAds.caption}</p>
              <p className="text-[11px] font-bold text-blue-600 dark:text-blue-400">
                {activePack.tiktokAds.hashtags.join(' ')}
              </p>
            </div>
            {canOpenVideoStudio && (
              <button
                type="button"
                onClick={() => onOpenVideoStudio(primaryPhoto || undefined)}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-extrabold bg-[#1877f2] hover:bg-[#0f5fc8] text-white transition cursor-pointer"
              >
                <Video className="w-4 h-4" />
                <span>Abrir Estúdio de Vídeo com a Foto Selecionada</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: INSTANT ZERO-API PNG CREATIVE GENERATOR */}
      {activeStudioTab === 'creative' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-5 flex flex-col items-center justify-center rounded-2xl border border-slate-200 dark:border-blue-500/25 bg-slate-950 p-4 min-h-[340px]">
            {!primaryTruck ? (
              <p className="text-xs text-slate-400 font-semibold text-center">
                Selecione ao menos 1 veículo no catálogo ao lado para gerar o criativo PNG.
              </p>
            ) : creativeRendering ? (
              <div className="flex items-center gap-2 text-xs text-slate-300 font-bold">
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Montando criativo em alta resolução...</span>
              </div>
            ) : creativePreviewUrl ? (
              <img
                src={creativePreviewUrl}
                alt={`Criativo ${primaryTruck.titulo}`}
                className={`rounded-xl shadow-lg border border-white/15 object-contain ${
                  creativeFormat === 'stories_vertical' ? 'max-h-[420px]' : 'max-h-[340px]'
                }`}
              />
            ) : (
              <p className="text-xs text-slate-400">Prévia indisponível.</p>
            )}
          </div>

          <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-blue-500/25 bg-slate-50 dark:bg-[#060f24] p-4 space-y-4">
            <div>
              <h3 className="text-xs font-extrabold text-slate-900 dark:text-white">
                Gerador de Criativo PNG para Anúncio Pago (100% no navegador, sem API)
              </h3>
              <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                Baixe a imagem pronta em 1080px para subir direto no Meta Ads, Instagram ou Stories.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setCreativeFormat('feed_square')}
                className={`px-3 py-2.5 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                  creativeFormat === 'feed_square'
                    ? 'bg-[#1877f2] text-white border-[#1877f2]'
                    : 'bg-white dark:bg-[#0b1936] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-blue-500/25'
                }`}
              >
                1:1 Feed (1080×1080)
              </button>
              <button
                type="button"
                onClick={() => setCreativeFormat('stories_vertical')}
                className={`px-3 py-2.5 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                  creativeFormat === 'stories_vertical'
                    ? 'bg-[#1877f2] text-white border-[#1877f2]'
                    : 'bg-white dark:bg-[#0b1936] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-blue-500/25'
                }`}
              >
                9:16 Stories / Reels (1080×1920)
              </button>
            </div>

            <div className="space-y-2.5">
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  Selo superior (máx. 26 caracteres)
                </label>
                <input
                  type="text"
                  maxLength={26}
                  value={creativeBadge}
                  onChange={(e) => setCreativeBadge(e.target.value)}
                  className="w-full rounded-xl bg-white dark:bg-[#0b1936] border border-slate-200 dark:border-blue-500/30 px-3 py-2 text-xs font-bold text-slate-900 dark:text-white"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  Título principal na arte
                </label>
                <input
                  type="text"
                  value={creativeHeadline}
                  onChange={(e) => setCreativeHeadline(e.target.value)}
                  className="w-full rounded-xl bg-white dark:bg-[#0b1936] border border-slate-200 dark:border-blue-500/30 px-3 py-2 text-xs font-bold text-slate-900 dark:text-white"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  Texto do botão CTA na imagem
                </label>
                <input
                  type="text"
                  maxLength={48}
                  value={creativeCta}
                  onChange={(e) => setCreativeCta(e.target.value)}
                  className="w-full rounded-xl bg-white dark:bg-[#0b1936] border border-slate-200 dark:border-blue-500/30 px-3 py-2 text-xs font-bold text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <button
              type="button"
              disabled={!creativePreviewUrl || !primaryTruck}
              onClick={() => {
                if (!creativePreviewUrl || !primaryTruck) return;
                const slug = primaryTruck.titulo
                  .toLowerCase()
                  .replace(/[^a-z0-9]+/g, '-')
                  .slice(0, 32);
                const suffix = creativeFormat === 'stories_vertical' ? '9x16' : '1x1';
                triggerDataUrlDownload(creativePreviewUrl, `anuncio-${slug}-${suffix}.png`);
                onNotify('Criativo PNG baixado em alta resolução!', 'success');
              }}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-xs font-extrabold bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white shadow transition cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>
                Baixar Criativo PNG ({creativeFormat === 'stories_vertical' ? '1080×1920' : '1080×1080'})
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Footer Actions & Collapsible UTM Links */}
      <div className="pt-3 border-t border-slate-200 dark:border-blue-500/20 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setShowUtmDetails((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
          >
            <Link2 className="w-3.5 h-3.5 text-[#1877f2]" />
            <span>Links rastreáveis (UTM) por rede</span>
            {showUtmDetails ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadPlaybook}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-[#060f24] hover:bg-slate-200 dark:hover:bg-blue-950/60 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-blue-500/25 transition cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Baixar Playbook (.TXT)</span>
            </button>
            <button
              type="button"
              onClick={handleRegisterToHistory}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold bg-emerald-600 hover:bg-emerald-700 text-white transition cursor-pointer"
            >
              <BookmarkCheck className="w-3.5 h-3.5" />
              <span>Salvar no Histórico</span>
            </button>
          </div>
        </div>

        {showUtmDetails && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {(
              [
                ['meta', 'Meta Ads (FB/IG)'],
                ['google', 'Google Ads'],
                ['youtube', 'YouTube Ads'],
                ['tiktok', 'TikTok Ads'],
              ] as const
            ).map(([key, label]) => (
              <div
                key={key}
                className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/20 px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="text-[10px] font-extrabold uppercase text-slate-500 dark:text-slate-400">
                    {label}
                  </p>
                  <p className="text-[11px] font-mono text-slate-700 dark:text-slate-200 truncate">
                    {trackingUrls[key]}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy(trackingUrls[key], `utm-${key}`, `Link UTM ${label}`)}
                  className="shrink-0 p-1.5 rounded-lg bg-white dark:bg-[#0b1936] border border-slate-200 dark:border-blue-500/25 text-slate-700 dark:text-slate-200 hover:border-blue-400 cursor-pointer"
                  aria-label={`Copiar UTM ${label}`}
                >
                  {copiedKey === `utm-${key}` ? (
                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
