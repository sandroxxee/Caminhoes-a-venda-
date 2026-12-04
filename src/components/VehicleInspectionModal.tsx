import React, { useState } from 'react';
import {
  FileCheck2,
  X,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ShieldAlert,
  ClipboardCheck,
  SearchCheck,
} from 'lucide-react';
import type { TruckItem } from '../types';
import {
  PARTNER_INSPECTION_LABELS,
  PARTNER_LGPD_CONSENT_TEXT,
  type PartnerLeadInspectionKind,
  type PartnerLeadUrgency,
} from '../utils/partnerLeads';
import { submitPartnerLeadApi } from '../services/partnerLeadsService';

interface VehicleInspectionModalProps {
  truck: TruckItem;
  onClose: () => void;
  onNotify?: (msg: string, type?: 'success' | 'info' | 'warning' | 'error') => void;
}

const INSPECTION_CHECKLIST = [
  'Histórico de leilão, sinistro, indenização integral e remarcação de chassi',
  'Restrições judiciais (Renajud), gravame financeiro, roubo/furto e débitos',
  'Conferência física de chassi, motor, longarinas, cabine e plaquetas (na vistoria presencial)',
  'Checagem de procedência documental e consistência de quilometragem/manutenção',
];

export const VehicleInspectionModal: React.FC<VehicleInspectionModalProps> = ({
  truck,
  onClose,
  onNotify,
}) => {
  const [tipoServicoLaudo, setTipoServicoLaudo] = useState<PartnerLeadInspectionKind>('ambos');
  const [urgencia, setUrgencia] = useState<PartnerLeadUrgency>('esta_semana');
  const [buyerName, setBuyerName] = useState('');
  const [buyerPhone, setBuyerPhone] = useState('');
  const [buyerCityUf, setBuyerCityUf] = useState(
    [truck.cidade, truck.estado].filter(Boolean).join(' / ')
  );
  const [buyerNotes, setBuyerNotes] = useState('');
  const [lgpdConsent, setLgpdConsent] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submittedProtocol, setSubmittedProtocol] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setErrorMsg(null);

    if (!lgpdConsent) {
      setErrorMsg('Confirme o consentimento LGPD para solicitar a consulta ou vistoria cautelar.');
      return;
    }

    setIsSubmitting(true);
    const res = await submitPartnerLeadApi({
      serviceType: 'laudo_vistoria',
      truckId: truck.id,
      buyerName,
      buyerPhone,
      buyerCityUf,
      buyerNotes,
      lgpdConsent: true,
      details: {
        tipoServicoLaudo,
        urgencia,
      },
    });
    setIsSubmitting(false);

    if (!res.ok || !res.protocolo) {
      setErrorMsg(res.error || 'Não foi possível registrar sua solicitação de laudo.');
      return;
    }

    setSubmittedProtocol(res.protocolo);
    onNotify?.(`Pedido de laudo/procedência registrado (${res.protocolo}).`, 'success');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Solicitar Laudo Cautelar e Consulta de Procedência"
      data-testid="vehicle-inspection-modal"
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[92vh] overflow-y-auto bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/30 rounded-3xl p-5 sm:p-6 space-y-5 my-auto shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-200 dark:border-blue-900/60">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-2xl bg-indigo-600/15 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 flex items-center justify-center shrink-0">
              <FileCheck2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
                Laudo Cautelar &amp; Procedência
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Solicite consulta veicular ou vistoria cautelar independente antes de fechar negócio.
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Fechar solicitação de laudo"
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#060f24] dark:hover:bg-white/10 border border-slate-200 dark:border-blue-500/25 text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Honest Verification Status Notice */}
        <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300/80 dark:border-amber-500/35 p-3.5 flex items-start gap-2.5">
          <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
            <strong>Status atual deste anúncio:</strong> sem laudo externo anexado automaticamente.
            O portal Caminhões à Venda não emite laudo próprio — sua solicitação é registrada para
            atendimento por vistoriadoras e provedores de consulta credenciados (serviço pago à
            parte conforme disponibilidade na cidade do veículo).
          </div>
        </div>

        {/* Checklist */}
        <div className="rounded-2xl bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/20 p-4 space-y-2">
          <div className="text-xs font-extrabold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
            <ClipboardCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <span>O que normalmente entra na checagem de caminhões usados:</span>
          </div>
          <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
            {INSPECTION_CHECKLIST.map((item) => (
              <li key={item} className="flex items-start gap-2">
                <SearchCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        {submittedProtocol ? (
          <div
            data-testid="inspection-request-success"
            className="rounded-2xl border border-emerald-400/70 bg-emerald-50 dark:bg-emerald-950/35 p-5 space-y-3"
          >
            <div className="flex items-start gap-3">
              <CheckCircle2 className="w-6 h-6 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h3 className="text-sm font-black text-emerald-900 dark:text-emerald-200">
                  Pedido de Laudo / Consulta registrado!
                </h3>
                <p className="text-xs text-emerald-800 dark:text-emerald-300 leading-relaxed">
                  Protocolo <strong className="font-mono">{submittedProtocol}</strong> gravado com
                  seu consentimento LGPD para o anúncio <strong>{truck.titulo}</strong>. O
                  anunciante ou parceiro de vistoria entrará em contato para informar valores e
                  agendamento.
                </p>
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold cursor-pointer"
              >
                Fechar
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                  Serviço desejado
                </label>
                <select
                  value={tipoServicoLaudo}
                  onChange={(e) =>
                    setTipoServicoLaudo(e.target.value as PartnerLeadInspectionKind)
                  }
                  className="w-full rounded-xl bg-slate-50 dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/30 px-3 py-2 text-xs text-slate-900 dark:text-white"
                >
                  {(Object.keys(PARTNER_INSPECTION_LABELS) as PartnerLeadInspectionKind[]).map(
                    (kind) => (
                      <option key={kind} value={kind}>
                        {PARTNER_INSPECTION_LABELS[kind]}
                      </option>
                    )
                  )}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                  Prazo / Urgência
                </label>
                <select
                  value={urgencia}
                  onChange={(e) => setUrgencia(e.target.value as PartnerLeadUrgency)}
                  className="w-full rounded-xl bg-slate-50 dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/30 px-3 py-2 text-xs text-slate-900 dark:text-white"
                >
                  <option value="imediata">Imediata (estou negociando agora)</option>
                  <option value="esta_semana">Esta semana</option>
                  <option value="pesquisando">Ainda estou pesquisando</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                  Seu nome *
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={100}
                  data-testid="inspection-buyer-name"
                  value={buyerName}
                  onChange={(e) => setBuyerName(e.target.value)}
                  placeholder="Nome completo"
                  className="w-full rounded-xl bg-slate-50 dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/30 px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                  WhatsApp com DDD *
                </label>
                <input
                  type="tel"
                  required
                  maxLength={20}
                  data-testid="inspection-buyer-phone"
                  value={buyerPhone}
                  onChange={(e) => setBuyerPhone(e.target.value)}
                  placeholder="(41) 99999-8888"
                  className="w-full rounded-xl bg-slate-50 dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/30 px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                  Sua cidade / UF
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={buyerCityUf}
                  onChange={(e) => setBuyerCityUf(e.target.value)}
                  placeholder="Cidade / UF"
                  className="w-full rounded-xl bg-slate-50 dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/30 px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                Observações para a vistoria (opcional)
              </label>
              <textarea
                rows={2}
                maxLength={500}
                value={buyerNotes}
                onChange={(e) => setBuyerNotes(e.target.value)}
                placeholder="Ex.: Gostaria de conferir histórico de sinistro e agendar vistoria presencial antes de viajar."
                className="w-full rounded-xl bg-slate-50 dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/30 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
            </div>

            <label className="flex items-start gap-2.5 p-3 rounded-2xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-300/70 dark:border-amber-500/35 text-[11px] text-slate-700 dark:text-slate-200 leading-relaxed cursor-pointer">
              <input
                type="checkbox"
                data-testid="inspection-lgpd-checkbox"
                checked={lgpdConsent}
                onChange={(e) => setLgpdConsent(e.target.checked)}
                className="mt-0.5 rounded w-4 h-4 text-indigo-600 shrink-0"
              />
              <span>{PARTNER_LGPD_CONSENT_TEXT}</span>
            </label>

            {errorMsg && (
              <div
                role="alert"
                className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-300 dark:border-red-500/40 px-3 py-2 text-xs font-semibold text-red-700 dark:text-red-200 flex items-center gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                data-testid="inspection-submit-btn"
                className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Registrando...</span>
                  </>
                ) : (
                  <span>Solicitar Laudo / Consulta</span>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
