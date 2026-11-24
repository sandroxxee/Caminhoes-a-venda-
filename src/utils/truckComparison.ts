import type { TruckItem } from '../types';

export const MAX_COMPARE_TRUCKS = 3;

export interface ToggleCompareResult {
  ids: string[];
  action: 'added' | 'removed' | 'limit_reached';
}

export function toggleCompareIds(
  currentIds: readonly string[],
  truckId: string,
  maxItems = MAX_COMPARE_TRUCKS
): ToggleCompareResult {
  if (currentIds.includes(truckId)) {
    return {
      ids: currentIds.filter((id) => id !== truckId),
      action: 'removed',
    };
  }
  if (currentIds.length >= maxItems) {
    return {
      ids: [...currentIds],
      action: 'limit_reached',
    };
  }
  return {
    ids: [...currentIds, truckId],
    action: 'added',
  };
}

export interface ConsumptionEstimate {
  label: string;
  numericKmPerL: number | null;
  note: string;
}

function parseHorsepower(motor?: string): number | null {
  if (!motor) return null;
  const match = motor.match(/(\d{2,4})\s*cv/i) || motor.match(/(\d{3})/);
  if (!match) return null;
  const parsed = Number(match[1]);
  return Number.isFinite(parsed) && parsed >= 80 && parsed <= 900 ? parsed : null;
}

/**
 * Estimates real-world diesel consumption range (km/L loaded/highway) for heavy vehicles
 * based on category, axle traction, and engine horsepower when available.
 */
export function estimateTruckConsumption(truck: TruckItem): ConsumptionEstimate {
  if (truck.perfil === 'carretas' || truck.perfil === 'implementos') {
    return {
      label: 'Não se aplica (implemento)',
      numericKmPerL: null,
      note: 'Sem tração própria — depende do cavalo mecânico',
    };
  }
  if (truck.perfil === 'pecas') {
    return {
      label: 'Não se aplica',
      numericKmPerL: null,
      note: 'Componente / peça',
    };
  }
  if (truck.perfil === 'maquinas') {
    return {
      label: '10 a 16 L/h (média)',
      numericKmPerL: null,
      note: 'Operação medida em litros/hora',
    };
  }

  const hp = parseHorsepower(truck.motor);
  const tracao = (truck.tracao || '').toLowerCase();

  let base = 2.6;
  if (tracao.includes('4x2') || (hp !== null && hp <= 300)) {
    base = 4.2;
  } else if (tracao.includes('6x2') && (hp === null || hp <= 420)) {
    base = 3.1;
  } else if (tracao.includes('6x4') || (hp !== null && hp >= 460)) {
    base = 2.4;
  } else if (tracao.includes('8x4') || tracao.includes('8x2')) {
    base = 2.2;
  }

  if (hp !== null) {
    if (hp >= 520) base = Math.max(1.9, Number((base - 0.2).toFixed(1)));
    else if (hp <= 280) base = Math.min(4.8, Number((base + 0.3).toFixed(1)));
  }

  const minEst = Number((base - 0.3).toFixed(1));
  const maxEst = Number((base + 0.3).toFixed(1));
  return {
    label: `${minEst.toFixed(1).replace('.', ',')} – ${maxEst.toFixed(1).replace('.', ',')} km/L (est.)`,
    numericKmPerL: base,
    note: 'Estimativa rodoviária média por potência e tração',
  };
}

export interface ComparisonVehicleColumn {
  truck: TruckItem;
  fipeDiffValue: number | null;
  fipeDiffPercent: number | null;
  consumption: ConsumptionEstimate;
  isLowestPrice: boolean;
  isLowestKm: boolean;
  isNewestYear: boolean;
  isBestFipeDiscount: boolean;
  isBestConsumption: boolean;
}

export function buildTruckComparisonColumns(
  trucks: readonly TruckItem[]
): ComparisonVehicleColumn[] {
  if (trucks.length === 0) return [];

  const minPrice = Math.min(...trucks.map((t) => t.preco));
  const kmValues = trucks
    .filter((t) => t.perfil !== 'pecas')
    .map((t) => t.quilometragem);
  const minKm = kmValues.length > 0 ? Math.min(...kmValues) : null;
  const maxYear = Math.max(...trucks.map((t) => t.ano_modelo || t.ano_fabricacao));

  const enriched = trucks.map((truck) => {
    const fipe = truck.preco_fipe && truck.preco_fipe > 0 ? truck.preco_fipe : null;
    const fipeDiffValue = fipe !== null ? fipe - truck.preco : null;
    const fipeDiffPercent =
      fipe !== null && fipe > 0 ? Number((((fipe - truck.preco) / fipe) * 100).toFixed(1)) : null;
    const consumption = estimateTruckConsumption(truck);
    return {
      truck,
      fipeDiffValue,
      fipeDiffPercent,
      consumption,
    };
  });

  const positiveFipeSavings = enriched
    .map((item) => item.fipeDiffPercent)
    .filter((pct): pct is number => pct !== null && pct > 0);
  const bestFipePct = positiveFipeSavings.length > 0 ? Math.max(...positiveFipeSavings) : null;

  const consumptions = enriched
    .map((item) => item.consumption.numericKmPerL)
    .filter((val): val is number => val !== null);
  const bestConsumption = consumptions.length > 1 ? Math.max(...consumptions) : null;

  return enriched.map((item) => ({
    ...item,
    isLowestPrice: trucks.length > 1 && item.truck.preco === minPrice,
    isLowestKm:
      trucks.length > 1 &&
      minKm !== null &&
      item.truck.perfil !== 'pecas' &&
      item.truck.quilometragem === minKm,
    isNewestYear:
      trucks.length > 1 &&
      (item.truck.ano_modelo || item.truck.ano_fabricacao) === maxYear,
    isBestFipeDiscount:
      trucks.length > 1 &&
      bestFipePct !== null &&
      item.fipeDiffPercent === bestFipePct,
    isBestConsumption:
      bestConsumption !== null && item.consumption.numericKmPerL === bestConsumption,
  }));
}
