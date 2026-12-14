import React, { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { OptimizedImage } from '../components/OptimizedImage';
import { RejectListingModal } from '../components/RejectListingModal';
import type { TruckItem } from '../types';
import {
  CheckCircle,
  XCircle,
  Truck,
  CheckCheck,
  ExternalLink,
  ListFilter,
  Clock,
  ArrowUpDown,
} from 'lucide-react';

function formatQueueAge(createdAt?: string): string {
  const ts = Date.parse(String(createdAt || ''));
  if (!Number.isFinite(ts)) return 'Recente';
  const diffMin = Math.max(0, Math.floor((Date.now() - ts) / 60_000));
  if (diffMin < 60) return `há ${Math.max(1, diffMin)} min`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `há ${diffHours}h`;
  const diffDays = Math.floor(diffHours / 24);
  return `há ${diffDays} dia${diffDays === 1 ? '' : 's'}`;
}

export const AdminPendentes: React.FC = () => {
  const { trucks, users, approveTruck, bulkUpdateTrucks, rejectTruck, navigate, prefetch } = useApp();
  const [confirmApproveAll, setConfirmApproveAll] = useState(false);
  const [sortOrder, setSortOrder] = useState<'oldest' | 'newest'>('oldest');
  const [rejectingTruck, setRejectingTruck] = useState<TruckItem | null>(null);

  const userLabelById = useMemo(() => {
    const map = new Map<string, string>();
    for (const u of users) {
      map.set(u.id, u.empresa_nome || u.nome || u.email);
    }
    return map;
  }, [users]);

  const pendingTrucks = useMemo(() => {
    return trucks
      .filter((t) => t.status_publicacao === 'pendente')
      .sort((a, b) => {
        const ta = Date.parse(a.created_at || '') || 0;
        const tb = Date.parse(b.created_at || '') || 0;
        return sortOrder === 'oldest' ? ta - tb : tb - ta;
      });
  }, [trucks, sortOrder]);

  const formatPrice = (val: number) => {
    if (!Number.isFinite(val) || val <= 0) return 'Valor a consultar';
    return new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: 'BRL',
      maximumFractionDigits: 0,
    }).format(val);
  };

  const handleApproveAll = () => {
    if (pendingTrucks.length === 0) return;
    const ids = pendingTrucks.map((t) => t.id);
    bulkUpdateTrucks(
      ids,
      { status_publicacao: 'aprovado', published_at: new Date().toISOString() },
      `${ids.length} anúncio(s) pendente(s) aprovado(s) em lote`
    );
    setConfirmApproveAll(false);
  };

  return (
    <div className="site-container py-8 space-y-6">
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 bg-white dark:bg-[#0b162f] p-6 rounded-3xl shadow-sm border border-slate-200 dark:border-blue-500/25">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
            Fila de Moderação de Anúncios ({pendingTrucks.length})
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
            Conferência editorial e de formato dos anúncios enviados por terceiros (não constitui vistoria técnica, mecânica ou documental)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {pendingTrucks.length > 1 && (
            <button
              type="button"
              onClick={() => setSortOrder((prev) => (prev === 'oldest' ? 'newest' : 'oldest'))}
              className="px-3.5 py-2.5 rounded-xl text-xs font-bold border border-slate-200 dark:border-blue-500/30 bg-slate-50 hover:bg-blue-50 dark:bg-[#060f24] dark:hover:bg-blue-950/60 text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowUpDown className="w-3.5 h-3.5" />
              {sortOrder === 'oldest' ? 'Mais antigos primeiro' : 'Mais recentes primeiro'}
            </button>
          )}

          <button
            type="button"
            onClick={() => navigate('/admin/anuncios')}
            onPointerEnter={() => prefetch('/admin/anuncios')}
            className="px-4 py-2.5 rounded-xl text-xs font-bold border border-slate-200 dark:border-blue-500/30 bg-slate-50 hover:bg-blue-50 dark:bg-[#060f24] dark:hover:bg-blue-950/60 text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ListFilter className="w-3.5 h-3.5" /> Ver Todos os Anúncios
          </button>

          {pendingTrucks.length > 1 &&
            (confirmApproveAll ? (
              <div className="flex items-center gap-2 bg-emerald-500/10 border border-emerald-500/40 rounded-xl px-3 py-1.5">
                <span className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
                  Aprovar todos ({pendingTrucks.length})?
                </span>
                <button
                  type="button"
                  data-testid="admin-confirm-approve-all-btn"
                  onClick={handleApproveAll}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold cursor-pointer"
                >
                  Confirmar
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmApproveAll(false)}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
                >
                  Cancelar
                </button>
              </div>
            ) : (
              <button
                type="button"
                data-testid="admin-approve-all-btn"
                onClick={() => setConfirmApproveAll(true)}
                className="px-4 py-2.5 rounded-xl text-xs font-extrabold bg-emerald-600 hover:bg-emerald-500 text-white inline-flex items-center gap-1.5 cursor-pointer shadow-sm"
              >
                <CheckCheck className="w-4 h-4" /> Aprovar Todos ({pendingTrucks.length})
              </button>
            ))}
        </div>
      </div>

      {pendingTrucks.length === 0 ? (
        <div className="bg-white dark:bg-[#0b162f] p-14 rounded-3xl text-center border border-slate-200 dark:border-blue-500/25 space-y-4">
          <Truck className="w-12 h-12 text-slate-400 mx-auto" />
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            Nenhum anúncio pendente
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Todos os anúncios da fila já foram moderados.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => navigate('/admin/anuncios')}
              className="bg-[#1877f2] hover:bg-[#0f5fc8] text-white px-5 py-2.5 rounded-xl text-xs font-bold cursor-pointer"
            >
              Ir para Todos os Anúncios
            </button>
            <button
              type="button"
              onClick={() => navigate('/admin')}
              className="bg-slate-100 hover:bg-slate-200 dark:bg-[#060f24] dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 px-5 py-2.5 rounded-xl text-xs font-bold cursor-pointer"
            >
              Voltar ao Painel Admin
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5">
          {pendingTrucks.map((truck, idx) => {
            const img =
              truck.imagens?.[0]?.image_url ||
              '/src/assets/images/truck_actros_white_1794670547112.jpg';
            const isTopRow = idx < 3;
            const advertiserLabel = userLabelById.get(truck.user_id) || truck.user_id;
            return (
              <div
                key={truck.id}
                className={`${
                  isTopRow ? 'card-perf' : 'cv-auto cv-auto-row truck-row-perf'
                } bg-white dark:bg-[#0b162f] p-6 rounded-3xl border border-slate-200 dark:border-blue-500/25 shadow-sm flex flex-col md:flex-row items-center justify-between gap-6`}
              >
                <div className="flex items-center gap-4 w-full md:w-auto">
                  <OptimizedImage
                    src={img}
                    alt={truck.titulo}
                    variant="thumb"
                    priority={isTopRow}
                    nativeLazy
                    useCvAuto={!isTopRow}
                    wrapperClassName="w-32 h-24 rounded-2xl shrink-0"
                    className="w-full h-full object-cover"
                  />
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 text-[10px] font-bold px-2.5 py-0.5 rounded-full">
                        Aguardando Aprovação
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                        <Clock className="w-3 h-3" /> Na fila {formatQueueAge(truck.created_at)}
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">
                      {truck.titulo}
                    </h3>
                    <div className="text-xs font-black text-[#1877f2] dark:text-[#38bdf8]">
                      {formatPrice(truck.preco)} • {truck.cidade}/{truck.estado} • Anunciante: {advertiserLabel}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-1">
                      {truck.descricao}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto justify-end">
                  <button
                    type="button"
                    onClick={() => navigate(`/caminhoes/${truck.id}`)}
                    className="bg-slate-100 hover:bg-slate-200 dark:bg-[#060f24] dark:hover:bg-blue-950/60 text-slate-800 dark:text-slate-200 px-3.5 py-2.5 rounded-xl text-xs font-bold transition inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" /> Abrir
                  </button>
                  <button
                    type="button"
                    onClick={() => approveTruck(truck.id)}
                    className="bg-emerald-600 hover:bg-emerald-500 text-white px-5 py-2.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow cursor-pointer"
                  >
                    <CheckCircle className="w-4 h-4" /> Aprovar
                  </button>
                  <button
                    type="button"
                    data-testid={`admin-pendentes-reject-${truck.id}`}
                    onClick={() => setRejectingTruck(truck)}
                    className="bg-red-600 hover:bg-red-500 text-white px-5 py-2.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow cursor-pointer"
                  >
                    <XCircle className="w-4 h-4" /> Reprovar
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {rejectingTruck && (
        <RejectListingModal
          truckTitle={rejectingTruck.titulo}
          onClose={() => setRejectingTruck(null)}
          onConfirm={(reason) => {
            rejectTruck(rejectingTruck.id, reason);
            setRejectingTruck(null);
          }}
        />
      )}
    </div>
  );
};
