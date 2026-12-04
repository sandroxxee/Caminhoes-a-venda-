import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPartnerLeadProtocol,
  canActorManagePartnerLead,
  filterPartnerLeadsForActor,
  formatBrazilianPhone,
  PARTNER_LGPD_CONSENT_TEXT,
  summarizePartnerLeads,
  validatePartnerLeadCreateInput,
  validatePartnerLeadUpdateInput,
  type PartnerLeadRecord,
} from './partnerLeads';

function makeLead(overrides: Partial<PartnerLeadRecord> = {}): PartnerLeadRecord {
  return {
    id: 'lead-001',
    protocolo: 'FIN-EAD001',
    serviceType: 'financiamento',
    status: 'novo',
    truckId: 'truck-1',
    truckTitle: 'Scania R 450 6x2 2021',
    truckPrice: 680000,
    truckCityUf: 'Curitiba / PR',
    truckOwnerId: 'revenda-a',
    revendaId: 'revenda-a',
    buyerName: 'João Transportes',
    buyerPhone: '41999887766',
    buyerCityUf: 'Ponta Grossa / PR',
    buyerNotes: 'Tenho ANTT ativa há 4 anos.',
    details: {
      entradaInformada: 180000,
      prazoMeses: 48,
      parcelaEstimada: 14950,
      possuiCaminhaoOuAntt: true,
      tipoPessoa: 'pj',
    },
    lgpdConsent: true,
    lgpdConsentAt: '2026-12-04T10:00:00.000Z',
    lgpdConsentText: PARTNER_LGPD_CONSENT_TEXT,
    operatorNotes: '',
    createdAt: '2026-12-04T10:00:00.000Z',
    updatedAt: '2026-12-04T10:00:00.000Z',
    updatedByUserId: null,
    ...overrides,
  };
}

describe('partnerLeads domain validation and tenant isolation', () => {
  it('rejects lead submission without explicit LGPD consent', () => {
    const res = validatePartnerLeadCreateInput({
      serviceType: 'financiamento',
      truckId: 'truck-1',
      buyerName: 'Carlos Eduardo',
      buyerPhone: '(11) 98888-7766',
      lgpdConsent: false,
    });
    assert.equal(res.ok, false);
    if (!res.ok) {
      assert.match(res.error, /LGPD/i);
    }
  });

  it('rejects invalid phone numbers and short buyer names', () => {
    const badPhone = validatePartnerLeadCreateInput({
      serviceType: 'seguro_rastreamento',
      truckId: 'truck-1',
      buyerName: 'Carlos Eduardo',
      buyerPhone: '12345',
      lgpdConsent: true,
      details: { coberturas: ['casco'] },
    });
    assert.equal(badPhone.ok, false);

    const badName = validatePartnerLeadCreateInput({
      serviceType: 'laudo_vistoria',
      truckId: 'truck-1',
      buyerName: 'A',
      buyerPhone: '(41) 99999-1234',
      lgpdConsent: true,
    });
    assert.equal(badName.ok, false);
  });

  it('validates and normalizes financing, insurance, and inspection leads', () => {
    const fin = validatePartnerLeadCreateInput({
      serviceType: 'financiamento',
      truckId: 'truck-99',
      buyerName: '  Transportadora Sul \n Ltda ',
      buyerPhone: '(41) 99988-7766',
      buyerCityUf: 'Curitiba / PR',
      lgpdConsent: true,
      details: {
        entradaInformada: 150000,
        prazoMeses: 60,
        parcelaEstimada: 12345.67,
        possuiCaminhaoOuAntt: true,
        tipoPessoa: 'pj',
      },
    });
    assert.equal(fin.ok, true);
    if (fin.ok) {
      assert.equal(fin.data.buyerName, 'Transportadora Sul Ltda');
      assert.equal(fin.data.buyerPhone, '41999887766');
      assert.equal(fin.data.details.prazoMeses, 60);
      assert.equal(fin.data.details.tipoPessoa, 'pj');
    }

    const seg = validatePartnerLeadCreateInput({
      serviceType: 'seguro_rastreamento',
      truckId: 'truck-99',
      buyerName: 'Marcos Silva',
      buyerPhone: '11988776655',
      lgpdConsent: true,
      details: {
        cepPernoite: '80010-000',
        tipoOperacao: 'rodoviario_longo',
        coberturas: ['casco', 'rastreador', 'invalid_option'],
      },
    });
    assert.equal(seg.ok, true);
    if (seg.ok) {
      assert.equal(seg.data.details.cepPernoite, '80010000');
      assert.deepEqual(seg.data.details.coberturas, ['casco', 'rastreador']);
    }

    const badCep = validatePartnerLeadCreateInput({
      serviceType: 'seguro_rastreamento',
      truckId: 'truck-99',
      buyerName: 'Marcos Silva',
      buyerPhone: '11988776655',
      lgpdConsent: true,
      details: { cepPernoite: '123', coberturas: ['casco'] },
    });
    assert.equal(badCep.ok, false);

    const laudo = validatePartnerLeadCreateInput({
      serviceType: 'laudo_vistoria',
      truckId: 'truck-99',
      buyerName: 'Roberto Frotas',
      buyerPhone: '51981234567',
      lgpdConsent: true,
      details: { tipoServicoLaudo: 'vistoria_cautelar_presencial', urgencia: 'imediata' },
    });
    assert.equal(laudo.ok, true);
    if (laudo.ok) {
      assert.equal(laudo.data.details.tipoServicoLaudo, 'vistoria_cautelar_presencial');
      assert.equal(laudo.data.details.urgencia, 'imediata');
    }
  });

  it('validates status and operator notes updates', () => {
    const okUpdate = validatePartnerLeadUpdateInput({
      status: 'encaminhado_parceiro',
      operatorNotes: 'Encaminhado para corretor credenciado em Curitiba.',
    });
    assert.equal(okUpdate.ok, true);

    const badStatus = validatePartnerLeadUpdateInput({ status: 'aprovado_banco' });
    assert.equal(badStatus.ok, false);

    const emptyUpdate = validatePartnerLeadUpdateInput({});
    assert.equal(emptyUpdate.ok, false);
  });

  it('enforces strict tenant isolation between revendas/vendedores while allowing admin', () => {
    const leadA = makeLead({ id: 'lead-a', truckOwnerId: 'revenda-a', revendaId: 'revenda-a' });
    const leadB = makeLead({ id: 'lead-b', truckOwnerId: 'revenda-b', revendaId: 'revenda-b' });
    const all = [leadA, leadB];

    const forRevendaA = filterPartnerLeadsForActor(all, { id: 'revenda-a', role: 'revenda' });
    assert.deepEqual(
      forRevendaA.map((l) => l.id),
      ['lead-a']
    );
    assert.equal(canActorManagePartnerLead(leadB, { id: 'revenda-a', role: 'revenda' }), false);

    const forAdmin = filterPartnerLeadsForActor(all, { id: 'admin-1', role: 'admin' });
    assert.equal(forAdmin.length, 2);
    assert.equal(canActorManagePartnerLead(leadB, { id: 'admin-1', role: 'admin' }), true);

    const forBuyer = filterPartnerLeadsForActor(all, { id: 'revenda-a', role: 'comprador' });
    assert.equal(forBuyer.length, 0);
  });

  it('builds protocols, formats phones, and summarizes counts', () => {
    assert.equal(buildPartnerLeadProtocol('financiamento', 'lead-ab12cd'), 'FIN-AB12CD');
    assert.equal(buildPartnerLeadProtocol('seguro_rastreamento', 'lead-99ff00'), 'SEG-99FF00');
    assert.equal(buildPartnerLeadProtocol('laudo_vistoria', 'lead-112233'), 'LAU-112233');
    assert.equal(formatBrazilianPhone('5541999887766'), '(41) 99988-7766');

    const summary = summarizePartnerLeads([
      makeLead({ id: '1', serviceType: 'financiamento', status: 'novo' }),
      makeLead({ id: '2', serviceType: 'seguro_rastreamento', status: 'em_contato' }),
      makeLead({ id: '3', serviceType: 'laudo_vistoria', status: 'novo' }),
    ]);
    assert.equal(summary.total, 3);
    assert.equal(summary.novos, 2);
    assert.equal(summary.byService.financiamento, 1);
    assert.equal(summary.byService.seguro_rastreamento, 1);
    assert.equal(summary.byService.laudo_vistoria, 1);
  });
});
