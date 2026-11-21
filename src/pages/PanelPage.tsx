import React from 'react';
import { useApp } from '../context/AppContext';
import { PlusCircle, ArrowRight } from 'lucide-react';
import {
  Icon3DCaminhoes,
  Icon3DChat,
  Icon3DFavorites,
  Icon3DVideoStudio,
} from '../components/Icons3D';

export const PanelPage: React.FC = () => {
  const { currentUser, trucks, favorites, chatMessages, navigate, prefetch } = useApp();

  const myTrucks = trucks.filter((t) => currentUser && t.user_id === currentUser.id);
  const myFavorites = trucks.filter((t) => favorites.includes(t.id));
  const myMessages = chatMessages.filter(
    (m) => currentUser && (m.sender_id === currentUser.id || m.receiver_id === currentUser.id)
  );

  const totalViews = myTrucks.reduce((acc, t) => acc + t.views, 0);
  const totalWhatsapp = myTrucks.reduce((acc, t) => acc + t.cliques_whatsapp, 0);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Welcome Banner */}
      <div className="bg-gradient-to-r from-[#0a1633] via-[#0f2454] to-[#0a1633] text-white p-8 rounded-3xl shadow-xl border border-blue-500/35 flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
        <div className="space-y-2">
          <span className="text-xs font-extrabold text-[#38bdf8] tracking-wide">
            Painel do Anunciante
          </span>
          <h1 className="text-2xl sm:text-3xl font-black text-white text-crisp">
            Olá, {currentUser?.nome || 'Anunciante'}!
          </h1>
          <p className="text-sm text-slate-100 font-medium">
            Gerencie seus anúncios, acompanhe visualizações e responda a clientes em tempo real.
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate('/anunciar')}
          onPointerEnter={() => prefetch('/anunciar')}
          className="btn-modern-cta btn-modern-cta-green bg-gradient-to-b from-[#25d366] to-[#15803d] text-white px-6 py-3 rounded-2xl text-sm font-extrabold shadow-lg flex items-center gap-2 cursor-pointer whitespace-nowrap"
        >
          <PlusCircle className="w-4 h-4" /> <span className="text-crisp">Novo Anúncio</span>
        </button>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-5">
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

      {/* Quick navigation with Studio-Lit 3D Icon Pedestals */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
        <button
          type="button"
          onClick={() => navigate('/painel/anuncios')}
          onPointerEnter={() => prefetch('/painel/anuncios')}
          className="btn-modern-cat text-left bg-[#0b162f] p-5 rounded-3xl border border-blue-500/25 shadow-sm flex items-center justify-between gap-3 group cursor-pointer"
        >
          <div className="flex items-center gap-3.5 relative z-10 min-w-0">
            <div className="icon-3d-stage w-14 h-14 shrink-0">
              <Icon3DCaminhoes className="w-12 h-10 group-hover:scale-115 group-hover:-translate-y-0.5 transition-transform duration-200" />
            </div>
            <div className="space-y-0.5 min-w-0">
              <h3 className="text-[15px] font-extrabold text-white text-crisp group-hover:text-[#fde047] transition-colors truncate">
                Meus Anúncios
              </h3>
              <p className="text-xs text-slate-200 font-medium">Editar, pausar, marcar vendido</p>
            </div>
          </div>
          <ArrowRight className="w-5 h-5 text-slate-200 group-hover:text-[#fde047] group-hover:translate-x-1 transition-transform shrink-0 relative z-10" />
        </button>

        <button
          type="button"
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
              <p className="text-xs text-slate-200 font-medium">Vídeos 16:9 e 9:16 das fotos</p>
            </div>
          </div>
          <ArrowRight className="w-5 h-5 text-slate-200 group-hover:text-[#fde047] group-hover:translate-x-1 transition-transform shrink-0 relative z-10" />
        </button>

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
                Mensagens & Chat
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
    </div>
  );
};
