import type { TruckItem } from '../types';
import {
  normalizePortalSeoConfig,
  renderVehicleSeoTemplate,
  type PortalSeoConfig,
} from './seoConfig';

export function escapeHtmlAttr(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function normalizeBaseUrl(baseUrl: string): string {
  const trimmed = String(baseUrl || '').trim().replace(/\/+$/, '');
  if (!trimmed) return 'https://caminhoesavenda.com';
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

export function buildRobotsTxt(baseUrl: string, seoConfig?: Partial<PortalSeoConfig> | null): string {
  const cfg = normalizePortalSeoConfig(seoConfig);
  const origin = normalizeBaseUrl(cfg.canonicalBaseUrl || baseUrl);

  if (!cfg.robotsIndexEnabled) {
    return [
      'User-agent: *',
      'Disallow: /',
      '',
      `Sitemap: ${origin}/sitemap.xml`,
      '',
    ].join('\n');
  }

  const baseDisallow = ['/admin', '/painel', '/api/'];
  const extraDisallow = cfg.robotsExtraDisallow.filter(
    (entry) => !baseDisallow.includes(entry)
  );

  return [
    'User-agent: *',
    'Allow: /',
    'Allow: /caminhoes',
    'Allow: /carretas',
    'Allow: /implementos',
    'Allow: /maquinas',
    'Allow: /pecas',
    'Allow: /mapa',
    'Allow: /parcerias/revendas',
    'Allow: /planos',
    ...baseDisallow.map((path) => `Disallow: ${path}`),
    ...extraDisallow.map((path) => `Disallow: ${path}`),
    '',
    `Sitemap: ${origin}/sitemap.xml`,
    '',
  ].join('\n');
}

const CORE_STATIC_PATHS = [
  { path: '/', priority: '1.0', changefreq: 'daily' },
  { path: '/mapa', priority: '0.7', changefreq: 'daily' },
  { path: '/parcerias/revendas', priority: '0.7', changefreq: 'weekly' },
  { path: '/planos', priority: '0.6', changefreq: 'monthly' },
] as const;

const CATEGORY_STATIC_PATHS = [
  { path: '/caminhoes', priority: '0.9', changefreq: 'hourly' },
  { path: '/carretas', priority: '0.8', changefreq: 'daily' },
  { path: '/implementos', priority: '0.8', changefreq: 'daily' },
  { path: '/maquinas', priority: '0.8', changefreq: 'daily' },
  { path: '/pecas', priority: '0.7', changefreq: 'daily' },
] as const;

const INSTITUTIONAL_STATIC_PATHS = [
  { path: '/institucional/sobre', priority: '0.4', changefreq: 'monthly' },
  { path: '/institucional/ajuda', priority: '0.4', changefreq: 'monthly' },
  { path: '/institucional/seguranca', priority: '0.4', changefreq: 'monthly' },
] as const;

export type SitemapTruckInput = Pick<
  TruckItem,
  'id' | 'status_publicacao' | 'vendido' | 'updated_at' | 'created_at'
> &
  Partial<Pick<TruckItem, 'titulo' | 'cidade' | 'estado' | 'imagens'>>;

export interface SitemapBuildReport {
  xml: string;
  origin: string;
  totalUrls: number;
  staticCount: number;
  categoryCount: number;
  vehicleCount: number;
  customCount: number;
  imageTagCount: number;
  generatedAt: string;
}

function toAbsolutePublicUrl(rawUrl: string, origin: string): string | null {
  const clean = String(rawUrl || '').trim();
  if (!clean || clean.startsWith('data:') || clean.startsWith('blob:')) return null;
  if (/^https?:\/\//i.test(clean)) return clean;
  return `${origin}${clean.startsWith('/') ? '' : '/'}${clean}`;
}

export function buildSitemapReport(
  baseUrl: string,
  trucks: readonly SitemapTruckInput[] = [],
  nowIso = new Date().toISOString(),
  seoConfig?: Partial<PortalSeoConfig> | null
): SitemapBuildReport {
  const cfg = normalizePortalSeoConfig(seoConfig);
  const origin = normalizeBaseUrl(cfg.canonicalBaseUrl || baseUrl);
  const fallbackLastMod = nowIso.slice(0, 10);
  const seenLocs = new Set<string>();

  const buildUrlBlock = (
    loc: string,
    lastmod: string,
    changefreq: string,
    priority: string,
    imageBlocks: string[] = []
  ): string | null => {
    if (seenLocs.has(loc)) return null;
    seenLocs.add(loc);
    const lines = [
      '  <url>',
      `    <loc>${escapeHtmlAttr(loc)}</loc>`,
      `    <lastmod>${lastmod}</lastmod>`,
      `    <changefreq>${changefreq}</changefreq>`,
      `    <priority>${priority}</priority>`,
      ...imageBlocks,
      '  </url>',
    ];
    return lines.join('\n');
  };

  const urlBlocks: string[] = [];
  let staticCount = 0;
  let categoryCount = 0;
  let vehicleCount = 0;
  let customCount = 0;
  let imageTagCount = 0;

  // Core homepage + utility routes
  const homeAndCore = [CORE_STATIC_PATHS[0]];
  for (const entry of homeAndCore) {
    const block = buildUrlBlock(`${origin}${entry.path}`, fallbackLastMod, entry.changefreq, entry.priority);
    if (block) {
      urlBlocks.push(block);
      staticCount += 1;
    }
  }

  // Category catalog routes
  if (cfg.sitemapIncludeCategories) {
    for (const entry of CATEGORY_STATIC_PATHS) {
      const block = buildUrlBlock(`${origin}${entry.path}`, fallbackLastMod, entry.changefreq, entry.priority);
      if (block) {
        urlBlocks.push(block);
        categoryCount += 1;
      }
    }
  }

  // Secondary core routes (/mapa, /parcerias/revendas, /planos)
  for (const entry of CORE_STATIC_PATHS.slice(1)) {
    const block = buildUrlBlock(`${origin}${entry.path}`, fallbackLastMod, entry.changefreq, entry.priority);
    if (block) {
      urlBlocks.push(block);
      staticCount += 1;
    }
  }

  // Institutional pages
  if (cfg.sitemapIncludeInstitutional) {
    for (const entry of INSTITUTIONAL_STATIC_PATHS) {
      const block = buildUrlBlock(`${origin}${entry.path}`, fallbackLastMod, entry.changefreq, entry.priority);
      if (block) {
        urlBlocks.push(block);
        staticCount += 1;
      }
    }
  }

  // Approved vehicles (with optional Google Image Sitemap <image:image> tags)
  if (cfg.sitemapIncludeVehicles) {
    const eligibleTrucks = trucks.filter(
      (t) =>
        Boolean(t.id) &&
        t.status_publicacao === 'aprovado' &&
        (cfg.sitemapIncludeSoldVehicles || !t.vendido)
    );

    for (const t of eligibleTrucks) {
      const rawDate = t.updated_at || t.created_at || nowIso;
      const parsed = Date.parse(rawDate);
      const lastmod = Number.isFinite(parsed)
        ? new Date(parsed).toISOString().slice(0, 10)
        : fallbackLastMod;

      const imageBlocks: string[] = [];
      if (cfg.sitemapIncludeImageTags && Array.isArray(t.imagens) && t.imagens.length > 0) {
        const seenImgs = new Set<string>();
        const ordered = [...t.imagens].sort((a, b) => Number(Boolean(b.principal)) - Number(Boolean(a.principal)));
        for (const img of ordered) {
          const absImg = toAbsolutePublicUrl(img.image_url, origin);
          if (!absImg || seenImgs.has(absImg)) continue;
          seenImgs.add(absImg);
          const titleCaption = t.titulo
            ? `${t.titulo}${t.cidade && t.estado ? ` — ${t.cidade}/${t.estado}` : ''}`
            : cfg.siteName;
          imageBlocks.push(
            [
              '    <image:image>',
              `      <image:loc>${escapeHtmlAttr(absImg)}</image:loc>`,
              `      <image:title>${escapeHtmlAttr(titleCaption)}</image:title>`,
              '    </image:image>',
            ].join('\n')
          );
          imageTagCount += 1;
          if (seenImgs.size >= 4) break;
        }
      }

      const loc = `${origin}/caminhoes/${encodeURIComponent(t.id)}`;
      const block = buildUrlBlock(
        loc,
        lastmod,
        cfg.sitemapVehicleChangefreq,
        cfg.sitemapVehiclePriority,
        imageBlocks
      );
      if (block) {
        urlBlocks.push(block);
        vehicleCount += 1;
      }
    }
  }

  // Custom extra paths configured by Admin (e.g. brand/region landing pages)
  for (const extraPath of cfg.sitemapExtraPaths) {
    const loc = `${origin}${extraPath}`;
    const block = buildUrlBlock(loc, fallbackLastMod, 'weekly', '0.65');
    if (block) {
      urlBlocks.push(block);
      customCount += 1;
    }
  }

  const urlsetOpen =
    imageTagCount > 0
      ? '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">'
      : '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">';

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    urlsetOpen,
    ...urlBlocks,
    '</urlset>',
    '',
  ].join('\n');

  return {
    xml,
    origin,
    totalUrls: urlBlocks.length,
    staticCount,
    categoryCount,
    vehicleCount,
    customCount,
    imageTagCount,
    generatedAt: nowIso,
  };
}

export function buildSitemapXml(
  baseUrl: string,
  trucks: readonly SitemapTruckInput[] = [],
  nowIso = new Date().toISOString(),
  seoConfig?: Partial<PortalSeoConfig> | null
): string {
  return buildSitemapReport(baseUrl, trucks, nowIso, seoConfig).xml;
}

function replaceMetaTag(html: string, attrName: 'name' | 'property', key: string, content: string): string {
  const safeContent = escapeHtmlAttr(content);
  const regex = new RegExp(
    `(<meta\\s+[^>]*${attrName}=["']${key}["'][^>]*content=["'])([^"']*)(["'][^>]*>)`,
    'i'
  );
  if (regex.test(html)) {
    return html.replace(regex, `$1${safeContent}$3`);
  }
  return html.replace(
    '</head>',
    `  <meta ${attrName}="${key}" content="${safeContent}" />\n  </head>`
  );
}

function replaceCanonicalLink(html: string, canonicalUrl: string): string {
  const safeUrl = escapeHtmlAttr(canonicalUrl);
  const regex = /(<link\s+[^>]*rel=["']canonical["'][^>]*href=["'])([^"']*)(["'][^>]*>)/i;
  if (regex.test(html)) {
    return html.replace(regex, `$1${safeUrl}$3`);
  }
  return html.replace(
    '</head>',
    `  <link rel="canonical" href="${safeUrl}" />\n  </head>`
  );
}

/**
 * Injects vehicle-specific title, description, canonical link, and OpenGraph/Twitter tags into index.html
 * so WhatsApp, Facebook, LinkedIn, and search crawlers see rich per-truck previews without JS.
 */
export function injectTruckOpenGraphIntoHtml(
  html: string,
  truck: Pick<
    TruckItem,
    'id' | 'titulo' | 'preco' | 'ano_fabricacao' | 'quilometragem' | 'cidade' | 'estado' | 'descricao' | 'imagens'
  > & { marca?: string; modelo?: string; ano_modelo?: number },
  baseUrl: string,
  seoConfig?: Partial<PortalSeoConfig> | null
): string {
  const cfg = normalizePortalSeoConfig(seoConfig);
  const origin = normalizeBaseUrl(cfg.canonicalBaseUrl || baseUrl);
  const title = renderVehicleSeoTemplate(cfg.vehicleTitleTemplate, truck, cfg, 110);
  const description = renderVehicleSeoTemplate(cfg.vehicleDescriptionTemplate, truck, cfg, 200);

  const primaryImgRaw =
    truck.imagens?.find((img) => img.principal)?.image_url ||
    truck.imagens?.[0]?.image_url ||
    cfg.defaultOgImage;
  const imageUrl = /^https?:\/\//i.test(primaryImgRaw)
    ? primaryImgRaw
    : `${origin}${primaryImgRaw.startsWith('/') ? '' : '/'}${primaryImgRaw}`;
  const canonicalUrl = `${origin}/caminhoes/${encodeURIComponent(truck.id)}`;
  const imageAlt = `${truck.titulo} — ${truck.cidade}/${truck.estado} | ${cfg.siteName}`;
  const robots = cfg.robotsIndexEnabled ? 'index, follow' : 'noindex, nofollow';

  let next = html.replace(
    /<title>[\s\S]*?<\/title>/i,
    `<title>${escapeHtmlAttr(title)}</title>`
  );
  next = replaceMetaTag(next, 'name', 'description', description);
  next = replaceMetaTag(next, 'name', 'robots', robots);
  next = replaceMetaTag(next, 'property', 'og:type', cfg.vehicleOgType);
  next = replaceMetaTag(next, 'property', 'og:site_name', cfg.siteName);
  next = replaceMetaTag(next, 'property', 'og:locale', cfg.ogLocale);
  next = replaceMetaTag(next, 'property', 'og:title', title);
  next = replaceMetaTag(next, 'property', 'og:description', description);
  next = replaceMetaTag(next, 'property', 'og:url', canonicalUrl);
  next = replaceMetaTag(next, 'property', 'og:image', imageUrl);
  next = replaceMetaTag(next, 'property', 'og:image:alt', imageAlt);
  next = replaceMetaTag(next, 'name', 'twitter:card', cfg.twitterCard);
  if (cfg.twitterSite) {
    next = replaceMetaTag(next, 'name', 'twitter:site', cfg.twitterSite);
  }
  next = replaceMetaTag(next, 'name', 'twitter:title', title);
  next = replaceMetaTag(next, 'name', 'twitter:description', description);
  next = replaceMetaTag(next, 'name', 'twitter:image', imageUrl);
  if (cfg.googleSiteVerification) {
    next = replaceMetaTag(next, 'name', 'google-site-verification', cfg.googleSiteVerification);
  }
  if (cfg.bingSiteVerification) {
    next = replaceMetaTag(next, 'name', 'msvalidate.01', cfg.bingSiteVerification);
  }
  next = replaceCanonicalLink(next, canonicalUrl);

  return next;
}

