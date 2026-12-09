import React, { useEffect, useState } from 'react';
import { ShieldAlert, Info, X, CheckCircle2, AlertTriangle } from 'lucide-react';
import {
  MANDATORY_INSPECTION_DISCLAIMER,
  SHORT_LEGAL_DISCLAIMER,
} from '../utils/commercialInspection';

interface VisualDossierLegalFooterProps {
  className?: string;
}

/**
 * Persistent legal disclaimer footer + interactive informational modal
 * clarifying that the Visual Dossier is strictly a photo-based promotional
 * record and NOT an official vehicle inspection or cautelar report.
 */
export const VisualDossierLegalFooter: React.FC<VisualDossierLegalFooterProps> = ({
  className = '',
}) => {
  const [modalOpen, setModalOpen] = useState(false);

  useEffect(() => {
    if (!modalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalOpen]);

  return (
    <>
      <div
        role="note"
        aria-label="Aviso legal do documento"
        data-testid="visual-dossier-legal-footer"
        className={`px-4 py-2 bg-amber-50 border-t border-amber-200 flex items-center justify-between gap-2.5 shrink-0 ${className}`}
      >
        <div className="flex items-start sm:items-center gap-2 min-w-0">
          <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5 sm:mt-0" />
          <p className="text-[11px] leading-snug text-amber-950 font-medium">
            <strong className="font-bold">Aviso legal:</strong> {SHORT_LEGAL_DISCLAIMER}
          </p>
        </div>

        <button
          type="button"
          data-testid="visual-dossier-legal-info-btn"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 border border-amber-300 text-amber-950 text-[11px] font-bold whitespace-nowrap transition-colors shrink-0"
        >
          <Info className="w-3.5 h-3.5" />
          <span>Saiba mais</span>
        </button>
      </div>

      {modalOpen && (
        <div
          className="fixed inset-0 z-[70] bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="visual-dossier-legal-modal-title"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="bg-white w-full max-w-lg rounded-2xl shadow-2xl border border-slate-200 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#040f26] text-white px-4 py-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0" />
                <h3
                  id="visual-dossier-legal-modal-title"
                  className="text-sm font-bold tracking-tight"
                >
                  Aviso Legal — Natureza do Dossiê Visual
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Fechar aviso legal"
                className="p-1 rounded-lg text-slate-300 hover:text-white hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3 text-xs text-slate-700 leading-relaxed">
              <div className="rounded-xl bg-amber-50 border border-amber-300 p-3 text-amber-950 font-semibold">
                {SHORT_LEGAL_DISCLAIMER}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 p-3 space-y-1">
                  <div className="flex items-center gap-1.5 font-bold text-emerald-900">
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span>Para que serve</span>
                  </div>
                  <p className="text-[11px] text-emerald-950/90">
                    Organizar as fotos reais do anúncio e anotações comerciais visuais para
                    facilitar a apresentação do caminhão ou implemento ao comprador.
                  </p>
                </div>

                <div className="rounded-xl bg-red-50/70 border border-red-200 p-3 space-y-1">
                  <div className="flex items-center gap-1.5 font-bold text-red-900">
                    <AlertTriangle className="w-4 h-4 text-red-700 shrink-0" />
                    <span>O que NÃO substitui</span>
                  </div>
                  <p className="text-[11px] text-red-950/90">
                    Não substitui vistoria veicular oficial, laudo de inspeção cautelar, perícia
                    mecânica nem consulta de RENAVAM, chassi, gravames, débitos ou sinistros.
                  </p>
                </div>
              </div>

              <p className="text-[11px] text-slate-600 border-t border-slate-200 pt-2.5">
                {MANDATORY_INSPECTION_DISCLAIMER}
              </p>
            </div>

            <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex justify-end">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-1.5 rounded-lg bg-[#0c204a] hover:bg-[#14306d] text-white text-xs font-bold transition-colors"
              >
                Entendi
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
