import type { TruckItem } from '../types';
import type {
  DistributionTaskItem,
  MultichannelOperationLog,
  MultichannelPlacementId,
  MultichannelPlatformId,
  PaidCampaignConfig,
} from './multichannelEngine';
import type { ChannelAttributionEvent, XmlSchedulerConfig } from './channelAttribution';
import type { DealerXmlFeedConfig } from './dealerXmlFeedParser';
import { buildTruckListingUrl } from './smartShare';

export interface ManualComposerTarget {
  shortName: string;
  actionLabel: string;
  url: string;
  mediaHint: string;
  accountHint: string;
}

/**
 * Validates that a user-provided external URL uses only safe http/https schemes.
 */
export function isSafeHttpUrl(raw: string | undefined | null): boolean {
  if (!raw || typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 1000) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

/**
 * Resolves the exact official composer URL where the operator is already logged in
 * to publish a vehicle manually with zero risk of password sharing or bot bans.
 */
export function resolveManualComposerTarget(task: {
  platformId: MultichannelPlatformId;
  placementId: MultichannelPlacementId;
  headline?: string;
  description?: string;
  trackableLink?: string;
}): ManualComposerTarget {
  const encodedText = encodeURIComponent(
    `${task.description || task.headline || ''}`.slice(0, 1200)
  );
  const encodedLink = encodeURIComponent(task.trackableLink || '');

  switch (task.placementId) {
    case 'facebook_marketplace':
      return {
        shortName: 'FB Marketplace',
        actionLabel: 'Abrir Facebook Marketplace',
        url: 'https://www.facebook.com/marketplace/create/vehicle',
        mediaHint: 'Fotos 4:3 ou 1:1 do veículo (até 20 fotos)',
        accountHint: 'Abre na sua conta Facebook já logada para colar título, preço e ficha.',
      };
    case 'facebook_feed':
    case 'facebook_stories':
    case 'facebook_reels':
      return {
        shortName: 'Facebook Página',
        actionLabel: 'Abrir Meta Business Suite',
        url: 'https://business.facebook.com/latest/composer',
        mediaHint:
          task.placementId === 'facebook_feed'
            ? 'Foto 1:1 / 4:5 ou Carrossel + legenda'
            : 'Arte/Vídeo vertical 9:16',
        accountHint: 'Compositor oficial da sua Página Comercial (Feed, Stories e Reels).',
      };
    case 'instagram_feed':
    case 'instagram_stories':
    case 'instagram_reels':
      return {
        shortName: 'Instagram',
        actionLabel: 'Abrir Instagram / Meta Suite',
        url: 'https://business.facebook.com/latest/composer',
        mediaHint:
          task.placementId === 'instagram_feed'
            ? 'Arte 4:5 ou 1:1 + legenda com hashtags'
            : 'Vídeo MP4 ou Arte 9:16',
        accountHint: 'Publicação oficial no Instagram Profissional vinculado à conta.',
      };
    case 'whatsapp_comercial':
    case 'whatsapp_chat':
    case 'whatsapp_status':
      return {
        shortName: task.placementId === 'whatsapp_status' ? 'WhatsApp Status' : 'WhatsApp Web',
        actionLabel:
          task.placementId === 'whatsapp_status'
            ? 'Abrir WhatsApp Web (Status)'
            : 'Abrir WhatsApp com Texto',
        url:
          task.placementId === 'whatsapp_status'
            ? 'https://web.whatsapp.com/'
            : `https://api.whatsapp.com/send?text=${encodedText}`,
        mediaHint:
          task.placementId === 'whatsapp_status'
            ? 'Card 9:16 pronto para postar no Status'
            : 'Texto formatado com *negrito* + link clicável',
        accountHint: 'Envia direto pelo WhatsApp Web já autenticado no seu navegador.',
      };
    case 'mercado_livre_veiculos':
      return {
        shortName: 'Mercado Livre',
        actionLabel: 'Abrir Mercado Livre Veículos',
        url: 'https://www.mercadolivre.com.br/syi/core/list/motors',
        mediaHint: 'Fotos horizontais nítidas + ficha MLB1744',
        accountHint: 'Fluxo oficial de anúncio de Caminhões/Veículos na sua conta ML.',
      };
    case 'olx_classificados':
      return {
        shortName: 'OLX Autos',
        actionLabel: 'Abrir Inserir Anúncio OLX',
        url: 'https://conta.olx.com.br/anunciar',
        mediaHint: 'Fotos 4:3 + título SEO (máx. 60 caracteres)',
        accountHint: 'Abre o formulário de anúncio OLX na conta já logada.',
      };
    case 'webmotors_veiculos':
      return {
        shortName: 'Webmotors',
        actionLabel: 'Abrir Cockpit Webmotors',
        url: 'https://cockpit.webmotors.com.br/',
        mediaHint: 'Fotos horizontais + ficha técnica completa',
        accountHint: 'Painel de estoque Webmotors / Revenda.',
      };
    case 'youtube_video':
    case 'youtube_shorts':
      return {
        shortName: task.placementId === 'youtube_shorts' ? 'YouTube Shorts' : 'YouTube',
        actionLabel: 'Abrir YouTube Studio',
        url: 'https://studio.youtube.com/',
        mediaHint:
          task.placementId === 'youtube_shorts'
            ? 'Vídeo MP4 vertical 9:16 (até 60s) + #Shorts'
            : 'Vídeo MP4 16:9 + título SEO',
        accountHint: 'Clique em Criar → Enviar vídeo no YouTube Studio logado.',
      };
    case 'tiktok_video':
      return {
        shortName: 'TikTok',
        actionLabel: 'Abrir TikTok Studio',
        url: 'https://www.tiktok.com/tiktokstudio/upload',
        mediaHint: 'Vídeo MP4 vertical 9:16 do Estúdio + legenda',
        accountHint: 'Upload oficial na conta TikTok logada no navegador.',
      };
    case 'kwai_video':
      return {
        shortName: 'Kwai',
        actionLabel: 'Abrir Kwai Criador',
        url: 'https://www.kwai.com/',
        mediaHint: 'Vídeo MP4 vertical 9:16 + descrição direta',
        accountHint: 'Publicação direta no perfil Kwai logado.',
      };
    case 'telegram_broadcast':
      return {
        shortName: 'Telegram',
        actionLabel: 'Abrir Compartilhar Telegram',
        url: encodedLink
          ? `https://t.me/share/url?url=${encodedLink}&text=${encodedText}`
          : 'https://web.telegram.org/',
        mediaHint: 'Foto + legenda em Markdown para Canal/Grupo',
        accountHint: 'Envia direto no seu canal ou grupos de caminhoneiros no Telegram.',
      };
    case 'email_comercial':
      return {
        shortName: 'E-mail Comercial',
        actionLabel: 'Abrir Cliente de E-mail',
        url: `mailto:?subject=${encodeURIComponent(task.headline || 'Oferta de Caminhão')}&body=${encodedText}`,
        mediaHint: 'Texto/HTML comercial com link do anúncio',
        accountHint: 'Abre seu cliente de e-mail pronto para envio ou use Resend API.',
      };
    case 'google_search':
    case 'google_display':
    case 'google_demand_gen':
    case 'google_pmax':
      return {
        shortName: 'Google Ads',
        actionLabel: 'Abrir Google Ads',
        url: 'https://ads.google.com/',
        mediaHint: 'Títulos curtos + link do anúncio + extensões',
        accountHint: 'Gerenciador Google Ads para revisão ou importação manual.',
      };
    default:
      return {
        shortName: task.platformId === 'meta_ads' ? 'Meta Ads' : 'Rede Social',
        actionLabel:
          task.platformId === 'meta_ads'
            ? 'Abrir Gerenciador de Anúncios Meta'
            : 'Abrir Plataforma Oficial',
        url:
          task.platformId === 'meta_ads'
            ? 'https://adsmanager.facebook.com/'
            : 'https://business.facebook.com/latest/composer',
        mediaHint: 'Arte/Foto + legenda adaptada',
        accountHint: 'Abre o painel oficial da plataforma em nova aba.',
      };
  }
}

/**
 * Selects and prioritizes queue items ready for the 1-by-1 Manual Runner.
 * Published and paused items are excluded so the operator focuses strictly on pending work.
 */
export function getManualQueueCandidates(
  tasks: DistributionTaskItem[]
): DistributionTaskItem[] {
  const priority: Record<DistributionTaskItem['status'], number> = {
    pronto_para_publicar: 1,
    preparando: 2,
    aguardando_aprovacao: 3,
    erro_integracao: 4,
    em_analise: 9,
    pausado: 10,
    publicado: 11,
    reprovado: 12,
  };

  return tasks
    .filter(
      (t) =>
        t.status === 'pronto_para_publicar' ||
        t.status === 'preparando' ||
        t.status === 'aguardando_aprovacao' ||
        t.status === 'erro_integracao'
    )
    .sort((a, b) => {
      const pDiff = (priority[a.status] ?? 9) - (priority[b.status] ?? 9);
      if (pDiff !== 0) return pDiff;
      if (a.executionMode !== b.executionMode) {
        return a.executionMode === 'manual_assistido' ? -1 : 1;
      }
      return b.updatedAt.localeCompare(a.updatedAt);
    });
}

export function classifyDistributionOrigin(task: DistributionTaskItem): {
  label: string;
  tone: 'green' | 'blue' | 'amber' | 'rose' | 'slate';
} {
  if (task.status === 'publicado' && task.executionMode === 'api_oficial') {
    return { label: 'Publicado · API Oficial', tone: 'green' };
  }
  if (task.status === 'publicado') {
    return { label: 'Publicado · Manual Confirmado', tone: 'blue' };
  }
  if (task.status === 'erro_integracao') {
    return { label: 'Erro API · Pode ir p/ Manual', tone: 'rose' };
  }
  if (task.status === 'pausado') {
    return { label: 'Pausado', tone: 'slate' };
  }
  if (task.status === 'aguardando_aprovacao') {
    return { label: 'Aguardando Aprovação', tone: 'amber' };
  }
  return {
    label: task.executionMode === 'api_oficial' ? 'Pronto · API Oficial' : 'Na Fila Manual',
    tone: 'amber',
  };
}

function escapeXml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function escapeCsvCell(value: unknown): string {
  const s = String(value ?? '').replace(/\r?\n/g, ' ').trim();
  if (/[",]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

/**
 * Filters trucks eligible for public dynamic advertising feeds (Meta AIA / Catalogs).
 * Sold, inactive, or rejected trucks are automatically removed (baixa automática).
 */
export function filterActiveFeedTrucks(trucks: TruckItem[]): TruckItem[] {
  return trucks.filter((t) => {
    if (!t || !t.id || !t.titulo) return false;
    if (t.vendido) return false;
    const neg = String(t.status_negociacao || 'disponivel').toLowerCase();
    if (neg === 'vendido') return false;
    const pub = String(t.status_publicacao || 'aprovado').toLowerCase();
    if (pub === 'reprovado' || pub === 'arquivado' || pub === 'rascunho' || pub === 'pendente') {
      return false;
    }
    const status = String(t.status || 'ativo').toLowerCase();
    if (
      status === 'vendido' ||
      status === 'inativo' ||
      status === 'arquivado' ||
      status === 'rejeitado' ||
      status === 'reprovado' ||
      status === 'pendente' ||
      status === 'pausado'
    ) {
      return false;
    }
    const mod = String((t as unknown as { moderationStatus?: string }).moderationStatus || '').toLowerCase();
    if (mod === 'rejeitado' || mod === 'pendente') return false;
    if (t.suspenso || t.pausado_denuncias) return false;
    if (!(Number(t.preco) > 0)) return false;
    return true;
  });
}

function resolveAbsoluteImageUrl(imgUrl: string | undefined, originUrl: string): string {
  const raw = String(imgUrl || '').trim();
  if (!raw) return `${originUrl.replace(/\/+$/, '')}/og-default.jpg`;
  if (/^https?:\/\//i.test(raw)) return raw;
  if (raw.startsWith('/')) return `${originUrl.replace(/\/+$/, '')}${raw}`;
  return `${originUrl.replace(/\/+$/, '')}/${raw}`;
}

function extractTruckImageUrls(truck: TruckItem): string[] {
  const urls: string[] = [];
  if (Array.isArray(truck.imagens) && truck.imagens.length > 0) {
    const sorted = [...truck.imagens].sort((a, b) => {
      if (Boolean(b.principal) !== Boolean(a.principal)) {
        return b.principal ? 1 : -1;
      }
      return (a.ordem ?? 999) - (b.ordem ?? 999);
    });
    for (const img of sorted) {
      if (img?.image_url) urls.push(img.image_url);
    }
  }
  const legacy = truck as unknown as { galeria_imagens?: string[]; imagem_principal?: string };
  if (urls.length === 0 && Array.isArray(legacy.galeria_imagens)) {
    for (const u of legacy.galeria_imagens) {
      if (typeof u === 'string' && u.trim()) urls.push(u.trim());
    }
  }
  if (urls.length === 0 && typeof legacy.imagem_principal === 'string' && legacy.imagem_principal.trim()) {
    urls.push(legacy.imagem_principal.trim());
  }
  return urls.slice(0, 10);
}

/**
 * Generates an official Meta Automotive Inventory Ads (AIA) XML catalog feed.
 * Compatible with Meta Commerce Manager Vehicle Catalog scheduled fetch.
 */
export function buildMetaAiaXmlFeed(trucks: TruckItem[], originUrl: string): string {
  const cleanOrigin = (originUrl || 'https://caminhoesavenda.com').replace(/\/+$/, '');
  const active = filterActiveFeedTrucks(trucks);

  const itemsXml = active
    .map((truck) => {
      const vdpUrl = buildTruckListingUrl(truck, cleanOrigin);
      const kmVal = Math.max(0, Math.round(Number(truck.quilometragem) || 0));
      const priceStr = `${Math.round(Number(truck.preco) || 0)} BRL`;
      const stateOfVehicle = kmVal <= 500 ? 'NEW' : 'USED';
      const photos = extractTruckImageUrls(truck);
      const imagesXml = (photos.length > 0 ? photos : [''])
        .map(
          (img) =>
            `    <image><url>${escapeXml(resolveAbsoluteImageUrl(img, cleanOrigin))}</url></image>`
        )
        .join('\n');

      const yearDisplay = truck.ano_modelo || truck.ano_fabricacao || new Date().getFullYear();
      const desc =
        String(truck.descricao || '').trim() ||
        `${truck.titulo} — Ano ${truck.ano_fabricacao || yearDisplay}/${yearDisplay}, ${kmVal.toLocaleString('pt-BR')} km, em ${truck.cidade || 'Brasil'}/${truck.estado || 'BR'}.`;

      return [
        '  <listing>',
        `    <vehicle_id>${escapeXml(truck.id)}</vehicle_id>`,
        `    <title>${escapeXml(truck.titulo)}</title>`,
        `    <description>${escapeXml(desc.slice(0, 4800))}</description>`,
        `    <url>${escapeXml(vdpUrl)}</url>`,
        `    <make>${escapeXml(truck.marca || 'Pesados')}</make>`,
        `    <model>${escapeXml(truck.modelo || truck.titulo)}</model>`,
        `    <year>${escapeXml(yearDisplay)}</year>`,
        `    <mileage><value>${kmVal}</value><unit>KM</unit></mileage>`,
        `    <price>${escapeXml(priceStr)}</price>`,
        `    <state_of_vehicle>${stateOfVehicle}</state_of_vehicle>`,
        `    <body_style>TRUCK</body_style>`,
        `    <fuel_type>${escapeXml(truck.combustivel || 'DIESEL')}</fuel_type>`,
        `    <transmission>${escapeXml(truck.cambio || 'MANUAL')}</transmission>`,
        `    <availability>AVAILABLE</availability>`,
        '    <address format="simple">',
        `      <component name="city">${escapeXml(truck.cidade || 'Curitiba')}</component>`,
        `      <component name="region">${escapeXml(truck.estado || 'PR')}</component>`,
        '      <component name="country">BR</component>',
        '    </address>',
        imagesXml,
        '  </listing>',
      ].join('\n');
    })
    .join('\n');

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<listings>',
    `  <title>Caminhoes a Venda - Feed Oficial Meta Automotive Inventory Ads (AIA)</title>`,
    `  <link rel="self" href="${escapeXml(cleanOrigin)}/api/feeds/meta-aia.xml"/>`,
    itemsXml,
    '</listings>',
    '',
  ].join('\n');
}

/**
 * Generates an official Meta Automotive Inventory Ads (AIA) CSV catalog feed.
 */
export function buildMetaAiaCsvFeed(trucks: TruckItem[], originUrl: string): string {
  const cleanOrigin = (originUrl || 'https://caminhoesavenda.com').replace(/\/+$/, '');
  const active = filterActiveFeedTrucks(trucks);
  const headers = [
    'vehicle_id',
    'title',
    'description',
    'url',
    'make',
    'model',
    'year',
    'mileage.value',
    'mileage.unit',
    'price',
    'state_of_vehicle',
    'body_style',
    'availability',
    'image[0].url',
    'address.city',
    'address.region',
    'address.country',
  ];

  const rows = active.map((truck) => {
    const vdpUrl = buildTruckListingUrl(truck, cleanOrigin);
    const kmVal = Math.max(0, Math.round(Number(truck.quilometragem) || 0));
    const photos = extractTruckImageUrls(truck);
    const firstImg = photos[0] || '';
    const yearDisplay = truck.ano_modelo || truck.ano_fabricacao || new Date().getFullYear();
    const desc =
      String(truck.descricao || '').trim() ||
      `${truck.titulo} — ${yearDisplay}, ${kmVal} km, ${truck.cidade || 'Brasil'}/${truck.estado || 'BR'}`;
    return [
      truck.id,
      truck.titulo,
      desc.slice(0, 2000),
      vdpUrl,
      truck.marca || 'Pesados',
      truck.modelo || truck.titulo,
      yearDisplay,
      kmVal,
      'KM',
      `${Math.round(Number(truck.preco) || 0)} BRL`,
      kmVal <= 500 ? 'NEW' : 'USED',
      'TRUCK',
      'AVAILABLE',
      resolveAbsoluteImageUrl(firstImg, cleanOrigin),
      truck.cidade || 'Curitiba',
      truck.estado || 'PR',
      'BR',
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  return [headers.join(','), ...rows].join('\n');
}

export interface MultichannelActorContext {
  uid: string;
  role: string;
}

export type TruckDistributionEligibilityResult =
  | { ok: true }
  | { ok: false; statusCode: 403 | 404 | 422; error: string };

/**
 * Enforces server-side ownership and stock eligibility before enqueueing
 * a vehicle into the multichannel distribution queue.
 */
export function validateTruckDistributionEligibility(
  truck: TruckItem | undefined | null,
  actor: MultichannelActorContext
): TruckDistributionEligibilityResult {
  if (!truck || !truck.id) {
    return {
      ok: false,
      statusCode: 404,
      error: 'Veículo não encontrado no catálogo para divulgação.',
    };
  }

  if (actor.role !== 'admin' && truck.user_id !== actor.uid) {
    return {
      ok: false,
      statusCode: 403,
      error: 'Sem permissão para enfileirar divulgação de veículo de outra conta.',
    };
  }

  const neg = String(truck.status_negociacao || 'disponivel').toLowerCase();
  const status = String(truck.status || 'ativo').toLowerCase();
  if (truck.vendido || neg === 'vendido' || status === 'vendido') {
    return {
      ok: false,
      statusCode: 422,
      error: 'Veículo marcado como vendido não é elegível para divulgação.',
    };
  }

  if (truck.reservado || neg === 'reservado') {
    return {
      ok: false,
      statusCode: 422,
      error: 'Veículo reservado não pode ser enviado para nova divulgação.',
    };
  }

  if (truck.suspenso || truck.pausado_denuncias) {
    return {
      ok: false,
      statusCode: 422,
      error: truck.pausado_denuncias
        ? 'Veículo pausado por acúmulo de denúncias não pode ser divulgado.'
        : 'Veículo suspenso pela moderação não é elegível para divulgação.',
    };
  }

  const pub = String(truck.status_publicacao || 'aprovado').toLowerCase();
  if (pub !== 'aprovado') {
    return {
      ok: false,
      statusCode: 422,
      error: 'Apenas anúncios aprovados podem ser enviados para divulgação multicanal.',
    };
  }

  if (
    status === 'inativo' ||
    status === 'arquivado' ||
    status === 'rejeitado' ||
    status === 'reprovado' ||
    status === 'pendente' ||
    status === 'pausado'
  ) {
    return {
      ok: false,
      statusCode: 422,
      error: 'Veículo inativo ou fora de publicação não é elegível para divulgação.',
    };
  }

  return { ok: true };
}

export interface MultichannelScopeInput {
  distributions: DistributionTaskItem[];
  logs: MultichannelOperationLog[];
  paidCampaigns: PaidCampaignConfig[];
  xmlFeeds: DealerXmlFeedConfig[];
  xmlSyncedCount: number;
  xmlScheduler: XmlSchedulerConfig;
  channelEvents: ChannelAttributionEvent[];
}

export interface MultichannelScopedCollections {
  distributions: DistributionTaskItem[];
  logs: MultichannelOperationLog[];
  paidCampaigns: PaidCampaignConfig[];
  xmlFeeds: DealerXmlFeedConfig[];
  xmlSyncedCount: number;
  xmlScheduler: XmlSchedulerConfig;
  channelEvents: ChannelAttributionEvent[];
}

/**
 * Isolates multichannel queue, logs, paid campaigns, XML feeds, and UTM attribution
 * so non-admin dealers/sellers can only see their own data.
 */
export function scopeMultichannelCollectionsForActor(
  input: MultichannelScopeInput,
  actor: MultichannelActorContext,
  ownedTruckIds?: ReadonlySet<string>
): MultichannelScopedCollections {
  if (actor.role === 'admin') {
    return {
      distributions: input.distributions,
      logs: input.logs.slice(0, 60),
      paidCampaigns: input.paidCampaigns,
      xmlFeeds: input.xmlFeeds,
      xmlSyncedCount: input.xmlSyncedCount,
      xmlScheduler: input.xmlScheduler,
      channelEvents: input.channelEvents,
    };
  }

  const allowedIds = ownedTruckIds ?? new Set<string>();
  return {
    distributions: input.distributions.filter((d) => d.createdBy === actor.uid),
    logs: input.logs.filter((l) => l.actorId === actor.uid).slice(0, 60),
    paidCampaigns: [],
    xmlFeeds: [],
    xmlSyncedCount: 0,
    xmlScheduler: {
      enabled: false,
      intervalMinutes: 60,
      updatedAt: '',
    },
    channelEvents: input.channelEvents.filter(
      (ev) => Boolean(ev.truckId && allowedIds.has(ev.truckId))
    ),
  };
}

