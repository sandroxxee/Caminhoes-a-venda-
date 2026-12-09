import type { CategoriaVeiculo, TruckItem } from '../types';
import { VEHICLE_CATEGORIES } from '../data/vehicleCatalog';

export interface CategoryCountMap {
  todos: number;
  [categoryId: string]: number;
}

/**
 * Computes exact inventory counts grouped by vehicle category for a given subset of trucks.
 */
export function computeCategoryInventoryCounts(trucks: readonly TruckItem[]): CategoryCountMap {
  const counts: CategoryCountMap = { todos: trucks.length };
  for (const cat of VEHICLE_CATEGORIES) {
    counts[cat.id] = 0;
  }
  for (const truck of trucks) {
    if (truck.perfil && truck.perfil in counts) {
      counts[truck.perfil] += 1;
    }
  }
  return counts;
}

/**
 * Filters truck items by category ('todos' or specific vehicle category).
 */
export function filterTrucksByCategory(
  trucks: readonly TruckItem[],
  selectedCategory: 'todos' | CategoriaVeiculo
): TruckItem[] {
  if (selectedCategory === 'todos') {
    return [...trucks];
  }
  return trucks.filter((t) => t.perfil === selectedCategory);
}

/**
 * Returns human-readable label for a vehicle category.
 */
export function getCategoryDisplayLabel(category?: string | null): string {
  if (!category) return 'Veículo';
  const match = VEHICLE_CATEGORIES.find((c) => c.id === category);
  return match?.label || 'Veículo';
}
