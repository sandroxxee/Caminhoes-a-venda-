import type {
  CreativeStudioAiPack,
  CreativeStudioAiRequest,
  CreativeObjectiveId,
} from './socialCreativeStudio';
import type {
  PaidAdsAiCampaignResult,
  PaidAdsCampaignRequestPayload,
} from './paidAdsIntelligence';

let creativeVariationCounter = 0;

const OBJECTIVE_KICKERS: Record<CreativeObjectiveId, readonly string[]> = {
  'venda-rapida': ['VEÍCULO ANUNCIADO', 'ANÚNCIO NO PORTAL', 'OPORTUNIDADE ANUNCIADA'],
  'abaixo-fipe': ['ABAIXO DA TABELA FIPE', 'PREÇO ANUNCIADO', 'ABAIXO DA FIPE'],
  'revenda-premium': ['ANÚNCIO EM DESTAQUE', 'DESTAQUE DO PORTAL', 'NEGOCIAÇÃO DIRETA'],
  financiamento: ['CONSULTE CONDIÇÕES', 'NEGOCIAÇÃO DIRETA', 'FALE COM O ANUNCIANTE'],
};

const OBJECTIVE_CTAS: Record<CreativeObjectiveId, readonly string[]> = {
  'venda-rapida': [
    'Chame o anunciante no WhatsApp',
    'Confirme disponibilidade no WhatsApp',
    'Entre em contato pelo WhatsApp',
  ],
  'abaixo-fipe': [
    'Consulte este valor no WhatsApp',
    'Negocie diretamente no WhatsApp',
    'Solicite fotos e informações no WhatsApp',
  ],
  'revenda-premium': [
    'Fale diretamente com o anunciante no WhatsApp',
    'Combine uma visita presencial pelo WhatsApp',
    'Peça fotos detalhadas e histórico no WhatsApp',
  ],
  financiamento: [
    'Consulte condições diretamente no WhatsApp',
    'Consulte possibilidade de troca no WhatsApp',
    'Fale com o anunciante no WhatsApp',
  ],
};

function sanitizeTag(raw?: string): string {
  return (raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function extractVerifiedHighlights(req: CreativeStudioAiRequest): {
  isReviewed: boolean;
  isDocReady: boolean;
  isSingleOwner: boolean;
  isImplement: boolean;
} {
  const text = `${req.title || ''} ${req.description || ''} ${req.bodyType || ''}`.toLowerCase();
  return {
    isReviewed: /\b(revisad[ao]|revis[õo]es|garantia\s*de\s*f[áa]brica)\b/i.test(text),
    isDocReady: /\b(doc(umenta[çc][ãa]o)?\s*(ok|em\s*dia|pront[ao])|ipva\s*(pago|quitado))\b/i.test(text),
    isSingleOwner: /\b([úu]nico\s*dono|primeiro\s*dono)\b/i.test(text),
    isImplement: /\b(carreta|semirreboque|reboque|implemento|prancha|sider|graneleir[oa]|ca[çc]amba|tanque|dolly|bitrem|rodotrem)\b/i.test(text),
  };
}

/**
 * Generates a complete, conversion-ready Creative Studio pack (headlines, spec chips,
 * 4+ Reels scene scripts, and channel captions) 100% locally in the browser —
 * works anywhere when deployed live without any AI account or API key.
 * Only asserts verified attributes provided in the truck listing.
 */
export function buildLocalCreativeStudioPack(
  req: CreativeStudioAiRequest,
  variationSeed?: number
): CreativeStudioAiPack {
  const idx =
    typeof variationSeed === 'number'
      ? Math.abs(Math.floor(variationSeed))
      : creativeVariationCounter++;

  const objective: CreativeObjectiveId = req.objective || 'venda-rapida';
  const kickers = OBJECTIVE_KICKERS[objective] || OBJECTIVE_KICKERS['venda-rapida'];
  const ctas = OBJECTIVE_CTAS[objective] || OBJECTIVE_CTAS['venda-rapida'];

  const kicker = kickers[idx % kickers.length];
  const ctaText = ctas[idx % ctas.length];

  const brandModel = `${req.brand || ''} ${req.model || ''}`.trim() || req.title;
  const headline = req.title.trim() || brandModel;
  const location = req.cityState?.trim() || 'Brasil';
  const rawPhone = (req.whatsapp || '').trim();
  const hasPhone = rawPhone.replace(/\D/g, '').length >= 8;
  const phone = hasPhone ? rawPhone : '';
  const listingUrl = req.listingUrl?.trim() || '';

  const facts = extractVerifiedHighlights(req);

  const safeFeatureNote = facts.isReviewed
    ? 'Revisado'
    : facts.isDocReady
      ? 'Documentação em dia'
      : facts.isSingleOwner
        ? 'Único dono'
        : 'Consulte disponibilidade';

  const subVariations = [
    `${brandModel} · ${location} · ${safeFeatureNote}`,
    `${req.yearText ? `Ano ${req.yearText} · ` : ''}${location} · Anúncio no portal`,
    `${req.fipeText || (facts.isSingleOwner ? 'Único dono (informado)' : 'Negociação direta')} · ${location}`,
  ];
  const subheadline = subVariations[idx % subVariations.length];

  const normHeadline = headline.toLowerCase();
  const yearDigits = (req.yearText || '').match(/\d{4}/g) || [];
  const hasYearInTitle = yearDigits.some((y) => normHeadline.includes(y));
  const hasTractionInTitle = Boolean(
    req.traction && normHeadline.includes(req.traction.trim().toLowerCase())
  );

  const specChips = [
    req.kmText || null,
    req.bodyType || null,
    !hasTractionInTitle && req.traction ? `Tração ${req.traction.toUpperCase()}` : null,
    !hasYearInTitle && req.yearText ? `Ano ${req.yearText}` : null,
    !facts.isImplement ? 'Diesel' : null,
    location,
  ]
    .filter((item): item is string => Boolean(item && item.trim()))
    .slice(0, 4);

  const safeSpecs =
    specChips.length > 0
      ? specChips
      : [location, req.yearText ? `Ano ${req.yearText}` : 'Disponível'].filter(Boolean);

  const contactSceneAction = phone ? `Chame no WhatsApp ${phone}` : 'Consulte detalhes e envie sua proposta';

  const sceneVariants: string[][] = [
    [
      req.fipeText || (facts.isDocReady ? 'Documentação informada pelo anunciante' : 'Confira os detalhes deste anúncio'),
      'Confira as fotos enviadas pelo anunciante',
      facts.isReviewed ? 'Revisões informadas pelo anunciante' : 'Consulte disponibilidade e agende visita',
      contactSceneAction,
    ],
    [
      `Em ${location} · Consulte disponibilidade`,
      'Confira cabine, estrutura e detalhes informados',
      'Negociação direta entre comprador e vendedor',
      phone ? `Fale direto no WhatsApp: ${phone}` : `${ctaText}`,
    ],
    [
      'Anúncio publicado no portal',
      'Fotos fornecidas pelo anunciante',
      req.fipeText || 'Consulte condições diretamente com o anunciante',
      phone ? `Contato direto: ${phone}` : 'Envie sua mensagem e agende uma visita',
    ],
  ];
  const reelsScenes = sceneVariants[idx % sceneVariants.length];

  const brandTag = sanitizeTag(req.brand) || 'caminhao';
  const statePart = location.includes('/') ? location.split('/').pop() : '';
  const stateTag = sanitizeTag(statePart);
  const hashtags = [
    '#caminhoesavenda',
    `#${brandTag}`,
    '#caminhoes',
    '#estrada',
    '#transporte',
    '#frota',
    stateTag ? `#caminhoes${stateTag}` : '#brasil',
  ].join(' ');

  const whatsappLines = [
    `🚛 *${headline}*`,
    `_${kicker}_`,
    '',
    `📋 ${safeSpecs.join(' • ')}`,
    `💰 *Valor:* ${req.priceText}`,
    req.fipeText ? `✅ ${req.fipeText}` : facts.isReviewed ? '✅ Revisões informadas pelo anunciante' : '',
    '',
    `📲 ${ctaText}`,
    phone ? `📞 WhatsApp: ${phone}` : '',
    listingUrl ? `🔗 Ver fotos e detalhes completos: ${listingUrl}` : '',
  ]
    .filter((line, i, arr) => line !== '' || (i > 0 && arr[i - 1] !== ''))
    .join('\n')
    .trim();

  const instagramFeedLines = [
    `${kicker} — ${headline}`,
    '',
    subheadline,
    '',
    ...safeSpecs.map((s) => `• ${s}`),
    `• Valor: ${req.priceText}`,
    req.fipeText ? `• ${req.fipeText}` : '',
    '',
    phone
      ? `${ctaText} (${phone}) ou envie mensagem no Direct.`
      : `${ctaText} pelo Direct ou pelo link da bio.`,
    '',
    hashtags,
  ]
    .filter((line, i, arr) => line !== '' || (i > 0 && arr[i - 1] !== ''))
    .join('\n')
    .trim();

  const reelsStatusLines = [
    `🔥 ${headline} — ${req.priceText}`,
    `${safeSpecs.slice(0, 3).join(' · ')}`,
    phone
      ? `Responda este Status ou chame no WhatsApp: ${phone}`
      : 'Responda este Status ou envie mensagem no Direct!',
    hashtags,
  ].join('\n');

  return {
    kicker,
    headline,
    subheadline,
    specChips: safeSpecs,
    ctaText,
    reelsScenes,
    captions: {
      whatsapp: whatsappLines,
      instagramFeed: instagramFeedLines,
      reelsStatus: reelsStatusLines,
    },
    model: 'motor-local',
  };
}

export function buildLocalSmartSocialCopy(payload: {
  channel: 'whatsapp' | 'facebook' | 'instagram';
  tone: 'direto' | 'oferta' | 'curto-foto' | 'premium';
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
}) {
  const hookByTone = {
    direto: `Veículo anunciado: ${payload.titulo}`,
    oferta: `Anúncio em destaque: ${payload.titulo}`,
    'curto-foto': `${payload.titulo} anunciado no portal`,
    premium: `Seleção do portal: ${payload.titulo}`,
  };
  const hook = hookByTone[payload.tone] || hookByTone.direto;
  const priceLine = payload.preco ? `Valor: ${payload.preco}` : 'Valor sob consulta';
  const details = [
    payload.ano ? `Ano ${payload.ano}` : '',
    payload.quilometragem || '',
    payload.cidadeEstado || '',
    payload.specs || '',
  ]
    .filter(Boolean)
    .join(' · ');

  const brandTag = sanitizeTag(payload.marca || payload.titulo.split(' ')[0]) || 'caminhao';
  const hashtags = [
    '#caminhoesavenda',
    `#${brandTag}`,
    '#caminhoes',
    '#transporte',
    '#estrada',
    '#vendadecaminhoes',
  ];

  const photoQuickCaption = `${payload.titulo}${payload.preco ? ` — ${payload.preco}` : ''}${
    payload.contactPhone ? ` · WhatsApp ${payload.contactPhone}` : ''
  }`;

  const lines = [
    payload.channel === 'whatsapp' ? `🚛 *${hook}*` : hook,
    payload.customHighlight ? `✅ ${payload.customHighlight}` : '',
    details ? `📋 ${details}` : '',
    payload.channel === 'whatsapp' ? `💰 *${priceLine}*` : `💰 ${priceLine}`,
    payload.contactPhone ? `📲 WhatsApp: ${payload.contactPhone}` : '',
    payload.listingUrl ? `🔗 ${payload.listingUrl}` : '',
    payload.channel !== 'whatsapp' ? '' : null,
    payload.channel !== 'whatsapp' ? hashtags.join(' ') : null,
  ].filter((l): l is string => l !== null && l !== undefined);

  return {
    hook,
    photoQuickCaption,
    caption: lines.filter((line, i, arr) => line !== '' || (i > 0 && arr[i - 1] !== '')).join('\n').trim(),
    hashtags,
    model: 'motor-local',
    usedPhotoVision: false,
  };
}

export function buildLocalPromoKitCaptions(payload: {
  tone: 'direto' | 'oferta' | 'premium';
  title: string;
  priceText?: string;
  subtitle?: string;
  badge?: string;
  whatsapp?: string;
  highlight?: string;
  listingUrl?: string;
}) {
  const badge = payload.badge || (payload.tone === 'oferta' ? 'ANÚNCIO EM DESTAQUE' : 'ANÚNCIO NO PORTAL');
  const price = payload.priceText || 'Consulte o anunciante';
  const rawPhone = (payload.whatsapp || '').trim();
  const hasPhone = rawPhone.replace(/\D/g, '').length >= 8;
  const phone = hasPhone ? rawPhone : '';
  const firstWord = sanitizeTag(payload.title.split(' ')[0]) || 'caminhao';
  const tags = ['#caminhoesavenda', `#${firstWord}`, '#caminhoes', '#estrada', '#transporte'];

  const fbBody = [
    `${badge} — ${payload.title}`,
    payload.subtitle || '',
    payload.highlight ? `Destaque: ${payload.highlight}` : '',
    `Valor anunciado: ${price}`,
    phone
      ? `Chame no WhatsApp ${phone} para fotos, vídeo e negociação direta com o anunciante.`
      : 'Envie uma mensagem direta para fotos, vídeo e negociação com o anunciante.',
    payload.listingUrl ? `Ficha completa: ${payload.listingUrl}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const igBody = [
    `${payload.title} · ${price}`,
    payload.subtitle || 'Consulte disponibilidade e detalhes diretamente com o anunciante.',
    payload.highlight || 'Negociação direta entre comprador e vendedor.',
    phone ? `Chame no Direct ou WhatsApp ${phone}.` : 'Envie uma mensagem no Direct para agendar sua visita.',
  ]
    .filter(Boolean)
    .join('\n');

  const waBody = [
    `🚛 *${payload.title}*`,
    `_${badge}_`,
    payload.subtitle ? `📋 ${payload.subtitle}` : '',
    `💰 *${price}*`,
    payload.highlight ? `✅ ${payload.highlight}` : '',
    phone ? `📲 WhatsApp: ${phone}` : '📲 Contato direto no anúncio',
    payload.listingUrl ? `🔗 ${payload.listingUrl}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  return {
    facebook: {
      channel: 'facebook' as const,
      headline: `${badge}: ${payload.title}`,
      body: fbBody,
      hashtags: tags,
      readyToPaste: `${fbBody}\n\n${tags.join(' ')}`,
    },
    instagram: {
      channel: 'instagram' as const,
      headline: payload.title,
      body: igBody,
      hashtags: [...tags, '#reelsbrasil'],
      readyToPaste: `${igBody}\n\n${[...tags, '#reelsbrasil'].join(' ')}`,
    },
    whatsapp: {
      channel: 'whatsapp' as const,
      headline: payload.title,
      body: waBody,
      hashtags: [],
      readyToPaste: waBody,
    },
    model: 'motor-local',
    usedPhotoVision: false,
  };
}

export function buildLocalTruckDescription(promptText: string): string {
  const clean = (promptText || '').trim();
  const baseLine = clean
    ? `Veículo anunciado: ${clean.slice(0, 180)}.`
    : 'Veículo pesado anunciado para consulta.';

  return [
    baseLine,
    '',
    'Informações fornecidas pelo anunciante:',
    '• Motor, câmbio e estrutura disponíveis para vistoria presencial',
    '• Estado geral conforme fotos enviadas no anúncio',
    '• Documentação e histórico disponíveis para conferência com o anunciante',
    '• Disponibilidade, condições de pagamento e eventual troca sujeitas à confirmação com o anunciante',
    '',
    'Entre em contato diretamente com o anunciante para agendar visita ou tirar dúvidas sobre o veículo.',
  ].join('\n');
}

const KNOWN_TRUCK_BRANDS = [
  'Mercedes-Benz',
  'Mercedes',
  'Volkswagen',
  'Volvo',
  'Scania',
  'Iveco',
  'DAF',
  'Ford',
  'MAN',
  'Hyundai',
  'Agrale',
  'Sinotruk',
  'Foton',
  'JAC',
  'Randon',
  'Facchini',
  'Guerra',
  'Librelato',
  'Noma',
];

const BRAZIL_UF_SET = new Set([
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG',
  'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO',
]);

/**
 * Deterministic Brazilian truck listing extractor that parses WhatsApp/OLX text
 * directly in the browser without requiring any AI account or API key.
 */
export function extractLocalListingFields(description: string): Record<string, unknown> {
  const text = (description || '').trim();
  const fields: Record<string, unknown> = {};
  if (!text) return fields;

  // Brand
  const matchedBrand = KNOWN_TRUCK_BRANDS.find((b) =>
    new RegExp(`\\b${b.replace('-', '[-\\s]?')}\\b`, 'i').test(text)
  );
  if (matchedBrand) {
    fields.marca = matchedBrand === 'Mercedes' ? 'Mercedes-Benz' : matchedBrand;
  }

  // Year (e.g., 2021/2022 or 2012)
  const yearPair = text.match(/\b(19[89]\d|20[0-2]\d)\s*[/\-]\s*(19[89]\d|20[0-2]\d)\b/);
  if (yearPair) {
    fields.ano_fabricacao = Number(yearPair[1]);
    fields.ano_modelo = Number(yearPair[2]);
  } else {
    const singleYear = text.match(/\b(19[89]\d|20[0-2]\d)\b/);
    if (singleYear) {
      fields.ano_fabricacao = Number(singleYear[1]);
      fields.ano_modelo = Number(singleYear[1]);
    }
  }

  // Price (e.g., R$ 270.000,00 or 270 mil)
  const brlMatch = text.match(/R\$\s*([\d.]+)(?:,\d{2})?/i);
  if (brlMatch) {
    const num = Number(brlMatch[1].replace(/\./g, ''));
    if (num >= 10000) fields.preco = num;
  } else {
    const milMatch = text.match(/\b(\d{2,4})\s*mil\b/i);
    if (milMatch) {
      fields.preco = Number(milMatch[1]) * 1000;
    }
  }

  // KM
  const kmMatch = text.match(/\b([\d.]+)\s*(?:mil\s*)?km\b/i);
  if (kmMatch) {
    const rawNum = Number(kmMatch[1].replace(/\./g, ''));
    if (Number.isFinite(rawNum) && rawNum > 0) {
      fields.quilometragem = /mil\s*km/i.test(kmMatch[0]) && rawNum < 2000 ? rawNum * 1000 : rawNum;
    }
  }

  // Traction
  const tracaoMatch = text.match(/\b(4x2|6x2|6x4|8x2|8x4|4x4)\b/i);
  if (tracaoMatch) {
    fields.tracao = tracaoMatch[1].toLowerCase();
  }

  // Body type
  const bodyPatterns: Array<[RegExp, string]> = [
    [/cavalo\s*mec[âa]nico/i, 'Cavalo Mecânico'],
    [/ca[çc]amba|basculante/i, 'Caçamba Basculante'],
    [/ba[uú]\s*frigor[íi]fico|frigor[íi]fico/i, 'Baú Frigorífico'],
    [/ba[uú]/i, 'Baú'],
    [/sider/i, 'Sider'],
    [/graneleir[oa]/i, 'Graneleiro'],
    [/tanque/i, 'Tanque'],
    [/munck|guindaste/i, 'Munck'],
    [/prancha/i, 'Prancha'],
    [/boiadeiro/i, 'Boiadeiro'],
    [/carroceria\s*aberta|grade\s*baixa/i, 'Grade Baixa'],
  ];
  for (const [rx, label] of bodyPatterns) {
    if (rx.test(text)) {
      fields.carroceria = label;
      break;
    }
  }

  // City / UF
  const cityUfMatch = text.match(/([A-ZÀ-Ú][a-zà-ú]+(?:\s+[A-ZÀ-Úa-zà-ú]+){0,2})\s*[/\-–]\s*([A-Z]{2})\b/);
  if (cityUfMatch && BRAZIL_UF_SET.has(cityUfMatch[2].toUpperCase())) {
    fields.cidade = cityUfMatch[1].trim();
    fields.estado = cityUfMatch[2].toUpperCase();
  }

  // WhatsApp / Phone
  const phoneMatch = text.match(/(?:\+?55\s*)?(?:\(?\d{2}\)?\s*)?(?:9?\d{4}[-.\s]?\d{4})/);
  if (phoneMatch) {
    const digits = phoneMatch[0].replace(/\D/g, '');
    if (digits.length >= 10) fields.whatsapp = digits;
  }

  // Title & Model fallback from first clean line
  const firstLine = text.split(/\r?\n/).map((l) => l.trim()).find(Boolean) || '';
  if (firstLine) {
    fields.titulo = firstLine.slice(0, 80);
    if (fields.marca && typeof fields.marca === 'string') {
      const rest = firstLine
        .replace(new RegExp(fields.marca.replace('-', '[-\\s]?'), 'i'), '')
        .replace(/R\$.*$/i, '')
        .trim();
      if (rest) fields.modelo = rest.split(/[,–-]/)[0].trim().slice(0, 40);
    }
  }

  fields.descricao = text;
  return fields;
}

export function buildLocalPaidAdsCampaign(
  payload: PaidAdsCampaignRequestPayload
): PaidAdsAiCampaignResult {
  const leadTruck = payload.vehicles[0];
  const title = leadTruck?.titulo || 'Veículos Pesados Anunciados na Plataforma';
  const price =
    leadTruck && leadTruck.preco > 0
      ? `R$ ${Math.round(leadTruck.preco).toLocaleString('pt-BR')}`
      : 'Consulte o anunciante';
  const region =
    payload.targetStates.length > 0 ? payload.targetStates.join(', ') : 'Todo o Brasil';
  const rawPhone = (payload.whatsapp || '').trim();
  const hasPhone = rawPhone.replace(/\D/g, '').length >= 8;
  const phone = hasPhone ? rawPhone : '';
  const waContactAction = phone
    ? `📲 Toque em "Enviar mensagem" e fale pelo WhatsApp ${phone} para confirmar disponibilidade e negociar diretamente com o anunciante.`
    : '📲 Toque em "Enviar mensagem" para falar diretamente com o anunciante e consultar detalhes.';

  return {
    strategySummary: {
      recommendedObjective:
        payload.objective === 'leads_whatsapp'
          ? 'Mensagens diretas no WhatsApp (Click-to-WhatsApp) com filtro de compradores de pesados'
          : 'Tráfego qualificado + Remarketing de catálogo para motoristas e frotistas',
      targetAudienceSummary: `Motoristas autônomos, transportadoras e revendedores em ${region} interessados em ${leadTruck?.marca || 'caminhões anunciados'}.`,
      abTestHookTip:
        'Teste criativo A com foco no preço informado pelo anunciante vs. criativo B destacando fotos reais do veículo anunciado.',
      conversionSetupTip:
        'Configure evento de clique no botão de contato + UTM da campanha para medir custo por conversa.',
    },
    metaAds: {
      primaryText: `🚛 ${title} — ${price}\n\nVeículo anunciado em ${leadTruck?.cidadeEstado || region}. Informações fornecidas pelo anunciante.\n\n${waContactAction}`,
      primaryTextAlt: `Procurando ${leadTruck?.marca || 'caminhão'} com negociação direta? Confira o anúncio ${title} (${price}) e confirme disponibilidade com o anunciante.`,
      headline: `${title} · ${price}`,
      linkDescription: `Anunciado em ${leadTruck?.cidadeEstado || region} · Negociação direta`,
      ctaButton: phone ? 'Enviar mensagem no WhatsApp' : 'Falar com Anunciante',
      interests: [
        'Transporte rodoviário de cargas',
        'Caminhoneiros do Brasil',
        leadTruck?.marca || 'Caminhões pesados',
        'Logística e frota',
        'Agronegócio e frete',
      ],
      placements: ['Instagram Reels', 'Instagram Stories', 'Feed Facebook', 'Facebook Marketplace'],
    },
    youtubeAds: {
      hook0to5s: `Atenção motorista e frotista: ${title} anunciado por ${price}!`,
      body5to20s: `Confira os detalhes informados pelo anunciante: ${leadTruck?.ano || 'veículo anunciado'}${leadTruck?.tracao ? `, tração ${leadTruck.tracao}` : ''} em ${leadTruck?.cidadeEstado || region}.`,
      cta20to30s: phone
        ? `Clique no link na tela ou chame no WhatsApp ${phone} para confirmar disponibilidade diretamente com o anunciante.`
        : 'Clique no link na tela e fale diretamente com o anunciante.',
      videoTitle: `${title} — ${price} | Veículo Anunciado no Portal`,
      shortsTitle: `Anúncio ${title} (${price}) #caminhoes`,
      companionBannerText: `${title} · ${price}${phone ? ` · WhatsApp ${phone}` : ''}`,
      targetingChannelsAndKeywords: [
        `comprar ${leadTruck?.marca || 'caminhão'} usado`,
        `${title} preço`,
        'caminhões à venda brasil',
        'tabela fipe caminhões',
      ],
    },
    googleAds: {
      headlines: [
        `${title.slice(0, 28)}`,
        `Anúncio ${price}`,
        'Veículo Anunciado',
        'Negociação Direta',
        phone ? 'Fale no WhatsApp' : 'Consulte Detalhes',
      ],
      descriptions: [
        `${title} anunciado em ${leadTruck?.cidadeEstado || region}. Veja fotos e fale diretamente com o anunciante.`,
        'Anúncios publicados por terceiros e parceiros. Consulte disponibilidade e negocie diretamente.',
      ],
      keywordsExact: [
        `[${(leadTruck?.marca || 'caminhao').toLowerCase()} ${(leadTruck?.modelo || 'usado').toLowerCase()}]`,
        '[caminhoes a venda]',
        '[comprar caminhao seminovo]',
      ],
      negativeKeywords: ['brinquedo', 'miniatura', 'aluguel', 'peças usadas', 'sucata', 'leilão'],
      sitelinks: ['Ver Anúncios no Portal', 'Falar com Anunciante', 'Abaixo da FIPE', 'Anunciar Grátis'],
    },
    tiktokAds: {
      sparkHook: `Confira os detalhes deste ${title} anunciado no portal!`,
      caption: `${title} — ${price}${phone ? ` · Consulte o anunciante no WhatsApp ${phone}.` : ' · Consulte diretamente o anunciante.'}`,
      hashtags: ['#caminhoes', '#caminhoesavenda', '#estrada', '#motorista', '#frota'],
    },
    model: 'motor-local',
    usedPhotoVision: false,
  };
}

export function buildLocalAssistantReply(question: string): string {
  const q = (question || '').toLowerCase();
  if (/reels|v[íi]deo|status|instagram|foto/.test(q)) {
    return [
      'Dica prática para Reels e Status de alta conversão:',
      '1. Use de 3 a 5 fotos reais bem iluminadas (frente 3/4, lateral, cabine e painel/tanque) e arraste para colocar a melhor foto em 1º lugar.',
      '2. Ative a animação "Dinâmico" ou "Oferta Turbo" com reflexos metálicos e duração de 9s a 12s (2 a 3 segundos por foto).',
      '3. Sempre mantenha o preço em destaque e o botão/WhatsApp visível para o comprador responder direto no Status.',
    ].join('\n');
  }
  if (/fipe|pre[çc]o|valor|venda|negoci/.test(q)) {
    return [
      'Estratégia comercial recomendada:',
      '• Anúncios com preço aberto e comparativo claro frente à Tabela FIPE recebem até 3x mais cliques no WhatsApp.',
      '• Destaque informações reais e comprováveis sobre manutenção, pneus, documentação e condições de negociação logo nas primeiras linhas.',
    ].join('\n');
  }
  return [
    'Assistente comercial em modo local ativo (funciona 100% sem conta de IA):',
    '• Para criar artes e Reels animados prontos para WhatsApp/Instagram, acesse Painel > Estúdio de Artes.',
    '• Para distribuição multicanal e legendas prontas, utilize a Central de Divulgação.',
    '• Informe o modelo, ano e preço do veículo se quiser uma sugestão específica de abordagem comercial.',
  ].join('\n');
}
