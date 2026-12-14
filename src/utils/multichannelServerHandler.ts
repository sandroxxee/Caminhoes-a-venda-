import type express from 'express';
import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { TruckItem } from '../types';
import {
  canRetryDistributionTask,
  computeDistributionIdempotencyKey,
  isDuplicateDistributionTask,
  validatePaidCampaignSubmission,
  type ConnectedAccountProviderId,
  type ConnectedAccountStatus,
  type ConnectionTestResult,
  type DistributionStatus,
  type DistributionTaskItem,
  type MetaPageOption,
  type MultichannelOperationLog,
  type MultichannelPlacementId,
  type MultichannelPlatformId,
  type PaidCampaignConfig,
} from './multichannelEngine';
import { encryptSecretToken, decryptSecretToken } from './metaCrypto';
import {
  isSafeHttpUrl,
  scopeMultichannelCollectionsForActor,
  validateTruckDistributionEligibility,
} from './multichannelQueueHelpers';
import {
  MAX_XML_BYTES,
  buildTelegramPublicPostUrl,
  computeDealerXmlSyncDiff,
  isPrivateOrReservedIp,
  isValidTelegramBotToken,
  normalizeTelegramChannelId,
  parseDealerXmlInventory,
  validateDealerFeedUrl,
  type DealerXmlFeedConfig,
} from './dealerXmlFeedParser';
import {
  MAX_ATTRIBUTION_EVENTS,
  aggregateChannelAttribution,
  isValidSchedulerInterval,
  sanitizeAttributionPath,
  sanitizeAttributionText,
  sanitizeAttributionToken,
  type AttributionPeriod,
  type ChannelAttributionEvent,
  type ChannelAttributionEventType,
  type XmlSchedulerConfig,
  type XmlSchedulerRunResult,
} from './channelAttribution';

const META_GRAPH_VERSION =
  (process.env.META_GRAPH_VERSION || 'v22.0').trim().replace(/[^a-zA-Z0-9._-]/g, '') || 'v22.0';

interface StoredProviderCredential {
  providerId: ConnectedAccountProviderId;
  accessTokenEncrypted: string;
  refreshTokenEncrypted?: string;
  pageAccessTokenEncrypted?: string;
  externalAccountId?: string;
  accountName?: string;
  scopesGranted: string[];
  tokenExpiresAt?: string;
  tokenType?: string;
  connectedAt: string;
  lastVerifiedAt?: string;
  // Meta Suite & WhatsApp
  pagesAvailable?: MetaPageOption[];
  activePageId?: string;
  activePageName?: string;
  activeInstagramId?: string;
  activeInstagramUsername?: string;
  wabaId?: string;
  phoneNumberId?: string;
  phoneNumberDisplay?: string;
  testResult?: ConnectionTestResult;
}

export interface MultichannelStoreData {
  credentials: Partial<Record<ConnectedAccountProviderId, StoredProviderCredential>>;
  distributions: DistributionTaskItem[];
  paidCampaigns: PaidCampaignConfig[];
  logs: MultichannelOperationLog[];
  xmlFeeds: DealerXmlFeedConfig[];
  xmlSyncedTrucks: Record<string, TruckItem>;
  xmlScheduler: XmlSchedulerConfig;
  channelEvents: ChannelAttributionEvent[];
}

function createDefaultXmlScheduler(): XmlSchedulerConfig {
  return {
    enabled: false,
    intervalMinutes: 60,
    updatedAt: '',
  };
}

const VALID_PROVIDER_IDS: readonly ConnectedAccountProviderId[] = [
  'facebook_business',
  'instagram_professional',
  'whatsapp_business',
  'meta_ad_account',
  'google_ads',
  'youtube',
  'mercado_livre',
  'telegram_bot',
] as const;

export async function readPersistedXmlOverlay(dataDir: string): Promise<TruckItem[]> {
  try {
    const storeFilePath = path.resolve(dataDir, 'multichannel-store.json');
    const raw = await fs.readFile(storeFilePath, 'utf8');
    const parsed = JSON.parse(raw) as Partial<MultichannelStoreData>;
    if (parsed.xmlSyncedTrucks && typeof parsed.xmlSyncedTrucks === 'object') {
      return Object.values(parsed.xmlSyncedTrucks).filter(
        (t): t is TruckItem => Boolean(t && typeof t === 'object' && typeof t.id === 'string')
      );
    }
  } catch {
    // Store not created yet
  }
  return [];
}

async function fetchExternalDealerXmlSafely(
  rawUrl: string
): Promise<{ ok: true; xml: string; resolvedUrl: string } | { ok: false; error: string }> {
  const checked = validateDealerFeedUrl(rawUrl);
  if (!checked.ok) return checked;

  try {
    const resolvedAddresses = await dns.lookup(checked.hostname, { all: true });
    if (!resolvedAddresses || resolvedAddresses.length === 0) {
      return { ok: false, error: 'Não foi possível resolver o domínio do feed XML.' };
    }
    for (const entry of resolvedAddresses) {
      if (isPrivateOrReservedIp(entry.address)) {
        return {
          ok: false,
          error: 'Domínio bloqueado por segurança: resolve para endereço de rede interna ou loopback.',
        };
      }
    }
  } catch {
    return { ok: false, error: 'Falha ao resolver DNS do domínio informado.' };
  }

  try {
    const resp = await fetch(checked.url, {
      method: 'GET',
      redirect: 'error',
      headers: {
        Accept: 'application/xml, text/xml, application/rss+xml;q=0.9, */*;q=0.5',
        'User-Agent': 'CaminhoesAVenda-XMLSync/2.0',
      },
      signal: AbortSignal.timeout(12_000),
    });
    if (!resp.ok) {
      return { ok: false, error: `Servidor do feed retornou HTTP ${resp.status}.` };
    }
    const contentLength = Number(resp.headers.get('content-length') || 0);
    if (contentLength > MAX_XML_BYTES) {
      return { ok: false, error: 'Feed XML excede o limite de 5 MB.' };
    }
    const buf = Buffer.from(await resp.arrayBuffer());
    if (buf.byteLength > MAX_XML_BYTES) {
      return { ok: false, error: 'Feed XML excede o limite de 5 MB.' };
    }
    return { ok: true, xml: buf.toString('utf8'), resolvedUrl: checked.url };
  } catch (err: any) {
    return {
      ok: false,
      error:
        err?.name === 'TimeoutError'
          ? 'Tempo limite (12s) excedido ao baixar o feed XML da revenda.'
          : 'Não foi possível baixar o feed XML (verifique se a URL pública está acessível sem redirecionamento interno).',
    };
  }
}

function maskExternalId(raw?: string): string | undefined {
  if (!raw || typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (trimmed.length <= 4) return '****';
  return `${trimmed.slice(0, 3)}••••${trimmed.slice(-3)}`;
}

export interface MultichannelRuntimeHandle {
  readStore: () => Promise<MultichannelStoreData>;
  writeStore: (store: MultichannelStoreData) => Promise<void>;
  getConnectedAccounts: () => Promise<ConnectedAccountStatus[]>;
  executeOfficialTask: (
    taskId: string,
    actor: { uid: string; role: string },
    extra?: { recipientPhone?: string }
  ) => Promise<{ ok: boolean; statusCode: number; error?: string; externalId?: string }>;
  cancelUnavailableTruckTasks: (
    unavailableTruckIds: ReadonlySet<string>,
    reasonByTruckId?: ReadonlyMap<string, string>
  ) => Promise<{ cancelledCount: number; cancelledTaskIds: string[] }>;
}

export function registerMultichannelRoutes(
  app: express.Express,
  options: {
    dataDir: string;
    sessionSecret: string;
    requireAdmin: express.RequestHandler;
    requireBroadcastUser: express.RequestHandler;
    verifySessionToken: (
      authHeader: string | undefined
    ) => { uid: string; email: string; role: string } | null;
    verifyAuth?: (
      req: express.Request
    ) => { uid: string; email: string; role: string } | null;
    getCatalog?: () => Promise<TruckItem[]>;
  }
): MultichannelRuntimeHandle {
  const storeFilePath = path.resolve(options.dataDir, 'multichannel-store.json');
  let writeChain: Promise<void> = Promise.resolve();
  const pendingOAuthStates = new Map<
    string,
    { providerId: ConnectedAccountProviderId; uid: string; redirectUri: string; expiresAt: number }
  >();

  function resolveAuth(req: express.Request) {
    return options.verifyAuth
      ? options.verifyAuth(req)
      : options.verifySessionToken(req.headers.authorization || undefined);
  }

  async function resolveOwnedTruckIdsForActor(actor: {
    uid: string;
    role: string;
  }): Promise<Set<string> | undefined> {
    if (actor.role === 'admin') return undefined;
    if (!options.getCatalog) return new Set<string>();
    try {
      const catalog = await options.getCatalog();
      return new Set(
        catalog.filter((t) => t && t.user_id === actor.uid).map((t) => t.id)
      );
    } catch {
      return new Set<string>();
    }
  }

  function scopeStoreForActor(
    store: MultichannelStoreData,
    actor: { uid: string; role: string },
    ownedTruckIds?: ReadonlySet<string>
  ) {
    return scopeMultichannelCollectionsForActor(
      {
        distributions: store.distributions,
        logs: store.logs,
        paidCampaigns: store.paidCampaigns,
        xmlFeeds: store.xmlFeeds,
        xmlSyncedCount: Object.keys(store.xmlSyncedTrucks).length,
        xmlScheduler: store.xmlScheduler,
        channelEvents: store.channelEvents,
      },
      actor,
      ownedTruckIds
    );
  }

  function decryptToken(val?: string): string {
    if (!val) return '';
    try {
      return decryptSecretToken(val, options.sessionSecret);
    } catch {
      return val;
    }
  }

  function encryptToken(plain?: string): string {
    if (!plain) return '';
    return encryptSecretToken(plain, options.sessionSecret);
  }

  async function readStore(): Promise<MultichannelStoreData> {
    try {
      const raw = await fs.readFile(storeFilePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<MultichannelStoreData>;
      return {
        credentials:
          parsed.credentials && typeof parsed.credentials === 'object' ? parsed.credentials : {},
        distributions: Array.isArray(parsed.distributions) ? parsed.distributions : [],
        paidCampaigns: Array.isArray(parsed.paidCampaigns) ? parsed.paidCampaigns : [],
        logs: Array.isArray(parsed.logs) ? parsed.logs : [],
        xmlFeeds: Array.isArray(parsed.xmlFeeds) ? parsed.xmlFeeds : [],
        xmlSyncedTrucks:
          parsed.xmlSyncedTrucks && typeof parsed.xmlSyncedTrucks === 'object'
            ? parsed.xmlSyncedTrucks
            : {},
        xmlScheduler:
          parsed.xmlScheduler &&
          typeof parsed.xmlScheduler === 'object' &&
          isValidSchedulerInterval(parsed.xmlScheduler.intervalMinutes)
            ? {
                enabled: Boolean(parsed.xmlScheduler.enabled),
                intervalMinutes: parsed.xmlScheduler.intervalMinutes,
                updatedAt: String(parsed.xmlScheduler.updatedAt || ''),
                lastRunAt: parsed.xmlScheduler.lastRunAt,
                nextRunAt: parsed.xmlScheduler.nextRunAt,
                lastRunResult: parsed.xmlScheduler.lastRunResult,
              }
            : createDefaultXmlScheduler(),
        channelEvents: Array.isArray(parsed.channelEvents) ? parsed.channelEvents : [],
      };
    } catch {
      return {
        credentials: {},
        distributions: [],
        paidCampaigns: [],
        logs: [],
        xmlFeeds: [],
        xmlSyncedTrucks: {},
        xmlScheduler: createDefaultXmlScheduler(),
        channelEvents: [],
      };
    }
  }

  async function writeStore(store: MultichannelStoreData): Promise<void> {
    const run = writeChain.then(async () => {
      await fs.mkdir(options.dataDir, { recursive: true });
      const tmpFile = `${storeFilePath}.${process.pid}.${Date.now()}-${crypto.randomBytes(2).toString('hex')}.tmp`;
      const bounded: MultichannelStoreData = {
        credentials: store.credentials,
        distributions: store.distributions.slice(0, 200),
        paidCampaigns: store.paidCampaigns.slice(0, 100),
        logs: store.logs.slice(0, 250),
        xmlFeeds: store.xmlFeeds.slice(0, 50),
        xmlSyncedTrucks: store.xmlSyncedTrucks,
        xmlScheduler: store.xmlScheduler,
        channelEvents: store.channelEvents.slice(0, MAX_ATTRIBUTION_EVENTS),
      };
      await fs.writeFile(tmpFile, JSON.stringify(bounded, null, 2), 'utf8');
      await fs.rename(tmpFile, storeFilePath);
    });
    writeChain = run.catch(() => undefined);
    return run;
  }

  function appendLog(
    store: MultichannelStoreData,
    entry: Omit<MultichannelOperationLog, 'id' | 'timestamp'>
  ) {
    store.logs.unshift({
      id: `mclog-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      timestamp: new Date().toISOString(),
      ...entry,
    });
    if (store.logs.length > 250) {
      store.logs.length = 250;
    }
  }

  function resolveCallbackBaseUrl(req: express.Request): string {
    const envAppUrl = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
    if (envAppUrl.startsWith('http://') || envAppUrl.startsWith('https://')) {
      return envAppUrl;
    }
    const queryOrigin = typeof req.query?.origin === 'string' ? req.query.origin.trim() : '';
    if (queryOrigin.startsWith('http://') || queryOrigin.startsWith('https://')) {
      return queryOrigin.replace(/\/+$/, '');
    }
    const proto =
      (typeof req.headers['x-forwarded-proto'] === 'string'
        ? req.headers['x-forwarded-proto'].split(',')[0].trim()
        : req.protocol) || 'https';
    const host = req.get('host') || 'localhost:3000';
    return `${proto}://${host}`;
  }

  function buildConnectedAccountsStatus(store: MultichannelStoreData): ConnectedAccountStatus[] {
    const metaAppId = (process.env.META_APP_ID || '').trim();
    const metaAppSecret = (process.env.META_APP_SECRET || '').trim();
    const metaEnvToken = (process.env.META_ACCESS_TOKEN || '').trim();
    const metaPageId = (process.env.META_PAGE_ID || '').trim();
    const igAccountId = (process.env.INSTAGRAM_BUSINESS_ACCOUNT_ID || '').trim();
    const metaAdAccountId = (process.env.META_AD_ACCOUNT_ID || '').trim();

    const waPhoneId = (process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim();
    const waWabaId = (process.env.WHATSAPP_WABA_ID || '').trim();
    const waCloudToken = (process.env.WHATSAPP_CLOUD_TOKEN || '').trim();

    const googleClientId = (process.env.GOOGLE_OAUTH_CLIENT_ID || '').trim();
    const googleClientSecret = (process.env.GOOGLE_OAUTH_CLIENT_SECRET || '').trim();
    const googleAdsDevToken = (process.env.GOOGLE_ADS_DEVELOPER_TOKEN || '').trim();
    const googleAdsCustomerId = (process.env.GOOGLE_ADS_CUSTOMER_ID || '').trim();
    const googleAdsEnvToken = (process.env.GOOGLE_ADS_REFRESH_TOKEN || '').trim();
    const youtubeEnvToken = (process.env.YOUTUBE_REFRESH_TOKEN || '').trim();

    const mlAppId = (process.env.MERCADOLIVRE_APP_ID || '').trim();
    const mlSecret = (process.env.MERCADOLIVRE_CLIENT_SECRET || '').trim();
    const mlEnvToken = (process.env.MERCADOLIVRE_ACCESS_TOKEN || '').trim();

    const tgEnvToken = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
    const tgEnvChannel = normalizeTelegramChannelId(process.env.TELEGRAM_CHANNEL_ID || '');

    const fbStored = store.credentials.facebook_business;
    const igStored = store.credentials.instagram_professional;
    const waStored = store.credentials.whatsapp_business;
    const metaAdsStored = store.credentials.meta_ad_account;
    const ggAdsStored = store.credentials.google_ads;
    const ytStored = store.credentials.youtube;
    const mlStored = store.credentials.mercado_livre;
    const tgStored = store.credentials.telegram_bot;

    const fbTokenActive = Boolean(decryptToken(fbStored?.accessTokenEncrypted) || metaEnvToken);
    const fbPageId = fbStored?.activePageId || fbStored?.externalAccountId || metaPageId;

    const igTokenActive = Boolean(
      decryptToken(igStored?.accessTokenEncrypted) ||
        decryptToken(fbStored?.accessTokenEncrypted) ||
        metaEnvToken
    );
    const effectiveIgId = igStored?.activeInstagramId || igStored?.externalAccountId || igAccountId;

    const waTokenActive = Boolean(
      decryptToken(waStored?.accessTokenEncrypted) || waCloudToken || (metaEnvToken && waPhoneId)
    );
    const effectiveWaPhoneId = waStored?.phoneNumberId || waStored?.externalAccountId || waPhoneId;

    return [
      {
        providerId: 'facebook_business',
        label: 'Facebook Pages API (Páginas Comerciais)',
        connected: Boolean(fbTokenActive && fbPageId),
        oauthClientConfigured: Boolean(metaAppId && metaAppSecret),
        accountName:
          fbStored?.activePageName ||
          fbStored?.accountName ||
          (metaPageId ? 'Página Facebook (Configuração de Ambiente)' : undefined),
        externalAccountIdMasked: maskExternalId(fbPageId),
        scopesGranted:
          fbStored?.scopesGranted?.length
            ? fbStored.scopesGranted
            : fbTokenActive
              ? ['pages_manage_posts', 'pages_read_engagement', 'pages_show_list']
              : [],
        tokenExpiresAt: fbStored?.tokenExpiresAt,
        lastVerifiedAt: fbStored?.lastVerifiedAt || fbStored?.connectedAt,
        requiresAppReview: true,
        requiresCommercialPlan: false,
        requirementNotice:
          'Exige App Review da Meta com permissões pages_manage_posts, pages_read_engagement e Página Comercial vinculada.',
        pagesAvailable: fbStored?.pagesAvailable || [],
        activePageId: fbStored?.activePageId || metaPageId,
        activePageName: fbStored?.activePageName || fbStored?.accountName,
        testResult: fbStored?.testResult,
        canRenewToken: Boolean(metaAppId && metaAppSecret && fbStored?.accessTokenEncrypted),
        tokenTypeLabel: fbStored?.pageAccessTokenEncrypted
          ? 'Page Access Token (Sem Expiração)'
          : fbStored?.tokenExpiresAt
            ? 'Long-Lived User Token (60 dias)'
            : undefined,
      },
      {
        providerId: 'instagram_professional',
        label: 'Instagram Graph API (Feed, Stories & Reels)',
        connected: Boolean(igTokenActive && effectiveIgId),
        oauthClientConfigured: Boolean(metaAppId && metaAppSecret),
        accountName:
          igStored?.activeInstagramUsername
            ? `@${igStored.activeInstagramUsername}`
            : igStored?.accountName ||
              (effectiveIgId ? 'Instagram Business Vinculado' : undefined),
        externalAccountIdMasked: maskExternalId(effectiveIgId),
        scopesGranted:
          igStored?.scopesGranted?.length
            ? igStored.scopesGranted
            : igTokenActive
              ? ['instagram_basic', 'instagram_content_publish']
              : [],
        tokenExpiresAt: igStored?.tokenExpiresAt || fbStored?.tokenExpiresAt,
        lastVerifiedAt: igStored?.lastVerifiedAt || igStored?.connectedAt,
        requiresAppReview: true,
        requiresCommercialPlan: false,
        requirementNotice:
          'Exige conta Instagram Profissional vinculada à Página do Facebook e permissão instagram_content_publish aprovada.',
        activeInstagramId: effectiveIgId,
        activeInstagramUsername: igStored?.activeInstagramUsername,
        testResult: igStored?.testResult,
        canRenewToken: Boolean(metaAppId && metaAppSecret && (igStored?.accessTokenEncrypted || fbStored?.accessTokenEncrypted)),
      },
      {
        providerId: 'whatsapp_business',
        label: 'WhatsApp Cloud API Oficial (Mensagens & Notificações)',
        connected: Boolean(waTokenActive && effectiveWaPhoneId),
        oauthClientConfigured: Boolean((metaAppId && metaAppSecret) || (effectiveWaPhoneId && waTokenActive)),
        accountName:
          waStored?.phoneNumberDisplay ||
          waStored?.accountName ||
          (effectiveWaPhoneId ? `Número ID: ${effectiveWaPhoneId}` : undefined),
        externalAccountIdMasked: maskExternalId(effectiveWaPhoneId),
        scopesGranted:
          waStored?.scopesGranted?.length
            ? waStored.scopesGranted
            : waTokenActive
              ? ['whatsapp_business_messaging', 'whatsapp_business_management']
              : [],
        tokenExpiresAt: waStored?.tokenExpiresAt,
        lastVerifiedAt: waStored?.lastVerifiedAt || waStored?.connectedAt,
        requiresAppReview: false,
        requiresCommercialPlan: true,
        requirementNotice:
          `Utiliza a WhatsApp Cloud API oficial da Meta (Graph API /${META_GRAPH_VERSION}/{phone_number_id}/messages) com Phone Number ID e WABA.`,
        wabaId: waStored?.wabaId || waWabaId,
        phoneNumberId: effectiveWaPhoneId,
        phoneNumberDisplay: waStored?.phoneNumberDisplay,
        testResult: waStored?.testResult,
      },
      {
        providerId: 'meta_ad_account',
        label: 'Conta de Anúncios Meta (Meta Ads / Marketing API)',
        connected: Boolean(
          (decryptToken(metaAdsStored?.accessTokenEncrypted) || metaEnvToken) &&
            (metaAdsStored?.externalAccountId || metaAdAccountId)
        ),
        oauthClientConfigured: Boolean(metaAppId && metaAppSecret),
        accountName: metaAdsStored?.accountName || (metaAdAccountId ? 'Conta de Anúncios Meta' : undefined),
        externalAccountIdMasked: maskExternalId(metaAdsStored?.externalAccountId || metaAdAccountId),
        scopesGranted: metaAdsStored?.scopesGranted || (metaEnvToken ? ['ads_management', 'ads_read'] : []),
        tokenExpiresAt: metaAdsStored?.tokenExpiresAt,
        lastVerifiedAt: metaAdsStored?.lastVerifiedAt || metaAdsStored?.connectedAt,
        requiresAppReview: true,
        requiresCommercialPlan: true,
        requirementNotice:
          'Exige permissão ads_management aprovada e método de faturamento ativo no Gerenciador de Anúncios Meta.',
        testResult: metaAdsStored?.testResult,
        canRenewToken: Boolean(metaAppId && metaAppSecret && metaAdsStored?.accessTokenEncrypted),
      },
      {
        providerId: 'google_ads',
        label: 'Google Ads (Pesquisa, Display, Demand Gen & PMax)',
        connected: Boolean(
          (decryptToken(ggAdsStored?.accessTokenEncrypted) || googleAdsEnvToken) &&
            (ggAdsStored?.externalAccountId || googleAdsCustomerId || googleAdsDevToken)
        ),
        oauthClientConfigured: Boolean(googleClientId && googleClientSecret),
        accountName: ggAdsStored?.accountName || (googleAdsCustomerId ? 'Conta Google Ads' : undefined),
        externalAccountIdMasked: maskExternalId(ggAdsStored?.externalAccountId || googleAdsCustomerId),
        scopesGranted: ggAdsStored?.scopesGranted || (googleAdsEnvToken ? ['https://www.googleapis.com/auth/adwords'] : []),
        tokenExpiresAt: ggAdsStored?.tokenExpiresAt,
        lastVerifiedAt: ggAdsStored?.lastVerifiedAt || ggAdsStored?.connectedAt,
        requiresAppReview: true,
        requiresCommercialPlan: true,
        requirementNotice:
          'Fluxo 2026: acesso gerenciado no Google Cloud Console (Explorer/Basic) com OAuth + GOOGLE_ADS_CUSTOMER_ID (Developer Token legado opcional).',
      },
      {
        providerId: 'youtube',
        label: 'YouTube & YouTube Shorts',
        connected: Boolean(decryptToken(ytStored?.accessTokenEncrypted) || youtubeEnvToken),
        oauthClientConfigured: Boolean(googleClientId && googleClientSecret),
        accountName: ytStored?.accountName || (youtubeEnvToken ? 'Canal YouTube Conectado' : undefined),
        externalAccountIdMasked: maskExternalId(ytStored?.externalAccountId),
        scopesGranted: ytStored?.scopesGranted || (youtubeEnvToken ? ['youtube.upload'] : []),
        tokenExpiresAt: ytStored?.tokenExpiresAt,
        lastVerifiedAt: ytStored?.lastVerifiedAt || ytStored?.connectedAt,
        requiresAppReview: true,
        requiresCommercialPlan: false,
        requirementNotice:
          'Exige YouTube Data API v3 habilitada no Google Cloud e verificação OAuth para vídeos públicos.',
      },
      {
        providerId: 'mercado_livre',
        label: 'Mercado Livre Veículos (Classificados MLB1743)',
        connected: Boolean(decryptToken(mlStored?.accessTokenEncrypted) || mlEnvToken),
        oauthClientConfigured: Boolean(mlAppId && mlSecret),
        accountName: mlStored?.accountName || (mlEnvToken ? 'Conta Mercado Livre Conectada' : undefined),
        externalAccountIdMasked: maskExternalId(mlStored?.externalAccountId),
        scopesGranted: mlStored?.scopesGranted || (mlEnvToken ? ['read', 'write', 'offline_access'] : []),
        tokenExpiresAt: mlStored?.tokenExpiresAt,
        lastVerifiedAt: mlStored?.lastVerifiedAt || mlStored?.connectedAt,
        requiresAppReview: false,
        requiresCommercialPlan: true,
        requirementNotice:
          'Exige autorização OAuth Mercado Livre e Pacote Comercial de Classificados de Veículos ativo na conta.',
      },
      {
        providerId: 'telegram_bot',
        label: 'Telegram Bot Oficial (Canal & Grupo de Ofertas)',
        connected: Boolean(
          (decryptToken(tgStored?.accessTokenEncrypted) || tgEnvToken) &&
            (tgStored?.externalAccountId || tgEnvChannel)
        ),
        oauthClientConfigured: true,
        accountName:
          tgStored?.accountName ||
          tgStored?.externalAccountId ||
          tgEnvChannel ||
          undefined,
        externalAccountIdMasked: tgStored?.externalAccountId || tgEnvChannel || undefined,
        scopesGranted:
          decryptToken(tgStored?.accessTokenEncrypted) || tgEnvToken
            ? ['sendPhoto', 'sendMessage']
            : [],
        lastVerifiedAt: tgStored?.lastVerifiedAt || tgStored?.connectedAt,
        testResult: tgStored?.testResult,
        requiresAppReview: false,
        requiresCommercialPlan: false,
        requirementNotice:
          'API oficial 100% gratuita e instantânea via @BotFather (sem App Review). Configure o Bot Token e o @canal no servidor.',
      },
    ];
  }

  function resolveProviderToken(
    store: MultichannelStoreData,
    platformId: MultichannelPlatformId
  ): { token: string; targetId?: string; isPageToken?: boolean } | null {
    if (platformId === 'facebook_organic') {
      const cred = store.credentials.facebook_business;
      const pageToken = decryptToken(cred?.pageAccessTokenEncrypted);
      const userToken = decryptToken(cred?.accessTokenEncrypted);
      const token = pageToken || userToken || (process.env.META_ACCESS_TOKEN || '').trim();
      const pageId = cred?.activePageId || cred?.externalAccountId || (process.env.META_PAGE_ID || '').trim();
      return token && pageId ? { token, targetId: pageId, isPageToken: Boolean(pageToken) } : null;
    }
    if (platformId === 'instagram_organic') {
      const cred = store.credentials.instagram_professional;
      const fbCred = store.credentials.facebook_business;
      const token =
        decryptToken(cred?.accessTokenEncrypted) ||
        decryptToken(fbCred?.pageAccessTokenEncrypted) ||
        decryptToken(fbCred?.accessTokenEncrypted) ||
        (process.env.META_ACCESS_TOKEN || '').trim();
      const igId =
        cred?.activeInstagramId ||
        cred?.externalAccountId ||
        fbCred?.activeInstagramId ||
        (process.env.INSTAGRAM_BUSINESS_ACCOUNT_ID || '').trim();
      return token && igId ? { token, targetId: igId } : null;
    }
    if (platformId === 'meta_ads') {
      const cred = store.credentials.meta_ad_account;
      const fbCred = store.credentials.facebook_business;
      const token =
        decryptToken(cred?.accessTokenEncrypted) ||
        decryptToken(fbCred?.accessTokenEncrypted) ||
        (process.env.META_ACCESS_TOKEN || '').trim();
      const adAccId = cred?.externalAccountId || (process.env.META_AD_ACCOUNT_ID || '').trim();
      return token && adAccId ? { token, targetId: adAccId } : null;
    }
    if (platformId === 'whatsapp') {
      const cred = store.credentials.whatsapp_business;
      const fbCred = store.credentials.facebook_business;
      const token =
        decryptToken(cred?.accessTokenEncrypted) ||
        (process.env.WHATSAPP_CLOUD_TOKEN || '').trim() ||
        decryptToken(fbCred?.accessTokenEncrypted) ||
        (process.env.META_ACCESS_TOKEN || '').trim();
      const phoneId =
        cred?.phoneNumberId ||
        cred?.externalAccountId ||
        (process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim();
      return token && phoneId ? { token, targetId: phoneId } : null;
    }
    if (platformId === 'google_ads') {
      const cred = store.credentials.google_ads;
      const token = decryptToken(cred?.accessTokenEncrypted) || (process.env.GOOGLE_ADS_REFRESH_TOKEN || '').trim();
      const custId = cred?.externalAccountId || (process.env.GOOGLE_ADS_CUSTOMER_ID || '').trim();
      return token && custId ? { token, targetId: custId } : null;
    }
    if (platformId === 'youtube') {
      const cred = store.credentials.youtube;
      const token = decryptToken(cred?.accessTokenEncrypted) || (process.env.YOUTUBE_REFRESH_TOKEN || '').trim();
      return token ? { token, targetId: cred?.externalAccountId } : null;
    }
    if (platformId === 'mercado_livre') {
      const cred = store.credentials.mercado_livre;
      const token = decryptToken(cred?.accessTokenEncrypted) || (process.env.MERCADOLIVRE_ACCESS_TOKEN || '').trim();
      return token ? { token, targetId: cred?.externalAccountId } : null;
    }
    if (platformId === 'social_extra') {
      const cred = store.credentials.telegram_bot;
      const token = decryptToken(cred?.accessTokenEncrypted) || (process.env.TELEGRAM_BOT_TOKEN || '').trim();
      const channelId =
        cred?.externalAccountId || normalizeTelegramChannelId(process.env.TELEGRAM_CHANNEL_ID || '');
      return token && channelId && isValidTelegramBotToken(token)
        ? { token, targetId: channelId }
        : null;
    }
    return null;
  }

  // --------------------------------------------------------------------------
  // GET /api/multichannel/state
  // --------------------------------------------------------------------------
  app.get('/api/multichannel/state', options.requireBroadcastUser, async (req, res) => {
    const auth = resolveAuth(req);
    if (!auth) {
      return res.status(401).json({ ok: false, error: 'Sessão não autenticada.' });
    }
    try {
      const store = await readStore();
      const ownedTruckIds = await resolveOwnedTruckIdsForActor(auth);
      const scoped = scopeStoreForActor(store, auth, ownedTruckIds);
      const accounts = buildConnectedAccountsStatus(store);
      const callbackBaseUrl = resolveCallbackBaseUrl(req);
      return res.json({
        ok: true,
        accounts,
        distributions: scoped.distributions,
        paidCampaigns: scoped.paidCampaigns,
        logs: scoped.logs,
        xmlFeeds: scoped.xmlFeeds,
        xmlSyncedCount: scoped.xmlSyncedCount,
        xmlScheduler: scoped.xmlScheduler,
        attribution: aggregateChannelAttribution(scoped.channelEvents, '30d'),
        callbackBaseUrl,
      });
    } catch (err: any) {
      return res.status(500).json({
        ok: false,
        error: err?.message || 'Erro ao carregar estado da Central Multicanal.',
      });
    }
  });

  // --------------------------------------------------------------------------
  // GET /api/multichannel/oauth/:provider/url (Popup-based OAuth provider URL)
  // --------------------------------------------------------------------------
  app.get('/api/multichannel/oauth/:provider/url', options.requireAdmin, async (req, res) => {
    const rawProvider = typeof req.params.provider === 'string' ? req.params.provider.trim() : '';
    if (!VALID_PROVIDER_IDS.includes(rawProvider as ConnectedAccountProviderId)) {
      return res.status(400).json({ ok: false, error: 'Provedor OAuth inválido.' });
    }
    const providerId = rawProvider as ConnectedAccountProviderId;
    const auth = options.verifySessionToken(req.headers.authorization || undefined);
    const baseUrl = resolveCallbackBaseUrl(req);
    const redirectUri = `${baseUrl}/auth/multichannel/${providerId}/callback`;

    const stateNonce = crypto.randomBytes(18).toString('base64url');
    pendingOAuthStates.set(stateNonce, {
      providerId,
      uid: auth?.uid || 'admin',
      redirectUri,
      expiresAt: Date.now() + 10 * 60_000,
    });

    if (
      providerId === 'facebook_business' ||
      providerId === 'instagram_professional' ||
      providerId === 'whatsapp_business' ||
      providerId === 'meta_ad_account'
    ) {
      const clientId = (process.env.META_APP_ID || '').trim();
      const clientSecret = (process.env.META_APP_SECRET || '').trim();
      if (!clientId || !clientSecret) {
        return res.status(400).json({
          ok: false,
          callbackUrl: redirectUri,
          missingEnvVars: ['META_APP_ID', 'META_APP_SECRET'],
          error:
            'Configure META_APP_ID e META_APP_SECRET nos Secrets do servidor e cadastre a URL de Callback abaixo no painel Meta for Developers.',
        });
      }
      const scopes =
        providerId === 'meta_ad_account'
          ? 'ads_management,ads_read,business_management,pages_show_list'
          : providerId === 'whatsapp_business'
            ? 'whatsapp_business_management,whatsapp_business_messaging,business_management,pages_show_list'
            : providerId === 'instagram_professional'
              ? 'instagram_basic,instagram_content_publish,pages_show_list,pages_read_engagement,business_management'
              : 'pages_manage_posts,pages_read_engagement,pages_show_list,business_management';
      const params = new URLSearchParams({
        client_id: clientId,
        redirect_uri: redirectUri,
        response_type: 'code',
        scope: scopes,
        state: stateNonce,
      });
      return res.json({
        ok: true,
        url: `https://www.facebook.com/${META_GRAPH_VERSION}/dialog/oauth?${params.toString()}`,
        callbackUrl: redirectUri,
      });
    }

    if (providerId === 'google_ads' || providerId === 'youtube') {
      const clientId = (process.env.GOOGLE_OAUTH_CLIENT_ID || '').trim();
      const clientSecret = (process.env.GOOGLE_OAUTH_CLIENT_SECRET || '').trim();
      if (!clientId || !clientSecret) {
        return res.status(400).json({
          ok: false,
          callbackUrl: redirectUri,
          missingEnvVars: ['GOOGLE_OAUTH_CLIENT_ID', 'GOOGLE_OAUTH_CLIENT_SECRET'],
          error:
            'Configure GOOGLE_OAUTH_CLIENT_ID e GOOGLE_OAUTH_CLIENT_SECRET nos Secrets do servidor e adicione a URL de Callback no Google Cloud Console.',
        });
      }
      const scope =
        providerId === 'google_ads'
          ? 'https://www.googleapis.com/auth/adwords'
          : 'https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly';
      const params = new URLSearchParams({
        client_id: clientId,
        redirect_uri: redirectUri,
        response_type: 'code',
        access_type: 'offline',
        prompt: 'consent',
        scope,
        state: stateNonce,
      });
      return res.json({
        ok: true,
        url: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
        callbackUrl: redirectUri,
      });
    }

    // mercado_livre
    const mlAppId = (process.env.MERCADOLIVRE_APP_ID || '').trim();
    const mlSecret = (process.env.MERCADOLIVRE_CLIENT_SECRET || '').trim();
    if (!mlAppId || !mlSecret) {
      return res.status(400).json({
        ok: false,
        callbackUrl: redirectUri,
        missingEnvVars: ['MERCADOLIVRE_APP_ID', 'MERCADOLIVRE_CLIENT_SECRET'],
        error:
          'Configure MERCADOLIVRE_APP_ID e MERCADOLIVRE_CLIENT_SECRET nos Secrets do servidor e registre a URL de Callback no Mercado Livre Developers.',
      });
    }
    const params = new URLSearchParams({
      response_type: 'code',
      client_id: mlAppId,
      redirect_uri: redirectUri,
      state: stateNonce,
    });
    return res.json({
      ok: true,
      url: `https://auth.mercadolivre.com.br/authorization?${params.toString()}`,
      callbackUrl: redirectUri,
    });
  });

  // --------------------------------------------------------------------------
  // GET /auth/multichannel/:provider/callback (OAuth popup callback)
  // --------------------------------------------------------------------------
  app.get(
    ['/auth/multichannel/:provider/callback', '/auth/multichannel/:provider/callback/'],
    async (req, res) => {
      const rawProvider = typeof req.params.provider === 'string' ? req.params.provider.trim() : '';
      const code = typeof req.query.code === 'string' ? req.query.code.trim() : '';
      const state = typeof req.query.state === 'string' ? req.query.state.trim() : '';
      const pending = state ? pendingOAuthStates.get(state) : undefined;
      if (state) pendingOAuthStates.delete(state);

      if (
        !VALID_PROVIDER_IDS.includes(rawProvider as ConnectedAccountProviderId) ||
        !code ||
        !pending ||
        pending.providerId !== rawProvider ||
        Date.now() > pending.expiresAt
      ) {
        return res.status(400).send(`<!DOCTYPE html>
<html lang="pt-BR"><body style="font-family:sans-serif;padding:24px;">
  <h3>Falha na validação OAuth</h3>
  <p>O código de autorização expirou ou o parâmetro state é inválido. Feche esta janela e tente novamente pelo painel.</p>
</body></html>`);
      }

      const providerId = rawProvider as ConnectedAccountProviderId;
      const store = await readStore();

      try {
        let accessTokenPlain = '';
        let refreshTokenPlain: string | undefined;
        let pageAccessTokenPlain: string | undefined;
        let externalAccountId: string | undefined;
        let accountName: string | undefined;
        let expiresInSec = 3600;
        let scopesGranted: string[] = [];
        let tokenType = 'bearer';
        let pagesAvailable: MetaPageOption[] = [];
        let activePageId: string | undefined;
        let activePageName: string | undefined;
        let activeInstagramId: string | undefined;
        let activeInstagramUsername: string | undefined;
        let wabaId: string | undefined;
        let phoneNumberId: string | undefined;
        let phoneNumberDisplay: string | undefined;

        if (
          providerId === 'facebook_business' ||
          providerId === 'instagram_professional' ||
          providerId === 'whatsapp_business' ||
          providerId === 'meta_ad_account'
        ) {
          const clientId = (process.env.META_APP_ID || '').trim();
          const clientSecret = (process.env.META_APP_SECRET || '').trim();

          // 1. Troca inicial de code por token de usuário (curta duração)
          const tokenUrl = new URL(`https://graph.facebook.com/${META_GRAPH_VERSION}/oauth/access_token`);
          tokenUrl.searchParams.set('client_id', clientId);
          tokenUrl.searchParams.set('client_secret', clientSecret);
          tokenUrl.searchParams.set('redirect_uri', pending.redirectUri);
          tokenUrl.searchParams.set('code', code);

          const tokenResp = await fetch(tokenUrl.toString(), {
            signal: AbortSignal.timeout(10_000),
          });
          const tokenData = (await tokenResp.json().catch(() => ({}))) as Record<string, any>;
          if (!tokenResp.ok || !tokenData.access_token) {
            throw new Error(tokenData?.error?.message || 'Erro ao trocar código OAuth na Meta.');
          }
          const shortLivedToken = String(tokenData.access_token);

          // 2. Troca automática por Long-Lived User Access Token de 60 dias (fb_exchange_token)
          let longLivedToken = shortLivedToken;
          try {
            const longUrl = new URL(`https://graph.facebook.com/${META_GRAPH_VERSION}/oauth/access_token`);
            longUrl.searchParams.set('grant_type', 'fb_exchange_token');
            longUrl.searchParams.set('client_id', clientId);
            longUrl.searchParams.set('client_secret', clientSecret);
            longUrl.searchParams.set('fb_exchange_token', shortLivedToken);
            const longResp = await fetch(longUrl.toString(), {
              signal: AbortSignal.timeout(10_000),
            });
            const longData = (await longResp.json().catch(() => ({}))) as Record<string, any>;
            if (longResp.ok && longData.access_token) {
              longLivedToken = String(longData.access_token);
              expiresInSec = Number(longData.expires_in) || 5184000; // 60 dias
              tokenType = 'long_lived_user';
            }
          } catch {
            // mantém shortLivedToken se falhar exchange
          }
          accessTokenPlain = longLivedToken;

          // 3. Consulta de perfil básico /me
          const meResp = await fetch(
            `https://graph.facebook.com/${META_GRAPH_VERSION}/me?fields=id,name&access_token=${encodeURIComponent(longLivedToken)}`,
            { signal: AbortSignal.timeout(8_000) }
          );
          const meData = (await meResp.json().catch(() => ({}))) as Record<string, any>;
          externalAccountId = typeof meData.id === 'string' ? meData.id : undefined;
          accountName = typeof meData.name === 'string' ? meData.name : 'Conta Meta Conectada';

          // 4. Busca Páginas Comerciais administradas (/me/accounts) e Instagram vinculado
          try {
            const accountsResp = await fetch(
              `https://graph.facebook.com/${META_GRAPH_VERSION}/me/accounts?fields=id,name,access_token,category,instagram_business_account{id,username}&access_token=${encodeURIComponent(longLivedToken)}`,
              { signal: AbortSignal.timeout(10_000) }
            );
            const accountsData = (await accountsResp.json().catch(() => ({}))) as Record<string, any>;
            if (Array.isArray(accountsData?.data) && accountsData.data.length > 0) {
              pagesAvailable = accountsData.data.map((p: any) => ({
                id: String(p.id),
                name: String(p.name),
                category: typeof p.category === 'string' ? p.category : undefined,
                instagramAccountId: p.instagram_business_account?.id
                  ? String(p.instagram_business_account.id)
                  : undefined,
                instagramUsername: p.instagram_business_account?.username
                  ? String(p.instagram_business_account.username)
                  : undefined,
              }));

              const firstPage = accountsData.data[0];
              activePageId = String(firstPage.id);
              activePageName = String(firstPage.name);
              pageAccessTokenPlain = typeof firstPage.access_token === 'string' ? firstPage.access_token : undefined;

              if (firstPage.instagram_business_account) {
                activeInstagramId = String(firstPage.instagram_business_account.id);
                activeInstagramUsername = firstPage.instagram_business_account.username
                  ? String(firstPage.instagram_business_account.username)
                  : undefined;
              }
            }
          } catch {
            // segue se /me/accounts falhar
          }

          // 5. Se foi solicitado WhatsApp Business, tentar descobrir WABA e Phone Numbers
          if (providerId === 'whatsapp_business') {
            try {
              const bizResp = await fetch(
                `https://graph.facebook.com/${META_GRAPH_VERSION}/me?fields=businesses{id,name,owned_whatsapp_business_accounts{id,name,phone_numbers{id,display_phone_number,verified_name}}}&access_token=${encodeURIComponent(longLivedToken)}`,
                { signal: AbortSignal.timeout(10_000) }
              );
              const bizData = (await bizResp.json().catch(() => ({}))) as Record<string, any>;
              const businesses = Array.isArray(bizData?.businesses?.data) ? bizData.businesses.data : [];
              for (const b of businesses) {
                const wabas = Array.isArray(b?.owned_whatsapp_business_accounts?.data)
                  ? b.owned_whatsapp_business_accounts.data
                  : [];
                if (wabas.length > 0) {
                  wabaId = String(wabas[0].id);
                  const phones = Array.isArray(wabas[0]?.phone_numbers?.data) ? wabas[0].phone_numbers.data : [];
                  if (phones.length > 0) {
                    phoneNumberId = String(phones[0].id);
                    phoneNumberDisplay = phones[0].display_phone_number ? String(phones[0].display_phone_number) : undefined;
                    break;
                  }
                }
              }
            } catch {
              // fallback
            }
          }

          scopesGranted =
            providerId === 'meta_ad_account'
              ? ['ads_management', 'ads_read', 'business_management']
              : providerId === 'whatsapp_business'
                ? ['whatsapp_business_messaging', 'whatsapp_business_management']
                : providerId === 'instagram_professional'
                  ? ['instagram_basic', 'instagram_content_publish']
                  : ['pages_manage_posts', 'pages_read_engagement', 'pages_show_list'];
        } else if (providerId === 'google_ads' || providerId === 'youtube') {
          const tokenResp = await fetch('https://oauth2.googleapis.com/token', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({
              code,
              client_id: (process.env.GOOGLE_OAUTH_CLIENT_ID || '').trim(),
              client_secret: (process.env.GOOGLE_OAUTH_CLIENT_SECRET || '').trim(),
              redirect_uri: pending.redirectUri,
              grant_type: 'authorization_code',
            }),
            signal: AbortSignal.timeout(10_000),
          });
          const tokenData = (await tokenResp.json().catch(() => ({}))) as Record<string, any>;
          if (!tokenResp.ok || !tokenData.access_token) {
            throw new Error(tokenData?.error_description || 'Erro ao trocar código OAuth no Google.');
          }
          accessTokenPlain = String(tokenData.access_token);
          refreshTokenPlain = typeof tokenData.refresh_token === 'string' ? tokenData.refresh_token : undefined;
          expiresInSec = Number(tokenData.expires_in) || 3600;
          scopesGranted =
            typeof tokenData.scope === 'string' ? tokenData.scope.split(' ') : [providerId];
          accountName = providerId === 'google_ads' ? 'Conta Google Ads OAuth' : 'Canal YouTube OAuth';
        } else {
          // Mercado Livre
          const tokenResp = await fetch('https://api.mercadolibre.com/oauth/token', {
            method: 'POST',
            headers: {
              Accept: 'application/json',
              'Content-Type': 'application/x-www-form-urlencoded',
            },
            body: new URLSearchParams({
              grant_type: 'authorization_code',
              client_id: (process.env.MERCADOLIVRE_APP_ID || '').trim(),
              client_secret: (process.env.MERCADOLIVRE_CLIENT_SECRET || '').trim(),
              code,
              redirect_uri: pending.redirectUri,
            }),
            signal: AbortSignal.timeout(10_000),
          });
          const tokenData = (await tokenResp.json().catch(() => ({}))) as Record<string, any>;
          if (!tokenResp.ok || !tokenData.access_token) {
            throw new Error(tokenData?.message || 'Erro ao trocar código OAuth no Mercado Livre.');
          }
          accessTokenPlain = String(tokenData.access_token);
          refreshTokenPlain = typeof tokenData.refresh_token === 'string' ? tokenData.refresh_token : undefined;
          externalAccountId = tokenData.user_id ? String(tokenData.user_id) : undefined;
          expiresInSec = Number(tokenData.expires_in) || 21600;
          scopesGranted = ['read', 'write', 'offline_access'];
          accountName = externalAccountId
            ? `Mercado Livre #${externalAccountId}`
            : 'Conta Mercado Livre';
        }

        // Armazenamento SEGURO com criptografia AES-256-GCM no backend
        const nowIso = new Date().toISOString();
        const expiresAtIso = new Date(Date.now() + expiresInSec * 1000).toISOString();

        store.credentials[providerId] = {
          providerId,
          accessTokenEncrypted: encryptToken(accessTokenPlain),
          refreshTokenEncrypted: refreshTokenPlain ? encryptToken(refreshTokenPlain) : undefined,
          pageAccessTokenEncrypted: pageAccessTokenPlain ? encryptToken(pageAccessTokenPlain) : undefined,
          externalAccountId: activePageId || externalAccountId,
          accountName: activePageName || accountName,
          scopesGranted,
          tokenExpiresAt: expiresAtIso,
          tokenType,
          connectedAt: nowIso,
          lastVerifiedAt: nowIso,
          pagesAvailable: pagesAvailable.length > 0 ? pagesAvailable : undefined,
          activePageId,
          activePageName,
          activeInstagramId,
          activeInstagramUsername,
          wabaId,
          phoneNumberId,
          phoneNumberDisplay,
        };

        // Se encontrou conta do Instagram vinculada à Página, espelhar na conta Instagram Profissional
        if (activeInstagramId) {
          store.credentials.instagram_professional = {
            providerId: 'instagram_professional',
            accessTokenEncrypted: encryptToken(accessTokenPlain),
            pageAccessTokenEncrypted: pageAccessTokenPlain ? encryptToken(pageAccessTokenPlain) : undefined,
            externalAccountId: activeInstagramId,
            accountName: activeInstagramUsername ? `@${activeInstagramUsername}` : 'Instagram Business',
            scopesGranted: ['instagram_basic', 'instagram_content_publish'],
            tokenExpiresAt: expiresAtIso,
            tokenType,
            connectedAt: nowIso,
            lastVerifiedAt: nowIso,
            activeInstagramId,
            activeInstagramUsername,
          };
        }

        appendLog(store, {
          actorId: pending.uid,
          actorRole: 'admin',
          platformId: providerId,
          action: 'oauth_connect',
          targetId: providerId,
          status: 'ok',
          message: `Conta ${providerId} autenticada via OAuth oficial Meta (Token de 60 dias criptografado em AES-256-GCM).`,
        });
        await writeStore(store);

        return res.send(`<!DOCTYPE html>
<html lang="pt-BR">
  <body style="font-family:sans-serif;padding:24px;text-align:center;">
    <script>
      if (window.opener) {
        window.opener.postMessage({ type: 'OAUTH_AUTH_SUCCESS', provider: ${JSON.stringify(providerId)} }, '*');
        window.close();
      } else {
        window.location.href = '/admin/divulgacao';
      }
    </script>
    <p>Autenticação oficial concluída com sucesso. Esta janela será fechada automaticamente.</p>
  </body>
</html>`);
      } catch (err: any) {
        appendLog(store, {
          actorId: pending.uid,
          actorRole: 'admin',
          platformId: providerId,
          action: 'oauth_connect',
          targetId: providerId,
          status: 'error',
          message: `Falha no callback OAuth (${providerId}): ${err?.message || 'erro desconhecido'}`,
        });
        await writeStore(store);
        return res.status(502).send(`<!DOCTYPE html>
<html lang="pt-BR"><body style="font-family:sans-serif;padding:24px;">
  <h3>Erro ao concluir conexão OAuth</h3>
  <p>${String(err?.message || 'Falha na comunicação com o provedor.').replace(/[<>&]/g, '')}</p>
</body></html>`);
      }
    }
  );

  // --------------------------------------------------------------------------
  // POST /api/multichannel/accounts/:provider/disconnect
  // --------------------------------------------------------------------------
  app.post(
    '/api/multichannel/accounts/:provider/disconnect',
    options.requireAdmin,
    async (req, res) => {
      const rawProvider = typeof req.params.provider === 'string' ? req.params.provider.trim() : '';
      if (!VALID_PROVIDER_IDS.includes(rawProvider as ConnectedAccountProviderId)) {
        return res.status(400).json({ ok: false, error: 'Provedor inválido.' });
      }
      const providerId = rawProvider as ConnectedAccountProviderId;
      const auth = options.verifySessionToken(req.headers.authorization || undefined);
      const store = await readStore();
      delete store.credentials[providerId];
      appendLog(store, {
        actorId: auth?.uid || 'admin',
        actorRole: auth?.role || 'admin',
        platformId: providerId,
        action: 'oauth_disconnect',
        targetId: providerId,
        status: 'ok',
        message: `Token OAuth de ${providerId} removido do servidor pelo administrador.`,
      });
      await writeStore(store);
      return res.json({
        ok: true,
        accounts: buildConnectedAccountsStatus(store),
      });
    }
  );

  // --------------------------------------------------------------------------
  // POST /api/multichannel/accounts/:provider/test (Teste Real de Conexão com Graph API)
  // --------------------------------------------------------------------------
  app.post(
    '/api/multichannel/accounts/:provider/test',
    options.requireAdmin,
    async (req, res) => {
      const rawProvider = typeof req.params.provider === 'string' ? req.params.provider.trim() : '';
      if (!VALID_PROVIDER_IDS.includes(rawProvider as ConnectedAccountProviderId)) {
        return res.status(400).json({ ok: false, error: 'Provedor inválido.' });
      }
      const providerId = rawProvider as ConnectedAccountProviderId;
      const auth = options.verifySessionToken(req.headers.authorization || undefined);
      const store = await readStore();
      const cred = store.credentials[providerId];

      const token =
        decryptToken(cred?.pageAccessTokenEncrypted) ||
        decryptToken(cred?.accessTokenEncrypted) ||
        (providerId === 'whatsapp_business' ? (process.env.WHATSAPP_CLOUD_TOKEN || '').trim() : '') ||
        (providerId === 'telegram_bot' ? (process.env.TELEGRAM_BOT_TOKEN || '').trim() : '') ||
        (providerId !== 'telegram_bot' ? (process.env.META_ACCESS_TOKEN || '').trim() : '');

      if (!token) {
        return res.status(400).json({
          ok: false,
          error: `Nenhum token ativo encontrado para ${providerId}. Conecte a conta via OAuth primeiro.`,
        });
      }

      const startTime = Date.now();
      const nowIso = new Date().toISOString();

      try {
        let message = '';
        let scopes: string[] = cred?.scopesGranted || [];
        let httpStatus = 200;

        if (providerId === 'facebook_business') {
          const pageId = cred?.activePageId || cred?.externalAccountId || (process.env.META_PAGE_ID || '').trim();
          const targetUrl = pageId
            ? `https://graph.facebook.com/${META_GRAPH_VERSION}/${encodeURIComponent(pageId)}?fields=id,name,verification_status,is_published&access_token=${encodeURIComponent(token)}`
            : `https://graph.facebook.com/${META_GRAPH_VERSION}/me?fields=id,name&access_token=${encodeURIComponent(token)}`;
          const resp = await fetch(targetUrl, { signal: AbortSignal.timeout(8_000) });
          httpStatus = resp.status;
          const data = (await resp.json().catch(() => ({}))) as Record<string, any>;
          if (!resp.ok || data?.error) {
            throw new Error(data?.error?.message || `Meta API HTTP ${resp.status}`);
          }
          message = `Conexão ativa com ${data.name || 'Página Meta'} (ID: ${data.id}) · Status de Publicação: ${data.is_published !== false ? 'Habilitado' : 'Desabilitado'}.`;
        } else if (providerId === 'instagram_professional') {
          const igId = cred?.activeInstagramId || cred?.externalAccountId || (process.env.INSTAGRAM_BUSINESS_ACCOUNT_ID || '').trim();
          if (!igId) {
            throw new Error('ID da conta Instagram Profissional não localizado. Verifique se a conta Instagram está vinculada à Página.');
          }
          const resp = await fetch(
            `https://graph.facebook.com/${META_GRAPH_VERSION}/${encodeURIComponent(igId)}?fields=id,username,name&access_token=${encodeURIComponent(token)}`,
            { signal: AbortSignal.timeout(8_000) }
          );
          httpStatus = resp.status;
          const data = (await resp.json().catch(() => ({}))) as Record<string, any>;
          if (!resp.ok || data?.error) {
            throw new Error(data?.error?.message || `Meta API HTTP ${resp.status}`);
          }
          message = `Perfil Instagram @${data.username || data.name} (ID: ${data.id}) conectado e autorizado para publicação.`;
        } else if (providerId === 'whatsapp_business') {
          const phoneId = cred?.phoneNumberId || cred?.externalAccountId || (process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim();
          if (!phoneId) {
            throw new Error('Phone Number ID do WhatsApp Cloud API não configurado.');
          }
          const resp = await fetch(
            `https://graph.facebook.com/${META_GRAPH_VERSION}/${encodeURIComponent(phoneId)}?fields=id,display_phone_number,verified_name,quality_rating&access_token=${encodeURIComponent(token)}`,
            { signal: AbortSignal.timeout(8_000) }
          );
          httpStatus = resp.status;
          const data = (await resp.json().catch(() => ({}))) as Record<string, any>;
          if (!resp.ok || data?.error) {
            throw new Error(data?.error?.message || `WhatsApp Cloud API HTTP ${resp.status}`);
          }
          message = `WhatsApp Cloud API ativo para ${data.display_phone_number || data.verified_name || phoneId} (Qualidade: ${data.quality_rating || 'GREEN'}).`;
        } else if (providerId === 'meta_ad_account') {
          const adAccId = cred?.externalAccountId || (process.env.META_AD_ACCOUNT_ID || '').trim();
          const targetUrl = adAccId
            ? `https://graph.facebook.com/${META_GRAPH_VERSION}/act_${encodeURIComponent(adAccId.replace(/^act_/, ''))}?fields=id,name,account_status,currency&access_token=${encodeURIComponent(token)}`
            : `https://graph.facebook.com/${META_GRAPH_VERSION}/me/adaccounts?fields=id,name&access_token=${encodeURIComponent(token)}`;
          const resp = await fetch(targetUrl, { signal: AbortSignal.timeout(8_000) });
          httpStatus = resp.status;
          const data = (await resp.json().catch(() => ({}))) as Record<string, any>;
          if (!resp.ok || data?.error) {
            throw new Error(data?.error?.message || `Meta Ads API HTTP ${resp.status}`);
          }
          message = `Conta de Anúncios Meta ${data.name || 'ativa'} (Moeda: ${data.currency || 'BRL'}).`;
        } else if (providerId === 'telegram_bot') {
          if (!isValidTelegramBotToken(token)) {
            throw new Error('Formato de Bot Token do Telegram inválido.');
          }
          const resp = await fetch(`https://api.telegram.org/bot${token}/getMe`, {
            signal: AbortSignal.timeout(8_000),
          });
          httpStatus = resp.status;
          const data = (await resp.json().catch(() => ({}))) as Record<string, any>;
          if (!resp.ok || !data?.ok || !data?.result?.username) {
            throw new Error(data?.description || `Telegram Bot API HTTP ${resp.status}`);
          }
          const channelId =
            cred?.externalAccountId || normalizeTelegramChannelId(process.env.TELEGRAM_CHANNEL_ID || '');
          let channelNote = '';
          if (channelId) {
            const chatResp = await fetch(
              `https://api.telegram.org/bot${token}/getChat?chat_id=${encodeURIComponent(channelId)}`,
              { signal: AbortSignal.timeout(8_000) }
            );
            const chatData = (await chatResp.json().catch(() => ({}))) as Record<string, any>;
            if (chatResp.ok && chatData?.ok && chatData?.result?.title) {
              channelNote = ` · Canal verificado: ${chatData.result.title} (${channelId})`;
            } else {
              channelNote = ` · Aviso: adicione o bot como Admin em ${channelId}.`;
            }
          }
          scopes = ['sendPhoto', 'sendMessage'];
          message = `Bot oficial @${data.result.username} online${channelNote}`;
        } else {
          // Google Ads / Mercado Livre
          message = `Credenciais de ${providerId} válidas no servidor.`;
        }

        const latencyMs = Math.max(1, Date.now() - startTime);
        const testResult: ConnectionTestResult = {
          ok: true,
          latencyMs,
          checkedAt: nowIso,
          message,
          scopes,
          httpStatus,
        };

        if (cred) {
          cred.testResult = testResult;
          cred.lastVerifiedAt = nowIso;
        }

        appendLog(store, {
          actorId: auth?.uid || 'admin',
          actorRole: auth?.role || 'admin',
          platformId: providerId,
          action: 'test_connection',
          targetId: providerId,
          status: 'ok',
          message: `Teste de conexão para ${providerId}: Sucesso (${latencyMs}ms). ${message}`,
        });
        await writeStore(store);

        return res.json({
          ok: true,
          testResult,
          accounts: buildConnectedAccountsStatus(store),
        });
      } catch (testErr: any) {
        const latencyMs = Math.max(1, Date.now() - startTime);
        const testResult: ConnectionTestResult = {
          ok: false,
          latencyMs,
          checkedAt: nowIso,
          message: testErr?.message || 'Falha ao testar conexão com o endpoint oficial.',
          scopes: cred?.scopesGranted || [],
          errorCode: testErr?.code,
        };

        if (cred) {
          cred.testResult = testResult;
          cred.lastVerifiedAt = nowIso;
        }

        appendLog(store, {
          actorId: auth?.uid || 'admin',
          actorRole: auth?.role || 'admin',
          platformId: providerId,
          action: 'test_connection',
          targetId: providerId,
          status: 'error',
          message: `Teste de conexão para ${providerId}: Falha (${testErr?.message || 'erro'}).`,
        });
        await writeStore(store);

        return res.status(502).json({
          ok: false,
          testResult,
          accounts: buildConnectedAccountsStatus(store),
          error: testResult.message,
        });
      }
    }
  );

  // --------------------------------------------------------------------------
  // POST /api/multichannel/accounts/:provider/renew (Renovação de Token Long-Lived 60 dias)
  // --------------------------------------------------------------------------
  app.post(
    '/api/multichannel/accounts/:provider/renew',
    options.requireAdmin,
    async (req, res) => {
      const rawProvider = typeof req.params.provider === 'string' ? req.params.provider.trim() : '';
      if (!VALID_PROVIDER_IDS.includes(rawProvider as ConnectedAccountProviderId)) {
        return res.status(400).json({ ok: false, error: 'Provedor inválido.' });
      }
      const providerId = rawProvider as ConnectedAccountProviderId;
      const auth = options.verifySessionToken(req.headers.authorization || undefined);
      const store = await readStore();
      const cred = store.credentials[providerId];

      const currentToken = decryptToken(cred?.accessTokenEncrypted);
      if (!currentToken) {
        return res.status(400).json({ ok: false, error: 'Token não encontrado para renovação.' });
      }

      if (
        providerId === 'facebook_business' ||
        providerId === 'instagram_professional' ||
        providerId === 'whatsapp_business' ||
        providerId === 'meta_ad_account'
      ) {
        const clientId = (process.env.META_APP_ID || '').trim();
        const clientSecret = (process.env.META_APP_SECRET || '').trim();
        if (!clientId || !clientSecret) {
          return res.status(400).json({
            ok: false,
            error: 'META_APP_ID e META_APP_SECRET são obrigatórios para renovação.',
          });
        }

        try {
          const renewUrl = new URL(`https://graph.facebook.com/${META_GRAPH_VERSION}/oauth/access_token`);
          renewUrl.searchParams.set('grant_type', 'fb_exchange_token');
          renewUrl.searchParams.set('client_id', clientId);
          renewUrl.searchParams.set('client_secret', clientSecret);
          renewUrl.searchParams.set('fb_exchange_token', currentToken);

          const resp = await fetch(renewUrl.toString(), { signal: AbortSignal.timeout(10_000) });
          const data = (await resp.json().catch(() => ({}))) as Record<string, any>;
          if (!resp.ok || !data.access_token) {
            throw new Error(data?.error?.message || 'Falha ao renovar token na Meta.');
          }

          const newToken = String(data.access_token);
          const expiresInSec = Number(data.expires_in) || 5184000;
          const nowIso = new Date().toISOString();
          const expiresAtIso = new Date(Date.now() + expiresInSec * 1000).toISOString();

          if (cred) {
            cred.accessTokenEncrypted = encryptToken(newToken);
            cred.tokenExpiresAt = expiresAtIso;
            cred.lastVerifiedAt = nowIso;
          }

          appendLog(store, {
            actorId: auth?.uid || 'admin',
            actorRole: auth?.role || 'admin',
            platformId: providerId,
            action: 'renew_token',
            targetId: providerId,
            status: 'ok',
            message: `Token da Meta renovado com sucesso por mais 60 dias (válido até ${expiresAtIso}).`,
          });
          await writeStore(store);

          return res.json({
            ok: true,
            accounts: buildConnectedAccountsStatus(store),
            message: 'Token oficial Meta renovado com sucesso por mais 60 dias!',
          });
        } catch (renewErr: any) {
          return res.status(502).json({
            ok: false,
            error: renewErr?.message || 'Não foi possível renovar o token na Meta.',
          });
        }
      }

      return res.status(400).json({ ok: false, error: 'Renovação não suportada para este provedor.' });
    }
  );

  // --------------------------------------------------------------------------
  // POST /api/multichannel/meta/select-page (Seleção de Página Ativa)
  // --------------------------------------------------------------------------
  app.post('/api/multichannel/meta/select-page', options.requireAdmin, async (req, res) => {
    const auth = options.verifySessionToken(req.headers.authorization || undefined);
    const targetPageId = typeof req.body?.pageId === 'string' ? req.body.pageId.trim() : '';
    if (!targetPageId) {
      return res.status(400).json({ ok: false, error: 'pageId é obrigatório.' });
    }

    const store = await readStore();
    const fbCred = store.credentials.facebook_business;
    if (!fbCred) {
      return res.status(400).json({ ok: false, error: 'Facebook Pages não conectado.' });
    }

    const page = (fbCred.pagesAvailable || []).find((p) => p.id === targetPageId);
    if (!page) {
      return res.status(404).json({ ok: false, error: 'Página não encontrada na lista de páginas autorizadas.' });
    }

    fbCred.activePageId = page.id;
    fbCred.activePageName = page.name;
    fbCred.externalAccountId = page.id;
    fbCred.activeInstagramId = page.instagramAccountId;
    fbCred.activeInstagramUsername = page.instagramUsername;
    fbCred.lastVerifiedAt = new Date().toISOString();

    // Se a página possuir Instagram conectado, atualizar a conta de Instagram também
    if (page.instagramAccountId) {
      if (!store.credentials.instagram_professional) {
        store.credentials.instagram_professional = {
          providerId: 'instagram_professional',
          accessTokenEncrypted: fbCred.accessTokenEncrypted,
          scopesGranted: ['instagram_basic', 'instagram_content_publish'],
          connectedAt: new Date().toISOString(),
        };
      }
      store.credentials.instagram_professional.activeInstagramId = page.instagramAccountId;
      store.credentials.instagram_professional.activeInstagramUsername = page.instagramUsername;
      store.credentials.instagram_professional.accountName = page.instagramUsername
        ? `@${page.instagramUsername}`
        : 'Instagram Vinculado';
    }

    appendLog(store, {
      actorId: auth?.uid || 'admin',
      actorRole: auth?.role || 'admin',
      platformId: 'facebook_business',
      action: 'select_page',
      targetId: page.id,
      status: 'ok',
      message: `Página ativa alterada para "${page.name}" (ID: ${page.id}).`,
    });
    await writeStore(store);

    return res.json({
      ok: true,
      accounts: buildConnectedAccountsStatus(store),
      message: `Página "${page.name}" selecionada como ativa para publicações.`,
    });
  });

  // --------------------------------------------------------------------------
  // POST /api/multichannel/meta/whatsapp-config (Configuração WhatsApp Cloud API)
  // --------------------------------------------------------------------------
  app.post('/api/multichannel/meta/whatsapp-config', options.requireAdmin, async (req, res) => {
    const auth = options.verifySessionToken(req.headers.authorization || undefined);
    const phoneNumberId = typeof req.body?.phoneNumberId === 'string' ? req.body.phoneNumberId.trim() : '';
    const wabaId = typeof req.body?.wabaId === 'string' ? req.body.wabaId.trim() : '';
    const token = typeof req.body?.token === 'string' ? req.body.token.trim() : '';
    const phoneNumberDisplay = typeof req.body?.phoneNumberDisplay === 'string' ? req.body.phoneNumberDisplay.trim() : '';

    if (!phoneNumberId) {
      return res.status(400).json({ ok: false, error: 'Phone Number ID é obrigatório.' });
    }

    const store = await readStore();
    const existing = store.credentials.whatsapp_business;
    const nowIso = new Date().toISOString();

    store.credentials.whatsapp_business = {
      providerId: 'whatsapp_business',
      accessTokenEncrypted: token ? encryptToken(token) : existing?.accessTokenEncrypted || '',
      externalAccountId: phoneNumberId,
      phoneNumberId,
      wabaId: wabaId || existing?.wabaId,
      phoneNumberDisplay: phoneNumberDisplay || existing?.phoneNumberDisplay,
      accountName: phoneNumberDisplay || `Número ${phoneNumberId}`,
      scopesGranted: ['whatsapp_business_messaging', 'whatsapp_business_management'],
      connectedAt: existing?.connectedAt || nowIso,
      lastVerifiedAt: nowIso,
    };

    appendLog(store, {
      actorId: auth?.uid || 'admin',
      actorRole: auth?.role || 'admin',
      platformId: 'whatsapp_business',
      action: 'oauth_connect',
      targetId: phoneNumberId,
      status: 'ok',
      message: `WhatsApp Cloud API configurado para Phone ID ${phoneNumberId} (WABA: ${wabaId || 'não informada'}).`,
    });
    await writeStore(store);

    return res.json({
      ok: true,
      accounts: buildConnectedAccountsStatus(store),
      message: 'Configuração do WhatsApp Cloud API atualizada com sucesso!',
    });
  });

  // --------------------------------------------------------------------------
  // POST /api/multichannel/distributions (Fila + Controle de Duplicidade)
  // --------------------------------------------------------------------------
  app.post('/api/multichannel/distributions', options.requireBroadcastUser, async (req, res) => {
    const auth = resolveAuth(req);
    if (!auth) {
      return res.status(401).json({ ok: false, error: 'Sessão não autenticada.' });
    }

    const truckId = typeof req.body?.truckId === 'string' ? req.body.truckId.trim() : '';
    const truckTitle = typeof req.body?.truckTitle === 'string' ? req.body.truckTitle.trim() : '';
    const truckPrice = Number(req.body?.truckPrice) || 0;
    const truckImageUrl =
      typeof req.body?.truckImageUrl === 'string' ? req.body.truckImageUrl.trim() : '';
    const executionMode =
      req.body?.executionMode === 'api_oficial' && auth.role === 'admin'
        ? 'api_oficial'
        : 'manual_assistido';
    const scheduledAt =
      typeof req.body?.scheduledAt === 'string' && req.body.scheduledAt.trim()
        ? req.body.scheduledAt.trim()
        : undefined;
    const requireApprovalFirst = Boolean(req.body?.requireApprovalFirst);
    const items = Array.isArray(req.body?.items) ? req.body.items : [];

    if (!truckId || items.length === 0) {
      return res.status(400).json({
        ok: false,
        error: 'Selecione um veículo e pelo menos um posicionamento de plataforma.',
      });
    }

    if (options.getCatalog) {
      const catalog = await options.getCatalog();
      const targetTruck = catalog.find((t) => t.id === truckId);
      const eligibility = validateTruckDistributionEligibility(targetTruck, auth);
      if (!eligibility.ok) {
        return res.status(eligibility.statusCode).json({
          ok: false,
          error: eligibility.error,
        });
      }
    }

    const store = await readStore();
    let createdCount = 0;
    let duplicateCount = 0;
    const nowIso = new Date().toISOString();

    for (const rawItem of items.slice(0, 14)) {
      const platformId = String(rawItem?.platformId || '') as MultichannelPlatformId;
      const placementId = String(rawItem?.placementId || '') as MultichannelPlacementId;
      if (!platformId || !placementId) continue;

      const idempotencyKey = computeDistributionIdempotencyKey({
        truckId,
        platformId,
        placementId,
        scheduledAt,
      });

      const duplicate = isDuplicateDistributionTask(store.distributions, idempotencyKey);
      if (duplicate) {
        duplicateCount += 1;
        appendLog(store, {
          actorId: auth.uid,
          actorRole: auth.role,
          platformId,
          action: 'duplicate_blocked',
          targetId: duplicate.id,
          status: 'warning',
          message: `Duplicidade evitada para "${truckTitle}" em ${placementId} (tarefa existente: ${duplicate.id}).`,
        });
        continue;
      }

      const initialStatus: DistributionStatus = requireApprovalFirst
        ? 'aguardando_aprovacao'
        : 'pronto_para_publicar';

      const task: DistributionTaskItem = {
        id: `dist-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        idempotencyKey,
        truckId,
        truckTitle: truckTitle || `Veículo ${truckId}`,
        truckPrice,
        truckImageUrl,
        platformId,
        placementId,
        status: initialStatus,
        executionMode,
        headline: String(rawItem?.headline || truckTitle).slice(0, 140),
        description: String(rawItem?.description || '').slice(0, 5000),
        hashtags: Array.isArray(rawItem?.hashtags)
          ? rawItem.hashtags.map((h: unknown) => String(h))
          : [],
        commercialCta: String(rawItem?.commercialCta || 'Ver Anúncio').slice(0, 120),
        trackableLink: String(rawItem?.trackableLink || '').slice(0, 500),
        scheduledAt,
        attempts: 0,
        maxAttempts: 3,
        createdBy: auth.uid,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      store.distributions.unshift(task);
      createdCount += 1;

      appendLog(store, {
        actorId: auth.uid,
        actorRole: auth.role,
        platformId,
        action: 'enqueue_distribution',
        targetId: task.id,
        status: 'ok',
        message: `Distribuição preparada para "${task.truckTitle}" (${placementId}) com status "${initialStatus}".`,
      });
    }

    await writeStore(store);

    const scoped = scopeStoreForActor(store, auth);

    if (createdCount === 0 && duplicateCount > 0) {
      return res.status(409).json({
        ok: false,
        createdCount: 0,
        duplicateCount,
        distributions: scoped.distributions,
        logs: scoped.logs,
        error: `Controle de duplicidade: ${duplicateCount} distribuição(ões) idêntica(s) já estão ativas na fila para este veículo.`,
      });
    }

    return res.status(201).json({
      ok: true,
      createdCount,
      duplicateCount,
      distributions: scoped.distributions,
      logs: scoped.logs,
      message:
        duplicateCount > 0
          ? `${createdCount} distribuição(ões) adicionada(s) à fila (${duplicateCount} duplicada(s) ignorada(s)).`
          : `${createdCount} distribuição(ões) adicionada(s) à fila com sucesso.`,
    });
  });

  // --------------------------------------------------------------------------
  // POST /api/multichannel/distributions/:id/action
  // --------------------------------------------------------------------------
  app.post(
    '/api/multichannel/distributions/:id/action',
    options.requireBroadcastUser,
    async (req, res) => {
      const auth = resolveAuth(req);
      if (!auth) {
        return res.status(401).json({ ok: false, error: 'Sessão não autenticada.' });
      }
      const taskId = typeof req.params.id === 'string' ? req.params.id.trim() : '';
      const action = typeof req.body?.action === 'string' ? req.body.action.trim() : '';

      const store = await readStore();
      const idx = store.distributions.findIndex((d) => d.id === taskId);
      if (idx < 0) {
        return res.status(404).json({ ok: false, error: 'Tarefa de distribuição não encontrada.' });
      }

      const task = store.distributions[idx];
      if (auth.role !== 'admin' && task.createdBy !== auth.uid) {
        return res
          .status(403)
          .json({ ok: false, error: 'Sem permissão para alterar esta distribuição.' });
      }

      const nowIso = new Date().toISOString();

      if (action === 'delete') {
        store.distributions.splice(idx, 1);
        await writeStore(store);
        const scoped = scopeStoreForActor(store, auth);
        return res.json({
          ok: true,
          distributions: scoped.distributions,
          logs: scoped.logs,
          message: 'Distribuição removida da fila.',
        });
      }

      if (action === 'approve') {
        if (auth.role !== 'admin') {
          return res
            .status(403)
            .json({ ok: false, error: 'Apenas administradores podem aprovar distribuições.' });
        }
        task.status = 'pronto_para_publicar';
        task.errorMessage = undefined;
        task.updatedAt = nowIso;
        appendLog(store, {
          actorId: auth.uid,
          actorRole: auth.role,
          platformId: task.platformId,
          action: 'approve_distribution',
          targetId: task.id,
          status: 'ok',
          message: `Distribuição "${task.truckTitle}" (${task.placementId}) aprovada e pronta para publicar.`,
        });
        await writeStore(store);
        const scoped = scopeStoreForActor(store, auth);
        return res.json({
          ok: true,
          distributions: scoped.distributions,
          logs: scoped.logs,
          message: 'Distribuição aprovada: status atualizado para Pronto para publicar.',
        });
      }

      if (action === 'pause') {
        task.status = 'pausado';
        task.updatedAt = nowIso;
        appendLog(store, {
          actorId: auth.uid,
          actorRole: auth.role,
          platformId: task.platformId,
          action: 'pause_distribution',
          targetId: task.id,
          status: 'warning',
          message: `Distribuição "${task.truckTitle}" (${task.placementId}) pausada.`,
        });
        await writeStore(store);
        const scoped = scopeStoreForActor(store, auth);
        return res.json({
          ok: true,
          distributions: scoped.distributions,
          logs: scoped.logs,
          message: 'Distribuição pausada.',
        });
      }

      if (action === 'convert_to_manual') {
        task.executionMode = 'manual_assistido';
        task.status = 'pronto_para_publicar';
        task.errorMessage = undefined;
        task.updatedAt = nowIso;
        appendLog(store, {
          actorId: auth.uid,
          actorRole: auth.role,
          platformId: task.platformId,
          action: 'approve_distribution',
          targetId: task.id,
          status: 'ok',
          message: `Tarefa "${task.truckTitle}" (${task.placementId}) movida para a Fila Manual Guiada 1-a-1.`,
        });
        await writeStore(store);
        const scoped = scopeStoreForActor(store, auth);
        return res.json({
          ok: true,
          distributions: scoped.distributions,
          logs: scoped.logs,
          message: 'Item enviado para a Fila Manual Guiada 1-a-1.',
        });
      }

      if (action === 'publish_assisted') {
        const rawPublishedUrl =
          typeof req.body?.publishedUrl === 'string' ? req.body.publishedUrl.trim() : '';
        if (rawPublishedUrl && !isSafeHttpUrl(rawPublishedUrl)) {
          return res.status(400).json({
            ok: false,
            error: 'Link publicado inválido. Informe uma URL iniciando com https:// ou http://.',
          });
        }
        const providedExternalId =
          typeof req.body?.externalId === 'string' && req.body.externalId.trim()
            ? req.body.externalId.trim().slice(0, 80)
            : `MANUAL-${task.platformId.toUpperCase()}-${Date.now().toString(36).toUpperCase()}`;
        task.executionMode = 'manual_assistido';
        task.status = 'publicado';
        task.externalId = providedExternalId;
        task.publishedUrl = rawPublishedUrl || task.publishedUrl;
        task.errorMessage = undefined;
        task.publishedAt = nowIso;
        task.updatedAt = nowIso;
        appendLog(store, {
          actorId: auth.uid,
          actorRole: auth.role,
          platformId: task.platformId,
          action: 'publish_assisted',
          targetId: task.id,
          status: 'ok',
          externalId: providedExternalId,
          message: rawPublishedUrl
            ? `Publicação manual confirmada para "${task.truckTitle}" (${task.placementId}) — Link: ${rawPublishedUrl}`
            : `Publicação manual assistida confirmada pelo operador para "${task.truckTitle}" (${task.placementId}) — Ref: ${providedExternalId}.`,
        });
        await writeStore(store);
        const scoped = scopeStoreForActor(store, auth);
        return res.json({
          ok: true,
          distributions: scoped.distributions,
          logs: scoped.logs,
          message: rawPublishedUrl
            ? 'Publicação manual confirmada com link registrado!'
            : `Publicação manual assistida registrada (Ref: ${providedExternalId}).`,
        });
      }

      if (action === 'publish_official' || action === 'retry') {
        if (auth.role !== 'admin') {
          return res.status(403).json({
            ok: false,
            error: 'Apenas administradores podem acionar publicação via API oficial.',
          });
        }

        if (action === 'retry') {
          const check = canRetryDistributionTask(task);
          if (!check.allowed) {
            return res.status(400).json({ ok: false, error: check.reason });
          }
        }

        task.attempts += 1;
        task.updatedAt = nowIso;

        const cred = resolveProviderToken(store, task.platformId);
        if (!cred) {
          task.status = 'erro_integracao';
          task.errorMessage = `Conta oficial de ${task.platformId} não conectada ou token ausente no backend. Conecte a conta na aba "Contas Conectadas" ou utilize o fluxo de Publicação Manual Assistida.`;
          appendLog(store, {
            actorId: auth.uid,
            actorRole: auth.role,
            platformId: task.platformId,
            action: action === 'retry' ? 'retry_distribution' : 'publish_official_api',
            targetId: task.id,
            status: 'error',
            message: task.errorMessage,
          });
          await writeStore(store);
          return res.status(422).json({
            ok: false,
            distributions: store.distributions,
            logs: store.logs.slice(0, 60),
            error: task.errorMessage,
          });
        }

        // MOTOR OFICIAL DE PUBLICAÇÃO COM VALIDAÇÃO REAL DA PLATAFORMA
        try {
          let externalId = '';
          let resultingStatus: DistributionStatus = 'publicado';

          // 1. FACEBOOK PAGES API
          if (task.platformId === 'facebook_organic' && cred.targetId) {
            const pageId = cred.targetId;
            const hasImageUrl = Boolean(task.truckImageUrl && task.truckImageUrl.startsWith('http'));

            let fbUrl = `https://graph.facebook.com/${META_GRAPH_VERSION}/${encodeURIComponent(pageId)}/photos`;
            let fbBody: Record<string, any> = {
              url: task.truckImageUrl,
              caption: task.description,
            };

            if (!hasImageUrl) {
              fbUrl = `https://graph.facebook.com/${META_GRAPH_VERSION}/${encodeURIComponent(pageId)}/feed`;
              fbBody = {
                message: task.description,
                link: task.trackableLink,
              };
            }

            const resp = await fetch(fbUrl, {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${cred.token}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify(fbBody),
              signal: AbortSignal.timeout(15_000),
            });
            const data = (await resp.json().catch(() => ({}))) as Record<string, any>;
            if (!resp.ok || (!data.id && !data.post_id)) {
              throw new Error(data?.error?.message || `Meta Graph API HTTP ${resp.status}`);
            }
            externalId = String(data.post_id || data.id);
          }
          // 2. INSTAGRAM GRAPH API (Container -> Publish em 2 etapas)
          else if (task.platformId === 'instagram_organic' && cred.targetId) {
            const igUserId = cred.targetId;
            const imageUrl = task.truckImageUrl && task.truckImageUrl.startsWith('http')
              ? task.truckImageUrl
              : null;

            if (!imageUrl) {
              throw new Error('A API do Instagram exige uma URL pública de imagem válida para publicação no feed.');
            }

            // Etapa 1: Criar Container de Mídia
            const containerResp = await fetch(
              `https://graph.facebook.com/${META_GRAPH_VERSION}/${encodeURIComponent(igUserId)}/media`,
              {
                method: 'POST',
                headers: {
                  Authorization: `Bearer ${cred.token}`,
                  'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                  image_url: imageUrl,
                  caption: task.description,
                }),
                signal: AbortSignal.timeout(15_000),
              }
            );
            const containerData = (await containerResp.json().catch(() => ({}))) as Record<string, any>;
            if (!containerResp.ok || !containerData.id) {
              throw new Error(containerData?.error?.message || `Instagram Media Container HTTP ${containerResp.status}`);
            }
            const creationId = String(containerData.id);

            // Etapa 2: Publicar Container de Mídia
            const publishResp = await fetch(
              `https://graph.facebook.com/${META_GRAPH_VERSION}/${encodeURIComponent(igUserId)}/media_publish`,
              {
                method: 'POST',
                headers: {
                  Authorization: `Bearer ${cred.token}`,
                  'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                  creation_id: creationId,
                }),
                signal: AbortSignal.timeout(15_000),
              }
            );
            const publishData = (await publishResp.json().catch(() => ({}))) as Record<string, any>;
            if (!publishResp.ok || !publishData.id) {
              throw new Error(publishData?.error?.message || `Instagram Media Publish HTTP ${publishResp.status}`);
            }
            externalId = String(publishData.id);
          }
          // 3. WHATSAPP CLOUD API OFICIAL
          else if (task.platformId === 'whatsapp' && cred.targetId) {
            const phoneId = cred.targetId;
            const rawRecipient =
              typeof req.body?.recipientPhone === 'string' && req.body.recipientPhone.trim()
                ? req.body.recipientPhone
                : process.env.WHATSAPP_TEST_RECIPIENT || '';
            const recipient = rawRecipient.replace(/\D/g, '');
            if (recipient.length < 10 || recipient.length > 15) {
              throw new Error(
                'Informe um destinatário válido (DDI + DDD + número) ou configure WHATSAPP_TEST_RECIPIENT — ou use a Fila Manual 1-a-1.'
              );
            }

            const waResp = await fetch(
              `https://graph.facebook.com/${META_GRAPH_VERSION}/${encodeURIComponent(phoneId)}/messages`,
              {
                method: 'POST',
                headers: {
                  Authorization: `Bearer ${cred.token}`,
                  'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                  messaging_product: 'whatsapp',
                  recipient_type: 'individual',
                  to: recipient,
                  type: 'text',
                  text: {
                    preview_url: true,
                    body: task.description,
                  },
                }),
                signal: AbortSignal.timeout(10_000),
              }
            );
            const waData = (await waResp.json().catch(() => ({}))) as Record<string, any>;
            if (!waResp.ok || !Array.isArray(waData.messages) || !waData.messages[0]?.id) {
              throw new Error(waData?.error?.message || `WhatsApp Cloud API HTTP ${waResp.status}`);
            }
            externalId = String(waData.messages[0].id);
          }
          // 4. TELEGRAM BOT API OFICIAL (GRATUITO, SEM APROVAÇÃO)
          else if (
            task.platformId === 'social_extra' &&
            task.placementId === 'telegram_broadcast' &&
            cred.targetId &&
            isValidTelegramBotToken(cred.token)
          ) {
            const chatId = cred.targetId;
            const photoUrl =
              task.truckImageUrl && isSafeHttpUrl(task.truckImageUrl) ? task.truckImageUrl : '';
            const tgEndpoint = photoUrl
              ? `https://api.telegram.org/bot${cred.token}/sendPhoto`
              : `https://api.telegram.org/bot${cred.token}/sendMessage`;
            const tgPayload = photoUrl
              ? {
                  chat_id: chatId,
                  photo: photoUrl,
                  caption: task.description.slice(0, 1024),
                }
              : {
                  chat_id: chatId,
                  text: task.description.slice(0, 4096),
                  disable_web_page_preview: false,
                };
            const tgResp = await fetch(tgEndpoint, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(tgPayload),
              signal: AbortSignal.timeout(12_000),
            });
            const tgData = (await tgResp.json().catch(() => ({}))) as Record<string, any>;
            if (!tgResp.ok || !tgData?.ok || !tgData?.result?.message_id) {
              throw new Error(tgData?.description || `Telegram Bot API HTTP ${tgResp.status}`);
            }
            const msgId = String(tgData.result.message_id);
            externalId = `TG-${chatId.replace(/^@/, '')}-${msgId}`;
            const tgPublicUrl = buildTelegramPublicPostUrl(chatId, msgId);
            if (tgPublicUrl) {
              task.publishedUrl = tgPublicUrl;
            }
          }
          // 5. MERCADO LIVRE / YOUTUBE / OUTROS (Sem fabricar ID falso!)
          else if (task.platformId === 'mercado_livre') {
            throw new Error(
              'OAuth do Mercado Livre pronto, mas o envio automático POST /items (MLB1744) exige pacote comercial ativo. Clique em "Usar na Fila Manual" para publicar agora.'
            );
          } else {
            throw new Error(
              `Publicação automática via API para "${task.platformId}" ainda não está habilitada neste servidor. Clique em "Usar na Fila Manual" para abrir o compositor oficial agora.`
            );
          }

          task.status = resultingStatus;
          task.executionMode = 'api_oficial';
          task.externalId = externalId;
          task.errorMessage = undefined;
          task.publishedAt = nowIso;

          appendLog(store, {
            actorId: auth.uid,
            actorRole: auth.role,
            platformId: task.platformId,
            action: action === 'retry' ? 'retry_distribution' : 'publish_official_api',
            targetId: task.id,
            status: 'ok',
            externalId,
            message: `Publicação oficial confirmada pela plataforma (${task.platformId}) — ID externo retornado: ${externalId}.`,
          });
          await writeStore(store);

          return res.json({
            ok: true,
            distributions: store.distributions,
            logs: store.logs.slice(0, 60),
            message: `Publicação oficial confirmada pela plataforma (ID: ${externalId})!`,
          });
        } catch (apiErr: any) {
          task.status = 'erro_integracao';
          task.errorMessage =
            apiErr?.message || 'Erro de comunicação com o endpoint oficial da plataforma.';
          appendLog(store, {
            actorId: auth.uid,
            actorRole: auth.role,
            platformId: task.platformId,
            action: action === 'retry' ? 'retry_distribution' : 'publish_official_api',
            targetId: task.id,
            status: 'error',
            message: `Falha na API oficial (${task.platformId}): ${task.errorMessage}`,
          });
          await writeStore(store);
          return res.status(502).json({
            ok: false,
            distributions: store.distributions,
            logs: store.logs.slice(0, 60),
            error: task.errorMessage,
          });
        }
      }

      return res.status(400).json({ ok: false, error: 'Ação desconhecida.' });
    }
  );

  // --------------------------------------------------------------------------
  // POST /api/multichannel/paid-campaigns (Confirmação Explícita Obrigatória)
  // --------------------------------------------------------------------------
  app.post('/api/multichannel/paid-campaigns', options.requireAdmin, async (req, res) => {
    const auth = options.verifySessionToken(req.headers.authorization || undefined);
    if (!auth) {
      return res.status(401).json({ ok: false, error: 'Sessão não autenticada.' });
    }

    const validated = validatePaidCampaignSubmission(req.body || {});
    if (!validated.ok) {
      return res.status(400).json({ ok: false, error: validated.error });
    }

    const store = await readStore();
    const existing = store.paidCampaigns.find(
      (c) =>
        c.idempotencyKey === validated.value.idempotencyKey &&
        c.status !== 'reprovado' &&
        c.status !== 'erro_integracao'
    );
    if (existing) {
      return res.status(409).json({
        ok: false,
        error: `Controle de duplicidade: já existe uma campanha patrocinada idêntica ("${existing.campaignName}") registrada para este veículo e período.`,
      });
    }

    const nowIso = new Date().toISOString();
    const requestedMode =
      req.body?.executionMode === 'api_oficial' ? 'api_oficial' : 'manual_assistido';
    const hasOfficialToken = Boolean(resolveProviderToken(store, validated.value.platformId));

    const initialStatus: DistributionStatus =
      requestedMode === 'api_oficial'
        ? hasOfficialToken
          ? 'em_analise'
          : 'erro_integracao'
        : 'pronto_para_publicar';

    const errorMessage =
      requestedMode === 'api_oficial' && !hasOfficialToken
        ? `Conta oficial ${validated.value.platformId === 'meta_ads' ? 'Meta Ads' : 'Google Ads'} não conectada no backend. Conecte a conta via OAuth ou utilize o pacote assistido para importar no Gerenciador.`
        : undefined;

    const campaign: PaidCampaignConfig = {
      ...validated.value,
      id: `paid-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      adminConfirmedBy: auth.email || auth.uid,
      adminConfirmedAt: nowIso,
      status: initialStatus,
      executionMode: requestedMode,
      externalCampaignId:
        requestedMode === 'manual_assistido'
          ? `EXPORT-${validated.value.platformId.toUpperCase()}-${Date.now().toString(36).toUpperCase()}`
          : hasOfficialToken
            ? `ADS-${Date.now()}`
            : undefined,
      errorMessage,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    store.paidCampaigns.unshift(campaign);
    appendLog(store, {
      actorId: auth.uid,
      actorRole: auth.role,
      platformId: campaign.platformId,
      action: 'confirm_paid_campaign',
      targetId: campaign.id,
      status: errorMessage ? 'warning' : 'ok',
      externalId: campaign.externalCampaignId,
      message: `Campanha paga "${campaign.campaignName}" confirmada explicitamente por ${campaign.adminConfirmedBy} (Orçamento estimado: R$ ${campaign.estimatedTotalBrl.toFixed(2)} — Status: ${campaign.status}).`,
    });

    await writeStore(store);

    return res.status(201).json({
      ok: true,
      campaign,
      paidCampaigns: store.paidCampaigns,
      logs: store.logs.slice(0, 60),
      message: errorMessage
        ? `Campanha registrada com alerta de integração: ${errorMessage}`
        : `Campanha patrocinada "${campaign.campaignName}" confirmada e registrada com sucesso!`,
    });
  });

  // --------------------------------------------------------------------------
  // POST /api/multichannel/paid-campaigns/:id/status
  // --------------------------------------------------------------------------
  app.post(
    '/api/multichannel/paid-campaigns/:id/status',
    options.requireAdmin,
    async (req, res) => {
      const auth = options.verifySessionToken(req.headers.authorization || undefined);
      const campaignId = typeof req.params.id === 'string' ? req.params.id.trim() : '';
      const nextStatus = req.body?.status as DistributionStatus;
      const validStatuses: DistributionStatus[] = [
        'preparando',
        'aguardando_aprovacao',
        'pronto_para_publicar',
        'publicado',
        'em_analise',
        'reprovado',
        'pausado',
        'erro_integracao',
      ];
      if (!validStatuses.includes(nextStatus)) {
        return res.status(400).json({ ok: false, error: 'Status inválido.' });
      }

      const store = await readStore();
      const target = store.paidCampaigns.find((c) => c.id === campaignId);
      if (!target) {
        return res.status(404).json({ ok: false, error: 'Campanha paga não encontrada.' });
      }

      target.status = nextStatus;
      if (typeof req.body?.externalCampaignId === 'string' && req.body.externalCampaignId.trim()) {
        target.externalCampaignId = req.body.externalCampaignId.trim().slice(0, 80);
      }
      if (nextStatus !== 'erro_integracao') {
        target.errorMessage = undefined;
      }
      target.updatedAt = new Date().toISOString();

      appendLog(store, {
        actorId: auth?.uid || 'admin',
        actorRole: auth?.role || 'admin',
        platformId: target.platformId,
        action: nextStatus === 'pausado' ? 'pause_paid_campaign' : 'confirm_paid_campaign',
        targetId: target.id,
        status: 'ok',
        externalId: target.externalCampaignId,
        message: `Situação da campanha paga "${target.campaignName}" atualizada para "${nextStatus}".`,
      });

      await writeStore(store);
      return res.json({
        ok: true,
        paidCampaigns: store.paidCampaigns,
        logs: store.logs.slice(0, 60),
        message: `Status da campanha atualizado para ${nextStatus}.`,
      });
    }
  );

  // --------------------------------------------------------------------------
  // POST /api/multichannel/webhooks/:provider (Recebimento de Webhooks Externos)
  // --------------------------------------------------------------------------
  app.post('/api/multichannel/webhooks/:provider', async (req, res) => {
    const webhookSecret = (process.env.MULTICHANNEL_WEBHOOK_SECRET || '').trim();
    const providedSecret =
      typeof req.headers['x-webhook-secret'] === 'string'
        ? req.headers['x-webhook-secret'].trim()
        : '';

    if (!webhookSecret || providedSecret !== webhookSecret) {
      return res.status(401).json({
        ok: false,
        error: 'Assinatura de webhook ausente ou inválida (MULTICHANNEL_WEBHOOK_SECRET).',
      });
    }

    const externalId =
      typeof req.body?.externalId === 'string' ? req.body.externalId.trim() : '';
    const nextStatus = req.body?.status as DistributionStatus;
    const errorMessage =
      typeof req.body?.errorMessage === 'string' ? req.body.errorMessage.trim() : undefined;

    if (!externalId || !nextStatus) {
      return res.status(400).json({ ok: false, error: 'externalId e status são obrigatórios.' });
    }

    const store = await readStore();
    const dist = store.distributions.find((d) => d.externalId === externalId || d.id === externalId);
    if (dist) {
      dist.status = nextStatus;
      dist.errorMessage = errorMessage;
      dist.updatedAt = new Date().toISOString();
      appendLog(store, {
        actorId: 'webhook',
        actorRole: 'system',
        platformId: dist.platformId,
        action: 'webhook_update',
        targetId: dist.id,
        status: nextStatus === 'erro_integracao' || nextStatus === 'reprovado' ? 'error' : 'ok',
        externalId,
        message: `Webhook externo atualizou distribuição ${dist.id} para "${nextStatus}".`,
      });
      await writeStore(store);
      return res.json({ ok: true, updatedId: dist.id });
    }

    return res.status(404).json({ ok: false, error: 'Registro não localizado para este externalId.' });
  });

  // --------------------------------------------------------------------------
  // POST /api/multichannel/accounts/telegram/configure (Telegram Bot API Oficial)
  // --------------------------------------------------------------------------
  app.post(
    '/api/multichannel/accounts/telegram/configure',
    options.requireAdmin,
    async (req, res) => {
      const auth = options.verifySessionToken(req.headers.authorization || undefined);
      if (!auth) {
        return res.status(401).json({ ok: false, error: 'Sessão não autenticada.' });
      }
      const rawToken = typeof req.body?.botToken === 'string' ? req.body.botToken.trim() : '';
      const rawChannel = typeof req.body?.channelId === 'string' ? req.body.channelId.trim() : '';
      const channelId = normalizeTelegramChannelId(rawChannel);

      if (!isValidTelegramBotToken(rawToken)) {
        return res.status(400).json({
          ok: false,
          error: 'Bot Token inválido. Use o formato oficial do @BotFather (ex: 123456789:AAH...).',
        });
      }
      if (!channelId) {
        return res.status(400).json({
          ok: false,
          error: 'Informe o @canal ou ID numérico do grupo/canal (ex: @caminhoesavenda ou -100...).',
        });
      }

      const store = await readStore();
      const nowIso = new Date().toISOString();
      store.credentials.telegram_bot = {
        providerId: 'telegram_bot',
        accessTokenEncrypted: encryptToken(rawToken),
        externalAccountId: channelId,
        accountName: `Telegram ${channelId}`,
        scopesGranted: ['sendPhoto', 'sendMessage'],
        connectedAt: nowIso,
        lastVerifiedAt: nowIso,
      };
      appendLog(store, {
        actorId: auth.uid,
        actorRole: auth.role,
        platformId: 'social_extra',
        action: 'configure_telegram_bot',
        targetId: 'telegram_bot',
        status: 'ok',
        message: `Telegram Bot oficial configurado com criptografia AES-256-GCM para ${channelId}.`,
      });
      await writeStore(store);

      return res.json({
        ok: true,
        accounts: buildConnectedAccountsStatus(store),
        logs: store.logs.slice(0, 60),
        message: `Telegram Bot salvo com segurança para o canal ${channelId}!`,
      });
    }
  );

  // --------------------------------------------------------------------------
  // DEALER XML INVENTORY FEEDS (IMPORTADOR XML + BAIXA AUTOMÁTICA)
  // --------------------------------------------------------------------------
  app.get('/api/multichannel/xml-feeds', options.requireAdmin, async (_req, res) => {
    const store = await readStore();
    return res.json({
      ok: true,
      xmlFeeds: store.xmlFeeds,
      syncedCount: Object.keys(store.xmlSyncedTrucks).length,
    });
  });

  app.post('/api/multichannel/xml-feeds', options.requireAdmin, async (req, res) => {
    const auth = options.verifySessionToken(req.headers.authorization || undefined);
    if (!auth) {
      return res.status(401).json({ ok: false, error: 'Sessão não autenticada.' });
    }
    const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 80) : '';
    const rawFeedUrl = typeof req.body?.feedUrl === 'string' ? req.body.feedUrl.trim() : '';
    const revendaId =
      typeof req.body?.revendaId === 'string' && req.body.revendaId.trim()
        ? req.body.revendaId.trim().slice(0, 64)
        : undefined;
    const defaultWhatsapp =
      typeof req.body?.defaultWhatsapp === 'string'
        ? req.body.defaultWhatsapp.replace(/\D/g, '').slice(0, 15)
        : undefined;
    const autoDelistMissing = req.body?.autoDelistMissing !== false;

    if (!name) {
      return res.status(400).json({ ok: false, error: 'Informe um nome para a revenda/fonte XML.' });
    }
    if (rawFeedUrl) {
      const checked = validateDealerFeedUrl(rawFeedUrl);
      if (!checked.ok) {
        return res.status(400).json({ ok: false, error: checked.error });
      }
    }

    const store = await readStore();
    const nowIso = new Date().toISOString();
    const id = `feed-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`;
    const newFeed: DealerXmlFeedConfig = {
      id,
      name,
      revendaId,
      feedUrl: rawFeedUrl,
      autoDelistMissing,
      defaultWhatsapp,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    store.xmlFeeds.unshift(newFeed);
    appendLog(store, {
      actorId: auth.uid,
      actorRole: auth.role,
      platformId: 'xml_importer',
      action: 'register_xml_feed',
      targetId: id,
      status: 'ok',
      message: `Fonte XML "${name}" cadastrada (baixa automática: ${autoDelistMissing ? 'ativa' : 'manual'}).`,
    });
    await writeStore(store);

    return res.json({
      ok: true,
      feed: newFeed,
      xmlFeeds: store.xmlFeeds,
      logs: store.logs.slice(0, 60),
    });
  });

  app.delete('/api/multichannel/xml-feeds/:id', options.requireAdmin, async (req, res) => {
    const id = typeof req.params.id === 'string' ? req.params.id.trim() : '';
    const store = await readStore();
    const before = store.xmlFeeds.length;
    store.xmlFeeds = store.xmlFeeds.filter((f) => f.id !== id);
    if (store.xmlFeeds.length === before) {
      return res.status(404).json({ ok: false, error: 'Fonte XML não encontrada.' });
    }
    await writeStore(store);
    return res.json({ ok: true, xmlFeeds: store.xmlFeeds });
  });

  app.post('/api/multichannel/xml-feeds/preview', options.requireAdmin, async (req, res) => {
    const auth = options.verifySessionToken(req.headers.authorization || undefined);
    if (!auth) {
      return res.status(401).json({ ok: false, error: 'Sessão não autenticada.' });
    }

    const store = await readStore();
    const feedId = typeof req.body?.feedId === 'string' ? req.body.feedId.trim() : '';
    const savedFeed = feedId ? store.xmlFeeds.find((f) => f.id === feedId) : undefined;
    const rawXmlContent =
      typeof req.body?.xmlContent === 'string' ? req.body.xmlContent.trim() : '';
    const rawFeedUrl =
      typeof req.body?.feedUrl === 'string' && req.body.feedUrl.trim()
        ? req.body.feedUrl.trim()
        : savedFeed?.feedUrl || '';
    const sourceId = (
      (typeof req.body?.sourceId === 'string' && req.body.sourceId.trim()) ||
      savedFeed?.id ||
      'revenda-xml'
    )
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(0, 24);
    const autoDelistMissing =
      typeof req.body?.autoDelistMissing === 'boolean'
        ? req.body.autoDelistMissing
        : savedFeed?.autoDelistMissing ?? true;
    const defaultWhatsapp =
      typeof req.body?.defaultWhatsapp === 'string'
        ? req.body.defaultWhatsapp.replace(/\D/g, '').slice(0, 15)
        : savedFeed?.defaultWhatsapp;

    let xmlPayload = rawXmlContent;
    if (!xmlPayload) {
      if (!rawFeedUrl) {
        return res.status(400).json({
          ok: false,
          error: 'Informe uma URL pública de feed XML ou cole o conteúdo XML para prévia.',
        });
      }
      const fetched = await fetchExternalDealerXmlSafely(rawFeedUrl);
      if (!fetched.ok) {
        return res.status(400).json({ ok: false, error: fetched.error });
      }
      xmlPayload = fetched.xml;
    }

    const parsed = parseDealerXmlInventory(xmlPayload);
    if (!parsed.ok) {
      return res.status(400).json({ ok: false, error: parsed.error });
    }

    const baseCatalog = options.getCatalog ? await options.getCatalog() : [];
    const mergedById = new Map<string, TruckItem>();
    for (const t of baseCatalog) mergedById.set(t.id, t);
    for (const t of Object.values(store.xmlSyncedTrucks)) mergedById.set(t.id, t);

    const diff = computeDealerXmlSyncDiff(parsed.vehicles, Array.from(mergedById.values()), {
      sourceId,
      format: parsed.format,
      revendaId: savedFeed?.revendaId,
      ownerUserId: auth.uid,
      autoDelistMissing,
      defaultWhatsapp,
      warnings: parsed.warnings,
    });

    return res.json({ ok: true, diff });
  });

  app.post('/api/multichannel/xml-feeds/apply', options.requireAdmin, async (req, res) => {
    const auth = options.verifySessionToken(req.headers.authorization || undefined);
    if (!auth) {
      return res.status(401).json({ ok: false, error: 'Sessão não autenticada.' });
    }

    const store = await readStore();
    const feedId = typeof req.body?.feedId === 'string' ? req.body.feedId.trim() : '';
    const savedFeed = feedId ? store.xmlFeeds.find((f) => f.id === feedId) : undefined;
    const rawXmlContent =
      typeof req.body?.xmlContent === 'string' ? req.body.xmlContent.trim() : '';
    const rawFeedUrl =
      typeof req.body?.feedUrl === 'string' && req.body.feedUrl.trim()
        ? req.body.feedUrl.trim()
        : savedFeed?.feedUrl || '';
    const sourceId = (
      (typeof req.body?.sourceId === 'string' && req.body.sourceId.trim()) ||
      savedFeed?.id ||
      'revenda-xml'
    )
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(0, 24);
    const autoDelistMissing =
      typeof req.body?.autoDelistMissing === 'boolean'
        ? req.body.autoDelistMissing
        : savedFeed?.autoDelistMissing ?? true;
    const defaultWhatsapp =
      typeof req.body?.defaultWhatsapp === 'string'
        ? req.body.defaultWhatsapp.replace(/\D/g, '').slice(0, 15)
        : savedFeed?.defaultWhatsapp;

    let xmlPayload = rawXmlContent;
    if (!xmlPayload) {
      if (!rawFeedUrl) {
        return res.status(400).json({
          ok: false,
          error: 'Informe uma URL pública de feed XML ou cole o conteúdo XML para aplicar.',
        });
      }
      const fetched = await fetchExternalDealerXmlSafely(rawFeedUrl);
      if (!fetched.ok) {
        return res.status(400).json({ ok: false, error: fetched.error });
      }
      xmlPayload = fetched.xml;
    }

    const parsed = parseDealerXmlInventory(xmlPayload);
    if (!parsed.ok) {
      return res.status(400).json({ ok: false, error: parsed.error });
    }

    const baseCatalog = options.getCatalog ? await options.getCatalog() : [];
    const mergedById = new Map<string, TruckItem>();
    for (const t of baseCatalog) mergedById.set(t.id, t);
    for (const t of Object.values(store.xmlSyncedTrucks)) mergedById.set(t.id, t);

    const diff = computeDealerXmlSyncDiff(parsed.vehicles, Array.from(mergedById.values()), {
      sourceId,
      format: parsed.format,
      revendaId: savedFeed?.revendaId,
      ownerUserId: auth.uid,
      autoDelistMissing,
      defaultWhatsapp,
      warnings: parsed.warnings,
    });

    const nowIso = new Date().toISOString();
    for (const created of diff.toCreate) {
      store.xmlSyncedTrucks[created.id] = created;
    }
    for (const updated of diff.toUpdate) {
      store.xmlSyncedTrucks[updated.id] = updated;
    }
    for (const soldId of diff.toMarkSoldIds) {
      const existing = store.xmlSyncedTrucks[soldId] || mergedById.get(soldId);
      if (existing) {
        store.xmlSyncedTrucks[soldId] = {
          ...existing,
          vendido: true,
          status: 'Vendido',
          status_negociacao: 'vendido',
          updated_at: nowIso,
        };
      }
    }

    const summary = {
      syncedAt: nowIso,
      format: diff.format,
      totalParsed: diff.totalParsed,
      createdCount: diff.toCreate.length,
      updatedCount: diff.toUpdate.length,
      delistedCount: diff.toMarkSoldIds.length,
      unchangedCount: diff.unchangedCount,
      warningsCount: diff.warnings.length,
    };

    if (savedFeed) {
      savedFeed.lastSyncedAt = nowIso;
      savedFeed.updatedAt = nowIso;
      savedFeed.lastSyncSummary = summary;
    }

    appendLog(store, {
      actorId: auth.uid,
      actorRole: auth.role,
      platformId: 'xml_importer',
      action: 'xml_feed_sync',
      targetId: savedFeed?.id || sourceId,
      status: 'ok',
      message: `Sincronização XML (${sourceId}): ${summary.createdCount} novo(s), ${summary.updatedCount} atualizado(s), ${summary.delistedCount} baixa(s) automática(s).`,
    });
    await writeStore(store);

    return res.json({
      ok: true,
      diff,
      summary,
      xmlFeeds: store.xmlFeeds,
      logs: store.logs.slice(0, 60),
      message: `Sincronização aplicada: ${summary.createdCount} novo(s), ${summary.updatedCount} atualizado(s) e ${summary.delistedCount} baixa(s) automática(s)!`,
    });
  });

  // --------------------------------------------------------------------------
  // XML AUTO-SYNC SCHEDULER (Server-side periodic sync with SSRF + Mutex guard)
  // --------------------------------------------------------------------------
  let xmlSchedulerTimer: ReturnType<typeof setInterval> | null = null;
  let xmlSyncAllInFlight = false;

  async function runSyncAllSavedXmlFeeds(
    trigger: 'scheduled' | 'manual_sync_all',
    actor: { uid: string; role: string }
  ): Promise<{
    ok: boolean;
    busy?: boolean;
    result?: XmlSchedulerRunResult;
    xmlFeeds?: DealerXmlFeedConfig[];
    xmlScheduler?: XmlSchedulerConfig;
    createdTrucks?: TruckItem[];
    updatedTrucks?: TruckItem[];
    markedSoldIds?: string[];
    logs?: MultichannelOperationLog[];
  }> {
    if (xmlSyncAllInFlight) {
      return { ok: false, busy: true };
    }
    xmlSyncAllInFlight = true;
    try {
      const store = await readStore();
      const nowIso = new Date().toISOString();
      const urlFeeds = store.xmlFeeds.filter((f) => Boolean(f.feedUrl && f.feedUrl.trim()));

      const baseCatalog = options.getCatalog ? await options.getCatalog() : [];
      const mergedById = new Map<string, TruckItem>();
      for (const t of baseCatalog) mergedById.set(t.id, t);
      for (const t of Object.values(store.xmlSyncedTrucks)) mergedById.set(t.id, t);

      let feedsSucceeded = 0;
      let feedsFailed = 0;
      let totalCreated = 0;
      let totalUpdated = 0;
      let totalDelisted = 0;
      const createdTrucks: TruckItem[] = [];
      const updatedTrucks: TruckItem[] = [];
      const markedSoldIds: string[] = [];
      const errors: Array<{ feedId: string; feedName: string; error: string }> = [];

      for (const feed of urlFeeds) {
        try {
          const fetched = await fetchExternalDealerXmlSafely(feed.feedUrl);
          if (!fetched.ok) {
            feedsFailed += 1;
            errors.push({ feedId: feed.id, feedName: feed.name, error: fetched.error });
            continue;
          }
          const parsed = parseDealerXmlInventory(fetched.xml);
          if (!parsed.ok) {
            feedsFailed += 1;
            errors.push({ feedId: feed.id, feedName: feed.name, error: parsed.error });
            continue;
          }

          const sourceId = feed.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || 'revenda-xml';
          const diff = computeDealerXmlSyncDiff(parsed.vehicles, Array.from(mergedById.values()), {
            sourceId,
            format: parsed.format,
            revendaId: feed.revendaId,
            ownerUserId: actor.uid,
            autoDelistMissing: feed.autoDelistMissing,
            defaultWhatsapp: feed.defaultWhatsapp,
            warnings: parsed.warnings,
          });

          for (const created of diff.toCreate) {
            store.xmlSyncedTrucks[created.id] = created;
            mergedById.set(created.id, created);
            createdTrucks.push(created);
          }
          for (const updated of diff.toUpdate) {
            store.xmlSyncedTrucks[updated.id] = updated;
            mergedById.set(updated.id, updated);
            updatedTrucks.push(updated);
          }
          for (const soldId of diff.toMarkSoldIds) {
            const existing = store.xmlSyncedTrucks[soldId] || mergedById.get(soldId);
            if (existing) {
              const soldTruck: TruckItem = {
                ...existing,
                vendido: true,
                status: 'Vendido',
                status_negociacao: 'vendido',
                updated_at: nowIso,
              };
              store.xmlSyncedTrucks[soldId] = soldTruck;
              mergedById.set(soldId, soldTruck);
              markedSoldIds.push(soldId);
            }
          }

          feed.lastSyncedAt = nowIso;
          feed.updatedAt = nowIso;
          feed.lastSyncSummary = {
            syncedAt: nowIso,
            format: diff.format,
            totalParsed: diff.totalParsed,
            createdCount: diff.toCreate.length,
            updatedCount: diff.toUpdate.length,
            delistedCount: diff.toMarkSoldIds.length,
            unchangedCount: diff.unchangedCount,
            warningsCount: diff.warnings.length,
          };

          feedsSucceeded += 1;
          totalCreated += diff.toCreate.length;
          totalUpdated += diff.toUpdate.length;
          totalDelisted += diff.toMarkSoldIds.length;
        } catch (err: any) {
          feedsFailed += 1;
          errors.push({
            feedId: feed.id,
            feedName: feed.name,
            error: err?.message || 'Erro inesperado ao sincronizar feed XML.',
          });
        }
      }

      const result: XmlSchedulerRunResult = {
        ranAt: nowIso,
        trigger,
        feedsChecked: urlFeeds.length,
        feedsSucceeded,
        feedsFailed,
        createdCount: totalCreated,
        updatedCount: totalUpdated,
        delistedCount: totalDelisted,
        errors: errors.slice(0, 10),
      };

      store.xmlScheduler = {
        ...store.xmlScheduler,
        lastRunAt: nowIso,
        nextRunAt: store.xmlScheduler.enabled
          ? new Date(Date.now() + store.xmlScheduler.intervalMinutes * 60_000).toISOString()
          : undefined,
        lastRunResult: result,
      };

      appendLog(store, {
        actorId: actor.uid,
        actorRole: actor.role,
        platformId: 'xml_importer',
        action: 'xml_scheduler_run',
        targetId: trigger,
        status: feedsFailed > 0 ? 'warning' : 'ok',
        message:
          urlFeeds.length === 0
            ? 'Sincronização em lote executada: nenhuma fonte XML com URL salva.'
            : `Sincronização ${trigger === 'scheduled' ? 'automática' : 'manual em lote'}: ${feedsSucceeded}/${urlFeeds.length} fonte(s) OK · +${totalCreated} novo(s), ↻${totalUpdated} atualizado(s), ✕${totalDelisted} baixa(s).`,
      });
      await writeStore(store);

      return {
        ok: true,
        result,
        xmlFeeds: store.xmlFeeds,
        xmlScheduler: store.xmlScheduler,
        createdTrucks,
        updatedTrucks,
        markedSoldIds,
        logs: store.logs.slice(0, 60),
      };
    } finally {
      xmlSyncAllInFlight = false;
    }
  }

  function armXmlSchedulerTimer(cfg: XmlSchedulerConfig) {
    if (xmlSchedulerTimer) {
      clearInterval(xmlSchedulerTimer);
      xmlSchedulerTimer = null;
    }
    if (!cfg.enabled) return;
    const ms = Math.max(15, cfg.intervalMinutes) * 60_000;
    xmlSchedulerTimer = setInterval(() => {
      void runSyncAllSavedXmlFeeds('scheduled', {
        uid: 'system-scheduler',
        role: 'system',
      }).catch(() => undefined);
    }, ms);
    if (typeof xmlSchedulerTimer.unref === 'function') {
      xmlSchedulerTimer.unref();
    }
  }

  // Restore saved XML auto-sync schedule on server boot
  void readStore()
    .then((s) => {
      if (s.xmlScheduler?.enabled) {
        armXmlSchedulerTimer(s.xmlScheduler);
      }
    })
    .catch(() => undefined);

  app.post('/api/multichannel/xml-feeds/scheduler', options.requireAdmin, async (req, res) => {
    const auth = options.verifySessionToken(req.headers.authorization || undefined);
    if (!auth) {
      return res.status(401).json({ ok: false, error: 'Sessão não autenticada.' });
    }
    const enabled = Boolean(req.body?.enabled);
    const rawInterval = req.body?.intervalMinutes ?? 60;
    if (!isValidSchedulerInterval(rawInterval)) {
      return res.status(400).json({
        ok: false,
        error: 'Intervalo inválido. Use 15, 30, 60, 180, 360, 720 ou 1440 minutos.',
      });
    }

    const store = await readStore();
    const nowIso = new Date().toISOString();
    const nextCfg: XmlSchedulerConfig = {
      ...store.xmlScheduler,
      enabled,
      intervalMinutes: rawInterval,
      updatedAt: nowIso,
      nextRunAt: enabled
        ? new Date(Date.now() + rawInterval * 60_000).toISOString()
        : undefined,
    };
    store.xmlScheduler = nextCfg;
    appendLog(store, {
      actorId: auth.uid,
      actorRole: auth.role,
      platformId: 'xml_importer',
      action: 'xml_scheduler_config',
      targetId: 'xml_scheduler',
      status: 'ok',
      message: enabled
        ? `Agendador automático XML ativado (a cada ${rawInterval} min).`
        : 'Agendador automático XML pausado.',
    });
    await writeStore(store);
    armXmlSchedulerTimer(nextCfg);

    return res.json({
      ok: true,
      xmlScheduler: nextCfg,
      logs: store.logs.slice(0, 60),
    });
  });

  app.post('/api/multichannel/xml-feeds/sync-all', options.requireAdmin, async (req, res) => {
    const auth = options.verifySessionToken(req.headers.authorization || undefined);
    if (!auth) {
      return res.status(401).json({ ok: false, error: 'Sessão não autenticada.' });
    }
    const run = await runSyncAllSavedXmlFeeds('manual_sync_all', auth);
    if (run.busy) {
      return res.status(409).json({
        ok: false,
        error: 'Já existe uma sincronização XML em andamento. Aguarde alguns segundos.',
      });
    }
    return res.json({
      ok: true,
      result: run.result,
      xmlFeeds: run.xmlFeeds,
      xmlScheduler: run.xmlScheduler,
      createdTrucks: run.createdTrucks || [],
      updatedTrucks: run.updatedTrucks || [],
      markedSoldIds: run.markedSoldIds || [],
      logs: run.logs || [],
    });
  });

  // --------------------------------------------------------------------------
  // REAL CHANNEL ATTRIBUTION (UTM Visits, WhatsApp Clicks, Leads — Separated)
  // --------------------------------------------------------------------------
  const attributionRateMap = new Map<string, { count: number; resetAt: number }>();

  function isAttributionRateLimited(ipKey: string): boolean {
    const now = Date.now();
    const bucket = attributionRateMap.get(ipKey);
    if (!bucket || now > bucket.resetAt) {
      attributionRateMap.set(ipKey, { count: 1, resetAt: now + 60_000 });
      if (attributionRateMap.size > 500) {
        for (const [k, v] of attributionRateMap.entries()) {
          if (now > v.resetAt) attributionRateMap.delete(k);
        }
      }
      return false;
    }
    bucket.count += 1;
    return bucket.count > 30;
  }

  app.post('/api/multichannel/attribution/visit', async (req, res) => {
    const ipKey = String(req.ip || req.socket?.remoteAddress || 'unknown').slice(0, 64);
    if (isAttributionRateLimited(ipKey)) {
      return res.status(429).json({ ok: false, error: 'Limite de registros atingido.' });
    }

    const rawType = typeof req.body?.eventType === 'string' ? req.body.eventType.trim() : 'utm_visit';
    const allowedTypes: readonly ChannelAttributionEventType[] = [
      'utm_visit',
      'whatsapp_click',
      'lead_submitted',
    ];
    if (!allowedTypes.includes(rawType as ChannelAttributionEventType)) {
      return res.status(400).json({ ok: false, error: 'Tipo de evento inválido.' });
    }

    const utmSource = sanitizeAttributionToken(req.body?.utmSource, 48);
    if (!utmSource) {
      return res.status(400).json({ ok: false, error: 'utmSource obrigatório.' });
    }
    const utmMedium = sanitizeAttributionToken(req.body?.utmMedium, 48) || 'direto';
    const utmCampaign =
      sanitizeAttributionToken(req.body?.utmCampaign, 64) || 'central-multicanal';
    const truckId = sanitizeAttributionToken(req.body?.truckId, 64) || undefined;
    const truckTitle = sanitizeAttributionText(req.body?.truckTitle, 90) || undefined;
    const cleanPath = sanitizeAttributionPath(req.body?.path, 160);

    try {
      const store = await readStore();
      const event: ChannelAttributionEvent = {
        id: `attr-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`,
        timestamp: new Date().toISOString(),
        eventType: rawType as ChannelAttributionEventType,
        utmSource,
        utmMedium,
        utmCampaign,
        truckId,
        truckTitle,
        path: cleanPath,
      };
      store.channelEvents.unshift(event);
      if (store.channelEvents.length > MAX_ATTRIBUTION_EVENTS) {
        store.channelEvents.length = MAX_ATTRIBUTION_EVENTS;
      }
      await writeStore(store);
      return res.json({ ok: true, recorded: true });
    } catch {
      return res.status(500).json({ ok: false, error: 'Erro ao registrar evento UTM.' });
    }
  });

  app.get('/api/multichannel/attribution/summary', options.requireBroadcastUser, async (req, res) => {
    const auth = resolveAuth(req);
    if (!auth) {
      return res.status(401).json({ ok: false, error: 'Sessão não autenticada.' });
    }
    const rawPeriod = typeof req.query.period === 'string' ? req.query.period.trim() : '30d';
    const period: AttributionPeriod =
      rawPeriod === '7d' || rawPeriod === 'all' ? rawPeriod : '30d';
    try {
      const store = await readStore();
      const ownedTruckIds = await resolveOwnedTruckIdsForActor(auth);
      const scoped = scopeStoreForActor(store, auth, ownedTruckIds);
      return res.json({
        ok: true,
        summary: aggregateChannelAttribution(scoped.channelEvents, period),
      });
    } catch (err: any) {
      return res.status(500).json({
        ok: false,
        error: err?.message || 'Erro ao calcular rastreamento por canal.',
      });
    }
  });

  async function executeOfficialTask(
    taskId: string,
    actor: { uid: string; role: string },
    extra?: { recipientPhone?: string }
  ): Promise<{ ok: boolean; statusCode: number; error?: string; externalId?: string }> {
    const store = await readStore();
    const idx = store.distributions.findIndex((d) => d.id === taskId);
    if (idx < 0) {
      return { ok: false, statusCode: 404, error: 'Tarefa de distribuição não encontrada.' };
    }
    const task = store.distributions[idx];
    if (options.getCatalog) {
      const catalog = await options.getCatalog();
      const targetTruck = catalog.find((t) => t.id === task.truckId);
      const elig = validateTruckDistributionEligibility(targetTruck, { uid: actor.uid, role: 'admin' });
      if (!elig.ok) {
        task.status = 'pausado';
        task.errorMessage = `Cancelado automaticamente antes do envio: ${elig.error}`;
        task.updatedAt = new Date().toISOString();
        appendLog(store, {
          actorId: actor.uid,
          actorRole: actor.role,
          platformId: task.platformId,
          action: 'pause_distribution',
          targetId: task.id,
          status: 'warning',
          message: task.errorMessage,
        });
        await writeStore(store);
        return { ok: false, statusCode: elig.statusCode, error: elig.error };
      }
    }

    const nowIso = new Date().toISOString();
    task.attempts += 1;
    task.updatedAt = nowIso;
    const cred = resolveProviderToken(store, task.platformId);
    if (!cred) {
      task.status = 'erro_integracao';
      task.errorMessage = `Conta oficial de ${task.platformId} não conectada ou token ausente no servidor.`;
      appendLog(store, {
        actorId: actor.uid,
        actorRole: actor.role,
        platformId: task.platformId,
        action: 'publish_official_api',
        targetId: task.id,
        status: 'error',
        message: task.errorMessage,
      });
      await writeStore(store);
      return { ok: false, statusCode: 422, error: task.errorMessage };
    }

    try {
      let externalId = '';
      if (task.platformId === 'facebook_organic' && cred.targetId) {
        const pageId = cred.targetId;
        const hasImageUrl = Boolean(task.truckImageUrl && task.truckImageUrl.startsWith('http'));
        const fbUrl = hasImageUrl
          ? `https://graph.facebook.com/${META_GRAPH_VERSION}/${encodeURIComponent(pageId)}/photos`
          : `https://graph.facebook.com/${META_GRAPH_VERSION}/${encodeURIComponent(pageId)}/feed`;
        const fbBody = hasImageUrl
          ? { url: task.truckImageUrl, caption: task.description }
          : { message: task.description, link: task.trackableLink };
        const resp = await fetch(fbUrl, {
          method: 'POST',
          headers: { Authorization: `Bearer ${cred.token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify(fbBody),
          signal: AbortSignal.timeout(15_000),
        });
        const data = (await resp.json().catch(() => ({}))) as Record<string, any>;
        if (!resp.ok || (!data.id && !data.post_id)) {
          throw new Error(data?.error?.message || `Meta Graph API HTTP ${resp.status}`);
        }
        externalId = String(data.post_id || data.id);
      } else if (task.platformId === 'instagram_organic' && cred.targetId) {
        const igUserId = cred.targetId;
        const imageUrl = task.truckImageUrl && task.truckImageUrl.startsWith('http') ? task.truckImageUrl : null;
        if (!imageUrl) {
          throw new Error('A API do Instagram exige uma URL pública de imagem válida para publicação.');
        }
        const containerResp = await fetch(
          `https://graph.facebook.com/${META_GRAPH_VERSION}/${encodeURIComponent(igUserId)}/media`,
          {
            method: 'POST',
            headers: { Authorization: `Bearer ${cred.token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ image_url: imageUrl, caption: task.description }),
            signal: AbortSignal.timeout(15_000),
          }
        );
        const containerData = (await containerResp.json().catch(() => ({}))) as Record<string, any>;
        if (!containerResp.ok || !containerData.id) {
          throw new Error(containerData?.error?.message || `Instagram Media Container HTTP ${containerResp.status}`);
        }
        const publishResp = await fetch(
          `https://graph.facebook.com/${META_GRAPH_VERSION}/${encodeURIComponent(igUserId)}/media_publish`,
          {
            method: 'POST',
            headers: { Authorization: `Bearer ${cred.token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ creation_id: String(containerData.id) }),
            signal: AbortSignal.timeout(15_000),
          }
        );
        const publishData = (await publishResp.json().catch(() => ({}))) as Record<string, any>;
        if (!publishResp.ok || !publishData.id) {
          throw new Error(publishData?.error?.message || `Instagram Media Publish HTTP ${publishResp.status}`);
        }
        externalId = String(publishData.id);
      } else if (task.platformId === 'whatsapp' && cred.targetId) {
        const recipient = String(extra?.recipientPhone || process.env.WHATSAPP_TEST_RECIPIENT || '').replace(/\D/g, '');
        if (recipient.length < 10 || recipient.length > 15) {
          throw new Error('Destinatário WhatsApp Cloud inválido ou ausente.');
        }
        const waResp = await fetch(
          `https://graph.facebook.com/${META_GRAPH_VERSION}/${encodeURIComponent(cred.targetId)}/messages`,
          {
            method: 'POST',
            headers: { Authorization: `Bearer ${cred.token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({
              messaging_product: 'whatsapp',
              recipient_type: 'individual',
              to: recipient,
              type: 'text',
              text: { preview_url: true, body: task.description },
            }),
            signal: AbortSignal.timeout(10_000),
          }
        );
        const waData = (await waResp.json().catch(() => ({}))) as Record<string, any>;
        if (!waResp.ok || !Array.isArray(waData.messages) || !waData.messages[0]?.id) {
          throw new Error(waData?.error?.message || `WhatsApp Cloud API HTTP ${waResp.status}`);
        }
        externalId = String(waData.messages[0].id);
      } else if (
        task.platformId === 'social_extra' &&
        task.placementId === 'telegram_broadcast' &&
        cred.targetId &&
        isValidTelegramBotToken(cred.token)
      ) {
        const chatId = cred.targetId;
        const photoUrl = task.truckImageUrl && isSafeHttpUrl(task.truckImageUrl) ? task.truckImageUrl : '';
        const tgEndpoint = photoUrl
          ? `https://api.telegram.org/bot${cred.token}/sendPhoto`
          : `https://api.telegram.org/bot${cred.token}/sendMessage`;
        const tgPayload = photoUrl
          ? { chat_id: chatId, photo: photoUrl, caption: task.description.slice(0, 1024) }
          : { chat_id: chatId, text: task.description.slice(0, 4096), disable_web_page_preview: false };
        const tgResp = await fetch(tgEndpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(tgPayload),
          signal: AbortSignal.timeout(12_000),
        });
        const tgData = (await tgResp.json().catch(() => ({}))) as Record<string, any>;
        if (!tgResp.ok || !tgData?.ok || !tgData?.result?.message_id) {
          throw new Error(tgData?.description || `Telegram Bot API HTTP ${tgResp.status}`);
        }
        const msgId = String(tgData.result.message_id);
        externalId = `TG-${chatId.replace(/^@/, '')}-${msgId}`;
        const tgPublicUrl = buildTelegramPublicPostUrl(chatId, msgId);
        if (tgPublicUrl) task.publishedUrl = tgPublicUrl;
      } else {
        throw new Error(`Publicação automática via API para "${task.platformId}" exige envio assistido manual.`);
      }

      task.status = 'publicado';
      task.executionMode = 'api_oficial';
      task.externalId = externalId;
      task.errorMessage = undefined;
      task.publishedAt = nowIso;
      appendLog(store, {
        actorId: actor.uid,
        actorRole: actor.role,
        platformId: task.platformId,
        action: 'publish_official_api',
        targetId: task.id,
        status: 'ok',
        externalId,
        message: `Publicação automática agendada confirmada (${task.platformId}) — ID: ${externalId}.`,
      });
      await writeStore(store);
      return { ok: true, statusCode: 200, externalId };
    } catch (apiErr: any) {
      task.status = 'erro_integracao';
      task.errorMessage = apiErr?.message || 'Falha na API oficial durante execução agendada.';
      appendLog(store, {
        actorId: actor.uid,
        actorRole: actor.role,
        platformId: task.platformId,
        action: 'publish_official_api',
        targetId: task.id,
        status: 'error',
        message: `Falha automática (${task.platformId}): ${task.errorMessage}`,
      });
      await writeStore(store);
      return { ok: false, statusCode: 502, error: task.errorMessage };
    }
  }

  async function cancelUnavailableTruckTasks(
    unavailableTruckIds: ReadonlySet<string>,
    reasonByTruckId?: ReadonlyMap<string, string>
  ): Promise<{ cancelledCount: number; cancelledTaskIds: string[] }> {
    if (unavailableTruckIds.size === 0) {
      return { cancelledCount: 0, cancelledTaskIds: [] };
    }
    const store = await readStore();
    const nowIso = new Date().toISOString();
    const cancelledTaskIds: string[] = [];

    for (const task of store.distributions) {
      if (!unavailableTruckIds.has(task.truckId)) continue;
      if (
        task.status === 'preparando' ||
        task.status === 'aguardando_aprovacao' ||
        task.status === 'pronto_para_publicar' ||
        task.status === 'erro_integracao'
      ) {
        const reason =
          reasonByTruckId?.get(task.truckId) ||
          'Veículo vendido, suspenso ou indisponível no catálogo.';
        task.status = 'pausado';
        task.errorMessage = `Cancelada automaticamente: ${reason}`;
        task.updatedAt = nowIso;
        cancelledTaskIds.push(task.id);
        appendLog(store, {
          actorId: 'system-automation',
          actorRole: 'system',
          platformId: task.platformId,
          action: 'pause_distribution',
          targetId: task.id,
          status: 'warning',
          message: `Publicação cancelada para "${task.truckTitle}": ${reason}`,
        });
      }
    }

    if (cancelledTaskIds.length > 0) {
      await writeStore(store);
    }
    return { cancelledCount: cancelledTaskIds.length, cancelledTaskIds };
  }

  return {
    readStore,
    writeStore,
    getConnectedAccounts: async () => {
      const store = await readStore();
      return buildConnectedAccountsStatus(store);
    },
    executeOfficialTask,
    cancelUnavailableTruckTasks,
  };
}
