import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bot,
  Calendar,
  CheckCircle2,
  Clock,
  Cpu,
  ExternalLink,
  Layers,
  Play,
  RefreshCw,
  Send,
  Shield,
  Sliders,
  Sparkles,
  Target,
  TrendingUp,
  Wrench,
  XCircle,
} from 'lucide-react';
import {
  confirmOrCancelDistributionTaskApi,
  fetchCommandCenterApi,
  prepareGrowthDispatchApi,
  runAutomationCycleApi,
  updateAutomationConfigApi,
  updateGoalTargetsApi,
} from '../services/growthOperationsService';
import type {
  AutomationConfig,
  AutomationOperationMode,
  DailyCommandCenterPayload,
  IntegrationDiagnosticCode,
} from '../utils/growthOperationsStore';
import type { TruthDataClassification } from '../utils/commercialGrowthEngine';
import { resolveManualComposerTarget } from '../utils/multichannelQueueHelpers';

export type CommandCenterSection =
  | 'overview_goals'
  | 'schedule_selection'
  | 'integrations_ai'
  | 'automation_learning';

interface OperationalCommandCenterProps {
  mode: 'admin' | 'seller';
  activeSection?: CommandCenterSection;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
  onNavigate?: (path: string) => void;
}

function formatClassificationLabel(c: TruthDataClassification): {
  label: string;
  className: string;
} {
  switch (c) {
    case 'resultado_confirmado':
      return {
        label: 'Resultado confirmado',
        className: 'border-emerald-200 bg-emerald-50 text-emerald-800',
      };
    case 'observado':
      return {
        label: 'Dado observado',
        className: 'border-sky-200 bg-sky-50 text-sky-800',
      };
    case 'recomendacao_ia':
      return {
        label: 'Recomendação',
        className: 'border-indigo-200 bg-indigo-50 text-indigo-800',
      };
    default:
      return {
        label: 'Estimativa inicial',
        className: 'border-amber-200 bg-amber-50 text-amber-800',
      };
  }
}

function formatDiagnosticTone(code: IntegrationDiagnosticCode): string {
  if (code === 'ok') return 'border-emerald-200 bg-emerald-50 text-emerald-800';
  if (code === 'recurso_nao_suportado' || code === 'conta_inelegivel') {
    return 'border-amber-200 bg-amber-50 text-amber-800';
  }
  return 'border-rose-200 bg-rose-50 text-rose-800';
}

function formatBRL(val: number): string {
  if (!Number.isFinite(val) || val <= 0) return 'A consultar';
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0,
  }).format(val);
}

export const OperationalCommandCenter: React.FC<OperationalCommandCenterProps> = ({
  mode,
  activeSection,
  showToast,
  onNavigate,
}) => {
  const [section, setSection] = useState<CommandCenterSection>(activeSection || 'overview_goals');
  const [data, setData] = useState<DailyCommandCenterPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [savingConfig, setSavingConfig] = useState(false);
  const [confirmLinks, setConfirmLinks] = useState<Record<string, string>>({});
  const [draftTargets, setDraftTargets] = useState<Record<string, string>>({});

  useEffect(() => {
    if (activeSection) setSection(activeSection);
  }, [activeSection]);

  const loadCenter = useCallback(
    async (withAi = false) => {
      setLoading(true);
      const res = await fetchCommandCenterApi(withAi);
      setLoading(false);
      if (!res.ok) {
        showToast(res.error || 'Não foi possível carregar o Painel de Comando.', 'error');
        return;
      }
      setData(res);
      const map: Record<string, string> = {};
      for (const g of res.dailyGoals.goals) {
        map[g.id] = String(g.objetivo);
      }
      setDraftTargets(map);
    },
    [showToast]
  );

  useEffect(() => {
    void loadCenter(false);
  }, [loadCenter]);

  const handlePrepareListing = async (truckId: string, placementId: any, scheduledAt?: string) => {
    setBusyKey(`prep:${truckId}:${placementId}`);
    const res = await prepareGrowthDispatchApi({
      truckId,
      placementId,
      scheduledAt,
      executionMode:
        data?.automationConfig.mode === 'automatico' && mode === 'admin'
          ? 'api_oficial'
          : 'manual_assistido',
    });
    setBusyKey(null);
    if (!res.ok) {
      showToast(res.error || 'Falha ao preparar publicação.', 'error');
      return;
    }
    showToast(res.message || 'Publicação preparada na fila.', 'success');
    await loadCenter(false);
  };

  const handleTaskAction = async (
    taskId: string,
    action: 'publish_assisted' | 'publish_official' | 'retry' | 'pause' | 'delete' | 'convert_to_manual'
  ) => {
    setBusyKey(`task:${taskId}:${action}`);
    const res = await confirmOrCancelDistributionTaskApi(
      taskId,
      action,
      action === 'publish_assisted' ? confirmLinks[taskId]?.trim() : undefined
    );
    setBusyKey(null);
    if (!res.ok) {
      showToast(res.error || 'Erro ao executar ação na tarefa.', 'error');
      return;
    }
    showToast(res.message || 'Tarefa atualizada.', 'success');
    await loadCenter(false);
  };

  const handleRunCycle = async () => {
    setBusyKey('run-cycle');
    const res = await runAutomationCycleApi();
    setBusyKey(null);
    if (!res.ok || !res.summary) {
      showToast(res.error || 'Erro ao rodar ciclo operacional.', 'error');
      return;
    }
    showToast(
      `Ciclo concluído: ${res.summary.preparedCount} preparada(s), ${res.summary.executedOfficialCount} publicada(s), ${res.summary.cancelledUnavailableCount} cancelada(s) por indisponibilidade.`,
      'success'
    );
    await loadCenter(false);
  };

  const handleModeChange = async (nextMode: AutomationOperationMode) => {
    setSavingConfig(true);
    const res = await updateAutomationConfigApi({ mode: nextMode });
    setSavingConfig(false);
    if (!res.ok) {
      showToast(res.error || 'Erro ao alterar modo operacional.', 'error');
      return;
    }
    showToast(`Modo atualizado para ${nextMode.toUpperCase()}.`, 'success');
    await loadCenter(false);
  };

  const handleRuleToggle = async (
    ruleKey: keyof AutomationConfig['rules'],
    enabled: boolean
  ) => {
    if (!data) return;
    setSavingConfig(true);
    const res = await updateAutomationConfigApi({
      rules: { ...data.automationConfig.rules, [ruleKey]: enabled },
    });
    setSavingConfig(false);
    if (!res.ok) {
      showToast(res.error || 'Erro ao salvar regra.', 'error');
      return;
    }
    await loadCenter(false);
  };

  const handleSaveTargets = async () => {
    setSavingConfig(true);
    const parsed: Record<string, number> = {};
    for (const [k, v] of Object.entries(draftTargets)) {
      const n = Number(v);
      if (Number.isFinite(n) && n >= 0) parsed[k] = Math.round(n);
    }
    const res = await updateGoalTargetsApi(parsed as any);
    setSavingConfig(false);
    if (!res.ok) {
      showToast(res.error || 'Erro ao atualizar metas.', 'error');
      return;
    }
    showToast('Metas diárias salvas com sucesso.', 'success');
    await loadCenter(false);
  };

  if (loading && !data) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
        Carregando Painel de Comando Operacional, metas e diagnóstico de canais...
      </div>
    );
  }

  if (!data) return null;

  const isAdmin = mode === 'admin';
  const subNavTabs: Array<{ id: CommandCenterSection; label: string; icon: React.ReactNode }> = [
    { id: 'overview_goals', label: 'Comando & Metas Diárias', icon: <Target className="w-4 h-4" /> },
    { id: 'schedule_selection', label: 'Melhores Horários & Escolha', icon: <Calendar className="w-4 h-4" /> },
    { id: 'integrations_ai', label: 'APIs, Contas & IAs', icon: <Cpu className="w-4 h-4" /> },
    { id: 'automation_learning', label: 'Automações & Aprendizado', icon: <Sliders className="w-4 h-4" /> },
  ];

  return (
    <div className="space-y-5">
      {/* Header strip */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base sm:text-lg font-bold text-slate-900">
                {isAdmin
                  ? 'Painel de Comando Diário & Divulgação Inteligente'
                  : 'Meu Comando Diário de Metas & Divulgação'}
              </h2>
              <span className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-semibold text-slate-700">
                Modo: {data.mode.toUpperCase()}
              </span>
            </div>
            <p className="mt-1 text-xs sm:text-sm text-slate-600">
              Metas em {data.dailyGoals.date}: {data.dailyGoals.overallCompletionPct}% concluído ·{' '}
              {data.queues.publishedToday.length} publicada(s) hoje ·{' '}
              {data.queues.scheduledTasks.length} na fila ·{' '}
              {data.queues.failedTasks.length} falha(s)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void loadCenter(true)}
              disabled={loading}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <Sparkles className="w-4 h-4 text-indigo-600" />
              Resumo IA Hoje
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => void handleRunCycle()}
                disabled={busyKey === 'run-cycle'}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                <Play className="w-4 h-4" />
                {busyKey === 'run-cycle' ? 'Executando...' : 'Executar Ciclo Agora'}
              </button>
            )}
            <button
              type="button"
              onClick={() => void loadCenter(false)}
              disabled={loading}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              Atualizar
            </button>
          </div>
        </div>

        {/* Executive narrative */}
        <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700">
              <Bot className="w-4 h-4 text-slate-600" />
              Diretriz Operacional ({data.aiExecutiveSummary.providerId} · {data.aiExecutiveSummary.model})
            </span>
            <span>
              {data.aiExecutiveSummary.sourceLabel === 'ia_externa_autorizada'
                ? 'IA externa autorizada'
                : 'Motor determinístico local'}
              {data.aiExecutiveSummary.cached ? ' · cache' : ''}
            </span>
          </div>
          <p className="mt-1.5 text-sm text-slate-800 leading-relaxed">
            {data.aiExecutiveSummary.text}
          </p>
        </div>

        {/* Internal sub-tabs when rendered standalone */}
        {!activeSection && (
          <div className="mt-4 flex gap-2 overflow-x-auto pb-1">
            {subNavTabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSection(t.id)}
                className={`min-h-[44px] shrink-0 inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold transition ${
                  section === t.id
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {t.icon}
                {t.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* SECTION 1: DAILY COMMAND & GOALS */}
      {section === 'overview_goals' && (
        <div className="space-y-5">
          {/* KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs font-medium text-slate-500">Conclusão das Metas</div>
              <div className="mt-1 text-2xl font-bold text-slate-900">
                {data.dailyGoals.overallCompletionPct}%
              </div>
              <div className="mt-1 text-xs text-slate-600">
                {data.dailyGoals.metCount} atingida(s) · {data.dailyGoals.pendingCount} pendente(s)
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs font-medium text-slate-500">Prioridades para Hoje</div>
              <div className="mt-1 text-2xl font-bold text-slate-900">
                {data.rankedTrucks.filter((t) => !t.inCooldown).length}
              </div>
              <div className="mt-1 text-xs text-slate-600">
                veículos elegíveis fora do descanso
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs font-medium text-slate-500">Fila Assistida / Agendada</div>
              <div className="mt-1 text-2xl font-bold text-slate-900">
                {data.queues.scheduledTasks.length}
              </div>
              <div className="mt-1 text-xs text-slate-600">
                {data.queues.assistedQueue.length} aguardando ação manual
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs font-medium text-slate-500">Atenção / Falhas API</div>
              <div className="mt-1 text-2xl font-bold text-rose-700">
                {data.queues.failedTasks.length + data.accountsNeedingAttention.length}
              </div>
              <div className="mt-1 text-xs text-slate-600">
                {data.queues.failedTasks.length} tarefa(s) · {data.accountsNeedingAttention.length} conta(s)
              </div>
            </div>
          </div>

          {/* Recommended actions */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
            <h3 className="text-sm font-bold text-slate-900">Ações Prioritárias Agora</h3>
            <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-3">
              {data.recommendedActions.map((act) => {
                const cls = formatClassificationLabel(act.classification);
                return (
                  <div
                    key={act.id}
                    className="rounded-lg border border-slate-200 p-3.5 flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold uppercase text-slate-500">
                          Prioridade {act.priority}
                        </span>
                        <span className={`rounded border px-2 py-0.5 text-[11px] font-medium ${cls.className}`}>
                          {cls.label}
                        </span>
                      </div>
                      <div className="mt-1 text-sm font-semibold text-slate-900">{act.title}</div>
                      <p className="mt-1 text-xs text-slate-600">{act.description}</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {act.actionType === 'prepare_top_listings' && act.truckId && (
                        <button
                          type="button"
                          onClick={() => void handlePrepareListing(act.truckId!, 'facebook_feed')}
                          disabled={busyKey === `prep:${act.truckId}:facebook_feed`}
                          className="min-h-[44px] inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                        >
                          <Send className="w-3.5 h-3.5" />
                          Preparar Divulgação
                        </button>
                      )}
                      {act.actionType === 'retry_failed_task' && act.taskId && (
                        <button
                          type="button"
                          onClick={() => void handleTaskAction(act.taskId!, 'convert_to_manual')}
                          className="min-h-[44px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <Wrench className="w-3.5 h-3.5" />
                          Mover para Fila Assistida
                        </button>
                      )}
                      {act.actionType === 'reconnect_account' && (
                        <button
                          type="button"
                          onClick={() =>
                            onNavigate
                              ? onNavigate('/admin/divulgacao')
                              : setSection('integrations_ai')
                          }
                          className="min-h-[44px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <Activity className="w-3.5 h-3.5" />
                          Diagnosticar Integração
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Daily Goals Grid */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Metas Diárias Dinâmicas ({data.scope === 'admin' ? 'Portal Completo' : 'Minha Conta'})
                </h3>
                <p className="text-xs text-slate-500">
                  Calculadas a partir do estoque elegível, plano comercial, canais conectados e métricas reais.
                </p>
              </div>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => void handleSaveTargets()}
                  disabled={savingConfig}
                  className="min-h-[44px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Salvar Ajustes de Metas
                </button>
              )}
            </div>

            <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-3">
              {data.dailyGoals.goals.map((g) => {
                const statusColors: Record<string, string> = {
                  atingida: 'text-emerald-700 bg-emerald-50 border-emerald-200',
                  em_progresso: 'text-sky-700 bg-sky-50 border-sky-200',
                  atencao: 'text-rose-700 bg-rose-50 border-rose-200',
                  nao_iniciada: 'text-slate-600 bg-slate-50 border-slate-200',
                };
                return (
                  <div key={g.id} className="rounded-lg border border-slate-200 p-3.5 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-semibold text-slate-900">{g.label}</div>
                        <div className="text-xs text-slate-500">
                          Janela recomendada: {g.horarioRecomendado}
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded border px-2 py-0.5 text-[11px] font-semibold ${statusColors[g.status]}`}
                      >
                        {g.percentual}%
                      </span>
                    </div>

                    <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className={`h-full transition-all ${
                          g.status === 'atingida'
                            ? 'bg-emerald-600'
                            : g.status === 'atencao'
                              ? 'bg-rose-500'
                              : 'bg-slate-800'
                        }`}
                        style={{ width: `${Math.min(100, g.percentual)}%` }}
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-800">
                        Realizado: {g.realizado} / {g.objetivo} {g.unit} · Pendências: {g.pendencias}
                      </span>
                      {isAdmin && (
                        <label className="inline-flex items-center gap-1.5 text-slate-600">
                          Meta:
                          <input
                            type="number"
                            min={0}
                            max={10000}
                            value={draftTargets[g.id] ?? String(g.objetivo)}
                            onChange={(e) =>
                              setDraftTargets((prev) => ({ ...prev, [g.id]: e.target.value }))
                            }
                            className="w-16 rounded border border-slate-300 px-2 py-1 text-xs text-slate-900"
                          />
                        </label>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500">
                      {g.metricAvailability === 'parcial_sem_api' ? 'Transparência: ' : ''}
                      {g.basisNote}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Pending / Assisted Queue with Strict Confirmation */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
            <h3 className="text-sm font-bold text-slate-900">
              Fila Operacional & Compartilhamento Assistido (Confirmação Explícita)
            </h3>
            <p className="mt-1 text-xs text-slate-600">
              Abrir o link externo da plataforma nunca marca a tarefa como publicada. Após postar, confirme explicitamente abaixo para registrar nas metas.
            </p>
            {data.queues.scheduledTasks.length === 0 && data.queues.failedTasks.length === 0 ? (
              <div className="mt-3 rounded-lg border border-dashed border-slate-200 p-4 text-xs text-slate-500">
                Nenhuma tarefa pendente ou com erro na fila neste momento. Use a seleção inteligente para preparar os anúncios prioritários.
              </div>
            ) : (
              <div className="mt-3 space-y-3">
                {[...data.queues.failedTasks, ...data.queues.scheduledTasks]
                  .slice(0, 12)
                  .map((task) => {
                    const composer = resolveManualComposerTarget(task);
                    const isFailed = task.status === 'erro_integracao';
                    return (
                      <div
                        key={task.id}
                        className={`rounded-lg border p-3.5 space-y-2.5 ${
                          isFailed ? 'border-rose-200 bg-rose-50/40' : 'border-slate-200 bg-white'
                        }`}
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                          <div>
                            <div className="text-sm font-semibold text-slate-900">
                              {task.truckTitle}
                            </div>
                            <div className="text-xs text-slate-600">
                              Canal: {composer.shortName} ({task.placementId}) · Modo:{' '}
                              {task.executionMode === 'api_oficial' ? 'API Oficial' : 'Assistido'} ·
                              Status: <strong>{task.status}</strong>
                              {task.scheduledAt
                                ? ` · Agendado: ${new Date(task.scheduledAt).toLocaleString('pt-BR')}`
                                : ''}
                            </div>
                            {task.errorMessage && (
                              <div className="mt-1 text-xs font-medium text-rose-700">
                                {task.errorMessage}
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2">
                          <a
                            href={composer.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            {composer.actionLabel}
                          </a>

                          <input
                            type="url"
                            placeholder="Opcional: URL publicada para auditoria"
                            value={confirmLinks[task.id] || ''}
                            onChange={(e) =>
                              setConfirmLinks((prev) => ({ ...prev, [task.id]: e.target.value }))
                            }
                            className="min-h-[44px] flex-1 min-w-[200px] rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
                          />

                          <button
                            type="button"
                            onClick={() => void handleTaskAction(task.id, 'publish_assisted')}
                            disabled={busyKey === `task:${task.id}:publish_assisted`}
                            className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Confirmar Publicação
                          </button>

                          {isAdmin && task.executionMode === 'api_oficial' && (
                            <button
                              type="button"
                              onClick={() =>
                                void handleTaskAction(
                                  task.id,
                                  isFailed ? 'retry' : 'publish_official'
                                )
                              }
                              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                            >
                              <Send className="w-3.5 h-3.5" />
                              {isFailed ? 'Reprocessar API' : 'Publicar API'}
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => void handleTaskAction(task.id, 'pause')}
                            className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            Cancelar / Pausar
                          </button>
                        </div>
                      </div>
                    );
                  })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SECTION 2: BEST HOURS, SMART CALENDAR & AD SELECTION */}
      {section === 'schedule_selection' && (
        <div className="space-y-5">
          {/* Best Time Intelligence */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Inteligência de Melhores Horários & Formatos
                </h3>
                <p className="text-xs text-slate-600">
                  {data.bestTimes.hasSufficientObservedHistory
                    ? `Baseado em ${data.bestTimes.observedEventCount} interações/publicações reais registradas.`
                    : `Histórico real ainda reduzido (${data.bestTimes.observedEventCount} eventos): exibindo estimativas iniciais calibradas + testes controlados recomendados.`}
                </p>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {data.bestTimes.recommendedSlots.map((slot) => {
                const cls = formatClassificationLabel(slot.classification);
                return (
                  <div key={slot.id} className="rounded-lg border border-slate-200 p-3.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900">
                        {slot.platformLabel} · {slot.format.toUpperCase()}
                      </span>
                      <span className={`rounded border px-2 py-0.5 text-[11px] font-medium ${cls.className}`}>
                        {cls.label}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-lg font-bold text-slate-900">
                      <Clock className="w-4 h-4 text-slate-600" />
                      {slot.weekdayLabel} às {slot.timeLabel}
                    </div>
                    <div className="text-xs text-slate-600">
                      Score: {slot.score}/100 · Eventos reais: {slot.observedEvents} · Conversões: {slot.observedConversions}
                    </div>
                    <p className="text-[11px] text-slate-500">{slot.reason}</p>
                  </div>
                );
              })}
            </div>

            {/* A/B Tests + Weak Hours */}
            <div className="mt-4 grid grid-cols-1 lg:grid-cols-2 gap-3">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                <div className="text-xs font-bold text-slate-800">Testes Controlados Sugeridos (A/B de Horário)</div>
                <div className="mt-2 space-y-2">
                  {data.bestTimes.abTestSuggestions.map((ab) => (
                    <div key={ab.id} className="rounded border border-slate-200 bg-white p-2.5 text-xs">
                      <div className="font-semibold text-slate-900">
                        {ab.platformId} ({ab.format}): {ab.slotA} vs {ab.slotB}
                      </div>
                      <div className="text-slate-600 mt-0.5">{ab.hypothesis}</div>
                    </div>
                  ))}
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                <div className="text-xs font-bold text-slate-800">Horários com Baixa Resposta</div>
                <div className="mt-2 space-y-2">
                  {data.bestTimes.lowPerformanceHours.map((lp) => {
                    const cls = formatClassificationLabel(lp.classification);
                    return (
                      <div key={lp.hour} className="rounded border border-slate-200 bg-white p-2.5 text-xs flex items-start justify-between gap-2">
                        <div>
                          <div className="font-semibold text-slate-900">{lp.timeLabel}</div>
                          <div className="text-slate-600">{lp.reason}</div>
                        </div>
                        <span className={`shrink-0 rounded border px-2 py-0.5 text-[10px] ${cls.className}`}>
                          {cls.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* 7-day Smart Calendar */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
            <h3 className="text-sm font-bold text-slate-900">Calendário Inteligente (Próximos 7 Dias)</h3>
            <p className="mt-1 text-xs text-slate-600">
              Combina veículos elegíveis de maior pontuação comercial com janelas e canais recomendados, bloqueando vendidos e respeitando intervalo anti-repetição.
            </p>
            <div className="mt-3 space-y-2">
              {data.bestTimes.smartCalendar.length === 0 ? (
                <div className="text-xs text-slate-500">Sem veículos elegíveis suficientes para montar agenda.</div>
              ) : (
                data.bestTimes.smartCalendar.map((entry) => (
                  <div
                    key={entry.id}
                    className="rounded-lg border border-slate-200 p-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                  >
                    <div>
                      <div className="text-xs font-bold text-slate-800">
                        {entry.weekdayLabel} · {entry.date} às {entry.timeLabel} · {entry.placementId}
                      </div>
                      <div className="text-sm font-semibold text-slate-900 mt-0.5">
                        {entry.truckTitle}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">{entry.reason}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void handlePrepareListing(
                          entry.truckId,
                          entry.placementId,
                          entry.scheduledAtIso
                        )
                      }
                      disabled={busyKey === `prep:${entry.truckId}:${entry.placementId}`}
                      className="min-h-[44px] shrink-0 inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                    >
                      <Calendar className="w-3.5 h-3.5" />
                      Agendar na Fila
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Commercial Selection Ranking */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
            <h3 className="text-sm font-bold text-slate-900">
              Seleção Comercial Inteligente de Anúncios
            </h3>
            <p className="mt-1 text-xs text-slate-600">
              Anúncios vendidos, suspensos, pausados por denúncia ou reprovados são excluídos automaticamente.
            </p>
            <div className="mt-3 space-y-2.5">
              {data.rankedTrucks.slice(0, 12).map((cand, idx) => (
                <div
                  key={cand.truckId}
                  className="rounded-lg border border-slate-200 p-3.5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-slate-500">#{idx + 1}</span>
                      <span className="text-sm font-bold text-slate-900">{cand.titulo}</span>
                      <span className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-semibold text-slate-800">
                        Prioridade {cand.priorityScore}/100
                      </span>
                      {cand.inCooldown && (
                        <span className="rounded border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                          Em intervalo anti-repetição
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-600">
                      {formatBRL(cand.preco)} · {cand.cidade}/{cand.estado} · Qualidade {cand.qualityScore}/100 · {cand.views30d} views · {cand.whatsappClicks30d} WhatsApp
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {cand.reasons.join(' · ')}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        void handlePrepareListing(
                          cand.truckId,
                          cand.recommendedPlacements[0] || 'facebook_feed'
                        )
                      }
                      disabled={busyKey?.startsWith(`prep:${cand.truckId}`)}
                      className="min-h-[44px] inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                    >
                      <Layers className="w-3.5 h-3.5" />
                      Preparar ({cand.recommendedPlacements[0] || 'facebook_feed'})
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SECTION 3: INTEGRATIONS, API DIAGNOSTICS & AI ORCHESTRATOR */}
      {section === 'integrations_ai' && (
        <div className="space-y-5">
          {/* AI Providers Status */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
            <h3 className="text-sm font-bold text-slate-900">
              Inteligência Artificial Multiprovedor (Status Real no Servidor)
            </h3>
            <p className="mt-1 text-xs text-slate-600">
              Exibe somente provedores realmente configurados e autorizados no servidor. Nenhuma IA desconectada é exibida como ativa.
            </p>
            <div className="mt-3 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {data.aiProviders.map((ai) => (
                <div key={ai.providerId} className="rounded-lg border border-slate-200 p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-900">{ai.label}</span>
                    <span
                      className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${
                        ai.connected
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                          : 'border-slate-200 bg-slate-50 text-slate-600'
                      }`}
                    >
                      {ai.connected ? (ai.isLocalFallback ? 'Fallback local' : 'Conectado') : 'Não conectado'}
                    </span>
                  </div>
                  <div className="text-xs text-slate-600">Modelo ativo: {ai.activeModel}</div>
                  <div className="text-xs text-slate-500">
                    Capacidades: {ai.capabilities.join(', ')}
                  </div>
                  <div className="text-[11px] text-slate-500">{ai.externalDependency}</div>
                  {ai.lastError && (
                    <div className="text-[11px] text-rose-700 font-medium">Erro: {ai.lastError}</div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* API Diagnostics */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Painel de Integrações e Diagnóstico de APIs
                </h3>
                <p className="text-xs text-slate-600">
                  Diagnóstico real de contas sociais, permissões, tokens, limites e serviços auxiliares.
                </p>
              </div>
              {isAdmin && onNavigate && (
                <button
                  type="button"
                  onClick={() => onNavigate('/admin/divulgacao')}
                  className="min-h-[44px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Gerenciar OAuth & Tokens
                </button>
              )}
            </div>

            <div className="mt-4 space-y-3">
              {data.integrations.map((item) => (
                <div key={item.serviceId} className="rounded-lg border border-slate-200 p-3.5 space-y-2">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                    <div>
                      <div className="text-sm font-semibold text-slate-900">{item.name}</div>
                      <div className="text-xs text-slate-600">
                        {item.accountName ? `Conta: ${item.accountName}` : 'Sem conta vinculada'}
                        {item.accountIdMasked ? ` · ID: ${item.accountIdMasked}` : ''}
                        {item.tokenExpiresAt
                          ? ` · Expira: ${new Date(item.tokenExpiresAt).toLocaleDateString('pt-BR')}`
                          : ''}
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded border px-2.5 py-1 text-xs font-semibold ${formatDiagnosticTone(
                        item.diagnosticCode
                      )}`}
                    >
                      {item.statusLabel} ({item.diagnosticCode})
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs text-slate-600">
                    <div>
                      <strong>Suportado:</strong>{' '}
                      {item.supportedCapabilities.length > 0
                        ? item.supportedCapabilities.join('; ')
                        : '—'}
                    </div>
                    <div>
                      <strong>Não suportado / Limite:</strong>{' '}
                      {[...item.unsupportedCapabilities, item.rateLimitNote].filter(Boolean).join('; ') || '—'}
                    </div>
                  </div>

                  {item.missingScopes.length > 0 && (
                    <div className="text-xs text-amber-800">
                      <strong>Permissões / Variáveis faltantes:</strong> {item.missingScopes.join(', ')}
                    </div>
                  )}

                  {item.lastError && (
                    <div className="text-xs font-medium text-rose-700">
                      Último erro: {item.lastError}
                    </div>
                  )}

                  {item.remediationSteps.length > 0 && (
                    <div className="text-xs text-slate-600 bg-slate-50 rounded p-2 border border-slate-200">
                      <strong>Próximo passo recomendado:</strong> {item.remediationSteps.join(' ')}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SECTION 4: AUTOMATION CONTROLS, SAFETY & CONTINUOUS LEARNING */}
      {section === 'automation_learning' && (
        <div className="space-y-5">
          {/* Safety & Automation Mode */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Shield className="w-4 h-4 text-slate-700" />
                  Governança, Segurança & Modo de Operação
                </h3>
                <p className="text-xs text-slate-600">
                  Autorizado por: {data.automationConfig.authorizedByEmail} · Limite: {data.automationConfig.maxDailyAutoPublications}/dia · Janela: {data.automationConfig.allowedHoursStart}h–{data.automationConfig.allowedHoursEnd}h BRT
                </p>
              </div>
              {isAdmin && (
                <div className="flex gap-2">
                  {(['manual', 'assistido', 'automatico'] as AutomationOperationMode[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      disabled={savingConfig}
                      onClick={() => void handleModeChange(m)}
                      className={`min-h-[44px] rounded-lg border px-3 py-2 text-xs font-semibold capitalize ${
                        data.automationConfig.mode === m
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {isAdmin && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {(
                  [
                    ['onSoldCancelScheduled', 'Cancelar automaticamente publicações se vendido/suspenso'],
                    ['onAccountDisconnectedPause', 'Pausar tarefas automáticas se conta social desconectar'],
                    ['onApprovedPrepare', 'Preparar peças automaticamente para anúncios prioritários'],
                    ['onApiFailureRetry', 'Tentar reprocessamento automático limitado em falhas de API'],
                    ['onPeakHourPrestage', 'Executar tarefas agendadas na janela de horário permitida'],
                    ['onGoalBehindAlert', 'Alertar admin quando metas diárias estiverem atrasadas'],
                  ] as Array<[keyof AutomationConfig['rules'], string]>
                ).map(([key, label]) => {
                  const active = data.automationConfig.rules[key];
                  return (
                    <button
                      key={key}
                      type="button"
                      disabled={savingConfig}
                      onClick={() => void handleRuleToggle(key, !active)}
                      className={`min-h-[44px] flex items-center justify-between gap-2 rounded-lg border px-3.5 py-2.5 text-left text-xs font-medium ${
                        active
                          ? 'border-emerald-200 bg-emerald-50/50 text-slate-900'
                          : 'border-slate-200 bg-slate-50 text-slate-500'
                      }`}
                    >
                      <span>{label}</span>
                      <span className="font-bold">{active ? 'ATIVO' : 'PAUSADO'}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Continuous Learning */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-slate-700" />
              Aprendizado Contínuo (Dados Reais vs Estimativas)
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {data.learning.insights.map((ins) => {
                const cls = formatClassificationLabel(ins.classification);
                return (
                  <div key={ins.id} className="rounded-lg border border-slate-200 p-3.5 space-y-1.5">
                    <span className={`inline-block rounded border px-2 py-0.5 text-[11px] font-medium ${cls.className}`}>
                      {cls.label}
                    </span>
                    <div className="text-sm font-semibold text-slate-900">{ins.title}</div>
                    <p className="text-xs text-slate-600">{ins.detail}</p>
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="rounded-lg border border-slate-200 p-3.5">
                <div className="text-xs font-bold text-slate-800 mb-2">Desempenho por Canal</div>
                {data.learning.topChannels.length === 0 ? (
                  <p className="text-xs text-slate-500">Sem publicações ou visitas UTM registradas ainda.</p>
                ) : (
                  <div className="space-y-1.5 text-xs">
                    {data.learning.topChannels.map((c) => (
                      <div key={c.channel} className="flex items-center justify-between border-b border-slate-100 pb-1">
                        <span className="font-semibold text-slate-800">{c.channel}</span>
                        <span className="text-slate-600">
                          {c.publishedCount} pub · {c.visits} visitas · {c.leads} leads
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-lg border border-slate-200 p-3.5">
                <div className="text-xs font-bold text-slate-800 mb-2">Desempenho por Formato & Categoria</div>
                <div className="space-y-1.5 text-xs">
                  {data.learning.topFormats.map((f) => (
                    <div key={f.format} className="flex items-center justify-between border-b border-slate-100 pb-1">
                      <span className="font-semibold text-slate-800 uppercase">{f.format}</span>
                      <span className="text-slate-600">
                        {f.publishedCount} sucesso · {f.failedCount} erro ({f.successRatePct}%)
                      </span>
                    </div>
                  ))}
                  {data.learning.topCategories.slice(0, 3).map((cat) => (
                    <div key={cat.category} className="flex items-center justify-between border-b border-slate-100 pb-1">
                      <span className="font-semibold text-slate-800">{cat.category}</span>
                      <span className="text-slate-600">
                        {cat.views} views · {cat.whatsappClicks} WhatsApp
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Recent Automation Logs */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
            <h3 className="text-sm font-bold text-slate-900">Registro de Execuções & Auditoria</h3>
            <div className="mt-3 space-y-1.5 max-h-64 overflow-y-auto">
              {data.automationLogs.length === 0 ? (
                <p className="text-xs text-slate-500">Nenhuma execução registrada ainda.</p>
              ) : (
                data.automationLogs.slice(0, 20).map((log) => (
                  <div
                    key={log.id}
                    className="flex items-start justify-between gap-3 rounded border border-slate-100 bg-slate-50 px-3 py-2 text-xs"
                  >
                    <div className="flex items-start gap-2">
                      {log.level === 'error' ? (
                        <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                      ) : log.level === 'warning' ? (
                        <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      ) : (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      )}
                      <div>
                        <span className="font-semibold text-slate-800">[{log.ruleId}]</span>{' '}
                        <span className="text-slate-700">{log.message}</span>
                      </div>
                    </div>
                    <span className="shrink-0 text-[11px] text-slate-500">
                      {new Date(log.timestamp).toLocaleString('pt-BR')}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
