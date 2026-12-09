import React, { useState, useMemo, useEffect, useRef, Suspense, lazy } from 'react';
import { useApp } from '../context/AppContext';
import { OptimizedImage } from '../components/OptimizedImage';
import {
  MessageSquare,
  Send,
  ArrowLeft,
  Sparkles,
  Filter,
  Trash2,
  CheckSquare,
  Square,
  CheckCheck,
  Search,
  Copy,
  Check,
  X,
  AlertTriangle,
  Briefcase,
  Bell,
  BellRing,
  BellOff,
  Volume2,
  VolumeX,
  CheckCircle2,
} from 'lucide-react';
import {
  COMMERCIAL_QUICK_REPLIES,
  canDeleteChatMessage,
  countUnreadMessagesForUser,
  filterTruckThreadsForInbox,
  getTruckMessageStatsMap,
  resolveConversationCounterpartId,
} from '../utils/savedSearchAndChat';
import {
  getBrowserNotificationPermission,
  requestBrowserNotificationPermission,
  getChatNotificationPreferences,
  setChatNotificationPreferences,
  triggerTestChatNotification,
  playChatNotificationChime,
  type BrowserNotificationStatus,
} from '../utils/browserChatNotification';
import { formatBRL } from '../utils/massBroadcast';

const PartnerLeadsPanel = lazy(() =>
  import('../components/PartnerLeadsPanel').then((m) => ({ default: m.PartnerLeadsPanel }))
);

export const PanelMensagensPage: React.FC = () => {
  const {
    currentUser,
    userRole,
    users,
    chatMessages,
    activeChatTruckId,
    setActiveChatTruckId,
    sendChatMessage,
    markConversationRead,
    markAllConversationsRead,
    deleteChatMessage,
    deleteChatMessages,
    clearConversation,
    trucks,
    showToast,
    navigate,
  } = useApp();

  const [onlyWithConversations, setOnlyWithConversations] = useState(false);
  const [threadSearch, setThreadSearch] = useState('');
  const [replyText, setReplyText] = useState('');
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedMessageIds, setSelectedMessageIds] = useState<Set<string>>(() => new Set());
  const [confirmDeleteMsgId, setConfirmDeleteMsgId] = useState<string | null>(null);
  const [confirmClearTruckId, setConfirmClearTruckId] = useState<string | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const canViewPartnerLeads =
    userRole === 'vendedor' || userRole === 'revenda' || userRole === 'admin';
  const [activeTab, setActiveTab] = useState<'chat' | 'partner_leads'>('chat');

  const [notificationPermission, setNotificationPermission] = useState<BrowserNotificationStatus>(() =>
    getBrowserNotificationPermission()
  );
  const [notificationPrefs, setNotificationPrefs] = useState(() =>
    getChatNotificationPreferences()
  );
  const [isTestingNotification, setIsTestingNotification] = useState(false);

  const replyInputRef = useRef<HTMLInputElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const userById = useMemo(() => new Map(users.map((u) => [u.id, u])), [users]);

  const messageStatsMap = useMemo(
    () => getTruckMessageStatsMap(chatMessages, currentUser?.id),
    [chatMessages, currentUser?.id]
  );

  const lastMessageByTruck = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of chatMessages) {
      map.set(m.truck_id, m.mensagem);
    }
    return map;
  }, [chatMessages]);

  const totalUnread = useMemo(
    () => countUnreadMessagesForUser(chatMessages, currentUser?.id),
    [chatMessages, currentUser?.id]
  );

  const orderedThreads = useMemo(() => {
    const base = filterTruckThreadsForInbox(trucks, messageStatsMap, onlyWithConversations);
    const q = threadSearch.trim().toLowerCase();
    if (!q) return base;
    return base.filter((t) => {
      const lastPreview = (lastMessageByTruck.get(t.id) || '').toLowerCase();
      return (
        t.titulo.toLowerCase().includes(q) ||
        t.cidade.toLowerCase().includes(q) ||
        t.estado.toLowerCase().includes(q) ||
        lastPreview.includes(q)
      );
    });
  }, [trucks, messageStatsMap, onlyWithConversations, threadSearch, lastMessageByTruck]);

  const getUrlConversationId = () => {
    if (typeof window === 'undefined') return '';
    try {
      const params = new URLSearchParams(window.location.search);
      return params.get('conversa') || params.get('caminhao') || params.get('truck_id') || '';
    } catch {
      return '';
    }
  };

  const [selectedTruckId, setSelectedTruckId] = useState<string>(() => {
    const fromUrl = getUrlConversationId();
    if (fromUrl) return fromUrl;
    return orderedThreads[0]?.id || trucks[0]?.id || '';
  });

  // Sync with URL deep link if arrived from notification click or external link
  useEffect(() => {
    const fromUrl = getUrlConversationId();
    if (fromUrl && trucks.some((t) => t.id === fromUrl) && fromUrl !== selectedTruckId) {
      setSelectedTruckId(fromUrl);
    }
  }, [trucks]);

  // Keep activeChatTruckId in AppContext synced so incoming notifications know the user is active in this thread
  useEffect(() => {
    setActiveChatTruckId(selectedTruckId || null);
    return () => {
      setActiveChatTruckId(null);
    };
  }, [selectedTruckId, setActiveChatTruckId]);

  useEffect(() => {
    if (orderedThreads.length > 0 && !orderedThreads.some((t) => t.id === selectedTruckId)) {
      setSelectedTruckId(orderedThreads[0].id);
    }
  }, [orderedThreads, selectedTruckId]);

  const handleRequestNotificationPermission = async () => {
    const status = await requestBrowserNotificationPermission();
    setNotificationPermission(status);
    if (status === 'granted') {
      const next = setChatNotificationPreferences({ enabled: true });
      setNotificationPrefs(next);
      showToast('Notificações no navegador ativadas para novas mensagens!', 'success');
    } else if (status === 'denied') {
      showToast('Notificações bloqueadas nas configurações do seu navegador.', 'warning');
    }
  };

  const handleToggleSound = () => {
    const nextVal = !notificationPrefs.soundEnabled;
    const next = setChatNotificationPreferences({ soundEnabled: nextVal });
    setNotificationPrefs(next);
    if (nextVal) {
      playChatNotificationChime(0.25);
      showToast('Som de aviso ativado (harmônico suave).', 'info');
    } else {
      showToast('Som de aviso desativado.', 'info');
    }
  };

  const handleTestNotification = async () => {
    setIsTestingNotification(true);
    try {
      const result = await triggerTestChatNotification((route) => navigate(route));
      setNotificationPermission(result.status);
      if (result.success) {
        showToast('Notificação de teste disparada!', 'success');
      } else if (result.status === 'denied') {
        showToast('Notificação bloqueada no navegador. Permita nas configurações de privacidade.', 'error');
      } else if (result.status === 'unsupported') {
        showToast('Notificações nativas não são suportadas neste navegador.', 'warning');
      } else {
        showToast('Permissão pendente. Clique em "Ativar Notificações" para autorizar.', 'info');
      }
    } finally {
      setIsTestingNotification(false);
    }
  };

  // Reset per-thread transient selection/confirmations when switching conversation
  useEffect(() => {
    setSelectionMode(false);
    setSelectedMessageIds(new Set());
    setConfirmDeleteMsgId(null);
    setConfirmClearTruckId(null);
  }, [selectedTruckId]);

  // Automatically mark unread messages in the active conversation as read
  useEffect(() => {
    if (!selectedTruckId || !currentUser) return;
    const stats = messageStatsMap.get(selectedTruckId);
    if (stats && stats.unread > 0) {
      markConversationRead(selectedTruckId);
    }
  }, [selectedTruckId, currentUser, messageStatsMap, markConversationRead]);

  const relevantMessages = useMemo(
    () => chatMessages.filter((m) => m.truck_id === selectedTruckId),
    [chatMessages, selectedTruckId]
  );

  const deletableMessagesInThread = useMemo(
    () => relevantMessages.filter((m) => canDeleteChatMessage(m, currentUser)),
    [relevantMessages, currentUser]
  );

  const currentTruck = useMemo(
    () => trucks.find((t) => t.id === selectedTruckId),
    [trucks, selectedTruckId]
  );

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyText.trim() || !currentTruck || !currentUser) return;
    const recipientId = resolveConversationCounterpartId(
      chatMessages,
      currentTruck,
      currentUser.id
    );
    sendChatMessage(selectedTruckId, recipientId, replyText.trim());
    setReplyText('');
    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }, 40);
  };

  const applyQuickReply = (text: string) => {
    setReplyText(text);
    replyInputRef.current?.focus();
  };

  const toggleSelectMessage = (msgId: string) => {
    setSelectedMessageIds((prev) => {
      const next = new Set(prev);
      if (next.has(msgId)) next.delete(msgId);
      else next.add(msgId);
      return next;
    });
  };

  const toggleSelectAllInThread = () => {
    if (selectedMessageIds.size === deletableMessagesInThread.length) {
      setSelectedMessageIds(new Set());
    } else {
      setSelectedMessageIds(new Set(deletableMessagesInThread.map((m) => m.id)));
    }
  };

  const handleDeleteSelected = () => {
    if (selectedMessageIds.size === 0) return;
    deleteChatMessages(Array.from(selectedMessageIds));
    setSelectedMessageIds(new Set());
    setSelectionMode(false);
  };

  const handleCopyMessage = async (msgId: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMsgId(msgId);
      showToast('Texto copiado.', 'info');
      setTimeout(() => setCopiedMsgId((prev) => (prev === msgId ? null : prev)), 1800);
    } catch {
      showToast('Não foi possível copiar o texto.', 'warning');
    }
  };

  return (
    <div className="site-container py-8 space-y-6">
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 bg-white dark:bg-[#09132b] p-6 rounded-3xl shadow-sm dark:shadow-lg border border-slate-200 dark:border-blue-500/30">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white flex items-center gap-2">
              <MessageSquare className="w-6 h-6 text-[#1877f2] dark:text-[#38bdf8]" /> Mensagens &amp; Chat Interno
            </h1>
            {totalUnread > 0 && (
              <span
                data-testid="mensagens-total-unread-badge"
                className="px-2.5 py-0.5 rounded-full bg-amber-500 text-slate-950 text-[11px] font-black"
              >
                {totalUnread} não lida(s)
              </span>
            )}
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
            Negocie por anúncio, apague mensagens individuais ou em lote, limpe conversas e use respostas rápidas comerciais.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {canViewPartnerLeads && (
            <div className="inline-flex rounded-xl bg-slate-100 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 p-1">
              <button
                type="button"
                data-testid="mensagens-tab-chat"
                onClick={() => setActiveTab('chat')}
                className={`px-3 py-1.5 rounded-lg text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition ${
                  activeTab === 'chat'
                    ? 'bg-[#1877f2] text-white shadow-xs'
                    : 'text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Chat Interno</span>
              </button>
              <button
                type="button"
                data-testid="mensagens-tab-partner-leads"
                onClick={() => setActiveTab('partner_leads')}
                className={`px-3 py-1.5 rounded-lg text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition ${
                  activeTab === 'partner_leads'
                    ? 'bg-[#1877f2] text-white shadow-xs'
                    : 'text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Briefcase className="w-3.5 h-3.5" />
                <span>Leads de Parceiros</span>
              </button>
            </div>
          )}

          {activeTab === 'chat' && totalUnread > 0 && (
            <button
              type="button"
              data-testid="mensagens-mark-all-read-btn"
              onClick={markAllConversationsRead}
              className="inline-flex items-center gap-1.5 bg-emerald-50 dark:bg-emerald-500/15 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 border border-emerald-300 dark:border-emerald-500/35 px-3.5 py-2 rounded-xl text-xs font-extrabold text-emerald-800 dark:text-emerald-200 cursor-pointer"
            >
              <CheckCheck className="w-3.5 h-3.5" /> Marcar todas lidas
            </button>
          )}

          {activeTab === 'chat' && (
            <label className="inline-flex items-center gap-2 bg-slate-50 dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/30 px-3.5 py-2 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                data-testid="mensagens-only-active-toggle"
                checked={onlyWithConversations}
                onChange={(e) => setOnlyWithConversations(e.target.checked)}
                className="rounded text-[#1877f2] w-4 h-4"
              />
              <Filter className="w-3.5 h-3.5 text-[#1877f2] dark:text-[#38bdf8]" />
              <span>Apenas com conversas</span>
            </label>
          )}
        </div>
      </div>

      {activeTab === 'chat' && (
        <div
          data-testid="chat-notification-settings-bar"
          className="bg-white dark:bg-[#09132b] rounded-2xl border border-slate-200 dark:border-blue-500/25 p-4 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4"
        >
          <div className="flex items-start sm:items-center gap-3">
            <div
              className={`p-2.5 rounded-xl flex items-center justify-center shrink-0 ${
                notificationPermission === 'granted'
                  ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/30'
                  : notificationPermission === 'denied'
                  ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-200 dark:border-amber-500/30'
                  : 'bg-blue-50 dark:bg-blue-500/15 text-[#1877f2] dark:text-[#38bdf8] border border-blue-200 dark:border-blue-500/30'
              }`}
            >
              {notificationPermission === 'granted' ? (
                <BellRing className="w-5 h-5" />
              ) : notificationPermission === 'denied' ? (
                <BellOff className="w-5 h-5" />
              ) : (
                <Bell className="w-5 h-5" />
              )}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-black text-slate-900 dark:text-white">
                  Notificações do Navegador em Segundo Plano
                </span>
                {notificationPermission === 'granted' && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300">
                    <CheckCircle2 className="w-3 h-3" /> Ativas
                  </span>
                )}
                {notificationPermission === 'denied' && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300">
                    Bloqueadas
                  </span>
                )}
                {notificationPermission === 'default' && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-500/20 text-blue-700 dark:text-blue-300">
                    Pendente
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                {notificationPermission === 'granted'
                  ? 'Você receberá avisos sonoros e alertas nativos do navegador quando receber novas mensagens, mesmo com a aba minimizada ou fora do site.'
                  : notificationPermission === 'denied'
                  ? 'Notificações foram bloqueadas nas permissões do seu navegador. Clique no cadeado ao lado da URL para liberar alertas.'
                  : 'Ative as notificações para ser alertado instantaneamente no computador ou celular sempre que um comprador ou revenda enviar uma mensagem.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full md:w-auto shrink-0">
            {notificationPermission !== 'granted' && (
              <button
                type="button"
                data-testid="mensagens-request-notification-btn"
                onClick={handleRequestNotificationPermission}
                className="inline-flex items-center justify-center gap-1.5 bg-[#1877f2] hover:bg-[#166fe5] text-white px-3.5 py-2 rounded-xl text-xs font-bold shadow-xs cursor-pointer transition w-full sm:w-auto"
              >
                <Bell className="w-3.5 h-3.5" />
                <span>Ativar Notificações</span>
              </button>
            )}

            <button
              type="button"
              data-testid="mensagens-test-notification-btn"
              disabled={isTestingNotification}
              onClick={handleTestNotification}
              className="inline-flex items-center justify-center gap-1.5 bg-slate-100 dark:bg-blue-950/60 hover:bg-slate-200 dark:hover:bg-blue-900/60 border border-slate-300 dark:border-blue-500/30 text-slate-800 dark:text-slate-200 px-3 py-2 rounded-xl text-xs font-bold cursor-pointer transition disabled:opacity-50"
            >
              <BellRing className="w-3.5 h-3.5 text-[#1877f2] dark:text-[#38bdf8]" />
              <span>{isTestingNotification ? 'Testando...' : 'Testar Notificação'}</span>
            </button>

            <button
              type="button"
              data-testid="mensagens-toggle-sound-btn"
              onClick={handleToggleSound}
              title={notificationPrefs.soundEnabled ? 'Silenciar avisos sonoros' : 'Ativar avisos sonoros'}
              className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                notificationPrefs.soundEnabled
                  ? 'bg-slate-100 dark:bg-blue-950/60 border-slate-300 dark:border-blue-500/30 text-slate-800 dark:text-slate-200 hover:border-slate-400'
                  : 'bg-slate-50 dark:bg-[#050c1d] border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-500 line-through'
              }`}
            >
              {notificationPrefs.soundEnabled ? (
                <>
                  <Volume2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>Som Ativo</span>
                </>
              ) : (
                <>
                  <VolumeX className="w-3.5 h-3.5 text-slate-400" />
                  <span>Som Mudo</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {canViewPartnerLeads && activeTab === 'partner_leads' ? (
        <Suspense
          fallback={
            <div className="rounded-3xl bg-white dark:bg-[#09132b] border border-slate-200 dark:border-blue-500/25 p-8 text-center text-xs text-slate-500 dark:text-slate-400">
              Carregando painel de leads de parceiros...
            </div>
          }
        >
          <PartnerLeadsPanel
            userRole={userRole}
            onNotify={(msg, type = 'info') => showToast(msg, type)}
          />
        </Suspense>
      ) : (
      <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-12 bg-white dark:bg-[#09132b] rounded-3xl border border-slate-200 dark:border-blue-500/30 shadow-sm dark:shadow-lg overflow-hidden min-h-[580px]">
        {/* Left list of trucks with message counters & search */}
        <div className="lg:col-span-4 border-b md:border-b-0 md:border-r border-slate-200 dark:border-blue-500/20 p-4 space-y-3 max-h-[600px] overflow-y-auto">
          <div className="space-y-2">
            <h2 className="text-xs font-extrabold text-slate-500 dark:text-slate-400 uppercase tracking-wider px-1">
              Conversas por Anúncio ({orderedThreads.length})
            </h2>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="search"
                aria-label="Buscar conversas"
                data-testid="mensagens-search-input"
                placeholder="Buscar veículo, cidade ou mensagem..."
                value={threadSearch}
                onChange={(e) => setThreadSearch(e.target.value)}
                className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/25 rounded-xl pl-8 pr-3 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#1877f2] dark:focus:border-[#38bdf8]"
              />
            </div>
          </div>

          {orderedThreads.length === 0 ? (
            <div className="bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/20 rounded-2xl p-6 text-center text-xs text-slate-500 dark:text-slate-400">
              Nenhuma conversa encontrada com o filtro selecionado.
            </div>
          ) : (
            orderedThreads.map((t) => {
              const stat = messageStatsMap.get(t.id) || { total: 0, unread: 0, lastMessageAt: null };
              const isSelected = selectedTruckId === t.id;
              const lastPreview = lastMessageByTruck.get(t.id);
              return (
                <div
                  key={t.id}
                  className={`rounded-2xl border transition flex items-center gap-2 p-2.5 ${
                    isSelected
                      ? 'bg-blue-50 dark:bg-blue-950/70 border-[#1877f2] dark:border-[#38bdf8]'
                      : 'bg-slate-50 dark:bg-[#050c1d] border-slate-200 dark:border-blue-500/15 hover:border-blue-400 dark:hover:border-blue-500/40'
                  }`}
                >
                  <button
                    type="button"
                    data-testid={`mensagens-thread-${t.id}`}
                    onClick={() => setSelectedTruckId(t.id)}
                    className="flex-1 min-w-0 text-left flex items-center gap-3 cursor-pointer"
                  >
                    <OptimizedImage
                      src={t.imagens?.[0]?.image_url}
                      alt={t.titulo}
                      variant="thumb"
                      wrapperClassName="w-12 h-10 rounded-xl shrink-0"
                      className="w-full h-full object-cover"
                    />
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <h3 className="text-xs font-extrabold text-slate-900 dark:text-white truncate">{t.titulo}</h3>
                      {lastPreview && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {lastPreview}
                        </p>
                      )}
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                          {stat.total} {stat.total === 1 ? 'mensagem' : 'mensagens'}
                        </span>
                        {stat.unread > 0 && (
                          <span
                            data-testid={`mensagens-thread-unread-${t.id}`}
                            className="px-2 py-0.5 rounded-full bg-amber-500 text-slate-950 text-[10px] font-black tabular-nums"
                          >
                            {stat.unread} nova(s)
                          </span>
                        )}
                      </div>
                    </div>
                  </button>

                  {stat.total > 0 && (
                    <button
                      type="button"
                      aria-label={`Limpar conversa de ${t.titulo}`}
                      title="Limpar conversa"
                      onClick={() => {
                        setSelectedTruckId(t.id);
                        setConfirmClearTruckId(t.id);
                      }}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/15 cursor-pointer shrink-0 transition"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Right chat window */}
        <div className="md:col-span-2 lg:col-span-8 flex flex-col justify-between p-5 sm:p-6">
          {currentTruck ? (
            <>
              <div className="space-y-3 pb-4 border-b border-slate-200 dark:border-blue-500/20">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white truncate">
                      {currentTruck.titulo}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Negociação direta · {currentTruck.cidade}/{currentTruck.estado} ·{' '}
                      <strong className="text-slate-800 dark:text-[#fde047]">{formatBRL(currentTruck.preco)}</strong>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {deletableMessagesInThread.length > 0 && (
                      <>
                        <button
                          type="button"
                          data-testid="mensagens-toggle-select-btn"
                          onClick={() => {
                            setSelectionMode((prev) => !prev);
                            setSelectedMessageIds(new Set());
                            setConfirmDeleteMsgId(null);
                            setConfirmClearTruckId(null);
                          }}
                          className={`px-3 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition ${
                            selectionMode
                              ? 'bg-[#1877f2] text-white border-[#1877f2]'
                              : 'bg-slate-50 dark:bg-[#050c1d] border-slate-300 dark:border-blue-500/30 text-slate-700 dark:text-slate-200 hover:bg-blue-50 dark:hover:bg-blue-950/60'
                          }`}
                        >
                          <CheckSquare className="w-3.5 h-3.5" />
                          <span>{selectionMode ? 'Sair da Seleção' : 'Selecionar'}</span>
                        </button>

                        <button
                          type="button"
                          data-testid="mensagens-clear-thread-btn"
                          onClick={() => {
                            setSelectionMode(false);
                            setConfirmClearTruckId((prev) =>
                              prev === currentTruck.id ? null : currentTruck.id
                            );
                          }}
                          className="px-3 py-1.5 rounded-xl bg-red-50 dark:bg-red-950/50 hover:bg-red-100 dark:hover:bg-red-900/60 border border-red-200 dark:border-red-500/35 text-red-700 dark:text-red-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Limpar Conversa</span>
                        </button>
                      </>
                    )}

                    <button
                      type="button"
                      onClick={() => navigate(`/caminhoes/${currentTruck.id}`)}
                      className="px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/30 text-xs font-bold text-[#1877f2] dark:text-[#38bdf8] hover:bg-blue-50 dark:hover:bg-blue-950/60 cursor-pointer"
                    >
                      Ver Anúncio
                    </button>
                  </div>
                </div>

                {/* Inline Clear Conversation Confirmation */}
                {confirmClearTruckId === currentTruck.id && (
                  <div
                    role="alert"
                    data-testid="mensagens-clear-confirm-bar"
                    className="rounded-2xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-500/45 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex items-center gap-2 text-red-800 dark:text-red-100 font-bold">
                      <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
                      <span>
                        Apagar todas as {deletableMessagesInThread.length} mensagem(ns) desta conversa?
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        data-testid="mensagens-clear-confirm-yes"
                        onClick={() => {
                          clearConversation(currentTruck.id);
                          setConfirmClearTruckId(null);
                        }}
                        className="px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-extrabold cursor-pointer"
                      >
                        Apagar Conversa
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmClearTruckId(null)}
                        className="px-3 py-1.5 rounded-xl bg-white dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/30 text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                )}

                {/* Inline Batch Selection Toolbar */}
                {selectionMode && (
                  <div
                    data-testid="mensagens-batch-bar"
                    className="rounded-2xl bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-500/40 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        data-testid="mensagens-select-all-btn"
                        onClick={toggleSelectAllInThread}
                        className="font-extrabold text-[#1d4ed8] dark:text-[#38bdf8] hover:underline inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        {selectedMessageIds.size === deletableMessagesInThread.length ? (
                          <CheckSquare className="w-4 h-4" />
                        ) : (
                          <Square className="w-4 h-4" />
                        )}
                        <span>
                          {selectedMessageIds.size === deletableMessagesInThread.length
                            ? 'Desmarcar todas'
                            : 'Selecionar todas'}
                        </span>
                      </button>
                      <span className="text-slate-600 dark:text-slate-300 font-semibold tabular-nums">
                        {selectedMessageIds.size} selecionada(s)
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        data-testid="mensagens-delete-selected-btn"
                        disabled={selectedMessageIds.size === 0}
                        onClick={handleDeleteSelected}
                        className="px-3.5 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-45 text-white font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Apagar Selecionadas</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectionMode(false);
                          setSelectedMessageIds(new Set());
                        }}
                        className="p-1.5 rounded-xl bg-white dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 text-slate-600 dark:text-slate-300 cursor-pointer"
                        aria-label="Cancelar seleção"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Message history */}
              <div className="flex-1 overflow-y-auto py-4 space-y-3 max-h-[340px]">
                {relevantMessages.length === 0 ? (
                  <div className="text-center py-16 text-xs text-slate-500 dark:text-slate-400">
                    Nenhuma mensagem nesta conversa ainda. Use uma resposta rápida abaixo ou escreva sua proposta!
                  </div>
                ) : (
                  relevantMessages.map((msg) => {
                    const isMe = Boolean(currentUser && msg.sender_id === currentUser.id);
                    const canDelete = canDeleteChatMessage(msg, currentUser);
                    const isSelected = selectedMessageIds.has(msg.id);
                    const isConfirming = confirmDeleteMsgId === msg.id;
                    const senderUser = userById.get(msg.sender_id);
                    const senderLabel = isMe ? 'Você' : senderUser?.nome || 'Contato';

                    return (
                      <div
                        key={msg.id}
                        data-testid={`mensagens-bubble-${msg.id}`}
                        className={`flex items-start gap-2 ${isMe ? 'justify-end' : 'justify-start'}`}
                      >
                        {selectionMode && canDelete && (
                          <button
                            type="button"
                            aria-label={isSelected ? 'Desmarcar mensagem' : 'Selecionar mensagem'}
                            data-testid={`mensagens-checkbox-${msg.id}`}
                            onClick={() => toggleSelectMessage(msg.id)}
                            className="mt-2.5 text-[#1877f2] dark:text-[#38bdf8] cursor-pointer shrink-0"
                          >
                            {isSelected ? (
                              <CheckSquare className="w-4 h-4" />
                            ) : (
                              <Square className="w-4 h-4 text-slate-400" />
                            )}
                          </button>
                        )}

                        <div
                          className={`max-w-md p-3.5 rounded-2xl text-xs space-y-1.5 transition ${
                            isMe
                              ? 'bg-[#1877f2] text-white rounded-br-xs'
                              : 'bg-slate-100 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/25 text-slate-900 dark:text-slate-100 rounded-bl-xs'
                          } ${isSelected ? 'ring-2 ring-amber-400 ring-offset-1 dark:ring-offset-[#09132b]' : ''}`}
                        >
                          <div className="flex items-center justify-between gap-3 text-[10px] font-bold opacity-80">
                            <span>{senderLabel}</span>
                          </div>

                          <p className="leading-relaxed break-words">{msg.mensagem}</p>

                          <div className="pt-1 flex items-center justify-between gap-3 text-[10px]">
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                aria-label="Copiar texto da mensagem"
                                title="Copiar mensagem"
                                onClick={() => handleCopyMessage(msg.id, msg.mensagem)}
                                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md cursor-pointer transition ${
                                  isMe
                                    ? 'hover:bg-white/15 text-white/85'
                                    : 'hover:bg-slate-200 dark:hover:bg-white/10 text-slate-500 dark:text-slate-400'
                                }`}
                              >
                                {copiedMsgId === msg.id ? (
                                  <Check className="w-3 h-3" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                              </button>

                              {canDelete && !selectionMode && !isConfirming && (
                                <button
                                  type="button"
                                  data-testid={`mensagens-delete-btn-${msg.id}`}
                                  aria-label="Apagar mensagem"
                                  title="Apagar mensagem"
                                  onClick={() => setConfirmDeleteMsgId(msg.id)}
                                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md cursor-pointer transition ${
                                    isMe
                                      ? 'hover:bg-red-500/40 text-white/85 hover:text-white'
                                      : 'hover:bg-red-100 dark:hover:bg-red-500/20 text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-300'
                                  }`}
                                >
                                  <Trash2 className="w-3 h-3" />
                                  <span>Apagar</span>
                                </button>
                              )}

                              {canDelete && isConfirming && (
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    data-testid={`mensagens-delete-confirm-${msg.id}`}
                                    onClick={() => {
                                      deleteChatMessage(msg.id);
                                      setConfirmDeleteMsgId(null);
                                    }}
                                    className="px-2 py-0.5 rounded-md bg-red-600 hover:bg-red-700 text-white font-extrabold cursor-pointer"
                                  >
                                    Confirmar
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteMsgId(null)}
                                    className={`px-2 py-0.5 rounded-md font-bold cursor-pointer ${
                                      isMe
                                        ? 'bg-white/20 text-white hover:bg-white/30'
                                        : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                                    }`}
                                  >
                                    Cancelar
                                  </button>
                                </div>
                              )}
                            </div>

                            <div className="opacity-75 flex items-center gap-1.5 shrink-0 tabular-nums">
                              <span>
                                {new Date(msg.created_at).toLocaleTimeString([], {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </span>
                              {!isMe && msg.lida && <span>· Lida</span>}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Quick Commercial Replies */}
              <div className="pt-3 border-t border-slate-200 dark:border-blue-500/20 space-y-2.5">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-300">
                  <Sparkles className="w-3.5 h-3.5 text-amber-500 dark:text-[#facc15]" />
                  <span>Respostas rápidas comerciais:</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {COMMERCIAL_QUICK_REPLIES.map((preset, idx) => (
                    <button
                      key={preset}
                      type="button"
                      data-testid={`mensagens-quick-reply-${idx}`}
                      onClick={() => applyQuickReply(preset)}
                      className="text-[11px] font-semibold px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-[#050c1d] hover:bg-blue-50 dark:hover:bg-blue-950/70 border border-slate-300 dark:border-blue-500/25 hover:border-[#1877f2] dark:hover:border-[#38bdf8] text-slate-800 dark:text-slate-200 cursor-pointer text-left"
                    >
                      {preset}
                    </button>
                  ))}
                </div>

                {/* Reply Input */}
                <form onSubmit={handleSend} className="pt-1 flex gap-2">
                  <input
                    ref={replyInputRef}
                    type="text"
                    aria-label="Mensagem ou proposta"
                    data-testid="mensagens-reply-input"
                    placeholder="Escreva sua mensagem ou proposta..."
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    className="flex-1 bg-slate-50 dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/30 rounded-xl px-4 py-3 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500"
                  />
                  <button
                    type="submit"
                    data-testid="mensagens-send-btn"
                    className="bg-[#1877f2] hover:bg-[#0f5fc8] text-white px-5 py-3 rounded-xl text-xs font-extrabold transition flex items-center gap-1.5 shadow cursor-pointer shrink-0"
                  >
                    <Send className="w-4 h-4" /> Enviar
                  </button>
                </form>
              </div>
            </>
          ) : (
            <div className="flex items-center justify-center h-full text-xs text-slate-500 dark:text-slate-400">
              Selecione um anúncio ao lado para iniciar a conversa.
            </div>
          )}
        </div>
      </div>
      )}
    </div>
  );
};
