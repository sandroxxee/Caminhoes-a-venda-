import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildListingsRouteFromSavedSearch,
  summarizeSavedSearchFilters,
  countUnreadMessagesForUser,
  getTruckMessageStatsMap,
  filterTruckThreadsForInbox,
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
