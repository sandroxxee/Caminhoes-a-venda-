import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { OptimizedImage } from '../components/OptimizedImage';
import { Truck, PlusCircle, Trash2, Edit, CheckCircle, Clock, Eye, Phone, ArrowLeft } from 'lucide-react';

export const PanelAnunciosPage: React.FC = () => {
  const { currentUser, trucks, deleteTruck, markSold, markReserved, navigate } = useApp();
  const [filterStatus, setFilterStatus] = useState<string>('todos');

  const myTrucks = trucks.filter(t => currentUser && (currentUser.role === 'admin' || t.user_id === currentUser.id));
  const filtered = myTrucks.filter(t => {
    if (filterStatus === 'ativos') return t.status_publicacao === 'aprovado' && !t.vendido;
    if (filterStatus === 'pendentes') return t.status_publicacao === 'pendente';
    if (filterStatus === 'vendidos') return t.vendido;
    return true;
  });

  const formatPrice = (val: number) => {
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(val);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white dark:bg-slate-800 p-6 rounded-3xl shadow-sm border border-slate-200 dark:border-slate-700">
        <div>
          <button onClick={() => navigate('/painel')} className="text-xs font-bold text-[#1877f2] flex items-center gap-1 mb-1">
            <ArrowLeft className="w-3.5 h-3.5" /> Voltar ao Painel
          </button>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">Meus Anúncios</h1>
          <p className="text-xs text-slate-500">Gerencie todos os seus veículos cadastrados na plataforma</p>
        </div>
        <div className="flex items-center gap-3">
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-semibold cursor-pointer"
          >
            <option value="todos">Todos os Status</option>
            <option value="ativos">Ativos / Publicados</option>
            <option value="pendentes">Pendentes de Moderação</option>
            <option value="vendidos">Vendidos</option>
          </select>
          <button
            onClick={() => navigate('/anunciar')}
            className="bg-[#1877f2] hover:bg-[#0f5fc8] text-white px-4 py-2.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow"
          >
            <PlusCircle className="w-4 h-4" /> Novo Anúncio
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white dark:bg-slate-800 p-16 rounded-3xl text-center border border-slate-200 dark:border-slate-700 space-y-4">
          <Truck className="w-12 h-12 text-slate-400 mx-auto" />
          <h3 className="text-base font-bold text-slate-900 dark:text-white">Nenhum anúncio encontrado</h3>
          <p className="text-xs text-slate-500">Você ainda não possui anúncios nesta categoria.</p>
          <button
            onClick={() => navigate('/anunciar')}
            className="bg-[#1877f2] text-white px-5 py-2.5 rounded-xl text-xs font-bold shadow"
          >
            Criar Primeiro Anúncio
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {filtered.map(truck => {
            const img = truck.imagens?.[0]?.image_url || '/src/assets/images/truck_actros_white_1794670547112.jpg';
            return (
              <div key={truck.id} className="bg-white dark:bg-slate-800 p-5 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-sm flex flex-col md:flex-row items-center justify-between gap-6">
                <div className="flex items-center gap-4 w-full md:w-auto">
                  <OptimizedImage
                    src={img}
                    alt={truck.titulo}
                    variant="thumb"
                    wrapperClassName="w-24 h-20 rounded-2xl shrink-0"
                    className="w-full h-full object-cover"
                  />
                  <div className="space-y-1">
                    <div className="flex flex-wrap gap-2">
                      {truck.status_publicacao === 'aprovado' && !truck.vendido && (
                        <span className="bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 text-[10px] font-bold px-2.5 py-0.5 rounded-full">Publicado</span>
                      )}
                      {truck.status_publicacao === 'pendente' && (
                        <span className="bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300 text-[10px] font-bold px-2.5 py-0.5 rounded-full">Em Moderação</span>
                      )}
                      {truck.vendido && (
                        <span className="bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300 text-[10px] font-bold px-2.5 py-0.5 rounded-full">Vendido</span>
                      )}
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white cursor-pointer hover:text-[#1877f2]" onClick={() => navigate(`/caminhoes/${truck.id}`)}>
                      {truck.titulo}
                    </h3>
                    <div className="text-xs font-black text-[#1877f2]">{formatPrice(truck.preco)}</div>
                    <div className="text-[11px] text-slate-400 flex items-center gap-3">
                      <span><Eye className="w-3 h-3 inline mr-1" />{truck.views} views</span>
                      <span><Phone className="w-3 h-3 inline mr-1" />{truck.cliques_whatsapp} WhatsApp</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 w-full md:w-auto justify-end flex-wrap">
                  <button
                    onClick={() => markSold(truck.id, !truck.vendido)}
                    className={`px-3 py-2 rounded-xl text-xs font-semibold transition ${
                      truck.vendido ? 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200' : 'bg-emerald-50 dark:bg-emerald-950 text-emerald-600 font-bold'
                    }`}
                  >
                    {truck.vendido ? 'Marcar Disponível' : 'Marcar Vendido'}
                  </button>

                  <button
                    onClick={() => navigate(`/caminhoes/${truck.id}`)}
                    className="p-2.5 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 rounded-xl text-slate-700 dark:text-slate-200 transition"
                    title="Ver no site"
                  >
                    <Eye className="w-4 h-4" />
                  </button>

                  <button
                    onClick={() => deleteTruck(truck.id)}
                    className="p-2.5 bg-red-50 hover:bg-red-100 text-red-600 rounded-xl transition"
                    title="Excluir"
                  >
                    <Trash2 className="w-4 h-4" />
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
