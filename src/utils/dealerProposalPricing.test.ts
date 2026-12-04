import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDealerProposalWhatsAppUrl,
  buildProposalWhatsAppPitch,
  calculateCommercialProposalPricing,
  clampCommercialDiscountPct,
  clampProposalValidityDays,
  clampTrialDays,
  COMMERCIAL_PROPOSAL_PRESETS,
} from './dealerProposalPricing';

describe('dealerProposalPricing commercial calculations and pitch builder', () => {
  it('computes annual + extra commercial discount pricing and cost per slot accurately', () => {
    const res = calculateCommercialProposalPricing({
      baseMonthlyPrice: 599.9,
      billingCycle: 'anual',
      extraDiscountPct: 10,
      stockCount: 25,
      slotLimit: 50,
    });

    // Annual 20% OFF -> 479.92; extra 10% OFF -> 431.93/month
    assert.equal(res.cycleEffectiveMonthlyPrice, 479.92);
    assert.equal(res.finalMonthlyPrice, 431.93);
    assert.equal(res.finalTotalPayable, 5183.16);
    assert.ok(res.totalSavingsVsMonthly > 2000);
    assert.equal(res.effectiveSlotCount, 25);
    assert.equal(res.costPerTruckSlot, 17.28);
    assert.ok(res.costShareOfReferenceTruckPct > 0 && res.costShareOfReferenceTruckPct < 0.2);
  });

  it('clamps discount, trial days, validity days, and stock slots safely', () => {
    assert.equal(clampCommercialDiscountPct(-10), 0);
    assert.equal(clampCommercialDiscountPct(85), 50);
    assert.equal(clampProposalValidityDays(0), 1);
    assert.equal(clampProposalValidityDays(365), 90);
    assert.equal(clampTrialDays(-5), 0);
    assert.equal(clampTrialDays(120), 60);

    const freePlan = calculateCommercialProposalPricing({
      baseMonthlyPrice: 0,
      billingCycle: 'mensal',
      extraDiscountPct: 30,
      stockCount: 20,
      slotLimit: 1,
    });
    assert.equal(freePlan.finalMonthlyPrice, 0);
    assert.equal(freePlan.costPerTruckSlot, 0);
    assert.equal(freePlan.effectiveSlotCount, 1);
  });

  it('exposes founder pilot preset and builds clean WhatsApp pitch + deep link', () => {
    const founder = COMMERCIAL_PROPOSAL_PRESETS.find((p) => p.id === 'fundador_piloto');
    assert.ok(founder);
    assert.equal(founder.extraDiscountPct, 30);
    assert.equal(founder.trialDays, 30);

    const pricing = calculateCommercialProposalPricing({
      baseMonthlyPrice: 599.9,
      billingCycle: 'mensal',
      extraDiscountPct: founder.extraDiscountPct,
      stockCount: 20,
      slotLimit: 50,
    });

    const pitch = buildProposalWhatsAppPitch({
      protocolo: 'PROP-B2B-20261204-555',
      revendaNome: 'Sul Pesados Caminhões',
      responsavelNome: 'Marcos',
      cidadeUf: 'Curitiba/PR',
      planName: 'Plano Revenda Pro',
      slotLimit: 50,
      billingCycle: 'mensal',
      pricing,
      trialDays: 30,
      validadeDias: 10,
      consultorNome: 'Sandro',
      consultorWhatsapp: '(41) 99988-7766',
    });

    assert.match(pitch, /PROP-B2B-20261204-555/);
    assert.match(pitch, /Sul Pesados Caminhões/);
    assert.match(pitch, /23 posicionamentos/);
    assert.match(pitch, /Leads LGPD/);
    assert.match(pitch, /30 dias iniciais/);

    const url = buildDealerProposalWhatsAppUrl('(41) 99876-5432', pitch);
    assert.ok(url?.startsWith('https://wa.me/5541998765432?text='));
    assert.equal(buildDealerProposalWhatsAppUrl('1234', pitch), null);
  });
});
