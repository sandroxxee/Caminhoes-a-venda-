import test from 'node:test';
import assert from 'node:assert/strict';
import type { ChatMessage, TruckItem, UserProfile } from '../types';
import type { PriceDropAlert } from './priceAlerts';
import { buildUserNotifications, countUnreadUserNotifications } from './userNotifications';

const buyer: UserProfile = {
  id: 'u-buyer',
  email: 'comprador@teste.com',
  nome: 'Carlos Silva',
  telefone: '',
  role: 'comprador',
  ativo: true,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
};

const seller: UserProfile = {
  id: 'u-seller',
  email: 'vendedor@teste.com',
  nome: 'Revenda Sul',
  telefone: '(41) 99999-1111',
  role: 'vendedor',
  ativo: true,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
};

const sampleTruck = {
  id: 'truck-1',
  user_id: 'u-seller',
  titulo: 'Scania R450 Highline 6x2',
  preco: 620000,
  status_publicacao: 'pendente',
  vendido: false,
  reservado: false,
  created_at: '2026-02-01T10:00:00Z',
} as TruckItem;

test('buildUserNotifications aggregates unread messages and price alerts for buyer', () => {
  const messages: ChatMessage[] = [
    {
      id: 'm1',
      truck_id: 'truck-1',
      sender_id: 'u-seller',
      receiver_id: 'u-buyer',
      mensagem: 'Olá, o caminhão ainda está disponível.',
      created_at: '2026-02-02T12:00:00Z',
      lida: false,
    },
  ];
  const priceAlerts: PriceDropAlert[] = [
    {
      id: 'pa-1',
      truck_id: 'truck-1',
      titulo: 'Scania R450 Highline 6x2',
      previous_preco: 650000,
      new_preco: 620000,
      baseline_preco: 650000,
      drop_amount: 30000,
      drop_percent: 5,
      created_at: '2026-02-03T12:00:00Z',
      read: false,
    },
  ];

  const items = buildUserNotifications({
    currentUser: buyer,
    chatMessages: messages,
    priceAlerts,
    trucks: [sampleTruck],
    users: [buyer, seller],
  });

  assert.equal(items.length, 2);
  assert.equal(countUnreadUserNotifications(items), 2);
  assert.equal(items[0].category, 'preco');
  assert.equal(items[1].category, 'mensagem');
  assert.equal(items[1].actionRoute, '/painel/mensagens');
});

test('buildUserNotifications surfaces pending listing moderation alert for seller and respects locallyReadIds', () => {
  const items = buildUserNotifications({
    currentUser: seller,
    chatMessages: [],
    priceAlerts: [],
    trucks: [sampleTruck],
  });

  assert.equal(items.length, 1);
  assert.equal(items[0].category, 'anuncio');
  assert.equal(items[0].read, false);
  assert.equal(countUnreadUserNotifications(items), 1);

  const afterRead = buildUserNotifications({
    currentUser: seller,
    chatMessages: [],
    priceAlerts: [],
    trucks: [sampleTruck],
    locallyReadIds: new Set([items[0].id]),
  });
  assert.equal(countUnreadUserNotifications(afterRead), 0);
});

test('buildUserNotifications notifies seller when an active approved listing has blank specifications', () => {
  const approvedIncompleteTruck = {
    ...sampleTruck,
    id: 'truck-vw-26260',
    titulo: 'Volkswagen 26260',
    marca: 'Volkswagen',
    modelo: '26260',
    perfil: 'caminhoes',
    carroceria: 'Cavalo mecânico',
    tracao: '4x2',
    cambio: '',
    motor: '',
    cor: '',
    quilometragem: 0,
    imagens: [{ id: 'img-1', image_url: 'https://example.com/foto.jpg', principal: true, ordem: 1 }],
    status_publicacao: 'aprovado',
  } as TruckItem;

  const items = buildUserNotifications({
    currentUser: seller,
    chatMessages: [],
    priceAlerts: [],
    trucks: [approvedIncompleteTruck],
  });

  assert.equal(items.length, 1);
  assert.equal(items[0].category, 'anuncio');
  assert.equal(items[0].read, false);
  assert.equal(items[0].title.includes('Complete seu anúncio'), true);
  assert.equal(items[0].description.includes('Transmissão / Câmbio'), true);
  assert.equal(items[0].description.includes('Potência'), true);
});

