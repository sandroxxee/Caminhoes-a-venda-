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
  Filter,
  HardDrive,
  ImageDown,
  Lock,
  Crown,
  ShieldCheck,
  RefreshCw,
} from 'lucide-react';
import { BrowserCacheCleanupModal } from '../components/BrowserCacheCleanupModal';
import { TruckPhotoCompressorModal } from '../components/TruckPhotoCompressorModal';
import {
  DynamicSiteIcon,
  Icon3DCaminhoes,
  Icon3DChat,
  Icon3DFavorites,
  Icon3DNotificacoes,
  Icon3DPainel,
  Icon3DStore,
  Icon3DSparklesAI,
  Icon3DMegaphone,
  Icon3DUltimo,
  Icon3DUser,
} from '../components/Icons3D';
import { resolveCategoryIconKey } from '../utils/siteIconEngine';
import { VEHICLE_CATEGORIES } from '../data/vehicleCatalog';
import {
  computeCategoryInventoryCounts,
  getCategoryDisplayLabel,
} from '../utils/panelCategoryFilter';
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
import { UserProfilePanel } from '../components/UserProfilePanel';
import type { CategoriaVeiculo, TruckItem } from '../types';
import { formatBRL } from '../utils/massBroadcast';
import { buildWhatsappLink } from '../utils/accessControl';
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
import { AccountVerificationModal } from '../components/AccountVerificationModal';
import { getNextRepublishInfo } from '../utils/listingQualityAndDuplicate';

type PanelTabId = 'inicio' | 'ultimos' | 'notificacoes' | 'perfil';

function parsePanelTabFromRoute(route: string): PanelTabId {
  const queryStr = route.includes('?') ? route.split('?')[1] : typeof window !== 'undefined' ? window.location.search : '';
  const aba = new URLSearchParams(queryStr).get('aba')?.toLowerCase();
  if (aba === 'ultimos' || aba === 'notificacoes' || aba === 'perfil') {
    return aba;
  }
  if (aba === 'vendedor') {
    return 'perfil';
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
    serverNotifications,
    userAlertPreferences,
    markServerNotificationRead,
    markAllServerNotificationsRead,
    updateUserAlertPreferences,
    siteSettings,
    showToast,
    applyVerifiedUserProfile,
    updateTruck,
    markReserved,
    markSold,
    deleteTruck,
    navigate,
    prefetch,
  } = useApp();

  const [activeTab, setActiveTab] = useState<PanelTabId>(() => parsePanelTabFromRoute(activeRoute));
  const [locallyReadNotificationIds, setLocallyReadNotificationIds] = useState<Set<string>>(() => new Set());
  const [showVerificationModal, setShowVerificationModal] = useState(false);

  useEffect(() => {
    setActiveTab(parsePanelTabFromRoute(activeRoute));
    const queryStr = activeRoute.includes('?') ? activeRoute.split('?')[1] : '';
    const wantsVerify = new URLSearchParams(queryStr).get('verificar_cadastro') === '1';
    if (wantsVerify && currentUser && !currentUser.cadastro_conferido && userRole !== 'admin') {
      setShowVerificationModal(true);
    }
  }, [activeRoute, currentUser, userRole]);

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
  const [showCleanupModal, setShowCleanupModal] = useState(false);
  const [showPhotoCompressorModal, setShowPhotoCompressorModal] = useState(false);
  const [editingTruck, setEditingTruck] = useState<TruckItem | null>(null);
  const [datasheetTruck, setDatasheetTruck] = useState<TruckItem | null>(null);
  const [listingStatusFilter, setListingStatusFilter] = useState<string>('todos');
  const [listingCategoryFilter, setListingCategoryFilter] = useState<'todos' | CategoriaVeiculo>('todos');
  const [listingHighlightKey, setListingHighlightKey] = useState<string | null>(null);

  const handleListingCategorySelect = (cat: 'todos' | CategoriaVeiculo) => {
    setListingCategoryFilter(cat);
    setListingHighlightKey(`${cat}-${Date.now()}`);
  };

  useEffect(() => {
    if (!listingHighlightKey) return;
    const timer = setTimeout(() => {
      setListingHighlightKey(null);
    }, 750);
    return () => clearTimeout(timer);
  }, [listingHighlightKey]);

  const quickCategoryCounts = useMemo(() => {
    return computeCategoryInventoryCounts(myTrucks);
  }, [myTrucks]);

  const filteredMyTrucks = useMemo(() => {
    return myTrucks.filter((t) => {
      if (listingCategoryFilter !== 'todos' && t.perfil !== listingCategoryFilter) {
        return false;
      }
      const negStatus = getEffectiveNegotiationStatus(t);
      if (listingStatusFilter === 'ativos') return t.status_publicacao === 'aprovado' && !t.vendido;
      if (listingStatusFilter === 'reservados') return negStatus === 'reservado';
      if (listingStatusFilter === 'pendentes') return t.status_publicacao === 'pendente';
      if (listingStatusFilter === 'vendidos') return t.vendido;
      return true;
    });
  }, [myTrucks, listingCategoryFilter, listingStatusFilter]);

  const activeQuickCategoryMeta = useMemo(() => {
    if (listingCategoryFilter === 'todos') return null;
    return VEHICLE_CATEGORIES.find((c) => c.id === listingCategoryFilter) || null;
  }, [listingCategoryFilter]);

  const scrollToQuickListings = () => {
    const el = document.getElementById('meus-anuncios-rapidos');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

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
        serverNotifications,
        locallyReadIds: locallyReadNotificationIds,
      }),
    [currentUser, chatMessages, priceAlerts, trucks, users, serverNotifications, locallyReadNotificationIds]
  );

  const unreadNotificationsCount = useMemo(
    () => countUnreadUserNotifications(userNotifications),
    [userNotifications]
  );

  const handleMarkNotificationRead = (item: UserNotificationItem) => {
    if (item.priceAlertId) {
      markPriceAlertRead(item.priceAlertId);
    }
    if (item.serverNotificationId) {
      void markServerNotificationRead(item.serverNotificationId);
    }
    setLocallyReadNotificationIds((prev) => {
      const next = new Set(prev);
      next.add(item.id);
      return next;
    });
  };

  const handleMarkAllNotificationsRead = () => {
    markAllPriceAlertsRead();
    void markAllServerNotificationsRead();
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
  const activeMyTrucksCount = useMemo(
    () =>
      myTrucks.filter(
        (t) => !t.vendido && t.status_publicacao !== 'reprovado' && t.status_publicacao !== 'arquivado'
      ).length,
    [myTrucks]
  );

  const openUpgradePrompt = (requiredPlanLabel: string) => {
    showToast(`Recurso exclusivo do plano ${requiredPlanLabel}. Conheça os planos para liberar.`, 'warning');
    navigate('/planos');
  };

  const whatsappDirectLink = buildWhatsappLink(currentUser?.whatsapp || currentUser?.telefone);
  const linkedSocialCount = [
    whatsappDirectLink,
    currentUser?.facebook_url,
    currentUser?.instagram_url,
    currentUser?.youtube_url,
    currentUser?.tiktok_url,
    currentUser?.linkedin_url,
    currentUser?.empresa_url,
    currentUser?.google_email,
  ].filter(Boolean).length;

  return (
    <div className="site-container py-8 space-y-8">
      {/* Compact Role-Aware Panel Header */}
      <div
        data-testid="panel-welcome-banner"
        className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 pb-4 border-b border-slate-200 dark:border-blue-900/60"
      >
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
              Olá, {currentUser?.nome || 'Usuário'}
            </h1>
            {permissions.canAccessAdmin ? (
              <span
                data-testid="panel-role-badge"
                className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-lg border ${permissions.badgeClass}`}
              >
                {permissions.shortLabel}
              </span>
            ) : (
              <>
                <span
                  data-testid="panel-plan-badge"
                  className={`inline-flex items-center gap-1 text-[11px] font-extrabold px-2.5 py-0.5 rounded-lg border ${
                    permissions.planTier === 'revenda'
                      ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-700 dark:text-emerald-300'
                      : permissions.planTier === 'destaque'
                      ? 'bg-amber-500/15 border-amber-400/40 text-amber-700 dark:text-amber-300'
                      : 'bg-slate-100 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <Crown className="w-3 h-3" />
                  <span>{permissions.planLabel}</span>
                </span>
                <span
                  data-testid="panel-listing-quota-badge"
                  className="inline-flex items-center text-[11px] font-bold px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 text-slate-600 dark:text-slate-300 tabular-nums"
                >
                  {activeMyTrucksCount}/{permissions.listingLimit} anúncio(s) ativo(s)
                </span>
                {!permissions.canUseMarketingTools && (
                  <button
                    type="button"
                    data-testid="panel-plan-upgrade-btn"
                    onClick={() => navigate('/planos')}
                    onPointerEnter={() => prefetch('/planos')}
                    className="inline-flex items-center gap-1 text-[11px] font-black px-2.5 py-0.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 transition cursor-pointer"
                  >
                    <Crown className="w-3 h-3" />
                    <span>{permissions.hasPaidPlan ? 'Subir para Revenda Pro' : 'Assinar Plano'}</span>
                  </button>
                )}
              </>
            )}
          </div>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-2xl">
            {permissions.panelSubtitle}
          </p>
          {(unreadPriceAlertsCount > 0 || priceWatches.length > 0) && (
            <button
              type="button"
              data-testid="panel-price-alerts-jump-btn"
              onClick={scrollToPriceAlerts}
              className="mt-1 btn-ui btn-ui-secondary btn-ui-sm"
            >
              {unreadPriceAlertsCount > 0 ? (
                <TrendingDown className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <BellRing className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              )}
              <span>
                {unreadPriceAlertsCount > 0
                  ? `${unreadPriceAlertsCount} alerta(s) de redução de preço`
                  : `${priceWatches.length} caminhão(ões) monitorado(s)`}
              </span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            data-testid="panel-open-photo-compressor-btn"
            onClick={() =>
              permissions.canUseBulkTools
                ? setShowPhotoCompressorModal(true)
                : openUpgradePrompt('Destaque VIP Ouro')
            }
            className="btn-ui btn-ui-secondary"
          >
            {permissions.canUseBulkTools ? (
              <ImageDown className="w-4 h-4 text-[#1d4ed8] dark:text-[#38bdf8]" />
            ) : (
              <Lock className="w-4 h-4 text-amber-600 dark:text-amber-300" />
            )}
            <span>Compactar Fotos</span>
          </button>
          <button
            type="button"
            data-testid="panel-open-cache-cleanup-btn"
            onClick={() => setShowCleanupModal(true)}
            className="btn-ui btn-ui-secondary"
          >
            <HardDrive className="w-4 h-4 text-[#1d4ed8] dark:text-[#38bdf8]" />
            <span>Limpar Cache</span>
          </button>
          <button
            type="button"
            data-testid="panel-btn-extrair-facebook"
            onClick={() =>
              permissions.canUseBulkTools
                ? setShowFacebookExtractorModal(true)
                : openUpgradePrompt('Destaque VIP Ouro')
            }
            className="btn-ui btn-ui-secondary"
          >
            {permissions.canUseBulkTools ? (
              <Facebook className="w-4 h-4 text-[#1877f2]" />
            ) : (
              <Lock className="w-4 h-4 text-amber-600 dark:text-amber-300" />
            )}
            <span>Extrair do Facebook</span>
          </button>
        </div>
      </div>

      {/* Post-signup Account Verification Prompt Banner */}
      {currentUser && !currentUser.cadastro_conferido && userRole !== 'admin' && (
        <div
          data-testid="panel-account-verification-banner"
          className="rounded-2xl border border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/35 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-emerald-700 dark:text-[#4ade80] shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <div className="text-sm font-black text-emerald-950 dark:text-emerald-100">
                Complete a conferência da sua conta para ativar o selo Cadastro Conferido
              </div>
              <p className="text-xs text-emerald-800 dark:text-emerald-200/90">
                Responda 5 perguntas rápidas (perfil, CPF/CNPJ, WhatsApp, cidade e procedência) para passar mais segurança aos compradores em todos os seus anúncios.
              </p>
            </div>
          </div>
          <button
            type="button"
            data-testid="panel-open-verification-btn"
            onClick={() => setShowVerificationModal(true)}
            className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Conferir meu cadastro</span>
          </button>
        </div>
      )}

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
          className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold border inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition ${
            activeTab === 'inicio'
              ? 'bg-[#1d4ed8] text-white border-[#1d4ed8]'
              : 'bg-white dark:bg-[#0b162f] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-blue-500/25 hover:border-blue-400/60'
          }`}
        >
          <Icon3DPainel className="w-5 h-5" />
          <span>Visão Geral</span>
        </button>

        <button
          type="button"
          data-testid="panel-tab-ultimos"
          onClick={() => selectPanelTab('ultimos')}
          className={`group px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold border inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition ${
            activeTab === 'ultimos'
              ? 'bg-[#1d4ed8] text-white border-[#1d4ed8]'
              : 'bg-white dark:bg-[#0b162f] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-blue-500/25 hover:border-blue-400/60'
          }`}
        >
          <Icon3DUltimo className="w-5 h-5" />
          <span>Últimos Anúncios</span>
        </button>

        <button
          type="button"
          data-testid="panel-tab-notificacoes"
          onClick={() => selectPanelTab('notificacoes')}
          className={`group px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold border inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition ${
            activeTab === 'notificacoes'
              ? 'bg-[#1d4ed8] text-white border-[#1d4ed8]'
              : 'bg-white dark:bg-[#0b162f] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-blue-500/25 hover:border-blue-400/60'
          }`}
        >
          <Icon3DNotificacoes className="w-5 h-5" />
          <span>Notificações</span>
          {unreadNotificationsCount > 0 && (
            <span
              data-testid="panel-tab-notificacoes-badge"
              className={`px-1.5 py-0.5 rounded-full text-[10px] font-black tabular-nums ${
                activeTab === 'notificacoes'
                  ? 'bg-white text-[#1d4ed8]'
                  : 'bg-[#1d4ed8] text-white'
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
          className="group px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold border inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition bg-white dark:bg-[#0b162f] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-blue-500/25 hover:border-blue-400/60"
        >
          <Icon3DChat className="w-5 h-5" />
          <span>Mensagens</span>
          {unreadMessagesCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-amber-500 text-slate-950 text-[10px] font-black tabular-nums">
              {unreadMessagesCount}
            </span>
          )}
        </button>

        <button
          type="button"
          data-testid="panel-tab-frete"
          onClick={() => navigate('/frete')}
          onPointerEnter={() => prefetch('/frete')}
          className="group px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold border inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition bg-white dark:bg-[#0b162f] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-blue-500/25 hover:border-blue-400/60"
        >
          <Calculator className="w-4 h-4 text-[#1877f2] dark:text-[#38bdf8] shrink-0" />
          <span>Calculadora de Frete</span>
        </button>

        <button
          type="button"
          data-testid="panel-tab-perfil"
          onClick={() => selectPanelTab('perfil')}
          className={`group px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold border inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition ${
            activeTab === 'perfil'
              ? 'bg-[#1d4ed8] text-white border-[#1d4ed8]'
              : 'bg-white dark:bg-[#0b162f] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-blue-500/25 hover:border-blue-400/60'
          }`}
        >
          <Icon3DUser className="w-5 h-5" />
          <span>Dados da Conta &amp; Loja</span>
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
          userRole={currentUser?.role}
          alertPreferences={userAlertPreferences}
          onUpdateAlertPreferences={updateUserAlertPreferences}
          onNotifyToast={(msg, type) => showToast(msg, type)}
          onMarkOneRead={handleMarkNotificationRead}
          onMarkAllRead={handleMarkAllNotificationsRead}
          onOpenRoute={(route) => navigate(route)}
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
            onClick={() => selectPanelTab('perfil')}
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
        {permissions.canPublishListings && (
          <button
            type="button"
            data-testid="panel-card-laboratorio-ia"
            onClick={() =>
              permissions.canUseAiImageLab
                ? navigate('/painel/estudio-ia')
                : openUpgradePrompt('Destaque VIP Ouro')
            }
            onPointerEnter={() => {
              if (permissions.canUseAiImageLab) prefetch('/painel/estudio-ia');
            }}
            className={`btn-modern-cat text-left bg-white dark:bg-[#0b162f] p-5 rounded-3xl border shadow-sm flex items-center justify-between gap-3 group cursor-pointer ${
              permissions.canUseAiImageLab
                ? 'border-amber-300/80 dark:border-amber-400/35'
                : 'border-slate-200 dark:border-slate-700/80 opacity-90'
            }`}
          >
            <div className="flex items-center gap-3.5 relative z-10 min-w-0">
              <div className="icon-3d-stage w-14 h-14 shrink-0">
                <Icon3DSparklesAI className="w-12 h-12 lg:w-14 lg:h-14" />
              </div>
              <div className="space-y-0.5 min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <h3 className="text-[15px] font-extrabold text-slate-900 dark:text-white text-crisp group-hover:text-amber-700 dark:group-hover:text-[#fde047] transition-colors truncate">
                    Laboratório Visual IA
                  </h3>
                  {!permissions.canUseAiImageLab && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-black px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-400/35">
                      <Lock className="w-2.5 h-2.5" /> Destaque VIP
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-200 font-medium">
                  {permissions.canUseAiImageLab
                    ? 'Analisa a foto real, cria 3 versões únicas e edita por chat estilo Gemini'
                    : 'Assine o plano Destaque VIP Ouro ou Revenda Pro para liberar edição e artes com IA'}
                </p>
              </div>
            </div>
            {permissions.canUseAiImageLab ? (
              <ArrowRight className="w-5 h-5 text-amber-600 dark:text-[#fde047] group-hover:translate-x-1 transition-transform shrink-0 relative z-10" />
            ) : (
              <Lock className="w-4 h-4 text-amber-600 dark:text-amber-300 shrink-0 relative z-10" />
            )}
          </button>
        )}

        {permissions.canPublishListings && (
          <button
            type="button"
            data-testid="panel-card-divulgacao-massa"
            onClick={() =>
              permissions.canUseMarketingTools
                ? navigate('/painel/divulgacao')
                : openUpgradePrompt('Revenda Pro')
            }
            onPointerEnter={() => {
              if (permissions.canUseMarketingTools) prefetch('/painel/divulgacao');
            }}
            className={`btn-modern-cat text-left bg-white dark:bg-[#0b162f] p-5 rounded-3xl border shadow-sm flex items-center justify-between gap-3 group cursor-pointer ${
              permissions.canUseMarketingTools
                ? 'border-emerald-200 dark:border-emerald-500/35'
                : 'border-slate-200 dark:border-slate-700/80 opacity-90'
            }`}
          >
            <div className="flex items-center gap-3.5 relative z-10 min-w-0">
              <div className="icon-3d-stage w-14 h-14 shrink-0">
                <Icon3DMegaphone className="w-12 h-12 lg:w-14 lg:h-14" />
              </div>
              <div className="space-y-0.5 min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <h3 className="text-[15px] font-extrabold text-slate-900 dark:text-white text-crisp group-hover:text-emerald-700 dark:group-hover:text-[#4ade80] transition-colors truncate">
                    Central de Divulgação
                  </h3>
                  {!permissions.canUseMarketingTools && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-black px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-400/35">
                      <Lock className="w-2.5 h-2.5" /> Revenda Pro
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-200 font-medium">
                  {permissions.canUseMarketingTools
                    ? 'Seletor multicanal, WhatsApp, E-mail, Redes, CSV e Tráfego Pago IA'
                    : 'Exclusivo do plano Revenda Pro para divulgar estoque em lote nos canais'}
                </p>
              </div>
            </div>
            {permissions.canUseMarketingTools ? (
              <ArrowRight className="w-5 h-5 text-emerald-600 dark:text-[#4ade80] group-hover:translate-x-1 transition-transform shrink-0 relative z-10" />
            ) : (
              <Lock className="w-4 h-4 text-emerald-600 dark:text-emerald-300 shrink-0 relative z-10" />
            )}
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
                <Icon3DCaminhoes className="w-12 h-12 lg:w-14 lg:h-14" />
              </div>
              <div className="space-y-0.5 min-w-0">
                <h3 className="text-[15px] font-extrabold text-slate-900 dark:text-white text-crisp group-hover:text-[#1d4ed8] dark:group-hover:text-[#fde047] transition-colors truncate">
                  Meus Anúncios
                </h3>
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
                <Icon3DCaminhoes className="w-12 h-12 lg:w-14 lg:h-14" />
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
              <Icon3DChat className="w-12 h-12 lg:w-14 lg:h-14" />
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
                className="w-12 h-12 lg:w-14 lg:h-14"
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

          {/* Category Filter Chips with highlight pulse & 3D icons */}
          <div className="space-y-2 pt-1">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-300">
              <Filter className="w-3.5 h-3.5 text-[#1877f2] dark:text-[#38bdf8]" />
              <span>Categorias Principais:</span>
            </div>
            <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Filtrar por categoria principal">
              <button
                type="button"
                role="tab"
                aria-selected={listingCategoryFilter === 'todos'}
                onClick={() => handleListingCategorySelect('todos')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                  listingCategoryFilter === 'todos'
                    ? 'bg-[#1877f2] text-white border-[#1877f2] shadow-sm category-filter-btn-active'
                    : 'bg-slate-50 dark:bg-[#050c1d] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-blue-500/25 hover:border-blue-400/60'
                }`}
              >
                <span>Todas</span>
                <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full tabular-nums ${
                  listingCategoryFilter === 'todos' ? 'bg-white/20 text-white' : 'bg-slate-200/80 dark:bg-blue-500/25 text-slate-700 dark:text-blue-300'
                }`}>
                  {quickCategoryCounts.todos}
                </span>
              </button>
              {VEHICLE_CATEGORIES.map((cat) => {
                const isSelected = listingCategoryFilter === cat.id;
                const count = quickCategoryCounts[cat.id] || 0;
                const iconKey = resolveCategoryIconKey(cat.id);
                return (
                  <button
                    key={cat.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    data-testid={`panel-quick-category-${cat.id}`}
                    onClick={() => handleListingCategorySelect(cat.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                      isSelected
                        ? 'bg-[#1877f2] text-white border-[#1877f2] shadow-sm category-filter-btn-active'
                        : 'bg-slate-50 dark:bg-[#050c1d] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-blue-500/25 hover:border-blue-400/60'
                    }`}
                  >
                    <span className="w-4 h-4 flex items-center justify-center shrink-0">
                      <DynamicSiteIcon iconKey={iconKey} preset="compact" className="w-4 h-4 object-contain" />
                    </span>
                    <span>{cat.label}</span>
                    <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full tabular-nums ${
                      isSelected ? 'bg-white/20 text-white' : count > 0 ? 'bg-blue-100 dark:bg-blue-500/30 text-[#1d4ed8] dark:text-[#38bdf8]' : 'bg-slate-200/60 dark:bg-slate-800 text-slate-400'
                    }`}>
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
            {activeQuickCategoryMeta && (
              <div
                data-testid="panel-quick-active-category-strip"
                className="flex items-center justify-between gap-3 px-3.5 py-2 rounded-xl bg-blue-50/80 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-500/30 text-xs text-[#1d4ed8] dark:text-[#38bdf8] category-badge-pop"
              >
                <div className="flex items-center gap-2">
                  <span className="w-4 h-4 flex items-center justify-center shrink-0">
                    <DynamicSiteIcon iconKey={resolveCategoryIconKey(activeQuickCategoryMeta.id)} preset="compact" className="w-4 h-4 object-contain" />
                  </span>
                  <span className="font-extrabold">
                    Exibindo apenas {activeQuickCategoryMeta.label} ({filteredMyTrucks.length} anúncio{filteredMyTrucks.length === 1 ? '' : 's'})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleListingCategorySelect('todos')}
                  className="text-[11px] font-bold underline hover:no-underline cursor-pointer"
                >
                  Limpar
                </button>
              </div>
            )}
          </div>

          {filteredMyTrucks.length === 0 ? (
            <div className="bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/20 rounded-2xl p-8 text-center space-y-3 category-filter-item-enter">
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
            <div key={listingHighlightKey || `${listingCategoryFilter}-${listingStatusFilter}`} className="space-y-3">
              {filteredMyTrucks.map((truck, idx) => {
                const img =
                  truck.imagens?.[0]?.image_url ||
                  '/src/assets/images/truck_actros_white_1794670547112.jpg';
                const negStatus = getEffectiveNegotiationStatus(truck);
                const categoryLabel = getCategoryDisplayLabel(truck.perfil);
                return (
                  <div
                    key={truck.id}
                    data-testid={`panel-quick-truck-row-${truck.id}`}
                    style={{ animationDelay: `${Math.min(idx, 8) * 35}ms` }}
                    className={`bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/25 rounded-2xl p-4 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 category-filter-item-enter ${
                      listingHighlightKey ? 'category-highlight-pulse-active' : ''
                    } transition-all`}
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
                          <span className="bg-slate-200/70 dark:bg-blue-500/15 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-blue-500/30 text-[10px] font-bold px-2 py-0.5 rounded-full inline-flex items-center gap-1">
                            <DynamicSiteIcon iconKey={resolveCategoryIconKey(truck.perfil)} preset="compact" className="w-3.5 h-3.5 object-contain inline-block" />
                            <span>{categoryLabel}</span>
                          </span>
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
                          {truck.preco > 0 ? formatBRL(truck.preco) : 'Valor a consultar'} ·{' '}
                          <span className="text-slate-500 dark:text-slate-400 font-semibold">
                            {truck.cidade}/{truck.estado}
                          </span>
                        </div>
                        {truck.status_publicacao === 'aprovado' && !truck.vendido && (() => {
                          const cycle = getNextRepublishInfo(truck);
                          const lastDate = cycle.lastBumpIso
                            ? new Date(cycle.lastBumpIso).toLocaleDateString('pt-BR')
                            : null;
                          return (
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5 pt-0.5">
                              <RefreshCw className="w-3 h-3 text-[#1877f2] dark:text-[#38bdf8] shrink-0" />
                              <span>
                                {lastDate ? `Último topo: ${lastDate}` : 'Ciclo automático de 7 dias'} ·{' '}
                                {cycle.daysUntilNextBump === 0
                                  ? 'Próximo topo em breve'
                                  : `Próximo topo automático em ${cycle.daysUntilNextBump} ${cycle.daysUntilNextBump === 1 ? 'dia' : 'dias'}`}
                              </span>
                            </div>
                          );
                        })()}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto justify-start lg:justify-end">

                      <button
                        type="button"
                        data-testid={`panel-quick-ficha-pdf-${truck.id}`}
                        onClick={() =>
                          permissions.canDownloadPdfReports
                            ? setDatasheetTruck(truck)
                            : openUpgradePrompt('Destaque VIP Ouro')
                        }
                        className="px-3 py-2 rounded-xl text-xs font-extrabold bg-indigo-50 dark:bg-indigo-500/20 hover:bg-indigo-100 dark:hover:bg-indigo-500/30 border border-indigo-200 dark:border-indigo-400/40 text-indigo-700 dark:text-indigo-200 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        {permissions.canDownloadPdfReports ? (
                          <FileText className="w-3.5 h-3.5" />
                        ) : (
                          <Lock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-300" />
                        )}{' '}
                        Ficha PDF
                      </button>

                      <button
                        type="button"
                        data-testid={`panel-quick-edit-${truck.id}`}
                        onClick={() => setEditingTruck(truck)}
                        className="px-3 py-2 rounded-xl text-xs font-bold bg-white dark:bg-[#0b162f] hover:bg-blue-50 dark:hover:bg-blue-600/25 border border-slate-300 dark:border-blue-500/35 text-[#1877f2] dark:text-[#38bdf8] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <Edit3 className="w-3.5 h-3.5" />{' '}
                        {truck.status_publicacao === 'reprovado' ? 'Corrigir e reenviar' : 'Editar'}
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
                        <span>{truck.reservado ? 'Cancelar reserva' : 'Reservado'}</span>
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
                        {truck.vendido ? 'Reabrir anúncio' : 'Vendido'}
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
              <Icon3DStore className="w-12 h-12 lg:w-14 lg:h-14" />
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

      {/* Meu Perfil, Foto, Conta Google & Redes Sociais */}
      {(activeTab === 'inicio' || activeTab === 'perfil') && (
        <UserProfilePanel defaultEditing={activeTab === 'perfil'} />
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
                    {t.titulo} ({t.ano_modelo}) · {t.preco > 0 ? formatBRL(t.preco) : 'Valor a consultar'}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div
          className={`grid grid-cols-1 gap-5 ${
            permissions.canPublishListings
              ? 'md:grid-cols-2 lg:grid-cols-3'
              : 'md:grid-cols-1 max-w-md'
          }`}
        >
          {permissions.canPublishListings && (
            <button
              type="button"
              data-testid="panel-menu-compactar-fotos"
              onClick={() =>
                permissions.canUseBulkTools
                  ? setShowPhotoCompressorModal(true)
                  : openUpgradePrompt('Destaque VIP Ouro')
              }
              className="btn-modern-cat text-left bg-white dark:bg-[#0b162f] p-5 rounded-3xl border border-slate-200 dark:border-blue-500/35 hover:border-[#1877f2] dark:hover:border-[#60a5fa] shadow-sm flex items-center justify-between gap-3 group cursor-pointer transition-colors"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-600/20 border border-blue-200 dark:border-blue-500/35 flex items-center justify-center shrink-0">
                  <ImageDown className="w-6 h-6 text-[#1877f2] dark:text-[#38bdf8]" />
                </div>
                <div className="space-y-0.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h3 className="text-[15px] font-extrabold text-slate-900 dark:text-white group-hover:text-[#1877f2] dark:group-hover:text-[#38bdf8] transition-colors truncate">
                      Redimensionar & Compactar Fotos
                    </h3>
                    {!permissions.canUseBulkTools && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-black px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-400/35">
                        <Lock className="w-2.5 h-2.5" /> Destaque VIP
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 font-medium">
                    960px, 1280px ou 1600px HD antes do envio
                  </p>
                </div>
              </div>
              {permissions.canUseBulkTools ? (
                <ArrowRight className="w-5 h-5 text-slate-500 dark:text-slate-300 group-hover:text-[#1877f2] dark:group-hover:text-[#38bdf8] group-hover:translate-x-1 transition-transform shrink-0" />
              ) : (
                <Lock className="w-4 h-4 text-amber-600 dark:text-amber-300 shrink-0" />
              )}
            </button>
          )}
          {permissions.canPublishListings && (
            <button
              type="button"
              data-testid="panel-menu-extrair-facebook"
              onClick={() =>
                permissions.canUseBulkTools
                  ? setShowFacebookExtractorModal(true)
                  : openUpgradePrompt('Destaque VIP Ouro')
              }
              className="btn-modern-cat text-left bg-white dark:bg-[#0b162f] p-5 rounded-3xl border border-slate-200 dark:border-[#1877f2]/45 hover:border-[#1877f2] dark:hover:border-[#60a5fa] shadow-sm flex items-center justify-between gap-3 group cursor-pointer transition-colors"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-[#1877f2]/20 border border-blue-200 dark:border-[#1877f2]/45 flex items-center justify-center shrink-0">
                  <Facebook className="w-6 h-6 text-[#1877f2] dark:text-[#60a5fa]" />
                </div>
                <div className="space-y-0.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h3 className="text-[15px] font-extrabold text-slate-900 dark:text-white group-hover:text-[#1877f2] dark:group-hover:text-[#60a5fa] transition-colors truncate">
                      Extrair do Facebook
                    </h3>
                    {!permissions.canUseBulkTools && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-black px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-400/35">
                        <Lock className="w-2.5 h-2.5" /> Destaque VIP
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 font-medium">
                    Link, texto em lote ou print com IA
                  </p>
                </div>
              </div>
              {permissions.canUseBulkTools ? (
                <ArrowRight className="w-5 h-5 text-slate-500 dark:text-slate-300 group-hover:text-[#1877f2] dark:group-hover:text-[#60a5fa] group-hover:translate-x-1 transition-transform shrink-0" />
              ) : (
                <Lock className="w-4 h-4 text-amber-600 dark:text-amber-300 shrink-0" />
              )}
            </button>
          )}
          {permissions.canPublishListings && (
            <button
              type="button"
              data-testid="panel-menu-ficha-tecnica"
              onClick={() => {
                if (!permissions.canIssueSalesDocuments) {
                  openUpgradePrompt('Destaque VIP Ouro');
                  return;
                }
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
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h3 className="text-[15px] font-extrabold text-slate-900 dark:text-white group-hover:text-indigo-700 dark:group-hover:text-indigo-300 transition-colors truncate">
                      Ficha Técnica (PDF A4)
                    </h3>
                    {!permissions.canIssueSalesDocuments && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-black px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-400/35">
                        <Lock className="w-2.5 h-2.5" /> Destaque VIP
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 font-medium">
                    Fotos, fontes personalizáveis e ficha sem link do anúncio
                  </p>
                </div>
              </div>
              {permissions.canIssueSalesDocuments ? (
                <ArrowRight className="w-5 h-5 text-slate-500 dark:text-slate-300 group-hover:text-indigo-700 dark:group-hover:text-indigo-300 group-hover:translate-x-1 transition-transform shrink-0" />
              ) : (
                <Lock className="w-4 h-4 text-amber-600 dark:text-amber-300 shrink-0" />
              )}
            </button>
          )}
          {permissions.canPublishListings && (
            <button
              type="button"
              data-testid="panel-menu-recibo"
              onClick={() => {
                if (!permissions.canIssueSalesDocuments) {
                  openUpgradePrompt('Destaque VIP Ouro');
                  return;
                }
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
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h3 className="text-[15px] font-extrabold text-slate-900 dark:text-white group-hover:text-emerald-700 dark:group-hover:text-[#4ade80] transition-colors truncate">
                      Recibo de Compra e Venda
                    </h3>
                    {!permissions.canIssueSalesDocuments && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-black px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-400/35">
                        <Lock className="w-2.5 h-2.5" /> Destaque VIP
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 font-medium">
                    Gerar recibo preenchido em PDF
                  </p>
                </div>
              </div>
              {permissions.canIssueSalesDocuments ? (
                <ArrowRight className="w-5 h-5 text-slate-500 dark:text-slate-300 group-hover:text-emerald-700 dark:group-hover:text-[#4ade80] group-hover:translate-x-1 transition-transform shrink-0" />
              ) : (
                <Lock className="w-4 h-4 text-amber-600 dark:text-amber-300 shrink-0" />
              )}
            </button>
          )}

          {permissions.canPublishListings && (
            <button
              type="button"
              data-testid="panel-menu-contrato"
              onClick={() => {
                if (!permissions.canIssueSalesDocuments) {
                  openUpgradePrompt('Destaque VIP Ouro');
                  return;
                }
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
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h3 className="text-[15px] font-extrabold text-slate-900 dark:text-white group-hover:text-amber-700 dark:group-hover:text-[#fde047] transition-colors truncate">
                      Contrato de Compra e Venda
                    </h3>
                    {!permissions.canIssueSalesDocuments && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-black px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-400/35">
                        <Lock className="w-2.5 h-2.5" /> Destaque VIP
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 font-medium">
                    Contrato formal, salvamento e PDF
                  </p>
                </div>
              </div>
              {permissions.canIssueSalesDocuments ? (
                <ArrowRight className="w-5 h-5 text-slate-500 dark:text-slate-300 group-hover:text-amber-700 dark:group-hover:text-[#fde047] group-hover:translate-x-1 transition-transform shrink-0" />
              ) : (
                <Lock className="w-4 h-4 text-amber-600 dark:text-amber-300 shrink-0" />
              )}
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
          onSave={(id, updates) => {
            const extra =
              editingTruck.status_publicacao === 'reprovado'
                ? ({ resubmit_for_review: true } as Partial<TruckItem>)
                : {};
            updateTruck(id, { ...updates, ...extra });
          }}
          onClose={() => setEditingTruck(null)}
        />
      )}

      {showVerificationModal && currentUser && (
        <AccountVerificationModal
          user={currentUser}
          onVerified={(updated) => {
            applyVerifiedUserProfile(updated);
            showToast('Cadastro conferido com sucesso! Selo ativado nos seus anúncios.', 'success');
            if (activeRoute.includes('verificar_cadastro=1')) {
              navigate('/painel', { skipClickTracking: true });
            }
          }}
          onClose={() => {
            setShowVerificationModal(false);
            if (activeRoute.includes('verificar_cadastro=1')) {
              navigate('/painel', { skipClickTracking: true });
            }
          }}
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
      {showCleanupModal && (
        <BrowserCacheCleanupModal
          onClose={() => setShowCleanupModal(false)}
          onCleanupComplete={(report) =>
            showToast(
              `Limpeza concluída: ${report.deletedIndexedDbNames.length} IndexedDB e ${report.removedLocalStorageKeys.length} chave(s) removidas.`,
              'success'
            )
          }
        />
      )}
      {showPhotoCompressorModal && (
        <TruckPhotoCompressorModal
          onClose={() => setShowPhotoCompressorModal(false)}
        />
      )}
    </div>
  );
};
