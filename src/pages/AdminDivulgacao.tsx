import React, { useMemo, useState, useEffect, useRef, useCallback } from 'react';
import { useApp } from '../context/AppContext';
import {
  ArrowLeft,
  Search,
  Copy,
  Check,
  Send,
  Download,
  Mail,
  MessageCircle,
  Share2,
  Megaphone,
  Sparkles,
  Star,
  ShieldCheck,
  ExternalLink,
  CheckSquare,
  Square,
  Users,
  FileSpreadsheet,
  Globe,
  RefreshCw,
  Database,
  CheckCircle2,
  AlertCircle,
  TrendingUp,
  Clock,
  Plus,
  Layers,
  Target,
} from 'lucide-react';
import { AudienceSegment, BroadcastChannel, GlobalBannerConfig } from '../types';
import {
  WHATSAPP_TEMPLATES,
  WhatsAppTemplateId,
  WhatsAppBroadcastFormatOptions,
  filterBroadcastTrucks,
  getAudienceRecipients,
  buildWhatsAppBroadcastText,
  buildBatchCleanLinksText,
  buildIndividualTruckCards,
  buildWhatsAppLink,
  buildSocialMediaPack,
  buildCatalogCsv,
  buildRecipientsCsv,
  buildEmailNewsletterHtml,
  computeCampaignSummary,
  formatBRL,
  type BroadcastRecipient,
} from '../utils/massBroadcast';
import { buildTruckCleanSlug, buildTruckListingUrl } from '../utils/smartShare';
import { MAX_DISPATCH_BATCH, buildBccMailtoLink } from '../utils/broadcastEngine';
import {
  fetchBroadcastProviders,
  fetchSupabaseBroadcastRecipients,
  dispatchEmailBroadcastApi,
  dispatchWhatsAppBroadcastApi,
  type BroadcastProvidersStatus,
  type BroadcastDispatchResult,
} from '../services/broadcastService';
import { askGeminiAssistant } from '../services/geminiService';
import { Icon3DMegaphone } from '../components/Icons3D';
import { OptimizedImage } from '../components/OptimizedImage';
import { SmartShareModal } from '../components/SmartShareModal';
import { ExtraMassSharePanel } from '../components/ExtraMassSharePanel';
import { PaidAdsIntelligencePanel } from '../components/PaidAdsIntelligencePanel';
import { BroadcastHistoryPanel } from '../components/BroadcastHistoryPanel';
import { MultichannelDistributionHub } from '../components/MultichannelDistributionHub';
import { OperationalCommandCenter } from '../components/OperationalCommandCenter';

function triggerDownload(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

type WorkspaceTabId =
  | 'comando_diario'
  | 'central_multicanal'
  | 'whatsapp'
  | 'email'
  | 'redes_materiais'
  | 'trafego_pago'
  | 'portal'
  | 'historico';

const CHANNEL_LABELS: Record<BroadcastChannel, string> = {
  whatsapp: 'WhatsApp',
  email: 'E-mail Marketing',
  redes_sociais: 'Redes & Feed CSV',
  portal: 'Portal & Banner',
  telegram: 'Telegram',
  linkedin: 'LinkedIn B2B',
  twitter_x: 'X / Twitter',
  sms: 'SMS em Lote',
  vitrine_qr: 'Vitrine & QR Code',
  portais_externos: 'Portais & Feeds',
  cartao_og: 'Cartão Open Graph',
  trafego_pago: 'Tráfego Pago (FB / YT / Google)',
};

const SEGMENT_LABELS: Record<AudienceSegment, string> = {
  todos: 'Toda a Base Ativa',
  supabase: 'Contatos Reais do Supabase',
  compradores: 'Compradores',
  vendedores: 'Vendedores',
  revendas: 'Revendas Parceiras',
  personalizada: 'Lista Personalizada',
};

export interface AdminDivulgacaoProps {
  mode?: 'admin' | 'panel';
}

export const AdminDivulgacao: React.FC<AdminDivulgacaoProps> = ({ mode = 'admin' }) => {
  const isPanelMode = mode === 'panel';
  const {
    trucks,
    users,
    partners,
    currentUser,
    permissions,
    siteSettings,
    campaigns,
    addCampaign,
    deleteCampaign,
    bulkUpdateTrucks,
    applyXmlSyncBatch,
    globalBanner,
    updateGlobalBanner,
    showToast,
    activeRoute,
    navigate,
    prefetch,
  } = useApp();

  const originUrl =
    typeof window !== 'undefined' && window.location.origin
      ? window.location.origin
      : 'https://caminhoesavenda.com';

  // Strict stock isolation in panel mode: sellers/dealers only work with their own listings
  const myOwnedTrucks = useMemo(() => {
    if (!currentUser) return [];
    return trucks.filter((t) => t.user_id === currentUser.id);
  }, [trucks, currentUser]);

  const baseTrucks = useMemo(
    () => (isPanelMode ? myOwnedTrucks : trucks),
    [isPanelMode, myOwnedTrucks, trucks]
  );

  // Track ineligible listings hidden from broadcast for transparency
  const hiddenCounts = useMemo(() => {
    let pending = 0;
    let sold = 0;
    let blocked = 0;
    for (const t of baseTrucks) {
      if (t.status_publicacao === 'pendente') pending += 1;
      else if (t.status_publicacao === 'reprovado' || t.status_publicacao === 'arquivado') blocked += 1;
      else if (t.vendido) sold += 1;
    }
    return { pending, sold, blocked, totalHidden: pending + sold + blocked };
  }, [baseTrucks]);

  // Catalog filter & multi-selection state
  const [search, setSearch] = useState('');
  const [categoria, setCategoria] = useState('todos');
  const [estado, setEstado] = useState('todos');
  const [apenasDestaque, setApenasDestaque] = useState(false);

  const eligibleBaseTrucks = useMemo(() => filterBroadcastTrucks(baseTrucks, {}), [baseTrucks]);

  const filteredTrucks = useMemo(
    () =>
      filterBroadcastTrucks(baseTrucks, {
        search,
        categoria,
        estado,
        apenasDestaque,
      }),
    [baseTrucks, search, categoria, estado, apenasDestaque]
  );

  const userClearedRef = useRef(false);
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    filterBroadcastTrucks(baseTrucks, {}).slice(0, 3).map((t) => t.id)
  );

  // Keep selection synced with eligible listings (and drop items no longer owned/eligible)
  useEffect(() => {
    const eligibleSet = new Set(eligibleBaseTrucks.map((t) => t.id));
    setSelectedIds((prev) => {
      const stillValid = prev.filter((id) => eligibleSet.has(id));
      if (stillValid.length !== prev.length) {
        return stillValid;
      }
      if (!userClearedRef.current && stillValid.length === 0 && filteredTrucks.length > 0) {
        return filteredTrucks.slice(0, 3).map((t) => t.id);
      }
      return prev;
    });
  }, [eligibleBaseTrucks, filteredTrucks]);

  const selectedTrucks = useMemo(
    () => eligibleBaseTrucks.filter((t) => selectedIds.includes(t.id)),
    [eligibleBaseTrucks, selectedIds]
  );

  const uniqueStates = useMemo(
    () => Array.from(new Set(eligibleBaseTrucks.map((t) => t.estado))).sort(),
    [eligibleBaseTrucks]
  );

  // Campaign history strictly scoped to owner in panel mode
  const visibleCampaigns = useMemo(() => {
    if (!isPanelMode) return campaigns;
    if (!currentUser) return [];
    return campaigns.filter((c) => c.owner_user_id === currentUser.id);
  }, [isPanelMode, campaigns, currentUser]);

  // Active workspace tab + sub-tab for Redes & Materiais
  const [activeTab, setActiveTab] = useState<WorkspaceTabId>('central_multicanal');
  const [socialMaterialsSubTab, setSocialMaterialsSubTab] = useState<'legendas_csv' | 'canais_extras'>(
    'legendas_csv'
  );

  // Real backend provider & Supabase contacts state
  const [providers, setProviders] = useState<BroadcastProvidersStatus | null>(null);
  const [supabaseRecipients, setSupabaseRecipients] = useState<BroadcastRecipient[]>([]);
  const [loadingContacts, setLoadingContacts] = useState(false);
  const [dispatchingWa, setDispatchingWa] = useState(false);
  const [dispatchingEmail, setDispatchingEmail] = useState(false);
  const [lastWaResult, setLastWaResult] = useState<BroadcastDispatchResult | null>(null);
  const [lastEmailResult, setLastEmailResult] = useState<BroadcastDispatchResult | null>(null);

  const refreshBroadcastBackendData = useCallback(
    async (notify = false) => {
      setLoadingContacts(true);
      try {
        if (isPanelMode) {
          const prov = await fetchBroadcastProviders();
          if (prov) setProviders(prov);
          return;
        }
        const [prov, recResp] = await Promise.all([
          fetchBroadcastProviders(),
          fetchSupabaseBroadcastRecipients(),
        ]);
        if (prov) setProviders(prov);
        if (recResp) {
          setSupabaseRecipients(recResp.recipients);
          if (notify) {
            showToast(
              `${recResp.recipients.length} contato(s) reais carregados do Supabase.`,
              'success'
            );
          }
        }
      } finally {
        setLoadingContacts(false);
      }
    },
    [isPanelMode, showToast]
  );

  useEffect(() => {
    void refreshBroadcastBackendData(false);
  }, [refreshBroadcastBackendData]);

  // Shared audience & campaign title (panel mode strictly restricted to own custom list)
  const [campaignName, setCampaignName] = useState(
    isPanelMode ? 'Divulgação do Meu Estoque' : 'Feirão Semanal de Caminhões'
  );
  const [segment, setSegment] = useState<AudienceSegment>(isPanelMode ? 'personalizada' : 'todos');
  const [customContactsRaw, setCustomContactsRaw] = useState('');

  useEffect(() => {
    if (isPanelMode && segment !== 'personalizada') {
      setSegment('personalizada');
    }
  }, [isPanelMode, segment]);

  const effectiveSegment: AudienceSegment = isPanelMode ? 'personalizada' : segment;

  const recipients = useMemo(
    () =>
      isPanelMode
        ? getAudienceRecipients([], [], 'personalizada', customContactsRaw, [])
        : getAudienceRecipients(users, partners, effectiveSegment, customContactsRaw, supabaseRecipients),
    [isPanelMode, users, partners, effectiveSegment, customContactsRaw, supabaseRecipients]
  );

  // WhatsApp channel state
  const [waTemplate, setWaTemplate] = useState<WhatsAppTemplateId>('feirao');
  const [waHeader, setWaHeader] = useState(WHATSAPP_TEMPLATES.feirao.header);
  const [waFooter, setWaFooter] = useState(WHATSAPP_TEMPLATES.feirao.footer);
  const [waCustomBody, setWaCustomBody] = useState('');
  const [waIsCustomEdited, setWaIsCustomEdited] = useState(false);
  const [waShowPrice, setWaShowPrice] = useState(true);
  const [waShowCarroceria, setWaShowCarroceria] = useState(true);
  const [waShowDisponivel, setWaShowDisponivel] = useState(true);
  const [waShowKm, setWaShowKm] = useState(true);
  const [waShowLocation, setWaShowLocation] = useState(true);
  const [waShowCleanLink, setWaShowCleanLink] = useState(true);
  const [waCommercialNote, setWaCommercialNote] = useState('');
  const [openedRecipientIds, setOpenedRecipientIds] = useState<string[]>([]);
  const [aiLoading, setAiLoading] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [shareModalTruckId, setShareModalTruckId] = useState<string | null>(null);
  const [shareModalPhotoUrl, setShareModalPhotoUrl] = useState<string | undefined>(undefined);

  const waFormatOptions = useMemo<WhatsAppBroadcastFormatOptions>(
    () => ({
      templateId: waTemplate,
      showPrice: waShowPrice,
      showCarroceria: waShowCarroceria,
      showDisponivelBadge: waShowDisponivel,
      showKm: waShowKm,
      showLocation: waShowLocation,
      showCleanLink: waShowCleanLink,
      customCommercialNote: waCommercialNote,
    }),
    [
      waTemplate,
      waShowPrice,
      waShowCarroceria,
      waShowDisponivel,
      waShowKm,
      waShowLocation,
      waShowCleanLink,
      waCommercialNote,
    ]
  );

  const generatedWaText = useMemo(
    () =>
      buildWhatsAppBroadcastText(
        selectedTrucks,
        waHeader,
        waFooter,
        siteSettings.phone,
        originUrl,
        waFormatOptions
      ),
    [selectedTrucks, waHeader, waFooter, siteSettings.phone, originUrl, waFormatOptions]
  );

  const individualTruckCards = useMemo(
    () => buildIndividualTruckCards(selectedTrucks, siteSettings.phone, originUrl, waFormatOptions),
    [selectedTrucks, siteSettings.phone, originUrl, waFormatOptions]
  );

  const batchCleanUrlsOnly = useMemo(
    () => buildBatchCleanLinksText(selectedTrucks, originUrl, 'urls_only'),
    [selectedTrucks, originUrl]
  );

  const batchCleanUrlsWithTitles = useMemo(
    () => buildBatchCleanLinksText(selectedTrucks, originUrl, 'with_title'),
    [selectedTrucks, originUrl]
  );

  const effectiveWaText = waIsCustomEdited ? waCustomBody : generatedWaText;

  // Recipients with WhatsApp & next in queue for 1-click assisted opening
  const waRecipients = useMemo(
    () => recipients.filter((r) => r.whatsapp && r.whatsapp.replace(/\D/g, '').length >= 10),
    [recipients]
  );
  const nextWaRecipient = useMemo(
    () => waRecipients.find((r) => !openedRecipientIds.includes(r.id)) || null,
    [waRecipients, openedRecipientIds]
  );
  const waOpenedCount = useMemo(
    () => waRecipients.filter((r) => openedRecipientIds.includes(r.id)).length,
    [waRecipients, openedRecipientIds]
  );

  // Email channel state
  const [emailSubject, setEmailSubject] = useState(
    'Seleção de Anúncios de Caminhões — Confira o Portal'
  );
  const [emailIntro, setEmailIntro] = useState(
    'Reunimos anúncios de veículos pesados publicados por parceiros e anunciantes independentes com negociação direta em todo o Brasil.'
  );

  const emailHtml = useMemo(
    () =>
      buildEmailNewsletterHtml(
        emailSubject,
        emailIntro,
        selectedTrucks,
        siteSettings.phone,
        siteSettings.email,
        originUrl
      ),
    [emailSubject, emailIntro, selectedTrucks, siteSettings.phone, siteSettings.email, originUrl]
  );

  const emailRecipients = useMemo(
    () => recipients.filter((r) => r.email && r.email.includes('@')),
    [recipients]
  );

  const bccMailtoHref = useMemo(() => {
    const plainLines = [
      emailIntro,
      '',
      ...selectedTrucks.slice(0, 6).map(
        (t, idx) =>
          `${idx + 1}. ${t.titulo} (${t.ano_fabricacao}/${t.ano_modelo}) — ${formatBRL(t.preco)} — ${buildTruckListingUrl(t, originUrl)}`
      ),
      '',
      `Atendimento: ${siteSettings.phone}`,
    ].join('\n');
    return buildBccMailtoLink(
      emailRecipients.map((r) => r.email),
      emailSubject,
      plainLines
    );
  }, [emailRecipients, emailSubject, emailIntro, selectedTrucks, originUrl, siteSettings.phone]);

  // Social channel state
  const [socialPreset, setSocialPreset] = useState<'instagram' | 'facebook' | 'stories'>('instagram');
  const socialText = useMemo(
    () => buildSocialMediaPack(selectedTrucks, socialPreset, originUrl),
    [selectedTrucks, socialPreset, originUrl]
  );

  // Portal & Global Banner state
  const [bannerForm, setBannerForm] = useState<GlobalBannerConfig>(globalBanner);
  useEffect(() => {
    setBannerForm(globalBanner);
  }, [globalBanner]);

  const summary = useMemo(() => computeCampaignSummary(visibleCampaigns), [visibleCampaigns]);
  const selectedTotalValue = useMemo(
    () => selectedTrucks.reduce((sum, t) => sum + t.preco, 0),
    [selectedTrucks]
  );

  const toggleSelectTruck = (id: string) => {
    userClearedRef.current = false;
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
    setWaIsCustomEdited(false);
  };

  const selectAllFiltered = () => {
    userClearedRef.current = false;
    setSelectedIds(filteredTrucks.map((t) => t.id));
    setWaIsCustomEdited(false);
  };

  const selectFeaturedOnly = () => {
    userClearedRef.current = false;
    setSelectedIds(eligibleBaseTrucks.filter((t) => t.destaque).map((t) => t.id));
    setWaIsCustomEdited(false);
  };

  const selectBelowFipeOnly = () => {
    userClearedRef.current = false;
    const fipeIds = filteredTrucks.filter((t) => t.abaixo_fipe).map((t) => t.id);
    if (fipeIds.length === 0) {
      showToast('Nenhum veículo abaixo da FIPE nos filtros atuais.', 'info');
      return;
    }
    setSelectedIds(fipeIds);
    setWaIsCustomEdited(false);
  };

  const selectTopFiveFiltered = () => {
    userClearedRef.current = false;
    setSelectedIds(filteredTrucks.slice(0, 5).map((t) => t.id));
    setWaIsCustomEdited(false);
  };

  const invertFilteredSelection = () => {
    userClearedRef.current = false;
    setSelectedIds((prev) => {
      const prevSet = new Set(prev);
      return filteredTrucks.filter((t) => !prevSet.has(t.id)).map((t) => t.id);
    });
    setWaIsCustomEdited(false);
  };

  const clearSelection = () => {
    userClearedRef.current = true;
    setSelectedIds([]);
    setWaIsCustomEdited(false);
  };

  const handleReuseSelection = (vehicleIds: string[]) => {
    const eligibleSet = new Set(eligibleBaseTrucks.map((t) => t.id));
    const available = vehicleIds.filter((id) => eligibleSet.has(id));
    if (available.length === 0) {
      showToast('Nenhum dos anúncios desta campanha está disponível para divulgação agora.', 'warning');
      return;
    }
    userClearedRef.current = false;
    setSelectedIds(available);
    setWaIsCustomEdited(false);
    setActiveTab('whatsapp');
    showToast(`${available.length} anúncio(s) recarregado(s) na seleção.`, 'success');
  };

  // Pre-select ad when arriving from Central de Publicidade (/admin/publicidade)
  useEffect(() => {
    const rawRoute =
      activeRoute ||
      (typeof window !== 'undefined' ? window.location.pathname + window.location.search : '');
    const queryStr = rawRoute.includes('?') ? rawRoute.split('?')[1] : '';
    if (!queryStr) return;
    const params = new URLSearchParams(queryStr);
    const truckId = params.get('truckId');
    const destino = params.get('destino');
    if (!truckId) return;
    const matched = eligibleBaseTrucks.find((t) => t.id === truckId);
    if (!matched) return;

    userClearedRef.current = false;
    setSelectedIds([matched.id]);
    setCampaignName(`Campanha — ${matched.titulo}`);
    setWaIsCustomEdited(false);
    if (destino === 'paid_ads') {
      setActiveTab('trafego_pago');
    } else {
      setActiveTab('whatsapp');
    }
    showToast(`Anúncio "${matched.titulo}" carregado na Central de Divulgação.`, 'success');

    const targetId =
      destino === 'paid_ads' ? 'inteligencia-trafego-pago' : 'configuracao-campanha';
    const timer = window.setTimeout(() => {
      document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 120);
    return () => window.clearTimeout(timer);
  }, [activeRoute, eligibleBaseTrucks, showToast]);

  const handleApplyTemplate = (id: WhatsAppTemplateId) => {
    setWaTemplate(id);
    setWaHeader(WHATSAPP_TEMPLATES[id].header);
    setWaFooter(WHATSAPP_TEMPLATES[id].footer);
    setWaIsCustomEdited(false);
  };

  const handleCopy = async (text: string, fieldKey: string, label: string) => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      }
      setCopiedField(fieldKey);
      showToast(`${label} copiado para a área de transferência!`, 'success');
      setTimeout(() => setCopiedField(null), 2000);
    } catch {
      showToast('Não foi possível copiar automaticamente. Selecione o texto manualmente.', 'warning');
    }
  };

  const handleImproveCopyWithAI = async () => {
    if (selectedTrucks.length === 0) {
      showToast('Selecione ao menos um veículo antes de aprimorar o texto com IA.', 'warning');
      return;
    }
    setAiLoading(true);
    const prompt = `Reescreva esta mensagem de divulgação no WhatsApp para o portal de classificados Caminhões à Venda no Brasil, deixando-a clara e objetiva (mantenha preços, modelos e links). Importante: a plataforma apenas divulga anúncios de terceiros, portanto NÃO atribua propriedade ou venda à plataforma e NÃO invente garantias de procedência, revisão, documentação ou disponibilidade imediata:\n\n${effectiveWaText}`;
    const improved = await askGeminiAssistant(prompt);
    setAiLoading(false);
    if (improved) {
      setWaCustomBody(improved);
      setWaIsCustomEdited(true);
      showToast('Texto comercial otimizado com IA Gemini!', 'success');
    }
  };

  const handleLaunchWhatsAppCampaign = async () => {
    if (selectedTrucks.length === 0) {
      showToast('Selecione ao menos 1 veículo no catálogo para continuar.', 'warning');
      return;
    }
    if (waRecipients.length === 0) {
      showToast('Nenhum número de WhatsApp válido encontrado na lista selecionada.', 'warning');
      return;
    }

    const title = campaignName.trim() || `Disparo WhatsApp (${selectedTrucks.length} veículos)`;

    // In seller/dealer panel mode, save directly as an assisted queue without hitting admin-only server dispatch
    if (isPanelMode) {
      addCampaign(
        {
          nome: title,
          canal: 'whatsapp',
          segmento: 'personalizada',
          destinatarios_count: waRecipients.length,
          veiculos_count: selectedTrucks.length,
          veiculo_ids: selectedIds,
          mensagem: effectiveWaText,
          status: 'ativa',
        },
        false
      );
      setLastWaResult({
        ok: true,
        configured: false,
        mode: 'assisted',
        provider: 'assisted',
        sentCount: 0,
        failedCount: 0,
        totalRequested: waRecipients.length,
        message:
          'Campanha salva no seu histórico em modo fila assistida. Use "Abrir Próximo no WhatsApp" para enviar contato por contato pelo seu WhatsApp.',
      });
      return;
    }

    setDispatchingWa(true);
    setLastWaResult(null);

    const result = await dispatchWhatsAppBroadcastApi({
      campaignName: title,
      message: effectiveWaText,
      recipients: waRecipients.map((r) => ({ whatsapp: r.whatsapp, nome: r.nome })),
    });
    setDispatchingWa(false);
    setLastWaResult(result);

    if (result.mode === 'automatic' && result.ok) {
      const dispatchedIds = waRecipients.slice(0, MAX_DISPATCH_BATCH).map((r) => r.id);
      setOpenedRecipientIds(dispatchedIds);
      addCampaign(
        {
          nome: title,
          canal: 'whatsapp',
          segmento: effectiveSegment,
          destinatarios_count: result.sentCount,
          veiculos_count: selectedTrucks.length,
          veiculo_ids: selectedIds,
          mensagem: effectiveWaText,
          status: 'enviada',
        },
        true
      );
      showToast(result.message, 'success');
      return;
    }

    if (result.mode === 'assisted' && result.ok) {
      addCampaign(
        {
          nome: title,
          canal: 'whatsapp',
          segmento: effectiveSegment,
          destinatarios_count: waRecipients.length,
          veiculos_count: selectedTrucks.length,
          veiculo_ids: selectedIds,
          mensagem: effectiveWaText,
          status: 'ativa',
        },
        true
      );
      showToast(
        'Campanha salva em modo fila! Use "Abrir Próximo no WhatsApp" para enviar contato por contato.',
        'info'
      );
      return;
    }

    showToast(result.message || 'Falha ao processar o disparo de WhatsApp.', 'error');
  };

  const handleLaunchEmailCampaign = async () => {
    if (selectedTrucks.length === 0) {
      showToast('Selecione ao menos 1 veículo para montar a newsletter.', 'warning');
      return;
    }
    if (emailRecipients.length === 0) {
      showToast('Nenhum e-mail válido encontrado na lista selecionada.', 'warning');
      return;
    }

    const title = campaignName.trim() || emailSubject;

    // In seller/dealer panel mode, persist campaign in assisted mode (CCO / HTML)
    if (isPanelMode) {
      addCampaign(
        {
          nome: title,
          canal: 'email',
          segmento: 'personalizada',
          destinatarios_count: emailRecipients.length,
          veiculos_count: selectedTrucks.length,
          veiculo_ids: selectedIds,
          mensagem: `${emailSubject} — ${emailIntro}`,
          status: 'ativa',
        },
        false
      );
      setLastEmailResult({
        ok: true,
        configured: false,
        mode: 'assisted',
        provider: 'assisted',
        sentCount: 0,
        failedCount: 0,
        totalRequested: emailRecipients.length,
        message:
          'Newsletter salva no seu histórico. Clique em "Abrir no Cliente de E-mail (CCO)" ou baixe o HTML pronto para enviar pelo seu provedor.',
      });
      return;
    }

    setDispatchingEmail(true);
    setLastEmailResult(null);

    const result = await dispatchEmailBroadcastApi({
      subject: emailSubject,
      html: emailHtml,
      text: `${emailIntro}\n\n${selectedTrucks
        .map((t) => `${t.titulo} — ${formatBRL(t.preco)} — ${buildTruckListingUrl(t, originUrl)}`)
        .join('\n')}`,
      recipients: emailRecipients.map((r) => ({ email: r.email, nome: r.nome })),
    });
    setDispatchingEmail(false);
    setLastEmailResult(result);

    if (result.mode === 'automatic' && result.ok) {
      addCampaign(
        {
          nome: title,
          canal: 'email',
          segmento: effectiveSegment,
          destinatarios_count: result.sentCount,
          veiculos_count: selectedTrucks.length,
          veiculo_ids: selectedIds,
          mensagem: `${emailSubject} — ${emailIntro}`,
          status: 'enviada',
        },
        true
      );
      showToast(result.message, 'success');
      return;
    }

    if (result.mode === 'assisted' && result.ok) {
      addCampaign(
        {
          nome: title,
          canal: 'email',
          segmento: effectiveSegment,
          destinatarios_count: emailRecipients.length,
          veiculos_count: selectedTrucks.length,
          veiculo_ids: selectedIds,
          mensagem: `${emailSubject} — ${emailIntro}`,
          status: 'ativa',
        },
        true
      );
      showToast(
        'Newsletter salva em modo assistido! Use "Abrir no Cliente de E-mail (CCO)" ou baixe o HTML pronto.',
        'info'
      );
      return;
    }

    showToast(result.message || 'Falha ao processar o envio de e-mail.', 'error');
  };

  const handleRegisterSocialCampaign = () => {
    if (selectedTrucks.length === 0) {
      showToast('Selecione ao menos 1 veículo para registrar o pacote social.', 'warning');
      return;
    }
    addCampaign({
      nome:
        campaignName.trim() ||
        `Pacote ${socialPreset.toUpperCase()} (${selectedTrucks.length} veículos)`,
      canal: 'redes_sociais',
      segmento: effectiveSegment,
      destinatarios_count: 0,
      veiculos_count: selectedTrucks.length,
      veiculo_ids: selectedIds,
      mensagem: socialText,
      status: 'ativa',
    });
  };

  const handleDownloadCatalogCsv = () => {
    if (selectedTrucks.length === 0) {
      showToast('Selecione ao menos 1 veículo para exportar o feed CSV.', 'warning');
      return;
    }
    const csv = '\uFEFF' + buildCatalogCsv(selectedTrucks, originUrl);
    triggerDownload(
      csv,
      `catalogo-divulgacao-${selectedTrucks.length}-veiculos.csv`,
      'text/csv;charset=utf-8;'
    );
    showToast(`Feed CSV com ${selectedTrucks.length} veículo(s) exportado!`, 'success');
  };

  const handleDownloadRecipientsCsv = () => {
    if (recipients.length === 0) {
      showToast('Nenhum destinatário disponível para exportação.', 'warning');
      return;
    }
    const csv = '\uFEFF' + buildRecipientsCsv(recipients);
    triggerDownload(
      csv,
      `audiencia-${effectiveSegment}-${recipients.length}-contatos.csv`,
      'text/csv;charset=utf-8;'
    );
    showToast(`Lista com ${recipients.length} contato(s) exportada em CSV!`, 'success');
  };

  const handleDownloadEmailHtml = () => {
    if (selectedTrucks.length === 0) {
      showToast('Selecione ao menos 1 veículo para baixar a newsletter.', 'warning');
      return;
    }
    triggerDownload(emailHtml, 'newsletter-caminhoes-a-venda.html', 'text/html;charset=utf-8;');
    showToast('Arquivo HTML da newsletter baixado!', 'success');
  };

  const handleSaveGlobalBanner = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bannerForm.titulo.trim()) {
      showToast('Informe o texto do aviso global.', 'warning');
      return;
    }
    updateGlobalBanner(bannerForm);
    if (bannerForm.ativo) {
      addCampaign(
        {
          nome: `Aviso Global: ${bannerForm.titulo.slice(0, 42)}`,
          canal: 'portal',
          segmento: 'todos',
          destinatarios_count: 0,
          veiculos_count: selectedTrucks.length,
          veiculo_ids: selectedIds,
          mensagem: bannerForm.titulo,
          status: 'ativa',
        },
        true
      );
    }
  };

  const workspaceTabs: Array<{
    id: WorkspaceTabId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    { id: 'comando_diario', label: 'Comando & Metas', icon: Target },
    { id: 'central_multicanal', label: 'Central Multicanal', icon: Layers },
    { id: 'whatsapp', label: 'WhatsApp Lote', icon: MessageCircle },
    { id: 'email', label: 'E-mail', icon: Mail },
    { id: 'redes_materiais', label: 'Redes & Materiais', icon: Share2 },
    { id: 'trafego_pago', label: 'Tráfego Pago (IA)', icon: TrendingUp },
    ...(!isPanelMode
      ? [{ id: 'portal' as const, label: 'Portal & Banner', icon: Globe }]
      : []),
    { id: 'historico', label: 'Histórico', icon: Clock, badge: visibleCampaigns.length },
  ];

  const showAudienceConfig =
    activeTab === 'whatsapp' ||
    activeTab === 'email' ||
    (activeTab === 'redes_materiais' && socialMaterialsSubTab === 'canais_extras');

  const isHistoryView = activeTab === 'historico';

  return (
    <div className="site-container py-4 space-y-4">
      {/* Compact Header */}
      <div className="bg-white dark:bg-[#0b162f] px-4 py-3.5 rounded-2xl border border-slate-200 dark:border-blue-500/25 shadow-sm dark:shadow-none space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="icon-3d-stage w-11 h-11 md:w-13 md:h-13 shrink-0">
              <Icon3DMegaphone className="w-11 h-11 md:w-13 md:h-13" />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white text-crisp leading-tight">
                {isPanelMode ? 'Central de Divulgação do Meu Estoque' : 'Central de Divulgação'}
              </h1>
              <p className="text-xs text-slate-600 dark:text-slate-300 font-medium">
                {isPanelMode
                  ? 'Divulgação multicanal, WhatsApp, E-mail, artes sociais e fila manual 1-a-1 do seu estoque.'
                  : 'Distribuição multicanal, Feed dinâmico Meta AIA, fila manual 1-a-1, WhatsApp, e-mail e tráfego pago.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-5 shrink-0 text-right border-t lg:border-t-0 lg:border-l border-slate-200 dark:border-blue-500/25 pt-2.5 lg:pt-0 lg:pl-5">
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 whitespace-nowrap">
                Selecionados
              </div>
              <div className="text-base font-black text-amber-600 dark:text-[#facc15] tabular-nums leading-tight">
                {selectedTrucks.length}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 whitespace-nowrap">
                Campanhas
              </div>
              <div className="text-base font-black text-slate-900 dark:text-white tabular-nums leading-tight">
                {summary.totalCampaigns}
              </div>
            </div>
            <div>
              <div
                className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 whitespace-nowrap"
                title="Total de destinatários em campanhas registradas (fila assistida ou envio automático)"
              >
                Contatos
              </div>
              <div className="text-base font-black text-emerald-700 dark:text-[#4ade80] tabular-nums leading-tight">
                {summary.totalReach.toLocaleString('pt-BR')}
              </div>
            </div>
          </div>
        </div>

        {/* Compact Quick Tools + Primary Navigation Tabs */}
        <div className="pt-2.5 border-t border-slate-200 dark:border-blue-900/60 flex flex-col xl:flex-row xl:items-center justify-between gap-2.5">
          <div
            role="tablist"
            aria-label="Seções da Central de Divulgação"
            className="flex items-center gap-1.5 bg-slate-100 dark:bg-[#060f24] p-1 rounded-2xl border border-slate-200 dark:border-blue-500/25 overflow-x-auto"
          >
            {workspaceTabs.map((tab) => {
              const TabIcon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#1877f2] text-white shadow'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white dark:hover:bg-white/5'
                  }`}
                >
                  <TabIcon className="w-3.5 h-3.5 shrink-0" />
                  <span>{tab.label}</span>
                  {typeof tab.badge === 'number' && tab.badge > 0 && (
                    <span
                      className={`px-1.5 py-0.5 rounded-md text-[10px] font-black tabular-nums ${
                        active
                          ? 'bg-white/20 text-white'
                          : 'bg-slate-200 dark:bg-white/10 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {!isPanelMode && (
              <button
                type="button"
                onClick={() => navigate('/admin/publicidade')}
                onPointerEnter={() => prefetch('/admin/publicidade')}
                className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-[#060f24] hover:bg-slate-200 dark:hover:bg-white/10 border border-slate-300 dark:border-blue-500/35 text-slate-800 dark:text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
              >
                <Megaphone className="w-3.5 h-3.5 text-[#1877f2] dark:text-[#38bdf8] shrink-0" />
                <span>Publicidade</span>
              </button>
            )}
            <button
              type="button"
              data-testid="admin-open-smart-share-btn"
              onClick={() => {
                const target = selectedTrucks[0] || filteredTrucks[0] || eligibleBaseTrucks[0];
                if (!target) {
                  showToast('Nenhum anúncio aprovado disponível para gerar arte social.', 'warning');
                  return;
                }
                setShareModalPhotoUrl(undefined);
                setShareModalTruckId(target.id);
              }}
              className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-[#060f24] hover:bg-blue-50 dark:hover:bg-white/10 border border-slate-300 dark:border-blue-500/35 text-slate-800 dark:text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
            >
              <Share2 className="w-3.5 h-3.5 text-[#1877f2] dark:text-[#38bdf8] shrink-0" />
              <span>Kit Foto + Legenda</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Workspace */}
      {activeTab === 'comando_diario' ? (
        <OperationalCommandCenter
          mode={isPanelMode ? 'seller' : 'admin'}
          showToast={(msg, type) => showToast(msg, type)}
          onNavigate={navigate}
        />
      ) : isHistoryView ? (
        <BroadcastHistoryPanel
          campaigns={visibleCampaigns}
          channelLabels={CHANNEL_LABELS}
          segmentLabels={SEGMENT_LABELS}
          copiedField={copiedField}
          onCopy={(text, key, label) => void handleCopy(text, key, label)}
          onDelete={deleteCampaign}
          onReuseSelection={handleReuseSelection}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT COLUMN (4 cols, sticky): Multi-select Vehicle Catalog */}
          <section
            aria-label="Seleção de veículos para divulgação"
            className="min-w-0 lg:col-span-4 lg:sticky lg:top-24 bg-white dark:bg-[#0b162f] rounded-3xl border border-slate-200 dark:border-blue-500/25 p-5 space-y-4 shadow-sm dark:shadow-none"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                  1. Selecionar Anúncios
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300 tabular-nums mt-0.5">
                  <strong className="text-slate-900 dark:text-white">{selectedTrucks.length}</strong>{' '}
                  de {filteredTrucks.length} · Lote:{' '}
                  <span className="text-amber-600 dark:text-[#facc15] font-bold">
                    {formatBRL(selectedTotalValue)}
                  </span>
                </p>
              </div>
              {isPanelMode && (
                <span className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-[10px] font-extrabold text-emerald-700 dark:text-[#4ade80] whitespace-nowrap">
                  Meu Estoque
                </span>
              )}
            </div>

            {hiddenCounts.totalHidden > 0 && (
              <div className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/20 text-[11px] text-slate-600 dark:text-slate-300">
                Apenas anúncios aprovados e disponíveis entram na divulgação (
                {hiddenCounts.totalHidden} oculto(s):{' '}
                {[
                  hiddenCounts.pending > 0 ? `${hiddenCounts.pending} pendente(s)` : null,
                  hiddenCounts.sold > 0 ? `${hiddenCounts.sold} vendido(s)` : null,
                  hiddenCounts.blocked > 0 ? `${hiddenCounts.blocked} inativo(s)` : null,
                ]
                  .filter(Boolean)
                  .join(', ')}
                ).
              </div>
            )}

            {/* Search & Filters */}
            <div className="space-y-2.5">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5" />
                <input
                  type="text"
                  aria-label="Buscar veículo para divulgação"
                  placeholder="Buscar modelo, marca ou cidade..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl pl-10 pr-4 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#1877f2] dark:focus:border-[#38bdf8]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <select
                  aria-label="Filtrar por categoria"
                  value={categoria}
                  onChange={(e) => setCategoria(e.target.value)}
                  className="bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-2.5 py-2 text-xs font-semibold text-slate-900 dark:text-white cursor-pointer"
                >
                  <option value="todos">Todas Categorias</option>
                  <option value="caminhoes">Caminhões</option>
                  <option value="carretas">Carretas</option>
                  <option value="implementos">Implementos</option>
                  <option value="maquinas">Máquinas</option>
                  <option value="pecas">Peças</option>
                </select>

                <select
                  aria-label="Filtrar por estado"
                  value={estado}
                  onChange={(e) => setEstado(e.target.value)}
                  className="bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-2.5 py-2 text-xs font-semibold text-slate-900 dark:text-white cursor-pointer"
                >
                  <option value="todos">Todos Estados</option>
                  {uniqueStates.map((uf) => (
                    <option key={uf} value={uf}>
                      {uf}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                <button
                  type="button"
                  onClick={selectAllFiltered}
                  disabled={filteredTrucks.length === 0}
                  className="px-2.5 py-1.5 rounded-lg bg-blue-50 dark:bg-blue-600/25 hover:bg-blue-100 dark:hover:bg-blue-600/40 disabled:opacity-40 border border-blue-200 dark:border-transparent text-[11px] font-bold text-[#1877f2] dark:text-[#93c5fd] transition cursor-pointer whitespace-nowrap"
                >
                  Todos ({filteredTrucks.length})
                </button>
                <button
                  type="button"
                  onClick={selectTopFiveFiltered}
                  disabled={filteredTrucks.length === 0}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-[#060f24] hover:bg-slate-200 dark:hover:bg-white/10 disabled:opacity-40 border border-slate-200 dark:border-blue-500/25 text-[11px] font-bold text-slate-700 dark:text-slate-200 transition cursor-pointer whitespace-nowrap"
                >
                  Top 5
                </button>
                <button
                  type="button"
                  onClick={selectFeaturedOnly}
                  disabled={eligibleBaseTrucks.length === 0}
                  className="px-2.5 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-500/20 hover:bg-amber-100 dark:hover:bg-amber-500/35 disabled:opacity-40 border border-amber-200 dark:border-transparent text-[11px] font-bold text-amber-700 dark:text-[#fde047] transition cursor-pointer whitespace-nowrap"
                >
                  Destaques
                </button>
                <button
                  type="button"
                  onClick={selectBelowFipeOnly}
                  disabled={filteredTrucks.length === 0}
                  className="px-2.5 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-500/20 hover:bg-emerald-100 dark:hover:bg-emerald-500/35 disabled:opacity-40 border border-emerald-200 dark:border-transparent text-[11px] font-bold text-emerald-700 dark:text-[#4ade80] transition cursor-pointer whitespace-nowrap"
                >
                  Abaixo FIPE
                </button>
                <button
                  type="button"
                  onClick={invertFilteredSelection}
                  disabled={filteredTrucks.length === 0}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-[#060f24] hover:bg-slate-200 dark:hover:bg-white/10 disabled:opacity-40 border border-slate-200 dark:border-blue-500/25 text-[11px] font-bold text-slate-700 dark:text-slate-200 transition cursor-pointer whitespace-nowrap"
                >
                  Inverter
                </button>
                <button
                  type="button"
                  onClick={() => setApenasDestaque((v) => !v)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer whitespace-nowrap ${
                    apenasDestaque
                      ? 'bg-[#1877f2] text-white'
                      : 'bg-slate-50 dark:bg-[#060f24] text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-blue-500/25 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Só Destaque
                </button>
                {selectedIds.length > 0 && (
                  <button
                    type="button"
                    onClick={clearSelection}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 transition cursor-pointer whitespace-nowrap"
                  >
                    Limpar
                  </button>
                )}
              </div>
            </div>

            {/* Scrollable Truck Multi-Select List */}
            <div className="divide-y divide-slate-200 dark:divide-blue-900/50 max-h-[500px] overflow-y-auto pr-1">
              {eligibleBaseTrucks.length === 0 ? (
                <div className="py-10 px-4 text-center space-y-3">
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    {isPanelMode
                      ? 'Você ainda não possui anúncios aprovados e disponíveis na sua conta para divulgar.'
                      : 'Nenhum anúncio aprovado disponível no momento.'}
                  </p>
                  {isPanelMode && (
                    <button
                      type="button"
                      onClick={() => navigate('/anunciar')}
                      className="px-4 py-2 rounded-xl bg-[#1877f2] hover:bg-[#0f5fc8] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Publicar Anúncio</span>
                    </button>
                  )}
                </div>
              ) : filteredTrucks.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-300">
                  Nenhum veículo encontrado com os filtros atuais.
                </div>
              ) : (
                filteredTrucks.map((truck) => {
                  const isSelected = selectedIds.includes(truck.id);
                  const thumb =
                    truck.imagens?.[0]?.image_url ||
                    '/src/assets/images/truck_actros_white_1794670547112.jpg';
                  const cleanSlug = buildTruckCleanSlug(truck);
                  const cleanUrl = buildTruckListingUrl(truck, originUrl);

                  return (
                    <div
                      key={truck.id}
                      className={`py-2.5 px-2 rounded-xl transition ${
                        isSelected
                          ? 'bg-blue-50 dark:bg-blue-600/20'
                          : 'hover:bg-slate-50 dark:hover:bg-white/5'
                      }`}
                    >
                      <label className="flex items-center gap-2.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelectTruck(truck.id)}
                          className="sr-only"
                        />
                        <span className="shrink-0 text-[#1877f2] dark:text-[#38bdf8]" aria-hidden="true">
                          {isSelected ? (
                            <CheckSquare className="w-4.5 h-4.5 text-emerald-600 dark:text-[#4ade80]" />
                          ) : (
                            <Square className="w-4.5 h-4.5 text-slate-400" />
                          )}
                        </span>
                        <OptimizedImage
                          src={thumb}
                          alt={truck.titulo}
                          variant="thumb"
                          wrapperClassName="w-12 h-10 rounded-lg shrink-0 bg-slate-100 dark:bg-slate-900"
                          className="w-full h-full object-cover"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {truck.titulo}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-300 flex items-center gap-1 tabular-nums truncate">
                            <span>
                              {truck.ano_fabricacao}/{truck.ano_modelo}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>
                              {truck.cidade}/{truck.estado}
                            </span>
                            {truck.destaque && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-amber-600 dark:text-[#facc15] font-bold">
                                  Destaque
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-xs font-black text-emerald-700 dark:text-[#4ade80] tabular-nums">
                            {formatBRL(truck.preco)}
                          </div>
                        </div>
                      </label>
                      <div className="mt-1.5 pl-7 flex items-center justify-between gap-2">
                        <span
                          className="text-[10px] font-mono text-slate-500 dark:text-slate-300 truncate"
                          title={cleanUrl}
                        >
                          /caminhoes/{cleanSlug}
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              void handleCopy(cleanUrl, `row-url-${truck.id}`, `Link limpo (${cleanSlug})`)
                            }
                            className="px-2 py-0.5 rounded-md bg-white dark:bg-[#060f24] hover:bg-slate-100 dark:hover:bg-white/10 border border-slate-200 dark:border-blue-500/30 text-[10px] font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                            title="Copiar link limpo sem números ou traços"
                          >
                            {copiedField === `row-url-${truck.id}` ? (
                              <Check className="w-3 h-3 text-emerald-600 dark:text-[#4ade80]" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                            <span>Link</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setShareModalPhotoUrl(undefined);
                              setShareModalTruckId(truck.id);
                            }}
                            className="px-2 py-0.5 rounded-md bg-[#1877f2]/10 hover:bg-[#1877f2]/20 dark:bg-blue-500/20 dark:hover:bg-blue-500/35 border border-blue-300/60 dark:border-blue-400/30 text-[10px] font-extrabold text-[#1877f2] dark:text-[#38bdf8] inline-flex items-center gap-1 cursor-pointer"
                            title="Abrir Kit Foto + Legenda deste caminhão"
                          >
                            <Share2 className="w-3 h-3" />
                            <span>Arte / Kit</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>

          {/* RIGHT COLUMN (8 cols): Active Channel / Tool Workspace */}
          <section
            id="configuracao-campanha"
            aria-label="Configuração e disparo da campanha"
            className="min-w-0 scroll-mt-24 lg:col-span-8 bg-white dark:bg-[#0b162f] rounded-3xl border border-slate-200 dark:border-blue-500/25 p-4 sm:p-5 space-y-4 shadow-sm dark:shadow-none"
          >
            {/* Shared Campaign Name & Audience Config (only where relevant) */}
            {activeTab !== 'portal' && activeTab !== 'central_multicanal' && (
              <div className="space-y-3 pb-4 border-b border-slate-200 dark:border-blue-900/60">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className={showAudienceConfig ? 'space-y-1.5' : 'sm:col-span-2 space-y-1.5'}>
                    <label
                      htmlFor="campaign-name"
                      className="text-xs font-bold text-slate-700 dark:text-slate-200"
                    >
                      Nome da Campanha
                    </label>
                    <input
                      id="campaign-name"
                      type="text"
                      value={campaignName}
                      onChange={(e) => setCampaignName(e.target.value)}
                      placeholder="Ex.: Feirão Scania & Volvo — Semana"
                      className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#1877f2] dark:focus:border-[#38bdf8]"
                    />
                  </div>

                  {showAudienceConfig && (
                    <div className="space-y-1.5">
                      <label
                        htmlFor="audience-segment"
                        className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center justify-between gap-2"
                      >
                        <span>Público-Alvo ({recipients.length} contatos)</span>
                        <div className="flex items-center gap-2.5">
                          {!isPanelMode && (
                            <button
                              type="button"
                              onClick={() => void refreshBroadcastBackendData(true)}
                              disabled={loadingContacts}
                              className="text-[11px] font-bold text-emerald-700 dark:text-[#4ade80] hover:underline inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                            >
                              <RefreshCw
                                className={`w-3 h-3 ${loadingContacts ? 'animate-spin' : ''}`}
                              />
                              <span>Atualizar Base</span>
                            </button>
                          )}
                          {recipients.length > 0 && (
                            <button
                              type="button"
                              onClick={handleDownloadRecipientsCsv}
                              className="text-[11px] font-bold text-[#1877f2] dark:text-[#38bdf8] hover:underline cursor-pointer"
                            >
                              Exportar CSV
                            </button>
                          )}
                        </div>
                      </label>
                      {isPanelMode ? (
                        <div
                          id="audience-segment"
                          className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-slate-800 dark:text-slate-200"
                        >
                          Sua Lista Própria de Contatos ({recipients.length})
                        </div>
                      ) : (
                        <select
                          id="audience-segment"
                          value={effectiveSegment}
                          onChange={(e) => setSegment(e.target.value as AudienceSegment)}
                          className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-slate-900 dark:text-white cursor-pointer"
                        >
                          <option value="todos">
                            Toda a Base Ativa (Portal + Revendas + {supabaseRecipients.length}{' '}
                            Supabase)
                          </option>
                          <option value="supabase">
                            Contatos Reais do Supabase ({supabaseRecipients.length})
                          </option>
                          <option value="compradores">Somente Compradores</option>
                          <option value="vendedores">Somente Vendedores</option>
                          <option value="revendas">Revendas & Concessionárias Parceiras</option>
                          <option value="personalizada">Lista Personalizada (Colar Contatos)</option>
                        </select>
                      )}
                    </div>
                  )}
                </div>

                {showAudienceConfig && effectiveSegment === 'personalizada' && (
                  <div className="space-y-1.5">
                    <label
                      htmlFor="custom-contacts"
                      className="text-xs font-bold text-slate-700 dark:text-slate-200"
                    >
                      {isPanelMode
                        ? 'Seus Contatos para Divulgação (um por linha: Nome; WhatsApp; E-mail)'
                        : 'Contatos Personalizados (um por linha: Nome; WhatsApp; E-mail)'}
                    </label>
                    <textarea
                      id="custom-contacts"
                      rows={3}
                      value={customContactsRaw}
                      onChange={(e) => setCustomContactsRaw(e.target.value)}
                      placeholder={
                        'Transportadora Brasil; 11999887766; frota@transbrasil.com.br\nJoão Caminhoneiro; 41988776655'
                      }
                      className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl p-3 text-xs text-slate-900 dark:text-white placeholder:text-slate-400"
                    />
                  </div>
                )}
              </div>
            )}

            {/* TAB 0: CENTRAL MULTICANAL DE DIVULGAÇÃO (PLATAFORMAS, CAMPANHAS PAGAS, OAUTH & FILA) */}
            {activeTab === 'central_multicanal' && (
              <MultichannelDistributionHub
                selectedTrucks={selectedTrucks}
                allEligibleTrucks={eligibleBaseTrucks}
                sitePhone={siteSettings.phone}
                isPanelMode={isPanelMode}
                onApplyXmlSyncBatch={applyXmlSyncBatch}
                onNotify={(msg, type = 'info') => showToast(msg, type)}
                onOpenCreativeModal={(truckId, photoUrl) => {
                  setShareModalPhotoUrl(photoUrl);
                  setShareModalTruckId(truckId);
                }}
                onRegisterBroadcastHistory={({ nome, canal, destinatarios_count, mensagem }) =>
                  addCampaign(
                    {
                      nome,
                      canal,
                      segmento: effectiveSegment,
                      destinatarios_count,
                      veiculos_count: Math.max(1, selectedTrucks.length),
                      veiculo_ids:
                        selectedIds.length > 0
                          ? selectedIds
                          : eligibleBaseTrucks.slice(0, 1).map((t) => t.id),
                      mensagem,
                      status: 'ativa',
                    },
                    false
                  )
                }
              />
            )}

            {/* TAB 1: WHATSAPP MASS BROADCAST */}
            {activeTab === 'whatsapp' && (
              <div className="space-y-4">
                {/* Template selector */}
                <div className="space-y-1.5">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    Modelo de Mensagem
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {(Object.keys(WHATSAPP_TEMPLATES) as WhatsAppTemplateId[]).map((tplId) => (
                      <button
                        key={tplId}
                        type="button"
                        onClick={() => handleApplyTemplate(tplId)}
                        className={`px-3 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                          waTemplate === tplId
                            ? 'bg-emerald-50 dark:bg-emerald-600/25 border-emerald-500 dark:border-emerald-400 text-emerald-700 dark:text-emerald-200'
                            : 'bg-slate-50 dark:bg-[#060f24] border-slate-200 dark:border-blue-500/25 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {WHATSAPP_TEMPLATES[tplId].label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label
                      htmlFor="wa-header"
                      className="text-xs font-bold text-slate-700 dark:text-slate-200"
                    >
                      Chamada Inicial
                    </label>
                    <input
                      id="wa-header"
                      type="text"
                      value={waHeader}
                      onChange={(e) => {
                        setWaHeader(e.target.value);
                        setWaIsCustomEdited(false);
                      }}
                      className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <label
                      htmlFor="wa-footer"
                      className="text-xs font-bold text-slate-700 dark:text-slate-200"
                    >
                      Chamada Final (CTA)
                    </label>
                    <input
                      id="wa-footer"
                      type="text"
                      value={waFooter}
                      onChange={(e) => {
                        setWaFooter(e.target.value);
                        setWaIsCustomEdited(false);
                      }}
                      className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                {/* Personalizador Rápido dos Campos & Observação Extra */}
                <div className="rounded-2xl border border-slate-200 dark:border-blue-500/25 bg-slate-50 dark:bg-[#060f24] p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                      Campos na Divulgação (Personalizar Texto)
                    </span>
                    <span className="text-[11px] font-semibold text-emerald-700 dark:text-[#4ade80]">
                      Links limpos sem números ou traços (ex: /caminhoes/fordcargo1119avendasc)
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {[
                      {
                        id: 'price',
                        label: 'Valor (R$)',
                        active: waShowPrice,
                        toggle: () => {
                          setWaShowPrice((v) => !v);
                          setWaIsCustomEdited(false);
                        },
                      },
                      {
                        id: 'carroceria',
                        label: 'Carroceria',
                        active: waShowCarroceria,
                        toggle: () => {
                          setWaShowCarroceria((v) => !v);
                          setWaIsCustomEdited(false);
                        },
                      },
                      {
                        id: 'disponivel',
                        label: 'Disponível à Venda',
                        active: waShowDisponivel,
                        toggle: () => {
                          setWaShowDisponivel((v) => !v);
                          setWaIsCustomEdited(false);
                        },
                      },
                      {
                        id: 'km',
                        label: 'Quilometragem',
                        active: waShowKm,
                        toggle: () => {
                          setWaShowKm((v) => !v);
                          setWaIsCustomEdited(false);
                        },
                      },
                      {
                        id: 'location',
                        label: 'Cidade / UF',
                        active: waShowLocation,
                        toggle: () => {
                          setWaShowLocation((v) => !v);
                          setWaIsCustomEdited(false);
                        },
                      },
                      {
                        id: 'clean-link',
                        label: 'Link Limpo (Sem Traços)',
                        active: waShowCleanLink,
                        toggle: () => {
                          setWaShowCleanLink((v) => !v);
                          setWaIsCustomEdited(false);
                        },
                      },
                    ].map((pill) => (
                      <button
                        key={pill.id}
                        type="button"
                        onClick={pill.toggle}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition cursor-pointer inline-flex items-center gap-1 ${
                          pill.active
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-white dark:bg-[#0b162f] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-blue-500/25'
                        }`}
                      >
                        {pill.active ? <Check className="w-3 h-3" /> : null}
                        <span>{pill.label}</span>
                      </button>
                    ))}
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="wa-commercial-note"
                      className="text-[11px] font-bold text-slate-700 dark:text-slate-200 block"
                    >
                      Informação Extra / Condição Comercial (opcional — entra no lote e nas fichas)
                    </label>
                    <input
                      id="wa-commercial-note"
                      type="text"
                      value={waCommercialNote}
                      onChange={(e) => {
                        setWaCommercialNote(e.target.value);
                        setWaIsCustomEdited(false);
                      }}
                      placeholder="Ex.: Pneus seminovos · Interior Ok · Analisa troca · Pronta entrega"
                      className="w-full bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                    />
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      {[
                        'Disponível à venda · Pronta entrega',
                        'Pneus seminovos · Interior Ok',
                        'Analisa troca mediante avaliação',
                        'Consulte opções de financiamento',
                        'Documentação em dia · Revisado',
                      ].map((presetNote) => (
                        <button
                          key={presetNote}
                          type="button"
                          onClick={() => {
                            setWaCommercialNote((prev) =>
                              prev.includes(presetNote)
                                ? prev
                                : prev.trim()
                                  ? `${prev.trim()} · ${presetNote}`
                                  : presetNote
                            );
                            setWaIsCustomEdited(false);
                          }}
                          className="px-2 py-1 rounded-md bg-white dark:bg-[#0b162f] hover:bg-blue-50 dark:hover:bg-blue-500/20 border border-slate-200 dark:border-blue-500/25 text-[10px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                        >
                          + {presetNote}
                        </button>
                      ))}
                      {waCommercialNote && (
                        <button
                          type="button"
                          onClick={() => {
                            setWaCommercialNote('');
                            setWaIsCustomEdited(false);
                          }}
                          className="px-2 py-1 rounded-md text-[10px] font-bold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                        >
                          Limpar observação
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Editable WhatsApp Message Preview */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="wa-message-preview"
                      className="text-xs font-bold text-slate-700 dark:text-slate-200"
                    >
                      Prévia da Mensagem WhatsApp (editável)
                    </label>
                    <button
                      type="button"
                      onClick={handleImproveCopyWithAI}
                      disabled={aiLoading}
                      className="text-xs font-bold text-purple-700 dark:text-[#c084fc] hover:underline flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      {aiLoading ? (
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5" />
                      )}
                      <span>{aiLoading ? 'Otimizando...' : 'Aprimorar Copy com IA'}</span>
                    </button>
                  </div>
                  <textarea
                    id="wa-message-preview"
                    rows={8}
                    value={effectiveWaText}
                    onChange={(e) => {
                      setWaCustomBody(e.target.value);
                      setWaIsCustomEdited(true);
                    }}
                    className="w-full bg-slate-50 dark:bg-[#060f24] border border-emerald-300 dark:border-emerald-500/35 rounded-2xl p-4 text-xs text-slate-800 dark:text-slate-100 font-mono leading-relaxed focus:outline-none focus:border-emerald-500 dark:focus:border-emerald-400"
                  />
                </div>

                {/* Delivery Engine Status Banner */}
                <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 text-xs">
                  <div className="flex items-center gap-2 font-bold text-slate-800 dark:text-slate-100">
                    {!isPanelMode && providers?.whatsapp.configured ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-[#4ade80] shrink-0" />
                    ) : (
                      <Database className="w-4 h-4 text-[#1877f2] dark:text-[#38bdf8] shrink-0" />
                    )}
                    <span>
                      {!isPanelMode && providers?.whatsapp.configured
                        ? `Envio Automático Ativo (${
                            providers.whatsapp.provider === 'meta-cloud'
                              ? 'WhatsApp Cloud API'
                              : 'Webhook HTTPS'
                          })`
                        : 'Modo Fila Assistida (abertura 1-a-1 no seu WhatsApp)'}
                    </span>
                  </div>
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-300 tabular-nums">
                    {waRecipients.length} número(s) válido(s)
                  </span>
                </div>

                {/* Transparent server batch cap warning when automatic dispatch is active */}
                {!isPanelMode &&
                  providers?.whatsapp.configured &&
                  waRecipients.length > MAX_DISPATCH_BATCH && (
                    <div className="rounded-xl px-3.5 py-2.5 text-xs bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-400/30 text-amber-900 dark:text-amber-100 flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>
                        O envio automático pelo servidor processa até{' '}
                        <strong>{MAX_DISPATCH_BATCH} contatos por lote</strong>. Apenas os{' '}
                        {MAX_DISPATCH_BATCH} primeiros números serão disparados por execução.
                      </span>
                    </div>
                  )}

                {/* Primary WhatsApp Actions */}
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    disabled={dispatchingWa}
                    onClick={() => void handleLaunchWhatsAppCampaign()}
                    className="bg-[#16a34a] hover:bg-[#15803d] disabled:opacity-60 text-white px-5 py-2.5 rounded-xl text-xs font-extrabold flex items-center gap-2 transition cursor-pointer shadow"
                  >
                    {dispatchingWa ? (
                      <RefreshCw className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send className="w-4 h-4" />
                    )}
                    <span>
                      {dispatchingWa
                        ? 'Processando Disparo...'
                        : !isPanelMode && providers?.whatsapp.configured
                          ? `Disparar Automaticamente (${Math.min(
                              waRecipients.length,
                              MAX_DISPATCH_BATCH
                            )})`
                          : `Salvar Campanha & Fila (${waRecipients.length})`}
                    </span>
                  </button>

                  {nextWaRecipient && (
                    <a
                      href={buildWhatsAppLink(nextWaRecipient.whatsapp, effectiveWaText)}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() =>
                        setOpenedRecipientIds((prev) =>
                          prev.includes(nextWaRecipient.id) ? prev : [...prev, nextWaRecipient.id]
                        )
                      }
                      className="bg-[#1877f2] hover:bg-[#0f5fc8] text-white px-4 py-2.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 transition shadow-sm"
                    >
                      <ExternalLink className="w-4 h-4" />
                      <span>
                        Abrir Próximo ({waOpenedCount + 1}/{waRecipients.length}):{' '}
                        {nextWaRecipient.nome.slice(0, 22)}
                      </span>
                    </a>
                  )}

                  <button
                    type="button"
                    onClick={() => void handleCopy(effectiveWaText, 'wa', 'Mensagem WhatsApp')}
                    className="bg-slate-100 dark:bg-[#060f24] hover:bg-slate-200 dark:hover:bg-white/10 border border-slate-300 dark:border-blue-500/35 text-slate-800 dark:text-white px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                  >
                    {copiedField === 'wa' ? (
                      <Check className="w-4 h-4 text-emerald-600 dark:text-[#4ade80]" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                    <span>Copiar Mensagem</span>
                  </button>
                </div>

                {lastWaResult && (
                  <div
                    role="status"
                    className={`rounded-xl px-3.5 py-2.5 text-xs border flex items-start gap-2 ${
                      lastWaResult.ok
                        ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-400/30 text-emerald-900 dark:text-emerald-100'
                        : 'bg-red-50 dark:bg-red-500/15 border-red-200 dark:border-red-400/30 text-red-900 dark:text-red-100'
                    }`}
                  >
                    {lastWaResult.ok ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    ) : (
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    )}
                    <span>{lastWaResult.message}</span>
                  </div>
                )}

                {/* Central de Links Limpos em Lote & Fichas Individuais por Caminhão */}
                {selectedTrucks.length > 0 && (
                  <div className="pt-4 border-t border-slate-200 dark:border-blue-900/60 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-xs font-extrabold text-slate-900 dark:text-white">
                          Links Limpos (Sem Números / Sem Traços) & Fichas Individuais ({selectedTrucks.length})
                        </h3>
                        <p className="text-[11px] text-slate-500 dark:text-slate-300">
                          Padrão automático: modelo + <strong>avenda</strong> + UF tudo junto (ex:{' '}
                          <code className="font-mono text-emerald-700 dark:text-[#4ade80]">
                            /caminhoes/fordcargo1119avendasc
                          </code>
                          ).
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            void handleCopy(
                              batchCleanUrlsOnly,
                              'batch-clean-urls',
                              'Todos os links limpos'
                            )
                          }
                          className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-[#060f24] hover:bg-slate-200 dark:hover:bg-white/10 border border-slate-300 dark:border-blue-500/35 text-[11px] font-bold text-slate-800 dark:text-white inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          {copiedField === 'batch-clean-urls' ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-[#4ade80]" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          <span>Copiar Só Links ({selectedTrucks.length})</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void handleCopy(
                              batchCleanUrlsWithTitles,
                              'batch-clean-titles',
                              'Lista de títulos + links limpos'
                            )
                          }
                          className="px-3 py-1.5 rounded-xl bg-blue-50 dark:bg-blue-600/25 hover:bg-blue-100 dark:hover:bg-blue-600/40 border border-blue-200 dark:border-blue-400/30 text-[11px] font-bold text-[#1877f2] dark:text-[#93c5fd] inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          {copiedField === 'batch-clean-titles' ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-[#4ade80]" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          <span>Copiar Títulos + Links</span>
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-72 overflow-y-auto pr-1">
                      {individualTruckCards.map(({ truck, cleanSlug, cleanUrl, carroceria, text }) => (
                        <div
                          key={truck.id}
                          className="p-3 rounded-2xl bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 flex flex-col justify-between gap-2"
                        >
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                                {truck.titulo}
                              </div>
                              <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-[#4ade80] text-[10px] font-black shrink-0">
                                {truck.estado}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                              Ano {truck.ano_fabricacao}/{truck.ano_modelo} · {carroceria} ·{' '}
                              <strong className="text-emerald-700 dark:text-[#4ade80]">
                                {formatBRL(truck.preco)}
                              </strong>
                            </div>
                            <div
                              className="text-[11px] font-mono text-[#1877f2] dark:text-[#38bdf8] truncate mt-1"
                              title={cleanUrl}
                            >
                              /caminhoes/{cleanSlug}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-200/80 dark:border-blue-900/40">
                            <button
                              type="button"
                              onClick={() =>
                                void handleCopy(
                                  cleanUrl,
                                  `clean-url-${truck.id}`,
                                  `Link ${cleanSlug}`
                                )
                              }
                              className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#0b162f] hover:bg-slate-100 dark:hover:bg-white/10 border border-slate-200 dark:border-blue-500/30 text-[11px] font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                            >
                              {copiedField === `clean-url-${truck.id}` ? (
                                <Check className="w-3 h-3 text-emerald-600 dark:text-[#4ade80]" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                              <span>Copiar Link</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void handleCopy(
                                  text,
                                  `card-txt-${truck.id}`,
                                  `Ficha de ${truck.titulo}`
                                )
                              }
                              className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              {copiedField === `card-txt-${truck.id}` ? (
                                <Check className="w-3 h-3" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                              <span>Copiar Ficha</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setShareModalPhotoUrl(undefined);
                                setShareModalTruckId(truck.id);
                              }}
                              className="px-2.5 py-1 rounded-lg bg-[#1877f2] hover:bg-[#0f5fc8] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Share2 className="w-3 h-3" />
                              <span>Criar Arte</span>
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Individual wa.me Assisted Queue */}
                <div className="pt-4 border-t border-slate-200 dark:border-blue-900/60 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <Users className="w-4 h-4 text-[#1877f2] dark:text-[#38bdf8]" />
                      <span>Fila Assistida WhatsApp ({waRecipients.length} contatos)</span>
                    </h3>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-bold text-emerald-700 dark:text-[#4ade80] tabular-nums">
                        {waOpenedCount} de {waRecipients.length} abertos
                      </span>
                      {openedRecipientIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setOpenedRecipientIds([])}
                          className="text-[11px] text-slate-500 hover:underline cursor-pointer"
                        >
                          Reiniciar fila
                        </button>
                      )}
                    </div>
                  </div>

                  {waRecipients.length > 0 && (
                    <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-emerald-500 transition-all duration-300"
                        style={{
                          width: `${Math.min(
                            100,
                            Math.round((waOpenedCount / waRecipients.length) * 100)
                          )}%`,
                        }}
                      />
                    </div>
                  )}

                  {waRecipients.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-300 py-3">
                      {isPanelMode
                        ? 'Cole seus contatos no campo acima (Nome; WhatsApp) para montar sua fila 1-a-1.'
                        : 'Nenhum número de WhatsApp no segmento selecionado. Escolha "Contatos Reais do Supabase" ou cole contatos na lista personalizada.'}
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-200 dark:divide-blue-900/50 max-h-56 overflow-y-auto bg-slate-50 dark:bg-[#060f24] rounded-2xl border border-slate-200 dark:border-blue-500/20 px-3">
                      {waRecipients.map((rec) => {
                        const alreadyOpened = openedRecipientIds.includes(rec.id);
                        const waUrl = buildWhatsAppLink(rec.whatsapp, effectiveWaText);
                        return (
                          <div
                            key={rec.id}
                            className="py-2.5 flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                {rec.nome}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-300 tabular-nums">
                                {rec.whatsapp} · {rec.origem}
                              </div>
                            </div>
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() =>
                                setOpenedRecipientIds((prev) =>
                                  prev.includes(rec.id) ? prev : [...prev, rec.id]
                                )
                              }
                              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 shrink-0 transition whitespace-nowrap ${
                                alreadyOpened
                                  ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-[#4ade80]'
                                  : 'bg-[#16a34a] hover:bg-[#15803d] text-white'
                              }`}
                            >
                              {alreadyOpened ? (
                                <Check className="w-3.5 h-3.5" />
                              ) : (
                                <ExternalLink className="w-3.5 h-3.5" />
                              )}
                              <span>{alreadyOpened ? 'Aberto' : 'Abrir WhatsApp'}</span>
                            </a>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {!isPanelMode && !providers?.whatsapp.configured && (
                    <details className="text-[11px] text-slate-500 dark:text-slate-300 pt-1">
                      <summary className="cursor-pointer font-semibold hover:text-slate-800 dark:hover:text-white">
                        Quer envio automático pelo servidor sem abrir abas?
                      </summary>
                      <p className="mt-1.5 leading-relaxed">
                        Adicione <code className="font-mono">WHATSAPP_CLOUD_TOKEN</code> e{' '}
                        <code className="font-mono">WHATSAPP_PHONE_NUMBER_ID</code> (Meta Cloud
                        API) ou <code className="font-mono">WHATSAPP_WEBHOOK_URL</code> (HTTPS) nos
                        Secrets do servidor.
                      </p>
                    </details>
                  )}
                </div>
              </div>
            )}

            {/* TAB 2: EMAIL MARKETING */}
            {activeTab === 'email' && (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="email-subject"
                    className="text-xs font-bold text-slate-700 dark:text-slate-200"
                  >
                    Assunto do E-mail
                  </label>
                  <input
                    id="email-subject"
                    type="text"
                    value={emailSubject}
                    onChange={(e) => setEmailSubject(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="email-intro"
                    className="text-xs font-bold text-slate-700 dark:text-slate-200"
                  >
                    Texto de Introdução
                  </label>
                  <textarea
                    id="email-intro"
                    rows={2}
                    value={emailIntro}
                    onChange={(e) => setEmailIntro(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl p-3 text-xs text-slate-900 dark:text-white"
                  />
                </div>

                {/* Live Newsletter Visual Preview */}
                <div className="rounded-2xl overflow-hidden border border-slate-300 dark:border-blue-500/30 bg-white text-slate-900 shadow-sm">
                  <div className="bg-[#0a1633] text-white px-5 py-4">
                    <div className="text-sm font-black tracking-wide">CAMINHÕES À VENDA</div>
                    <div className="text-xs text-slate-200 mt-1">{emailSubject}</div>
                  </div>
                  <div className="p-5 space-y-4">
                    <p className="text-xs text-slate-700 leading-relaxed">{emailIntro}</p>
                    {selectedTrucks.length === 0 ? (
                      <div className="text-xs text-slate-500 py-4 text-center border border-dashed border-slate-300 rounded-xl">
                        Selecione veículos ao lado para preencher o boletim.
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl">
                        {selectedTrucks.slice(0, 4).map((t) => (
                          <div
                            key={t.id}
                            className="p-3.5 flex items-center justify-between gap-3"
                          >
                            <div>
                              <div className="text-xs font-extrabold text-slate-900">{t.titulo}</div>
                              <div className="text-[11px] text-slate-600 tabular-nums">
                                {t.ano_fabricacao}/{t.ano_modelo} · {t.cidade}/{t.estado}
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <div className="text-xs font-black text-emerald-700 tabular-nums">
                                {formatBRL(t.preco)}
                              </div>
                            </div>
                          </div>
                        ))}
                        {selectedTrucks.length > 4 && (
                          <div className="p-2.5 text-center text-[11px] font-semibold text-slate-600 bg-slate-50">
                            + {selectedTrucks.length - 4} veículo(s) incluído(s) no HTML completo
                          </div>
                        )}
                      </div>
                    )}
                    <div className="text-[11px] text-slate-500 text-center pt-1">
                      {siteSettings.phone} · {siteSettings.email}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 text-xs">
                  <div className="flex items-center gap-2 font-bold text-slate-800 dark:text-slate-100">
                    {!isPanelMode && providers?.email.configured ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-[#4ade80] shrink-0" />
                    ) : (
                      <Mail className="w-4 h-4 text-[#1877f2] dark:text-[#38bdf8] shrink-0" />
                    )}
                    <span>
                      {!isPanelMode && providers?.email.configured
                        ? `Envio Automático via Resend (${providers.email.fromEmail || 'ativo'})`
                        : 'Modo Assistido: Cliente de E-mail (CCO) + HTML Pronto'}
                    </span>
                  </div>
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-300 tabular-nums">
                    {emailRecipients.length} e-mail(s) válido(s)
                  </span>
                </div>

                {!isPanelMode &&
                  providers?.email.configured &&
                  emailRecipients.length > MAX_DISPATCH_BATCH && (
                    <div className="rounded-xl px-3.5 py-2.5 text-xs bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-400/30 text-amber-900 dark:text-amber-100 flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>
                        O envio automático pelo servidor processa até{' '}
                        <strong>{MAX_DISPATCH_BATCH} e-mails por lote</strong>. Apenas os{' '}
                        {MAX_DISPATCH_BATCH} primeiros destinatários serão enviados por disparo.
                      </span>
                    </div>
                  )}

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    disabled={dispatchingEmail}
                    onClick={() => void handleLaunchEmailCampaign()}
                    className="bg-[#1877f2] hover:bg-[#0f5fc8] disabled:opacity-60 text-white px-5 py-2.5 rounded-xl text-xs font-extrabold flex items-center gap-2 transition cursor-pointer shadow"
                  >
                    {dispatchingEmail ? (
                      <RefreshCw className="w-4 h-4 animate-spin" />
                    ) : (
                      <Mail className="w-4 h-4" />
                    )}
                    <span>
                      {dispatchingEmail
                        ? 'Enviando Newsletter...'
                        : !isPanelMode && providers?.email.configured
                          ? `Disparar Automaticamente (${Math.min(
                              emailRecipients.length,
                              MAX_DISPATCH_BATCH
                            )} e-mails)`
                          : `Salvar Campanha (${emailRecipients.length} e-mails)`}
                    </span>
                  </button>
                  {emailRecipients.length > 0 && (
                    <a
                      href={bccMailtoHref}
                      className="bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-2.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 transition shadow-sm"
                    >
                      <ExternalLink className="w-4 h-4" />
                      <span>Abrir no Cliente de E-mail (CCO)</span>
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={handleDownloadEmailHtml}
                    className="bg-slate-100 dark:bg-[#060f24] hover:bg-slate-200 dark:hover:bg-white/10 border border-slate-300 dark:border-blue-500/35 text-slate-800 dark:text-white px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    <span>Baixar HTML</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopy(emailHtml, 'email-html', 'Código HTML do E-mail')}
                    className="bg-slate-100 dark:bg-[#060f24] hover:bg-slate-200 dark:hover:bg-white/10 border border-slate-300 dark:border-blue-500/35 text-slate-800 dark:text-white px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                  >
                    {copiedField === 'email-html' ? (
                      <Check className="w-4 h-4 text-emerald-600 dark:text-[#4ade80]" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                    <span>Copiar HTML</span>
                  </button>
                </div>

                {lastEmailResult && (
                  <div
                    role="status"
                    className={`rounded-xl px-3.5 py-2.5 text-xs border flex items-start gap-2 ${
                      lastEmailResult.ok
                        ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-400/30 text-emerald-900 dark:text-emerald-100'
                        : 'bg-red-50 dark:bg-red-500/15 border-red-200 dark:border-red-400/30 text-red-900 dark:text-red-100'
                    }`}
                  >
                    {lastEmailResult.ok ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    ) : (
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    )}
                    <span>{lastEmailResult.message}</span>
                  </div>
                )}

                {!isPanelMode && !providers?.email.configured && (
                  <details className="text-[11px] text-slate-500 dark:text-slate-300">
                    <summary className="cursor-pointer font-semibold hover:text-slate-800 dark:hover:text-white">
                      Como ativar disparo automático de e-mail em lote pelo servidor?
                    </summary>
                    <p className="mt-1.5 leading-relaxed">
                      Configure <code className="font-mono">RESEND_API_KEY</code> e{' '}
                      <code className="font-mono">RESEND_FROM_EMAIL</code> nos Secrets do servidor
                      para enviar newsletters diretamente pela plataforma.
                    </p>
                  </details>
                )}
              </div>
            )}

            {/* TAB 3: REDES SOCIAIS, CSV, CARTÃO OG & CANAIS EXTRAS (ORGANIZED) */}
            {activeTab === 'redes_materiais' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div
                    role="tablist"
                    aria-label="Modo de materiais e canais"
                    className="inline-flex items-center gap-1 bg-slate-100 dark:bg-[#060f24] p-1 rounded-xl border border-slate-200 dark:border-blue-500/25"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={socialMaterialsSubTab === 'legendas_csv'}
                      onClick={() => setSocialMaterialsSubTab('legendas_csv')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition ${
                        socialMaterialsSubTab === 'legendas_csv'
                          ? 'bg-white dark:bg-[#1877f2] text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>Legendas & Feed CSV</span>
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={socialMaterialsSubTab === 'canais_extras'}
                      onClick={() => setSocialMaterialsSubTab('canais_extras')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition ${
                        socialMaterialsSubTab === 'canais_extras'
                          ? 'bg-white dark:bg-[#1877f2] text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <Layers className="w-3.5 h-3.5" />
                      <span>Cartão OG, QR, Telegram & Portais</span>
                    </button>
                  </div>
                </div>

                {socialMaterialsSubTab === 'legendas_csv' ? (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center gap-2">
                      {(
                        [
                          { id: 'instagram', label: 'Instagram Carrossel' },
                          { id: 'facebook', label: 'Facebook / Grupos' },
                          { id: 'stories', label: 'Roteiro de Stories / Status' },
                        ] as const
                      ).map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => setSocialPreset(preset.id)}
                          className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                            socialPreset === preset.id
                              ? 'bg-blue-50 dark:bg-blue-600/30 border-[#1877f2] dark:border-[#38bdf8] text-[#1877f2] dark:text-white'
                              : 'bg-slate-50 dark:bg-[#060f24] border-slate-200 dark:border-blue-500/25 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="social-copy"
                        className="text-xs font-bold text-slate-700 dark:text-slate-200"
                      >
                        Legenda & Hashtags Geradas em Lote
                      </label>
                      <textarea
                        id="social-copy"
                        rows={10}
                        readOnly
                        value={socialText}
                        className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-2xl p-4 text-xs text-slate-800 dark:text-slate-100 font-mono leading-relaxed"
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={() =>
                          void handleCopy(socialText, 'social', 'Legendas para redes sociais')
                        }
                        className="bg-[#1877f2] hover:bg-[#0f5fc8] text-white px-5 py-2.5 rounded-xl text-xs font-extrabold flex items-center gap-2 transition cursor-pointer shadow"
                      >
                        {copiedField === 'social' ? (
                          <Check className="w-4 h-4" />
                        ) : (
                          <Copy className="w-4 h-4" />
                        )}
                        <span>Copiar Legendas</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleDownloadCatalogCsv}
                        className="bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                      >
                        <FileSpreadsheet className="w-4 h-4" />
                        <span>Baixar Feed CSV (Meta / Portais)</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleRegisterSocialCampaign}
                        className="bg-slate-100 dark:bg-[#060f24] hover:bg-slate-200 dark:hover:bg-white/10 border border-slate-300 dark:border-blue-500/35 text-slate-800 dark:text-white px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                      >
                        <Megaphone className="w-4 h-4" />
                        <span>Registrar no Histórico</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <ExtraMassSharePanel
                    embedded
                    selectedTrucks={selectedTrucks}
                    recipients={recipients}
                    segment={effectiveSegment}
                    campaignName={campaignName}
                    sitePhone={siteSettings.phone}
                    siteEmail={siteSettings.email}
                    onNotify={(msg, type = 'info') => showToast(msg, type)}
                    onOpenShowcaseRoute={(route) => navigate(route)}
                    onRegisterCampaign={({ nome, canal, destinatarios_count, mensagem }) =>
                      addCampaign({
                        nome,
                        canal,
                        segmento: effectiveSegment,
                        destinatarios_count,
                        veiculos_count: selectedTrucks.length,
                        veiculo_ids: selectedIds,
                        mensagem,
                        status: 'ativa',
                      })
                    }
                  />
                )}
              </div>
            )}

            {/* TAB 4: TRÁFEGO PAGO (META, YOUTUBE, GOOGLE & TIKTOK IA) */}
            {activeTab === 'trafego_pago' && (
              <PaidAdsIntelligencePanel
                embedded
                canOpenVideoStudio={permissions.canUseVideoStudio}
                selectedTrucks={selectedTrucks}
                allTrucks={eligibleBaseTrucks}
                campaignName={campaignName}
                sitePhone={siteSettings.phone}
                onNotify={(msg, type = 'info') => showToast(msg, type)}
                onOpenVideoStudio={() => {
                  const target = selectedTrucks[0] || filteredTrucks[0] || eligibleBaseTrucks[0];
                  if (target) {
                    setShareModalPhotoUrl(undefined);
                    setShareModalTruckId(target.id);
                  }
                }}
                onRegisterCampaign={({ nome, canal, destinatarios_count, mensagem }) =>
                  addCampaign({
                    nome,
                    canal,
                    segmento: effectiveSegment,
                    destinatarios_count,
                    veiculos_count: selectedTrucks.length,
                    veiculo_ids: selectedIds,
                    mensagem,
                    status: 'ativa',
                  })
                }
              />
            )}

            {/* TAB 5 (ADMIN ONLY): PORTAL BULK BOOST & GLOBAL PROMO BANNER */}
            {activeTab === 'portal' && !isPanelMode && (
              <div className="space-y-6">
                {/* Bulk Actions on Selected Trucks */}
                <div className="bg-slate-50 dark:bg-[#060f24] p-4 rounded-2xl border border-slate-200 dark:border-blue-500/25 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                        Impulsionamento em Lote no Portal
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-slate-300">
                        Aplique ou remova destaque na página inicial e selo de cadastro conferido
                        simultaneamente nos{' '}
                        <strong className="text-slate-900 dark:text-white tabular-nums">
                          {selectedTrucks.length}
                        </strong>{' '}
                        anúncios selecionados ao lado.
                      </p>
                    </div>
                    {selectedTrucks.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                        <span className="px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/25 tabular-nums">
                          {selectedTrucks.filter((t) => t.destaque).length}/{selectedTrucks.length}{' '}
                          em Destaque
                        </span>
                        <span className="px-2.5 py-1 rounded-lg bg-blue-500/15 text-blue-800 dark:text-blue-300 border border-blue-500/25 tabular-nums">
                          {selectedTrucks.filter((t) => t.verificado).length}/{selectedTrucks.length}{' '}
                          Conferidos
                        </span>
                      </div>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={selectedIds.length === 0}
                      onClick={() =>
                        bulkUpdateTrucks(
                          selectedIds,
                          { destaque: true },
                          'Destaque no Portal para Selecionados'
                        )
                      }
                      className="bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 px-3.5 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer"
                    >
                      <Star className="w-4 h-4" />
                      <span>Destacar na Home ({selectedIds.length})</span>
                    </button>
                    <button
                      type="button"
                      disabled={selectedIds.length === 0}
                      onClick={() =>
                        bulkUpdateTrucks(
                          selectedIds,
                          { destaque: false },
                          'Remoção de destaque em lote'
                        )
                      }
                      className="bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 disabled:opacity-40 text-slate-800 dark:text-white px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                    >
                      <span>Remover Destaque ({selectedIds.length})</span>
                    </button>
                    <button
                      type="button"
                      disabled={selectedIds.length === 0}
                      onClick={() =>
                        bulkUpdateTrucks(
                          selectedIds,
                          { verificado: true },
                          'Selo de cadastro conferido em lote'
                        )
                      }
                      className="bg-[#1877f2] hover:bg-[#0f5fc8] disabled:opacity-40 text-white px-3.5 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer"
                    >
                      <ShieldCheck className="w-4 h-4" />
                      <span>Aplicar Cadastro Conferido ({selectedIds.length})</span>
                    </button>
                    <button
                      type="button"
                      disabled={selectedIds.length === 0}
                      onClick={() =>
                        bulkUpdateTrucks(
                          selectedIds,
                          { verificado: false },
                          'Remoção de cadastro conferido em lote'
                        )
                      }
                      className="bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 disabled:opacity-40 text-slate-800 dark:text-white px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                    >
                      <span>Remover Conferido ({selectedIds.length})</span>
                    </button>
                  </div>
                </div>

                {/* Global Site-Wide Promo Banner */}
                <form onSubmit={handleSaveGlobalBanner} className="space-y-4">
                  {/* Current published live status bar */}
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-blue-500/25 bg-slate-50 dark:bg-[#060f24] px-4 py-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                          globalBanner.ativo ? 'bg-emerald-500' : 'bg-slate-400'
                        }`}
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-slate-900 dark:text-white">
                          {globalBanner.ativo
                            ? 'Faixa publicada agora no topo do site'
                            : 'Faixa global desativada no momento'}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {globalBanner.updated_at
                            ? `Última atualização: ${new Date(globalBanner.updated_at).toLocaleString('pt-BR')}`
                            : 'Visível para todos os visitantes assim que publicada.'}
                        </p>
                      </div>
                    </div>
                    {globalBanner.ativo && (
                      <button
                        type="button"
                        onClick={() => {
                          setBannerForm((prev) => ({ ...prev, ativo: false }));
                          updateGlobalBanner({ ativo: false });
                        }}
                        className="px-3 py-1.5 rounded-lg text-[11px] font-extrabold bg-rose-500/15 hover:bg-rose-500/25 text-rose-700 dark:text-rose-300 border border-rose-500/30 transition cursor-pointer"
                      >
                        Desativar agora
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                        Faixa Global de Campanha no Topo do Site
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-slate-300">
                        Exibe um aviso promocional para todos os visitantes (inclusive compradores sem
                        login) em todas as páginas do portal.
                      </p>
                    </div>
                    <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-900 dark:text-white">
                      <input
                        type="checkbox"
                        checked={bannerForm.ativo}
                        onChange={(e) =>
                          setBannerForm((prev) => ({ ...prev, ativo: e.target.checked }))
                        }
                        className="w-4 h-4 accent-[#22c55e] cursor-pointer"
                      />
                      <span>{bannerForm.ativo ? 'Ativo no Portal' : 'Desativado'}</span>
                    </label>
                  </div>

                  {/* Quick campaign presets */}
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Modelos prontos (1 clique)
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {[
                        {
                          label: 'Feirão da Semana',
                          titulo:
                            'Feirão da Semana: confira anúncios de caminhões e pesados publicados por anunciantes em todo o Brasil.',
                          ctaTexto: 'Ver Anúncios',
                          ctaRota: '/caminhoes',
                          tema: 'dourado' as const,
                        },
                        {
                          label: 'Abaixo da FIPE',
                          titulo:
                            'Anúncios com valor anunciado abaixo da tabela FIPE — consulte condições diretamente com o anunciante.',
                          ctaTexto: 'Explorar Ofertas',
                          ctaRota: '/caminhoes?categoria=caminhoes',
                          tema: 'verde' as const,
                        },
                        {
                          label: 'Anuncie seu Caminhão',
                          titulo:
                            'Tem caminhão, carreta ou máquina para divulgar? Publique seu anúncio para compradores de todo o Brasil.',
                          ctaTexto: 'Publicar Anúncio',
                          ctaRota: '/anunciar',
                          tema: 'azul' as const,
                        },
                        {
                          label: 'Revendas Parceiras',
                          titulo:
                            'Conheça o diretório de revendas e lojistas anunciantes presentes no portal Caminhões à Venda.',
                          ctaTexto: 'Ver Revendas',
                          ctaRota: '/parcerias/revendas',
                          tema: 'azul' as const,
                        },
                      ].map((preset) => (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() =>
                            setBannerForm((prev) => ({
                              ...prev,
                              ativo: true,
                              titulo: preset.titulo,
                              ctaTexto: preset.ctaTexto,
                              ctaRota: preset.ctaRota,
                              tema: preset.tema,
                            }))
                          }
                          className="px-3 py-1.5 rounded-lg text-[11px] font-bold bg-slate-100 dark:bg-[#0b1936] hover:bg-blue-50 dark:hover:bg-blue-500/20 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-blue-500/25 transition cursor-pointer"
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Live Banner Preview */}
                  <div
                    className={`rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs font-bold ${
                      bannerForm.tema === 'verde'
                        ? 'bg-emerald-700 text-white'
                        : bannerForm.tema === 'dourado'
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-[#1d4ed8] text-white'
                    }`}
                  >
                    <span>{bannerForm.titulo || 'Prévia do texto promocional'}</span>
                    <span
                      className={`px-3 py-1 rounded-lg font-extrabold whitespace-nowrap ${
                        bannerForm.tema === 'dourado'
                          ? 'bg-slate-950 text-white'
                          : 'bg-white text-slate-950'
                      }`}
                    >
                      {bannerForm.ctaTexto || 'Ver Ofertas'}
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="banner-title"
                      className="text-xs font-bold text-slate-700 dark:text-slate-200"
                    >
                      Mensagem da Faixa Global
                    </label>
                    <input
                      id="banner-title"
                      type="text"
                      value={bannerForm.titulo}
                      onChange={(e) =>
                        setBannerForm((prev) => ({ ...prev, titulo: e.target.value }))
                      }
                      className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white"
                      required
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="space-y-1.5">
                      <label
                        htmlFor="banner-cta"
                        className="text-xs font-bold text-slate-700 dark:text-slate-200"
                      >
                        Texto do Botão (CTA)
                      </label>
                      <input
                        id="banner-cta"
                        type="text"
                        value={bannerForm.ctaTexto}
                        onChange={(e) =>
                          setBannerForm((prev) => ({ ...prev, ctaTexto: e.target.value }))
                        }
                        className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                        required
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label
                        htmlFor="banner-route"
                        className="text-xs font-bold text-slate-700 dark:text-slate-200"
                      >
                        Página de Destino
                      </label>
                      <select
                        id="banner-route"
                        value={bannerForm.ctaRota}
                        onChange={(e) =>
                          setBannerForm((prev) => ({ ...prev, ctaRota: e.target.value }))
                        }
                        className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white cursor-pointer"
                      >
                        <option value="/caminhoes">Catálogo de Anúncios</option>
                        <option value="/caminhoes?categoria=caminhoes">Caminhões</option>
                        <option value="/anunciar">Publicar Anúncio</option>
                        <option value="/planos">Planos & Destaques</option>
                        <option value="/parcerias/revendas">Revendas Parceiras</option>
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <label
                        htmlFor="banner-theme"
                        className="text-xs font-bold text-slate-700 dark:text-slate-200"
                      >
                        Cor da Faixa
                      </label>
                      <select
                        id="banner-theme"
                        value={bannerForm.tema}
                        onChange={(e) =>
                          setBannerForm((prev) => ({
                            ...prev,
                            tema: e.target.value as GlobalBannerConfig['tema'],
                          }))
                        }
                        className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white cursor-pointer"
                      >
                        <option value="azul">Azul Destaque</option>
                        <option value="verde">Verde Oferta</option>
                        <option value="dourado">Dourado Feirão</option>
                      </select>
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="bg-[#16a34a] hover:bg-[#15803d] text-white px-5 py-2.5 rounded-xl text-xs font-extrabold flex items-center gap-2 transition cursor-pointer shadow"
                  >
                    <Globe className="w-4 h-4" />
                    <span>Salvar Aviso Global no Portal</span>
                  </button>
                </form>
              </div>
            )}
          </section>
        </div>
      )}

      {shareModalTruckId &&
        (() => {
          const modalTruck = eligibleBaseTrucks.find((t) => t.id === shareModalTruckId);
          if (!modalTruck) return null;
          return (
            <SmartShareModal
              truck={modalTruck}
              siteSettings={siteSettings}
              initialPhotoUrl={shareModalPhotoUrl}
              onClose={() => {
                setShareModalTruckId(null);
                setShareModalPhotoUrl(undefined);
              }}
              onNotify={(msg, type = 'info') => showToast(msg, type)}
            />
          );
        })()}
    </div>
  );
};
