import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { OptimizedImage } from '../components/OptimizedImage';
import { SalesReceiptModal } from '../components/SalesReceiptModal';
import { SalesContractModal } from '../components/SalesContractModal';
import { FinancingSimulatorModal } from '../components/FinancingSimulatorModal';
import {
  canAccessAdsManagementPanel,
  buildLoginRedirectUrl,
} from '../utils/accessControl';
import type { TruckItem } from '../types';
import {
  Truck,
  PlusCircle,
  Trash2,
  Eye,
  Phone,
  ArrowLeft,
  FileCheck2,
  FileSignature,
  Calculator,
} from 'lucide-react';

export const PanelAnunciosPage: React.FC = () => {
  const { currentUser, userRole, trucks, siteSettings, showToast, deleteTruck, markSold, navigate } = useApp();
  const [filterStatus, setFilterStatus] = useState<string>('todos');
  const [receiptTruck, setReceiptTruck] = useState<TruckItem | null>(null);
  const [contractTruck, setContractTruck] = useState<TruckItem | null>(null);
  const [financingTruck, setFinancingTruck] = useState<TruckItem | null>(null);

  const hasRevendaAccess = canAccessAdsManagementPanel(currentUser, userRole);

  useEffect(() => {
    if (!hasRevendaAccess) {
      const reason = currentUser ? 'revenda_required' : 'unauthenticated';
      navigate(buildLoginRedirectUrl('/painel/anuncios', reason));
    }
  }, [hasRevendaAccess, currentUser, navigate]);

  if (!hasRevendaAccess) {
    return null;
  }

  const canIssueSalesDocuments = Boolean(
    currentUser && (userRole === 'admin' || userRole === 'vendedor' || userRole === 'revenda')
  );

  const myTrucks = trucks.filter(
    (t) => currentUser && t.user_id === currentUser.id
  );
  const filtered = myTrucks.filter((t) => {
    if (filterStatus === 'ativos') return t.status_publicacao === 'aprovado' && !t.vendido;
    if (filterStatus === 'pendentes') return t.status_publicacao === 'pendente';
    if (filterStatus === 'vendidos') return t.vendido;
    return true;
  });

  const formatPrice = (val: number) => {
    return new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: 'BRL',
      maximumFractionDigits: 0,
    }).format(val);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-[#0b162f] p-6 rounded-3xl shadow-sm border border-blue-500/25">
        <div>
          <button
            type="button"
            onClick={() => navigate('/painel')}
            className="text-xs font-bold text-[#38bdf8] hover:text-white flex items-center gap-1 mb-1 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Voltar ao Painel
          </button>
          <h1 className="text-xl sm:text-2xl font-black text-white">Meus Anúncios</h1>
          <p className="text-xs text-slate-300">
            Gerencie seus veículos, emita recibos/contratos em PDF e simule financiamentos
          </p>
        </div>
        <div className="flex items-center gap-3">
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="bg-[#060f24] border border-blue-500/30 rounded-xl px-3 py-2 text-xs font-semibold text-white cursor-pointer"
          >
            <option value="todos">Todos os Status</option>
            <option value="ativos">Ativos / Publicados</option>
            <option value="pendentes">Pendentes de Moderação</option>
            <option value="vendidos">Vendidos</option>
          </select>
          <button
            type="button"
            onClick={() => navigate('/anunciar')}
            className="bg-[#1877f2] hover:bg-[#0f5fc8] text-white px-4 py-2.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow cursor-pointer whitespace-nowrap"
          >
            <PlusCircle className="w-4 h-4" /> Novo Anúncio
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-[#0b162f] p-16 rounded-3xl text-center border border-blue-500/25 space-y-4">
          <Truck className="w-12 h-12 text-slate-400 mx-auto" />
          <h3 className="text-base font-bold text-white">Nenhum anúncio encontrado</h3>
          <p className="text-xs text-slate-300">
            Você ainda não possui anúncios nesta categoria.
          </p>
          <button
            type="button"
            onClick={() => navigate('/anunciar')}
            className="bg-[#1877f2] hover:bg-[#0f5fc8] text-white px-5 py-2.5 rounded-xl text-xs font-bold shadow cursor-pointer"
          >
            Criar Primeiro Anúncio
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {filtered.map((truck) => {
            const img =
              truck.imagens?.[0]?.image_url ||
              '/src/assets/images/truck_actros_white_1794670547112.jpg';
            return (
              <div
                key={truck.id}
                className="bg-[#0b162f] p-5 rounded-3xl border border-blue-500/25 shadow-sm flex flex-col lg:flex-row items-start lg:items-center justify-between gap-5"
              >
                <div className="flex items-center gap-4 w-full lg:w-auto">
                  <OptimizedImage
                    src={img}
                    alt={truck.titulo}
                    variant="thumb"
                    wrapperClassName="w-24 h-20 rounded-2xl shrink-0"
                    className="w-full h-full object-cover"
                  />
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap gap-2">
                      {truck.status_publicacao === 'aprovado' && !truck.vendido && (
                        <span className="bg-emerald-500/15 text-[#4ade80] border border-emerald-500/30 text-[10px] font-bold px-2.5 py-0.5 rounded-full">
                          Publicado
                        </span>
                      )}
                      {truck.status_publicacao === 'pendente' && (
                        <span className="bg-amber-500/15 text-[#facc15] border border-amber-500/30 text-[10px] font-bold px-2.5 py-0.5 rounded-full">
                          Em Moderação
                        </span>
                      )}
                      {truck.vendido && (
                        <span className="bg-red-500/15 text-red-300 border border-red-500/30 text-[10px] font-bold px-2.5 py-0.5 rounded-full">
                          Vendido
                        </span>
                      )}
                    </div>
                    <h3
                      className="text-sm font-bold text-white cursor-pointer hover:text-[#38bdf8] transition truncate"
                      onClick={() => navigate(`/caminhoes/${truck.id}`)}
                    >
                      {truck.titulo}
                    </h3>
                    <div className="text-xs font-black text-[#4ade80] tabular-nums">
                      {formatPrice(truck.preco)}
                    </div>
                    <div className="text-[11px] text-slate-300 flex items-center gap-3 tabular-nums">
                      <span>
                        <Eye className="w-3 h-3 inline mr-1" />
                        {truck.views} views
                      </span>
                      <span>
                        <Phone className="w-3 h-3 inline mr-1" />
                        {truck.cliques_whatsapp} WhatsApp
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 w-full lg:w-auto justify-start lg:justify-end flex-wrap">
                  {canIssueSalesDocuments && (
                    <>
                      <button
                        type="button"
                        onClick={() => setReceiptTruck(truck)}
                        className="px-3 py-2 rounded-xl text-xs font-bold bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/35 text-emerald-200 inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                      >
                        <FileCheck2 className="w-3.5 h-3.5" />
                        <span>Recibo</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setContractTruck(truck)}
                        className="px-3 py-2 rounded-xl text-xs font-bold bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-amber-200 inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                      >
                        <FileSignature className="w-3.5 h-3.5" />
                        <span>Contrato</span>
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    onClick={() => setFinancingTruck(truck)}
                    className="px-3 py-2 rounded-xl text-xs font-bold bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/35 text-sky-200 inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                  >
                    <Calculator className="w-3.5 h-3.5" />
                    <span>Financiar</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => markSold(truck.id, !truck.vendido)}
                    className={`px-3 py-2 rounded-xl text-xs font-bold border transition cursor-pointer whitespace-nowrap ${
                      truck.vendido
                        ? 'bg-[#060f24] border-blue-500/25 text-slate-200 hover:bg-white/10'
                        : 'bg-[#060f24] border-emerald-500/40 text-[#4ade80] hover:bg-emerald-600/15'
                    }`}
                  >
                    {truck.vendido ? 'Marcar Disponível' : 'Marcar Vendido'}
                  </button>

                  <button
                    type="button"
                    onClick={() => navigate(`/caminhoes/${truck.id}`)}
                    className="p-2.5 bg-[#060f24] hover:bg-white/10 border border-blue-500/25 rounded-xl text-slate-200 transition cursor-pointer"
                    title="Ver no site"
                    aria-label={`Ver ${truck.titulo} no site`}
                  >
                    <Eye className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => deleteTruck(truck.id)}
                    className="p-2.5 bg-red-500/15 hover:bg-red-500/25 border border-red-500/30 text-red-300 rounded-xl transition cursor-pointer"
                    title="Excluir"
                    aria-label={`Excluir ${truck.titulo}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {canIssueSalesDocuments && receiptTruck && (
        <SalesReceiptModal
          truck={receiptTruck}
          siteSettings={siteSettings}
          defaultSellerName={currentUser?.nome}
          onClose={() => setReceiptTruck(null)}
          onSuccess={(filename) =>
            showToast(`Recibo de Compra e Venda (${filename}) baixado em PDF!`, 'success')
          }
          onError={(msg) => showToast(msg, 'error')}
        />
      )}

      {canIssueSalesDocuments && contractTruck && (
        <SalesContractModal
          truck={contractTruck}
          siteSettings={siteSettings}
          defaultSellerName={currentUser?.nome}
          onClose={() => setContractTruck(null)}
          onSavedLocally={(contract) =>
            showToast(`Contrato ${contract.numeroContrato} salvo localmente!`, 'success')
          }
          onSuccess={(filename) =>
            showToast(`Contrato de Compra e Venda (${filename}) baixado em PDF!`, 'success')
          }
          onError={(msg) => showToast(msg, 'error')}
        />
      )}

      {financingTruck && (
        <FinancingSimulatorModal
          trucks={myTrucks.length > 0 ? myTrucks : trucks}
          initialTruckId={financingTruck.id}
          sitePhone={siteSettings.phone}
          onClose={() => setFinancingTruck(null)}
          onOpenContract={
            canIssueSalesDocuments
              ? (truck) => {
                  setFinancingTruck(null);
                  setContractTruck(truck);
                }
              : undefined
          }
          onNotify={(msg, type = 'info') => showToast(msg, type)}
        />
      )}
    </div>
  );
};
