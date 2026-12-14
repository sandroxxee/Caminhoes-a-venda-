import React, { useState } from 'react';
import { X, AlertTriangle, XCircle } from 'lucide-react';

const QUICK_REJECTION_REASONS: readonly string[] = [
  'Fotos desfocadas, escuras ou com telefone/link sobreposto na imagem.',
  'Informações técnicas incompletas (informe ano, KM, motor, câmbio ou tração).',
  'Preço inconsistente ou divergente da descrição do veículo.',
  'Categoria ou modelo incorreto para o veículo anunciado.',
  'Descrição contém links externos ou dados de terceiros não permitidos.',
];

interface RejectListingModalProps {
  truckTitle: string;
  onConfirm: (reason: string) => void;
  onClose: () => void;
}

export const RejectListingModal: React.FC<RejectListingModalProps> = ({
  truckTitle,
  onConfirm,
  onClose,
}) => {
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');

  const trimmed = reason.trim();
  const isValid = trimmed.length >= 5;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValid) {
      setError('Descreva um motivo claro com pelo menos 5 caracteres para orientar o anunciante.');
      return;
    }
    onConfirm(trimmed);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reject-listing-modal-title"
    >
      <div className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/30 rounded-3xl max-w-lg w-full shadow-2xl overflow-hidden">
        <div className="p-5 border-b border-slate-200 dark:border-blue-900/50 flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-2xl bg-red-100 dark:bg-red-500/20 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h2
                id="reject-listing-modal-title"
                className="text-base font-black text-slate-900 dark:text-white"
              >
                Reprovar Anúncio
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 line-clamp-1">
                {truckTitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal de reprovação"
            className="p-1.5 rounded-xl text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="space-y-2">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Motivos rápidos (clique para preencher)
            </span>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_REJECTION_REASONS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    setReason(preset);
                    setError('');
                  }}
                  className={`text-left text-[11px] font-semibold px-2.5 py-1.5 rounded-xl border transition cursor-pointer ${
                    reason === preset
                      ? 'bg-red-50 dark:bg-red-500/20 border-red-400 text-red-800 dark:text-red-200'
                      : 'bg-slate-50 dark:bg-[#060f24] border-slate-200 dark:border-blue-500/25 text-slate-700 dark:text-slate-300 hover:border-red-300'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="reject-listing-reason-textarea"
              className="text-xs font-bold text-slate-800 dark:text-slate-200 block"
            >
              Orientação obrigatória para o anunciante *
            </label>
            <textarea
              id="reject-listing-reason-textarea"
              data-testid="reject-listing-reason-input"
              rows={3}
              maxLength={240}
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                if (error) setError('');
              }}
              placeholder="Explique exatamente o que precisa ser ajustado para que o anúncio seja aprovado..."
              className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-300 dark:border-blue-500/30 rounded-2xl p-3 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-red-500/40"
            />
            <div className="flex items-center justify-between text-[11px]">
              <span className={error ? 'text-red-600 dark:text-red-400 font-bold' : 'text-slate-500 dark:text-slate-400'}>
                {error || 'Este motivo ficará visível no painel do anunciante para correção e reenvio.'}
              </span>
              <span className="text-slate-400 tabular-nums shrink-0">{trimmed.length}/240</span>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              data-testid="confirm-reject-listing-btn"
              disabled={!isValid}
              className="px-5 py-2.5 rounded-xl text-xs font-extrabold bg-red-600 hover:bg-red-500 disabled:opacity-50 disabled:cursor-not-allowed text-white inline-flex items-center gap-1.5 shadow cursor-pointer"
            >
              <XCircle className="w-4 h-4" /> Confirmar Reprovação
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
