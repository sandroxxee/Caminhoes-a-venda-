import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatIntegerInWordsPtBr,
  formatPercentWithWordsPtBr,
  pluralizePtBr,
  sanitizePdfField,
} from './pdfLayoutEngine';
import {
  buildBankValuationPdfDoc,
  buildSalesContractPdfDoc,
  buildSalesReceiptPdfDoc,
} from './pdfDocuments';
import { createDefaultValuationFromTruck } from './bankValuation';
import {
  buildReceiptDeclarationParagraph,
  createDefaultSalesReceiptFromTruck,
} from './salesReceipt';
import {
  buildFormalContractClauses,
  createDefaultSalesContractFromTruck,
} from './salesContract';
import { buildDealerCommercialProposalPdfDoc } from './dealerCommercialProposalPdf';
import { INITIAL_PARTNERS, INITIAL_PLANOS, INITIAL_TRUCKS } from '../data/mockData';
import type { BankValuationLetter } from '../types';

test('pdfLayoutEngine formats PT-BR integers, percentages, plurals and sanitizes emojis', () => {
  assert.equal(formatIntegerInWordsPtBr(0), 'zero');
  assert.equal(formatIntegerInWordsPtBr(1), 'um');
  assert.equal(formatIntegerInWordsPtBr(30), 'trinta');
  assert.equal(formatIntegerInWordsPtBr(45), 'quarenta e cinco');

  assert.equal(formatPercentWithWordsPtBr(10), '10% (dez por cento)');
  assert.equal(formatPercentWithWordsPtBr(2.5), '2,5% (dois vírgula cinco por cento)');
  assert.equal(formatPercentWithWordsPtBr(1.25), '1,25% (um vírgula vinte e cinco por cento)');

  assert.equal(pluralizePtBr(1, 'dia', 'dias'), 'dia');
  assert.equal(pluralizePtBr(30, 'dia', 'dias'), 'dias');

  assert.equal(sanitizePdfField('🚚 Scania R450 — Top! 🔥', 'fallback'), 'Scania R450 - Top!');
  assert.equal(sanitizePdfField('   ', '____'), '____');
});

test('salesContract and salesReceipt format transfer deadlines and penalty percentages formally in PT-BR words', () => {
  const truck = INITIAL_TRUCKS[0];
  const contract = {
    ...createDefaultSalesContractFromTruck(truck),
    multaRescisoriaPercent: 10,
    jurosMensaisPercent: 1.5,
    prazoTransferenciaDias: 30,
  };
  const clauses = buildFormalContractClauses(contract);
  const clause4 = clauses.find((c) => c.number.includes('4'));
  const clause6 = clauses.find((c) => c.number.includes('6'));
  const clause4Text = clause4?.paragraphs.join(' ') ?? '';
  const clause6Text = clause6?.paragraphs.join(' ') ?? '';

  assert.ok(clause4Text.includes('30 (trinta) dias'));
  assert.ok(clause6Text.includes('10% (dez por cento)'));
  assert.ok(clause6Text.includes('1,5%'));

  const receipt = {
    ...createDefaultSalesReceiptFromTruck(truck),
    prazoTransferenciaDias: 15,
  };
  const declaration = buildReceiptDeclarationParagraph(receipt);
  assert.ok(declaration.includes('15 (quinze) dias'));
});

test('buildBankValuationPdfDoc renders valid PDF with embedded site fonts even on extreme long inputs', async () => {
  const truck = INITIAL_TRUCKS[0];
  const base = createDefaultValuationFromTruck(truck, {
    phone: '(41) 99988-7766',
    email: 'laudos@caminhoesavenda.com.br',
  });
  const letter: BankValuationLetter = {
    ...base,
    id: 'val-test-01',
    created_at: new Date().toISOString(),
    bancoDestinatario: 'Banco do Brasil S/A — Gerência Regional de Crédito Pesado e Agronegócio Sul',
    agenciaGerente: 'Ag. 3042-8 • Gerente João Carlos Pereira da Silva Neto (Mesa Corporate)',
    proponenteNome:
      'Transportadora Rodoviária Interestadual Sul-Sudeste Cargas Pesadas Ltda. ME',
    proponenteDocumento: '12.345.678/0001-99',
    valorMercado: 1_285_450.75,
    incluirFoto: false,
    observacoesTecnicas:
      '🚚 Veículo revisado em concessionária autorizada com histórico completo de manutenção preventiva, jogo de 10 pneus seminovos Michelin X Multi Z, embreagem e bronzinas substituídas recentemente e documentação 100% desembaraçada para alienação fiduciária.',
  };

  const { doc, filename, pageCount, isSiteFontEmbedded } = await buildBankValuationPdfDoc(letter);
  const bytes = new Uint8Array(doc.output('arraybuffer'));
  const header = new TextDecoder('latin1').decode(bytes.slice(0, 8));

  assert.ok(header.startsWith('%PDF-'));
  assert.ok(pageCount >= 1);
  assert.equal(isSiteFontEmbedded, true);
  assert.match(filename, /^carta-avaliacao-.*\.pdf$/);
});

test('buildSalesReceiptPdfDoc renders valid PDF with wrapped long addresses and embedded fonts', async () => {
  const truck = INITIAL_TRUCKS[0];
  const receipt = {
    ...createDefaultSalesReceiptFromTruck(truck),
    vendedorNome: 'Revenda Pesados Sul & Transportes Rodoviários Especializados Ltda.',
    vendedorEndereco:
      'Rodovia BR-116, Km 108, Pátio Industrial Lote 45, Bairro Tatuquara — Curitiba/PR — CEP 81480-000',
    compradorNome: 'Carlos Eduardo Oliveira dos Santos Transportes Rodoviários de Cargas EIRELI',
    compradorEndereco:
      'Avenida das Indústrias, nº 2450, Galpão Logístico B, Distrito Industrial — Joinville/SC — CEP 89219-500',
    observacoes:
      '✅ Veículo entregue com manual do proprietário, chave reserva, tacógrafo aferido pelo INMETRO e autorização ATPV-e agendada no cartório.',
  };

  const { doc, filename, pageCount, isSiteFontEmbedded } = await buildSalesReceiptPdfDoc(receipt, {
    phone: '(41) 99988-7766',
    email: 'contato@caminhoesavenda.com.br',
  });
  const bytes = new Uint8Array(doc.output('arraybuffer'));
  const header = new TextDecoder('latin1').decode(bytes.slice(0, 8));

  assert.ok(header.startsWith('%PDF-'));
  assert.ok(pageCount >= 1);
  assert.equal(isSiteFontEmbedded, true);
  assert.match(filename, /^recibo-compra-venda-.*\.pdf$/);
});

test('buildSalesContractPdfDoc generates clean multi-page A4 contract PDF with continuation headers', async () => {
  const truck = INITIAL_TRUCKS[0];
  const contract = {
    ...createDefaultSalesContractFromTruck(truck),
    vendedorNome: 'Sul Pesados Caminhões e Implementos Rodoviários Ltda.',
    compradorNome: 'TransNorte Logística e Transporte de Grãos S/A',
    valorTotal: 685_000,
    valorEntrada: 205_000,
    numeroParcelas: 12,
    clausulasAdicionais:
      'As partes acordam que o veículo será entregue com revisão completa de filtros, óleos de motor/câmbio/diferencial e laudo cautelar aprovado, ficando a transferência do RNTRC sob responsabilidade do comprador no prazo legal.',
  };

  const { doc, filename, pageCount, isSiteFontEmbedded } = await buildSalesContractPdfDoc(
    contract,
    {
      phone: '(41) 99988-7766',
      email: 'juridico@caminhoesavenda.com.br',
    }
  );
  const bytes = new Uint8Array(doc.output('arraybuffer'));
  const header = new TextDecoder('latin1').decode(bytes.slice(0, 8));

  assert.ok(header.startsWith('%PDF-'));
  assert.ok(pageCount >= 2);
  assert.equal(isSiteFontEmbedded, true);
  assert.match(filename, /^contrato-compra-venda-.*\.pdf$/);
});

test('buildDealerCommercialProposalPdfDoc honors custom edited plan limits, mensal cycle, and negotiated extra discount', async () => {
  const editedPlans = INITIAL_PLANOS.map((p) =>
    p.id === 'plano-revenda' ? { ...p, limite_anuncios: 80, preco: 700 } : p
  );

  const { doc, model } = await buildDealerCommercialProposalPdfDoc(
    INITIAL_TRUCKS.slice(0, 3),
    INITIAL_PARTNERS,
    editedPlans,
    { phone: '(41) 99988-7766', email: 'comercial@caminhoesavenda.com.br' },
    {
      targetDealerName: 'Frota Sul Pesados',
      targetDealerCityUf: 'Ponta Grossa/PR',
      billingCycle: 'mensal',
      extraDiscountPct: 15,
    }
  );

  assert.equal(doc.getNumberOfPages(), 3);
  assert.equal(model.billingCycle, 'mensal');
  assert.equal(model.extraDiscountPct, 15);
  assert.equal(model.proPlanLimit, 80);
  assert.equal(model.comparisonRows[0].proValue, 'Até 80 anúncios simultâneos');

  const proPlan = model.plans.find((p) => p.id === 'plano-revenda');
  assert.ok(proPlan);
  assert.equal(proPlan.effectiveMonthlyPrice, 595); // 700 * 0.85
  assert.equal(proPlan.totalPayable, 595);
});
