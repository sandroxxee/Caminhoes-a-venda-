import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import {
  fetchAdminIntelligenceOverviewApi,
  updateAdminIntelligenceConfigApi,
  runAdminIntelligenceMaintenanceApi,
  executeAdminIntelligenceActionApi,
  type AdminIntelligenceOverview,
  type AdminIntelligenceModerationAction,
} from '../services/intelligenceService';
import { updateAdminReportApi } from '../services/adminPersistenceService';
import { buildTruckListingPath } from '../utils/smartShare';
import { OperationalCommandCenter } from '../components/OperationalCommandCenter';
import type { TruckItem, UserProfile } from '../types';
import {
  ShieldCheck,
  RefreshCw,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Star,
  PauseCircle,
  PlayCircle,
  Trash2,
  ExternalLink,
  Search,
  Sliders,
  Users,
  Clock,
  Eye,
  Phone,
  Ban,
  Check,
  MessageSquareWarning,
  RotateCcw,
} from 'lucide-react';

type IntelligenceTab =
  | 'comando'
  | 'horarios'
  | 'integracoes'
  | 'automacao'
  | 'pendentes'
  | 'aprovados'
  | 'reprovados'
  | 'denuncias'
  | 'duplicados'
  | 'baixa_qualidade'
  | 'anunciantes'
  | 'destaques'
  | 'renovacoes'
  | 'monitoramento'
  | 'regras';

function formatBRL(val: number): string {
  if (!Number.isFinite(val) || val <= 0) return 'A consultar';
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0,
  }).format(val);
}

function formatDateTime(iso?: string): string {
  if (!iso) return '—';
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '—';
  return new Date(ts).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getProfileLabel(perfil?: UserProfile['cadastro_perfil']): string {
  if (perfil === 'proprietario') return 'Proprietário';
  if (perfil === 'revenda') return 'Revenda / Loja';
  if (perfil === 'transportadora') return 'Transportadora';
  if (perfil === 'intermediario') return 'Intermediário';
  if (perfil === 'particular') return 'Particular';
  return 'Não informado';
}

export const AdminIntelligencePage: React.FC = () => {
  const {
    trucks,
    permissions,
    navigate,
    showToast,
    refreshSupabaseCatalog,
    updateUserVerification,
  } = useApp();

  const [overview, setOverview] = useState<AdminIntelligenceOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<IntelligenceTab>('pendentes');
  const [searchTerm, setSearchTerm] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [maintenanceBusy, setMaintenanceBusy] = useState(false);
  const [configSaving, setConfigSaving] = useState(false);

  // Inline moderation reason modal (avoids window.prompt / window.alert)
  const [reasonModal, setReasonModal] = useState<{
    listingId: string;
    titulo: string;
    action: 'reprovar' | 'solicitar_correcao' | 'suspender';
  } | null>(null);
  const [reasonText, setReasonText] = useState('');
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    const res = await fetchAdminIntelligenceOverviewApi();
    setLoading(false);
    if (!res.ok) {
      showToast(res.error || 'Falha ao carregar Central de Inteligência.', 'error');
      return;
    }
    setOverview(res);
  }, [showToast]);

  useEffect(() => {
    if (permissions.canAccessAdmin) {
      void loadOverview();
    }
  }, [permissions.canAccessAdmin, loadOverview]);

  const handleListingAction = async (
    listingId: string,
    action: AdminIntelligenceModerationAction,
    motivo?: string
  ) => {
    setBusyId(listingId);
    const res = await executeAdminIntelligenceActionApi(listingId, action, motivo);
    setBusyId(null);
    if (!res.ok) {
      showToast(res.error || 'Erro ao executar ação administrativa.', 'error');
      return;
    }
    const labels: Record<AdminIntelligenceModerationAction, string> = {
      aprovar: 'Anúncio aprovado e publicado.',
      reprovar: 'Anúncio reprovado e criador notificado.',
      solicitar_correcao: 'Solicitação de correção enviada ao anunciante.',
      suspender: 'Anúncio suspenso temporariamente.',
      reativar: 'Anúncio reativado no catálogo.',
      remover: 'Anúncio removido do catálogo.',
      destacar: 'Anúncio colocado em destaque.',
      remover_destaque: 'Destaque removido do anúncio.',
      marcar_vendido: 'Anúncio marcado como vendido.',
      reabrir: 'Anúncio reaberto no catálogo.',
    };
    showToast(labels[action], 'success');
    setReasonModal(null);
    setReasonText('');
    setConfirmRemoveId(null);
    await Promise.all([
      refreshSupabaseCatalog({ forceRefresh: true, silent: true }),
      loadOverview(),
    ]);
  };

  const handleRunMaintenance = async () => {
    setMaintenanceBusy(true);
    const res = await runAdminIntelligenceMaintenanceApi();
    setMaintenanceBusy(false);
    if (!res.ok) {
      showToast(res.error || 'Erro ao executar rotina de manutenção.', 'error');
      return;
    }
    showToast(
      `Rotina concluída: ${res.renewedCount || 0} renovação(ões) 7d, ${res.monitoringNotifiedCount || 0} aviso(s) enviado(s), ${res.monitoringAdjustedCount || 0} ajuste(s).`,
      'success'
    );
    await Promise.all([
      refreshSupabaseCatalog({ forceRefresh: true, silent: true }),
      loadOverview(),
    ]);
  };

  const handleReportStatus = async (
    reportId: string,
    status: 'em_analise' | 'resolvida' | 'descartada',
    listingAction?: 'pausar' | 'reprovar' | 'reativar'
  ) => {
    setBusyId(reportId);
    const res = await updateAdminReportApi(reportId, {
      status,
      ...(listingAction ? { listing_action: listingAction } : {}),
    });
    setBusyId(null);
    if (!res.ok) {
      showToast(res.error || 'Não foi possível atualizar a denúncia.', 'error');
      return;
    }
    showToast('Denúncia atualizada com registro de auditoria.', 'success');
    await Promise.all([
      refreshSupabaseCatalog({ forceRefresh: true, silent: true }),
      loadOverview(),
    ]);
  };

  const handleToggleUserVerification = async (userId: string, verified: boolean) => {
    setBusyId(userId);
    const res = await updateUserVerification(userId, verified);
    setBusyId(null);
    if (!res.ok) {
      showToast(res.error || 'Erro ao atualizar validação da conta.', 'error');
      return;
    }
    await loadOverview();
  };

  const handleConfigToggle = async (patch: Record<string, boolean | number>) => {
    setConfigSaving(true);
    const res = await updateAdminIntelligenceConfigApi(patch);
    setConfigSaving(false);
    if (!res.ok || !res.config) {
      showToast(res.error || 'Erro ao salvar regras.', 'error');
      return;
    }
    setOverview((prev) => (prev ? { ...prev, config: res.config } : prev));
    showToast('Regras da Central de Inteligência atualizadas.', 'success');
  };

  const qualityByListing = overview?.qualityByListing || {};
  const priceByListing = overview?.priceByListing || {};
  const renewalByListing = overview?.renewalByListing || {};

  const filteredListingsForTab = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const matchesSearch = (t: TruckItem) =>
      !q ||
      `${t.titulo} ${t.marca} ${t.modelo} ${t.cidade} ${t.estado} ${t.id}`
        .toLowerCase()
        .includes(q);

    if (activeTab === 'pendentes') {
      return trucks.filter((t) => t.status_publicacao === 'pendente' && matchesSearch(t));
    }
    if (activeTab === 'aprovados') {
      return trucks.filter(
        (t) => t.status_publicacao === 'aprovado' && !t.vendido && !t.suspenso && matchesSearch(t)
      );
    }
    if (activeTab === 'reprovados') {
      return trucks.filter(
        (t) => (t.status_publicacao === 'reprovado' || t.suspenso) && matchesSearch(t)
      );
    }
    if (activeTab === 'duplicados') {
      return trucks.filter((t) => Boolean(t.possivel_duplicado) && matchesSearch(t));
    }
    if (activeTab === 'baixa_qualidade') {
      return trucks
        .filter((t) => {
          const score = qualityByListing[t.id]?.score ?? t.quality_score ?? 100;
          return score < 75 && !t.vendido && matchesSearch(t);
        })
        .sort(
          (a, b) =>
            (qualityByListing[a.id]?.score ?? a.quality_score ?? 100) -
            (qualityByListing[b.id]?.score ?? b.quality_score ?? 100)
        );
    }
    if (activeTab === 'destaques') {
      return trucks.filter((t) => Boolean(t.destaque) && !t.vendido && matchesSearch(t));
    }
    return [];
  }, [trucks, activeTab, searchTerm, qualityByListing]);

  const summary = overview?.summary;
  const sellerTrustByUser = useMemo(() => {
    const map = new Map((overview?.sellerTrustProfiles || []).map((p) => [p.userId, p]));
    return map;
  }, [overview?.sellerTrustProfiles]);

  if (!permissions.canAccessAdmin) {
    return null;
  }

  const tabs: Array<{ id: IntelligenceTab; label: string; count?: number }> = [
    { id: 'comando', label: 'Comando & Metas Diárias' },
    { id: 'horarios', label: 'Melhores Horários & Seleção' },
    { id: 'integracoes', label: 'APIs, Contas & IAs' },
    { id: 'automacao', label: 'Automações & Aprendizado' },
    { id: 'pendentes', label: 'Pendentes', count: summary?.pendingCount },
    { id: 'aprovados', label: 'Aprovados', count: summary?.approvedCount },
    { id: 'reprovados', label: 'Reprovados / Suspensos', count: summary?.rejectedCount },
    { id: 'denuncias', label: 'Denúncias', count: summary?.openReportsCount },
    { id: 'duplicados', label: 'Duplicidades', count: summary?.duplicatesCount },
    { id: 'baixa_qualidade', label: 'Baixa Qualidade', count: summary?.lowQualityCount },
    { id: 'anunciantes', label: 'Anunciantes & Confiança', count: summary?.pendingVerificationsCount },
    { id: 'destaques', label: 'Em Destaque', count: summary?.featuredCount },
    { id: 'renovacoes', label: 'Renovações 7d', count: summary?.renewalsCount },
    { id: 'monitoramento', label: 'Monitoramento', count: summary?.monitoringCount },
    { id: 'regras', label: 'Regras & Auditoria' },
  ];

  const renderListingCard = (truck: TruckItem) => {
    const quality = qualityByListing[truck.id];
    const price = priceByListing[truck.id];
    const renewal = renewalByListing[truck.id];
    const trust = sellerTrustByUser.get(truck.user_id);
    const thumb = truck.imagens?.[0]?.image_url || '/src/assets/images/truck_actros_white_1794670547112.jpg';
    const isBusy = busyId === truck.id;

    return (
      <article
        key={truck.id}
        data-testid={`admin-intel-card-${truck.id}`}
        className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 rounded-2xl p-4 sm:p-5 space-y-3.5 shadow-sm"
      >
        <div className="flex flex-col md:flex-row gap-4 justify-between">
          <div className="flex items-start gap-3.5 min-w-0">
            <img
              src={thumb}
              alt={truck.titulo}
              className="w-24 h-20 sm:w-28 sm:h-22 rounded-xl object-cover shrink-0 bg-slate-100 dark:bg-slate-900"
            />
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                <span className="uppercase tracking-wide text-slate-700 dark:text-slate-200 font-bold">
                  {truck.status_publicacao === 'aprovado'
                    ? truck.suspenso
                      ? 'Suspenso'
                      : 'Ativo'
                    : truck.status_publicacao === 'reprovado'
                      ? 'Reprovado'
                      : 'Pendente'}
                </span>
                <span aria-hidden="true">·</span>
                <span>{truck.marca} {truck.modelo} ({truck.ano_fabricacao})</span>
                <span aria-hidden="true">·</span>
                <span>{truck.cidade}/{truck.estado}</span>
                {truck.destaque && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-amber-700 dark:text-amber-300 font-bold">Em destaque</span>
                  </>
                )}
              </div>

              <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white leading-snug truncate">
                {truck.titulo}
              </h3>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                <span className="font-black text-emerald-700 dark:text-emerald-400 tabular-nums">
                  {formatBRL(truck.preco)}
                </span>
                {quality && (
                  <span
                    className={`font-bold tabular-nums ${
                      quality.score >= 90
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : quality.score >= 75
                          ? 'text-blue-700 dark:text-sky-300'
                          : quality.score >= 50
                            ? 'text-amber-700 dark:text-amber-300'
                            : 'text-red-700 dark:text-red-400'
                    }`}
                  >
                    Qualidade: {quality.score}/100 ({quality.bandLabel})
                  </span>
                )}
                {price && (
                  <span className="text-slate-600 dark:text-slate-300 font-medium">
                    Preço: {price.classificationLabel} ({price.originLabel})
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1">
                  <Eye className="w-3.5 h-3.5" /> {truck.views || 0} views
                </span>
                <span className="inline-flex items-center gap-1">
                  <Phone className="w-3.5 h-3.5" /> {truck.cliques_whatsapp || 0} WhatsApp
                </span>
                {trust && (
                  <span>
                    Anunciante: {trust.nome} · Confiança interna: <strong className="text-slate-800 dark:text-slate-200">{trust.trustScore}/100 ({trust.tierLabel})</strong>
                  </span>
                )}
                {renewal?.eligible && (
                  <span>
                    Próx. renovação 7d em {renewal.daysUntilNextBump} dia(s) (ciclos: {truck.republish_count || 0})
                  </span>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigate(buildTruckListingPath(truck))}
            className="self-start px-3 py-2 rounded-xl border border-slate-200 dark:border-blue-500/30 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5 inline-flex items-center gap-1.5 cursor-pointer shrink-0 min-h-[40px]"
          >
            <ExternalLink className="w-3.5 h-3.5" /> Abrir anúncio
          </button>
        </div>

        {(truck.possivel_duplicado || truck.suspenso_motivo || (quality && quality.suggestions.length > 0)) && (
          <div className="bg-slate-50 dark:bg-[#060f24] border border-slate-200/80 dark:border-blue-500/20 rounded-xl p-3 text-xs space-y-1">
            {truck.possivel_duplicado && (
              <p className="font-bold text-amber-800 dark:text-amber-300">
                Alerta de possível duplicidade: {truck.duplicado_motivo || `Semelhante ao anúncio ${truck.duplicado_referencia_id || ''}`}
              </p>
            )}
            {truck.suspenso_motivo && (
              <p className="font-bold text-red-700 dark:text-red-300">
                Motivo da suspensão: {truck.suspenso_motivo}
              </p>
            )}
            {quality && quality.suggestions.length > 0 && (
              <p className="text-slate-600 dark:text-slate-300">
                Melhorias detectadas: {quality.suggestions.slice(0, 3).join(' ')}
              </p>
            )}
          </div>
        )}

        {/* Unified 1-click Moderation Actions */}
        <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-100 dark:border-blue-500/15">
          {(truck.status_publicacao !== 'aprovado' || truck.suspenso) && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() =>
                void handleListingAction(truck.id, truck.suspenso ? 'reativar' : 'aprovar')
              }
              className="px-3.5 py-2 min-h-[40px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{truck.suspenso ? 'Reativar' : 'Aprovar'}</span>
            </button>
          )}

          <button
            type="button"
            disabled={isBusy}
            onClick={() => {
              setReasonText('');
              setReasonModal({ listingId: truck.id, titulo: truck.titulo, action: 'solicitar_correcao' });
            }}
            className="px-3.5 py-2 min-h-[40px] rounded-xl bg-amber-50 hover:bg-amber-100 dark:bg-amber-500/15 dark:hover:bg-amber-500/25 border border-amber-300 dark:border-amber-400/40 text-amber-900 dark:text-amber-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <MessageSquareWarning className="w-3.5 h-3.5" />
            <span>Corrigir</span>
          </button>

          {truck.status_publicacao !== 'reprovado' && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => {
                setReasonText('');
                setReasonModal({ listingId: truck.id, titulo: truck.titulo, action: 'reprovar' });
              }}
              className="px-3.5 py-2 min-h-[40px] rounded-xl bg-red-50 hover:bg-red-100 dark:bg-red-500/15 dark:hover:bg-red-500/25 border border-red-200 dark:border-red-500/35 text-red-700 dark:text-red-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <XCircle className="w-3.5 h-3.5" />
              <span>Reprovar</span>
            </button>
          )}

          {!truck.suspenso && truck.status_publicacao === 'aprovado' && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => {
                setReasonText('');
                setReasonModal({ listingId: truck.id, titulo: truck.titulo, action: 'suspender' });
              }}
              className="px-3.5 py-2 min-h-[40px] rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <PauseCircle className="w-3.5 h-3.5" />
              <span>Suspender</span>
            </button>
          )}

          <button
            type="button"
            disabled={isBusy}
            onClick={() =>
              void handleListingAction(
                truck.id,
                truck.destaque ? 'remover_destaque' : 'destacar'
              )
            }
            className={`px-3.5 py-2 min-h-[40px] rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${
              truck.destaque
                ? 'bg-amber-400 text-slate-950 border-amber-500 hover:bg-amber-300'
                : 'bg-white dark:bg-[#060f24] border-slate-300 dark:border-blue-500/30 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5'
            }`}
          >
            <Star className="w-3.5 h-3.5" />
            <span>{truck.destaque ? 'Remover Destaque' : 'Destacar'}</span>
          </button>

          <button
            type="button"
            disabled={isBusy}
            onClick={() =>
              void handleListingAction(
                truck.id,
                truck.vendido ? 'reabrir' : 'marcar_vendido'
              )
            }
            className="px-3.5 py-2 min-h-[40px] rounded-xl bg-blue-50 hover:bg-blue-100 dark:bg-blue-600/20 dark:hover:bg-blue-600/30 border border-blue-200 dark:border-blue-500/35 text-blue-800 dark:text-sky-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {truck.vendido ? <RotateCcw className="w-3.5 h-3.5" /> : <Check className="w-3.5 h-3.5" />}
            <span>{truck.vendido ? 'Reabrir anúncio' : 'Marcar Vendido'}</span>
          </button>

          {confirmRemoveId === truck.id ? (
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handleListingAction(truck.id, 'remover')}
                className="px-3 py-2 min-h-[40px] rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-black cursor-pointer"
              >
                Confirmar exclusão
              </button>
              <button
                type="button"
                onClick={() => setConfirmRemoveId(null)}
                className="px-2.5 py-2 min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => setConfirmRemoveId(truck.id)}
              className="px-3 py-2 min-h-[40px] rounded-xl border border-red-200 dark:border-red-500/30 text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-500/15 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Remover</span>
            </button>
          )}
        </div>
      </article>
    );
  };

  return (
    <div className="site-container py-6 space-y-6">
      {/* Header */}
      <header className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 rounded-2xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-sm">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-bold text-[#1d4ed8] dark:text-[#38bdf8]">
            <ShieldCheck className="w-4 h-4" />
            <span>Módulo Restrito Administrativo</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
            Central de Inteligência de Anúncios
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-3xl">
            Qualidade automática, detecção de duplicidades, confiança de anunciantes, inteligência de preços, denúncias, renovação 7d e monitoramento em um só lugar.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            data-testid="admin-intel-run-maintenance-btn"
            disabled={maintenanceBusy}
            onClick={() => void handleRunMaintenance()}
            className="px-4 py-2.5 min-h-[44px] rounded-xl bg-[#1877f2] hover:bg-[#1465d1] text-white text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60 shadow-sm"
          >
            <PlayCircle className={`w-4 h-4 ${maintenanceBusy ? 'animate-spin' : ''}`} />
            <span>{maintenanceBusy ? 'Executando...' : 'Executar Rotina 7d & Monitoramento'}</span>
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadOverview()}
            className="px-4 py-2.5 min-h-[44px] rounded-xl border border-slate-300 dark:border-blue-500/30 bg-white dark:bg-[#060f24] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5 text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span>Atualizar</span>
          </button>
        </div>
      </header>

      {/* Compact Real Summary Strip */}
      {summary && (
        <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {[
            { label: 'Pendentes', val: summary.pendingCount, tab: 'pendentes' as IntelligenceTab },
            { label: 'Ativos', val: summary.approvedCount, tab: 'aprovados' as IntelligenceTab },
            { label: 'Denúncias Abertas', val: summary.openReportsCount, tab: 'denuncias' as IntelligenceTab },
            { label: 'Possíveis Duplicados', val: summary.duplicatesCount, tab: 'duplicados' as IntelligenceTab },
            { label: 'Baixa Qualidade', val: summary.lowQualityCount, tab: 'baixa_qualidade' as IntelligenceTab },
            { label: 'Monitoramento', val: summary.monitoringCount, tab: 'monitoramento' as IntelligenceTab },
          ].map((kpi) => (
            <button
              key={kpi.label}
              type="button"
              onClick={() => setActiveTab(kpi.tab)}
              className={`text-left p-3.5 rounded-2xl border transition cursor-pointer ${
                activeTab === kpi.tab
                  ? 'bg-blue-50/80 dark:bg-blue-950/50 border-[#1877f2]'
                  : 'bg-white dark:bg-[#0b162f] border-slate-200 dark:border-blue-500/25 hover:border-blue-400/50'
              }`}
            >
              <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                {kpi.label}
              </div>
              <div className="text-2xl font-black text-slate-900 dark:text-white tabular-nums mt-0.5">
                {kpi.val}
              </div>
            </button>
          ))}
        </section>
      )}

      {/* Segmented Navigation + Search */}
      <div className="space-y-3">
        <div
          role="tablist"
          aria-label="Seções da Central de Inteligência"
          className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar"
        >
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`admin-intel-tab-${tab.id}`}
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-2.5 min-h-[42px] rounded-xl text-xs font-extrabold whitespace-nowrap transition cursor-pointer border ${
                  active
                    ? 'bg-slate-900 dark:bg-[#1877f2] text-white border-slate-900 dark:border-[#1877f2]'
                    : 'bg-white dark:bg-[#0b162f] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-blue-500/25 hover:bg-slate-50 dark:hover:bg-[#102044]'
                }`}
              >
                {tab.label}
                {typeof tab.count === 'number' ? ` (${tab.count})` : ''}
              </button>
            );
          })}
        </div>

        {(activeTab === 'pendentes' ||
          activeTab === 'aprovados' ||
          activeTab === 'reprovados' ||
          activeTab === 'duplicados' ||
          activeTab === 'baixa_qualidade' ||
          activeTab === 'destaques') && (
          <div className="relative max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Filtrar por título, marca, modelo, cidade..."
              className="w-full pl-10 pr-4 py-2.5 min-h-[42px] rounded-xl bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/30 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:border-[#1877f2]"
            />
          </div>
        )}
      </div>

      {/* Operational Command Center Tabs */}
      {(activeTab === 'comando' ||
        activeTab === 'horarios' ||
        activeTab === 'integracoes' ||
        activeTab === 'automacao') && (
        <OperationalCommandCenter
          mode="admin"
          activeSection={
            activeTab === 'comando'
              ? 'overview_goals'
              : activeTab === 'horarios'
                ? 'schedule_selection'
                : activeTab === 'integracoes'
                  ? 'integrations_ai'
                  : 'automation_learning'
          }
          showToast={(msg, type) => showToast(msg, type)}
          onNavigate={navigate}
        />
      )}

      {/* Listing Queues */}
      {(activeTab === 'pendentes' ||
        activeTab === 'aprovados' ||
        activeTab === 'reprovados' ||
        activeTab === 'duplicados' ||
        activeTab === 'baixa_qualidade' ||
        activeTab === 'destaques') && (
        <section className="space-y-3">
          {filteredListingsForTab.length === 0 ? (
            <div className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 rounded-2xl p-10 text-center text-xs font-semibold text-slate-500 dark:text-slate-400">
              Nenhum anúncio encontrado nesta fila no momento.
            </div>
          ) : (
            filteredListingsForTab.map(renderListingCard)
          )}
        </section>
      )}

      {/* Denúncias */}
      {activeTab === 'denuncias' && (
        <section className="space-y-3">
          {(overview?.reports || []).length === 0 ? (
            <div className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 rounded-2xl p-10 text-center text-xs font-semibold text-slate-500 dark:text-slate-400">
              Nenhuma denúncia registrada no servidor.
            </div>
          ) : (
            (overview?.reports || []).map((rep) => (
              <div
                key={rep.id}
                className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 rounded-2xl p-4 sm:p-5 space-y-3 shadow-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="space-y-0.5">
                    <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                      Status: <span className="text-slate-900 dark:text-white uppercase">{rep.status}</span> · Motivo: {rep.motivo} · {formatDateTime(rep.created_at)}
                    </div>
                    <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                      {rep.listing_titulo}
                    </h3>
                    {rep.observacao && (
                      <p className="text-xs text-slate-600 dark:text-slate-300">
                        Relato: {rep.observacao}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate(`/caminhoes/${rep.listing_id}`)}
                    className="px-3 py-2 min-h-[40px] rounded-xl border border-slate-200 dark:border-blue-500/30 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    Ver anúncio
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-100 dark:border-blue-500/15">
                  <button
                    type="button"
                    disabled={busyId === rep.id}
                    onClick={() => void handleReportStatus(rep.id, 'em_analise')}
                    className="px-3 py-2 min-h-[40px] rounded-xl bg-blue-50 dark:bg-blue-600/20 text-blue-800 dark:text-sky-200 text-xs font-bold cursor-pointer"
                  >
                    Marcar Em Análise
                  </button>
                  <button
                    type="button"
                    disabled={busyId === rep.id}
                    onClick={() => void handleReportStatus(rep.id, 'resolvida', 'pausar')}
                    className="px-3 py-2 min-h-[40px] rounded-xl bg-amber-50 dark:bg-amber-500/15 text-amber-900 dark:text-amber-200 text-xs font-bold cursor-pointer"
                  >
                    Resolver &amp; Pausar Anúncio
                  </button>
                  <button
                    type="button"
                    disabled={busyId === rep.id}
                    onClick={() => void handleReportStatus(rep.id, 'resolvida', 'reprovar')}
                    className="px-3 py-2 min-h-[40px] rounded-xl bg-red-50 dark:bg-red-500/15 text-red-700 dark:text-red-300 text-xs font-bold cursor-pointer"
                  >
                    Resolver &amp; Reprovar
                  </button>
                  <button
                    type="button"
                    disabled={busyId === rep.id}
                    onClick={() => void handleReportStatus(rep.id, 'descartada')}
                    className="px-3 py-2 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-xs font-bold cursor-pointer"
                  >
                    Descartar
                  </button>
                </div>
              </div>
            ))
          )}
        </section>
      )}

      {/* Anunciantes Pendentes & Confiança Interna */}
      {activeTab === 'anunciantes' && (
        <section className="space-y-5">
          <div className="space-y-3">
            <h2 className="text-sm font-black uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-2">
              <Users className="w-4 h-4 text-[#1877f2]" />
              Validações de Anunciantes Pendentes ({(overview?.pendingVerifications || []).length})
            </h2>
            {(overview?.pendingVerifications || []).length === 0 ? (
              <div className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 rounded-2xl p-6 text-xs font-semibold text-slate-500 dark:text-slate-400">
                Nenhuma conta pendente de validação cadastral.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {(overview?.pendingVerifications || []).map((u) => (
                  <div
                    key={u.id}
                    className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 rounded-2xl p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1 text-xs">
                      <div className="font-extrabold text-sm text-slate-900 dark:text-white">
                        {u.empresa_nome || u.nome}
                      </div>
                      <div className="text-slate-500 dark:text-slate-400">
                        {u.email} · Perfil: {getProfileLabel(u.cadastro_perfil)} · {u.cidade || '—'}/{u.estado || '—'}
                      </div>
                      <div className="text-slate-600 dark:text-slate-300">
                        Veículo foco: {u.cadastro_tipo_veiculo || '—'} · Fotos: {u.cadastro_origem_fotos || '—'}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={busyId === u.id}
                      onClick={() => void handleToggleUserVerification(u.id, true)}
                      className="self-start px-3.5 py-2 min-h-[40px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer"
                    >
                      Aprovar Cadastro Conferido
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-3">
            <h2 className="text-sm font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
              Sistema Interno de Confiança dos Anunciantes (Uso Exclusivo Admin)
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {(overview?.sellerTrustProfiles || []).map((profile) => (
                <div
                  key={profile.userId}
                  className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 rounded-2xl p-4 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                        {profile.nome}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {profile.email} · {getProfileLabel(profile.cadastroPerfil as UserProfile['cadastro_perfil'])}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-base font-black text-slate-900 dark:text-white tabular-nums">
                        {profile.trustScore}/100
                      </div>
                      <div
                        className={`text-[11px] font-bold ${
                          profile.tier === 'confiavel'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : profile.tier === 'observacao'
                              ? 'text-amber-700 dark:text-amber-300'
                              : 'text-red-700 dark:text-red-400'
                        }`}
                      >
                        {profile.tierLabel}
                      </div>
                    </div>
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-300">
                    Anúncios: {profile.totalListings} ({profile.approvedListings} aprovados) · Denúncias confirmadas: {profile.confirmedReportsCount} · Spam: {profile.spamEventsCount}
                  </div>
                  {profile.reasons.length > 0 && (
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {profile.reasons.join(' · ')}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Renovações 7 dias */}
      {activeTab === 'renovacoes' && (
        <section className="space-y-3">
          {(overview?.renewalHistory || []).length === 0 ? (
            <div className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 rounded-2xl p-10 text-center text-xs font-semibold text-slate-500 dark:text-slate-400">
              Nenhuma renovação automática de 7 dias registrada ainda. Use &ldquo;Executar Rotina 7d &amp; Monitoramento&rdquo; quando houver anúncios elegíveis com 7+ dias.
            </div>
          ) : (
            <div className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 rounded-2xl divide-y divide-slate-100 dark:divide-blue-500/15">
              {(overview?.renewalHistory || []).map((ren) => (
                <div key={ren.id} className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="font-extrabold text-slate-900 dark:text-white">{ren.listing_titulo}</div>
                    <div className="text-slate-500 dark:text-slate-400">
                      Ciclo #{ren.republish_count} · Origem: {ren.source} · {formatDateTime(ren.renewed_at)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate(`/caminhoes/${ren.listing_id}`)}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-blue-500/30 font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    Abrir
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Monitoramento de Disponibilidade */}
      {activeTab === 'monitoramento' && (
        <section className="space-y-3">
          {(overview?.monitoringFindings || []).length === 0 ? (
            <div className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 rounded-2xl p-10 text-center text-xs font-semibold text-slate-500 dark:text-slate-400">
              Todos os anúncios ativos estão dentro dos parâmetros de atualização e disponibilidade.
            </div>
          ) : (
            (overview?.monitoringFindings || []).map((item) => (
              <div
                key={item.listingId}
                className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 rounded-2xl p-4 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                      {item.listingTitulo}
                    </h3>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Sem atualização há {item.daysSinceUpdate} dia(s) · Ação sugerida: <strong className="text-slate-800 dark:text-slate-200">{item.suggestedAction}</strong>
                      {item.alreadyNotified ? ' · Anunciante já notificado' : ''}
                      {item.downgraded ? ' · Prioridade reduzida' : ''}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleListingAction(item.listingId, 'suspender', 'Suspensão por ausência de confirmação de disponibilidade.')}
                      className="px-3 py-2 min-h-[40px] rounded-xl bg-amber-50 dark:bg-amber-500/15 text-amber-900 dark:text-amber-200 text-xs font-bold cursor-pointer"
                    >
                      Suspender Temporariamente
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleListingAction(item.listingId, 'marcar_vendido')}
                      className="px-3 py-2 min-h-[40px] rounded-xl bg-blue-50 dark:bg-blue-600/20 text-blue-800 dark:text-sky-200 text-xs font-bold cursor-pointer"
                    >
                      Marcar Vendido
                    </button>
                  </div>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {item.reasons.join(' ')}
                </p>
              </div>
            ))
          )}
        </section>
      )}

      {/* Regras Configuráveis, Anti-Spam & Auditoria */}
      {activeTab === 'regras' && overview?.config && (
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 rounded-2xl p-5 space-y-4">
            <div className="flex items-center gap-2 text-sm font-black text-slate-900 dark:text-white">
              <Sliders className="w-4 h-4 text-[#1877f2]" />
              <h2>Regras de Moderação &amp; Monitoramento</h2>
            </div>

            <div className="space-y-3 text-xs">
              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <span className="font-bold text-slate-800 dark:text-slate-200">
                  Reprovar automaticamente defeitos objetivos críticos
                </span>
                <input
                  type="checkbox"
                  disabled={configSaving}
                  checked={overview.config.autoRejectEnabled}
                  onChange={(e) => void handleConfigToggle({ autoRejectEnabled: e.target.checked })}
                  className="w-4 h-4 accent-[#1877f2]"
                />
              </label>

              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <span className="font-bold text-slate-800 dark:text-slate-200">
                  Exigir defeito crítico objetivo (nunca reprovar por subjetividade)
                </span>
                <input
                  type="checkbox"
                  disabled={configSaving}
                  checked={overview.config.autoRejectRequireCriticalIssues}
                  onChange={(e) =>
                    void handleConfigToggle({ autoRejectRequireCriticalIssues: e.target.checked })
                  }
                  className="w-4 h-4 accent-[#1877f2]"
                />
              </label>

              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <span className="font-bold text-slate-800 dark:text-slate-200">
                  Reduzir prioridade no ranking se não confirmado após aviso
                </span>
                <input
                  type="checkbox"
                  disabled={configSaving}
                  checked={overview.config.autoDowngradeUnconfirmed}
                  onChange={(e) =>
                    void handleConfigToggle({ autoDowngradeUnconfirmed: e.target.checked })
                  }
                  className="w-4 h-4 accent-[#1877f2]"
                />
              </label>

              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <span className="font-bold text-slate-800 dark:text-slate-200">
                  Suspender temporariamente após prazo sem confirmação
                </span>
                <input
                  type="checkbox"
                  disabled={configSaving}
                  checked={overview.config.autoSuspendUnconfirmed}
                  onChange={(e) =>
                    void handleConfigToggle({ autoSuspendUnconfirmed: e.target.checked })
                  }
                  className="w-4 h-4 accent-[#1877f2]"
                />
              </label>

              <div className="pt-2 border-t border-slate-100 dark:border-blue-500/15 text-[11px] text-slate-500 dark:text-slate-400">
                Última rotina automática: {formatDateTime(overview.lastMaintenanceRunAt)} · Prazo monitoramento: {overview.config.monitoringStaleDays} dias · Carência pós-aviso: {overview.config.monitoringDowngradeGraceDays} dias.
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-blue-500/15 space-y-2">
              <h3 className="text-xs font-black uppercase text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <Ban className="w-3.5 h-3.5 text-red-500" />
                Eventos Anti-Spam Bloqueados ({(overview.spamEvents || []).length})
              </h3>
              {(overview.spamEvents || []).slice(0, 6).map((sp) => (
                <div key={sp.id} className="text-[11px] text-slate-600 dark:text-slate-300">
                  <span className="font-bold">{sp.actor_key}</span> — {sp.reason} ({formatDateTime(sp.created_at)})
                </div>
              ))}
              {(overview.spamEvents || []).length === 0 && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Nenhum bloqueio anti-spam registrado.
                </p>
              )}
            </div>
          </div>

          <div className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 rounded-2xl p-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-black text-slate-900 dark:text-white">
              <Clock className="w-4 h-4 text-[#1877f2]" />
              <h2>Histórico Recente de Auditoria</h2>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-blue-500/15 max-h-[420px] overflow-y-auto pr-1">
              {(overview.auditLogs || []).slice(0, 25).map((log) => (
                <div key={log.id} className="py-2.5 text-xs space-y-0.5">
                  <div className="font-bold text-slate-900 dark:text-white">
                    {log.acao} · <span className="text-slate-500 dark:text-slate-400 font-medium">{formatDateTime(log.created_at)}</span>
                  </div>
                  <div className="text-slate-600 dark:text-slate-300">{log.detalhes}</div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Reason Modal for Reprovar / Corrigir / Suspender */}
      {reasonModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/35 rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h3 className="text-sm font-black text-slate-900 dark:text-white">
                  {reasonModal.action === 'reprovar'
                    ? 'Reprovar anúncio'
                    : reasonModal.action === 'suspender'
                      ? 'Suspender anúncio temporariamente'
                      : 'Solicitar correção ao anunciante'}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {reasonModal.titulo}
                </p>
              </div>
            </div>

            <textarea
              rows={3}
              value={reasonText}
              onChange={(e) => setReasonText(e.target.value)}
              placeholder="Descreva objetivamente o motivo ou ajuste necessário..."
              className="w-full rounded-xl bg-slate-50 dark:bg-[#060f24] border border-slate-300 dark:border-blue-500/30 p-3 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#1877f2]"
            />

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReasonModal(null)}
                className="px-4 py-2 min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={busyId === reasonModal.listingId}
                onClick={() =>
                  void handleListingAction(
                    reasonModal.listingId,
                    reasonModal.action,
                    reasonText.trim() || undefined
                  )
                }
                className="px-4 py-2 min-h-[40px] rounded-xl bg-[#1877f2] hover:bg-[#1465d1] text-white text-xs font-extrabold cursor-pointer"
              >
                Confirmar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
