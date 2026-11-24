import type { CategoriaVeiculo, TruckItem } from '../types';
import { ALL_BRAZIL_UFS } from './listingDescriptionParser';

export type BrazilRegionName = 'Sul' | 'Sudeste' | 'Centro-Oeste' | 'Nordeste' | 'Norte';

export const BRAZIL_REGIONS: readonly BrazilRegionName[] = [
  'Sul',
  'Sudeste',
  'Centro-Oeste',
  'Nordeste',
  'Norte',
];

export const UF_TO_REGION: Record<string, BrazilRegionName> = {
  PR: 'Sul',
  RS: 'Sul',
  SC: 'Sul',
  ES: 'Sudeste',
  MG: 'Sudeste',
  RJ: 'Sudeste',
  SP: 'Sudeste',
  DF: 'Centro-Oeste',
  GO: 'Centro-Oeste',
  MS: 'Centro-Oeste',
  MT: 'Centro-Oeste',
  AL: 'Nordeste',
  BA: 'Nordeste',
  CE: 'Nordeste',
  MA: 'Nordeste',
  PB: 'Nordeste',
  PE: 'Nordeste',
  PI: 'Nordeste',
  RN: 'Nordeste',
  SE: 'Nordeste',
  AC: 'Norte',
  AM: 'Norte',
  AP: 'Norte',
  PA: 'Norte',
  RO: 'Norte',
  RR: 'Norte',
  TO: 'Norte',
};

export interface UfInventoryStat {
  uf: string;
  name: string;
  region: BrazilRegionName;
  count: number;
  minPrice: number | null;
  avgPrice: number | null;
  cities: string[];
}

export interface RegionInventoryStat {
  region: BrazilRegionName;
  count: number;
  minPrice: number | null;
  avgPrice: number | null;
  ufs: UfInventoryStat[];
}

export interface RegionalInventorySummary {
  totalVehicles: number;
  activeUfsCount: number;
  filteredTrucks: TruckItem[];
  ufStats: UfInventoryStat[];
  regionStats: RegionInventoryStat[];
}

export interface RegionalFilterOptions {
  category?: CategoriaVeiculo | 'todos';
  searchTerm?: string;
  selectedRegion?: BrazilRegionName | 'todas';
  selectedUf?: string;
}

export function computeUfInventoryStats(
  trucks: readonly TruckItem[],
  filters: RegionalFilterOptions = {}
): RegionalInventorySummary {
  const category = filters.category || 'todos';
  const query = (filters.searchTerm || '').trim().toLowerCase();
  const selectedRegion = filters.selectedRegion || 'todas';
  const selectedUf = (filters.selectedUf || '').trim().toUpperCase();

  // Base trucks filtered only by publication status, category, and search query
  // so the UF & Region map counts remain accurate even while a specific UF is selected.
  const baseMatchingTrucks = trucks.filter((t) => {
    if (t.status_publicacao !== 'aprovado' || t.vendido) return false;
    if (category !== 'todos' && t.perfil !== category) return false;
    if (query) {
      const hay = `${t.titulo} ${t.marca} ${t.modelo} ${t.cidade} ${t.estado}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });

  const groupedByUf = new Map<string, TruckItem[]>();
  for (const t of baseMatchingTrucks) {
    const uf = (t.estado || '').trim().toUpperCase();
    if (!uf) continue;
    const list = groupedByUf.get(uf);
    if (list) list.push(t);
    else groupedByUf.set(uf, [t]);
  }

  const ufStats: UfInventoryStat[] = ALL_BRAZIL_UFS.map(({ uf, name }) => {
    const region = UF_TO_REGION[uf] || 'Sudeste';
    const items = groupedByUf.get(uf) || [];
    if (items.length === 0) {
      return {
        uf,
        name,
        region,
        count: 0,
        minPrice: null,
        avgPrice: null,
        cities: [],
      };
    }

    let minPrice = items[0].preco;
    let sum = 0;
    const citySet = new Set<string>();
    for (const item of items) {
      if (item.preco < minPrice) minPrice = item.preco;
      sum += item.preco;
      if (item.cidade) citySet.add(item.cidade);
    }

    return {
      uf,
      name,
      region,
      count: items.length,
      minPrice,
      avgPrice: Math.round(sum / items.length),
      cities: Array.from(citySet),
    };
  });

  const regionStats: RegionInventoryStat[] = BRAZIL_REGIONS.map((region) => {
    const regionUfs = ufStats.filter((u) => u.region === region);
    const regionTrucks = baseMatchingTrucks.filter(
      (t) => UF_TO_REGION[(t.estado || '').toUpperCase()] === region
    );

    if (regionTrucks.length === 0) {
      return {
        region,
        count: 0,
        minPrice: null,
        avgPrice: null,
        ufs: regionUfs,
      };
    }

    let minPrice = regionTrucks[0].preco;
    let sum = 0;
    for (const item of regionTrucks) {
      if (item.preco < minPrice) minPrice = item.preco;
      sum += item.preco;
    }

    return {
      region,
      count: regionTrucks.length,
      minPrice,
      avgPrice: Math.round(sum / regionTrucks.length),
      ufs: regionUfs,
    };
  });

  const filteredTrucks = baseMatchingTrucks.filter((t) => {
    const uf = (t.estado || '').trim().toUpperCase();
    if (selectedUf && selectedUf !== 'TODOS' && uf !== selectedUf) return false;
    if (selectedRegion !== 'todas' && UF_TO_REGION[uf] !== selectedRegion) return false;
    return true;
  });

  const activeUfsCount = ufStats.filter((u) => u.count > 0).length;

  return {
    totalVehicles: baseMatchingTrucks.length,
    activeUfsCount,
    filteredTrucks,
    ufStats,
    regionStats,
  };
}
