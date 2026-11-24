import React, { useMemo, useState } from 'react';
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
  Globe,
  TrendingUp,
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
  formatPaidAdsBriefTxt,
} from '../utils/paidAdsIntelligence';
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
}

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

export const PaidAdsIntelligencePanel: React.FC<PaidAdsIntelligencePanelProps> = ({
  selectedTrucks,
  allTrucks,
  campaignName,
  sitePhone,
  onNotify,
  onOpenVideoStudio,
  onRegisterCampaign,
}) => {
  const [scope, setScope] = useState<PaidAdsScope>(selectedTrucks.length > 0 ? 'veiculos' : 'portal');
  const [objective, setObjective] = useState<PaidAdsObjective>('leads_whatsapp');
  const [angle, setAngle] = useState<PaidAdsAngle>('abaixo_fipe');
  const [dailyBudgetBrl, setDailyBudgetBrl] = useState<number>(150);
  const [selectedStates, setSelectedStates] = useState<string[]>([]);
  const [activePlatformTab, setActivePlatformTab] = useState<PaidAdsPlatformKey>('meta');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiResult, setAiResult] = useState<PaidAdsAiCampaignResult | null>(null);

  const originUrl =
    typeof window !== 'undefined' && window.location.origin
      ? window.location.origin
      : 'https://caminhoesavenda.com';

  const effectiveVehicles = useMemo(
    () => (selectedTrucks.length > 0 ? selectedTrucks : allTrucks.filter((t) => !t.vendido).slice(0, 3)),
    [selectedTrucks, allTrucks]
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

  const toggleState = (uf: string) => {
    setSelectedStates((prev) => (prev.includes(uf) ? prev.filter((item) => item !== uf) : [...prev, uf]));
  };

  const handleCopy = async (text: string, key: string, label: string) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      }
      setCopiedKey(key);
      onNotify(`${label} copiado!`, 'success');
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      onNotify('Selecione o texto manualmente para copiar.', 'warning');
    }
  };

  const handleGeneratePaidAdsAi = async () => {
    setAiLoading(true);
    setAiError(null);

    const primaryImg = effectiveVehicles[0]?.imagens?.[0]?.image_url;
    const primaryImageDataUrl =
      primaryImg && /^data:image\/(?:jpeg|jpg|png|webp);base64,/i.test(primaryImg)
        ? primaryImg
        : undefined;

    const result = await generatePaidAdsCampaignWithAi({
      scope,
      objective,
      angle,
      dailyBudgetBrl,
      targetStates: selectedStates,
      campaignSlug: campaignName || 'caminhoes_a_venda',
      portalUrl: originUrl,
      whatsapp: sitePhone,
      vehicles:
        scope === 'veiculos' ? effectiveVehicles.slice(0, 6).map(summarizeTruckForPaidAds) : [],
      primaryImageDataUrl,
    });

    setAiLoading(false);

    if (result.error) {
      setAiError(result.error);
      onNotify(result.error, 'error');
      return;
    }

    if (
      result.strategySummary &&
      result.metaAds &&
      result.youtubeAds &&
      result.googleAds &&
      result.tiktokAds
    ) {
      setAiResult(result as PaidAdsAiCampaignResult);
      onNotify('Inteligência completa para Meta Ads, YouTube, Google e TikTok gerada!', 'success');
    } else {
      const fallbackErr = 'Resposta incompleta recebida da IA. Tente gerar novamente.';
      setAiError(fallbackErr);
      onNotify(fallbackErr, 'error');
    }
  };

  const handleDownloadMetaFeed = () => {
    const source = selectedTrucks.length > 0 ? selectedTrucks : allTrucks;
    if (source.length === 0) {
      onNotify('Nenhum anúncio no estoque para exportar.', 'warning');
      return;
    }
    const csv = buildMetaProductFeedCsv(source, originUrl);
    triggerTextDownload(csv, `meta-catalogo-dinamico-${source.length}-veiculos.csv`, 'text/csv;charset=utf-8;');
    onNotify(`Feed Dinâmico Meta Ads exportado (${source.length} veículos)!`, 'success');
  };

  const handleDownloadGoogleFeed = () => {
    const source = selectedTrucks.length > 0 ? selectedTrucks : allTrucks;
    if (source.length === 0) {
      onNotify('Nenhum anúncio no estoque para exportar.', 'warning');
      return;
    }
    const csv = buildGoogleVehicleFeedCsv(source, originUrl);
    triggerTextDownload(csv, `google-ads-feed-veiculos-${source.length}.csv`, 'text/csv;charset=utf-8;');
    onNotify(`Feed Google Ads exportado (${source.length} veículos)!`, 'success');
  };

  const handleDownloadPlaybookTxt = () => {
    if (!aiResult) return;
    const content = formatPaidAdsBriefTxt(plan, aiResult, trackingUrls);
    triggerTextDownload(content, `playbook-trafego-pago-${Date.now()}.txt`, 'text/plain;charset=utf-8;');
    onNotify('Playbook completo (.TXT) baixado!', 'success');
  };

  const handleSaveToHistory = () => {
    const summaryMsg = aiResult
      ? `[Meta/YT/Google Ads · R$ ${plan.dailyBudgetBrl}/dia] ${aiResult.metaAds.headline} | YT Hook: ${aiResult.youtubeAds.hook0to5s}`
      : `[Plano Tráfego Pago · R$ ${plan.dailyBudgetBrl}/dia] ${plan.regionLabel}`;
    onRegisterCampaign({
      nome: `${campaignName || 'Tráfego Pago'} (Meta · YouTube · Google)`,
      canal: 'trafego_pago',
      destinatarios_count: plan.dailyBudgetBrl * 45,
      mensagem: summaryMsg,
    });
    onNotify('Campanha de Tráfego Pago registrada no histórico!', 'success');
  };

  return (
    <section
      id="inteligencia-trafego-pago"
      aria-label="Inteligência de Anúncios Patrocinados para Facebook, YouTube e Google Ads"
      className="scroll-mt-28 bg-white dark:bg-[#0b162f] rounded-3xl border border-slate-200 dark:border-blue-500/30 p-5 sm:p-6 space-y-6 shadow-sm dark:shadow-none"
    >
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-blue-900/60">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#1877f2] to-purple-600 text-white flex items-center justify-center shrink-0 shadow-md">
            <TrendingUp className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#1877f2] dark:text-[#38bdf8]">
              Mídia Paga & Aquisição Multicanal
            </span>
            <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white">
              Inteligência para Anúncios no Facebook, YouTube, Google & TikTok
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 max-w-3xl">
              Gere roteiros anti-pulo para YouTube (0–5s), copies de Meta Ads (Feed/Reels), títulos exatos do Google Ads (30/90 chars), links UTM rastreados e feeds CSV dinâmicos de estoque.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            data-testid="export-meta-feed-btn"
            onClick={handleDownloadMetaFeed}
            className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-[#060f24] hover:bg-slate-200 dark:hover:bg-white/10 border border-slate-300 dark:border-blue-500/35 text-slate-800 dark:text-white text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-[#1877f2] dark:text-[#38bdf8]" />
            <span>Feed Meta Ads (.CSV)</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadGoogleFeed}
            className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-[#060f24] hover:bg-slate-200 dark:hover:bg-white/10 border border-slate-300 dark:border-blue-500/35 text-slate-800 dark:text-white text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-[#4ade80]" />
            <span>Feed Google Ads (.CSV)</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenVideoStudio(effectiveVehicles[0]?.imagens?.[0]?.image_url)}
            className="px-3.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer shadow-sm"
          >
            <Video className="w-3.5 h-3.5" />
            <span>Criar Vídeo Reels / Shorts</span>
          </button>
        </div>
      </div>

      {/* Configurator Controls */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Scope */}
        <div className="space-y-1.5">
          <label className="text-xs font-bold text-slate-700 dark:text-slate-200">
            O que deseja anunciar?
          </label>
          <div className="grid grid-cols-2 gap-1.5 bg-slate-100 dark:bg-[#060f24] p-1 rounded-xl border border-slate-200 dark:border-blue-500/25">
            <button
              type="button"
              onClick={() => setScope('veiculos')}
              className={`px-2.5 py-2 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                scope === 'veiculos'
                  ? 'bg-[#1877f2] text-white shadow'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Veículos ({effectiveVehicles.length})
            </button>
            <button
              type="button"
              onClick={() => setScope('portal')}
              className={`px-2.5 py-2 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                scope === 'portal'
                  ? 'bg-[#1877f2] text-white shadow'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Portal Completo
            </button>
          </div>
        </div>

        {/* Objective */}
        <div className="space-y-1.5">
          <label htmlFor="paid-ads-objective" className="text-xs font-bold text-slate-700 dark:text-slate-200">
            Objetivo da Campanha
          </label>
          <select
            id="paid-ads-objective"
            value={objective}
            onChange={(e) => setObjective(e.target.value as PaidAdsObjective)}
            className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2.5 text-xs font-semibold text-slate-900 dark:text-white cursor-pointer"
          >
            <option value="leads_whatsapp">Conversas & Leads no WhatsApp</option>
            <option value="trafego_catalogo">Tráfego Qualificado no Catálogo</option>
            <option value="video_views_youtube">Alcance & Views no YouTube / Reels</option>
            <option value="remarketing_fipe">Remarketing (Visitantes Abaixo da FIPE)</option>
          </select>
        </div>

        {/* Creative Angle */}
        <div className="space-y-1.5">
          <label htmlFor="paid-ads-angle" className="text-xs font-bold text-slate-700 dark:text-slate-200">
            Ângulo Persuasivo
          </label>
          <select
            id="paid-ads-angle"
            value={angle}
            onChange={(e) => setAngle(e.target.value as PaidAdsAngle)}
            className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2.5 text-xs font-semibold text-slate-900 dark:text-white cursor-pointer"
          >
            <option value="abaixo_fipe">Oportunidade Abaixo da Tabela FIPE</option>
            <option value="frota_revenda">Frotas, Procedência & Revenda Verificada</option>
            <option value="urgencia_feirao">Feirão Comercial & Entrega Imediata</option>
            <option value="institucional_portal">Captação Nacional do Portal</option>
          </select>
        </div>

        {/* Daily Budget */}
        <div className="space-y-1.5">
          <label htmlFor="paid-ads-budget" className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center justify-between">
            <span>Orçamento Diário Total</span>
            <span className="text-emerald-700 dark:text-[#4ade80] font-black tabular-nums">
              R$ {plan.monthlyEstimateBrl.toLocaleString('pt-BR')}/mês
            </span>
          </label>
          <input
            id="paid-ads-budget"
            type="number"
            min={20}
            max={50000}
            step={10}
            value={dailyBudgetBrl}
            onChange={(e) => setDailyBudgetBrl(Math.max(10, Number(e.target.value) || 50))}
            className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3.5 py-2.5 text-xs font-bold text-slate-900 dark:text-white tabular-nums"
          />
        </div>
      </div>

      {/* Regions filter + Launch AI button */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-slate-50 dark:bg-[#060f24] p-4 rounded-2xl border border-slate-200 dark:border-blue-500/20">
        <div className="space-y-2">
          <div className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
            <Globe className="w-3.5 h-3.5 text-[#1877f2] dark:text-[#38bdf8]" />
            <span>Segmentação Regional ({selectedStates.length === 0 ? 'Todo o Brasil' : selectedStates.join(', ')})</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedStates([])}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer transition ${
                selectedStates.length === 0
                  ? 'bg-[#1877f2] border-[#1877f2] text-white'
                  : 'bg-white dark:bg-[#0b162f] border-slate-200 dark:border-blue-500/25 text-slate-600 dark:text-slate-300'
              }`}
            >
              Brasil Todo
            </button>
            {MAJOR_FREIGHT_STATES.map((uf) => {
              const active = selectedStates.includes(uf);
              return (
                <button
                  key={uf}
                  type="button"
                  onClick={() => toggleState(uf)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer transition ${
                    active
                      ? 'bg-emerald-600 border-emerald-600 text-white'
                      : 'bg-white dark:bg-[#0b162f] border-slate-200 dark:border-blue-500/25 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {uf}
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          data-testid="generate-paid-ads-ai-btn"
          onClick={handleGeneratePaidAdsAi}
          disabled={aiLoading}
          className="px-5 py-3 rounded-2xl bg-gradient-to-r from-[#1877f2] to-purple-600 hover:brightness-110 disabled:opacity-60 text-white text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 transition cursor-pointer shadow-lg shrink-0"
        >
          {aiLoading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
          <span>
            {aiLoading
              ? 'Criando Campanha nas 4 Plataformas...'
              : 'Gerar Inteligência de Anúncios com IA Gemini'}
          </span>
        </button>
      </div>

      {/* Error State (explicit, never masked) */}
      {aiError && (
        <div
          role="alert"
          className="p-4 rounded-2xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-500/40 flex items-start gap-3 text-xs text-red-700 dark:text-red-200"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="font-extrabold">Não foi possível gerar os textos via IA</div>
            <p>{aiError}</p>
          </div>
        </div>
      )}

      {/* Deterministic Budget Split & UTM Tracking Links (always visible) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-7 space-y-3">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
            <Target className="w-4 h-4 text-[#1877f2] dark:text-[#38bdf8]" />
            <span>Distribuição Sugerida de Verba & Links UTM Rastreados</span>
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {plan.allocations.map((alloc) => {
              const utm = trackingUrls[alloc.platform];
              return (
                <div
                  key={alloc.platform}
                  className="p-3.5 rounded-2xl bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/20 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-slate-900 dark:text-white">{alloc.label}</span>
                    <span className="text-xs font-black text-emerald-700 dark:text-[#4ade80] tabular-nums">
                      {alloc.sharePercent}% · R$ {alloc.dailyBudgetBrl}/dia
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                    {alloc.formatFocus}
                  </p>
                  <div className="text-[11px] font-semibold text-[#1877f2] dark:text-[#38bdf8]">
                    Lance: {alloc.recommendedBidding}
                  </div>
                  <div className="pt-1 flex items-center gap-1.5">
                    <div className="flex-1 min-w-0 bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 rounded-lg px-2 py-1 text-[10px] font-mono text-slate-600 dark:text-slate-300 truncate">
                      {utm}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopy(utm, `utm-${alloc.platform}`, `Link UTM ${alloc.label}`)}
                      className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#0b162f] hover:bg-slate-100 dark:hover:bg-white/10 border border-slate-200 dark:border-blue-500/25 text-[11px] font-bold text-slate-700 dark:text-white inline-flex items-center gap-1 shrink-0 cursor-pointer"
                    >
                      {copiedKey === `utm-${alloc.platform}` ? (
                        <Check className="w-3 h-3 text-emerald-600 dark:text-[#4ade80]" />
                      ) : (
                        <Link2 className="w-3 h-3" />
                      )}
                      <span>UTM</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="xl:col-span-5 space-y-3">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-[#4ade80]" />
            <span>Checklist Técnico de Rastreamento & Negativação</span>
          </h3>
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/20 space-y-3">
            <ul className="space-y-1.5 text-[11px] text-slate-700 dark:text-slate-200 leading-relaxed">
              {plan.trackingChecklist.map((item, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="text-emerald-600 dark:text-[#4ade80] font-black">✓</span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
            <div className="pt-2 border-t border-slate-200 dark:border-blue-900/50 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                  Palavras-chave negativas obrigatórias (Google Ads):
                </span>
                <button
                  type="button"
                  onClick={() =>
                    handleCopy(plan.googleNegativeKeywords.join('\n'), 'neg-kw', 'Lista de negativas')
                  }
                  className="text-[11px] font-bold text-[#1877f2] dark:text-[#38bdf8] hover:underline cursor-pointer"
                >
                  Copiar lista
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {plan.googleNegativeKeywords.map((kw) => (
                  <span
                    key={kw}
                    className="px-2 py-0.5 rounded-md bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-500/30 text-[10px] font-mono font-bold text-red-700 dark:text-red-300"
                  >
                    {kw}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* AI Generated Platform Creatives */}
      {aiResult && (
        <div className="pt-4 border-t border-slate-200 dark:border-blue-900/60 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-purple-700 dark:text-[#c084fc]">
                Estratégia Criativa Gerada ({aiResult.model || 'gemini-4-hydrogen'}
                {aiResult.usedPhotoVision ? ' · Análise Visual da Foto' : ''})
              </span>
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                {aiResult.strategySummary.recommendedObjective}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                {aiResult.strategySummary.targetAudienceSummary}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadPlaybookTxt}
                className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-[#060f24] hover:bg-slate-200 dark:hover:bg-white/10 border border-slate-300 dark:border-blue-500/35 text-slate-800 dark:text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Baixar Playbook (.TXT)</span>
              </button>
              <button
                type="button"
                onClick={handleSaveToHistory}
                className="px-3.5 py-2 rounded-xl bg-[#16a34a] hover:bg-[#15803d] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shadow"
              >
                <Megaphone className="w-3.5 h-3.5" />
                <span>Registrar no Histórico</span>
              </button>
            </div>
          </div>

          {/* Platform Tabs */}
          <div
            role="tablist"
            aria-label="Plataformas de Tráfego Pago"
            className="flex flex-wrap gap-1.5 bg-slate-100 dark:bg-[#060f24] p-1.5 rounded-2xl border border-slate-200 dark:border-blue-500/25"
          >
            {(
              [
                { id: 'meta', label: 'Meta Ads (Facebook & Instagram)', icon: Megaphone },
                { id: 'youtube', label: 'YouTube Ads (In-Stream & Shorts)', icon: Youtube },
                { id: 'google', label: 'Google Ads (Pesquisa & PMax)', icon: Search },
                { id: 'tiktok', label: 'TikTok Ads (Feed 9:16)', icon: Video },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = activePlatformTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActivePlatformTab(tab.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                    active
                      ? 'bg-[#1877f2] text-white shadow'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white dark:hover:bg-white/5'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* META ADS TAB */}
          {activePlatformTab === 'meta' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/20 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                    Texto Principal — Variação A (Direta)
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopy(aiResult.metaAds.primaryText, 'meta-a', 'Texto Meta A')}
                    className="text-xs font-bold text-[#1877f2] dark:text-[#38bdf8] hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    {copiedKey === 'meta-a' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>Copiar</span>
                  </button>
                </div>
                <p className="text-xs text-slate-700 dark:text-slate-200 whitespace-pre-line leading-relaxed">
                  {aiResult.metaAds.primaryText}
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/20 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                    Texto Principal — Variação B (Prova & FIPE)
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopy(aiResult.metaAds.primaryTextAlt, 'meta-b', 'Texto Meta B')}
                    className="text-xs font-bold text-[#1877f2] dark:text-[#38bdf8] hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    {copiedKey === 'meta-b' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>Copiar</span>
                  </button>
                </div>
                <p className="text-xs text-slate-700 dark:text-slate-200 whitespace-pre-line leading-relaxed">
                  {aiResult.metaAds.primaryTextAlt}
                </p>
              </div>

              <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/20">
                  <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                    Título do Anúncio ({aiResult.metaAds.headline.length}/40)
                  </div>
                  <div className="text-xs font-black text-slate-900 dark:text-white mt-1">
                    {aiResult.metaAds.headline}
                  </div>
                </div>
                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/20">
                  <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                    Descrição do Link ({aiResult.metaAds.linkDescription.length}/30)
                  </div>
                  <div className="text-xs font-black text-slate-900 dark:text-white mt-1">
                    {aiResult.metaAds.linkDescription}
                  </div>
                </div>
                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/20">
                  <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Botão CTA Recomendado</div>
                  <div className="text-xs font-black text-emerald-700 dark:text-[#4ade80] mt-1">
                    {aiResult.metaAds.ctaButton}
                  </div>
                </div>
              </div>

              <div className="lg:col-span-2 p-3.5 rounded-2xl bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/20 flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200">Interesses Meta Ads:</span>
                {aiResult.metaAds.interests.map((item) => (
                  <span
                    key={item}
                    className="px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-950/70 border border-blue-200 dark:border-blue-500/30 text-[11px] font-semibold text-[#1877f2] dark:text-[#38bdf8]"
                  >
                    {item}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* YOUTUBE ADS TAB */}
          {activePlatformTab === 'youtube' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="p-4 rounded-2xl bg-red-50/70 dark:bg-red-950/30 border border-red-200 dark:border-red-500/35 space-y-1.5">
                  <span className="text-[11px] font-black uppercase tracking-wider text-red-700 dark:text-red-300">
                    0s – 5s · Gancho Anti-Pulo
                  </span>
                  <p className="text-xs text-slate-800 dark:text-slate-100 leading-relaxed">
                    {aiResult.youtubeAds.hook0to5s}
                  </p>
                </div>
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 space-y-1.5">
                  <span className="text-[11px] font-black uppercase tracking-wider text-[#1877f2] dark:text-[#38bdf8]">
                    5s – 20s · Prova & Ficha Técnica
                  </span>
                  <p className="text-xs text-slate-800 dark:text-slate-100 leading-relaxed">
                    {aiResult.youtubeAds.body5to20s}
                  </p>
                </div>
                <div className="p-4 rounded-2xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-500/35 space-y-1.5">
                  <span className="text-[11px] font-black uppercase tracking-wider text-emerald-700 dark:text-[#4ade80]">
                    20s – 30s · Chamada (CTA)
                  </span>
                  <p className="text-xs text-slate-800 dark:text-slate-100 leading-relaxed">
                    {aiResult.youtubeAds.cta20to30s}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/20">
                  <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Título YouTube In-Stream</div>
                  <div className="text-xs font-black text-slate-900 dark:text-white mt-1">
                    {aiResult.youtubeAds.videoTitle}
                  </div>
                </div>
                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/20">
                  <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Título YouTube Shorts</div>
                  <div className="text-xs font-black text-slate-900 dark:text-white mt-1">
                    {aiResult.youtubeAds.shortsTitle}
                  </div>
                </div>
                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/20">
                  <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Banner Complementar</div>
                  <div className="text-xs font-black text-slate-900 dark:text-white mt-1">
                    {aiResult.youtubeAds.companionBannerText}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/20">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-200">Canais & Tópicos Alvo:</span>
                  {aiResult.youtubeAds.targetingChannelsAndKeywords.map((kw) => (
                    <span
                      key={kw}
                      className="px-2.5 py-1 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-500/30 text-[11px] font-semibold text-red-700 dark:text-red-300"
                    >
                      {kw}
                    </span>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() =>
                    handleCopy(
                      `[0-5s] ${aiResult.youtubeAds.hook0to5s}\n[5-20s] ${aiResult.youtubeAds.body5to20s}\n[20-30s] ${aiResult.youtubeAds.cta20to30s}`,
                      'yt-script',
                      'Roteiro YouTube'
                    )
                  }
                  className="text-xs font-bold text-[#1877f2] dark:text-[#38bdf8] hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  {copiedKey === 'yt-script' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>Copiar Roteiro Completo</span>
                </button>
              </div>
            </div>
          )}

          {/* GOOGLE ADS TAB */}
          {activePlatformTab === 'google' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/20 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                    Títulos Responsivos (máx. 30 chars)
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      handleCopy(aiResult.googleAds.headlines.join('\n'), 'gg-heads', 'Títulos Google Ads')
                    }
                    className="text-xs font-bold text-[#1877f2] dark:text-[#38bdf8] hover:underline cursor-pointer"
                  >
                    Copiar todos
                  </button>
                </div>
                <div className="space-y-1.5">
                  {aiResult.googleAds.headlines.map((h, i) => (
                    <div
                      key={i}
                      className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/20 text-xs"
                    >
                      <span className="font-bold text-slate-900 dark:text-white">{h}</span>
                      <span className="text-[10px] font-mono text-emerald-700 dark:text-[#4ade80] shrink-0">
                        {h.length}/30
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/20 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                    Descrições (máx. 90 chars) & Palavras-chave Exatas
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      handleCopy(aiResult.googleAds.descriptions.join('\n'), 'gg-desc', 'Descrições Google Ads')
                    }
                    className="text-xs font-bold text-[#1877f2] dark:text-[#38bdf8] hover:underline cursor-pointer"
                  >
                    Copiar descrições
                  </button>
                </div>
                <div className="space-y-1.5">
                  {aiResult.googleAds.descriptions.map((d, i) => (
                    <div
                      key={i}
                      className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/20 text-xs"
                    >
                      <span className="text-slate-700 dark:text-slate-200">{d}</span>
                      <span className="text-[10px] font-mono text-emerald-700 dark:text-[#4ade80] shrink-0">
                        {d.length}/90
                      </span>
                    </div>
                  ))}
                </div>
                <div className="pt-2 flex flex-wrap gap-1.5">
                  {aiResult.googleAds.keywordsExact.map((kw) => (
                    <span
                      key={kw}
                      className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-500/30 text-[11px] font-mono text-emerald-700 dark:text-[#4ade80]"
                    >
                      {kw}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TIKTOK ADS TAB */}
          {activePlatformTab === 'tiktok' && (
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/20 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                  Criativo Spark Ads / Feed Vertical 9:16
                </span>
                <button
                  type="button"
                  onClick={() =>
                    handleCopy(
                      `${aiResult.tiktokAds.caption}\n\n${aiResult.tiktokAds.hashtags.join(' ')}`,
                      'tt-copy',
                      'Legenda TikTok Ads'
                    )
                  }
                  className="text-xs font-bold text-[#1877f2] dark:text-[#38bdf8] hover:underline flex items-center gap-1 cursor-pointer"
                >
                  {copiedKey === 'tt-copy' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>Copiar Legenda</span>
                </button>
              </div>
              <div className="text-xs text-slate-700 dark:text-slate-200">
                <strong className="text-slate-900 dark:text-white">Gancho visual nos 2 primeiros segundos: </strong>
                {aiResult.tiktokAds.sparkHook}
              </div>
              <p className="text-xs text-slate-700 dark:text-slate-200 whitespace-pre-line">
                {aiResult.tiktokAds.caption}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {aiResult.tiktokAds.hashtags.map((h) => (
                  <span
                    key={h}
                    className="px-2.5 py-1 rounded-lg bg-slate-200/70 dark:bg-white/10 text-[11px] font-bold text-slate-800 dark:text-slate-200"
                  >
                    {h}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
