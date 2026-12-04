import React, { useEffect, useMemo, useState } from 'react';
import {
  Calculator,
  X,
  Copy,
  Check,
  ExternalLink,
  FileSignature,
  Percent,
  Calendar,
  Send,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import type { TruckItem } from '../types';
import { formatBRL, buildWhatsAppLink } from '../utils/massBroadcast';
import {
  AmortizationSystem,
  FINANCING_MODALITIES,
  FinancingModalityId,
  buildFinancingWhatsAppSummary,
  calculateTruckFinancing,
} from '../utils/truckFinancing';
import { PARTNER_LGPD_CONSENT_TEXT } from '../utils/partnerLeads';
import { submitPartnerLeadApi } from '../services/partnerLeadsService';

interface FinancingSimulatorModalProps {
  trucks: TruckItem[];
  initialTruckId?: string;
  sitePhone?: string;
  onClose: () => void;
  onOpenContract?: (truck: TruckItem) => void;
  onNotify?: (message: string, type?: 'success' | 'error' | 'info' | 'warning') => void;
}

export const FinancingSimulatorModal: React.FC<FinancingSimulatorModalProps> = ({
  trucks,
  initialTruckId,
  sitePhone = '(11) 4002-8922',
  onClose,
  onOpenContract,
  onNotify,
}) => {
  const defaultTruck =
    trucks.find((t) => t.id === initialTruckId) || trucks[0] || null;

  const [selectedTruckId, setSelectedTruckId] = useState<string>(defaultTruck?.id || '');
  const [vehiclePrice, setVehiclePrice] = useState<number>(defaultTruck?.preco || 320000);
  const [modality, setModality] = useState<FinancingModalityId>('cdc');
  const [system, setSystem] = useState<AmortizationSystem>('price');
  const [downPayment, setDownPayment] = useState<number>(
    Math.round((defaultTruck?.preco || 320000) * 0.2)
  );
  const [termMonths, setTermMonths] = useState<number>(FINANCING_MODALITIES.cdc.defaultTermMonths);
  const [monthlyRatePct, setMonthlyRatePct] = useState<number>(
    FINANCING_MODALITIES.cdc.defaultMonthlyRatePct
  );
  const [includeIofTac, setIncludeIofTac] = useState<boolean>(true);
  const [copied, setCopied] = useState(false);

  // LGPD Partner Financing Pre-Analysis Lead Capture State
  const [showLeadForm, setShowLeadForm] = useState(false);
  const [leadName, setLeadName] = useState('');
  const [leadPhone, setLeadPhone] = useState('');
  const [leadCityUf, setLeadCityUf] = useState(
    defaultTruck ? [defaultTruck.cidade, defaultTruck.estado].filter(Boolean).join(' / ') : ''
  );
  const [leadPersonType, setLeadPersonType] = useState<'pf' | 'pj'>('pj');
  const [leadHasAntt, setLeadHasAntt] = useState(true);
  const [leadNotes, setLeadNotes] = useState('');
  const [leadLgpdConsent, setLeadLgpdConsent] = useState(false);
  const [leadSubmitting, setLeadSubmitting] = useState(false);
  const [leadError, setLeadError] = useState<string | null>(null);
  const [leadProtocol, setLeadProtocol] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const activeTruck = useMemo(
    () => trucks.find((t) => t.id === selectedTruckId) || null,
    [trucks, selectedTruckId]
  );

  const handleSelectTruck = (nextId: string) => {
    setSelectedTruckId(nextId);
    const found = trucks.find((t) => t.id === nextId);
    if (found) {
      const pct = FINANCING_MODALITIES[modality].minDownPaymentPct / 100;
      setVehiclePrice(found.preco);
      setDownPayment(Math.round(found.preco * pct));
    }
  };

  const handleSelectModality = (nextMod: FinancingModalityId) => {
    const preset = FINANCING_MODALITIES[nextMod];
    setModality(nextMod);
    setMonthlyRatePct(preset.defaultMonthlyRatePct);
    setTermMonths(preset.defaultTermMonths);
    if (nextMod === 'consorcio') {
      setSystem('price');
    }
  };

  const result = useMemo(
    () =>
      calculateTruckFinancing({
        vehiclePrice,
        downPayment,
        termMonths,
        monthlyRatePct,
        modality,
        system,
        includeIofTac,
      }),
    [vehiclePrice, downPayment, termMonths, monthlyRatePct, modality, system, includeIofTac]
  );

  const whatsappSummary = useMemo(
    () => buildFinancingWhatsAppSummary(result, activeTruck, sitePhone),
    [result, activeTruck, sitePhone]
  );

  const whatsappHref = useMemo(
    () => buildWhatsAppLink('', whatsappSummary),
    [whatsappSummary]
  );

  const handleCopySummary = async () => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(whatsappSummary);
      }
      setCopied(true);
      onNotify?.('Simulação copiada — pronta para enviar no WhatsApp!', 'success');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      onNotify?.('Não foi possível copiar automaticamente.', 'warning');
    }
  };

  const activeModalityMeta = FINANCING_MODALITIES[modality];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Simulador de Financiamento de Caminhões"
      data-testid="financing-simulator-modal"
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[92vh] overflow-y-auto bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/30 rounded-3xl p-5 sm:p-6 space-y-5 my-auto shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-200 dark:border-blue-900/60">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-600/20 border border-blue-200 dark:border-blue-500/35 flex items-center justify-center shrink-0">
              <Calculator className="w-5 h-5 text-[#1877f2] dark:text-[#38bdf8]" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
                Simulador de Financiamento Pesado
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Estimativa ilustrativa para CDC Caminhões, BNDES FINAME e Consórcio (PRICE / SAC)
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Fechar simulador de financiamento"
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-100 dark:bg-[#060f24] hover:bg-slate-200 dark:hover:bg-white/10 border border-slate-200 dark:border-blue-500/25 text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Main 2-column Calculator Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* LEFT: Inputs (7 cols) */}
          <div className="lg:col-span-7 space-y-4">
            {/* Vehicle Selector */}
            {trucks.length > 0 && (
              <div className="space-y-1.5">
                <label htmlFor="fin-truck-select" className="text-xs font-bold text-slate-700 dark:text-slate-200 block">
                  Veículo Base (opcional)
                </label>
                <select
                  id="fin-truck-select"
                  value={selectedTruckId}
                  onChange={(e) => handleSelectTruck(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-slate-900 dark:text-white cursor-pointer"
                >
                  {trucks.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.titulo} ({t.ano_fabricacao}/{t.ano_modelo}) — {formatBRL(t.preco)}
                    </option>
                  ))}
                  <option value="">Outro valor personalizado</option>
                </select>
              </div>
            )}

            {/* Modality Selector */}
            <div className="space-y-1.5">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-200 block">Linha de Crédito</span>
              <div className="grid grid-cols-3 gap-1.5 bg-slate-100 dark:bg-[#060f24] p-1 rounded-xl border border-slate-200 dark:border-blue-500/25">
                {(Object.keys(FINANCING_MODALITIES) as FinancingModalityId[]).map((modId) => {
                  const item = FINANCING_MODALITIES[modId];
                  const selected = modality === modId;
                  return (
                    <button
                      key={modId}
                      type="button"
                      data-testid={`fin-modality-${modId}`}
                      aria-pressed={selected}
                      onClick={() => handleSelectModality(modId)}
                      className={`py-2 px-2.5 rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap truncate ${
                        selected
                          ? 'bg-[#1877f2] text-white shadow'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white dark:hover:bg-white/5'
                      }`}
                    >
                      {item.shortLabel}
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">{activeModalityMeta.description}</p>
            </div>

            {/* Price & Down Payment */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="fin-price" className="text-xs font-bold text-slate-700 dark:text-slate-200 block">
                  Valor do Veículo (R$)
                </label>
                <input
                  id="fin-price"
                  data-testid="fin-price-input"
                  type="number"
                  min={10000}
                  step={1000}
                  value={vehiclePrice}
                  onChange={(e) => setVehiclePrice(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3.5 py-2.5 text-sm font-bold text-slate-900 dark:text-white tabular-nums focus:outline-none focus:border-[#1877f2] dark:focus:border-[#38bdf8]"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="fin-down" className="font-bold text-slate-700 dark:text-slate-200">
                    Entrada (R$)
                  </label>
                  <span className="text-[11px] text-[#1877f2] dark:text-[#38bdf8] font-bold tabular-nums">
                    {result.downPaymentPct.toFixed(0)}%
                  </span>
                </div>
                <input
                  id="fin-down"
                  data-testid="fin-down-input"
                  type="number"
                  min={0}
                  max={vehiclePrice}
                  step={1000}
                  value={downPayment}
                  onChange={(e) => setDownPayment(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3.5 py-2.5 text-sm font-bold text-slate-900 dark:text-white tabular-nums focus:outline-none focus:border-[#1877f2] dark:focus:border-[#38bdf8]"
                />
                <div className="flex items-center gap-1.5">
                  {[10, 20, 30, 50].map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => setDownPayment(Math.round((vehiclePrice * pct) / 100))}
                      className="flex-1 py-1 rounded-lg bg-slate-100 dark:bg-[#060f24] hover:bg-blue-50 dark:hover:bg-blue-600/25 border border-slate-200 dark:border-blue-500/25 text-[11px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer tabular-nums"
                    >
                      {pct}%
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Term Months + Rate + System */}
            <div className="space-y-2">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-[#1877f2] dark:text-[#38bdf8]" />
                Prazo em Meses
              </span>
              <div className="flex flex-wrap gap-1.5">
                {activeModalityMeta.allowedTerms.map((months) => (
                  <button
                    key={months}
                    type="button"
                    data-testid={`fin-term-${months}`}
                    aria-pressed={termMonths === months}
                    onClick={() => setTermMonths(months)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-extrabold border transition cursor-pointer tabular-nums ${
                      termMonths === months
                        ? 'bg-emerald-50 dark:bg-emerald-600/25 border-emerald-500 dark:border-emerald-400 text-emerald-700 dark:text-emerald-200'
                        : 'bg-slate-50 dark:bg-[#060f24] border-slate-200 dark:border-blue-500/25 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {months}x
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
              <div className="space-y-1.5">
                <label
                  htmlFor="fin-rate"
                  className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1"
                >
                  <Percent className="w-3.5 h-3.5 text-amber-600 dark:text-[#facc15]" />
                  <span>
                    {modality === 'consorcio' ? 'Taxa Adm. Equivalente (% a.m.)' : 'Taxa de Juros (% a.m.)'}
                  </span>
                </label>
                <input
                  id="fin-rate"
                  type="number"
                  min={0}
                  max={10}
                  step={0.05}
                  value={monthlyRatePct}
                  onChange={(e) => setMonthlyRatePct(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3.5 py-2 text-xs font-bold text-slate-900 dark:text-white tabular-nums"
                />
              </div>

              {modality !== 'consorcio' && (
                <div className="space-y-1.5">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-200 block">Sistema de Amortização</span>
                  <div className="grid grid-cols-2 gap-1 bg-slate-100 dark:bg-[#060f24] p-1 rounded-xl border border-slate-200 dark:border-blue-500/25">
                    <button
                      type="button"
                      data-testid="fin-system-price"
                      aria-pressed={system === 'price'}
                      onClick={() => setSystem('price')}
                      className={`py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                        system === 'price'
                          ? 'bg-[#1877f2] text-white shadow'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      PRICE (Fixas)
                    </button>
                    <button
                      type="button"
                      data-testid="fin-system-sac"
                      aria-pressed={system === 'sac'}
                      onClick={() => setSystem('sac')}
                      className={`py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                        system === 'sac'
                          ? 'bg-[#1877f2] text-white shadow'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      SAC (Decresc.)
                    </button>
                  </div>
                </div>
              )}
            </div>

            {modality !== 'consorcio' && (
              <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeIofTac}
                  onChange={(e) => setIncludeIofTac(e.target.checked)}
                  className="w-4 h-4 accent-[#22c55e] cursor-pointer"
                />
                <span>Incluir estimativa de IOF e TAC bancária no valor financiado</span>
              </label>
            )}
          </div>

          {/* RIGHT: Live Summary & Schedule (5 cols) */}
          <div className="lg:col-span-5 bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 rounded-2xl p-5 space-y-4">
            <div className="space-y-1 pb-3 border-b border-slate-200 dark:border-blue-900/60">
              <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                {system === 'sac' && modality !== 'consorcio'
                  ? `1ª PARCELA ESTIMADA (${result.termMonths}X · SAC)`
                  : `PARCELA MENSAL ESTIMADA (${result.termMonths}X)`}
              </div>
              <div
                data-testid="fin-installment-result"
                className="text-3xl font-black text-emerald-700 dark:text-[#4ade80] tabular-nums"
              >
                {formatBRL(result.firstInstallment)}
              </div>
              {system === 'sac' && modality !== 'consorcio' && (
                <div className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                  Última parcela: <strong className="text-slate-900 dark:text-white">{formatBRL(result.lastInstallment)}</strong>
                </div>
              )}
            </div>

            <div className="space-y-2 text-xs tabular-nums">
              <div className="flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">Valor financiado</span>
                <span className="font-bold text-slate-900 dark:text-white">{formatBRL(result.financedAmount)}</span>
              </div>
              {result.iofAndFees > 0 && (
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 dark:text-slate-400">IOF + TAC inclusos</span>
                  <span className="font-semibold text-slate-700 dark:text-slate-200">{formatBRL(result.iofAndFees)}</span>
                </div>
              )}
              <div className="flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">
                  {modality === 'consorcio' ? 'Total taxa adm.' : 'Total de juros'}
                </span>
                <span className="font-bold text-amber-600 dark:text-[#facc15]">{formatBRL(result.totalInterest)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">CET anual aproximado</span>
                <span className="font-bold text-[#1877f2] dark:text-[#38bdf8]">
                  {result.annualCetApproxPct.toFixed(1).replace('.', ',')}% a.a.
                </span>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-blue-900/60">
                <span className="font-bold text-slate-800 dark:text-slate-200">Total final (entrada + parcelas)</span>
                <span className="font-black text-slate-900 dark:text-white">{formatBRL(result.grandTotalCost)}</span>
              </div>
            </div>

            {/* Compact Schedule Milestones */}
            {result.sampleRows.length > 0 && (
              <div className="pt-2 border-t border-slate-200 dark:border-blue-900/60 space-y-2">
                <div className="text-[11px] font-bold text-slate-700 dark:text-slate-300">Evolução das Parcelas</div>
                <div className="space-y-1 text-[11px] tabular-nums">
                  {result.sampleRows.map((row) => (
                    <div
                      key={row.installment}
                      className="flex items-center justify-between text-slate-700 dark:text-slate-300 py-1 border-b border-slate-200 dark:border-blue-900/30 last:border-b-0"
                    >
                      <span>Parcela {row.installment}</span>
                      <span className="font-bold text-slate-900 dark:text-white">{formatBRL(row.payment)}</span>
                      <span className="text-slate-500 dark:text-slate-400">Saldo {formatBRL(row.remainingBalance)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <p className="text-[10.5px] text-slate-500 dark:text-slate-400 leading-relaxed">
              Simulação meramente informativa e estimativa. A plataforma Caminhões à Venda atua apenas na divulgação de anúncios, não é instituição financeira, não concede crédito e não garante aprovação ou taxas. Consulte diretamente bancos, financeiras ou administradoras de consórcio.
            </p>
          </div>
        </div>

        {/* LGPD Financing Pre-Analysis Lead Capture */}
        {activeTruck && (
          <div className="rounded-2xl border border-sky-300/80 dark:border-sky-500/35 bg-sky-50/70 dark:bg-sky-950/25 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-sky-700 dark:text-sky-300 shrink-0 mt-0.5" />
                <div>
                  <div className="text-xs font-black text-slate-900 dark:text-white">
                    Solicitar Pré-Análise com Correspondente / Revenda (LGPD)
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300">
                    Envie esta simulação para receber retorno de correspondente bancário ou da revenda anunciante.
                  </p>
                </div>
              </div>
              {!leadProtocol && (
                <button
                  type="button"
                  data-testid="toggle-financing-lead-btn"
                  onClick={() => {
                    setShowLeadForm((prev) => !prev);
                    setLeadError(null);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-extrabold cursor-pointer whitespace-nowrap"
                >
                  {showLeadForm ? 'Ocultar formulário' : 'Pedir Pré-Análise'}
                </button>
              )}
            </div>

            {leadProtocol ? (
              <div
                data-testid="financing-lead-success"
                className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-400/70 p-3.5 flex items-start gap-2.5 text-xs text-emerald-900 dark:text-emerald-200"
              >
                <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <div className="font-black">Pré-análise registrada com sucesso!</div>
                  <p className="mt-0.5 leading-relaxed">
                    Protocolo <strong className="font-mono">{leadProtocol}</strong> gravado com
                    registro de consentimento LGPD para <strong>{activeTruck.titulo}</strong> (entrada{' '}
                    {formatBRL(downPayment)} em {termMonths}x).
                  </p>
                </div>
              </div>
            ) : (
              showLeadForm && (
                <form
                  data-testid="financing-lead-form"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (leadSubmitting) return;
                    setLeadError(null);
                    if (!leadLgpdConsent) {
                      setLeadError(
                        'Confirme o consentimento LGPD antes de enviar seus dados para pré-análise.'
                      );
                      return;
                    }
                    setLeadSubmitting(true);
                    const res = await submitPartnerLeadApi({
                      serviceType: 'financiamento',
                      truckId: activeTruck.id,
                      buyerName: leadName,
                      buyerPhone: leadPhone,
                      buyerCityUf: leadCityUf,
                      buyerNotes: leadNotes,
                      lgpdConsent: true,
                      details: {
                        entradaInformada: downPayment,
                        prazoMeses: termMonths,
                        parcelaEstimada: result.firstInstallment,
                        taxaMensalReferencia: monthlyRatePct,
                        possuiCaminhaoOuAntt: leadHasAntt,
                        tipoPessoa: leadPersonType,
                      },
                    });
                    setLeadSubmitting(false);
                    if (!res.ok || !res.protocolo) {
                      setLeadError(res.error || 'Não foi possível registrar a pré-análise.');
                      return;
                    }
                    setLeadProtocol(res.protocolo);
                    onNotify?.(`Pré-análise registrada (${res.protocolo}).`, 'success');
                  }}
                  className="space-y-3 pt-2 border-t border-sky-200 dark:border-sky-500/25"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Seu nome / Transportadora *
                      </label>
                      <input
                        type="text"
                        required
                        minLength={2}
                        maxLength={100}
                        data-testid="financing-lead-name"
                        value={leadName}
                        onChange={(e) => setLeadName(e.target.value)}
                        placeholder="Nome completo"
                        className="w-full rounded-xl bg-white dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/30 px-3 py-2 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                        WhatsApp com DDD *
                      </label>
                      <input
                        type="tel"
                        required
                        maxLength={20}
                        data-testid="financing-lead-phone"
                        value={leadPhone}
                        onChange={(e) => setLeadPhone(e.target.value)}
                        placeholder="(41) 99999-8888"
                        className="w-full rounded-xl bg-white dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/30 px-3 py-2 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Cidade / UF
                      </label>
                      <input
                        type="text"
                        maxLength={80}
                        value={leadCityUf}
                        onChange={(e) => setLeadCityUf(e.target.value)}
                        placeholder="Curitiba / PR"
                        className="w-full rounded-xl bg-white dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/30 px-3 py-2 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700 dark:text-slate-200">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-[11px]">Perfil:</span>
                      <button
                        type="button"
                        onClick={() => setLeadPersonType('pj')}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                          leadPersonType === 'pj'
                            ? 'bg-sky-600 text-white'
                            : 'bg-white dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/30'
                        }`}
                      >
                        CNPJ (PJ)
                      </button>
                      <button
                        type="button"
                        onClick={() => setLeadPersonType('pf')}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                          leadPersonType === 'pf'
                            ? 'bg-sky-600 text-white'
                            : 'bg-white dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/30'
                        }`}
                      >
                        CPF (Autônomo)
                      </button>
                    </div>
                    <label className="inline-flex items-center gap-2 text-[11px] font-bold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={leadHasAntt}
                        onChange={(e) => setLeadHasAntt(e.target.checked)}
                        className="rounded w-4 h-4 text-sky-600"
                      />
                      <span>Já possuo caminhão no nome ou registro ANTT</span>
                    </label>
                  </div>

                  <input
                    type="text"
                    maxLength={500}
                    value={leadNotes}
                    onChange={(e) => setLeadNotes(e.target.value)}
                    placeholder="Observação opcional (ex.: tenho veículo na troca ou preferência de banco)"
                    className="w-full rounded-xl bg-white dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/30 px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />

                  <label className="flex items-start gap-2.5 p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300/80 dark:border-amber-500/35 text-[11px] text-slate-700 dark:text-slate-200 leading-relaxed cursor-pointer">
                    <input
                      type="checkbox"
                      data-testid="financing-lgpd-checkbox"
                      checked={leadLgpdConsent}
                      onChange={(e) => setLeadLgpdConsent(e.target.checked)}
                      className="mt-0.5 rounded w-4 h-4 text-sky-600 shrink-0"
                    />
                    <span>{PARTNER_LGPD_CONSENT_TEXT}</span>
                  </label>

                  {leadError && (
                    <div
                      role="alert"
                      className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-300 dark:border-red-500/40 px-3 py-2 text-xs font-semibold text-red-700 dark:text-red-200 flex items-center gap-2"
                    >
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{leadError}</span>
                    </div>
                  )}

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={leadSubmitting}
                      data-testid="financing-lead-submit-btn"
                      className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {leadSubmitting ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Enviando...</span>
                        </>
                      ) : (
                        <>
                          <Send className="w-3.5 h-3.5" />
                          <span>Enviar Solicitação de Pré-Análise</span>
                        </>
                      )}
                    </button>
                  </div>
                </form>
              )
            )}
          </div>
        )}

        {/* Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-blue-900/60">
          <div className="flex flex-wrap items-center gap-2.5">
            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-2.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 transition whitespace-nowrap"
            >
              <ExternalLink className="w-4 h-4 shrink-0" />
              <span>Enviar Simulação no WhatsApp</span>
            </a>
            <button
              type="button"
              onClick={() => void handleCopySummary()}
              className="bg-slate-100 dark:bg-[#060f24] hover:bg-slate-200 dark:hover:bg-white/10 border border-slate-300 dark:border-blue-500/35 text-slate-800 dark:text-white px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
            >
              {copied ? <Check className="w-4 h-4 text-emerald-600 dark:text-[#4ade80]" /> : <Copy className="w-4 h-4" />}
              <span>{copied ? 'Copiado!' : 'Copiar Resumo'}</span>
            </button>
          </div>

          {onOpenContract && activeTruck && (
            <button
              type="button"
              onClick={() => onOpenContract(activeTruck)}
              className="bg-amber-500 hover:bg-amber-400 text-slate-950 px-4 py-2.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
            >
              <FileSignature className="w-4 h-4 shrink-0" />
              <span>Abrir Contrato deste Veículo</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
