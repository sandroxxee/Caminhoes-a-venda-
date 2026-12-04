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
} from 'lucide-react';
import type { UserNotificationCategory, UserNotificationItem } from '../utils/userNotifications';

interface PanelNotificationsTabProps {
  notifications: UserNotificationItem[];
  unreadCount: number;
  onMarkOneRead: (item: UserNotificationItem) => void;
  onMarkAllRead: () => void;
  onOpenRoute: (route: string) => void;
}

type FilterOption = 'todas' | 'nao_lidas' | UserNotificationCategory;

const FILTER_LABELS: { id: FilterOption; label: string }[] = [
  { id: 'todas', label: 'Todas' },
  { id: 'nao_lidas', label: 'Não lidas' },
  { id: 'mensagem', label: 'Mensagens' },
  { id: 'preco', label: 'Queda de Preço' },
  { id: 'anuncio', label: 'Meus Anúncios' },
];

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
  onMarkOneRead,
  onMarkAllRead,
  onOpenRoute,
}) => {
  const [filter, setFilter] = useState<FilterOption>('todas');

  const filtered = useMemo(() => {
    return notifications.filter((item) => {
      if (filter === 'todas') return true;
      if (filter === 'nao_lidas') return !item.read;
      return item.category === filter;
    });
  }, [notifications, filter]);

  const categoryIcon = (category: UserNotificationCategory) => {
    if (category === 'mensagem') {
      return <MessageSquare className="w-4 h-4 text-[#1877f2] dark:text-[#38bdf8]" />;
    }
    if (category === 'preco') {
      return <TrendingDown className="w-4 h-4 text-emerald-600 dark:text-[#4ade80]" />;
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
    return 'bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-[#fde047] border-amber-200 dark:border-amber-500/30';
  };

  const categoryName = (category: UserNotificationCategory) => {
    if (category === 'mensagem') return 'Mensagem';
    if (category === 'preco') return 'Alerta de Preço';
    return 'Anúncio';
  };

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
            Mensagens recebidas, alertas de redução de preço e atualizações dos seus anúncios em um só lugar.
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

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-2">
        {FILTER_LABELS.map((opt) => {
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
            Quando você receber mensagens no chat, acompanhar quedas de preço ou publicar anúncios, tudo aparecerá aqui automaticamente.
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
