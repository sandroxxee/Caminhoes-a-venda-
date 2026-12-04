import type { CategoriaVeiculo } from '../types';

export interface FipeEstimateResult {
  precoFipe: number;
  source: 'brasilapi' | 'estimativa-pesados';
  referenciaLabel: string;
  matchedModel: string;
  confidence: 'alta' | 'referencia';
}

interface BrandBaseline {
  keywords: string[];
  label: string;
  baseNewPrice: number;
}

const HEAVY_TRUCK_BASELINES: readonly BrandBaseline[] = [
  { keywords: ['scania', 'r450', 'r500', 'r540', 's500', 'g420', 'p360'], label: 'Scania Pesado', baseNewPrice: 920000 },
  { keywords: ['volvo', 'fh 540', 'fh540', 'fh 460', 'fh460', 'vm 270', 'fmx'], label: 'Volvo Linha F / VM', baseNewPrice: 940000 },
  { keywords: ['mercedes', 'actros', 'axor', 'atego', 'accelo', '2651', '2546'], label: 'Mercedes-Benz Pesado', baseNewPrice: 880000 },
  { keywords: ['daf', 'xf', 'cf'], label: 'DAF Pesado', baseNewPrice: 870000 },
  { keywords: ['iveco', 's-way', 'hi-way', 'stralis', 'tector', 'daily'], label: 'Iveco Rodoviário', baseNewPrice: 780000 },
  { keywords: ['volkswagen', 'vw', 'meteor', 'constellation', 'delivery', '24.280', '25.460'], label: 'Volkswagen Caminhões', baseNewPrice: 790000 },
  { keywords: ['man', 'tgx'], label: 'MAN TGX', baseNewPrice: 830000 },
  { keywords: ['ford', 'cargo', 'f-4000', 'f4000'], label: 'Ford Cargo', baseNewPrice: 520000 },
  { keywords: ['randon', 'facchini', 'guerra', 'librelato', 'noma'], label: 'Implemento / Carreta', baseNewPrice: 310000 },
  { keywords: ['caterpillar', 'cat', 'jcb', 'komatsu', 'case', 'john deere', 'hyundai'], label: 'Máquina Pesada', baseNewPrice: 740000 },
];

const CATEGORY_DEFAULT_NEW_PRICE: Record<CategoriaVeiculo, number> = {
  caminhoes: 760000,
  carretas: 295000,
  implementos: 265000,
  onibus: 890000,
  utilitarios: 285000,
  maquinas: 680000,
  agricola: 520000,
  pecas: 18000,
};

/**
 * Computes a deterministic, calibrated FIPE reference price for heavy vehicles
 * used when live BrasilAPI/FIPE lookup is unavailable or for instant offline preview.
 */
export function estimateHeavyVehicleFipe(input: {
  marca?: string;
  modelo?: string;
  ano?: number;
  perfil?: CategoriaVeiculo;
  referenceYear?: number;
}): FipeEstimateResult {
  const combined = `${input.marca || ''} ${input.modelo || ''}`.toLowerCase();
  const refYear = input.referenceYear || 2026;
  const parsedYear = Number(input.ano);
  const effectiveYear =
    Number.isFinite(parsedYear) && parsedYear >= 1980 && parsedYear <= refYear + 1
      ? Math.round(parsedYear)
      : refYear - 3;

  let baseNew = CATEGORY_DEFAULT_NEW_PRICE[input.perfil || 'caminhoes'] || 760000;
  let matchedLabel = `${(input.marca || '').trim()} ${(input.modelo || '').trim()}`.trim() || 'Veículo Pesado';

  for (const item of HEAVY_TRUCK_BASELINES) {
    if (item.keywords.some((kw) => combined.includes(kw))) {
      baseNew = item.baseNewPrice;
      if (!matchedLabel || matchedLabel === 'Veículo Pesado') {
        matchedLabel = item.label;
      }
      break;
    }
  }

  // Model-specific adjustments for light/medium vs extra-heavy models
  if (/\b(atego|delivery|accelo|f-?4000|daily|3\/4|toco|hr|bongo)\b/i.test(combined)) {
    baseNew = Math.min(baseNew, 380000);
  } else if (/\b(540|530|510|520|2651|fh|actros|meteor|xf)\b/i.test(combined)) {
    baseNew = Math.max(baseNew, 920000);
  }

  // Heavy trucks depreciate ~7.2% per year in early years, stabilizing above 26% residual value
  const ageYears = Math.max(0, refYear - effectiveYear);
  const depreciationFactor = Math.max(0.26, Math.pow(0.928, ageYears));
  const rawEstimate = baseNew * depreciationFactor;
  const roundedPrice = Math.max(1500, Math.round(rawEstimate / 1000) * 1000);

  return {
    precoFipe: roundedPrice,
    source: 'estimativa-pesados',
    referenciaLabel: `Referência FIPE Pesados (${effectiveYear})`,
    matchedModel: matchedLabel,
    confidence: 'referencia',
  };
}

/**
 * Checks whether an advertised price represents an "Abaixo da FIPE" deal (at least 1% below FIPE).
 */
export function isBelowFipeDeal(preco: number, precoFipe?: number | null): boolean {
  if (!precoFipe || precoFipe <= 0 || !preco || preco <= 0) return false;
  return preco <= precoFipe * 0.99;
}
