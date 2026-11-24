import type { ChatMessage, TruckItem } from '../types';

export interface SavedSearchEntry {
  id: string;
  termo: string;
  filtros: Record<string, any>;
  created_at?: string;
}

export function buildListingsRouteFromSavedSearch(search: SavedSearchEntry): string {
  const params = new URLSearchParams();
  const f = search.filtros || {};

  const queryText = typeof f.searchTerm === 'string' && f.searchTerm.trim()
    ? f.searchTerm.trim()
    : (search.termo && search.termo !== 'todos' ? search.termo.trim() : '');

  if (queryText) params.set('q', queryText);
  if (f.selectedCategory && f.selectedCategory !== 'todos') params.set('categoria', String(f.selectedCategory));
  if (f.selectedBrand && f.selectedBrand !== 'todos') params.set('marca', String(f.selectedBrand));
  if (f.selectedState && f.selectedState !== 'todos') params.set('estado', String(f.selectedState));
  if (f.selectedTraction && f.selectedTraction !== 'todos') params.set('tracao', String(f.selectedTraction));
  if (f.selectedTransmission && f.selectedTransmission !== 'todos') params.set('cambio', String(f.selectedTransmission));
  if (f.minPrice) params.set('minPrice', String(f.minPrice));
  if (f.maxPrice) params.set('maxPrice', String(f.maxPrice));
  if (f.minYear) params.set('minYear', String(f.minYear));
  if (f.maxYear) params.set('maxYear', String(f.maxYear));
  if (f.abaixoFipeOnly) params.set('abaixo_fipe', 'true');
  if (f.verificadoOnly) params.set('verificado', 'true');

  const qs = params.toString();
  return qs ? `/caminhoes?${qs}` : '/caminhoes';
}

export function summarizeSavedSearchFilters(search: SavedSearchEntry): string[] {
  const chips: string[] = [];
  const f = search.filtros || {};
  if (f.selectedCategory && f.selectedCategory !== 'todos') chips.push(`Cat: ${f.selectedCategory}`);
  if (f.selectedBrand && f.selectedBrand !== 'todos') chips.push(String(f.selectedBrand));
  if (f.selectedState && f.selectedState !== 'todos') chips.push(`UF: ${f.selectedState}`);
  if (f.selectedTraction && f.selectedTraction !== 'todos') chips.push(`Tração: ${f.selectedTraction}`);
  if (f.selectedTransmission && f.selectedTransmission !== 'todos') chips.push(`Câmbio: ${f.selectedTransmission}`);
  if (f.minYear || f.maxYear) chips.push(`Ano: ${f.minYear || '...'}–${f.maxYear || '...'}`);
  if (f.minPrice || f.maxPrice) chips.push(`Preço: ${f.minPrice || '0'}–${f.maxPrice || '∞'}`);
  if (f.abaixoFipeOnly) chips.push('Abaixo da FIPE');
  if (f.verificadoOnly) chips.push('Verificados');
  return chips;
}

export function countUnreadMessagesForUser(
  messages: readonly ChatMessage[],
  userId?: string | null
): number {
  if (!userId) return 0;
  let count = 0;
  for (const m of messages) {
    if (!m.lida && m.receiver_id === userId) {
      count += 1;
    }
  }
  return count;
}

export interface TruckMessageStat {
  total: number;
  unread: number;
  lastMessageAt: string | null;
}

export function getTruckMessageStatsMap(
  messages: readonly ChatMessage[],
  userId?: string | null
): Map<string, TruckMessageStat> {
  const map = new Map<string, TruckMessageStat>();
  for (const m of messages) {
    const prev = map.get(m.truck_id) || { total: 0, unread: 0, lastMessageAt: null };
    const isUnreadForUser = Boolean(userId && !m.lida && m.receiver_id === userId);
    const nextLast =
      !prev.lastMessageAt || m.created_at > prev.lastMessageAt ? m.created_at : prev.lastMessageAt;
    map.set(m.truck_id, {
      total: prev.total + 1,
      unread: prev.unread + (isUnreadForUser ? 1 : 0),
      lastMessageAt: nextLast,
    });
  }
  return map;
}

export function filterTruckThreadsForInbox(
  trucks: readonly TruckItem[],
  statsMap: ReadonlyMap<string, TruckMessageStat>,
  onlyWithConversations: boolean
): TruckItem[] {
  const list = onlyWithConversations
    ? trucks.filter((t) => (statsMap.get(t.id)?.total || 0) > 0)
    : [...trucks];

  return list.sort((a, b) => {
    const statA = statsMap.get(a.id);
    const statB = statsMap.get(b.id);
    const unreadDiff = (statB?.unread || 0) - (statA?.unread || 0);
    if (unreadDiff !== 0) return unreadDiff;
    const totalDiff = (statB?.total || 0) - (statA?.total || 0);
    if (totalDiff !== 0) return totalDiff;
    return 0;
  });
}

export const COMMERCIAL_QUICK_REPLIES: readonly string[] = [
  'Olá! Este veículo ainda está disponível para negociação?',
  'Aceita caminhão ou carreta de menor valor na troca?',
  'Qual o menor valor para pagamento à vista ou via financiamento?',
  'Consigo agendar uma visita presencial e vistoria cautelar?',
  'Veículo com documentação em dia, único dono e histórico de revisões!',
];
