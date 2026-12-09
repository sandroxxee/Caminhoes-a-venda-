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

test('getRolePermissions unifies all non-admin logged-in accounts while strictly isolating Visitante and Admin', () => {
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

  for (const standardRole of ['comprador', 'vendedor', 'revenda'] as const) {
    const perms = getRolePermissions(makeUser(standardRole), standardRole);
    assert.equal(perms.isAuthenticated, true);
    assert.equal(perms.canAccessPanel, true);
    assert.equal(perms.canUseFavorites, true);
    assert.equal(perms.canUseChat, true);
    assert.equal(perms.canSimulateFinancing, true);
    assert.equal(perms.canPublishListings, true);
    assert.equal(perms.canManageOwnListings, true);
    assert.equal(perms.canManageAdsPanel, true);
    assert.equal(perms.canIssueSalesDocuments, true);
    assert.equal(perms.canDownloadPdfReports, true);
    assert.equal(perms.canUseMarketingTools, true);
    assert.equal(perms.canManageCompanyStorefront, true);
    assert.equal(perms.canAccessAdmin, false);
    assert.equal(perms.canUseSupabaseAdminTools, false);
    assert.equal(perms.headerCtaLabel, 'Anunciar');
    assert.equal(perms.headerCtaRoute, '/anunciar');
  }

  const admin = getRolePermissions(makeUser('admin'), 'admin');
  assert.equal(admin.canAccessAdmin, true);
  assert.equal(admin.canManageAdsPanel, true);
  assert.equal(admin.canUseSupabaseAdminTools, true);
  assert.equal(admin.canIssueSalesDocuments, true);
  assert.equal(admin.canDownloadPdfReports, true);
  assert.equal(admin.canUseMarketingTools, true);
});

test('checkRouteAccess redirects only unauthenticated or inactive users from /painel/anuncios to /login', () => {
  const visitorAds = checkRouteAccess('/painel/anuncios', null, 'comprador');
  assert.equal(visitorAds.allowed, false);
  if (!visitorAds.allowed) {
    assert.equal(visitorAds.reason, 'unauthenticated');
    assert.equal(visitorAds.redirectReason, 'unauthenticated');
    assert.equal(visitorAds.redirectTo, '/login?redirect=%2Fpainel%2Fanuncios&reason=unauthenticated');
  }

  for (const activeRole of ['comprador', 'vendedor', 'revenda', 'admin'] as const) {
    const res = checkRouteAccess('/painel/anuncios', makeUser(activeRole), activeRole);
    assert.equal(res.allowed, true);
  }

  const inactiveUser = { ...makeUser('vendedor'), ativo: false };
  assert.equal(canAccessAdsManagementPanel(inactiveUser, 'vendedor'), false);
});

test('sanitizeInternalRedirect allows safe relative routes and blocks open redirects', () => {
  assert.equal(sanitizeInternalRedirect('/painel/anuncios'), '/painel/anuncios');
  assert.equal(sanitizeInternalRedirect('/painel?tab=1'), '/painel?tab=1');
  assert.equal(sanitizeInternalRedirect('//evil.com/phish'), null);
  assert.equal(sanitizeInternalRedirect('https://evil.com'), null);
  assert.equal(sanitizeInternalRedirect('javascript:alert(1)'), null);
});

test('checkRouteAccess blocks visitors from /painel and /anunciar, allows any logged-in account to publish, and restricts /admin to admin only', () => {
  const panelVisitor = checkRouteAccess('/painel', null, 'comprador');
  assert.equal(panelVisitor.allowed, false);
  if (!panelVisitor.allowed) assert.equal(panelVisitor.reason, 'unauthenticated');

  const publishVisitor = checkRouteAccess('/anunciar', null, 'comprador');
  assert.equal(publishVisitor.allowed, false);
  if (!publishVisitor.allowed) assert.equal(publishVisitor.reason, 'unauthenticated');

  for (const role of ['comprador', 'vendedor', 'revenda'] as const) {
    assert.equal(checkRouteAccess('/anunciar', makeUser(role), role).allowed, true);
    const adminAttempt = checkRouteAccess('/admin', makeUser(role), role);
    assert.equal(adminAttempt.allowed, false);
    if (!adminAttempt.allowed) assert.equal(adminAttempt.reason, 'forbidden_role');
  }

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

test('validateRegistrationPayload blocks admin self-registration and supports unified signup with optional fields', () => {
  const adminAttempt = validateRegistrationPayload({
    nome: 'Tentativa Admin',
    email: 'hacker@teste.com',
    telefone: '(11) 99999-9999',
    senha: 'password123',
    role: 'admin',
  });
  assert.equal(adminAttempt.ok, false);

  const quickUnified = validateRegistrationPayload({
    nome: 'Carlos Silva',
    email: 'CARLOS@Exemplo.com.br',
    senha: 'password123',
  });
  assert.equal(quickUnified.ok, true);
  if (quickUnified.ok) {
    assert.equal(quickUnified.value.email, 'carlos@exemplo.com.br');
    assert.equal(quickUnified.value.role, 'vendedor');
    assert.equal(quickUnified.value.telefone, '');
  }

  const withCompany = validateRegistrationPayload({
    nome: 'João Revenda',
    email: 'JOAO@Revenda.com.br',
    telefone: '(41) 99988-7766',
    whatsapp: '(41) 99988-7766',
    senha: 'password123',
    empresa_nome: 'Sul Pesados Ltda',
    empresa_url: 'sulpesados.com.br',
    facebook_url: 'facebook.com/sulpesados',
    instagram_url: '@sulpesados',
    cidade: 'Curitiba',
    estado: 'pr',
  });
  assert.equal(withCompany.ok, true);
  if (withCompany.ok) {
    assert.equal(withCompany.value.role, 'revenda');
    assert.equal(withCompany.value.whatsapp, '5541999887766');
    assert.equal(withCompany.value.facebook_url, 'https://facebook.com/sulpesados');
    assert.equal(withCompany.value.instagram_url, 'https://instagram.com/sulpesados');
    assert.equal(withCompany.value.empresa_url, 'https://sulpesados.com.br/');
    assert.equal(withCompany.value.estado, 'PR');
  }
});

test('validateProfileUpdatePayload blocks privilege escalation to admin and allows optional phone updates', () => {
  const esc = validateProfileUpdatePayload({ role: 'admin' }, 'vendedor');
  assert.equal(esc.ok, false);

  const ok = validateProfileUpdatePayload(
    {
      whatsapp: '(19) 98877-6655',
      facebook_url: 'https://facebook.com/minhaloja',
      empresa_url: 'minhaloja.com.br',
      telefone: '',
    },
    'vendedor'
  );
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.value.whatsapp, '5519988776655');
    assert.equal(ok.value.telefone, '');
  }

  assert.equal(needsSellerOnboarding(null), true);
  assert.equal(needsSellerOnboarding(makeUser('comprador')), false);
  assert.equal(needsSellerOnboarding(makeUser('vendedor')), false);
});

test('syncPartnerStoreForUser links storefront whenever empresa_nome is provided without auto-verifying', () => {
  const userWithStore: UserProfile = {
    ...makeUser('vendedor'),
    id: 'user-loja-nova',
    empresa_nome: 'Rodoviário Brasil Pesados',
    cidade: 'Joinville',
    estado: 'SC',
    whatsapp: '(47) 99887-7665',
  };

  const afterCreate = syncPartnerStoreForUser([], userWithStore);
  assert.equal(afterCreate.length, 1);
  assert.equal(afterCreate[0].id, 'rev-user-loja-nova');
  assert.equal(afterCreate[0].owner_user_id, 'user-loja-nova');
  assert.equal(afterCreate[0].nome, 'Rodoviário Brasil Pesados');
  assert.equal(afterCreate[0].slug, 'rodoviario-brasil-pesados');
  assert.equal(afterCreate[0].verificado, false);
  assert.equal(afterCreate[0].whatsapp, '5547998877665');
  assert.equal(resolvePartnerStoreIdForUser(afterCreate, userWithStore), 'rev-user-loja-nova');

  const clearedStore = syncPartnerStoreForUser(afterCreate, { ...userWithStore, empresa_nome: undefined });
  assert.equal(clearedStore[0].ativo, false);
  assert.equal(resolvePartnerStoreIdForUser(clearedStore, { id: 'user-sem-loja', role: 'vendedor' }), undefined);
});

test('validateProfileUpdatePayload validates YouTube, TikTok, LinkedIn, bio, avatar_url, and partner logo sync', () => {
  const valid = validateProfileUpdatePayload(
    {
      youtube_url: '@canalpesados',
      tiktok_url: '@revendatiktok',
      linkedin_url: 'linkedin.com/in/carlos-transportes',
      bio: 'Especialista em cavalos mecânicos 6x2 e carretas.',
      avatar_url: '/api/media/avatars/abcdef1234567890_1700000000000.webp',
      unlink_google: true,
    },
    'vendedor'
  );
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.value.youtube_url, 'https://youtube.com/@canalpesados');
    assert.equal(valid.value.tiktok_url, 'https://tiktok.com/@revendatiktok');
    assert.equal(valid.value.linkedin_url, 'https://linkedin.com/in/carlos-transportes');
    assert.equal(valid.value.bio, 'Especialista em cavalos mecânicos 6x2 e carretas.');
    assert.equal(
      valid.value.avatar_url,
      '/api/media/avatars/abcdef1234567890_1700000000000.webp'
    );
    assert.equal(valid.value.unlink_google, true);
  }

  const badAvatar = validateProfileUpdatePayload(
    { avatar_url: 'javascript:alert(1)' },
    'vendedor'
  );
  assert.equal(badAvatar.ok, false);

  const syncedPartners = syncPartnerStoreForUser(
    [
      {
        id: 'rev-u1',
        owner_user_id: 'u1',
        nome: 'Loja Teste',
        slug: 'loja-teste',
        logo: '/assets/old.jpg',
        banner: '/assets/banner.jpg',
        cidade: 'Curitiba',
        estado: 'PR',
        telefone: '',
        whatsapp: '',
        ativo: true,
        verificado: false,
        nota: 5,
        avaliacoes_count: 0,
        tipo: 'revenda',
        created_at: new Date().toISOString(),
      },
    ],
    {
      ...makeUser('revenda'),
      id: 'u1',
      empresa_nome: 'Loja Teste',
      avatar_url: '/api/media/avatars/1234567890abcdef_1700000000000.webp',
    }
  );
  assert.equal(
    syncedPartners[0].logo,
    '/api/media/avatars/1234567890abcdef_1700000000000.webp'
  );
});
