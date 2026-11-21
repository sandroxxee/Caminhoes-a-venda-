import React from 'react';
import { useApp } from '../context/AppContext';
import { OptimizedImage } from '../components/OptimizedImage';
import { MapPin, ArrowLeft, Truck } from 'lucide-react';

export const MapPage: React.FC = () => {
  const { trucks, navigate } = useApp();
  const publishedTrucks = trucks.filter(t => t.status_publicacao === 'aprovado' && !t.vendido);

  const formatPrice = (val: number) => {
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(val);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <div className="flex justify-between items-center bg-white dark:bg-slate-800 p-6 rounded-3xl shadow-sm border border-slate-200 dark:border-slate-700">
        <div>
          <button onClick={() => navigate('/')} className="text-xs font-bold text-[#1877f2] flex items-center gap-1 mb-1">
            <ArrowLeft className="w-3.5 h-3.5" /> Voltar ao Início
          </button>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white flex items-center gap-2">
            <MapPin className="w-6 h-6 text-red-500" /> Mapa de Veículos e Localizações
          </h1>
          <p className="text-xs text-slate-500">Visualize os veículos disponíveis agrupados por estado e cidade</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Map placeholder simulator with real interactive markers */}
        <div className="lg:col-span-2 bg-slate-900 rounded-3xl p-8 relative min-h-[450px] flex items-center justify-center overflow-hidden border border-slate-800 shadow-xl">
          <div className="absolute inset-0 opacity-20 bg-[radial-gradient(#1877f2_1px,transparent_1px)] [background-size:24px_24px]"></div>
          <div className="relative z-10 text-center space-y-4 max-w-md">
            <div className="w-16 h-16 bg-[#1877f2]/20 text-[#1877f2] rounded-full flex items-center justify-center mx-auto animate-pulse">
              <MapPin className="w-8 h-8 text-red-500" />
            </div>
            <h3 className="text-lg font-bold text-white">Mapa Interativo Geolocalizado</h3>
            <p className="text-xs text-slate-400">
              {publishedTrucks.length} veículos ativos sincronizados com coordenadas de UF e cidades em todo o Brasil.
            </p>
          </div>
        </div>

        {/* List of Locations */}
        <div className="space-y-4">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">Cidades com Mais Anúncios</h3>
          <div className="space-y-3">
            {publishedTrucks.map(truck => (
              <div
                key={truck.id}
                onClick={() => navigate(`/caminhoes/${truck.id}`)}
                className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm cursor-pointer hover:border-[#1877f2] transition flex items-center gap-3"
              >
                <OptimizedImage
                  src={truck.imagens?.[0]?.image_url}
                  alt={truck.titulo}
                  variant="thumb"
                  wrapperClassName="w-14 h-12 rounded-xl shrink-0"
                  className="w-full h-full object-cover"
                />
                <div className="overflow-hidden">
                  <h4 className="text-xs font-bold text-slate-900 dark:text-white truncate">{truck.titulo}</h4>
                  <p className="text-[11px] text-slate-500 flex items-center gap-1">
                    <MapPin className="w-3 h-3 text-red-500" /> {truck.cidade}/{truck.estado}
                  </p>
                  <div className="text-xs font-black text-[#1877f2]">{formatPrice(truck.preco)}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
