import React, { useState, useEffect, useCallback, useMemo, Suspense, lazy } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { Header } from './components/Header';
import { Navbar } from './components/Navbar';
import { NavigationBackBar } from './components/NavigationBackBar';
import { AdminWorkspaceBar } from './components/AdminWorkspaceBar';
import { GestureNavigationLayer } from './components/GestureNavigationLayer';
import { Footer } from './components/Footer';
import { MobileBottomNav } from './components/MobileBottomNav';
import { ToastContainer } from './components/ToastContainer';
import { OfflineIndicator } from './components/OfflineIndicator';
import { Megaphone, X, Lock, ShieldAlert, LogIn, UserPlus, ArrowLeft, Crown } from 'lucide-react';
import { routeLoaders, scheduleIdleRoutePrefetch } from './utils/routePrefetch';
import { checkRouteAccess } from './utils/accessControl';
import { RouteLoadingSkeleton } from './components/PageSkeleton';
import { applyDynamicSeoMeta, resolveRouteSeoMeta } from './utils/dynamicSeo';
import {
  normalizePortalSeoConfig,
  type PortalSeoConfig,
} from './utils/seoConfig';
import { COOKIE_CONSENT_EVENT, ensureAdSenseScriptLoaded } from './utils/adSenseLoader';
import { isValidAdSlotId, isValidPublisherId } from './utils/adSenseSlots';
import { DetailPrerenderBoundary } from './components/DetailPrerenderBoundary';
import { findTruckBySlugOrId } from './utils/smartShare';
import { shouldShowCategoryNavbar } from './utils/workspaceChrome';



// Keep Home eager for fastest initial paint; lazy-load all other routes on demand
import { Home } from './pages/Home';

const ListingsPage = lazy(() => routeLoaders.listings().then((m) => ({ default: m.ListingsPage })));
const DetailPage = lazy(() => routeLoaders.detail().then((m) => ({ default: m.DetailPage })));
const PublishPage = lazy(() => routeLoaders.publish().then((m) => ({ default: m.PublishPage })));
const PlanosPage = lazy(() => routeLoaders.planos().then((m) => ({ default: m.PlanosPage })));
const MapPage = lazy(() => routeLoaders.map().then((m) => ({ default: m.MapPage })));
const FreightCalculatorPage = lazy(() =>
  routeLoaders.frete().then((m) => ({ default: m.FreightCalculatorPage }))
);
const CommercialVideoPage = lazy(() =>
  routeLoaders['commercial-video']().then((m) => ({ default: m.CommercialVideoPage }))
);
const PartnerDirectoryPage = lazy(() =>
  routeLoaders.partners().then((m) => ({ default: m.PartnerDirectoryPage }))
);
const LoginPage = lazy(() => routeLoaders.login().then((m) => ({ default: m.LoginPage })));
const RegisterPage = lazy(() => routeLoaders.register().then((m) => ({ default: m.RegisterPage })));
const PanelPage = lazy(() => routeLoaders.panel().then((m) => ({ default: m.PanelPage })));
const PanelAnunciosPage = lazy(() =>
  routeLoaders['panel-anuncios']().then((m) => ({ default: m.PanelAnunciosPage }))
);
const PanelAiImageLabPage = lazy(() =>
  routeLoaders['panel-estudio-ia']().then((m) => ({ default: m.PanelAiImageLabPage }))
);
const PanelMensagensPage = lazy(() =>
  routeLoaders['panel-mensagens']().then((m) => ({ default: m.PanelMensagensPage }))
);
const PanelFavoritosPage = lazy(() =>
  routeLoaders['panel-favoritos']().then((m) => ({ default: m.PanelFavoritosPage }))
);
const AdminDashboard = lazy(() => routeLoaders.admin().then((m) => ({ default: m.AdminDashboard })));
const AdminIntelligencePage = lazy(() =>
  routeLoaders['admin-inteligencia']().then((m) => ({ default: m.AdminIntelligencePage }))
);
const AdminPendentes = lazy(() => routeLoaders['admin-pendentes']().then((m) => ({ default: m.AdminPendentes })));
const AdminAssistente = lazy(() => routeLoaders['admin-assistente']().then((m) => ({ default: m.AdminAssistente })));
const AdminDesenvolvedor = lazy(() =>
  routeLoaders['admin-desenvolvedor']().then((m) => ({ default: m.AdminDesenvolvedor }))
);
const AdminDivulgacao = lazy(() => routeLoaders['admin-divulgacao']().then((m) => ({ default: m.AdminDivulgacao })));
const AdminPublicidade = lazy(() =>
  routeLoaders['admin-publicidade']().then((m) => ({ default: m.AdminPublicidade }))
);
const AdminCartaAvaliacao = lazy(() =>
  routeLoaders['admin-carta-avaliacao']().then((m) => ({ default: m.AdminCartaAvaliacao }))
);
const AdminPdfsPage = lazy(() =>
  routeLoaders['admin-pdfs']().then((m) => ({ default: m.AdminPdfsPage }))
);
const AdminGuiaVideoPage = lazy(() =>
  routeLoaders['admin-guia-video']().then((m) => ({ default: m.AdminGuiaVideoPage }))
);
const AdminPropostaRevendas = lazy(() =>
  import('./pages/AdminPropostaRevendas').then((m) => ({ default: m.AdminPropostaRevendas }))
);
const AdminPlanosPage = lazy(() =>
  routeLoaders['admin-planos']().then((m) => ({ default: m.AdminPlanosPage }))
);
const AdminDenunciasPage = lazy(() =>
  import('./pages/AdminDenunciasPage').then((m) => ({ default: m.AdminDenunciasPage }))
);
const AdminSeoPage = lazy(() =>
  routeLoaders['admin-seo']().then((m) => ({ default: m.AdminSeoPage }))
);
const AdminAnunciosPage = lazy(() =>
  routeLoaders['admin-tools']().then((m) => ({ default: m.AdminAnunciosPage }))
);
const AdminUsuariosPage = lazy(() =>
  routeLoaders['admin-tools']().then((m) => ({ default: m.AdminUsuariosPage }))
);
const AdminMetricasPage = lazy(() =>
  routeLoaders['admin-tools']().then((m) => ({ default: m.AdminMetricasPage }))
);
const AdminAparenciaPage = lazy(() =>
  routeLoaders['admin-tools']().then((m) => ({ default: m.AdminAparenciaPage }))
);
const AdminSegurancaPage = lazy(() =>
  routeLoaders['admin-tools']().then((m) => ({ default: m.AdminSegurancaPage }))
);
const InstitutionalPage = lazy(() =>
  routeLoaders.institutional().then((m) => ({ default: m.InstitutionalPage }))
);
const PublicDocumentFillPage = lazy(() =>
  import('./pages/PublicDocumentFillPage').then((m) => ({ default: m.PublicDocumentFillPage }))
);

// Route-aware skeleton fallback replaces the generic spinner during lazy page loading

const RouterContent: React.FC = () => {
  const {
    activeRoute,
    navigate,
    syncFromPopState,
    showToast,
    globalBanner,
    adSenseConfig,
    currentUser,
    userRole,
    permissions,
    switchRole,
    trucks,
    users,
    siteSettings,
  } = useApp();
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [expandedCategoriesPath, setExpandedCategoriesPath] = useState<string | null>(null);
  const [portalSeoConfig, setPortalSeoConfig] = useState<PortalSeoConfig | null>(null);
  const [cookiesAccepted, setCookiesAccepted] = useState(
    () => localStorage.getItem('cv_cookie_consent') === 'true'
  );
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  useEffect(() => {
    const onMapsQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onMapsQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onMapsQuotaExceeded);
  }, []);

  useEffect(() => {
    setBannerDismissed(false);
  }, [globalBanner.updated_at, globalBanner.ativo]);

  useEffect(() => {
    const handlePopState = (event: PopStateEvent) => {
      syncFromPopState(window.location.pathname + window.location.search, event.state);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [syncFromPopState]);

  // Capture real incoming UTM campaign visits (Meta, Telegram, Fila Manual, Google, etc.)
  useEffect(() => {
    const route = activeRoute || window.location.pathname + window.location.search;
    const qIdx = route.indexOf('?');
    const search = qIdx >= 0 ? route.slice(qIdx) : window.location.search;
    const path = qIdx >= 0 ? route.slice(0, qIdx) : window.location.pathname;
    if (search && search.includes('utm_source=')) {
      void import('./services/multichannelService').then((m) =>
        m.captureUtmVisitFromUrl(search, path)
      );
    }
  }, [activeRoute]);

  // Warm routes dynamically using historical user click-rate weights + role permissions
  useEffect(() => {
    const cleanPath = (activeRoute || window.location.pathname).split('?')[0];
    return scheduleIdleRoutePrefetch({
      currentPath: cleanPath,
      isAuthenticated: permissions.isAuthenticated,
      canPublishListings: permissions.canPublishListings,
      canAccessAdmin: permissions.canAccessAdmin,
      isRevenda: permissions.mode === 'revenda',
    });
  }, [
    permissions.isAuthenticated,
    permissions.canPublishListings,
    permissions.canAccessAdmin,
    permissions.mode,
  ]);

  // Load Google AdSense async script once globally when enabled, valid, and LGPD consent is satisfied
  useEffect(() => {
    if (!adSenseConfig.habilitado) return;
    if (!isValidPublisherId(adSenseConfig.publisherId)) return;
    if (adSenseConfig.respeitarCookies && !cookiesAccepted) return;

    const hasLiveSlot = adSenseConfig.slots.some(
      (slot) => slot.ativo && isValidAdSlotId(slot.slotId)
    );
    if (!adSenseConfig.autoAds && !hasLiveSlot) return;

    void ensureAdSenseScriptLoaded(adSenseConfig.publisherId);
  }, [adSenseConfig, cookiesAccepted]);

  const handleAcceptCookies = useCallback(() => {
    localStorage.setItem('cv_cookie_consent', 'true');
    setCookiesAccepted(true);
    window.dispatchEvent(new Event(COOKIE_CONSENT_EVENT));
  }, []);

  const rawRoute = activeRoute || window.location.pathname + window.location.search;
  const currentPath = rawRoute.split('?')[0];
  const routeAccess = checkRouteAccess(currentPath, currentUser, userRole);

  const categoriesExpanded = expandedCategoriesPath === currentPath;
  const showCategoryNavbar = shouldShowCategoryNavbar({
    pathname: currentPath,
    isAuthenticated: Boolean(currentUser),
    canAccessAdmin: Boolean(permissions.canAccessAdmin),
    categoriesExpanded,
  });

  const handleToggleCategories = useCallback(() => {
    setExpandedCategoriesPath((prev) => (prev === currentPath ? null : currentPath));
  }, [currentPath]);

  const handleCollapseCategories = useCallback(() => {
    setExpandedCategoriesPath(null);
  }, []);

  // Only subscribe SEO updates to the active detail truck when on /caminhoes/:id
  const activeDetailTruck = useMemo(() => {
    if (!currentPath.startsWith('/caminhoes/')) return null;
    const id = currentPath.split('/')[2];
    return id ? findTruckBySlugOrId(trucks, id) ?? null : null;
  }, [currentPath, trucks]);

  // Hydrate persisted SEO/OpenGraph config from server and listen for live admin updates
  useEffect(() => {
    let active = true;
    fetch('/api/seo/config', { headers: { Accept: 'application/json' } })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data?.config) {
          setPortalSeoConfig(normalizePortalSeoConfig(data.config));
        }
      })
      .catch(() => {
        // Non-fatal; default dynamic SEO remains active
      });

    const onUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent<Partial<PortalSeoConfig>>).detail;
      if (detail && typeof detail === 'object') {
        setPortalSeoConfig(normalizePortalSeoConfig(detail));
      }
    };
    window.addEventListener('portal-seo-config-updated', onUpdated);
    return () => {
      active = false;
      window.removeEventListener('portal-seo-config-updated', onUpdated);
    };
  }, []);

  // Dynamic SEO engine: deferred to browser idle time so navigation and catalog sync stay 60fps
  useEffect(() => {
    const run = () => {
      const origin = typeof window !== 'undefined' ? window.location.origin : 'https://caminhoesavenda.com';
      const seoMeta = resolveRouteSeoMeta(rawRoute, {
        origin,
        trucks: activeDetailTruck ? [activeDetailTruck] : [],
        siteSettings,
        seoConfig: portalSeoConfig,
      });
      applyDynamicSeoMeta(seoMeta);
    };
    const w = typeof window !== 'undefined' ? (window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    }) : null;
    if (w?.requestIdleCallback) {
      const id = w.requestIdleCallback(run, { timeout: 600 });
      return () => w.cancelIdleCallback?.(id);
    }
    const timer = setTimeout(run, 0);
    return () => clearTimeout(timer);
  }, [rawRoute, activeDetailTruck, siteSettings, portalSeoConfig]);

  // Automatic redirect for authenticated routes (e.g., /painel/anuncios -> /login),
  // waiting briefly so cookie session restoration finishes on full page reload.
  useEffect(() => {
    if (!routeAccess.allowed && routeAccess.redirectTo) {
      const targetUrl = routeAccess.redirectTo;
      const timer = window.setTimeout(() => {
        showToast('Faça login na sua conta para gerenciar seus anúncios.', 'warning');
        navigate(targetUrl, { skipClickTracking: true });
      }, 300);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [routeAccess, navigate, showToast]);

  const renderPage = () => {
    if (!routeAccess.allowed) {
      if (routeAccess.redirectTo) {
        return (
          <div
            data-testid="route-redirecting"
            role="status"
            className="max-w-xl mx-auto px-4 py-16 text-center space-y-3 text-slate-300"
          >
            <div className="w-8 h-8 mx-auto rounded-full border-3 border-blue-500/30 border-t-[#38bdf8] animate-spin" />
            <p className="text-xs font-bold">Redirecionando para a página de login...</p>
          </div>
        );
      }

      return (
        <div
          data-testid="route-access-guard"
          className="max-w-xl mx-auto px-4 py-16"
        >
          <div className="bg-white dark:bg-[#09132b] border border-slate-200 dark:border-blue-500/35 rounded-3xl p-8 text-center space-y-5 shadow-xl dark:shadow-2xl">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-blue-50 dark:bg-blue-600/20 border border-blue-200 dark:border-blue-400/35 flex items-center justify-center">
              {routeAccess.reason === 'unauthenticated' ? (
                <Lock className="w-7 h-7 text-[#1d4ed8] dark:text-[#38bdf8]" />
              ) : routeAccess.reason === 'plan_required' ? (
                <Crown className="w-7 h-7 text-amber-600 dark:text-[#fde047]" />
              ) : (
                <ShieldAlert className="w-7 h-7 text-amber-600 dark:text-[#fde047]" />
              )}
            </div>
            <div className="space-y-2">
              <span className="inline-block text-[11px] font-extrabold uppercase tracking-wider px-2.5 py-1 rounded-md bg-blue-50 dark:bg-blue-950/80 border border-blue-200 dark:border-blue-500/30 text-[#1d4ed8] dark:text-[#38bdf8]">
                {routeAccess.reason === 'plan_required'
                  ? `Plano necessário: ${routeAccess.requiredRolesLabel}`
                  : `Perfil necessário: ${routeAccess.requiredRolesLabel}`}
              </span>
              <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">{routeAccess.title}</h1>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {routeAccess.description}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              {import.meta.env.DEV && currentPath.startsWith('/admin') && (
                <button
                  type="button"
                  data-testid="quick-unlock-admin-btn"
                  onClick={() => switchRole('admin')}
                  className="px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer shadow-lg"
                >
                  Liberar Acesso Admin Agora
                </button>
              )}
              {routeAccess.reason === 'unauthenticated' ? (
                <>
                  <button
                    type="button"
                    onClick={() => navigate(`/login?redirect=${encodeURIComponent(currentPath)}`)}
                    className="px-5 py-3 rounded-xl bg-[#1877f2] hover:bg-[#1465d1] text-white text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer shadow-lg"
                  >
                    <LogIn className="w-4 h-4" /> Entrar na Conta
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/cadastro')}
                    className="px-5 py-3 rounded-xl bg-[#25d366] hover:bg-[#1fb858] text-white text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer shadow-lg"
                  >
                    <UserPlus className="w-4 h-4" /> Criar Conta Grátis
                  </button>
                </>
              ) : routeAccess.reason === 'plan_required' ? (
                <>
                  <button
                    type="button"
                    data-testid="route-guard-upgrade-btn"
                    onClick={() => navigate('/planos')}
                    className="px-5 py-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-black inline-flex items-center gap-2 cursor-pointer shadow-lg"
                  >
                    <Crown className="w-4 h-4" /> Ver Planos Disponíveis
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/painel')}
                    className="px-5 py-3 rounded-xl bg-[#1877f2] hover:bg-[#1465d1] text-white text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer shadow-lg"
                  >
                    <ArrowLeft className="w-4 h-4" /> Voltar ao Meu Painel
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => navigate('/painel')}
                  className="px-5 py-3 rounded-xl bg-[#1877f2] hover:bg-[#1465d1] text-white text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer shadow-lg"
                >
                  <ArrowLeft className="w-4 h-4" /> Voltar ao Meu Painel
                </button>
              )}
              <button
                type="button"
                onClick={() => navigate('/')}
                className="px-4 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#050c1d] dark:hover:bg-slate-800 border border-slate-200 dark:border-blue-500/30 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
              >
                Ir para o Início
              </button>
            </div>
          </div>
        </div>
      );
    }

    if (currentPath === '/') return <Home />;
    if (currentPath.startsWith('/caminhoes/')) {
      const id = currentPath.split('/')[2];
      return <DetailPage truckId={id} />;
    }
    if (
      currentPath === '/caminhoes' ||
      currentPath === '/carretas' ||
      currentPath === '/implementos' ||
      currentPath === '/onibus' ||
      currentPath === '/utilitarios' ||
      currentPath === '/maquinas' ||
      currentPath === '/agricola' ||
      currentPath === '/pecas'
    ) {
      return <ListingsPage />;
    }
    if (currentPath === '/anunciar') return <PublishPage />;
    if (currentPath === '/planos') return <PlanosPage />;
    if (currentPath === '/mapa') return <MapPage />;
    if (currentPath === '/frete' || currentPath === '/calculadora-frete') {
      return <FreightCalculatorPage />;
    }
    if (currentPath === '/video-comercial' || currentPath === '/comercial') {
      return <CommercialVideoPage />;
    }
    if (currentPath === '/parcerias/revendas' || currentPath === '/admin/revendas') return <PartnerDirectoryPage />;
    if (currentPath === '/login') return <LoginPage />;
    if (currentPath === '/cadastro') return <RegisterPage />;
    if (currentPath === '/painel') return <PanelPage />;
    if (currentPath === '/painel/anuncios') return <PanelAnunciosPage />;
    if (
      currentPath === '/painel/estudio-ia' ||
      currentPath === '/laboratorio-ia' ||
      currentPath === '/painel/artes' ||
      currentPath === '/estudio-artes' ||
      currentPath === '/artes-reels' ||
      currentPath === '/animar-video'
    ) {
      return <PanelAiImageLabPage />;
    }
    if (currentPath === '/painel/divulgacao') return <AdminDivulgacao mode="panel" />;
    if (currentPath === '/painel/mensagens') return <PanelMensagensPage />;
    if (currentPath === '/painel/favoritos') return <PanelFavoritosPage />;
    if (currentPath === '/admin') return <AdminDashboard />;
    if (currentPath === '/admin/inteligencia') return <AdminIntelligencePage />;
    if (currentPath === '/admin/pendentes') return <AdminPendentes />;
    if (currentPath === '/admin/anuncios') return <AdminAnunciosPage />;
    if (currentPath === '/admin/denuncias') return <AdminDenunciasPage />;
    if (currentPath === '/admin/usuarios') return <AdminUsuariosPage />;
    if (currentPath === '/admin/metricas') return <AdminMetricasPage />;
    if (currentPath === '/admin/aparencia') return <AdminAparenciaPage />;
    if (currentPath === '/admin/seguranca') return <AdminSegurancaPage />;
    if (currentPath === '/admin/assistente') return <AdminAssistente />;
    if (currentPath === '/admin/desenvolvedor') return <AdminDesenvolvedor />;
    if (currentPath === '/admin/divulgacao') return <AdminDivulgacao />;
    if (currentPath === '/admin/publicidade') return <AdminPublicidade />;
    if (currentPath === '/admin/pdfs') return <AdminPdfsPage />;
    if (currentPath === '/admin/guia-video') return <AdminGuiaVideoPage />;
    if (currentPath === '/admin/carta-avaliacao') return <AdminCartaAvaliacao />;
    if (currentPath === '/admin/proposta-revendas') {
      return <AdminPropostaRevendas />;
    }
    if (currentPath === '/admin/planos') {
      return <AdminPlanosPage />;
    }
    if (currentPath === '/admin/seo') {
      return <AdminSeoPage />;
    }
    if (currentPath.startsWith('/preencher-documento/')) {
      const token = currentPath.split('/')[2] || '';
      return <PublicDocumentFillPage token={decodeURIComponent(token)} />;
    }
    if (currentPath.startsWith('/institucional/')) {
      const sub = currentPath.split('/')[2];
      return <InstitutionalPage subpage={sub} />;
    }
    return <Home />;
  };

  const bannerThemeClass =
    globalBanner.tema === 'verde'
      ? 'bg-emerald-700 text-white border-emerald-500/40'
      : globalBanner.tema === 'dourado'
        ? 'bg-amber-400 text-slate-950 border-amber-300'
        : 'bg-[#1d4ed8] text-white border-blue-400/40';

  return (
    <div className="flex flex-col min-h-screen w-full min-w-0 overflow-x-clip bg-white text-slate-900 dark:bg-[#040a18] dark:text-white transition-colors duration-150">
      {mapsQuotaExceeded && (
        <div
          role="alert"
          className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm"
        >
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}
      <Header />
      {globalBanner.ativo && !bannerDismissed && (
        <div
          role="region"
          aria-label="Aviso promocional do portal"
          className={`border-b py-2 ${bannerThemeClass}`}
        >
          <div className="site-container flex flex-wrap items-center justify-between gap-3 text-xs font-bold">
            <div className="flex items-center gap-2">
              <Megaphone className="w-4 h-4 shrink-0" />
              <span>{globalBanner.titulo}</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => navigate(globalBanner.ctaRota || '/caminhoes')}
                className={`px-3 py-1 rounded-lg font-extrabold cursor-pointer transition-colors whitespace-nowrap ${
                  globalBanner.tema === 'dourado'
                    ? 'bg-slate-950 text-white hover:bg-slate-800'
                    : 'bg-white text-slate-950 hover:bg-slate-100'
                }`}
              >
                {globalBanner.ctaTexto || 'Ver Ofertas'}
              </button>
              <button
                type="button"
                onClick={() => setBannerDismissed(true)}
                aria-label="Fechar aviso promocional"
                className="p-1 rounded-md hover:bg-black/15 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}
      {!currentUser && showCategoryNavbar && (
        <div
          className={
            currentPath.startsWith('/caminhoes/') && currentPath !== '/caminhoes/'
              ? 'hidden md:block'
              : undefined
          }
        >
          <Navbar />
        </div>
      )}
      {currentPath !== '/' && (
        <NavigationBackBar
          categoriesExpanded={categoriesExpanded}
          onToggleCategories={handleToggleCategories}
        />
      )}
      {Boolean(currentUser) && showCategoryNavbar && (
        <Navbar onCollapse={handleCollapseCategories} />
      )}
      {permissions.canAccessAdmin &&
        currentPath.startsWith('/admin') &&
        currentPath !== '/admin' && <AdminWorkspaceBar />}
      <main className="flex-1 min-w-0 w-full">
        <Suspense fallback={<RouteLoadingSkeleton pathname={currentPath} />}>{renderPage()}</Suspense>
      </main>
      <Footer cookiesAccepted={cookiesAccepted} onAcceptCookies={handleAcceptCookies} />
      <div className="h-[calc(4.5rem+env(safe-area-inset-bottom))] md:hidden shrink-0" aria-hidden="true" />
      <MobileBottomNav />
      <GestureNavigationLayer />
      <DetailPrerenderBoundary
        currentPath={currentPath}
        trucks={trucks}
        users={users}
        canUseMarketingTools={permissions.canUseMarketingTools}
      />
      <OfflineIndicator />
      <ToastContainer />
    </div>
  );
};

export default function App() {
  return (
    <AppProvider>
      <RouterContent />
    </AppProvider>
  );
}
