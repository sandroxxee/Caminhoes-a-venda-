/**
 * Pure domain logic for the "Pacote de Divulgação" (Social Promo Kit):
 * Groups an optimized social video (Facebook 4:5/1:1 or Studio 16:9/9:16 MP4)
 * with ready-to-paste captions formatted for Facebook, Instagram, and WhatsApp.
 */

export type PromoKitChannel = 'facebook' | 'instagram' | 'whatsapp';
export type PromoKitTone = 'direto' | 'oferta' | 'premium';

export interface PromoKitVehicleInput {
  title: string;
  priceText?: string;
  subtitle?: string;
  badge?: string;
  whatsapp?: string;
  highlight?: string;
  listingUrl?: string;
  videoFormatLabel?: string;
}

export interface PromoKitChannelCopy {
  channel: PromoKitChannel;
  headline: string;
  body: string;
  hashtags: string[];
  readyToPaste: string;
}

export interface PromoKitCaptions {
  facebook: PromoKitChannelCopy;
  instagram: PromoKitChannelCopy;
  whatsapp: PromoKitChannelCopy;
  source: 'padrao' | 'ia';
  model?: string;
  usedPhotoVision?: boolean;
}

export interface PromoKitAiRequestPayload {
  tone: PromoKitTone;
  title: string;
  priceText?: string;
  subtitle?: string;
  badge?: string;
  whatsapp?: string;
  highlight?: string;
  listingUrl?: string;
  videoFormatLabel?: string;
  imageDataUrl?: string;
}

export const PROMO_KIT_TONES: Record<PromoKitTone, { label: string; desc: string }> = {
  direto: { label: 'Direto', desc: 'Objetivo, claro e focado em ficha e valor' },
  oferta: { label: 'Oferta', desc: 'Destaca oportunidade para fechar negócio rápido' },
  premium: { label: 'Revenda', desc: 'Tom consultivo com foco em revisão e confiança' },
};

function slugToken(raw: string): string {
  return (raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '')
    .trim();
}

export function buildPromoHashtags(title: string, badge?: string): string[] {
  const words = (title || '')
    .split(/\s+/)
    .map((w) => slugToken(w))
    .filter((w) => w.length >= 3 && !/^\d{4}$/.test(w));

  const brand = words[0] || '';
  const model = words[1] || '';
  const badgeTag = slugToken(badge || '');

  const tags = [
    '#CaminhoesAVenda',
    brand ? `#${brand}` : '',
    brand && model ? `#${brand}${model}` : '',
    '#CaminhoesBrasil',
    '#TransporteRodoviario',
    '#Caminhoneiros',
    '#FrotaPesada',
    badgeTag ? `#${badgeTag}` : '',
    '#VendaDeCaminhoes',
    '#Estrada',
  ].filter(Boolean);

  return Array.from(new Set(tags));
}

function cleanField(value?: string): string {
  return (value || '').replace(/\s+/g, ' ').trim();
}

/**
 * Generates instant, channel-native captions formatted for Facebook, Instagram,
 * and WhatsApp before or alongside Gemini AI generation.
 */
export function buildLocalPromoKitCaptions(
  input: PromoKitVehicleInput,
  tone: PromoKitTone = 'direto'
): PromoKitCaptions {
  const title = cleanField(input.title) || 'Caminhão Disponível para Negociação';
  const price = cleanField(input.priceText);
  const subtitle = cleanField(input.subtitle);
  const whatsapp = cleanField(input.whatsapp) || '(11) 4002-8922';
  const highlight = cleanField(input.highlight);
  const listingUrl = cleanField(input.listingUrl) || 'https://caminhoesavenda.com.br';
  const allHashtags = buildPromoHashtags(title, input.badge);

  const fbHashtags = allHashtags.slice(0, 6);
  const igHashtags = allHashtags.slice(0, 10);

  const fbHeadline =
    tone === 'oferta'
      ? `OPORTUNIDADE DISPONÍVEL: ${title}${price ? ` — ${price}` : ''}`
      : tone === 'premium'
        ? `SELEÇÃO VERIFICADA: ${title}${price ? ` · ${price}` : ''}`
        : `${title}${price ? ` — ${price}` : ''}`;

  const fbIntro =
    highlight ||
    (tone === 'oferta'
      ? 'Condição comercial diferenciada para fechamento rápido. Assista ao vídeo e confira os detalhes:'
      : tone === 'premium'
        ? 'Veículo com procedência verificada, documentação em dia e pronto para entrar em operação.'
        : 'Confira no vídeo todos os detalhes deste veículo disponível para vistoria e negociação direta:');

  const fbBullets = [
    `• Modelo: ${title}`,
    subtitle ? `• Detalhes: ${subtitle}` : '',
    price ? `• Valor: ${price}` : '',
    highlight ? `• Diferencial: ${highlight}` : '',
    `• WhatsApp direto: ${whatsapp}`,
  ]
    .filter(Boolean)
    .join('\n');

  const fbBody = [
    fbHeadline,
    '',
    fbIntro,
    '',
    fbBullets,
    '',
    `Interessou? Comente, envie mensagem ou chame no WhatsApp ${whatsapp}.`,
    `Mais fotos e ficha completa: ${listingUrl}`,
  ].join('\n');

  const igHeadline =
    tone === 'oferta'
      ? `Oportunidade na pista: ${title}${price ? ` por ${price}` : ''}`
      : tone === 'premium'
        ? `Qualidade e procedência: ${title}`
        : `${title}${price ? ` · ${price}` : ''}`;

  const igBody = [
    igHeadline,
    '',
    highlight ||
      (tone === 'oferta'
        ? 'Assista ao vídeo até o final — veículo revisado, pronto para trabalhar e com negociação facilitada.'
        : 'Assista ao vídeo completo e confira o padrão de conservação para sua frota.'),
    '',
    subtitle || 'Documentação em dia · Pronto para rodar',
    price ? `Investimento: ${price}` : '',
    '',
    `Envie "QUERO" no Direct ou chame agora no WhatsApp ${whatsapp}.`,
  ]
    .filter((line, i, arr) => !(line === '' && arr[i - 1] === ''))
    .join('\n')
    .trim();

  const waHeadline =
    tone === 'oferta'
      ? `*OFERTA DISPONÍVEL: ${title}*`
      : tone === 'premium'
        ? `*SELEÇÃO REVISADA: ${title}*`
        : `*${title}*`;

  const waBody = [
    waHeadline,
    price ? `*Valor:* ${price}` : '',
    subtitle ? `*Dados:* ${subtitle}` : '',
    highlight ? `*Destaque:* ${highlight}` : '',
    '',
    'Segue o vídeo de apresentação do veículo.',
    `Fale direto no WhatsApp: ${whatsapp}`,
    `Ver anúncio completo: ${listingUrl}`,
  ]
    .filter((line, i, arr) => !(line === '' && arr[i - 1] === ''))
    .join('\n')
    .trim();

  return {
    facebook: {
      channel: 'facebook',
      headline: fbHeadline,
      body: fbBody,
      hashtags: fbHashtags,
      readyToPaste: `${fbBody}\n\n${fbHashtags.join(' ')}`.trim(),
    },
    instagram: {
      channel: 'instagram',
      headline: igHeadline,
      body: igBody,
      hashtags: igHashtags,
      readyToPaste: `${igBody}\n\n${igHashtags.join(' ')}`.trim(),
    },
    whatsapp: {
      channel: 'whatsapp',
      headline: waHeadline,
      body: waBody,
      hashtags: [],
      readyToPaste: waBody,
    },
    source: 'padrao',
  };
}

export function validatePromoKitAiRequest(
  raw: unknown
): { ok: true; data: PromoKitAiRequestPayload } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Dados do pacote de divulgação inválidos.' };
  }

  const obj = raw as Record<string, unknown>;
  const toneRaw = typeof obj.tone === 'string' ? obj.tone.trim() : 'direto';
  if (toneRaw !== 'direto' && toneRaw !== 'oferta' && toneRaw !== 'premium') {
    return { ok: false, error: 'Tom inválido. Escolha direto, oferta ou premium.' };
  }

  const title = typeof obj.title === 'string' ? obj.title.replace(/[\u0000-\u001f\u007f]/g, ' ').trim() : '';
  if (!title) {
    return { ok: false, error: 'Informe o título ou modelo do veículo para gerar o pacote com IA.' };
  }

  const cleanOpt = (v: unknown, max = 220): string | undefined => {
    if (typeof v !== 'string') return undefined;
    const cleaned = v.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
    return cleaned || undefined;
  };

  let imageDataUrl: string | undefined;
  if (typeof obj.imageDataUrl === 'string' && obj.imageDataUrl.trim()) {
    const trimmed = obj.imageDataUrl.trim();
    if (!/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=\s]+$/i.test(trimmed)) {
      return { ok: false, error: 'Formato de imagem inválido para análise IA. Use JPG, PNG ou WebP.' };
    }
    if (trimmed.length > 10 * 1024 * 1024) {
      return { ok: false, error: 'A foto enviada excede o limite de 10 MB para análise IA.' };
    }
    imageDataUrl = trimmed;
  }

  return {
    ok: true,
    data: {
      tone: toneRaw,
      title: title.slice(0, 140),
      priceText: cleanOpt(obj.priceText, 60),
      subtitle: cleanOpt(obj.subtitle, 180),
      badge: cleanOpt(obj.badge, 40),
      whatsapp: cleanOpt(obj.whatsapp, 40),
      highlight: cleanOpt(obj.highlight, 220),
      listingUrl: cleanOpt(obj.listingUrl, 280),
      videoFormatLabel: cleanOpt(obj.videoFormatLabel, 80),
      imageDataUrl,
    },
  };
}

export function formatCompletePromoKitBundleText(
  captions: PromoKitCaptions,
  videoInfo?: {
    filename?: string;
    resolutionLabel?: string;
    aspectRatio?: string;
    duration?: string;
  }
): string {
  const headerLines = [
    '====================================================',
    'PACOTE DE DIVULGAÇÃO — CAMINHÕES À VENDA',
    videoInfo?.filename
      ? `Vídeo anexado: ${videoInfo.filename} (${videoInfo.resolutionLabel || ''} ${videoInfo.aspectRatio || ''} ${videoInfo.duration || ''})`
          .replace(/\s+/g, ' ')
          .trim()
      : 'Vídeo: Pronto no Estúdio de Vídeo',
    captions.source === 'ia'
      ? `Legendas geradas por IA (${captions.model || 'Gemini'})`
      : 'Legendas formatadas no padrão social',
    '====================================================',
    '',
    '--- [1] FACEBOOK (FEED / PÁGINA / MARKETPLACE) ---',
    captions.facebook.readyToPaste,
    '',
    '--- [2] INSTAGRAM (REELS / FEED) ---',
    captions.instagram.readyToPaste,
    '',
    '--- [3] WHATSAPP (GRUPOS / LISTAS / STATUS) ---',
    captions.whatsapp.readyToPaste,
    '',
  ];

  return headerLines.join('\n');
}

export function buildPromoKitTextFilename(title: string): string {
  const slug = (title || 'anuncio')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 42);
  return `pacote-divulgacao-${slug || 'caminhao'}-legendas.txt`;
}
