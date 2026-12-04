import type { TruckItem } from '../types';
import { formatBRL } from '../utils/massBroadcast';
import { inferImplementFromTruckText } from '../utils/truckSpecIcons';
import { easeInOutQuint } from './showroomVisualFx';

export type FeiraoSmartPresetId =
  | 'top-4'
  | 'abaixo-fipe'
  | 'mais-baratos'
  | 'mais-novos'
  | 'mix-categorias'
  | 'todos-filtrados';

export type FeiraoVideoTransitionId = 'fade' | 'slide-left' | 'zoom-cut' | 'wipe';
export type FeiraoVideoQualityId = 'fullhd' | 'hd';

export interface FeiraoVideoTimelineOptions {
  secondsPerTruck: number;
  includeIntroCover: boolean;
  includeOutroCta: boolean;
  transitionType: FeiraoVideoTransitionId;
  showReflections?: boolean;
}

export interface FeiraoVideoFrameState {
  phase: 'intro' | 'truck' | 'outro';
  progress: number;
  totalDurationSec: number;
  /** Index inside the selected trucks array (0..truckCount-1) */
  truckIndex: number;
  /** Next truck index during inter-truck transition */
  nextTruckIndex: number;
  /** Progress within the current phase/slide [0..1] */
  slideProgress: number;
  /** Eased transition blend [0..1] when moving between consecutive trucks */
  transitionProgress: number;
  transitionType: FeiraoVideoTransitionId;
  /** Total segments for top progress bar */
  segmentCount: number;
  segmentIndex: number;
  counterLabel: string;
}

export const FEIRAO_SMART_PRESETS: readonly {
  id: FeiraoSmartPresetId;
  label: string;
  description: string;
}[] = [
  { id: 'top-4', label: 'Top 4', description: 'Primeiros 4 anúncios em destaque' },
  { id: 'abaixo-fipe', label: 'Abaixo FIPE', description: 'Prioriza maiores descontos FIPE' },
  { id: 'mais-baratos', label: 'Menor Preço', description: 'Chama mais cliques no WhatsApp' },
  { id: 'mais-novos', label: 'Mais Novos', description: 'Anos mais recentes da frota' },
  { id: 'mix-categorias', label: 'Mix Categorias', description: '1 de cada implemento para todo público' },
  { id: 'todos-filtrados', label: 'Marcar Todos', description: 'Seleciona todos do filtro (até 12)' },
] as const;

export const MAX_FEIRAO_VIDEO_TRUCKS = 12;

export function selectTrucksBySmartPreset(
  trucks: readonly TruckItem[],
  preset: FeiraoSmartPresetId,
  limit = 4
): TruckItem[] {
  const active = trucks.filter((t) => !t.vendido);
  if (active.length === 0) return [];

  const safeLimit = Math.max(1, Math.min(MAX_FEIRAO_VIDEO_TRUCKS, limit));

  if (preset === 'todos-filtrados') {
    return active.slice(0, MAX_FEIRAO_VIDEO_TRUCKS);
  }

  if (preset === 'mais-baratos') {
    return [...active]
      .sort((a, b) => {
        const pa = a.preco > 0 ? a.preco : Number.MAX_SAFE_INTEGER;
        const pb = b.preco > 0 ? b.preco : Number.MAX_SAFE_INTEGER;
        return pa - pb;
      })
      .slice(0, safeLimit);
  }

  if (preset === 'mais-novos') {
    return [...active]
      .sort((a, b) => {
        const ya = a.ano_modelo || a.ano_fabricacao || 0;
        const yb = b.ano_modelo || b.ano_fabricacao || 0;
        if (yb !== ya) return yb - ya;
        return (b.destaque ? 1 : 0) - (a.destaque ? 1 : 0);
      })
      .slice(0, safeLimit);
  }

  if (preset === 'abaixo-fipe') {
    return [...active]
      .sort((a, b) => {
        const diffA = a.preco_fipe && a.preco > 0 ? a.preco_fipe - a.preco : a.abaixo_fipe ? 1 : -1;
        const diffB = b.preco_fipe && b.preco > 0 ? b.preco_fipe - b.preco : b.abaixo_fipe ? 1 : -1;
        if (diffB !== diffA) return diffB - diffA;
        return (b.abaixo_fipe ? 1 : 0) - (a.abaixo_fipe ? 1 : 0);
      })
      .slice(0, safeLimit);
  }

  if (preset === 'mix-categorias') {
    const picked: TruckItem[] = [];
    const seenCategories = new Set<string>();
    for (const t of active) {
      const cat = (
        t.carroceria ||
        inferImplementFromTruckText(`${t.titulo} ${t.modelo}`) ||
        t.perfil ||
        'outros'
      )
        .trim()
        .toLowerCase();
      if (!seenCategories.has(cat)) {
        seenCategories.add(cat);
        picked.push(t);
        if (picked.length >= safeLimit) return picked;
      }
    }
    for (const t of active) {
      if (picked.length >= safeLimit) break;
      if (!picked.some((p) => p.id === t.id)) picked.push(t);
    }
    return picked;
  }

  // Default 'top-4': destacados primeiro, depois com foto principal
  return [...active]
    .sort((a, b) => (b.destaque ? 1 : 0) - (a.destaque ? 1 : 0))
    .slice(0, safeLimit);
}

/**
 * Generates a crisp, ultra-readable callout pill label for each truck based on its real listing specs.
 */
export function computeSmartTruckCallout(truck: TruckItem): {
  label: string;
  tone: 'green' | 'gold' | 'blue';
} {
  if (truck.preco_fipe && truck.preco > 0 && truck.preco_fipe > truck.preco + 5000) {
    const diff = truck.preco_fipe - truck.preco;
    const compact =
      diff >= 1000 ? `R$ ${Math.round(diff / 1000)} MIL ABAIXO FIPE` : `${formatBRL(diff)} ABAIXO FIPE`;
    return { label: compact, tone: 'green' };
  }
  if (truck.abaixo_fipe) {
    return { label: 'ABAIXO DA FIPE', tone: 'green' };
  }
  const year = truck.ano_modelo || truck.ano_fabricacao || 0;
  if (year >= 2022) {
    return { label: `SEMINOVO ${year}`, tone: 'blue' };
  }
  if (truck.quilometragem > 0 && truck.quilometragem <= 180000) {
    return { label: 'BAIXA QUILOMETRAGEM', tone: 'blue' };
  }
  if (truck.destaque) {
    return { label: 'ANÚNCIO EM DESTAQUE', tone: 'gold' };
  }
  return { label: 'VEÍCULO ANUNCIADO', tone: 'gold' };
}

const INTRO_DURATION_SEC = 1.75;
const OUTRO_DURATION_SEC = 1.95;

export function computeFeiraoVideoTotalDuration(
  truckCount: number,
  options: Pick<FeiraoVideoTimelineOptions, 'secondsPerTruck' | 'includeIntroCover' | 'includeOutroCta'>
): number {
  const n = Math.max(1, Math.min(MAX_FEIRAO_VIDEO_TRUCKS, truckCount));
  const perTruck = Math.max(1.8, Math.min(6, options.secondsPerTruck || 3.2));
  const intro = options.includeIntroCover ? INTRO_DURATION_SEC : 0;
  const outro = options.includeOutroCta ? OUTRO_DURATION_SEC : 0;
  return Number((intro + n * perTruck + outro).toFixed(2));
}

/**
 * Pure timeline state calculator for animated Feirão videos with any number of marked trucks (1..12).
 */
export function computeFeiraoVideoFrameState(
  rawProgress: number,
  truckCount: number,
  options: FeiraoVideoTimelineOptions
): FeiraoVideoFrameState {
  const n = Math.max(1, Math.min(MAX_FEIRAO_VIDEO_TRUCKS, truckCount));
  const progress = Math.max(0, Math.min(1, rawProgress));
  const perTruck = Math.max(1.8, Math.min(6, options.secondsPerTruck || 3.2));
  const introDur = options.includeIntroCover ? INTRO_DURATION_SEC : 0;
  const outroDur = options.includeOutroCta ? OUTRO_DURATION_SEC : 0;
  const trucksTotalDur = n * perTruck;
  const totalDurationSec = introDur + trucksTotalDur + outroDur;
  const tSec = progress * totalDurationSec;

  const segmentCount = n + (introDur > 0 ? 1 : 0) + (outroDur > 0 ? 1 : 0);

  if (introDur > 0 && tSec < introDur) {
    return {
      phase: 'intro',
      progress,
      totalDurationSec,
      truckIndex: 0,
      nextTruckIndex: 0,
      slideProgress: Math.min(1, tSec / introDur),
      transitionProgress: 0,
      transitionType: options.transitionType,
      segmentCount,
      segmentIndex: 0,
      counterLabel: `${n} OFERTA${n === 1 ? '' : 'S'}`,
    };
  }

  if (outroDur > 0 && tSec >= introDur + trucksTotalDur) {
    const outroElapsed = tSec - (introDur + trucksTotalDur);
    return {
      phase: 'outro',
      progress,
      totalDurationSec,
      truckIndex: n - 1,
      nextTruckIndex: n - 1,
      slideProgress: Math.min(1, outroElapsed / outroDur),
      transitionProgress: 0,
      transitionType: options.transitionType,
      segmentCount,
      segmentIndex: segmentCount - 1,
      counterLabel: 'CHAME AGORA',
    };
  }

  const inTrucksSec = Math.max(0, tSec - introDur);
  const floatIdx = inTrucksSec / perTruck;
  const truckIndex = Math.min(n - 1, Math.floor(floatIdx));
  const slideProgress =
    truckIndex === n - 1 && inTrucksSec >= trucksTotalDur
      ? 1
      : Math.max(0, Math.min(1, floatIdx - truckIndex));
  const hasNext = truckIndex < n - 1;
  const nextTruckIndex = hasNext ? truckIndex + 1 : truckIndex;
  const transitionStart = 0.76;
  const transitionProgress =
    hasNext && slideProgress > transitionStart
      ? easeInOutQuint((slideProgress - transitionStart) / (1 - transitionStart))
      : 0;

  return {
    phase: 'truck',
    progress,
    totalDurationSec,
    truckIndex,
    nextTruckIndex,
    slideProgress,
    transitionProgress,
    transitionType: options.transitionType,
    segmentCount,
    segmentIndex: (introDur > 0 ? 1 : 0) + truckIndex,
    counterLabel: `OFERTA ${String(truckIndex + 1).padStart(2, '0')}/${String(n).padStart(2, '0')}`,
  };
}
