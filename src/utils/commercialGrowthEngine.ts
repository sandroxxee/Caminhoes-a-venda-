import type { TruckItem } from '../types';
import type {
  ConnectedAccountStatus,
  DistributionTaskItem,
  MultichannelPlacementId,
  MultichannelPlatformId,
  PaidCampaignConfig,
} from './multichannelEngine';
import type { ChannelAttributionEvent } from './channelAttribution';
import type { ListingMetricEvent } from './listingMetricsStore';
import { evaluateQualityScore, analyzePriceIntelligence } from './intelligenceCenter';
import { validateTruckDistributionEligibility } from './multichannelQueueHelpers';

export type TruthDataClassification =
  | 'observado'
  | 'estimativa'
  | 'recomendacao_ia'
  | 'resultado_confirmado';

export type GoalStatus = 'atingida' | 'em_progresso' | 'atencao' | 'nao_iniciada';

export interface DailyGoalItem {
  id:
    | 'anuncios_divulgados'
    | 'publicacoes_facebook'
    | 'publicacoes_instagram'
    | 'stories_reels'
    | 'compartilhamentos_assistidos'
    | 'anuncios_preparados'
    | 'campanhas_realizadas'
    | 'cliques_marketplace'
    | 'leads_contatos'
    | 'alcance_engajamento';
  label: string;
  unit: string;
  objetivo: number;
  realizado: number;
  percentual: number;
  pendencias: number;
  horarioRecomendado: string;
  status: GoalStatus;
  classification: TruthDataClassification;
  metricAvailability: 'observado' | 'parcial_sem_api';
  basisNote: string;
}

export interface DailyGoalEvolutionPoint {
  date: string;
  scope: 'admin' | string;
  publishedTotal: number;
  targetTotal: number;
  completionPct: number;
  clicks: number;
  leads: number;
}

export interface DailyGoalsReport {
  date: string;
  scope: 'admin' | 'seller';
  ownerUid?: string;
  goals: DailyGoalItem[];
  overallCompletionPct: number;
  metCount: number;
  pendingCount: number;
  evolutionHistory: DailyGoalEvolutionPoint[];
}

export type FormatBucket = 'feed' | 'video' | 'reel' | 'story' | 'mensagem';

export interface BestTimeSlot {
  id: string;
  platformId: MultichannelPlatformId;
  platformLabel: string;
  format: FormatBucket;
  weekday: number;
  weekdayLabel: string;
  hour: number;
  timeLabel: string;
  score: number;
  confidence: 'alta' | 'media' | 'estimativa_inicial';
  classification: TruthDataClassification;
  observedEvents: number;
  observedConversions: number;
  reason: string;
}

export interface SmartCalendarEntry {
  id: string;
  date: string;
  weekdayLabel: string;
  timeLabel: string;
  scheduledAtIso: string;
  truckId: string;
  truckTitle: string;
  platformId: MultichannelPlatformId;
  placementId: MultichannelPlacementId;
  format: FormatBucket;
  classification: TruthDataClassification;
  priorityScore: number;
  reason: string;
}

export interface BestTimeAnalysis {
  hasSufficientObservedHistory: boolean;
  observedEventCount: number;
  recommendedSlots: BestTimeSlot[];
  lowPerformanceHours: Array<{
    hour: number;
    timeLabel: string;
    classification: TruthDataClassification;
    reason: string;
  }>;
  abTestSuggestions: Array<{
    id: string;
    platformId: MultichannelPlatformId;
    format: FormatBucket;
    hypothesis: string;
    slotA: string;
    slotB: string;
  }>;
  smartCalendar: SmartCalendarEntry[];
}

export interface CommercialSelectionCandidate {
  truckId: string;
  titulo: string;
  marca: string;
  categoria: string;
  cidade: string;
  estado: string;
  preco: number;
  imageUrl?: string;
  userId?: string;
  priorityScore: number;
  qualityScore: number;
  pricePosition: 'competitivo' | 'acima_media' | 'alerta_irreal' | 'sem_referencia';
  regionalDemandScore: number;
  views30d: number;
  whatsappClicks30d: number;
  attributionClicks30d: number;
  hoursSinceLastBroadcast: number | null;
  inCooldown: boolean;
  recommendedPlacements: MultichannelPlacementId[];
  reasons: string[];
}

export interface ContinuousLearningReport {
  classificationSummary: {
    observedCount: number;
    estimatedCount: number;
    recommendationsCount: number;
    confirmedResultsCount: number;
  };
  topVehicles: Array<{
    truckId: string;
    title: string;
    publishedCount: number;
    clicks: number;
    leads: number;
    conversionRatePct: number;
    classification: TruthDataClassification;
  }>;
  topCategories: Array<{
    category: string;
    activeCount: number;
    views: number;
    whatsappClicks: number;
    classification: TruthDataClassification;
  }>;
  topChannels: Array<{
    channel: string;
    publishedCount: number;
    visits: number;
    leads: number;
    classification: TruthDataClassification;
  }>;
  topFormats: Array<{
    format: FormatBucket;
    publishedCount: number;
    failedCount: number;
    successRatePct: number;
    classification: TruthDataClassification;
  }>;
  topHours: Array<{
    hour: number;
    timeLabel: string;
    interactions: number;
    conversions: number;
    classification: TruthDataClassification;
  }>;
  topCampaigns: Array<{
    campaignId: string;
    campaignName: string;
    platformId: MultichannelPlatformId;
    status: string;
    budgetBrl: number;
    classification: TruthDataClassification;
  }>;
  insights: Array<{
    id: string;
    classification: TruthDataClassification;
    title: string;
    detail: string;
  }>;
}

const WEEKDAY_LABELS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

const PLATFORM_DISPLAY_NAMES: Record<string, string> = {
  facebook_organic: 'Facebook Business',
  instagram_organic: 'Instagram Profissional',
  whatsapp: 'WhatsApp',
  youtube: 'YouTube',
  mercado_livre: 'Mercado Livre',
  meta_ads: 'Meta Ads',
  google_ads: 'Google Ads',
  video_curto: 'TikTok / Kwai',
  classificados: 'OLX / Webmotors',
  social_extra: 'Telegram / E-mail',
};

export function placementToFormat(placementId: MultichannelPlacementId): FormatBucket {
  if (placementId.includes('reels') || placementId === 'tiktok_video' || placementId === 'kwai_video') {
    return 'reel';
  }
  if (placementId.includes('stories') || placementId === 'whatsapp_status') {
    return 'story';
  }
  if (placementId.includes('youtube')) {
    return placementId === 'youtube_shorts' ? 'reel' : 'video';
  }
  if (placementId.includes('whatsapp') || placementId === 'telegram_broadcast' || placementId === 'email_comercial') {
    return 'mensagem';
  }
  return 'feed';
}

function getDateKeyInSaoPaulo(isoOrDate: Date | string): string {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(d.getTime())) return new Date().toISOString().slice(0, 10);
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Sao_Paulo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(d);
  } catch {
    return d.toISOString().slice(0, 10);
  }
}

function getSaoPauloHourAndWeekday(isoOrDate: Date | string): { hour: number; weekday: number } {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(d.getTime())) return { hour: 9, weekday: 1 };
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Sao_Paulo',
      hour: '2-digit',
      weekday: 'short',
      hour12: false,
    }).formatToParts(d);
    const hourPart = parts.find((p) => p.type === 'hour')?.value || '9';
    const wdPart = parts.find((p) => p.type === 'weekday')?.value || 'Mon';
    const hour = Math.max(0, Math.min(23, Number.parseInt(hourPart, 10) % 24));
    const map: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
    return { hour, weekday: map[wdPart] ?? d.getDay() };
  } catch {
    return { hour: d.getHours(), weekday: d.getDay() };
  }
}

export function isTruckEligibleForPromotion(truck: TruckItem): boolean {
  return validateTruckDistributionEligibility(truck, { uid: truck.user_id || 'system', role: 'admin' }).ok;
}

export function computeDailyGoalsSnapshot(params: {
  scope: 'admin' | 'seller';
  ownerUid?: string;
  activeTrucks: TruckItem[];
  distributions: DistributionTaskItem[];
  paidCampaigns: PaidCampaignConfig[];
  attributionEvents: ChannelAttributionEvent[];
  metricEvents: ListingMetricEvent[];
  accounts: ConnectedAccountStatus[];
  sellerPlanMeta?: { autoDestaque?: boolean; listingLimit?: number; maxDailyMultiplier?: number };
  targetOverrides?: Partial<Record<DailyGoalItem['id'], number>>;
  evolutionHistory?: DailyGoalEvolutionPoint[];
  now?: Date;
}): DailyGoalsReport {
  const now = params.now ?? new Date();
  const todayKey = getDateKeyInSaoPaulo(now);
  const eligibleTrucks = params.activeTrucks.filter(isTruckEligibleForPromotion);
  const eligibleCount = eligibleTrucks.length;

  const fbConnected = params.accounts.some((a) => a.providerId === 'facebook_business' && a.connected);
  const igConnected = params.accounts.some((a) => a.providerId === 'instagram_professional' && a.connected);
  const connectedCount = params.accounts.filter((a) => a.connected).length;

  const isSeller = params.scope === 'seller';
  const planFactor = params.sellerPlanMeta?.autoDestaque ? 1.35 : 1;
  const scaleFactor = isSeller ? Math.max(1, Math.min(4, Math.ceil(eligibleCount / 2))) : Math.max(2, Math.min(12, Math.ceil(eligibleCount / 4)));

  const override = (id: DailyGoalItem['id'], computed: number): number => {
    const raw = params.targetOverrides?.[id];
    if (typeof raw === 'number' && Number.isFinite(raw) && raw >= 0) return Math.round(raw);
    return Math.max(0, Math.round(computed));
  };

  const publishedToday = params.distributions.filter(
    (d) => d.status === 'publicado' && getDateKeyInSaoPaulo(d.publishedAt || d.updatedAt) === todayKey
  );
  const preparedToday = params.distributions.filter(
    (d) => getDateKeyInSaoPaulo(d.createdAt) === todayKey
  );
  const fbPublishedToday = publishedToday.filter((d) => d.platformId === 'facebook_organic').length;
  const igPublishedToday = publishedToday.filter((d) => d.platformId === 'instagram_organic').length;
  const storiesReelsToday = publishedToday.filter((d) => {
    const fmt = placementToFormat(d.placementId);
    return fmt === 'story' || fmt === 'reel';
  }).length;
  const assistedToday = publishedToday.filter((d) => d.executionMode === 'manual_assistido').length;
  const campaignsToday = params.paidCampaigns.filter(
    (c) => c.status !== 'reprovado' && getDateKeyInSaoPaulo(c.updatedAt || c.createdAt) === todayKey
  ).length;

  const utmClicksToday = params.attributionEvents.filter(
    (e) => e.eventType === 'utm_visit' && getDateKeyInSaoPaulo(e.timestamp) === todayKey
  ).length;
  const detailViewsToday = params.metricEvents.filter(
    (e) => e.event_type === 'detail_view' && getDateKeyInSaoPaulo(e.created_at) === todayKey
  ).length;
  const clicksTotalToday = utmClicksToday + detailViewsToday;

  const leadsToday =
    params.attributionEvents.filter(
      (e) =>
        (e.eventType === 'whatsapp_click' || e.eventType === 'lead_submitted') &&
        getDateKeyInSaoPaulo(e.timestamp) === todayKey
    ).length +
    params.metricEvents.filter(
      (e) => e.event_type === 'whatsapp_click' && getDateKeyInSaoPaulo(e.created_at) === todayKey
    ).length;

  const goalDefs: Array<Omit<DailyGoalItem, 'percentual' | 'pendencias' | 'status'>> = [
    {
      id: 'anuncios_divulgados',
      label: 'Anúncios divulgados hoje',
      unit: 'pub',
      objetivo: eligibleCount === 0 ? 0 : override('anuncios_divulgados', Math.min(eligibleCount * 2, Math.round(scaleFactor * planFactor + connectedCount * 0.5))),
      realizado: publishedToday.length,
      horarioRecomendado: '08:30 · 12:15 · 18:30',
      classification: 'resultado_confirmado',
      metricAvailability: 'observado',
      basisNote: `Baseado em ${eligibleCount} anúncio(s) elegível(is) e ${connectedCount} canal(is) conectado(s).`,
    },
    {
      id: 'publicacoes_facebook',
      label: 'Publicações no Facebook',
      unit: 'posts',
      objetivo: eligibleCount === 0 ? 0 : override('publicacoes_facebook', Math.max(1, Math.min(eligibleCount, Math.ceil(scaleFactor * (fbConnected ? 1 : 0.6))))),
      realizado: fbPublishedToday,
      horarioRecomendado: '09:00 · 18:00',
      classification: 'resultado_confirmado',
      metricAvailability: 'observado',
      basisNote: fbConnected
        ? 'API Facebook Business conectada; meta calibrada por estoque ativo.'
        : 'Via fila assistida Meta Business Suite (API oficial ainda desconectada).',
    },
    {
      id: 'publicacoes_instagram',
      label: 'Publicações no Instagram',
      unit: 'posts',
      objetivo: eligibleCount === 0 ? 0 : override('publicacoes_instagram', Math.max(1, Math.min(eligibleCount, Math.ceil(scaleFactor * (igConnected ? 1 : 0.5))))),
      realizado: igPublishedToday,
      horarioRecomendado: '12:00 · 19:00',
      classification: 'resultado_confirmado',
      metricAvailability: 'observado',
      basisNote: igConnected
        ? 'Instagram Graph API conectado; respeitando limite diário da plataforma.'
        : 'Via compositor assistido Instagram (API oficial ainda desconectada).',
    },
    {
      id: 'stories_reels',
      label: 'Stories & Reels publicados',
      unit: 'itens',
      objetivo: eligibleCount === 0 ? 0 : override('stories_reels', Math.max(1, Math.min(eligibleCount, Math.ceil(scaleFactor * 0.75)))),
      realizado: storiesReelsToday,
      horarioRecomendado: '11:30 · 17:30',
      classification: 'resultado_confirmado',
      metricAvailability: 'observado',
      basisNote: 'Considera formatos 9:16 com link/CTA para estoque ativo.',
    },
    {
      id: 'compartilhamentos_assistidos',
      label: 'Compartilhamentos assistidos confirmados',
      unit: 'ações',
      objetivo: eligibleCount === 0 ? 0 : override('compartilhamentos_assistidos', Math.max(1, Math.ceil(scaleFactor * 0.8))),
      realizado: assistedToday,
      horarioRecomendado: '10:00 · 15:30',
      classification: 'resultado_confirmado',
      metricAvailability: 'observado',
      basisNote: 'Conta apenas compartilhamentos confirmados pelo operador após envio.',
    },
    {
      id: 'anuncios_preparados',
      label: 'Anúncios preparados na fila',
      unit: 'itens',
      objetivo: eligibleCount === 0 ? 0 : override('anuncios_preparados', Math.max(2, Math.min(eligibleCount * 2, scaleFactor * 2))),
      realizado: preparedToday.length,
      horarioRecomendado: '07:45',
      classification: 'observado',
      metricAvailability: 'observado',
      basisNote: 'Peças com copy, hashtags e formato gerados e prontos para disparo.',
    },
    {
      id: 'cliques_marketplace',
      label: 'Cliques & visitas no marketplace',
      unit: 'cliques',
      objetivo: eligibleCount === 0 ? 0 : override('cliques_marketplace', Math.max(5, Math.round(eligibleCount * 3 * planFactor))),
      realizado: clicksTotalToday,
      horarioRecomendado: 'Todo o dia (picos 12h e 19h)',
      classification: 'observado',
      metricAvailability: 'observado',
      basisNote: 'Soma real de visitas UTM rastreadas e visualizações deduplicadas de anúncios.',
    },
    {
      id: 'leads_contatos',
      label: 'Leads & cliques no WhatsApp',
      unit: 'contatos',
      objetivo: eligibleCount === 0 ? 0 : override('leads_contatos', Math.max(1, Math.ceil(eligibleCount * 0.5))),
      realizado: leadsToday,
      horarioRecomendado: '08:00–20:00',
      classification: 'resultado_confirmado',
      metricAvailability: 'observado',
      basisNote: 'Contatos comerciais e cliques reais no botão WhatsApp rastreados no servidor.',
    },
  ];

  if (!isSeller) {
    goalDefs.splice(6, 0, {
      id: 'campanhas_realizadas',
      label: 'Campanhas gerenciadas / ativas',
      unit: 'camp',
      objetivo: eligibleCount === 0 ? 0 : override('campanhas_realizadas', Math.max(1, Math.ceil(eligibleCount / 10))),
      realizado: campaignsToday,
      horarioRecomendado: '09:30',
      classification: 'observado',
      metricAvailability: 'observado',
      basisNote: 'Campanhas registradas ou atualizadas com orçamento e confirmação do admin.',
    });
  }

  // Alcance & engajamento externos: só reportar números reais quando houver dados reais de API social;
  // enquanto métricas externas de impressões não chegam via webhook/Insights API, reportar 0 com aviso transparente.
  const externalReachAvailable = fbConnected || igConnected;
  goalDefs.push({
    id: 'alcance_engajamento',
    label: 'Interações & alcance rastreado',
    unit: 'ev',
    objetivo: eligibleCount === 0 ? 0 : override('alcance_engajamento', Math.max(10, eligibleCount * 4)),
    realizado: clicksTotalToday + leadsToday,
    horarioRecomendado: '12:00 · 19:00',
    classification: 'observado',
    metricAvailability: externalReachAvailable ? 'observado' : 'parcial_sem_api',
    basisNote: externalReachAvailable
      ? 'Baseado em interações reais medidas no portal + contas sociais conectadas.'
      : 'Impressões nativas das redes exigem API Meta/Google conectada; medindo apenas cliques/leads reais no marketplace.',
  });

  const goals: DailyGoalItem[] = goalDefs.map((g) => {
    const objetivo = Math.max(0, g.objetivo);
    const realizado = Math.max(0, g.realizado);
    const percentual =
      objetivo === 0 ? 100 : Math.min(100, Math.round((realizado / objetivo) * 100));
    const pendencias = Math.max(0, objetivo - realizado);
    let status: GoalStatus = 'nao_iniciada';
    if (objetivo === 0 || realizado >= objetivo) status = 'atingida';
    else if (realizado > 0) status = percentual >= 50 ? 'em_progresso' : 'atencao';
    else status = now.getHours() >= 14 ? 'atencao' : 'nao_iniciada';

    return {
      ...g,
      objetivo,
      realizado,
      percentual,
      pendencias,
      status,
    };
  });

  const activeGoals = goals.filter((g) => g.objetivo > 0);
  const overallCompletionPct =
    activeGoals.length === 0
      ? 100
      : Math.round(
          activeGoals.reduce((acc, g) => acc + g.percentual, 0) / activeGoals.length
        );

  return {
    date: todayKey,
    scope: params.scope,
    ownerUid: params.ownerUid,
    goals,
    overallCompletionPct,
    metCount: goals.filter((g) => g.status === 'atingida').length,
    pendingCount: goals.filter((g) => g.status !== 'atingida').length,
    evolutionHistory: (params.evolutionHistory || []).slice(-14),
  };
}

export function rankTrucksForBroadcast(params: {
  trucks: TruckItem[];
  distributions: DistributionTaskItem[];
  attributionEvents: ChannelAttributionEvent[];
  metricEvents: ListingMetricEvent[];
  accounts: ConnectedAccountStatus[];
  cooldownHours?: number;
  now?: Date;
}): CommercialSelectionCandidate[] {
  const now = params.now ?? new Date();
  const cooldownMs = Math.max(1, params.cooldownHours ?? 24) * 3_600_000;
  const cutoff30d = now.getTime() - 30 * 86_400_000;

  const eligible = params.trucks.filter(isTruckEligibleForPromotion);
  const categoryDemand = new Map<string, number>();
  const stateDemand = new Map<string, number>();
  const viewsByTruck = new Map<string, number>();
  const waByTruck = new Map<string, number>();
  const attrByTruck = new Map<string, number>();

  const truckIndex = new Map(params.trucks.map((t) => [t.id, t]));

  for (const ev of params.metricEvents) {
    const ts = Date.parse(ev.created_at);
    if (!Number.isFinite(ts) || ts < cutoff30d) continue;
    if (ev.event_type === 'detail_view') {
      viewsByTruck.set(ev.truck_id, (viewsByTruck.get(ev.truck_id) || 0) + 1);
    } else if (ev.event_type === 'whatsapp_click') {
      waByTruck.set(ev.truck_id, (waByTruck.get(ev.truck_id) || 0) + 1);
    }
    const t = truckIndex.get(ev.truck_id);
    if (t) {
      const cat = String(t.perfil || 'caminhoes');
      const uf = String(t.estado || 'BR');
      const weight = ev.event_type === 'whatsapp_click' ? 3 : 1;
      categoryDemand.set(cat, (categoryDemand.get(cat) || 0) + weight);
      stateDemand.set(uf, (stateDemand.get(uf) || 0) + weight);
    }
  }

  for (const ev of params.attributionEvents) {
    const ts = Date.parse(ev.timestamp);
    if (!Number.isFinite(ts) || ts < cutoff30d || !ev.truckId) continue;
    attrByTruck.set(ev.truckId, (attrByTruck.get(ev.truckId) || 0) + 1);
  }

  const lastPublishedByTruck = new Map<string, number>();
  for (const d of params.distributions) {
    if (d.status !== 'publicado') continue;
    const ts = Date.parse(d.publishedAt || d.updatedAt);
    if (!Number.isFinite(ts)) continue;
    const prev = lastPublishedByTruck.get(d.truckId) || 0;
    if (ts > prev) lastPublishedByTruck.set(d.truckId, ts);
  }

  const fbReady = params.accounts.some((a) => a.providerId === 'facebook_business' && a.connected);
  const igReady = params.accounts.some((a) => a.providerId === 'instagram_professional' && a.connected);

  const ranked: CommercialSelectionCandidate[] = eligible.map((t) => {
    const q = evaluateQualityScore(t);
    const pInfo = analyzePriceIntelligence(t, eligible);
    const views = viewsByTruck.get(t.id) || 0;
    const waClicks = waByTruck.get(t.id) || 0;
    const attrClicks = attrByTruck.get(t.id) || 0;

    const catDemand = categoryDemand.get(String(t.perfil || 'caminhoes')) || 0;
    const ufDemand = stateDemand.get(String(t.estado || 'BR')) || 0;
    const regionalDemandScore = Math.min(20, Math.round((catDemand + ufDemand) * 0.8));

    const lastTs = lastPublishedByTruck.get(t.id);
    const msSince = lastTs ? now.getTime() - lastTs : null;
    const hoursSince = msSince !== null ? Math.round((msSince / 3_600_000) * 10) / 10 : null;
    const inCooldown = msSince !== null && msSince < cooldownMs;

    let priceScore = 8;
    let pricePosition: CommercialSelectionCandidate['pricePosition'] = 'sem_referencia';
    if (pInfo.classification === 'preco_competitivo' || pInfo.classification === 'possivel_oportunidade') {
      priceScore = 18;
      pricePosition = 'competitivo';
    } else if (pInfo.classification === 'acima_referencias') {
      priceScore = 5;
      pricePosition = 'acima_media';
    } else if (pInfo.classification === 'preco_suspeito') {
      priceScore = 0;
      pricePosition = 'alerta_irreal';
    }

    const freshnessBonus = hoursSince === null ? 18 : hoursSince >= 72 ? 15 : hoursSince >= 24 ? 10 : -20;
    const engagementBonus = Math.min(16, views * 0.5 + waClicks * 3 + attrClicks * 2);
    const featureBonus = t.destaque ? 8 : 0;
    const availabilityConfirmed = t.confirmado_em ? 5 : 0;

    const rawScore =
      q.score * 0.35 +
      priceScore +
      regionalDemandScore +
      freshnessBonus +
      engagementBonus +
      featureBonus +
      availabilityConfirmed;
    const priorityScore = Math.max(0, Math.min(100, Math.round(rawScore)));

    const reasons: string[] = [];
    if (q.score >= 75) reasons.push(`Alta qualidade (${q.score}/100)`);
    if (pricePosition === 'competitivo') reasons.push('Preço competitivo vs categoria/FIPE');
    if (hoursSince === null) reasons.push('Ainda não divulgado nas redes');
    else if (inCooldown) reasons.push(`Em intervalo de descanso (divulgado há ${hoursSince}h)`);
    else reasons.push(`Pronto para rodízio (${hoursSince}h desde última divulgação)`);
    if (waClicks > 0) reasons.push(`${waClicks} contato(s) WhatsApp nos últimos 30d`);
    if (t.destaque) reasons.push('Destaque ativo');

    const placements: MultichannelPlacementId[] = [];
    if (fbReady || placements.length === 0) placements.push('facebook_feed');
    if (igReady || placements.length < 2) placements.push('instagram_feed');
    placements.push('whatsapp_comercial');
    if ((t.imagens?.length || 0) >= 2) placements.push('instagram_stories');

    return {
      truckId: t.id,
      titulo: t.titulo,
      marca: t.marca,
      categoria: t.perfil,
      cidade: t.cidade,
      estado: t.estado,
      preco: t.preco,
      imageUrl: t.imagens?.[0]?.image_url,
      userId: t.user_id,
      priorityScore,
      qualityScore: q.score,
      pricePosition,
      regionalDemandScore,
      views30d: views,
      whatsappClicks30d: waClicks,
      attributionClicks30d: attrClicks,
      hoursSinceLastBroadcast: hoursSince,
      inCooldown,
      recommendedPlacements: placements,
      reasons,
    };
  });

  return ranked.sort((a, b) => {
    if (a.inCooldown !== b.inCooldown) return a.inCooldown ? 1 : -1;
    return b.priorityScore - a.priorityScore;
  });
}

export function analyzeBestTimesAndCalendar(params: {
  distributions: DistributionTaskItem[];
  attributionEvents: ChannelAttributionEvent[];
  metricEvents: ListingMetricEvent[];
  rankedTrucks: CommercialSelectionCandidate[];
  accounts: ConnectedAccountStatus[];
  now?: Date;
}): BestTimeAnalysis {
  const now = params.now ?? new Date();
  const bucketMap = new Map<
    string,
    {
      platformId: MultichannelPlatformId;
      format: FormatBucket;
      weekday: number;
      hour: number;
      events: number;
      conversions: number;
    }
  >();

  const bump = (
    platformId: MultichannelPlatformId,
    format: FormatBucket,
    iso: string,
    isConversion: boolean
  ) => {
    const { hour, weekday } = getSaoPauloHourAndWeekday(iso);
    const key = `${platformId}|${format}|${weekday}|${hour}`;
    const cur = bucketMap.get(key) || {
      platformId,
      format,
      weekday,
      hour,
      events: 0,
      conversions: 0,
    };
    cur.events += 1;
    if (isConversion) cur.conversions += 1;
    bucketMap.set(key, cur);
  };

  let observedEventCount = 0;

  for (const d of params.distributions) {
    if (d.status !== 'publicado') continue;
    const fmt = placementToFormat(d.placementId);
    bump(d.platformId, fmt, d.publishedAt || d.updatedAt, false);
    observedEventCount += 1;
  }

  for (const ev of params.attributionEvents) {
    const src = ev.utmSource.toLowerCase();
    let platformId: MultichannelPlatformId = 'facebook_organic';
    if (src.includes('instagram')) platformId = 'instagram_organic';
    else if (src.includes('whatsapp')) platformId = 'whatsapp';
    else if (src.includes('youtube')) platformId = 'youtube';
    else if (src.includes('google')) platformId = 'google_ads';
    else if (src.includes('telegram')) platformId = 'social_extra';

    const med = ev.utmMedium.toLowerCase();
    const fmt: FormatBucket = med.includes('story')
      ? 'story'
      : med.includes('reel')
        ? 'reel'
        : med.includes('video')
          ? 'video'
          : platformId === 'whatsapp'
            ? 'mensagem'
            : 'feed';

    bump(
      platformId,
      fmt,
      ev.timestamp,
      ev.eventType === 'whatsapp_click' || ev.eventType === 'lead_submitted'
    );
    observedEventCount += 1;
  }

  const hasSufficientObservedHistory = observedEventCount >= 8 && bucketMap.size >= 3;

  const recommendedSlots: BestTimeSlot[] = [];

  if (bucketMap.size > 0) {
    const sortedBuckets = [...bucketMap.values()].sort(
      (a, b) => b.conversions * 3 + b.events - (a.conversions * 3 + a.events)
    );
    for (const b of sortedBuckets.slice(0, 6)) {
      const confidence: BestTimeSlot['confidence'] =
        b.events >= 5 ? 'alta' : b.events >= 2 ? 'media' : 'estimativa_inicial';
      recommendedSlots.push({
        id: `obs-${b.platformId}-${b.format}-${b.weekday}-${b.hour}`,
        platformId: b.platformId,
        platformLabel: PLATFORM_DISPLAY_NAMES[b.platformId] || b.platformId,
        format: b.format,
        weekday: b.weekday,
        weekdayLabel: WEEKDAY_LABELS[b.weekday] || 'Seg',
        hour: b.hour,
        timeLabel: `${String(b.hour).padStart(2, '0')}:00`,
        score: Math.min(99, 55 + b.events * 5 + b.conversions * 10),
        confidence,
        classification: b.events >= 2 ? 'observado' : 'estimativa',
        observedEvents: b.events,
        observedConversions: b.conversions,
        reason: `${b.events} registro(s) real(is) e ${b.conversions} conversão(ões) observada(s) nesta janela.`,
      });
    }
  }

  // Clearly labeled initial baseline slots when history is sparse
  const baselineDefaults: Array<{
    platformId: MultichannelPlatformId;
    format: FormatBucket;
    weekday: number;
    hour: number;
    reason: string;
  }> = [
    {
      platformId: 'facebook_organic',
      format: 'feed',
      weekday: 2,
      hour: 9,
      reason: 'Estimativa inicial B2B pesados (início de expediente em transportadoras e revendas).',
    },
    {
      platformId: 'instagram_organic',
      format: 'feed',
      weekday: 3,
      hour: 12,
      reason: 'Estimativa inicial B2B (pausa do almoço de motoristas e compradores).',
    },
    {
      platformId: 'instagram_organic',
      format: 'reel',
      weekday: 4,
      hour: 19,
      reason: 'Estimativa inicial B2B (fim de rota e maior consumo de vídeo vertical).',
    },
    {
      platformId: 'whatsapp',
      format: 'mensagem',
      weekday: 5,
      hour: 10,
      reason: 'Estimativa inicial B2B (janela comercial ativa para fechamento semanal).',
    },
  ];

  for (const def of baselineDefaults) {
    if (recommendedSlots.length >= 6) break;
    const already = recommendedSlots.some(
      (s) => s.platformId === def.platformId && s.format === def.format && s.hour === def.hour
    );
    if (!already) {
      recommendedSlots.push({
        id: `est-${def.platformId}-${def.format}-${def.weekday}-${def.hour}`,
        platformId: def.platformId,
        platformLabel: PLATFORM_DISPLAY_NAMES[def.platformId] || def.platformId,
        format: def.format,
        weekday: def.weekday,
        weekdayLabel: WEEKDAY_LABELS[def.weekday] || 'Ter',
        hour: def.hour,
        timeLabel: `${String(def.hour).padStart(2, '0')}:00`,
        score: 62,
        confidence: 'estimativa_inicial',
        classification: 'estimativa',
        observedEvents: 0,
        observedConversions: 0,
        reason: def.reason,
      });
    }
  }

  // Hour-level metric histogram to spot weak hours honestly
  const hourCounts = new Map<number, { total: number; conv: number }>();
  for (const m of params.metricEvents) {
    const { hour } = getSaoPauloHourAndWeekday(m.created_at);
    const cur = hourCounts.get(hour) || { total: 0, conv: 0 };
    cur.total += 1;
    if (m.event_type === 'whatsapp_click') cur.conv += 1;
    hourCounts.set(hour, cur);
  }

  const lowPerformanceHours: BestTimeAnalysis['lowPerformanceHours'] =
    hourCounts.size >= 4
      ? [...hourCounts.entries()]
          .sort((a, b) => a[1].conv * 3 + a[1].total - (b[1].conv * 3 + b[1].total))
          .slice(0, 3)
          .map(([hour, stats]) => ({
            hour,
            timeLabel: `${String(hour).padStart(2, '0')}:00`,
            classification: 'observado' as TruthDataClassification,
            reason: `Baixo volume observado no portal (${stats.total} visita(s), ${stats.conv} contato(s)).`,
          }))
      : [
          {
            hour: 2,
            timeLabel: '02:00',
            classification: 'estimativa',
            reason: 'Madrugada com baixa resposta comercial B2B (estimativa inicial sem histórico suficiente).',
          },
          {
            hour: 15,
            timeLabel: '15:00',
            classification: 'estimativa',
            reason: 'Horário de menor abertura orgânica fora de picos; recomendado validar via teste A/B.',
          },
        ];

  const abTestSuggestions: BestTimeAnalysis['abTestSuggestions'] = [
    {
      id: 'ab-ig-almoco-noite',
      platformId: 'instagram_organic',
      format: 'feed',
      hypothesis: 'Comparar geração de cliques UTM entre pausa de almoço e fim de tarde para caminhões pesados.',
      slotA: '12:00',
      slotB: '18:30',
    },
    {
      id: 'ab-fb-manha-tarde',
      platformId: 'facebook_organic',
      format: 'feed',
      hypothesis: 'Validar alcance qualificado de frotistas na abertura comercial vs final de expediente.',
      slotA: '08:30',
      slotB: '17:30',
    },
  ];

  // Build 7-day smart publication calendar pairing top eligible non-cooldown trucks
  const smartCalendar: SmartCalendarEntry[] = [];
  const availableTrucks = params.rankedTrucks.filter((t) => !t.inCooldown);
  const pool = availableTrucks.length > 0 ? availableTrucks : params.rankedTrucks.slice(0, 3);
  const slotCycle = recommendedSlots.slice(0, 4);

  if (pool.length > 0 && slotCycle.length > 0) {
    for (let dayOffset = 0; dayOffset < 7; dayOffset++) {
      const targetDate = new Date(now.getTime() + dayOffset * 86_400_000);
      const dateStr = getDateKeyInSaoPaulo(targetDate);
      const wd = targetDate.getDay();
      const slot = slotCycle[dayOffset % slotCycle.length];
      const truck = pool[dayOffset % pool.length];
      const placementId: MultichannelPlacementId =
        slot.platformId === 'instagram_organic'
          ? slot.format === 'story'
            ? 'instagram_stories'
            : slot.format === 'reel'
              ? 'instagram_reels'
              : 'instagram_feed'
          : slot.platformId === 'facebook_organic'
            ? slot.format === 'story'
              ? 'facebook_stories'
              : 'facebook_feed'
            : slot.platformId === 'whatsapp'
              ? 'whatsapp_comercial'
              : 'facebook_feed';

      const scheduledIso = `${dateStr}T${String(slot.hour).padStart(2, '0')}:00:00-03:00`;

      smartCalendar.push({
        id: `cal-${dateStr}-${truck.truckId}-${placementId}`,
        date: dateStr,
        weekdayLabel: WEEKDAY_LABELS[wd] || 'Dia',
        timeLabel: slot.timeLabel,
        scheduledAtIso: new Date(scheduledIso).toISOString(),
        truckId: truck.truckId,
        truckTitle: truck.titulo,
        platformId: slot.platformId,
        placementId,
        format: slot.format,
        classification: slot.classification,
        priorityScore: truck.priorityScore,
        reason: `${slot.reason} · Prioridade comercial ${truck.priorityScore}/100.`,
      });
    }
  }

  return {
    hasSufficientObservedHistory,
    observedEventCount,
    recommendedSlots,
    lowPerformanceHours,
    abTestSuggestions,
    smartCalendar,
  };
}

export function buildContinuousLearningSnapshot(params: {
  trucks: TruckItem[];
  distributions: DistributionTaskItem[];
  paidCampaigns: PaidCampaignConfig[];
  attributionEvents: ChannelAttributionEvent[];
  metricEvents: ListingMetricEvent[];
}): ContinuousLearningReport {
  const truckMap = new Map(params.trucks.map((t) => [t.id, t]));

  const vehicleStats = new Map<
    string,
    { title: string; published: number; clicks: number; leads: number }
  >();
  const categoryStats = new Map<
    string,
    { activeCount: number; views: number; waClicks: number }
  >();
  const channelStats = new Map<
    string,
    { published: number; visits: number; leads: number }
  >();
  const formatStats = new Map<
    FormatBucket,
    { published: number; failed: number }
  >();
  const hourStats = new Map<number, { interactions: number; conversions: number }>();

  for (const t of params.trucks) {
    if (!isTruckEligibleForPromotion(t)) continue;
    const cat = String(t.perfil || 'caminhoes');
    const cur = categoryStats.get(cat) || { activeCount: 0, views: 0, waClicks: 0 };
    cur.activeCount += 1;
    categoryStats.set(cat, cur);
  }

  for (const d of params.distributions) {
    const fmt = placementToFormat(d.placementId);
    const fCur = formatStats.get(fmt) || { published: 0, failed: 0 };
    if (d.status === 'publicado') fCur.published += 1;
    if (d.status === 'erro_integracao') fCur.failed += 1;
    formatStats.set(fmt, fCur);

    if (d.status === 'publicado') {
      const vCur = vehicleStats.get(d.truckId) || {
        title: d.truckTitle,
        published: 0,
        clicks: 0,
        leads: 0,
      };
      vCur.published += 1;
      vehicleStats.set(d.truckId, vCur);

      const ch = PLATFORM_DISPLAY_NAMES[d.platformId] || d.platformId;
      const cCur = channelStats.get(ch) || { published: 0, visits: 0, leads: 0 };
      cCur.published += 1;
      channelStats.set(ch, cCur);
    }
  }

  for (const ev of params.metricEvents) {
    const vCur = vehicleStats.get(ev.truck_id) || {
      title: truckMap.get(ev.truck_id)?.titulo || ev.truck_id,
      published: 0,
      clicks: 0,
      leads: 0,
    };
    if (ev.event_type === 'detail_view') vCur.clicks += 1;
    if (ev.event_type === 'whatsapp_click') vCur.leads += 1;
    vehicleStats.set(ev.truck_id, vCur);

    const truck = truckMap.get(ev.truck_id);
    if (truck) {
      const cat = String(truck.perfil || 'caminhoes');
      const cur = categoryStats.get(cat) || { activeCount: 0, views: 0, waClicks: 0 };
      if (ev.event_type === 'detail_view') cur.views += 1;
      if (ev.event_type === 'whatsapp_click') cur.waClicks += 1;
      categoryStats.set(cat, cur);
    }

    const { hour } = getSaoPauloHourAndWeekday(ev.created_at);
    const hCur = hourStats.get(hour) || { interactions: 0, conversions: 0 };
    hCur.interactions += 1;
    if (ev.event_type === 'whatsapp_click') hCur.conversions += 1;
    hourStats.set(hour, hCur);
  }

  for (const ev of params.attributionEvents) {
    const ch = ev.utmSource || 'direto';
    const cCur = channelStats.get(ch) || { published: 0, visits: 0, leads: 0 };
    if (ev.eventType === 'utm_visit') cCur.visits += 1;
    if (ev.eventType === 'whatsapp_click' || ev.eventType === 'lead_submitted') cCur.leads += 1;
    channelStats.set(ch, cCur);

    if (ev.truckId) {
      const vCur = vehicleStats.get(ev.truckId) || {
        title: ev.truckTitle || truckMap.get(ev.truckId)?.titulo || ev.truckId,
        published: 0,
        clicks: 0,
        leads: 0,
      };
      if (ev.eventType === 'utm_visit') vCur.clicks += 1;
      else vCur.leads += 1;
      vehicleStats.set(ev.truckId, vCur);
    }
  }

  const topVehicles = [...vehicleStats.entries()]
    .map(([truckId, s]) => ({
      truckId,
      title: s.title,
      publishedCount: s.published,
      clicks: s.clicks,
      leads: s.leads,
      conversionRatePct: s.clicks > 0 ? Math.round((s.leads / s.clicks) * 100) : 0,
      classification: 'observado' as TruthDataClassification,
    }))
    .sort((a, b) => b.leads * 4 + b.clicks - (a.leads * 4 + a.clicks))
    .slice(0, 6);

  const topCategories = [...categoryStats.entries()]
    .map(([category, s]) => ({
      category,
      activeCount: s.activeCount,
      views: s.views,
      whatsappClicks: s.waClicks,
      classification: 'observado' as TruthDataClassification,
    }))
    .sort((a, b) => b.whatsappClicks * 3 + b.views - (a.whatsappClicks * 3 + a.views))
    .slice(0, 6);

  const topChannels = [...channelStats.entries()]
    .map(([channel, s]) => ({
      channel,
      publishedCount: s.published,
      visits: s.visits,
      leads: s.leads,
      classification: (s.visits + s.leads > 0
        ? 'resultado_confirmado'
        : 'observado') as TruthDataClassification,
    }))
    .sort((a, b) => b.leads * 4 + b.visits + b.publishedCount - (a.leads * 4 + a.visits + a.publishedCount))
    .slice(0, 6);

  const topFormats = [...formatStats.entries()]
    .map(([format, s]) => {
      const total = s.published + s.failed;
      return {
        format,
        publishedCount: s.published,
        failedCount: s.failed,
        successRatePct: total > 0 ? Math.round((s.published / total) * 100) : 0,
        classification: 'resultado_confirmado' as TruthDataClassification,
      };
    })
    .sort((a, b) => b.publishedCount - a.publishedCount);

  const topHours = [...hourStats.entries()]
    .map(([hour, s]) => ({
      hour,
      timeLabel: `${String(hour).padStart(2, '0')}:00`,
      interactions: s.interactions,
      conversions: s.conversions,
      classification: 'observado' as TruthDataClassification,
    }))
    .sort((a, b) => b.conversions * 3 + b.interactions - (a.conversions * 3 + a.interactions))
    .slice(0, 6);

  const topCampaigns = params.paidCampaigns.slice(0, 6).map((c) => ({
    campaignId: c.id,
    campaignName: c.campaignName,
    platformId: c.platformId,
    status: c.status,
    budgetBrl: c.estimatedTotalBrl,
    classification: (c.status === 'publicado'
      ? 'resultado_confirmado'
      : 'observado') as TruthDataClassification,
  }));

  const insights: ContinuousLearningReport['insights'] = [];
  if (topCategories[0] && topCategories[0].views + topCategories[0].whatsappClicks > 0) {
    insights.push({
      id: 'insight-top-cat',
      classification: 'observado',
      title: `Categoria com maior demanda real: ${topCategories[0].category}`,
      detail: `${topCategories[0].views} visualização(ões) e ${topCategories[0].whatsappClicks} clique(s) no WhatsApp registrados.`,
    });
  } else {
    insights.push({
      id: 'insight-baseline-cat',
      classification: 'estimativa',
      title: 'Histórico de categorias ainda em consolidação',
      detail: 'Recomenda-se publicar e divulgar veículos com links UTM para acumular leitura real por categoria.',
    });
  }

  if (topHours[0]) {
    insights.push({
      id: 'insight-top-hour',
      classification: 'observado',
      title: `Melhor janela observada até agora: ${topHours[0].timeLabel}`,
      detail: `Concentrou ${topHours[0].interactions} interação(ões) e ${topHours[0].conversions} clique(s) de contato.`,
    });
  } else {
    insights.push({
      id: 'insight-ab-hour',
      classification: 'recomendacao_ia',
      title: 'Executar teste controlado de horários (12:00 vs 18:30)',
      detail: 'Sem dados horários suficientes; agendar rodízio controlado nos próximos 5 dias para calibrar o algoritmo.',
    });
  }

  if (topChannels[0]) {
    insights.push({
      id: 'insight-top-channel',
      classification: topChannels[0].classification,
      title: `Canal líder em retorno: ${topChannels[0].channel}`,
      detail: `${topChannels[0].publishedCount} publicação(ões), ${topChannels[0].visits} visita(s) UTM e ${topChannels[0].leads} contato(s).`,
    });
  }

  return {
    classificationSummary: {
      observedCount: topVehicles.length + topCategories.length + topHours.length,
      estimatedCount: insights.filter((i) => i.classification === 'estimativa').length,
      recommendationsCount: insights.filter((i) => i.classification === 'recomendacao_ia').length,
      confirmedResultsCount:
        topChannels.filter((c) => c.classification === 'resultado_confirmado').length +
        topFormats.length,
    },
    topVehicles,
    topCategories,
    topChannels,
    topFormats,
    topHours,
    topCampaigns,
    insights,
  };
}
