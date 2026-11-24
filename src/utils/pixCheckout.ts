export type BillingCycle = 'mensal' | 'anual';

export const ANNUAL_DISCOUNT_RATE = 0.2; // 20% OFF on annual plan

export interface PlanPricingBreakdown {
  cycle: BillingCycle;
  monthlyBasePrice: number;
  effectiveMonthlyPrice: number;
  totalPayable: number;
  annualSavings: number;
  discountPercent: number;
}

export function calculatePlanPricing(
  monthlyPrice: number,
  cycle: BillingCycle
): PlanPricingBreakdown {
  const safeMonthly = Math.max(0, Number(monthlyPrice) || 0);
  if (safeMonthly === 0) {
    return {
      cycle,
      monthlyBasePrice: 0,
      effectiveMonthlyPrice: 0,
      totalPayable: 0,
      annualSavings: 0,
      discountPercent: 0,
    };
  }

  if (cycle === 'anual') {
    const effectiveMonthlyPrice = Number((safeMonthly * (1 - ANNUAL_DISCOUNT_RATE)).toFixed(2));
    const totalPayable = Number((effectiveMonthlyPrice * 12).toFixed(2));
    const fullAnnual = Number((safeMonthly * 12).toFixed(2));
    const annualSavings = Number((fullAnnual - totalPayable).toFixed(2));
    return {
      cycle,
      monthlyBasePrice: safeMonthly,
      effectiveMonthlyPrice,
      totalPayable,
      annualSavings,
      discountPercent: Math.round(ANNUAL_DISCOUNT_RATE * 100),
    };
  }

  return {
    cycle: 'mensal',
    monthlyBasePrice: safeMonthly,
    effectiveMonthlyPrice: safeMonthly,
    totalPayable: safeMonthly,
    annualSavings: 0,
    discountPercent: 0,
  };
}

function formatEmvField(id: string, value: string): string {
  const len = String(value.length).padStart(2, '0');
  return `${id}${len}${value}`;
}

export function computeCrc16Ccitt(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

export interface PixPayloadInput {
  pixKey?: string;
  merchantName?: string;
  merchantCity?: string;
  txId: string;
  amount: number;
  description?: string;
}

/**
 * Generates an EMV-compliant BR Code string (PIX Copia e Cola) with CRC16-CCITT checksum.
 */
export function buildPixCopiaEColaPayload(input: PixPayloadInput): string {
  const pixKey = (input.pixKey || 'financeiro@caminhoesavenda.com').slice(0, 77);
  const merchantName = (input.merchantName || 'CAMINHOES A VENDA LTDA')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .slice(0, 25);
  const merchantCity = (input.merchantCity || 'SAO PAULO')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .slice(0, 15);
  const txId = (input.txId || 'CAVPLAN01')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase()
    .slice(0, 25) || 'CAVPLAN01';

  const maiContent =
    formatEmvField('00', 'br.gov.bcb.pix') +
    formatEmvField('01', pixKey) +
    (input.description ? formatEmvField('02', input.description.slice(0, 35)) : '');

  const amountStr = Math.max(0.01, input.amount).toFixed(2);

  const withoutCrc =
    formatEmvField('00', '01') + // Payload Format Indicator
    formatEmvField('26', maiContent) + // Merchant Account Information
    formatEmvField('52', '0000') + // Merchant Category Code
    formatEmvField('53', '986') + // Currency BRL
    formatEmvField('54', amountStr) + // Transaction Amount
    formatEmvField('58', 'BR') + // Country Code
    formatEmvField('59', merchantName) +
    formatEmvField('60', merchantCity) +
    formatEmvField('62', formatEmvField('05', txId)) +
    '6304';

  const crc = computeCrc16Ccitt(withoutCrc);
  return `${withoutCrc}${crc}`;
}
