import type { TruckItem } from '../types';
import { inferImplementFromTruckText } from './truckSpecIcons';

export type ShareChannel = 'whatsapp' | 'facebook' | 'instagram';
export type ShareTone = 'direto' | 'oferta' | 'curto-foto' | 'premium';
export type ShareCardAspect = '1:1' | '4:5' | '9:16';
export type ShareCardStyle = 'oportunidade' | 'teste1' | 'essencial' | 'limpo';

export interface CustomSpecColumnPreset {
  id: string;
  buttonLabel: string;
  label: string;
  value: string;
}

export const EXTRA_SPEC_COLUMN_PRESETS: readonly CustomSpecColumnPreset[] = [
  { id: 'pneus', buttonLabel: '+ Pneus Seminovos', label: 'CONDIÇÃO DOS PNEUS', value: 'Seminovos' },
  { id: 'interior', buttonLabel: '+ Interior Ok', label: 'INTERIOR', value: 'Ok' },
  { id: 'disponivel', buttonLabel: '+ Disponível à Venda', label: 'DISPONIBILIDADE', value: 'Disponível à venda' },
  { id: 'doc', buttonLabel: '+ Doc. em Dia', label: 'DOCUMENTAÇÃO', value: 'Em dia / Pronto' },
  { id: 'revisado', buttonLabel: '+ Revisado', label: 'MECÂNICA / REVISÃO', value: 'Revisado' },
  { id: 'unico-dono', buttonLabel: '+ Único Dono', label: 'PROCEDÊNCIA', value: 'Único dono' },
] as const;

export const SHARE_CALL_PHRASE_PRESETS: readonly string[] = [
  'Um parceiro de trabalho para quem precisa seguir produzindo.',
  'Disponível à venda · Consulte condições e agende uma visita.',
  'Pronto para trabalhar e gerar resultado na sua operação.',
  'Veículo revisado e pronto para pegar a estrada.',
  'Oportunidade abaixo da FIPE para renovar sua frota.',
] as const;

export function buildDefaultCallPhrase(
  truck: Pick<TruckItem, 'abaixo_fipe' | 'verificado' | 'destaque' | 'quilometragem'>
): string {
  if (truck.abaixo_fipe) {
    return 'Oportunidade abaixo da FIPE para quem busca resultado imediato.';
  }
  if (truck.quilometragem > 0 && truck.quilometragem <= 120000) {
    return 'Baixa quilometragem e pronto para produzir na sua operação.';
  }
  return 'Um parceiro de trabalho para quem precisa seguir produzindo.';
}

export interface SmartSocialCopyOptions {
  channel: ShareChannel;
  tone: ShareTone;
  listingUrl: string;
  contactPhone?: string;
  customHighlight?: string;
}

export interface SmartSocialCopyPack {
  channel: ShareChannel;
  tone: ShareTone;
  hook: string;
  photoQuickCaption: string;
  caption: string;
  hashtags: string[];
  fullPostText: string;
}

export interface ShareCardDimensions {
  width: number;
  height: number;
  label: string;
  useCase: string;
}

export const SHARE_CARD_ASPECTS: Record<ShareCardAspect, ShareCardDimensions> = {
  '1:1': {
    width: 1080,
    height: 1080,
    label: 'Quadrado 1:1',
    useCase: 'Feed Facebook & Instagram',
  },
  '4:5': {
    width: 1080,
    height: 1350,
    label: 'Retrato 4:5',
    useCase: 'Maior destaque no Feed',
  },
  '9:16': {
    width: 1080,
    height: 1920,
    label: 'Vertical 9:16',
    useCase: 'Stories, Status WhatsApp & Reels',
  },
};

export const SHARE_TONE_LABELS: Record<ShareTone, { label: string; desc: string }> = {
  direto: { label: 'Direto & Técnico', desc: 'Ficha técnica clara e preço objetivo' },
  oferta: { label: 'Oferta / Urgência', desc: 'Destaca oportunidade e condição comercial' },
  'curto-foto': { label: 'Descrição Rápida p/ Foto', desc: '2 a 3 linhas para WhatsApp e Stories' },
  premium: { label: 'Revenda / Apresentação', desc: 'Tom consultivo com foco em clareza e transparência' },
};

const brlFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  maximumFractionDigits: 0,
});

export function formatSharePriceBRL(price: number): string {
  const safe = Number.isFinite(price) && price > 0 ? price : 0;
  return brlFormatter.format(safe);
}

export function formatShareKm(km: number): string {
  if (!Number.isFinite(km) || km <= 0) return '0 km (Zero)';
  return `${Math.round(km).toLocaleString('pt-BR')} km`;
}

/**
 * Normalizes text for overlap/duplication comparison (lowercase, no accents, alphanumeric tokens).
 */
export function normalizeForSpecComparison(text: string): string {
  return (text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9/]+/g, ' ')
    .trim();
}

/**
 * Checks whether a candidate specification token is already redundantly present in the vehicle title.
 * Example: if title is "Volvo FH 540 6x4 Cavalo Mecânico 2023", then "6x4" or "Cavalo Mecânico" or "540 cv"
 * is detected as redundant with the title so the spec bar can prioritize non-repeating attributes.
 */
export function isSpecRedundantWithTitle(specValue: string, title: string): boolean {
  const normSpec = normalizeForSpecComparison(specValue);
  const normTitle = normalizeForSpecComparison(title);
  if (!normSpec || !normTitle) return false;

  // Never treat km or City/UF as redundant with title unless exact substring match
  if (/\bkm\b/.test(normSpec)) {
    return normTitle.includes(normSpec);
  }

  // Dual year format "2023/2024": only redundant if the exact pair "2023/2024" is in the title
  if (/^\d{4}\/\d{4}$/.test(normSpec)) {
    const [y1, y2] = normSpec.split('/');
    if (normTitle.includes(normSpec)) return true;
    // If both years are identical (e.g. 2023/2023) and title already contains 2023, it's redundant
    if (y1 === y2 && new RegExp(`\\b${y1}\\b`).test(normTitle)) return true;
    return false;
  }

  // Direct phrase match inside title (e.g. "6x4", "cavalo mecanico", "bitruck", "automatico")
  const paddedTitle = ` ${normTitle} `;
  if (paddedTitle.includes(` ${normSpec} `)) {
    return true;
  }

  // Engine horsepower match: e.g. spec "540 cv" when title already has "540"
  const cvMatch = normSpec.match(/^(\d{3,4})\s*cv$/);
  if (cvMatch && new RegExp(`\\b${cvMatch[1]}\\b`).test(normTitle)) {
    return true;
  }

  return false;
}

/**
 * Builds crisp, dealership-ready spec badges for share posters, filtering out
 * attributes that merely repeat words already in `truck.titulo`.
 */
export function buildShareCardSpecItems(truck: TruckItem): string[] {
  const title = truck.titulo || '';
  const candidates: string[] = [];

  const implementText =
    truck.carroceria?.trim() ||
    inferImplementFromTruckText(`${truck.titulo || ''} ${truck.descricao || ''}`);
  if (implementText) {
    candidates.push(implementText);
  }

  if (truck.cambio?.trim()) {
    candidates.push(truck.cambio.trim());
  }

  if (Number.isFinite(truck.quilometragem) && truck.quilometragem > 0) {
    candidates.push(formatShareKm(truck.quilometragem));
  }

  if (truck.motor?.trim()) {
    candidates.push(truck.motor.trim());
  }

  const fuelText = truck.combustivel?.trim() || 'Diesel';
  candidates.push(fuelText);

  if (truck.tracao?.trim()) {
    candidates.push(truck.tracao.trim());
  }

  if (truck.cor?.trim()) {
    candidates.push(`Cor ${truck.cor.trim()}`);
  }

  if (truck.cidade?.trim() && truck.estado?.trim()) {
    candidates.push(`${truck.cidade.trim()}/${truck.estado.trim().toUpperCase()}`);
  }

  const seenNorm = new Set<string>();
  const nonRedundant: string[] = [];

  for (const item of candidates) {
    const clean = item.trim();
    if (!clean) continue;
    const norm = normalizeForSpecComparison(clean);
    if (!norm || seenNorm.has(norm)) continue;
    if (isSpecRedundantWithTitle(clean, title)) continue;
    seenNorm.add(norm);
    nonRedundant.push(clean);
  }

  // Always preserve City/UF inside the 6-item cap when present
  const cityUf =
    truck.cidade?.trim() && truck.estado?.trim()
      ? `${truck.cidade.trim()}/${truck.estado.trim().toUpperCase()}`
      : '';
  const topSix = nonRedundant.slice(0, 6);
  if (cityUf && !topSix.includes(cityUf)) {
    return [...topSix.slice(0, 5), cityUf];
  }
  return topSix;
}

export function normalizeSlugToken(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '')
    .trim();
}

/**
 * Generates a clean, concatenated truck slug without hyphens or trailing numeric IDs:
 * e.g. "Ford Cargo 1119" in "SC" -> "fordcargo1119avendasc"
 */
export function buildTruckCleanSlug(
  truck: Pick<TruckItem, 'titulo' | 'marca' | 'modelo' | 'estado'> & { id?: string }
): string {
  const rawTitle = (truck.titulo || `${truck.marca || ''} ${truck.modelo || ''}`).trim();

  // Strip long random numeric IDs/timestamps (6+ digits) while keeping model numbers (1119, 540, 2024)
  const withoutLongIds = rawTitle.replace(/\b\d{6,}\b/g, '');

  const normalizedUF = (truck.estado || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z]/g, '');

  let base = withoutLongIds
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

  // Avoid duplicating "avenda" or trailing UF if already typed inside the title
  if (normalizedUF && base.endsWith(`avenda${normalizedUF}`)) {
    base = base.slice(0, -`avenda${normalizedUF}`.length);
  } else if (base.endsWith('avenda')) {
    base = base.slice(0, -'avenda'.length);
  }

  if (!base) {
    base = 'caminhao';
  }

  return `${base}avenda${normalizedUF}`;
}

export function buildTruckListingPath(
  truck: Pick<TruckItem, 'titulo' | 'marca' | 'modelo' | 'estado'> & { id?: string }
): string {
  return `/caminhoes/${buildTruckCleanSlug(truck)}`;
}

export function buildTruckListingUrl(
  truck: Pick<TruckItem, 'titulo' | 'marca' | 'modelo' | 'estado'> & { id?: string },
  baseUrl = 'https://caminhoesavenda.com'
): string {
  const cleanRoot = (baseUrl || 'https://caminhoesavenda.com').trim().replace(/\/+$/, '') || 'https://caminhoesavenda.com';
  return `${cleanRoot}${buildTruckListingPath(truck)}`;
}

/**
 * Resolves a truck from `/caminhoes/:slugOrId` supporting both the clean concatenated slug
 * (e.g. `fordcargo1119avendasc`) and legacy `truck.id` values.
 */
export function findTruckBySlugOrId<
  T extends Pick<TruckItem, 'id' | 'titulo' | 'marca' | 'modelo' | 'estado'>
>(trucks: readonly T[], rawSlugOrId: string | null | undefined): T | undefined {
  if (!rawSlugOrId || !Array.isArray(trucks) || trucks.length === 0) return undefined;

  let decoded = String(rawSlugOrId).trim();
  try {
    decoded = decodeURIComponent(decoded).trim();
  } catch {
    // ignore malformed URI sequence
  }
  if (!decoded) return undefined;

  // 1. Direct ID match (legacy links, internal bookmarks, notifications)
  const byExactId = trucks.find((t) => t.id === decoded);
  if (byExactId) return byExactId;

  // 2. Exact clean concatenated slug match (e.g. "fordcargo1119avendasc")
  const normParam = decoded
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

  if (!normParam) return undefined;

  const byExactCleanSlug = trucks.find((t) => buildTruckCleanSlug(t) === normParam);
  if (byExactCleanSlug) return byExactCleanSlug;

  // 3. Fallback match without UF or prefix match
  const normWithoutAvenda = normParam.replace(/avenda[a-z]{0,2}$/, '');
  if (normWithoutAvenda.length >= 4) {
    const byModelSlug = trucks.find((t) => {
      const slug = buildTruckCleanSlug(t);
      const baseOnly = slug.replace(/avenda[a-z]{0,2}$/, '');
      return baseOnly === normWithoutAvenda || slug.startsWith(normParam) || normParam.startsWith(baseOnly);
    });
    if (byModelSlug) return byModelSlug;
  }

  return undefined;
}

export function buildSmartHashtags(truck: TruckItem, channel: ShareChannel): string[] {
  const brandTag = normalizeSlugToken(truck.marca || '');
  const modelTag = normalizeSlugToken((truck.modelo || '').split(' ')[0] || '');
  const stateTag = normalizeSlugToken(truck.estado || '');
  const cityTag = normalizeSlugToken(truck.cidade || '');
  const bodyTag = normalizeSlugToken(truck.carroceria || '');

  const base = [
    '#CaminhoesAVenda',
    brandTag ? `#${brandTag}` : '',
    brandTag && modelTag ? `#${brandTag}${modelTag}` : '',
    '#CaminhoesBrasil',
    '#TransporteRodoviario',
    '#Caminhoneiros',
    bodyTag ? `#${bodyTag}` : '',
    stateTag ? `#Caminhoes${stateTag}` : '',
    cityTag ? `#${cityTag}` : '',
    truck.abaixo_fipe ? '#AbaixoDaFipe' : '#OportunidadeCaminhoes',
  ].filter(Boolean);

  const unique = Array.from(new Set(base));
  if (channel === 'whatsapp') return unique.slice(0, 4);
  if (channel === 'facebook') return unique.slice(0, 6);
  return unique.slice(0, 10);
}

export function buildQuickPhotoCaption(truck: TruckItem, customHighlight?: string): string {
  const price = formatSharePriceBRL(truck.preco);
  const year = `${truck.ano_fabricacao}/${truck.ano_modelo}`;
  const km = formatShareKm(truck.quilometragem);
  const specs = [truck.tracao, truck.cambio, truck.carroceria].filter(Boolean).join(' · ');
  const highlight = customHighlight?.trim()
    ? ` — ${customHighlight.trim()}`
    : truck.abaixo_fipe
      ? ' — Abaixo da FIPE'
      : truck.verificado
        ? ' — Cadastro conferido'
        : '';

  return `${truck.titulo} (${year}) · ${km}${specs ? ` · ${specs}` : ''} · ${price} em ${truck.cidade}/${truck.estado}${highlight}.`;
}

export function buildSmartSocialCopy(
  truck: TruckItem,
  options: SmartSocialCopyOptions
): SmartSocialCopyPack {
  const { channel, tone, listingUrl, contactPhone, customHighlight } = options;
  const price = formatSharePriceBRL(truck.preco);
  const fipeText =
    truck.preco_fipe && truck.preco_fipe > truck.preco
      ? ` (FIPE: ${formatSharePriceBRL(truck.preco_fipe)})`
      : '';
  const year = `${truck.ano_fabricacao}/${truck.ano_modelo}`;
  const km = formatShareKm(truck.quilometragem);
  const phoneDisplay = contactPhone?.trim() || truck.telefone || truck.whatsapp || '(11) 4002-8922';
  const extraNote = customHighlight?.trim();
  const hashtags = buildSmartHashtags(truck, channel);
  const photoQuickCaption = buildQuickPhotoCaption(truck, extraNote);

  let hook = `${truck.titulo} — ${price}`;
  if (tone === 'oferta') {
    hook = truck.abaixo_fipe
      ? `OPORTUNIDADE ABAIXO DA FIPE: ${truck.titulo} por ${price}`
      : `OFERTA ANUNCIADA: ${truck.titulo} — ${price}`;
  } else if (tone === 'premium') {
    hook = `Anúncio em destaque: ${truck.titulo} (${year})`;
  } else if (tone === 'curto-foto') {
    hook = `${truck.titulo} ${year} · ${price}`;
  }

  let caption = '';

  if (channel === 'whatsapp') {
    if (tone === 'curto-foto') {
      caption = [
        `*${truck.titulo}* (${year})`,
        `Valor: *${price}*${fipeText}`,
        `${km} | ${truck.tracao || '6x2'} | ${truck.cidade}/${truck.estado}`,
        extraNote ? `_${extraNote}_` : '',
        `Veja fotos e detalhes: ${listingUrl}`,
      ]
        .filter(Boolean)
        .join('\n');
    } else {
      caption = [
        `*${hook}*`,
        '',
        `*Ano:* ${year}`,
        `*Quilometragem:* ${km}`,
        truck.motor ? `*Motor:* ${truck.motor}` : '',
        truck.cambio ? `*Câmbio:* ${truck.cambio}` : '',
        truck.tracao ? `*Tração:* ${truck.tracao}` : '',
        truck.carroceria ? `*Carroceria:* ${truck.carroceria}` : '',
        `*Localização:* ${truck.cidade} - ${truck.estado}`,
        `*Valor:* ${price}${fipeText}`,
        extraNote ? `\n*Destaque:* ${extraNote}` : '',
        '',
        `Fale agora: ${phoneDisplay}`,
        `Anúncio completo: ${listingUrl}`,
      ]
        .filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))
        .join('\n')
        .trim();
    }
  } else if (channel === 'facebook') {
    if (tone === 'curto-foto') {
      caption = [
        hook,
        photoQuickCaption,
        `Chame no WhatsApp ${phoneDisplay} ou acesse o anúncio completo: ${listingUrl}`,
      ].join('\n\n');
    } else {
      const specsList = [
        `• Ano: ${year}`,
        `• KM: ${km}`,
        truck.motor ? `• Motorização: ${truck.motor}` : '',
        truck.tracao || truck.cambio
          ? `• Conjunto: ${[truck.tracao, truck.cambio].filter(Boolean).join(' · ')}`
          : '',
        truck.carroceria ? `• Implemento/Carroceria: ${truck.carroceria}` : '',
        `• Localização: ${truck.cidade}/${truck.estado}`,
        `• Valor: ${price}${fipeText}`,
      ]
        .filter(Boolean)
        .join('\n');

      caption = [
        hook,
        '',
        extraNote ||
          (tone === 'premium'
            ? 'Veículo anunciado na plataforma com informações fornecidas pelo anunciante. Consulte disponibilidade e agende visita presencial.'
            : 'Veículo anunciado para consulta e negociação direta com o anunciante. Confira os detalhes abaixo:'),
        '',
        specsList,
        '',
        `Interessou? Envie mensagem aqui, chame no WhatsApp (${phoneDisplay}) ou veja todas as fotos no link:`,
        listingUrl,
      ].join('\n');
    }
  } else {
    // Instagram
    if (tone === 'curto-foto') {
      caption = [
        `${hook}`,
        `${km} · ${truck.tracao || '6x2'} · ${truck.cidade}/${truck.estado}`,
        extraNote || 'Chame no Direct ou WhatsApp para receber fotos extras e proposta.',
      ].join('\n');
    } else {
      caption = [
        hook,
        '',
        extraNote ||
          (tone === 'oferta'
            ? 'Confira os detalhes informados pelo anunciante e negocie diretamente.'
            : 'Informações fornecidas pelo anunciante — consulte disponibilidade e condições diretamente.'),
        '',
        `Ano ${year} · ${km}`,
        [truck.motor, truck.tracao, truck.cambio, truck.carroceria].filter(Boolean).join(' · '),
        `Local: ${truck.cidade}/${truck.estado} · Valor: ${price}${fipeText}`,
        '',
        `Envie um Direct com "QUERO" ou chame no WhatsApp ${phoneDisplay}.`,
      ]
        .filter((line) => line !== undefined)
        .join('\n');
    }
  }

  const fullPostText =
    channel === 'whatsapp'
      ? caption
      : `${caption}\n\n${hashtags.join(' ')}`.trim();

  return {
    channel,
    tone,
    hook,
    photoQuickCaption,
    caption,
    hashtags,
    fullPostText,
  };
}

export function buildWhatsAppShareUrl(message: string, phone?: string): string {
  const digits = (phone || '').replace(/\D/g, '');
  const encoded = encodeURIComponent(message.trim());
  if (digits.length >= 10) {
    const withCountry = digits.startsWith('55') ? digits : `55${digits}`;
    return `https://wa.me/${withCountry}?text=${encoded}`;
  }
  return `https://wa.me/?text=${encoded}`;
}

export function buildFacebookSharerUrl(listingUrl: string, quote: string): string {
  const params = new URLSearchParams({
    u: listingUrl,
    quote: quote.slice(0, 500),
  });
  return `https://www.facebook.com/sharer/sharer.php?${params.toString()}`;
}

export function buildShareCardFilename(
  truck: Pick<TruckItem, 'marca' | 'modelo'>,
  channel: ShareChannel,
  aspect: ShareCardAspect
): string {
  const slug = `${truck.marca || 'veiculo'}-${truck.modelo || 'anuncio'}`
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);

  const aspectTag = aspect.replace(':', 'x');
  return `arte-${channel}-${slug || 'caminhao'}-${aspectTag}.png`;
}

export interface SocialCopyAiRequestPayload {
  channel: ShareChannel;
  tone: ShareTone;
  titulo: string;
  marca?: string;
  modelo?: string;
  ano?: string;
  preco?: string;
  quilometragem?: string;
  cidadeEstado?: string;
  specs?: string;
  customHighlight?: string;
  listingUrl?: string;
  contactPhone?: string;
  imageDataUrl?: string;
}

export function validateSocialCopyAiRequest(
  raw: unknown
): { ok: true; data: SocialCopyAiRequestPayload } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Dados do anúncio inválidos.' };
  }
  const obj = raw as Record<string, unknown>;
  const channel = obj.channel;
  const tone = obj.tone;
  const titulo = typeof obj.titulo === 'string' ? obj.titulo.trim() : '';

  if (channel !== 'whatsapp' && channel !== 'facebook' && channel !== 'instagram') {
    return { ok: false, error: 'Canal inválido. Use whatsapp, facebook ou instagram.' };
  }
  if (tone !== 'direto' && tone !== 'oferta' && tone !== 'curto-foto' && tone !== 'premium') {
    return { ok: false, error: 'Tom de comunicação inválido.' };
  }
  if (!titulo) {
    return { ok: false, error: 'O título do anúncio é obrigatório.' };
  }

  const cleanStr = (v: unknown, max = 300) =>
    typeof v === 'string' ? v.trim().slice(0, max) : undefined;

  let imageDataUrl: string | undefined;
  if (typeof obj.imageDataUrl === 'string' && obj.imageDataUrl.trim()) {
    const trimmed = obj.imageDataUrl.trim();
    if (!/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=\s]+$/i.test(trimmed)) {
      return { ok: false, error: 'Formato de foto inválido. Envie JPG, PNG ou WebP.' };
    }
    if (trimmed.length > 10 * 1024 * 1024) {
      return { ok: false, error: 'A foto enviada excede o limite de tamanho para análise IA.' };
    }
    imageDataUrl = trimmed;
  }

  return {
    ok: true,
    data: {
      channel,
      tone,
      titulo: titulo.slice(0, 140),
      marca: cleanStr(obj.marca, 60),
      modelo: cleanStr(obj.modelo, 80),
      ano: cleanStr(obj.ano, 20),
      preco: cleanStr(obj.preco, 40),
      quilometragem: cleanStr(obj.quilometragem, 40),
      cidadeEstado: cleanStr(obj.cidadeEstado, 80),
      specs: cleanStr(obj.specs, 220),
      customHighlight: cleanStr(obj.customHighlight, 240),
      listingUrl: cleanStr(obj.listingUrl, 300),
      contactPhone: cleanStr(obj.contactPhone, 40),
      imageDataUrl,
    },
  };
}
