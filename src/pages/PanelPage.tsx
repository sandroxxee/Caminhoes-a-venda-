import React, { useMemo, useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import {
  PlusCircle,
  ArrowRight,
  FileCheck2,
  FileSignature,
  FileText,
  Calculator,
  LogOut,
  Shield,
  Store,
  Globe,
  Facebook,
  Instagram,
  MessageCircle,
  Edit3,
  CheckCircle2,
  Database,
  ExternalLink,
  AlertTriangle,
  Building2,
  MapPin,
  Sparkles,
  Trash2,
  Eye,
  BookmarkCheck,
  Truck,
  Bookmark,
  Play,
  Bell,
  BellRing,
  TrendingDown,
  Check,
  X,
  LayoutDashboard,
  Clock,
  MessageSquare,
  UserCog,
} from 'lucide-react';
import {
  Icon3DCaminhoes,
  Icon3DChat,
  Icon3DFavorites,
  Icon3DVideoStudio,
  Icon3DStore,
  Icon3DSparklesAI,
  Icon3DMegaphone,
} from '../components/Icons3D';
import { SupabaseProfileImporter } from '../components/SupabaseProfileImporter';
import { SalesReceiptModal } from '../components/SalesReceiptModal';
import { SalesContractModal } from '../components/SalesContractModal';
import { FinancingSimulatorModal } from '../components/FinancingSimulatorModal';
import { FacebookAdExtractor } from '../components/FacebookAdExtractor';
import { EditTruckModal } from '../components/EditTruckModal';
import { TruckDatasheetModal } from '../components/TruckDatasheetModal';
import { OptimizedImage } from '../components/OptimizedImage';
import { SellerOnboardingForm } from '../components/SellerOnboardingForm';
import { PanelNotificationsTab } from '../components/PanelNotificationsTab';
import { PanelRecentListingsTab } from '../components/PanelRecentListingsTab';
import type { TruckItem } from '../types';
import { formatBRL } from '../utils/massBroadcast';
import { BRAZILIAN_UFS, buildWhatsappLink } from '../utils/accessControl';
import { getEffectiveNegotiationStatus } from '../utils/truckEdit';
import {
  buildListingsRouteFromSavedSearch,
  countUnreadMessagesForUser,
  summarizeSavedSearchFilters,
} from '../utils/savedSearchAndChat';
import {
  buildUserNotifications,
  countUnreadUserNotifications,
  type UserNotificationItem,
} from '../utils/userNotifications';

type PanelTabId = 'inicio' | 'ultimos' | 'notificacoes' | 'vendedor' | 'perfil';

function parsePanelTabFromRoute(route: string): PanelTabId {
  const queryStr = route.includes('?') ? route.split('?')[1] : typeof window !== 'undefined' ? window.location.search : '';
  const aba = new URLSearchParams(queryStr).get('aba')?.toLowerCase();
  if (aba === 'ultimos' || aba === 'notificacoes' || aba === 'vendedor' || aba === 'perfil') {
    return aba;
  }
  return 'inicio';
}

export const PanelPage: React.FC = () => {
  const {
    currentUser,
    users,
    userRole,
    permissions,
    activeRoute,
    logout,
    updateCurrentUserProfile,
    trucks,
    partners,
    favorites,
    savedSearches,
    removeSavedSearch,
    priceWatches,
    priceAlerts,
    unreadPriceAlertsCount,
    togglePriceWatch,
    markPriceAlertRead,
    markAllPriceAlertsRead,
    dismissPriceAlert,
    chatMessages,
    siteSettings,
    showToast,
    updateTruck,
    markReserved,
    markSold,
    deleteTruck,
    navigate,
    prefetch,
  } = useApp();

  const [activeTab, setActiveTab] = useState<PanelTabId>(() => parsePanelTabFromRoute(activeRoute));
  const [locallyReadNotificationIds, setLocallyReadNotificationIds] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    setActiveTab(parsePanelTabFromRoute(activeRoute));
  }, [activeRoute]);

  const selectPanelTab = (tab: PanelTabId) => {
    setActiveTab(tab);
    navigate(tab === 'inicio' ? '/painel' : `/painel?aba=${tab}`, { skipClickTracking: true });
  };

  const myTrucks = useMemo(
    () => trucks.filter((t) => currentUser && t.user_id === currentUser.id),
    [trucks, currentUser]
  );
  const availableToolTrucks = useMemo(
    () => (myTrucks.length > 0 ? myTrucks : trucks),
    [myTrucks, trucks]
  );

  const [selectedToolTruckId, setSelectedToolTruckId] = useState<string>(
    () => availableToolTrucks[0]?.id || ''
  );
  const [showReceiptModal, setShowReceiptModal] = useState(false);
  const [showContractModal, setShowContractModal] = useState(false);
  const [showFinancingModal, setShowFinancingModal] = useState(false);
  const [showFacebookExtractorModal, setShowFacebookExtractorModal] = useState(false);
  const [editingTruck, setEditingTruck] = useState<TruckItem | null>(null);
  const [datasheetTruck, setDatasheetTruck] = useState<TruckItem | null>(null);
  const [listingStatusFilter, setListingStatusFilter] = useState<string>('todos');

  const filteredMyTrucks = useMemo(() => {
    return myTrucks.filter((t) => {
      const negStatus = getEffectiveNegotiationStatus(t);
      if (listingStatusFilter === 'ativos') return t.status_publicacao === 'aprovado' && !t.vendido;
      if (listingStatusFilter === 'reservados') return negStatus === 'reservado';
      if (listingStatusFilter === 'pendentes') return t.status_publicacao === 'pendente';
      if (listingStatusFilter === 'vendidos') return t.vendido;
      return true;
    });
  }, [myTrucks, listingStatusFilter]);

  const scrollToQuickListings = () => {
    const el = document.getElementById('meus-anuncios-rapidos');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  // Profile & Social Links Editor state
  const [editingProfile, setEditingProfile] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [formNome, setFormNome] = useState(currentUser?.nome || '');
  const [formTelefone, setFormTelefone] = useState(currentUser?.telefone || '');
  const [formWhatsapp, setFormWhatsapp] = useState(currentUser?.whatsapp || currentUser?.telefone || '');
  const [formFacebook, setFormFacebook] = useState(currentUser?.facebook_url || '');
  const [formInstagram, setFormInstagram] = useState(currentUser?.instagram_url || '');
  const [formEmpresaNome, setFormEmpresaNome] = useState(currentUser?.empresa_nome || '');
  const [formEmpresaUrl, setFormEmpresaUrl] = useState(currentUser?.empresa_url || '');
  const [formCidade, setFormCidade] = useState(currentUser?.cidade || '');
  const [formEstado, setFormEstado] = useState(currentUser?.estado || 'SP');
  const [formRole, setFormRole] = useState<'comprador' | 'vendedor' | 'revenda'>(
    userRole === 'admin' ? 'revenda' : userRole
  );

  useEffect(() => {
    setFormNome(currentUser?.nome || '');
    setFormTelefone(currentUser?.telefone || '');
    setFormWhatsapp(currentUser?.whatsapp || currentUser?.telefone || '');
    setFormFacebook(currentUser?.facebook_url || '');
    setFormInstagram(currentUser?.instagram_url || '');
    setFormEmpresaNome(currentUser?.empresa_nome || '');
    setFormEmpresaUrl(currentUser?.empresa_url || '');
    setFormCidade(currentUser?.cidade || '');
    setFormEstado(currentUser?.estado || 'SP');
    if (userRole !== 'admin') {
      setFormRole(userRole);
    }
    setProfileError(null);
  }, [currentUser, userRole]);

  const activeToolTruck = useMemo(
    () =>
      availableToolTrucks.find((t) => t.id === selectedToolTruckId) ||
      availableToolTrucks[0] ||
      null,
    [availableToolTrucks, selectedToolTruckId]
  );

  const myFavorites = trucks.filter((t) => favorites.includes(t.id));
  const myMessages = chatMessages.filter(
    (m) => currentUser && (m.sender_id === currentUser.id || m.receiver_id === currentUser.id)
  );
  const unreadMessagesCount = useMemo(
    () => countUnreadMessagesForUser(chatMessages, currentUser?.id),
    [chatMessages, currentUser?.id]
  );

  const userNotifications = useMemo(
    () =>
      buildUserNotifications({
        currentUser,
        chatMessages,
        priceAlerts,
        trucks,
        users,
        locallyReadIds: locallyReadNotificationIds,
      }),
    [currentUser, chatMessages, priceAlerts, trucks, users, locallyReadNotificationIds]
  );

  const unreadNotificationsCount = useMemo(
    () => countUnreadUserNotifications(userNotifications),
    [userNotifications]
  );

  const handleMarkNotificationRead = (item: UserNotificationItem) => {
    if (item.priceAlertId) {
      markPriceAlertRead(item.priceAlertId);
    }
    setLocallyReadNotificationIds((prev) => {
      const next = new Set(prev);
      next.add(item.id);
      return next;
    });
  };

  const handleMarkAllNotificationsRead = () => {
    markAllPriceAlertsRead();
    setLocallyReadNotificationIds(new Set(userNotifications.map((item) => item.id)));
  };

  const scrollToSavedSearches = () => {
    const el = document.getElementById('buscas-salvas');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const scrollToPriceAlerts = () => {
    if (activeTab !== 'inicio' && activeTab !== 'notificacoes') {
      selectPanelTab('notificacoes');
      return;
    }
    const el = document.getElementById('alertas-preco');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const totalViews = myTrucks.reduce((acc, t) => acc + t.views, 0);
  const totalWhatsapp = myTrucks.reduce((acc, t) => acc + t.cliques_whatsapp, 0);

  const whatsappDirectLink = buildWhatsappLink(currentUser?.whatsapp || currentUser?.telefone);
  const linkedSocialCount = [
    whatsappDirectLink,
    currentUser?.facebook_url,
    currentUser?.instagram_url,
    currentUser?.empresa_url,
  ].filter(Boolean).length;

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError(null);
    setSavingProfile(true);

    const res = await updateCurrentUserProfile({
      nome: formNome,
      telefone: formTelefone,
      whatsapp: formWhatsapp,
      facebook_url: formFacebook,
      instagram_url: formInstagram,
      empresa_nome: formEmpresaNome,
      empresa_url: formEmpresaUrl,
      cidade: formCidade,
      estado: formEstado,
      ...(userRole !== 'admin' ? { role: formRole } : {}),
    });

    setSavingProfile(false);
    if (!res.ok) {
      setProfileError(res.error || 'Não foi possível salvar as alterações.');
      return;
    }
    setEditingProfile(false);
  };

  return (
    <div className="site-container py-8 space-y-8">
      {/* Role-Aware Welcome Banner */}
      <div
        data-testid="panel-welcome-banner"
        className="bg-white dark:bg-gradient-to-r dark:from-[#0a1633] dark:via-[#0f2454] dark:to-[#0a1633] text-slate-900 dark:text-white p-6 sm:p-8 rounded-3xl shadow-sm dark:shadow-xl border border-slate-200 dark:border-blue-500/35 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-6"
      >
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span
              data-testid="panel-role-badge"
              className={`inline-flex items-center gap-1.5 text-xs font-extrabold px-2.5 py-0.5 rounded-md border ${permissions.badgeClass}`}
            >
              {permissions.panelTitle}
            </span>
            {currentUser?.supabase_synced && (
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 dark:text-[#4ade80] bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 px-2 py-0.5 rounded-md">
                <Database className="w-3 h-3" /> Sincronizado Supabase
              </span>
            )}
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white text-crisp">
            Olá, {currentUser?.nome || 'Usuário'}!
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-100 font-medium max-w-2xl">
            {permissions.panelSubtitle}
          </p>
          {(unreadPriceAlertsCount > 0 || priceWatches.length > 0) && (
            <button
              type="button"
              data-testid="panel-price-alerts-jump-btn"
              onClick={scrollToPriceAlerts}
              className={`mt-1 inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-extrabold border cursor-pointer transition ${
                unreadPriceAlertsCount > 0
                  ? 'bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-500/20 dark:hover:bg-emerald-500/30 border-emerald-400 text-emerald-800 dark:text-emerald-200'
                  : 'bg-amber-50 hover:bg-amber-100 dark:bg-amber-500/15 dark:hover:bg-amber-500/25 border-amber-300 dark:border-amber-400/40 text-amber-800 dark:text-[#fde047]'
              }`}
            >
              {unreadPriceAlertsCount > 0 ? (
                <TrendingDown className="w-3.5 h-3.5" />
              ) : (
                <BellRing className="w-3.5 h-3.5" />
              )}
              <span>
                {unreadPriceAlertsCount > 0
                  ? `${unreadPriceAlertsCount} alerta(s) de redução de preço`
                  : `${priceWatches.length} caminhão(ões) com preço monitorado`}
              </span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {permissions.canPublishListings && (
            <>
              <button
                type="button"
                data-testid="panel-btn-extrair-facebook"
                onClick={() => setShowFacebookExtractorModal(true)}
                className="px-4 py-3 rounded-2xl bg-[#1877f2] hover:bg-[#0f5fc8] text-white text-xs sm:text-sm font-extrabold shadow-lg flex items-center gap-2 cursor-pointer whitespace-nowrap transition-colors"
              >
                <Facebook className="w-4 h-4" /> <span className="text-crisp">Extrair do Facebook</span>
              </button>

              <button
                type="button"
                data-testid="panel-btn-novo-anuncio"
                onClick={() => navigate('/anunciar')}
                onPointerEnter={() => prefetch('/anunciar')}
                className="btn-modern-cta btn-modern-cta-green bg-gradient-to-b from-[#25d366] to-[#15803d] text-white px-5 py-3 rounded-2xl text-xs sm:text-sm font-extrabold shadow-lg flex items-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <PlusCircle className="w-4 h-4" /> <span className="text-crisp">Novo Anúncio</span>
              </button>
            </>
          )}

          {!permissions.canPublishListings && (
            <button
              type="button"
              data-testid="panel-btn-quero-anunciar"
              onClick={() => selectPanelTab('vendedor')}
              className="btn-modern-cta btn-modern-cta-green bg-gradient-to-b from-[#25d366] to-[#15803d] text-white px-5 py-3 rounded-2xl text-xs sm:text-sm font-extrabold shadow-lg flex items-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <PlusCircle className="w-4 h-4" /> <span className="text-crisp">Quero Anunciar / Abrir Loja</span>
            </button>
          )}

          {permissions.canAccessAdmin && (
            <button
              type="button"
              data-testid="panel-btn-admin-console"
              onClick={() => navigate('/admin')}
              onPointerEnter={() => prefetch('/admin')}
              className="px-4 py-3 rounded-2xl bg-amber-50 dark:bg-amber-400/15 hover:bg-amber-100 dark:hover:bg-amber-400/25 border border-amber-300 dark:border-amber-400/45 text-amber-800 dark:text-[#fde047] text-xs sm:text-sm font-extrabold flex items-center gap-2 cursor-pointer whitespace-nowrap transition-colors"
            >
              <Shield className="w-4 h-4" /> Console Admin
            </button>
          )}

          <button
            type="button"
            data-testid="panel-btn-logout"
            onClick={logout}
            className="px-4 py-3 rounded-2xl bg-red-50 dark:bg-red-950/60 hover:bg-red-100 dark:hover:bg-red-900/70 border border-red-200 dark:border-red-500/35 text-red-700 dark:text-red-200 text-xs sm:text-sm font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <LogOut className="w-4 h-4" /> Sair
          </button>
        </div>
      </div>

      {/* Unified User Panel Navigation Tabs */}
      <nav
        aria-label="Abas do painel do usuário"
        data-testid="panel-tabs-bar"
        className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none"
      >
        <button
          type="button"
          data-testid="panel-tab-inicio"
          onClick={() => selectPanelTab('inicio')}
          className={`px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-extrabold border inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition ${
            activeTab === 'inicio'
              ? 'bg-[#1877f2] text-white border-[#1877f2] shadow-md'
              : 'bg-white dark:bg-[#0b162f] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-blue-500/25 hover:border-blue-400/60'
          }`}
        >
          <LayoutDashboard className="w-4 h-4" />
          <span>Visão Geral</span>
        </button>

        <button
          type="button"
          data-testid="panel-tab-ultimos"
          onClick={() => selectPanelTab('ultimos')}
          className={`px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-extrabold border inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition ${
            activeTab === 'ultimos'
              ? 'bg-[#1877f2] text-white border-[#1877f2] shadow-md'
              : 'bg-white dark:bg-[#0b162f] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-blue-500/25 hover:border-blue-400/60'
          }`}
        >
          <Clock className="w-4 h-4" />
          <span>Últimos Anúncios</span>
        </button>

        <button
          type="button"
          data-testid="panel-tab-notificacoes"
          onClick={() => selectPanelTab('notificacoes')}
          className={`px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-extrabold border inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition ${
            activeTab === 'notificacoes'
              ? 'bg-[#1877f2] text-white border-[#1877f2] shadow-md'
              : 'bg-white dark:bg-[#0b162f] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-blue-500/25 hover:border-blue-400/60'
          }`}
        >
          <BellRing className="w-4 h-4" />
          <span>Notificações</span>
          {unreadNotificationsCount > 0 && (
            <span
              data-testid="panel-tab-notificacoes-badge"
              className={`px-1.5 py-0.5 rounded-full text-[10px] font-black tabular-nums ${
                activeTab === 'notificacoes'
                  ? 'bg-white text-[#1877f2]'
                  : 'bg-[#1877f2] text-white'
              }`}
            >
              {unreadNotificationsCount}
            </span>
          )}
        </button>

        <button
          type="button"
          data-testid="panel-tab-mensagens"
          onClick={() => navigate('/painel/mensagens')}
          onPointerEnter={() => prefetch('/painel/mensagens')}
          className="px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-extrabold border inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition bg-white dark:bg-[#0b162f] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-blue-500/25 hover:border-blue-400/60"
        >
          <MessageSquare className="w-4 h-4 text-[#1877f2] dark:text-[#38bdf8]" />
          <span>Mensagens</span>
          {unreadMessagesCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-amber-500 text-slate-950 text-[10px] font-black tabular-nums">
              {unreadMessagesCount}
            </span>
          )}
        </button>

        {userRole !== 'admin' && (
          <button
            type="button"
            data-testid="panel-tab-vendedor"
            onClick={() => selectPanelTab('vendedor')}
            className={`px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-extrabold border inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition ${
              activeTab === 'vendedor'
                ? 'bg-emerald-600 text-white border-emerald-600 shadow-md'
                : 'bg-emerald-50/70 dark:bg-emerald-950/35 text-emerald-800 dark:text-[#4ade80] border-emerald-200 dark:border-emerald-500/35 hover:border-emerald-400'
            }`}
          >
            <Store className="w-4 h-4" />
            <span>{userRole === 'comprador' ? 'Vendedor / Loja' : 'Dados de Loja & Revenda'}</span>
          </button>
        )}

        <button
          type="button"
          data-testid="panel-tab-perfil"
          onClick={() => selectPanelTab('perfil')}
          className={`px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-extrabold border inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition ${
            activeTab === 'perfil'
              ? 'bg-[#1877f2] text-white border-[#1877f2] shadow-md'
              : 'bg-white dark:bg-[#0b162f] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-blue-500/25 hover:border-blue-400/60'
          }`}
        >
          <UserCog className="w-4 h-4" />
          <span>Perfil &amp; Redes</span>
        </button>
      </nav>

      {/* Dedicated Tab Views */}
      {activeTab === 'ultimos' && (
        <PanelRecentListingsTab
          trucks={trucks}
          onExploreAll={() => navigate('/caminhoes?sort=recente')}
        />
      )}

      {activeTab === 'notificacoes' && (
        <PanelNotificationsTab
          notifications={userNotifications}
          unreadCount={unreadNotificationsCount}
          onMarkOneRead={handleMarkNotificationRead}
          onMarkAllRead={handleMarkAllNotificationsRead}
          onOpenRoute={(route) => navigate(route)}
        />
      )}

      {activeTab === 'vendedor' && userRole !== 'admin' && (
        <SellerOnboardingForm
          defaultRole={userRole === 'revenda' ? 'revenda' : 'vendedor'}
          title={
            userRole === 'comprador'
              ? 'Formulário para Vendedor ou Loja / Revenda'
              : 'Atualizar Dados Comerciais de Vendedor / Loja'
          }
          subtitle={
            userRole === 'comprador'
              ? 'Seu cadastro normal foi simplificado. Preencha seu WhatsApp, cidade e dados da loja (se revenda) para liberar publicação de anúncios.'
              : 'Mantenha telefone, WhatsApp, localização e nome da loja atualizados nos seus anúncios e vitrine.'
          }
          submitLabel={
            userRole === 'comprador'
              ? 'Ativar Conta e Ir para Anunciar'
              : 'Salvar Dados Comerciais'
          }
          onSuccess={() => {
            if (userRole === 'comprador') {
              navigate('/anunciar');
            } else {
              selectPanelTab('inicio');
            }
          }}
          onCancel={() => selectPanelTab('inicio')}
        />
      )}

      {/* Role-Specific Stats Grid (Visão Geral) */}
      {activeTab === 'inicio' && (permissions.canManageOwnListings ? (
        <div data-testid="panel-stats-seller" className="grid grid-cols-2 md:grid-cols-4 gap-5">
          <button
            type="button"
            onClick={() =>
              permissions.canManageAdsPanel ? navigate('/painel/anuncios') : scrollToQuickListings()
            }
            onPointerEnter={() => {
              if (permissions.canManageAdsPanel) prefetch('/painel/anuncios');
            }}
            className="btn-modern-cat text-left bg-white dark:bg-[#0b162f] p-6 rounded-3xl border border-slate-200 dark:border-blue-500/25 shadow-sm cursor-pointer space-y-2 group"
          >
            <span className="text-[13px] text-slate-600 dark:text-slate-200 font-bold block">Total de Anúncios</span>
            <div className="text-3xl font-black text-slate-900 dark:text-white tabular-nums">{myTrucks.length}</div>
            <div className="text-xs text-[#1877f2] dark:text-[#38bdf8] font-bold flex items-center gap-1">
              Ver meus anúncios <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
            </div>
          </button>

          <div className="bg-white dark:bg-[#0b162f] p-6 rounded-3xl border border-slate-200 dark:border-blue-500/25 shadow-sm space-y-2">
            <span className="text-[13px] text-slate-600 dark:text-slate-200 font-bold block">Visualizações Totais</span>
            <div className="text-3xl font-black text-emerald-700 dark:text-[#4ade80] tabular-nums">{totalViews}</div>
            <div className="text-xs text-slate-600 dark:text-slate-200 font-medium">Cliques no detalhe</div>
          </div>

          <div className="bg-white dark:bg-[#0b162f] p-6 rounded-3xl border border-slate-200 dark:border-blue-500/25 shadow-sm space-y-2">
            <span className="text-[13px] text-slate-600 dark:text-slate-200 font-bold block">Cliques no WhatsApp</span>
            <div className="text-3xl font-black text-[#16a34a] dark:text-[#25d366] tabular-nums">{totalWhatsapp}</div>
            <div className="text-xs text-slate-600 dark:text-slate-200 font-medium">Contatos diretos</div>
          </div>

          <button
            type="button"
            onClick={() => navigate('/painel/mensagens')}
            onPointerEnter={() => prefetch('/painel/mensagens')}
            className="btn-modern-cat text-left bg-white dark:bg-[#0b162f] p-6 rounded-3xl border border-slate-200 dark:border-blue-500/25 shadow-sm cursor-pointer space-y-2 group relative"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] text-slate-600 dark:text-slate-200 font-bold block">Mensagens no Chat</span>
              {unreadMessagesCount > 0 && (
                <span
                  data-testid="panel-unread-badge-seller"
                  className="px-2 py-0.5 rounded-full bg-amber-500 text-slate-950 text-[10px] font-black"
                >
                  {unreadMessagesCount} não lida(s)
                </span>
              )}
            </div>
            <div className="text-3xl font-black text-amber-600 dark:text-[#facc15] tabular-nums">{myMessages.length}</div>
            <div className="text-xs text-amber-700 dark:text-[#fde047] font-bold flex items-center gap-1">
              Abrir chat <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
            </div>
          </button>
        </div>
      ) : (
        /* Comprador Stats Grid */
        <div data-testid="panel-stats-buyer" className="grid grid-cols-2 md:grid-cols-4 gap-5">
          <button
            type="button"
            onClick={() => navigate('/painel/favoritos')}
            className="btn-modern-cat text-left bg-white dark:bg-[#0b162f] p-6 rounded-3xl border border-slate-200 dark:border-blue-500/25 shadow-sm cursor-pointer space-y-2 group"
          >
            <span className="text-[13px] text-slate-600 dark:text-slate-200 font-bold block">Veículos Favoritos</span>
            <div className="text-3xl font-black text-slate-900 dark:text-white tabular-nums">{myFavorites.length}</div>
            <div className="text-xs text-[#1877f2] dark:text-[#38bdf8] font-bold flex items-center gap-1">
              Abrir favoritos <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => navigate('/painel/mensagens')}
            className="btn-modern-cat text-left bg-white dark:bg-[#0b162f] p-6 rounded-3xl border border-slate-200 dark:border-blue-500/25 shadow-sm cursor-pointer space-y-2 group"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] text-slate-600 dark:text-slate-200 font-bold block">Conversas no Chat</span>
              {unreadMessagesCount > 0 && (
                <span
                  data-testid="panel-unread-badge-buyer"
                  className="px-2 py-0.5 rounded-full bg-amber-500 text-slate-950 text-[10px] font-black"
                >
                  {unreadMessagesCount} nova(s)
                </span>
              )}
            </div>
            <div className="text-3xl font-black text-amber-600 dark:text-[#facc15] tabular-nums">{myMessages.length}</div>
            <div className="text-xs text-amber-700 dark:text-[#fde047] font-bold flex items-center gap-1">
              Ver mensagens <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
            </div>
          </button>

          <button
            type="button"
            onClick={scrollToSavedSearches}
            className="btn-modern-cat text-left bg-white dark:bg-[#0b162f] p-6 rounded-3xl border border-slate-200 dark:border-blue-500/25 shadow-sm cursor-pointer space-y-2 group"
          >
            <span className="text-[13px] text-slate-600 dark:text-slate-200 font-bold block">Buscas Salvas</span>
            <div className="text-3xl font-black text-[#1877f2] dark:text-[#38bdf8] tabular-nums">{savedSearches.length}</div>
            <div className="text-xs text-[#1877f2] dark:text-[#38bdf8] font-bold flex items-center gap-1">
              Gerenciar buscas <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => setEditingProfile(true)}
            className="btn-modern-cat text-left bg-white dark:bg-[#0b162f] p-6 rounded-3xl border border-emerald-200 dark:border-emerald-500/25 shadow-sm cursor-pointer space-y-2 group"
          >
            <span className="text-[13px] text-slate-600 dark:text-slate-200 font-bold block">Canais Vinculados</span>
            <div className="text-3xl font-black text-emerald-700 dark:text-[#4ade80] tabular-nums">{linkedSocialCount}</div>
            <div className="text-xs text-emerald-700 dark:text-[#4ade80] font-bold flex items-center gap-1">
              Configurar redes <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
            </div>
          </button>
        </div>
      ))}

      {/* Role-Aware Quick Navigation Grid */}
      {activeTab === 'inicio' && (
      <div
        data-testid="panel-quick-menu"
        className={`grid grid-cols-1 md:grid-cols-2 ${
          permissions.canManageOwnListings ? 'lg:grid-cols-3' : 'lg:grid-cols-4'
        } gap-5`}
      >
        {(userRole === 'admin' || (permissions.canUseMarketingTools && myTrucks.length > 0)) && (
          <>

            <button
              type="button"
              data-testid="panel-card-laboratorio-ia"
              onClick={() => navigate('/painel/estudio-ia')}
              onPointerEnter={() => prefetch('/painel/estudio-ia')}
              className="btn-modern-cat text-left bg-white dark:bg-[#0b162f] p-5 rounded-3xl border border-amber-300/80 dark:border-amber-400/35 shadow-sm flex items-center justify-between gap-3 group cursor-pointer"
            >
              <div className="flex items-center gap-3.5 relative z-10 min-w-0">
                <div className="w-14 h-14 rounded-2xl bg-slate-950 dark:bg-white/10 text-amber-400 flex items-center justify-center shrink-0">
                  <Sparkles className="w-6 h-6" />
                </div>
                <div className="space-y-0.5 min-w-0">
                  <h3 className="text-[15px] font-extrabold text-slate-900 dark:text-white text-crisp group-hover:text-amber-700 dark:group-hover:text-[#fde047] transition-colors truncate">
                    Laboratório Visual IA
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-200 font-medium">
                    Analisa a foto real, cria 3 versões únicas e edita por chat estilo Gemini
                  </p>
                </div>
              </div>
              <ArrowRight className="w-5 h-5 text-amber-600 dark:text-[#fde047] group-hover:translate-x-1 transition-transform shrink-0 relative z-10" />
            </button>
          </>
        )}

        {permissions.canPublishListings && (
          <button
            type="button"
            data-testid="panel-card-divulgacao-massa"
            onClick={() => navigate('/painel/divulgacao')}
            onPointerEnter={() => prefetch('/painel/divulgacao')}
            className="btn-modern-cat text-left bg-white dark:bg-[#0b162f] p-5 rounded-3xl border border-emerald-200 dark:border-emerald-500/35 shadow-sm flex items-center justify-between gap-3 group cursor-pointer"
          >
            <div className="flex items-center gap-3.5 relative z-10 min-w-0">
              <div className="icon-3d-stage w-14 h-14 shrink-0">
                <Icon3DMegaphone className="w-11 h-11 group-hover:scale-115 group-hover:-translate-y-0.5 transition-transform duration-200" />
              </div>
              <div className="space-y-0.5 min-w-0">
                <h3 className="text-[15px] font-extrabold text-slate-900 dark:text-white text-crisp group-hover:text-emerald-700 dark:group-hover:text-[#4ade80] transition-colors truncate">
                  Central de Divulgação
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-200 font-medium">
                  Seletor multicanal, WhatsApp, E-mail, Redes, CSV e Tráfego Pago IA
                </p>
              </div>
            </div>
            <ArrowRight className="w-5 h-5 text-emerald-600 dark:text-[#4ade80] group-hover:translate-x-1 transition-transform shrink-0 relative z-10" />
          </button>
        )}

        {permissions.canManageOwnListings && (
          <button
            type="button"
            data-testid="panel-card-meus-anuncios"
            onClick={() =>
              permissions.canManageAdsPanel ? navigate('/painel/anuncios') : scrollToQuickListings()
            }
            onPointerEnter={() => {
              if (permissions.canManageAdsPanel) prefetch('/painel/anuncios');
            }}
            className="btn-modern-cat text-left bg-white dark:bg-[#0b162f] p-5 rounded-3xl border border-slate-200 dark:border-blue-500/25 shadow-sm flex items-center justify-between gap-3 group cursor-pointer"
          >
            <div className="flex items-center gap-3.5 relative z-10 min-w-0">
              <div className="icon-3d-stage w-14 h-14 shrink-0">
                <Icon3DCaminhoes className="w-12 h-10 group-hover:scale-115 group-hover:-translate-y-0.5 transition-transform duration-200" />
              </div>
              <div className="space-y-0.5 min-w-0">
                <div className="flex items-center gap-1.5">
                  <h3 className="text-[15px] font-extrabold text-slate-900 dark:text-white text-crisp group-hover:text-[#1d4ed8] dark:group-hover:text-[#fde047] transition-colors truncate">
                    Meus Anúncios
                  </h3>
                  {permissions.canManageAdsPanel && (
                    <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-violet-50 dark:bg-violet-500/20 border border-violet-200 dark:border-violet-400/35 text-violet-700 dark:text-violet-200 whitespace-nowrap">
                      Revenda
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-200 font-medium">Editar, reservar, marcar vendido</p>
              </div>
            </div>
            <ArrowRight className="w-5 h-5 text-slate-500 dark:text-slate-200 group-hover:text-[#1d4ed8] dark:group-hover:text-[#fde047] group-hover:translate-x-1 transition-transform shrink-0 relative z-10" />
          </button>
        )}


        {!permissions.canManageOwnListings && (
          <button
            type="button"
            data-testid="panel-card-explorar-estoque"
            onClick={() => navigate('/caminhoes')}
            onPointerEnter={() => prefetch('/caminhoes')}
            className="btn-modern-cat text-left bg-white dark:bg-[#0b162f] p-5 rounded-3xl border border-slate-200 dark:border-blue-500/25 shadow-sm flex items-center justify-between gap-3 group cursor-pointer"
          >
            <div className="flex items-center gap-3.5 relative z-10 min-w-0">
              <div className="icon-3d-stage w-14 h-14 shrink-0">
                <Icon3DCaminhoes className="w-12 h-10 group-hover:scale-115 group-hover:-translate-y-0.5 transition-transform duration-200" />
              </div>
              <div className="space-y-0.5 min-w-0">
                <h3 className="text-[15px] font-extrabold text-slate-900 dark:text-white text-crisp group-hover:text-[#1d4ed8] dark:group-hover:text-[#fde047] transition-colors truncate">
                  Explorar Estoque
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-200 font-medium">Filtrar caminhões por preço e FIPE</p>
              </div>
            </div>
            <ArrowRight className="w-5 h-5 text-slate-500 dark:text-slate-200 group-hover:text-[#1d4ed8] dark:group-hover:text-[#fde047] group-hover:translate-x-1 transition-transform shrink-0 relative z-10" />
          </button>
        )}

        <button
          type="button"
          data-testid="panel-card-mensagens"
          onClick={() => navigate('/painel/mensagens')}
          onPointerEnter={() => prefetch('/painel/mensagens')}
          className="btn-modern-cat text-left bg-white dark:bg-[#0b162f] p-5 rounded-3xl border border-slate-200 dark:border-blue-500/25 shadow-sm flex items-center justify-between gap-3 group cursor-pointer relative"
        >
          <div className="flex items-center gap-3.5 relative z-10 min-w-0">
            <div className="icon-3d-stage w-14 h-14 shrink-0 relative">
              <Icon3DChat className="w-11 h-11 group-hover:scale-115 group-hover:-translate-y-0.5 transition-transform duration-200" />
            </div>
            <div className="space-y-0.5 min-w-0">
              <div className="flex items-center gap-1.5">
                <h3 className="text-[15px] font-extrabold text-slate-900 dark:text-white text-crisp group-hover:text-[#1d4ed8] dark:group-hover:text-[#fde047] transition-colors truncate">
                  Mensagens &amp; Chat
                </h3>
                {unreadMessagesCount > 0 && (
                  <span
                    data-testid="panel-card-unread-count"
                    className="px-1.5 py-0.5 rounded-full bg-amber-500 text-slate-950 text-[10px] font-black shrink-0"
                  >
                    {unreadMessagesCount}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-200 font-medium">
                {unreadMessagesCount > 0
                  ? `${unreadMessagesCount} mensagem(ns) não lida(s)`
                  : 'Negociações em andamento'}
              </p>
            </div>
          </div>
          <ArrowRight className="w-5 h-5 text-slate-500 dark:text-slate-200 group-hover:text-[#1d4ed8] dark:group-hover:text-[#fde047] group-hover:translate-x-1 transition-transform shrink-0 relative z-10" />
        </button>

        <button
          type="button"
          onClick={() => navigate('/painel/favoritos')}
          onPointerEnter={() => prefetch('/painel/favoritos')}
          className="btn-modern-cat text-left bg-white dark:bg-[#0b162f] p-5 rounded-3xl border border-slate-200 dark:border-blue-500/25 shadow-sm flex items-center justify-between gap-3 group cursor-pointer"
        >
          <div className="flex items-center gap-3.5 relative z-10 min-w-0">
            <div className="icon-3d-stage w-14 h-14 shrink-0">
              <Icon3DFavorites
                active
                className="w-11 h-11 group-hover:scale-115 group-hover:-translate-y-0.5 transition-transform duration-200"
              />
            </div>
            <div className="space-y-0.5 min-w-0">
              <h3 className="text-[15px] font-extrabold text-slate-900 dark:text-white text-crisp group-hover:text-[#1d4ed8] dark:group-hover:text-[#fde047] transition-colors truncate">
                Favoritos
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-200 font-medium">{myFavorites.length} veículos salvos</p>
            </div>
          </div>
          <ArrowRight className="w-5 h-5 text-slate-500 dark:text-slate-200 group-hover:text-[#1d4ed8] dark:group-hover:text-[#fde047] group-hover:translate-x-1 transition-transform shrink-0 relative z-10" />
        </button>
      </div>
      )}

      {/* Price Drop Alerts & Monitored Trucks Section */}
      {(activeTab === 'inicio' || activeTab === 'notificacoes') && (
      <section
        id="alertas-preco"
        aria-label="Alertas de redução de preço e veículos monitorados"
        data-testid="panel-price-alerts-section"
        className="bg-white dark:bg-[#09132b] border border-slate-200 dark:border-blue-500/30 rounded-3xl p-6 space-y-5 shadow-sm dark:shadow-lg"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-blue-500/20">
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                <BellRing className="w-5 h-5 text-emerald-600 dark:text-[#4ade80]" />
                Alertas de Queda de Preço ({priceAlerts.length})
              </h2>
              {unreadPriceAlertsCount > 0 && (
                <span
                  data-testid="panel-price-alerts-unread-badge"
                  className="px-2 py-0.5 rounded-full bg-emerald-500 text-white text-[10px] font-black"
                >
                  {unreadPriceAlertsCount} novo(s)
                </span>
              )}
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Acompanhe caminhões monitorados e receba avisos imediatos quando o anunciante reduzir o preço.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {unreadPriceAlertsCount > 0 && (
              <button
                type="button"
                data-testid="panel-mark-all-price-alerts-read-btn"
                onClick={markAllPriceAlertsRead}
                className="px-3.5 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 border border-emerald-300 dark:border-emerald-500/35 text-xs font-extrabold text-emerald-800 dark:text-emerald-200 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" /> Marcar todos como lidos
              </button>
            )}
            <button
              type="button"
              onClick={() => navigate('/caminhoes')}
              className="px-4 py-2 rounded-xl bg-slate-50 dark:bg-[#050c1d] hover:bg-blue-50 dark:hover:bg-[#0b1836] border border-slate-300 dark:border-blue-500/30 text-xs font-extrabold text-[#1877f2] dark:text-[#38bdf8] inline-flex items-center gap-1.5 cursor-pointer"
            >
              Explorar Anúncios <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {priceAlerts.length === 0 && priceWatches.length === 0 ? (
          <div className="bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/20 rounded-2xl p-6 text-center space-y-2">
            <Bell className="w-7 h-7 text-amber-500 mx-auto" />
            <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
              Você ainda não está monitorando nenhum caminhão.
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Abra qualquer anúncio e clique em “Monitorar Preço” para ser avisado quando o valor baixar.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {priceAlerts.length > 0 && (
              <div className="space-y-2.5">
                <div className="text-xs font-extrabold uppercase tracking-wider text-emerald-700 dark:text-[#4ade80]">
                  Reduções Detectadas
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {priceAlerts.map((alert) => (
                    <div
                      key={alert.id}
                      data-testid={`panel-price-alert-${alert.id}`}
                      className={`rounded-2xl p-4 border flex flex-col justify-between gap-3 ${
                        alert.read
                          ? 'bg-slate-50 dark:bg-[#050c1d] border-slate-200 dark:border-blue-500/25'
                          : 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-400 dark:border-emerald-400/50'
                      }`}
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-sm font-extrabold text-slate-900 dark:text-white line-clamp-1">
                            {alert.titulo}
                          </span>
                          {!alert.read && (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-black shrink-0">
                              Novo
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="line-through text-slate-500 dark:text-slate-400">
                            {formatBRL(alert.previous_preco)}
                          </span>
                          <span className="font-black text-emerald-700 dark:text-[#4ade80]">
                            {formatBRL(alert.new_preco)}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-200 text-[11px] font-extrabold">
                            -{formatBRL(alert.drop_amount)} (-{alert.drop_percent}%)
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-200/80 dark:border-blue-500/15">
                        <button
                          type="button"
                          onClick={() => navigate(`/caminhoes/${alert.truck_id}`)}
                          className="px-3 py-1.5 rounded-xl bg-[#1877f2] hover:bg-[#0f5fc8] text-white text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" /> Ver Anúncio
                        </button>
                        {!alert.read && (
                          <button
                            type="button"
                            onClick={() => markPriceAlertRead(alert.id)}
                            className="px-3 py-1.5 rounded-xl bg-white dark:bg-[#0b1836] border border-emerald-300 dark:border-emerald-500/35 text-emerald-800 dark:text-emerald-200 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" /> Lido
                          </button>
                        )}
                        <button
                          type="button"
                          aria-label={`Remover alerta de ${alert.titulo}`}
                          onClick={() => dismissPriceAlert(alert.id)}
                          className="px-2.5 py-1.5 rounded-xl bg-red-50 dark:bg-red-500/15 hover:bg-red-100 dark:hover:bg-red-500/30 border border-red-200 dark:border-red-500/30 text-red-700 dark:text-red-300 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" /> Remover
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {priceWatches.length > 0 && (
              <div className="space-y-2.5">
                <div className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-300">
                  Caminhões Monitorados ({priceWatches.length})
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {priceWatches.map((watch) => {
                    const liveTruck = trucks.find((t) => t.id === watch.truck_id);
                    const currentPrice = liveTruck?.preco ?? watch.last_seen_preco;
                    const droppedFromBaseline =
                      watch.baseline_preco > 0 && currentPrice < watch.baseline_preco;

                    return (
                      <div
                        key={watch.truck_id}
                        data-testid={`panel-price-watch-${watch.truck_id}`}
                        className="bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/25 rounded-2xl p-4 flex flex-col justify-between gap-3"
                      >
                        <div className="space-y-1.5">
                          <div className="text-sm font-extrabold text-slate-900 dark:text-white line-clamp-1">
                            {liveTruck?.titulo || watch.titulo}
                          </div>
                          <div className="text-xs text-slate-600 dark:text-slate-300 flex flex-wrap items-center gap-2">
                            <span>Inicial: {formatBRL(watch.baseline_preco)}</span>
                            <span>·</span>
                            <span
                              className={`font-extrabold ${
                                droppedFromBaseline
                                  ? 'text-emerald-700 dark:text-[#4ade80]'
                                  : 'text-slate-900 dark:text-white'
                              }`}
                            >
                              Atual: {formatBRL(currentPrice)}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-blue-500/15">
                          <button
                            type="button"
                            onClick={() => navigate(`/caminhoes/${watch.truck_id}`)}
                            className="px-3 py-1.5 rounded-xl bg-[#1877f2] hover:bg-[#0f5fc8] text-white text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" /> Abrir
                          </button>
                          <button
                            type="button"
                            onClick={() => togglePriceWatch(watch.truck_id)}
                            className="px-3 py-1.5 rounded-xl bg-slate-200/80 dark:bg-slate-800 hover:bg-red-100 dark:hover:bg-red-500/25 text-slate-700 dark:text-slate-200 hover:text-red-700 dark:hover:text-red-200 text-xs font-bold cursor-pointer"
                          >
                            Parar
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </section>
      )}

      {/* Buscas Salvas Management Section */}
      {activeTab === 'inicio' && (
      <section
        id="buscas-salvas"
        aria-label="Gerenciamento de buscas salvas"
        data-testid="panel-saved-searches-section"
        className="bg-white dark:bg-[#09132b] border border-slate-200 dark:border-blue-500/30 rounded-3xl p-6 space-y-4 shadow-sm dark:shadow-lg"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-blue-500/20">
          <div className="space-y-0.5">
            <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Bookmark className="w-5 h-5 text-[#1877f2] dark:text-[#38bdf8]" />
              Buscas Salvas ({savedSearches.length})
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Reaplique rapidamente seus filtros favoritos no catálogo ou remova alertas antigos.
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/caminhoes')}
            className="px-4 py-2 rounded-xl bg-slate-50 dark:bg-[#050c1d] hover:bg-blue-50 dark:hover:bg-[#0b1836] border border-slate-300 dark:border-blue-500/30 text-xs font-extrabold text-[#1877f2] dark:text-[#38bdf8] inline-flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            Explorar Catálogo <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {savedSearches.length === 0 ? (
          <div className="bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/20 rounded-2xl p-6 text-center space-y-2.5">
            <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
              Você ainda não salvou nenhuma busca.
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Na listagem de veículos (/caminhoes), escolha seus filtros de UF, ano, tração e clique em “Salvar Busca”.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-3.5">
            {savedSearches.map((saved) => {
              const chips = summarizeSavedSearchFilters(saved);
              return (
                <div
                  key={saved.id}
                  data-testid={`panel-saved-search-${saved.id}`}
                  className="bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/25 rounded-2xl p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2">
                    <div className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                      {saved.termo || 'Busca personalizada'}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {chips.length === 0 ? (
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">Todos os veículos</span>
                      ) : (
                        chips.map((chip) => (
                          <span
                            key={chip}
                            className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-[#38bdf8] border border-blue-200 dark:border-blue-500/25"
                          >
                            {chip}
                          </span>
                        ))
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-blue-500/15">
                    <button
                      type="button"
                      data-testid={`panel-apply-search-${saved.id}`}
                      onClick={() => navigate(buildListingsRouteFromSavedSearch(saved))}
                      className="px-3 py-1.5 rounded-xl bg-[#1877f2] hover:bg-[#0f5fc8] text-white text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" /> Aplicar
                    </button>
                    <button
                      type="button"
                      data-testid={`panel-delete-search-${saved.id}`}
                      aria-label={`Excluir busca ${saved.termo}`}
                      onClick={() => removeSavedSearch(saved.id)}
                      className="px-3 py-1.5 rounded-xl bg-red-50 dark:bg-red-500/15 hover:bg-red-100 dark:hover:bg-red-500/30 border border-red-200 dark:border-red-500/30 text-red-700 dark:text-red-300 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Excluir
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
      )}

      {/* Quick Meus Anúncios Section for Vendedor & Admin (keeps /painel/anuncios exclusive to Revenda) */}
      {activeTab === 'inicio' && permissions.canManageOwnListings && !permissions.canManageAdsPanel && (
        <section
          id="meus-anuncios-rapidos"
          aria-label="Gestão rápida dos meus anúncios"
          data-testid="panel-seller-listings-section"
          className="bg-white dark:bg-[#09132b] border border-slate-200 dark:border-blue-500/30 rounded-3xl p-6 space-y-5 shadow-sm dark:shadow-lg"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-blue-500/20">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
                  Meus Anúncios ({myTrucks.length})
                </h2>
                <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-400/35 text-emerald-700 dark:text-[#4ade80]">
                  Gestão Rápida
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Edite dados, alterne o status Reservado/Disponível, marque como vendido ou exclua seus anúncios publicados.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <select
                aria-label="Filtrar meus anúncios por status"
                value={listingStatusFilter}
                onChange={(e) => setListingStatusFilter(e.target.value)}
                className="bg-slate-50 dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 dark:text-white cursor-pointer"
              >
                <option value="todos">Todos ({myTrucks.length})</option>
                <option value="ativos">Ativos</option>
                <option value="reservados">Reservados</option>
                <option value="pendentes">Em Moderação</option>
                <option value="vendidos">Vendidos</option>
              </select>

              {permissions.canAccessAdmin && (
                <button
                  type="button"
                  data-testid="panel-quick-admin-all-ads"
                  onClick={() => navigate('/admin/anuncios')}
                  className="px-3.5 py-2 rounded-xl bg-amber-50 dark:bg-amber-400/15 hover:bg-amber-100 dark:hover:bg-amber-400/25 border border-amber-300 dark:border-amber-400/45 text-amber-800 dark:text-[#fde047] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Shield className="w-3.5 h-3.5" /> Portal Completo (/admin/anuncios)
                </button>
              )}

              <button
                type="button"
                onClick={() => navigate('/anunciar')}
                className="px-3.5 py-2 rounded-xl bg-[#1877f2] hover:bg-[#0f5fc8] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <PlusCircle className="w-3.5 h-3.5" /> Novo Anúncio
              </button>
            </div>
          </div>

          {filteredMyTrucks.length === 0 ? (
            <div className="bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/20 rounded-2xl p-8 text-center space-y-3">
              <Truck className="w-10 h-10 text-slate-400 mx-auto" />
              <p className="text-sm font-bold text-slate-900 dark:text-white">
                {myTrucks.length === 0
                  ? 'Você ainda não possui anúncios vinculados diretamente à sua conta.'
                  : 'Nenhum anúncio encontrado para este filtro.'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-lg mx-auto">
                {permissions.canAccessAdmin
                  ? 'Como administrador, você pode publicar um novo anúncio ou gerenciar todos os anúncios do portal em /admin/anuncios.'
                  : 'Publique seu primeiro caminhão, máquina ou implemento para editar e acompanhar negociações por aqui.'}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => navigate('/anunciar')}
                  className="px-4 py-2 rounded-xl bg-[#25d366] hover:bg-[#1fb858] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <PlusCircle className="w-3.5 h-3.5" /> Criar Anúncio
                </button>
                {permissions.canAccessAdmin && (
                  <button
                    type="button"
                    onClick={() => navigate('/admin/anuncios')}
                    className="px-4 py-2 rounded-xl bg-amber-50 dark:bg-[#0b162f] hover:bg-amber-100 dark:hover:bg-blue-950/60 border border-amber-300 dark:border-amber-400/45 text-amber-800 dark:text-[#fde047] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Shield className="w-3.5 h-3.5" /> Abrir Todos os Anúncios
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredMyTrucks.map((truck) => {
                const img =
                  truck.imagens?.[0]?.image_url ||
                  '/src/assets/images/truck_actros_white_1794670547112.jpg';
                const negStatus = getEffectiveNegotiationStatus(truck);
                return (
                  <div
                    key={truck.id}
                    data-testid={`panel-quick-truck-row-${truck.id}`}
                    className="bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/25 rounded-2xl p-4 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-3.5 min-w-0 w-full lg:w-auto">
                      <OptimizedImage
                        src={img}
                        alt={truck.titulo}
                        variant="thumb"
                        wrapperClassName="w-20 h-16 rounded-xl shrink-0"
                        className="w-full h-full object-cover"
                      />
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {truck.status_publicacao === 'aprovado' && !truck.vendido && (
                            <span className="bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-[#4ade80] border border-emerald-200 dark:border-emerald-500/30 text-[10px] font-bold px-2 py-0.5 rounded-full">
                              Publicado
                            </span>
                          )}
                          {truck.status_publicacao === 'pendente' && (
                            <span className="bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-[#facc15] border border-amber-200 dark:border-amber-500/30 text-[10px] font-bold px-2 py-0.5 rounded-full">
                              Em Moderação
                            </span>
                          )}
                          {negStatus === 'reservado' && (
                            <span
                              data-testid={`panel-quick-badge-reservado-${truck.id}`}
                              className="bg-amber-100 dark:bg-amber-500/20 text-amber-900 dark:text-[#fde047] border border-amber-300 dark:border-amber-400/50 text-[10px] font-extrabold px-2 py-0.5 rounded-full"
                            >
                              Reservado
                            </span>
                          )}
                          {negStatus === 'em_negociacao' && (
                            <span className="bg-sky-50 dark:bg-sky-500/20 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-400/45 text-[10px] font-bold px-2 py-0.5 rounded-full">
                              Em Negociação
                            </span>
                          )}
                          {truck.vendido && (
                            <span className="bg-red-50 dark:bg-red-500/15 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-500/30 text-[10px] font-bold px-2 py-0.5 rounded-full">
                              Vendido
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => navigate(`/caminhoes/${truck.id}`)}
                          className="text-sm font-extrabold text-slate-900 dark:text-white hover:text-[#1877f2] dark:hover:text-[#38bdf8] text-left truncate block max-w-full cursor-pointer"
                        >
                          {truck.titulo}
                        </button>
                        <div className="text-xs font-black text-slate-950 dark:text-[#fde047] tabular-nums">
                          {formatBRL(truck.preco)} ·{' '}
                          <span className="text-slate-500 dark:text-slate-400 font-semibold">
                            {truck.cidade}/{truck.estado}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto justify-start lg:justify-end">

                      <button
                        type="button"
                        data-testid={`panel-quick-ficha-pdf-${truck.id}`}
                        onClick={() => setDatasheetTruck(truck)}
                        className="px-3 py-2 rounded-xl text-xs font-extrabold bg-indigo-50 dark:bg-indigo-500/20 hover:bg-indigo-100 dark:hover:bg-indigo-500/30 border border-indigo-200 dark:border-indigo-400/40 text-indigo-700 dark:text-indigo-200 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <FileText className="w-3.5 h-3.5" /> Ficha PDF
                      </button>

                      <button
                        type="button"
                        data-testid={`panel-quick-edit-${truck.id}`}
                        onClick={() => setEditingTruck(truck)}
                        className="px-3 py-2 rounded-xl text-xs font-bold bg-white dark:bg-[#0b162f] hover:bg-blue-50 dark:hover:bg-blue-600/25 border border-slate-300 dark:border-blue-500/35 text-[#1877f2] dark:text-[#38bdf8] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <Edit3 className="w-3.5 h-3.5" /> Editar
                      </button>

                      <button
                        type="button"
                        data-testid={`panel-quick-reserve-${truck.id}`}
                        onClick={() => markReserved(truck.id, !truck.reservado)}
                        className={`px-3 py-2 rounded-xl text-xs font-bold border inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                          truck.reservado
                            ? 'bg-amber-500 text-slate-950 border-amber-400 hover:bg-amber-400'
                            : 'bg-amber-50 dark:bg-[#0b162f] border-amber-300 dark:border-amber-500/40 text-amber-800 dark:text-[#fde047] hover:bg-amber-100 dark:hover:bg-amber-500/15'
                        }`}
                      >
                        <BookmarkCheck className="w-3.5 h-3.5" />
                        <span>{truck.reservado ? 'Disponível' : 'Reservado'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => markSold(truck.id, !truck.vendido)}
                        className={`px-3 py-2 rounded-xl text-xs font-bold border cursor-pointer whitespace-nowrap ${
                          truck.vendido
                            ? 'bg-white dark:bg-[#0b162f] border-slate-300 dark:border-blue-500/25 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10'
                            : 'bg-emerald-50 dark:bg-[#0b162f] border-emerald-300 dark:border-emerald-500/40 text-emerald-700 dark:text-[#4ade80] hover:bg-emerald-100 dark:hover:bg-emerald-600/15'
                        }`}
                      >
                        {truck.vendido ? 'Disponível' : 'Vendido'}
                      </button>

                      <button
                        type="button"
                        onClick={() => navigate(`/caminhoes/${truck.id}`)}
                        aria-label={`Ver ${truck.titulo}`}
                        title="Ver no site"
                        className="p-2 rounded-xl bg-white dark:bg-[#0b162f] hover:bg-slate-100 dark:hover:bg-white/10 border border-slate-300 dark:border-blue-500/25 text-slate-700 dark:text-slate-200 cursor-pointer"
                      >
                        <Eye className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => deleteTruck(truck.id)}
                        aria-label={`Excluir ${truck.titulo}`}
                        title="Excluir"
                        className="p-2 rounded-xl bg-red-50 dark:bg-red-500/15 hover:bg-red-100 dark:hover:bg-red-500/25 border border-red-200 dark:border-red-500/30 text-red-700 dark:text-red-300 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Revenda / Loja Exclusive Storefront Strip */}
      {activeTab === 'inicio' && permissions.canManageCompanyStorefront && (
        <section
          data-testid="panel-revenda-storefront"
          className="bg-gradient-to-r from-violet-50 via-white to-white dark:from-violet-950/50 dark:via-[#0b162f] dark:to-[#0b162f] border border-violet-200 dark:border-violet-500/35 rounded-3xl p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shadow-sm"
        >
          <div className="flex items-start gap-4">
            <div className="icon-3d-stage w-14 h-14 shrink-0">
              <Icon3DStore className="w-10 h-10" />
            </div>
            <div className="space-y-1">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-violet-700 dark:text-violet-300">
                Exclusivo Revenda / Loja
              </span>
              <h2 className="text-lg font-black text-slate-900 dark:text-white">
                {currentUser?.empresa_nome || currentUser?.nome}
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Vitrine empresarial ativa com <strong className="text-slate-900 dark:text-white">{myTrucks.length}</strong> veículo(s) anunciado(s)
                {currentUser?.cidade ? ` · ${currentUser.cidade}/${currentUser.estado || ''}` : ''}.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => navigate('/parcerias/revendas')}
              className="px-4 py-2.5 rounded-xl bg-violet-100 dark:bg-violet-600/25 hover:bg-violet-200 dark:hover:bg-violet-600/40 border border-violet-300 dark:border-violet-400/40 text-violet-900 dark:text-violet-100 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Store className="w-3.5 h-3.5" /> Diretório de Revendas
            </button>
            <button
              type="button"
              onClick={() => navigate('/planos')}
              className="px-4 py-2.5 rounded-xl bg-white dark:bg-[#050c1d] hover:bg-blue-50 dark:hover:bg-blue-950/60 border border-slate-300 dark:border-blue-500/30 text-[#1877f2] dark:text-[#38bdf8] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" /> Planos de Destaque
            </button>
          </div>
        </section>
      )}

      {/* Meu Perfil, Redes Sociais & Página da Empresa */}
      {(activeTab === 'inicio' || activeTab === 'perfil') && (
      <section
        aria-label="Meu Perfil e Redes Sociais Vinculadas"
        data-testid="panel-social-profile-section"
        className="bg-white dark:bg-[#09132b] border border-slate-200 dark:border-blue-500/30 rounded-3xl p-6 space-y-5 shadow-sm dark:shadow-lg"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-blue-500/20">
          <div className="space-y-1">
            <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
              Meu Perfil, Redes Sociais &amp; Página da Empresa
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Vincule seu WhatsApp, Facebook, Instagram e site da empresa. Links validados aparecem nos seus anúncios e sincronizam com o Supabase.
            </p>
          </div>

          <button
            type="button"
            data-testid="panel-edit-profile-btn"
            onClick={() => setEditingProfile((prev) => !prev)}
            className="px-4 py-2.5 rounded-xl bg-blue-50 dark:bg-[#0b1836] hover:bg-blue-100 dark:hover:bg-[#10244d] border border-blue-200 dark:border-blue-500/35 text-xs font-extrabold text-[#1877f2] dark:text-[#38bdf8] inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
          >
            <Edit3 className="w-3.5 h-3.5" />
            {editingProfile ? 'Cancelar Edição' : 'Editar Perfil & Redes'}
          </button>
        </div>

        {/* Linked Social Summary Badges */}
        {!editingProfile && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {/* WhatsApp */}
              <div className="rounded-2xl bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/20 p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <MessageCircle className="w-4 h-4 text-[#16a34a] dark:text-[#25d366]" /> WhatsApp
                  </span>
                  {whatsappDirectLink ? (
                    <span className="text-[10px] font-bold text-emerald-700 dark:text-[#4ade80]">Vinculado</span>
                  ) : (
                    <span className="text-[10px] font-bold text-slate-500">Não vinculado</span>
                  )}
                </div>
                {whatsappDirectLink ? (
                  <a
                    href={whatsappDirectLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-emerald-700 dark:text-[#4ade80] hover:underline flex items-center gap-1 truncate font-semibold"
                  >
                    <span className="truncate">{currentUser?.telefone || currentUser?.whatsapp}</span>
                    <ExternalLink className="w-3 h-3 shrink-0" />
                  </a>
                ) : (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Adicione seu WhatsApp comercial.</p>
                )}
              </div>

              {/* Facebook */}
              <div className="rounded-2xl bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/20 p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Facebook className="w-4 h-4 text-[#1877f2]" /> Facebook
                  </span>
                  {currentUser?.facebook_url ? (
                    <span className="text-[10px] font-bold text-emerald-700 dark:text-[#4ade80]">Vinculado</span>
                  ) : (
                    <span className="text-[10px] font-bold text-slate-500">Não vinculado</span>
                  )}
                </div>
                {currentUser?.facebook_url ? (
                  <a
                    href={currentUser.facebook_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-[#1877f2] dark:text-[#38bdf8] hover:underline flex items-center gap-1 truncate font-semibold"
                  >
                    <span className="truncate">{currentUser.facebook_url.replace(/^https?:\/\//, '')}</span>
                    <ExternalLink className="w-3 h-3 shrink-0" />
                  </a>
                ) : (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Vincule sua página do Facebook.</p>
                )}
              </div>

              {/* Página da Empresa */}
              <div className="rounded-2xl bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/20 p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Globe className="w-4 h-4 text-[#1877f2] dark:text-[#38bdf8]" /> Página da Empresa
                  </span>
                  {currentUser?.empresa_url ? (
                    <span className="text-[10px] font-bold text-emerald-700 dark:text-[#4ade80]">Vinculado</span>
                  ) : (
                    <span className="text-[10px] font-bold text-slate-500">Não vinculado</span>
                  )}
                </div>
                {currentUser?.empresa_url ? (
                  <a
                    href={currentUser.empresa_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-[#1877f2] dark:text-[#38bdf8] hover:underline flex items-center gap-1 truncate font-semibold"
                  >
                    <span className="truncate">{currentUser.empresa_url.replace(/^https?:\/\//, '')}</span>
                    <ExternalLink className="w-3 h-3 shrink-0" />
                  </a>
                ) : (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Adicione o site ou vitrine da empresa.</p>
                )}
              </div>

              {/* Instagram */}
              <div className="rounded-2xl bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/20 p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Instagram className="w-4 h-4 text-pink-600 dark:text-pink-400" /> Instagram
                  </span>
                  {currentUser?.instagram_url ? (
                    <span className="text-[10px] font-bold text-emerald-700 dark:text-[#4ade80]">Vinculado</span>
                  ) : (
                    <span className="text-[10px] font-bold text-slate-500">Não vinculado</span>
                  )}
                </div>
                {currentUser?.instagram_url ? (
                  <a
                    href={currentUser.instagram_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-pink-700 dark:text-pink-300 hover:underline flex items-center gap-1 truncate font-semibold"
                  >
                    <span className="truncate">{currentUser.instagram_url.replace(/^https?:\/\//, '')}</span>
                    <ExternalLink className="w-3 h-3 shrink-0" />
                  </a>
                ) : (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Vincule o @instagram da sua conta.</p>
                )}
              </div>
            </div>

            {userRole === 'comprador' && (
              <div className="rounded-2xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-500/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div className="space-y-0.5">
                  <div className="font-extrabold text-slate-900 dark:text-white">Quer anunciar caminhões ou abrir uma loja?</div>
                  <p className="text-slate-600 dark:text-slate-300">
                    Você pode migrar sua conta de Comprador para Vendedor ou Revenda e liberar Anúncios, Vídeos IA, Recibo e Contrato em PDF.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => selectPanelTab('vendedor')}
                  className="px-4 py-2 rounded-xl bg-[#25d366] hover:bg-[#1fb858] text-white font-extrabold shrink-0 cursor-pointer"
                >
                  Abrir Formulário de Vendedor / Loja
                </button>
              </div>
            )}
          </div>
        )}

        {/* Inline Profile & Social Links Editor */}
        {editingProfile && (
          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="space-y-1">
                <label htmlFor="prof-nome" className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Nome Completo *
                </label>
                <input
                  id="prof-nome"
                  type="text"
                  value={formNome}
                  onChange={(e) => setFormNome(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/30 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white"
                  required
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="prof-telefone" className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Telefone {formRole === 'comprador' ? '(opcional)' : '*'}
                </label>
                <input
                  id="prof-telefone"
                  type="text"
                  value={formTelefone}
                  onChange={(e) => setFormTelefone(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/30 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white"
                  required={formRole !== 'comprador'}
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="prof-whatsapp" className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1">
                  <MessageCircle className="w-3.5 h-3.5 text-[#16a34a] dark:text-[#25d366]" /> WhatsApp
                </label>
                <input
                  id="prof-whatsapp"
                  type="text"
                  placeholder="(11) 99999-9999"
                  value={formWhatsapp}
                  onChange={(e) => setFormWhatsapp(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/30 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="prof-facebook" className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1">
                  <Facebook className="w-3.5 h-3.5 text-[#1877f2]" /> Facebook
                </label>
                <input
                  id="prof-facebook"
                  type="text"
                  placeholder="https://facebook.com/suaempresa"
                  value={formFacebook}
                  onChange={(e) => setFormFacebook(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/30 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="prof-instagram" className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1">
                  <Instagram className="w-3.5 h-3.5 text-pink-600 dark:text-pink-400" /> Instagram
                </label>
                <input
                  id="prof-instagram"
                  type="text"
                  placeholder="@suaempresa"
                  value={formInstagram}
                  onChange={(e) => setFormInstagram(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/30 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="prof-empresa-nome" className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1">
                  <Building2 className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" /> Nome da Empresa
                </label>
                <input
                  id="prof-empresa-nome"
                  type="text"
                  placeholder="Ex: Sul Pesados Ltda"
                  value={formEmpresaNome}
                  onChange={(e) => setFormEmpresaNome(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/30 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="prof-empresa-url" className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1">
                  <Globe className="w-3.5 h-3.5 text-[#1877f2] dark:text-[#38bdf8]" /> Página da Empresa / Site
                </label>
                <input
                  id="prof-empresa-url"
                  type="text"
                  placeholder="https://suaempresa.com.br"
                  value={formEmpresaUrl}
                  onChange={(e) => setFormEmpresaUrl(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/30 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="prof-cidade" className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" /> Cidade / UF
                </label>
                <div className="flex gap-2">
                  <input
                    id="prof-cidade"
                    type="text"
                    placeholder="Cidade"
                    value={formCidade}
                    onChange={(e) => setFormCidade(e.target.value)}
                    className="flex-1 bg-slate-50 dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/30 rounded-xl px-3 py-2.5 text-xs text-slate-900 dark:text-white"
                  />
                  <select
                    aria-label="UF"
                    value={formEstado}
                    onChange={(e) => setFormEstado(e.target.value)}
                    className="w-20 bg-slate-50 dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/30 rounded-xl px-2 py-2.5 text-xs text-slate-900 dark:text-white"
                  >
                    {BRAZILIAN_UFS.map((uf) => (
                      <option key={uf} value={uf}>
                        {uf}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {userRole !== 'admin' && (
                <div className="space-y-1">
                  <label htmlFor="prof-role" className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    Tipo de Conta
                  </label>
                  <select
                    id="prof-role"
                    value={formRole}
                    onChange={(e) => setFormRole(e.target.value as 'comprador' | 'vendedor' | 'revenda')}
                    className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/30 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="comprador">Comprador</option>
                    <option value="vendedor">Vendedor</option>
                    <option value="revenda">Revenda / Loja</option>
                  </select>
                </div>
              )}
            </div>

            {profileError && (
              <div
                role="alert"
                className="rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-500/45 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-100 flex items-start gap-2"
              >
                <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                <span>{profileError}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setEditingProfile(false)}
                className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/25 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingProfile}
                data-testid="panel-save-profile-btn"
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shadow"
              >
                <CheckCircle2 className="w-4 h-4" />
                {savingProfile ? 'Salvando...' : 'Salvar Perfil & Redes'}
              </button>
            </div>
          </form>
        )}
      </section>
      )}

      {/* Documentos & Financiamento Menu */}
      {activeTab === 'inicio' && (
      <section
        aria-label="Documentos comerciais e simulação de financiamento"
        className="space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
              {permissions.canIssueSalesDocuments ? 'Documentos & Financiamento' : 'Simulador de Financiamento'}
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {permissions.canIssueSalesDocuments
                ? 'Emita recibo ou contrato em PDF (perfis autorizados) e simule parcelas direto pelo painel'
                : 'Simule parcelas em CDC Pesados, FINAME BNDES e Consórcio direto pelo painel'}
            </p>
          </div>
          {availableToolTrucks.length > 0 && (
            <div className="flex items-center gap-2 shrink-0">
              <label
                htmlFor="panel-tool-truck-select"
                className="text-xs font-bold text-slate-700 dark:text-slate-300 whitespace-nowrap"
              >
                Veículo base:
              </label>
              <select
                id="panel-tool-truck-select"
                data-testid="panel-tool-truck-select"
                value={activeToolTruck?.id || ''}
                onChange={(e) => setSelectedToolTruckId(e.target.value)}
                className="bg-white dark:bg-[#0b162f] border border-slate-300 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 dark:text-white cursor-pointer max-w-full sm:max-w-[380px]"
              >
                {availableToolTrucks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.titulo} ({t.ano_modelo}) · {formatBRL(t.preco)}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div
          className={`grid grid-cols-1 gap-5 ${
            permissions.canIssueSalesDocuments
              ? 'md:grid-cols-2 lg:grid-cols-3'
              : permissions.canPublishListings
              ? 'md:grid-cols-2'
              : 'md:grid-cols-1 max-w-md'
          }`}
        >
          {permissions.canPublishListings && (
            <button
              type="button"
              data-testid="panel-menu-extrair-facebook"
              onClick={() => setShowFacebookExtractorModal(true)}
              className="btn-modern-cat text-left bg-white dark:bg-[#0b162f] p-5 rounded-3xl border border-slate-200 dark:border-[#1877f2]/45 hover:border-[#1877f2] dark:hover:border-[#60a5fa] shadow-sm flex items-center justify-between gap-3 group cursor-pointer transition-colors"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-[#1877f2]/20 border border-blue-200 dark:border-[#1877f2]/45 flex items-center justify-center shrink-0">
                  <Facebook className="w-6 h-6 text-[#1877f2] dark:text-[#60a5fa]" />
                </div>
                <div className="space-y-0.5 min-w-0">
                  <h3 className="text-[15px] font-extrabold text-slate-900 dark:text-white group-hover:text-[#1877f2] dark:group-hover:text-[#60a5fa] transition-colors truncate">
                    Extrair do Facebook
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 font-medium">
                    Link, texto em lote ou print com IA
                  </p>
                </div>
              </div>
              <ArrowRight className="w-5 h-5 text-slate-500 dark:text-slate-300 group-hover:text-[#1877f2] dark:group-hover:text-[#60a5fa] group-hover:translate-x-1 transition-transform shrink-0" />
            </button>
          )}
          {permissions.canIssueSalesDocuments && (
            <button
              type="button"
              data-testid="panel-menu-ficha-tecnica"
              onClick={() => {
                if (!activeToolTruck) {
                  showToast('Cadastre ou importe um veículo para gerar a Ficha Técnica em PDF.', 'warning');
                  return;
                }
                setDatasheetTruck(activeToolTruck);
              }}
              className="btn-modern-cat text-left bg-white dark:bg-[#0b162f] p-5 rounded-3xl border border-slate-200 dark:border-indigo-500/35 hover:border-indigo-500 dark:hover:border-indigo-400/70 shadow-sm flex items-center justify-between gap-3 group cursor-pointer transition-colors"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-500/20 border border-indigo-200 dark:border-indigo-400/40 flex items-center justify-center shrink-0">
                  <FileText className="w-6 h-6 text-indigo-700 dark:text-indigo-300" />
                </div>
                <div className="space-y-0.5 min-w-0">
                  <h3 className="text-[15px] font-extrabold text-slate-900 dark:text-white group-hover:text-indigo-700 dark:group-hover:text-indigo-300 transition-colors truncate">
                    Ficha Técnica (PDF A4)
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 font-medium">
                    Fotos, fontes personalizáveis e ficha sem link do anúncio
                  </p>
                </div>
              </div>
              <ArrowRight className="w-5 h-5 text-slate-500 dark:text-slate-300 group-hover:text-indigo-700 dark:group-hover:text-indigo-300 group-hover:translate-x-1 transition-transform shrink-0" />
            </button>
          )}
          {permissions.canIssueSalesDocuments && (
            <button
              type="button"
              data-testid="panel-menu-recibo"
              onClick={() => {
                if (!activeToolTruck) {
                  showToast('Cadastre ou importe um veículo para emitir o recibo.', 'warning');
                  return;
                }
                setShowReceiptModal(true);
              }}
              className="btn-modern-cat text-left bg-white dark:bg-[#0b162f] p-5 rounded-3xl border border-slate-200 dark:border-emerald-500/30 hover:border-emerald-500 dark:hover:border-emerald-400/60 shadow-sm flex items-center justify-between gap-3 group cursor-pointer transition-colors"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-12 h-12 rounded-2xl bg-emerald-50 dark:bg-emerald-600/20 border border-emerald-200 dark:border-emerald-500/35 flex items-center justify-center shrink-0">
                  <FileCheck2 className="w-6 h-6 text-emerald-700 dark:text-[#4ade80]" />
                </div>
                <div className="space-y-0.5 min-w-0">
                  <h3 className="text-[15px] font-extrabold text-slate-900 dark:text-white group-hover:text-emerald-700 dark:group-hover:text-[#4ade80] transition-colors truncate">
                    Recibo de Compra e Venda
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 font-medium">
                    Gerar recibo preenchido em PDF
                  </p>
                </div>
              </div>
              <ArrowRight className="w-5 h-5 text-slate-500 dark:text-slate-300 group-hover:text-emerald-700 dark:group-hover:text-[#4ade80] group-hover:translate-x-1 transition-transform shrink-0" />
            </button>
          )}

          {permissions.canIssueSalesDocuments && (
            <button
              type="button"
              data-testid="panel-menu-contrato"
              onClick={() => {
                if (!activeToolTruck) {
                  showToast('Cadastre ou importe um veículo para emitir o contrato.', 'warning');
                  return;
                }
                setShowContractModal(true);
              }}
              className="btn-modern-cat text-left bg-white dark:bg-[#0b162f] p-5 rounded-3xl border border-slate-200 dark:border-amber-500/30 hover:border-amber-500 dark:hover:border-amber-400/60 shadow-sm flex items-center justify-between gap-3 group cursor-pointer transition-colors"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-12 h-12 rounded-2xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/35 flex items-center justify-center shrink-0">
                  <FileSignature className="w-6 h-6 text-amber-600 dark:text-[#facc15]" />
                </div>
                <div className="space-y-0.5 min-w-0">
                  <h3 className="text-[15px] font-extrabold text-slate-900 dark:text-white group-hover:text-amber-700 dark:group-hover:text-[#fde047] transition-colors truncate">
                    Contrato de Compra e Venda
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 font-medium">
                    Contrato formal, salvamento e PDF
                  </p>
                </div>
              </div>
              <ArrowRight className="w-5 h-5 text-slate-500 dark:text-slate-300 group-hover:text-amber-700 dark:group-hover:text-[#fde047] group-hover:translate-x-1 transition-transform shrink-0" />
            </button>
          )}

          <button
            type="button"
            data-testid="panel-menu-financiamento"
            onClick={() => setShowFinancingModal(true)}
            className="btn-modern-cat text-left bg-white dark:bg-[#0b162f] p-5 rounded-3xl border border-slate-200 dark:border-blue-500/35 hover:border-[#1877f2] dark:hover:border-[#38bdf8]/70 shadow-sm flex items-center justify-between gap-3 group cursor-pointer transition-colors"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-12 h-12 rounded-2xl bg-sky-50 dark:bg-blue-600/20 border border-sky-200 dark:border-blue-500/35 flex items-center justify-center shrink-0">
                <Calculator className="w-6 h-6 text-[#1877f2] dark:text-[#38bdf8]" />
              </div>
              <div className="space-y-0.5 min-w-0">
                <h3 className="text-[15px] font-extrabold text-slate-900 dark:text-white group-hover:text-[#1877f2] dark:group-hover:text-[#38bdf8] transition-colors truncate">
                  Simular Financiamento
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 font-medium">
                  CDC Pesados, FINAME, Consórcio e WhatsApp
                </p>
              </div>
            </div>
            <ArrowRight className="w-5 h-5 text-slate-500 dark:text-slate-300 group-hover:text-[#1877f2] dark:group-hover:text-[#38bdf8] group-hover:translate-x-1 transition-transform shrink-0" />
          </button>
        </div>
      </section>
      )}

      {/* Supabase Admin Tools — Exclusive to Admin role */}
      {activeTab === 'inicio' && permissions.canUseSupabaseAdminTools && <SupabaseProfileImporter />}

      {/* Modals launched directly from Panel Menu */}
      {permissions.canIssueSalesDocuments && showReceiptModal && activeToolTruck && (
        <SalesReceiptModal
          truck={activeToolTruck}
          siteSettings={siteSettings}
          defaultSellerName={currentUser?.empresa_nome || currentUser?.nome}
          onClose={() => setShowReceiptModal(false)}
          onSuccess={(filename) =>
            showToast(`Recibo de Compra e Venda (${filename}) baixado em PDF!`, 'success')
          }
          onError={(msg) => showToast(msg, 'error')}
        />
      )}

      {permissions.canIssueSalesDocuments && showContractModal && activeToolTruck && (
        <SalesContractModal
          truck={activeToolTruck}
          siteSettings={siteSettings}
          defaultSellerName={currentUser?.empresa_nome || currentUser?.nome}
          onClose={() => setShowContractModal(false)}
          onSavedLocally={(contract) =>
            showToast(`Contrato ${contract.numeroContrato} salvo localmente!`, 'success')
          }
          onSuccess={(filename) =>
            showToast(`Contrato de Compra e Venda (${filename}) baixado em PDF!`, 'success')
          }
          onError={(msg) => showToast(msg, 'error')}
        />
      )}

      {showFinancingModal && (
        <FinancingSimulatorModal
          trucks={availableToolTrucks}
          initialTruckId={activeToolTruck?.id}
          sitePhone={siteSettings.phone}
          onClose={() => setShowFinancingModal(false)}
          onOpenContract={
            permissions.canIssueSalesDocuments
              ? (truck) => {
                  setSelectedToolTruckId(truck.id);
                  setShowFinancingModal(false);
                  setShowContractModal(true);
                }
              : undefined
          }
          onNotify={(msg, type = 'info') => showToast(msg, type)}
        />
      )}

      {permissions.canPublishListings && showFacebookExtractorModal && (
        <FacebookAdExtractor
          isModal
          initialTab="url"
          onClose={() => setShowFacebookExtractorModal(false)}
        />
      )}

      {editingTruck && (
        <EditTruckModal
          truck={editingTruck}
          allowAdminFlags={userRole === 'admin'}
          onSave={updateTruck}
          onClose={() => setEditingTruck(null)}
        />
      )}

      {datasheetTruck && (
        <TruckDatasheetModal
          truck={datasheetTruck}
          siteSettings={siteSettings}
          partnerStore={
            datasheetTruck.revenda_id
              ? partners.find((p) => p.id === datasheetTruck.revenda_id) || null
              : null
          }
          sellerProfile={users.find((u) => u.id === datasheetTruck.user_id) || currentUser}
          onClose={() => setDatasheetTruck(null)}
          onSuccess={(filename) => {
            showToast(`Ficha Técnica (${filename}) baixada em PDF!`, 'success');
          }}
          onError={(msg) => showToast(msg, 'error')}
        />
      )}
    </div>
  );
};
