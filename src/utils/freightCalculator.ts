import type { TruckItem } from '../types';

export type TruckFreightProfileId =
  | 'vuc-3-4'
  | 'toco'
  | 'truck'
  | 'bitruck'
  | 'carreta-ls'
  | 'carreta-6'
  | 'bitrem'
  | 'rodotrem';

export interface TruckFreightProfile {
  id: TruckFreightProfileId;
  label: string;
  shortLabel: string;
  axles: number;
  avgKmPerLiter: number;
  avgTruckSpeedKmh: number;
  defaultMaintenancePerKm: number;
  maxReturnSuspendedAxles: number;
  typicalPayloadTons: number;
}

export const TRUCK_FREIGHT_PROFILES: readonly TruckFreightProfile[] = [
  {
    id: 'vuc-3-4',
    label: '3/4 / VUC (2 eixos)',
    shortLabel: '3/4 / VUC',
    axles: 2,
    avgKmPerLiter: 7.5,
    avgTruckSpeedKmh: 72,
    defaultMaintenancePerKm: 0.35,
    maxReturnSuspendedAxles: 0,
    typicalPayloadTons: 4,
  },
  {
    id: 'toco',
    label: 'Toco 4x2 (2 eixos)',
    shortLabel: 'Toco 4x2',
    axles: 2,
    avgKmPerLiter: 5.5,
    avgTruckSpeedKmh: 70,
    defaultMaintenancePerKm: 0.45,
    maxReturnSuspendedAxles: 0,
    typicalPayloadTons: 8,
  },
  {
    id: 'truck',
    label: 'Truck 6x2 (3 eixos)',
    shortLabel: 'Truck 6x2',
    axles: 3,
    avgKmPerLiter: 4.2,
    avgTruckSpeedKmh: 68,
    defaultMaintenancePerKm: 0.58,
    maxReturnSuspendedAxles: 1,
    typicalPayloadTons: 14,
  },
  {
    id: 'bitruck',
    label: 'Bitruck 8x2 (4 eixos)',
    shortLabel: 'Bitruck 8x2',
    axles: 4,
    avgKmPerLiter: 3.6,
    avgTruckSpeedKmh: 66,
    defaultMaintenancePerKm: 0.68,
    maxReturnSuspendedAxles: 1,
    typicalPayloadTons: 20,
  },
  {
    id: 'carreta-ls',
    label: 'Carreta LS (5 eixos)',
    shortLabel: 'Carreta LS',
    axles: 5,
    avgKmPerLiter: 2.8,
    avgTruckSpeedKmh: 64,
    defaultMaintenancePerKm: 0.85,
    maxReturnSuspendedAxles: 2,
    typicalPayloadTons: 27,
  },
  {
    id: 'carreta-6',
    label: 'Carreta Vanderleia (6 eixos)',
    shortLabel: 'Vanderleia 6e',
    axles: 6,
    avgKmPerLiter: 2.5,
    avgTruckSpeedKmh: 62,
    defaultMaintenancePerKm: 0.95,
    maxReturnSuspendedAxles: 3,
    typicalPayloadTons: 33,
  },
  {
    id: 'bitrem',
    label: 'Bitrem (7 eixos)',
    shortLabel: 'Bitrem 7e',
    axles: 7,
    avgKmPerLiter: 2.1,
    avgTruckSpeedKmh: 60,
    defaultMaintenancePerKm: 1.15,
    maxReturnSuspendedAxles: 3,
    typicalPayloadTons: 38,
  },
  {
    id: 'rodotrem',
    label: 'Rodotrem (9 eixos)',
    shortLabel: 'Rodotrem 9e',
    axles: 9,
    avgKmPerLiter: 1.8,
    avgTruckSpeedKmh: 58,
    defaultMaintenancePerKm: 1.35,
    maxReturnSuspendedAxles: 4,
    typicalPayloadTons: 50,
  },
] as const;

export const DEFAULT_DIESEL_PRICE_BRL = 6.19;
export const DEFAULT_PROFIT_MARGIN_PERCENT = 20;

export function getTruckFreightProfile(id: TruckFreightProfileId): TruckFreightProfile {
  return (
    TRUCK_FREIGHT_PROFILES.find((profile) => profile.id === id) ||
    TRUCK_FREIGHT_PROFILES[2]
  );
}

/**
 * Infers the closest Brazilian heavy-vehicle freight profile from an inventory listing.
 */
export function inferTruckFreightProfileId(
  truck: Pick<TruckItem, 'titulo' | 'modelo' | 'tracao' | 'perfil'>
): TruckFreightProfileId {
  const haystack = `${truck.titulo || ''} ${truck.modelo || ''} ${truck.tracao || ''} ${truck.perfil || ''}`
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

  if (/\brodotrem\b|\b9\s*eixos\b/.test(haystack)) return 'rodotrem';
  if (/\bbitrem\b|\b7\s*eixos\b/.test(haystack)) return 'bitrem';
  if (/\bvanderleia\b|\b6\s*eixos\b/.test(haystack)) return 'carreta-6';
  if (/\bcarreta\b|\b6x4\b|\bcavalo\b|\b5\s*eixos\b|\bls\b/.test(haystack)) return 'carreta-ls';
  if (/\bbitruck\b|\b8x2\b|\b8x4\b|\b4\s*eixos\b/.test(haystack)) return 'bitruck';
  if (/\btruck\b|\b6x2\b|\b3\s*eixos\b/.test(haystack)) return 'truck';
  if (/\b3\/4\b|\bvuc\b|\bhr\b|\bbongo\b|\bdaily\b|\bdelivery\b/.test(haystack)) return 'vuc-3-4';
  if (/\btoco\b|\b4x2\b/.test(haystack)) return 'toco';
  return 'truck';
}

export interface GoogleMoneyLike {
  currencyCode?: string | null;
  units?: string | number | null;
  nanos?: number | null;
}

export interface GoogleTollInfoLike {
  estimatedPrice?: GoogleMoneyLike[] | null;
}

export interface GoogleTravelAdvisoryLike {
  tollInfo?: GoogleTollInfoLike | null;
}

export interface ParsedRouteTollInfo {
  available: boolean;
  basePassengerAmount: number | null;
  currencyCode: string;
  isTollFree: boolean;
}

export function parseGoogleMoneyAmount(money?: GoogleMoneyLike | null): number | null {
  if (!money || typeof money !== 'object') return null;
  const units = Number(money.units ?? 0);
  const nanos = Number(money.nanos ?? 0);
  if (!Number.isFinite(units) || !Number.isFinite(nanos)) return null;
  const value = units + nanos / 1_000_000_000;
  return Number.isFinite(value) && value >= 0 ? Number(value.toFixed(2)) : null;
}

/**
 * Parses real-time toll fee data returned by Google Maps Routes API (`extraComputations: ['TOLLS']`).
 * Checks route-level `travelAdvisory.tollInfo` first and falls back to summing leg-level tollInfo.
 */
export function parseGoogleRouteTollInfo(
  routeAdvisory?: GoogleTravelAdvisoryLike | null,
  legAdvisories?: Array<GoogleTravelAdvisoryLike | null | undefined>,
  avoidTolls = false
): ParsedRouteTollInfo {
  if (avoidTolls) {
    return {
      available: true,
      basePassengerAmount: 0,
      currencyCode: 'BRL',
      isTollFree: true,
    };
  }

  const pickBestPrice = (prices?: GoogleMoneyLike[] | null): { amount: number; currencyCode: string } | null => {
    if (!Array.isArray(prices) || prices.length === 0) return null;
    const brlEntry = prices.find((p) => String(p?.currencyCode || '').toUpperCase() === 'BRL');
    const chosen = brlEntry || prices[0];
    const amount = parseGoogleMoneyAmount(chosen);
    if (amount === null) return null;
    return {
      amount,
      currencyCode: String(chosen?.currencyCode || 'BRL').toUpperCase(),
    };
  };

  const routePrice = pickBestPrice(routeAdvisory?.tollInfo?.estimatedPrice);
  if (routePrice !== null) {
    return {
      available: true,
      basePassengerAmount: routePrice.amount,
      currencyCode: routePrice.currencyCode,
      isTollFree: routePrice.amount === 0,
    };
  }

  if (Array.isArray(legAdvisories) && legAdvisories.length > 0) {
    let summed = 0;
    let foundAny = false;
    let currencyCode = 'BRL';
    for (const advisory of legAdvisories) {
      const legPrice = pickBestPrice(advisory?.tollInfo?.estimatedPrice);
      if (legPrice !== null) {
        summed += legPrice.amount;
        currencyCode = legPrice.currencyCode;
        foundAny = true;
      }
    }
    if (foundAny) {
      const rounded = Number(summed.toFixed(2));
      return {
        available: true,
        basePassengerAmount: rounded,
        currencyCode,
        isTollFree: rounded === 0,
      };
    }
  }

  // When Google returns travelAdvisory without tollInfo.estimatedPrice on a normal route,
  // either there are no toll plazas on the route or toll coverage is unavailable for that segment.
  return {
    available: false,
    basePassengerAmount: null,
    currencyCode: 'BRL',
    isTollFree: false,
  };
}

/**
 * Parses duration returned by Routes JS SDK (`durationMillis`, numeric seconds, or `"3600s"` string) into seconds.
 */
export function parseGoogleDurationSeconds(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
    // JS SDK durationMillis is in milliseconds; values > 100_000 are typically ms, but caller
    // should pass durationMillis / 1000 when using durationMillis explicitly.
    return Math.round(value);
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    const match = trimmed.match(/^(\d+(?:\.\d+)?)s$/i);
    if (match) {
      const parsed = Number(match[1]);
      return Number.isFinite(parsed) && parsed >= 0 ? Math.round(parsed) : 0;
    }
    const asNumber = Number(trimmed);
    if (Number.isFinite(asNumber) && asNumber >= 0) {
      return Math.round(asNumber);
    }
  }
  return 0;
}

export type FreightTollSource = 'google_realtime' | 'manual' | 'toll_free' | 'unavailable';

export interface FreightCalculationInput {
  oneWayDistanceKm: number;
  oneWayTrafficDurationSeconds: number;
  oneWayStaticDurationSeconds?: number | null;
  roundTrip: boolean;
  axles: number;
  returnSuspendedAxles?: number;
  kmPerLiter: number;
  dieselPricePerLiter: number;
  googleBasePassengerTollOneWay: number | null;
  avoidTolls?: boolean;
  manualTollOneWay?: number | null;
  maintenancePerKm?: number;
  extraExpenses?: number;
  profitMarginPercent?: number;
  avgTruckSpeedKmh?: number;
}

export interface FreightCalculationResult {
  oneWayDistanceKm: number;
  totalDistanceKm: number;
  fuelLiters: number;
  fuelCost: number;
  basePassengerTollOneWay: number | null;
  commercialAxlesOutbound: number;
  commercialAxlesReturn: number;
  outboundTollCost: number;
  returnTollCost: number;
  totalTollCost: number;
  tollSource: FreightTollSource;
  maintenanceCost: number;
  extraExpenses: number;
  totalOperationalCost: number;
  costPerKm: number;
  suggestedFreightPrice: number;
  suggestedPricePerKm: number;
  estimatedProfit: number;
  profitMarginPercent: number;
  googleTrafficDurationMinutes: number;
  trafficDelayMinutes: number;
  truckDrivingMinutes: number;
  mandatoryRestStops: number;
  mandatoryRestMinutes: number;
  truckTotalTripMinutes: number;
}

function clampNonNegative(value: number | null | undefined, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(0, value);
}

/**
 * Calculates end-to-end Brazilian commercial freight costs, diesel consumption,
 * axle-adjusted toll estimates, and heavy-truck travel duration.
 *
 * Brazilian highway toll convention (ANTT / concessionárias):
 * - Google Routes API returns the real-time passenger car (Category 1) base tariff.
 * - Dual-wheel commercial trucks pay 1x the base tariff per rolling axle on the ground.
 * - Suspended axles when returning empty are exempt under Lei 13.103/2015.
 */
export function calculateFreightEstimate(
  input: FreightCalculationInput
): FreightCalculationResult {
  const oneWayDistanceKm = clampNonNegative(input.oneWayDistanceKm);
  const totalDistanceKm = Number(
    (input.roundTrip ? oneWayDistanceKm * 2 : oneWayDistanceKm).toFixed(1)
  );

  const kmPerLiter = Math.max(0.5, clampNonNegative(input.kmPerLiter, 3.5));
  const dieselPricePerLiter = clampNonNegative(
    input.dieselPricePerLiter,
    DEFAULT_DIESEL_PRICE_BRL
  );
  const axles = Math.min(9, Math.max(2, Math.round(input.axles || 2)));
  const maxSuspended = Math.max(0, axles - 2);
  const suspendedReturn = input.roundTrip
    ? Math.min(maxSuspended, Math.max(0, Math.round(input.returnSuspendedAxles || 0)))
    : 0;
  const commercialAxlesReturn = input.roundTrip ? Math.max(2, axles - suspendedReturn) : 0;

  const fuelLiters = totalDistanceKm > 0 ? Number((totalDistanceKm / kmPerLiter).toFixed(1)) : 0;
  const fuelCost = Number((fuelLiters * dieselPricePerLiter).toFixed(2));

  let outboundTollCost = 0;
  let returnTollCost = 0;
  let tollSource: FreightTollSource = 'unavailable';

  const manualToll =
    typeof input.manualTollOneWay === 'number' &&
    Number.isFinite(input.manualTollOneWay) &&
    input.manualTollOneWay >= 0
      ? input.manualTollOneWay
      : null;

  if (manualToll !== null) {
    outboundTollCost = Number(manualToll.toFixed(2));
    if (input.roundTrip) {
      const returnRatio = axles > 0 ? commercialAxlesReturn / axles : 1;
      returnTollCost = Number((manualToll * returnRatio).toFixed(2));
    }
    tollSource = 'manual';
  } else if (input.avoidTolls) {
    outboundTollCost = 0;
    returnTollCost = 0;
    tollSource = 'toll_free';
  } else if (
    typeof input.googleBasePassengerTollOneWay === 'number' &&
    Number.isFinite(input.googleBasePassengerTollOneWay) &&
    input.googleBasePassengerTollOneWay >= 0
  ) {
    if (input.googleBasePassengerTollOneWay === 0) {
      outboundTollCost = 0;
      returnTollCost = 0;
      tollSource = 'toll_free';
    } else {
      outboundTollCost = Number((input.googleBasePassengerTollOneWay * axles).toFixed(2));
      returnTollCost = input.roundTrip
        ? Number((input.googleBasePassengerTollOneWay * commercialAxlesReturn).toFixed(2))
        : 0;
      tollSource = 'google_realtime';
    }
  }

  const totalTollCost = Number((outboundTollCost + returnTollCost).toFixed(2));
  const maintenancePerKm = clampNonNegative(input.maintenancePerKm, 0);
  const maintenanceCost = Number((totalDistanceKm * maintenancePerKm).toFixed(2));
  const extraExpenses = Number(clampNonNegative(input.extraExpenses, 0).toFixed(2));

  const totalOperationalCost = Number(
    (fuelCost + totalTollCost + maintenanceCost + extraExpenses).toFixed(2)
  );
  const costPerKm =
    totalDistanceKm > 0 ? Number((totalOperationalCost / totalDistanceKm).toFixed(2)) : 0;

  const profitMarginPercent = Math.min(200, clampNonNegative(input.profitMarginPercent, 0));
  const suggestedFreightPrice = Number(
    (totalOperationalCost * (1 + profitMarginPercent / 100)).toFixed(2)
  );
  const suggestedPricePerKm =
    totalDistanceKm > 0 ? Number((suggestedFreightPrice / totalDistanceKm).toFixed(2)) : 0;
  const estimatedProfit = Number((suggestedFreightPrice - totalOperationalCost).toFixed(2));

  // Traffic-aware time from Google Routes (total for roundTrip or one-way)
  const tripMultiplier = input.roundTrip ? 2 : 1;
  const oneWayGoogleMinutes = Math.round(clampNonNegative(input.oneWayTrafficDurationSeconds) / 60);
  const oneWayStaticMinutes =
    typeof input.oneWayStaticDurationSeconds === 'number' &&
    Number.isFinite(input.oneWayStaticDurationSeconds) &&
    input.oneWayStaticDurationSeconds > 0
      ? Math.round(input.oneWayStaticDurationSeconds / 60)
      : oneWayGoogleMinutes;

  const googleTrafficDurationMinutes = oneWayGoogleMinutes * tripMultiplier;
  const trafficDelayMinutes = Math.max(
    0,
    (oneWayGoogleMinutes - oneWayStaticMinutes) * tripMultiplier
  );

  // Realistic heavy-truck driving time (accounts for lower speed limits & climbs)
  const avgTruckSpeedKmh = Math.max(35, Math.min(90, input.avgTruckSpeedKmh || 65));
  const speedBasedMinutes =
    totalDistanceKm > 0 ? Math.round((totalDistanceKm / avgTruckSpeedKmh) * 60) : 0;
  const truckDrivingMinutes = Math.max(
    Math.round(googleTrafficDurationMinutes * 1.12),
    speedBasedMinutes + trafficDelayMinutes
  );

  // Lei do Motorista (Lei 13.103/2015): 30 min mandatory break every 5h30 (330 min) of continuous driving
  const mandatoryRestStops = Math.floor(Math.max(0, truckDrivingMinutes - 1) / 330);
  const mandatoryRestMinutes = mandatoryRestStops * 30;
  const truckTotalTripMinutes = truckDrivingMinutes + mandatoryRestMinutes;

  return {
    oneWayDistanceKm: Number(oneWayDistanceKm.toFixed(1)),
    totalDistanceKm,
    fuelLiters,
    fuelCost,
    basePassengerTollOneWay: input.googleBasePassengerTollOneWay,
    commercialAxlesOutbound: axles,
    commercialAxlesReturn,
    outboundTollCost,
    returnTollCost,
    totalTollCost,
    tollSource,
    maintenanceCost,
    extraExpenses,
    totalOperationalCost,
    costPerKm,
    suggestedFreightPrice,
    suggestedPricePerKm,
    estimatedProfit,
    profitMarginPercent,
    googleTrafficDurationMinutes,
    trafficDelayMinutes,
    truckDrivingMinutes,
    mandatoryRestStops,
    mandatoryRestMinutes,
    truckTotalTripMinutes,
  };
}

export function formatBrlCurrency(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(value) ? value : 0);
}

export function formatDurationPtBr(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes || 0));
  const hours = Math.floor(safe / 60);
  const mins = safe % 60;
  if (hours === 0) return `${mins} min`;
  if (mins === 0) return `${hours}h`;
  return `${hours}h ${mins}min`;
}

export function buildFreightQuoteSummaryText(params: {
  originLabel: string;
  destinationLabel: string;
  waypointLabel?: string;
  truckLabel: string;
  roundTrip: boolean;
  kmPerLiter: number;
  dieselPricePerLiter: number;
  result: FreightCalculationResult;
}): string {
  const { result } = params;
  const tollLine =
    result.tollSource === 'google_realtime'
      ? `Pedágio estimado (${result.commercialAxlesOutbound} eixos${params.roundTrip ? `, retorno ${result.commercialAxlesReturn} eixos` : ''}): ${formatBrlCurrency(result.totalTollCost)}`
      : result.tollSource === 'manual'
        ? `Pedágio informado: ${formatBrlCurrency(result.totalTollCost)}`
        : result.tollSource === 'toll_free'
          ? 'Pedágio: Rota sem pedágio (R$ 0,00)'
          : 'Pedágio: Não informado pela rota';

  const lines = [
    '*Cotação de Frete — Caminhões à Venda*',
    `Origem: ${params.originLabel}`,
    ...(params.waypointLabel ? [`Parada: ${params.waypointLabel}`] : []),
    `Destino: ${params.destinationLabel}`,
    `Tipo de viagem: ${params.roundTrip ? 'Ida e volta' : 'Somente ida'}`,
    `Veículo: ${params.truckLabel}`,
    `Distância total: ${result.totalDistanceKm.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} km`,
    `Tempo estimado (caminhão): ${formatDurationPtBr(result.truckTotalTripMinutes)}`,
    `Combustível (${params.kmPerLiter.toFixed(1)} km/L a ${formatBrlCurrency(params.dieselPricePerLiter)}/L): ${result.fuelLiters.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} L (${formatBrlCurrency(result.fuelCost)})`,
    tollLine,
    ...(result.maintenanceCost > 0
      ? [`Manutenção/pneus: ${formatBrlCurrency(result.maintenanceCost)}`]
      : []),
    ...(result.extraExpenses > 0
      ? [`Despesas extras: ${formatBrlCurrency(result.extraExpenses)}`]
      : []),
    `Custo operacional: ${formatBrlCurrency(result.totalOperationalCost)} (${formatBrlCurrency(result.costPerKm)}/km)`,
    `Frete sugerido (+${result.profitMarginPercent}%): ${formatBrlCurrency(result.suggestedFreightPrice)} (${formatBrlCurrency(result.suggestedPricePerKm)}/km)`,
  ];

  return lines.join('\n');
}

/**
 * Tier 2 Google Maps Platform quota exhaustion detector.
 * Returns true ONLY for real quota / rate-limit errors (429, RESOURCE_EXHAUSTED, OVER_QUERY_LIMIT, OverQuotaMapError).
 * Never triggers on normal zero-results, invalid address, or transient network errors.
 */
export function isGoogleMapsQuotaError(error: unknown): boolean {
  if (!error) return false;

  if (typeof error === 'object') {
    const record = error as Record<string, unknown>;
    const status = Number(record.status ?? record.code ?? NaN);
    if (status === 429) return true;

    const statusStr = String(record.status ?? record.code ?? '').toUpperCase();
    if (
      statusStr === 'RESOURCE_EXHAUSTED' ||
      statusStr === 'OVER_QUERY_LIMIT' ||
      statusStr === 'OVER_DAILY_LIMIT'
    ) {
      return true;
    }
  }

  const msg = error instanceof Error ? `${error.name} ${error.message}` : String(error);
  return (
    msg.includes('OverQuotaMapError') ||
    msg.includes('QuotaExceededError') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('OVER_QUERY_LIMIT') ||
    msg.includes('OVER_DAILY_LIMIT') ||
    /\b429\b/.test(msg)
  );
}
