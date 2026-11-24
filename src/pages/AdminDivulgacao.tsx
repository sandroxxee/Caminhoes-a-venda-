import React, { useMemo, useState, useEffect } from 'react';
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
} from '../utils/massBroadcast';
import { askGeminiAssistant } from '../services/geminiService';
import { Icon3DMegaphone } from '../components/Icons3D';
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
  compradores: 'Compradores',
  vendedores: 'Vendedores',
  revendas: 'Revendas Parceiras',
  personalizada: 'Lista Personalizada',
};

export const AdminDivulgacao: React.FC = () => {
  const {
    trucks,
    users,
    partners,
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

  // Catalog filter & multi-selection state
  const [search, setSearch] = useState('');
  const [categoria, setCategoria] = useState('todos');
  const [estado, setEstado] = useState('todos');
  const [apenasDestaque, setApenasDestaque] = useState(false);

  const filteredTrucks = useMemo(
    () =>
      filterBroadcastTrucks(trucks, {
        search,
        categoria,
        estado,
        apenasDestaque,
      }),
    [trucks, search, categoria, estado, apenasDestaque]
  );

  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    filterBroadcastTrucks(trucks, {}).slice(0, 3).map((t) => t.id)
  );

  const selectedTrucks = useMemo(
    () => trucks.filter((t) => selectedIds.includes(t.id)),
    [trucks, selectedIds]
  );

  const uniqueStates = useMemo(
    () => Array.from(new Set(trucks.map((t) => t.estado))).sort(),
    [trucks]
  );

  // Active channel tab
  const [activeChannel, setActiveChannel] = useState<BroadcastChannel>('whatsapp');

  // Shared audience & campaign title
  const [campaignName, setCampaignName] = useState('Feirão Semanal de Caminhões');
  const [segment, setSegment] = useState<AudienceSegment>('todos');
  const [customContactsRaw, setCustomContactsRaw] = useState('');

  const recipients = useMemo(
    () => getAudienceRecipients(users, partners, segment, customContactsRaw),
    [users, partners, segment, customContactsRaw]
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
    () => buildWhatsAppBroadcastText(selectedTrucks, waHeader, waFooter, siteSettings.phone),
    [selectedTrucks, waHeader, waFooter, siteSettings.phone]
  );

  const effectiveWaText = waIsCustomEdited ? waCustomBody : generatedWaText;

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
        siteSettings.email
      ),
    [emailSubject, emailIntro, selectedTrucks, siteSettings.phone, siteSettings.email]
  );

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
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
    setWaIsCustomEdited(false);
  };

  const selectAllFiltered = () => {
    const ids = filteredTrucks.map((t) => t.id);
    setSelectedIds(ids);
    setWaIsCustomEdited(false);
  };

  const selectFeaturedOnly = () => {
    const ids = trucks.filter((t) => t.destaque && !t.vendido).map((t) => t.id);
    setSelectedIds(ids);
    setWaIsCustomEdited(false);
  };

  const clearSelection = () => {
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

  const handleLaunchWhatsAppCampaign = () => {
    if (selectedTrucks.length === 0) {
      showToast('Selecione ao menos 1 veículo no catálogo para disparar.', 'warning');
      return;
    }
    if (recipients.length === 0) {
      showToast('Nenhum destinatário encontrado no segmento selecionado.', 'warning');
      return;
    }
    addCampaign({
      nome: campaignName.trim() || `Disparo WhatsApp (${selectedTrucks.length} veículos)`,
      canal: 'whatsapp',
      segmento: segment,
      destinatarios_count: recipients.length,
      veiculos_count: selectedTrucks.length,
      veiculo_ids: selectedIds,
      mensagem: effectiveWaText,
      status: 'enviada',
    });
  };

  const handleLaunchEmailCampaign = () => {
    if (selectedTrucks.length === 0) {
      showToast('Selecione ao menos 1 veículo para montar a newsletter.', 'warning');
      return;
    }
    const emailRecipients = recipients.filter((r) => r.email);
    if (emailRecipients.length === 0) {
      showToast('Nenhum e-mail válido encontrado no segmento escolhido.', 'warning');
      return;
    }
    addCampaign({
      nome: campaignName.trim() || emailSubject,
      canal: 'email',
      segmento: segment,
      destinatarios_count: emailRecipients.length,
      veiculos_count: selectedTrucks.length,
      veiculo_ids: selectedIds,
      mensagem: `${emailSubject} — ${emailIntro}`,
      status: 'enviada',
    });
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
    const csv = '\uFEFF' + buildCatalogCsv(selectedTrucks);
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
              onClick={() => navigate('/admin')}
              className="text-[13px] font-bold text-[#1877f2] dark:text-[#38bdf8] hover:underline flex items-center gap-1 mb-0.5 cursor-pointer transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Voltar ao Admin
            </button>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white text-crisp">
              Central de Divulgação em Massa
            </h1>
            <p className="text-[13px] text-slate-600 dark:text-slate-200 font-medium max-w-xl">
              Disparo WhatsApp, E-mail Marketing, Pacote Redes Sociais/CSV, Destaque em Lote e Aviso Global no Portal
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
            <button
              type="button"
              onClick={() => navigate('/admin/publicidade')}
              onPointerEnter={() => prefetch('/admin/publicidade')}
              className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-[#060f24] hover:bg-slate-200 dark:hover:bg-white/10 border border-slate-300 dark:border-blue-500/35 text-slate-800 dark:text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
            >
              <Megaphone className="w-3.5 h-3.5 text-[#1877f2] dark:text-[#38bdf8] shrink-0" />
              Central de Publicidade
            </button>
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
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white">1. Selecionar Anúncios</h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                {selectedTrucks.length} de {filteredTrucks.length} selecionados · Valor total:{' '}
                <span className="text-amber-600 dark:text-[#facc15] font-bold">{formatBRL(selectedTotalValue)}</span>
              </p>
            </div>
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
                    <img
                      src={thumb}
                      alt={truck.titulo}
                      referrerPolicy="no-referrer"
                      className="w-14 h-11 rounded-lg object-cover shrink-0 bg-slate-100 dark:bg-slate-900"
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
                  { id: 'portal', label: 'Portal & Banner', icon: Globe },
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
                <label htmlFor="audience-segment" className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center justify-between">
                  <span>Público-Alvo ({recipients.length} contatos)</span>
                  <button
                    type="button"
                    onClick={handleDownloadRecipientsCsv}
                    className="text-[11px] font-bold text-[#1877f2] dark:text-[#38bdf8] hover:underline cursor-pointer"
                  >
                    Exportar CSV
                  </button>
                </label>
                <select
                  id="audience-segment"
                  value={segment}
                  onChange={(e) => setSegment(e.target.value as AudienceSegment)}
                  className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-slate-900 dark:text-white cursor-pointer"
                >
                  <option value="todos">Toda a Base Ativa (Usuários + Revendas)</option>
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

              {/* Primary WhatsApp Actions */}
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={handleLaunchWhatsAppCampaign}
                  className="bg-[#16a34a] hover:bg-[#15803d] text-white px-5 py-2.5 rounded-xl text-xs font-extrabold flex items-center gap-2 transition cursor-pointer shadow"
                >
                  <Send className="w-4 h-4" />
                  <span>Disparar & Registrar Campanha ({recipients.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleCopy(effectiveWaText, 'wa', 'Mensagem WhatsApp')}
                  className="bg-slate-100 dark:bg-[#060f24] hover:bg-slate-200 dark:hover:bg-white/10 border border-slate-300 dark:border-blue-500/35 text-slate-800 dark:text-white px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                >
                  {copiedField === 'wa' ? <Check className="w-4 h-4 text-emerald-600 dark:text-[#4ade80]" /> : <Copy className="w-4 h-4" />}
                  <span>Copiar Mensagem</span>
                </button>
              </div>

              {/* Individual wa.me Dispatch Queue */}
              <div className="pt-4 border-t border-slate-200 dark:border-blue-900/60 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-[#1877f2] dark:text-[#38bdf8]" />
                    <span>Fila de Envio Direto WhatsApp ({recipients.length} destinatários)</span>
                  </h3>
                  <span className="text-[11px] text-slate-500 dark:text-slate-300 tabular-nums">
                    {sentRecipientIds.length} abertos nesta sessão
                  </span>
                </div>

                {recipients.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-300 py-3">
                    Nenhum contato no segmento selecionado. Escolha outro segmento ou cole contatos na lista personalizada.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-200 dark:divide-blue-900/50 max-h-52 overflow-y-auto bg-slate-50 dark:bg-[#060f24] rounded-2xl border border-slate-200 dark:border-blue-500/20 px-3">
                    {recipients.map((rec) => {
                      const alreadySent = sentRecipientIds.includes(rec.id);
                      const waUrl = buildWhatsAppLink(rec.whatsapp, effectiveWaText);
                      return (
                        <div key={rec.id} className="py-2.5 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-slate-900 dark:text-white truncate">{rec.nome}</div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-300 tabular-nums">
                              {rec.whatsapp || 'Sem WhatsApp'} · {rec.origem}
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

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={handleLaunchEmailCampaign}
                  className="bg-[#1877f2] hover:bg-[#0f5fc8] text-white px-5 py-2.5 rounded-xl text-xs font-extrabold flex items-center gap-2 transition cursor-pointer shadow"
                >
                  <Mail className="w-4 h-4" />
                  <span>Disparar Newsletter ({recipients.filter((r) => r.email).length} e-mails)</span>
                </button>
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
