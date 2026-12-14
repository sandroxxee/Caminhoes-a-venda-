import type express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { TruckItem, UserRole } from '../types';
import { isValidListingId } from './listingsStore';

export type ListingMetricEventType = 'detail_view' | 'whatsapp_click';
export type ListingMetricsPeriod = '7d' | '30d' | 'all';

export interface ListingMetricEvent {
  id: string;
  truck_id: string;
  owner_user_id?: string;
  event_type: ListingMetricEventType;
  actor_hash: string;
  created_at: string;
}

export interface ListingMetricsStoreData {
  events: ListingMetricEvent[];
  updated_at: string;
}

export interface ListingMetricsPerTruck {
  truck_id: string;
  detail_views: number;
  whatsapp_clicks: number;
}

export interface ListingMetricsSummary {
  period: ListingMetricsPeriod;
  scope: 'portal' | 'owner';
  totalDetailViews: number;
  totalWhatsappClicks: number;
  whatsappClickRate: number;
  partnerLeadsCount: number;
  reportedSoldCount: number;
  byTruck: ListingMetricsPerTruck[];
  storage: 'local-server';
}

const MAX_METRIC_EVENTS = 10_000;
const DETAIL_VIEW_DEDUP_MS = 30 * 60 * 1000; // 30 minutes
const WHATSAPP_CLICK_DEDUP_MS = 5 * 60 * 1000; // 5 minutes

export function createEmptyListingMetricsStore(): ListingMetricsStoreData {
  return {
    events: [],
    updated_at: '',
  };
}

export function hashMetricActorKey(rawKey: string, salt = 'cv-metrics-v1'): string {
  return crypto
    .createHash('sha256')
    .update(`${salt}:${rawKey || 'anonymous'}`)
    .digest('hex')
    .slice(0, 24);
}

export function getDedupWindowMs(eventType: ListingMetricEventType): number {
  return eventType === 'detail_view' ? DETAIL_VIEW_DEDUP_MS : WHATSAPP_CLICK_DEDUP_MS;
}

export function isDuplicateMetricEvent(
  events: readonly ListingMetricEvent[],
  candidate: {
    truck_id: string;
    event_type: ListingMetricEventType;
    actor_hash: string;
    nowMs: number;
  }
): boolean {
  const windowMs = getDedupWindowMs(candidate.event_type);
  const cutoffMs = candidate.nowMs - windowMs;
  for (const ev of events) {
    const evMs = Date.parse(ev.created_at);
    if (!Number.isFinite(evMs)) continue;
    if (evMs < cutoffMs) {
      // Events are stored newest-first, so once older than cutoff we can stop scanning.
      break;
    }
    if (
      ev.truck_id === candidate.truck_id &&
      ev.event_type === candidate.event_type &&
      ev.actor_hash === candidate.actor_hash
    ) {
      return true;
    }
  }
  return false;
}

export function summarizeListingMetrics(
  events: readonly ListingMetricEvent[],
  options: {
    period: ListingMetricsPeriod;
    scope: 'portal' | 'owner';
    allowedTruckIds?: ReadonlySet<string>;
    partnerLeadsCount?: number;
    reportedSoldCount?: number;
    nowMs?: number;
  }
): ListingMetricsSummary {
  const nowMs = options.nowMs ?? Date.now();
  const periodDays = options.period === '7d' ? 7 : options.period === '30d' ? 30 : null;
  const cutoffMs = periodDays !== null ? nowMs - periodDays * 24 * 60 * 60 * 1000 : null;

  let totalDetailViews = 0;
  let totalWhatsappClicks = 0;
  const perTruck = new Map<string, { detail_views: number; whatsapp_clicks: number }>();

  for (const ev of events) {
    if (options.scope === 'owner') {
      if (!options.allowedTruckIds || !options.allowedTruckIds.has(ev.truck_id)) {
        continue;
      }
    }
    if (cutoffMs !== null) {
      const ts = Date.parse(ev.created_at);
      if (!Number.isFinite(ts) || ts < cutoffMs) continue;
    }
    const bucket = perTruck.get(ev.truck_id) || { detail_views: 0, whatsapp_clicks: 0 };
    if (ev.event_type === 'detail_view') {
      totalDetailViews += 1;
      bucket.detail_views += 1;
    } else if (ev.event_type === 'whatsapp_click') {
      totalWhatsappClicks += 1;
      bucket.whatsapp_clicks += 1;
    }
    perTruck.set(ev.truck_id, bucket);
  }

  const byTruck: ListingMetricsPerTruck[] = Array.from(perTruck.entries())
    .map(([truck_id, counts]) => ({
      truck_id,
      detail_views: counts.detail_views,
      whatsapp_clicks: counts.whatsapp_clicks,
    }))
    .sort((a, b) => b.detail_views + b.whatsapp_clicks * 3 - (a.detail_views + a.whatsapp_clicks * 3));

  const whatsappClickRate =
    totalDetailViews > 0 ? Math.round((totalWhatsappClicks / totalDetailViews) * 1000) / 10 : 0;

  return {
    period: options.period,
    scope: options.scope,
    totalDetailViews,
    totalWhatsappClicks,
    whatsappClickRate,
    partnerLeadsCount: options.partnerLeadsCount ?? 0,
    reportedSoldCount: options.reportedSoldCount ?? 0,
    byTruck,
    storage: 'local-server',
  };
}

export class ListingMetricsStore {
  private readonly filePath: string;
  private state: ListingMetricsStoreData = createEmptyListingMetricsStore();
  private loaded = false;

  constructor(private readonly dataDir: string) {
    this.filePath = path.resolve(dataDir, 'listing-metrics.json');
  }

  async ensureLoaded(): Promise<ListingMetricsStoreData> {
    if (this.loaded) return this.state;
    try {
      const raw = await fs.readFile(this.filePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<ListingMetricsStoreData>;
      this.state = {
        events: Array.isArray(parsed?.events) ? parsed.events.slice(0, MAX_METRIC_EVENTS) : [],
        updated_at: typeof parsed?.updated_at === 'string' ? parsed.updated_at : '',
      };
    } catch {
      this.state = createEmptyListingMetricsStore();
    }
    this.loaded = true;
    return this.state;
  }

  private async save(): Promise<void> {
    await fs.mkdir(path.dirname(this.filePath), { recursive: true });
    const tmpFile = `${this.filePath}.${process.pid}.${Date.now()}.tmp`;
    await fs.writeFile(tmpFile, JSON.stringify(this.state, null, 2), 'utf8');
    await fs.rename(tmpFile, this.filePath);
  }

  async recordEvent(input: {
    truck_id: string;
    owner_user_id?: string;
    event_type: ListingMetricEventType;
    actor_hash: string;
    nowMs?: number;
  }): Promise<{ recorded: boolean; deduplicated: boolean; event?: ListingMetricEvent }> {
    await this.ensureLoaded();
    const nowMs = input.nowMs ?? Date.now();
    if (
      isDuplicateMetricEvent(this.state.events, {
        truck_id: input.truck_id,
        event_type: input.event_type,
        actor_hash: input.actor_hash,
        nowMs,
      })
    ) {
      return { recorded: false, deduplicated: true };
    }

    const event: ListingMetricEvent = {
      id: `mev-${nowMs}-${crypto.randomBytes(3).toString('hex')}`,
      truck_id: input.truck_id,
      owner_user_id: input.owner_user_id,
      event_type: input.event_type,
      actor_hash: input.actor_hash,
      created_at: new Date(nowMs).toISOString(),
    };
    this.state.events.unshift(event);
    if (this.state.events.length > MAX_METRIC_EVENTS) {
      this.state.events.length = MAX_METRIC_EVENTS;
    }
    this.state.updated_at = event.created_at;
    await this.save();
    return { recorded: true, deduplicated: false, event };
  }

  async getEvents(): Promise<ListingMetricEvent[]> {
    await this.ensureLoaded();
    return this.state.events;
  }
}

export interface RegisterListingMetricsRoutesDeps {
  dataDir: string;
  store?: ListingMetricsStore;
  sessionSalt?: string;
  requireAuthenticated: express.RequestHandler;
  verifyAuth: (req: express.Request) => { uid: string; role: UserRole } | null;
  getCatalog: () => Promise<TruckItem[]>;
  countPartnerLeads?: (options: {
    scope: 'portal' | 'owner';
    ownerUid?: string;
    period: ListingMetricsPeriod;
  }) => Promise<number>;
}

export function registerListingMetricsRoutes(
  app: express.Express,
  deps: RegisterListingMetricsRoutesDeps
): void {
  const store = deps.store || new ListingMetricsStore(deps.dataDir);
  const ipBuckets = new Map<string, { count: number; resetAt: number }>();

  function allowEventRate(ipKey: string): boolean {
    const now = Date.now();
    const existing = ipBuckets.get(ipKey);
    if (!existing || existing.resetAt <= now) {
      ipBuckets.set(ipKey, { count: 1, resetAt: now + 60_000 });
      return true;
    }
    if (existing.count >= 120) return false;
    existing.count += 1;
    return true;
  }

  // Public telemetry ingestion with validation, rate limiting, and time-window deduplication
  app.post('/api/metrics/listing-event', async (req, res) => {
    const ipKey = String(req.ip || req.socket.remoteAddress || 'unknown');
    if (!allowEventRate(ipKey)) {
      return res.status(429).json({ ok: false, error: 'Limite de eventos por minuto excedido.' });
    }

    const truckId = typeof req.body?.truckId === 'string' ? req.body.truckId.trim() : '';
    const eventType = typeof req.body?.eventType === 'string' ? req.body.eventType.trim() : '';
    if (!isValidListingId(truckId)) {
      return res.status(400).json({ ok: false, error: 'Identificador do anúncio inválido.' });
    }
    if (eventType !== 'detail_view' && eventType !== 'whatsapp_click') {
      return res.status(400).json({ ok: false, error: 'Tipo de evento inválido.' });
    }

    try {
      const catalog = await deps.getCatalog();
      const target = catalog.find((t) => t.id === truckId);
      if (!target) {
        return res.status(404).json({ ok: false, error: 'Anúncio não encontrado.' });
      }

      const auth = deps.verifyAuth(req);
      const rawActor = auth?.uid
        ? `uid:${auth.uid}`
        : `ip:${ipKey}|ua:${String(req.headers['user-agent'] || '').slice(0, 80)}`;
      const actorHash = hashMetricActorKey(rawActor, deps.sessionSalt || 'cv-metrics-v1');

      const result = await store.recordEvent({
        truck_id: target.id,
        owner_user_id: target.user_id,
        event_type: eventType,
        actor_hash: actorHash,
      });

      return res.json({
        ok: true,
        recorded: result.recorded,
        deduplicated: result.deduplicated,
      });
    } catch (err: any) {
      return res.status(500).json({
        ok: false,
        error: err?.message || 'Erro ao registrar evento de métrica.',
      });
    }
  });

  // Authenticated summary with strict admin vs owner scoping
  app.get('/api/metrics/summary', deps.requireAuthenticated, async (req, res) => {
    const auth = deps.verifyAuth(req);
    if (!auth) {
      return res.status(401).json({ ok: false, error: 'Sessão inválida ou expirada.' });
    }

    const rawPeriod = typeof req.query.period === 'string' ? req.query.period.trim() : '30d';
    const period: ListingMetricsPeriod =
      rawPeriod === '7d' || rawPeriod === 'all' ? rawPeriod : '30d';

    try {
      const [events, catalog] = await Promise.all([store.getEvents(), deps.getCatalog()]);
      const isAdmin = auth.role === 'admin';
      const scope: 'portal' | 'owner' = isAdmin ? 'portal' : 'owner';

      const scopedTrucks = isAdmin
        ? catalog
        : catalog.filter((t) => t && t.user_id === auth.uid);
      const allowedTruckIds = isAdmin
        ? undefined
        : new Set(scopedTrucks.map((t) => t.id));
      const reportedSoldCount = scopedTrucks.filter((t) => Boolean(t.vendido)).length;

      const partnerLeadsCount = deps.countPartnerLeads
        ? await deps.countPartnerLeads({ scope, ownerUid: auth.uid, period }).catch(() => 0)
        : 0;

      const summary = summarizeListingMetrics(events, {
        period,
        scope,
        allowedTruckIds,
        partnerLeadsCount,
        reportedSoldCount,
      });

      return res.json({ ok: true, summary });
    } catch (err: any) {
      return res.status(500).json({
        ok: false,
        error: err?.message || 'Erro ao calcular resumo de métricas.',
      });
    }
  });
}
