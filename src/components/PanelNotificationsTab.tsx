import React, { useState, useMemo } from 'react';
import {
  Bell,
  BellRing,
  Check,
  CheckCheck,
  MessageSquare,
  TrendingDown,
  Truck,
  ArrowRight,
  Clock,
  Sparkles,
  Mail,
  Plus,
  X,
  Shield,
} from 'lucide-react';
import type { UserAlertPreferences, UserRole } from '../types';
import type { UserNotificationCategory, UserNotificationItem } from '../utils/userNotifications';
import {
  getBrowserNotificationPermission,
  requestBrowserNotificationPermission,
} from '../utils/browserChatNotification';

interface PanelNotificationsTabProps {
  notifications: UserNotificationItem[];
  unreadCount: number;
  userRole?: UserRole;
  alertPreferences?: UserAlertPreferences | null;
  onUpdateAlertPreferences?: (
    patch: Partial<Omit<UserAlertPreferences, 'user_id' | 'updated_at'>>
  ) => Promise<{ ok: boolean; error?: string }>;
  onNotifyToast?: (msg: string, type?: 'success' | 'error' | 'info' | 'warning') => void;
  onMarkOneRead: (item: UserNotificationItem) => void;
  onMarkAllRead: () => void;
  onOpenRoute: (route: string) => void;
}

type FilterOption = 'todas' | 'nao_lidas' | UserNotificationCategory;

function formatRelativeDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Recente';
  return date.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const PanelNotificationsTab: React.FC<PanelNotificationsTabProps> = ({
  notifications,
  unreadCount,
  userRole,
  alertPreferences,
  onUpdateAlertPreferences,
  onNotifyToast,
  onMarkOneRead,
  onMarkAllRead,
  onOpenRoute,
}) => {
  const [filter, setFilter] = useState<FilterOption>('todas');
  const [newModelInput, setNewModelInput] = useState('');
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [browserPerm, setBrowserPerm] = useState(() => getBrowserNotificationPermission());

  const filterLabels: { id: FilterOption; label: string }[] = useMemo(() => {
    const base: { id: FilterOption; label: string }[] = [
      { id: 'todas', label: 'Todas' },
      { id: 'nao_lidas', label: 'Não lidas' },
      { id: 'oportunidade', label: 'Modelos & Repasses' },
      { id: 'mensagem', label: 'Mensagens' },
      { id: 'preco', label: 'Queda de Preço' },
      { id: 'anuncio', label: 'Meus Anúncios' },
    ];
    if (userRole === 'admin') {
      base.push({ id: 'admin', label: 'Admin' });
    }
    return base;
  }, [userRole]);

  const filtered = useMemo(() => {
    return notifications.filter((item) => {
      if (filter === 'todas') return true;
      if (filter === 'nao_lidas') return !item.read;
      return item.category === filter;
    });
  }, [notifications, filter]);

  const handleTogglePush = async () => {
    if (!onUpdateAlertPreferences || savingPrefs) return;
    const currentlyEnabled = Boolean(alertPreferences?.push_enabled);
    if (!currentlyEnabled) {
      let perm = getBrowserNotificationPermission();
      if (perm === 'default') {
        perm = await requestBrowserNotificationPermission();
      }
      setBrowserPerm(perm);
      if (perm === 'denied') {
        onNotifyToast?.(
          'As notificações push estão bloqueadas no navegador. Libere a permissão nas configurações do site.',
          'warning'
        );
        return;
      }
      if (perm === 'unsupported') {
        onNotifyToast?.('Este navegador não suporta notificações push nativas.', 'warning');
        return;
      }
    }
    setSavingPrefs(true);
    const res = await onUpdateAlertPreferences({ push_enabled: !currentlyEnabled });
    setSavingPrefs(false);
    if (res.ok) {
      onNotifyToast?.(
        !currentlyEnabled
          ? 'Notificações Push ativadas! Você será avisado quando entrar um modelo parecido.'
          : 'Notificações Push desativadas.',
        'success'
      );
    }
  };

  const handleToggleRepasseEmail = async () => {
    if (!onUpdateAlertPreferences || savingPrefs) return;
    const currentVal = alertPreferences
      ? alertPreferences.receber_email_repasse
      : userRole === 'revenda';
    setSavingPrefs(true);
    const res = await onUpdateAlertPreferences({ receber_email_repasse: !currentVal });
    setSavingPrefs(false);
    if (res.ok) {
      onNotifyToast?.(
        !currentVal
          ? 'Alertas por e-mail de Repasses abaixo da FIPE ativados!'
          : 'Alertas por e-mail de Repasses desativados.',
        'success'
      );
    }
  };

  const handleAddModelInterest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onUpdateAlertPreferences || savingPrefs) return;
    const clean = newModelInput.trim();
    if (clean.length < 2) return;
    const currentList = alertPreferences?.modelos_interesse || [];
    if (currentList.some((m) => m.toLowerCase() === clean.toLowerCase())) {
      setNewModelInput('');
      return;
    }
    setSavingPrefs(true);
    const res = await onUpdateAlertPreferences({
      modelos_interesse: [...currentList, clean],
    });
    setSavingPrefs(false);
    if (res.ok) {
      setNewModelInput('');
      onNotifyToast?.(`Alerta criado para "${clean}".`, 'success');
    }
  };

  const handleRemoveModelInterest = async (modelToRemove: string) => {
    if (!onUpdateAlertPreferences || savingPrefs) return;
    const currentList = alertPreferences?.modelos_interesse || [];
    setSavingPrefs(true);
    await onUpdateAlertPreferences({
      modelos_interesse: currentList.filter((m) => m !== modelToRemove),
    });
    setSavingPrefs(false);
  };

  const categoryIcon = (category: UserNotificationCategory) => {
    if (category === 'mensagem') {
      return <MessageSquare className="w-4 h-4 text-[#1877f2] dark:text-[#38bdf8]" />;
    }
    if (category === 'preco') {
      return <TrendingDown className="w-4 h-4 text-emerald-600 dark:text-[#4ade80]" />;
    }
    if (category === 'oportunidade') {
      return <Sparkles className="w-4 h-4 text-purple-600 dark:text-purple-300" />;
    }
    if (category === 'admin') {
      return <Shield className="w-4 h-4 text-red-600 dark:text-red-300" />;
    }
    return <Truck className="w-4 h-4 text-amber-600 dark:text-[#fde047]" />;
  };

  const categoryBadge = (category: UserNotificationCategory) => {
    if (category === 'mensagem') {
      return 'bg-blue-50 dark:bg-blue-500/15 text-[#1d4ed8] dark:text-[#38bdf8] border-blue-200 dark:border-blue-500/30';
    }
    if (category === 'preco') {
      return 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-[#4ade80] border-emerald-200 dark:border-emerald-500/30';
    }
    if (category === 'oportunidade') {
      return 'bg-purple-50 dark:bg-purple-500/15 text-purple-700 dark:text-purple-200 border-purple-200 dark:border-purple-500/35';
    }
    if (category === 'admin') {
      return 'bg-red-50 dark:bg-red-500/15 text-red-700 dark:text-red-200 border-red-200 dark:border-red-500/35';
    }
    return 'bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-[#fde047] border-amber-200 dark:border-amber-500/30';
  };

  const categoryName = (category: UserNotificationCategory) => {
    if (category === 'mensagem') return 'Mensagem';
    if (category === 'preco') return 'Alerta de Preço';
    if (category === 'oportunidade') return 'Modelo / Repasse';
    if (category === 'admin') return 'Ação Admin';
    return 'Anúncio';
  };

  const pushEnabled = Boolean(alertPreferences?.push_enabled);
  const repasseEmailEnabled = alertPreferences
    ? alertPreferences.receber_email_repasse
    : userRole === 'revenda';
  const interestModels = alertPreferences?.modelos_interesse || [];

  return (
    <section
      aria-label="Central de notificações do usuário"
      data-testid="panel-notifications-tab"
      className="bg-white dark:bg-[#09132b] border border-slate-200 dark:border-blue-500/30 rounded-3xl p-6 space-y-5 shadow-sm dark:shadow-lg"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-blue-500/20">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
              <BellRing className="w-5 h-5 text-[#1877f2] dark:text-[#38bdf8]" />
              Central de Notificações
            </h2>
            {unreadCount > 0 && (
              <span
                data-testid="panel-notifications-unread-badge"
                className="px-2.5 py-0.5 rounded-full bg-[#1877f2] text-white text-[11px] font-black tabular-nums"
              >
                {unreadCount} não lida(s)
              </span>
            )}
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Alertas de modelos parecidos (Push), repasses abaixo da FIPE por e-mail, correções de anúncios e mensagens.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {unreadCount > 0 && (
            <button
              type="button"
              data-testid="panel-notifications-mark-all-btn"
              onClick={onMarkAllRead}
              className="px-3.5 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 border border-emerald-300 dark:border-emerald-500/35 text-xs font-extrabold text-emerald-800 dark:text-emerald-200 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <CheckCheck className="w-3.5 h-3.5" /> Marcar todas como lidas
            </button>
          )}
          <button
            type="button"
            onClick={() => onOpenRoute('/painel/mensagens')}
            className="px-3.5 py-2 rounded-xl bg-[#1877f2] hover:bg-[#0f5fc8] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <MessageSquare className="w-3.5 h-3.5" /> Ir para Mensagens
          </button>
        </div>
      </div>

      {/* Push, Similar-Model Alerts & Repasse Email Preferences */}
      {onUpdateAlertPreferences && (
        <div
          data-testid="panel-alert-preferences-box"
          className="rounded-2xl bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/25 p-4 space-y-4"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {/* Push Toggle */}
            <div className="p-3.5 rounded-xl bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/20 flex items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                  <BellRing className="w-4 h-4 text-[#1877f2] dark:text-[#38bdf8]" />
                  <span>Notificações Push no Navegador</span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Avise em tempo real quando publicar um veículo parecido com sua busca.
                  {browserPerm === 'denied' ? ' (Bloqueado no navegador)' : ''}
                </p>
              </div>
              <button
                type="button"
                data-testid="toggle-push-alerts-btn"
                disabled={savingPrefs}
                onClick={() => void handleTogglePush()}
                className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border cursor-pointer shrink-0 transition ${
                  pushEnabled
                    ? 'bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-700'
                    : 'bg-slate-100 dark:bg-[#050c1d] text-slate-700 dark:text-slate-200 border-slate-300 dark:border-blue-500/30 hover:border-[#1877f2]'
                }`}
              >
                {pushEnabled ? 'Push Ativo' : 'Ativar Push'}
              </button>
            </div>

            {/* Repasse Below-FIPE Email Toggle */}
            <div className="p-3.5 rounded-xl bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/20 flex items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Mail className="w-4 h-4 text-emerald-600 dark:text-[#4ade80]" />
                  <span>E-mails de Repasse Abaixo da FIPE</span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Ativo por padrão para lojistas cadastrados; qualquer conta pode ativar ou desativar.
                </p>
              </div>
              <button
                type="button"
                data-testid="toggle-repasse-email-btn"
                disabled={savingPrefs}
                onClick={() => void handleToggleRepasseEmail()}
                className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border cursor-pointer shrink-0 transition ${
                  repasseEmailEnabled
                    ? 'bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-700'
                    : 'bg-slate-100 dark:bg-[#050c1d] text-slate-700 dark:text-slate-200 border-slate-300 dark:border-blue-500/30 hover:border-emerald-500'
                }`}
              >
                {repasseEmailEnabled ? 'Ativo' : 'Ativar'}
              </button>
            </div>
          </div>

          {/* Similar Model Interest Tags */}
          <div className="space-y-2">
            <label className="text-xs font-extrabold text-slate-800 dark:text-slate-200 block">
              Modelos que você está procurando (receba alerta Push quando entrarem anúncios parecidos):
            </label>
            <form onSubmit={(e) => void handleAddModelInterest(e)} className="flex flex-wrap sm:flex-nowrap gap-2">
              <input
                type="text"
                data-testid="model-interest-input"
                value={newModelInput}
                onChange={(e) => setNewModelInput(e.target.value)}
                placeholder="Ex.: Scania R450, Volvo FH 540, Carreta Graneleira..."
                className="flex-1 min-w-[200px] bg-white dark:bg-[#0b162f] border border-slate-300 dark:border-blue-500/30 rounded-xl px-3.5 py-2 text-xs text-slate-900 dark:text-white"
              />
              <button
                type="submit"
                data-testid="model-interest-add-btn"
                disabled={savingPrefs || newModelInput.trim().length < 2}
                className="px-4 py-2 rounded-xl bg-[#1877f2] hover:bg-[#0f5fc8] disabled:opacity-50 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" /> Adicionar Modelo
              </button>
            </form>
            {interestModels.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {interestModels.map((model) => (
                  <span
                    key={model}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-500/15 border border-blue-200 dark:border-blue-500/35 text-xs font-bold text-[#1d4ed8] dark:text-[#38bdf8]"
                  >
                    <span>{model}</span>
                    <button
                      type="button"
                      onClick={() => void handleRemoveModelInterest(model)}
                      aria-label={`Remover ${model}`}
                      className="hover:text-red-600 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-2">
        {filterLabels.map((opt) => {
          const active = filter === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => setFilter(opt.id)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                active
                  ? 'bg-[#1877f2] text-white border-[#1877f2] shadow-sm'
                  : 'bg-slate-50 dark:bg-[#050c1d] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-blue-500/25 hover:border-blue-400/60'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {/* Notification Items */}
      {filtered.length === 0 ? (
        <div className="bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/20 rounded-2xl p-8 text-center space-y-2.5">
          <Bell className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-sm font-extrabold text-slate-900 dark:text-white">
            Nenhuma notificação nesta visualização.
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Quando entrarem modelos parecidos com sua busca, repasses abaixo da FIPE, mensagens ou avisos sobre seus anúncios, tudo aparecerá aqui automaticamente.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => (
            <div
              key={item.id}
              data-testid={`notification-item-${item.id}`}
              className={`rounded-2xl p-4 border flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition ${
                item.read
                  ? 'bg-slate-50 dark:bg-[#050c1d] border-slate-200 dark:border-blue-500/20'
                  : 'bg-blue-50/60 dark:bg-blue-950/35 border-[#1877f2]/50 dark:border-[#38bdf8]/50'
              }`}
            >
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/30 flex items-center justify-center shrink-0 mt-0.5">
                  {categoryIcon(item.category)}
                </div>
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`text-[10px] font-extrabold px-2 py-0.5 rounded-md border ${categoryBadge(item.category)}`}
                    >
                      {categoryName(item.category)}
                    </span>
                    {!item.read && (
                      <span className="px-2 py-0.5 rounded-full bg-[#1877f2] text-white text-[10px] font-black">
                        Nova
                      </span>
                    )}
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 inline-flex items-center gap-1">
                      <Clock className="w-3 h-3" /> {formatRelativeDate(item.createdAt)}
                    </span>
                  </div>
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white leading-snug">
                    {item.title}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {item.description}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0 justify-end">
                {!item.read && (
                  <button
                    type="button"
                    onClick={() => onMarkOneRead(item)}
                    className="px-3 py-1.5 rounded-xl bg-white dark:bg-[#0b162f] hover:bg-slate-100 dark:hover:bg-blue-950/60 border border-slate-200 dark:border-blue-500/30 text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" /> Lida
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    if (!item.read) onMarkOneRead(item);
                    onOpenRoute(item.actionRoute);
                  }}
                  className="px-3.5 py-1.5 rounded-xl bg-[#1877f2] hover:bg-[#0f5fc8] text-white text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>{item.actionLabel}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
