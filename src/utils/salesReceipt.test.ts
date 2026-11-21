import test from 'node:test';
import assert from 'node:assert/strict';
import { TruckItem } from '../types';
import {
  buildReceiptDeclarationParagraph,
  buildSalesReceiptFilename,
  createDefaultSalesReceiptFromTruck,
  formatBrazilianDocument,
  generateReceiptNumber,
  validateSalesReceipt,
} from './salesReceipt';

const sampleTruck: TruckItem = {
  id: 'truck-actros-2651',
  user_id: 'seller-1',
  titulo: 'Mercedes-Benz Actros 2651 6x4',
  marca: 'Mercedes-Benz',
  modelo: 'Actros 2651',
  ano_fabricacao: 2020,
  ano_modelo: 2020,
  preco: 330000,
  preco_fipe: 355000,
  quilometragem: 280000,
  cidade: 'Curitiba',
  estado: 'PR',
  perfil: 'caminhoes',
  carroceria: 'Cavalo Mecânico',
  tracao: '6x4',
  cambio: 'Automático',
  combustivel: 'Diesel',
  cor: 'Branco',
  descricao: 'Caminhão revisado com pneus novos.',
  whatsapp: '5541999887766',
  telefone: '41999887766',
  status: 'ativo',
  status_publicacao: 'aprovado',
  status_negociacao: 'disponivel',
  vendido: false,
  reservado: false,
  destaque: true,
  verificado: true,
  abaixo_fipe: true,
  views: 120,
  visualizacoes: 120,
  cliques_whatsapp: 14,
  created_at: '2026-01-10T10:00:00Z',
  updated_at: '2026-01-10T10:00:00Z',
  imagens: [],
};

test('generateReceiptNumber creates standardized RCV-YYYYMMDD-XXXX identifier', () => {
  const num = generateReceiptNumber(new Date(2026, 10, 20), 7);
  assert.equal(num, 'RCV-20261120-0007');
});

test('formatBrazilianDocument formats valid 11-digit CPF and 14-digit CNPJ', () => {
  assert.equal(formatBrazilianDocument('12345678901'), '123.456.789-01');
  assert.equal(formatBrazilianDocument('42815920000164'), '42.815.920/0001-64');
  assert.equal(formatBrazilianDocument(''), '');
});

test('createDefaultSalesReceiptFromTruck prefills all listing specs, price, and location', () => {
  const receipt = createDefaultSalesReceiptFromTruck(sampleTruck, {
    sellerName: 'TransSul Pesados Ltda',
    date: new Date('2026-11-20T12:00:00Z'),
    sequence: 3,
  });

  assert.equal(receipt.truckId, 'truck-actros-2651');
  assert.equal(receipt.marca, 'Mercedes-Benz');
  assert.equal(receipt.modelo, 'Actros 2651');
  assert.equal(receipt.anoFabricacao, 2020);
  assert.equal(receipt.anoModelo, 2020);
  assert.equal(receipt.quilometragem, 280000);
  assert.equal(receipt.valorNegociado, 330000);
  assert.equal(receipt.localNegociacao, 'Curitiba/PR');
  assert.equal(receipt.vendedorNome, 'TransSul Pesados Ltda');
  assert.equal(receipt.vendedorTelefone, '(41) 99988-7766');
  assert.match(receipt.numeroRecibo, /^RCV-20261120-0003$/);
});

test('validateSalesReceipt rejects zero/negative price and accepts valid receipt even with blank buyer', () => {
  const receipt = createDefaultSalesReceiptFromTruck(sampleTruck);
  assert.deepEqual(validateSalesReceipt(receipt), { ok: true });

  const invalid = { ...receipt, valorNegociado: 0 };
  const result = validateSalesReceipt(invalid);
  assert.equal(result.ok, false);
});

test('buildReceiptDeclarationParagraph includes BRL value in words, payment method, and vehicle details', () => {
  const receipt = createDefaultSalesReceiptFromTruck(sampleTruck, {
    sellerName: 'João da Silva',
    date: new Date('2026-11-20T12:00:00Z'),
  });
  receipt.vendedorDocumento = '12345678901';
  receipt.compradorNome = 'Transportadora Horizonte Ltda';
  receipt.compradorDocumento = '18432901000112';
  receipt.placa = 'rhj4e82';

  const text = buildReceiptDeclarationParagraph(receipt);
  assert.match(text, /João da Silva/);
  assert.match(text, /123\.456\.789-01/);
  assert.match(text, /Transportadora Horizonte Ltda/);
  assert.match(text, /18\.432\.901\/0001-12/);
  assert.match(text, /330\.000,00/);
  assert.match(text, /trezentos e trinta mil reais/i);
  assert.match(text, /Mercedes-Benz Actros 2651/);
  assert.match(text, /placa RHJ4E82/);
  assert.match(text, /quitação/i);
});

test('buildSalesReceiptFilename creates clean lowercase PDF slug', () => {
  const receipt = createDefaultSalesReceiptFromTruck(sampleTruck, {
    date: new Date('2026-11-20T12:00:00Z'),
    sequence: 1,
  });
  const filename = buildSalesReceiptFilename(receipt);
  assert.equal(filename, 'recibo-compra-venda-mercedes-benz-actros-2651-rcv-20261120-0001.pdf');
});
