import type { TruckItem } from '../types';

export type PaidAdsScope = 'veiculos' | 'portal';
export type PaidAdsObjective =
  | 'leads_whatsapp'
  | 'trafego_catalogo'
  | 'video_views_youtube'
  | 'remarketing_fipe';
export type PaidAdsAngle =
  | 'abaixo_fipe'
  | 'frota_revenda'
  | 'urgencia_feirao'
  | 'institucional_portal';
export type PaidAdsPlatformKey = 'meta' | 'youtube' | 'google' | 'tiktok';

export interface PaidAdsVehicleSummary {
  id: string;
  titulo: string;
  marca: string;
  modelo: string;
  ano: string;
  preco: number;
  precoFipe?: number;
  quilometragem: number;
  cidadeEstado: string;
  tracao?: string;
  cambio?: string;
  abaixoFipe?: boolean;
  verificado?: boolean;
  imageUrl?: string;
}

export interface PaidAdsCampaignRequestPayload {
  scope: PaidAdsScope;
  objective: PaidAdsObjective;
  angle: PaidAdsAngle;
  dailyBudgetBrl: number;
  targetStates: string[];
  campaignSlug: string;
  portalUrl: string;
  whatsapp?: string;
  vehicles: PaidAdsVehicleSummary[];
  primaryImageDataUrl?: string;
}

export interface PaidAdsChannelAllocation {
  platform: PaidAdsPlatformKey;
  label: string;
  sharePercent: number;
  dailyBudgetBrl: number;
  formatFocus: string;
  recommendedBidding: string;
}

export interface PaidAdsTargetingPlan {
  dailyBudgetBrl: number;
  monthlyEstimateBrl: number;
  regionLabel: string;
  allocations: PaidAdsChannelAllocation[];
  metaInterests: string[];
  youtubePlacements: string[];
  googleNegativeKeywords: string[];
  trackingChecklist: string[];
}

export interface PaidAdsAiStrategySummary {
  recommendedObjective: string;
  targetAudienceSummary: string;
  abTestHookTip: string;
  conversionSetupTip: string;
}

export interface PaidAdsAiMetaOutput {
  primaryText: string;
  primaryTextAlt: string;
  headline: string;
  linkDescription: string;
  ctaButton: string;
  interests: string[];
  placements: string[];
}

export interface PaidAdsAiYoutubeOutput {
  hook0to5s: string;
  body5to20s: string;
  cta20to30s: string;
  videoTitle: string;
  shortsTitle: string;
  companionBannerText: string;
  targetingChannelsAndKeywords: string[];
}

export interface PaidAdsAiGoogleOutput {
  headlines: string[];
  descriptions: string[];
  keywordsExact: string[];
  negativeKeywords: string[];
  sitelinks: string[];
}

export interface PaidAdsAiTiktokOutput {
  sparkHook: string;
  caption: string;
  hashtags: string[];
}

export interface PaidAdsAiCampaignResult {
  strategySummary: PaidAdsAiStrategySummary;
  metaAds: PaidAdsAiMetaOutput;
  youtubeAds: PaidAdsAiYoutubeOutput;
  googleAds: PaidAdsAiGoogleOutput;
  tiktokAds: PaidAdsAiTiktokOutput;
  model?: string;
  usedPhotoVision?: boolean;
  error?: string;
}

const ALLOWED_SCOPES: readonly PaidAdsScope[] = ['veiculos', 'portal'];
const ALLOWED_OBJECTIVES: readonly PaidAdsObjective[] = [
  'leads_whatsapp',
  'trafego_catalogo',
  'video_views_youtube',
  'remarketing_fipe',
];
const ALLOWED_ANGLES: readonly PaidAdsAngle[] = [
  'abaixo_fipe',
  'frota_revenda',
  'urgencia_feirao',
  'institucional_portal',
];

function sanitizeText(value: unknown, maxLen: number): string {
  return String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

function clampSingleLine(value: unknown, maxLen: number): string {
  const clean = sanitizeText(value, maxLen + 20);
  if (clean.length <= maxLen) return clean;
  const sliced = clean.slice(0, maxLen);
  const lastSpace = sliced.lastIndexOf(' ');
  return (lastSpace > Math.floor(maxLen * 0.6) ? sliced.slice(0, lastSpace) : sliced).trimEnd();
}

function slugifyCampaign(raw: string): string {
  const slug = String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  return slug || 'feirao_caminhoes';
}

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '').replace(/\r?\n/g, ' ').trim();
  if (str.includes('"') || str.includes(',') || str.includes(';')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function resolveAbsoluteUrl(rawUrl: string | undefined, origin: string): string {
  const root = String(origin || 'https://caminhoesavenda.com').trim().replace(/\/+$/, '');
  const raw = String(rawUrl || '/assets/aistudio/Marketplace-de-Caminhoes-em-Destaque_b4007576.jpg').trim();
  if (/^https?:\/\//i.test(raw)) return raw;
  return `${root}${raw.startsWith('/') ? '' : '/'}${raw}`;
}

export function summarizeTruckForPaidAds(truck: TruckItem): PaidAdsVehicleSummary {
  const primaryImg =
    truck.imagens?.find((i) => i.principal)?.image_url || truck.imagens?.[0]?.image_url;
  return {
    id: truck.id,
    titulo: truck.titulo,
    marca: truck.marca,
    modelo: truck.modelo,
    ano: `${truck.ano_fabricacao}/${truck.ano_modelo}`,
    preco: truck.preco,
    precoFipe: truck.preco_fipe,
    quilometragem: truck.quilometragem,
    cidadeEstado: `${truck.cidade}/${truck.estado}`,
    tracao: truck.tracao,
    cambio: truck.cambio,
    abaixoFipe: truck.abaixo_fipe,
    verificado: truck.verificado,
    imageUrl: primaryImg,
  };
}

export function validatePaidAdsCampaignRequest(
  rawBody: unknown
): { ok: true; data: PaidAdsCampaignRequestPayload } | { ok: false; error: string } {
  if (!rawBody || typeof rawBody !== 'object') {
    return { ok: false, error: 'Dados da campanha de tráfego pago inválidos.' };
  }
  const body = rawBody as Record<string, unknown>;
  const scope = body.scope as PaidAdsScope;
  const objective = body.objective as PaidAdsObjective;
  const angle = body.angle as PaidAdsAngle;

  if (!ALLOWED_SCOPES.includes(scope)) {
    return { ok: false, error: 'Escopo de campanha inválido (use veículos ou portal).' };
  }
  if (!ALLOWED_OBJECTIVES.includes(objective)) {
    return { ok: false, error: 'Objetivo de mídia paga inválido.' };
  }
  if (!ALLOWED_ANGLES.includes(angle)) {
    return { ok: false, error: 'Ângulo criativo de campanha inválido.' };
  }

  const dailyBudgetRaw = Number(body.dailyBudgetBrl);
  if (!Number.isFinite(dailyBudgetRaw) || dailyBudgetRaw < 10 || dailyBudgetRaw > 100000) {
    return {
      ok: false,
      error: 'Informe um orçamento diário válido entre R$ 10 e R$ 100.000.',
    };
  }

  const targetStates = Array.isArray(body.targetStates)
    ? body.targetStates
        .map((uf) => sanitizeText(uf, 4).toUpperCase())
        .filter((uf) => /^[A-Z]{2}$/.test(uf))
        .slice(0, 27)
    : [];

  const vehiclesRaw = Array.isArray(body.vehicles) ? body.vehicles.slice(0, 10) : [];
  const vehicles: PaidAdsVehicleSummary[] = vehiclesRaw
    .filter((v): v is Record<string, unknown> => Boolean(v && typeof v === 'object'))
    .map((v) => ({
      id: sanitizeText(v.id, 64),
      titulo: sanitizeText(v.titulo, 120),
      marca: sanitizeText(v.marca, 60),
      modelo: sanitizeText(v.modelo, 60),
      ano: sanitizeText(v.ano, 20),
      preco: Math.max(0, Math.round(Number(v.preco) || 0)),
      precoFipe: Number(v.precoFipe) > 0 ? Math.round(Number(v.precoFipe)) : undefined,
      quilometragem: Math.max(0, Math.round(Number(v.quilometragem) || 0)),
      cidadeEstado: sanitizeText(v.cidadeEstado, 80),
      tracao: sanitizeText(v.tracao, 30) || undefined,
      cambio: sanitizeText(v.cambio, 40) || undefined,
      abaixoFipe: Boolean(v.abaixoFipe),
      verificado: Boolean(v.verificado),
      imageUrl: sanitizeText(v.imageUrl, 300) || undefined,
    }))
    .filter((v) => Boolean(v.titulo));

  if (scope === 'veiculos' && vehicles.length === 0) {
    return {
      ok: false,
      error: 'Selecione ao menos 1 veículo ou altere o modo para divulgar o Portal Completo.',
    };
  }

  const rawDataUrl = typeof body.primaryImageDataUrl === 'string' ? body.primaryImageDataUrl.trim() : '';
  const primaryImageDataUrl = /^data:image\/(?:jpeg|jpg|png|webp);base64,/i.test(rawDataUrl)
    ? rawDataUrl
    : undefined;

  return {
    ok: true,
    data: {
      scope,
      objective,
      angle,
      dailyBudgetBrl: Math.round(dailyBudgetRaw),
      targetStates,
      campaignSlug: slugifyCampaign(sanitizeText(body.campaignSlug, 60) || 'caminhoes_a_venda'),
      portalUrl: sanitizeText(body.portalUrl, 240) || 'https://caminhoesavenda.com',
      whatsapp: sanitizeText(body.whatsapp, 30) || undefined,
      vehicles,
      primaryImageDataUrl,
    },
  };
}

export function buildAdTrackingUrl(
  originUrl: string,
  options: {
    platform: PaidAdsPlatformKey;
    campaignSlug: string;
    scope: PaidAdsScope;
    truckId?: string;
    uf?: string;
  }
): string {
  const root = String(originUrl || 'https://caminhoesavenda.com').trim().replace(/\/+$/, '');
  const basePath =
    options.scope === 'veiculos' && options.truckId
      ? `${root}/caminhoes/${encodeURIComponent(options.truckId)}`
      : options.scope === 'veiculos'
        ? `${root}/caminhoes`
        : `${root}/`;

  const url = new URL(basePath);
  if (options.uf && /^[A-Z]{2}$/i.test(options.uf) && options.scope === 'veiculos' && !options.truckId) {
    url.searchParams.set('uf', options.uf.toUpperCase());
  }

  const sourceMap: Record<PaidAdsPlatformKey, string> = {
    meta: 'facebook_instagram',
    youtube: 'youtube_ads',
    google: 'google_ads',
    tiktok: 'tiktok_ads',
  };
  const contentMap: Record<PaidAdsPlatformKey, string> = {
    meta: 'feed_reels_carrossel',
    youtube: 'instream_shorts_video',
    google: 'pesquisa_exata_pmax',
    tiktok: 'video_vertical_spark',
  };

  url.searchParams.set('utm_source', sourceMap[options.platform]);
  url.searchParams.set('utm_medium', 'cpc');
  url.searchParams.set('utm_campaign', slugifyCampaign(options.campaignSlug));
  url.searchParams.set('utm_content', contentMap[options.platform]);
  return url.toString();
}

export function buildMetaProductFeedCsv(trucks: readonly TruckItem[], originUrl: string): string {
  const header = [
    'id',
    'title',
    'description',
    'availability',
    'condition',
    'price',
    'link',
    'image_link',
    'brand',
    'custom_label_0',
    'custom_label_1',
  ];

  const rows = trucks
    .filter((t) => t.status_publicacao !== 'reprovado')
    .map((t) => {
      const availability = t.vendido
        ? 'out of stock'
        : t.reservado
          ? 'available for order'
          : 'in stock';
      const condition = t.quilometragem <= 1000 ? 'new' : 'used';
      const price = `${Math.max(0, t.preco || 0).toFixed(2)} BRL`;
      const link = buildAdTrackingUrl(originUrl, {
        platform: 'meta',
        campaignSlug: 'catalogo_dinamico_meta',
        scope: 'veiculos',
        truckId: t.id,
      });
      const rawImg =
        t.imagens?.find((i) => i.principal)?.image_url || t.imagens?.[0]?.image_url;
      const imageLink = resolveAbsoluteUrl(rawImg, originUrl);
      const desc =
        `${t.titulo} ${t.ano_fabricacao}/${t.ano_modelo} em ${t.cidade}/${t.estado}. ` +
        `${t.quilometragem.toLocaleString('pt-BR')} km` +
        `${t.tracao ? ` · Tração ${t.tracao}` : ''}${t.abaixo_fipe ? ' · Abaixo da FIPE' : ''}.`;

      return [
        t.id,
        t.titulo,
        desc,
        availability,
        condition,
        price,
        link,
        imageLink,
        t.marca || 'Pesados',
        `${t.cidade}/${t.estado}`,
        t.abaixo_fipe ? 'Abaixo da FIPE' : t.destaque ? 'Destaque Portal' : 'Estoque Padrão',
      ]
        .map(escapeCsvCell)
        .join(',');
    });

  return [header.join(','), ...rows].join('\n');
}

export function buildGoogleVehicleFeedCsv(trucks: readonly TruckItem[], originUrl: string): string {
  const header = [
    'ID',
    'Item title',
    'Final URL',
    'Image URL',
    'Item subtitle',
    'Item description',
    'Price',
    'Item category',
  ];

  const rows = trucks
    .filter((t) => !t.vendido)
    .map((t) => {
      const link = buildAdTrackingUrl(originUrl, {
        platform: 'google',
        campaignSlug: 'catalogo_google_ads',
        scope: 'veiculos',
        truckId: t.id,
      });
      const rawImg =
        t.imagens?.find((i) => i.principal)?.image_url || t.imagens?.[0]?.image_url;
      const imageUrl = resolveAbsoluteUrl(rawImg, originUrl);
      const subtitle = `${t.ano_fabricacao}/${t.ano_modelo} · ${t.cidade}/${t.estado}`;
      const desc = `${t.quilometragem.toLocaleString('pt-BR')} km · ${t.cambio || 'Diesel'} · Contato direto.`;
      const price = `${Math.max(0, t.preco || 0).toFixed(2)} BRL`;

      return [t.id, t.titulo, link, imageUrl, subtitle, desc, price, t.perfil || 'caminhoes']
        .map(escapeCsvCell)
        .join(',');
    });

  return [header.join(','), ...rows].join('\n');
}

export function buildRecommendedTargetingPlan(input: {
  objective: PaidAdsObjective;
  dailyBudgetBrl: number;
  states: string[];
  vehicleCount: number;
}): PaidAdsTargetingPlan {
  const budget = Math.max(10, Math.round(input.dailyBudgetBrl));
  const regionLabel =
    input.states.length === 0
      ? 'Brasil inteiro (Foco eixos rodoviários SP, PR, MG, RS, SC, MT, GO)'
      : `Estados selecionados: ${input.states.join(', ')}`;

  const weights: Record<PaidAdsObjective, Record<PaidAdsPlatformKey, number>> = {
    leads_whatsapp: { meta: 50, youtube: 20, google: 25, tiktok: 5 },
    trafego_catalogo: { meta: 40, youtube: 25, google: 25, tiktok: 10 },
    video_views_youtube: { meta: 25, youtube: 50, google: 10, tiktok: 15 },
    remarketing_fipe: { meta: 45, youtube: 30, google: 20, tiktok: 5 },
  };

  const w = weights[input.objective];
  const allocations: PaidAdsChannelAllocation[] = [
    {
      platform: 'meta',
      label: 'Meta Ads (Facebook + Instagram)',
      sharePercent: w.meta,
      dailyBudgetBrl: Math.round((budget * w.meta) / 100),
      formatFocus: 'Reels 9:16 + Carrossel de Fotos + Anúncio Click-to-WhatsApp',
      recommendedBidding:
        input.objective === 'leads_whatsapp'
          ? 'Conversas no WhatsApp / Mensagens'
          : 'Conversões / Cliques no Link com Pixel',
    },
    {
      platform: 'youtube',
      label: 'YouTube Ads (In-Stream & Shorts)',
      sharePercent: w.youtube,
      dailyBudgetBrl: Math.round((budget * w.youtube) / 100),
      formatFocus: 'In-Stream Pulável (15-30s) antes de vídeos de estrada + YouTube Shorts',
      recommendedBidding:
        input.objective === 'video_views_youtube' ? 'CPV Alvo (Visualização)' : 'Conversões / Maximizar Cliques',
    },
    {
      platform: 'google',
      label: 'Google Ads (Pesquisa + Performance Max)',
      sharePercent: w.google,
      dailyBudgetBrl: Math.round((budget * w.google) / 100),
      formatFocus: 'Anúncios Responsivos de Pesquisa com intenção direta de compra + PMax',
      recommendedBidding: 'Maximizar Conversões (Cliques WhatsApp / Formulário)',
    },
    {
      platform: 'tiktok',
      label: 'TikTok Ads (Feed Vertical 9:16)',
      sharePercent: w.tiktok,
      dailyBudgetBrl: Math.max(0, budget - Math.round((budget * (w.meta + w.youtube + w.google)) / 100)),
      formatFocus: 'Vídeos curtos (8-15s) do Estúdio Vídeo IA mostrando cabine, motor e preço',
      recommendedBidding: 'Tráfego / Cliques com CTA direto',
    },
  ];

  return {
    dailyBudgetBrl: budget,
    monthlyEstimateBrl: budget * 30,
    regionLabel,
    allocations,
    metaInterests: [
      'Transporte rodoviário de cargas',
      'Caminhões pesados (Scania, Volvo, Mercedes-Benz, DAF)',
      'Logística, Agronegócio e Fretes',
      'Compradores engajados · Comércio B2B & Frotas',
      input.vehicleCount > 1 ? 'Público Semelhante (Lookalike 1% de Cliques WhatsApp)' : 'Visitantes do site (Remarketing 30 dias)',
    ],
    youtubePlacements: [
      'Canais de caminhoneiros, vida na rodovia e reviews de caminhões',
      'Tópicos: Veículos Comerciais, Transporte de Carga, Agronegócio',
      'Palavras-chave de intenção: comprar cavalo mecânico, avaliação scania, tabela fipe caminhão',
    ],
    googleNegativeKeywords: [
      '-brinquedo',
      '-miniatura',
      '-controle remoto',
      '-euro truck simulator',
      '-jogo',
      '-emprego motorista',
      '-vaga',
      '-aluguel',
      '-foto gratis',
    ],
    trackingChecklist: [
      'Instale o Meta Pixel (evento Lead / Contact no botão WhatsApp) no domínio publicado.',
      'Configure a Tag Google Ads (GA4 + evento generate_lead) para otimizar buscas por modelo.',
      'Use os links UTM desta tela para saber exatamente quantos leads vieram de Facebook vs YouTube.',
      'Exporte o Feed CSV dinâmico no Commerce Manager para rodar remarketing automático de estoque.',
    ],
  };
}

export function normalizePaidAdsAiResponse(parsed: Record<string, unknown>): PaidAdsAiCampaignResult {
  const strat = (parsed.strategySummary || {}) as Record<string, unknown>;
  const meta = (parsed.metaAds || {}) as Record<string, unknown>;
  const yt = (parsed.youtubeAds || {}) as Record<string, unknown>;
  const gg = (parsed.googleAds || {}) as Record<string, unknown>;
  const tt = (parsed.tiktokAds || {}) as Record<string, unknown>;

  const strList = (val: unknown, maxItems: number, maxLen = 90): string[] =>
    Array.isArray(val)
      ? val
          .map((item) => clampSingleLine(item, maxLen))
          .filter(Boolean)
          .slice(0, maxItems)
      : [];

  return {
    strategySummary: {
      recommendedObjective: sanitizeText(strat.recommendedObjective, 220),
      targetAudienceSummary: sanitizeText(strat.targetAudienceSummary, 280),
      abTestHookTip: sanitizeText(strat.abTestHookTip, 260),
      conversionSetupTip: sanitizeText(strat.conversionSetupTip, 260),
    },
    metaAds: {
      primaryText: String(meta.primaryText || '').trim().slice(0, 1200),
      primaryTextAlt: String(meta.primaryTextAlt || '').trim().slice(0, 1200),
      headline: clampSingleLine(meta.headline, 40),
      linkDescription: clampSingleLine(meta.linkDescription, 30),
      ctaButton: clampSingleLine(meta.ctaButton || 'Enviar mensagem no WhatsApp', 40),
      interests: strList(meta.interests, 8, 60),
      placements: strList(meta.placements, 6, 50),
    },
    youtubeAds: {
      hook0to5s: String(yt.hook0to5s || '').trim().slice(0, 420),
      body5to20s: String(yt.body5to20s || '').trim().slice(0, 700),
      cta20to30s: String(yt.cta20to30s || '').trim().slice(0, 400),
      videoTitle: clampSingleLine(yt.videoTitle, 70),
      shortsTitle: clampSingleLine(yt.shortsTitle, 60),
      companionBannerText: clampSingleLine(yt.companionBannerText, 45),
      targetingChannelsAndKeywords: strList(yt.targetingChannelsAndKeywords, 8, 60),
    },
    googleAds: {
      headlines: strList(gg.headlines, 6, 30),
      descriptions: strList(gg.descriptions, 4, 90),
      keywordsExact: strList(gg.keywordsExact, 10, 50),
      negativeKeywords: strList(gg.negativeKeywords, 10, 40),
      sitelinks: strList(gg.sitelinks, 4, 35),
    },
    tiktokAds: {
      sparkHook: String(tt.sparkHook || '').trim().slice(0, 260),
      caption: String(tt.caption || '').trim().slice(0, 500),
      hashtags: strList(tt.hashtags, 8, 35).map((h) => (h.startsWith('#') ? h : `#${h}`)),
    },
  };
}

export function formatPaidAdsBriefTxt(
  plan: PaidAdsTargetingPlan,
  ai: PaidAdsAiCampaignResult,
  urls: Record<PaidAdsPlatformKey, string>
): string {
  return [
    '============================================================',
    'PLAYBOOK DE TRÁFEGO PAGO — CAMINHÕES À VENDA',
    '============================================================',
    `Orçamento Diário: R$ ${plan.dailyBudgetBrl.toLocaleString('pt-BR')}/dia (Estimativa mensal: R$ ${plan.monthlyEstimateBrl.toLocaleString('pt-BR')})`,
    `Segmentação Geográfica: ${plan.regionLabel}`,
    `Objetivo Recomendado: ${ai.strategySummary.recommendedObjective}`,
    `Público-Alvo: ${ai.strategySummary.targetAudienceSummary}`,
    `Teste A/B Sugerido: ${ai.strategySummary.abTestHookTip}`,
    '',
    '--- DIVISÃO DE VERBA POR CANAL ---',
    ...plan.allocations.map(
      (a) => `• ${a.label}: ${a.sharePercent}% (R$ ${a.dailyBudgetBrl}/dia) — ${a.formatFocus}`
    ),
    '',
    '--- 1. META ADS (FACEBOOK & INSTAGRAM) ---',
    `URL UTM: ${urls.meta}`,
    `Título (Headline): ${ai.metaAds.headline}`,
    `Descrição do Link: ${ai.metaAds.linkDescription}`,
    `Botão CTA: ${ai.metaAds.ctaButton}`,
    `Texto Principal (Variação A):\n${ai.metaAds.primaryText}`,
    `Texto Principal (Variação B):\n${ai.metaAds.primaryTextAlt}`,
    `Interesses: ${ai.metaAds.interests.join(', ')}`,
    '',
    '--- 2. YOUTUBE ADS (IN-STREAM & SHORTS) ---',
    `URL UTM: ${urls.youtube}`,
    `Título do Anúncio: ${ai.youtubeAds.videoTitle}`,
    `Título Shorts: ${ai.youtubeAds.shortsTitle}`,
    `[0s - 5s] GANCHO ANTI-PULO:\n${ai.youtubeAds.hook0to5s}`,
    `[5s - 20s] PROVA E FICHA TÉCNICA:\n${ai.youtubeAds.body5to20s}`,
    `[20s - 30s] CHAMADA PARA AÇÃO:\n${ai.youtubeAds.cta20to30s}`,
    `Palavras-chave/Canais: ${ai.youtubeAds.targetingChannelsAndKeywords.join(', ')}`,
    '',
    '--- 3. GOOGLE ADS (PESQUISA & PMAX) ---',
    `URL UTM: ${urls.google}`,
    'Títulos (até 30 caracteres):',
    ...ai.googleAds.headlines.map((h, i) => `  ${i + 1}. ${h}`),
    'Descrições (até 90 caracteres):',
    ...ai.googleAds.descriptions.map((d, i) => `  ${i + 1}. ${d}`),
    `Palavras-chave: ${ai.googleAds.keywordsExact.join(', ')}`,
    `Palavras-chave Negativas: ${[...plan.googleNegativeKeywords, ...ai.googleAds.negativeKeywords].join(', ')}`,
    '',
    '--- 4. TIKTOK ADS ---',
    `URL UTM: ${urls.tiktok}`,
    `Gancho Visual: ${ai.tiktokAds.sparkHook}`,
    `Legenda: ${ai.tiktokAds.caption}`,
    `Hashtags: ${ai.tiktokAds.hashtags.join(' ')}`,
  ].join('\n');
}

export interface SmartBudgetGuidance {
  tier: 'focado_1_canal' | 'dual_2_canais' | 'multicanal';
  tierLabel: string;
  headline: string;
  advice: string;
  recommendedPlatforms: PaidAdsPlatformKey[];
  channelSplit: Array<{
    platform: PaidAdsPlatformKey;
    label: string;
    dailyBudgetBrl: number;
    sharePercent: number;
  }>;
}

export function buildSmartBudgetGuidance(
  dailyBudgetBrl: number,
  objective: PaidAdsObjective
): SmartBudgetGuidance {
  const budget = Math.max(10, Math.round(dailyBudgetBrl));

  if (budget <= 60) {
    const primary: PaidAdsPlatformKey =
      objective === 'video_views_youtube'
        ? 'youtube'
        : objective === 'trafego_catalogo'
          ? 'google'
          : 'meta';
    const primaryLabel =
      primary === 'meta'
        ? 'Meta Ads (Facebook/Instagram)'
        : primary === 'google'
          ? 'Google Ads (Pesquisa)'
          : 'YouTube Ads (Shorts/In-Stream)';
    return {
      tier: 'focado_1_canal',
      tierLabel: 'Verba Enxuta · 1 Canal Focado',
      headline: `Concentre 100% (R$ ${budget}/dia) em ${primaryLabel}`,
      advice:
        'Com até R$ 60/dia, dividir entre várias redes atrasa o aprendizado do algoritmo e encarece o contato. Rode apenas 1 campanha focada por 5 a 7 dias antes de abrir outro canal.',
      recommendedPlatforms: [primary],
      channelSplit: [
        {
          platform: primary,
          label: primaryLabel,
          dailyBudgetBrl: budget,
          sharePercent: 100,
        },
      ],
    };
  }

  if (budget <= 150) {
    const first: PaidAdsPlatformKey =
      objective === 'video_views_youtube' ? 'youtube' : 'meta';
    const second: PaidAdsPlatformKey =
      objective === 'video_views_youtube' ? 'meta' : 'google';
    const labels: Record<PaidAdsPlatformKey, string> = {
      meta: 'Meta Ads (Facebook/Instagram)',
      google: 'Google Ads (Pesquisa)',
      youtube: 'YouTube Ads (In-Stream/Shorts)',
      tiktok: 'TikTok Ads',
    };
    const firstAmt = Math.round(budget * 0.65);
    const secondAmt = budget - firstAmt;
    return {
      tier: 'dual_2_canais',
      tierLabel: 'Verba Intermediária · 2 Canais',
      headline: `Divida em 2 frentes: ${labels[first]} (65%) + ${labels[second]} (35%)`,
      advice:
        'Combine captação ativa (Meta/YouTube) com quem já está buscando o modelo agora no Google Pesquisa. Evite espalhar em 4 plataformas com essa verba.',
      recommendedPlatforms: [first, second],
      channelSplit: [
        { platform: first, label: labels[first], dailyBudgetBrl: firstAmt, sharePercent: 65 },
        { platform: second, label: labels[second], dailyBudgetBrl: secondAmt, sharePercent: 35 },
      ],
    };
  }

  const plan = buildRecommendedTargetingPlan({
    objective,
    dailyBudgetBrl: budget,
    states: [],
    vehicleCount: 2,
  });
  return {
    tier: 'multicanal',
    tierLabel: 'Verba de Escala · Multicanal',
    headline: `Escale em até 4 canais mantendo o núcleo em Meta + Google (R$ ${budget}/dia)`,
    advice:
      'Acima de R$ 150/dia já há volume suficiente para manter captação direta, pesquisa por modelo no Google e reforço em vídeo (YouTube/TikTok).',
    recommendedPlatforms: ['meta', 'google', 'youtube', 'tiktok'],
    channelSplit: plan.allocations.map((a) => ({
      platform: a.platform,
      label: a.label,
      dailyBudgetBrl: a.dailyBudgetBrl,
      sharePercent: a.sharePercent,
    })),
  };
}

export interface ClickToWhatsAppKit {
  greetingMessage: string;
  prefilledMessage: string;
  quickQuestions: string[];
  waMeTestUrl: string;
}

export function buildClickToWhatsAppKit(
  truck: PaidAdsVehicleSummary | undefined,
  portalUrl: string,
  phone?: string
): ClickToWhatsAppKit {
  const digits = String(phone || '').replace(/\D/g, '');
  const normalizedPhone =
    digits.length >= 10 && digits.length <= 11
      ? `55${digits}`
      : digits.startsWith('55') && digits.length >= 12
        ? digits
        : '';

  const vehicleName = truck ? `${truck.titulo} (${truck.ano})` : 'os anúncios do portal';
  const priceStr =
    truck && truck.preco > 0 ? `R$ ${Math.round(truck.preco).toLocaleString('pt-BR')}` : '';
  const locationStr = truck?.cidadeEstado ? ` em ${truck.cidadeEstado}` : '';

  const greetingMessage = truck
    ? `Olá! Obrigado pelo interesse no anúncio ${vehicleName}${locationStr}. Como podemos ajudar você hoje?`
    : 'Olá! Obrigado pelo contato. Qual modelo de caminhão ou implemento você está procurando?';

  const prefilledMessage = truck
    ? `Olá! Vi o anúncio patrocinado do ${vehicleName}${priceStr ? ` (${priceStr})` : ''}${locationStr}. Ainda está disponível para consulta?`
    : `Olá! Vi o anúncio de vocês (${portalUrl.replace(/^https?:\/\//i, '')}) e gostaria de consultar caminhões anunciados.`;

  const quickQuestions = truck
    ? [
        `O ${clampSingleLine(truck.titulo, 32)} ainda está disponível?`,
        'Qual a condição para pagamento à vista ou financiamento?',
        'O anunciante analisa veículo na troca?',
      ]
    : [
        'Quais caminhões estão disponíveis hoje?',
        'Vocês têm opções abaixo da tabela FIPE?',
        'Como falar diretamente com o anunciante?',
      ];

  const encoded = encodeURIComponent(prefilledMessage);
  const waMeTestUrl = normalizedPhone
    ? `https://wa.me/${normalizedPhone}?text=${encoded}`
    : `https://wa.me/?text=${encoded}`;

  return {
    greetingMessage,
    prefilledMessage,
    quickQuestions,
    waMeTestUrl,
  };
}

export function buildInstantPaidAdsPack(
  payload: PaidAdsCampaignRequestPayload
): PaidAdsAiCampaignResult {
  const lead = payload.vehicles[0];
  const count = payload.vehicles.length;
  const region =
    payload.targetStates.length > 0 ? payload.targetStates.join(', ') : 'Todo o Brasil';
  const priceFmt =
    lead && lead.preco > 0 ? `R$ ${Math.round(lead.preco).toLocaleString('pt-BR')}` : 'Sob consulta';
  const fipeDiff =
    lead && lead.precoFipe && lead.preco > 0 && lead.precoFipe > lead.preco
      ? lead.precoFipe - lead.preco
      : 0;
  const fipePct =
    fipeDiff > 0 && lead?.precoFipe ? Math.round((fipeDiff / lead.precoFipe) * 100) : 0;
  const kmFmt =
    lead && lead.quilometragem > 0
      ? `${lead.quilometragem.toLocaleString('pt-BR')} km`
      : 'Sem uso / consultar km';

  const specsLine = lead
    ? [
        `Ano ${lead.ano}`,
        kmFmt,
        lead.tracao ? `Tração ${lead.tracao}` : null,
        lead.cambio ? lead.cambio : null,
        lead.cidadeEstado,
      ]
        .filter(Boolean)
        .join(' · ')
    : `Anúncios em ${region}`;

  const fipeBadge =
    fipeDiff > 0
      ? `Valor informado R$ ${fipeDiff.toLocaleString('pt-BR')} (${fipePct}%) abaixo da referência FIPE.`
      : lead?.abaixoFipe
        ? 'Anúncio sinalizado abaixo da referência FIPE.'
        : 'Consulte valor, histórico e condições diretamente com o anunciante.';

  const brandLower = (lead?.marca || 'caminhao').toLowerCase();
  const modelLower = (lead?.modelo || 'pesado').toLowerCase();
  const cityOnly = (lead?.cidadeEstado || '').split('/')[0]?.trim().toLowerCase();
  const ufOnly = (lead?.cidadeEstado || '').split('/')[1]?.trim().toLowerCase();

  const angleOpening: Record<PaidAdsAngle, string> = {
    abaixo_fipe:
      fipeDiff > 0
        ? `OPORTUNIDADE ABAIXO DA FIPE (-R$ ${fipeDiff.toLocaleString('pt-BR')})`
        : 'OPORTUNIDADE SELECIONADA NO PORTAL',
    frota_revenda: 'SELEÇÃO PARA FROTISTAS E TRANSPORTADORAS',
    urgencia_feirao: 'FEIRÃO DE PESADOS — CONSULTA DIRETA COM O ANUNCIANTE',
    institucional_portal: 'CAMINHÕES À VENDA — CLASSIFICADOS DE PESADOS NO BRASIL',
  };

  const titleBase =
    payload.scope === 'portal' || !lead
      ? 'Anúncios de Caminhões Pesados'
      : lead.titulo;

  const metaPrimaryA =
    payload.scope === 'portal' || !lead
      ? `${angleOpening[payload.angle]}\n\nConfira anúncios de caminhões, carretas e implementos publicados por anunciantes e parceiros em ${region}.\n\nCompare ficha técnica, referência FIPE e negocie diretamente com o anunciante.\n\nToque no botão abaixo para ver os anúncios.`
      : `${angleOpening[payload.angle]}\n\n${lead.titulo} — ${priceFmt}\n${specsLine}\n\n${fipeBadge}\n\n${
          count > 1 ? `+ ${count - 1} outro(s) anúncio(s) selecionado(s) no lote.\n\n` : ''
        }Anúncio publicado por anunciante independente. Toque abaixo para confirmar disponibilidade e negociar diretamente.`;

  const metaPrimaryB =
    payload.scope === 'portal' || !lead
      ? `Procurando caminhão ou carreta para renovar a frota em ${region}?\n\nVeja anúncios atualizados com fotos reais, ano, quilometragem e contato direto com o anunciante — sem intermediários na negociação.`
      : `Buscando ${lead.marca} ${lead.modelo} em ${lead.cidadeEstado}?\n\n• Valor anunciado: ${priceFmt}\n• Especificações: ${specsLine}\n• Referência: ${fipeBadge}\n\nFale diretamente com o anunciante para agendar visita e conferir documentação e estado do veículo.`;

  const rawKeywords = lead
    ? [
        `[${brandLower} ${modelLower} a venda]`,
        `[comprar ${brandLower} ${modelLower}]`,
        cityOnly ? `[${brandLower} ${modelLower} ${cityOnly}]` : `[${brandLower} ${lead.ano}]`,
        ufOnly ? `[caminhao ${brandLower} ${ufOnly}]` : `[caminhao ${brandLower} usado]`,
        `[${brandLower} ${modelLower} preco]`,
        '[caminhoes a venda brasil]',
      ]
    : [
        '[caminhoes a venda]',
        '[comprar caminhao usado]',
        '[cavalo mecanico a venda]',
        '[carreta a venda]',
        '[classificados de caminhoes]',
      ];

  const normalized = normalizePaidAdsAiResponse({
    strategySummary: {
      recommendedObjective:
        payload.objective === 'leads_whatsapp'
          ? 'Mensagens no WhatsApp (Click-to-WhatsApp) com perguntas de qualificação'
          : payload.objective === 'video_views_youtube'
            ? 'Vídeo curto (YouTube Shorts/In-Stream) focado em retenção nos 5s iniciais'
            : payload.objective === 'remarketing_fipe'
              ? 'Remarketing de visitantes do catálogo destacando comparativo FIPE'
              : 'Tráfego qualificado para o anúncio + Pesquisa Google por modelo exato',
      targetAudienceSummary: `Motoristas autônomos, frotistas e compradores de pesados em ${region} interessados em ${lead ? `${lead.marca} ${lead.modelo}` : 'caminhões e carretas'}.`,
      abTestHookTip:
        'Teste 2 criativos ao mesmo tempo: Foto externa 3/4 com preço grande vs. Vídeo curto mostrando cabine, painel e chassi.',
      conversionSetupTip:
        'Use o link UTM desta tela no campo URL do anúncio e ative o evento de clique no WhatsApp para acompanhar qual rede traz mais contatos.',
    },
    metaAds: {
      primaryText: metaPrimaryA,
      primaryTextAlt: metaPrimaryB,
      headline: lead ? `${lead.marca} ${lead.modelo} · ${priceFmt}` : 'Anúncios de Caminhões no Brasil',
      linkDescription: lead ? `${lead.cidadeEstado} · Fale direto` : 'Negociação direta c/ anunciante',
      ctaButton:
        payload.objective === 'leads_whatsapp'
          ? 'Enviar mensagem no WhatsApp'
          : 'Saiba mais',
      interests: [
        'Transporte rodoviário de cargas',
        'Caminhoneiros do Brasil',
        lead?.marca ? `Caminhões ${lead.marca}` : 'Caminhões pesados',
        'Agronegócio e transporte de grãos',
        'Logística e gestão de frotas',
        'Compra e venda de veículos comerciais',
      ],
      placements: ['Feed Facebook', 'Feed Instagram', 'Instagram Reels', 'Stories'],
    },
    youtubeAds: {
      hook0to5s: lead
        ? `Motorista ou frotista procurando ${lead.marca} ${lead.modelo} ${lead.ano}? Olha esse anúncio por ${priceFmt} em ${lead.cidadeEstado}.`
        : `Está procurando caminhão ou carreta para trabalhar em ${region}? Veja os anúncios selecionados desta semana.`,
      body5to20s: lead
        ? `Detalhes informados pelo anunciante: ${specsLine}. ${fipeBadge} Todas as fotos e informações completas estão abertas no anúncio.`
        : `No portal Caminhões à Venda você compara modelo, ano, quilometragem e valor informado diretamente pelos anunciantes.`,
      cta20to30s:
        'Clique no botão abaixo para abrir o anúncio completo, confirmar disponibilidade e negociar diretamente com o anunciante.',
      videoTitle: lead ? `${lead.titulo} ${lead.ano} · ${priceFmt}` : 'Caminhões à Venda — Anúncios de Pesados',
      shortsTitle: lead ? `${lead.marca} ${lead.modelo} (${priceFmt}) #caminhao` : 'Anúncios de Caminhões #caminhao',
      companionBannerText: lead ? `${lead.marca} ${lead.modelo} · ${priceFmt}` : 'Ver anúncios de pesados',
      targetingChannelsAndKeywords: [
        lead ? `${lead.marca} ${lead.modelo} avaliação` : 'avaliação caminhão pesado',
        'vida de caminhoneiro na estrada',
        'comprar cavalo mecânico usado',
        'tabela fipe caminhões',
        'feirão de caminhões brasil',
      ],
    },
    googleAds: {
      headlines: lead
        ? [
            `${lead.marca} ${lead.modelo} ${lead.ano}`,
            `${priceFmt}`,
            fipeDiff > 0 ? 'Abaixo da Tabela FIPE' : `Anúncio em ${lead.cidadeEstado}`,
            'Negociação Direta',
            'Ver Fotos e Ficha Técnica',
            'Consulte o Anunciante',
          ]
        : [
            'Caminhões à Venda no Brasil',
            'Anúncios de Pesados',
            'Carretas e Implementos',
            'Negociação Direta',
            'Compare pela Tabela FIPE',
            'Fale com o Anunciante',
          ],
      descriptions: lead
        ? [
            `${lead.titulo} (${lead.ano}) em ${lead.cidadeEstado}. ${kmFmt}. Consulte o anunciante.`,
            `${fipeBadge} Veja fotos reais e confirme disponibilidade diretamente.`,
            'Anúncios publicados por terceiros e parceiros em todo o Brasil. Negociação direta.',
          ]
        : [
            `Compare anúncios de caminhões, carretas e máquinas em ${region}. Negociação direta.`,
            'Fotos, ficha técnica e contato direto com anunciantes independentes e revendas.',
          ],
      keywordsExact: rawKeywords,
      negativeKeywords: [
        '-brinquedo',
        '-miniatura',
        '-jogo',
        '-euro truck',
        '-emprego',
        '-vaga motorista',
        '-aluguel',
      ],
      sitelinks: ['Ver Ficha Completa', 'Abaixo da FIPE', 'Outros Caminhões', 'Falar c/ Anunciante'],
    },
    tiktokAds: {
      sparkHook: lead
        ? `Mostre a frente do ${lead.marca} ${lead.modelo} nos 2 primeiros segundos com texto na tela: "${priceFmt} · ${lead.cidadeEstado}"`
        : 'Comece com corte rápido de 3 caminhões anunciados e preço grande na tela nos 2 primeiros segundos.',
      caption: `${titleBase} — ${priceFmt}. ${specsLine}. Anúncio publicado por anunciante independente; confira no link para consultar disponibilidade.`,
      hashtags: [
        '#caminhoes',
        '#caminhoneiro',
        lead?.marca ? `#${lead.marca.toLowerCase().replace(/[^a-z0-9]/g, '')}` : '#pesados',
        '#estrada',
        '#transporte',
        '#caminhoesavenda',
      ],
    },
  });

  return {
    ...normalized,
    model: 'pronto-imediato',
    usedPhotoVision: false,
  };
}

export function buildGoogleSearchImportCsv(
  googleAds: PaidAdsAiGoogleOutput,
  finalUrl: string,
  campaignName: string
): string {
  const safeCampaign = sanitizeText(campaignName || 'Campanha Pesquisa Caminhoes', 80);
  const adGroup = `${safeCampaign} - Grupo 1`;
  const headers = [
    'Campaign',
    'Ad Group',
    'Headline 1',
    'Headline 2',
    'Headline 3',
    'Headline 4',
    'Headline 5',
    'Description 1',
    'Description 2',
    'Final URL',
    'Keywords',
    'Negative Keywords',
  ];

  const row = [
    safeCampaign,
    adGroup,
    googleAds.headlines[0] || '',
    googleAds.headlines[1] || '',
    googleAds.headlines[2] || '',
    googleAds.headlines[3] || '',
    googleAds.headlines[4] || '',
    googleAds.descriptions[0] || '',
    googleAds.descriptions[1] || '',
    finalUrl,
    googleAds.keywordsExact.join(' | '),
    googleAds.negativeKeywords.join(' | '),
  ];

  return [headers.map(escapeCsvCell).join(','), row.map(escapeCsvCell).join(',')].join('\n');
}
