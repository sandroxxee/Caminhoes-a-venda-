import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildListingsRouteFromSavedSearch,
  summarizeSavedSearchFilters,
  countUnreadMessagesForUser,
  getTruckMessageStatsMap,
  filterTruckThreadsForInbox,
  canDeleteChatMessage,
  deleteChatMessageById,
  deleteChatMessagesByIds,
  clearConversationMessages,
  markAllMessagesReadForUser,
  resolveConversationCounterpartId,
} from './savedSearchAndChat';
import type { ChatMessage, TruckItem } from '../types';

test('buildListingsRouteFromSavedSearch and summarizeSavedSearchFilters preserve full filters', () => {
  const route = buildListingsRouteFromSavedSearch({
    id: 's-1',
    termo: 'Scania R450',
    filtros: {
      searchTerm: 'Scania R450',
      selectedCategory: 'caminhoes',
      selectedBrand: 'Scania',
      selectedState: 'PR',
      selectedTraction: '6x2',
      selectedTransmission: 'Automático',
      minYear: '2020',
      maxYear: '2024',
      abaixoFipeOnly: true,
    },
  });

  assert.ok(route.startsWith('/caminhoes?'));
  assert.ok(route.includes('q=Scania+R450'));
  assert.ok(route.includes('estado=PR'));
  assert.ok(route.includes('tracao=6x2'));
  assert.ok(route.includes('minYear=2020'));
  assert.ok(route.includes('abaixo_fipe=true'));

  const chips = summarizeSavedSearchFilters({
    id: 's-1',
    termo: 'Scania R450',
    filtros: {
      selectedCategory: 'caminhoes',
      selectedState: 'PR',
      abaixoFipeOnly: true,
    },
  });
  assert.deepEqual(chips, ['Cat: caminhoes', 'UF: PR', 'Abaixo da FIPE']);
});

test('unread counters and inbox thread filtering prioritize unread and active chats', () => {
  const messages: ChatMessage[] = [
    {
      id: 'm1',
      truck_id: 'truck-2',
      sender_id: 'u-buyer',
      receiver_id: 'user-admin-1',
      mensagem: 'Disponível?',
      created_at: '2026-02-01T10:00:00Z',
      lida: false,
    },
    {
      id: 'm2',
      truck_id: 'truck-1',
      sender_id: 'u-buyer',
      receiver_id: 'user-admin-1',
      mensagem: 'Aceita troca?',
      created_at: '2026-02-01T09:00:00Z',
      lida: true,
    },
  ];

  assert.equal(countUnreadMessagesForUser(messages, 'user-admin-1'), 1);
  assert.equal(countUnreadMessagesForUser(messages, 'u-buyer'), 0);

  const statsMap = getTruckMessageStatsMap(messages, 'user-admin-1');
  assert.equal(statsMap.get('truck-2')?.unread, 1);
  assert.equal(statsMap.get('truck-1')?.total, 1);

  const mockTrucks = [
    { id: 'truck-1' } as TruckItem,
    { id: 'truck-2' } as TruckItem,
    { id: 'truck-3' } as TruckItem,
  ];
  const activeOnly = filterTruckThreadsForInbox(mockTrucks, statsMap, true);
  assert.deepEqual(
    activeOnly.map((t) => t.id),
    ['truck-2', 'truck-1']
  );
});

test('chat deletion helpers enforce participant/admin ownership and support single, batch, and thread clear', () => {
  const messages: ChatMessage[] = [
    {
      id: 'm1',
      truck_id: 'truck-1',
      sender_id: 'u-buyer',
      receiver_id: 'u-seller',
      mensagem: 'Olá, disponível?',
      created_at: '2026-02-01T10:00:00Z',
      lida: false,
    },
    {
      id: 'm2',
      truck_id: 'truck-1',
      sender_id: 'u-seller',
      receiver_id: 'u-buyer',
      mensagem: 'Sim, está disponível!',
      created_at: '2026-02-01T10:05:00Z',
      lida: false,
    },
    {
      id: 'm3',
      truck_id: 'truck-2',
      sender_id: 'u-other',
      receiver_id: 'u-seller',
      mensagem: 'Outro interessado',
      created_at: '2026-02-01T11:00:00Z',
      lida: false,
    },
  ];

  const buyer = { id: 'u-buyer', role: 'comprador' };
  const outsider = { id: 'u-stranger', role: 'comprador' };
  const admin = { id: 'u-admin', role: 'admin' };

  // Outsider cannot delete other users' messages
  assert.equal(canDeleteChatMessage(messages[0], outsider), false);
  const blocked = deleteChatMessageById(messages, 'm1', outsider);
  assert.equal(blocked.removed, null);
  assert.equal(blocked.next.length, 3);

  // Participant can delete message in own thread
  const single = deleteChatMessageById(messages, 'm1', buyer);
  assert.equal(single.removed?.id, 'm1');
  assert.equal(single.next.length, 2);

  // Batch deletion skips unauthorized messages
  const batch = deleteChatMessagesByIds(messages, new Set(['m1', 'm3']), buyer);
  assert.equal(batch.removedCount, 1);
  assert.deepEqual(batch.next.map((m) => m.id), ['m2', 'm3']);

  // Clear conversation clears only authorized messages in that thread
  const cleared = clearConversationMessages(messages, 'truck-1', buyer);
  assert.equal(cleared.removedCount, 2);
  assert.deepEqual(cleared.next.map((m) => m.id), ['m3']);

  // Admin can delete any message
  assert.equal(canDeleteChatMessage(messages[2], admin), true);

  // Mark all read marks only messages received by that user
  const marked = markAllMessagesReadForUser(messages, 'u-seller');
  assert.equal(marked.markedCount, 2);
  assert.equal(countUnreadMessagesForUser(marked.next, 'u-seller'), 0);
  assert.equal(countUnreadMessagesForUser(marked.next, 'u-buyer'), 1);

  // Counterpart resolution replies back to buyer when seller responds on own truck
  assert.equal(
    resolveConversationCounterpartId(messages, { id: 'truck-1', user_id: 'u-seller' }, 'u-seller'),
    'u-buyer'
  );
  assert.equal(
    resolveConversationCounterpartId(messages, { id: 'truck-1', user_id: 'u-seller' }, 'u-buyer'),
    'u-seller'
  );
});

