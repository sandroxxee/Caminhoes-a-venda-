import test from 'node:test';
import assert from 'node:assert/strict';
import type { TruckItem } from '../types';
import {
  buildIntermediationAuthFilename,
  createBlankIntermediationAuth,
  createDefaultIntermediationAuthFromTruck,
  formatIsoDateToBr,
  formatMoneyInputDisplay,
  normalizeIntermediationAuthForPdf,
  validateIntermediationAuth,
} from './intermediationAuth';
import { buildIntermediationAuthPdfDoc } from './intermediationAuthPdf';

const SAMPLE_TRUCK: TruckItem = {
  id: 'secret-listing-id-998877',
  user_id: 'seller-user-01',
  titulo: 'Volvo FH 540 6x4 Globetrotter',
  perfil: 'caminhoes',
  marca: 'Volvo',
  modelo: 'FH 540 6x4',
  ano_fabricacao: 2022,
  ano_modelo: 2023,
  quilometragem: 185000,
  preco: 760000,
  cidade: 'Chapecó',
  estado: 'SC',
  cambio: 'Automático I-Shift',
  motor: 'D13C 540cv',
  tracao: '6x4',
  carroceria: 'Cavalo Mecânico',
  combustivel: 'Diesel',
  cor: 'Prata',
  descricao: 'Único dono, revisado em concessionária.',
  imagens: [],
  telefone: '(49) 99936-2681',
  whatsapp: '(49) 99936-2681',
  status: 'aprovado',
  status_publicacao: 'aprovado',
  status_negociacao: 'disponivel',
  vendido: false,
  reservado: false,
  destaque: true,
  verificado: true,
  abaixo_fipe: false,
  views: 120,
  visualizacoes: 120,
  cliques_whatsapp: 14,
  created_at: '2025-01-10T10:00:00Z',
  updated_at: '2025-01-10T10:00:00Z',
};

test('createDefaultIntermediationAuthFromTruck pre-fills heavy truck data and sensible defaults', () => {
  const auth = createDefaultIntermediationAuthFromTruck(SAMPLE_TRUCK, {
    empresaIntermediadora: 'Caminhões em Oferta',
    ownerName: 'Carlos Eduardo Silva',
  });

  assert.equal(auth.empresaIntermediadora, 'Caminhões em Oferta');
  assert.equal(auth.proprietarioNome, 'Carlos Eduardo Silva');
  assert.equal(auth.marca, 'Volvo');
  assert.equal(auth.modelo, 'FH 540 6x4');
  assert.equal(auth.ano, '2022/2023');
  assert.equal(auth.eixos, '3 eixos');
  assert.equal(auth.implemento, 'Cavalo Mecânico');
  assert.match(auth.configuracao, /6x4/);
  assert.match(auth.configuracao, /D13C 540cv/);
  assert.equal(auth.valorAnunciado, 760000);
  assert.equal(auth.valorMinimoAutorizado, Math.round(760000 * 0.95));
  assert.equal(auth.localAssinatura, 'Chapecó - SC');
  assert.equal(auth.exclusividade, 'nao_exclusiva');
  assert.equal(auth.canais.site, true);
  assert.equal(auth.canais.whatsapp, true);
});

test('createBlankIntermediationAuth creates a clean printable blank model', () => {
  const blank = createBlankIntermediationAuth();
  assert.equal(blank.empresaIntermediadora, 'Caminhões em Oferta');
  assert.equal(blank.proprietarioNome, '');
  assert.equal(blank.marca, '');
  assert.equal(blank.placa, '');
  assert.equal(blank.valorAnunciado, null);
  assert.equal(blank.valorMinimoAutorizado, null);
  assert.equal(blank.exclusividade, 'indefinido');
  assert.equal(blank.prazoAutorizacao, '');
  assert.equal(blank.dataAssinatura, '');
  assert.equal(validateIntermediationAuth(blank).ok, true);
});

test('validateIntermediationAuth enforces business rules on company name and pricing bounds', () => {
  const base = createDefaultIntermediationAuthFromTruck(SAMPLE_TRUCK);
  assert.equal(validateIntermediationAuth(base).ok, true);

  const missingCompany = validateIntermediationAuth({ ...base, empresaIntermediadora: '   ' });
  assert.equal(missingCompany.ok, false);

  const negativePrice = validateIntermediationAuth({ ...base, valorAnunciado: -100 });
  assert.equal(negativePrice.ok, false);

  const invalidFloor = validateIntermediationAuth({
    ...base,
    valorAnunciado: 500000,
    valorMinimoAutorizado: 520000,
  });
  assert.equal(invalidFloor.ok, false);
});

test('normalizeIntermediationAuthForPdf, date/money formatters, and filename builder work cleanly', () => {
  const auth = createDefaultIntermediationAuthFromTruck(SAMPLE_TRUCK);
  auth.proprietarioCpfCnpj = '12345678901';
  auth.placa = 'abc1d23';
  auth.chassi = '9bvag40c5ne123456';
  auth.renavam = '00123456789';

  const normalized = normalizeIntermediationAuthForPdf(auth);
  assert.equal(normalized.proprietarioCpfCnpj, '123.456.789-01');
  assert.equal(normalized.placa, 'ABC1D23');
  assert.equal(normalized.chassi, '9BVAG40C5NE123456');
  assert.equal(normalized.renavam, '00123456789');

  assert.equal(formatIsoDateToBr('2026-12-06'), '06/12/2026');
  assert.equal(formatIsoDateToBr(''), '');
  assert.equal(formatMoneyInputDisplay(760000), '760.000,00');
  assert.equal(formatMoneyInputDisplay(null), '');

  const filename = buildIntermediationAuthFilename(normalized);
  assert.equal(filename, 'autorizacao-intermediacao-volvo-fh-540-6x4-abc1d23.pdf');
});

test('buildIntermediationAuthPdfDoc generates a 1-page A4 PDF with embedded site fonts and zero listing IDs', async () => {
  const filled = createDefaultIntermediationAuthFromTruck(SAMPLE_TRUCK, {
    ownerName: 'João Marcos Pereira',
  });
  filled.proprietarioCpfCnpj = '12345678000199';
  filled.proprietarioRgCnh = '12345678900';
  filled.placa = 'QWE4R56';
  filled.chassi = '9BVAG40C5NE999999';
  filled.renavam = '01234567890';
  filled.acessorios = 'Ar-condicionado, geladeira, climatizador, tanque suplementar';
  filled.pendenciasConhecidas = 'Alienação fiduciária a quitar na transferência';

  const builtFilled = await buildIntermediationAuthPdfDoc(filled);
  assert.equal(builtFilled.pageCount, 1);
  assert.equal(builtFilled.isSiteFontEmbedded, true);
  assert.ok(builtFilled.filename.endsWith('.pdf'));

  const rawFilledPdf = builtFilled.doc.output('datauristring');
  assert.ok(rawFilledPdf.length > 5000);
  assert.equal(rawFilledPdf.includes(SAMPLE_TRUCK.id), false);
  assert.equal(rawFilledPdf.includes('REF. #'), false);

  // Also ensure blank printable form generates cleanly in 1 page
  const blank = createBlankIntermediationAuth();
  const builtBlank = await buildIntermediationAuthPdfDoc(blank);
  assert.equal(builtBlank.pageCount, 1);
  assert.equal(builtBlank.isSiteFontEmbedded, true);
  assert.equal(builtBlank.filename, 'autorizacao-intermediacao-modelo-a4.pdf');
});
