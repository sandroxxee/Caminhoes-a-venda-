import type { TruckItem } from '../types';
import { inferImplementFromTruckText } from './truckSpecIcons';

export type ShareChannel = 'whatsapp' | 'facebook' | 'instagram';
export type ShareTone = 'direto' | 'oferta' | 'curto-foto' | 'premium';
export type ShareCardAspect = '1:1' | '4:5' | '9:16';
export type ShareCardStyle = 'concessionaria' | 'editorial' | 'faixa' | 'limpo';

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
  premium: { label: 'Revenda / Procedência', desc: 'Tom consultivo com foco em revisão e garantia' },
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
 * Builds crisp, dealership-ready spec badges for the horizontal icon bar in share posters,
 * prioritizing Body/Implement, Fuel/Engine, KM/Transmission/Drivetrain, and City/UF.
 */
export function buildShareCardSpecItems(truck: TruckItem): string[] {
  const candidates: string[] = [];
  const implementText =
    truck.carroceria?.trim() ||
    inferImplementFromTruckText(`${truck.titulo || ''} ${truck.descricao || ''}`);
  if (implementText) {
    candidates.push(implementText);
  }
  const fuelText = truck.combustivel?.trim() || 'Diesel';
  candidates.push(fuelText);
  if (truck.cambio?.trim()) {
    candidates.push(truck.cambio.trim());
  } else if (Number.isFinite(truck.quilometragem) && truck.quilometragem > 0) {
    candidates.push(formatShareKm(truck.quilometragem));
  }
  if (truck.tracao?.trim()) {
    candidates.push(truck.tracao.trim());
  }
  if (truck.motor?.trim() && !candidates.includes(truck.motor.trim())) {
    candidates.push(truck.motor.trim());
  }
  if (truck.cidade?.trim() && truck.estado?.trim()) {
    candidates.push(`${truck.cidade.trim()}/${truck.estado.trim().toUpperCase()}`);
  }
  return Array.from(new Set(candidates)).slice(0, 6);
}

export function normalizeSlugToken(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '')
    .trim();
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
        ? ' — Revisado e pronto para trabalhar'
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
      : `OFERTA DISPONÍVEL: ${truck.titulo} — ${price}`;
  } else if (tone === 'premium') {
    hook = `Seleção verificada: ${truck.titulo} (${year}) pronto para operação`;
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
            ? 'Veículo com procedência verificada, documentação em dia e pronto para entrar na operação imediatamente.'
            : 'Caminhão disponível para vistoria e negociação direta. Confira os detalhes abaixo:'),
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
            ? 'Condição especial para fechar negócio rápido — veículo revisado e pronto para pegar estrada.'
            : 'Qualidade, procedência e negociação transparente para sua frota.'),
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
