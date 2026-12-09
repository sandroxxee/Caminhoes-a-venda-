import type { AccessMode, PartnerStore, UserProfile, UserRole } from '../types';

export interface RolePermissions {
  mode: AccessMode;
  isAuthenticated: boolean;
  label: string;
  shortLabel: string;
  panelTitle: string;
  panelSubtitle: string;
  badgeClass: string;
  // Header & menu visibility
  canAccessPanel: boolean;
  canUseFavorites: boolean;
  canUseChat: boolean;
  canPublishListings: boolean;
  canManageOwnListings: boolean;
  canManageAdsPanel: boolean;
  canUseVideoStudio: boolean;
  canIssueSalesDocuments: boolean;
  canDownloadPdfReports: boolean;
  canUseMarketingTools: boolean;
  canSimulateFinancing: boolean;
  canManageCompanyStorefront: boolean;
  canAccessAdmin: boolean;
  canUseSupabaseAdminTools: boolean;
  // Primary CTA in header
  headerCtaLabel: string;
  headerCtaRoute: string;
}

/**
 * Permission check for the Ads Management Panel (/painel/anuncios).
 * Available to any authenticated active account (admin or standard user).
 */
export function canAccessAdsManagementPanel(
  currentUser: UserProfile | null,
  _userRole?: UserRole
): boolean {
  return Boolean(currentUser && currentUser.ativo);
}

/**
 * Validates an internal redirect path to prevent open-redirect vulnerabilities.
 * Only permits relative paths starting with a single '/' (blocks '//', protocols, etc.).
 */
export function sanitizeInternalRedirect(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) {
    return null;
  }
  if (/^\/[a-zA-Z0-9/_-]*(\?[a-zA-Z0-9_=&%-]*)?$/.test(trimmed)) {
    return trimmed;
  }
  return null;
}

export function buildLoginRedirectUrl(
  targetPath: string,
  reason: 'unauthenticated' | 'revenda_required' = 'unauthenticated'
): string {
  const safeTarget = sanitizeInternalRedirect(targetPath) || '/painel/anuncios';
  const params = new URLSearchParams({
    redirect: safeTarget,
    reason,
  });
  return `/login?${params.toString()}`;
}

const PUBLIC_SELF_REGISTER_ROLES = new Set<UserRole>(['comprador', 'vendedor', 'revenda']);

export const BRAZILIAN_UFS = [
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO',
  'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI',
  'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO',
] as const;

export function getAccessMode(currentUser: UserProfile | null, userRole: UserRole): AccessMode {
  if (!currentUser) return 'visitante';
  return userRole;
}

export function getRolePermissions(currentUser: UserProfile | null, userRole: UserRole): RolePermissions {
  const mode = getAccessMode(currentUser, userRole);

  if (mode === 'visitante') {
    return {
      mode: 'visitante',
      isAuthenticated: false,
      label: 'Visitante (Deslogado)',
      shortLabel: 'Visitante',
      panelTitle: 'Acesso Restrito',
      panelSubtitle: 'Entre ou crie sua conta gratuita para salvar favoritos, conversar e anunciar.',
      badgeClass: 'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-600/50',
      canAccessPanel: false,
      canUseFavorites: false,
      canUseChat: false,
      canPublishListings: false,
      canManageOwnListings: false,
      canManageAdsPanel: false,
      canUseVideoStudio: false,
      canIssueSalesDocuments: false,
      canDownloadPdfReports: false,
      canUseMarketingTools: false,
      canSimulateFinancing: true,
      canManageCompanyStorefront: false,
      canAccessAdmin: false,
      canUseSupabaseAdminTools: false,
      headerCtaLabel: 'Criar Conta',
      headerCtaRoute: '/cadastro',
    };
  }

  if (mode === 'admin') {
    return {
      mode: 'admin',
      isAuthenticated: true,
      label: 'Administrador',
      shortLabel: 'Admin',
      panelTitle: 'Painel do Administrador',
      panelSubtitle: 'Acesso total ao portal: gestão de anúncios, documentos PDF, integração Supabase e moderação administrativa.',
      badgeClass: 'bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-500/15 dark:text-[#fde047] dark:border-amber-400/45',
      canAccessPanel: true,
      canUseFavorites: true,
      canUseChat: true,
      canPublishListings: true,
      canManageOwnListings: true,
      canManageAdsPanel: canAccessAdsManagementPanel(currentUser, userRole),
      canUseVideoStudio: true,
      canIssueSalesDocuments: true,
      canDownloadPdfReports: true,
      canUseMarketingTools: true,
      canSimulateFinancing: true,
      canManageCompanyStorefront: true,
      canAccessAdmin: true,
      canUseSupabaseAdminTools: true,
      headerCtaLabel: 'Anunciar',
      headerCtaRoute: '/anunciar',
    };
  }

  // Unified authenticated user account (no comprador / vendedor / revenda separation)
  return {
    mode,
    isAuthenticated: true,
    label: 'Minha Conta',
    shortLabel: 'Conta',
    panelTitle: 'Meu Painel',
    panelSubtitle: 'Gerencie seus anúncios, favoritos, mensagens, documentos e dados da loja em uma única conta.',
    badgeClass: 'bg-blue-50 text-[#1d4ed8] border-blue-200 dark:bg-blue-500/15 dark:text-[#38bdf8] dark:border-blue-400/40',
    canAccessPanel: true,
    canUseFavorites: true,
    canUseChat: true,
    canPublishListings: true,
    canManageOwnListings: true,
    canManageAdsPanel: canAccessAdsManagementPanel(currentUser, userRole),
    canUseVideoStudio: true,
    canIssueSalesDocuments: true,
    canDownloadPdfReports: true,
    canUseMarketingTools: true,
    canSimulateFinancing: true,
    canManageCompanyStorefront: true,
    canAccessAdmin: false,
    canUseSupabaseAdminTools: false,
    headerCtaLabel: 'Anunciar',
    headerCtaRoute: '/anunciar',
  };
}

export type RouteAccessResult =
  | { allowed: true }
  | {
      allowed: false;
      reason: 'unauthenticated' | 'forbidden_role';
      title: string;
      description: string;
      requiredRolesLabel: string;
      redirectTo?: string;
      redirectReason?: 'unauthenticated' | 'revenda_required';
    };

export function checkRouteAccess(
  pathname: string,
  currentUser: UserProfile | null,
  userRole: UserRole
): RouteAccessResult {
  const cleanPath = pathname.split('?')[0];
  const perms = getRolePermissions(currentUser, userRole);

  if (cleanPath === '/painel/anuncios') {
    if (!perms.isAuthenticated || !canAccessAdsManagementPanel(currentUser, userRole)) {
      return {
        allowed: false,
        reason: 'unauthenticated',
        title: 'Faça Login para Gerenciar seus Anúncios',
        description:
          'Entre na sua conta para visualizar, editar e acompanhar seus veículos anunciados.',
        requiredRolesLabel: 'Conta Logada',
        redirectTo: buildLoginRedirectUrl('/painel/anuncios', 'unauthenticated'),
        redirectReason: 'unauthenticated',
      };
    }
    return { allowed: true };
  }

  if (cleanPath.startsWith('/admin')) {
    if (!perms.isAuthenticated) {
      return {
        allowed: false,
        reason: 'unauthenticated',
        title: 'Acesso Administrativo Restrito',
        description: 'Faça login com uma conta de Administrador para acessar as ferramentas de moderação e configuração.',
        requiredRolesLabel: 'Administrador',
      };
    }
    if (!perms.canAccessAdmin) {
      return {
        allowed: false,
        reason: 'forbidden_role',
        title: 'Área Exclusiva da Administração',
        description: 'Esta conta não possui permissão para acessar o painel administrativo.',
        requiredRolesLabel: 'Administrador',
      };
    }
    return { allowed: true };
  }

  if (
    cleanPath === '/anunciar' ||
    cleanPath === '/animar-video' ||
    cleanPath === '/estudio-artes' ||
    cleanPath === '/artes-reels' ||
    cleanPath === '/painel/divulgacao' ||
    cleanPath === '/painel/artes' ||
    cleanPath === '/painel/estudio-ia' ||
    cleanPath === '/laboratorio-ia'
  ) {
    if (!perms.isAuthenticated) {
      return {
        allowed: false,
        reason: 'unauthenticated',
        title: 'Entre ou Crie sua Conta para Anunciar',
        description: 'Para publicar caminhões, criar artes, vídeos ou gerenciar anúncios, entre na sua conta ou cadastre-se gratuitamente.',
        requiredRolesLabel: 'Conta Logada',
      };
    }
    return { allowed: true };
  }

  if (cleanPath.startsWith('/painel')) {
    if (!perms.isAuthenticated) {
      return {
        allowed: false,
        reason: 'unauthenticated',
        title: 'Faça Login para Acessar seu Painel',
        description: 'Seu painel reúne anúncios, favoritos, mensagens, alertas de preço e dados da sua conta.',
        requiredRolesLabel: 'Conta Logada',
      };
    }
    return { allowed: true };
  }

  return { allowed: true };
}

/**
 * Normalizes a Brazilian WhatsApp phone number into clean digits with DDI 55.
 * Returns undefined if empty or too short (< 10 digits).
 */
export function normalizeWhatsappNumber(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const digits = raw.replace(/\D/g, '');
  if (!digits) return undefined;
  if (digits.length < 10 || digits.length > 15) return undefined;
  if (digits.length === 10 || digits.length === 11) {
    return `55${digits}`;
  }
  return digits;
}

export function buildWhatsappLink(raw: unknown, presetMessage?: string): string | undefined {
  const digits = normalizeWhatsappNumber(raw);
  if (!digits) return undefined;
  if (presetMessage && presetMessage.trim()) {
    return `https://wa.me/${digits}?text=${encodeURIComponent(presetMessage.trim())}`;
  }
  return `https://wa.me/${digits}`;
}

/**
 * Strictly validates and normalizes an external social or company URL.
 * Supports @handles for Instagram and bare domains (adds https://),
 * while strictly blocking javascript:, data:, vbscript:, file:, etc.
 */
export type SocialPlatform =
  | 'facebook'
  | 'instagram'
  | 'youtube'
  | 'tiktok'
  | 'linkedin'
  | 'empresa';

export function sanitizeSocialUrl(
  raw: unknown,
  platform: SocialPlatform = 'empresa'
): { ok: true; url?: string } | { ok: false; error: string } {
  if (raw === undefined || raw === null) return { ok: true, url: undefined };
  if (typeof raw !== 'string') {
    return { ok: false, error: 'Formato de link inválido.' };
  }

  const trimmed = raw.trim();
  if (!trimmed) return { ok: true, url: undefined };
  if (trimmed.length > 320) {
    return { ok: false, error: 'O link informado é muito longo (máximo 320 caracteres).' };
  }

  // Explicitly reject dangerous schemes before normalizing
  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('data:') ||
    lower.startsWith('vbscript:') ||
    lower.startsWith('file:') ||
    lower.startsWith('blob:')
  ) {
    return { ok: false, error: 'Protocolo de link não permitido por segurança. Use https://.' };
  }

  let candidate = trimmed;

  // Support convenient handle shortcuts for Instagram, Facebook, YouTube, TikTok & LinkedIn
  if (platform === 'instagram' && /^@?[a-zA-Z0-9._]{2,40}$/.test(trimmed)) {
    const handle = trimmed.replace(/^@/, '');
    candidate = `https://instagram.com/${handle}`;
  } else if (platform === 'facebook' && /^@?[a-zA-Z0-9.]{3,60}$/.test(trimmed) && !trimmed.includes(' ')) {
    const handle = trimmed.replace(/^@/, '');
    candidate = `https://facebook.com/${handle}`;
  } else if (platform === 'tiktok' && /^@?[a-zA-Z0-9._]{2,40}$/.test(trimmed)) {
    const handle = trimmed.replace(/^@/, '');
    candidate = `https://tiktok.com/@${handle}`;
  } else if (platform === 'youtube' && /^@[a-zA-Z0-9._-]{2,50}$/.test(trimmed)) {
    candidate = `https://youtube.com/${trimmed}`;
  } else if (platform === 'linkedin' && /^[a-zA-Z0-9-]{3,80}$/.test(trimmed)) {
    candidate = `https://linkedin.com/in/${trimmed}`;
  } else if (!/^https?:\/\//i.test(trimmed)) {
    if (trimmed.includes(' ') || !trimmed.includes('.')) {
      const exampleByPlatform: Record<SocialPlatform, string> = {
        facebook: 'facebook.com/suaempresa',
        instagram: 'instagram.com/suaempresa',
        youtube: 'youtube.com/@seucanal',
        tiktok: 'tiktok.com/@suaempresa',
        linkedin: 'linkedin.com/in/seuperfil',
        empresa: 'suaempresa.com.br',
      };
      return {
        ok: false,
        error: `Informe um endereço válido (ex.: https://${exampleByPlatform[platform]}).`,
      };
    }
    candidate = `https://${trimmed}`;
  }

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return { ok: false, error: 'Endereço URL inválido.' };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { ok: false, error: 'Apenas links HTTP ou HTTPS são permitidos.' };
  }

  const host = parsed.hostname.toLowerCase();
  if (!host || !host.includes('.') || host === 'localhost' || /^127\.|^10\.|^192\.168\.|^169\.254\./.test(host)) {
    return { ok: false, error: 'Informe um domínio público válido.' };
  }

  return { ok: true, url: parsed.toString() };
}

export function sanitizeAvatarUrl(
  raw: unknown
): { ok: true; url?: string } | { ok: false; error: string } {
  if (raw === undefined || raw === null) return { ok: true, url: undefined };
  if (typeof raw !== 'string') {
    return { ok: false, error: 'Formato de foto de perfil inválido.' };
  }

  const trimmed = raw.trim();
  if (!trimmed) return { ok: true, url: undefined };

  if (trimmed.startsWith('/api/media/avatars/') || trimmed.startsWith('/assets/')) {
    if (trimmed.includes('..') || trimmed.length > 260) {
      return { ok: false, error: 'Caminho de avatar inválido.' };
    }
    return { ok: true, url: trimmed };
  }

  if (/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    if (trimmed.length > 800_000) {
      return { ok: false, error: 'Foto muito grande. Escolha uma imagem menor (até 500 KB).' };
    }
    return { ok: true, url: trimmed };
  }

  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('data:') ||
    lower.startsWith('vbscript:') ||
    lower.startsWith('file:') ||
    lower.startsWith('blob:')
  ) {
    return { ok: false, error: 'URL da foto não permitida por segurança.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
  } catch {
    return { ok: false, error: 'Informe uma URL válida para a foto de perfil.' };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { ok: false, error: 'Use um link HTTPS válido para a foto de perfil.' };
  }

  const host = parsed.hostname.toLowerCase();
  if (!host || !host.includes('.') || host === 'localhost' || /^127\.|^10\.|^192\.168\.|^169\.254\./.test(host)) {
    return { ok: false, error: 'URL da foto deve apontar para um endereço público válido.' };
  }

  return { ok: true, url: parsed.toString() };
}

export interface RegistrationPayloadInput {
  nome: unknown;
  email: unknown;
  telefone?: unknown;
  senha: unknown;
  role?: unknown;
  whatsapp?: unknown;
  facebook_url?: unknown;
  instagram_url?: unknown;
  empresa_nome?: unknown;
  empresa_url?: unknown;
  cidade?: unknown;
  estado?: unknown;
}

export interface ValidatedRegistrationPayload {
  nome: string;
  email: string;
  telefone: string;
  senha: string;
  role: 'comprador' | 'vendedor' | 'revenda';
  whatsapp?: string;
  facebook_url?: string;
  instagram_url?: string;
  empresa_nome?: string;
  empresa_url?: string;
  cidade?: string;
  estado?: string;
}

export function isAllowedPublicRole(role: unknown): role is 'comprador' | 'vendedor' | 'revenda' {
  return typeof role === 'string' && PUBLIC_SELF_REGISTER_ROLES.has(role as UserRole);
}

export function validateRegistrationPayload(
  input: RegistrationPayloadInput
): { ok: true; value: ValidatedRegistrationPayload } | { ok: false; error: string } {
  const nome = typeof input.nome === 'string' ? input.nome.trim() : '';
  if (nome.length < 3 || nome.length > 120) {
    return { ok: false, error: 'Informe seu nome completo ou razão social (mínimo 3 caracteres).' };
  }

  const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 160) {
    return { ok: false, error: 'Informe um endereço de e-mail válido.' };
  }

  const requestedRole = typeof input.role === 'string' ? input.role.trim().toLowerCase() : 'vendedor';
  if (requestedRole === 'admin') {
    return {
      ok: false,
      error: 'Contas de administrador não podem ser criadas pelo cadastro público.',
    };
  }
  const normalizedRole: 'comprador' | 'vendedor' | 'revenda' = isAllowedPublicRole(requestedRole)
    ? requestedRole
    : 'vendedor';

  const telefone = typeof input.telefone === 'string' ? input.telefone.trim().slice(0, 30) : '';
  const phoneDigits = telefone.replace(/\D/g, '');
  if (telefone.length > 0 && phoneDigits.length < 10) {
    return { ok: false, error: 'Se informar telefone, inclua DDD (mínimo 10 dígitos).' };
  }

  const senha = typeof input.senha === 'string' ? input.senha : '';
  if (senha.length < 6 || senha.length > 128) {
    return { ok: false, error: 'A senha deve ter entre 6 e 128 caracteres.' };
  }

  const whatsappRaw =
    typeof input.whatsapp === 'string' && input.whatsapp.trim() ? input.whatsapp.trim() : telefone;
  const whatsapp = whatsappRaw ? normalizeWhatsappNumber(whatsappRaw) : undefined;

  const fbCheck = sanitizeSocialUrl(input.facebook_url, 'facebook');
  if (!fbCheck.ok) {
    return { ok: false, error: `Facebook: ${fbCheck.error}` };
  }

  const igCheck = sanitizeSocialUrl(input.instagram_url, 'instagram');
  if (!igCheck.ok) {
    return { ok: false, error: `Instagram: ${igCheck.error}` };
  }

  const empUrlCheck = sanitizeSocialUrl(input.empresa_url, 'empresa');
  if (!empUrlCheck.ok) {
    return { ok: false, error: `Página da Empresa: ${empUrlCheck.error}` };
  }

  const empresaNome =
    typeof input.empresa_nome === 'string' && input.empresa_nome.trim()
      ? input.empresa_nome.trim().slice(0, 120)
      : undefined;

  const cidade =
    typeof input.cidade === 'string' && input.cidade.trim()
      ? input.cidade.trim().slice(0, 80)
      : undefined;

  const estadoRaw = typeof input.estado === 'string' ? input.estado.trim().toUpperCase() : '';
  const estado = (BRAZILIAN_UFS as readonly string[]).includes(estadoRaw) ? estadoRaw : undefined;

  return {
    ok: true,
    value: {
      nome,
      email,
      telefone,
      senha,
      role: empresaNome ? 'revenda' : normalizedRole,
      whatsapp,
      facebook_url: fbCheck.url,
      instagram_url: igCheck.url,
      empresa_nome: empresaNome,
      empresa_url: empUrlCheck.url,
      cidade,
      estado,
    },
  };
}

export interface ProfileSocialUpdateInput {
  nome?: unknown;
  telefone?: unknown;
  whatsapp?: unknown;
  facebook_url?: unknown;
  instagram_url?: unknown;
  youtube_url?: unknown;
  tiktok_url?: unknown;
  linkedin_url?: unknown;
  empresa_nome?: unknown;
  empresa_url?: unknown;
  bio?: unknown;
  avatar_url?: unknown;
  cidade?: unknown;
  estado?: unknown;
  role?: unknown;
  unlink_google?: unknown;
}

export interface ValidatedProfileUpdate {
  nome?: string;
  telefone?: string;
  whatsapp?: string;
  facebook_url?: string;
  instagram_url?: string;
  youtube_url?: string;
  tiktok_url?: string;
  linkedin_url?: string;
  empresa_nome?: string;
  empresa_url?: string;
  bio?: string;
  avatar_url?: string;
  cidade?: string;
  estado?: string;
  role?: 'comprador' | 'vendedor' | 'revenda';
  unlink_google?: boolean;
}

export function validateProfileUpdatePayload(
  input: ProfileSocialUpdateInput,
  currentRole: UserRole
): { ok: true; value: ValidatedProfileUpdate } | { ok: false; error: string } {
  const result: ValidatedProfileUpdate = {};

  const requestedNextRole =
    input.role !== undefined && currentRole !== 'admin'
      ? typeof input.role === 'string'
        ? input.role.trim().toLowerCase()
        : ''
      : currentRole;

  if (input.role !== undefined && currentRole !== 'admin') {
    if (requestedNextRole === 'admin') {
      return { ok: false, error: 'Não é permitido alterar sua própria conta para Administrador.' };
    }
    if (isAllowedPublicRole(requestedNextRole)) {
      result.role = requestedNextRole;
    }
  }

  if (input.nome !== undefined) {
    const nome = typeof input.nome === 'string' ? input.nome.trim() : '';
    if (nome.length < 3 || nome.length > 120) {
      return { ok: false, error: 'O nome deve ter entre 3 e 120 caracteres.' };
    }
    result.nome = nome;
  }

  if (input.telefone !== undefined) {
    const telefone = typeof input.telefone === 'string' ? input.telefone.trim().slice(0, 30) : '';
    const digits = telefone.replace(/\D/g, '');
    if (telefone.length > 0 && digits.length < 10) {
      return { ok: false, error: 'Informe um telefone válido com DDD.' };
    }
    result.telefone = telefone;
  }

  if (input.whatsapp !== undefined) {
    const raw = typeof input.whatsapp === 'string' ? input.whatsapp.trim() : '';
    if (!raw) {
      result.whatsapp = undefined;
    } else {
      const normalized = normalizeWhatsappNumber(raw);
      if (!normalized) {
        return { ok: false, error: 'WhatsApp inválido. Informe DDD + número (ex.: 11 99999-9999).' };
      }
      result.whatsapp = normalized;
    }
  }

  if (input.facebook_url !== undefined) {
    const check = sanitizeSocialUrl(input.facebook_url, 'facebook');
    if (!check.ok) return { ok: false, error: `Facebook: ${check.error}` };
    result.facebook_url = check.url;
  }

  if (input.instagram_url !== undefined) {
    const check = sanitizeSocialUrl(input.instagram_url, 'instagram');
    if (!check.ok) return { ok: false, error: `Instagram: ${check.error}` };
    result.instagram_url = check.url;
  }

  if (input.youtube_url !== undefined) {
    const check = sanitizeSocialUrl(input.youtube_url, 'youtube');
    if (!check.ok) return { ok: false, error: `YouTube: ${check.error}` };
    result.youtube_url = check.url;
  }

  if (input.tiktok_url !== undefined) {
    const check = sanitizeSocialUrl(input.tiktok_url, 'tiktok');
    if (!check.ok) return { ok: false, error: `TikTok: ${check.error}` };
    result.tiktok_url = check.url;
  }

  if (input.linkedin_url !== undefined) {
    const check = sanitizeSocialUrl(input.linkedin_url, 'linkedin');
    if (!check.ok) return { ok: false, error: `LinkedIn: ${check.error}` };
    result.linkedin_url = check.url;
  }

  if (input.empresa_url !== undefined) {
    const check = sanitizeSocialUrl(input.empresa_url, 'empresa');
    if (!check.ok) return { ok: false, error: `Página da Empresa: ${check.error}` };
    result.empresa_url = check.url;
  }

  if (input.empresa_nome !== undefined) {
    result.empresa_nome =
      typeof input.empresa_nome === 'string' && input.empresa_nome.trim()
        ? input.empresa_nome.trim().slice(0, 120)
        : undefined;
  }

  if (input.bio !== undefined) {
    result.bio =
      typeof input.bio === 'string' && input.bio.trim()
        ? input.bio.trim().slice(0, 280)
        : undefined;
  }

  if (input.avatar_url !== undefined) {
    const avatarCheck = sanitizeAvatarUrl(input.avatar_url);
    if (!avatarCheck.ok) return { ok: false, error: avatarCheck.error };
    result.avatar_url = avatarCheck.url;
  }

  if (input.cidade !== undefined) {
    result.cidade =
      typeof input.cidade === 'string' && input.cidade.trim()
        ? input.cidade.trim().slice(0, 80)
        : undefined;
  }

  if (input.estado !== undefined) {
    const uf = typeof input.estado === 'string' ? input.estado.trim().toUpperCase() : '';
    result.estado = (BRAZILIAN_UFS as readonly string[]).includes(uf) ? uf : undefined;
  }

  if (input.unlink_google === true) {
    result.unlink_google = true;
  }

  return { ok: true, value: result };
}

export function needsSellerOnboarding(user: UserProfile | null): boolean {
  return !user;
}

export function validateSellerActivationRequirements(_profile: {
  role: UserRole;
  telefone?: string;
  whatsapp?: string;
  cidade?: string;
  estado?: string;
  empresa_nome?: string;
}): { ok: true } | { ok: false; error: string } {
  return { ok: true };
}

export function buildPartnerSlug(name: string, fallbackId: string): string {
  const slug = String(name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || fallbackId;
}

export function resolvePartnerStoreIdForUser(
  partners: readonly PartnerStore[],
  user: Pick<UserProfile, 'id' | 'role' | 'empresa_nome'> | null
): string | undefined {
  if (!user) return undefined;
  const hasStore = Boolean((user.empresa_nome || '').trim()) || user.role === 'revenda';
  if (!hasStore) return undefined;
  const matched = partners.find((p) => p.owner_user_id === user.id);
  if (matched) return matched.id;
  if (user.id === 'user-revenda-1') return 'rev-1';
  return `rev-${user.id}`;
}

export function syncPartnerStoreForUser(
  partners: readonly PartnerStore[],
  user: UserProfile | null
): PartnerStore[] {
  if (!user) return partners as PartnerStore[];

  const existingIdx = partners.findIndex(
    (p) => p.owner_user_id === user.id || (user.id === 'user-revenda-1' && p.id === 'rev-1')
  );

  const hasStorefront = Boolean((user.empresa_nome || '').trim()) || user.role === 'revenda';
  if (!hasStorefront || !user.ativo) {
    if (existingIdx === -1) return partners as PartnerStore[];
    return partners.map((p, idx) => (idx === existingIdx ? { ...p, ativo: false } : p));
  }

  const storeName = (user.empresa_nome || user.nome || 'Revenda Parceira').trim();
  const normalizedWhatsapp = normalizeWhatsappNumber(user.whatsapp || user.telefone || '') || '';

  if (existingIdx !== -1) {
    const existing = partners[existingIdx];
    const updated: PartnerStore = {
      ...existing,
      owner_user_id: user.id,
      nome: storeName,
      slug: existing.slug || buildPartnerSlug(storeName, existing.id),
      cidade: user.cidade || existing.cidade || 'Curitiba',
      estado: user.estado || existing.estado || 'PR',
      telefone: user.telefone || existing.telefone || '',
      whatsapp: normalizedWhatsapp || existing.whatsapp || '',
      logo: user.avatar_url || existing.logo || '/src/assets/images/truck_actros_white_1794670547112.jpg',
      ativo: true,
    };
    return partners.map((p, idx) => (idx === existingIdx ? updated : p));
  }

  const storeId = user.id === 'user-revenda-1' ? 'rev-1' : `rev-${user.id}`;
  const created: PartnerStore = {
    id: storeId,
    owner_user_id: user.id,
    nome: storeName,
    slug: buildPartnerSlug(storeName, storeId),
    logo: user.avatar_url || '/src/assets/images/truck_actros_white_1794670547112.jpg',
    banner: '/src/assets/images/hero_actros_highway_1794670548233.jpg',
    cidade: user.cidade || 'Curitiba',
    estado: user.estado || 'PR',
    telefone: user.telefone || '',
    whatsapp: normalizedWhatsapp,
    ativo: true,
    verificado: false,
    nota: 5.0,
    avaliacoes_count: 0,
    tipo: 'revenda',
    created_at: user.created_at || new Date().toISOString(),
  };

  return [created, ...partners];
}
