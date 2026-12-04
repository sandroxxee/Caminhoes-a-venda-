import type { CategoriaVeiculo, TruckItem } from '../types';
import { isSafeHttpUrl } from './multichannelQueueHelpers';

export const MAX_XML_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_XML_VEHICLES = 500;

export type DealerXmlFormat = 'meta_aia' | 'dms_br' | 'olx_webmotors' | 'generic';

export interface DealerXmlSyncSummary {
  syncedAt: string;
  format: DealerXmlFormat;
  totalParsed: number;
  createdCount: number;
  updatedCount: number;
  delistedCount: number;
  unchangedCount: number;
  warningsCount: number;
}

export interface DealerXmlFeedConfig {
  id: string;
  name: string;
  revendaId?: string;
  feedUrl: string;
  autoDelistMissing: boolean;
  defaultWhatsapp?: string;
  createdAt: string;
  updatedAt: string;
  lastSyncedAt?: string;
  lastSyncSummary?: DealerXmlSyncSummary;
}

export interface ParsedDealerXmlVehicle {
  externalId: string;
  title: string;
  brand: string;
  model: string;
  yearFab: number;
  yearModel: number;
  price: number;
  mileage: number;
  city: string;
  state: string;
  category: CategoriaVeiculo;
  fuel?: string;
  transmission?: string;
  traction?: string;
  bodywork?: string;
  color?: string;
  description: string;
  whatsapp?: string;
  images: string[];
  available: boolean;
}

export interface DealerXmlSyncDiff {
  sourceId: string;
  format: DealerXmlFormat;
  totalParsed: number;
  toCreate: TruckItem[];
  toUpdate: TruckItem[];
  toMarkSoldIds: string[];
  toMarkSoldTitles: Array<{ id: string; titulo: string }>;
  unchangedCount: number;
  warnings: string[];
}

export const SAMPLE_DEALER_XML_FEED = `<?xml version="1.0" encoding="UTF-8"?>
<estoque>
  <veiculo>
    <codigo>REV-901</codigo>
    <titulo>Scania R450 Highline 6x2 2022 Retarder</titulo>
    <marca>Scania</marca>
    <modelo>R450 Highline</modelo>
    <ano_fabricacao>2021</ano_fabricacao>
    <ano_modelo>2022</ano_modelo>
    <km>245000</km>
    <preco>695000</preco>
    <cidade>Curitiba</cidade>
    <uf>PR</uf>
    <combustivel>Diesel</combustivel>
    <cambio>Opticruise Automatizado</cambio>
    <tracao>6x2</tracao>
    <carroceria>Cavalo Mecânico</carroceria>
    <descricao>Único dono, revisado na concessionária Scania, pneus novos, teto alto com geladeira e retarder.</descricao>
    <disponibilidade>disponivel</disponibilidade>
    <fotos>
      <foto>https://images.unsplash.com/photo-1601584115197-04ecc0da31d7?auto=format&amp;fit=crop&amp;w=1200&amp;q=80</foto>
    </fotos>
  </veiculo>
  <veiculo>
    <codigo>REV-902</codigo>
    <titulo>Volvo FH 540 6x4 Globetrotter 2021 I-Shift</titulo>
    <marca>Volvo</marca>
    <modelo>FH 540</modelo>
    <ano_fabricacao>2021</ano_fabricacao>
    <ano_modelo>2021</ano_modelo>
    <km>312000</km>
    <preco>740000</preco>
    <cidade>Joinville</cidade>
    <uf>SC</uf>
    <combustivel>Diesel</combustivel>
    <cambio>I-Shift Automatizado</cambio>
    <tracao>6x4</tracao>
    <carroceria>Cavalo Mecânico</carroceria>
    <descricao>Pronto para bitrem e rodotrem, defletores completos, histórico completo de manutenção.</descricao>
    <disponibilidade>disponivel</disponibilidade>
    <fotos>
      <foto>https://images.unsplash.com/photo-1586191582151-f73872dfd183?auto=format&amp;fit=crop&amp;w=1200&amp;q=80</foto>
    </fotos>
  </veiculo>
</estoque>`;

const BRAZIL_UFS = new Set([
  'AC', 'AL', 'AM', 'AP', 'BA', 'CE', 'DF', 'ES', 'GO',
  'MA', 'MG', 'MS', 'MT', 'PA', 'PB', 'PE', 'PI', 'PR',
  'RJ', 'RN', 'RO', 'RR', 'RS', 'SC', 'SE', 'SP', 'TO',
]);

/**
 * Checks whether an IPv4 or IPv6 address is loopback, private, link-local, or reserved.
 */
export function isPrivateOrReservedIp(rawIp: string): boolean {
  const ip = rawIp.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!ip) return true;

  // Handle IPv4-mapped IPv6 (e.g. ::ffff:127.0.0.1 or ::ffff:7f00:1)
  if (ip.startsWith('::ffff:')) {
    const tail = ip.slice(7);
    if (tail.includes('.')) {
      return isPrivateOrReservedIp(tail);
    }
    const hexParts = tail.split(':');
    if (hexParts.length === 2) {
      const hi = parseInt(hexParts[0], 16);
      const lo = parseInt(hexParts[1], 16);
      if (!Number.isNaN(hi) && !Number.isNaN(lo)) {
        const ipv4 = `${(hi >> 8) & 255}.${hi & 255}.${(lo >> 8) & 255}.${lo & 255}`;
        return isPrivateOrReservedIp(ipv4);
      }
    }
    return true;
  }

  // IPv4 check
  const ipv4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(ip);
  if (ipv4Match) {
    const [a, b, c, d] = ipv4Match.slice(1).map((n) => Number(n));
    if ([a, b, c, d].some((n) => n < 0 || n > 255)) return true;
    if (a === 0) return true; // 0.0.0.0/8
    if (a === 10) return true; // 10.0.0.0/8
    if (a === 127) return true; // 127.0.0.0/8 loopback
    if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
    if (a === 192 && b === 168) return true; // 192.168.0.0/16
    if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
    if (a === 198 && (b === 18 || b === 19)) return true; // benchmark
    if (a >= 224) return true; // multicast & reserved
    return false;
  }

  // IPv6 check
  if (ip.includes(':')) {
    if (ip === '::1' || ip === '::' || ip === '0:0:0:0:0:0:0:1' || ip === '0:0:0:0:0:0:0:0') {
      return true;
    }
    const firstHextet = ip.split(':')[0] || '0';
    const firstVal = parseInt(firstHextet, 16);
    if (Number.isNaN(firstVal)) return true;
    // fc00::/7 Unique Local, fe80::/10 Link-Local, ff00::/8 Multicast
    if ((firstVal & 0xfe00) === 0xfc00) return true;
    if ((firstVal & 0xffc0) === 0xfe80) return true;
    if ((firstVal & 0xff00) === 0xff00) return true;
    return false;
  }

  return false;
}

/**
 * Validates a dealer XML feed URL strictly against SSRF (scheme, credentials, loopback, private IP, internal domains).
 */
export function validateDealerFeedUrl(
  rawUrl: string
): { ok: true; url: string; hostname: string } | { ok: false; error: string } {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed || trimmed.length > 2048) {
    return { ok: false, error: 'Informe uma URL válida para o feed XML da revenda.' };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'URL do feed XML inválida.' };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { ok: false, error: 'Apenas URLs http:// ou https:// são permitidas para feeds XML.' };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, error: 'URLs com credenciais embutidas não são permitidas.' };
  }

  const host = parsed.hostname.toLowerCase().replace(/\.$/, '');
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata.google.internal' ||
    host === 'metadata' ||
    !host.includes('.')
  ) {
    return {
      ok: false,
      error: 'Endereços locais ou internos não são permitidos para importação de feed externo.',
    };
  }

  // Block numeric/IPv4/IPv6 private or loopback hosts directly
  if (/^\d+$/.test(host) || /^0x/i.test(host) || isPrivateOrReservedIp(host)) {
    return {
      ok: false,
      error: 'Endereços IP privados, de loopback ou reservados não são permitidos.',
    };
  }

  return { ok: true, url: parsed.toString(), hostname: host };
}

function unescapeXmlEntities(raw: string): string {
  return raw
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gi, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) && code > 0 && code < 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code < 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractFirstTag(block: string, tagNames: string[]): string {
  for (const tag of tagNames) {
    const regex = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, 'i');
    const match = regex.exec(block);
    if (match && match[1]) {
      const cleaned = unescapeXmlEntities(match[1]);
      if (cleaned) return cleaned;
    }
  }
  return '';
}

function extractAddressComponent(block: string, componentName: string): string {
  const regex = new RegExp(
    `<component\\s+[^>]*name=["']${componentName}["'][^>]*>([\\s\\S]*?)<\\/component>`,
    'i'
  );
  const match = regex.exec(block);
  return match && match[1] ? unescapeXmlEntities(match[1]) : '';
}

function parseNumericValue(raw: string): number {
  if (!raw) return 0;
  // Handle Brazilian formatted prices like "R$ 580.000,00" or "580000 BRL" or "245.000 km"
  let cleaned = raw.replace(/BRL|R\$|km|quilometros/gi, '').trim();
  const hasCommaDecimal = /,\d{1,2}$/.test(cleaned);
  if (hasCommaDecimal) {
    cleaned = cleaned.replace(/\./g, '').replace(/,(\d{1,2})$/, '.$1');
  } else {
    cleaned = cleaned.replace(/[.,](?=\d{3}(?:\D|$))/g, '');
  }
  const numMatch = cleaned.match(/\d+(?:\.\d+)?/);
  if (!numMatch) return 0;
  const val = Number(numMatch[0]);
  return Number.isFinite(val) && val >= 0 ? Math.round(val) : 0;
}

function extractImageUrlsFromBlock(block: string): string[] {
  const urls = new Set<string>();
  const tagRegex =
    /<(?:foto|imagem|image_url|url_imagem|photo|picture|url)(?:\s[^>]*)?>([\s\S]*?)<\/(?:foto|imagem|image_url|url_imagem|photo|picture|url)>/gi;

  // First extract URLs inside <image>...</image>, <fotos>...</fotos>, <imagens>...</imagens>, <IMAGES>...</IMAGES>
  const mediaSections = [
    ...Array.from(block.matchAll(/<(?:image|fotos|imagens|images|photos)(?:\s[^>]*)?>([\s\S]*?)<\/(?:image|fotos|imagens|images|photos)>/gi)).map(
      (m) => m[1]
    ),
  ];

  const targets = mediaSections.length > 0 ? mediaSections : [block];
  for (const section of targets) {
    let m: RegExpExecArray | null;
    const localRegex = new RegExp(tagRegex.source, 'gi');
    while ((m = localRegex.exec(section)) !== null) {
      const candidate = unescapeXmlEntities(m[1]).trim();
      if (isSafeHttpUrl(candidate)) {
        urls.add(candidate);
      }
    }
    // Also support <foto url="https://..." /> attribute form
    const attrRegex = /\b(?:url|src|href)=["'](https?:\/\/[^"']+)["']/gi;
    let am: RegExpExecArray | null;
    while ((am = attrRegex.exec(section)) !== null) {
      const candidate = am[1].replace(/&amp;/g, '&').trim();
      if (isSafeHttpUrl(candidate)) {
        urls.add(candidate);
      }
    }
  }

  return Array.from(urls).slice(0, 12);
}

function inferCategory(raw: string): CategoriaVeiculo {
  const text = raw.toLowerCase();
  if (/carreta|semirreboque|bitrem|rodotrem|basculante.*eixo|prancha/.test(text)) return 'carretas';
  if (/bau|baú|carroceria|munck|guindaste|implemento|tanque/.test(text) && !/scania|volvo|mercedes|iveco|daf|man|ford cargo|constellation|delivery|accelo/.test(text)) {
    return 'implementos';
  }
  if (/onibus|ônibus|micro-onibus|microonibus|marcopolo|busscar/.test(text)) return 'onibus';
  if (/escavadeira|retroescavadeira|pa carregadeira|pá carregadeira|trator|empilhadeira|maquina/.test(text)) {
    return 'maquinas';
  }
  if (/van|sprinter|ducato|master|hr|bongo|iveco daily|utilitario/.test(text)) return 'utilitarios';
  return 'caminhoes';
}

function normalizeUf(raw: string): string {
  const clean = raw.trim().toUpperCase().slice(0, 2);
  return BRAZIL_UFS.has(clean) ? clean : 'PR';
}

/**
 * Parses Brazilian dealer inventory XML feeds safely (blocks XXE/DOCTYPE, bounds payload & item counts).
 */
export function parseDealerXmlInventory(xmlContent: string):
  | { ok: true; format: DealerXmlFormat; vehicles: ParsedDealerXmlVehicle[]; warnings: string[] }
  | { ok: false; error: string } {
  const raw = String(xmlContent || '').trim();
  if (!raw) {
    return { ok: false, error: 'Conteúdo XML vazio.' };
  }
  if (raw.length > MAX_XML_BYTES) {
    return { ok: false, error: 'Arquivo XML excede o limite de 5 MB.' };
  }
  // Security: strictly reject DOCTYPE / ENTITY declarations (XXE / Billion Laughs protection)
  if (/<!\s*(?:DOCTYPE|ENTITY)\b/i.test(raw)) {
    return {
      ok: false,
      error: 'XML rejeitado por segurança: declarações DOCTYPE/ENTITY não são permitidas.',
    };
  }

  const candidates: Array<{ tag: string; format: DealerXmlFormat }> = [
    { tag: 'listing', format: 'meta_aia' },
    { tag: 'veiculo', format: 'dms_br' },
    { tag: 'anuncio', format: 'dms_br' },
    { tag: 'AD', format: 'olx_webmotors' },
    { tag: 'item', format: 'generic' },
  ];

  let blocks: string[] = [];
  let detectedFormat: DealerXmlFormat = 'generic';

  for (const cand of candidates) {
    const regex = new RegExp(`<${cand.tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${cand.tag}>`, 'gi');
    const matches = Array.from(raw.matchAll(regex)).map((m) => m[1]);
    if (matches.length > 0) {
      blocks = matches;
      detectedFormat = cand.format;
      break;
    }
  }

  if (blocks.length === 0) {
    return {
      ok: false,
      error:
        'Nenhum veículo encontrado no XML. Formatos aceitos: <veiculo>, <listing> (Meta AIA), <AD> (OLX/Webmotors) ou <anuncio>.',
    };
  }

  const warnings: string[] = [];
  if (blocks.length > MAX_XML_VEHICLES) {
    warnings.push(`Feed possui ${blocks.length} itens; limitados aos primeiros ${MAX_XML_VEHICLES} veículos.`);
    blocks = blocks.slice(0, MAX_XML_VEHICLES);
  }

  const vehicles: ParsedDealerXmlVehicle[] = [];
  const seenExternalIds = new Set<string>();
  const currentYear = new Date().getFullYear();

  blocks.forEach((block, idx) => {
    const externalId = (
      extractFirstTag(block, ['vehicle_id', 'codigo', 'id', 'ID', 'sku', 'placa_id', 'referencia']) ||
      `row-${idx + 1}`
    ).slice(0, 80);

    if (seenExternalIds.has(externalId)) {
      warnings.push(`Código duplicado ignorado no XML: ${externalId}`);
      return;
    }
    seenExternalIds.add(externalId);

    const brand = extractFirstTag(block, ['marca', 'make', 'MAKE', 'brand']) || 'Pesados';
    const model = extractFirstTag(block, ['modelo', 'model', 'MODEL', 'versao']) || '';
    const rawTitle = extractFirstTag(block, ['titulo', 'title', 'TITLE', 'nome']);
    const yearFabRaw = extractFirstTag(block, ['ano_fabricacao', 'anoFab', 'year_fab', 'ano', 'year', 'YEAR']);
    const yearModelRaw = extractFirstTag(block, ['ano_modelo', 'anoMod', 'year_model', 'year', 'YEAR', 'ano']);
    const parsedYearFab = parseNumericValue(yearFabRaw);
    const parsedYearModel = parseNumericValue(yearModelRaw);
    const yearFab =
      parsedYearFab >= 1960 && parsedYearFab <= currentYear + 2
        ? parsedYearFab
        : parsedYearModel >= 1960 && parsedYearModel <= currentYear + 2
          ? parsedYearModel
          : currentYear;
    const yearModel =
      parsedYearModel >= 1960 && parsedYearModel <= currentYear + 2 ? parsedYearModel : yearFab;

    const title = (rawTitle || `${brand} ${model} ${yearModel}`.trim()).slice(0, 140);
    const price = parseNumericValue(extractFirstTag(block, ['preco', 'valor', 'price', 'PRICE']));
    if (!title || price <= 0) {
      warnings.push(`Veículo ${externalId} ignorado por título ou preço inválido.`);
      return;
    }

    const mileageBlock = extractFirstTag(block, ['km', 'quilometragem', 'MILEAGE']);
    const nestedMileageValue = (() => {
      const m = /<mileage[^>]*>[\s\S]*?<value[^>]*>([\s\S]*?)<\/value>/i.exec(block);
      return m ? unescapeXmlEntities(m[1]) : '';
    })();
    const mileage = parseNumericValue(nestedMileageValue || mileageBlock);

    const city =
      extractAddressComponent(block, 'city') ||
      extractFirstTag(block, ['cidade', 'city', 'CITY', 'municipio']) ||
      'Curitiba';
    const state = normalizeUf(
      extractAddressComponent(block, 'region') ||
        extractFirstTag(block, ['uf', 'estado', 'state', 'STATE', 'region']) ||
        'PR'
    );

    const fuel = extractFirstTag(block, ['combustivel', 'fuel_type', 'FUEL']) || 'Diesel';
    const transmission = extractFirstTag(block, ['cambio', 'transmission', 'GEARBOX']) || undefined;
    const traction = extractFirstTag(block, ['tracao', 'eixos', 'traction']) || undefined;
    const bodywork = extractFirstTag(block, ['carroceria', 'implemento', 'body_style']) || undefined;
    const color = extractFirstTag(block, ['cor', 'color']) || undefined;
    const whatsapp = extractFirstTag(block, ['whatsapp', 'telefone', 'phone']) || undefined;
    const description = (
      extractFirstTag(block, ['descricao', 'description', 'DESCRIPTION', 'observacoes']) ||
      `${title} — ${yearFab}/${yearModel}, ${mileage.toLocaleString('pt-BR')} km, em ${city}/${state}.`
    ).slice(0, 3000);

    const availabilityRaw = extractFirstTag(block, [
      'availability',
      'disponibilidade',
      'status',
      'situacao',
    ]).toLowerCase();
    const available = !/(sold|vendido|out_of_stock|indisponivel|inativo|arquivado|removido)/.test(
      availabilityRaw
    );

    const images = extractImageUrlsFromBlock(block);
    const categoryRaw = `${extractFirstTag(block, ['categoria', 'tipo', 'body_style'])} ${title} ${bodywork || ''}`;

    vehicles.push({
      externalId,
      title,
      brand: brand.slice(0, 60),
      model: (model || title).slice(0, 80),
      yearFab,
      yearModel,
      price,
      mileage,
      city: city.slice(0, 60),
      state,
      category: inferCategory(categoryRaw),
      fuel: fuel.slice(0, 40),
      transmission: transmission?.slice(0, 60),
      traction: traction?.slice(0, 40),
      bodywork: bodywork?.slice(0, 80),
      color: color?.slice(0, 40),
      description,
      whatsapp: whatsapp?.replace(/\D/g, '').slice(0, 15) || undefined,
      images,
      available,
    });
  });

  if (vehicles.length === 0) {
    return {
      ok: false,
      error: 'Nenhum veículo válido (com título e preço > 0) encontrado no XML informado.',
    };
  }

  return { ok: true, format: detectedFormat, vehicles, warnings };
}

export function buildTruckIdForXmlVehicle(sourceId: string, externalId: string): string {
  const safeSource = sourceId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || 'feed';
  const safeExt = externalId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40) || 'item';
  return `xml-${safeSource}-${safeExt}`;
}

export function mapParsedXmlVehicleToTruckItem(
  v: ParsedDealerXmlVehicle,
  opts: {
    sourceId: string;
    revendaId?: string;
    ownerUserId: string;
    defaultWhatsapp?: string;
    existing?: TruckItem;
  }
): TruckItem {
  const now = new Date().toISOString();
  const id = opts.existing?.id || buildTruckIdForXmlVehicle(opts.sourceId, v.externalId);
  const resolvedWhatsapp =
    v.whatsapp || opts.defaultWhatsapp?.replace(/\D/g, '') || opts.existing?.whatsapp || '41999990000';

  const mappedImages =
    v.images.length > 0
      ? v.images.map((url, idx) => ({
          id: `${id}-img-${idx + 1}`,
          image_url: url,
          principal: idx === 0,
          ordem: idx + 1,
        }))
      : opts.existing?.imagens || [];

  return {
    id,
    user_id: opts.existing?.user_id || opts.ownerUserId,
    revenda_id: opts.revendaId || opts.existing?.revenda_id,
    titulo: v.title,
    marca: v.brand,
    modelo: v.model,
    ano_fabricacao: v.yearFab,
    ano_modelo: v.yearModel,
    preco: v.price,
    quilometragem: v.mileage,
    cidade: v.city,
    estado: v.state,
    perfil: v.category,
    carroceria: v.bodywork,
    tracao: v.traction,
    cambio: v.transmission,
    combustivel: v.fuel,
    cor: v.color,
    descricao: v.description,
    whatsapp: resolvedWhatsapp,
    telefone: resolvedWhatsapp,
    status: v.available ? 'Publicado' : 'Vendido',
    status_publicacao: 'aprovado',
    status_negociacao: v.available ? 'disponivel' : 'vendido',
    vendido: !v.available,
    reservado: false,
    destaque: opts.existing?.destaque ?? false,
    verificado: opts.existing?.verificado ?? true,
    abaixo_fipe: opts.existing?.abaixo_fipe ?? false,
    views: opts.existing?.views ?? 0,
    visualizacoes: opts.existing?.visualizacoes ?? 0,
    cliques_whatsapp: opts.existing?.cliques_whatsapp ?? 0,
    created_at: opts.existing?.created_at || now,
    updated_at: now,
    published_at: opts.existing?.published_at || now,
    imagens: mappedImages,
  };
}

/**
 * Computes create / update / auto-delist (baixa automática) diff for a dealer XML sync.
 */
export function computeDealerXmlSyncDiff(
  parsed: ParsedDealerXmlVehicle[],
  existingTrucks: TruckItem[],
  opts: {
    sourceId: string;
    format: DealerXmlFormat;
    revendaId?: string;
    ownerUserId: string;
    autoDelistMissing: boolean;
    defaultWhatsapp?: string;
    warnings?: string[];
  }
): DealerXmlSyncDiff {
  const safeSourcePrefix = `xml-${opts.sourceId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || 'feed'}-`;
  const existingById = new Map<string, TruckItem>();
  for (const t of existingTrucks) {
    existingById.set(t.id, t);
  }

  const toCreate: TruckItem[] = [];
  const toUpdate: TruckItem[] = [];
  const toMarkSoldIds: string[] = [];
  const toMarkSoldTitles: Array<{ id: string; titulo: string }> = [];
  let unchangedCount = 0;

  const presentIds = new Set<string>();

  for (const v of parsed) {
    const id = buildTruckIdForXmlVehicle(opts.sourceId, v.externalId);
    presentIds.add(id);
    const existing = existingById.get(id);

    if (!existing) {
      if (v.available) {
        toCreate.push(
          mapParsedXmlVehicleToTruckItem(v, {
            sourceId: opts.sourceId,
            revendaId: opts.revendaId,
            ownerUserId: opts.ownerUserId,
            defaultWhatsapp: opts.defaultWhatsapp,
          })
        );
      }
      continue;
    }

    if (!v.available) {
      if (!existing.vendido) {
        toMarkSoldIds.push(existing.id);
        toMarkSoldTitles.push({ id: existing.id, titulo: existing.titulo });
      } else {
        unchangedCount += 1;
      }
      continue;
    }

    const existingPrimaryImg = existing.imagens?.[0]?.image_url || '';
    const nextPrimaryImg = v.images[0] || existingPrimaryImg;
    const changed =
      existing.titulo !== v.title ||
      existing.preco !== v.price ||
      existing.quilometragem !== v.mileage ||
      existing.cidade !== v.city ||
      existing.estado !== v.state ||
      existing.vendido !== false ||
      existingPrimaryImg !== nextPrimaryImg;

    if (changed) {
      toUpdate.push(
        mapParsedXmlVehicleToTruckItem(v, {
          sourceId: opts.sourceId,
          revendaId: opts.revendaId,
          ownerUserId: opts.ownerUserId,
          defaultWhatsapp: opts.defaultWhatsapp,
          existing,
        })
      );
    } else {
      unchangedCount += 1;
    }
  }

  // Baixa automática: veículos anteriormente importados deste feed que sumiram do XML
  if (opts.autoDelistMissing) {
    for (const t of existingTrucks) {
      if (t.id.startsWith(safeSourcePrefix) && !presentIds.has(t.id) && !t.vendido) {
        toMarkSoldIds.push(t.id);
        toMarkSoldTitles.push({ id: t.id, titulo: t.titulo });
      }
    }
  }

  return {
    sourceId: opts.sourceId,
    format: opts.format,
    totalParsed: parsed.length,
    toCreate,
    toUpdate,
    toMarkSoldIds,
    toMarkSoldTitles,
    unchangedCount,
    warnings: opts.warnings || [],
  };
}

/**
 * Validates Telegram Bot token format strictly to prevent URL path injection.
 */
export function isValidTelegramBotToken(token: string): boolean {
  return /^\d{6,15}:[A-Za-z0-9_-]{25,64}$/.test(String(token || '').trim());
}

/**
 * Normalizes a Telegram channel/chat target (@channel_username or numeric -100... chat_id).
 */
export function normalizeTelegramChannelId(raw: string): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  if (/^-?\d{5,20}$/.test(trimmed)) return trimmed;
  const cleaned = trimmed
    .replace(/^https?:\/\/(?:t\.me|telegram\.me)\//i, '')
    .replace(/^@+/, '')
    .replace(/[^a-zA-Z0-9_]/g, '');
  return cleaned ? `@${cleaned}` : '';
}

export function buildTelegramPublicPostUrl(
  channelId: string,
  messageId: number | string
): string | undefined {
  const normalized = normalizeTelegramChannelId(channelId);
  const msg = String(messageId || '').replace(/\D/g, '');
  if (!normalized.startsWith('@') || !msg) return undefined;
  return `https://t.me/${normalized.slice(1)}/${msg}`;
}
