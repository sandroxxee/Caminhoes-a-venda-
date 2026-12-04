import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDealerCommercialProposalModel,
  buildDealerCommercialProposalPdfDoc,
  DEALER_PLATFORM_CAPABILITY_MODULES,
  DEALER_PLAN_COMPARISON_ROWS,
} from './dealerCommercialProposalPdf';
import { INITIAL_PARTNERS, INITIAL_PLANOS, INITIAL_TRUCKS } from '../data/mockData';

test('buildDealerCommercialProposalModel computes B2B ROI metrics, modules and plan tiers', () => {
  const model = buildDealerCommercialProposalModel(
    INITIAL_TRUCKS,
    INITIAL_PARTNERS,
    INITIAL_PLANOS,
    { phone: '(41) 99988-7766', email: 'comercial@caminhoesavenda.com.br' },
    {
      targetDealerName: 'Rodoviário Sul Caminhões',
      targetDealerCityUf: 'Curitiba/PR',
      billingCycle: 'anual',
    }
  );

  assert.equal(model.targetDealerName, 'Rodoviário Sul Caminhões');
  assert.equal(model.targetDealerCityUf, 'Curitiba/PR');
  assert.equal(model.modules.length, 6);
  assert.equal(model.comparisonRows.length, DEALER_PLAN_COMPARISON_ROWS.length);
  assert.equal(model.plans.length, INITIAL_PLANOS.length);
  assert.ok(model.proPlanMonthlyCost > 0);
  assert.ok(model.proPlanAnnualEffectiveMonthly < model.proPlanMonthlyCost);
  assert.ok(model.proPlanAnnualSavings > 0);
  assert.ok(model.proCostShareOfSingleTruckPercent > 0 && model.proCostShareOfSingleTruckPercent < 1);
});

test('buildDealerCommercialProposalPdfDoc generates a 3-page A4 commercial proposal PDF document', async () => {
  const { doc, filename, model } = await buildDealerCommercialProposalPdfDoc(
    INITIAL_TRUCKS.slice(0, 4),
    INITIAL_PARTNERS,
    INITIAL_PLANOS,
    { phone: '(41) 99988-7766', email: 'comercial@caminhoesavenda.com.br' },
    {
      targetDealerName: 'TransPesados Matriz',
      targetDealerCityUf: 'Joinville/SC',
    }
  );

  assert.equal(doc.getNumberOfPages(), 3);
  assert.match(filename, /^proposta-comercial-revendas-transpesados-matriz\.pdf$/);
  assert.equal(DEALER_PLATFORM_CAPABILITY_MODULES.length, 6);
  assert.ok(model.protocolCode.startsWith('PROP-B2B-'));
});

test('buildDealerCommercialProposalModel applies negotiated extra discount and pilot trial days', () => {
  const baseModel = buildDealerCommercialProposalModel(
    INITIAL_TRUCKS,
    INITIAL_PARTNERS,
    INITIAL_PLANOS,
    { phone: '(41) 99988-7766', email: 'comercial@caminhoesavenda.com.br' },
    { billingCycle: 'anual' }
  );

  const founderModel = buildDealerCommercialProposalModel(
    INITIAL_TRUCKS,
    INITIAL_PARTNERS,
    INITIAL_PLANOS,
    { phone: '(41) 99988-7766', email: 'comercial@caminhoesavenda.com.br' },
    { billingCycle: 'anual', extraDiscountPct: 20, trialDays: 30 }
  );

  assert.ok(founderModel.proPlanAnnualEffectiveMonthly < baseModel.proPlanAnnualEffectiveMonthly);
  assert.ok(founderModel.proPlanAnnualSavings > baseModel.proPlanAnnualSavings);
  const proPlan = founderModel.plans.find((p) => p.id === 'plano-revenda');
  assert.ok(proPlan?.badge.includes('30 DIAS'));
});
