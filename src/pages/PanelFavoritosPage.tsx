import React from 'react';
import { useApp } from '../context/AppContext';
import { TruckCard } from '../components/TruckCard';
import { Heart, ArrowLeft } from 'lucide-react';

export const PanelFavoritosPage: React.FC = () => {
  const { trucks, favorites, navigate } = useApp();
  const favoriteTrucks = trucks.filter(t => favorites.includes(t.id));

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <div className="flex justify-between items-center bg-white dark:bg-slate-800 p-6 rounded-3xl shadow-sm border border-slate-200 dark:border-slate-700">
        <div>
          <button onClick={() => navigate('/')} className="text-xs font-bold text-[#1877f2] flex items-center gap-1 mb-1">
            <ArrowLeft className="w-3.5 h-3.5" /> Voltar ao Início
          </button>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Heart className="w-6 h-6 text-red-500 fill-red-500" /> Meus Favoritos
          </h1>
          <p className="text-xs text-slate-500">Veículos salvos para consulta rápida</p>
        </div>
      </div>

      {favoriteTrucks.length === 0 ? (
        <div className="bg-white dark:bg-slate-800 p-16 rounded-3xl text-center border border-slate-200 dark:border-slate-700 space-y-4">
          <Heart className="w-12 h-12 text-slate-400 mx-auto" />
          <h3 className="text-base font-bold text-slate-900 dark:text-white">Nenhum veículo favoritado</h3>
          <p className="text-xs text-slate-500">Clique no ícone de coração nos anúncios para salvá-los aqui.</p>
          <button onClick={() => navigate('/caminhoes')} className="bg-[#1877f2] text-white px-5 py-2.5 rounded-xl text-xs font-bold shadow">
            Explorar Anúncios
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {favoriteTrucks.map(truck => (
            <TruckCard key={truck.id} truck={truck} />
          ))}
        </div>
      )}
    </div>
  );
};
