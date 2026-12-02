import React, { useState, useRef, useEffect } from 'react';
import {
  Send,
  SlidersHorizontal,
  MessageSquare,
  Copy,
  Check,
  RefreshCw,
  FileText,
} from 'lucide-react';
import {
  AiArtProposal,
  EDITORIAL_ARCHETYPES,
  EditorialArchetypeId,
} from '../../creative/aiImageLabEngine';

export interface AiLabChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

export interface AiLabChatPanelProps {
  proposal: AiArtProposal;
  messages: AiLabChatMessage[];
  isRefining: boolean;
  hasPhoto: boolean;
  onSendInstruction: (instruction: string) => void;
  onUpdateProposal: (updater: (prev: AiArtProposal) => AiArtProposal) => void;
  onCopyExternalPrompt: (prompt: string) => void;
}

const QUICK_DIRECTIVES = [
  'Foco na cabine e cortar distrações das bordas',
  'Luz quente de pôr do sol com mais contraste',
  'Capa de revista minimalista com fundo claro',
  'Palco escuro estilo campanha oficial da Volvo',
  'Destacar pintura e brilho dos cromados',
  'Ocultar preço e deixar só impacto visual',
] as const;

type RightTab = 'chat' | 'manual' | 'prompt';

export const AiLabChatPanel: React.FC<AiLabChatPanelProps> = ({
  proposal,
  messages,
  isRefining,
  hasPhoto,
  onSendInstruction,
  onUpdateProposal,
  onCopyExternalPrompt,
}) => {
  const [activeTab, setActiveTab] = useState<RightTab>('chat');
  const [draft, setDraft] = useState('');
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (activeTab === 'chat' && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, activeTab]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = draft.trim();
    if (!cleaned || isRefining || !hasPhoto) return;
    setDraft('');
    onSendInstruction(cleaned);
  };

  const handleCopyPrompt = () => {
    onCopyExternalPrompt(proposal.externalAiPrompt);
    setCopiedPrompt(true);
    window.setTimeout(() => setCopiedPrompt(false), 1800);
  };

  return (
    <aside className="flex flex-col bg-white dark:bg-[#0B0E14] border border-slate-200 dark:border-white/10 rounded-xl overflow-hidden lg:h-[calc(100vh-148px)] lg:min-h-[620px]">
      {/* Segmented tabs */}
      <div
        role="tablist"
        aria-label="Controles do Diretor IA"
        className="grid grid-cols-3 border-b border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.02] p-1 gap-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'chat'}
          onClick={() => setActiveTab('chat')}
          className={`py-2 px-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
            activeTab === 'chat'
              ? 'bg-white dark:bg-white/10 text-slate-950 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <MessageSquare className="w-3.5 h-3.5 shrink-0" />
          <span>Diretor IA</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'manual'}
          onClick={() => setActiveTab('manual')}
          className={`py-2 px-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
            activeTab === 'manual'
              ? 'bg-white dark:bg-white/10 text-slate-950 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
          <span>Ajuste Fino</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'prompt'}
          onClick={() => setActiveTab('prompt')}
          className={`py-2 px-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
            activeTab === 'prompt'
              ? 'bg-white dark:bg-white/10 text-slate-950 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <FileText className="w-3.5 h-3.5 shrink-0" />
          <span>Prompt</span>
        </button>
      </div>

      {activeTab === 'chat' && (
        <div className="flex-1 flex flex-col min-h-0">
          <div
            ref={scrollRef}
            className="flex-1 overflow-y-auto p-4 space-y-3.5"
          >
            {messages.length === 0 ? (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Converse para transformar esta arte
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Peça mudanças como faria no ChatGPT ou Gemini. A IA analisa a foto e ajusta
                    enquadramento, tratamento de cor, arquitetura editorial e textos ao vivo.
                  </p>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Sugestões rápidas
                  </p>
                  <div className="flex flex-col gap-1.5">
                    {QUICK_DIRECTIVES.map((directive) => (
                      <button
                        key={directive}
                        type="button"
                        disabled={isRefining || !hasPhoto}
                        onClick={() => onSendInstruction(directive)}
                        className="text-left px-3 py-2 rounded-lg border border-slate-200 dark:border-white/10 hover:border-slate-400 dark:hover:border-white/25 bg-slate-50/70 dark:bg-white/[0.02] hover:bg-slate-100/80 dark:hover:bg-white/[0.05] text-xs text-slate-700 dark:text-slate-200 transition-colors disabled:opacity-50 cursor-pointer"
                      >
                        {directive}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <>
                {messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex flex-col gap-1 ${
                      msg.role === 'user' ? 'items-end' : 'items-start'
                    }`}
                  >
                    <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      {msg.role === 'user' ? 'Você' : 'Diretor de Arte IA'}
                    </span>
                    <div
                      className={`max-w-[92%] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed ${
                        msg.role === 'user'
                          ? 'bg-slate-950 text-white dark:bg-white dark:text-slate-950 font-medium'
                          : 'bg-slate-100 dark:bg-white/[0.06] text-slate-800 dark:text-slate-100 border border-slate-200/80 dark:border-white/10'
                      }`}
                    >
                      {msg.text}
                    </div>
                  </div>
                ))}
                {isRefining && (
                  <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 py-1">
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Recalculando composição, cor e enquadramento...</span>
                  </div>
                )}
              </>
            )}
          </div>

          <form
            onSubmit={handleSubmit}
            className="p-3 border-t border-slate-200 dark:border-white/10 bg-slate-50/60 dark:bg-white/[0.02] space-y-2"
          >
            {messages.length > 0 && (
              <div className="flex gap-1.5 overflow-x-auto pb-1">
                {QUICK_DIRECTIVES.slice(0, 3).map((directive) => (
                  <button
                    key={directive}
                    type="button"
                    disabled={isRefining || !hasPhoto}
                    onClick={() => onSendInstruction(directive)}
                    className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.04] hover:border-slate-400 text-[11px] text-slate-700 dark:text-slate-300 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    {directive}
                  </button>
                ))}
              </div>
            )}
            <div className="flex items-end gap-2">
              <textarea
                rows={2}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSubmit(e);
                  }
                }}
                placeholder="Ex.: corta a lateral direita, deixa luz dourada e fundo escuro..."
                disabled={isRefining || !hasPhoto}
                className="flex-1 resize-none rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#0f141e] px-3 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-white/40"
              />
              <button
                type="submit"
                disabled={isRefining || !hasPhoto || draft.trim().length < 3}
                aria-label="Enviar ajuste para o Diretor IA"
                className="h-10 w-10 rounded-lg bg-slate-950 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-200 text-white dark:text-slate-950 flex items-center justify-center shrink-0 transition-colors disabled:opacity-45 cursor-pointer"
              >
                {isRefining ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
              </button>
            </div>
          </form>
        </div>
      )}

      {activeTab === 'manual' && (
        <div className="flex-1 overflow-y-auto p-4 space-y-5">
          {/* Archetype Switcher */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-slate-900 dark:text-white block">
              Arquitetura Editorial
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              {EDITORIAL_ARCHETYPES.map((arch) => {
                const active = proposal.archetype === arch.id;
                return (
                  <button
                    key={arch.id}
                    type="button"
                    onClick={() =>
                      onUpdateProposal((prev) => ({
                        ...prev,
                        archetype: arch.id as EditorialArchetypeId,
                      }))
                    }
                    className={`text-left px-2.5 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'border-slate-950 dark:border-white bg-slate-950 text-white dark:bg-white dark:text-slate-950'
                        : 'border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/[0.04]'
                    }`}
                  >
                    {arch.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Smart Framing */}
          <div className="space-y-3 pt-3 border-t border-slate-200 dark:border-white/10">
            <h4 className="text-xs font-bold text-slate-900 dark:text-white">
              Enquadramento Inteligente
            </h4>
            <div className="space-y-2.5 text-xs">
              <label className="block space-y-1">
                <div className="flex justify-between text-slate-600 dark:text-slate-400">
                  <span>Zoom</span>
                  <span className="tabular-nums font-mono">{Math.round(proposal.crop.zoom * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={1.85}
                  step={0.02}
                  value={proposal.crop.zoom}
                  onChange={(e) =>
                    onUpdateProposal((prev) => ({
                      ...prev,
                      crop: { ...prev.crop, zoom: Number(e.target.value) },
                    }))
                  }
                  className="w-full accent-slate-900 dark:accent-white"
                />
              </label>

              <label className="block space-y-1">
                <div className="flex justify-between text-slate-600 dark:text-slate-400">
                  <span>Foco Horizontal</span>
                  <span className="tabular-nums font-mono">{Math.round(proposal.crop.focalX * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.15}
                  max={0.85}
                  step={0.01}
                  value={proposal.crop.focalX}
                  onChange={(e) =>
                    onUpdateProposal((prev) => ({
                      ...prev,
                      crop: { ...prev.crop, focalX: Number(e.target.value) },
                    }))
                  }
                  className="w-full accent-slate-900 dark:accent-white"
                />
              </label>

              <label className="block space-y-1">
                <div className="flex justify-between text-slate-600 dark:text-slate-400">
                  <span>Foco Vertical</span>
                  <span className="tabular-nums font-mono">{Math.round(proposal.crop.focalY * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.15}
                  max={0.85}
                  step={0.01}
                  value={proposal.crop.focalY}
                  onChange={(e) =>
                    onUpdateProposal((prev) => ({
                      ...prev,
                      crop: { ...prev.crop, focalY: Number(e.target.value) },
                    }))
                  }
                  className="w-full accent-slate-900 dark:accent-white"
                />
              </label>
            </div>
          </div>

          {/* Pixel Color Grading */}
          <div className="space-y-3 pt-3 border-t border-slate-200 dark:border-white/10">
            <h4 className="text-xs font-bold text-slate-900 dark:text-white">
              Tratamento Fotográfico (Cor &amp; Luz)
            </h4>
            <div className="space-y-2.5 text-xs">
              {(
                [
                  { key: 'exposure', label: 'Exposição', min: -0.35, max: 0.35 },
                  { key: 'contrast', label: 'Contraste', min: -0.25, max: 0.55 },
                  { key: 'clarity', label: 'Nitidez Tonal', min: 0, max: 0.55 },
                  { key: 'warmth', label: 'Temperatura (Frio / Quente)', min: -0.45, max: 0.45 },
                  { key: 'saturation', label: 'Saturação', min: -0.45, max: 0.55 },
                  { key: 'skyTintStrength', label: 'Atmosfera de Céu', min: 0, max: 0.7 },
                ] as const
              ).map((slider) => (
                <label key={slider.key} className="block space-y-1">
                  <div className="flex justify-between text-slate-600 dark:text-slate-400">
                    <span>{slider.label}</span>
                    <span className="tabular-nums font-mono">
                      {Math.round(proposal.grade[slider.key] * 100)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={slider.min}
                    max={slider.max}
                    step={0.02}
                    value={proposal.grade[slider.key]}
                    onChange={(e) =>
                      onUpdateProposal((prev) => ({
                        ...prev,
                        grade: { ...prev.grade, [slider.key]: Number(e.target.value) },
                      }))
                    }
                    className="w-full accent-slate-900 dark:accent-white"
                  />
                </label>
              ))}
            </div>
          </div>

          {/* Editable Editorial Copy */}
          <div className="space-y-2.5 pt-3 border-t border-slate-200 dark:border-white/10">
            <h4 className="text-xs font-bold text-slate-900 dark:text-white">Textos da Arte</h4>
            <input
              type="text"
              value={proposal.kicker}
              maxLength={46}
              onChange={(e) => onUpdateProposal((p) => ({ ...p, kicker: e.target.value }))}
              placeholder="Linha superior (kicker)"
              className="w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#0f141e] px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
            />
            <input
              type="text"
              value={proposal.headline}
              maxLength={48}
              onChange={(e) => onUpdateProposal((p) => ({ ...p, headline: e.target.value }))}
              placeholder="Título principal"
              className="w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#0f141e] px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
            />
            <input
              type="text"
              value={proposal.subheadline}
              maxLength={72}
              onChange={(e) => onUpdateProposal((p) => ({ ...p, subheadline: e.target.value }))}
              placeholder="Especificações / subtítulo"
              className="w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#0f141e] px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={proposal.priceLabel}
                maxLength={34}
                onChange={(e) => onUpdateProposal((p) => ({ ...p, priceLabel: e.target.value }))}
                placeholder="Preço"
                className="w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#0f141e] px-2.5 py-1.5 text-xs text-slate-900 dark:text-white tabular-nums"
              />
              <input
                type="text"
                value={proposal.ctaLine}
                maxLength={48}
                onChange={(e) => onUpdateProposal((p) => ({ ...p, ctaLine: e.target.value }))}
                placeholder="WhatsApp / Loja"
                className="w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#0f141e] px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
              />
            </div>

            <div className="flex flex-wrap gap-3 pt-1 text-xs text-slate-700 dark:text-slate-300">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={proposal.showPrice}
                  onChange={(e) => onUpdateProposal((p) => ({ ...p, showPrice: e.target.checked }))}
                />
                <span>Preço</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={proposal.showSpecs}
                  onChange={(e) => onUpdateProposal((p) => ({ ...p, showSpecs: e.target.checked }))}
                />
                <span>Especificações</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={proposal.showContact}
                  onChange={(e) => onUpdateProposal((p) => ({ ...p, showContact: e.target.checked }))}
                />
                <span>Contato</span>
              </label>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'prompt' && (
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          <div className="space-y-1.5">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Prompt sob medida para recriação de cenário
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Sem chave paga de geração de imagem, o painel faz o diagnóstico real, tratamento
              fotográfico e direção editorial local. Se quiser trocar o fundo inteiro no ChatGPT ou
              no app do Gemini, copie o prompt abaixo já calibrado para esta foto:
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] p-3.5 text-xs text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-wrap">
            {proposal.externalAiPrompt}
          </div>

          <button
            type="button"
            onClick={handleCopyPrompt}
            className="w-full py-2.5 px-4 rounded-lg bg-slate-950 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-200 text-white dark:text-slate-950 text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            {copiedPrompt ? (
              <>
                <Check className="w-4 h-4" />
                <span>Prompt copiado</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4" />
                <span>Copiar prompt para ChatGPT / Gemini</span>
              </>
            )}
          </button>
        </div>
      )}
    </aside>
  );
};
