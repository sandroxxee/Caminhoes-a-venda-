import React, { useState, useEffect, useCallback, Suspense, lazy } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { Header } from './components/Header';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { ToastContainer } from './components/ToastContainer';
import { Megaphone, X } from 'lucide-react';
import { routeLoaders, scheduleIdleRoutePrefetch } from './utils/routePrefetch';

// Keep Home eager for fastest initial paint; lazy-load all other routes on demand
import { Home } from './pages/Home';

const ListingsPage = lazy(() => routeLoaders.listings().then((m) => ({ default: m.ListingsPage })));
const DetailPage = lazy(() => routeLoaders.detail().then((m) => ({ default: m.DetailPage })));
const PublishPage = lazy(() => routeLoaders.publish().then((m) => ({ default: m.PublishPage })));
const VideoStudioPage = lazy(() =>
  routeLoaders['video-studio']().then((m) => ({ default: m.VideoStudioPage }))
);
const PlanosPage = lazy(() => routeLoaders.planos().then((m) => ({ default: m.PlanosPage })));
const MapPage = lazy(() => routeLoaders.map().then((m) => ({ default: m.MapPage })));
const PartnerDirectoryPage = lazy(() =>
  routeLoaders.partners().then((m) => ({ default: m.PartnerDirectoryPage }))
);
const LoginPage = lazy(() => routeLoaders.login().then((m) => ({ default: m.LoginPage })));
const RegisterPage = lazy(() => routeLoaders.register().then((m) => ({ default: m.RegisterPage })));
const PanelPage = lazy(() => routeLoaders.panel().then((m) => ({ default: m.PanelPage })));
const PanelAnunciosPage = lazy(() =>
  routeLoaders['panel-anuncios']().then((m) => ({ default: m.PanelAnunciosPage }))
);
const PanelMensagensPage = lazy(() =>
  routeLoaders['panel-mensagens']().then((m) => ({ default: m.PanelMensagensPage }))
);
const PanelFavoritosPage = lazy(() =>
  routeLoaders['panel-favoritos']().then((m) => ({ default: m.PanelFavoritosPage }))
);
const AdminDashboard = lazy(() => routeLoaders.admin().then((m) => ({ default: m.AdminDashboard })));
const AdminPendentes = lazy(() => routeLoaders['admin-pendentes']().then((m) => ({ default: m.AdminPendentes })));
const AdminAssistente = lazy(() => routeLoaders['admin-assistente']().then((m) => ({ default: m.AdminAssistente })));
const AdminDesenvolvedor = lazy(() =>
  routeLoaders['admin-desenvolvedor']().then((m) => ({ default: m.AdminDesenvolvedor }))
);
const AdminDivulgacao = lazy(() => routeLoaders['admin-divulgacao']().then((m) => ({ default: m.AdminDivulgacao })));
const AdminCartaAvaliacao = lazy(() =>
  routeLoaders['admin-carta-avaliacao']().then((m) => ({ default: m.AdminCartaAvaliacao }))
);
const AdminVideoGuide = lazy(() =>
  routeLoaders['admin-guia-video']().then((m) => ({ default: m.AdminVideoGuide }))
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

const RouteLoadingFallback: React.FC = () => (
  <div
    role="status"
    aria-label="Carregando página"
    className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 flex flex-col items-center justify-center gap-3 text-slate-300"
  >
    <div className="w-8 h-8 rounded-full border-3 border-blue-500/30 border-t-[#38bdf8] animate-spin" />
    <span className="text-xs font-bold tracking-wide text-slate-300">Carregando...</span>
  </div>
);

const RouterContent: React.FC = () => {
  const { activeRoute, navigate, globalBanner } = useApp();
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [cookiesAccepted, setCookiesAccepted] = useState(
    () => localStorage.getItem('cv_cookie_consent') === 'true'
  );

  useEffect(() => {
    setBannerDismissed(false);
  }, [globalBanner.updated_at, globalBanner.ativo]);

  useEffect(() => {
    const handlePopState = () => {
      navigate(window.location.pathname + window.location.search);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [navigate]);

  // Warm the most-visited route chunks gently during browser idle time
  useEffect(() => {
    return scheduleIdleRoutePrefetch();
  }, []);

  const handleAcceptCookies = useCallback(() => {
    localStorage.setItem('cv_cookie_consent', 'true');
    setCookiesAccepted(true);
  }, []);

  const rawRoute = activeRoute || window.location.pathname;
  const currentPath = rawRoute.split('?')[0];

  const renderPage = () => {
    if (currentPath === '/') return <Home />;
    if (currentPath.startsWith('/caminhoes/')) {
      const id = currentPath.split('/')[2];
      return <DetailPage truckId={id} />;
    }
    if (
      currentPath === '/caminhoes' ||
      currentPath === '/carretas' ||
      currentPath === '/implementos' ||
      currentPath === '/maquinas' ||
      currentPath === '/pecas'
    ) {
      return <ListingsPage />;
    }
    if (currentPath === '/anunciar') return <PublishPage />;
    if (currentPath === '/animar-video') return <VideoStudioPage />;
    if (currentPath === '/planos' || currentPath === '/admin/planos') return <PlanosPage />;
    if (currentPath === '/mapa') return <MapPage />;
    if (currentPath === '/parcerias/revendas' || currentPath === '/admin/revendas') return <PartnerDirectoryPage />;
    if (currentPath === '/login') return <LoginPage />;
    if (currentPath === '/cadastro') return <RegisterPage />;
    if (currentPath === '/painel') return <PanelPage />;
    if (currentPath === '/painel/anuncios') return <PanelAnunciosPage />;
    if (currentPath === '/painel/mensagens') return <PanelMensagensPage />;
    if (currentPath === '/painel/favoritos') return <PanelFavoritosPage />;
    if (currentPath === '/admin') return <AdminDashboard />;
    if (currentPath === '/admin/pendentes') return <AdminPendentes />;
    if (currentPath === '/admin/anuncios') return <AdminAnunciosPage />;
    if (currentPath === '/admin/usuarios') return <AdminUsuariosPage />;
    if (currentPath === '/admin/metricas') return <AdminMetricasPage />;
    if (currentPath === '/admin/aparencia') return <AdminAparenciaPage />;
    if (currentPath === '/admin/seguranca') return <AdminSegurancaPage />;
    if (currentPath === '/admin/assistente') return <AdminAssistente />;
    if (currentPath === '/admin/desenvolvedor') return <AdminDesenvolvedor />;
    if (currentPath === '/admin/divulgacao') return <AdminDivulgacao />;
    if (currentPath === '/admin/carta-avaliacao') return <AdminCartaAvaliacao />;
    if (currentPath === '/admin/guia-video') return <AdminVideoGuide />;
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
    <div className="flex flex-col min-h-screen bg-[#040a18]">
      <Header />
      {globalBanner.ativo && !bannerDismissed && (
        <div
          role="region"
          aria-label="Aviso promocional do portal"
          className={`border-b px-4 py-2 ${bannerThemeClass}`}
        >
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3 text-xs font-bold">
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
      {currentPath !== '/' && <Navbar />}
      <main className="flex-1">
        <Suspense fallback={<RouteLoadingFallback />}>{renderPage()}</Suspense>
      </main>
      <Footer cookiesAccepted={cookiesAccepted} onAcceptCookies={handleAcceptCookies} />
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
