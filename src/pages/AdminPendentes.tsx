import React from 'react';
import { useApp } from '../context/AppContext';
import { OptimizedImage } from '../components/OptimizedImage';
import { CheckCircle, XCircle, ArrowLeft, Truck } from 'lucide-react';

export const AdminPendentes: React.FC = () => {
  const { trucks, approveTruck, rejectTruck, navigate } = useApp();
  const pendingTrucks = trucks.filter(t => t.status_publicacao === 'pendente');

  const formatPrice = (val: number) => {
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(val);
  };

  return (
    <div className="site-container py-8 space-y-8">
      <div className="flex justify-between items-center bg-white dark:bg-[#0b162f] p-6 rounded-3xl shadow-sm border border-slate-200 dark:border-blue-500/25">
        <div>
          <button onClick={() => navigate('/admin')} className="text-xs font-bold text-[#1877f2] dark:text-[#38bdf8] flex items-center gap-1 mb-1 cursor-pointer">
            <ArrowLeft className="w-3.5 h-3.5" /> Voltar ao Admin
          </button>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">Fila de Moderação de Anúncios</h1>
          <p className="text-xs text-slate-600 dark:text-slate-300">Conferência editorial e de formato dos anúncios enviados por terceiros (não constitui vistoria técnica, mecânica ou documental)</p>
        </div>
      </div>

      {pendingTrucks.length === 0 ? (
        <div className="bg-white dark:bg-[#0b162f] p-16 rounded-3xl text-center border border-slate-200 dark:border-blue-500/25 space-y-4">
          <Truck className="w-12 h-12 text-slate-400 mx-auto" />
          <h3 className="text-base font-bold text-slate-900 dark:text-white">Nenhum anúncio pendente</h3>
          <p className="text-xs text-slate-600 dark:text-slate-300">Todos os anúncios da fila já foram moderados.</p>
          <button onClick={() => navigate('/admin')} className="bg-[#1877f2] hover:bg-[#0f5fc8] text-white px-5 py-2.5 rounded-xl text-xs font-bold cursor-pointer">
            Voltar ao Painel Admin
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6">
          {pendingTrucks.map(truck => {
            const img = truck.imagens?.[0]?.image_url || '/src/assets/images/truck_actros_white_1794670547112.jpg';
            return (
              <div key={truck.id} className="bg-white dark:bg-[#0b162f] p-6 rounded-3xl border border-slate-200 dark:border-blue-500/25 shadow-sm flex flex-col md:flex-row items-center justify-between gap-6">
                <div className="flex items-center gap-4 w-full md:w-auto">
                  <OptimizedImage
                    src={img}
                    alt={truck.titulo}
                    variant="thumb"
                    wrapperClassName="w-32 h-24 rounded-2xl shrink-0"
                    className="w-full h-full object-cover"
                  />
                  <div className="space-y-1">
                    <span className="bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 text-[10px] font-bold px-2.5 py-0.5 rounded-full">Aguardando Aprovação</span>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">{truck.titulo}</h3>
                    <div className="text-xs font-black text-[#1877f2] dark:text-[#38bdf8]">{formatPrice(truck.preco)} • {truck.cidade}/{truck.estado}</div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-1">{truck.descricao}</p>
                  </div>
                </div>

                <div className="flex items-center gap-3 w-full md:w-auto justify-end">
                  <button
                    onClick={() => approveTruck(truck.id)}
                    className="bg-emerald-600 hover:bg-emerald-500 text-white px-5 py-2.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow cursor-pointer"
                  >
                    <CheckCircle className="w-4 h-4" /> Aprovar
                  </button>
                  <button
                    onClick={() => rejectTruck(truck.id, 'Informações incompletas')}
                    className="bg-red-600 hover:bg-red-500 text-white px-5 py-2.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow cursor-pointer"
                  >
                    <XCircle className="w-4 h-4" /> Reprovado
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
