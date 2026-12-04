import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  RefreshCw,
  Send,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
  Clock,
  PauseCircle,
  Play,
  Layers,
  Target,
  Link2,
  KeyRound,
  Image as ImageIcon,
  Film,
  Sparkles,
  FileJson,
  Calendar,
  MapPin,
  Lock,
  Trash2,
  Activity,
  CheckCheck,
  Settings,
  MessageSquare,
  Building2,
  X,
  Zap,
} from 'lucide-react';
import type { BroadcastChannel, TruckItem } from '../types';
import {
  DISTRIBUTION_STATUS_LABELS,
  HEAVY_VEHICLE_AD_INTERESTS,
  MULTICHANNEL_DIAGNOSTIC_SPECS,
  PLACEMENT_FORMAT_SPECS,
  adaptVehicleForPlacement,
  calculateCampaignDurationAndEstimate,
  formatCurrencyBrl,
  type ConnectedAccountProviderId,
  type ConnectedAccountStatus,
  type ConnectionTestResult,
  type DistributionStatus,
  type DistributionTaskItem,
  type MultichannelOperationLog,
  type MultichannelPlacementId,
  type MultichannelPlatformId,
  type PaidCampaignConfig,
  type PaidCampaignObjective,
} from '../utils/multichannelEngine';
import {
  createPaidCampaignApi,
  disconnectProviderAccountApi,
  enqueueDistributionBatchApi,
  fetchMultichannelStateApi,
  fetchProviderOAuthUrlApi,
  updateDistributionStatusApi,
  updatePaidCampaignStatusApi,
  testProviderConnectionApi,
  renewProviderTokenApi,
  selectMetaActivePageApi,
  configureWhatsAppCloudApi,
} from '../services/multichannelService';
import { renderPaidAdCreativeDataUrl } from '../utils/paidAdsCreativeCanvas';
import { ManualQueueRunner, MetaAiaFeedStrip } from './ManualQueueRunner';
import { DealerXmlImporterPanel, TelegramBotCard } from './DealerXmlAndTelegramPanel';
import { ChannelAttributionPanel } from './ChannelAttributionPanel';
import { classifyDistributionOrigin, isSafeHttpUrl } from '../utils/multichannelQueueHelpers';
import type { DealerXmlFeedConfig } from '../utils/dealerXmlFeedParser';
import type {
  ChannelAttributionSummary,
  XmlSchedulerConfig,
} from '../utils/channelAttribution';

interface MultichannelDistributionHubProps {
  selectedTrucks: TruckItem[];
  allEligibleTrucks: TruckItem[];
  sitePhone: string;
  isPanelMode?: boolean;
  onApplyXmlSyncBatch?: (batch: {
    created: TruckItem[];
    updated: TruckItem[];
    markedSoldIds: string[];
    sourceLabel?: string;
  }) => void;
  onNotify: (message: string, type?: 'success' | 'error' | 'info' | 'warning') => void;
  onOpenCreativeModal: (truckId: string, photoUrl?: string) => void;
  onRegisterBroadcastHistory?: (payload: {
    nome: string;
    canal: BroadcastChannel;
    destinatarios_count: number;
    mensagem: string;
  }) => void;
}

type HubSectionTab = 'distribuicao' | 'campanhas_pagas' | 'contas_diagnostico' | 'monitoramento';

const PLATFORM_TABS: Array<{
  id: MultichannelPlatformId;
  label: string;
  shortBadge: string;
  placements: MultichannelPlacementId[];
}> = [
  {
    id: 'facebook_organic',
    label: 'Facebook (Feed, Stories, Reels & Marketplace)',
    shortBadge: 'Meta v22+',
    placements: ['facebook_feed', 'facebook_stories', 'facebook_reels', 'facebook_marketplace'],
  },
  {
    id: 'instagram_organic',
    label: 'Instagram (Feed, Stories & Reels)',
    shortBadge: 'IG Graph v22+',
    placements: ['instagram_feed', 'instagram_stories', 'instagram_reels'],
  },
  {
    id: 'meta_ads',
    label: 'Meta Ads (FB + IG Patrocinado)',
    shortBadge: 'Marketing API',
    placements: [
      'facebook_feed',
      'instagram_feed',
      'facebook_stories',
      'instagram_stories',
      'instagram_reels',
      'facebook_reels',
    ],
  },
  {
    id: 'youtube',
    label: 'YouTube & YouTube Shorts',
    shortBadge: 'Data API v3',
    placements: ['youtube_video', 'youtube_shorts'],
  },
  {
    id: 'google_ads',
    label: 'Google Ads (Pesquisa, Display, Demand Gen & PMax)',
    shortBadge: 'Google Ads 2026',
    placements: ['google_search', 'google_display', 'google_demand_gen', 'google_pmax'],
  },
  {
    id: 'classificados',
    label: 'Classificados (Mercado Livre, OLX & Webmotors)',
    shortBadge: 'APIs Veículos',
    placements: ['mercado_livre_veiculos', 'olx_classificados', 'webmotors_veiculos'],
  },
  {
    id: 'whatsapp',
    label: 'WhatsApp Comercial (Card, Chat & Status)',
    shortBadge: 'Cloud / wa.me',
    placements: ['whatsapp_comercial', 'whatsapp_chat', 'whatsapp_status'],
  },
  {
    id: 'video_curto',
    label: 'Vídeos Curtos (TikTok & Kwai)',
    shortBadge: 'Vídeos 9:16',
    placements: ['tiktok_video', 'kwai_video'],
  },
  {
    id: 'social_extra',
    label: 'Adicionais (Telegram & E-mail Comercial)',
    shortBadge: 'Broadcast',
    placements: ['telegram_broadcast', 'email_comercial'],
  },
];

const BRAZIL_UFS = [
  'AC', 'AL', 'AM', 'AP', 'BA', 'CE', 'DF', 'ES', 'GO',
  'MA', 'MG', 'MS', 'MT', 'PA', 'PB', 'PE', 'PI', 'PR',
  'RJ', 'RN', 'RO', 'RR', 'RS', 'SC', 'SE', 'SP', 'TO',
] as const;

function triggerFileDownload(content: string, filename: string, mimeType: string) {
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

export const MultichannelDistributionHub: React.FC<MultichannelDistributionHubProps> = ({
  selectedTrucks,
  allEligibleTrucks,
  sitePhone,
  isPanelMode = false,
  onApplyXmlSyncBatch,
  onNotify,
  onOpenCreativeModal,
  onRegisterBroadcastHistory,
}) => {
  const originUrl =
    typeof window !== 'undefined' && window.location.origin
      ? window.location.origin
      : 'https://caminhoesavenda.com';

  const effectiveTrucks = useMemo(
    () => (selectedTrucks.length > 0 ? selectedTrucks : allEligibleTrucks.slice(0, 1)),
    [selectedTrucks, allEligibleTrucks]
  );

  const [activeTruckId, setActiveTruckId] = useState<string>(() => effectiveTrucks[0]?.id || '');

  useEffect(() => {
    if (effectiveTrucks.length > 0 && !effectiveTrucks.some((t) => t.id === activeTruckId)) {
      setActiveTruckId(effectiveTrucks[0].id);
    }
  }, [effectiveTrucks, activeTruckId]);

  const activeTruck = useMemo(
    () => effectiveTrucks.find((t) => t.id === activeTruckId) || effectiveTrucks[0] || null,
    [effectiveTrucks, activeTruckId]
  );

  // Navigation inside the Multichannel Hub
  const [hubTab, setHubTab] = useState<HubSectionTab>('distribuicao');

  // Server state: Connected accounts, distributions queue, paid campaigns, xml feeds, scheduler, attribution, logs
  const [accounts, setAccounts] = useState<ConnectedAccountStatus[]>([]);
  const [distributions, setDistributions] = useState<DistributionTaskItem[]>([]);
  const [paidCampaigns, setPaidCampaigns] = useState<PaidCampaignConfig[]>([]);
  const [xmlFeeds, setXmlFeeds] = useState<DealerXmlFeedConfig[]>([]);
  const [xmlScheduler, setXmlScheduler] = useState<XmlSchedulerConfig | undefined>(undefined);
  const [attributionSummary, setAttributionSummary] = useState<ChannelAttributionSummary | null>(null);
  const [operationLogs, setOperationLogs] = useState<MultichannelOperationLog[]>([]);
  const [loadingState, setLoadingState] = useState<boolean>(false);

  const refreshServerState = useCallback(async () => {
    setLoadingState(true);
    try {
      const state = await fetchMultichannelStateApi();
      if (state) {
        setAccounts(state.accounts);
        setDistributions(state.distributions);
        setPaidCampaigns(state.paidCampaigns);
        setXmlFeeds(state.xmlFeeds || []);
        if (state.xmlScheduler) setXmlScheduler(state.xmlScheduler);
        if (state.attribution) setAttributionSummary(state.attribution);
        setOperationLogs(state.logs);
      }
    } finally {
      setLoadingState(false);
    }
  }, []);

  useEffect(() => {
    void refreshServerState();
  }, [refreshServerState]);

  // Listen for OAuth popup completion postMessage
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      const origin = event.origin || '';
      if (!origin.endsWith('.run.app') && !origin.includes('localhost')) {
        return;
      }
      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        onNotify(
          `Conta ${event.data.provider || ''} conectada com sucesso via OAuth oficial!`,
          'success'
        );
        void refreshServerState();
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [onNotify, refreshServerState]);

  // ==========================================================================
  // SUB-ABA 1: CENTRAL DE DISTRIBUIÇÃO STATE
  // ==========================================================================
  const [activePlatform, setActivePlatform] = useState<MultichannelPlatformId>('facebook_organic');
  const [selectedPlacements, setSelectedPlacements] = useState<MultichannelPlacementId[]>([
    'facebook_feed',
    'instagram_feed',
    'whatsapp_comercial',
  ]);
  const [focusedPlacement, setFocusedPlacement] =
    useState<MultichannelPlacementId>('facebook_feed');
  const [scheduledAt, setScheduledAt] = useState<string>('');
  const [customCommercialNote, setCustomCommercialNote] = useState<string>('');
  const [customDescriptionOverride, setCustomDescriptionOverride] = useState<string>('');
  const [isDescriptionEdited, setIsDescriptionEdited] = useState<boolean>(false);
  const [requireApprovalFirst, setRequireApprovalFirst] = useState<boolean>(false);
  const [enqueuing, setEnqueuing] = useState<boolean>(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Live adapted creative PNG render (1:1 or 9:16)
  const [adaptedCreativeDataUrl, setAdaptedCreativeDataUrl] = useState<string | null>(null);
  const [renderingCreative, setRenderingCreative] = useState<boolean>(false);

  // Reset overrides when vehicle or focused placement changes
  useEffect(() => {
    setIsDescriptionEdited(false);
    setCustomDescriptionOverride('');
  }, [activeTruck?.id, focusedPlacement, activePlatform]);

  const focusedPayload = useMemo(() => {
    if (!activeTruck) return null;
    return adaptVehicleForPlacement(activeTruck, focusedPlacement, {
      originUrl,
      sitePhone,
      scheduledAt: scheduledAt || undefined,
      customNote: customCommercialNote || undefined,
      platformOverride:
        activePlatform === 'meta_ads' &&
        PLATFORM_TABS.find((p) => p.id === 'meta_ads')?.placements.includes(focusedPlacement)
          ? 'meta_ads'
          : undefined,
    });
  }, [activeTruck, focusedPlacement, originUrl, sitePhone, scheduledAt, customCommercialNote, activePlatform]);

  useEffect(() => {
    if (!activeTruck || !focusedPayload) return;
    let active = true;
    const format = focusedPayload.aspectRatio === '9:16' ? 'stories_vertical' : 'feed_square';
    setRenderingCreative(true);
    const timer = window.setTimeout(() => {
      void renderPaidAdCreativeDataUrl(activeTruck, {
        format,
        badgeText: activeTruck.abaixo_fipe ? 'ABAIXO DA FIPE' : 'OFERTA VERIFICADA',
        headlineOverride: activeTruck.titulo,
        ctaText: focusedPayload.commercialCta.toUpperCase().slice(0, 42),
        sitePhone: activeTruck.telefone || activeTruck.whatsapp || sitePhone,
      })
        .then((url) => {
          if (active) setAdaptedCreativeDataUrl(url);
        })
        .catch(() => {
          if (active) setAdaptedCreativeDataUrl(null);
        })
        .finally(() => {
          if (active) setRenderingCreative(false);
        });
    }, 120);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [activeTruck, focusedPayload, sitePhone]);

  const togglePlacementSelection = (placementId: MultichannelPlacementId) => {
    setFocusedPlacement(placementId);
    setSelectedPlacements((prev) =>
      prev.includes(placementId) ? prev.filter((id) => id !== placementId) : [...prev, placementId]
    );
  };

  const handleCopy = async (text: string, key: string, label: string) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      }
      setCopiedKey(key);
      onNotify(`${label} copiado para a área de transferência!`, 'success');
      window.setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      onNotify('Não foi possível copiar automaticamente.', 'warning');
    }
  };

  const handleEnqueueDistributions = async (mode: 'api_oficial' | 'manual_assistido') => {
    if (!activeTruck) {
      onNotify('Selecione um caminhão no catálogo antes de distribuir.', 'warning');
      return;
    }
    if (selectedPlacements.length === 0) {
      onNotify('Selecione ao menos 1 posicionamento para distribuir.', 'warning');
      return;
    }

    setEnqueuing(true);
    const items = selectedPlacements.map((placementId) => {
      const adapted = adaptVehicleForPlacement(activeTruck, placementId, {
        originUrl,
        sitePhone,
        scheduledAt: scheduledAt || undefined,
        customNote: customCommercialNote || undefined,
      });
      return {
        platformId: adapted.platformId,
        placementId: adapted.placementId,
        headline: adapted.headline,
        description:
          placementId === focusedPlacement && isDescriptionEdited
            ? customDescriptionOverride
            : adapted.description,
        hashtags: adapted.hashtags,
        commercialCta: adapted.commercialCta,
        trackableLink: adapted.trackableLink,
      };
    });

    const res = await enqueueDistributionBatchApi({
      truckId: activeTruck.id,
      truckTitle: activeTruck.titulo,
      truckPrice: activeTruck.preco,
      truckImageUrl: focusedPayload?.primaryMediaUrl || '',
      executionMode: mode,
      scheduledAt: scheduledAt || undefined,
      requireApprovalFirst,
      items,
    });
    setEnqueuing(false);

    if (res.distributions) setDistributions(res.distributions);
    if (res.logs) setOperationLogs(res.logs);

    if (!res.ok) {
      onNotify(res.error || 'Não foi possível adicionar à fila de distribuição.', 'warning');
      return;
    }

    onRegisterBroadcastHistory?.({
      nome: `Distribuição Multicanal — ${activeTruck.titulo}`,
      canal: 'redes_sociais',
      destinatarios_count: 0,
      mensagem: `${res.createdCount} posicionamento(s): ${selectedPlacements.join(', ')}`,
    });

    onNotify(
      res.message || `${res.createdCount} distribuição(ões) adicionadas à fila!`,
      'success'
    );
    setHubTab('monitoramento');
  };

  // ==========================================================================
  // SUB-ABA 2: CAMPANHAS PAGAS (PATROCINADAS) STATE
  // ==========================================================================
  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const nextWeekIso = useMemo(
    () => new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10),
    []
  );

  const [paidPlatform, setPaidPlatform] = useState<'meta_ads' | 'google_ads'>('meta_ads');
  const [paidCampaignName, setPaidCampaignName] = useState<string>('');
  const [paidObjective, setPaidObjective] =
    useState<PaidCampaignObjective>('mensagens_whatsapp');
  const [paidAudienceSummary, setPaidAudienceSummary] = useState<string>(
    'Transportadoras, frotistas, caminhoneiros autônomos e compradores de pesados'
  );
  const [paidUf, setPaidUf] = useState<string>('SP');
  const [paidCity, setPaidCity] = useState<string>('São Paulo e Corredor Rodoviário');
  const [paidRadiusKm, setPaidRadiusKm] = useState<number>(80);
  const [paidInterests, setPaidInterests] = useState<string[]>([
    HEAVY_VEHICLE_AD_INTERESTS[0],
    HEAVY_VEHICLE_AD_INTERESTS[1],
  ]);
  const [paidAgeMin, setPaidAgeMin] = useState<number>(25);
  const [paidAgeMax, setPaidAgeMax] = useState<number>(60);
  const [paidExtraCriteria, setPaidExtraCriteria] = useState<string>(
    'Proprietários de frota, interesse em financiamento de pesados e implementos'
  );
  const [paidDailyBudget, setPaidDailyBudget] = useState<number>(75);
  const [paidTotalBudget, setPaidTotalBudget] = useState<number>(600);
  const [paidStartDate, setPaidStartDate] = useState<string>(todayIso);
  const [paidEndDate, setPaidEndDate] = useState<string>(nextWeekIso);
  const [paidPlacements, setPaidPlacements] = useState<MultichannelPlacementId[]>([
    'facebook_feed',
    'instagram_feed',
    'instagram_stories',
    'instagram_reels',
  ]);
  const [paidDestinationType, setPaidDestinationType] = useState<'site' | 'whatsapp'>('whatsapp');
  const [paidHeadline, setPaidHeadline] = useState<string>('');
  const [paidPrimaryText, setPaidPrimaryText] = useState<string>('');
  const [paidAdminConfirmed, setPaidAdminConfirmed] = useState<boolean>(false);
  const [submittingPaid, setSubmittingPaid] = useState<boolean>(false);

  // Sync Paid Campaign defaults from single-source vehicle whenever activeTruck changes
  useEffect(() => {
    if (!activeTruck) return;
    setPaidCampaignName(`Patrocinado — ${activeTruck.titulo} (${activeTruck.estado})`);
    setPaidUf(activeTruck.estado || 'SP');
    setPaidCity(activeTruck.cidade || 'Região Metropolitana');
    const adapted = adaptVehicleForPlacement(
      activeTruck,
      paidPlatform === 'meta_ads' ? 'facebook_feed' : 'google_search',
      {
        originUrl,
        sitePhone,
        platformOverride: paidPlatform,
      }
    );
    setPaidHeadline(adapted.headline);
    setPaidPrimaryText(adapted.description);
    setPaidAdminConfirmed(false);
  }, [activeTruck, paidPlatform, originUrl, sitePhone]);

  // Switch default placements when toggling between Meta Ads and Google Ads
  const handleSelectPaidPlatform = (platform: 'meta_ads' | 'google_ads') => {
    setPaidPlatform(platform);
    setPaidAdminConfirmed(false);
    if (platform === 'meta_ads') {
      setPaidPlacements(['facebook_feed', 'instagram_feed', 'instagram_stories', 'instagram_reels']);
    } else {
      setPaidPlacements(['google_search', 'google_display', 'google_demand_gen', 'google_pmax']);
    }
  };

  const paidBudgetEstimate = useMemo(
    () =>
      calculateCampaignDurationAndEstimate(
        paidStartDate,
        paidEndDate,
        paidDailyBudget,
        paidTotalBudget
      ),
    [paidStartDate, paidEndDate, paidDailyBudget, paidTotalBudget]
  );

  const paidDestinationUrl = useMemo(() => {
    if (!activeTruck || !focusedPayload) return originUrl;
    return paidDestinationType === 'whatsapp'
      ? focusedPayload.whatsappDirectLink
      : focusedPayload.trackableLink;
  }, [activeTruck, focusedPayload, paidDestinationType, originUrl]);

  const handleTogglePaidInterest = (interest: string) => {
    setPaidInterests((prev) =>
      prev.includes(interest) ? prev.filter((i) => i !== interest) : [...prev, interest]
    );
  };

  const handleTogglePaidPlacement = (placementId: MultichannelPlacementId) => {
    setPaidPlacements((prev) =>
      prev.includes(placementId)
        ? prev.filter((id) => id !== placementId)
        : [...prev, placementId]
    );
  };

  const handleCreatePaidCampaign = async (executionMode: 'api_oficial' | 'manual_assistido') => {
    if (!activeTruck) {
      onNotify('Selecione um caminhão antes de configurar uma campanha patrocinada.', 'warning');
      return;
    }
    if (!paidAdminConfirmed) {
      onNotify(
        'Confirmação obrigatória: marque a caixa de autorização explícita do administrador antes de registrar ou publicar a campanha paga.',
        'error'
      );
      return;
    }

    setSubmittingPaid(true);
    const res = await createPaidCampaignApi({
      truckId: activeTruck.id,
      truckTitle: activeTruck.titulo,
      truckPrice: activeTruck.preco,
      platformId: paidPlatform,
      campaignName: paidCampaignName,
      objective: paidObjective,
      targetAudienceSummary: paidAudienceSummary,
      estadoUf: paidUf,
      cidade: paidCity,
      radiusKm: paidRadiusKm,
      interests: paidInterests,
      ageMin: paidAgeMin,
      ageMax: paidAgeMax,
      extraCriteria: paidExtraCriteria,
      dailyBudgetBrl: paidDailyBudget,
      totalBudgetBrl: paidTotalBudget,
      startDate: paidStartDate,
      endDate: paidEndDate,
      placements: paidPlacements,
      creativeFormat: paidPlacements.includes('instagram_reels') ? '9:16' : '1:1',
      creativeMediaUrl: focusedPayload?.primaryMediaUrl || '',
      headline: paidHeadline,
      primaryText: paidPrimaryText,
      ctaLabel:
        paidDestinationType === 'whatsapp'
          ? 'Enviar mensagem pelo WhatsApp'
          : 'Ver Anúncio no Portal',
      destinationType: paidDestinationType,
      destinationUrl: paidDestinationUrl,
      adminConfirmed: paidAdminConfirmed,
      executionMode,
    });
    setSubmittingPaid(false);

    if (!res.ok) {
      onNotify(res.error || 'Falha ao validar campanha patrocinada.', 'error');
      return;
    }

    if (res.paidCampaigns) setPaidCampaigns(res.paidCampaigns);
    if (res.logs) setOperationLogs(res.logs);
    setPaidAdminConfirmed(false);

    onRegisterBroadcastHistory?.({
      nome: paidCampaignName,
      canal: 'trafego_pago',
      destinatarios_count: 0,
      mensagem: `${paidPlatform === 'meta_ads' ? 'Meta Ads' : 'Google Ads'} · R$ ${paidDailyBudget}/dia (Total est. R$ ${paidBudgetEstimate.estimatedTotalBrl}) · ${paidCity}/${paidUf} (+${paidRadiusKm}km)`,
    });

    onNotify(res.message || 'Campanha patrocinada confirmada e registrada!', 'success');
  };

  // ==========================================================================
  // SUB-ABA 3: CONTAS CONECTADAS & OAUTH HANDLERS
  // ==========================================================================
  const [oauthNotice, setOauthNotice] = useState<{
    providerId: ConnectedAccountProviderId;
    error: string;
    callbackUrl?: string;
    missingEnvVars?: string[];
  } | null>(null);

  const handleConnectOAuthProvider = async (providerId: ConnectedAccountProviderId) => {
    setOauthNotice(null);
    const res = await fetchProviderOAuthUrlApi(providerId);
    if (!res.ok || !res.url) {
      setOauthNotice({
        providerId,
        error:
          res.error ||
          'Configure o Client ID e Client Secret da plataforma nos Secrets do servidor para iniciar o fluxo OAuth.',
        callbackUrl: res.callbackUrl,
        missingEnvVars: res.missingEnvVars,
      });
      onNotify(
        res.error || 'Credenciais OAuth pendentes de configuração nos Secrets do servidor.',
        'info'
      );
      return;
    }

    const popup = window.open(res.url, 'multichannel_oauth_popup', 'width=640,height=740');
    if (!popup) {
      onNotify('Habilite popups no navegador para concluir a autorização OAuth.', 'warning');
    }
  };

  const handleDisconnectAccount = async (providerId: ConnectedAccountProviderId) => {
    const res = await disconnectProviderAccountApi(providerId);
    if (res.ok && res.accounts) {
      setAccounts(res.accounts);
      onNotify('Conta desconectada e token removido do servidor.', 'info');
    } else {
      onNotify(res.error || 'Não foi possível desconectar a conta.', 'error');
    }
  };

  const [testingProviderId, setTestingProviderId] = useState<ConnectedAccountProviderId | null>(null);
  const [renewingProviderId, setRenewingProviderId] = useState<ConnectedAccountProviderId | null>(null);
  const [testResults, setTestResults] = useState<Record<string, ConnectionTestResult>>({});
  const [pageSelecting, setPageSelecting] = useState(false);
  const [showWaModal, setShowWaModal] = useState(false);
  const [waPhoneIdInput, setWaPhoneIdInput] = useState('');
  const [waWabaIdInput, setWaWabaIdInput] = useState('');
  const [waTokenInput, setWaTokenInput] = useState('');
  const [waDisplayInput, setWaDisplayInput] = useState('');

  const handleOpenWaModal = () => {
    const waAcc = accounts.find((a) => a.providerId === 'whatsapp_business');
    if (waAcc) {
      setWaPhoneIdInput(waAcc.phoneNumberId || '');
      setWaWabaIdInput(waAcc.wabaId || '');
      setWaDisplayInput(waAcc.phoneNumberDisplay || '');
    }
    setShowWaModal(true);
  };

  const handleTestConnection = async (providerId: ConnectedAccountProviderId) => {
    setTestingProviderId(providerId);
    const res = await testProviderConnectionApi(providerId);
    setTestingProviderId(null);
    if (res.accounts) setAccounts(res.accounts);
    if (res.testResult) {
      setTestResults((prev) => ({ ...prev, [providerId]: res.testResult! }));
    }

    if (res.ok && res.testResult) {
      onNotify(
        `Teste com a Graph API (${res.testResult.latencyMs}ms): ${res.testResult.message}`,
        'success'
      );
    } else {
      onNotify(
        res.error || res.testResult?.message || 'Falha ao validar token com a Graph API oficial.',
        'error'
      );
    }
  };

  const handleRenewToken = async (providerId: ConnectedAccountProviderId) => {
    setRenewingProviderId(providerId);
    const res = await renewProviderTokenApi(providerId);
    setRenewingProviderId(null);
    if (res.ok && res.accounts) {
      setAccounts(res.accounts);
      onNotify(res.message || 'Token oficial renovado com sucesso por mais 60 dias!', 'success');
    } else {
      onNotify(res.error || 'Falha ao renovar token na Meta.', 'error');
    }
  };

  const handleSelectMetaPage = async (pageId: string) => {
    setPageSelecting(true);
    const res = await selectMetaActivePageApi(pageId);
    setPageSelecting(false);
    if (res.ok && res.accounts) {
      setAccounts(res.accounts);
      onNotify(res.message || 'Página ativa selecionada!', 'success');
    } else {
      onNotify(res.error || 'Erro ao selecionar página.', 'error');
    }
  };

  const handleSaveWhatsAppConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!waPhoneIdInput.trim()) {
      onNotify('Informe o Phone Number ID do WhatsApp Cloud API.', 'error');
      return;
    }
    const res = await configureWhatsAppCloudApi({
      phoneNumberId: waPhoneIdInput.trim(),
      wabaId: waWabaIdInput.trim() || undefined,
      token: waTokenInput.trim() || undefined,
      phoneNumberDisplay: waDisplayInput.trim() || undefined,
    });
    if (res.ok && res.accounts) {
      setAccounts(res.accounts);
      setShowWaModal(false);
      onNotify(res.message || 'WhatsApp Cloud API configurado com sucesso!', 'success');
    } else {
      onNotify(res.error || 'Falha ao configurar WhatsApp Cloud API.', 'error');
    }
  };

  // ==========================================================================
  // SUB-ABA 4: MONITORAMENTO & STATUS HANDLERS
  // ==========================================================================
  const [statusFilter, setStatusFilter] = useState<DistributionStatus | 'todos'>('todos');

  const filteredDistributions = useMemo(() => {
    if (statusFilter === 'todos') return distributions;
    return distributions.filter((d) => d.status === statusFilter);
  }, [distributions, statusFilter]);

  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = { todos: distributions.length };
    for (const d of distributions) {
      counts[d.status] = (counts[d.status] || 0) + 1;
    }
    return counts;
  }, [distributions]);

  const handleTaskAction = async (
    taskId: string,
    action:
      | 'approve'
      | 'publish_assisted'
      | 'publish_official'
      | 'pause'
      | 'retry'
      | 'delete'
      | 'convert_to_manual',
    extra?: { externalId?: string; publishedUrl?: string; recipientPhone?: string }
  ) => {
    const res = await updateDistributionStatusApi(taskId, action, extra);
    if (res.distributions) setDistributions(res.distributions);
    if (res.logs) setOperationLogs(res.logs);
    if (!res.ok) {
      onNotify(res.error || 'Falha na operação da fila.', 'error');
      return;
    }
    onNotify(res.message || 'Status da distribuição atualizado!', 'success');
  };

  const handlePaidStatusChange = async (campaignId: string, status: DistributionStatus) => {
    const res = await updatePaidCampaignStatusApi(campaignId, status);
    if (res.paidCampaigns) setPaidCampaigns(res.paidCampaigns);
    if (res.logs) setOperationLogs(res.logs);
    if (!res.ok) {
      onNotify(res.error || 'Não foi possível atualizar a campanha.', 'error');
      return;
    }
    onNotify(res.message || 'Status da campanha patrocinada atualizado!', 'success');
  };

  const connectedCount = useMemo(
    () => accounts.filter((a) => a.connected).length,
    [accounts]
  );

  const effectiveDescription = isDescriptionEdited
    ? customDescriptionOverride
    : focusedPayload?.description || '';

  return (
    <div className="space-y-4" data-testid="multichannel-distribution-hub">
      {/* Top Bar: Vehicle Single Source of Truth Banner + Compact Sub-Module Navigation */}
      <div className="bg-slate-50 dark:bg-[#060f24] rounded-2xl border border-slate-200 dark:border-blue-500/30 p-3 space-y-3">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 shrink-0">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-600/15 text-[#1877f2] dark:text-[#38bdf8] border border-blue-500/30 text-[10px] font-extrabold uppercase tracking-wider shrink-0">
              <ShieldCheck className="w-3 h-3" />
              Fonte Única
            </span>
            <h2 className="text-sm font-black text-slate-900 dark:text-white whitespace-nowrap">
              Central Multicanal
            </h2>
          </div>

          {/* Sub-navigation tabs (compact single-row) */}
          <div
            role="tablist"
            aria-label="Módulos da Central Multicanal"
            className="flex flex-wrap items-center gap-1 bg-white dark:bg-[#0b162f] p-1 rounded-xl border border-slate-200 dark:border-blue-500/25 min-w-0"
          >
            <button
              type="button"
              role="tab"
              aria-selected={hubTab === 'distribuicao'}
              data-testid="mc-tab-distribuicao"
              onClick={() => setHubTab('distribuicao')}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap ${
                hubTab === 'distribuicao'
                  ? 'bg-[#1877f2] text-white shadow-sm'
                  : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>1. Distribuição</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={hubTab === 'campanhas_pagas'}
              data-testid="mc-tab-campanhas-pagas"
              onClick={() => setHubTab('campanhas_pagas')}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap ${
                hubTab === 'campanhas_pagas'
                  ? 'bg-[#1877f2] text-white shadow-sm'
                  : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5'
              }`}
            >
              <Target className="w-3.5 h-3.5" />
              <span>2. Campanhas</span>
              {paidCampaigns.length > 0 && (
                <span className="px-1.5 py-0.2 rounded bg-white/20 text-[10px] font-black tabular-nums">
                  {paidCampaigns.length}
                </span>
              )}
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={hubTab === 'contas_diagnostico'}
              data-testid="mc-tab-contas"
              onClick={() => setHubTab('contas_diagnostico')}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap ${
                hubTab === 'contas_diagnostico'
                  ? 'bg-[#1877f2] text-white shadow-sm'
                  : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5'
              }`}
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>3. Contas &amp; APIs</span>
              <span className="px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-[10px] font-black tabular-nums">
                {connectedCount}/{accounts.length || 7}
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={hubTab === 'monitoramento'}
              data-testid="mc-tab-monitoramento"
              onClick={() => setHubTab('monitoramento')}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap ${
                hubTab === 'monitoramento'
                  ? 'bg-[#1877f2] text-white shadow-sm'
                  : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>4. Fila Manual</span>
              <span className="px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-700 dark:text-amber-300 text-[10px] font-black tabular-nums">
                {distributions.length}
              </span>
            </button>
          </div>
        </div>

        {/* Active Single-Source Vehicle Summary Bar */}
        {activeTruck ? (
          <div className="bg-white dark:bg-[#0b162f] rounded-xl border border-slate-200 dark:border-blue-500/25 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {focusedPayload?.primaryMediaUrl ? (
                <img
                  src={focusedPayload.primaryMediaUrl}
                  alt={activeTruck.titulo}
                  className="w-16 h-12 rounded-lg object-cover border border-slate-200 dark:border-blue-500/30 shrink-0"
                />
              ) : (
                <div className="w-16 h-12 rounded-lg bg-slate-200 dark:bg-slate-800 flex items-center justify-center text-[10px] font-bold text-slate-500 shrink-0">
                  Sem foto
                </div>
              )}
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-black text-slate-900 dark:text-white truncate">
                    {activeTruck.titulo}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-[#4ade80] text-[11px] font-black tabular-nums">
                    {formatCurrencyBrl(activeTruck.preco)}
                  </span>
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-300 tabular-nums">
                    {activeTruck.ano_fabricacao}/{activeTruck.ano_modelo} ·{' '}
                    {activeTruck.quilometragem.toLocaleString('pt-BR')} km · {activeTruck.cidade}/
                    {activeTruck.estado}
                  </span>
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                  {focusedPayload?.galleryUrls.length || 0} foto(s) sincronizada(s) · Contato:{' '}
                  {activeTruck.whatsapp || activeTruck.telefone || sitePhone} · Link original:{' '}
                  <span className="font-mono text-[#1877f2] dark:text-[#38bdf8]">
                    {focusedPayload?.cleanLink}
                  </span>
                </div>
              </div>
            </div>

            {effectiveTrucks.length > 1 && (
              <div className="flex items-center gap-2 shrink-0">
                <label
                  htmlFor="mc-active-truck-select"
                  className="text-[11px] font-bold text-slate-500 dark:text-slate-300 whitespace-nowrap"
                >
                  Veículo em foco ({effectiveTrucks.length}):
                </label>
                <select
                  id="mc-active-truck-select"
                  value={activeTruck.id}
                  onChange={(e) => setActiveTruckId(e.target.value)}
                  className="bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-900 dark:text-white cursor-pointer max-w-[220px]"
                >
                  {effectiveTrucks.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.titulo} ({formatCurrencyBrl(t.preco)})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        ) : (
          <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 text-xs text-amber-900 dark:text-amber-200">
            Selecione pelo menos um caminhão na coluna à esquerda para preparar a distribuição multicanal.
          </div>
        )}
      </div>

      {/* ====================================================================
          MÓDULO 1: CENTRAL DE DISTRIBUIÇÃO MULTICANAL
         ==================================================================== */}
      {hubTab === 'distribuicao' && activeTruck && focusedPayload && (
        <div className="space-y-4">
          {/* Live Meta Automotive Inventory Ads (AIA) Dynamic Catalog Feed */}
          <MetaAiaFeedStrip onNotify={onNotify} />

          {/* 1.1 Seleção de Plataformas Independentes */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                A. Selecionar Plataforma &amp; Adaptador Oficial
              </h3>
              <span className="text-[11px] font-bold text-[#1877f2] dark:text-[#38bdf8]">
                {selectedPlacements.length} posicionamento(s) marcado(s) para distribuição
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-2">
              {PLATFORM_TABS.map((plat) => {
                const isCurrent = activePlatform === plat.id;
                const activeCount = plat.placements.filter((p) =>
                  selectedPlacements.includes(p)
                ).length;
                return (
                  <button
                    key={plat.id}
                    type="button"
                    onClick={() => {
                      setActivePlatform(plat.id);
                      if (!plat.placements.includes(focusedPlacement)) {
                        setFocusedPlacement(plat.placements[0]);
                      }
                    }}
                    className={`p-2.5 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between gap-1.5 ${
                      isCurrent
                        ? 'bg-[#1877f2]/10 dark:bg-[#1877f2]/25 border-[#1877f2] dark:border-[#38bdf8]'
                        : 'bg-slate-50 dark:bg-[#060f24] border-slate-200 dark:border-blue-500/20 hover:border-blue-400'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-[10px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-slate-200 dark:bg-blue-950 text-slate-700 dark:text-blue-200 truncate">
                        {plat.shortBadge}
                      </span>
                      {activeCount > 0 && (
                        <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-700 dark:text-[#4ade80] shrink-0">
                          {activeCount}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] font-extrabold text-slate-900 dark:text-white leading-snug">
                      {plat.label}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 1.2 Seleção de Posicionamentos */}
          <div className="bg-slate-50 dark:bg-[#060f24] rounded-2xl border border-slate-200 dark:border-blue-500/25 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-extrabold text-slate-900 dark:text-white">
                  B. Selecionar Posicionamentos &amp; Inspecionar Formato
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-300">
                  Marque os posicionamentos que entrarão na fila e clique em qualquer um para ver a
                  prévia adaptada abaixo.
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setSelectedPlacements(
                      Object.keys(PLACEMENT_FORMAT_SPECS) as MultichannelPlacementId[]
                    )
                  }
                  className="px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-600/25 text-[11px] font-bold text-[#1877f2] dark:text-blue-200 cursor-pointer"
                >
                  Marcar Todos (14)
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedPlacements([focusedPlacement])}
                  className="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-slate-800 text-[11px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  Apenas Atual
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {(Object.values(PLACEMENT_FORMAT_SPECS) as Array<
                (typeof PLACEMENT_FORMAT_SPECS)[MultichannelPlacementId]
              >).map((spec) => {
                const checked = selectedPlacements.includes(spec.id);
                const focused = focusedPlacement === spec.id;
                return (
                  <div
                    key={spec.id}
                    className={`inline-flex items-center rounded-xl border text-xs font-bold transition overflow-hidden ${
                      focused
                        ? 'border-[#1877f2] dark:border-[#38bdf8] ring-1 ring-[#1877f2] dark:ring-[#38bdf8]'
                        : checked
                          ? 'border-emerald-500/50 bg-emerald-500/10'
                          : 'border-slate-200 dark:border-blue-500/20 bg-white dark:bg-[#0b162f]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => togglePlacementSelection(spec.id)}
                      aria-label={`Alternar seleção de ${spec.label}`}
                      className={`px-2.5 py-2 flex items-center justify-center cursor-pointer ${
                        checked
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setFocusedPlacement(spec.id)}
                      className="px-3 py-2 text-left cursor-pointer text-slate-900 dark:text-white hover:text-[#1877f2] dark:hover:text-[#38bdf8]"
                    >
                      <span>{spec.label}</span>
                      <span className="ml-1.5 text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                        ({spec.aspectRatio})
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 1.3 Pré-visualização do Formato + Copy Específica + Agendamento */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            {/* Left (5 cols): Visual Format Preview & Adapted Media Generator */}
            <div className="xl:col-span-5 bg-slate-50 dark:bg-[#060f24] rounded-2xl border border-slate-200 dark:border-blue-500/25 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#1877f2] dark:text-[#38bdf8]">
                    Pré-visualização do Formato
                  </span>
                  <h4 className="text-sm font-black text-slate-900 dark:text-white">
                    {PLACEMENT_FORMAT_SPECS[focusedPlacement].label}
                  </h4>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/30 text-[11px] font-extrabold text-slate-800 dark:text-slate-200">
                  {focusedPayload.dimensionsLabel}
                </span>
              </div>

              {/* Adaptive Preview Frame */}
              <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-blue-500/30 bg-slate-950 flex flex-col items-center justify-center p-3">
                {renderingCreative ? (
                  <div className="py-16 text-center space-y-2 text-slate-300 text-xs">
                    <RefreshCw className="w-6 h-6 animate-spin mx-auto text-[#38bdf8]" />
                    <p>Adaptando criativo a partir das fotos do cadastro...</p>
                  </div>
                ) : adaptedCreativeDataUrl ? (
                  <img
                    src={adaptedCreativeDataUrl}
                    alt={`Criativo adaptado para ${PLACEMENT_FORMAT_SPECS[focusedPlacement].label}`}
                    className={`rounded-xl object-contain shadow-lg ${
                      focusedPayload.aspectRatio === '9:16' ? 'max-h-[420px]' : 'max-h-[320px]'
                    }`}
                  />
                ) : focusedPayload.primaryMediaUrl ? (
                  <img
                    src={focusedPayload.primaryMediaUrl}
                    alt={activeTruck.titulo}
                    className="max-h-[300px] rounded-xl object-cover"
                  />
                ) : (
                  <div className="py-12 text-xs text-slate-400">Sem imagem no cadastro</div>
                )}
              </div>

              <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                {PLACEMENT_FORMAT_SPECS[focusedPlacement].notes}
              </p>

              {/* Adapted Creative Actions */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {adaptedCreativeDataUrl && (
                  <a
                    href={adaptedCreativeDataUrl}
                    download={`criativo-${focusedPlacement}-${activeTruck.id}.png`}
                    className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Baixar PNG ({focusedPayload.aspectRatio})</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={() =>
                    onOpenCreativeModal(activeTruck.id, focusedPayload.primaryMediaUrl)
                  }
                  className="px-3 py-2 rounded-xl bg-[#1877f2] hover:bg-[#0f5fc8] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <Film className="w-3.5 h-3.5" />
                  <span>Estúdio Arte &amp; Vídeo 9:16</span>
                </button>
              </div>
            </div>

            {/* Right (7 cols): Platform-Specific Copy, Hashtags, Trackable Link & Scheduling */}
            <div className="xl:col-span-7 bg-slate-50 dark:bg-[#060f24] rounded-2xl border border-slate-200 dark:border-blue-500/25 p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-600 dark:text-[#4ade80]">
                    Adaptador Independente: {focusedPayload.platformId}
                  </span>
                  <h4 className="text-sm font-black text-slate-900 dark:text-white">
                    Título, Descrição Específica, Hashtags &amp; Link Rastreável
                  </h4>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    void handleCopy(
                      `${focusedPayload.headline}\n\n${effectiveDescription}`,
                      'mc-copy-full',
                      'Texto adaptado da plataforma'
                    )
                  }
                  className="px-3 py-1.5 rounded-xl bg-[#1877f2] hover:bg-[#0f5fc8] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedKey === 'mc-copy-full' ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>Copiar Texto da Plataforma</span>
                </button>
              </div>

              {/* Headline */}
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                  Título / Chamada Principal ({focusedPayload.headline.length} caracteres)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={focusedPayload.headline}
                    className="flex-1 bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      void handleCopy(focusedPayload.headline, 'mc-headline', 'Título')
                    }
                    className="px-3 py-2 rounded-xl bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/30 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    Copiar
                  </button>
                </div>
              </div>

              {/* Editable Platform Description */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <label
                    htmlFor="mc-platform-description"
                    className="font-bold text-slate-700 dark:text-slate-200"
                  >
                    Descrição Específica para {PLACEMENT_FORMAT_SPECS[focusedPlacement].label}
                  </label>
                  <span className="font-mono text-slate-500 dark:text-slate-400">
                    {effectiveDescription.length}/
                    {PLACEMENT_FORMAT_SPECS[focusedPlacement].maxCaptionLength}
                  </span>
                </div>
                <textarea
                  id="mc-platform-description"
                  rows={7}
                  value={effectiveDescription}
                  onChange={(e) => {
                    setCustomDescriptionOverride(e.target.value);
                    setIsDescriptionEdited(true);
                  }}
                  className="w-full bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/30 rounded-xl p-3 text-xs font-mono text-slate-900 dark:text-white leading-relaxed"
                />
              </div>

              {/* Hashtags & Commercial CTA */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                    Chamada Comercial (CTA) &amp; Observação Extra
                  </label>
                  <input
                    type="text"
                    placeholder="Ex: Aceita troca / Financiamento bancário..."
                    value={customCommercialNote}
                    onChange={(e) => setCustomCommercialNote(e.target.value)}
                    className="w-full bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-bold text-slate-700 dark:text-slate-200">
                      Hashtags Segmentadas ({focusedPayload.hashtags.length})
                    </span>
                    {focusedPayload.hashtags.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          void handleCopy(
                            focusedPayload.hashtags.join(' '),
                            'mc-hashtags',
                            'Hashtags'
                          )
                        }
                        className="font-bold text-[#1877f2] hover:underline cursor-pointer"
                      >
                        Copiar hashtags
                      </button>
                    )}
                  </div>
                  <div className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-[11px] text-slate-600 dark:text-slate-300 truncate">
                    {focusedPayload.hashtags.length > 0
                      ? focusedPayload.hashtags.join(' ')
                      : 'Sem hashtags (formato Pesquisa / Classificado Mercado Livre)'}
                  </div>
                </div>
              </div>

              {/* Trackable Link + Scheduling */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-1">
                <div className="sm:col-span-7 space-y-1">
                  <label className="text-[11px] font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1">
                    <Link2 className="w-3.5 h-3.5 text-[#1877f2]" />
                    <span>Link Rastreável para o Anúncio Original (UTM)</span>
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      readOnly
                      value={focusedPayload.trackableLink}
                      className="flex-1 bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-[11px] font-mono text-[#1877f2] dark:text-[#38bdf8]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        void handleCopy(
                          focusedPayload.trackableLink,
                          'mc-utm-link',
                          'Link rastreável'
                        )
                      }
                      className="px-3 py-2 rounded-xl bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/30 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      Copiar
                    </button>
                  </div>
                </div>

                <div className="sm:col-span-5 space-y-1">
                  <label
                    htmlFor="mc-schedule-input"
                    className="text-[11px] font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1"
                  >
                    <Calendar className="w-3.5 h-3.5 text-amber-500" />
                    <span>
                      Agendamento{' '}
                      {PLACEMENT_FORMAT_SPECS[focusedPlacement].supportsScheduling
                        ? '(Suportado)'
                        : '(Imediato)'}
                    </span>
                  </label>
                  <input
                    id="mc-schedule-input"
                    type="datetime-local"
                    disabled={!PLACEMENT_FORMAT_SPECS[focusedPlacement].supportsScheduling}
                    value={scheduledAt}
                    onChange={(e) => setScheduledAt(e.target.value)}
                    className="w-full bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white disabled:opacity-50"
                  />
                </div>
              </div>

              {/* Official API Payload Inspector (Collapsible) */}
              <details className="rounded-xl bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 p-3 text-xs">
                <summary className="cursor-pointer font-extrabold text-slate-800 dark:text-slate-200 flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5">
                    <FileJson className="w-4 h-4 text-[#1877f2]" />
                    <span>Inspecionar Payload Técnico da API Oficial ({focusedPayload.platformId})</span>
                  </span>
                  <span className="text-[11px] font-normal text-slate-500">Clique para expandir</span>
                </summary>
                <div className="mt-2.5 space-y-2">
                  <pre className="p-3 rounded-lg bg-slate-950 text-emerald-300 font-mono text-[11px] overflow-x-auto max-h-48">
                    {JSON.stringify(focusedPayload.officialApiPayloadPreview, null, 2)}
                  </pre>
                  <button
                    type="button"
                    onClick={() =>
                      triggerFileDownload(
                        JSON.stringify(focusedPayload.officialApiPayloadPreview, null, 2),
                        `payload-${focusedPlacement}-${activeTruck.id}.json`,
                        'application/json'
                      )
                    }
                    className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Baixar JSON Oficial ({focusedPlacement})</span>
                  </button>
                </div>
              </details>

              {/* Approval option + Primary Distribution Buttons */}
              <div className="pt-2 border-t border-slate-200 dark:border-blue-900/50 space-y-3">
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={requireApprovalFirst}
                    onChange={(e) => setRequireApprovalFirst(e.target.checked)}
                    className="rounded border-slate-300 text-[#1877f2]"
                  />
                  <span>
                    Enviar para a fila com status <strong>"Aguardando aprovação"</strong> antes de
                    liberar publicação
                  </span>
                </label>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    data-testid="mc-enqueue-assisted-btn"
                    disabled={enqueuing}
                    onClick={() => void handleEnqueueDistributions('manual_assistido')}
                    className="px-4 py-2.5 rounded-xl bg-[#16a34a] hover:bg-[#15803d] disabled:opacity-50 text-white text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer shadow"
                  >
                    {enqueuing ? (
                      <RefreshCw className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send className="w-4 h-4" />
                    )}
                    <span>
                      Preparar &amp; Enfileirar Distribuição ({selectedPlacements.length}{' '}
                      posicionamento(s))
                    </span>
                  </button>

                  {!isPanelMode && (
                    <button
                      type="button"
                      data-testid="mc-enqueue-official-btn"
                      disabled={enqueuing}
                      onClick={() => void handleEnqueueDistributions('api_oficial')}
                      className="px-4 py-2.5 rounded-xl bg-[#1877f2] hover:bg-[#0f5fc8] disabled:opacity-50 text-white text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer shadow"
                    >
                      <Sparkles className="w-4 h-4" />
                      <span>Enfileirar para Disparo via API Oficial</span>
                    </button>
                  )}

                  <a
                    href={focusedPayload.whatsappDirectLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#0b162f] hover:bg-slate-100 border border-slate-200 dark:border-blue-500/30 text-xs font-bold text-slate-800 dark:text-white inline-flex items-center gap-1.5"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-emerald-500" />
                    <span>Compartilhar no WhatsApp Agora</span>
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          MÓDULO 2: CAMPANHAS PAGAS (PATROCINADAS) COM CONFIRMAÇÃO EXPLÍCITA
         ==================================================================== */}
      {hubTab === 'campanhas_pagas' && activeTruck && (
        <div className="space-y-6" data-testid="mc-paid-campaigns-module">
          <div className="bg-slate-50 dark:bg-[#060f24] rounded-2xl border border-slate-200 dark:border-blue-500/25 p-5 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-200 dark:border-blue-900/50">
              <div>
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-amber-600 dark:text-[#facc15]">
                  Módulo Independente de Mídia Paga
                </span>
                <h3 className="text-base font-black text-slate-900 dark:text-white">
                  Configurador de Campanha Patrocinada (Meta Ads &amp; Google Ads)
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Configure objetivo, geolocalização com raio (km), interesses de transporte,
                  orçamento diário/total, datas e destino. Nenhuma campanha paga inicia sem
                  confirmação explícita do administrador.
                </p>
              </div>

              <div className="inline-flex rounded-xl bg-white dark:bg-[#0b162f] p-1 border border-slate-200 dark:border-blue-500/30">
                <button
                  type="button"
                  onClick={() => handleSelectPaidPlatform('meta_ads')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer transition ${
                    paidPlatform === 'meta_ads'
                      ? 'bg-[#1877f2] text-white'
                      : 'text-slate-700 dark:text-slate-200'
                  }`}
                >
                  Meta Ads (Facebook &amp; Instagram)
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectPaidPlatform('google_ads')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer transition ${
                    paidPlatform === 'google_ads'
                      ? 'bg-[#1877f2] text-white'
                      : 'text-slate-700 dark:text-slate-200'
                  }`}
                >
                  Google Ads (Pesquisa, Display, Demand Gen &amp; PMax)
                </button>
              </div>
            </div>

            {/* Row 1: Campaign Name, Objective, Destination */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              <div className="space-y-1">
                <label
                  htmlFor="paid-campaign-name"
                  className="text-xs font-bold text-slate-700 dark:text-slate-200"
                >
                  Nome da Campanha Patrocinada
                </label>
                <input
                  id="paid-campaign-name"
                  type="text"
                  value={paidCampaignName}
                  onChange={(e) => setPaidCampaignName(e.target.value)}
                  className="w-full bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 dark:text-white"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="paid-objective"
                  className="text-xs font-bold text-slate-700 dark:text-slate-200"
                >
                  Objetivo da Campanha
                </label>
                <select
                  id="paid-objective"
                  value={paidObjective}
                  onChange={(e) => setPaidObjective(e.target.value as PaidCampaignObjective)}
                  className="w-full bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 dark:text-white cursor-pointer"
                >
                  <option value="mensagens_whatsapp">Mensagens &amp; Leads no WhatsApp</option>
                  <option value="trafego_anuncio">Tráfego para a Página do Anúncio</option>
                  <option value="captacao_leads">Captação de Compradores &amp; Frotistas</option>
                  <option value="conversoes_catalogo">Vendas de Catálogo de Veículos</option>
                  <option value="alcance_regional">Alcance Regional de Corredor Rodoviário</option>
                </select>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="paid-destination"
                  className="text-xs font-bold text-slate-700 dark:text-slate-200"
                >
                  Destino do Clique
                </label>
                <select
                  id="paid-destination"
                  value={paidDestinationType}
                  onChange={(e) =>
                    setPaidDestinationType(e.target.value as 'site' | 'whatsapp')
                  }
                  className="w-full bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 dark:text-white cursor-pointer"
                >
                  <option value="whatsapp">WhatsApp Comercial Direto (Click-to-WhatsApp)</option>
                  <option value="site">Página do Anúncio no Site (com UTM)</option>
                </select>
              </div>
            </div>

            {/* Row 2: Geographic Targeting (UF, City, Radius km) + Age Min/Max */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
              <div className="space-y-1">
                <label
                  htmlFor="paid-uf"
                  className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1"
                >
                  <MapPin className="w-3.5 h-3.5 text-[#1877f2]" />
                  <span>Estado (UF)</span>
                </label>
                <select
                  id="paid-uf"
                  value={paidUf}
                  onChange={(e) => setPaidUf(e.target.value)}
                  className="w-full bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 dark:text-white cursor-pointer"
                >
                  {BRAZIL_UFS.map((uf) => (
                    <option key={uf} value={uf}>
                      {uf}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1 lg:col-span-2">
                <label
                  htmlFor="paid-city"
                  className="text-xs font-bold text-slate-700 dark:text-slate-200"
                >
                  Cidade / Polo Logístico
                </label>
                <input
                  id="paid-city"
                  type="text"
                  value={paidCity}
                  onChange={(e) => setPaidCity(e.target.value)}
                  className="w-full bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="paid-radius"
                  className="text-xs font-bold text-slate-700 dark:text-slate-200"
                >
                  Raio Geográfico (km)
                </label>
                <input
                  id="paid-radius"
                  type="number"
                  min={5}
                  max={800}
                  value={paidRadiusKm}
                  onChange={(e) => setPaidRadiusKm(Math.max(5, Number(e.target.value) || 40))}
                  className="w-full bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs font-extrabold text-slate-900 dark:text-white tabular-nums"
                />
              </div>

              <div className="space-y-1">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200 block">
                  Faixa Etária (Anos)
                </span>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    aria-label="Idade mínima"
                    min={18}
                    max={65}
                    value={paidAgeMin}
                    onChange={(e) => setPaidAgeMin(Number(e.target.value) || 25)}
                    className="w-full bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/30 rounded-xl px-2.5 py-2 text-xs font-bold text-center text-slate-900 dark:text-white tabular-nums"
                  />
                  <span className="text-xs text-slate-400">a</span>
                  <input
                    type="number"
                    aria-label="Idade máxima"
                    min={18}
                    max={65}
                    value={paidAgeMax}
                    onChange={(e) => setPaidAgeMax(Number(e.target.value) || 60)}
                    className="w-full bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/30 rounded-xl px-2.5 py-2 text-xs font-bold text-center text-slate-900 dark:text-white tabular-nums"
                  />
                </div>
              </div>
            </div>

            {/* Row 3: Target Audience Summary, Interests & Extra Criteria */}
            <div className="space-y-2">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-200 block">
                Interesses Relacionados a Caminhões e Transportes ({paidInterests.length}{' '}
                selecionado(s))
              </span>
              <div className="flex flex-wrap gap-1.5">
                {HEAVY_VEHICLE_AD_INTERESTS.map((interest) => {
                  const active = paidInterests.includes(interest);
                  return (
                    <button
                      key={interest}
                      type="button"
                      onClick={() => handleTogglePaidInterest(interest)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                        active
                          ? 'bg-[#1877f2] border-[#1877f2] text-white'
                          : 'bg-white dark:bg-[#0b162f] border-slate-200 dark:border-blue-500/25 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {active ? '✓ ' : '+ '}
                      {interest}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                <div className="space-y-1">
                  <label
                    htmlFor="paid-audience-summary"
                    className="text-xs font-bold text-slate-700 dark:text-slate-200"
                  >
                    Público-Alvo Principal
                  </label>
                  <input
                    id="paid-audience-summary"
                    type="text"
                    value={paidAudienceSummary}
                    onChange={(e) => setPaidAudienceSummary(e.target.value)}
                    className="w-full bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                </div>
                <div className="space-y-1">
                  <label
                    htmlFor="paid-extra-criteria"
                    className="text-xs font-bold text-slate-700 dark:text-slate-200"
                  >
                    Demais Critérios Permitidos / Segmentação Comportamental
                  </label>
                  <input
                    id="paid-extra-criteria"
                    type="text"
                    value={paidExtraCriteria}
                    onChange={(e) => setPaidExtraCriteria(e.target.value)}
                    className="w-full bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                </div>
              </div>
            </div>

            {/* Row 4: Daily Budget, Total Budget, Start Date, End Date */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div className="space-y-1">
                <label
                  htmlFor="paid-daily-budget"
                  className="text-xs font-bold text-slate-700 dark:text-slate-200"
                >
                  Orçamento Diário (R$/dia)
                </label>
                <input
                  id="paid-daily-budget"
                  type="number"
                  min={15}
                  max={50000}
                  value={paidDailyBudget}
                  onChange={(e) => setPaidDailyBudget(Math.max(15, Number(e.target.value) || 15))}
                  className="w-full bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs font-extrabold text-slate-900 dark:text-white tabular-nums"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="paid-total-budget"
                  className="text-xs font-bold text-slate-700 dark:text-slate-200"
                >
                  Teto de Orçamento Total (R$)
                </label>
                <input
                  id="paid-total-budget"
                  type="number"
                  min={15}
                  max={500000}
                  value={paidTotalBudget}
                  onChange={(e) => setPaidTotalBudget(Math.max(15, Number(e.target.value) || 100))}
                  className="w-full bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs font-extrabold text-slate-900 dark:text-white tabular-nums"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="paid-start-date"
                  className="text-xs font-bold text-slate-700 dark:text-slate-200"
                >
                  Data Inicial
                </label>
                <input
                  id="paid-start-date"
                  type="date"
                  value={paidStartDate}
                  onChange={(e) => setPaidStartDate(e.target.value)}
                  className="w-full bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 dark:text-white"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="paid-end-date"
                  className="text-xs font-bold text-slate-700 dark:text-slate-200"
                >
                  Data Final
                </label>
                <input
                  id="paid-end-date"
                  type="date"
                  value={paidEndDate}
                  onChange={(e) => setPaidEndDate(e.target.value)}
                  className="w-full bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 dark:text-white"
                />
              </div>
            </div>

            {/* Row 5: Sponsored Placements & Creative Copy */}
            <div className="space-y-2">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-200 block">
                Posicionamentos Patrocinados ({paidPlacements.length})
              </span>
              <div className="flex flex-wrap gap-2">
                {(paidPlatform === 'meta_ads'
                  ? ([
                      'facebook_feed',
                      'instagram_feed',
                      'facebook_stories',
                      'instagram_stories',
                      'instagram_reels',
                      'facebook_reels',
                    ] as MultichannelPlacementId[])
                  : ([
                      'google_search',
                      'google_display',
                      'google_demand_gen',
                      'google_pmax',
                    ] as MultichannelPlacementId[])
                ).map((plId) => {
                  const active = paidPlacements.includes(plId);
                  return (
                    <button
                      key={plId}
                      type="button"
                      onClick={() => handleTogglePaidPlacement(plId)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                        active
                          ? 'bg-emerald-600 border-emerald-600 text-white'
                          : 'bg-white dark:bg-[#0b162f] border-slate-200 dark:border-blue-500/25 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {active ? '✓ ' : ''}
                      {PLACEMENT_FORMAT_SPECS[plId].label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5">
              <div className="md:col-span-5 space-y-1">
                <label
                  htmlFor="paid-headline"
                  className="text-xs font-bold text-slate-700 dark:text-slate-200"
                >
                  Título do Anúncio Patrocinado
                </label>
                <input
                  id="paid-headline"
                  type="text"
                  value={paidHeadline}
                  onChange={(e) => setPaidHeadline(e.target.value)}
                  className="w-full bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 dark:text-white"
                />
                <div className="text-[11px] text-slate-500 dark:text-slate-400 pt-1">
                  Destino configurado:{' '}
                  <span className="font-mono text-[#1877f2] dark:text-[#38bdf8] break-all">
                    {paidDestinationUrl}
                  </span>
                </div>
              </div>

              <div className="md:col-span-7 space-y-1">
                <label
                  htmlFor="paid-primary-text"
                  className="text-xs font-bold text-slate-700 dark:text-slate-200"
                >
                  Texto Principal &amp; Chamada do Criativo
                </label>
                <textarea
                  id="paid-primary-text"
                  rows={3}
                  value={paidPrimaryText}
                  onChange={(e) => setPaidPrimaryText(e.target.value)}
                  className="w-full bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/30 rounded-xl p-2.5 text-xs text-slate-900 dark:text-white"
                />
              </div>
            </div>

            {/* Estimated Budget Summary & Mandatory Explicit Admin Confirmation Box */}
            <div className="rounded-2xl border-2 border-amber-400/70 dark:border-amber-400/50 bg-amber-50/90 dark:bg-amber-950/25 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5" />
                    Resumo de Orçamento Estimado &amp; Trava de Confirmação Obrigatória
                  </span>
                  <p className="text-xs text-slate-700 dark:text-slate-200">
                    Período: <strong>{paidBudgetEstimate.durationDays} dia(s)</strong> (
                    {paidStartDate} até {paidEndDate}) · Região:{' '}
                    <strong>
                      {paidCity}/{paidUf} (raio {paidRadiusKm} km)
                    </strong>{' '}
                    · Idade: <strong>{paidAgeMin} a {paidAgeMax} anos</strong>
                  </p>
                </div>

                <div className="text-right">
                  <div className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                    Orçamento Total Estimado no Período
                  </div>
                  <div
                    data-testid="paid-estimated-budget"
                    className="text-xl font-black text-emerald-700 dark:text-[#4ade80] tabular-nums"
                  >
                    R$ {paidBudgetEstimate.estimatedTotalBrl.toLocaleString('pt-BR', {
                      minimumFractionDigits: 2,
                    })}{' '}
                    <span className="text-xs font-bold text-slate-500">
                      (R$ {paidBudgetEstimate.effectiveDailyBrl}/dia)
                    </span>
                  </div>
                </div>
              </div>

              <label className="flex items-start gap-2.5 pt-2 border-t border-amber-300/60 dark:border-amber-500/30 text-xs font-extrabold text-slate-900 dark:text-white cursor-pointer">
                <input
                  type="checkbox"
                  data-testid="paid-admin-confirm-checkbox"
                  checked={paidAdminConfirmed}
                  onChange={(e) => setPaidAdminConfirmed(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded border-amber-500 text-[#1877f2]"
                />
                <span>
                  CONFIRMAÇÃO EXPLÍCITA DO ADMINISTRADOR: Confirmo o orçamento estimado de R${' '}
                  {paidBudgetEstimate.estimatedTotalBrl.toLocaleString('pt-BR', {
                    minimumFractionDigits: 2,
                  })}
                  , a segmentação em {paidCity}/{paidUf} (+{paidRadiusKm} km) e autorizo o registro
                  desta campanha patrocinada para o veículo &ldquo;{activeTruck.titulo}&rdquo;.
                </span>
              </label>

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="button"
                  data-testid="paid-submit-assisted-btn"
                  disabled={submittingPaid || !paidAdminConfirmed}
                  onClick={() => void handleCreatePaidCampaign('manual_assistido')}
                  className="px-4 py-2.5 rounded-xl bg-[#16a34a] hover:bg-[#15803d] disabled:opacity-40 text-white text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer shadow"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Confirmar &amp; Preparar Campanha Patrocinada</span>
                </button>

                {!isPanelMode && (
                  <button
                    type="button"
                    data-testid="paid-submit-official-btn"
                    disabled={submittingPaid || !paidAdminConfirmed}
                    onClick={() => void handleCreatePaidCampaign('api_oficial')}
                    className="px-4 py-2.5 rounded-xl bg-[#1877f2] hover:bg-[#0f5fc8] disabled:opacity-40 text-white text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer shadow"
                  >
                    <Send className="w-4 h-4" />
                    <span>Confirmar &amp; Enviar via API Oficial ({paidPlatform === 'meta_ads' ? 'Meta Ads' : 'Google Ads'})</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Registered Paid Campaigns List */}
          <div className="bg-slate-50 dark:bg-[#060f24] rounded-2xl border border-slate-200 dark:border-blue-500/25 p-4 space-y-3">
            <h4 className="text-sm font-black text-slate-900 dark:text-white">
              Situação das Campanhas Patrocinadas Registradas ({paidCampaigns.length})
            </h4>

            {paidCampaigns.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
                Nenhuma campanha patrocinada iniciada ainda. Configure os parâmetros acima e marque a
                confirmação explícita do administrador.
              </p>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-blue-900/50">
                {paidCampaigns.map((camp) => {
                  const statusMeta =
                    DISTRIBUTION_STATUS_LABELS[camp.status] ||
                    DISTRIBUTION_STATUS_LABELS.preparando;
                  return (
                    <div
                      key={camp.id}
                      className="py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-black text-slate-900 dark:text-white">
                            {camp.campaignName}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-md border text-[10px] font-extrabold ${statusMeta.badgeClass}`}
                          >
                            {statusMeta.label}
                          </span>
                          <span className="text-[11px] font-bold text-[#1877f2] dark:text-[#38bdf8]">
                            {camp.platformId === 'meta_ads' ? 'Meta Ads' : 'Google Ads'}
                          </span>
                          {camp.externalCampaignId && (
                            <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                              ID: {camp.externalCampaignId}
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-600 dark:text-slate-300">
                          Veículo: <strong>{camp.truckTitle}</strong> · Região:{' '}
                          <strong>
                            {camp.cidade}/{camp.estadoUf} (+{camp.radiusKm} km)
                          </strong>{' '}
                          · Idade: {camp.ageMin}-{camp.ageMax} · Orçamento:{' '}
                          <strong className="text-emerald-700 dark:text-[#4ade80]">
                            R$ {camp.dailyBudgetBrl}/dia (Estimado R$ {camp.estimatedTotalBrl})
                          </strong>{' '}
                          · Destino: {camp.destinationType.toUpperCase()}
                        </div>
                        {camp.errorMessage && (
                          <div className="text-[11px] text-rose-600 dark:text-rose-400 font-semibold flex items-center gap-1">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                            <span>{camp.errorMessage}</span>
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {camp.status !== 'publicado' && (
                          <button
                            type="button"
                            onClick={() => void handlePaidStatusChange(camp.id, 'publicado')}
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold cursor-pointer"
                          >
                            Marcar Publicado
                          </button>
                        )}
                        {camp.status !== 'pausado' && (
                          <button
                            type="button"
                            onClick={() => void handlePaidStatusChange(camp.id, 'pausado')}
                            className="px-2.5 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-[11px] font-bold cursor-pointer"
                          >
                            Pausar
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            triggerFileDownload(
                              JSON.stringify(camp, null, 2),
                              `campanha-paga-${camp.id}.json`,
                              'application/json'
                            )
                          }
                          className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/30 text-slate-700 dark:text-slate-200 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Download className="w-3 h-3" />
                          <span>JSON</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ====================================================================
          MÓDULO 3: CONTAS CONECTADAS (OAUTH OFICIAL) & DIAGNÓSTICO DE APIS
         ==================================================================== */}
      {hubTab === 'contas_diagnostico' && (
        <div className="space-y-6" data-testid="mc-accounts-diagnostic-module">
          {/* Security Notice */}
          <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="text-xs font-extrabold text-emerald-800 dark:text-[#4ade80] flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4" />
                <span>Proteção de Credenciais e Tokens no Backend</span>
              </div>
              <p className="text-xs text-slate-700 dark:text-slate-200">
                Tokens OAuth e chaves de API permanecem isolados exclusivamente no servidor (
                <code className="font-mono">data/multichannel-store.json</code> e variáveis de
                ambiente). O navegador nunca recebe tokens brutos e nenhuma conexão ou métrica é
                simulada.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void refreshServerState()}
              className="px-3 py-2 rounded-xl bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/30 text-xs font-bold text-slate-800 dark:text-white inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingState ? 'animate-spin' : ''}`} />
              <span>Atualizar Status</span>
            </button>
          </div>

          {oauthNotice && (
            <div className="rounded-2xl border border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-950/30 p-4 space-y-2 text-xs">
              <div className="font-extrabold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>Configuração OAuth Necessária no Servidor ({oauthNotice.providerId})</span>
              </div>
              <p className="text-amber-800 dark:text-amber-100">{oauthNotice.error}</p>
              {oauthNotice.missingEnvVars && oauthNotice.missingEnvVars.length > 0 && (
                <div className="text-[11px] font-mono text-slate-700 dark:text-slate-200">
                  Variáveis em Settings &gt; Secrets:{' '}
                  <strong>{oauthNotice.missingEnvVars.join(', ')}</strong>
                </div>
              )}
              {oauthNotice.callbackUrl && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                    Callback URL Oficial:
                  </span>
                  <code className="px-2 py-1 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-blue-500/30 font-mono text-[11px] text-[#1877f2] dark:text-[#38bdf8]">
                    {oauthNotice.callbackUrl}
                  </code>
                  <button
                    type="button"
                    onClick={() =>
                      void handleCopy(
                        oauthNotice.callbackUrl!,
                        'oauth-cb-url',
                        'Callback URL OAuth'
                      )
                    }
                    className="px-2.5 py-1 rounded-lg bg-[#1877f2] text-white text-[11px] font-bold cursor-pointer"
                  >
                    Copiar URL
                  </button>
                </div>
              )}
            </div>
          )}

          {/* ================================================================
              CENTRAL OFICIAL DE INTEGRAÇÕES META (GRAPH API & CLOUD API)
             ================================================================ */}
          <div className="space-y-4" data-testid="mc-meta-suite-section">
            <MetaAiaFeedStrip onNotify={onNotify} />

            {/* Parte 2 & 3: Importador XML de Estoque das Revendas (Entrada + Baixa Automática + Agenda) */}
            <DealerXmlImporterPanel
              xmlFeeds={xmlFeeds}
              xmlScheduler={xmlScheduler}
              isPanelMode={isPanelMode}
              onFeedsChange={(nextFeeds, nextLogs) => {
                setXmlFeeds(nextFeeds);
                if (nextLogs) setOperationLogs(nextLogs);
              }}
              onSchedulerChange={(nextSched, nextLogs) => {
                setXmlScheduler(nextSched);
                if (nextLogs) setOperationLogs(nextLogs);
              }}
              onApplyCatalogBatch={(batch) => {
                onApplyXmlSyncBatch?.(batch);
              }}
              onNotify={onNotify}
            />

            {/* Parte 2: Telegram Bot API Oficial (100% Gratuito, Sem App Review) */}
            <TelegramBotCard
              account={accounts.find((a) => a.providerId === 'telegram_bot')}
              isPanelMode={isPanelMode}
              onAccountsUpdated={(nextAccounts, nextLogs) => {
                setAccounts(nextAccounts);
                if (nextLogs) setOperationLogs(nextLogs);
              }}
              onNotify={onNotify}
            />

            <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-slate-200 dark:border-blue-900/50">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-md bg-[#1877f2] text-white text-[10px] font-black tracking-wide uppercase">
                    Meta Oficial
                  </span>
                  <h3 className="text-sm font-black text-slate-900 dark:text-white">
                    Central Oficial de Integrações Meta (Graph API v22+ &amp; Cloud API)
                  </h3>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Gerenciamento de credenciais oficiais com criptografia autenticada AES-256-GCM no servidor.
                  Tokens de longa duração (60 dias), publicação nativa de fotos/feed e WhatsApp Cloud API.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-extrabold">
                <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-[#4ade80] border border-emerald-500/30">
                  AES-256-GCM Ativo
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-blue-500/15 text-[#1877f2] dark:text-[#38bdf8] border border-blue-500/30">
                  Graph API v22+
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-purple-500/15 text-purple-700 dark:text-purple-300 border border-purple-500/30">
                  Tokens 60 Dias
                </span>
              </div>
            </div>

            {/* Meta Suite Cards Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {accounts
                .filter((a) =>
                  [
                    'facebook_business',
                    'instagram_professional',
                    'whatsapp_business',
                    'meta_ad_account',
                  ].includes(a.providerId)
                )
                .map((acc) => {
                  const testRes = testResults[acc.providerId];
                  const isTesting = testingProviderId === acc.providerId;
                  const isRenewing = renewingProviderId === acc.providerId;

                  return (
                    <div
                      key={acc.providerId}
                      data-testid={`mc-account-card-${acc.providerId}`}
                      className="bg-slate-50 dark:bg-[#060f24] rounded-2xl border border-slate-200 dark:border-blue-500/25 p-4 flex flex-col justify-between gap-3 shadow-xs hover:border-[#1877f2]/50 transition"
                    >
                      <div className="space-y-3">
                        {/* Header & Status */}
                        <div className="flex items-start justify-between gap-2">
                          <div className="space-y-0.5">
                            <span className="text-[10px] font-mono font-bold uppercase text-[#1877f2] dark:text-[#38bdf8]">
                              {acc.providerId === 'facebook_business' && 'Facebook Pages API'}
                              {acc.providerId === 'instagram_professional' && 'Instagram Content Publishing API'}
                              {acc.providerId === 'whatsapp_business' && 'WhatsApp Business Cloud API'}
                              {acc.providerId === 'meta_ad_account' && 'Meta Marketing API (Ads)'}
                            </span>
                            <h4 className="text-xs font-black text-slate-900 dark:text-white">
                              {acc.label}
                            </h4>
                          </div>

                          <span
                            className={`px-2.5 py-1 rounded-md text-[10px] font-extrabold border shrink-0 ${
                              acc.connected
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-[#4ade80] border-emerald-500/30'
                                : acc.oauthClientConfigured
                                  ? 'bg-blue-500/15 text-[#1877f2] dark:text-[#38bdf8] border-blue-500/30'
                                  : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                            }`}
                          >
                            {acc.connected
                              ? 'Conectado (AES-256 no Servidor)'
                              : acc.oauthClientConfigured
                                ? 'Pronto para OAuth'
                                : 'Aguardando Credenciais'}
                          </span>
                        </div>

                        {/* Connected Account Details */}
                        {acc.connected ? (
                          <div className="rounded-xl bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/20 p-3 space-y-2 text-xs">
                            {/* Facebook Specific: Active Page & Selector */}
                            {acc.providerId === 'facebook_business' && (
                              <div className="space-y-2">
                                <div className="flex items-center justify-between">
                                  <span className="text-[11px] text-slate-500">Página Ativa:</span>
                                  <span className="font-bold text-slate-900 dark:text-white truncate max-w-[200px]">
                                    {acc.activePageName || acc.accountName || 'Página Meta'}
                                  </span>
                                </div>
                                {acc.activePageId && (
                                  <div className="flex items-center justify-between text-[10px] font-mono text-slate-500">
                                    <span>Page ID:</span>
                                    <span>{acc.activePageId}</span>
                                  </div>
                                )}

                                {/* Page Switcher Dropdown */}
                                {acc.pagesAvailable && acc.pagesAvailable.length > 0 && (
                                  <div className="pt-1 border-t border-slate-100 dark:border-slate-800 space-y-1">
                                    <label
                                      htmlFor="fb-page-select"
                                      className="text-[10px] font-bold text-slate-600 dark:text-slate-300 block"
                                    >
                                      Trocar Página Ativa ({acc.pagesAvailable.length} disponível(is)):
                                    </label>
                                    <select
                                      id="fb-page-select"
                                      disabled={pageSelecting}
                                      value={acc.activePageId || ''}
                                      onChange={(e) => void handleSelectMetaPage(e.target.value)}
                                      className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-blue-500/30 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-900 dark:text-white cursor-pointer"
                                    >
                                      {acc.pagesAvailable.map((pg) => (
                                        <option key={pg.id} value={pg.id}>
                                          {pg.name} (ID: {pg.id})
                                          {pg.instagramUsername ? ` · IG: @${pg.instagramUsername}` : ''}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                )}
                              </div>
                            )}

                            {/* Instagram Specific */}
                            {acc.providerId === 'instagram_professional' && (
                              <div className="space-y-1">
                                <div className="flex items-center justify-between">
                                  <span className="text-[11px] text-slate-500">Perfil Profissional:</span>
                                  <span className="font-extrabold text-[#1877f2] dark:text-[#38bdf8]">
                                    @{acc.activeInstagramUsername || acc.accountName || 'instagram_business'}
                                  </span>
                                </div>
                                {acc.activeInstagramId && (
                                  <div className="flex items-center justify-between text-[10px] font-mono text-slate-500">
                                    <span>IG User ID:</span>
                                    <span>{acc.activeInstagramId}</span>
                                  </div>
                                )}
                                <p className="text-[10px] text-slate-500 leading-tight pt-0.5">
                                  Publicação oficial em contêineres de mídia (POST /{'{ig_user_id}'}/media e /media_publish).
                                </p>
                              </div>
                            )}

                            {/* WhatsApp Specific */}
                            {acc.providerId === 'whatsapp_business' && (
                              <div className="space-y-1">
                                <div className="flex items-center justify-between">
                                  <span className="text-[11px] text-slate-500">Phone Number ID:</span>
                                  <span className="font-mono font-bold text-slate-900 dark:text-white">
                                    {acc.phoneNumberId || 'Pendente'}
                                  </span>
                                </div>
                                {acc.wabaId && (
                                  <div className="flex items-center justify-between text-[10px] font-mono text-slate-500">
                                    <span>WABA ID:</span>
                                    <span>{acc.wabaId}</span>
                                  </div>
                                )}
                                {acc.phoneNumberDisplay && (
                                  <div className="flex items-center justify-between text-[11px] text-emerald-700 dark:text-[#4ade80] font-semibold">
                                    <span>Número Comercial:</span>
                                    <span>{acc.phoneNumberDisplay}</span>
                                  </div>
                                )}
                              </div>
                            )}

                            {/* Meta Ads Specific */}
                            {acc.providerId === 'meta_ad_account' && (
                              <div className="space-y-1">
                                <div className="flex items-center justify-between">
                                  <span className="text-[11px] text-slate-500">Conta de Anúncios:</span>
                                  <span className="font-mono font-bold text-slate-900 dark:text-white">
                                    {acc.externalAccountIdMasked || acc.accountName || 'act_...'}
                                  </span>
                                </div>
                                <div className="text-[10px] text-slate-500">
                                  Meta Marketing API v22+ · ads_management
                                </div>
                              </div>
                            )}

                            {/* Token Validity and Expiry */}
                            <div className="pt-1.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px]">
                              <span className="text-slate-500">Validade do Token:</span>
                              <span className="font-semibold text-emerald-700 dark:text-[#4ade80] inline-flex items-center gap-1">
                                <Clock className="w-3 h-3" />
                                {acc.tokenExpiresAt
                                  ? `Expira em ${new Date(acc.tokenExpiresAt).toLocaleDateString('pt-BR')}`
                                  : 'Token Perpétuo de Página'}
                              </span>
                            </div>

                            {acc.scopesGranted.length > 0 && (
                              <div className="text-[10px] text-slate-500 truncate pt-0.5">
                                Escopos: {acc.scopesGranted.join(', ')}
                              </div>
                            )}
                          </div>
                        ) : (
                          <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                            {acc.requirementNotice}
                          </p>
                        )}

                        {/* Live Connection Test Banner */}
                        {testRes && (
                          <div
                            className={`p-2.5 rounded-xl border text-xs space-y-1 ${
                              testRes.ok
                                ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-500/30 text-emerald-800 dark:text-emerald-200'
                                : 'bg-rose-50 dark:bg-rose-950/30 border-rose-500/30 text-rose-800 dark:text-rose-200'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1 font-bold text-[11px]">
                              <span className="inline-flex items-center gap-1">
                                {testRes.ok ? (
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                                ) : (
                                  <AlertCircle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                                )}
                                <span>{testRes.ok ? 'Graph API Conectada' : 'Falha na Validação'}</span>
                              </span>
                              <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-black/5 dark:bg-white/10">
                                ⚡ {testRes.latencyMs}ms
                              </span>
                            </div>
                            <p className="text-[11px] leading-tight">{testRes.message}</p>
                            {testRes.scopes && testRes.scopes.length > 0 && (
                              <div className="text-[10px] opacity-80 truncate">
                                Escopos validados: {testRes.scopes.join(', ')}
                              </div>
                            )}
                          </div>
                        )}

                        {/* Error message from account */}
                        {acc.errorMessage && !testRes && (
                          <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-500/40 text-[11px] text-amber-800 dark:text-amber-200 flex items-start gap-1.5">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                            <span>{acc.errorMessage}</span>
                          </div>
                        )}
                      </div>

                      {/* Action Buttons */}
                      <div className="pt-2.5 border-t border-slate-200 dark:border-blue-900/50 flex flex-wrap items-center justify-between gap-2">
                        {!isPanelMode ? (
                          <div className="flex flex-wrap items-center gap-1.5 w-full">
                            {/* WhatsApp Config Modal Trigger */}
                            {acc.providerId === 'whatsapp_business' && (
                              <button
                                type="button"
                                onClick={handleOpenWaModal}
                                className="px-3 py-1.5 rounded-xl bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/30 hover:border-[#1877f2] text-slate-800 dark:text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                <Settings className="w-3.5 h-3.5 text-[#1877f2]" />
                                <span>Configurar Cloud API</span>
                              </button>
                            )}

                            {/* Test Connection Button */}
                            <button
                              type="button"
                              disabled={isTesting}
                              onClick={() => void handleTestConnection(acc.providerId)}
                              className="px-3 py-1.5 rounded-xl bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/30 hover:border-emerald-500 text-slate-800 dark:text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                            >
                              <Activity className={`w-3.5 h-3.5 text-emerald-500 ${isTesting ? 'animate-spin' : ''}`} />
                              <span>{isTesting ? 'Testando...' : 'Testar Conexão'}</span>
                            </button>

                            {/* Renew Token Button (Meta platforms with tokens) */}
                            {acc.connected && acc.providerId !== 'whatsapp_business' && (
                              <button
                                type="button"
                                disabled={isRenewing}
                                onClick={() => void handleRenewToken(acc.providerId)}
                                className="px-3 py-1.5 rounded-xl bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/30 hover:border-blue-500 text-slate-800 dark:text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                              >
                                <RefreshCw className={`w-3.5 h-3.5 text-[#1877f2] ${isRenewing ? 'animate-spin' : ''}`} />
                                <span>{isRenewing ? 'Renovando...' : 'Renovar Token (60d)'}</span>
                              </button>
                            )}

                            {/* Connect / Disconnect */}
                            {acc.connected ? (
                              <button
                                type="button"
                                onClick={() => void handleDisconnectAccount(acc.providerId)}
                                className="ml-auto px-2.5 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-500/15 hover:bg-rose-100 text-rose-700 dark:text-rose-300 text-xs font-bold cursor-pointer"
                              >
                                Desconectar
                              </button>
                            ) : acc.providerId !== 'whatsapp_business' ? (
                              <button
                                type="button"
                                onClick={() => void handleConnectOAuthProvider(acc.providerId)}
                                className="ml-auto px-3 py-1.5 rounded-xl bg-[#1877f2] hover:bg-[#0f5fc8] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                <KeyRound className="w-3.5 h-3.5" />
                                <span>Conectar via OAuth</span>
                              </button>
                            ) : null}
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-500">
                            Gerenciado pelo administrador do portal
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>

          {/* ================================================================
              DEMAIS PLATAFORMAS CONECTADAS (GOOGLE ADS, YOUTUBE & MERCADO LIVRE)
             ================================================================ */}
          <div className="space-y-3 pt-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-600 dark:text-slate-300">
                Demais Contas &amp; Redes Conectadas ({accounts.filter((a) => !['facebook_business', 'instagram_professional', 'whatsapp_business', 'meta_ad_account'].includes(a.providerId)).length})
              </h3>
              <span className="text-[11px] text-slate-500">OAuth Oficial &amp; APIs de Terceiros</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {accounts
                .filter(
                  (a) =>
                    !['facebook_business', 'instagram_professional', 'whatsapp_business', 'meta_ad_account'].includes(
                      a.providerId
                    )
                )
                .map((acc) => {
                  const testRes = testResults[acc.providerId];
                  const isTesting = testingProviderId === acc.providerId;

                  return (
                    <div
                      key={acc.providerId}
                      data-testid={`mc-account-card-${acc.providerId}`}
                      className="bg-slate-50 dark:bg-[#060f24] rounded-2xl border border-slate-200 dark:border-blue-500/25 p-4 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <h4 className="text-xs font-black text-slate-900 dark:text-white">
                            {acc.label}
                          </h4>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold border shrink-0 ${
                              acc.connected
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-[#4ade80] border-emerald-500/30'
                                : acc.oauthClientConfigured
                                  ? 'bg-blue-500/15 text-[#1877f2] dark:text-[#38bdf8] border-blue-500/30'
                                  : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                            }`}
                          >
                            {acc.connected
                              ? 'Conectado (Servidor)'
                              : acc.oauthClientConfigured
                                ? 'Pronto para OAuth'
                                : 'Aguardando Credenciais'}
                          </span>
                        </div>

                        <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                          {acc.requirementNotice}
                        </p>

                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          {acc.requiresAppReview && (
                            <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-800 dark:text-amber-300 text-[10px] font-bold">
                              Exige Aprovação de App
                            </span>
                          )}
                          {acc.requiresCommercialPlan && (
                            <span className="px-2 py-0.5 rounded bg-purple-500/15 text-purple-800 dark:text-purple-300 text-[10px] font-bold">
                              Requer Pacote / Faturamento
                            </span>
                          )}
                        </div>

                        {acc.connected && (
                          <div className="text-[11px] text-emerald-700 dark:text-emerald-300 font-semibold space-y-0.5 pt-1">
                            <div>
                              Conta: <strong>{acc.accountName || acc.providerId}</strong>{' '}
                              {acc.externalAccountIdMasked ? `(${acc.externalAccountIdMasked})` : ''}
                            </div>
                            {acc.scopesGranted.length > 0 && (
                              <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                                Escopos: {acc.scopesGranted.join(', ')}
                              </div>
                            )}
                          </div>
                        )}

                        {testRes && (
                          <div
                            className={`p-2 rounded-lg border text-xs ${
                              testRes.ok
                                ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-500/30 text-emerald-800 dark:text-emerald-200'
                                : 'bg-rose-50 dark:bg-rose-950/30 border-rose-500/30 text-rose-800 dark:text-rose-200'
                            }`}
                          >
                            <span className="font-bold text-[11px]">
                              {testRes.ok ? `⚡ Conexão OK (${testRes.latencyMs}ms)` : 'Falha na validação'}
                            </span>
                            <p className="text-[10px] mt-0.5 leading-tight">{testRes.message}</p>
                          </div>
                        )}
                      </div>

                      <div className="pt-2.5 border-t border-slate-200 dark:border-blue-900/50 flex items-center justify-between gap-2">
                        {!isPanelMode ? (
                          <div className="flex items-center justify-between w-full gap-2">
                            <button
                              type="button"
                              disabled={isTesting}
                              onClick={() => void handleTestConnection(acc.providerId)}
                              className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/30 text-slate-800 dark:text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                            >
                              <Activity className={`w-3.5 h-3.5 text-emerald-500 ${isTesting ? 'animate-spin' : ''}`} />
                              <span>{isTesting ? 'Testando...' : 'Testar'}</span>
                            </button>

                            {acc.connected ? (
                              <button
                                type="button"
                                onClick={() => void handleDisconnectAccount(acc.providerId)}
                                className="px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-500/15 hover:bg-rose-100 text-rose-700 dark:text-rose-300 text-xs font-bold cursor-pointer"
                              >
                                Desconectar
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => void handleConnectOAuthProvider(acc.providerId)}
                                className="px-3 py-1.5 rounded-xl bg-[#1877f2] hover:bg-[#0f5fc8] text-white text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <KeyRound className="w-3.5 h-3.5" />
                                <span>Conectar OAuth</span>
                              </button>
                            )}
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-500">
                            Gerenciado pelo administrador do portal
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>

          {/* Diagnóstico Completo de Integrações Oficiais vs. Dependências Externas */}
          <div className="bg-slate-50 dark:bg-[#060f24] rounded-2xl border border-slate-200 dark:border-blue-500/25 p-5 space-y-4">
            <div>
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#1877f2] dark:text-[#38bdf8]">
                Auditoria Arquitetural &amp; Diagnóstico de Integrações
              </span>
              <h3 className="text-base font-black text-slate-900 dark:text-white">
                Funcionalidades Operacionais vs. Dependências de Autorização Externa
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Separação transparente entre o que opera imediatamente no sistema e o que depende de
                aprovação de aplicativo, token de desenvolvedor ou pacote comercial externo.
              </p>
            </div>

            <div className="space-y-3">
              {MULTICHANNEL_DIAGNOSTIC_SPECS.map((spec) => (
                <div
                  key={spec.platformId}
                  className="bg-white dark:bg-[#0b162f] rounded-xl border border-slate-200 dark:border-blue-500/25 p-4 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="text-xs font-black text-slate-900 dark:text-white">
                        {spec.name}
                      </h4>
                      <code className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-900 text-[11px] font-mono text-[#1877f2] dark:text-[#38bdf8]">
                        {spec.officialApiName}
                      </code>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-extrabold">
                      <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-[#4ade80]">
                        Adaptador &amp; Fluxo Assistido: 100% Operacional
                      </span>
                      <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-800 dark:text-amber-300">
                        API Direta: Requer OAuth + Aprovação Externa
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 text-xs">
                    <div className="space-y-1">
                      <div className="text-[11px] font-extrabold text-slate-700 dark:text-slate-200">
                        Requisitos de Aprovação &amp; Pacote Comercial
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                        {spec.externalApprovalRequired}
                      </p>
                      {spec.commercialPackageRequired && (
                        <p className="text-[11px] text-purple-700 dark:text-purple-300 font-semibold">
                          Pacote Comercial: {spec.commercialPackageRequired}
                        </p>
                      )}
                    </div>

                    <div className="space-y-1">
                      <div className="text-[11px] font-extrabold text-slate-700 dark:text-slate-200">
                        Limitações Técnicas da API Oficial
                      </div>
                      <ul className="list-disc list-inside text-[11px] text-slate-600 dark:text-slate-300 space-y-0.5">
                        {spec.technicalLimitations.map((lim, i) => (
                          <li key={i}>{lim}</li>
                        ))}
                      </ul>
                    </div>

                    <div className="space-y-1">
                      <div className="text-[11px] font-extrabold text-emerald-700 dark:text-[#4ade80]">
                        Fluxo Alternativo de Publicação Manual Assistida
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                        {spec.assistedFallbackDescription}
                      </p>
                      <div className="text-[10px] font-mono text-slate-500">
                        Secrets: {spec.requiredEnvVars.join(', ')}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          MÓDULO 4: STATUS, FILA DE TAREFAS, RETENTATIVAS & LOGS DE OPERAÇÕES
         ==================================================================== */}
      {hubTab === 'monitoramento' && (
        <div className="space-y-4" data-testid="mc-monitoring-module">
          {/* 1-a-1 Guided Manual Queue Runner ("Logar na Conta e Divulgar") */}
          <ManualQueueRunner
            distributions={distributions}
            onConfirmPublished={async (taskId, publishedUrl) => {
              await handleTaskAction(taskId, 'publish_assisted', { publishedUrl });
            }}
            onNotify={onNotify}
          />

          {/* Parte 3: Rastreamento Real por Canal (UTM — Cliques, WhatsApp e Mensagens Separados) */}
          <ChannelAttributionPanel
            summary={attributionSummary}
            onSummaryChange={(next) => setAttributionSummary(next)}
            onNotify={onNotify}
          />

          {/* Status Filter Bar (All 8 mandatory statuses) */}
          <div className="bg-slate-50 dark:bg-[#060f24] rounded-2xl border border-slate-200 dark:border-blue-500/25 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-black text-slate-900 dark:text-white">
                  Fila de Tarefas &amp; Monitoramento Individual por Distribuição (
                  {filteredDistributions.length})
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Controle de duplicidade ativo, registro de identificador externo, plataforma, data
                  e retentativas seguras (máx. 3 tentativas).
                </p>
              </div>
              <button
                type="button"
                onClick={() => void refreshServerState()}
                className="px-3 py-1.5 rounded-xl bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/30 text-xs font-bold text-slate-800 dark:text-white inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingState ? 'animate-spin' : ''}`} />
                <span>Sincronizar Fila</span>
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setStatusFilter('todos')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold cursor-pointer transition ${
                  statusFilter === 'todos'
                    ? 'bg-[#1877f2] text-white'
                    : 'bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/20 text-slate-700 dark:text-slate-300'
                }`}
              >
                Todos ({statusCounts.todos || 0})
              </button>
              {(Object.keys(DISTRIBUTION_STATUS_LABELS) as DistributionStatus[]).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition ${
                    statusFilter === st
                      ? 'bg-[#1877f2] text-white'
                      : 'bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/20 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {DISTRIBUTION_STATUS_LABELS[st].label} ({statusCounts[st] || 0})
                </button>
              ))}
            </div>
          </div>

          {/* Distribution Tasks List */}
          <div className="bg-slate-50 dark:bg-[#060f24] rounded-2xl border border-slate-200 dark:border-blue-500/25 overflow-hidden">
            {filteredDistributions.length === 0 ? (
              <div className="p-10 text-center space-y-2 text-xs text-slate-500 dark:text-slate-400">
                <p className="font-bold text-slate-700 dark:text-slate-200">
                  Nenhuma distribuição encontrada com este filtro.
                </p>
                <p>
                  Use a aba &ldquo;1. Central de Distribuição&rdquo; para preparar e enfileirar
                  publicações de qualquer caminhão cadastrado.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-blue-900/50">
                {filteredDistributions.map((task) => {
                  const statusMeta =
                    DISTRIBUTION_STATUS_LABELS[task.status] ||
                    DISTRIBUTION_STATUS_LABELS.preparando;
                  const placementSpec = PLACEMENT_FORMAT_SPECS[task.placementId];
                  const originMeta = classifyDistributionOrigin(task);
                  const safePublishedUrl =
                    task.publishedUrl && isSafeHttpUrl(task.publishedUrl)
                      ? task.publishedUrl
                      : null;
                  return (
                    <div
                      key={task.id}
                      data-testid={`mc-dist-item-${task.id}`}
                      className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-white/60 dark:hover:bg-white/[0.02] transition"
                    >
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-black text-slate-900 dark:text-white">
                            {task.truckTitle}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-md border text-[10px] font-extrabold ${statusMeta.badgeClass}`}
                          >
                            {statusMeta.label}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-blue-500/15 text-[#1877f2] dark:text-[#38bdf8] text-[10px] font-extrabold">
                            {placementSpec?.label || task.placementId}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-extrabold ${
                              originMeta.tone === 'green'
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-[#4ade80]'
                                : originMeta.tone === 'blue'
                                  ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                                  : originMeta.tone === 'amber'
                                    ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                                    : originMeta.tone === 'rose'
                                      ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                                      : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            {originMeta.label}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                          <span>
                            Criado em:{' '}
                            <strong>{new Date(task.createdAt).toLocaleString('pt-BR')}</strong>
                          </span>
                          {task.scheduledAt && (
                            <span className="text-amber-700 dark:text-amber-300 font-bold">
                              Agendado:{' '}
                              {new Date(task.scheduledAt).toLocaleString('pt-BR')}
                            </span>
                          )}
                          <span>
                            Tentativas: <strong>{task.attempts}/{task.maxAttempts}</strong>
                          </span>
                          {task.externalId && (
                            <span className="font-mono px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 font-bold">
                              ID: {task.externalId}
                            </span>
                          )}
                          {safePublishedUrl && (
                            <a
                              href={safePublishedUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-blue-500/15 text-[#1877f2] dark:text-[#38bdf8] font-bold hover:underline"
                            >
                              <ExternalLink className="w-3 h-3" />
                              <span>Ver post publicado</span>
                            </a>
                          )}
                        </div>

                        {task.errorMessage && (
                          <div className="rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-500/30 px-3 py-1.5 text-[11px] text-red-800 dark:text-red-200 flex items-start gap-1.5">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                            <span>{task.errorMessage}</span>
                          </div>
                        )}
                      </div>

                      {/* Task Actions */}
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {task.status === 'aguardando_aprovacao' && !isPanelMode && (
                          <button
                            type="button"
                            onClick={() => void handleTaskAction(task.id, 'approve')}
                            className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Aprovar</span>
                          </button>
                        )}

                        {task.status === 'erro_integracao' && (
                          <button
                            type="button"
                            data-testid={`mc-convert-manual-${task.id}`}
                            onClick={() => void handleTaskAction(task.id, 'convert_to_manual')}
                            className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>Usar na Fila Manual</span>
                          </button>
                        )}

                        {task.status !== 'publicado' && (
                          <button
                            type="button"
                            onClick={() => void handleTaskAction(task.id, 'publish_assisted')}
                            className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Confirmar Manual</span>
                          </button>
                        )}

                        {!isPanelMode &&
                          (task.status === 'pronto_para_publicar' ||
                            task.status === 'preparando') && (
                            <button
                              type="button"
                              onClick={() => void handleTaskAction(task.id, 'publish_official')}
                              className="px-3 py-1.5 rounded-xl bg-[#1877f2] hover:bg-[#0f5fc8] text-white text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Play className="w-3.5 h-3.5" />
                              <span>Disparar API Oficial</span>
                            </button>
                          )}

                        {!isPanelMode &&
                          (task.status === 'erro_integracao' || task.status === 'pausado') &&
                          task.attempts < task.maxAttempts && (
                            <button
                              type="button"
                              onClick={() => void handleTaskAction(task.id, 'retry')}
                              className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <RefreshCw className="w-3.5 h-3.5" />
                              <span>Retentar ({task.attempts}/{task.maxAttempts})</span>
                            </button>
                          )}

                        {task.status !== 'pausado' && task.status !== 'publicado' && (
                          <button
                            type="button"
                            onClick={() => void handleTaskAction(task.id, 'pause')}
                            className="px-2.5 py-1.5 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <PauseCircle className="w-3.5 h-3.5" />
                            <span>Pausar</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() =>
                            void handleCopy(
                              `${task.headline}\n\n${task.description}`,
                              `task-copy-${task.id}`,
                              'Conteúdo da distribuição'
                            )
                          }
                          className="p-2 rounded-xl bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/30 text-slate-700 dark:text-slate-200 cursor-pointer"
                          title="Copiar texto da distribuição"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleTaskAction(task.id, 'delete')}
                          aria-label={`Remover distribuição ${task.truckTitle}`}
                          className="p-2 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/25 text-rose-600 dark:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Operation Audit Logs */}
          <div className="bg-slate-50 dark:bg-[#060f24] rounded-2xl border border-slate-200 dark:border-blue-500/25 p-4 space-y-3">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              Histórico e Logs Auditáveis de Operações Multicanal ({operationLogs.length})
            </h4>
            {operationLogs.length === 0 ? (
              <p className="text-xs text-slate-500">Nenhuma operação registrada ainda.</p>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-blue-900/40 max-h-60 overflow-y-auto text-xs">
                {operationLogs.map((log) => (
                  <div
                    key={log.id}
                    className="py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="flex items-start gap-2">
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold uppercase shrink-0 ${
                          log.status === 'ok'
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-[#4ade80]'
                            : log.status === 'warning'
                              ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                              : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                        }`}
                      >
                        {log.action}
                      </span>
                      <span className="text-slate-800 dark:text-slate-200">{log.message}</span>
                    </div>
                    <span className="text-[10px] font-mono text-slate-500 shrink-0">
                      {new Date(log.timestamp).toLocaleString('pt-BR')}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal de Configuração do WhatsApp Cloud API */}
      {showWaModal && (
        <div
          data-testid="mc-wa-cloud-modal"
          className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in duration-200"
        >
          <div className="bg-white dark:bg-[#0b162f] rounded-2xl border border-slate-200 dark:border-blue-500/30 max-w-lg w-full p-6 shadow-2xl space-y-4 text-slate-900 dark:text-white">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-200 dark:border-blue-900/50">
              <div className="space-y-0.5">
                <span className="text-[10px] font-mono font-bold uppercase text-[#1877f2] dark:text-[#38bdf8]">
                  Meta WhatsApp Business Cloud API v22+
                </span>
                <h3 className="text-base font-black">
                  Configuração Oficial — WhatsApp Cloud API
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowWaModal(false)}
                className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveWhatsAppConfig} className="space-y-3.5 text-xs">
              <div className="space-y-1">
                <label htmlFor="wa-phone-id" className="font-bold text-slate-700 dark:text-slate-200 block">
                  Phone Number ID da Cloud API <span className="text-rose-500">*</span>
                </label>
                <input
                  id="wa-phone-id"
                  type="text"
                  required
                  placeholder="Ex: 109283746592019"
                  value={waPhoneIdInput}
                  onChange={(e) => setWaPhoneIdInput(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
                />
                <p className="text-[10px] text-slate-500">
                  Encontrado no Meta for Developers &gt; WhatsApp &gt; API Setup &gt; Phone number ID.
                </p>
              </div>

              <div className="space-y-1">
                <label htmlFor="wa-waba-id" className="font-bold text-slate-700 dark:text-slate-200 block">
                  WhatsApp Business Account ID (WABA ID)
                </label>
                <input
                  id="wa-waba-id"
                  type="text"
                  placeholder="Ex: 987654321098765"
                  value={waWabaIdInput}
                  onChange={(e) => setWaWabaIdInput(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="wa-display-phone" className="font-bold text-slate-700 dark:text-slate-200 block">
                  Número Comercial de Exibição / Nome Comercial
                </label>
                <input
                  id="wa-display-phone"
                  type="text"
                  placeholder="Ex: +55 (11) 99999-8888 (Caminhões em Oferta)"
                  value={waDisplayInput}
                  onChange={(e) => setWaDisplayInput(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="wa-token-secret" className="font-bold text-slate-700 dark:text-slate-200 block">
                  Token de Acesso Permanente (System User Token)
                </label>
                <input
                  id="wa-token-secret"
                  type="password"
                  placeholder="EAAG... (Opcional se definido via WHATSAPP_CLOUD_TOKEN)"
                  value={waTokenInput}
                  onChange={(e) => setWaTokenInput(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
                />
                <p className="text-[10px] text-slate-500">
                  Gerado no Meta Business Manager &gt; Usuários do Sistema com escopo <code className="font-mono">whatsapp_business_messaging</code>.
                </p>
              </div>

              {/* Encryption Notice */}
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-500/30 text-[11px] text-emerald-800 dark:text-emerald-200 space-y-1">
                <div className="font-bold flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Segurança Autenticada AES-256-GCM</span>
                </div>
                <p className="text-[10px] leading-relaxed">
                  O token e as credenciais são criptografados no servidor com chave de 256 bits e tag de autenticação GCM.
                  O navegador nunca tem acesso à chave bruta.
                </p>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowWaModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-[#1877f2] hover:bg-[#0f5fc8] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shadow"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Salvar e Validar no Servidor</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
