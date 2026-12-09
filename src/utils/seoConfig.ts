import type { TruckItem } from '../types';

export type SeoTwitterCardType = 'summary_large_image' | 'summary';
export type SitemapChangeFreq = 'hourly' | 'daily' | 'weekly' | 'monthly';

export interface PortalSeoConfig {
  // Global & Home Meta / OpenGraph
  siteName: string;
  canonicalBaseUrl: string;
  homeTitle: string;
  homeDescription: string;
  defaultOgImage: string;
  ogImageAlt: string;
  ogLocale: string;
  twitterCard: SeoTwitterCardType;
  twitterSite: string;
  robotsIndexEnabled: boolean;
  googleSiteVerification: string;
  bingSiteVerification: string;
  // Vehicle Listing OpenGraph & Structured Data Templates
  vehicleTitleTemplate: string;
  vehicleDescriptionTemplate: string;
  vehicleOgType: 'product' | 'website';
  includeVehiclePriceInOg: boolean;
  includeVehicleJsonLd: boolean;
  // Dynamic sitemap.xml & robots.txt configuration
  sitemapIncludeVehicles: boolean;
  sitemapIncludeSoldVehicles: boolean;
  sitemapIncludeCategories: boolean;
  sitemapIncludeInstitutional: boolean;
  sitemapIncludeImageTags: boolean;
  sitemapVehicleChangefreq: SitemapChangeFreq;
  sitemapVehiclePriority: string;
  sitemapExtraPaths: string[];
  robotsExtraDisallow: string[];
  updatedAt?: string;
}

export const DEFAULT_PORTAL_SEO_CONFIG: PortalSeoConfig = {
  siteName: 'Caminhões à Venda',
  canonicalBaseUrl: '',
  homeTitle: 'Caminhões à Venda – Compra e Venda de Veículos Pesados',
  homeDescription:
    'Encontre caminhões, cavalos mecânicos, carretas e implementos seminovos em todo o Brasil com tabela FIPE, fotos reais e contato direto.',
  defaultOgImage: '/assets/aistudio/Marketplace-de-Caminhoes-em-Destaque_b4007576.jpg',
  ogImageAlt: 'Caminhões à Venda — Portal Brasileiro de Veículos Pesados',
  ogLocale: 'pt_BR',
  twitterCard: 'summary_large_image',
  twitterSite: '@caminhoesavenda',
  robotsIndexEnabled: true,
  googleSiteVerification: '',
  bingSiteVerification: '',
  vehicleTitleTemplate: '{titulo} — {preco} | {siteName}',
  vehicleDescriptionTemplate:
    '{titulo} ({ano}) por {preco} em {cidade}/{uf} · {km}. {descricao}',
  vehicleOgType: 'product',
  includeVehiclePriceInOg: true,
  includeVehicleJsonLd: true,
  sitemapIncludeVehicles: true,
  sitemapIncludeSoldVehicles: false,
  sitemapIncludeCategories: true,
  sitemapIncludeInstitutional: true,
  sitemapIncludeImageTags: true,
  sitemapVehicleChangefreq: 'daily',
  sitemapVehiclePriority: '0.85',
  sitemapExtraPaths: [],
  robotsExtraDisallow: [],
};

export const VEHICLE_SEO_TOKENS = [
  { token: '{titulo}', label: 'Título do Anúncio' },
  { token: '{marca}', label: 'Marca' },
  { token: '{modelo}', label: 'Modelo' },
  { token: '{ano}', label: 'Ano Fab./Mod.' },
  { token: '{preco}', label: 'Preço BRL' },
  { token: '{cidade}', label: 'Cidade' },
  { token: '{uf}', label: 'UF' },
  { token: '{km}', label: 'Quilometragem' },
  { token: '{descricao}', label: 'Resumo Descrição' },
  { token: '{siteName}', label: 'Nome do Portal' },
] as const;

function cleanString(value: unknown, fallback: string, maxLen: number): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.replace(/\r?\n/g, ' ').replace(/\s+/g, ' ').trim();
  return trimmed.slice(0, maxLen);
}

function cleanPathList(raw: unknown, maxItems = 40): string[] {
  const list = Array.isArray(raw)
    ? raw
    : typeof raw === 'string'
      ? raw.split(/\r?\n|,/)
      : [];
  const deduped = new Set<string>();
  for (const item of list) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!trimmed) continue;
    // Strip any protocol/origin if user pasted full URL; keep relative path + query
    let rel = trimmed;
    if (/^https?:\/\//i.test(rel)) {
      try {
        const parsed = new URL(rel);
        rel = `${parsed.pathname}${parsed.search}`;
      } catch {
        continue;
      }
    }
    if (!rel.startsWith('/')) rel = `/${rel}`;
    // Prevent unsafe control chars or XML injection
    if (/[\s<>"'`]/.test(rel)) continue;
    deduped.add(rel.slice(0, 180));
    if (deduped.size >= maxItems) break;
  }
  return Array.from(deduped);
}

function normalizePriority(raw: unknown): string {
  const num = Number(raw);
  if (!Number.isFinite(num)) return DEFAULT_PORTAL_SEO_CONFIG.sitemapVehiclePriority;
  const clamped = Math.max(0.1, Math.min(1.0, Math.round(num * 100) / 100));
  return clamped.toFixed(2).replace(/0$/, '');
}

function normalizeChangefreq(raw: unknown): SitemapChangeFreq {
  if (raw === 'hourly' || raw === 'daily' || raw === 'weekly' || raw === 'monthly') {
    return raw;
  }
  return DEFAULT_PORTAL_SEO_CONFIG.sitemapVehicleChangefreq;
}

function normalizeTwitterHandle(raw: unknown): string {
  const str = cleanString(raw, '', 40).replace(/\s+/g, '');
  if (!str) return '';
  const withoutAt = str.replace(/^@+/, '').replace(/[^a-zA-Z0-9_]/g, '');
  return withoutAt ? `@${withoutAt}` : '';
}

function normalizeCanonicalOrigin(raw: unknown): string {
  const str = cleanString(raw, '', 180).replace(/\/+$/, '');
  if (!str) return '';
  try {
    const candidate = /^https?:\/\//i.test(str) ? str : `https://${str}`;
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    return `${parsed.protocol}//${parsed.host}`;
  } catch {
    return '';
  }
}

export function normalizePortalSeoConfig(
  raw?: Partial<PortalSeoConfig> | null
): PortalSeoConfig {
  const src = raw && typeof raw === 'object' ? raw : {};
  const siteName =
    cleanString(src.siteName, DEFAULT_PORTAL_SEO_CONFIG.siteName, 80) ||
    DEFAULT_PORTAL_SEO_CONFIG.siteName;
  const homeTitle =
    cleanString(src.homeTitle, DEFAULT_PORTAL_SEO_CONFIG.homeTitle, 110) ||
    DEFAULT_PORTAL_SEO_CONFIG.homeTitle;
  const homeDescription =
    cleanString(src.homeDescription, DEFAULT_PORTAL_SEO_CONFIG.homeDescription, 240) ||
    DEFAULT_PORTAL_SEO_CONFIG.homeDescription;
  const defaultOgImage =
    cleanString(src.defaultOgImage, DEFAULT_PORTAL_SEO_CONFIG.defaultOgImage, 320) ||
    DEFAULT_PORTAL_SEO_CONFIG.defaultOgImage;
  const ogImageAlt =
    cleanString(src.ogImageAlt, DEFAULT_PORTAL_SEO_CONFIG.ogImageAlt, 140) ||
    DEFAULT_PORTAL_SEO_CONFIG.ogImageAlt;
  const ogLocale =
    cleanString(src.ogLocale, DEFAULT_PORTAL_SEO_CONFIG.ogLocale, 16) || 'pt_BR';

  const twitterCard: SeoTwitterCardType =
    src.twitterCard === 'summary' ? 'summary' : 'summary_large_image';
  const vehicleOgType: 'product' | 'website' =
    src.vehicleOgType === 'website' ? 'website' : 'product';

  const vehicleTitleTemplate =
    cleanString(src.vehicleTitleTemplate, DEFAULT_PORTAL_SEO_CONFIG.vehicleTitleTemplate, 160) ||
    DEFAULT_PORTAL_SEO_CONFIG.vehicleTitleTemplate;
  const vehicleDescriptionTemplate =
    cleanString(
      src.vehicleDescriptionTemplate,
      DEFAULT_PORTAL_SEO_CONFIG.vehicleDescriptionTemplate,
      280
    ) || DEFAULT_PORTAL_SEO_CONFIG.vehicleDescriptionTemplate;

  return {
    siteName,
    canonicalBaseUrl: normalizeCanonicalOrigin(src.canonicalBaseUrl),
    homeTitle,
    homeDescription,
    defaultOgImage,
    ogImageAlt,
    ogLocale,
    twitterCard,
    twitterSite:
      typeof src.twitterSite === 'string'
        ? normalizeTwitterHandle(src.twitterSite)
        : DEFAULT_PORTAL_SEO_CONFIG.twitterSite,
    robotsIndexEnabled:
      typeof src.robotsIndexEnabled === 'boolean'
        ? src.robotsIndexEnabled
        : DEFAULT_PORTAL_SEO_CONFIG.robotsIndexEnabled,
    googleSiteVerification: cleanString(src.googleSiteVerification, '', 120),
    bingSiteVerification: cleanString(src.bingSiteVerification, '', 120),
    vehicleTitleTemplate,
    vehicleDescriptionTemplate,
    vehicleOgType,
    includeVehiclePriceInOg:
      typeof src.includeVehiclePriceInOg === 'boolean'
        ? src.includeVehiclePriceInOg
        : DEFAULT_PORTAL_SEO_CONFIG.includeVehiclePriceInOg,
    includeVehicleJsonLd:
      typeof src.includeVehicleJsonLd === 'boolean'
        ? src.includeVehicleJsonLd
        : DEFAULT_PORTAL_SEO_CONFIG.includeVehicleJsonLd,
    sitemapIncludeVehicles:
      typeof src.sitemapIncludeVehicles === 'boolean'
        ? src.sitemapIncludeVehicles
        : DEFAULT_PORTAL_SEO_CONFIG.sitemapIncludeVehicles,
    sitemapIncludeSoldVehicles:
      typeof src.sitemapIncludeSoldVehicles === 'boolean'
        ? src.sitemapIncludeSoldVehicles
        : DEFAULT_PORTAL_SEO_CONFIG.sitemapIncludeSoldVehicles,
    sitemapIncludeCategories:
      typeof src.sitemapIncludeCategories === 'boolean'
        ? src.sitemapIncludeCategories
        : DEFAULT_PORTAL_SEO_CONFIG.sitemapIncludeCategories,
    sitemapIncludeInstitutional:
      typeof src.sitemapIncludeInstitutional === 'boolean'
        ? src.sitemapIncludeInstitutional
        : DEFAULT_PORTAL_SEO_CONFIG.sitemapIncludeInstitutional,
    sitemapIncludeImageTags:
      typeof src.sitemapIncludeImageTags === 'boolean'
        ? src.sitemapIncludeImageTags
        : DEFAULT_PORTAL_SEO_CONFIG.sitemapIncludeImageTags,
    sitemapVehicleChangefreq: normalizeChangefreq(src.sitemapVehicleChangefreq),
    sitemapVehiclePriority: normalizePriority(src.sitemapVehiclePriority),
    sitemapExtraPaths: cleanPathList(src.sitemapExtraPaths, 50),
    robotsExtraDisallow: cleanPathList(src.robotsExtraDisallow, 30),
    updatedAt: typeof src.updatedAt === 'string' ? src.updatedAt : undefined,
  };
}

export function validatePortalSeoConfig(
  raw: Partial<PortalSeoConfig>
): { ok: boolean; error?: string; normalized: PortalSeoConfig } {
  const normalized = normalizePortalSeoConfig(raw);
  if (normalized.siteName.length < 2) {
    return { ok: false, error: 'Informe um nome do portal com pelo menos 2 caracteres.', normalized };
  }
  if (normalized.homeTitle.length < 15) {
    return {
      ok: false,
      error: 'O título principal (Title / og:title) deve ter pelo menos 15 caracteres.',
      normalized,
    };
  }
  if (normalized.homeDescription.length < 40) {
    return {
      ok: false,
      error: 'A meta description principal deve ter pelo menos 40 caracteres.',
      normalized,
    };
  }
  if (
    raw.canonicalBaseUrl &&
    String(raw.canonicalBaseUrl).trim().length > 0 &&
    !normalized.canonicalBaseUrl
  ) {
    return {
      ok: false,
      error: 'Domínio canônico inválido. Use o formato https://seudominio.com.br',
      normalized,
    };
  }
  return { ok: true, normalized };
}

/**
 * Renders a vehicle SEO template replacing safe tokens like {titulo}, {preco}, {ano}, {cidade}, {uf}, {km}.
 */
export function renderVehicleSeoTemplate(
  template: string,
  truck: Pick<
    TruckItem,
    'titulo' | 'preco' | 'ano_fabricacao' | 'quilometragem' | 'cidade' | 'estado' | 'descricao'
  > & { marca?: string; modelo?: string; ano_modelo?: number },
  config: Pick<PortalSeoConfig, 'siteName' | 'includeVehiclePriceInOg'>,
  maxLength = 160
): string {
  const priceText =
    config.includeVehiclePriceInOg && Number(truck.preco) > 0
      ? `R$ ${Math.round(truck.preco).toLocaleString('pt-BR')}`
      : 'Sob consulta';
  const anoText =
    truck.ano_modelo && truck.ano_modelo !== truck.ano_fabricacao
      ? `${truck.ano_fabricacao}/${truck.ano_modelo}`
      : String(truck.ano_fabricacao || truck.ano_modelo || '');
  const kmText =
    Number(truck.quilometragem) > 0
      ? `${Number(truck.quilometragem).toLocaleString('pt-BR')} km`
      : 'KM sob consulta';
  const cleanDesc = String(truck.descricao || '')
    .replace(/\s+/g, ' ')
    .trim();

  const values: Record<string, string> = {
    '{titulo}': String(truck.titulo || '').trim(),
    '{marca}': String(truck.marca || '').trim(),
    '{modelo}': String(truck.modelo || '').trim(),
    '{ano}': anoText,
    '{preco}': priceText,
    '{cidade}': String(truck.cidade || '').trim(),
    '{uf}': String(truck.estado || '').trim().toUpperCase(),
    '{km}': kmText,
    '{descricao}': cleanDesc,
    '{siteName}': config.siteName,
  };

  let rendered = template;
  for (const [token, val] of Object.entries(values)) {
    rendered = rendered.split(token).join(val);
  }
  rendered = rendered.replace(/\s+/g, ' ').replace(/\s+([,.;])/g, '$1').trim();
  if (rendered.length <= maxLength) return rendered;
  const sliced = rendered.slice(0, maxLength - 1);
  const lastSpace = sliced.lastIndexOf(' ');
  return `${(lastSpace > maxLength * 0.65 ? sliced.slice(0, lastSpace) : sliced).trimEnd()}…`;
}

export interface SeoAuditCheck {
  id: string;
  label: string;
  status: 'ok' | 'warn' | 'fail';
  detail: string;
  weight: number;
}

export interface SeoAuditResult {
  score: number;
  checks: SeoAuditCheck[];
}

/**
 * Evaluates current SEO & OpenGraph configuration against Google / OpenGraph best practices.
 */
export function auditPortalSeoConfig(
  config: PortalSeoConfig,
  activeTrucksCount: number
): SeoAuditResult {
  const titleLen = config.homeTitle.length;
  const descLen = config.homeDescription.length;
  const checks: SeoAuditCheck[] = [
    {
      id: 'title-length',
      label: 'Título Principal (30–60 caracteres)',
      status: titleLen >= 30 && titleLen <= 60 ? 'ok' : titleLen >= 20 && titleLen <= 70 ? 'warn' : 'fail',
      detail: `${titleLen} caracteres (ideal entre 30 e 60 para evitar corte no Google)`,
      weight: 18,
    },
    {
      id: 'desc-length',
      label: 'Meta Description (120–160 caracteres)',
      status: descLen >= 120 && descLen <= 160 ? 'ok' : descLen >= 90 && descLen <= 185 ? 'warn' : 'fail',
      detail: `${descLen} caracteres (ideal entre 120 e 160 no snippet de busca)`,
      weight: 18,
    },
    {
      id: 'og-image',
      label: 'Imagem OpenGraph & Twitter Card',
      status: Boolean(config.defaultOgImage && config.ogImageAlt) ? 'ok' : 'warn',
      detail:
        config.defaultOgImage
          ? `Card ${config.twitterCard} com imagem configurada`
          : 'Configure uma imagem 1200x630 para compartilhamentos no WhatsApp e Facebook',
      weight: 14,
    },
    {
      id: 'vehicle-jsonld',
      label: 'Dados Estruturados Schema.org (Veículos)',
      status: config.includeVehicleJsonLd ? 'ok' : 'warn',
      detail: config.includeVehicleJsonLd
        ? 'JSON-LD Vehicle/Offer ativo para rich snippets de preço e disponibilidade'
        : 'Ative JSON-LD para destacar preço e modelo no Google',
      weight: 15,
    },
    {
      id: 'sitemap-vehicles',
      label: 'Sitemap.xml Dinâmico com Imagens',
      status:
        config.sitemapIncludeVehicles && config.sitemapIncludeImageTags && activeTrucksCount > 0
          ? 'ok'
          : config.sitemapIncludeVehicles
            ? 'warn'
            : 'fail',
      detail: config.sitemapIncludeVehicles
        ? `${activeTrucksCount} anúncio(s) elegíveis · tags <image:image> ${config.sitemapIncludeImageTags ? 'ativas' : 'desativadas'}`
        : 'Inclusão de caminhões no sitemap.xml está desativada',
      weight: 20,
    },
    {
      id: 'robots-index',
      label: 'Indexação Liberada (robots.txt)',
      status: config.robotsIndexEnabled ? 'ok' : 'fail',
      detail: config.robotsIndexEnabled
        ? 'Googlebot autorizado a indexar catálogo público e bloquear /admin e /painel'
        : 'Indexação bloqueada (modo homologação/noindex ativo)',
      weight: 15,
    },
  ];

  const earned = checks.reduce(
    (sum, item) =>
      sum + (item.status === 'ok' ? item.weight : item.status === 'warn' ? Math.round(item.weight * 0.55) : 0),
    0
  );
  const total = checks.reduce((sum, item) => sum + item.weight, 0);
  const score = total > 0 ? Math.round((earned / total) * 100) : 0;

  return { score, checks };
}
