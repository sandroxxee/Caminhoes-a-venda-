import test from 'node:test';
import assert from 'node:assert/strict';
import type { UserProfile } from '../types';
import {
  getRolePermissions,
  checkRouteAccess,
  canAccessAdsManagementPanel,
  sanitizeInternalRedirect,
  normalizeWhatsappNumber,
  sanitizeSocialUrl,
  validateRegistrationPayload,
  validateProfileUpdatePayload,
  needsSellerOnboarding,
  validateSellerActivationRequirements,
  resolvePartnerStoreIdForUser,
  syncPartnerStoreForUser,
} from './accessControl';

const makeUser = (role: UserProfile['role']): UserProfile => ({
  id: `u-${role}`,
  email: `${role}@teste.com`,
  nome: `Usuário ${role}`,
  telefone: '(11) 99999-1111',
  role,
  ativo: true,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
});

test('getRolePermissions strictly differentiates Visitante, Comprador, Vendedor, Revenda and Admin', () => {
  const visitor = getRolePermissions(null, 'comprador');
  assert.equal(visitor.mode, 'visitante');
  assert.equal(visitor.isAuthenticated, false);
  assert.equal(visitor.canAccessPanel, false);
  assert.equal(visitor.canPublishListings, false);
  assert.equal(visitor.canManageAdsPanel, false);
  assert.equal(visitor.canDownloadPdfReports, false);
  assert.equal(visitor.canUseMarketingTools, false);
  assert.equal(visitor.canAccessAdmin, false);
  assert.equal(visitor.headerCtaRoute, '/cadastro');

  const buyer = getRolePermissions(makeUser('comprador'), 'comprador');
  assert.equal(buyer.isAuthenticated, true);
  assert.equal(buyer.canAccessPanel, true);
  assert.equal(buyer.canUseFavorites, true);
  assert.equal(buyer.canUseChat, true);
  assert.equal(buyer.canSimulateFinancing, true);
  assert.equal(buyer.canDownloadPdfReports, true);
  assert.equal(buyer.canUseMarketingTools, false);
  assert.equal(buyer.canPublishListings, false);
  assert.equal(buyer.canManageAdsPanel, false);
  assert.equal(buyer.canIssueSalesDocuments, false);
  assert.equal(buyer.canAccessAdmin, false);

  const seller = getRolePermissions(makeUser('vendedor'), 'vendedor');
  assert.equal(seller.canPublishListings, true);
  assert.equal(seller.canManageAdsPanel, false);
  assert.equal(seller.canIssueSalesDocuments, true);
  assert.equal(seller.canDownloadPdfReports, true);
  assert.equal(seller.canUseMarketingTools, true);
  assert.equal(seller.canManageCompanyStorefront, false);
  assert.equal(seller.canAccessAdmin, false);

  const dealer = getRolePermissions(makeUser('revenda'), 'revenda');
  assert.equal(dealer.canPublishListings, true);
  assert.equal(dealer.canManageAdsPanel, true);
  assert.equal(dealer.canIssueSalesDocuments, true);
  assert.equal(dealer.canDownloadPdfReports, true);
  assert.equal(dealer.canUseMarketingTools, true);
  assert.equal(dealer.canManageCompanyStorefront, true);
  assert.equal(dealer.canAccessAdmin, false);

  const admin = getRolePermissions(makeUser('admin'), 'admin');
  assert.equal(admin.canAccessAdmin, true);
  assert.equal(admin.canManageAdsPanel, false);
  assert.equal(admin.canUseSupabaseAdminTools, true);
  assert.equal(admin.canIssueSalesDocuments, true);
  assert.equal(admin.canDownloadPdfReports, true);
  assert.equal(admin.canUseMarketingTools, true);
});

test('checkRouteAccess redirects unauthenticated and non-revenda users from /painel/anuncios to /login', () => {
  const visitorAds = checkRouteAccess('/painel/anuncios', null, 'comprador');
  assert.equal(visitorAds.allowed, false);
  if (!visitorAds.allowed) {
    assert.equal(visitorAds.reason, 'unauthenticated');
    assert.equal(visitorAds.redirectReason, 'unauthenticated');
    assert.equal(visitorAds.redirectTo, '/login?redirect=%2Fpainel%2Fanuncios&reason=unauthenticated');
  }

  for (const nonRevendaRole of ['comprador', 'vendedor', 'admin'] as const) {
    const res = checkRouteAccess('/painel/anuncios', makeUser(nonRevendaRole), nonRevendaRole);
    assert.equal(res.allowed, false);
    if (!res.allowed) {
      assert.equal(res.reason, 'forbidden_role');
      assert.equal(res.redirectReason, 'revenda_required');
      assert.equal(res.redirectTo, '/login?redirect=%2Fpainel%2Fanuncios&reason=revenda_required');
    }
  }

  const inactiveRevenda = { ...makeUser('revenda'), ativo: false };
  assert.equal(canAccessAdsManagementPanel(inactiveRevenda, 'revenda'), false);

  const activeRevenda = checkRouteAccess('/painel/anuncios', makeUser('revenda'), 'revenda');
  assert.equal(activeRevenda.allowed, true);
});

test('sanitizeInternalRedirect allows safe relative routes and blocks open redirects', () => {
  assert.equal(sanitizeInternalRedirect('/painel/anuncios'), '/painel/anuncios');
  assert.equal(sanitizeInternalRedirect('/painel?tab=1'), '/painel?tab=1');
  assert.equal(sanitizeInternalRedirect('//evil.com/phish'), null);
  assert.equal(sanitizeInternalRedirect('https://evil.com'), null);
  assert.equal(sanitizeInternalRedirect('javascript:alert(1)'), null);
});

test('checkRouteAccess blocks unauthenticated users from /painel, /anunciar and /admin', () => {
  const panelVisitor = checkRouteAccess('/painel', null, 'comprador');
  assert.equal(panelVisitor.allowed, false);
  if (!panelVisitor.allowed) assert.equal(panelVisitor.reason, 'unauthenticated');

  const publishBuyer = checkRouteAccess('/anunciar', makeUser('comprador'), 'comprador');
  assert.equal(publishBuyer.allowed, false);
  if (!publishBuyer.allowed) assert.equal(publishBuyer.reason, 'forbidden_role');

  const adminSeller = checkRouteAccess('/admin', makeUser('vendedor'), 'vendedor');
  assert.equal(adminSeller.allowed, false);
  if (!adminSeller.allowed) assert.equal(adminSeller.reason, 'forbidden_role');

  const publishSeller = checkRouteAccess('/anunciar', makeUser('vendedor'), 'vendedor');
  assert.equal(publishSeller.allowed, true);

  const adminUser = checkRouteAccess('/admin/usuarios', makeUser('admin'), 'admin');
  assert.equal(adminUser.allowed, true);
});

test('normalizeWhatsappNumber adds DDI 55 for 10/11-digit BR numbers and rejects short values', () => {
  assert.equal(normalizeWhatsappNumber('(11) 99988-7766'), '5511999887766');
  assert.equal(normalizeWhatsappNumber('5541988776655'), '5541988776655');
  assert.equal(normalizeWhatsappNumber('12345'), undefined);
});

test('sanitizeSocialUrl normalizes handles/domains and blocks javascript/data/localhost URLs', () => {
  const fb = sanitizeSocialUrl('facebook.com/parana.caminhoes', 'facebook');
  assert.equal(fb.ok, true);
  if (fb.ok) assert.equal(fb.url, 'https://facebook.com/parana.caminhoes');

  const ig = sanitizeSocialUrl('@paranacaminhoes', 'instagram');
  assert.equal(ig.ok, true);
  if (ig.ok) assert.equal(ig.url, 'https://instagram.com/paranacaminhoes');

  const site = sanitizeSocialUrl('https://paranacaminhoes.com.br', 'empresa');
  assert.equal(site.ok, true);

  assert.equal(sanitizeSocialUrl('javascript:alert(1)', 'empresa').ok, false);
  assert.equal(sanitizeSocialUrl('data:text/html,<h1>xss</h1>', 'facebook').ok, false);
  assert.equal(sanitizeSocialUrl('http://127.0.0.1/admin', 'empresa').ok, false);
});

test('validateRegistrationPayload blocks admin self-registration and validates revenda social links', () => {
  const adminAttempt = validateRegistrationPayload({
    nome: 'Tentativa Admin',
    email: 'hacker@teste.com',
    telefone: '(11) 99999-9999',
    senha: 'password123',
    role: 'admin',
  });
  assert.equal(adminAttempt.ok, false);

  const revendaMissingCompany = validateRegistrationPayload({
    nome: 'João Revenda',
    email: 'joao@revenda.com',
    telefone: '(41) 99988-7766',
    senha: 'password123',
    role: 'revenda',
  });
  assert.equal(revendaMissingCompany.ok, false);

  const validRevenda = validateRegistrationPayload({
    nome: 'João Revenda',
    email: 'JOAO@Revenda.com.br',
    telefone: '(41) 99988-7766',
    whatsapp: '(41) 99988-7766',
    senha: 'password123',
    role: 'revenda',
    empresa_nome: 'Sul Pesados Ltda',
    empresa_url: 'sulpesados.com.br',
    facebook_url: 'facebook.com/sulpesados',
    instagram_url: '@sulpesados',
    cidade: 'Curitiba',
    estado: 'pr',
  });
  assert.equal(validRevenda.ok, true);
  if (validRevenda.ok) {
    assert.equal(validRevenda.value.email, 'joao@revenda.com.br');
    assert.equal(validRevenda.value.whatsapp, '5541999887766');
    assert.equal(validRevenda.value.facebook_url, 'https://facebook.com/sulpesados');
    assert.equal(validRevenda.value.instagram_url, 'https://instagram.com/sulpesados');
    assert.equal(validRevenda.value.empresa_url, 'https://sulpesados.com.br/');
    assert.equal(validRevenda.value.estado, 'PR');
  }
});

test('validateProfileUpdatePayload blocks privilege escalation to admin', () => {
  const esc = validateProfileUpdatePayload({ role: 'admin' }, 'vendedor');
  assert.equal(esc.ok, false);

  const ok = validateProfileUpdatePayload(
    {
      whatsapp: '(19) 98877-6655',
      facebook_url: 'https://facebook.com/minhaloja',
      empresa_url: 'minhaloja.com.br',
      role: 'revenda',
    },
    'vendedor'
  );
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.value.whatsapp, '5519988776655');
    assert.equal(ok.value.role, 'revenda');
  }
});

test('validateRegistrationPayload allows simplified comprador signup without phone while requiring phone for vendedor/revenda', () => {
  const quickBuyer = validateRegistrationPayload({
    nome: 'Carlos Comprador',
    email: 'carlos@comprador.com',
    senha: 'password123',
    role: 'comprador',
  });
  assert.equal(quickBuyer.ok, true);
  if (quickBuyer.ok) {
    assert.equal(quickBuyer.value.role, 'comprador');
    assert.equal(quickBuyer.value.telefone, '');
    assert.equal(quickBuyer.value.whatsapp, undefined);
  }

  const sellerMissingPhone = validateRegistrationPayload({
    nome: 'Marcos Vendedor',
    email: 'marcos@vendedor.com',
    senha: 'password123',
    role: 'vendedor',
  });
  assert.equal(sellerMissingPhone.ok, false);
});

test('needsSellerOnboarding and validateSellerActivationRequirements enforce required seller and store fields', () => {
  assert.equal(needsSellerOnboarding(makeUser('comprador')), true);
  assert.equal(needsSellerOnboarding(makeUser('vendedor')), false);
  assert.equal(needsSellerOnboarding({ ...makeUser('revenda'), empresa_nome: undefined }), true);
  assert.equal(needsSellerOnboarding({ ...makeUser('revenda'), empresa_nome: 'Loja Sul' }), false);

  assert.equal(
    validateSellerActivationRequirements({
      role: 'vendedor',
      telefone: '(11) 99999-8888',
      cidade: 'São Paulo',
      estado: 'SP',
    }).ok,
    true
  );

  assert.equal(
    validateSellerActivationRequirements({
      role: 'revenda',
      telefone: '(11) 99999-8888',
      cidade: 'São Paulo',
      estado: 'SP',
    }).ok,
    false
  );
});

test('syncPartnerStoreForUser creates, updates, and resolves revenda storefronts without auto-verifying', () => {
  const revUser: UserProfile = {
    ...makeUser('revenda'),
    id: 'user-rev-nova',
    empresa_nome: 'Rodoviário Brasil Pesados',
    cidade: 'Joinville',
    estado: 'SC',
    whatsapp: '(47) 99887-7665',
  };

  const afterCreate = syncPartnerStoreForUser([], revUser);
  assert.equal(afterCreate.length, 1);
  assert.equal(afterCreate[0].id, 'rev-user-rev-nova');
  assert.equal(afterCreate[0].owner_user_id, 'user-rev-nova');
  assert.equal(afterCreate[0].nome, 'Rodoviário Brasil Pesados');
  assert.equal(afterCreate[0].slug, 'rodoviario-brasil-pesados');
  assert.equal(afterCreate[0].verificado, false);
  assert.equal(afterCreate[0].whatsapp, '5547998877665');
  assert.equal(resolvePartnerStoreIdForUser(afterCreate, revUser), 'rev-user-rev-nova');

  const updatedRev = { ...revUser, empresa_nome: 'Rodoviário Sul Caminhões', cidade: 'Itajaí' };
  const afterUpdate = syncPartnerStoreForUser(afterCreate, updatedRev);
  assert.equal(afterUpdate.length, 1);
  assert.equal(afterUpdate[0].nome, 'Rodoviário Sul Caminhões');
  assert.equal(afterUpdate[0].cidade, 'Itajaí');

  const downgraded = syncPartnerStoreForUser(afterUpdate, { ...updatedRev, role: 'vendedor' });
  assert.equal(downgraded[0].ativo, false);
  assert.equal(resolvePartnerStoreIdForUser(downgraded, { id: 'user-vendedor', role: 'vendedor' }), undefined);
});

