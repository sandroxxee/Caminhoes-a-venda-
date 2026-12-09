import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getFirstName,
  resolveHomeAuthCopy,
  resolvePlanosAuthCopy,
  resolveFooterAuthCopy,
} from './siteCopy';

test('getFirstName extracts first non-empty token safely', () => {
  assert.equal(getFirstName('João Carlos da Silva'), 'João');
  assert.equal(getFirstName('  Maria  '), 'Maria');
  assert.equal(getFirstName(''), '');
  assert.equal(getFirstName(null), '');
});

test('resolveHomeAuthCopy switches from visitor CTA to unified logged-in CTA and admin CTA', () => {
  const guest = resolveHomeAuthCopy({
    isAuthenticated: false,
    mode: 'visitante',
    defaultHeroSubtitle: 'Texto padrão.',
  });
  assert.equal(guest.primaryButtonLabel, 'Criar Conta');
  assert.equal(guest.secondaryButtonLabel, 'Entrar');
  assert.equal(guest.heroSubtitle, 'Texto padrão.');

  for (const mode of ['comprador', 'vendedor', 'revenda'] as const) {
    const logged = resolveHomeAuthCopy({
      isAuthenticated: true,
      mode,
      userName: 'João Transportes',
      defaultHeroSubtitle: 'Texto padrão.',
    });
    assert.equal(logged.primaryButtonLabel, 'Publicar Anúncio');
    assert.equal(logged.primaryButtonRoute, '/anunciar');
    assert.equal(logged.secondaryButtonLabel, 'Meu Painel');
    assert.equal(logged.secondaryButtonRoute, '/painel');
    assert.ok(logged.heroSubtitle.startsWith('Olá, João.'));
  }

  const admin = resolveHomeAuthCopy({
    isAuthenticated: true,
    mode: 'admin',
    userName: 'Admin Portal',
    defaultHeroSubtitle: 'Texto padrão.',
  });
  assert.equal(admin.primaryButtonLabel, 'Painel Admin');
  assert.equal(admin.primaryButtonRoute, '/admin');
});

test('resolvePlanosAuthCopy and resolveFooterAuthCopy adapt cleanly for guest, logged-in account, and admin', () => {
  const guestPlans = resolvePlanosAuthCopy({
    isAuthenticated: false,
    canPublishListings: false,
    canAccessAdmin: false,
  });
  assert.equal(guestPlans.freePlanCtaLabel, 'Criar Conta Grátis');
  assert.equal(guestPlans.freePlanRoute, '/cadastro');

  const userPlans = resolvePlanosAuthCopy({
    isAuthenticated: true,
    canPublishListings: true,
    canAccessAdmin: false,
  });
  assert.equal(userPlans.heading, 'Meu Plano e Upgrade');
  assert.equal(userPlans.freePlanCtaLabel, 'Publicar Anúncio');
  assert.equal(userPlans.freePlanRoute, '/anunciar');

  const guestFooter = resolveFooterAuthCopy({
    isAuthenticated: false,
    canAccessAdmin: false,
    canPublishListings: false,
  });
  assert.equal(guestFooter.accountLinkLabel, 'Entrar');
  assert.equal(guestFooter.actionButtonLabel, 'Planos');

  const userFooter = resolveFooterAuthCopy({
    isAuthenticated: true,
    canAccessAdmin: false,
    canPublishListings: true,
  });
  assert.equal(userFooter.accountLinkLabel, 'Meu Painel');
  assert.equal(userFooter.actionButtonLabel, 'Meu Plano');

  const adminFooter = resolveFooterAuthCopy({
    isAuthenticated: true,
    canAccessAdmin: true,
    canPublishListings: true,
  });
  assert.equal(adminFooter.accountLinkLabel, 'Painel Admin');
});
