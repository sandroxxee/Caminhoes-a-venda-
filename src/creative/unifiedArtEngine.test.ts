import test from 'node:test';
import assert from 'node:assert/strict';
import type { TruckItem, UserProfile } from '../types';
import {
  buildDefaultCreativeConfig,
} from '../utils/socialCreativeStudio';
import {
  CINEMATIC_COLOR_GRADES,
  UNIFIED_ART_PROFILES,
  applyUnifiedArtProfile,
  resolveUnifiedArtPipeline,
} from './unifiedArtEngine';
import {
  canUserManageTruckMedia,
  filterOwnedOrAdminTrucks,
} from '../utils/truckEdit';

const SAMPLE_TRUCK: TruckItem = {
  id: 'trk-owner-1',
  user_id: 'seller-owner-1',
  titulo: 'Scania R450 Highline 6x2',
  marca: 'Scania',
  modelo: 'R450',
  ano_fabricacao: 2022,
  ano_modelo: 2023,
  preco: 685000,
  quilometragem: 148000,
  cidade: 'Curitiba',
  estado: 'PR',
  tracao: '6x2',
  carroceria: 'Cavalo Mecânico',
  perfil: 'caminhoes',
  combustivel: 'Diesel',
  cambio: 'Automatizado',
  descricao: 'Único dono, revisões em concessionária.',
  whatsapp: '5541999887766',
  destaque: true,
  verificado: true,
  abaixo_fipe: false,
  vendido: false,
  reservado: false,
  status: 'ativo',
  status_publicacao: 'aprovado',
  status_negociacao: 'disponivel',
  views: 42,
  visualizacoes: 42,
  cliques_whatsapp: 8,
  created_at: '2026-01-10T10:00:00Z',
  updated_at: '2026-01-10T10:00:00Z',
  imagens: [
    {
      id: 'img-1',
      image_url: 'https://example.com/truck1.jpg',
      principal: true,
      ordem: 1,
    },
  ],
};

test('resolveUnifiedArtPipeline integrates composition, cinematic color grading, and showroom reflections', () => {
  const config = buildDefaultCreativeConfig(SAMPLE_TRUCK);
  const pipeline = resolveUnifiedArtPipeline(config);

  assert.equal(pipeline.profileId, 'showroom-cinema');
  assert.equal(pipeline.colorGrade.id, 'showroom');
  assert.equal(pipeline.reflectionMode, 'showroom');
  assert.equal(pipeline.hasActiveReflections, true);
  assert.equal(pipeline.hasActiveColorGrade, true);
  assert.match(pipeline.combinedCssFilter, /brightness/);
  assert.equal(pipeline.summaryBadge, 'Showroom · Reflexo Showroom');
});

test('applyUnifiedArtProfile coordinates theme, color grade, reflections, and visibility in 1 click', () => {
  const base = buildDefaultCreativeConfig(SAMPLE_TRUCK);

  for (const profile of UNIFIED_ART_PROFILES) {
    const updated = applyUnifiedArtProfile(base, profile.id);
    const resolved = resolveUnifiedArtPipeline(updated);
    assert.equal(resolved.profileId, profile.id);
    assert.equal(updated.theme, profile.theme);
    assert.equal(updated.cinematicColorGrade, profile.colorGrade);
    assert.equal(updated.reflectionMode, profile.reflectionMode);
    assert.equal(updated.reelsShowReflections, profile.reflectionMode !== 'off');
  }
});

test('CINEMATIC_COLOR_GRADES covers all 6 grades and disables reflections cleanly when mode is off', () => {
  assert.equal(CINEMATIC_COLOR_GRADES.length, 6);
  const base = buildDefaultCreativeConfig(SAMPLE_TRUCK);
  const noReflections = resolveUnifiedArtPipeline({
    ...base,
    cinematicColorGrade: 'cinema-quente',
    reflectionMode: 'off',
  });
  assert.equal(noReflections.hasActiveReflections, false);
  assert.equal(noReflections.colorGrade.id, 'cinema-quente');
  assert.match(noReflections.combinedCssFilter, /sepia/);
});

test('canUserManageTruckMedia strictly blocks accounts that did not create the listing', () => {
  const ownerSeller: UserProfile = {
    id: 'seller-owner-1',
    nome: 'Dono do Anúncio',
    email: 'dono@teste.com',
    telefone: '41999887766',
    role: 'vendedor',
    ativo: true,
    created_at: '2026-01-01',
    updated_at: '2026-01-01',
  };
  const otherSeller: UserProfile = {
    id: 'seller-other-2',
    nome: 'Outro Vendedor',
    email: 'outro@teste.com',
    telefone: '11988887777',
    role: 'revenda',
    ativo: true,
    created_at: '2026-01-01',
    updated_at: '2026-01-01',
  };
  const buyerUser: UserProfile = {
    id: 'buyer-3',
    nome: 'Comprador',
    email: 'comprador@teste.com',
    telefone: '11977776666',
    role: 'comprador',
    ativo: true,
    created_at: '2026-01-01',
    updated_at: '2026-01-01',
  };
  const adminUser: UserProfile = {
    id: 'admin-1',
    nome: 'Admin',
    email: 'admin@teste.com',
    telefone: '11966665555',
    role: 'admin',
    ativo: true,
    created_at: '2026-01-01',
    updated_at: '2026-01-01',
  };

  // Creator/owner can manage media
  assert.equal(canUserManageTruckMedia(SAMPLE_TRUCK, ownerSeller, 'vendedor'), true);
  // Active admin can manage media
  assert.equal(canUserManageTruckMedia(SAMPLE_TRUCK, adminUser, 'admin'), true);
  // Any other account that did NOT create the listing MUST NOT see creative tools
  assert.equal(canUserManageTruckMedia(SAMPLE_TRUCK, otherSeller, 'revenda'), false);
  assert.equal(canUserManageTruckMedia(SAMPLE_TRUCK, buyerUser, 'comprador'), false);
  assert.equal(canUserManageTruckMedia(SAMPLE_TRUCK, null, 'visitante'), false);
});

test('filterOwnedOrAdminTrucks never leaks third-party listings into Visual Studio or Video Studio', () => {
  const trucks = [
    { id: 't1', user_id: 'seller-1' },
    { id: 't2', user_id: 'seller-2' },
  ];
  const seller1 = { id: 'seller-1', ativo: true, role: 'vendedor' as const };
  const sellerWithZeroListings = { id: 'seller-3', ativo: true, role: 'revenda' as const };
  const ownerLegacyComprador = { id: 'seller-1', ativo: true, role: 'comprador' as const };
  const strangerLegacyComprador = { id: 'buyer-99', ativo: true, role: 'comprador' as const };
  const admin = { id: 'admin-1', ativo: true, role: 'admin' as const };

  assert.deepEqual(
    filterOwnedOrAdminTrucks(trucks, seller1, 'vendedor').map((t) => t.id),
    ['t1']
  );
  // Account with zero listings gets an empty array — NEVER falls back to other people's listings
  assert.deepEqual(
    filterOwnedOrAdminTrucks(trucks, sellerWithZeroListings, 'revenda'),
    []
  );
  // Any unified account owns its own listings, never another account's listings
  assert.deepEqual(
    filterOwnedOrAdminTrucks(trucks, ownerLegacyComprador, 'comprador').map((t) => t.id),
    ['t1']
  );
  assert.deepEqual(filterOwnedOrAdminTrucks(trucks, strangerLegacyComprador, 'comprador'), []);
  // Admin gets all listings
  assert.equal(filterOwnedOrAdminTrucks(trucks, admin, 'admin').length, 2);
});
