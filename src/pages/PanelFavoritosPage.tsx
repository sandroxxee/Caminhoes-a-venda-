import React from 'react';
import { useApp } from '../context/AppContext';
import { TruckCard } from '../components/TruckCard';
import { Heart, ArrowLeft, BellRing, TrendingDown, Check } from 'lucide-react';
import { formatBRL } from '../utils/massBroadcast';

export const PanelFavoritosPage: React.FC = () => {
  const {
    trucks,
    favorites,
    priceWatches,
    priceAlerts,
    togglePriceWatch,
    markPriceAlertRead,
    navigate,
  } = useApp();
  const favoriteTrucks = trucks.filter(t => favorites.includes(t.id));

  return (
    <div className="site-container py-8 space-y-8">
      <div className="flex justify-between items-center bg-white dark:bg-[#0b162f] p-6 rounded-3xl shadow-sm border border-slate-200 dark:border-blue-500/25">
        <div>
          <button type="button" onClick={() => navigate('/')} className="text-xs font-bold text-[#1877f2] dark:text-[#38bdf8] flex items-center gap-1 mb-1 cursor-pointer hover:underline">
            <ArrowLeft className="w-3.5 h-3.5" /> Voltar ao Início
          </button>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Heart className="w-6 h-6 text-red-500 fill-red-500" /> Meus Favoritos
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-300">Veículos salvos para consulta rápida</p>
        </div>
      </div>

      {(priceWatches.length > 0 || priceAlerts.length > 0) && (
        <section
          data-testid="favorites-price-monitors-section"
          className="bg-white dark:bg-[#0b162f] p-6 rounded-3xl shadow-sm border border-emerald-200 dark:border-emerald-500/30 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
              <BellRing className="w-5 h-5 text-emerald-600 dark:text-[#4ade80]" />
              Preços Monitorados &amp; Alertas ({priceWatches.length})
            </h2>
            <button
              type="button"
              onClick={() => navigate('/painel')}
              className="text-xs font-extrabold text-[#1877f2] dark:text-[#38bdf8] hover:underline cursor-pointer"
            >
              Gerenciar no Painel
            </button>
          </div>

          {priceAlerts.length > 0 && (
            <div className="space-y-2">
              {priceAlerts.slice(0, 4).map((alert) => (
                <div
                  key={alert.id}
                  className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-300 dark:border-emerald-500/40"
                >
                  <div className="flex items-center gap-2.5 text-xs">
                    <TrendingDown className="w-4 h-4 text-emerald-600 dark:text-[#4ade80] shrink-0" />
                    <div>
                      <span className="font-extrabold text-slate-900 dark:text-white">{alert.titulo}</span>
                      <span className="mx-2 text-slate-400">·</span>
                      <span className="line-through text-slate-500">{formatBRL(alert.previous_preco)}</span>
                      <span className="mx-1 font-black text-emerald-700 dark:text-[#4ade80]">
                        {formatBRL(alert.new_preco)} (-{alert.drop_percent}%)
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {!alert.read && (
                      <button
                        type="button"
                        onClick={() => markPriceAlertRead(alert.id)}
                        className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#09132b] border border-emerald-300 text-emerald-800 dark:text-emerald-200 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Check className="w-3 h-3" /> Lido
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => navigate(`/caminhoes/${alert.truck_id}`)}
                      className="px-3 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-extrabold cursor-pointer"
                    >
                      Ver Anúncio
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {priceWatches.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {priceWatches.map((watch) => (
                <div
                  key={watch.truck_id}
                  className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/25 text-xs"
                >
                  <button
                    type="button"
                    onClick={() => navigate(`/caminhoes/${watch.truck_id}`)}
                    className="font-bold text-slate-800 dark:text-slate-100 hover:text-[#1877f2] cursor-pointer"
                  >
                    {watch.titulo} ({formatBRL(watch.last_seen_preco)})
                  </button>
                  <button
                    type="button"
                    aria-label={`Parar de monitorar ${watch.titulo}`}
                    onClick={() => togglePriceWatch(watch.truck_id)}
                    className="text-red-500 hover:text-red-600 font-bold cursor-pointer"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {favoriteTrucks.length === 0 ? (
        <div className="bg-white dark:bg-[#0b162f] p-16 rounded-3xl text-center border border-slate-200 dark:border-blue-500/25 space-y-4 shadow-sm">
          <Heart className="w-12 h-12 text-slate-400 mx-auto" />
          <h3 className="text-base font-bold text-slate-900 dark:text-white">Nenhum veículo favoritado</h3>
          <p className="text-xs text-slate-600 dark:text-slate-300">Clique no ícone de coração nos anúncios para salvá-los aqui.</p>
          <button type="button" onClick={() => navigate('/caminhoes')} className="bg-[#1877f2] hover:bg-[#0f5fc8] text-white px-5 py-2.5 rounded-xl text-xs font-bold shadow cursor-pointer">
            Explorar Anúncios
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-6">
          {favoriteTrucks.map(truck => (
            <TruckCard key={truck.id} truck={truck} />
          ))}
        </div>
      )}
    </div>
  );
};
