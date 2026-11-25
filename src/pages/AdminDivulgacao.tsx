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
  Trash2,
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
} from 'lucide-react';
import { AudienceSegment, BroadcastChannel, GlobalBannerConfig } from '../types';
import {
  WHATSAPP_TEMPLATES,
  WhatsAppTemplateId,
  filterBroadcastTrucks,
  getAudienceRecipients,
  buildWhatsAppBroadcastText,
  buildWhatsAppLink,
  buildSocialMediaPack,
  buildCatalogCsv,
  buildRecipientsCsv,
  buildEmailNewsletterHtml,
  computeCampaignSummary,
  formatBRL,
  type BroadcastRecipient,
} from '../utils/massBroadcast';
import { buildBccMailtoLink } from '../utils/broadcastEngine';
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
    siteSettings,
    campaigns,
    addCampaign,
    deleteCampaign,
    bulkUpdateTrucks,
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

  // In seller/dealer panel mode, prioritize the logged-in account's own listings when available
  const [onlyMyStock, setOnlyMyStock] = useState<boolean>(isPanelMode);
  const myOwnedTrucks = useMemo(() => {
    if (!currentUser) return [];
    return trucks.filter((t) => t.user_id === currentUser.id);
  }, [trucks, currentUser]);

  const baseTrucks = useMemo(() => {
    if (isPanelMode && onlyMyStock && myOwnedTrucks.length > 0) {
      return myOwnedTrucks;
    }
    return trucks;
  }, [isPanelMode, onlyMyStock, myOwnedTrucks, trucks]);

  // Catalog filter & multi-selection state
  const [search, setSearch] = useState('');
  const [categoria, setCategoria] = useState('todos');
  const [estado, setEstado] = useState('todos');
  const [apenasDestaque, setApenasDestaque] = useState(false);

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

  // Sync selection automatically when real Supabase catalog finishes loading
  useEffect(() => {
    if (userClearedRef.current || filteredTrucks.length === 0) return;
    const availableSet = new Set(filteredTrucks.map((t) => t.id));
    const stillValid = selectedIds.filter((id) => availableSet.has(id));
    if (stillValid.length === 0) {
      setSelectedIds(filteredTrucks.slice(0, 3).map((t) => t.id));
    }
  }, [filteredTrucks, selectedIds]);

  const selectedTrucks = useMemo(
    () => baseTrucks.filter((t) => selectedIds.includes(t.id)),
    [baseTrucks, selectedIds]
  );

  const uniqueStates = useMemo(
    () => Array.from(new Set(baseTrucks.map((t) => t.estado))).sort(),
    [baseTrucks]
  );

  // Active channel tab
  const [activeChannel, setActiveChannel] = useState<BroadcastChannel>('whatsapp');

  // Real backend provider & Supabase contacts state
  const [providers, setProviders] = useState<BroadcastProvidersStatus | null>(null);
  const [supabaseRecipients, setSupabaseRecipients] = useState<BroadcastRecipient[]>([]);
  const [loadingContacts, setLoadingContacts] = useState(false);
  const [dispatchingWa, setDispatchingWa] = useState(false);
  const [dispatchingEmail, setDispatchingEmail] = useState(false);
  const [lastWaResult, setLastWaResult] = useState<BroadcastDispatchResult | null>(null);
  const [lastEmailResult, setLastEmailResult] = useState<BroadcastDispatchResult | null>(null);

  const refreshBroadcastBackendData = useCallback(async (notify = false) => {
    setLoadingContacts(true);
    try {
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
  }, [showToast]);

  useEffect(() => {
    void refreshBroadcastBackendData(false);
  }, [refreshBroadcastBackendData]);

  // Shared audience & campaign title
  const [campaignName, setCampaignName] = useState('Feirão Semanal de Caminhões');
  const [segment, setSegment] = useState<AudienceSegment>('todos');
  const [customContactsRaw, setCustomContactsRaw] = useState('');

  const recipients = useMemo(
    () => getAudienceRecipients(users, partners, segment, customContactsRaw, supabaseRecipients),
    [users, partners, segment, customContactsRaw, supabaseRecipients]
  );

  // WhatsApp channel state
  const [waTemplate, setWaTemplate] = useState<WhatsAppTemplateId>('feirao');
  const [waHeader, setWaHeader] = useState(WHATSAPP_TEMPLATES.feirao.header);
  const [waFooter, setWaFooter] = useState(WHATSAPP_TEMPLATES.feirao.footer);
  const [waCustomBody, setWaCustomBody] = useState('');
  const [waIsCustomEdited, setWaIsCustomEdited] = useState(false);
  const [sentRecipientIds, setSentRecipientIds] = useState<string[]>([]);
  const [aiLoading, setAiLoading] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [shareModalTruckId, setShareModalTruckId] = useState<string | null>(null);
  const [shareModalPhotoUrl, setShareModalPhotoUrl] = useState<string | undefined>(undefined);

  const generatedWaText = useMemo(
    () =>
      buildWhatsAppBroadcastText(
        selectedTrucks,
        waHeader,
        waFooter,
        siteSettings.phone,
        originUrl
      ),
    [selectedTrucks, waHeader, waFooter, siteSettings.phone, originUrl]
  );

  const effectiveWaText = waIsCustomEdited ? waCustomBody : generatedWaText;

  // Recipients with WhatsApp & next in queue for 1-click assisted dispatch
  const waRecipients = useMemo(
    () => recipients.filter((r) => r.whatsapp && r.whatsapp.replace(/\D/g, '').length >= 10),
    [recipients]
  );
  const nextWaRecipient = useMemo(
    () => waRecipients.find((r) => !sentRecipientIds.includes(r.id)) || null,
    [waRecipients, sentRecipientIds]
  );
  const waSentCount = useMemo(
    () => waRecipients.filter((r) => sentRecipientIds.includes(r.id)).length,
    [waRecipients, sentRecipientIds]
  );

  // Email channel state
  const [emailSubject, setEmailSubject] = useState('Ofertas Selecionadas de Caminhões — Confira o Estoque Atualizado');
  const [emailIntro, setEmailIntro] = useState(
    'Preparamos uma seleção especial de veículos pesados verificados com negociação direta em todo o Brasil.'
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
          `${idx + 1}. ${t.titulo} (${t.ano_fabricacao}/${t.ano_modelo}) — ${formatBRL(t.preco)} — ${originUrl}/caminhoes/${t.id}`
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
    () => buildSocialMediaPack(selectedTrucks, socialPreset),
    [selectedTrucks, socialPreset]
  );

  // Portal & Global Banner state
  const [bannerForm, setBannerForm] = useState<GlobalBannerConfig>(globalBanner);
  useEffect(() => {
    setBannerForm(globalBanner);
  }, [globalBanner]);

  const summary = useMemo(() => computeCampaignSummary(campaigns), [campaigns]);
  const selectedTotalValue = useMemo(
    () => selectedTrucks.reduce((sum, t) => sum + t.preco, 0),
    [selectedTrucks]
  );

  const toggleSelectTruck = (id: string) => {
    userClearedRef.current = false;
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
    setWaIsCustomEdited(false);
  };

  const selectAllFiltered = () => {
    userClearedRef.current = false;
    const ids = filteredTrucks.map((t) => t.id);
    setSelectedIds(ids);
    setWaIsCustomEdited(false);
  };

  const selectFeaturedOnly = () => {
    userClearedRef.current = false;
    const ids = baseTrucks.filter((t) => t.destaque && !t.vendido).map((t) => t.id);
    setSelectedIds(ids);
    setWaIsCustomEdited(false);
  };

  const clearSelection = () => {
    userClearedRef.current = true;
    setSelectedIds([]);
    setWaIsCustomEdited(false);
  };

  // Pre-select ad when arriving from the separate Central Inteligente de Publicidade screen (/admin/publicidade)
  useEffect(() => {
    const rawRoute = activeRoute || (typeof window !== 'undefined' ? window.location.pathname + window.location.search : '');
    const queryStr = rawRoute.includes('?') ? rawRoute.split('?')[1] : '';
    if (!queryStr) return;
    const params = new URLSearchParams(queryStr);
    const truckId = params.get('truckId');
    const destino = params.get('destino');
    if (!truckId) return;
    const matched = trucks.find((t) => t.id === truckId);
    if (!matched) return;

    setSelectedIds([matched.id]);
    setCampaignName(`Campanha — ${matched.titulo}`);
    setWaIsCustomEdited(false);
    showToast(`Anúncio "${matched.titulo}" carregado da Central de Publicidade.`, 'success');

    const targetId =
      destino === 'paid_ads' ? 'inteligencia-trafego-pago' : 'configuracao-campanha';
    const timer = window.setTimeout(() => {
      document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 120);
    return () => window.clearTimeout(timer);
  }, [activeRoute, trucks, showToast]);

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
    const prompt = `Reescreva esta mensagem de divulgação em massa no WhatsApp para um portal de caminhões no Brasil, deixando-a mais persuasiva, clara e direta para fechamento de negócio (mantenha preços, modelos e links):\n\n${effectiveWaText}`;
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
      showToast('Selecione ao menos 1 veículo no catálogo para disparar.', 'warning');
      return;
    }
    if (waRecipients.length === 0) {
      showToast('Nenhum número de WhatsApp válido encontrado no segmento selecionado.', 'warning');
      return;
    }

    setDispatchingWa(true);
    setLastWaResult(null);
    const title = campaignName.trim() || `Disparo WhatsApp (${selectedTrucks.length} veículos)`;

    const result = await dispatchWhatsAppBroadcastApi({
      campaignName: title,
      message: effectiveWaText,
      recipients: waRecipients.map((r) => ({ whatsapp: r.whatsapp, nome: r.nome })),
    });
    setDispatchingWa(false);
    setLastWaResult(result);

    if (result.mode === 'automatic' && result.ok) {
      setSentRecipientIds(waRecipients.map((r) => r.id));
      addCampaign(
        {
          nome: title,
          canal: 'whatsapp',
          segmento: segment,
          destinatarios_count: result.sentCount || waRecipients.length,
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

    if (result.mode === 'assisted') {
      addCampaign(
        {
          nome: title,
          canal: 'whatsapp',
          segmento: segment,
          destinatarios_count: waRecipients.length,
          veiculos_count: selectedTrucks.length,
          veiculo_ids: selectedIds,
          mensagem: effectiveWaText,
          status: 'ativa',
        },
        true
      );
      showToast(
        'Campanha salva! Clique em "Enviar Próximo da Fila" abaixo para disparar contato por contato no WhatsApp.',
        'info'
      );
      return;
    }

    showToast(result.message, 'warning');
  };

  const handleLaunchEmailCampaign = async () => {
    if (selectedTrucks.length === 0) {
      showToast('Selecione ao menos 1 veículo para montar a newsletter.', 'warning');
      return;
    }
    if (emailRecipients.length === 0) {
      showToast('Nenhum e-mail válido encontrado no segmento escolhido.', 'warning');
      return;
    }

    setDispatchingEmail(true);
    setLastEmailResult(null);
    const title = campaignName.trim() || emailSubject;

    const result = await dispatchEmailBroadcastApi({
      subject: emailSubject,
      html: emailHtml,
      text: `${emailIntro}\n\n${selectedTrucks
        .map((t) => `${t.titulo} — ${formatBRL(t.preco)} — ${originUrl}/caminhoes/${t.id}`)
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
          segmento: segment,
          destinatarios_count: result.sentCount || emailRecipients.length,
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

    if (result.mode === 'assisted') {
      addCampaign(
        {
          nome: title,
          canal: 'email',
          segmento: segment,
          destinatarios_count: emailRecipients.length,
          veiculos_count: selectedTrucks.length,
          veiculo_ids: selectedIds,
          mensagem: `${emailSubject} — ${emailIntro}`,
          status: 'ativa',
        },
        true
      );
      showToast(
        'Newsletter salva! Use "Abrir no Cliente de E-mail (CCO)" ou baixe o HTML pronto.',
        'info'
      );
      return;
    }

    showToast(result.message, 'warning');
  };

  const handleRegisterSocialCampaign = () => {
    if (selectedTrucks.length === 0) {
      showToast('Selecione ao menos 1 veículo para registrar o pacote social.', 'warning');
      return;
    }
    addCampaign({
      nome: campaignName.trim() || `Pacote ${socialPreset.toUpperCase()} (${selectedTrucks.length} veículos)`,
      canal: 'redes_sociais',
      segmento: segment,
      destinatarios_count: Math.max(recipients.length, selectedTrucks.length * 120),
      veiculos_count: selectedTrucks.length,
      veiculo_ids: selectedIds,
      mensagem: socialText,
      status: 'enviada',
    });
  };

  const handleDownloadCatalogCsv = () => {
    if (selectedTrucks.length === 0) {
      showToast('Selecione ao menos 1 veículo para exportar o feed CSV.', 'warning');
      return;
    }
    const csv = '\uFEFF' + buildCatalogCsv(selectedTrucks, originUrl);
    triggerDownload(csv, `catalogo-divulgacao-${selectedTrucks.length}-veiculos.csv`, 'text/csv;charset=utf-8;');
    showToast(`Feed CSV com ${selectedTrucks.length} veículo(s) exportado!`, 'success');
  };

  const handleDownloadRecipientsCsv = () => {
    if (recipients.length === 0) {
      showToast('Nenhum destinatário disponível para exportação.', 'warning');
      return;
    }
    const csv = '\uFEFF' + buildRecipientsCsv(recipients);
    triggerDownload(csv, `audiencia-${segment}-${recipients.length}-contatos.csv`, 'text/csv;charset=utf-8;');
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
          destinatarios_count: users.length + partners.length,
          veiculos_count: selectedTrucks.length,
          veiculo_ids: selectedIds,
          mensagem: bannerForm.titulo,
          status: 'ativa',
        },
        true
      );
    }
  };

  return (
    <div className="site-container py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white dark:bg-[#0b162f] p-6 rounded-3xl border border-slate-200 dark:border-blue-500/25 shadow-sm dark:shadow-none">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 flex items-center justify-center shrink-0">
            <Icon3DMegaphone className="w-13 h-13" />
          </div>
          <div>
            <button
              type="button"
              onClick={() => navigate(isPanelMode ? '/painel' : '/admin')}
              className="text-[13px] font-bold text-[#1877f2] dark:text-[#38bdf8] hover:underline flex items-center gap-1 mb-0.5 cursor-pointer transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> {isPanelMode ? 'Voltar ao Painel' : 'Voltar ao Admin'}
            </button>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white text-crisp">
              {isPanelMode ? 'Divulgação em Massa do Meu Estoque' : 'Central de Divulgação em Massa'}
            </h1>
            <p className="text-[13px] text-slate-600 dark:text-slate-200 font-medium max-w-xl">
              {isPanelMode
                ? 'Disparo WhatsApp em fila, E-mail Marketing, Pacote Redes Sociais/CSV, Cartões Open Graph e Tráfego Pago com IA'
                : 'Disparo WhatsApp, E-mail Marketing, Pacote Redes Sociais/CSV, Destaque em Lote no Supabase e Aviso Global no Portal'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-5 shrink-0 text-right border-t md:border-t-0 md:border-l border-slate-200 dark:border-blue-500/25 pt-4 md:pt-0 md:pl-6">
          <div>
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-300 whitespace-nowrap">Campanhas</div>
            <div className="text-xl font-black text-slate-900 dark:text-white tabular-nums">{summary.totalCampaigns}</div>
          </div>
          <div>
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-300 whitespace-nowrap">Alcance Total</div>
            <div className="text-xl font-black text-emerald-700 dark:text-[#4ade80] tabular-nums">
              {summary.totalReach.toLocaleString('pt-BR')}
            </div>
          </div>
          <div>
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-300 whitespace-nowrap">Selecionados</div>
            <div className="text-xl font-black text-amber-600 dark:text-[#facc15] tabular-nums">{selectedTrucks.length}</div>
          </div>
          <div className="col-span-3 pt-2 border-t border-slate-200 dark:border-blue-500/20 flex flex-wrap justify-end gap-2">
            {!isPanelMode && (
              <button
                type="button"
                onClick={() => navigate('/admin/publicidade')}
                onPointerEnter={() => prefetch('/admin/publicidade')}
                className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-[#060f24] hover:bg-slate-200 dark:hover:bg-white/10 border border-slate-300 dark:border-blue-500/35 text-slate-800 dark:text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
              >
                <Megaphone className="w-3.5 h-3.5 text-[#1877f2] dark:text-[#38bdf8] shrink-0" />
                Central de Publicidade
              </button>
            )}
            <button
              type="button"
              data-testid="admin-open-smart-share-btn"
              onClick={() => {
                const target = selectedTrucks[0] || filteredTrucks[0] || trucks[0];
                if (!target) {
                  showToast('Nenhum anúncio disponível para gerar arte social.', 'warning');
                  return;
                }
                setShareModalPhotoUrl(undefined);
                setShareModalTruckId(target.id);
              }}
              className="px-3.5 py-2 rounded-xl bg-[#1d4ed8] hover:bg-[#1e40af] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shadow-sm"
            >
              <Share2 className="w-3.5 h-3.5 shrink-0" />
              Kit Foto + Legenda (FB · IG · WA)
            </button>
            <button
              type="button"
              onClick={() => {
                document.getElementById('inteligencia-trafego-pago')?.scrollIntoView({ behavior: 'smooth' });
              }}
              className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#1877f2] to-purple-600 hover:brightness-110 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap shadow-sm"
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              Meta Ads & YouTube IA
            </button>
            <button
              type="button"
              onClick={() => {
                const target = selectedTrucks[0] || filteredTrucks[0] || trucks[0];
                if (target?.imagens?.[0]?.image_url) {
                  try {
                    sessionStorage.setItem('cv_video_studio_photo', target.imagens[0].image_url);
                  } catch {
                    // ignore storage quota errors
                  }
                }
                navigate('/animar-video');
              }}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shadow-sm"
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              Pacote Vídeo + Legenda IA
            </button>
          </div>
        </div>
      </div>

      {/* Main 2-column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN (5 cols): Multi-select Vehicle Catalog */}
        <section
          aria-label="Seleção de veículos para divulgação"
          className="lg:col-span-5 bg-white dark:bg-[#0b162f] rounded-3xl border border-slate-200 dark:border-blue-500/25 p-5 space-y-4 shadow-sm dark:shadow-none"
        >
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div>
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white">1. Selecionar Anúncios</h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                {selectedTrucks.length} de {filteredTrucks.length} selecionados · Valor total:{' '}
                <span className="text-amber-600 dark:text-[#facc15] font-bold">{formatBRL(selectedTotalValue)}</span>
              </p>
            </div>
            {isPanelMode && myOwnedTrucks.length > 0 && (
              <button
                type="button"
                onClick={() => setOnlyMyStock((prev) => !prev)}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                  onlyMyStock
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-100 dark:bg-[#060f24] text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-blue-500/30'
                }`}
              >
                {onlyMyStock ? `Meu Estoque (${myOwnedTrucks.length})` : 'Catálogo Geral'}
              </button>
            )}
          </div>

          {/* Search & Filters */}
          <div className="space-y-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
              <input
                type="text"
                aria-label="Buscar veículo para divulgação"
                placeholder="Buscar modelo, marca ou cidade..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl pl-10 pr-4 py-2.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#1877f2] dark:focus:border-[#38bdf8]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <select
                aria-label="Filtrar por categoria"
                value={categoria}
                onChange={(e) => setCategoria(e.target.value)}
                className="bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white cursor-pointer"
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
                className="bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white cursor-pointer"
              >
                <option value="todos">Todos Estados</option>
                {uniqueStates.map((uf) => (
                  <option key={uf} value={uf}>
                    {uf}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <button
                type="button"
                onClick={selectAllFiltered}
                className="px-2.5 py-1.5 rounded-lg bg-blue-50 dark:bg-blue-600/25 hover:bg-blue-100 dark:hover:bg-blue-600/40 border border-blue-200 dark:border-transparent text-[11px] font-bold text-[#1877f2] dark:text-[#93c5fd] transition cursor-pointer whitespace-nowrap"
              >
                Todos ({filteredTrucks.length})
              </button>
              <button
                type="button"
                onClick={selectFeaturedOnly}
                className="px-2.5 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-500/20 hover:bg-amber-100 dark:hover:bg-amber-500/35 border border-amber-200 dark:border-transparent text-[11px] font-bold text-amber-700 dark:text-[#fde047] transition cursor-pointer whitespace-nowrap"
              >
                Destaques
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
                Filtrar Destaque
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
          <div className="divide-y divide-slate-200 dark:divide-blue-900/50 max-h-[540px] overflow-y-auto pr-1">
            {filteredTrucks.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-300">
                Nenhum veículo encontrado com os filtros atuais.
              </div>
            ) : (
              filteredTrucks.map((truck) => {
                const isSelected = selectedIds.includes(truck.id);
                const thumb =
                  truck.imagens?.[0]?.image_url ||
                  '/src/assets/images/truck_actros_white_1794670547112.jpg';

                return (
                  <label
                    key={truck.id}
                    className={`flex items-center gap-3 py-3 px-2.5 rounded-xl cursor-pointer transition ${
                      isSelected ? 'bg-blue-50 dark:bg-blue-600/20' : 'hover:bg-slate-50 dark:hover:bg-white/5'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => toggleSelectTruck(truck.id)}
                      className="sr-only"
                    />
                    <span className="shrink-0 text-[#1877f2] dark:text-[#38bdf8]" aria-hidden="true">
                      {isSelected ? (
                        <CheckSquare className="w-5 h-5 text-emerald-600 dark:text-[#4ade80]" />
                      ) : (
                        <Square className="w-5 h-5 text-slate-400" />
                      )}
                    </span>
                    <OptimizedImage
                      src={thumb}
                      alt={truck.titulo}
                      variant="thumb"
                      wrapperClassName="w-14 h-11 rounded-lg shrink-0 bg-slate-100 dark:bg-slate-900"
                      className="w-full h-full object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-slate-900 dark:text-white truncate">{truck.titulo}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-300 flex items-center gap-1.5 tabular-nums">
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
                            <span className="text-amber-600 dark:text-[#facc15] font-bold">Destaque</span>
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
                );
              })
            )}
          </div>
        </section>

        {/* RIGHT COLUMN (7 cols): Multi-Channel Broadcast Studio */}
        <section
          id="configuracao-campanha"
          aria-label="Configuração e disparo da campanha"
          className="scroll-mt-24 lg:col-span-7 bg-white dark:bg-[#0b162f] rounded-3xl border border-slate-200 dark:border-blue-500/25 p-5 sm:p-6 space-y-5 shadow-sm dark:shadow-none"
        >
          {/* Channel Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">2. Canal & Disparo em Massa</h2>
            <div
              role="tablist"
              aria-label="Canais de divulgação"
              className="flex flex-wrap gap-1.5 bg-slate-100 dark:bg-[#060f24] p-1 rounded-xl border border-slate-200 dark:border-blue-500/25"
            >
              {(
                [
                  { id: 'whatsapp', label: 'WhatsApp', icon: MessageCircle },
                  { id: 'email', label: 'E-mail', icon: Mail },
                  { id: 'redes_sociais', label: 'Redes & CSV', icon: Share2 },
                  ...(!isPanelMode
                    ? [{ id: 'portal' as const, label: 'Portal & Banner', icon: Globe }]
                    : []),
                ] as const
              ).map((tab) => {
                const TabIcon = tab.icon;
                const active = activeChannel === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveChannel(tab.id)}
                    className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#1877f2] text-white shadow'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white dark:hover:bg-white/5'
                    }`}
                  >
                    <TabIcon className="w-3.5 h-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Shared Campaign Name & Audience Segmentation (for WhatsApp, Email, Social) */}
          {activeChannel !== 'portal' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pb-4 border-b border-slate-200 dark:border-blue-900/60">
              <div className="space-y-1.5">
                <label htmlFor="campaign-name" className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Nome da Campanha
                </label>
                <input
                  id="campaign-name"
                  type="text"
                  value={campaignName}
                  onChange={(e) => setCampaignName(e.target.value)}
                  placeholder="Ex.: Feirão Scania & Volvo — Novembro"
                  className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#1877f2] dark:focus:border-[#38bdf8]"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="audience-segment" className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center justify-between gap-2">
                  <span>Público-Alvo ({recipients.length} contatos)</span>
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => void refreshBroadcastBackendData(true)}
                      disabled={loadingContacts}
                      className="text-[11px] font-bold text-emerald-700 dark:text-[#4ade80] hover:underline inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3 h-3 ${loadingContacts ? 'animate-spin' : ''}`} />
                      <span>Atualizar Base</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadRecipientsCsv}
                      className="text-[11px] font-bold text-[#1877f2] dark:text-[#38bdf8] hover:underline cursor-pointer"
                    >
                      Exportar CSV
                    </button>
                  </div>
                </label>
                <select
                  id="audience-segment"
                  value={segment}
                  onChange={(e) => setSegment(e.target.value as AudienceSegment)}
                  className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-slate-900 dark:text-white cursor-pointer"
                >
                  <option value="todos">
                    Toda a Base Ativa (Portal + Revendas + {supabaseRecipients.length} Supabase)
                  </option>
                  <option value="supabase">
                    Contatos Reais do Supabase ({supabaseRecipients.length})
                  </option>
                  <option value="compradores">Somente Compradores</option>
                  <option value="vendedores">Somente Vendedores</option>
                  <option value="revendas">Revendas & Concessionárias Parceiras</option>
                  <option value="personalizada">Lista Personalizada (Colar Contatos)</option>
                </select>
              </div>

              {segment === 'personalizada' && (
                <div className="sm:col-span-2 space-y-1.5">
                  <label htmlFor="custom-contacts" className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    Contatos Personalizados (um por linha: Nome; WhatsApp; E-mail)
                  </label>
                  <textarea
                    id="custom-contacts"
                    rows={3}
                    value={customContactsRaw}
                    onChange={(e) => setCustomContactsRaw(e.target.value)}
                    placeholder={'Transportadora Brasil; 11999887766; frota@transbrasil.com.br\nJoão Caminhoneiro; 41988776655'}
                    className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl p-3 text-xs text-slate-900 dark:text-white placeholder:text-slate-400"
                  />
                </div>
              )}
            </div>
          )}

          {/* TAB 1: WHATSAPP MASS BROADCAST */}
          {activeChannel === 'whatsapp' && (
            <div className="space-y-4">
              {/* Template selector */}
              <div className="space-y-1.5">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200">Modelo de Mensagem</span>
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
                  <label htmlFor="wa-header" className="text-xs font-bold text-slate-700 dark:text-slate-200">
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
                  <label htmlFor="wa-footer" className="text-xs font-bold text-slate-700 dark:text-slate-200">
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

              {/* Editable WhatsApp Message Preview */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="wa-message-preview" className="text-xs font-bold text-slate-700 dark:text-slate-200">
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
                  rows={9}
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
                  {providers?.whatsapp.configured ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-[#4ade80] shrink-0" />
                  ) : (
                    <Database className="w-4 h-4 text-[#1877f2] dark:text-[#38bdf8] shrink-0" />
                  )}
                  <span>
                    {providers?.whatsapp.configured
                      ? `Envio Automático Ativo (${providers.whatsapp.provider === 'meta-cloud' ? 'WhatsApp Cloud API' : 'Webhook HTTPS'})`
                      : 'Modo Fila 1-Clique WhatsApp + Persistência no Servidor'}
                  </span>
                </div>
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-300 tabular-nums">
                  {waRecipients.length} número(s) válido(s)
                </span>
              </div>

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
                      : providers?.whatsapp.configured
                        ? `Disparar Automaticamente (${waRecipients.length})`
                        : `Salvar Campanha & Iniciar Fila (${waRecipients.length})`}
                  </span>
                </button>

                {nextWaRecipient && (
                  <a
                    href={buildWhatsAppLink(nextWaRecipient.whatsapp, effectiveWaText)}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() =>
                      setSentRecipientIds((prev) =>
                        prev.includes(nextWaRecipient.id) ? prev : [...prev, nextWaRecipient.id]
                      )
                    }
                    className="bg-[#1877f2] hover:bg-[#0f5fc8] text-white px-4 py-2.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 transition shadow-sm"
                  >
                    <ExternalLink className="w-4 h-4" />
                    <span>
                      Enviar Próximo ({waSentCount + 1}/{waRecipients.length}):{' '}
                      {nextWaRecipient.nome.slice(0, 22)}
                    </span>
                  </a>
                )}

                <button
                  type="button"
                  onClick={() => handleCopy(effectiveWaText, 'wa', 'Mensagem WhatsApp')}
                  className="bg-slate-100 dark:bg-[#060f24] hover:bg-slate-200 dark:hover:bg-white/10 border border-slate-300 dark:border-blue-500/35 text-slate-800 dark:text-white px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                >
                  {copiedField === 'wa' ? <Check className="w-4 h-4 text-emerald-600 dark:text-[#4ade80]" /> : <Copy className="w-4 h-4" />}
                  <span>Copiar Mensagem</span>
                </button>
              </div>

              {lastWaResult && (
                <div
                  className={`rounded-xl px-3.5 py-2.5 text-xs border flex items-start gap-2 ${
                    lastWaResult.ok
                      ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-400/30 text-emerald-900 dark:text-emerald-100'
                      : 'bg-amber-50 dark:bg-amber-500/15 border-amber-200 dark:border-amber-400/30 text-amber-900 dark:text-amber-100'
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

              {/* Individual wa.me Dispatch Queue */}
              <div className="pt-4 border-t border-slate-200 dark:border-blue-900/60 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-[#1877f2] dark:text-[#38bdf8]" />
                    <span>Fila de Envio Direto WhatsApp ({waRecipients.length} destinatários)</span>
                  </h3>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-bold text-emerald-700 dark:text-[#4ade80] tabular-nums">
                      {waSentCount} de {waRecipients.length} enviados
                    </span>
                    {sentRecipientIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSentRecipientIds([])}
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
                        width: `${Math.min(100, Math.round((waSentCount / waRecipients.length) * 100))}%`,
                      }}
                    />
                  </div>
                )}

                {waRecipients.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-300 py-3">
                    Nenhum número de WhatsApp no segmento selecionado. Escolha "Contatos Reais do Supabase" ou cole contatos na lista personalizada.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-200 dark:divide-blue-900/50 max-h-56 overflow-y-auto bg-slate-50 dark:bg-[#060f24] rounded-2xl border border-slate-200 dark:border-blue-500/20 px-3">
                    {waRecipients.map((rec) => {
                      const alreadySent = sentRecipientIds.includes(rec.id);
                      const waUrl = buildWhatsAppLink(rec.whatsapp, effectiveWaText);
                      return (
                        <div key={rec.id} className="py-2.5 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-slate-900 dark:text-white truncate">{rec.nome}</div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-300 tabular-nums">
                              {rec.whatsapp} · {rec.origem}
                            </div>
                          </div>
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() =>
                              setSentRecipientIds((prev) => (prev.includes(rec.id) ? prev : [...prev, rec.id]))
                            }
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 shrink-0 transition whitespace-nowrap ${
                              alreadySent
                                ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-[#4ade80]'
                                : 'bg-[#16a34a] hover:bg-[#15803d] text-white'
                            }`}
                          >
                            {alreadySent ? <Check className="w-3.5 h-3.5" /> : <ExternalLink className="w-3.5 h-3.5" />}
                            <span>{alreadySent ? 'Enviado' : 'Enviar WhatsApp'}</span>
                          </a>
                        </div>
                      );
                    })}
                  </div>
                )}

                {!providers?.whatsapp.configured && (
                  <details className="text-[11px] text-slate-500 dark:text-slate-300 pt-1">
                    <summary className="cursor-pointer font-semibold hover:text-slate-800 dark:hover:text-white">
                      Quer envio 100% automático pelo servidor sem abrir abas?
                    </summary>
                    <p className="mt-1.5 leading-relaxed">
                      Adicione as variáveis <code className="font-mono">WHATSAPP_CLOUD_TOKEN</code> e{' '}
                      <code className="font-mono">WHATSAPP_PHONE_NUMBER_ID</code> (Meta WhatsApp Cloud API) ou{' '}
                      <code className="font-mono">WHATSAPP_WEBHOOK_URL</code> (Evolution/n8n/Z-API em HTTPS) nas configurações do servidor.
                    </p>
                  </details>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: EMAIL MARKETING */}
          {activeChannel === 'email' && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="email-subject" className="text-xs font-bold text-slate-700 dark:text-slate-200">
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
                <label htmlFor="email-intro" className="text-xs font-bold text-slate-700 dark:text-slate-200">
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

              {/* Clean Live Newsletter Visual Preview */}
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
                        <div key={t.id} className="p-3.5 flex items-center justify-between gap-3">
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
                  {providers?.email.configured ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-[#4ade80] shrink-0" />
                  ) : (
                    <Mail className="w-4 h-4 text-[#1877f2] dark:text-[#38bdf8] shrink-0" />
                  )}
                  <span>
                    {providers?.email.configured
                      ? `Envio Automático via Resend (${providers.email.fromEmail || 'ativo'})`
                      : 'Modo Assistido: Cliente de E-mail (CCO) + HTML Pronto'}
                  </span>
                </div>
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-300 tabular-nums">
                  {emailRecipients.length} e-mail(s) válido(s)
                </span>
              </div>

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
                      : providers?.email.configured
                        ? `Disparar Automaticamente (${emailRecipients.length} e-mails)`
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
                  onClick={() => handleCopy(emailHtml, 'email-html', 'Código HTML do E-mail')}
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
                  className={`rounded-xl px-3.5 py-2.5 text-xs border flex items-start gap-2 ${
                    lastEmailResult.ok
                      ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-400/30 text-emerald-900 dark:text-emerald-100'
                      : 'bg-amber-50 dark:bg-amber-500/15 border-amber-200 dark:border-amber-400/30 text-amber-900 dark:text-amber-100'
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

              {!providers?.email.configured && (
                <details className="text-[11px] text-slate-500 dark:text-slate-300">
                  <summary className="cursor-pointer font-semibold hover:text-slate-800 dark:hover:text-white">
                    Como ativar disparo automático de e-mail em lote pelo servidor?
                  </summary>
                  <p className="mt-1.5 leading-relaxed">
                    Configure <code className="font-mono">RESEND_API_KEY</code> e{' '}
                    <code className="font-mono">RESEND_FROM_EMAIL</code> nas variáveis de ambiente do servidor para disparar newsletters direto da plataforma sem abrir seu cliente de e-mail.
                  </p>
                </details>
              )}
            </div>
          )}

          {/* TAB 3: SOCIAL MEDIA & CSV FEED */}
          {activeChannel === 'redes_sociais' && (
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
                <label htmlFor="social-copy" className="text-xs font-bold text-slate-700 dark:text-slate-200">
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
                  onClick={() => handleCopy(socialText, 'social', 'Legendas para redes sociais')}
                  className="bg-[#1877f2] hover:bg-[#0f5fc8] text-white px-5 py-2.5 rounded-xl text-xs font-extrabold flex items-center gap-2 transition cursor-pointer shadow"
                >
                  {copiedField === 'social' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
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
          )}

          {/* TAB 4: PORTAL BULK BOOST & GLOBAL PROMO BANNER */}
          {activeChannel === 'portal' && (
            <div className="space-y-6">
              {/* Bulk Actions on Selected Trucks */}
              <div className="bg-slate-50 dark:bg-[#060f24] p-4 rounded-2xl border border-slate-200 dark:border-blue-500/25 space-y-3">
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">Impulsionamento em Lote no Portal</h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    Aplique destaque na página inicial ou selo verificado simultaneamente nos{' '}
                    <strong className="text-slate-900 dark:text-white tabular-nums">{selectedTrucks.length}</strong> anúncios selecionados ao lado.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    disabled={selectedIds.length === 0}
                    onClick={() => bulkUpdateTrucks(selectedIds, { destaque: true }, 'Destaque em massa na Home')}
                    className="bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 px-4 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <Star className="w-4 h-4" />
                    <span>Destacar na Home ({selectedIds.length})</span>
                  </button>
                  <button
                    type="button"
                    disabled={selectedIds.length === 0}
                    onClick={() => bulkUpdateTrucks(selectedIds, { destaque: false }, 'Remoção de destaque em lote')}
                    className="bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 disabled:opacity-40 text-slate-800 dark:text-white px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <span>Remover Destaque ({selectedIds.length})</span>
                  </button>
                  <button
                    type="button"
                    disabled={selectedIds.length === 0}
                    onClick={() => bulkUpdateTrucks(selectedIds, { verificado: true }, 'Selo verificado em lote')}
                    className="bg-[#1877f2] hover:bg-[#0f5fc8] disabled:opacity-40 text-white px-4 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>Aplicar Selo Verificado ({selectedIds.length})</span>
                  </button>
                </div>
              </div>

              {/* Global Site-Wide Promo Banner */}
              <form onSubmit={handleSaveGlobalBanner} className="space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">Faixa Global de Campanha no Topo do Site</h3>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      Exibe um aviso promocional para todos os visitantes em todas as páginas do portal.
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-900 dark:text-white">
                    <input
                      type="checkbox"
                      checked={bannerForm.ativo}
                      onChange={(e) => setBannerForm((prev) => ({ ...prev, ativo: e.target.checked }))}
                      className="w-4 h-4 accent-[#22c55e] cursor-pointer"
                    />
                    <span>{bannerForm.ativo ? 'Ativo no Portal' : 'Desativado'}</span>
                  </label>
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
                  <label htmlFor="banner-title" className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    Mensagem da Faixa Global
                  </label>
                  <input
                    id="banner-title"
                    type="text"
                    value={bannerForm.titulo}
                    onChange={(e) => setBannerForm((prev) => ({ ...prev, titulo: e.target.value }))}
                    className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white"
                    required
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1.5">
                    <label htmlFor="banner-cta" className="text-xs font-bold text-slate-700 dark:text-slate-200">
                      Texto do Botão (CTA)
                    </label>
                    <input
                      id="banner-cta"
                      type="text"
                      value={bannerForm.ctaTexto}
                      onChange={(e) => setBannerForm((prev) => ({ ...prev, ctaTexto: e.target.value }))}
                      className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="banner-route" className="text-xs font-bold text-slate-700 dark:text-slate-200">
                      Página de Destino
                    </label>
                    <select
                      id="banner-route"
                      value={bannerForm.ctaRota}
                      onChange={(e) => setBannerForm((prev) => ({ ...prev, ctaRota: e.target.value }))}
                      className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white cursor-pointer"
                    >
                      <option value="/caminhoes">Catálogo de Estoque</option>
                      <option value="/caminhoes?categoria=caminhoes">Caminhões</option>
                      <option value="/anunciar">Publicar Anúncio</option>
                      <option value="/planos">Planos & Destaques</option>
                      <option value="/parcerias/revendas">Revendas Parceiras</option>
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="banner-theme" className="text-xs font-bold text-slate-700 dark:text-slate-200">
                      Cor da Faixa
                    </label>
                    <select
                      id="banner-theme"
                      value={bannerForm.tema}
                      onChange={(e) =>
                        setBannerForm((prev) => ({ ...prev, tema: e.target.value as GlobalBannerConfig['tema'] }))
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

      {/* SECTION 2.5: Paid Ads Intelligence (Meta Ads FB/IG, YouTube Ads, Google Ads, TikTok) */}
      <PaidAdsIntelligencePanel
        selectedTrucks={selectedTrucks}
        allTrucks={trucks}
        campaignName={campaignName}
        sitePhone={siteSettings.phone}
        onNotify={(msg, type = 'info') => showToast(msg, type)}
        onOpenVideoStudio={(photoUrl) => {
          if (photoUrl) {
            try {
              sessionStorage.setItem('cv_video_studio_photo', photoUrl);
            } catch {
              // Ignore storage restrictions
            }
          }
          navigate('/animar-video');
        }}
        onRegisterCampaign={({ nome, canal, destinatarios_count, mensagem }) =>
          addCampaign({
            nome,
            canal,
            segmento: segment,
            destinatarios_count,
            veiculos_count: selectedTrucks.length,
            veiculo_ids: selectedIds,
            mensagem,
            status: 'enviada',
          })
        }
      />

      {/* SECTION 3 (SEPARATED): Extra Sharing Channels (Telegram, LinkedIn, X, SMS, QR Showcase, Portals/XML/JSON) */}
      <ExtraMassSharePanel
        selectedTrucks={selectedTrucks}
        recipients={recipients}
        segment={segment}
        campaignName={campaignName}
        sitePhone={siteSettings.phone}
        siteEmail={siteSettings.email}
        onNotify={(msg, type = 'info') => showToast(msg, type)}
        onOpenShowcaseRoute={(route) => navigate(route)}
        onRegisterCampaign={({ nome, canal, destinatarios_count, mensagem }) =>
          addCampaign({
            nome,
            canal,
            segmento: segment,
            destinatarios_count,
            veiculos_count: selectedTrucks.length,
            veiculo_ids: selectedIds,
            mensagem,
            status: 'enviada',
          })
        }
      />

      {/* Campaign History Table */}
      <section
        aria-label="Histórico de campanhas de divulgação"
        className="bg-white dark:bg-[#0b162f] rounded-3xl border border-slate-200 dark:border-blue-500/25 overflow-hidden shadow-sm dark:shadow-none"
      >
        <div className="p-5 border-b border-slate-200 dark:border-blue-900/60 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">Histórico de Campanhas ({campaigns.length})</h2>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Registro completo de disparos em massa, canais utilizados e veículos divulgados
            </p>
          </div>
          <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
            Total promovido: {summary.totalTrucksPromoted} anúncios · {summary.totalReach.toLocaleString('pt-BR')} contatos
          </span>
        </div>

        {campaigns.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500 dark:text-slate-300">
            Nenhuma campanha registrada ainda. Monte sua primeira divulgação acima.
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-blue-900/50">
            {campaigns.map((camp) => (
              <div
                key={camp.id}
                className="px-5 py-4 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-white/[0.03] transition"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-extrabold text-slate-900 dark:text-white">{camp.nome}</span>
                    <span className="text-slate-400 dark:text-slate-500" aria-hidden="true">·</span>
                    <span className="font-bold text-[#1877f2] dark:text-[#38bdf8]">{CHANNEL_LABELS[camp.canal]}</span>
                    <span className="text-slate-400 dark:text-slate-500" aria-hidden="true">·</span>
                    <span className="text-slate-600 dark:text-slate-300">{SEGMENT_LABELS[camp.segmento]}</span>
                    <span className="text-slate-400 dark:text-slate-500" aria-hidden="true">·</span>
                    <span className="font-bold text-emerald-700 dark:text-[#4ade80]">
                      {camp.status === 'ativa' ? 'Ativa' : 'Enviada'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-1">{camp.mensagem}</p>
                </div>

                <div className="flex items-center gap-4 shrink-0">
                  <div className="text-right text-xs tabular-nums">
                    <div className="font-bold text-slate-900 dark:text-white">
                      {camp.veiculos_count} veículo(s) · {camp.destinatarios_count} contatos
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {new Date(camp.created_at).toLocaleString('pt-BR')}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy(camp.mensagem, `hist-${camp.id}`, 'Texto da campanha')}
                    aria-label={`Copiar texto da campanha ${camp.nome}`}
                    className="p-2 rounded-xl bg-slate-100 dark:bg-[#060f24] hover:bg-slate-200 dark:hover:bg-white/10 border border-slate-200 dark:border-blue-500/25 text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    {copiedField === `hist-${camp.id}` ? (
                      <Check className="w-4 h-4 text-emerald-600 dark:text-[#4ade80]" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteCampaign(camp.id)}
                    aria-label={`Excluir campanha ${camp.nome}`}
                    className="p-2 rounded-xl bg-red-50 dark:bg-red-500/10 hover:bg-red-100 dark:hover:bg-red-500/20 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-500/25 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {shareModalTruckId && (() => {
        const modalTruck = trucks.find((t) => t.id === shareModalTruckId);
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
            onOpenVideoStudio={(photoUrl) => {
              try {
                sessionStorage.setItem('cv_video_studio_photo', photoUrl);
              } catch {
                // Ignore storage restrictions
              }
              setShareModalTruckId(null);
              setShareModalPhotoUrl(undefined);
              navigate('/animar-video');
            }}
          />
        );
      })()}
    </div>
  );
};
