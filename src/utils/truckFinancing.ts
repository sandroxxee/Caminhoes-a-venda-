import type { TruckItem } from '../types';
import { formatBRL } from './massBroadcast';

export type FinancingModalityId = 'cdc' | 'finame' | 'consorcio';
export type AmortizationSystem = 'price' | 'sac';

export interface FinancingModalityPreset {
  id: FinancingModalityId;
  label: string;
  shortLabel: string;
  description: string;
  defaultMonthlyRatePct: number;
  minDownPaymentPct: number;
  defaultTermMonths: number;
  maxTermMonths: number;
  allowedTerms: number[];
}

export const FINANCING_MODALITIES: Record<FinancingModalityId, FinancingModalityPreset> = {
  cdc: {
    id: 'cdc',
    label: 'CDC Veículos Pesados',
    shortLabel: 'CDC Pesados',
    description: 'Crédito direto bancário para pessoa física ou jurídica com aprovação rápida.',
    defaultMonthlyRatePct: 1.49,
    minDownPaymentPct: 20,
    defaultTermMonths: 48,
    maxTermMonths: 60,
    allowedTerms: [12, 24, 36, 48, 60],
  },
  finame: {
    id: 'finame',
    label: 'BNDES FINAME / Frota',
    shortLabel: 'FINAME BNDES',
    description: 'Linha voltada a transportadoras e renovação de frota com taxa diferenciada.',
    defaultMonthlyRatePct: 1.15,
    minDownPaymentPct: 20,
    defaultTermMonths: 60,
    maxTermMonths: 60,
    allowedTerms: [24, 36, 48, 60],
  },
  consorcio: {
    id: 'consorcio',
    label: 'Consórcio / Carta de Crédito',
    shortLabel: 'Consórcio',
    description: 'Sem juros compostos bancários — apenas taxa administrativa diluída no prazo.',
    defaultMonthlyRatePct: 0.38,
    minDownPaymentPct: 10,
    defaultTermMonths: 72,
    maxTermMonths: 100,
    allowedTerms: [36, 48, 60, 72, 84, 100],
  },
};

export interface FinancingSimulationInput {
  vehiclePrice: number;
  downPayment: number;
  termMonths: number;
  monthlyRatePct: number;
  modality: FinancingModalityId;
  system: AmortizationSystem;
  includeIofTac?: boolean;
}

export interface FinancingScheduleRow {
  installment: number;
  payment: number;
  principal: number;
  interest: number;
  remainingBalance: number;
}

export interface FinancingSimulationResult {
  vehiclePrice: number;
  downPayment: number;
  downPaymentPct: number;
  baseFinancedAmount: number;
  iofAndFees: number;
  financedAmount: number;
  termMonths: number;
  monthlyRatePct: number;
  annualCetApproxPct: number;
  firstInstallment: number;
  lastInstallment: number;
  averageInstallment: number;
  totalInterest: number;
  totalFinancedPaid: number;
  grandTotalCost: number;
  modality: FinancingModalityId;
  system: AmortizationSystem;
  sampleRows: FinancingScheduleRow[];
}

function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

export function clampDownPayment(vehiclePrice: number, downPayment: number): number {
  const safePrice = Math.max(0, Number.isFinite(vehiclePrice) ? vehiclePrice : 0);
  const safeDown = Math.max(0, Number.isFinite(downPayment) ? downPayment : 0);
  return Math.min(safePrice, safeDown);
}

/**
 * Pure heavy-vehicle financing calculator supporting PRICE (fixed installments),
 * SAC (declining installments), and Consórcio (linear administrative fee).
 */
export function calculateTruckFinancing(
  input: FinancingSimulationInput
): FinancingSimulationResult {
  const vehiclePrice = Math.max(0, Number.isFinite(input.vehiclePrice) ? input.vehiclePrice : 0);
  const downPayment = clampDownPayment(vehiclePrice, input.downPayment);
  const downPaymentPct = vehiclePrice > 0 ? round2((downPayment / vehiclePrice) * 100) : 0;
  const termMonths = Math.max(1, Math.min(120, Math.round(input.termMonths || 48)));
  const monthlyRatePct = Math.max(0, Math.min(15, Number(input.monthlyRatePct) || 0));
  const baseFinancedAmount = Math.max(0, round2(vehiclePrice - downPayment));

  // Optional Brazilian IOF (~1.88% avg cap on heavy credit) + TAC (R$ 1.250) when not Consórcio
  const iofAndFees =
    input.includeIofTac && input.modality !== 'consorcio' && baseFinancedAmount > 0
      ? round2(baseFinancedAmount * 0.0188 + 1250)
      : 0;
  const financedAmount = round2(baseFinancedAmount + iofAndFees);

  if (financedAmount <= 0) {
    return {
      vehiclePrice,
      downPayment,
      downPaymentPct,
      baseFinancedAmount: 0,
      iofAndFees: 0,
      financedAmount: 0,
      termMonths,
      monthlyRatePct,
      annualCetApproxPct: 0,
      firstInstallment: 0,
      lastInstallment: 0,
      averageInstallment: 0,
      totalInterest: 0,
      totalFinancedPaid: 0,
      grandTotalCost: round2(downPayment),
      modality: input.modality,
      system: input.system,
      sampleRows: [],
    };
  }

  const i = monthlyRatePct / 100;
  const rows: FinancingScheduleRow[] = [];

  if (input.modality === 'consorcio') {
    // Linear admin fee calculation typical of Brazilian heavy-vehicle consórcios
    const totalAdminFee = financedAmount * i * termMonths;
    const totalPaid = financedAmount + totalAdminFee;
    const monthlyPayment = totalPaid / termMonths;
    const monthlyPrincipal = financedAmount / termMonths;
    const monthlyFee = totalAdminFee / termMonths;
    let balance = financedAmount;

    for (let m = 1; m <= termMonths; m++) {
      balance = Math.max(0, balance - monthlyPrincipal);
      rows.push({
        installment: m,
        payment: round2(monthlyPayment),
        principal: round2(monthlyPrincipal),
        interest: round2(monthlyFee),
        remainingBalance: round2(balance),
      });
    }
  } else if (input.system === 'sac') {
    const amortization = financedAmount / termMonths;
    let balance = financedAmount;
    for (let m = 1; m <= termMonths; m++) {
      const interest = balance * i;
      const payment = amortization + interest;
      balance = Math.max(0, balance - amortization);
      rows.push({
        installment: m,
        payment: round2(payment),
        principal: round2(amortization),
        interest: round2(interest),
        remainingBalance: round2(balance),
      });
    }
  } else {
    // Standard Tabela PRICE
    const pmt =
      i > 0
        ? (financedAmount * (i * Math.pow(1 + i, termMonths))) /
          (Math.pow(1 + i, termMonths) - 1)
        : financedAmount / termMonths;
    let balance = financedAmount;
    for (let m = 1; m <= termMonths; m++) {
      const interest = balance * i;
      const principal = Math.min(balance, pmt - interest);
      balance = Math.max(0, balance - principal);
      rows.push({
        installment: m,
        payment: round2(pmt),
        principal: round2(principal),
        interest: round2(interest),
        remainingBalance: round2(balance),
      });
    }
  }

  const totalFinancedPaid = round2(rows.reduce((sum, r) => sum + r.payment, 0));
  const totalInterest = round2(Math.max(0, totalFinancedPaid - financedAmount));
  const firstInstallment = rows[0]?.payment || 0;
  const lastInstallment = rows[rows.length - 1]?.payment || 0;
  const averageInstallment = round2(totalFinancedPaid / termMonths);
  const grandTotalCost = round2(downPayment + totalFinancedPaid);

  const effectiveMonthlyRate =
    input.modality === 'consorcio'
      ? i
      : input.includeIofTac && baseFinancedAmount > 0
        ? i + iofAndFees / (baseFinancedAmount * termMonths)
        : i;
  const annualCetApproxPct = round2((Math.pow(1 + effectiveMonthlyRate, 12) - 1) * 100);

  // Key milestone rows: 1st, 2nd, midpoint, and last installment
  const milestoneIndices = Array.from(
    new Set([0, Math.min(1, rows.length - 1), Math.floor((rows.length - 1) / 2), rows.length - 1])
  ).sort((a, b) => a - b);
  const sampleRows = milestoneIndices.map((idx) => rows[idx]).filter(Boolean);

  return {
    vehiclePrice,
    downPayment,
    downPaymentPct,
    baseFinancedAmount,
    iofAndFees,
    financedAmount,
    termMonths,
    monthlyRatePct,
    annualCetApproxPct,
    firstInstallment,
    lastInstallment,
    averageInstallment,
    totalInterest,
    totalFinancedPaid,
    grandTotalCost,
    modality: input.modality,
    system: input.system,
    sampleRows,
  };
}

export function buildFinancingWhatsAppSummary(
  result: FinancingSimulationResult,
  truck?: Pick<TruckItem, 'titulo' | 'ano_fabricacao' | 'ano_modelo' | 'cidade' | 'estado'> | null,
  sitePhone?: string
): string {
  const modalityLabel = FINANCING_MODALITIES[result.modality].label;
  const systemLabel =
    result.modality === 'consorcio'
      ? 'Parcelas lineares (Taxa adm.)'
      : result.system === 'sac'
        ? 'Tabela SAC (parcelas decrescentes)'
        : 'Tabela PRICE (parcelas fixas)';

  const vehicleLine = truck
    ? `Veículo: *${truck.titulo}* (${truck.ano_fabricacao}/${truck.ano_modelo} · ${truck.cidade}/${truck.estado})`
    : `Valor simulado do veículo: *${formatBRL(result.vehiclePrice)}*`;

  const installmentLine =
    result.system === 'sac' && result.modality !== 'consorcio'
      ? `Parcelas (${result.termMonths}x): *1ª de ${formatBRL(result.firstInstallment)}* até *última de ${formatBRL(result.lastInstallment)}*`
      : `Parcela estimada: *${result.termMonths}x de ${formatBRL(result.firstInstallment)}*`;

  return [
    '*SIMULAÇÃO DE FINANCIAMENTO — CAMINHÕES À VENDA*',
    vehicleLine,
    `Modalidade: ${modalityLabel} (${systemLabel})`,
    '',
    `• Valor do veículo: ${formatBRL(result.vehiclePrice)}`,
    `• Entrada (${result.downPaymentPct.toFixed(0)}%): ${formatBRL(result.downPayment)}`,
    `• Valor financiado: ${formatBRL(result.financedAmount)}`,
    `• Taxa estimada: ${result.monthlyRatePct.toFixed(2).replace('.', ',')}% a.m. (CET aprox. ${result.annualCetApproxPct.toFixed(1).replace('.', ',')}% a.a.)`,
    `• ${installmentLine}`,
    `• Total final estimado: ${formatBRL(result.grandTotalCost)}`,
    '',
    '_Simulação meramente estimativa. A plataforma Caminhões à Venda não concede crédito nem garante aprovação bancária; consulte diretamente instituições financeiras._',
    sitePhone ? `Atendimento: ${sitePhone}` : null,
  ]
    .filter((line): line is string => line !== null)
    .join('\n');
}
