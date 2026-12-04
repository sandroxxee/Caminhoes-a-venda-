import { calculatePlanPricing, type BillingCycle } from './pixCheckout';
import { formatCurrencyBRL } from './bankValuation';

export type CommercialPresetId = 'padrao' | 'fundador_piloto' | 'frota_pro';

export interface CommercialProposalPreset {
  id: CommercialPresetId;
  label: string;
  shortDesc: string;
  planoRecomendadoId: string;
  billingCycle: BillingCycle;
  extraDiscountPct: number;
  trialDays: number;
  validadeDias: number;
  condicaoEspecial: string;
  observacaoCotas: string;
}

export const COMMERCIAL_PROPOSAL_PRESETS: readonly CommercialProposalPreset[] = [
  {
    id: 'padrao',
    label: 'Tabela Padrão',
    shortDesc: 'Condição padrão dos planos com ciclo anual (20% OFF) ou mensal.',
    planoRecomendadoId: 'plano-revenda',
    billingCycle: 'anual',
    extraDiscountPct: 0,
    trialDays: 0,
    validadeDias: 15,
    condicaoEspecial:
      'Ativação da Vitrine Exclusiva da Revenda sem anúncios de concorrentes, Estúdio de Artes & Vídeo MP4 30fps, Feirão Grade 2×2, Central de Divulgação Multicanal (23 posicionamentos), Captação de Leads LGPD (Financiamento, Seguro/Rastreador e Laudo) e Mesa de Fechamento com Laudo Bancário A4, Recibo e Contrato em PDF.',
    observacaoCotas:
      'Sem comissão sobre vendas. Serviços de terceiros (consultas veiculares pagas, laudos cautelares presenciais e mídia patrocinada) são contratados à parte conforme demanda.',
  },
  {
    id: 'fundador_piloto',
    label: 'Plano Fundador (Piloto)',
    shortDesc: 'Condição especial para primeiras revendas parceiras com 30 dias de implantação assistida.',
    planoRecomendadoId: 'plano-revenda',
    billingCycle: 'mensal',
    extraDiscountPct: 30,
    trialDays: 30,
    validadeDias: 10,
    condicaoEspecial:
      'Condição Especial de Revenda Fundadora: 30 dias de implantação assistida (cadastro inicial do pátio, configuração da vitrine exclusiva e treinamento do time comercial), 30% de desconto promocional negociado na mensalidade e acesso prioritário à fila de Leads de Parceiros LGPD (financiamento, seguro e laudo).',
    observacaoCotas:
      'Ativação comercial direta com a equipe do portal (sem cobrança automática nesta fase). Renovação após período piloto sujeita à confirmação expressa da revenda.',
  },
  {
    id: 'frota_pro',
    label: 'Frota & Pátio Cheio',
    shortDesc: 'Para revendas com 25 a 50 caminhões — ciclo anual + 10% negociação comercial.',
    planoRecomendadoId: 'plano-revenda',
    billingCycle: 'anual',
    extraDiscountPct: 10,
    trialDays: 15,
    validadeDias: 15,
    condicaoEspecial:
      'Pacote Pátio Completo (até 50 caminhões simultâneos): Vitrine Blindada, importação assistida de estoque/XML, Estúdio IA com logo da loja, Central Multicanal (23 posicionamentos), Fila de Leads LGPD e emissão ilimitada de Fichas Técnicas, Recibos, Contratos e Cartas Bancárias A4.',
    observacaoCotas:
      'Condição válida para fechamento anual com faturamento comercial combinado. Inclui 15 dias iniciais de acompanhamento de implantação.',
  },
] as const;

export interface CommercialPricingInput {
  baseMonthlyPrice: number;
  billingCycle: BillingCycle;
  extraDiscountPct?: number;
  stockCount?: number;
  slotLimit?: number;
}

export interface CommercialPricingResult {
  monthlyBasePrice: number;
  cycleEffectiveMonthlyPrice: number;
  extraDiscountPct: number;
  finalMonthlyPrice: number;
  finalTotalPayable: number;
  totalSavingsVsMonthly: number;
  effectiveSlotCount: number;
  costPerTruckSlot: number;
  costShareOfReferenceTruckPct: number;
}

export function clampCommercialDiscountPct(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(50, Math.round(value)));
}

export function clampProposalValidityDays(value: number): number {
  if (!Number.isFinite(value)) return 15;
  return Math.max(1, Math.min(90, Math.round(value)));
}

export function clampTrialDays(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(60, Math.round(value)));
}

export function calculateCommercialProposalPricing(
  input: CommercialPricingInput,
  referenceTruckPrice = 350_000
): CommercialPricingResult {
  const base = Math.max(0, Number(input.baseMonthlyPrice) || 0);
  const baseCycle = calculatePlanPricing(base, input.billingCycle);
  const extraDiscountPct = base > 0 ? clampCommercialDiscountPct(input.extraDiscountPct ?? 0) : 0;
  const multiplier = (100 - extraDiscountPct) / 100;

  const finalMonthlyPrice = round2(baseCycle.effectiveMonthlyPrice * multiplier);
  const months = input.billingCycle === 'anual' ? 12 : 1;
  const finalTotalPayable = round2(finalMonthlyPrice * months);
  const fullUndiscounted = round2(base * months);
  const totalSavingsVsMonthly = Math.max(0, round2(fullUndiscounted - finalTotalPayable));

  const limit = Math.max(1, Math.round(input.slotLimit || 1));
  const desiredStock = Math.max(1, Math.round(input.stockCount || limit));
  const effectiveSlotCount = Math.max(1, Math.min(limit, desiredStock));
  const costPerTruckSlot = finalMonthlyPrice > 0 ? round2(finalMonthlyPrice / effectiveSlotCount) : 0;

  const safeRefPrice = Math.max(50_000, Number(referenceTruckPrice) || 350_000);
  const costShareOfReferenceTruckPct =
    finalMonthlyPrice > 0 ? Number(((finalMonthlyPrice / safeRefPrice) * 100).toFixed(2)) : 0;

  return {
    monthlyBasePrice: base,
    cycleEffectiveMonthlyPrice: baseCycle.effectiveMonthlyPrice,
    extraDiscountPct,
    finalMonthlyPrice,
    finalTotalPayable,
    totalSavingsVsMonthly,
    effectiveSlotCount,
    costPerTruckSlot,
    costShareOfReferenceTruckPct,
  };
}

export interface ProposalPitchInput {
  protocolo: string;
  revendaNome: string;
  responsavelNome: string;
  cidadeUf: string;
  planName: string;
  slotLimit: number;
  billingCycle: BillingCycle;
  pricing: CommercialPricingResult;
  trialDays: number;
  validadeDias: number;
  consultorNome: string;
  consultorWhatsapp: string;
}

export function buildProposalWhatsAppPitch(input: ProposalPitchInput): string {
  const greetingName = input.responsavelNome.trim() || input.revendaNome.trim() || 'parceiro';
  const dealerLabel = input.revendaNome.trim()
    ? `${input.revendaNome.trim()}${input.cidadeUf.trim() ? ` (${input.cidadeUf.trim()})` : ''}`
    : 'sua revenda';

  const priceLine =
    input.pricing.finalMonthlyPrice <= 0
      ? 'Gratuito (plano inicial de teste)'
      : input.billingCycle === 'anual'
        ? `${formatCurrencyBRL(input.pricing.finalMonthlyPrice)}/mês no ciclo anual (${formatCurrencyBRL(input.pricing.finalTotalPayable)}/ano${
            input.pricing.totalSavingsVsMonthly > 0
              ? ` — economia total de ${formatCurrencyBRL(input.pricing.totalSavingsVsMonthly)}`
              : ''
          })`
        : `${formatCurrencyBRL(input.pricing.finalMonthlyPrice)}/mês${
            input.pricing.extraDiscountPct > 0
              ? ` (com ${input.pricing.extraDiscountPct}% de desconto comercial aplicado)`
              : ''
          }`;

  const lines: string[] = [
    `Olá, ${greetingName}! Tudo bem?`,
    '',
    `Segue o resumo da *Proposta Comercial ${input.protocolo}* do portal *Caminhões à Venda* preparada para *${dealerLabel}*:`,
    '',
    `*Plano sugerido:* ${input.planName} (até ${input.slotLimit} veículos simultâneos)`,
    `*Investimento:* ${priceLine}`,
    input.pricing.costPerTruckSlot > 0
      ? `*Custo médio por vaga (${input.pricing.effectiveSlotCount} un.):* ${formatCurrencyBRL(input.pricing.costPerTruckSlot)}/mês — 0% de comissão sobre vendas`
      : '*Modelo:* 0% de comissão sobre vendas',
  ];

  if (input.trialDays > 0) {
    lines.push(`*Condição de entrada:* ${input.trialDays} dias iniciais de implantação assistida`);
  }

  lines.push(
    '',
    '*Principais entregas incluídas:*',
    '• Vitrine exclusiva sem anúncios de concorrentes nos seus veículos',
    '• Estúdio de Artes 2x Retina, Feirão 2×2 e Vídeo MP4',
    '• Central de Divulgação Multicanal (23 posicionamentos)',
    '• Captação de Leads LGPD (Financiamento, Seguro/Rastreador e Laudo)',
    '• Documentos PDF A4 (Ficha Técnica sem links externos, Recibo, Contrato e Carta Bancária)',
    '',
    `Proposta válida por *${clampProposalValidityDays(input.validadeDias)} dias*. Acabei de gerar o PDF completo para enviar em anexo — posso te apresentar rapidamente como ativar o estoque?`
  );

  if (input.consultorNome.trim() || input.consultorWhatsapp.trim()) {
    lines.push(
      '',
      [input.consultorNome.trim(), input.consultorWhatsapp.trim()].filter(Boolean).join(' • ')
    );
  }

  return lines.join('\n');
}

export function buildDealerProposalWhatsAppUrl(phoneRaw: string, pitchText: string): string | null {
  const digits = phoneRaw.replace(/\D/g, '');
  if (digits.length < 10) return null;
  const full = digits.startsWith('55') ? digits : `55${digits}`;
  return `https://wa.me/${full}?text=${encodeURIComponent(pitchText)}`;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
