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

const makeUser = (
  role: UserProfile['role'],
  overrides: Partial<UserProfile> = {}
): UserProfile => ({
  id: `u-${role}`,
  email: `${role}@teste.com`,
  nome: `Usuário ${role}`,
  telefone: '(11) 99999-1111',
  role,
  ativo: true,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
  ...overrides,
});

test('getRolePermissions enforces strict plan tiers (Visitante, Grátis, Destaque VIP, Revenda Pro) and reserves full access exclusively for Admin', () => {
  const visitor = getRolePermissions(null, 'comprador');
  assert.equal(visitor.mode, 'visitante');
  assert.equal(visitor.planTier, 'visitante');
  assert.equal(visitor.isAuthenticated, false);
  assert.equal(visitor.hasPaidPlan, false);
  assert.equal(visitor.listingLimit, 0);
  assert.equal(visitor.canAccessPanel, false);
  assert.equal(visitor.canPublishListings, false);
  assert.equal(visitor.canManageAdsPanel, false);
  assert.equal(visitor.canUseAiImageLab, false);
  assert.equal(visitor.canUseBulkTools, false);
  assert.equal(visitor.canIssueSalesDocuments, false);
  assert.equal(visitor.canDownloadPdfReports, false);
  assert.equal(visitor.canUseMarketingTools, false);
  assert.equal(visitor.canManageCompanyStorefront, false);
  assert.equal(visitor.canUseVideoStudio, false);
  assert.equal(visitor.canAccessAdmin, false);
  assert.equal(visitor.headerCtaRoute, '/cadastro');

  // Free accounts (regardless of comprador/vendedor/revenda role) get only free features + 1 listing
  for (const standardRole of ['comprador', 'vendedor', 'revenda'] as const) {
    const perms = getRolePermissions(makeUser(standardRole), standardRole);
    assert.equal(perms.isAuthenticated, true);
    assert.equal(perms.planTier, 'gratis');
    assert.equal(perms.hasPaidPlan, false);
    assert.equal(perms.listingLimit, 1);
    assert.equal(perms.canAccessPanel, true);
    assert.equal(perms.canUseFavorites, true);
    assert.equal(perms.canUseChat, true);
    assert.equal(perms.canSimulateFinancing, true);
    assert.equal(perms.canPublishListings, true);
    assert.equal(perms.canManageOwnListings, true);
    assert.equal(perms.canManageAdsPanel, true);
    assert.equal(perms.canUseAiImageLab, false);
    assert.equal(perms.canUseBulkTools, false);
    assert.equal(perms.canIssueSalesDocuments, false);
    assert.equal(perms.canDownloadPdfReports, false);
    assert.equal(perms.canUseMarketingTools, false);
    assert.equal(perms.canManageCompanyStorefront, false);
    assert.equal(perms.canUseVideoStudio, false);
    assert.equal(perms.canAccessAdmin, false);
    assert.equal(perms.canUseSupabaseAdminTools, false);
    assert.equal(perms.headerCtaLabel, 'Anunciar');
    assert.equal(perms.headerCtaRoute, '/anunciar');
  }

  // Destaque VIP Ouro unlocks AI Image Lab, Bulk tools, PDF/Documents, up to 5 listings (still no Broadcast/Video/Admin)
  const vip = getRolePermissions(
    makeUser('vendedor', { plano_id: 'plano-destaque', plano_status: 'ativo' }),
    'vendedor'
  );
  assert.equal(vip.planTier, 'destaque');
  assert.equal(vip.hasPaidPlan, true);
  assert.equal(vip.listingLimit, 5);
  assert.equal(vip.canUseAiImageLab, true);
  assert.equal(vip.canUseBulkTools, true);
  assert.equal(vip.canIssueSalesDocuments, true);
  assert.equal(vip.canDownloadPdfReports, true);
  assert.equal(vip.canUseMarketingTools, false);
  assert.equal(vip.canManageCompanyStorefront, false);
  assert.equal(vip.canUseVideoStudio, false);
  assert.equal(vip.canAccessAdmin, false);

  // Revenda Pro unlocks everything in VIP + Marketing Broadcast + Storefront + 50 listings (still no Video/Admin)
  const revendaPro = getRolePermissions(
    makeUser('revenda', { plano_id: 'plano-revenda', plano_status: 'ativo' }),
    'revenda'
  );
  assert.equal(revendaPro.planTier, 'revenda');
  assert.equal(revendaPro.hasPaidPlan, true);
  assert.equal(revendaPro.listingLimit, 50);
  assert.equal(revendaPro.canUseAiImageLab, true);
  assert.equal(revendaPro.canUseBulkTools, true);
  assert.equal(revendaPro.canIssueSalesDocuments, true);
  assert.equal(revendaPro.canDownloadPdfReports, true);
  assert.equal(revendaPro.canUseMarketingTools, true);
  assert.equal(revendaPro.canManageCompanyStorefront, true);
  assert.equal(revendaPro.canUseVideoStudio, false);
  assert.equal(revendaPro.canAccessAdmin, false);

  // Admin is the ONLY account with unrestricted access across all tools including Video Studio and Admin panel
  const admin = getRolePermissions(makeUser('admin'), 'admin');
  assert.equal(admin.planTier, 'admin');
  assert.equal(admin.canAccessAdmin, true);
  assert.equal(admin.canManageAdsPanel, true);
  assert.equal(admin.canUseSupabaseAdminTools, true);
  assert.equal(admin.canUseAiImageLab, true);
  assert.equal(admin.canUseBulkTools, true);
  assert.equal(admin.canIssueSalesDocuments, true);
  assert.equal(admin.canDownloadPdfReports, true);
  assert.equal(admin.canUseMarketingTools, true);
  assert.equal(admin.canManageCompanyStorefront, true);
  assert.equal(admin.canUseVideoStudio, true);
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

test('checkRouteAccess enforces paid plan tiers on AI lab & broadcast routes and locks video studio to admin only', () => {
  const freeUser = makeUser('vendedor');
  const vipUser = makeUser('vendedor', { plano_id: 'plano-destaque', plano_status: 'ativo' });
  const revendaUser = makeUser('revenda', { plano_id: 'plano-revenda', plano_status: 'ativo' });
  const adminUser = makeUser('admin');

  // Commercial video routes are locked to admin ONLY
  for (const videoRoute of ['/video-comercial', '/comercial', '/animar-video']) {
    assert.equal(checkRouteAccess(videoRoute, null, 'comprador').allowed, false);
    assert.equal(checkRouteAccess(videoRoute, freeUser, 'vendedor').allowed, false);
    assert.equal(checkRouteAccess(videoRoute, vipUser, 'vendedor').allowed, false);
    assert.equal(checkRouteAccess(videoRoute, revendaUser, 'revenda').allowed, false);
    assert.equal(checkRouteAccess(videoRoute, adminUser, 'admin').allowed, true);
  }

  // AI Image Lab & Creative Studio require Destaque VIP Ouro or higher
  for (const aiRoute of ['/painel/estudio-ia', '/laboratorio-ia', '/painel/artes']) {
    const freeAttempt = checkRouteAccess(aiRoute, freeUser, 'vendedor');
    assert.equal(freeAttempt.allowed, false);
    if (!freeAttempt.allowed) assert.equal(freeAttempt.reason, 'plan_required');
    assert.equal(checkRouteAccess(aiRoute, vipUser, 'vendedor').allowed, true);
    assert.equal(checkRouteAccess(aiRoute, revendaUser, 'revenda').allowed, true);
    assert.equal(checkRouteAccess(aiRoute, adminUser, 'admin').allowed, true);
  }

  // Multichannel Broadcast requires Revenda Pro or Admin
  const freeBroadcast = checkRouteAccess('/painel/divulgacao', freeUser, 'vendedor');
  assert.equal(freeBroadcast.allowed, false);
  if (!freeBroadcast.allowed) assert.equal(freeBroadcast.reason, 'plan_required');
  const vipBroadcast = checkRouteAccess('/painel/divulgacao', vipUser, 'vendedor');
  assert.equal(vipBroadcast.allowed, false);
  if (!vipBroadcast.allowed) assert.equal(vipBroadcast.reason, 'plan_required');
  assert.equal(checkRouteAccess('/painel/divulgacao', revendaUser, 'revenda').allowed, true);
  assert.equal(checkRouteAccess('/painel/divulgacao', adminUser, 'admin').allowed, true);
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
