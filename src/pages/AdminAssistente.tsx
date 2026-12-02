import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { askGeminiAssistantDetailed, generateVehicleImage } from '../services/geminiService';
import { ArrowLeft, Send, Bot, User, Image as ImageIcon, Wand2, Download, RefreshCw, AlertTriangle, X } from 'lucide-react';
import { Icon3DSparklesAI } from '../components/Icons3D';
import { GeminiErrorDiagnosticPanel } from '../components/GeminiErrorDiagnosticPanel';
import type { GeminiBackendErrorDiagnostic } from '../utils/videoDebugLogger';

export const AdminAssistente: React.FC = () => {
  const { navigate, showToast } = useApp();
  const [activeTab, setActiveTab] = useState<'chat' | 'image'>('chat');

  // Chat state
  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState<Array<{ sender: 'ai' | 'admin'; text: string }>>([
    { sender: 'ai', text: 'Olá, Administrador! Sou o Assistente IA do Caminhões à Venda integrado via Gemini. Como posso ajudar na gestão da plataforma ou geração de imagens hoje?' }
  ]);
  const [loading, setLoading] = useState(false);
  const [chatError, setChatError] = useState<{
    message: string;
    diagnostic?: GeminiBackendErrorDiagnostic;
  } | null>(null);

  // Image Generation Studio state
  const [imagePrompt, setImagePrompt] = useState('Caminhão Scania R540 6x4 branco impecável em uma rodovia brasileira moderna ao amanhecer, fotografia comercial automotiva');
  const [aspectRatio, setAspectRatio] = useState<'16:9' | '4:3' | '1:1' | '9:16'>('16:9');
  const [selectedModel, setSelectedModel] = useState<'gemini-3.1-flash-lite-image' | 'gemini-nano-banana-2.1' | 'gemini-3-pro-image'>('gemini-3.1-flash-lite-image');
  const [generatedImages, setGeneratedImages] = useState<Array<{ url: string; prompt: string; model: string; ratio: string }>>([]);
  const [generatingImg, setGeneratingImg] = useState(false);
  const [imageError, setImageError] = useState<{
    message: string;
    diagnostic?: GeminiBackendErrorDiagnostic;
  } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim() || loading) return;

    const userText = question;
    setQuestion('');
    setChatError(null);
    setMessages(prev => [...prev, { sender: 'admin', text: userText }]);
    setLoading(true);

    const res = await askGeminiAssistantDetailed(userText);
    setMessages(prev => [...prev, { sender: 'ai', text: res.text }]);
    if (res.error || res.diagnostic) {
      setChatError({
        message: res.error || 'Falha ao consultar a API Gemini (resposta local exibida).',
        diagnostic: res.diagnostic,
      });
    }
    setLoading(false);
  };

  const handleGenerateImage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!imagePrompt.trim() || generatingImg) return;

    setGeneratingImg(true);
    setImageError(null);
    const result = await generateVehicleImage({
      prompt: imagePrompt,
      aspectRatio,
      model: selectedModel,
    });
    setGeneratingImg(false);

    if (result.error || !result.imageUrl) {
      const msg = result.error || 'Não foi possível gerar a imagem.';
      setImageError({
        message: msg,
        diagnostic: result.diagnostic,
      });
      showToast(msg, 'error');
      return;
    }

    setGeneratedImages(prev => [
      {
        url: result.imageUrl!,
        prompt: imagePrompt,
        model: result.model || selectedModel,
        ratio: aspectRatio,
      },
      ...prev,
    ]);
    showToast('Imagem gerada com sucesso!', 'success');
  };

  return (
    <div className="site-container py-8 space-y-6">
      <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4 bg-white dark:bg-[#0b162f] p-6 rounded-3xl shadow-sm border border-slate-200 dark:border-blue-500/25">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 flex items-center justify-center shrink-0">
            <Icon3DSparklesAI className="w-13 h-13" />
          </div>
          <div>
            <button onClick={() => navigate('/admin')} className="text-[13px] font-bold text-[#1877f2] hover:text-blue-800 dark:text-[#38bdf8] dark:hover:text-white flex items-center gap-1 mb-0.5 cursor-pointer transition-colors">
              <ArrowLeft className="w-3.5 h-3.5" /> Voltar ao Admin
            </button>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white text-crisp">
              Central IA Gemini & Gerador de Imagens
            </h1>
            <p className="text-[13px] text-slate-600 dark:text-slate-300 font-medium">Consultoria executiva e estúdio de geração de imagens para o portal</p>
          </div>
        </div>

        <div className="flex bg-slate-100 dark:bg-[#060f24] p-1 rounded-2xl border border-slate-200 dark:border-blue-500/25">
          <button
            type="button"
            onClick={() => setActiveTab('chat')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'chat' ? 'bg-purple-600 text-white shadow' : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Bot className="w-4 h-4" /> Chat Executivo
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('image')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'image' ? 'bg-purple-600 text-white shadow' : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <ImageIcon className="w-4 h-4" /> Gerador de Imagens
          </button>
        </div>
      </div>

      {activeTab === 'chat' ? (
        <div className="bg-white dark:bg-[#0b162f] rounded-3xl border border-slate-200 dark:border-blue-500/25 shadow-sm p-6 flex flex-col justify-between min-h-[500px]">
          <div className="flex-1 overflow-y-auto space-y-4 pb-4">
            {messages.map((m, idx) => (
              <div key={idx} className={`flex items-start gap-3 ${m.sender === 'admin' ? 'flex-row-reverse' : ''}`}>
                <div className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${m.sender === 'admin' ? 'bg-[#1877f2] text-white' : 'bg-purple-600 text-white'}`}>
                  {m.sender === 'admin' ? <User className="w-5 h-5" /> : <Bot className="w-5 h-5" />}
                </div>
                <div className={`max-w-2xl p-4 rounded-2xl text-xs sm:text-sm leading-relaxed ${m.sender === 'admin' ? 'bg-[#1877f2] text-white rounded-br-xs' : 'bg-slate-100 dark:bg-[#060f24] text-slate-900 dark:text-white border border-slate-200 dark:border-blue-500/20 rounded-bl-xs'}`}>
                  {m.text}
                </div>
              </div>
            ))}
            {loading && (
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-purple-600 text-white flex items-center justify-center">
                  <Bot className="w-5 h-5 animate-pulse" />
                </div>
                <div className="bg-slate-100 dark:bg-[#060f24] text-slate-600 dark:text-slate-300 p-4 rounded-2xl text-xs">
                  Pensando na melhor resposta operacional...
                </div>
              </div>
            )}
            {chatError && (
              <div
                role="alert"
                className="rounded-2xl border border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-950/40 p-3.5 text-xs text-red-900 dark:text-red-100 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 font-bold">
                    <AlertTriangle className="w-4 h-4 shrink-0 text-red-600 dark:text-red-400" />
                    <span>{chatError.message}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setChatError(null)}
                    aria-label="Fechar erro do chat"
                    className="p-1 rounded hover:bg-red-100 dark:hover:bg-red-900/50 cursor-pointer shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <GeminiErrorDiagnosticPanel
                  diagnostic={chatError.diagnostic}
                  onCopySuccess={() => showToast('Diagnóstico copiado.', 'info')}
                />
              </div>
            )}
          </div>

          <form onSubmit={handleSubmit} className="pt-4 border-t border-slate-200 dark:border-blue-900/50 flex gap-3">
            <input
              type="text"
              placeholder="Pergunte sobre anúncios pendentes, dicas de preço, SEO..."
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              className="flex-1 bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 rounded-xl px-4 py-3 text-xs text-slate-900 dark:text-white placeholder:text-slate-400"
            />
            <button
              type="submit"
              className="bg-purple-600 hover:bg-purple-500 text-white px-6 py-3 rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow cursor-pointer"
            >
              <Send className="w-4 h-4" /> Perguntar
            </button>
          </form>
        </div>
      ) : (
        <div className="bg-white dark:bg-[#0b162f] rounded-3xl border border-slate-200 dark:border-blue-500/25 shadow-sm p-6 space-y-6">
          <form onSubmit={handleGenerateImage} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-200">Modelo de Geração de Imagem</label>
                <select
                  value={selectedModel}
                  onChange={(e) => setSelectedModel(e.target.value as any)}
                  className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 rounded-xl px-4 py-3 text-xs font-semibold text-slate-900 dark:text-white cursor-pointer"
                >
                  <option value="gemini-3.1-flash-lite-image">Gemini 3.1 Flash Lite Image (Padrão Rápido)</option>
                  <option value="gemini-nano-banana-2.1">Gemini Nano Banana 2.1 (Alta Qualidade)</option>
                  <option value="gemini-3-pro-image">Gemini 3 Pro Image</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-200">Proporção da Imagem (Aspect Ratio)</label>
                <select
                  value={aspectRatio}
                  onChange={(e) => setAspectRatio(e.target.value as any)}
                  className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 rounded-xl px-4 py-3 text-xs font-semibold text-slate-900 dark:text-white cursor-pointer"
                >
                  <option value="16:9">16:9 (Banner / Anúncio Horizontal)</option>
                  <option value="4:3">4:3 (Card de Veículo)</option>
                  <option value="1:1">1:1 (Quadrado / Redes Sociais)</option>
                  <option value="9:16">9:16 (Stories / Vertical)</option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-200">Descrição da Imagem (Prompt)</label>
              <textarea
                rows={3}
                value={imagePrompt}
                onChange={(e) => setImagePrompt(e.target.value)}
                placeholder="Descreva o caminhão, implemento ou banner que deseja gerar..."
                className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 rounded-xl p-4 text-xs text-slate-900 dark:text-white placeholder:text-slate-400"
                required
              />
            </div>

            <button
              type="submit"
              disabled={generatingImg}
              className="w-full bg-purple-600 hover:bg-purple-500 disabled:opacity-60 text-white font-bold py-3.5 rounded-2xl text-xs shadow-lg transition flex items-center justify-center gap-2 cursor-pointer"
            >
              {generatingImg ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Gerando imagem com {selectedModel}...</span>
                </>
              ) : (
                <>
                  <Wand2 className="w-4 h-4" />
                  <span>Gerar Imagem com Gemini IA</span>
                </>
              )}
            </button>
          </form>

          {imageError && (
            <div
              role="alert"
              className="rounded-2xl border border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-950/40 p-4 text-xs text-red-900 dark:text-red-100 space-y-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 font-bold">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-red-600 dark:text-red-400" />
                  <span>{imageError.message}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setImageError(null)}
                  aria-label="Fechar erro da geração de imagem"
                  className="p-1 rounded hover:bg-red-100 dark:hover:bg-red-900/50 cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <GeminiErrorDiagnosticPanel
                diagnostic={imageError.diagnostic}
                onCopySuccess={() => showToast('Diagnóstico copiado.', 'info')}
              />
            </div>
          )}

          <div className="space-y-3 pt-4 border-t border-slate-200 dark:border-blue-900/50">
            <h3 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
              Imagens Geradas Nesta Sessão ({generatedImages.length})
            </h3>
            {generatedImages.length === 0 ? (
              <div className="text-center py-12 bg-slate-50 dark:bg-[#060f24] rounded-2xl border border-dashed border-slate-200 dark:border-blue-500/25">
                <ImageIcon className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                <p className="text-xs text-slate-600 dark:text-slate-400">Nenhuma imagem gerada ainda. Digite um comando acima e clique em Gerar.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                {generatedImages.map((img, i) => (
                  <div key={i} className="bg-slate-50 dark:bg-[#060f24] rounded-2xl border border-slate-200 dark:border-blue-500/25 overflow-hidden flex flex-col">
                    <div className="aspect-video bg-slate-200 dark:bg-slate-950 overflow-hidden">
                      <img
                        src={img.url}
                        alt={img.prompt}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="p-4 space-y-2 flex-1 flex flex-col justify-between">
                      <p className="text-xs text-slate-700 dark:text-slate-300 line-clamp-2">{img.prompt}</p>
                      <div className="flex items-center justify-between pt-2 border-t border-slate-200/60 dark:border-blue-900/40">
                        <span className="text-[10px] font-bold text-purple-700 bg-purple-50 dark:bg-purple-950 dark:text-purple-300 px-2 py-0.5 rounded-full">
                          {img.model} ({img.ratio})
                        </span>
                        <a
                          href={img.url}
                          download={`caminhao-ia-${i + 1}.png`}
                          className="text-xs font-bold text-[#1877f2] dark:text-[#38bdf8] hover:underline flex items-center gap-1"
                        >
                          <Download className="w-3.5 h-3.5" /> Baixar
                        </a>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
