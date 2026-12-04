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
        className="w-full max-w-4xl bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/30 rounded-3xl p-5 sm:p-6 space-y-5 my-auto shadow-2xl"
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
