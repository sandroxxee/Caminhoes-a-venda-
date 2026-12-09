import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDynamicDealerProposalData,
  buildDynamicDealerProposalPdfDoc,
} from './dealerDynamicProposalPdf';
import { INITIAL_PLANOS } from '../data/mockData';

test('buildDynamicDealerProposalData dynamically binds dealer name, selected plan, cycle and extra discount', () => {
  const data = buildDynamicDealerProposalData(
    {
      protocolo: 'PROP-B2B-20261206-101',
      dataEmissao: '2026-12-06',
      validadeDias: 15,
      revendaNome: 'Rodovia Sul Pesados',
      revendaCnpj: '12.345.678/0001-99',
      responsavelNome: 'Carlos Henrique',
      cidadeUf: 'Curitiba/PR',
      estoqueEstimado: 18,
      planoRecomendadoId: 'plano-destaque',
      billingCycle: 'mensal',
      extraDiscountPct: 20,
      trialDays: 14,
      condicaoEspecial: 'Condição especial de inauguração para pátio regional.',
      observacaoCotas: 'Zero comissão sobre vendas.',
    },
    INITIAL_PLANOS
  );

  assert.equal(data.revendaNome, 'Rodovia Sul Pesados');
  assert.equal(data.selectedPlan.id, 'plano-destaque');
  assert.equal(data.selectedPlan.nome, 'Destaque VIP Ouro');
  assert.equal(data.selectedPlan.isSelected, true);
  assert.equal(data.billingCycle, 'mensal');
  assert.equal(data.extraDiscountPct, 20);
  assert.equal(data.trialDays, 14);
  // Base 149.90 with 20% commercial discount = 119.92
  assert.equal(data.selectedPlan.pricing.finalMonthlyPrice, 119.92);
  assert.equal(data.filename, 'proposta-dinamica-rodovia-sul-pesados-destaque-vip-ouro.pdf');
  assert.equal(data.planTiers.filter((p) => p.isSelected).length, 1);
});

test('buildDynamicDealerProposalPdfDoc generates a valid 2-page PDF with dynamic dealer and plan text', async () => {
  const { doc, filename, data } = await buildDynamicDealerProposalPdfDoc(
    {
      protocolo: 'PROP-B2B-20261206-202',
      dataEmissao: '2026-12-06',
      validadeDias: 20,
      revendaNome: 'TransBrasil Caminhões',
      cidadeUf: 'São Bernardo do Campo/SP',
      responsavelNome: 'Marcos Souza',
      estoqueEstimado: 35,
      planoRecomendadoId: 'plano-revenda',
      billingCycle: 'anual',
      extraDiscountPct: 10,
      trialDays: 30,
      condicaoEspecial: 'Implantação assistida de 30 dias com vitrine exclusiva.',
      observacaoCotas: 'Sem comissão sobre vendas.',
    },
    INITIAL_PLANOS
  );

  assert.equal(doc.getNumberOfPages(), 2);
  assert.equal(filename, 'proposta-dinamica-transbrasil-caminhoes-plano-revenda-pro.pdf');
  assert.equal(data.selectedPlan.id, 'plano-revenda');

  const bytes = Buffer.from(doc.output('arraybuffer'));
  assert.ok(bytes.subarray(0, 5).toString('ascii') === '%PDF-');
  assert.ok(bytes.byteLength > 10_000);
});
