import React, { useEffect, useState } from 'react';
import {
  BellRing,
  CheckCircle2,
  Circle,
  ExternalLink,
  Mail,
  MessageSquareWarning,
  Palette,
  RefreshCw,
  Send,
  Share2,
} from 'lucide-react';
import type { PlatformNotificationItem } from '../types';
import {
  fetchAdminListingAlertsApi,
  notifyListingOwnerApi,
  updateAdminListingAlertApi,
} from '../services/platformNotificationsService';

interface AdminNewListingAlertsCardProps {
  onNavigate: (route: string) => void;
  onNotifyToast: (msg: string, type?: 'success' | 'error' | 'info' | 'warning') => void;
}

export const AdminNewListingAlertsCard: React.FC<AdminNewListingAlertsCardProps> = ({
  onNavigate,
  onNotifyToast,
}) => {
  const [alerts, setAlerts] = useState<PlatformNotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCompleted, setShowCompleted] = useState(false);

  // Inline "Notificar Criador" form state
  const [notifyingAlertId, setNotifyingAlertId] = useState<string | null>(null);
  const [correctionMsg, setCorrectionMsg] = useState('');
  const [reproveOnNotify, setReproveOnNotify] = useState(false);
  const [sendingCorrection, setSendingCorrection] = useState(false);

  const loadAlerts = async () => {
    setLoading(true);
    const res = await fetchAdminListingAlertsApi();
    setLoading(false);
    if (res.ok && Array.isArray(res.alerts)) {
      setAlerts(res.alerts);
    }
  };

  useEffect(() => {
    void loadAlerts();
  }, []);

  const unreadAlerts = alerts.filter((a) => !a.read);
  const visibleAlerts = showCompleted ? alerts.slice(0, 12) : unreadAlerts.slice(0, 8);

  const handleToggleTask = async (
    alert: PlatformNotificationItem,
    taskKey: 'verificar_dados' | 'revisar_descricao' | 'criar_artes' | 'compartilhar_facebook'
  ) => {
    const current = alert.metadata?.checklist || {
      verificar_dados: false,
      revisar_descricao: false,
      criar_artes: false,
      compartilhar_facebook: false,
    };
    const nextVal = !current[taskKey];
    const res = await updateAdminListingAlertApi(alert.id, {
      checklist: { [taskKey]: nextVal },
    });
    if (res.ok && res.alert) {
      setAlerts((prev) => prev.map((a) => (a.id === alert.id ? res.alert! : a)));
    }
  };

  const handleMarkDone = async (alertId: string) => {
    const res = await updateAdminListingAlertApi(alertId, { read: true });
    if (res.ok && res.alert) {
      setAlerts((prev) => prev.map((a) => (a.id === alertId ? res.alert! : a)));
      onNotifyToast('Alerta marcado como concluído.', 'success');
    }
  };

  const handleSendCorrection = async (alert: PlatformNotificationItem) => {
    if (!alert.listing_id || sendingCorrection) return;
    if (correctionMsg.trim().length < 8) {
      onNotifyToast('Descreva o que precisa ser corrigido (mínimo 8 caracteres).', 'warning');
      return;
    }
    setSendingCorrection(true);
    const res = await notifyListingOwnerApi(alert.listing_id, {
      mensagem: correctionMsg.trim(),
      reprovar_anuncio: reproveOnNotify,
    });
    setSendingCorrection(false);
    if (!res.ok) {
      onNotifyToast(res.error || 'Erro ao notificar criador do anúncio.', 'error');
      return;
    }
    onNotifyToast(
      reproveOnNotify
        ? 'Criador notificado e anúncio marcado para correção!'
        : 'Notificação enviada ao criador do anúncio!',
      'success'
    );
    setNotifyingAlertId(null);
    setCorrectionMsg('');
    setReproveOnNotify(false);
  };

  const formatDate = (iso: string) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <section
      aria-label="Notificações de novos anúncios para ação administrativa"
      data-testid="admin-new-listing-alerts"
      className="bg-white dark:bg-[#0b162f] p-6 rounded-3xl border border-slate-200 dark:border-blue-500/30 shadow-sm space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-blue-500/20">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-500/15 text-[#1877f2] dark:text-[#38bdf8] flex items-center justify-center shrink-0">
            <BellRing className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
                Novos Anúncios — Ações de Conferência, Artes &amp; Facebook
              </h2>
              {unreadAlerts.length > 0 && (
                <span
                  data-testid="admin-listing-alerts-badge"
                  className="px-2.5 py-0.5 rounded-full bg-amber-500 text-slate-950 text-[11px] font-black tabular-nums"
                >
                  {unreadAlerts.length} pendente(s)
                </span>
              )}
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              Sempre que um anúncio for publicado, confira os dados, crie artes/descrição, compartilhe no Facebook ou notifique o criador para correção.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {alerts.length > unreadAlerts.length && (
            <button
              type="button"
              onClick={() => setShowCompleted((prev) => !prev)}
              className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              {showCompleted ? 'Mostrar só pendentes' : `Ver histórico (${alerts.length})`}
            </button>
          )}
          <button
            type="button"
            onClick={() => void loadAlerts()}
            disabled={loading}
            className="p-2 rounded-xl bg-slate-100 dark:bg-[#060f24] hover:bg-slate-200 dark:hover:bg-white/10 border border-slate-200 dark:border-blue-500/25 text-slate-700 dark:text-slate-200 cursor-pointer disabled:opacity-50"
            title="Atualizar alertas"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {loading && alerts.length === 0 ? (
        <div className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
          Carregando notificações de novos anúncios...
        </div>
      ) : visibleAlerts.length === 0 ? (
        <div className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/20 rounded-2xl p-4 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-[#4ade80] shrink-0" />
          <span>Nenhum novo anúncio aguardando conferência, artes ou divulgação no momento.</span>
        </div>
      ) : (
        <div className="space-y-3">
          {visibleAlerts.map((alert) => {
            const checklist = alert.metadata?.checklist || {
              verificar_dados: false,
              revisar_descricao: false,
              criar_artes: false,
              compartilhar_facebook: false,
            };
            const emailDispatch = alert.metadata?.email_dispatch;
            const isNotifying = notifyingAlertId === alert.id;

            return (
              <div
                key={alert.id}
                data-testid={`admin-listing-alert-${alert.id}`}
                className={`rounded-2xl p-4 border space-y-3 ${
                  alert.read
                    ? 'bg-slate-50/70 dark:bg-[#060f24]/70 border-slate-200 dark:border-blue-500/20 opacity-80'
                    : 'bg-blue-50/50 dark:bg-[#060f24] border-blue-200 dark:border-blue-500/35'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {!alert.read && (
                        <span className="px-2 py-0.5 rounded-md bg-[#1877f2] text-white text-[10px] font-black">
                          Novo
                        </span>
                      )}
                      {alert.metadata?.repasse && (
                        <span className="px-2 py-0.5 rounded-md bg-emerald-600 text-white text-[10px] font-black">
                          REPASSE
                        </span>
                      )}
                      {alert.metadata?.abaixo_fipe && (
                        <span className="px-2 py-0.5 rounded-md bg-sky-600 text-white text-[10px] font-black">
                          ABAIXO DA FIPE
                        </span>
                      )}
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        {formatDate(alert.created_at)}
                      </span>
                    </div>
                    <h3 className="text-sm font-black text-slate-900 dark:text-white leading-snug">
                      {alert.title}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {alert.message}
                    </p>
                    {emailDispatch && (
                      <div className="text-[11px] font-bold inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300 pt-0.5">
                        <Mail className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {emailDispatch.status === 'sent'
                            ? `E-mail de repasse enviado via Resend para ${emailDispatch.sentCount} lojista(s)/inscrito(s).`
                            : emailDispatch.status === 'prepared_no_provider'
                              ? `${emailDispatch.eligibleCount} lojista(s)/inscrito(s) notificado(s) no painel (configure RESEND_API_KEY para envio automático por e-mail).`
                              : `Envio de e-mail de repasse: ${emailDispatch.sentCount} enviado(s), ${emailDispatch.failedCount} falha(s).`}
                        </span>
                      </div>
                    )}
                  </div>

                  {!alert.read && (
                    <button
                      type="button"
                      onClick={() => void handleMarkDone(alert.id)}
                      className="px-3 py-1.5 rounded-xl bg-white dark:bg-[#0b162f] hover:bg-emerald-50 dark:hover:bg-emerald-950/40 border border-slate-200 dark:border-blue-500/30 text-xs font-bold text-emerald-700 dark:text-emerald-300 cursor-pointer shrink-0 self-start"
                    >
                      Concluir
                    </button>
                  )}
                </div>

                {/* 4-Step Admin Workflow Checklist */}
                <div className="flex flex-wrap items-center gap-2">
                  {(
                    [
                      { key: 'verificar_dados', label: 'Verificar dados' },
                      { key: 'revisar_descricao', label: 'Revisar descrição' },
                      { key: 'criar_artes', label: 'Criar artes' },
                      { key: 'compartilhar_facebook', label: 'Compartilhar Facebook' },
                    ] as const
                  ).map((step) => {
                    const done = Boolean(checklist[step.key]);
                    return (
                      <button
                        key={step.key}
                        type="button"
                        onClick={() => void handleToggleTask(alert, step.key)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border inline-flex items-center gap-1.5 cursor-pointer transition ${
                          done
                            ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-300 dark:border-emerald-500/40 text-emerald-800 dark:text-emerald-200 line-through'
                            : 'bg-white dark:bg-[#0b162f] border-slate-200 dark:border-blue-500/25 text-slate-700 dark:text-slate-200 hover:border-[#1877f2]'
                        }`}
                      >
                        {done ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-[#4ade80]" />
                        ) : (
                          <Circle className="w-3.5 h-3.5 text-slate-400" />
                        )}
                        <span>{step.label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Quick Admin Actions */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {alert.listing_id && (
                    <button
                      type="button"
                      onClick={() => onNavigate(`/caminhoes/${alert.listing_id}`)}
                      className="px-3 py-1.5 rounded-xl bg-[#1877f2] hover:bg-[#0f5fc8] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Verificar Anúncio</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onNavigate('/admin/divulgacao')}
                    className="px-3 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Palette className="w-3.5 h-3.5" />
                    <span>Criar Artes &amp; Descrição</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('/admin/divulgacao')}
                    className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>Compartilhar Facebook</span>
                  </button>
                  {alert.listing_id && (
                    <button
                      type="button"
                      data-testid={`admin-notify-owner-btn-${alert.listing_id}`}
                      onClick={() => {
                        if (isNotifying) {
                          setNotifyingAlertId(null);
                        } else {
                          setNotifyingAlertId(alert.id);
                          setCorrectionMsg('');
                          setReproveOnNotify(false);
                        }
                      }}
                      className="px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-500/15 hover:bg-amber-100 dark:hover:bg-amber-500/25 border border-amber-300 dark:border-amber-500/40 text-amber-900 dark:text-[#fde047] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <MessageSquareWarning className="w-3.5 h-3.5" />
                      <span>Notificar Criador (Corrigir)</span>
                    </button>
                  )}
                </div>

                {/* Inline Owner Correction Notification Form */}
                {isNotifying && (
                  <div
                    data-testid="admin-notify-owner-form"
                    className="p-3.5 rounded-xl bg-amber-50/80 dark:bg-[#0b162f] border border-amber-300 dark:border-amber-500/40 space-y-2.5"
                  >
                    <label className="text-xs font-extrabold text-amber-950 dark:text-amber-200 block">
                      Mensagem para o criador do anúncio (o que precisa corrigir):
                    </label>
                    <textarea
                      rows={2}
                      value={correctionMsg}
                      onChange={(e) => setCorrectionMsg(e.target.value)}
                      placeholder="Ex.: Foto principal fora de foco, ano/modelo divergente ou WhatsApp incompleto. Ajuste no painel."
                      className="w-full rounded-xl bg-white dark:bg-[#060f24] border border-amber-300 dark:border-blue-500/35 p-2.5 text-xs text-slate-900 dark:text-white"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={reproveOnNotify}
                          onChange={(e) => setReproveOnNotify(e.target.checked)}
                          className="rounded accent-red-600"
                        />
                        <span>Marcar anúncio como reprovado até o criador corrigir</span>
                      </label>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setNotifyingAlertId(null)}
                          className="px-3 py-1.5 rounded-lg text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          disabled={sendingCorrection}
                          onClick={() => void handleSendCorrection(alert)}
                          className="px-3.5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>{sendingCorrection ? 'Enviando...' : 'Enviar Notificação'}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
