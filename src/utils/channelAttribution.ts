export type ChannelAttributionEventType = 'utm_visit' | 'whatsapp_click' | 'lead_submitted';

export type AttributionPeriod = '7d' | '30d' | 'all';

export interface ChannelAttributionEvent {
  id: string;
  timestamp: string;
  eventType: ChannelAttributionEventType;
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
  truckId?: string;
  truckTitle?: string;
  path: string;
}

export interface ChannelAttributionRow {
  channelKey: string;
  utmSource: string;
  utmMedium: string;
  displayName: string;
  utmVisits: number;
  whatsappClicks: number;
  leadsSubmitted: number;
  lastEventAt: string;
}

export interface TopAttributedVehicle {
  truckId: string;
  truckTitle: string;
  utmVisits: number;
  whatsappClicks: number;
  leadsSubmitted: number;
}

export interface ChannelAttributionSummary {
  period: AttributionPeriod;
  periodLabel: string;
  generatedAt: string;
  totals: {
    utmVisits: number;
    whatsappClicks: number;
    leadsSubmitted: number;
    uniqueChannels: number;
  };
  byChannel: ChannelAttributionRow[];
  topVehicles: TopAttributedVehicle[];
  methodologyNote: string;
}

export const ALLOWED_XML_SCHEDULER_INTERVALS = [15, 30, 60, 180, 360, 720, 1440] as const;
export type XmlSchedulerIntervalMinutes = (typeof ALLOWED_XML_SCHEDULER_INTERVALS)[number];

export interface XmlSchedulerRunResult {
  ranAt: string;
  trigger: 'scheduled' | 'manual_sync_all';
  feedsChecked: number;
  feedsSucceeded: number;
  feedsFailed: number;
  createdCount: number;
  updatedCount: number;
  delistedCount: number;
  errors: Array<{ feedId: string; feedName: string; error: string }>;
}

export interface XmlSchedulerConfig {
  enabled: boolean;
  intervalMinutes: XmlSchedulerIntervalMinutes;
  updatedAt: string;
  lastRunAt?: string;
  nextRunAt?: string;
  lastRunResult?: XmlSchedulerRunResult;
}

export const MAX_ATTRIBUTION_EVENTS = 2000;

export function isValidSchedulerInterval(value: unknown): value is XmlSchedulerIntervalMinutes {
  const n = Number(value);
  return (ALLOWED_XML_SCHEDULER_INTERVALS as readonly number[]).includes(n);
}

export function sanitizeAttributionToken(raw: unknown, maxLen = 48): string {
  if (typeof raw !== 'string') return '';
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_.-]/g, '')
    .slice(0, maxLen);
}

export function sanitizeAttributionPath(raw: unknown, maxLen = 160): string {
  if (typeof raw !== 'string') return '/';
  const cleaned = raw
    .trim()
    .replace(/[\r\n\t<>'"`]/g, '')
    .slice(0, maxLen);
  if (!cleaned.startsWith('/')) return '/';
  return cleaned;
}

export function sanitizeAttributionText(raw: unknown, maxLen = 120): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export interface ParsedUtmAttribution {
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
  truckId?: string;
  path: string;
}

export function parseUtmFromSearch(
  search: string,
  pathname = '/'
): ParsedUtmAttribution | null {
  if (!search || typeof search !== 'string') return null;
  const query = search.startsWith('?') ? search.slice(1) : search;
  if (!query) return null;

  let params: URLSearchParams;
  try {
    params = new URLSearchParams(query);
  } catch {
    return null;
  }

  const utmSource = sanitizeAttributionToken(params.get('utm_source'), 48);
  if (!utmSource) return null;

  const utmMedium = sanitizeAttributionToken(params.get('utm_medium'), 48) || 'direto';
  const utmCampaign =
    sanitizeAttributionToken(params.get('utm_campaign'), 64) || 'central-multicanal';
  const truckId = sanitizeAttributionToken(params.get('utm_content'), 64) || undefined;

  return {
    utmSource,
    utmMedium,
    utmCampaign,
    truckId,
    path: sanitizeAttributionPath(pathname, 160),
  };
}

const CHANNEL_LABELS: Record<string, string> = {
  telegram_broadcast: 'Telegram (Canal / Bot)',
  telegram: 'Telegram',
  facebook_marketplace: 'Facebook Marketplace',
  facebook_organic: 'Facebook Orgânico',
  facebook_feed: 'Facebook Feed',
  facebook_stories: 'Facebook Stories',
  facebook_reels: 'Facebook Reels',
  instagram_organic: 'Instagram Orgânico',
  instagram_feed: 'Instagram Feed',
  instagram_stories: 'Instagram Stories',
  instagram_reels: 'Instagram Reels',
  meta_ads: 'Meta Ads (Patrocinado)',
  meta_aia: 'Meta AIA (Catálogo)',
  facebook_instagram: 'Meta Ads (FB/IG)',
  google_ads: 'Google Ads',
  youtube: 'YouTube',
  youtube_shorts: 'YouTube Shorts',
  whatsapp_business: 'WhatsApp Comercial',
  whatsapp_comercial: 'WhatsApp Comercial',
  whatsapp_status: 'WhatsApp Status',
  whatsapp: 'WhatsApp',
  mercado_livre: 'Mercado Livre Veículos',
  mercado_livre_veiculos: 'Mercado Livre Veículos',
  olx_classificados: 'OLX Autos',
  webmotors_veiculos: 'Webmotors',
  tiktok_video: 'TikTok',
  kwai_video: 'Kwai',
  email_comercial: 'E-mail Comercial',
  social_extra: 'Redes & Mensageiros',
  classificados: 'Classificados',
};

export function formatChannelDisplayName(utmSource: string, utmMedium: string): string {
  const med = sanitizeAttributionToken(utmMedium, 48);
  const src = sanitizeAttributionToken(utmSource, 48);
  if (med && CHANNEL_LABELS[med]) return CHANNEL_LABELS[med];
  if (src && CHANNEL_LABELS[src]) {
    if (med && med !== 'direto' && med !== src) {
      return `${CHANNEL_LABELS[src]} · ${med}`;
    }
    return CHANNEL_LABELS[src];
  }
  return med && med !== 'direto' ? `${src || 'canal'} · ${med}` : src || 'Outro canal';
}

export function aggregateChannelAttribution(
  events: readonly ChannelAttributionEvent[],
  period: AttributionPeriod = '30d',
  nowMs: number = Date.now()
): ChannelAttributionSummary {
  const cutoffMs =
    period === '7d'
      ? nowMs - 7 * 24 * 60 * 60 * 1000
      : period === '30d'
        ? nowMs - 30 * 24 * 60 * 60 * 1000
        : 0;

  const periodLabel =
    period === '7d'
      ? 'Últimos 7 dias'
      : period === '30d'
        ? 'Últimos 30 dias'
        : 'Todo o histórico registrado';

  const byChannelMap = new Map<string, ChannelAttributionRow>();
  const byVehicleMap = new Map<string, TopAttributedVehicle>();

  let totalVisits = 0;
  let totalWhatsapp = 0;
  let totalLeads = 0;

  for (const ev of events) {
    if (!ev || !ev.utmSource) continue;
    const ts = Date.parse(ev.timestamp);
    if (!Number.isFinite(ts)) continue;
    if (cutoffMs > 0 && ts < cutoffMs) continue;

    const src = sanitizeAttributionToken(ev.utmSource, 48);
    const med = sanitizeAttributionToken(ev.utmMedium, 48) || 'direto';
    if (!src) continue;

    const channelKey = `${src}::${med}`;
    let row = byChannelMap.get(channelKey);
    if (!row) {
      row = {
        channelKey,
        utmSource: src,
        utmMedium: med,
        displayName: formatChannelDisplayName(src, med),
        utmVisits: 0,
        whatsappClicks: 0,
        leadsSubmitted: 0,
        lastEventAt: ev.timestamp,
      };
      byChannelMap.set(channelKey, row);
    }

    if (ev.timestamp > row.lastEventAt) {
      row.lastEventAt = ev.timestamp;
    }

    if (ev.eventType === 'utm_visit') {
      row.utmVisits += 1;
      totalVisits += 1;
    } else if (ev.eventType === 'whatsapp_click') {
      row.whatsappClicks += 1;
      totalWhatsapp += 1;
    } else if (ev.eventType === 'lead_submitted') {
      row.leadsSubmitted += 1;
      totalLeads += 1;
    }

    if (ev.truckId) {
      const cleanId = sanitizeAttributionToken(ev.truckId, 64);
      if (cleanId) {
        let v = byVehicleMap.get(cleanId);
        if (!v) {
          v = {
            truckId: cleanId,
            truckTitle: sanitizeAttributionText(ev.truckTitle, 90) || cleanId,
            utmVisits: 0,
            whatsappClicks: 0,
            leadsSubmitted: 0,
          };
          byVehicleMap.set(cleanId, v);
        } else if (ev.truckTitle && v.truckTitle === cleanId) {
          v.truckTitle = sanitizeAttributionText(ev.truckTitle, 90) || cleanId;
        }
        if (ev.eventType === 'utm_visit') v.utmVisits += 1;
        else if (ev.eventType === 'whatsapp_click') v.whatsappClicks += 1;
        else if (ev.eventType === 'lead_submitted') v.leadsSubmitted += 1;
      }
    }
  }

  const byChannel = Array.from(byChannelMap.values()).sort((a, b) => {
    const scoreA = a.leadsSubmitted * 10 + a.whatsappClicks * 3 + a.utmVisits;
    const scoreB = b.leadsSubmitted * 10 + b.whatsappClicks * 3 + b.utmVisits;
    if (scoreB !== scoreA) return scoreB - scoreA;
    return b.lastEventAt.localeCompare(a.lastEventAt);
  });

  const topVehicles = Array.from(byVehicleMap.values())
    .sort((a, b) => {
      const scoreA = a.leadsSubmitted * 10 + a.whatsappClicks * 3 + a.utmVisits;
      const scoreB = b.leadsSubmitted * 10 + b.whatsappClicks * 3 + b.utmVisits;
      return scoreB - scoreA;
    })
    .slice(0, 6);

  return {
    period,
    periodLabel,
    generatedAt: new Date(nowMs).toISOString(),
    totals: {
      utmVisits: totalVisits,
      whatsappClicks: totalWhatsapp,
      leadsSubmitted: totalLeads,
      uniqueChannels: byChannel.length,
    },
    byChannel,
    topVehicles,
    methodologyNote:
      'Somente acessos e ações reais com parâmetros UTM registrados no servidor. Cliques no WhatsApp são exibidos separadamente e nunca contados como leads confirmados.',
  };
}
