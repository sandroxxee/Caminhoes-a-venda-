import type { TruckItem } from '../types';
import { getEffectiveNegotiationStatus } from './truckEdit';

export interface TruckSpecCell {
  key: string;
  label: string;
  shortLabel: string;
  value: string;
}

export interface MobileQuickHighlight {
  key: string;
  label: string;
  value: string;
}

export interface MobileStatusItem {
  key: string;
  label: string;
  tone: 'amber' | 'blue' | 'emerald' | 'sky' | 'red';
}

export interface MobileDescriptionPreview {
  text: string;
  isTruncated: boolean;
}

export const CATEGORY_DISPLAY_LABELS: Record<string, string> = {
  caminhoes: 'Caminhões',
  carretas: 'Carretas',
  implementos: 'Implementos',
  maquinas: 'Máquinas Pesadas',
  agricola: 'Agrícola',
  onibus: 'Ônibus',
  utilitarios: 'Utilitários',
  pecas: 'Peças',
  acessorios: 'Acessórios',
};

export function cleanSpecDisplayValue(v?: string | null): string {
  if (!v || typeof v !== 'string') return '';
  const trimmed = v.trim();
  if (/^(n[aã]o\s+informad[oa]|sem\s+informa[cç][aã]o|novo\s*\/\s*zero|-|n\/a)$/i.test(trimmed)) {
    return '';
  }
  return trimmed;
}

export function buildTruckSpecCells(truck: TruckItem): {
  specCells: TruckSpecCell[];
  hasUsageMetric: boolean;
  isHourMeterCategory: boolean;
  isPartsCategory: boolean;
} {
  const brandModel = `${cleanSpecDisplayValue(truck.marca)} ${cleanSpecDisplayValue(truck.modelo)}`.trim();
  const categoryLabel = truck.perfil
    ? CATEGORY_DISPLAY_LABELS[truck.perfil] || cleanSpecDisplayValue(truck.perfil)
    : '';
  const isHourMeterCategory = truck.perfil === 'maquinas' || truck.perfil === 'agricola';
  const isPartsCategory = truck.perfil === 'pecas';
  const hasUsageMetric = Number.isFinite(truck.quilometragem) && truck.quilometragem > 0;
  const carroceria = cleanSpecDisplayValue(truck.carroceria);
  const tracao = cleanSpecDisplayValue(truck.tracao);
  const cambio = cleanSpecDisplayValue(truck.cambio);
  const motor = cleanSpecDisplayValue(truck.motor);
  const combustivel = cleanSpecDisplayValue(truck.combustivel);
  const cor = cleanSpecDisplayValue(truck.cor);
  const localizacao = [cleanSpecDisplayValue(truck.cidade), cleanSpecDisplayValue(truck.estado)]
    .filter(Boolean)
    .join('/');

  const rawCells: Array<TruckSpecCell | null> = [
    brandModel ? { key: 'brandModel', label: 'Marca / Modelo', shortLabel: 'Modelo', value: brandModel } : null,
    categoryLabel ? { key: 'category', label: 'Categoria', shortLabel: 'Categoria', value: categoryLabel } : null,
    truck.ano_fabricacao || truck.ano_modelo
      ? {
          key: 'year',
          label: 'Ano Fab/Mod',
          shortLabel: 'Ano',
          value: `${truck.ano_fabricacao || truck.ano_modelo}/${truck.ano_modelo || truck.ano_fabricacao}`,
        }
      : null,
    hasUsageMetric
      ? {
          key: 'usage',
          label: isHourMeterCategory ? 'Horímetro' : 'Quilometragem',
          shortLabel: isHourMeterCategory ? 'Horas' : 'KM',
          value: `${Math.round(truck.quilometragem).toLocaleString('pt-BR')} ${isHourMeterCategory ? 'h' : 'km'}`,
        }
      : null,
    carroceria
      ? {
          key: 'body',
          label: isPartsCategory ? 'Tipo / Aplicação' : 'Carroceria',
          shortLabel: isPartsCategory ? 'Aplicação' : 'Carroceria',
          value: carroceria,
        }
      : null,
    tracao && !(isPartsCategory && tracao.toLowerCase() === 'não se aplica')
      ? {
          key: 'traction',
          label: isPartsCategory ? 'Procedência / Condição' : 'Tração',
          shortLabel: isPartsCategory ? 'Condição' : 'Tração',
          value: tracao,
        }
      : null,
    cambio ? { key: 'transmission', label: 'Transmissão / Câmbio', shortLabel: 'Câmbio', value: cambio } : null,
    motor ? { key: 'engine', label: 'Potência / Motor', shortLabel: 'Motor', value: motor } : null,
    combustivel ? { key: 'fuel', label: 'Combustível', shortLabel: 'Combustível', value: combustivel } : null,
    cor ? { key: 'color', label: 'Cor', shortLabel: 'Cor', value: cor } : null,
    localizacao ? { key: 'location', label: 'Localização', shortLabel: 'Local', value: localizacao } : null,
  ];

  return {
    specCells: rawCells.filter((item): item is TruckSpecCell => item !== null),
    hasUsageMetric,
    isHourMeterCategory,
    isPartsCategory,
  };
}

/**
 * Selects up to 4 high-signal buyer facts for the mobile above-the-fold summary strip:
 * Ano, Quilometragem/Horímetro, Tração (or Carroceria/Categoria fallback), and Localização.
 */
export function buildMobileQuickHighlights(truck: TruckItem): MobileQuickHighlight[] {
  const { specCells, hasUsageMetric, isHourMeterCategory, isPartsCategory } = buildTruckSpecCells(truck);
  const byKey = new Map(specCells.map((cell) => [cell.key, cell]));
  const result: MobileQuickHighlight[] = [];
  const usedKeys = new Set<string>();

  const pushIfPresent = (key: string, customLabel?: string) => {
    const cell = byKey.get(key);
    if (!cell || usedKeys.has(key) || result.length >= 4) return;
    usedKeys.add(key);
    result.push({
      key: cell.key,
      label: customLabel || cell.shortLabel,
      value: cell.value,
    });
  };

  pushIfPresent('year', 'Ano');

  if (hasUsageMetric) {
    pushIfPresent('usage', isHourMeterCategory ? 'Horas' : 'KM');
  } else if (!isPartsCategory) {
    result.push({
      key: 'usage-consult',
      label: isHourMeterCategory ? 'Horas' : 'KM',
      value: 'Sob consulta',
    });
  }

  pushIfPresent('traction');
  if (result.length < 3) {
    pushIfPresent('body');
  }

  pushIfPresent('location', 'Local');

  // Fill any remaining slot up to 4 with next informative spec
  const fallbackOrder = ['body', 'fuel', 'engine', 'transmission', 'category'];
  for (const key of fallbackOrder) {
    if (result.length >= 4) break;
    pushIfPresent(key);
  }

  return result.slice(0, 4);
}

/**
 * Produces quiet, unboxed semantic status indicators for the mobile listing header.
 */
export function buildMobileStatusMeta(truck: TruckItem): MobileStatusItem[] {
  const items: MobileStatusItem[] = [];
  const negotiationStatus = getEffectiveNegotiationStatus(truck);

  if (negotiationStatus === 'vendido') {
    items.push({ key: 'vendido', label: 'Vendido', tone: 'red' });
  } else if (negotiationStatus === 'reservado') {
    items.push({ key: 'reservado', label: 'Reservado', tone: 'amber' });
  } else if (negotiationStatus === 'em_negociacao') {
    items.push({ key: 'em_negociacao', label: 'Em negociação', tone: 'sky' });
  }

  if (truck.destaque) {
    items.push({ key: 'destaque', label: 'Destaque', tone: 'amber' });
  }
  if (truck.verificado) {
    items.push({ key: 'verificado', label: 'Cadastro conferido', tone: 'blue' });
  }
  if (truck.abaixo_fipe) {
    items.push({ key: 'abaixo_fipe', label: 'Abaixo da FIPE', tone: 'emerald' });
  }

  return items;
}

/**
 * Computes a clean compact description preview for mobile without mid-word clipping.
 */
export function getMobileDescriptionPreview(
  descricao: string | null | undefined,
  maxChars = 220,
  maxLines = 5
): MobileDescriptionPreview {
  const normalized = (descricao || '').trim();
  if (!normalized) {
    return { text: '', isTruncated: false };
  }

  const lines = normalized.split(/\r?\n/);
  const overLines = lines.length > maxLines;
  const lineCapped = overLines ? lines.slice(0, maxLines).join('\n') : normalized;

  if (lineCapped.length <= maxChars && !overLines) {
    return { text: normalized, isTruncated: false };
  }

  if (lineCapped.length <= maxChars && overLines) {
    return { text: `${lineCapped.trimEnd()}…`, isTruncated: true };
  }

  const slice = lineCapped.slice(0, maxChars);
  const lastSpace = slice.lastIndexOf(' ');
  const cleanCut = lastSpace > maxChars * 0.65 ? slice.slice(0, lastSpace) : slice;
  return {
    text: `${cleanCut.trimEnd()}…`,
    isTruncated: true,
  };
}
