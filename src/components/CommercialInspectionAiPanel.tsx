import React, { useState } from 'react';
import {
  Sparkles,
  Loader2,
  AlertTriangle,
  HelpCircle,
  Check,
  X,
  Edit3,
  ShieldAlert,
  Info,
} from 'lucide-react';
import type {
  InspectionAiReviewPacket,
  InspectionAiSuggestion,
} from '../utils/commercialInspection';

interface CommercialInspectionAiPanelProps {
  review: InspectionAiReviewPacket | null;
  isLoading: boolean;
  errorMessage: string | null;
  onRunAiAnalysis: () => void;
  onApplySuggestion: (suggestion: InspectionAiSuggestion, textToApply: string, mode: 'aceita' | 'editada') => void;
  onRejectSuggestion: (suggestionId: string) => void;
}

export const CommercialInspectionAiPanel: React.FC<CommercialInspectionAiPanelProps> = ({
  review,
  isLoading,
  errorMessage,
  onRunAiAnalysis,
  onApplySuggestion,
  onRejectSuggestion,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftText, setDraftText] = useState('');

  const startEdit = (s: InspectionAiSuggestion) => {
    setEditingId(s.id);
    setDraftText(s.editedText || s.suggestedText);
  };

  return (
    <div className="bg-slate-50 dark:bg-[#071024] border border-slate-200 dark:border-blue-500/25 rounded-2xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#1877f2] dark:text-sky-400" />
            <h3 className="text-sm font-black text-slate-900 dark:text-white">
              Assistente IA de Documentação Comercial
            </h3>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Revisa ortografia, organiza observações em linguagem técnica comercial, aponta campos ausentes e contradições. Nenhuma alteração é aplicada sem sua aprovação explícita.
          </p>
        </div>

        <button
          type="button"
          data-testid="inspection-run-ai-btn"
          disabled={isLoading}
          onClick={onRunAiAnalysis}
          className="px-4 py-2.5 rounded-xl bg-[#1877f2] hover:bg-[#1465d1] disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
        >
          {isLoading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Analisando laudo...
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4" />
              {review ? 'Reanalisar com IA' : 'Solicitar Auxílio da IA'}
            </>
          )}
        </button>
      </div>

      {/* Mandatory AI safety notice */}
      <div className="flex items-start gap-2.5 p-3 rounded-xl bg-blue-50/70 dark:bg-blue-950/35 border border-blue-200/80 dark:border-blue-500/25 text-[11px] text-slate-700 dark:text-slate-300">
        <Info className="w-4 h-4 text-[#1877f2] dark:text-sky-400 shrink-0 mt-0.5" />
        <span>
          A IA trabalha exclusivamente sobre o que foi preenchido: não inventa histórico de manutenção, não aprova itens marcados como &ldquo;Não verificado&rdquo; e não afirma regularidade documental sem consulta registrada.
        </span>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="flex items-start gap-2.5 p-3.5 rounded-xl bg-red-50 dark:bg-red-950/35 border border-red-200 dark:border-red-500/35 text-xs text-red-800 dark:text-red-200"
        >
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMessage}</span>
        </div>
      )}

      {review && (
        <div className="space-y-4 pt-1">
          {/* Contradictions */}
          {review.contradictions.length > 0 && (
            <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-500/35 space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-amber-900 dark:text-amber-300">
                <AlertTriangle className="w-4 h-4" />
                Contradições detectadas ({review.contradictions.length})
              </div>
              <ul className="list-disc pl-5 space-y-1 text-xs text-amber-900 dark:text-amber-200">
                {review.contradictions.map((c, idx) => (
                  <li key={idx}>{c}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Missing fields & follow-up questions */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {review.missingFields.length > 0 && (
              <div className="p-3.5 rounded-xl bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/20 space-y-1.5">
                <p className="text-xs font-extrabold text-slate-800 dark:text-white">
                  Informações ainda ausentes ({review.missingFields.length})
                </p>
                <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                  {review.missingFields.slice(0, 8).map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              </div>
            )}

            {review.followUpQuestions.length > 0 && (
              <div className="p-3.5 rounded-xl bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/20 space-y-1.5">
                <p className="text-xs font-extrabold text-slate-800 dark:text-white flex items-center gap-1.5">
                  <HelpCircle className="w-3.5 h-3.5 text-[#1877f2]" />
                  Perguntas complementares sugeridas
                </p>
                <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                  {review.followUpQuestions.map((q, idx) => (
                    <li key={idx}>{q}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Summary preview */}
          {review.summaryText && (
            <div className="p-3.5 rounded-xl bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/20 space-y-1.5">
              <p className="text-xs font-extrabold text-slate-900 dark:text-white">
                Resumo consolidado pela IA ({review.model})
              </p>
              <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                {review.summaryText}
              </p>
            </div>
          )}

          {/* Individual suggestions awaiting explicit approval */}
          <div className="space-y-2.5">
            <p className="text-xs font-extrabold text-slate-900 dark:text-white">
              Sugestões de redação aguardando sua revisão ({review.suggestions.length})
            </p>
            {review.suggestions.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Preencha algumas observações nas etapas anteriores para receber sugestões de reescrita técnica.
              </p>
            ) : (
              review.suggestions.map((s) => {
                const isEditing = editingId === s.id;
                const statusTone =
                  s.decision === 'aceita' || s.decision === 'editada'
                    ? 'border-emerald-300 dark:border-emerald-500/40 bg-emerald-50/40 dark:bg-emerald-950/20'
                    : s.decision === 'rejeitada'
                      ? 'border-slate-200 dark:border-slate-700 opacity-60 bg-slate-100/60 dark:bg-slate-900/40'
                      : 'border-slate-200 dark:border-blue-500/25 bg-white dark:bg-[#0b162f]';

                return (
                  <div key={s.id} className={`rounded-xl border p-3.5 space-y-2.5 ${statusTone}`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                        {s.label}
                      </span>
                      <span className="text-[10px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                        Status: {s.decision}
                      </span>
                    </div>

                    {s.originalText && (
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-[#060d1f] rounded-lg p-2">
                        <span className="font-bold">Original digitado:</span> {s.originalText}
                      </div>
                    )}

                    {isEditing ? (
                      <div className="space-y-2">
                        <textarea
                          rows={3}
                          value={draftText}
                          onChange={(e) => setDraftText(e.target.value)}
                          className="w-full p-2.5 rounded-lg border border-blue-400 bg-white dark:bg-[#060d1f] text-xs text-slate-900 dark:text-white"
                        />
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              onApplySuggestion(s, draftText.trim() || s.suggestedText, 'editada');
                              setEditingId(null);
                            }}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" /> Salvar edição e aplicar
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="px-3 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
                          >
                            Cancelar
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <p className="text-xs text-slate-800 dark:text-slate-100 leading-relaxed">
                          {s.editedText || s.suggestedText}
                        </p>
                        {s.rationale && (
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            Motivo: {s.rationale}
                          </p>
                        )}
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <button
                            type="button"
                            data-testid={`ai-accept-${s.id}`}
                            onClick={() => onApplySuggestion(s, s.suggestedText, 'aceita')}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" /> Aceitar e aplicar
                          </button>
                          <button
                            type="button"
                            onClick={() => startEdit(s)}
                            className="px-3 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 dark:bg-blue-500/20 dark:hover:bg-blue-500/30 text-blue-700 dark:text-sky-300 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" /> Editar antes de aplicar
                          </button>
                          <button
                            type="button"
                            onClick={() => onRejectSuggestion(s.id)}
                            className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-red-50 dark:bg-slate-800 dark:hover:bg-red-950/40 text-slate-600 hover:text-red-700 dark:text-slate-300 dark:hover:text-red-300 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" /> Rejeitar
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
