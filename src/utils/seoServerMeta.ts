import type { TruckItem } from '../types';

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

export function buildRobotsTxt(baseUrl: string): string {
  const origin = normalizeBaseUrl(baseUrl);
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
    'Disallow: /admin',
    'Disallow: /painel',
    'Disallow: /api/',
    '',
    `Sitemap: ${origin}/sitemap.xml`,
    '',
  ].join('\n');
}

const STATIC_PUBLIC_PATHS = [
  { path: '/', priority: '1.0', changefreq: 'daily' },
  { path: '/caminhoes', priority: '0.9', changefreq: 'hourly' },
  { path: '/carretas', priority: '0.8', changefreq: 'daily' },
  { path: '/implementos', priority: '0.8', changefreq: 'daily' },
  { path: '/maquinas', priority: '0.8', changefreq: 'daily' },
  { path: '/pecas', priority: '0.7', changefreq: 'daily' },
  { path: '/mapa', priority: '0.7', changefreq: 'daily' },
  { path: '/parcerias/revendas', priority: '0.7', changefreq: 'weekly' },
  { path: '/planos', priority: '0.6', changefreq: 'monthly' },
  { path: '/institucional/sobre', priority: '0.4', changefreq: 'monthly' },
  { path: '/institucional/ajuda', priority: '0.4', changefreq: 'monthly' },
  { path: '/institucional/seguranca', priority: '0.4', changefreq: 'monthly' },
] as const;

export function buildSitemapXml(
  baseUrl: string,
  trucks: readonly Pick<TruckItem, 'id' | 'status_publicacao' | 'vendido' | 'updated_at' | 'created_at'>[] = [],
  nowIso = new Date().toISOString()
): string {
  const origin = normalizeBaseUrl(baseUrl);
  const fallbackLastMod = nowIso.slice(0, 10);

  const staticEntries = STATIC_PUBLIC_PATHS.map(
    (entry) => `  <url>
    <loc>${escapeHtmlAttr(`${origin}${entry.path}`)}</loc>
    <lastmod>${fallbackLastMod}</lastmod>
    <changefreq>${entry.changefreq}</changefreq>
    <priority>${entry.priority}</priority>
  </url>`
  );

  const activeTrucks = trucks.filter(
    (t) => t.id && t.status_publicacao === 'aprovado' && !t.vendido
  );

  const truckEntries = activeTrucks.map((t) => {
    const rawDate = t.updated_at || t.created_at || nowIso;
    const parsed = Date.parse(rawDate);
    const lastmod = Number.isFinite(parsed)
      ? new Date(parsed).toISOString().slice(0, 10)
      : fallbackLastMod;
    return `  <url>
    <loc>${escapeHtmlAttr(`${origin}/caminhoes/${encodeURIComponent(t.id)}`)}</loc>
    <lastmod>${lastmod}</lastmod>
    <changefreq>daily</changefreq>
    <priority>0.85</priority>
  </url>`;
  });

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...staticEntries,
    ...truckEntries,
    '</urlset>',
    '',
  ].join('\n');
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

/**
 * Injects vehicle-specific title, description, and OpenGraph/Twitter tags into index.html
 * so WhatsApp, Facebook, LinkedIn, and search crawlers see rich per-truck previews without JS.
 */
export function injectTruckOpenGraphIntoHtml(
  html: string,
  truck: Pick<
    TruckItem,
    'id' | 'titulo' | 'preco' | 'ano_fabricacao' | 'quilometragem' | 'cidade' | 'estado' | 'descricao' | 'imagens'
  >,
  baseUrl: string
): string {
  const origin = normalizeBaseUrl(baseUrl);
  const priceText = `R$ ${Math.round(truck.preco || 0).toLocaleString('pt-BR')}`;
  const title = `${truck.titulo} — ${priceText} | Caminhões à Venda`;
  const kmText =
    truck.quilometragem > 0
      ? `${truck.quilometragem.toLocaleString('pt-BR')} km`
      : 'Zero / Novo';
  const description = `${truck.titulo} (${truck.ano_fabricacao}) por ${priceText} em ${truck.cidade}/${truck.estado} · ${kmText}. ${String(
    truck.descricao || ''
  )
    .replace(/\s+/g, ' ')
    .trim()}`.slice(0, 200);

  const primaryImgRaw =
    truck.imagens?.find((img) => img.principal)?.image_url ||
    truck.imagens?.[0]?.image_url ||
    '/assets/aistudio/Marketplace-de-Caminhoes-em-Destaque_b4007576.jpg';
  const imageUrl = /^https?:\/\//i.test(primaryImgRaw)
    ? primaryImgRaw
    : `${origin}${primaryImgRaw.startsWith('/') ? '' : '/'}${primaryImgRaw}`;
  const canonicalUrl = `${origin}/caminhoes/${encodeURIComponent(truck.id)}`;

  let next = html.replace(
    /<title>[\s\S]*?<\/title>/i,
    `<title>${escapeHtmlAttr(title)}</title>`
  );
  next = replaceMetaTag(next, 'name', 'description', description);
  next = replaceMetaTag(next, 'property', 'og:type', 'product');
  next = replaceMetaTag(next, 'property', 'og:title', title);
  next = replaceMetaTag(next, 'property', 'og:description', description);
  next = replaceMetaTag(next, 'property', 'og:url', canonicalUrl);
  next = replaceMetaTag(next, 'property', 'og:image', imageUrl);
  next = replaceMetaTag(next, 'name', 'twitter:title', title);
  next = replaceMetaTag(next, 'name', 'twitter:description', description);
  next = replaceMetaTag(next, 'name', 'twitter:image', imageUrl);

  return next;
}
