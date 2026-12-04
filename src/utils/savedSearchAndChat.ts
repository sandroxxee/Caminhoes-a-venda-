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
  if (f.verificadoOnly) chips.push('Cadastro conferido');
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
  'Posso enviar mais detalhes e combinar uma visita presencial para conferência.',
];

export interface ChatActor {
  id: string;
  role: string;
}

export function canDeleteChatMessage(
  msg: ChatMessage,
  user: ChatActor | null | undefined
): boolean {
  if (!user) return false;
  if (user.role === 'admin') return true;
  return msg.sender_id === user.id || msg.receiver_id === user.id;
}

export function deleteChatMessageById(
  messages: readonly ChatMessage[],
  messageId: string,
  user: ChatActor | null | undefined
): { next: ChatMessage[]; removed: ChatMessage | null } {
  if (!user || !messageId) return { next: [...messages], removed: null };
  let removed: ChatMessage | null = null;
  const next: ChatMessage[] = [];
  for (const m of messages) {
    if (m.id === messageId && canDeleteChatMessage(m, user)) {
      removed = m;
      continue;
    }
    next.push(m);
  }
  return { next, removed };
}

export function deleteChatMessagesByIds(
  messages: readonly ChatMessage[],
  messageIds: ReadonlySet<string>,
  user: ChatActor | null | undefined
): { next: ChatMessage[]; removedCount: number } {
  if (!user || messageIds.size === 0) return { next: [...messages], removedCount: 0 };
  let removedCount = 0;
  const next: ChatMessage[] = [];
  for (const m of messages) {
    if (messageIds.has(m.id) && canDeleteChatMessage(m, user)) {
      removedCount += 1;
      continue;
    }
    next.push(m);
  }
  return { next, removedCount };
}

export function clearConversationMessages(
  messages: readonly ChatMessage[],
  truckId: string,
  user: ChatActor | null | undefined
): { next: ChatMessage[]; removedCount: number } {
  if (!user || !truckId) return { next: [...messages], removedCount: 0 };
  let removedCount = 0;
  const next: ChatMessage[] = [];
  for (const m of messages) {
    if (m.truck_id === truckId && canDeleteChatMessage(m, user)) {
      removedCount += 1;
      continue;
    }
    next.push(m);
  }
  return { next, removedCount };
}

export function markAllMessagesReadForUser(
  messages: readonly ChatMessage[],
  userId?: string | null
): { next: ChatMessage[]; markedCount: number } {
  if (!userId) return { next: [...messages], markedCount: 0 };
  let markedCount = 0;
  const next = messages.map((m) => {
    if (!m.lida && m.receiver_id === userId) {
      markedCount += 1;
      return { ...m, lida: true };
    }
    return m;
  });
  return { next, markedCount };
}

export function resolveConversationCounterpartId(
  messages: readonly ChatMessage[],
  truck: Pick<TruckItem, 'id' | 'user_id'>,
  currentUserId: string
): string {
  if (truck.user_id !== currentUserId) {
    return truck.user_id;
  }
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const m = messages[i];
    if (m.truck_id !== truck.id) continue;
    if (m.sender_id && m.sender_id !== currentUserId) return m.sender_id;
    if (m.receiver_id && m.receiver_id !== currentUserId) return m.receiver_id;
  }
  return truck.user_id;
}

