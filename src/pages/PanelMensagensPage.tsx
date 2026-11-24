import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useApp } from '../context/AppContext';
import { OptimizedImage } from '../components/OptimizedImage';
import { MessageSquare, Send, ArrowLeft, Sparkles, Filter } from 'lucide-react';
import {
  COMMERCIAL_QUICK_REPLIES,
  countUnreadMessagesForUser,
  filterTruckThreadsForInbox,
  getTruckMessageStatsMap,
} from '../utils/savedSearchAndChat';

export const PanelMensagensPage: React.FC = () => {
  const {
    currentUser,
    chatMessages,
    sendChatMessage,
    markConversationRead,
    trucks,
    navigate,
  } = useApp();

  const [onlyWithConversations, setOnlyWithConversations] = useState(false);
  const [replyText, setReplyText] = useState('');
  const replyInputRef = useRef<HTMLInputElement | null>(null);

  const messageStatsMap = useMemo(
    () => getTruckMessageStatsMap(chatMessages, currentUser?.id),
    [chatMessages, currentUser?.id]
  );

  const totalUnread = useMemo(
    () => countUnreadMessagesForUser(chatMessages, currentUser?.id),
    [chatMessages, currentUser?.id]
  );

  const orderedThreads = useMemo(
    () => filterTruckThreadsForInbox(trucks, messageStatsMap, onlyWithConversations),
    [trucks, messageStatsMap, onlyWithConversations]
  );

  const [selectedTruckId, setSelectedTruckId] = useState<string>(
    () => orderedThreads[0]?.id || trucks[0]?.id || ''
  );

  useEffect(() => {
    if (orderedThreads.length > 0 && !orderedThreads.some((t) => t.id === selectedTruckId)) {
      setSelectedTruckId(orderedThreads[0].id);
    }
  }, [orderedThreads, selectedTruckId]);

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
  const currentTruck = useMemo(
    () => trucks.find((t) => t.id === selectedTruckId),
    [trucks, selectedTruckId]
  );

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyText.trim() || !currentTruck) return;
    sendChatMessage(selectedTruckId, currentTruck.user_id, replyText.trim());
    setReplyText('');
  };

  const applyQuickReply = (text: string) => {
    setReplyText(text);
    replyInputRef.current?.focus();
  };

  return (
    <div className="site-container py-8 space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white dark:bg-[#09132b] p-6 rounded-3xl shadow-sm dark:shadow-lg border border-slate-200 dark:border-blue-500/30">
        <div>
          <button
            type="button"
            onClick={() => navigate('/painel')}
            className="text-xs font-bold text-[#1877f2] dark:text-[#38bdf8] flex items-center gap-1 mb-1 cursor-pointer hover:underline"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Voltar ao Painel
          </button>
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
            Histórico de negociações por anúncio com marcação automática de leitura e respostas rápidas comerciais
          </p>
        </div>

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
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-12 bg-white dark:bg-[#09132b] rounded-3xl border border-slate-200 dark:border-blue-500/30 shadow-sm dark:shadow-lg overflow-hidden min-h-[540px]">
        {/* Left list of trucks with message counters */}
        <div className="lg:col-span-4 border-b md:border-b-0 md:border-r border-slate-200 dark:border-blue-500/20 p-4 space-y-2.5 max-h-[560px] overflow-y-auto">
          <h2 className="text-xs font-extrabold text-slate-500 dark:text-slate-400 uppercase tracking-wider px-1">
            Conversas por Anúncio ({orderedThreads.length})
          </h2>

          {orderedThreads.length === 0 ? (
            <div className="bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/20 rounded-2xl p-6 text-center text-xs text-slate-500 dark:text-slate-400">
              Nenhuma conversa iniciada ainda com o filtro selecionado.
            </div>
          ) : (
            orderedThreads.map((t) => {
              const stat = messageStatsMap.get(t.id) || { total: 0, unread: 0, lastMessageAt: null };
              const isSelected = selectedTruckId === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  data-testid={`mensagens-thread-${t.id}`}
                  onClick={() => setSelectedTruckId(t.id)}
                  className={`w-full text-left p-3 rounded-2xl cursor-pointer transition flex items-center gap-3 border ${
                    isSelected
                      ? 'bg-blue-50 dark:bg-blue-950/70 border-[#1877f2] dark:border-[#38bdf8]'
                      : 'bg-slate-50 dark:bg-[#050c1d] border-slate-200 dark:border-blue-500/15 hover:border-blue-400 dark:hover:border-blue-500/40'
                  }`}
                >
                  <OptimizedImage
                    src={t.imagens?.[0]?.image_url}
                    alt={t.titulo}
                    variant="thumb"
                    wrapperClassName="w-12 h-10 rounded-xl shrink-0"
                    className="w-full h-full object-cover"
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <h3 className="text-xs font-extrabold text-slate-900 dark:text-white truncate">{t.titulo}</h3>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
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
              );
            })
          )}
        </div>

        {/* Right chat window */}
        <div className="md:col-span-2 lg:col-span-8 flex flex-col justify-between p-5 sm:p-6">
          {currentTruck ? (
            <>
              <div className="pb-4 border-b border-slate-200 dark:border-blue-500/20 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white truncate">
                    {currentTruck.titulo}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Negociação direta · {currentTruck.cidade}/{currentTruck.estado}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate(`/caminhoes/${currentTruck.id}`)}
                  className="px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/30 text-xs font-bold text-[#1877f2] dark:text-[#38bdf8] hover:bg-blue-50 dark:hover:bg-blue-950/60 shrink-0 cursor-pointer"
                >
                  Ver Anúncio
                </button>
              </div>

              {/* Message history */}
              <div className="flex-1 overflow-y-auto py-4 space-y-3 max-h-[300px]">
                {relevantMessages.length === 0 ? (
                  <div className="text-center py-16 text-xs text-slate-500 dark:text-slate-400">
                    Nenhuma mensagem nesta conversa ainda. Use uma resposta rápida abaixo ou escreva sua proposta!
                  </div>
                ) : (
                  relevantMessages.map((msg) => {
                    const isMe = currentUser && msg.sender_id === currentUser.id;
                    return (
                      <div key={msg.id} className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}>
                        <div
                          className={`max-w-md p-3.5 rounded-2xl text-xs space-y-1 ${
                            isMe
                              ? 'bg-[#1877f2] text-white rounded-br-xs'
                              : 'bg-slate-100 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/25 text-slate-900 dark:text-slate-100 rounded-bl-xs'
                          }`}
                        >
                          <p>{msg.mensagem}</p>
                          <div className="text-[10px] opacity-75 flex items-center justify-end gap-2">
                            <span>
                              {new Date(msg.created_at).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                            {!isMe && msg.lida && <span>Lida</span>}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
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
    </div>
  );
};
