import type { TruckItem } from '../types';

export interface PriceWatchItem {
  truck_id: string;
  titulo: string;
  baseline_preco: number;
  last_seen_preco: number;
  created_at: string;
  updated_at: string;
}

export interface PriceDropAlert {
  id: string;
  truck_id: string;
  titulo: string;
  previous_preco: number;
  new_preco: number;
  baseline_preco: number;
  drop_amount: number;
  drop_percent: number;
  created_at: string;
  read: boolean;
}

export interface TruckPriceMonitorSummary {
  isWatched: boolean;
  watch: PriceWatchItem | null;
  latestAlert: PriceDropAlert | null;
  unreadAlertCount: number;
  totalSavingsFromBaseline: number;
  totalSavingsPercentFromBaseline: number;
}

export function calculatePriceDrop(
  previousPrice: number,
  newPrice: number
): { dropAmount: number; dropPercent: number } {
  if (
    !Number.isFinite(previousPrice) ||
    !Number.isFinite(newPrice) ||
    previousPrice <= 0 ||
    newPrice <= 0 ||
    newPrice >= previousPrice
  ) {
    return { dropAmount: 0, dropPercent: 0 };
  }
  const dropAmount = Math.round(previousPrice - newPrice);
  const dropPercent = Math.round(((previousPrice - newPrice) / previousPrice) * 1000) / 10;
  return { dropAmount, dropPercent };
}

export function togglePriceWatchList(
  watches: readonly PriceWatchItem[],
  truck: Pick<TruckItem, 'id' | 'titulo' | 'preco'>,
  nowIso: string = new Date().toISOString(),
  maxWatches = 50
): { watches: PriceWatchItem[]; action: 'added' | 'removed' } {
  const existing = watches.some((w) => w.truck_id === truck.id);
  if (existing) {
    return {
      watches: watches.filter((w) => w.truck_id !== truck.id),
      action: 'removed',
    };
  }

  const safePrice = Number.isFinite(truck.preco) && truck.preco > 0 ? truck.preco : 0;
  const newWatch: PriceWatchItem = {
    truck_id: truck.id,
    titulo: truck.titulo,
    baseline_preco: safePrice,
    last_seen_preco: safePrice,
    created_at: nowIso,
    updated_at: nowIso,
  };

  return {
    watches: [newWatch, ...watches].slice(0, maxWatches),
    action: 'added',
  };
}

/**
 * Compares monitored trucks against current catalog prices.
 * Emits a new PriceDropAlert whenever a monitored truck's price decreases
 * below its last_seen_preco, and updates last_seen_preco to avoid duplicate alerts.
 */
export function reconcilePriceWatchesWithCatalog({
  watches,
  existingAlerts,
  trucks,
  nowIso = new Date().toISOString(),
  maxAlerts = 50,
}: {
  watches: readonly PriceWatchItem[];
  existingAlerts: readonly PriceDropAlert[];
  trucks: readonly Pick<TruckItem, 'id' | 'titulo' | 'preco'>[];
  nowIso?: string;
  maxAlerts?: number;
}): {
  watches: PriceWatchItem[];
  alerts: PriceDropAlert[];
  newlyTriggered: PriceDropAlert[];
  changed: boolean;
} {
  if (watches.length === 0 || trucks.length === 0) {
    return {
      watches: watches as PriceWatchItem[],
      alerts: existingAlerts as PriceDropAlert[],
      newlyTriggered: [],
      changed: false,
    };
  }

  const truckMap = new Map<string, Pick<TruckItem, 'id' | 'titulo' | 'preco'>>();
  for (const t of trucks) {
    truckMap.set(t.id, t);
  }

  let watchesChanged = false;
  const newlyTriggered: PriceDropAlert[] = [];

  const nextWatches = watches.map((watch) => {
    const liveTruck = truckMap.get(watch.truck_id);
    if (!liveTruck || !Number.isFinite(liveTruck.preco) || liveTruck.preco <= 0) {
      return watch;
    }

    if (liveTruck.preco < watch.last_seen_preco) {
      const { dropAmount, dropPercent } = calculatePriceDrop(
        watch.last_seen_preco,
        liveTruck.preco
      );
      if (dropAmount > 0) {
        watchesChanged = true;
        newlyTriggered.push({
          id: `pa-${liveTruck.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          truck_id: liveTruck.id,
          titulo: liveTruck.titulo || watch.titulo,
          previous_preco: watch.last_seen_preco,
          new_preco: liveTruck.preco,
          baseline_preco: watch.baseline_preco,
          drop_amount: dropAmount,
          drop_percent: dropPercent,
          created_at: nowIso,
          read: false,
        });
        return {
          ...watch,
          titulo: liveTruck.titulo || watch.titulo,
          last_seen_preco: liveTruck.preco,
          updated_at: nowIso,
        };
      }
    }

    if (liveTruck.preco > watch.last_seen_preco || liveTruck.titulo !== watch.titulo) {
      watchesChanged = true;
      return {
        ...watch,
        titulo: liveTruck.titulo || watch.titulo,
        last_seen_preco: liveTruck.preco,
        updated_at: nowIso,
      };
    }

    return watch;
  });

  if (!watchesChanged && newlyTriggered.length === 0) {
    return {
      watches: watches as PriceWatchItem[],
      alerts: existingAlerts as PriceDropAlert[],
      newlyTriggered: [],
      changed: false,
    };
  }

  const nextAlerts =
    newlyTriggered.length > 0
      ? [...newlyTriggered, ...existingAlerts].slice(0, maxAlerts)
      : (existingAlerts as PriceDropAlert[]);

  return {
    watches: nextWatches,
    alerts: nextAlerts,
    newlyTriggered,
    changed: true,
  };
}

export function markPriceAlertRead(
  alerts: readonly PriceDropAlert[],
  alertId: string
): PriceDropAlert[] {
  let changed = false;
  const next = alerts.map((a) => {
    if (a.id === alertId && !a.read) {
      changed = true;
      return { ...a, read: true };
    }
    return a;
  });
  return changed ? next : (alerts as PriceDropAlert[]);
}

export function markAllPriceAlertsRead(alerts: readonly PriceDropAlert[]): PriceDropAlert[] {
  let changed = false;
  const next = alerts.map((a) => {
    if (!a.read) {
      changed = true;
      return { ...a, read: true };
    }
    return a;
  });
  return changed ? next : (alerts as PriceDropAlert[]);
}

export function dismissPriceAlert(
  alerts: readonly PriceDropAlert[],
  alertId: string
): PriceDropAlert[] {
  return alerts.filter((a) => a.id !== alertId);
}

export function getUnreadPriceAlertsCount(alerts: readonly PriceDropAlert[]): number {
  let count = 0;
  for (const a of alerts) {
    if (!a.read) count += 1;
  }
  return count;
}

export function getTruckPriceMonitorSummary(
  truckId: string,
  currentPrice: number,
  watches: readonly PriceWatchItem[],
  alerts: readonly PriceDropAlert[]
): TruckPriceMonitorSummary {
  const watch = watches.find((w) => w.truck_id === truckId) || null;
  const truckAlerts = alerts.filter((a) => a.truck_id === truckId);
  const latestAlert = truckAlerts[0] || null;
  const unreadAlertCount = truckAlerts.filter((a) => !a.read).length;

  const baseline = watch?.baseline_preco ?? latestAlert?.baseline_preco ?? 0;
  const { dropAmount, dropPercent } =
    baseline > 0 && currentPrice > 0 && currentPrice < baseline
      ? calculatePriceDrop(baseline, currentPrice)
      : { dropAmount: 0, dropPercent: 0 };

  return {
    isWatched: Boolean(watch),
    watch,
    latestAlert,
    unreadAlertCount,
    totalSavingsFromBaseline: dropAmount,
    totalSavingsPercentFromBaseline: dropPercent,
  };
}
