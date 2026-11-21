import type { TruckItem } from '../types';
import {
  parseListingDescription,
  mergeParsedListingFields,
  sanitizeExtractedListingFields,
  type ParsedListingFields,
} from './listingDescriptionParser';

export type FacebookLinkKind = 'marketplace' | 'group' | 'post' | 'share' | 'page';

export interface ValidatedFacebookUrl {
  ok: boolean;
  normalizedUrl?: string;
  hostname?: string;
  kind?: FacebookLinkKind;
  error?: string;
}

export interface FacebookHtmlMetadata {
  title: string;
  description: string;
  images: string[];
  priceHint?: number;
  locationHint?: string;
  loginWall: boolean;
  sourceUrl: string;
}

export interface ExtractedFacebookAd {
  id: string;
  sourceMode: 'url' | 'text' | 'screenshot';
  sourceUrl?: string;
  sourceKind?: FacebookLinkKind;
  titulo: string;
  descricaoLimpa: string;
  rawSnippet: string;
  fields: ParsedListingFields;
  filledFieldKeys: Array<keyof ParsedListingFields>;
  filledLabels: string[];
  imagens: string[];
  completeness: 'alta' | 'media' | 'basica';
  aiEnhanced?: boolean;
}

export interface ValidatedScreenshot {
  ok: boolean;
  mimeType?: 'image/jpeg' | 'image/png' | 'image/webp';
  base64Data?: string;
  byteLength?: number;
  error?: string;
}

export const ALLOWED_FACEBOOK_HOSTS = new Set<string>([
  'facebook.com',
  'www.facebook.com',
  'm.facebook.com',
  'mbasic.facebook.com',
  'web.facebook.com',
  'fb.com',
  'www.fb.com',
  'fb.watch',
]);

export const MAX_FACEBOOK_BATCH_ADS = 10;
export const MAX_SCREENSHOT_BYTES = 6 * 1024 * 1024; // 6 MB

function isPrivateOrBlockedHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase().trim();
  if (!lower) return true;
  if (
    lower === 'localhost' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal') ||
    lower === '0.0.0.0' ||
    lower === '::1' ||
    lower.startsWith('[')
  ) {
    return true;
  }
  // IPv4 literal check (private, loopback, link-local, metadata 169.254.169.254)
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(lower)) {
    return true;
  }
  return false;
}

export function validateFacebookAdUrl(rawUrl: string): ValidatedFacebookUrl {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) {
    return { ok: false, error: 'Informe um link público do Facebook (Marketplace, Grupo ou Página).' };
  }
  if (trimmed.length > 1500) {
    return { ok: false, error: 'O link informado excede o tamanho máximo permitido.' };
  }

  let candidate = trimmed;
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(candidate)) {
    if (/^(www\.|m\.|mbasic\.|web\.)?(facebook\.com|fb\.com|fb\.watch)(\/|$)/i.test(candidate)) {
      candidate = `https://${candidate}`;
    } else {
      return {
        ok: false,
        error: 'Informe uma URL válida do Facebook (ex: https://www.facebook.com/marketplace/item/...).',
      };
    }
  }

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return { ok: false, error: 'URL inválida. Copie o link completo do anúncio no Facebook.' };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { ok: false, error: 'Apenas links HTTP/HTTPS do Facebook são permitidos.' };
  }

  if (parsed.username || parsed.password) {
    return { ok: false, error: 'Links com credenciais embutidas não são permitidos.' };
  }

  if (parsed.port && parsed.port !== '443' && parsed.port !== '80') {
    return { ok: false, error: 'Links com portas customizadas não são permitidos.' };
  }

  const host = parsed.hostname.toLowerCase();
  if (isPrivateOrBlockedHostname(host) || !ALLOWED_FACEBOOK_HOSTS.has(host)) {
    return {
      ok: false,
      error: 'Apenas domínios oficiais do Facebook (facebook.com, fb.com, fb.watch) são aceitos.',
    };
  }

  // Upgrade to HTTPS and strip noisy tracking fragments
  parsed.protocol = 'https:';
  parsed.port = '';
  parsed.hash = '';

  const path = parsed.pathname.toLowerCase();
  let kind: FacebookLinkKind = 'page';
  if (path.includes('/marketplace/item') || path.includes('/marketplace/')) {
    kind = 'marketplace';
  } else if (path.includes('/groups/')) {
    kind = 'group';
  } else if (path.includes('/share/')) {
    kind = 'share';
  } else if (
    path.includes('/posts/') ||
    path.includes('/permalink') ||
    path.includes('/photo') ||
    path.includes('/videos/') ||
    parsed.searchParams.has('story_fbid')
  ) {
    kind = 'post';
  }

  return {
    ok: true,
    normalizedUrl: parsed.toString(),
    hostname: host,
    kind,
  };
}

export function sanitizeFacebookMediaUrl(rawUrl: string | undefined | null): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const decoded = decodeHtmlEntities(rawUrl).trim();
  if (!decoded || decoded.length > 2048) return null;

  let parsed: URL;
  try {
    parsed = new URL(decoded);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return null;
  }
  if (parsed.username || parsed.password) return null;
  if (parsed.port && parsed.port !== '443' && parsed.port !== '80') return null;

  const host = parsed.hostname.toLowerCase();
  if (isPrivateOrBlockedHostname(host)) return null;

  // Reject generic Facebook static logos/icons that are not vehicle photos
  const lowerUrl = decoded.toLowerCase();
  if (
    lowerUrl.includes('fb_icon') ||
    lowerUrl.includes('facebook.com/images/fb_icon') ||
    lowerUrl.includes('/rsrc.php/') ||
    lowerUrl.endsWith('.ico')
  ) {
    return null;
  }

  parsed.protocol = 'https:';
  return parsed.toString();
}

export function decodeHtmlEntities(input: string): string {
  if (!input) return '';
  const namedMap: Record<string, string> = {
    amp: '&',
    lt: '<',
    gt: '>',
    quot: '"',
    apos: "'",
    nbsp: ' ',
    middot: '·',
    bull: '•',
    ndash: '–',
    mdash: '—',
    hellip: '...',
    laquo: '«',
    raquo: '»',
  };

  return input
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => {
      const code = Number.parseInt(hex, 16);
      if (!Number.isFinite(code) || code <= 0 || code > 0x10ffff) return '';
      try {
        return String.fromCodePoint(code);
      } catch {
        return '';
      }
    })
    .replace(/&#([0-9]+);/g, (_m, dec) => {
      const code = Number.parseInt(dec, 10);
      if (!Number.isFinite(code) || code <= 0 || code > 0x10ffff) return '';
      try {
        return String.fromCodePoint(code);
      } catch {
        return '';
      }
    })
    .replace(/&([a-zA-Z]+);/g, (full, name: string) => {
      const mapped = namedMap[name.toLowerCase()];
      return mapped !== undefined ? mapped : full;
    });
}

function stripFacebookTitleSuffix(title: string): string {
  return title
    .replace(/\s*[\|\-–—]\s*Facebook(\s+Marketplace)?\s*$/i, '')
    .replace(/\s*[\|\-–—]\s*Marketplace\s*$/i, '')
    .replace(/^\(\d+\)\s*/, '')
    .trim();
}

function extractMetaContents(html: string, attrName: 'property' | 'name', targetValue: string): string[] {
  const results: string[] = [];
  const metaTagRe = /<meta\b[^>]*>/gi;
  let tagMatch: RegExpExecArray | null;
  while ((tagMatch = metaTagRe.exec(html)) !== null) {
    const tag = tagMatch[0];
    const attrRe = new RegExp(`\\b${attrName}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i');
    const propMatch = attrRe.exec(tag);
    const val = (propMatch?.[1] || propMatch?.[2] || propMatch?.[3] || '').trim().toLowerCase();
    if (val !== targetValue.toLowerCase()) continue;

    const contentMatch = /\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(tag);
    const content = (contentMatch?.[1] ?? contentMatch?.[2] ?? contentMatch?.[3] ?? '').trim();
    if (content) {
      results.push(decodeHtmlEntities(content));
    }
  }
  return results;
}

function parseJsonLdBlocks(html: string): {
  title?: string;
  description?: string;
  price?: number;
  location?: string;
  images: string[];
} {
  const images: string[] = [];
  let title: string | undefined;
  let description: string | undefined;
  let price: number | undefined;
  let location: string | undefined;

  const scriptRe = /<script\b[^>]*type\s*=\s*(?:"application\/ld\+json"|'application\/ld\+json')[^>]*>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;

  const inspectNode = (node: unknown): void => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      node.forEach(inspectNode);
      return;
    }

    const obj = node as Record<string, unknown>;
    if (Array.isArray(obj['@graph'])) {
      obj['@graph'].forEach(inspectNode);
    }

    if (!title && typeof obj.name === 'string' && obj.name.trim().length >= 3) {
      title = decodeHtmlEntities(obj.name.trim());
    }
    if (!title && typeof obj.headline === 'string' && obj.headline.trim().length >= 3) {
      title = decodeHtmlEntities(obj.headline.trim());
    }
    if (!description && typeof obj.description === 'string' && obj.description.trim().length >= 6) {
      description = decodeHtmlEntities(obj.description.trim());
    }

    // Images
    const imgVal = obj.image;
    if (typeof imgVal === 'string') {
      images.push(imgVal);
    } else if (Array.isArray(imgVal)) {
      for (const item of imgVal) {
        if (typeof item === 'string') images.push(item);
        else if (item && typeof item === 'object' && typeof (item as Record<string, unknown>).url === 'string') {
          images.push((item as Record<string, unknown>).url as string);
        }
      }
    } else if (imgVal && typeof imgVal === 'object' && typeof (imgVal as Record<string, unknown>).url === 'string') {
      images.push((imgVal as Record<string, unknown>).url as string);
    }

    // Offers / Price
    const offers = obj.offers;
    const checkOffer = (offer: unknown) => {
      if (!offer || typeof offer !== 'object') return;
      const o = offer as Record<string, unknown>;
      if (price === undefined && (typeof o.price === 'number' || typeof o.price === 'string')) {
        const numeric = Number(String(o.price).replace(/[^\d.]/g, ''));
        if (Number.isFinite(numeric) && numeric >= 1000 && numeric <= 20_000_000) {
          price = Math.round(numeric);
        }
      }
      if (!location && o.availableAtOrFrom && typeof o.availableAtOrFrom === 'object') {
        const place = o.availableAtOrFrom as Record<string, unknown>;
        if (typeof place.name === 'string') location = place.name;
      }
    };
    if (Array.isArray(offers)) offers.forEach(checkOffer);
    else checkOffer(offers);

    if (!location && obj.contentLocation && typeof obj.contentLocation === 'object') {
      const loc = obj.contentLocation as Record<string, unknown>;
      if (typeof loc.name === 'string') location = loc.name;
    }
  };

  while ((match = scriptRe.exec(html)) !== null) {
    const raw = (match[1] || '').trim();
    if (!raw || raw.length > 200_000) continue;
    try {
      const parsed = JSON.parse(raw);
      inspectNode(parsed);
    } catch {
      // Ignore malformed third-party JSON-LD
    }
  }

  return { title, description, price, location, images };
}

export function isFacebookLoginWall(html: string, finalUrl: string, title = '', description = ''): boolean {
  const lowerUrl = finalUrl.toLowerCase();
  if (
    lowerUrl.includes('/login') ||
    lowerUrl.includes('/checkpoint') ||
    lowerUrl.includes('/cookie/consent') ||
    lowerUrl.includes('unsupportedbrowser')
  ) {
    return true;
  }

  const lowerTitle = title.toLowerCase();
  const genericLoginTitles = [
    'entrar no facebook',
    'log in to facebook',
    'log into facebook',
    'facebook – entre ou cadastre-se',
    'facebook - log in or sign up',
    'faça login no facebook',
    'erro',
    'conteúdo não disponível',
    'this content isn’t available',
    "this content isn't available",
  ];
  if (genericLoginTitles.some((marker) => lowerTitle.includes(marker))) {
    return true;
  }

  const hasUsefulContent = title.trim().length >= 8 || description.trim().length >= 20;
  if (!hasUsefulContent) {
    const lowerHtml = html.slice(0, 50_000).toLowerCase();
    if (
      lowerHtml.includes('login_form') ||
      lowerHtml.includes('name="email"') ||
      lowerHtml.includes('id="loginbutton"') ||
      lowerHtml.includes('entrar no facebook') ||
      lowerHtml.includes('log into facebook')
    ) {
      return true;
    }
  }

  return false;
}

export function extractFacebookHtmlMetadata(html: string, sourceUrl: string): FacebookHtmlMetadata {
  const safeHtml = typeof html === 'string' ? html.slice(0, 1_500_000) : '';
  const ogTitle = extractMetaContents(safeHtml, 'property', 'og:title')[0] || '';
  const twitterTitle = extractMetaContents(safeHtml, 'name', 'twitter:title')[0] || '';
  const titleTagMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(safeHtml);
  const htmlTitle = titleTagMatch ? decodeHtmlEntities(titleTagMatch[1].replace(/\s+/g, ' ').trim()) : '';

  const ogDesc = extractMetaContents(safeHtml, 'property', 'og:description')[0] || '';
  const metaDesc = extractMetaContents(safeHtml, 'name', 'description')[0] || '';
  const twitterDesc = extractMetaContents(safeHtml, 'name', 'twitter:description')[0] || '';

  const ogImages = [
    ...extractMetaContents(safeHtml, 'property', 'og:image'),
    ...extractMetaContents(safeHtml, 'name', 'twitter:image'),
  ];

  const jsonLd = parseJsonLdBlocks(safeHtml);

  const rawTitle = ogTitle || jsonLd.title || twitterTitle || htmlTitle;
  const cleanTitle = stripFacebookTitleSuffix(rawTitle);
  const rawDescription = ogDesc || jsonLd.description || twitterDesc || metaDesc;

  const loginWall = isFacebookLoginWall(safeHtml, sourceUrl, rawTitle, rawDescription);

  const uniqueImages: string[] = [];
  const seen = new Set<string>();
  for (const candidate of [...ogImages, ...jsonLd.images]) {
    const safe = sanitizeFacebookMediaUrl(candidate);
    if (safe && !seen.has(safe)) {
      seen.add(safe);
      uniqueImages.push(safe);
      if (uniqueImages.length >= 6) break;
    }
  }

  return {
    title: cleanTitle,
    description: rawDescription.trim(),
    images: uniqueImages,
    priceHint: jsonLd.price,
    locationHint: jsonLd.location,
    loginWall,
    sourceUrl,
  };
}

const FACEBOOK_UI_NOISE_PATTERNS: RegExp[] = [
  /^curtir$/i,
  /^comentar$/i,
  /^compartilhar$/i,
  /^enviar$/i,
  /^enviar mensagem(\s+ao vendedor)?$/i,
  /^mensagem$/i,
  /^salvar$/i,
  /^salvo$/i,
  /^seguir$/i,
  /^seguindo$/i,
  /^ver mais$/i,
  /^ver menos$/i,
  /^mostrar mais$/i,
  /^mais informações$/i,
  /^detalhes$/i,
  /^detalhes do vendedor$/i,
  /^informações do vendedor$/i,
  /^localização aproximada$/i,
  /^a localização é aproximada$/i,
  /^marketplace$/i,
  /^grupos?$/i,
  /^responder$/i,
  /^patrocinado$/i,
  /^sponsored$/i,
  /^online agora$/i,
  /^enviar uma mensagem ao vendedor$/i,
  /^olá,\s*ainda está disponível\??$/i,
  /^oi,\s*ainda está disponível\??$/i,
  /^ainda está disponível\??$/i,
  /^todas as reações:?$/i,
  /^\d+\s*(curtidas?|reações|comentários?|compartilhamentos?)$/i,
  /^(publicado|anunciado|listado|postado)\s+há\s+.+$/i,
  /^(há\s+\d+\s*(min|minutos?|h|horas?|d|dias?|sem|semanas?))$/i,
  /^\d+\s*(min|h|d|sem)\s*·?$/i,
  /^[·•|]+$/,
  /^facebook$/i,
];

export function cleanFacebookPostText(rawText: string): string {
  if (!rawText) return '';
  const normalized = rawText.replace(/\r\n/g, '\n').replace(/\u00A0/g, ' ');
  const lines = normalized.split('\n');
  const cleanedLines: string[] = [];

  for (const rawLine of lines) {
    const line = rawLine.replace(/\s+/g, ' ').trim();
    if (!line) {
      if (cleanedLines.length > 0 && cleanedLines[cleanedLines.length - 1] !== '') {
        cleanedLines.push('');
      }
      continue;
    }

    // Strip inline Facebook action clusters on a single line ("Curtir · Comentar · Compartilhar")
    if (/^(curtir|like)\s*[·•|/\-\s]+(comentar|comment)(\s*[·•|/\-\s]+(compartilhar|share))?$/i.test(line)) {
      continue;
    }

    if (FACEBOOK_UI_NOISE_PATTERNS.some((re) => re.test(line))) {
      continue;
    }

    // Strip trailing "... Ver mais"
    const strippedLine = line.replace(/\s*\.{3}\s*ver mais$/i, '').trim();
    if (strippedLine) {
      cleanedLines.push(strippedLine);
    }
  }

  return cleanedLines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

export function splitBatchFacebookPosts(rawText: string, maxItems = MAX_FACEBOOK_BATCH_ADS): string[] {
  const trimmed = String(rawText || '').replace(/\r\n/g, '\n').trim();
  if (!trimmed) return [];

  // 1. Explicit horizontal separators (---, ===, ***, ###)
  const explicitBlocks = trimmed
    .split(/\n\s*(?:-{3,}|={3,}|\*{3,}|_{3,}|#{3,})\s*\n/)
    .map((b) => b.trim())
    .filter((b) => b.length >= 12);

  if (explicitBlocks.length > 1) {
    return explicitBlocks.slice(0, maxItems);
  }

  // 2. Split on Facebook feed action bars ("Curtir\nComentar\nCompartilhar" or inline "Curtir · Comentar · Compartilhar")
  const feedSplit = trimmed
    .split(
      /\n[ \t]*(?:curtir[ \t]*\n[ \t]*comentar(?:[ \t]*\n[ \t]*compartilhar)?|curtir[ \t]*[·•|/\-\s]+comentar(?:[ \t]*[·•|/\-\s]+compartilhar)?)[ \t]*(?:\n|$)/i
    )
    .map((b) => b.trim())
    .filter((b) => b.length >= 15);

  if (feedSplit.length > 1) {
    return feedSplit.slice(0, maxItems);
  }

  // 3. Split on numbered headers like "Anúncio 1:", "Anuncio 2 -"
  const numberedSplit = trimmed
    .split(/\n(?=(?:an[uú]ncio|post|ve[ií]culo)\s*#?\d+\s*[:\-–])/i)
    .map((b) => b.trim())
    .filter((b) => b.length >= 15);

  if (numberedSplit.length > 1) {
    return numberedSplit.slice(0, maxItems);
  }

  // 4. Split on double blank lines when each block looks like a standalone listing (has R$ or brand/year)
  const doubleGapBlocks = trimmed
    .split(/\n{3,}/)
    .map((b) => b.trim())
    .filter((b) => b.length >= 20);

  if (
    doubleGapBlocks.length > 1 &&
    doubleGapBlocks.every(
      (b) => /r\$\s*\d|\b(scania|volvo|mercedes|mb|daf|iveco|man|vw|volkswagen|ford|randon|facchini|guerra|librelato|noma)\b/i.test(b)
    )
  ) {
    return doubleGapBlocks.slice(0, maxItems);
  }

  return [trimmed];
}

export function buildExtractedTitle(fields: ParsedListingFields, fallbackTitle?: string): string {
  const parts: string[] = [];
  if (fields.marca) parts.push(fields.marca);
  if (fields.modelo) parts.push(fields.modelo);
  if (fields.tracao && !parts.join(' ').toLowerCase().includes(fields.tracao.toLowerCase())) {
    parts.push(fields.tracao);
  }
  if (fields.anoFabricacao && fields.anoModelo) {
    parts.push(
      fields.anoFabricacao === fields.anoModelo
        ? `${fields.anoModelo}`
        : `${fields.anoFabricacao}/${fields.anoModelo}`
    );
  } else if (fields.anoModelo || fields.anoFabricacao) {
    parts.push(String(fields.anoModelo || fields.anoFabricacao));
  }

  if (parts.length >= 2) {
    return parts.join(' ').slice(0, 110);
  }
  if (fallbackTitle && fallbackTitle.trim().length >= 5) {
    return stripFacebookTitleSuffix(fallbackTitle).slice(0, 110);
  }
  if (parts.length === 1) {
    return `${parts[0]} ${fields.carroceria || 'Anúncio Facebook'}`.trim().slice(0, 110);
  }
  return 'Veículo Extraído do Facebook';
}

export function computeExtractionCompleteness(
  filledKeys: Array<keyof ParsedListingFields>
): 'alta' | 'media' | 'basica' {
  if (filledKeys.length >= 6) return 'alta';
  if (filledKeys.length >= 3) return 'media';
  return 'basica';
}

export function parseFacebookListingText(
  rawText: string,
  options?: {
    id?: string;
    sourceMode?: 'url' | 'text' | 'screenshot';
    sourceUrl?: string;
    sourceKind?: FacebookLinkKind;
    titleHint?: string;
    priceHint?: number;
    locationHint?: string;
    images?: string[];
    aiFields?: Record<string, unknown>;
    aiDescription?: string;
  }
): ExtractedFacebookAd {
  const cleanedText = cleanFacebookPostText(rawText);
  const hintPrefix = [
    options?.titleHint?.trim(),
    options?.priceHint ? `R$ ${options.priceHint}` : '',
    options?.locationHint?.trim(),
  ]
    .filter(Boolean)
    .join(' - ');

  const combinedForParse = [hintPrefix, cleanedText].filter(Boolean).join('\n');
  const localParsed = parseListingDescription(combinedForParse);

  let finalResult = localParsed;
  let aiEnhanced = false;

  if (options?.aiFields && Object.keys(options.aiFields).length > 0) {
    const sanitizedAi = sanitizeExtractedListingFields(options.aiFields);
    finalResult = mergeParsedListingFields(sanitizedAi, localParsed.fields);
    aiEnhanced = true;
  }

  // Ensure JSON-LD priceHint acts as fallback if parser didn't find a price
  if (
    finalResult.fields.preco === undefined &&
    options?.priceHint &&
    Number.isFinite(options.priceHint) &&
    options.priceHint >= 1000
  ) {
    finalResult = mergeParsedListingFields(
      { preco: Math.round(options.priceHint) },
      finalResult.fields
    );
  }

  const descricaoLimpa =
    (options?.aiDescription && options.aiDescription.trim().length >= 12
      ? options.aiDescription.trim()
      : cleanedText || options?.titleHint || '')
      .slice(0, 4000);

  const safeImages = (options?.images || [])
    .map((img) => sanitizeFacebookMediaUrl(img))
    .filter((img): img is string => Boolean(img));

  const titulo = buildExtractedTitle(finalResult.fields, options?.titleHint);

  return {
    id: options?.id || `fb-ad-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    sourceMode: options?.sourceMode || 'text',
    sourceUrl: options?.sourceUrl,
    sourceKind: options?.sourceKind,
    titulo,
    descricaoLimpa,
    rawSnippet: cleanedText.slice(0, 260),
    fields: finalResult.fields,
    filledFieldKeys: finalResult.filledFieldKeys,
    filledLabels: finalResult.filledLabels,
    imagens: safeImages,
    completeness: computeExtractionCompleteness(finalResult.filledFieldKeys),
    aiEnhanced,
  };
}

export function validateScreenshotDataUrl(dataUrl: string): ValidatedScreenshot {
  const trimmed = String(dataUrl || '').trim();
  const match = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/i.exec(trimmed);
  if (!match) {
    return {
      ok: false,
      error: 'Formato de imagem inválido. Envie um print PNG, JPG ou WebP do anúncio do Facebook.',
    };
  }

  const rawMime = match[1].toLowerCase();
  const mimeType: 'image/jpeg' | 'image/png' | 'image/webp' =
    rawMime === 'image/jpg' ? 'image/jpeg' : (rawMime as 'image/jpeg' | 'image/png' | 'image/webp');
  const base64Data = match[2].replace(/\s+/g, '');

  // Estimate decoded size: 3 bytes per 4 base64 chars
  const padding = base64Data.endsWith('==') ? 2 : base64Data.endsWith('=') ? 1 : 0;
  const byteLength = Math.floor((base64Data.length * 3) / 4) - padding;

  if (byteLength < 64) {
    return { ok: false, error: 'A imagem enviada está vazia ou corrompida.' };
  }
  if (byteLength > MAX_SCREENSHOT_BYTES) {
    return {
      ok: false,
      error: 'A imagem excede o limite de 6 MB. Reduza a resolução ou corte o print do anúncio.',
    };
  }

  return {
    ok: true,
    mimeType,
    base64Data,
    byteLength,
  };
}

export const DEFAULT_FACEBOOK_FALLBACK_PHOTO =
  'https://images.unsplash.com/photo-1601584115197-04ecc0da31d7?auto=format&fit=crop&w=1000&q=80';

export function buildTruckPayloadFromFacebookAd(
  ad: ExtractedFacebookAd,
  options: {
    userId: string;
    defaultWhatsapp: string;
    defaultCity?: string;
    defaultState?: string;
    approveDirectly?: boolean;
  }
): Omit<TruckItem, 'id' | 'created_at' | 'updated_at' | 'views' | 'visualizacoes' | 'cliques_whatsapp'> {
  const f = ad.fields;
  const currentYear = new Date().getFullYear();
  const anoFabricacao = f.anoFabricacao || f.anoModelo || currentYear - 2;
  const anoModelo = f.anoModelo || f.anoFabricacao || anoFabricacao;
  const marca = f.marca || 'Scania';
  const modelo = f.modelo || ad.titulo || 'Veículo Pesado';
  const imagens =
    ad.imagens.length > 0
      ? ad.imagens.map((url, idx) => ({
          id: `img-fb-${Date.now()}-${idx + 1}`,
          image_url: url,
          principal: idx === 0,
          ordem: idx + 1,
        }))
      : [
          {
            id: `img-fb-${Date.now()}-1`,
            image_url: DEFAULT_FACEBOOK_FALLBACK_PHOTO,
            principal: true,
            ordem: 1,
          },
        ];

  const sourceNote = ad.sourceUrl ? `\n\nOrigem importada (Facebook): ${ad.sourceUrl}` : '';

  return {
    user_id: options.userId,
    titulo: ad.titulo || `${marca} ${modelo} ${anoFabricacao}/${anoModelo}`,
    marca,
    modelo,
    ano_fabricacao: anoFabricacao,
    ano_modelo: anoModelo,
    preco: f.preco && f.preco > 0 ? f.preco : 250000,
    quilometragem: f.quilometragem ?? 0,
    cidade: f.cidade || options.defaultCity || 'São Paulo',
    estado: f.estado || options.defaultState || 'SP',
    perfil: f.perfil || 'caminhoes',
    carroceria: f.carroceria || 'Cavalo Mecânico',
    tracao: f.tracao || '6x2',
    cambio: f.cambio || 'Automatizado',
    combustivel: f.combustivel || 'Diesel S10',
    descricao: `${ad.descricaoLimpa || ad.titulo}${sourceNote}`.trim(),
    whatsapp: f.whatsapp || options.defaultWhatsapp || '5511999990000',
    destaque: false,
    verificado: Boolean(options.approveDirectly),
    abaixo_fipe: false,
    status: options.approveDirectly ? 'Ativo' : 'Pendente',
    status_publicacao: options.approveDirectly ? 'aprovado' : 'pendente',
    status_negociacao: 'disponivel',
    vendido: false,
    reservado: false,
    imagens,
  };
}
