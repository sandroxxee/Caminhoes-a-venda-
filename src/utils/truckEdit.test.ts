import test from 'node:test';
import assert from 'node:assert/strict';
import type { TruckItem, UserProfile } from '../types';
import {
  canUserEditTruck,
  getEffectiveNegotiationStatus,
  getMissingTruckSpecs,
  getNegotiationStatusBadge,
  resolveNegotiationStateUpdate,
  validateAndNormalizeTruckEdit,
} from './truckEdit';

const baseUser = (overrides: Partial<UserProfile> = {}): UserProfile => ({
  id: 'user-vendedor-1',
  email: 'vendedor@teste.com',
  nome: 'João Vendedor',
  telefone: '(19) 98877-6655',
  whatsapp: '5519988776655',
  role: 'vendedor',
  ativo: true,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
  ...overrides,
});

const baseTruck = (overrides: Partial<TruckItem> = {}): TruckItem => ({
  id: 'truck-3',
  user_id: 'user-vendedor-1',
  titulo: 'Ford Cargo 2932',
  marca: 'Ford',
  modelo: 'Cargo 2932',
  ano_fabricacao: 2007,
  ano_modelo: 2007,
  preco: 230000,
  preco_fipe: 242000,
  quilometragem: 410000,
  cidade: 'Campinas',
  estado: 'SP',
  perfil: 'caminhoes',
  descricao: 'Ford Cargo 2932 6x4 traçado no chassi longo em ótimo estado.',
  whatsapp: '5519988776655',
  status: 'Publicado',
  status_publicacao: 'aprovado',
  status_negociacao: 'disponivel',
  vendido: false,
  reservado: false,
  destaque: true,
  verificado: true,
  abaixo_fipe: true,
  views: 100,
  visualizacoes: 100,
  cliques_whatsapp: 10,
  created_at: '2026-02-01T00:00:00Z',
  updated_at: '2026-02-01T00:00:00Z',
  imagens: [],
  ...overrides,
});

test('canUserEditTruck permits owner or active admin and denies others', () => {
  const truck = baseTruck({ user_id: 'user-revenda-1' });
  const owner = baseUser({ id: 'user-revenda-1', role: 'revenda' });
  const otherSeller = baseUser({ id: 'user-vendedor-9', role: 'vendedor' });
  const admin = baseUser({ id: 'user-admin-1', role: 'admin' });
  const inactiveAdmin = baseUser({ id: 'user-admin-2', role: 'admin', ativo: false });

  assert.equal(canUserEditTruck(truck, owner, 'revenda'), true);
  assert.equal(canUserEditTruck(truck, admin, 'admin'), true);
  assert.equal(canUserEditTruck(truck, otherSeller, 'vendedor'), false);
  assert.equal(canUserEditTruck(truck, inactiveAdmin, 'admin'), false);
  assert.equal(canUserEditTruck(truck, null, 'visitante'), false);
});

test('resolveNegotiationStateUpdate keeps reservado, vendido, and disponivel flags mutually consistent', () => {
  assert.deepEqual(resolveNegotiationStateUpdate('reservado'), {
    status_negociacao: 'reservado',
    reservado: true,
    vendido: false,
  });
  assert.deepEqual(resolveNegotiationStateUpdate('vendido'), {
    status_negociacao: 'vendido',
    reservado: false,
    vendido: true,
  });
  assert.deepEqual(resolveNegotiationStateUpdate('em_negociacao'), {
    status_negociacao: 'em_negociacao',
    reservado: false,
    vendido: false,
  });
  assert.deepEqual(resolveNegotiationStateUpdate('disponivel'), {
    status_negociacao: 'disponivel',
    reservado: false,
    vendido: false,
  });
});

test('getEffectiveNegotiationStatus and getNegotiationStatusBadge prioritize vendido > reservado > em_negociacao', () => {
  assert.equal(
    getEffectiveNegotiationStatus({ status_negociacao: 'disponivel', reservado: true, vendido: false }),
    'reservado'
  );
  assert.equal(
    getEffectiveNegotiationStatus({ status_negociacao: 'reservado', reservado: true, vendido: true }),
    'vendido'
  );
  assert.equal(
    getNegotiationStatusBadge({ status_negociacao: 'reservado', reservado: true, vendido: false }).label,
    'Reservado'
  );
  assert.equal(
    getNegotiationStatusBadge({ status_negociacao: 'em_negociacao', reservado: false, vendido: false }).tone,
    'sky'
  );
});

test('validateAndNormalizeTruckEdit normalizes valid inputs and rejects invalid fields', () => {
  const truck = baseTruck();
  const valid = validateAndNormalizeTruckEdit(
    {
      titulo: '  Ford Cargo 2932 Revisado  ',
      preco: '225000',
      preco_fipe: '245000',
      quilometragem: 398500,
      cidade: '  Ribeirão Preto ',
      estado: 'sp',
      descricao: 'Caminhão todo revisado, pneus novos e pronto para trabalhar.',
      whatsapp: '(19) 99988-7766',
      status_negociacao: 'reservado',
      abaixo_fipe: true,
      destaque: false,
      verificado: false,
    },
    truck,
    { allowAdminFlags: false }
  );

  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.updates.titulo, 'Ford Cargo 2932 Revisado');
    assert.equal(valid.updates.preco, 225000);
    assert.equal(valid.updates.preco_fipe, 245000);
    assert.equal(valid.updates.quilometragem, 398500);
    assert.equal(valid.updates.cidade, 'Ribeirão Preto');
    assert.equal(valid.updates.estado, 'SP');
    assert.equal(valid.updates.whatsapp, '5519999887766');
    assert.equal(valid.updates.status_negociacao, 'reservado');
    assert.equal(valid.updates.reservado, true);
    assert.equal(valid.updates.vendido, false);
    // Admin flags are ignored when allowAdminFlags is false
    assert.equal(valid.updates.destaque, undefined);
    assert.equal(valid.updates.verificado, undefined);
  }

  const withAdminFlags = validateAndNormalizeTruckEdit(
    {
      titulo: 'Ford Cargo 2932 VIP',
      preco: 229000,
      preco_fipe: '',
      quilometragem: 400000,
      cidade: 'Campinas',
      estado: 'SP',
      descricao: 'Descrição válida para edição pelo administrador.',
      whatsapp: '19999887766',
      status_negociacao: 'em_negociacao',
      abaixo_fipe: false,
      destaque: false,
      verificado: true,
    },
    truck,
    { allowAdminFlags: true }
  );

  assert.equal(withAdminFlags.ok, true);
  if (withAdminFlags.ok) {
    assert.equal(withAdminFlags.updates.preco_fipe, undefined);
    assert.equal(withAdminFlags.updates.destaque, false);
    assert.equal(withAdminFlags.updates.verificado, true);
    assert.equal(withAdminFlags.updates.status_negociacao, 'em_negociacao');
  }

  const badPrice = validateAndNormalizeTruckEdit(
    {
      titulo: 'Scania R450',
      preco: 0,
      preco_fipe: '',
      quilometragem: 100000,
      cidade: 'Curitiba',
      estado: 'PR',
      descricao: 'Descrição válida.',
      whatsapp: '41999887766',
      status_negociacao: 'disponivel',
      abaixo_fipe: false,
    },
    truck
  );
  assert.equal(badPrice.ok, false);

  const badUf = validateAndNormalizeTruckEdit(
    {
      titulo: 'Scania R450',
      preco: 450000,
      preco_fipe: '',
      quilometragem: 100000,
      cidade: 'Curitiba',
      estado: 'XX',
      descricao: 'Descrição válida.',
      whatsapp: '41999887766',
      status_negociacao: 'disponivel',
      abaixo_fipe: false,
    },
    truck
  );
  assert.equal(badUf.ok, false);
});

test('getMissingTruckSpecs detects blank specifications and validateAndNormalizeTruckEdit supports optional KM, photos, and full technical specs', () => {
  const incompleteTruck = baseTruck({
    marca: 'Volkswagen',
    modelo: '26260',
    carroceria: 'Cavalo mecânico',
    tracao: '4x2',
    cambio: 'Não informado',
    motor: '',
    cor: 'Não informada',
    quilometragem: 0,
    imagens: [],
  });

  const missing = getMissingTruckSpecs(incompleteTruck);
  const missingKeys = missing.map((item) => item.key);
  assert.equal(missingKeys.includes('fotos'), true);
  assert.equal(missingKeys.includes('cambio'), true);
  assert.equal(missingKeys.includes('motor'), true);
  assert.equal(missingKeys.includes('cor'), true);
  assert.equal(missingKeys.includes('quilometragem'), true);
  assert.equal(missingKeys.includes('marca'), false);
  assert.equal(missingKeys.includes('tracao'), false);

  const editWithoutKm = validateAndNormalizeTruckEdit(
    {
      titulo: 'Volkswagen 26260 6x4',
      marca: 'Volkswagen',
      modelo: '26.260',
      perfil: 'caminhoes',
      ano_fabricacao: 2011,
      ano_modelo: 2012,
      tracao: '6x4',
      cambio: 'Manual',
      motor: '260 cv',
      carroceria: 'Caçamba Basculante',
      combustivel: 'Diesel',
      cor: 'Branco',
      preco: 215000,
      preco_fipe: '',
      quilometragem: 350000,
      mostrar_quilometragem: false,
      cidade: 'Joinville',
      estado: 'SC',
      descricao: 'Volkswagen 26.260 traçado revisado pronto para trabalhar.',
      whatsapp: '47999887766',
      status_negociacao: 'disponivel',
      abaixo_fipe: false,
      imagens: ['https://example.com/vw-1.jpg', 'https://example.com/vw-2.jpg'],
    },
    incompleteTruck
  );

  assert.equal(editWithoutKm.ok, true);
  if (editWithoutKm.ok) {
    assert.equal(editWithoutKm.updates.marca, 'Volkswagen');
    assert.equal(editWithoutKm.updates.modelo, '26.260');
    assert.equal(editWithoutKm.updates.tracao, '6x4');
    assert.equal(editWithoutKm.updates.cambio, 'Manual');
    assert.equal(editWithoutKm.updates.motor, '260 cv');
    assert.equal(editWithoutKm.updates.carroceria, 'Caçamba Basculante');
    assert.equal(editWithoutKm.updates.cor, 'Branco');
    assert.equal(editWithoutKm.updates.quilometragem, 0);
    assert.equal(editWithoutKm.updates.imagens?.length, 2);
    assert.equal(editWithoutKm.updates.imagens?.[0].image_url, 'https://example.com/vw-1.jpg');
    assert.equal(editWithoutKm.updates.imagens?.[0].principal, true);
  }
});

