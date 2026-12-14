import React, { useState } from 'react';
import { Flag, X, CheckCircle2, AlertTriangle } from 'lucide-react';
import type { ListingReportReason } from '../types';
import { submitListingReportApi } from '../services/adminPersistenceService';

const REPORT_REASONS: ReadonlyArray<{ id: ListingReportReason; label: string }> = [
  { id: 'anuncio_duplicado', label: 'Anúncio duplicado' },
  { id: 'suspeita_golpe', label: 'Suspeita de golpe / preço irreal' },
  { id: 'veiculo_vendido', label: 'Veículo já vendido' },
  { id: 'fotos_falsas', label: 'Fotos falsas ou de terceiros' },
  { id: 'informacoes_incorretas', label: 'Informações incorretas' },
  { id: 'contato_invalido', label: 'Contato inválido' },
];

interface ReportListingModalProps {
  listingId: string;
  listingTitle: string;
  onClose: () => void;
  onSuccess?: (message: string) => void;
}

export const ReportListingModal: React.FC<ReportListingModalProps> = ({
  listingId,
  listingTitle,
  onClose,
  onSuccess,
}) => {
  const [motivo, setMotivo] = useState<ListingReportReason>('suspeita_golpe');
  const [observacao, setObservacao] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submittedMsg, setSubmittedMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setErrorMsg(null);
    setSubmitting(true);

    const res = await submitListingReportApi(listingId, {
      motivo,
      observacao: observacao.trim() || undefined,
    });
    setSubmitting(false);

    if (!res.ok) {
      setErrorMsg(res.error || 'Não foi possível registrar a denúncia.');
      return;
    }

    const msg =
      res.message || 'Denúncia registrada com sucesso. Nossa equipe analisará este anúncio.';
    setSubmittedMsg(msg);
    onSuccess?.(msg);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-listing-modal-title"
      data-testid="report-listing-modal"
    >
      <div className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/30 rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-6 py-4 border-b border-slate-200 dark:border-blue-500/20">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-red-50 dark:bg-red-500/15 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0">
              <Flag className="w-4 h-4" />
            </div>
            <div>
              <h2
                id="report-listing-modal-title"
                className="text-base font-black text-slate-900 dark:text-white"
              >
                Denunciar anúncio
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[300px]">
                {listingTitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6">
          {submittedMsg ? (
            <div className="space-y-4 text-center py-4">
              <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto" />
              <p className="text-sm font-bold text-slate-900 dark:text-white">{submittedMsg}</p>
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 rounded-xl bg-[#1877f2] hover:bg-[#1465d1] text-white text-xs font-extrabold cursor-pointer"
              >
                Fechar
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200 block">
                  Qual o motivo da denúncia? *
                </span>
                <div className="grid grid-cols-1 gap-2">
                  {REPORT_REASONS.map((item) => (
                    <label
                      key={item.id}
                      className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border text-xs font-bold cursor-pointer transition ${
                        motivo === item.id
                          ? 'bg-red-50 dark:bg-red-500/15 border-red-400 text-red-800 dark:text-red-200'
                          : 'bg-slate-50 dark:bg-[#060f24] border-slate-200 dark:border-blue-500/25 text-slate-700 dark:text-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <input
                        type="radio"
                        name="report-reason"
                        value={item.id}
                        checked={motivo === item.id}
                        onChange={() => setMotivo(item.id)}
                        className="accent-red-600"
                      />
                      <span>{item.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="report-observacao"
                  className="text-xs font-bold text-slate-700 dark:text-slate-200"
                >
                  Observação adicional (opcional)
                </label>
                <textarea
                  id="report-observacao"
                  rows={3}
                  maxLength={500}
                  value={observacao}
                  onChange={(e) => setObservacao(e.target.value)}
                  placeholder="Descreva brevemente o problema encontrado..."
                  className="w-full rounded-xl bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 px-3.5 py-2.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-red-400"
                />
              </div>

              {errorMsg && (
                <div
                  role="alert"
                  className="rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-500/40 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-200 flex items-start gap-2"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  data-testid="submit-listing-report-btn"
                  className="px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-xs font-extrabold cursor-pointer"
                >
                  {submitting ? 'Enviando...' : 'Enviar denúncia'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
