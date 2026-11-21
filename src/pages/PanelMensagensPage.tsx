import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { OptimizedImage } from '../components/OptimizedImage';
import { MessageSquare, Send, ArrowLeft, User } from 'lucide-react';

export const PanelMensagensPage: React.FC = () => {
  const { currentUser, chatMessages, sendChatMessage, trucks, navigate } = useApp();
  const [selectedTruckId, setSelectedTruckId] = useState<string>(trucks[0]?.id || '');
  const [replyText, setReplyText] = useState('');

  const relevantMessages = chatMessages.filter(m => m.truck_id === selectedTruckId);
  const currentTruck = trucks.find(t => t.id === selectedTruckId);

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyText.trim() || !currentTruck) return;
    sendChatMessage(selectedTruckId, currentTruck.user_id, replyText);
    setReplyText('');
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <div className="flex justify-between items-center bg-white dark:bg-slate-800 p-6 rounded-3xl shadow-sm border border-slate-200 dark:border-slate-700">
        <div>
          <button onClick={() => navigate('/painel')} className="text-xs font-bold text-[#1877f2] flex items-center gap-1 mb-1">
            <ArrowLeft className="w-3.5 h-3.5" /> Voltar ao Painel
          </button>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white flex items-center gap-2">
            <MessageSquare className="w-6 h-6 text-[#1877f2]" /> Mensagens & Chat Interno
          </h1>
          <p className="text-xs text-slate-500">Histórico de negociações por anúncio</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 bg-white dark:bg-slate-800 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden min-h-[500px]">
        {/* Left list of trucks with chats */}
        <div className="border-r border-slate-200 dark:border-slate-700 p-4 space-y-3">
          <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider">Conversas por Anúncio</h3>
          {trucks.map(t => (
            <div
              key={t.id}
              onClick={() => setSelectedTruckId(t.id)}
              className={`p-3.5 rounded-2xl cursor-pointer transition flex items-center gap-3 ${
                selectedTruckId === t.id ? 'bg-blue-50 dark:bg-blue-950/60 border border-[#1877f2]' : 'hover:bg-slate-50 dark:hover:bg-slate-900'
              }`}
            >
              <OptimizedImage
                src={t.imagens?.[0]?.image_url}
                alt={t.titulo}
                variant="thumb"
                wrapperClassName="w-12 h-10 rounded-xl shrink-0"
                className="w-full h-full object-cover"
              />
              <div className="overflow-hidden">
                <h4 className="text-xs font-bold text-slate-900 dark:text-white truncate">{t.titulo}</h4>
                <p className="text-[11px] text-slate-500">Clique para abrir chat</p>
              </div>
            </div>
          ))}
        </div>

        {/* Right chat window */}
        <div className="md:col-span-2 flex flex-col justify-between p-6">
          {currentTruck ? (
            <>
              <div className="pb-4 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">{currentTruck.titulo}</h3>
                  <p className="text-xs text-slate-500">Negociação direta</p>
                </div>
                <button
                  onClick={() => navigate(`/caminhoes/${currentTruck.id}`)}
                  className="text-xs font-semibold text-[#1877f2] hover:underline"
                >
                  Ver Anúncio
                </button>
              </div>

              {/* Message history */}
              <div className="flex-1 overflow-y-auto py-4 space-y-4 max-h-[350px]">
                {relevantMessages.length === 0 ? (
                  <div className="text-center py-20 text-xs text-slate-400">
                    Nenhuma mensagem nesta conversa ainda. Envie sua proposta abaixo!
                  </div>
                ) : (
                  relevantMessages.map(msg => {
                    const isMe = currentUser && msg.sender_id === currentUser.id;
                    return (
                      <div key={msg.id} className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}>
                        <div className={`max-w-md p-4 rounded-2xl text-xs space-y-1 ${isMe ? 'bg-[#1877f2] text-white rounded-br-xs' : 'bg-slate-100 dark:bg-slate-900 text-slate-900 dark:text-white rounded-bl-xs'}`}>
                          <p>{msg.mensagem}</p>
                          <span className="text-[10px] opacity-70 block text-right">{new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Reply Input */}
              <form onSubmit={handleSend} className="pt-4 border-t border-slate-200 dark:border-slate-700 flex gap-2">
                <input
                  type="text"
                  placeholder="Escreva sua mensagem ou proposta..."
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  className="flex-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 text-xs"
                />
                <button
                  type="submit"
                  className="bg-[#1877f2] hover:bg-[#0f5fc8] text-white px-5 py-3 rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow"
                >
                  <Send className="w-4 h-4" /> Enviar
                </button>
              </form>
            </>
          ) : (
            <div className="flex items-center justify-center h-full text-xs text-slate-400">
              Selecione um anúncio ao lado para iniciar a conversa.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
