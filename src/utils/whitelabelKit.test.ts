import test from 'node:test';
import assert from 'node:assert/strict';
import { buildWhiteLabelPortalKit, parseWhiteLabelPortalKit } from './whitelabelKit';
import { DEFAULT_SITE_SETTINGS } from './siteAppearance';
import { INITIAL_PLANOS } from '../data/mockData';

test('buildWhiteLabelPortalKit and parseWhiteLabelPortalKit round-trip cleanly', () => {
  const customSettings = {
    ...DEFAULT_SITE_SETTINGS,
    phone: '(11) 99888-7766',
    email: 'contato@revendatrucks.com.br',
    tagline: 'Portal White-Label de Pesados',
  };
  const kit = buildWhiteLabelPortalKit(customSettings, INITIAL_PLANOS);
  assert.equal(kit.format, 'caminhoes-whitelabel-kit-v1');
  assert.equal(kit.plans.length, INITIAL_PLANOS.length);

  const parsed = parseWhiteLabelPortalKit(JSON.stringify(kit));
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.siteSettings.phone, '(11) 99888-7766');
    assert.equal(parsed.siteSettings.email, 'contato@revendatrucks.com.br');
    assert.equal(parsed.plans.length, INITIAL_PLANOS.length);
    assert.equal(parsed.plans[0].id, INITIAL_PLANOS[0].id);
  }
});

test('parseWhiteLabelPortalKit rejects malformed JSON and wrong format', () => {
  const badJson = parseWhiteLabelPortalKit('{invalid');
  assert.equal(badJson.ok, false);

  const wrongFormat = parseWhiteLabelPortalKit(
    JSON.stringify({ format: 'other-app-v1', siteSettings: {} })
  );
  assert.equal(wrongFormat.ok, false);
});

test('parseWhiteLabelPortalKit drops malformed plan entries while keeping valid ones', () => {
  const payload = {
    format: 'caminhoes-whitelabel-kit-v1',
    exportedAt: new Date().toISOString(),
    siteSettings: { ...DEFAULT_SITE_SETTINGS, tagline: 'Revenda Top' },
    plans: [
      {
        id: 'plan-valid',
        nome: 'Plano Pro',
        preco: 149.9,
        duracao_dias: 30,
        limite_anuncios: 10,
        destaque_automatico: true,
        recursos: ['Até 10 anúncios'],
        ativo: true,
      },
      {
        id: '../bad-id',
        nome: 'Malicioso',
        preco: -50,
        duracao_dias: 0,
        limite_anuncios: 0,
        recursos: [],
      },
    ],
  };

  const parsed = parseWhiteLabelPortalKit(JSON.stringify(payload));
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.siteSettings.tagline, 'Revenda Top');
    assert.equal(parsed.plans.length, 1);
    assert.equal(parsed.plans[0].id, 'plan-valid');
    assert.equal(parsed.plans[0].preco, 149.9);
  }
});
