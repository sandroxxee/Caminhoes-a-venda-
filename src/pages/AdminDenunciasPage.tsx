import React, { useEffect, useState } from 'react';
import {
  Flag,
  RefreshCw,
  ExternalLink,
  PauseCircle,
  XCircle,
  CheckCircle2,
  Trash2,
  ShieldAlert,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { ListingReportItem, ListingReportReason, ListingReportStatus } from '../types';
import {
  fetchAdminReportsApi,
  updateAdminReportApi,
} from '../services/adminPersistenceService';

const REASON_LABELS: Record<ListingReportReason, string> = {
  anuncio_duplicado: 'Anúncio duplicado',
  suspeita_golpe: 'Suspeita de golpe / preço irreal',
  veiculo_vendido: 'Veículo já vendido',
  fotos_falsas: 'Fotos falsas ou de terceiros',
  informacoes_incorretas: 'Informações incorretas',
  contato_invalido: 'Contato inválido',
  outros: 'Outros motivos',
};

const STATUS_LABELS: Record<ListingReportStatus, string> = {
  aberta: 'Aberta',
  em_analise: 'Em análise',
  resolvida: 'Resolvida',
  descartada: 'Descartada',
};

export const AdminDenunciasPage: React.FC = () => {
  const { navigate, showToast, refreshSupabaseCatalog } = useApp();
  const [reports, setReports] = useState<ListingReportItem[]>([]);
  const [openByListing, setOpenByListing] = useState<Record<string, number>>({});
  const [statusFilter, setStatusFilter] = useState<'todas' | ListingReportStatus>('aberta');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadReports = async (filter: 'todas' | ListingReportStatus) => {
    setLoading(true);
    setErrorMsg(null);
    const res = await fetchAdminReportsApi(filter);
    if (!res.ok) {
      setErrorMsg(res.error || 'Não foi possível carregar as denúncias.');
    } else {
      setReports(res.reports || []);
      setOpenByListing(res.openByListing || {});
    }
    setLoading(false);
  };

  useEffect(() => {
    void loadReports(statusFilter);
  }, [statusFilter]);

  const handleAction = async (
    report: ListingReportItem,
    status: ListingReportStatus,
    listingAction?: 'pausar' | 'reprovar' | 'reativar'
  ) => {
    setBusyId(report.id);
    const res = await updateAdminReportApi(report.id, {
      status,
      ...(listingAction ? { listing_action: listingAction } : {}),
    });
    setBusyId(null);

    if (!res.ok) {
      showToast(res.error || 'Erro ao atualizar denúncia.', 'error');
      return;
    }

    showToast(
      listingAction === 'pausar'
        ? 'Anúncio pausado para moderação e denúncias atualizadas.'
        : listingAction === 'reprovar'
          ? 'Anúncio reprovado e denúncias resolvidas.'
          : listingAction === 'reativar'
            ? 'Anúncio reativado e denúncia descartada.'
            : `Denúncia marcada como "${STATUS_LABELS[status]}".`,
      'success'
    );
    await loadReports(statusFilter);
    if (listingAction) {
      await refreshSupabaseCatalog({ silent: true });
    }
  };

  return (
    <div className="site-container py-8 space-y-6">
      <div className="bg-white dark:bg-[#0b162f] p-6 rounded-3xl border border-slate-200 dark:border-blue-500/25 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-red-50 dark:bg-red-500/15 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0">
            <Flag className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
              Denúncias de Anúncios
            </h1>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Anúncios com 3+ denúncias distintas são pausados automaticamente até sua revisão.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void loadReports(statusFilter)}
          disabled={loading}
          className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#060f24] dark:hover:bg-blue-950/60 text-xs font-extrabold text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Atualizar
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {(['aberta', 'em_analise', 'resolvida', 'descartada', 'todas'] as const).map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={`px-3.5 py-2 rounded-xl text-xs font-extrabold cursor-pointer transition ${
              statusFilter === st
                ? 'bg-[#1877f2] text-white shadow-sm'
                : 'bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 text-slate-700 dark:text-slate-300'
            }`}
          >
            {st === 'todas' ? 'Todas' : STATUS_LABELS[st]}
          </button>
        ))}
      </div>

      {errorMsg && (
        <div className="rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-500/40 p-4 text-xs font-bold text-red-700 dark:text-red-200">
          {errorMsg}
        </div>
      )}

      {loading ? (
        <div className="bg-white dark:bg-[#0b162f] p-12 rounded-3xl border border-slate-200 dark:border-blue-500/25 text-center text-xs font-bold text-slate-500">
          Carregando denúncias...
        </div>
      ) : reports.length === 0 ? (
        <div className="bg-white dark:bg-[#0b162f] p-12 rounded-3xl border border-slate-200 dark:border-blue-500/25 text-center space-y-2">
          <ShieldAlert className="w-10 h-10 text-emerald-500 mx-auto" />
          <h2 className="text-sm font-black text-slate-900 dark:text-white">
            Nenhuma denúncia neste filtro
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Todas as sinalizações de compradores e revendas aparecem aqui em ordem cronológica.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {reports.map((report) => {
            const countOnListing = openByListing[report.listing_id] || 0;
            const isBusy = busyId === report.id;
            return (
              <div
                key={report.id}
                data-testid={`admin-report-row-${report.id}`}
                className="bg-white dark:bg-[#0b162f] p-5 rounded-3xl border border-slate-200 dark:border-blue-500/25 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                    <span className="px-2.5 py-0.5 rounded-full bg-red-100 dark:bg-red-500/20 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-500/35">
                      {REASON_LABELS[report.motivo] || report.motivo}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                      {STATUS_LABELS[report.status]}
                    </span>
                    {countOnListing > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 font-black">
                        {countOnListing} denúncia(s) aberta(s) neste anúncio
                      </span>
                    )}
                    <span className="text-slate-400">
                      {new Date(report.created_at).toLocaleString('pt-BR')}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => navigate(`/caminhoes/${report.listing_id}`)}
                    className="text-sm font-black text-slate-900 dark:text-white hover:text-[#1877f2] dark:hover:text-[#38bdf8] inline-flex items-center gap-1.5 cursor-pointer text-left"
                  >
                    <span>{report.listing_titulo}</span>
                    <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                  </button>

                  {report.observacao && (
                    <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-[#060f24] rounded-xl px-3 py-2 border border-slate-200/80 dark:border-blue-500/20">
                      "{report.observacao}"
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleAction(report, 'resolvida', 'pausar')}
                    className="px-3 py-2 rounded-xl text-xs font-bold bg-amber-50 hover:bg-amber-100 dark:bg-amber-500/15 dark:hover:bg-amber-500/25 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-500/40 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <PauseCircle className="w-3.5 h-3.5" /> Pausar anúncio
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleAction(report, 'resolvida', 'reprovar')}
                    className="px-3 py-2 rounded-xl text-xs font-bold bg-red-600 hover:bg-red-700 text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <XCircle className="w-3.5 h-3.5" /> Reprovar anúncio
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleAction(report, 'resolvida')}
                    className="px-3 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Resolver
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleAction(report, 'descartada', 'reativar')}
                    className="px-3 py-2 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 dark:bg-[#060f24] dark:hover:bg-white/10 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-blue-500/25 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Descartar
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
