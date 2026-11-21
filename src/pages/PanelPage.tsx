import React, { useMemo, useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import {
  PlusCircle,
  ArrowRight,
  FileCheck2,
  FileSignature,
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
} from 'lucide-react';
import {
  Icon3DCaminhoes,
  Icon3DChat,
  Icon3DFavorites,
  Icon3DVideoStudio,
  Icon3DStore,
} from '../components/Icons3D';
import { SupabaseProfileImporter } from '../components/SupabaseProfileImporter';
import { SalesReceiptModal } from '../components/SalesReceiptModal';
import { SalesContractModal } from '../components/SalesContractModal';
import { FinancingSimulatorModal } from '../components/FinancingSimulatorModal';
import { FacebookAdExtractor } from '../components/FacebookAdExtractor';
import { formatBRL } from '../utils/massBroadcast';
import { BRAZILIAN_UFS, buildWhatsappLink } from '../utils/accessControl';

export const PanelPage: React.FC = () => {
  const {
    currentUser,
    userRole,
    permissions,
    logout,
    updateCurrentUserProfile,
    trucks,
    favorites,
    savedSearches,
    chatMessages,
    siteSettings,
    showToast,
    navigate,
    prefetch,
  } = useApp();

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
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Role-Aware Welcome Banner */}
      <div
        data-testid="panel-welcome-banner"
        className="bg-gradient-to-r from-[#0a1633] via-[#0f2454] to-[#0a1633] text-white p-6 sm:p-8 rounded-3xl shadow-xl border border-blue-500/35 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-6"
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
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#4ade80] bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 rounded-md">
                <Database className="w-3 h-3" /> Sincronizado Supabase
              </span>
            )}
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-white text-crisp">
            Olá, {currentUser?.nome || 'Usuário'}!
          </h1>
          <p className="text-sm text-slate-100 font-medium max-w-2xl">
            {permissions.panelSubtitle}
          </p>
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

          {permissions.canAccessAdmin && (
            <button
              type="button"
              data-testid="panel-btn-admin-console"
              onClick={() => navigate('/admin')}
              onPointerEnter={() => prefetch('/admin')}
              className="px-4 py-3 rounded-2xl bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/45 text-[#fde047] text-xs sm:text-sm font-extrabold flex items-center gap-2 cursor-pointer whitespace-nowrap transition-colors"
            >
              <Shield className="w-4 h-4" /> Console Admin
            </button>
          )}

          <button
            type="button"
            data-testid="panel-btn-logout"
            onClick={logout}
            className="px-4 py-3 rounded-2xl bg-red-950/60 hover:bg-red-900/70 border border-red-500/35 text-red-200 text-xs sm:text-sm font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <LogOut className="w-4 h-4" /> Sair
          </button>
        </div>
      </div>

      {/* Role-Specific Stats Grid */}
      {permissions.canManageOwnListings ? (
        <div data-testid="panel-stats-seller" className="grid grid-cols-2 md:grid-cols-4 gap-5">
          <button
            type="button"
            onClick={() => navigate('/painel/anuncios')}
            onPointerEnter={() => prefetch('/painel/anuncios')}
            className="btn-modern-cat text-left bg-[#0b162f] p-6 rounded-3xl border border-blue-500/25 shadow-sm cursor-pointer space-y-2 group"
          >
            <span className="text-[13px] text-slate-200 font-bold block">Total de Anúncios</span>
            <div className="text-3xl font-black text-white tabular-nums">{myTrucks.length}</div>
            <div className="text-xs text-[#38bdf8] font-bold flex items-center gap-1">
              Ver meus anúncios <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
            </div>
          </button>

          <div className="bg-[#0b162f] p-6 rounded-3xl border border-blue-500/25 shadow-sm space-y-2">
            <span className="text-[13px] text-slate-200 font-bold block">Visualizações Totais</span>
            <div className="text-3xl font-black text-[#4ade80] tabular-nums">{totalViews}</div>
            <div className="text-xs text-slate-200 font-medium">Cliques no detalhe</div>
          </div>

          <div className="bg-[#0b162f] p-6 rounded-3xl border border-blue-500/25 shadow-sm space-y-2">
            <span className="text-[13px] text-slate-200 font-bold block">Cliques no WhatsApp</span>
            <div className="text-3xl font-black text-[#25d366] tabular-nums">{totalWhatsapp}</div>
            <div className="text-xs text-slate-200 font-medium">Contatos diretos</div>
          </div>

          <button
            type="button"
            onClick={() => navigate('/painel/mensagens')}
            onPointerEnter={() => prefetch('/painel/mensagens')}
            className="btn-modern-cat text-left bg-[#0b162f] p-6 rounded-3xl border border-blue-500/25 shadow-sm cursor-pointer space-y-2 group"
          >
            <span className="text-[13px] text-slate-200 font-bold block">Mensagens no Chat</span>
            <div className="text-3xl font-black text-[#facc15] tabular-nums">{myMessages.length}</div>
            <div className="text-xs text-[#fde047] font-bold flex items-center gap-1">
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
            className="btn-modern-cat text-left bg-[#0b162f] p-6 rounded-3xl border border-blue-500/25 shadow-sm cursor-pointer space-y-2 group"
          >
            <span className="text-[13px] text-slate-200 font-bold block">Veículos Favoritos</span>
            <div className="text-3xl font-black text-white tabular-nums">{myFavorites.length}</div>
            <div className="text-xs text-[#38bdf8] font-bold flex items-center gap-1">
              Abrir favoritos <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => navigate('/painel/mensagens')}
            className="btn-modern-cat text-left bg-[#0b162f] p-6 rounded-3xl border border-blue-500/25 shadow-sm cursor-pointer space-y-2 group"
          >
            <span className="text-[13px] text-slate-200 font-bold block">Conversas no Chat</span>
            <div className="text-3xl font-black text-[#facc15] tabular-nums">{myMessages.length}</div>
            <div className="text-xs text-[#fde047] font-bold flex items-center gap-1">
              Ver mensagens <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
            </div>
          </button>

          <div className="bg-[#0b162f] p-6 rounded-3xl border border-blue-500/25 shadow-sm space-y-2">
            <span className="text-[13px] text-slate-200 font-bold block">Buscas Salvas</span>
            <div className="text-3xl font-black text-[#38bdf8] tabular-nums">{savedSearches.length}</div>
            <div className="text-xs text-slate-300 font-medium">Alertas de ofertas</div>
          </div>

          <button
            type="button"
            onClick={() => setEditingProfile(true)}
            className="btn-modern-cat text-left bg-[#0b162f] p-6 rounded-3xl border border-emerald-500/25 shadow-sm cursor-pointer space-y-2 group"
          >
            <span className="text-[13px] text-slate-200 font-bold block">Canais Vinculados</span>
            <div className="text-3xl font-black text-[#4ade80] tabular-nums">{linkedSocialCount}</div>
            <div className="text-xs text-[#4ade80] font-bold flex items-center gap-1">
              Configurar redes <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
            </div>
          </button>
        </div>
      )}

      {/* Role-Aware Quick Navigation Grid */}
      <div
        data-testid="panel-quick-menu"
        className={`grid grid-cols-1 md:grid-cols-2 ${
          permissions.canManageOwnListings ? 'lg:grid-cols-4' : 'lg:grid-cols-3'
        } gap-5`}
      >
        {permissions.canManageOwnListings && (
          <button
            type="button"
            data-testid="panel-card-meus-anuncios"
            onClick={() => navigate('/painel/anuncios')}
            onPointerEnter={() => prefetch('/painel/anuncios')}
            className="btn-modern-cat text-left bg-[#0b162f] p-5 rounded-3xl border border-blue-500/25 shadow-sm flex items-center justify-between gap-3 group cursor-pointer"
          >
            <div className="flex items-center gap-3.5 relative z-10 min-w-0">
              <div className="icon-3d-stage w-14 h-14 shrink-0">
                <Icon3DCaminhoes className="w-12 h-10 group-hover:scale-115 group-hover:-translate-y-0.5 transition-transform duration-200" />
              </div>
              <div className="space-y-0.5 min-w-0">
                <div className="flex items-center gap-1.5">
                  <h3 className="text-[15px] font-extrabold text-white text-crisp group-hover:text-[#fde047] transition-colors truncate">
                    Meus Anúncios
                  </h3>
                  {!permissions.canManageAdsPanel && (
                    <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-violet-500/20 border border-violet-400/35 text-violet-200 whitespace-nowrap">
                      Revenda
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-200 font-medium">Editar, pausar, marcar vendido</p>
              </div>
            </div>
            <ArrowRight className="w-5 h-5 text-slate-200 group-hover:text-[#fde047] group-hover:translate-x-1 transition-transform shrink-0 relative z-10" />
          </button>
        )}

        {permissions.canUseVideoStudio && (
          <button
            type="button"
            data-testid="panel-card-video-ia"
            onClick={() => navigate('/animar-video')}
            onPointerEnter={() => prefetch('/animar-video')}
            className="btn-modern-cat text-left bg-[#0b162f] p-5 rounded-3xl border border-blue-500/25 shadow-sm flex items-center justify-between gap-3 group cursor-pointer"
          >
            <div className="flex items-center gap-3.5 relative z-10 min-w-0">
              <div className="icon-3d-stage w-14 h-14 shrink-0">
                <Icon3DVideoStudio className="w-11 h-11 group-hover:scale-115 group-hover:-translate-y-0.5 transition-transform duration-200" />
              </div>
              <div className="space-y-0.5 min-w-0">
                <h3 className="text-[15px] font-extrabold text-white text-crisp group-hover:text-[#fde047] transition-colors truncate">
                  Animar Vídeo IA
                </h3>
                <p className="text-xs text-slate-200 font-medium">MP4, Exportação Facebook e Pacote IA</p>
              </div>
            </div>
            <ArrowRight className="w-5 h-5 text-slate-200 group-hover:text-[#fde047] group-hover:translate-x-1 transition-transform shrink-0 relative z-10" />
          </button>
        )}

        {!permissions.canManageOwnListings && (
          <button
            type="button"
            data-testid="panel-card-explorar-estoque"
            onClick={() => navigate('/caminhoes')}
            onPointerEnter={() => prefetch('/caminhoes')}
            className="btn-modern-cat text-left bg-[#0b162f] p-5 rounded-3xl border border-blue-500/25 shadow-sm flex items-center justify-between gap-3 group cursor-pointer"
          >
            <div className="flex items-center gap-3.5 relative z-10 min-w-0">
              <div className="icon-3d-stage w-14 h-14 shrink-0">
                <Icon3DCaminhoes className="w-12 h-10 group-hover:scale-115 group-hover:-translate-y-0.5 transition-transform duration-200" />
              </div>
              <div className="space-y-0.5 min-w-0">
                <h3 className="text-[15px] font-extrabold text-white text-crisp group-hover:text-[#fde047] transition-colors truncate">
                  Explorar Estoque
                </h3>
                <p className="text-xs text-slate-200 font-medium">Filtrar caminhões por preço e FIPE</p>
              </div>
            </div>
            <ArrowRight className="w-5 h-5 text-slate-200 group-hover:text-[#fde047] group-hover:translate-x-1 transition-transform shrink-0 relative z-10" />
          </button>
        )}

        <button
          type="button"
          onClick={() => navigate('/painel/mensagens')}
          onPointerEnter={() => prefetch('/painel/mensagens')}
          className="btn-modern-cat text-left bg-[#0b162f] p-5 rounded-3xl border border-blue-500/25 shadow-sm flex items-center justify-between gap-3 group cursor-pointer"
        >
          <div className="flex items-center gap-3.5 relative z-10 min-w-0">
            <div className="icon-3d-stage w-14 h-14 shrink-0">
              <Icon3DChat className="w-11 h-11 group-hover:scale-115 group-hover:-translate-y-0.5 transition-transform duration-200" />
            </div>
            <div className="space-y-0.5 min-w-0">
              <h3 className="text-[15px] font-extrabold text-white text-crisp group-hover:text-[#fde047] transition-colors truncate">
                Mensagens &amp; Chat
              </h3>
              <p className="text-xs text-slate-200 font-medium">Negociações em andamento</p>
            </div>
          </div>
          <ArrowRight className="w-5 h-5 text-slate-200 group-hover:text-[#fde047] group-hover:translate-x-1 transition-transform shrink-0 relative z-10" />
        </button>

        <button
          type="button"
          onClick={() => navigate('/painel/favoritos')}
          onPointerEnter={() => prefetch('/painel/favoritos')}
          className="btn-modern-cat text-left bg-[#0b162f] p-5 rounded-3xl border border-blue-500/25 shadow-sm flex items-center justify-between gap-3 group cursor-pointer"
        >
          <div className="flex items-center gap-3.5 relative z-10 min-w-0">
            <div className="icon-3d-stage w-14 h-14 shrink-0">
              <Icon3DFavorites
                active
                className="w-11 h-11 group-hover:scale-115 group-hover:-translate-y-0.5 transition-transform duration-200"
              />
            </div>
            <div className="space-y-0.5 min-w-0">
              <h3 className="text-[15px] font-extrabold text-white text-crisp group-hover:text-[#fde047] transition-colors truncate">
                Favoritos
              </h3>
              <p className="text-xs text-slate-200 font-medium">{myFavorites.length} veículos salvos</p>
            </div>
          </div>
          <ArrowRight className="w-5 h-5 text-slate-200 group-hover:text-[#fde047] group-hover:translate-x-1 transition-transform shrink-0 relative z-10" />
        </button>
      </div>

      {/* Revenda / Loja Exclusive Storefront Strip */}
      {permissions.canManageCompanyStorefront && (
        <section
          data-testid="panel-revenda-storefront"
          className="bg-gradient-to-r from-violet-950/50 via-[#0b162f] to-[#0b162f] border border-violet-500/35 rounded-3xl p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-4">
            <div className="icon-3d-stage w-14 h-14 shrink-0">
              <Icon3DStore className="w-10 h-10" />
            </div>
            <div className="space-y-1">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-violet-300">
                Exclusivo Revenda / Loja
              </span>
              <h2 className="text-lg font-black text-white">
                {currentUser?.empresa_nome || currentUser?.nome}
              </h2>
              <p className="text-xs text-slate-300">
                Vitrine empresarial ativa com estoque de <strong className="text-white">{myTrucks.length}</strong> veículo(s)
                {currentUser?.cidade ? ` · ${currentUser.cidade}/${currentUser.estado || ''}` : ''}.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => navigate('/parcerias/revendas')}
              className="px-4 py-2.5 rounded-xl bg-violet-600/25 hover:bg-violet-600/40 border border-violet-400/40 text-violet-100 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Store className="w-3.5 h-3.5" /> Diretório de Revendas
            </button>
            <button
              type="button"
              onClick={() => navigate('/planos')}
              className="px-4 py-2.5 rounded-xl bg-[#050c1d] hover:bg-blue-950/60 border border-blue-500/30 text-[#38bdf8] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" /> Planos de Destaque
            </button>
          </div>
        </section>
      )}

      {/* Meu Perfil, Redes Sociais & Página da Empresa */}
      <section
        aria-label="Meu Perfil e Redes Sociais Vinculadas"
        data-testid="panel-social-profile-section"
        className="bg-[#09132b] border border-blue-500/30 rounded-3xl p-6 space-y-5 shadow-lg"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-blue-500/20">
          <div className="space-y-1">
            <h2 className="text-base sm:text-lg font-black text-white">
              Meu Perfil, Redes Sociais &amp; Página da Empresa
            </h2>
            <p className="text-xs text-slate-300">
              Vincule seu WhatsApp, Facebook, Instagram e site da empresa. Links validados aparecem nos seus anúncios e sincronizam com o Supabase.
            </p>
          </div>

          <button
            type="button"
            data-testid="panel-edit-profile-btn"
            onClick={() => setEditingProfile((prev) => !prev)}
            className="px-4 py-2.5 rounded-xl bg-[#0b1836] hover:bg-[#10244d] border border-blue-500/35 text-xs font-extrabold text-[#38bdf8] inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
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
              <div className="rounded-2xl bg-[#050c1d] border border-blue-500/20 p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-white flex items-center gap-1.5">
                    <MessageCircle className="w-4 h-4 text-[#25d366]" /> WhatsApp
                  </span>
                  {whatsappDirectLink ? (
                    <span className="text-[10px] font-bold text-[#4ade80]">Vinculado</span>
                  ) : (
                    <span className="text-[10px] font-bold text-slate-500">Não vinculado</span>
                  )}
                </div>
                {whatsappDirectLink ? (
                  <a
                    href={whatsappDirectLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-[#4ade80] hover:underline flex items-center gap-1 truncate font-semibold"
                  >
                    <span className="truncate">{currentUser?.telefone || currentUser?.whatsapp}</span>
                    <ExternalLink className="w-3 h-3 shrink-0" />
                  </a>
                ) : (
                  <p className="text-[11px] text-slate-400">Adicione seu WhatsApp comercial.</p>
                )}
              </div>

              {/* Facebook */}
              <div className="rounded-2xl bg-[#050c1d] border border-blue-500/20 p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-white flex items-center gap-1.5">
                    <Facebook className="w-4 h-4 text-[#1877f2]" /> Facebook
                  </span>
                  {currentUser?.facebook_url ? (
                    <span className="text-[10px] font-bold text-[#4ade80]">Vinculado</span>
                  ) : (
                    <span className="text-[10px] font-bold text-slate-500">Não vinculado</span>
                  )}
                </div>
                {currentUser?.facebook_url ? (
                  <a
                    href={currentUser.facebook_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-[#38bdf8] hover:underline flex items-center gap-1 truncate font-semibold"
                  >
                    <span className="truncate">{currentUser.facebook_url.replace(/^https?:\/\//, '')}</span>
                    <ExternalLink className="w-3 h-3 shrink-0" />
                  </a>
                ) : (
                  <p className="text-[11px] text-slate-400">Vincule sua página do Facebook.</p>
                )}
              </div>

              {/* Página da Empresa */}
              <div className="rounded-2xl bg-[#050c1d] border border-blue-500/20 p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-white flex items-center gap-1.5">
                    <Globe className="w-4 h-4 text-[#38bdf8]" /> Página da Empresa
                  </span>
                  {currentUser?.empresa_url ? (
                    <span className="text-[10px] font-bold text-[#4ade80]">Vinculado</span>
                  ) : (
                    <span className="text-[10px] font-bold text-slate-500">Não vinculado</span>
                  )}
                </div>
                {currentUser?.empresa_url ? (
                  <a
                    href={currentUser.empresa_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-[#38bdf8] hover:underline flex items-center gap-1 truncate font-semibold"
                  >
                    <span className="truncate">{currentUser.empresa_url.replace(/^https?:\/\//, '')}</span>
                    <ExternalLink className="w-3 h-3 shrink-0" />
                  </a>
                ) : (
                  <p className="text-[11px] text-slate-400">Adicione o site ou vitrine da empresa.</p>
                )}
              </div>

              {/* Instagram */}
              <div className="rounded-2xl bg-[#050c1d] border border-blue-500/20 p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-white flex items-center gap-1.5">
                    <Instagram className="w-4 h-4 text-pink-400" /> Instagram
                  </span>
                  {currentUser?.instagram_url ? (
                    <span className="text-[10px] font-bold text-[#4ade80]">Vinculado</span>
                  ) : (
                    <span className="text-[10px] font-bold text-slate-500">Não vinculado</span>
                  )}
                </div>
                {currentUser?.instagram_url ? (
                  <a
                    href={currentUser.instagram_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-pink-300 hover:underline flex items-center gap-1 truncate font-semibold"
                  >
                    <span className="truncate">{currentUser.instagram_url.replace(/^https?:\/\//, '')}</span>
                    <ExternalLink className="w-3 h-3 shrink-0" />
                  </a>
                ) : (
                  <p className="text-[11px] text-slate-400">Vincule o @instagram da sua conta.</p>
                )}
              </div>
            </div>

            {userRole === 'comprador' && (
              <div className="rounded-2xl bg-blue-950/40 border border-blue-500/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div className="space-y-0.5">
                  <div className="font-extrabold text-white">Quer anunciar caminhões ou abrir uma loja?</div>
                  <p className="text-slate-300">
                    Você pode migrar sua conta de Comprador para Vendedor ou Revenda e liberar Anúncios, Vídeos IA, Recibo e Contrato em PDF.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setFormRole('vendedor');
                    setEditingProfile(true);
                  }}
                  className="px-4 py-2 rounded-xl bg-[#25d366] hover:bg-[#1fb858] text-white font-extrabold shrink-0 cursor-pointer"
                >
                  Ativar Perfil Vendedor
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
                <label htmlFor="prof-nome" className="text-xs font-bold text-slate-200">
                  Nome Completo *
                </label>
                <input
                  id="prof-nome"
                  type="text"
                  value={formNome}
                  onChange={(e) => setFormNome(e.target.value)}
                  className="w-full bg-[#050c1d] border border-blue-500/30 rounded-xl px-3.5 py-2.5 text-xs text-white"
                  required
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="prof-telefone" className="text-xs font-bold text-slate-200">
                  Telefone *
                </label>
                <input
                  id="prof-telefone"
                  type="text"
                  value={formTelefone}
                  onChange={(e) => setFormTelefone(e.target.value)}
                  className="w-full bg-[#050c1d] border border-blue-500/30 rounded-xl px-3.5 py-2.5 text-xs text-white"
                  required
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="prof-whatsapp" className="text-xs font-bold text-slate-200 flex items-center gap-1">
                  <MessageCircle className="w-3.5 h-3.5 text-[#25d366]" /> WhatsApp
                </label>
                <input
                  id="prof-whatsapp"
                  type="text"
                  placeholder="(11) 99999-9999"
                  value={formWhatsapp}
                  onChange={(e) => setFormWhatsapp(e.target.value)}
                  className="w-full bg-[#050c1d] border border-blue-500/30 rounded-xl px-3.5 py-2.5 text-xs text-white"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="prof-facebook" className="text-xs font-bold text-slate-200 flex items-center gap-1">
                  <Facebook className="w-3.5 h-3.5 text-[#1877f2]" /> Facebook
                </label>
                <input
                  id="prof-facebook"
                  type="text"
                  placeholder="https://facebook.com/suaempresa"
                  value={formFacebook}
                  onChange={(e) => setFormFacebook(e.target.value)}
                  className="w-full bg-[#050c1d] border border-blue-500/30 rounded-xl px-3.5 py-2.5 text-xs text-white"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="prof-instagram" className="text-xs font-bold text-slate-200 flex items-center gap-1">
                  <Instagram className="w-3.5 h-3.5 text-pink-400" /> Instagram
                </label>
                <input
                  id="prof-instagram"
                  type="text"
                  placeholder="@suaempresa"
                  value={formInstagram}
                  onChange={(e) => setFormInstagram(e.target.value)}
                  className="w-full bg-[#050c1d] border border-blue-500/30 rounded-xl px-3.5 py-2.5 text-xs text-white"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="prof-empresa-nome" className="text-xs font-bold text-slate-200 flex items-center gap-1">
                  <Building2 className="w-3.5 h-3.5 text-slate-400" /> Nome da Empresa
                </label>
                <input
                  id="prof-empresa-nome"
                  type="text"
                  placeholder="Ex: Sul Pesados Ltda"
                  value={formEmpresaNome}
                  onChange={(e) => setFormEmpresaNome(e.target.value)}
                  className="w-full bg-[#050c1d] border border-blue-500/30 rounded-xl px-3.5 py-2.5 text-xs text-white"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="prof-empresa-url" className="text-xs font-bold text-slate-200 flex items-center gap-1">
                  <Globe className="w-3.5 h-3.5 text-[#38bdf8]" /> Página da Empresa / Site
                </label>
                <input
                  id="prof-empresa-url"
                  type="text"
                  placeholder="https://suaempresa.com.br"
                  value={formEmpresaUrl}
                  onChange={(e) => setFormEmpresaUrl(e.target.value)}
                  className="w-full bg-[#050c1d] border border-blue-500/30 rounded-xl px-3.5 py-2.5 text-xs text-white"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="prof-cidade" className="text-xs font-bold text-slate-200 flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-slate-400" /> Cidade / UF
                </label>
                <div className="flex gap-2">
                  <input
                    id="prof-cidade"
                    type="text"
                    placeholder="Cidade"
                    value={formCidade}
                    onChange={(e) => setFormCidade(e.target.value)}
                    className="flex-1 bg-[#050c1d] border border-blue-500/30 rounded-xl px-3 py-2.5 text-xs text-white"
                  />
                  <select
                    aria-label="UF"
                    value={formEstado}
                    onChange={(e) => setFormEstado(e.target.value)}
                    className="w-20 bg-[#050c1d] border border-blue-500/30 rounded-xl px-2 py-2.5 text-xs text-white"
                  >
                    {BRAZILIAN_UFS.map((uf) => (
                      <option key={uf} value={uf} className="bg-[#060f24]">
                        {uf}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {userRole !== 'admin' && (
                <div className="space-y-1">
                  <label htmlFor="prof-role" className="text-xs font-bold text-slate-200">
                    Tipo de Conta
                  </label>
                  <select
                    id="prof-role"
                    value={formRole}
                    onChange={(e) => setFormRole(e.target.value as 'comprador' | 'vendedor' | 'revenda')}
                    className="w-full bg-[#050c1d] border border-blue-500/30 rounded-xl px-3.5 py-2.5 text-xs text-white"
                  >
                    <option value="comprador" className="bg-[#060f24]">Comprador</option>
                    <option value="vendedor" className="bg-[#060f24]">Vendedor</option>
                    <option value="revenda" className="bg-[#060f24]">Revenda / Loja</option>
                  </select>
                </div>
              )}
            </div>

            {profileError && (
              <div
                role="alert"
                className="rounded-xl bg-red-950/60 border border-red-500/45 px-3.5 py-2.5 text-xs text-red-100 flex items-start gap-2"
              >
                <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                <span>{profileError}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setEditingProfile(false)}
                className="px-4 py-2.5 rounded-xl bg-[#050c1d] border border-blue-500/25 text-xs font-bold text-slate-300 cursor-pointer"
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

      {/* Documentos & Financiamento Menu */}
      <section
        aria-label="Documentos comerciais e simulação de financiamento"
        className="space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-white">
              {permissions.canIssueSalesDocuments ? 'Documentos & Financiamento' : 'Simulador de Financiamento'}
            </h2>
            <p className="text-xs text-slate-300">
              {permissions.canIssueSalesDocuments
                ? 'Emita recibo ou contrato em PDF (perfis autorizados) e simule parcelas direto pelo painel'
                : 'Simule parcelas em CDC Pesados, FINAME BNDES e Consórcio direto pelo painel'}
            </p>
          </div>
          {availableToolTrucks.length > 0 && (
            <div className="flex items-center gap-2 shrink-0">
              <label
                htmlFor="panel-tool-truck-select"
                className="text-xs font-bold text-slate-300 whitespace-nowrap"
              >
                Veículo base:
              </label>
              <select
                id="panel-tool-truck-select"
                data-testid="panel-tool-truck-select"
                value={activeToolTruck?.id || ''}
                onChange={(e) => setSelectedToolTruckId(e.target.value)}
                className="bg-[#0b162f] border border-blue-500/30 rounded-xl px-3 py-2 text-xs font-bold text-white cursor-pointer max-w-full sm:max-w-[380px]"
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
              ? 'md:grid-cols-2 lg:grid-cols-4'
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
              className="btn-modern-cat text-left bg-[#0b162f] p-5 rounded-3xl border border-[#1877f2]/45 hover:border-[#60a5fa] shadow-sm flex items-center justify-between gap-3 group cursor-pointer transition-colors"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-12 h-12 rounded-2xl bg-[#1877f2]/20 border border-[#1877f2]/45 flex items-center justify-center shrink-0">
                  <Facebook className="w-6 h-6 text-[#60a5fa]" />
                </div>
                <div className="space-y-0.5 min-w-0">
                  <h3 className="text-[15px] font-extrabold text-white group-hover:text-[#60a5fa] transition-colors truncate">
                    Extrair do Facebook
                  </h3>
                  <p className="text-xs text-slate-300 font-medium">
                    Link, texto em lote ou print com IA
                  </p>
                </div>
              </div>
              <ArrowRight className="w-5 h-5 text-slate-300 group-hover:text-[#60a5fa] group-hover:translate-x-1 transition-transform shrink-0" />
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
              className="btn-modern-cat text-left bg-[#0b162f] p-5 rounded-3xl border border-emerald-500/30 hover:border-emerald-400/60 shadow-sm flex items-center justify-between gap-3 group cursor-pointer transition-colors"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-12 h-12 rounded-2xl bg-emerald-600/20 border border-emerald-500/35 flex items-center justify-center shrink-0">
                  <FileCheck2 className="w-6 h-6 text-[#4ade80]" />
                </div>
                <div className="space-y-0.5 min-w-0">
                  <h3 className="text-[15px] font-extrabold text-white group-hover:text-[#4ade80] transition-colors truncate">
                    Recibo de Compra e Venda
                  </h3>
                  <p className="text-xs text-slate-300 font-medium">
                    Gerar recibo preenchido em PDF
                  </p>
                </div>
              </div>
              <ArrowRight className="w-5 h-5 text-slate-300 group-hover:text-[#4ade80] group-hover:translate-x-1 transition-transform shrink-0" />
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
              className="btn-modern-cat text-left bg-[#0b162f] p-5 rounded-3xl border border-amber-500/30 hover:border-amber-400/60 shadow-sm flex items-center justify-between gap-3 group cursor-pointer transition-colors"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-500/35 flex items-center justify-center shrink-0">
                  <FileSignature className="w-6 h-6 text-[#facc15]" />
                </div>
                <div className="space-y-0.5 min-w-0">
                  <h3 className="text-[15px] font-extrabold text-white group-hover:text-[#fde047] transition-colors truncate">
                    Contrato de Compra e Venda
                  </h3>
                  <p className="text-xs text-slate-300 font-medium">
                    Contrato formal, salvamento e PDF
                  </p>
                </div>
              </div>
              <ArrowRight className="w-5 h-5 text-slate-300 group-hover:text-[#fde047] group-hover:translate-x-1 transition-transform shrink-0" />
            </button>
          )}

          <button
            type="button"
            data-testid="panel-menu-financiamento"
            onClick={() => setShowFinancingModal(true)}
            className="btn-modern-cat text-left bg-[#0b162f] p-5 rounded-3xl border border-blue-500/35 hover:border-[#38bdf8]/70 shadow-sm flex items-center justify-between gap-3 group cursor-pointer transition-colors"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-12 h-12 rounded-2xl bg-blue-600/20 border border-blue-500/35 flex items-center justify-center shrink-0">
                <Calculator className="w-6 h-6 text-[#38bdf8]" />
              </div>
              <div className="space-y-0.5 min-w-0">
                <h3 className="text-[15px] font-extrabold text-white group-hover:text-[#38bdf8] transition-colors truncate">
                  Simular Financiamento
                </h3>
                <p className="text-xs text-slate-300 font-medium">
                  CDC Pesados, FINAME, Consórcio e WhatsApp
                </p>
              </div>
            </div>
            <ArrowRight className="w-5 h-5 text-slate-300 group-hover:text-[#38bdf8] group-hover:translate-x-1 transition-transform shrink-0" />
          </button>
        </div>
      </section>

      {/* Supabase Admin Tools — Exclusive to Admin role */}
      {permissions.canUseSupabaseAdminTools && <SupabaseProfileImporter />}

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
    </div>
  );
};
