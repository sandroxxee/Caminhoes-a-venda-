import React, { useState } from 'react';
import {
  Shield,
  X,
  CheckCircle2,
  Copy,
  Check,
  AlertCircle,
  Loader2,
  Radar,
  Truck as TruckIcon,
} from 'lucide-react';
import type { TruckItem } from '../types';
import {
  PARTNER_COVERAGE_LABELS,
  PARTNER_LGPD_CONSENT_TEXT,
  PARTNER_OPERATION_LABELS,
  type PartnerLeadOperationType,
} from '../utils/partnerLeads';
import { submitPartnerLeadApi } from '../services/partnerLeadsService';

interface InsuranceQuoteModalProps {
  truck: TruckItem;
  onClose: () => void;
  onNotify?: (msg: string, type?: 'success' | 'info' | 'warning' | 'error') => void;
}

const COVERAGE_KEYS = ['casco', 'carga_rctrc', 'protecao_veicular', 'rastreador'] as const;

export const InsuranceQuoteModal: React.FC<InsuranceQuoteModalProps> = ({
  truck,
  onClose,
  onNotify,
}) => {
  const [buyerName, setBuyerName] = useState('');
  const [buyerPhone, setBuyerPhone] = useState('');
  const [buyerCityUf, setBuyerCityUf] = useState(
    [truck.cidade, truck.estado].filter(Boolean).join(' / ')
  );
  const [cepPernoite, setCepPernoite] = useState('');
  const [tipoOperacao, setTipoOperacao] = useState<PartnerLeadOperationType>('rodoviario_longo');
  const [coberturas, setCoberturas] = useState<string[]>(['casco', 'rastreador']);
  const [buyerNotes, setBuyerNotes] = useState('');
  const [lgpdConsent, setLgpdConsent] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submittedProtocol, setSubmittedProtocol] = useState<string | null>(null);
  const [copiedSummary, setCopiedSummary] = useState(false);

  const toggleCoverage = (key: string) => {
    setCoberturas((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]
    );
  };

  const formattedPrice = new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0,
  }).format(truck.preco || 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setErrorMsg(null);

    if (coberturas.length === 0) {
      setErrorMsg('Selecione ao menos uma cobertura ou serviço de rastreamento.');
      return;
    }
    if (!lgpdConsent) {
      setErrorMsg('Marque o consentimento LGPD para enviar sua solicitação de cotação.');
      return;
    }

    setIsSubmitting(true);
    const res = await submitPartnerLeadApi({
      serviceType: 'seguro_rastreamento',
      truckId: truck.id,
      buyerName,
      buyerPhone,
      buyerCityUf,
      buyerNotes,
      lgpdConsent: true,
      details: {
        cepPernoite,
        tipoOperacao,
        coberturas,
      },
    });
    setIsSubmitting(false);

    if (!res.ok || !res.protocolo) {
      setErrorMsg(res.error || 'Não foi possível registrar sua solicitação.');
      return;
    }

    setSubmittedProtocol(res.protocolo);
    onNotify?.(`Cotação registrada (protocolo ${res.protocolo}).`, 'success');
  };

  const handleCopySummary = async () => {
    const covLabels = coberturas.map((k) => PARTNER_COVERAGE_LABELS[k] || k).join(', ');
    const summary = [
      `Solicitação de Cotação — Seguro & Rastreamento (${submittedProtocol || 'Prévia'})`,
      `Veículo: ${truck.titulo} (${truck.ano_modelo || truck.ano_fabricacao}) — ${formattedPrice}`,
      `Local do anúncio: ${truck.cidade}/${truck.estado}`,
      `Interessado: ${buyerName} (${buyerPhone})`,
      `Operação: ${PARTNER_OPERATION_LABELS[tipoOperacao]}`,
      `Coberturas: ${covLabels}`,
      cepPernoite ? `CEP de pernoite: ${cepPernoite}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    try {
      await navigator.clipboard.writeText(summary);
      setCopiedSummary(true);
      onNotify?.('Resumo da cotação copiado.', 'info');
      setTimeout(() => setCopiedSummary(false), 2000);
    } catch {
      onNotify?.('Não foi possível copiar o resumo.', 'warning');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Cotar Seguro, Proteção Veicular e Rastreador"
      data-testid="insurance-quote-modal"
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[92vh] overflow-y-auto bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/30 rounded-3xl p-5 sm:p-6 space-y-5 my-auto shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-200 dark:border-blue-900/60">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-600/15 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
              <Shield className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
                Cotar Seguro, Proteção &amp; Rastreador
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Solicite cotação contextual com corretoras e empresas de rastreamento parceiras.
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Fechar cotação de seguro"
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#060f24] dark:hover:bg-white/10 border border-slate-200 dark:border-blue-500/25 text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Vehicle Context Banner */}
        <div className="rounded-2xl bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/20 p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <TruckIcon className="w-4 h-4 text-[#1877f2] dark:text-[#38bdf8] shrink-0" />
            <div className="min-w-0">
              <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                {truck.titulo}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {truck.marca} • Ano {truck.ano_modelo || truck.ano_fabricacao} •{' '}
                {truck.tracao || 'Tração n/i'} • {truck.cidade}/{truck.estado}
              </div>
            </div>
          </div>
          <div className="text-sm font-black text-emerald-700 dark:text-emerald-300 tabular-nums">
            {formattedPrice}
          </div>
        </div>

        {submittedProtocol ? (
          <div
            data-testid="insurance-quote-success"
            className="rounded-2xl border border-emerald-400/70 bg-emerald-50 dark:bg-emerald-950/35 p-5 space-y-4"
          >
            <div className="flex items-start gap-3">
              <CheckCircle2 className="w-6 h-6 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h3 className="text-sm font-black text-emerald-900 dark:text-emerald-200">
                  Solicitação registrada com sucesso!
                </h3>
                <p className="text-xs text-emerald-800 dark:text-emerald-300 leading-relaxed">
                  Protocolo <strong className="font-mono">{submittedProtocol}</strong> salvo com
                  registro de consentimento LGPD. A fila do anunciante/parceiros credenciados já
                  recebeu os dados do veículo para preparar sua cotação.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => void handleCopySummary()}
                className="px-3.5 py-2 rounded-xl bg-white dark:bg-[#0b162f] border border-emerald-300 dark:border-emerald-500/40 text-emerald-800 dark:text-emerald-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {copiedSummary ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedSummary ? 'Resumo copiado' : 'Copiar resumo'}</span>
              </button>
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
            <div className="space-y-2">
              <label className="text-xs font-extrabold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                <Radar className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>O que você deseja cotar?</span>
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {COVERAGE_KEYS.map((key) => {
                  const checked = coberturas.includes(key);
                  return (
                    <label
                      key={key}
                      className={`flex items-center gap-2.5 p-2.5 rounded-xl border text-xs font-semibold cursor-pointer transition ${
                        checked
                          ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-400 dark:border-emerald-400/60 text-emerald-900 dark:text-emerald-100'
                          : 'bg-slate-50 dark:bg-[#060f24] border-slate-200 dark:border-blue-500/20 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleCoverage(key)}
                        className="rounded w-4 h-4 text-emerald-600"
                      />
                      <span>{PARTNER_COVERAGE_LABELS[key]}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                  Seu nome / Empresa *
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={100}
                  data-testid="insurance-buyer-name"
                  value={buyerName}
                  onChange={(e) => setBuyerName(e.target.value)}
                  placeholder="Ex.: Carlos Transportes"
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
                  data-testid="insurance-buyer-phone"
                  value={buyerPhone}
                  onChange={(e) => setBuyerPhone(e.target.value)}
                  placeholder="(11) 99999-8888"
                  className="w-full rounded-xl bg-slate-50 dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/30 px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                  CEP de pernoite (opcional)
                </label>
                <input
                  type="text"
                  maxLength={9}
                  value={cepPernoite}
                  onChange={(e) => setCepPernoite(e.target.value)}
                  placeholder="00000-000"
                  className="w-full rounded-xl bg-slate-50 dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/30 px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                  Cidade / UF
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={buyerCityUf}
                  onChange={(e) => setBuyerCityUf(e.target.value)}
                  placeholder="Curitiba / PR"
                  className="w-full rounded-xl bg-slate-50 dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/30 px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                  Perfil de operação
                </label>
                <select
                  value={tipoOperacao}
                  onChange={(e) => setTipoOperacao(e.target.value as PartnerLeadOperationType)}
                  className="w-full rounded-xl bg-slate-50 dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/30 px-3 py-2 text-xs text-slate-900 dark:text-white"
                >
                  {(Object.keys(PARTNER_OPERATION_LABELS) as PartnerLeadOperationType[]).map(
                    (op) => (
                      <option key={op} value={op}>
                        {PARTNER_OPERATION_LABELS[op]}
                      </option>
                    )
                  )}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                Tipo de carga ou observações (opcional)
              </label>
              <textarea
                rows={2}
                maxLength={500}
                value={buyerNotes}
                onChange={(e) => setBuyerNotes(e.target.value)}
                placeholder="Ex.: Transporte de grãos/carga seca, uso próprio ou frota com 3 veículos."
                className="w-full rounded-xl bg-slate-50 dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/30 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
            </div>

            <label className="flex items-start gap-2.5 p-3 rounded-2xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-300/70 dark:border-amber-500/35 text-[11px] text-slate-700 dark:text-slate-200 leading-relaxed cursor-pointer">
              <input
                type="checkbox"
                data-testid="insurance-lgpd-checkbox"
                checked={lgpdConsent}
                onChange={(e) => setLgpdConsent(e.target.checked)}
                className="mt-0.5 rounded w-4 h-4 text-emerald-600 shrink-0"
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

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Sem custo para solicitar cotação. Contratação feita diretamente com a corretora.
              </span>
              <div className="flex items-center gap-2">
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
                  data-testid="insurance-submit-btn"
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Enviando...</span>
                    </>
                  ) : (
                    <span>Solicitar Cotação</span>
                  )}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
