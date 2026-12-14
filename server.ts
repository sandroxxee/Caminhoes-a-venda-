import express from 'express';
import http from 'node:http';
import { createServer as createViteServer } from 'vite';
import {
  buildNoopViteClientStub,
  resolveViteDevServerSettings,
} from './src/utils/viteDevServerConfig';
import path from 'path';
import os from 'os';
import crypto from 'crypto';
import fs from 'fs/promises';
import { gzipSync } from 'zlib';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  validateAttachmentPayload,
  sanitizeSvgMarkup,
  normalizePdfBlueprint,
  normalizeHexColor,
  buildLocalStrategistContingencyReply,
  buildLocalPdfBlueprintContingency,
  buildLocalSvgIconsContingency,
  type AssistantSpecialistMode,
} from './src/utils/aiStudioFreeTools';
import {
  parseValidatedImageDataUrl,
  sanitizeImageAspectRatio,
} from './src/creative/aiImageLabEngine';
import {
  validateAnimateVideoRequest,
  classifyGeminiVideoError,
  buildDualMotionCinemaPrompt,
} from './src/utils/videoAnimation';
import {
  loadGeminiAccountsFromEnv,
  VideoAccountPool,
  PoolStrategy,
  FailoverAttemptRecord,
} from './src/utils/videoAccountPool';
import { clampFinalizeDurationSec } from './src/utils/videoContainerFixer';
import {
  validateFacebookExportOptions,
  buildFacebookFfmpegArgs,
  parseFacebookProbeOutput,
  buildFacebookExportFilename,
} from './src/utils/facebookVideoExport';
import { validateSocialCopyAiRequest } from './src/utils/smartShare';
import {
  validatePromoKitAiRequest,
  buildLocalPromoKitCaptions,
} from './src/utils/promoKit';
import { validateCreativeStudioAiRequest } from './src/utils/socialCreativeStudio';
import {
  validatePaidAdsCampaignRequest,
  normalizePaidAdsAiResponse,
  buildInstantPaidAdsPack,
} from './src/utils/paidAdsIntelligence';
import {
  sanitizeExtractedListingFields,
  parseListingDescription,
} from './src/utils/listingDescriptionParser';
import {
  buildLocalSticker3DPlan,
  type Sticker3DVehicleContext,
} from './src/utils/sticker3dPromptEngine';
import {
  FLOW_LIGHTWEIGHT_GEMINI_MODEL,
  MAX_TOTAL_ASSEMBLY_BYTES,
  formatFlowPromptForAspectRatio,
  getDefaultFlowScenePacks,
  getFlowScenePackById,
  normalizeAssemblyRequestOptions,
  validateFlowSceneRefinementRequest,
  validateUploadedSceneClip,
  validateUploadedVoiceover,
} from './src/utils/googleFlowCommercial';
import {
  assembleCommercialVideoWithFfmpeg,
  type UploadedBinaryPart,
} from './src/utils/commercialAssemblerServer';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  DEFAULT_PROFILE_TABLE_CANDIDATES,
  DEFAULT_LISTING_TABLE_CANDIDATES,
  DEFAULT_IMAGE_TABLE_CANDIDATES,
  isValidSqlIdentifier,
  extractDiscoveredTableNamesFromOpenApi,
  extractSupabaseStorageBucketFromUrl,
  validateSupabaseUrl,
  mapSupabaseRowToUserProfile,
  mapSupabaseRowToTruckItem,
  validatePullProfileRequest,
} from './src/utils/supabaseProfileMapper';
import {
  classifySupabaseError,
  sanitizeDiagnosticRow,
  type SupabaseTableProbeResult,
} from './src/utils/supabaseTest';
import {
  validateRegistrationPayload,
  validateProfileUpdatePayload,
  validateSellerActivationRequirements,
} from './src/utils/accessControl';
import {
  DEFAULT_SITE_SETTINGS,
  validateSiteSettingsInput,
  validateUploadedImagePayload,
  type SiteSettings,
} from './src/utils/siteAppearance';
import { ActiveSessionRegistry, type SessionSlotReservation } from './src/utils/authSessions';
import {
  validateFacebookAdUrl,
  extractFacebookHtmlMetadata,
  splitBatchFacebookPosts,
  parseFacebookListingText,
  validateScreenshotDataUrl,
  MAX_FACEBOOK_BATCH_ADS,
  type ExtractedFacebookAd,
} from './src/utils/facebookAdExtractor';
import type {
  AdSenseSettings,
  BroadcastCampaign,
  CategoriaVeiculo,
  GlobalBannerConfig,
  TruckItem,
  UserProfile,
  UserRole,
} from './src/types';
import {
  generateAdsTxtSnippet,
  validateAdSenseSettings,
} from './src/utils/adSenseSlots';
import {
  validateEmailDispatchPayload,
  validateWhatsAppDispatchPayload,
  validateCampaignInput,
  validateGlobalBannerInput,
  validateBulkTruckUpdateInput,
  validateWebhookHttpsUrl,
  extractRecipientsFromSupabaseData,
} from './src/utils/broadcastEngine';
import {
  buildRobotsTxt,
  buildSitemapReport,
  buildSitemapXml,
  injectTruckOpenGraphIntoHtml,
} from './src/utils/seoServerMeta';
import {
  DEFAULT_PORTAL_SEO_CONFIG,
  normalizePortalSeoConfig,
  validatePortalSeoConfig,
  type PortalSeoConfig,
} from './src/utils/seoConfig';
import { injectRouteSeoIntoHtml } from './src/utils/dynamicSeo';
import { estimateHeavyVehicleFipe } from './src/utils/fipeLookup';
import { evaluateProductionReadiness } from './src/utils/runtimeMode';
import { INITIAL_TRUCKS, INITIAL_USERS } from './src/data/mockData';
import { SwrCache } from './src/utils/supabaseCatalogCache';
import { SlidingWindowRateLimiter } from './src/utils/authRateLimit';
import {
  readPersistedXmlOverlay,
  registerMultichannelRoutes,
} from './src/utils/multichannelServerHandler';
import { registerPartnerLeadRoutes } from './src/utils/partnerLeadsServerHandler';
import { registerCommercialInspectionRoutes } from './src/utils/commercialInspectionServerHandler';
import { registerDocumentFillRoutes } from './src/utils/documentFillServerHandler';
import {
  createGeminiRouteHandlers,
  enforceRateLimitForActor,
  paidMediaAiUsageLimiter,
  recordGeminiDiagnostic,
} from './src/utils/geminiServerHandler';
import {
  AdminPersistenceStore,
  registerAdminPersistenceRoutes,
} from './src/utils/adminPersistenceHandler';
import {
  ListingMetricsStore,
  registerListingMetricsRoutes,
} from './src/utils/listingMetricsStore';
import {
  ListingReportsStore,
  registerListingReportsRoutes,
} from './src/utils/listingReportsHandler';
import {
  createResendEmailBatchSender,
  PlatformNotificationsStore,
  registerPlatformNotificationRoutes,
} from './src/utils/platformNotificationsHandler';
import {
  applySevenDayAutoRepublish,
  detectDuplicateListing,
  evaluateListingAutoQuality,
  isUnrealisticPriceBelowFipe,
} from './src/utils/listingQualityAndDuplicate';
import {
  checkListingSpamPayload,
  evaluateListingSubmissionIntelligence,
  evaluateQualityScore,
} from './src/utils/intelligenceCenter';
import {
  IntelligenceCenterStore,
  registerIntelligenceCenterRoutes,
} from './src/utils/intelligenceCenterHandler';
import { MultiProviderAiOrchestrator } from './src/utils/aiOrchestrator';
import {
  GrowthOperationsStore,
  registerGrowthOperationsRoutes,
} from './src/utils/growthOperationsStore';
import { validateTruckDistributionEligibility } from './src/utils/multichannelQueueHelpers';
import { buildMetaAiaCsvFeed, buildMetaAiaXmlFeed } from './src/utils/multichannelQueueHelpers';
import {
  buildSupabaseListingRow,
  createEmptyLocalListingsStore,
  isUuidString,
  isValidListingId,
  mergeCatalogWithLocalListings,
  stripSupabaseIdPrefix,
  validateCreateListingPayload,
  validateUpdateListingPayload,
  type LocalListingsStoreData,
} from './src/utils/listingsStore';
import {
  UserProfileStore,
  validateAvatarDataUrl,
} from './src/utils/userProfileStore';
import {
  GOOGLE_OAUTH_NONCE_COOKIE,
  buildGoogleProfileAuthUrl,
  consumeGoogleOAuthState,
  createGoogleOAuthState,
  exchangeGoogleProfileCode,
  getGoogleProfileCallbackUrl,
  renderGoogleOAuthCallbackHtml,
  type GoogleProfileOAuthMode,
} from './src/utils/googleProfileOAuth';
import {
  BoundedTtlCache,
  applyHttpConnectionOptimizations,
  applyStaticCacheHeaders,
  compressPayloadBuffer,
  computeWeakEtag,
  createDynamicCompressionMiddleware,
  createPrecompressedStaticMiddleware,
  selectBestEncoding,
} from './src/utils/serverPerformance';

const execFileAsync = promisify(execFile);
const AUTH_ATTEMPT_WINDOW_MS = 15 * 60_000;
const loginIdentityAttemptLimiter = new SlidingWindowRateLimiter(5, AUTH_ATTEMPT_WINDOW_MS);

function createLoginAttemptKey(clientIp: string, email: string): string {
  const digest = crypto.createHash('sha256').update(`${clientIp}\u0000${email}`).digest('hex');
  return `login:${digest}`;
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function createAiClientForKey(apiKey: string) {
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getAiClient() {
  const candidates = videoAccountPool.getCandidateOrder();
  if (candidates.length > 0) {
    return createAiClientForKey(candidates[0].apiKey);
  }
  const apiKey = process.env.GEMINI_API_KEY || '';
  if (!apiKey) return null;
  return createAiClientForKey(apiKey);
}

// Dedicated module-scope TTS client using v1beta for speechMetadata / speechConfig compatibility
const ttsAi = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

const videoAccountPool = new VideoAccountPool(
  loadGeminiAccountsFromEnv(process.env),
  'round-robin'
);

function isGeminiQuotaExhaustedError(error: any): boolean {
  const status = Number(error?.status || error?.statusCode || 0);
  const msg = String(error?.message || '').toLowerCase();
  return (
    status === 429 ||
    msg.includes('resource_exhausted') ||
    msg.includes('exceeded your current quota') ||
    msg.includes('rate limit')
  );
}

async function executeWithGeminiPool<T>(
  operationLabel: string,
  fn: (ai: GoogleGenAI, accountLabel: string) => Promise<T>
): Promise<{ result: T; accountLabel: string }> {
  const candidates = videoAccountPool.getCandidateOrder();
  if (candidates.length === 0) {
    const fallbackClient = getAiClient();
    if (!fallbackClient) {
      const missingErr: any = new Error('GEMINI_API_KEY não configurada no servidor.');
      missingErr.status = 400;
      missingErr.requiresApiKey = true;
      throw missingErr;
    }
    const result = await fn(fallbackClient, 'Chave Padrão');
    return { result, accountLabel: 'Chave Padrão' };
  }

  let lastError: any = null;
  for (const acc of candidates) {
    try {
      const client = createAiClientForKey(acc.apiKey);
      const result = await fn(client, acc.label);
      videoAccountPool.recordSuccess(acc.id, `${operationLabel} concluído`);
      return { result, accountLabel: acc.label };
    } catch (err: any) {
      lastError = err;
      const status = Number(err?.status || err?.statusCode || 500);
      const classification = videoAccountPool.recordFailure(acc.id, status, err?.message);
      if (!classification.retryNextAccount) {
        break;
      }
    }
  }
  throw lastError;
}

interface ServerSupabaseConfig {
  configured: boolean;
  error?: string;
  url?: string;
  host?: string;
  apiKey?: string;
  keyMode?: 'service_role' | 'anon';
  client?: SupabaseClient;
  defaultProfilesTable?: string;
  defaultListingsTable?: string;
  defaultImagesTable?: string;
}

interface DiscoveredTableInfo {
  name: string;
  count: number | null;
}

let cachedSupabaseClientKey = '';
let cachedSupabaseClientInstance: SupabaseClient | null = null;

// Server-side metadata caches so Supabase queries never repeat discovery/FK/bucket probes
const discoveredTablesCache = new SwrCache<DiscoveredTableInfo[]>({
  freshTtlMs: 5 * 60_000,
  staleTtlMs: 30 * 60_000,
});
const imageFkColumnCache = new Map<string, string>();
const storageBucketCache = new Map<string, string>();
const listingsOrderSupportCache = new Map<string, boolean>();

function getServerSupabaseConfig(): ServerSupabaseConfig {
  const rawUrl = process.env.SUPABASE_URL || '';
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const anonKey = (process.env.SUPABASE_ANON_KEY || '').trim();
  const key = serviceKey || anonKey;

  const defaultProfilesTable = isValidSqlIdentifier(process.env.SUPABASE_PROFILES_TABLE)
    ? process.env.SUPABASE_PROFILES_TABLE!.trim()
    : undefined;
  const defaultListingsTable = isValidSqlIdentifier(process.env.SUPABASE_LISTINGS_TABLE)
    ? process.env.SUPABASE_LISTINGS_TABLE!.trim()
    : undefined;
  const defaultImagesTable = isValidSqlIdentifier(process.env.SUPABASE_IMAGES_TABLE)
    ? process.env.SUPABASE_IMAGES_TABLE!.trim()
    : undefined;

  if (!rawUrl.trim() || !key) {
    return {
      configured: false,
      error:
        'Configure SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY (ou SUPABASE_ANON_KEY) em Settings > Secrets para conectar ao seu projeto Supabase.',
      defaultProfilesTable,
      defaultListingsTable,
      defaultImagesTable,
    };
  }

  const urlCheck = validateSupabaseUrl(rawUrl);
  if (!urlCheck.ok) {
    return {
      configured: false,
      error: urlCheck.error,
      defaultProfilesTable,
      defaultListingsTable,
      defaultImagesTable,
    };
  }

  const clientCacheKey = `${urlCheck.url}::${key}`;
  if (!cachedSupabaseClientInstance || cachedSupabaseClientKey !== clientCacheKey) {
    cachedSupabaseClientInstance = createClient(urlCheck.url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    cachedSupabaseClientKey = clientCacheKey;
  }

  return {
    configured: true,
    url: urlCheck.url,
    host: urlCheck.host,
    apiKey: key,
    keyMode: serviceKey ? 'service_role' : 'anon',
    client: cachedSupabaseClientInstance,
    defaultProfilesTable,
    defaultListingsTable,
    defaultImagesTable,
  };
}

function isMissingTableOrColumnError(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false;
  const code = String(err.code || '').toUpperCase();
  const msg = String(err.message || '').toLowerCase();
  return (
    code === '42P01' ||
    code === '42703' ||
    code === 'PGRST205' ||
    code === 'PGRST204' ||
    msg.includes('could not find the table') ||
    msg.includes('does not exist') ||
    msg.includes('schema cache')
  );
}

async function discoverSupabasePublicTablesUncached(
  cfg: ServerSupabaseConfig
): Promise<DiscoveredTableInfo[]> {
  if (!cfg.configured || !cfg.client || !cfg.url || !cfg.apiKey) return [];

  let tableNames: string[] = [];
  try {
    const resp = await fetch(`${cfg.url}/rest/v1/`, {
      method: 'GET',
      signal: AbortSignal.timeout(4500),
      headers: {
        apikey: cfg.apiKey,
        Authorization: `Bearer ${cfg.apiKey}`,
        Accept: 'application/openapi+json, application/json',
      },
    });
    if (resp.ok) {
      const spec = await resp.json().catch(() => null);
      tableNames = extractDiscoveredTableNamesFromOpenApi(spec);
    }
  } catch {
    // OpenAPI endpoint may be disabled; fall back to probing known candidate names
  }

  if (tableNames.length === 0) {
    tableNames = Array.from(
      new Set<string>([
        ...(cfg.defaultListingsTable ? [cfg.defaultListingsTable] : []),
        ...(cfg.defaultProfilesTable ? [cfg.defaultProfilesTable] : []),
        ...(cfg.defaultImagesTable ? [cfg.defaultImagesTable] : []),
        ...DEFAULT_LISTING_TABLE_CANDIDATES,
        ...DEFAULT_PROFILE_TABLE_CANDIDATES,
        ...DEFAULT_IMAGE_TABLE_CANDIDATES,
      ])
    );
  }

  const bounded = tableNames.slice(0, 25);
  const results = await Promise.all(
    bounded.map(async (name): Promise<DiscoveredTableInfo | null> => {
      try {
        const { count, error } = await cfg.client!
          .from(name)
          .select('*', { count: 'exact', head: true });
        if (error) return null;
        return { name, count: typeof count === 'number' ? count : null };
      } catch {
        return null;
      }
    })
  );

  return results
    .filter((entry): entry is DiscoveredTableInfo => entry !== null)
    .sort((a, b) => (b.count ?? -1) - (a.count ?? -1) || a.name.localeCompare(b.name));
}

async function discoverSupabasePublicTables(
  cfg: ServerSupabaseConfig,
  options?: { forceRefresh?: boolean }
): Promise<DiscoveredTableInfo[]> {
  if (!cfg.configured || !cfg.url) return [];
  const cacheKey = `${cfg.url}::${cfg.keyMode || 'anon'}`;
  const { value } = await discoveredTablesCache.getOrFetch(
    cacheKey,
    () => discoverSupabasePublicTablesUncached(cfg),
    { forceRefresh: options?.forceRefresh }
  );
  return value;
}

async function resolveSupabaseTable(
  client: SupabaseClient,
  explicitTable: string | undefined,
  envDefault: string | undefined,
  candidates: readonly string[],
  discoveredTables?: readonly DiscoveredTableInfo[]
): Promise<{ table: string; count: number | null } | null> {
  // 1. Explicit table or env default always wins if it exists
  for (const preferred of [explicitTable, envDefault]) {
    if (preferred && isValidSqlIdentifier(preferred)) {
      const fromCache = discoveredTables?.find((t) => t.name === preferred);
      if (fromCache) {
        return { table: fromCache.name, count: fromCache.count };
      }
      const { count, error } = await client
        .from(preferred)
        .select('*', { count: 'exact', head: true });
      if (!error) {
        return { table: preferred, count: typeof count === 'number' ? count : null };
      }
      if (!isMissingTableOrColumnError(error)) {
        throw new Error(`Erro ao consultar tabela "${preferred}" no Supabase: ${error.message}`);
      }
    }
  }

  // 2. Otherwise inspect all matching candidates and prefer the one with the most rows
  const matches: Array<{ table: string; count: number | null; order: number }> = [];
  for (let i = 0; i < candidates.length; i++) {
    const table = candidates[i];
    if (!isValidSqlIdentifier(table)) continue;

    if (discoveredTables && discoveredTables.length > 0) {
      const found = discoveredTables.find((t) => t.name === table);
      if (found) {
        matches.push({ table: found.name, count: found.count, order: i });
      }
      continue;
    }

    const { count, error } = await client
      .from(table)
      .select('*', { count: 'exact', head: true });

    if (!error) {
      matches.push({ table, count: typeof count === 'number' ? count : null, order: i });
    } else if (!isMissingTableOrColumnError(error)) {
      throw new Error(`Erro ao consultar tabela "${table}" no Supabase: ${error.message}`);
    }
  }

  if (matches.length === 0) return null;
  matches.sort((a, b) => (b.count ?? -1) - (a.count ?? -1) || a.order - b.order);
  return { table: matches[0].table, count: matches[0].count };
}

const LISTING_OWNER_FK_COLUMNS = [
  'user_id',
  'profile_id',
  'vendedor_id',
  'owner_id',
  'usuario_id',
  'author_id',
] as const;

const IMAGE_LISTING_FK_COLUMNS = [
  'anuncio_id',
  'truck_id',
  'caminhao_id',
  'veiculo_id',
  'vehicle_id',
  'listing_id',
  'ad_id',
] as const;

async function fetchRelatedImagesForListings(
  client: SupabaseClient,
  imagesTable: string,
  listingIds: readonly string[],
  cacheScope = 'default'
): Promise<Map<string, Record<string, unknown>[]>> {
  const imagesByListingId = new Map<string, Record<string, unknown>[]>();
  if (!listingIds.length || !isValidSqlIdentifier(imagesTable)) return imagesByListingId;

  const uniqueIds = Array.from(new Set(listingIds.filter(Boolean)));
  if (uniqueIds.length === 0) return imagesByListingId;

  const fkCacheKey = `${cacheScope}::${imagesTable}`;
  const cachedFk = imageFkColumnCache.get(fkCacheKey);
  const candidateFkCols = cachedFk
    ? [cachedFk, ...IMAGE_LISTING_FK_COLUMNS.filter((c) => c !== cachedFk)]
    : [...IMAGE_LISTING_FK_COLUMNS];

  const batches: string[][] = [];
  for (let offset = 0; offset < uniqueIds.length; offset += 100) {
    batches.push(uniqueIds.slice(offset, offset + 100));
  }

  for (const fkCol of candidateFkCols) {
    // Query all ID batches in parallel for maximum throughput
    const batchResults = await Promise.all(
      batches.map((batch) =>
        client.from(imagesTable).select('*').in(fkCol, batch).limit(1000)
      )
    );

    const firstError = batchResults.find((r) => r.error)?.error || null;
    if (!firstError) {
      imageFkColumnCache.set(fkCacheKey, fkCol);
      for (const res of batchResults) {
        if (!Array.isArray(res.data)) continue;
        for (const imgRow of res.data as Record<string, unknown>[]) {
          const key = String(imgRow[fkCol] ?? '').trim();
          if (!key) continue;
          const bucket = imagesByListingId.get(key) || [];
          bucket.push(imgRow);
          imagesByListingId.set(key, bucket);
        }
      }
      break;
    }

    if (!isMissingTableOrColumnError(firstError)) {
      break;
    }
  }

  return imagesByListingId;
}

async function resolveSupabaseStorageBucket(
  cfg: ServerSupabaseConfig,
  imagesTable: string | null | undefined,
  imagesByListingId: Map<string, Record<string, unknown>[]>
): Promise<string | undefined> {
  const envBucket = (process.env.SUPABASE_STORAGE_BUCKET || '').trim();
  if (envBucket && /^[a-zA-Z0-9._-]{1,64}$/.test(envBucket)) {
    return envBucket;
  }

  const bucketCacheKey = `${cfg.host || 'default'}::${imagesTable || 'inline'}`;
  const cachedBucket = storageBucketCache.get(bucketCacheKey);
  if (cachedBucket) {
    return cachedBucket;
  }

  // 1. Infer bucket directly from existing full Supabase Storage URLs in the image rows
  for (const rows of imagesByListingId.values()) {
    for (const imgRow of rows) {
      const candidate =
        imgRow.image_url ?? imgRow.url_imagem ?? imgRow.foto_url ?? imgRow.url ?? imgRow.public_url;
      const inferred = extractSupabaseStorageBucketFromUrl(candidate, cfg.url);
      if (inferred) {
        storageBucketCache.set(bucketCacheKey, inferred);
        return inferred;
      }
    }
  }

  // 2. Ask Supabase Storage API for public buckets (available when service_role is configured)
  const expectedFromTable = imagesTable ? imagesTable.replace(/_/g, '-') : undefined;
  if (cfg.client) {
    try {
      const { data: buckets, error } = await cfg.client.storage.listBuckets();
      if (!error && Array.isArray(buckets) && buckets.length > 0) {
        if (expectedFromTable) {
          const exact = buckets.find((b) => b.name === expectedFromTable || b.name === imagesTable);
          if (exact) {
            storageBucketCache.set(bucketCacheKey, exact.name);
            return exact.name;
          }
        }
        const publicBucket = buckets.find((b) => b.public);
        if (publicBucket) {
          storageBucketCache.set(bucketCacheKey, publicBucket.name);
          return publicBucket.name;
        }
      }
    } catch {
      // Ignore if anon key does not permit listBuckets
    }
  }

  if (expectedFromTable) {
    storageBucketCache.set(bucketCacheKey, expectedFromTable);
  }
  return expectedFromTable;
}

// ---------------------------------------------------------------------------
// Secure Server-Side Auth & Session Utilities (scrypt + HMAC-SHA256)
// ---------------------------------------------------------------------------
const configuredSessionSecret = (process.env.SESSION_SECRET || '').trim();
if (process.env.NODE_ENV === 'production' && configuredSessionSecret.length < 32) {
  throw new Error('SESSION_SECRET é obrigatório em produção e deve ter pelo menos 32 caracteres aleatórios.');
}
const SESSION_SIGNING_SECRET =
  configuredSessionSecret || crypto.randomBytes(32).toString('hex');
const SESSION_TTL_MS = 1000 * 60 * 60 * 24; // 24 hours

interface StoredServerAccount {
  profile: UserProfile;
  passwordHash: string;
}

const serverAccountsByEmail = new Map<string, StoredServerAccount>();
const serverAccountsById = new Map<string, StoredServerAccount>();
const sessionProfilesById = new Map<string, UserProfile>();
const activeServerSessions = new ActiveSessionRegistry();
const SESSION_COOKIE_NAME = 'cv_session';
const adminPersistenceStore = new AdminPersistenceStore(path.resolve(__dirname, 'data'));
const userProfileStore = new UserProfileStore(path.resolve(__dirname, 'data'));
const platformNotificationsStore = new PlatformNotificationsStore(path.resolve(__dirname, 'data'));
const intelligenceCenterStore = new IntelligenceCenterStore(path.resolve(__dirname, 'data'));
const resendEmailBatchSender = createResendEmailBatchSender();
void adminPersistenceStore.ensureLoaded();
void userProfileStore.ensureLoaded();
void platformNotificationsStore.ensureLoaded();
void intelligenceCenterStore.ensureLoaded();

function rememberSessionProfile(profile: UserProfile): void {
  const withStored = userProfileStore.mergeStoredProfile(profile);
  const effective = adminPersistenceStore.applyUserOverrideSync(withStored);
  if (sessionProfilesById.size >= 500 && !sessionProfilesById.has(effective.id)) {
    const oldestKey = sessionProfilesById.keys().next().value;
    if (oldestKey) sessionProfilesById.delete(oldestKey);
  }
  sessionProfilesById.set(effective.id, effective);
}

function parseCookieValue(cookieHeader: string | undefined, name: string): string | null {
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const eqIdx = part.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = part.slice(0, eqIdx).trim();
    if (key === name) {
      const val = part.slice(eqIdx + 1).trim();
      return val ? decodeURIComponent(val) : null;
    }
  }
  return null;
}

function isSecureCookieRequest(req: express.Request): boolean {
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  return req.secure || forwardedProto === 'https' || process.env.NODE_ENV === 'production';
}

function setSessionCookie(res: express.Response, req: express.Request, token: string): void {
  const maxAgeSec = Math.floor(SESSION_TTL_MS / 1000);
  const attrs = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAgeSec}`,
  ];
  if (isSecureCookieRequest(req)) attrs.push('Secure');
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function clearSessionCookie(res: express.Response, req: express.Request): void {
  const attrs = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=0',
  ];
  if (isSecureCookieRequest(req)) attrs.push('Secure');
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function hashPasswordScrypt(plain: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plain, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

// Optional real admin bootstrap via environment Secrets (works in dev & production without hardcoding secrets)
const bootstrapAdminEmail = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
const bootstrapAdminPassword = process.env.ADMIN_PASSWORD || '';
if (bootstrapAdminEmail && bootstrapAdminPassword.length >= 8) {
  const nowIso = new Date().toISOString();
  const adminProfile: UserProfile = {
    id: 'user-admin-env',
    email: bootstrapAdminEmail,
    nome: 'Administrador Principal',
    telefone: '',
    role: 'admin',
    ativo: true,
    created_at: nowIso,
    updated_at: nowIso,
  };
  const record: StoredServerAccount = {
    profile: adminProfile,
    passwordHash: hashPasswordScrypt(bootstrapAdminPassword),
  };
  serverAccountsByEmail.set(bootstrapAdminEmail, record);
  serverAccountsById.set(adminProfile.id, record);
}

function verifyPasswordScrypt(plain: string, storedHash: string): boolean {
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, expectedHex] = parts;
  const derived = crypto.scryptSync(plain, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

interface SessionPayload {
  uid: string;
  email: string;
  role: UserRole;
  sid: string;
  exp: number;
}

function issueSessionToken(
  user: UserProfile,
  reservation?: SessionSlotReservation
): string | null {
  rememberSessionProfile(user);
  const expiresAt = Date.now() + SESSION_TTL_MS;
  const payload: SessionPayload = {
    uid: user.id,
    email: user.email,
    role: user.role,
    sid: crypto.randomUUID(),
    exp: expiresAt,
  };
  const registered = reservation
    ? reservation.commit(payload.sid, user.id, expiresAt)
    : activeServerSessions.register(payload.sid, user.id, expiresAt);
  if (!registered) return null;
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', SESSION_SIGNING_SECRET)
    .update(encodedPayload)
    .digest('base64url');
  return `${encodedPayload}.${signature}`;
}

function verifyRawSessionToken(rawToken: string | undefined | null): SessionPayload | null {
  if (!rawToken) return null;
  const token = rawToken.trim();
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return null;
  const encodedPayload = token.slice(0, dotIdx);
  const providedSig = token.slice(dotIdx + 1);
  if (!encodedPayload || !providedSig) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SIGNING_SECRET)
    .update(encodedPayload)
    .digest('base64url');

  const bufA = Buffer.from(providedSig, 'utf8');
  const bufB = Buffer.from(expectedSig, 'utf8');
  if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8')) as SessionPayload;
    if (
      !parsed ||
      typeof parsed.uid !== 'string' ||
      typeof parsed.sid !== 'string' ||
      typeof parsed.exp !== 'number'
    ) return null;
    if (Date.now() > parsed.exp) return null;
    if (!activeServerSessions.isActive(parsed.sid, parsed.uid)) return null;
    const adminOverride = adminPersistenceStore.getUserOverrideSync(parsed.uid);
    if (adminOverride) {
      if (adminOverride.ativo === false) return null;
      if (adminOverride.role && adminOverride.role !== parsed.role) return null;
    }
    const localAccount = serverAccountsById.get(parsed.uid);
    if (localAccount && (!localAccount.profile.ativo || localAccount.profile.role !== parsed.role)) return null;
    const cachedSessionProfile = sessionProfilesById.get(parsed.uid);
    if (cachedSessionProfile && (!cachedSessionProfile.ativo || cachedSessionProfile.role !== parsed.role)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function verifySessionToken(authHeader: string | undefined): SessionPayload | null {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  return verifyRawSessionToken(authHeader.slice(7));
}

function extractRequestToken(req: express.Request): string | null {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim() || null;
  }
  return parseCookieValue(req.headers.cookie, SESSION_COOKIE_NAME);
}

function verifySessionFromRequest(req: express.Request): SessionPayload | null {
  return verifyRawSessionToken(extractRequestToken(req));
}

const requireRoles = (...allowedRoles: UserRole[]): express.RequestHandler => (req, res, next) => {
  const auth = verifySessionFromRequest(req);
  if (!auth) {
    return res.status(401).json({ error: 'Sessão expirada ou não autenticada. Faça login novamente.' });
  }
  if (!allowedRoles.includes(auth.role)) {
    return res.status(403).json({ error: 'Você não tem permissão para esta operação.' });
  }
  next();
};
const requireAdmin = requireRoles('admin');

const requirePaidPlan = (minTier: 'destaque' | 'revenda'): express.RequestHandler => async (req, res, next) => {
  const auth = verifySessionFromRequest(req);
  if (!auth) {
    return res.status(401).json({ error: 'Sessão expirada ou não autenticada. Faça login novamente.' });
  }
  if (auth.role === 'admin') {
    return next();
  }
  await adminPersistenceStore.ensureLoaded();
  const effective = adminPersistenceStore.getEffectiveUserPlanSync(auth.uid, auth.role);
  const activePlanId = effective.plano_status === 'ativo' ? effective.plano_id : 'plano-gratis';
  const allowed =
    minTier === 'destaque'
      ? activePlanId === 'plano-destaque' || activePlanId === 'plano-revenda'
      : activePlanId === 'plano-revenda';
  if (!allowed) {
    const requiredPlanLabel =
      minTier === 'revenda' ? 'Plano Revenda Pro' : 'Plano Destaque VIP Ouro ou Revenda Pro';
    return res.status(403).json({
      ok: false,
      code: 'PLAN_REQUIRED',
      requiredPlan: minTier === 'revenda' ? 'plano-revenda' : 'plano-destaque',
      error: `Este recurso exige assinatura ativa (${requiredPlanLabel}). Acesse /planos para ativar.`,
    });
  }
  return next();
};

const requireBroadcastUser = requirePaidPlan('revenda');

async function persistProfileToSupabase(
  profile: UserProfile
): Promise<{ synced: boolean; message: string }> {
  const cfg = getServerSupabaseConfig();
  if (!cfg.configured || !cfg.client) {
    return {
      synced: false,
      message:
        'Conta salva com segurança no servidor local. Configure SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY em Settings > Secrets para sincronizar no Supabase.',
    };
  }

  try {
    const resolved = await resolveSupabaseTable(
      cfg.client,
      undefined,
      cfg.defaultProfilesTable,
      DEFAULT_PROFILE_TABLE_CANDIDATES
    );
    const targetTable = resolved?.table || cfg.defaultProfilesTable || 'profiles';

    const safeAvatarUrl =
      profile.avatar_url && /^(https?:\/\/|\/api\/media\/)/i.test(profile.avatar_url)
        ? profile.avatar_url
        : null;

    const fullRowPayload = {
      id: profile.id,
      email: profile.email,
      nome: profile.nome,
      telefone: profile.telefone,
      whatsapp: profile.whatsapp || null,
      facebook_url: profile.facebook_url || null,
      instagram_url: profile.instagram_url || null,
      youtube_url: profile.youtube_url || null,
      tiktok_url: profile.tiktok_url || null,
      linkedin_url: profile.linkedin_url || null,
      empresa_nome: profile.empresa_nome || null,
      empresa_url: profile.empresa_url || null,
      bio: profile.bio || null,
      cidade: profile.cidade || null,
      estado: profile.estado || null,
      avatar_url: safeAvatarUrl,
      google_email: profile.google_email || null,
      google_linked_at: profile.google_linked_at || null,
      role: profile.role,
      ativo: profile.ativo,
      updated_at: profile.updated_at,
    };

    const { error } = await cfg.client
      .from(targetTable)
      .upsert(fullRowPayload, { onConflict: 'email' });

    if (error) {
      // If schema hasn't run the new columns migration yet, retry with core columns
      if (isMissingTableOrColumnError(error)) {
        const coreRowPayload = {
          id: profile.id,
          email: profile.email,
          nome: profile.nome,
          telefone: profile.telefone,
          whatsapp: profile.whatsapp || null,
          facebook_url: profile.facebook_url || null,
          instagram_url: profile.instagram_url || null,
          empresa_nome: profile.empresa_nome || null,
          empresa_url: profile.empresa_url || null,
          cidade: profile.cidade || null,
          estado: profile.estado || null,
          avatar_url: safeAvatarUrl,
          role: profile.role,
          ativo: profile.ativo,
          updated_at: profile.updated_at,
        };
        const { error: fallbackErr } = await cfg.client
          .from(targetTable)
          .upsert(coreRowPayload, { onConflict: 'email' });
        if (!fallbackErr) {
          return {
            synced: true,
            message: `Perfil básico sincronizado no Supabase (${targetTable}). Execute o SQL atualizado em supabase/schema_profiles_rls.sql para sincronizar bio, YouTube, TikTok, LinkedIn e vínculo Google.`,
          };
        }
      }
      return {
        synced: false,
        message: `Perfil salvo no servidor local, mas o Supabase recusou a escrita (${error.message}). Execute o script SQL + RLS no Supabase.`,
      };
    }

    return {
      synced: true,
      message: `Perfil sincronizado com segurança no Supabase (tabela ${targetTable}).`,
    };
  } catch (err: any) {
    return {
      synced: false,
      message: `Perfil salvo no app; sincronização Supabase pendente (${err?.message || 'erro de rede'}).`,
    };
  }
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.set('etag', 'weak');

  // Keep-Alive hint + dynamic Brotli/Gzip compression for JSON/HTML/XML/SVG responses
  app.use((req, res, next) => {
    if (req.path.startsWith('/api/')) {
      res.setHeader('Keep-Alive', 'timeout=60, max=1000');
    }
    next();
  });
  app.use(
    createDynamicCompressionMiddleware({
      pathFilter: process.env.NODE_ENV === 'production' ? undefined : (p) => p.startsWith('/api/'),
    })
  );
  app.use(express.json({ limit: '30mb' }));

  // Fast zero-I/O health & memory probe for browser/proxy connection checks
  app.get('/api/health', (_req, res) => {
    const mem = process.memoryUsage();
    res.setHeader('Cache-Control', 'no-store');
    return res.json({
      ok: true,
      uptimeSec: Math.round(process.uptime()),
      memoryMb: {
        rss: Math.round(mem.rss / 1048576),
        heapUsed: Math.round(mem.heapUsed / 1048576),
      },
    });
  });

  // Generate vehicle description with Gemini
  app.post('/api/gemini/description', requireRoles('comprador', 'vendedor', 'revenda', 'admin'), async (req, res) => {
    try {
      const { promptText } = req.body;
      const ai = getAiClient();
      if (!ai) {
        return res.json({
          text: 'Veículo anunciado para consulta e negociação direta com o anunciante. Agende visita presencial para conferir pessoalmente estado mecânico, documentação e condições comerciais.',
        });
      }

      const { result: response } = await executeWithGeminiPool('Descrição Gemini', (client) =>
        client.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: `Escreva uma descrição comercial profissional, clara e objetiva para um anúncio de veículo pesado publicado por terceiro no Brasil com base APENAS nestas informações fornecidas pelo anunciante: ${promptText}. Regra obrigatória: NÃO invente revisões, estado de pneus, único dono, documentação em dia, garantia ou propriedade pela plataforma; mencione apenas fatos informados e convide o interessado a conferir pessoalmente com o anunciante.`,
        })
      );

      return res.json({ text: response.text || 'Veículo anunciado para consulta e negociação direta com o anunciante.' });
    } catch (error: any) {
      const isQuota = isGeminiQuotaExhaustedError(error);
      recordGeminiDiagnostic({
        err: error,
        route: '/api/gemini/description',
        model: 'gemini-4-hydrogen',
        httpStatus: isQuota ? 429 : 500,
      });
      if (isQuota) {
        console.warn('[Gemini Description] Cota temporária 429 atingida — servindo descrição comercial local.');
        const rawSummary = typeof req.body?.promptText === 'string' ? req.body.promptText.trim() : '';
        return res.json({
          text: rawSummary
            ? `${rawSummary}. Veículo anunciado para consulta e negociação direta com o anunciante. Agende visita presencial para conferir estado mecânico, documentação e condições comerciais.`
            : 'Veículo anunciado para consulta e negociação direta com o anunciante. Agende visita presencial para conferir estado mecânico, documentação e condições comerciais.',
          model: 'motor-local-contingencia',
          quotaFallback: true,
        });
      }
      console.warn('[Gemini Description] Falha:', error?.message || 500);
      return res.status(500).json({
        error: error?.message || 'Erro ao gerar descrição com Gemini.',
        text: 'Veículo anunciado para consulta direta com o anunciante. Confirme disponibilidade, documentação e condições pessoalmente.',
      });
    }
  });

  // Free-tier Gemini Multimodal 3D Sticker Editor & Master Prompt Generator
  app.post('/api/gemini/sticker-3d-prompt', requirePaidPlan('destaque'), async (req, res) => {
    const rawVehicle = (req.body?.vehicle && typeof req.body.vehicle === 'object' ? req.body.vehicle : {}) as Sticker3DVehicleContext;
    const instruction = typeof req.body?.instruction === 'string' ? req.body.instruction.trim().slice(0, 2000) : '';
    const imageDataUrl = typeof req.body?.imageDataUrl === 'string' ? req.body.imageDataUrl.trim() : '';

    const localFallback = buildLocalSticker3DPlan(rawVehicle, instruction);

    try {
      const ai = getAiClient();
      if (!ai) {
        return res.json({
          ...localFallback,
          model: 'motor-local-contingencia',
          contingency: true,
        });
      }

      const contentParts: any[] = [];
      if (imageDataUrl && imageDataUrl.startsWith('data:image/')) {
        const parsedImage = parseValidatedImageDataUrl(imageDataUrl);
        if (parsedImage.ok && parsedImage.value) {
          contentParts.push({
            inlineData: {
              mimeType: parsedImage.value.mimeType,
              data: parsedImage.value.base64Data,
            },
          });
        }
      }

      const promptContext = [
        `Você é um diretor de arte especialista em pôsteres comerciais 1:1 de caminhões brasileiros no estilo "OPORTUNIDADE EM MÃOS" com adesivos 3D em relevo (die-cut embossed stickers com borda branca de vinil, moldura dourada chanfrada e fundo azul-marinho #0D2242).`,
        `Dados do caminhão: Marca=${rawVehicle.marca || 'Scania'}, Modelo=${rawVehicle.modelo || rawVehicle.titulo || 'T 113 H 360'}, Ano=${rawVehicle.ano_fabricacao || 1996}/${rawVehicle.ano_modelo || 1996}, Tração=${rawVehicle.tracao || ''}, Preço=${rawVehicle.preco_Formatado || rawVehicle.preco || 'R$ 178.000,00'}, Câmbio=${rawVehicle.cambio || ''}, Descrição=${String(rawVehicle.descricao || '').slice(0, 400)}.`,
        instruction
          ? `Pedido do usuário para editar a arte e criar o prompt: "${instruction}"`
          : `Crie a configuração ideal de adesivos 3D de alta conversão para este caminhão (se uma foto foi anexada, analise a cor, cabine, estado visual e ângulo do caminhão na foto) e gere o Prompt Mestre completo (PT e EN) + guia passo a passo de como fazer.`,
        `Regras para os textos dos adesivos 3D (curtos, impactantes e em MAIÚSCULAS):`,
        `- topLine1 (ex: "OPORTUNIDADE"), topLine2 (ex: "EM MÃOS"), topRibbon (ex: "OPORTUNIDADE DE NEGÓCIO")`,
        `- roundSealTop (ex: "GRUPOS"), roundSealBottom (ex: "ENVIO RÁPIDO")`,
        `- brandLine (ex: "SCANIA"), modelLine (ex: "T 113 H 360"), modelTag (ex: "BICUDA · CLÁSSICO" ou "6X2 · PRONTO P/ RODAR")`,
        `- pill1 (ex: "ANO: 1996 / 1996"), pill2 (destaque vermelho, ex: "MECÂNICA OK · TRABALHANDO"), pill3 (ex: "RODOAR · CLIMATIZADOR"), pill4 (ex: "BOM DE PNEUS · PRONTO PARA RODAR")`,
        `- includePrice (true se deve exibir o valor numérico, false se o usuário pediu sem valor/só sob consulta)`,
        `- priceLabel (ex: "VALOR:"), priceCustomValue (ex: "R$ 178.000,00"), priceSubline (ex: "OU SOB CONSULTA · ACEITA PROPOSTA"), priceBottomTag (ex: "PRONTA ENTREGA · ENVIO IMEDIATO")`,
        `- ctaText (ex: "FALE CONOSCO · ENVIAR MENSAGEM")`,
        `- photoFilterPreset: escolha entre "natural", "vibrant", "warm_sunset" ou "high_contrast".`,
      ].join('\n');

      contentParts.push({ text: promptContext });

      const { result: response } = await executeWithGeminiPool('Sticker 3D Prompt IA', (client) =>
        client.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: contentParts,
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                stickers: {
                  type: Type.OBJECT,
                  properties: {
                    topLine1: { type: Type.STRING },
                    topLine2: { type: Type.STRING },
                    topRibbon: { type: Type.STRING },
                    roundSealTop: { type: Type.STRING },
                    roundSealBottom: { type: Type.STRING },
                    brandLine: { type: Type.STRING },
                    modelLine: { type: Type.STRING },
                    modelTag: { type: Type.STRING },
                    pill1: { type: Type.STRING },
                    pill2: { type: Type.STRING },
                    pill3: { type: Type.STRING },
                    pill4: { type: Type.STRING },
                    includePrice: { type: Type.BOOLEAN },
                    priceLabel: { type: Type.STRING },
                    priceCustomValue: { type: Type.STRING },
                    priceSubline: { type: Type.STRING },
                    priceBottomTag: { type: Type.STRING },
                    ctaText: { type: Type.STRING },
                    photoFilterPreset: { type: Type.STRING },
                  },
                  required: [
                    'topLine1',
                    'topLine2',
                    'topRibbon',
                    'roundSealTop',
                    'roundSealBottom',
                    'brandLine',
                    'modelLine',
                    'modelTag',
                    'pill1',
                    'pill2',
                    'pill3',
                    'pill4',
                    'includePrice',
                    'priceLabel',
                    'priceCustomValue',
                    'priceSubline',
                    'priceBottomTag',
                    'ctaText',
                    'photoFilterPreset',
                  ],
                },
                masterPromptPt: { type: Type.STRING },
                masterPromptEn: { type: Type.STRING },
                howToGuide: { type: Type.STRING },
                assistantSummary: { type: Type.STRING },
              },
              required: ['stickers', 'masterPromptPt', 'masterPromptEn', 'howToGuide', 'assistantSummary'],
            },
          },
        })
      );

      const parsed = JSON.parse(response.text || '{}');
      const s = parsed?.stickers || {};
      const validFilter = ['natural', 'vibrant', 'warm_sunset', 'high_contrast'].includes(s.photoFilterPreset)
        ? s.photoFilterPreset
        : localFallback.stickers.photoFilterPreset;

      return res.json({
        stickers: {
          topLine1: String(s.topLine1 || localFallback.stickers.topLine1).toUpperCase(),
          topLine2: String(s.topLine2 || localFallback.stickers.topLine2).toUpperCase(),
          topRibbon: String(s.topRibbon || localFallback.stickers.topRibbon).toUpperCase(),
          roundSealTop: String(s.roundSealTop || localFallback.stickers.roundSealTop).toUpperCase(),
          roundSealBottom: String(s.roundSealBottom || localFallback.stickers.roundSealBottom).toUpperCase(),
          brandLine: String(s.brandLine || localFallback.stickers.brandLine).toUpperCase(),
          modelLine: String(s.modelLine || localFallback.stickers.modelLine).toUpperCase(),
          modelTag: String(s.modelTag || localFallback.stickers.modelTag).toUpperCase(),
          pill1: String(s.pill1 || localFallback.stickers.pill1).toUpperCase(),
          pill2: String(s.pill2 || localFallback.stickers.pill2).toUpperCase(),
          pill3: String(s.pill3 || localFallback.stickers.pill3).toUpperCase(),
          pill4: String(s.pill4 || localFallback.stickers.pill4).toUpperCase(),
          includePrice: typeof s.includePrice === 'boolean' ? s.includePrice : localFallback.stickers.includePrice,
          priceLabel: String(s.priceLabel || localFallback.stickers.priceLabel).toUpperCase(),
          priceCustomValue: String(s.priceCustomValue || localFallback.stickers.priceCustomValue),
          priceSubline: String(s.priceSubline || localFallback.stickers.priceSubline).toUpperCase(),
          priceBottomTag: String(s.priceBottomTag || localFallback.stickers.priceBottomTag).toUpperCase(),
          ctaText: String(s.ctaText || localFallback.stickers.ctaText).toUpperCase(),
          photoFilterPreset: validFilter,
        },
        masterPromptPt: String(parsed.masterPromptPt || localFallback.masterPromptPt),
        masterPromptEn: String(parsed.masterPromptEn || localFallback.masterPromptEn),
        howToGuide: String(parsed.howToGuide || localFallback.howToGuide),
        assistantSummary: String(parsed.assistantSummary || localFallback.assistantSummary),
        model: 'gemini-4-hydrogen',
        contingency: false,
      });
    } catch (error: any) {
      const isQuota = isGeminiQuotaExhaustedError(error);
      recordGeminiDiagnostic({
        err: error,
        route: '/api/gemini/sticker-3d-prompt',
        model: 'gemini-4-hydrogen',
        httpStatus: isQuota ? 429 : 500,
      });
      console.warn('[Gemini Sticker 3D Prompt] Usando motor local gratuito:', error?.message || 'quota/fallback');
      return res.json({
        ...localFallback,
        model: 'motor-local-contingencia',
        contingency: true,
      });
    }
  });

  // Commercial video Portuguese studio narration via Gemini 3.8 Flash Lite TTS (v1beta)
  app.post('/api/gemini/commercial-voiceover', requireAdmin, async (req, res) => {
    const allowedVoices = new Set(['Charon', 'Fenrir', 'Kore', 'Puck', 'Zephyr']);
    const rawScript = typeof req.body?.script === 'string' ? req.body.script.trim() : '';
    const requestedVoice = typeof req.body?.voiceName === 'string' ? req.body.voiceName.trim() : 'Charon';
    const voiceName = allowedVoices.has(requestedVoice) ? requestedVoice : 'Charon';

    if (rawScript.length < 20 || rawScript.length > 2200) {
      return res.status(400).json({
        error: 'Informe um roteiro de locução entre 20 e 2.200 caracteres.',
      });
    }

    if (!ttsAi) {
      return res.status(503).json({
        error: 'Locução Gemini TTS indisponível: configure GEMINI_API_KEY no servidor para gerar voz de estúdio.',
      });
    }

    try {
      const response = await ttsAi.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: rawScript,
                speechMetadata: {
                  style: 'Locutor comercial brasileiro experiente, voz firme, acolhedora e autêntica de quem conhece a estrada e o pátio de caminhões, ritmo natural de comercial institucional',
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName },
            },
          },
        },
      });

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        return res.status(502).json({
          error: 'O modelo TTS não retornou áudio utilizável. Tente novamente.',
        });
      }

      return res.json({
        audioBase64: base64Audio,
        mimeType: 'audio/wav',
        voiceName,
        model: 'gemini-3.8-flash-lite-tts',
      });
    } catch (error: any) {
      const isQuota = isGeminiQuotaExhaustedError(error);
      recordGeminiDiagnostic({
        err: error,
        route: '/api/gemini/commercial-voiceover',
        model: 'gemini-3.8-flash-lite-tts',
        httpStatus: isQuota ? 429 : 500,
      });
      return res.status(isQuota ? 429 : 500).json({
        error: isQuota
          ? 'Cota temporária do Gemini TTS atingida (HTTP 429). Aguarde alguns instantes ou use a trilha local.'
          : error?.message || 'Não foi possível gerar a locução comercial no momento.',
      });
    }
  });

  // Lightweight zero-cost Google Flow scene prompt director powered by gemini-3.5-flash-lite
  app.post('/api/gemini/flow-scene-prompt', requireAdmin, async (req, res) => {
    const validated = validateFlowSceneRefinementRequest(req.body);
    if (!validated.ok) {
      return res.status(400).json({ error: validated.error });
    }

    const pack = getFlowScenePackById(validated.data.sceneId);
    if (!pack) {
      return res.status(400).json({ error: 'Cena do roteiro não encontrada.' });
    }

    const ai = getAiClient();
    if (!ai) {
      return res.status(503).json({
        error: 'Chave GEMINI_API_KEY não configurada no servidor. Você pode usar a adaptação local gratuita ou configurar sua chave em Settings > Secrets.',
      });
    }

    try {
      const promptInput = [
        `Você é um diretor de fotografia comercial especializado em caminhões pesados brasileiros e produção para Google Flow (Veo).`,
        `Adapte a cena "${pack.chapterLabel}" para a marca "${validated.data.brandName}" no formato ${validated.data.aspectRatio}.`,
        `Prompt base atual (EN): ${validated.data.currentPromptEn}`,
        `Pedido de ajuste do diretor (PT-BR): ${validated.data.instruction}`,
        `Regras obrigatórias:`,
        `1. promptEn deve ser em inglês cinematográfico natural, pronto para colar direto no Google Flow (${pack.recommendedToolLabel}), descrevendo sujeito, movimento de câmera, luz, lente e ambiente rodoviário brasileiro realista.`,
        `2. Nunca inclua texto sobreposto ou marcas d'água dentro da cena gerada ("no on-screen text, no watermark").`,
        `3. promptPtSummary, cameraDirection, lightingNote e audioAmbienceCue devem ser em português brasileiro direto e prático.`,
      ].join('\n');

      const response = await ai.models.generateContent({
        model: FLOW_LIGHTWEIGHT_GEMINI_MODEL,
        contents: promptInput,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              promptEn: {
                type: Type.STRING,
                description: 'Cinematic English prompt ready for Google Flow (Veo) without on-screen text.',
              },
              promptPtSummary: {
                type: Type.STRING,
                description: 'Concise Portuguese summary of the adapted scene.',
              },
              cameraDirection: {
                type: Type.STRING,
                description: 'Camera movement and lens note in Portuguese.',
              },
              lightingNote: {
                type: Type.STRING,
                description: 'Lighting direction in Portuguese.',
              },
              audioAmbienceCue: {
                type: Type.STRING,
                description: 'Ambient road/yard sound cue in Portuguese.',
              },
            },
            required: [
              'promptEn',
              'promptPtSummary',
              'cameraDirection',
              'lightingNote',
              'audioAmbienceCue',
            ],
          },
        },
      });

      const rawJson = (response.text ?? '').trim();
      const parsed = JSON.parse(rawJson || '{}');
      const promptEn =
        typeof parsed.promptEn === 'string' && parsed.promptEn.trim().length >= 30
          ? formatFlowPromptForAspectRatio({ promptEn: parsed.promptEn.trim() }, validated.data.aspectRatio)
          : formatFlowPromptForAspectRatio({ promptEn: pack.promptEn }, validated.data.aspectRatio);

      return res.json({
        sceneId: pack.sceneId,
        promptEn,
        promptPtSummary:
          typeof parsed.promptPtSummary === 'string' && parsed.promptPtSummary.trim()
            ? parsed.promptPtSummary.trim()
            : pack.promptPtSummary,
        cameraDirection:
          typeof parsed.cameraDirection === 'string' && parsed.cameraDirection.trim()
            ? parsed.cameraDirection.trim()
            : pack.cameraDirection,
        lightingNote:
          typeof parsed.lightingNote === 'string' && parsed.lightingNote.trim()
            ? parsed.lightingNote.trim()
            : pack.lightingNote,
        audioAmbienceCue:
          typeof parsed.audioAmbienceCue === 'string' && parsed.audioAmbienceCue.trim()
            ? parsed.audioAmbienceCue.trim()
            : pack.audioAmbienceCue,
        model: FLOW_LIGHTWEIGHT_GEMINI_MODEL,
        source: 'gemini-lite',
      });
    } catch (error: any) {
      const isQuota = isGeminiQuotaExhaustedError(error);
      recordGeminiDiagnostic({
        err: error,
        route: '/api/gemini/flow-scene-prompt',
        model: FLOW_LIGHTWEIGHT_GEMINI_MODEL,
        httpStatus: isQuota ? 429 : 500,
      });
      return res.status(isQuota ? 429 : 500).json({
        error: isQuota
          ? 'Cota temporária do Gemini Lite atingida (HTTP 429). Aguarde alguns segundos ou use a adaptação local.'
          : error?.message || 'Não foi possível refinar o prompt da cena via Gemini Lite.',
      });
    }
  });

  // Extract structured listing form fields from a pasted description using Gemini
  app.post('/api/gemini/extract-listing', requirePaidPlan('destaque'), async (req, res) => {
    try {
      const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
      if (description.length < 8) {
        return res.status(400).json({
          error: 'Informe uma descrição com pelo menos 8 caracteres para extrair os dados.',
        });
      }
      if (description.length > 6000) {
        return res.status(400).json({
          error: 'A descrição excede o limite máximo de 6.000 caracteres.',
        });
      }

      const ai = getAiClient();
      if (!ai) {
        return res.status(503).json({
          error: 'Chave Gemini não configurada no servidor.',
          code: 'GEMINI_KEY_MISSING',
        });
      }

      const { result: response } = await executeWithGeminiPool('Extração de Anúncio', (client) =>
        client.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: `Extraia os dados estruturados do anúncio brasileiro de veículo pesado abaixo. Preencha apenas os campos claramente presentes ou fortemente implícitos no texto; omita ou deixe vazio o que não constar.\n\nDESCRIÇÃO:\n${description}`,
          config: {
            systemInstruction:
              'Você é um especialista em classificação de anúncios de caminhões, carretas, implementos, máquinas pesadas e peças no Brasil. Normalize marcas (ex: MB -> Mercedes-Benz, VW -> Volkswagen), câmbios (I-Shift/Opticruise/PowerShift -> Automatizado), preços e quilometragem como números inteiros em reais/km, UF com 2 letras maiúsculas e WhatsApp somente dígitos com DDI 55 quando houver telefone.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                perfil: {
                  type: Type.STRING,
                  description: 'Um de: caminhoes, carretas, implementos, maquinas, pecas',
                },
                marca: { type: Type.STRING },
                modelo: { type: Type.STRING },
                anoFabricacao: { type: Type.INTEGER },
                anoModelo: { type: Type.INTEGER },
                preco: { type: Type.INTEGER },
                quilometragem: { type: Type.INTEGER },
                cidade: { type: Type.STRING },
                estado: { type: Type.STRING, description: 'Sigla UF brasileira com 2 letras' },
                carroceria: { type: Type.STRING },
                tracao: { type: Type.STRING, description: 'Ex: 4x2, 6x2, 6x4, 8x2, 8x4, 4x4' },
                cambio: { type: Type.STRING, description: 'Automático, Automatizado ou Manual' },
                combustivel: { type: Type.STRING, description: 'Ex: Diesel S10, Diesel, Elétrico' },
                whatsapp: { type: Type.STRING, description: 'Apenas dígitos com DDI 55' },
              },
            },
          },
        })
      );

      const rawJson = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawJson);
      const fields = sanitizeExtractedListingFields(
        parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {}
      );

      return res.json({
        ok: true,
        source: 'gemini',
        model: 'gemini-4-hydrogen',
        fields,
      });
    } catch (error: any) {
      const isQuota = isGeminiQuotaExhaustedError(error);
      recordGeminiDiagnostic({
        err: error,
        route: '/api/gemini/extract-listing',
        model: 'gemini-4-hydrogen',
        httpStatus: isQuota ? 429 : 500,
      });
      if (isQuota) {
        console.warn('[Gemini Extract Listing] Cota temporária 429 atingida — extraindo campos com o parser determinístico local.');
        const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
        const localParsed = parseListingDescription(description);
        return res.json({
          ok: true,
          source: 'motor-local-contingencia',
          model: 'motor-local-contingencia',
          quotaFallback: true,
          fields: localParsed.fields,
        });
      }
      console.warn('[Gemini Extract Listing] Falha:', error?.message || 500);
      return res.status(500).json({
        error: error?.message || 'Não foi possível extrair os dados com IA no momento.',
      });
    }
  });

  // Helper: fetch public Facebook URL with strict allowlist on every redirect hop & byte cap
  async function fetchFacebookPublicHtml(initialUrl: string): Promise<{
    html: string;
    finalUrl: string;
    status: number;
  }> {
    const MAX_HOPS = 3;
    const MAX_BYTES = 1_500_000;
    let currentUrl = initialUrl;

    for (let hop = 0; hop <= MAX_HOPS; hop++) {
      const check = validateFacebookAdUrl(currentUrl);
      if (!check.ok || !check.normalizedUrl) {
        throw new Error(check.error || 'Destino bloqueado pela política de domínios do Facebook.');
      }

      const response = await fetch(check.normalizedUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: AbortSignal.timeout(8000),
        headers: {
          'User-Agent':
            'Mozilla/5.0 (compatible; CaminhaoCatalogBot/1.0; +https://facebook.com)',
          Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'pt-BR,pt;q=0.9,en;q=0.5',
        },
      });

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get('location');
        if (!location) {
          throw new Error('O link do Facebook retornou um redirecionamento inválido.');
        }
        const resolved = new URL(location, check.normalizedUrl).toString();
        const redirectCheck = validateFacebookAdUrl(resolved);
        if (!redirectCheck.ok || !redirectCheck.normalizedUrl) {
          throw new Error('Redirecionamento bloqueado por apontar para fora dos domínios oficiais do Facebook.');
        }
        currentUrl = redirectCheck.normalizedUrl;
        continue;
      }

      const reader = response.body?.getReader();
      if (!reader) {
        return { html: '', finalUrl: check.normalizedUrl, status: response.status };
      }

      const chunks: Uint8Array[] = [];
      let totalBytes = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          totalBytes += value.byteLength;
          if (totalBytes > MAX_BYTES) {
            const excess = totalBytes - MAX_BYTES;
            chunks.push(value.subarray(0, Math.max(0, value.byteLength - excess)));
            try {
              await reader.cancel();
            } catch {
              // ignore cancel error
            }
            break;
          }
          chunks.push(value);
        }
      }

      const combined = Buffer.concat(chunks.map((c) => Buffer.from(c)));
      return {
        html: combined.toString('utf8'),
        finalUrl: check.normalizedUrl,
        status: response.status,
      };
    }

    throw new Error('Muitos redirecionamentos ao abrir o link do Facebook.');
  }

  // Helper: structured Gemini extraction for Facebook post text or screenshot
  const FACEBOOK_EXTRACTION_SCHEMA = {
    type: Type.OBJECT,
    properties: {
      perfil: {
        type: Type.STRING,
        description: 'Um de: caminhoes, carretas, implementos, maquinas, pecas',
      },
      marca: { type: Type.STRING },
      modelo: { type: Type.STRING },
      anoFabricacao: { type: Type.INTEGER },
      anoModelo: { type: Type.INTEGER },
      preco: { type: Type.INTEGER },
      quilometragem: { type: Type.INTEGER },
      cidade: { type: Type.STRING },
      estado: { type: Type.STRING, description: 'Sigla UF brasileira com 2 letras' },
      carroceria: { type: Type.STRING },
      tracao: { type: Type.STRING, description: 'Ex: 4x2, 6x2, 6x4, 8x2, 8x4, 4x4' },
      cambio: { type: Type.STRING, description: 'Automático, Automatizado ou Manual' },
      combustivel: { type: Type.STRING, description: 'Ex: Diesel S10, Diesel, Elétrico' },
      whatsapp: { type: Type.STRING, description: 'Apenas dígitos com DDI 55' },
      descricaoLimpa: {
        type: Type.STRING,
        description: 'Descrição comercial limpa do veículo sem menus ou textos de interface do Facebook',
      },
    },
  };

  async function extractSingleFacebookAdWithGemini(
    ai: GoogleGenAI,
    options: { text?: string; image?: { mimeType: string; base64Data: string } }
  ): Promise<Record<string, unknown>> {
    const parts: Array<Record<string, unknown>> = [];
    if (options.image) {
      parts.push({
        inlineData: {
          mimeType: options.image.mimeType,
          data: options.image.base64Data,
        },
      });
    }

    const prompt = options.image
      ? `Leia este print de anúncio do Facebook (Marketplace, Grupo ou Página) de caminhão/carreta/máquina pesada no Brasil e extraia todos os campos estruturados visíveis. Ignore menus do Facebook (Curtir, Comentar, Enviar mensagem).${
          options.text ? `\n\nObservações extras do usuário:\n${options.text}` : ''
        }`
      : `Extraia os dados estruturados deste anúncio copiado do Facebook (Marketplace, Grupo ou Página) de veículo pesado no Brasil. Ignore textos de interface do Facebook e preencha apenas o que constar no anúncio.\n\nANÚNCIO DO FACEBOOK:\n${options.text || ''}`;

    parts.push({ text: prompt });

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: [{ role: 'user', parts: parts as any }],
      config: {
        systemInstruction:
          'Você é um especialista brasileiro em anúncios de caminhões, carretas, implementos, máquinas pesadas e peças extraídos do Facebook Marketplace e grupos de caminhoneiros. Normalize marcas (MB -> Mercedes-Benz, VW -> Volkswagen), câmbios (I-Shift/Opticruise/PowerShift -> Automatizado), preços e quilometragem como inteiros, UF com 2 letras maiúsculas, WhatsApp somente dígitos com DDI 55 e escreva descricaoLimpa organizada e pronta para publicação.',
        responseMimeType: 'application/json',
        responseSchema: FACEBOOK_EXTRACTION_SCHEMA,
      },
    });

    const rawJson = (response.text ?? '{}').trim();
    const parsed = JSON.parse(rawJson);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
  }

  // Extract Facebook Ads (by public URL, pasted text/batch, or screenshot via Gemini Vision)
  app.post('/api/facebook/extract', requireRoles('comprador', 'vendedor', 'revenda', 'admin'), async (req, res) => {
    try {
      const mode = req.body?.mode;
      const useAi = Boolean(req.body?.useAi);

      if (mode !== 'url' && mode !== 'text' && mode !== 'screenshot') {
        return res.status(400).json({
          error: 'Modo de extração inválido. Use "url", "text" ou "screenshot".',
        });
      }

      if (mode === 'url') {
        const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
        const validated = validateFacebookAdUrl(rawUrl);
        if (!validated.ok || !validated.normalizedUrl) {
          return res.status(400).json({
            error: validated.error || 'Link do Facebook inválido.',
          });
        }

        let fetched: { html: string; finalUrl: string; status: number };
        try {
          fetched = await fetchFacebookPublicHtml(validated.normalizedUrl);
        } catch (fetchErr: any) {
          return res.json({
            ok: true,
            mode: 'url',
            ads: [],
            loginWall: true,
            sourceUrl: validated.normalizedUrl,
            sourceKind: validated.kind,
            warning:
              fetchErr?.message ||
              'O Facebook restringiu a leitura automática deste link. Use a aba "Colar Texto / Lote" ou "Print do Anúncio (IA)" para extrair imediatamente.',
          });
        }

        const meta = extractFacebookHtmlMetadata(fetched.html, fetched.finalUrl);
        const hasUsefulMetadata =
          !meta.loginWall && (meta.title.length >= 6 || meta.description.length >= 16);

        if (!hasUsefulMetadata) {
          return res.json({
            ok: true,
            mode: 'url',
            ads: [],
            loginWall: true,
            sourceUrl: validated.normalizedUrl,
            sourceKind: validated.kind,
            warning:
              'O Facebook exigiu login para exibir os detalhes deste anúncio privado/Marketplace. Copie o texto do post ou envie um print na aba ao lado para extrair todos os dados.',
          });
        }

        const combinedRaw = [meta.title, meta.description].filter(Boolean).join('\n');
        let aiFields: Record<string, unknown> | undefined;
        let aiDescription: string | undefined;
        let aiUsed = false;

        if (useAi) {
          const ai = getAiClient();
          if (ai) {
            try {
              const extracted = await extractSingleFacebookAdWithGemini(ai, { text: combinedRaw });
              aiFields = extracted;
              if (typeof extracted.descricaoLimpa === 'string') {
                aiDescription = extracted.descricaoLimpa;
              }
              aiUsed = true;
            } catch (aiErr) {
              console.warn('Fallback para extração determinística de URL Facebook:', aiErr);
            }
          }
        }

        const ad = parseFacebookListingText(combinedRaw, {
          sourceMode: 'url',
          sourceUrl: validated.normalizedUrl,
          sourceKind: validated.kind,
          titleHint: meta.title,
          priceHint: meta.priceHint,
          locationHint: meta.locationHint,
          images: meta.images,
          aiFields,
          aiDescription,
        });

        return res.json({
          ok: true,
          mode: 'url',
          ads: [ad],
          loginWall: false,
          sourceUrl: validated.normalizedUrl,
          sourceKind: validated.kind,
          aiUsed,
        });
      }

      if (mode === 'text') {
        const rawText = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
        if (rawText.length < 10) {
          return res.status(400).json({
            error: 'Cole o texto de pelo menos um anúncio do Facebook (mínimo 10 caracteres).',
          });
        }
        if (rawText.length > 30_000) {
          return res.status(400).json({
            error: 'O texto colado excede o limite de 30.000 caracteres por lote.',
          });
        }

        const chunks = splitBatchFacebookPosts(rawText, MAX_FACEBOOK_BATCH_ADS);
        if (chunks.length === 0) {
          return res.status(400).json({
            error: 'Não encontramos conteúdo suficiente no texto colado.',
          });
        }

        let ai: GoogleGenAI | null = null;
        if (useAi) {
          ai = getAiClient();
          if (!ai) {
            return res.status(503).json({
              error: 'Chave Gemini não configurada no servidor. Use a extração instantânea sem IA.',
            });
          }
        }

        const ads: ExtractedFacebookAd[] = [];
        let aiUsed = false;

        for (let i = 0; i < chunks.length; i++) {
          const chunk = chunks[i];
          let aiFields: Record<string, unknown> | undefined;
          let aiDescription: string | undefined;

          if (ai && i < 5) {
            try {
              const extracted = await extractSingleFacebookAdWithGemini(ai, { text: chunk });
              aiFields = extracted;
              if (typeof extracted.descricaoLimpa === 'string') {
                aiDescription = extracted.descricaoLimpa;
              }
              aiUsed = true;
            } catch (aiErr) {
              console.warn(`Fallback determinístico no anúncio ${i + 1}:`, aiErr);
            }
          }

          ads.push(
            parseFacebookListingText(chunk, {
              id: `fb-text-${Date.now()}-${i + 1}`,
              sourceMode: 'text',
              aiFields,
              aiDescription,
            })
          );
        }

        return res.json({
          ok: true,
          mode: 'text',
          ads,
          aiUsed,
          warning:
            useAi && chunks.length > 5
              ? 'Os 5 primeiros anúncios foram refinados com IA e os demais extraídos instantaneamente.'
              : undefined,
        });
      }

      // mode === 'screenshot'
      const imageDataUrl = typeof req.body?.imageDataUrl === 'string' ? req.body.imageDataUrl : '';
      const extraNotes =
        typeof req.body?.extraNotes === 'string' ? req.body.extraNotes.trim().slice(0, 1000) : '';

      const validatedImg = validateScreenshotDataUrl(imageDataUrl);
      if (!validatedImg.ok || !validatedImg.mimeType || !validatedImg.base64Data) {
        return res.status(400).json({
          error: validatedImg.error || 'Print do anúncio inválido.',
        });
      }

      const ai = getAiClient();
      if (!ai) {
        return res.status(503).json({
          error:
            'A leitura de print por IA exige a chave Gemini configurada no servidor. Use a aba "Colar Texto / Lote" para extração instantânea.',
        });
      }

      const aiExtracted = await extractSingleFacebookAdWithGemini(ai, {
        text: extraNotes,
        image: {
          mimeType: validatedImg.mimeType,
          base64Data: validatedImg.base64Data,
        },
      });

      const aiDescription =
        typeof aiExtracted.descricaoLimpa === 'string' ? aiExtracted.descricaoLimpa : '';

      const ad = parseFacebookListingText(aiDescription || extraNotes, {
        id: `fb-print-${Date.now()}`,
        sourceMode: 'screenshot',
        aiFields: aiExtracted,
        aiDescription,
      });

      return res.json({
        ok: true,
        mode: 'screenshot',
        ads: [ad],
        aiUsed: true,
      });
    } catch (error: any) {
      console.error('Erro ao extrair anúncio do Facebook:', error);
      return res.status(500).json({
        error: error?.message || 'Não foi possível extrair o anúncio do Facebook no momento.',
      });
    }
  });

  // Executive AI Strategist Assistant (100% Free-Tier Gemini 4 Flash: gemini-4-hydrogen)
  // Supports deep thinking (LOW/MEDIUM/HIGH/XHIGH), multi-turn context, Google Search grounding, and PDF/Image analysis
  app.post('/api/gemini/assistant', requireAdmin, async (req, res) => {
    try {
      const rawQuestion = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
      if (!rawQuestion || rawQuestion.length > 6000) {
        return res.status(400).json({
          error: 'Digite uma pergunta ou instrução (entre 1 e 6.000 caracteres).',
        });
      }

      const attachmentCheck = validateAttachmentPayload(req.body?.attachment);
      if (!attachmentCheck.ok) {
        return res.status(400).json({ error: attachmentCheck.error });
      }

      const ai = getAiClient();
      if (!ai) {
        return res.status(400).json({
          error:
            'Chave gratuita GEMINI_API_KEY não configurada no servidor. Configure sua chave gratuita do Google AI Studio em Settings > Secrets para ativar a Central de Inteligência.',
          requiresApiKey: true,
        });
      }

      const mode = typeof req.body?.mode === 'string' ? req.body.mode : 'geral';
      const useWebSearch = Boolean(req.body?.useWebSearch);
      const rawDepth = typeof req.body?.thinkingLevel === 'string' ? req.body.thinkingLevel.toUpperCase() : 'HIGH';
      const thinkingLevel =
        rawDepth === 'XHIGH'
          ? ThinkingLevel.XHIGH
          : rawDepth === 'MEDIUM'
            ? ThinkingLevel.MEDIUM
            : rawDepth === 'LOW'
              ? ThinkingLevel.LOW
              : ThinkingLevel.HIGH;

      const modeInstructions: Record<string, string> = {
        monetizacao:
          'Atue como Diretor Comercial e Especialista em Monetização de Marketplaces Automotivos no Brasil. Entregue planos práticos com números realistas, estrutura de planos para revendas, pacotes de destaque, patrocínio direto (bancos, seguradoras, rastreadores, peças), AdSense, precificação, argumentos de venda e metas executáveis de baixo custo.',
        textos:
          'Atue como Copywriter Sênior especializado no mercado brasileiro de caminhões e transporte pesado. Escreva textos claros, persuasivos, diretos e prontos para copiar (WhatsApp, anúncios, páginas de planos, e-mails de prospecção de revendas e SEO).',
        pdf:
          'Atue como Estrategista Editorial e Designer de Documentos Comerciais. Estruture o conteúdo em títulos claros, resumo executivo, KPIs, seções numeradas e tópicos objetivos prontos para virar PDF executivo A4 ou PDF mobile para WhatsApp.',
        icones:
          'Atue como Diretor de UI/UX e Design System Android/Material 3. Sugira conceitos objetivos de ícones, hierarquia visual, paletas com códigos hexadecimais, metáforas visuais fáceis de reconhecer em telas pequenas e prompts claros para gerar ícones vetoriais SVG.',
        analise:
          'Atue como Analista Sênior de Documentos e Negócios. Analise cuidadosamente o PDF ou imagem anexada, extraia informações-chave, aponte pontos fortes, lacunas, riscos e recomendações práticas em português do Brasil.',
        geral:
          'Atue como Conselheiro Executivo multidisciplinar do portal brasileiro Caminhões à Venda (classificados de veículos pesados, revendas, divulgação, monetização, SEO, textos e materiais comerciais).',
      };

      const systemInstruction = [
        'Você é a Central de Inteligência Estratégica do portal brasileiro Caminhões à Venda.',
        'Regra de verdade operacional: o portal atua na divulgação de anúncios de terceiros e revendas parceiras (não é dono dos veículos nem garante procedência ou venda direta).',
        modeInstructions[mode] || modeInstructions.geral,
        'Responda em português do Brasil com estrutura limpa (títulos ##, listas com - e negrito ** em pontos-chave), sem enrolação e com passos acionáveis.',
      ].join(' ');

      const rawHistory = Array.isArray(req.body?.history) ? req.body.history.slice(-10) : [];
      const contents: Array<{
        role: 'user' | 'model';
        parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }>;
      }> = [];

      for (const item of rawHistory) {
        if (!item || typeof item !== 'object') continue;
        const role = item.role === 'model' || item.role === 'ai' ? 'model' : 'user';
        const text = typeof item.text === 'string' ? item.text.trim().slice(0, 3000) : '';
        if (text) {
          contents.push({ role, parts: [{ text }] });
        }
      }

      const currentParts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
      if (attachmentCheck.attachment) {
        currentParts.push({
          inlineData: {
            mimeType: attachmentCheck.attachment.mimeType,
            data: attachmentCheck.attachment.dataBase64,
          },
        });
      }
      currentParts.push({ text: rawQuestion });
      contents.push({ role: 'user', parts: currentParts });

      const { result: response } = await executeWithGeminiPool('Assistente Gemini', (client) =>
        client.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents,
          config: {
            systemInstruction,
            thinkingConfig: { thinkingLevel },
            ...(useWebSearch ? { tools: [{ googleSearch: {} }] } : {}),
          },
        })
      );

      const rawChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks;
      const sources: Array<{ title: string; uri: string }> = [];
      if (Array.isArray(rawChunks)) {
        const seen = new Set<string>();
        for (const chunk of rawChunks) {
          const uri = typeof chunk?.web?.uri === 'string' ? chunk.web.uri.trim() : '';
          const title = typeof chunk?.web?.title === 'string' ? chunk.web.title.trim() : uri;
          if (uri && /^https?:\/\//i.test(uri) && !seen.has(uri)) {
            seen.add(uri);
            sources.push({ title: title || uri, uri });
          }
        }
      }

      return res.json({
        text: response.text || 'Análise concluída.',
        model: 'gemini-4-hydrogen',
        thinkingLevel: rawDepth,
        usedWebSearch: useWebSearch,
        usedAttachment: Boolean(attachmentCheck.attachment),
        sources,
      });
    } catch (error: any) {
      const status = Number(error?.status || error?.statusCode || 500);
      const httpStatus = status >= 400 && status < 600 ? status : 500;
      const rawQuestion = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
      const mode = (typeof req.body?.mode === 'string' ? req.body.mode : 'geral') as AssistantSpecialistMode;

      recordGeminiDiagnostic({
        err: error,
        route: '/api/gemini/assistant',
        model: 'gemini-4-hydrogen',
        httpStatus,
      });

      if (isGeminiQuotaExhaustedError(error)) {
        console.warn('[Gemini Assistant] Cota temporária 429 atingida — servindo contingência estratégica local.');
        return res.json({
          text: buildLocalStrategistContingencyReply({
            question: rawQuestion,
            mode,
            hasAttachment: Boolean(req.body?.attachment),
          }),
          model: 'motor-local-contingencia',
          thinkingLevel: typeof req.body?.thinkingLevel === 'string' ? req.body.thinkingLevel.toUpperCase() : 'HIGH',
          usedWebSearch: false,
          usedAttachment: Boolean(req.body?.attachment),
          sources: [],
          quotaFallback: true,
        });
      }

      console.warn('[Gemini Assistant] Falha na consulta:', error?.message || status);
      return res.status(httpStatus).json({
        error:
          status === 403 || status === 400
            ? 'Chave da API Gemini inválida ou sem permissão. Verifique sua chave gratuita em Settings > Secrets.'
            : error?.message || 'Erro ao consultar a Central de Inteligência Gemini.',
      });
    }
  });

  // Free-Tier AI PDF Blueprint Generator (gemini-4-hydrogen -> rendered locally via jsPDF)
  app.post('/api/gemini/pdf-blueprint', requireAdmin, async (req, res) => {
    try {
      const topic = typeof req.body?.topic === 'string' ? req.body.topic.trim() : '';
      const audience = typeof req.body?.audience === 'string' ? req.body.audience.trim().slice(0, 180) : '';
      const format = req.body?.format === 'mobile' ? 'mobile' : 'a4';
      const accentColor = normalizeHexColor(req.body?.accentColor, '#1d4ed8');
      const deepReasoning = Boolean(req.body?.deepReasoning);

      if (!topic || topic.length > 4000) {
        return res.status(400).json({
          error: 'Descreva o tema ou objetivo do PDF (entre 1 e 4.000 caracteres).',
        });
      }

      const attachmentCheck = validateAttachmentPayload(req.body?.attachment);
      if (!attachmentCheck.ok) {
        return res.status(400).json({ error: attachmentCheck.error });
      }

      const ai = getAiClient();
      if (!ai) {
        return res.status(400).json({
          error:
            'Chave gratuita GEMINI_API_KEY não configurada no servidor. Você ainda pode editar o modelo abaixo manualmente e baixar o PDF gratuito, ou configurar a chave em Settings > Secrets.',
          requiresApiKey: true,
        });
      }

      const promptParts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
      if (attachmentCheck.attachment) {
        promptParts.push({
          inlineData: {
            mimeType: attachmentCheck.attachment.mimeType,
            data: attachmentCheck.attachment.dataBase64,
          },
        });
      }

      promptParts.push({
        text: [
          'Crie a estrutura completa de um documento PDF profissional em português do Brasil para o portal Caminhões à Venda.',
          `Tema/Objetivo: ${topic}`,
          audience ? `Público-alvo: ${audience}` : '',
          `Formato final do PDF: ${format === 'mobile' ? 'Mobile Android Minimalista (textos curtos, diretos, fácil de ler no celular)' : 'A4 Executivo (completo, estratégico, pronto para enviar por e-mail ou imprimir)'}.`,
          `Cor principal sugerida: ${accentColor}.`,
          'Regras: 3 a 4 KPIs objetivos, 3 a 6 seções práticas com 3 a 5 tópicos cada, tabela resumo útil quando fizer sentido e um bloco de próximo passo (CTA). Não invente números falsos como se fossem resultados já realizados — quando for simulação, deixe claro que é estimativa/meta.',
        ]
          .filter(Boolean)
          .join('\n'),
      });

      const { result: response } = await executeWithGeminiPool('Estruturar PDF IA', (client) =>
        client.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: { parts: promptParts },
          config: {
            thinkingConfig: {
              thinkingLevel: deepReasoning ? ThinkingLevel.XHIGH : ThinkingLevel.HIGH,
            },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                subtitle: { type: Type.STRING },
                badge: { type: Type.STRING },
                accentColor: { type: Type.STRING },
                executiveSummary: { type: Type.STRING },
                kpis: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      label: { type: Type.STRING },
                      value: { type: Type.STRING },
                      note: { type: Type.STRING },
                    },
                    required: ['label', 'value'],
                  },
                },
                sections: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      heading: { type: Type.STRING },
                      summary: { type: Type.STRING },
                      bullets: { type: Type.ARRAY, items: { type: Type.STRING } },
                    },
                    required: ['heading', 'summary', 'bullets'],
                  },
                },
                table: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    headers: { type: Type.ARRAY, items: { type: Type.STRING } },
                    rows: {
                      type: Type.ARRAY,
                      items: { type: Type.ARRAY, items: { type: Type.STRING } },
                    },
                  },
                  required: ['title', 'headers', 'rows'],
                },
                ctaTitle: { type: Type.STRING },
                ctaText: { type: Type.STRING },
                footerNote: { type: Type.STRING },
              },
              required: ['title', 'subtitle', 'badge', 'executiveSummary', 'kpis', 'sections'],
            },
          },
        })
      );

      const parsed = JSON.parse((response.text || '{}').trim());
      const blueprint = normalizePdfBlueprint({ ...parsed, accentColor });

      return res.json({
        blueprint,
        model: 'gemini-4-hydrogen',
      });
    } catch (error: any) {
      const status = Number(error?.status || error?.statusCode || 500);
      const httpStatus = status >= 400 && status < 600 ? status : 500;
      recordGeminiDiagnostic({
        err: error,
        route: '/api/gemini/pdf-blueprint',
        model: 'gemini-4-hydrogen',
        httpStatus,
      });

      if (isGeminiQuotaExhaustedError(error)) {
        console.warn('[Gemini PDF Blueprint] Cota temporária 429 atingida — servindo estrutura local.');
        const topic = typeof req.body?.topic === 'string' ? req.body.topic.trim() : '';
        const audience = typeof req.body?.audience === 'string' ? req.body.audience.trim().slice(0, 180) : '';
        const format = req.body?.format === 'mobile' ? 'mobile' : 'a4';
        const accentColor = normalizeHexColor(req.body?.accentColor, '#1d4ed8');
        return res.json({
          blueprint: buildLocalPdfBlueprintContingency({ topic, audience, format, accentColor }),
          model: 'motor-local-contingencia',
          quotaFallback: true,
        });
      }

      console.warn('[Gemini PDF Blueprint] Falha:', error?.message || status);
      return res.status(httpStatus).json({
        error:
          status === 403 || status === 400
            ? 'Chave da API Gemini inválida ou sem permissão. Verifique em Settings > Secrets.'
            : 'Não foi possível estruturar o PDF com a IA Gemini agora.',
      });
    }
  });

  // Free-Tier AI Vector SVG Icon Generator (gemini-4-hydrogen -> 3 sanitized SVG icons, zero paid image API)
  app.post('/api/gemini/svg-icons', requireAdmin, async (req, res) => {
    try {
      const concept = typeof req.body?.concept === 'string' ? req.body.concept.trim() : '';
      const style =
        req.body?.style === 'duotone' ||
        req.body?.style === 'gradiente-3d' ||
        req.body?.style === 'selo-badge'
          ? req.body.style
          : 'material-minimal';
      const primaryColor = normalizeHexColor(req.body?.primaryColor, '#1d4ed8');
      const secondaryColor = normalizeHexColor(req.body?.secondaryColor, '#0ea5e9');

      if (!concept || concept.length > 500) {
        return res.status(400).json({
          error: 'Descreva o ícone desejado (entre 1 e 500 caracteres).',
        });
      }

      const ai = getAiClient();
      if (!ai) {
        return res.status(400).json({
          error:
            'Chave gratuita GEMINI_API_KEY não configurada no servidor. Configure sua chave gratuita em Settings > Secrets para gerar ícones vetoriais com IA.',
          requiresApiKey: true,
        });
      }

      const styleGuide: Record<string, string> = {
        'material-minimal':
          'Estilo Android Material 3 minimalista: fundo squircle suave opcional, traços limpos arredondados (stroke-linecap="round", stroke-linejoin="round"), geometria equilibrada e legível em 24px.',
        duotone:
          'Estilo Duotone moderno: formas sólidas com duas camadas de opacidade (ex: 0.2 e 1.0) combinando cor primária e secundária com alto contraste.',
        'gradiente-3d':
          'Estilo 3D Gradiente Premium: use <defs><linearGradient> local com IDs únicos (ex: g1, g2) para brilho suave, volume moderno e destaque em cards.',
        'selo-badge':
          'Estilo Selo / Emblema comercial: escudo, medalha ou badge circular geométrico limpo, ideal para selos de verificação, planos VIP ou destaque de anúncio.',
      };

      const prompt = [
        'Você é um Designer Sênior de Ícones Vetoriais SVG.',
        `Crie EXATAMENTE 3 variações distintas de ícone vetorial SVG para: "${concept}".`,
        styleGuide[style],
        `Paleta: cor primária ${primaryColor}, cor secundária ${secondaryColor}, neutros limpos (#ffffff, #0f172a, #e2e8f0).`,
        'REGRAS TÉCNICAS OBRIGATÓRIAS PARA CADA SVG:',
        '- Deve começar com <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"> e terminar com </svg>.',
        '- Use APENAS elementos vetoriais geométricos puros: svg, g, path, circle, ellipse, rect, line, polyline, polygon, defs, linearGradient, radialGradient, stop.',
        '- NÃO use <text>, <script>, <style>, <image>, <foreignObject>, eventos on*, nem URLs externas.',
        '- Desenhe ícones bem centralizados dentro da área segura 6..58 do viewBox 0 0 64 64, visualmente caprichados e reconhecíveis.',
        'Responda estritamente no JSON estruturado em português do Brasil.',
      ].join('\n');

      const { result: response } = await executeWithGeminiPool('Ícones SVG IA', (client) =>
        client.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: prompt,
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.HIGH },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                icons: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      name: { type: Type.STRING },
                      description: { type: Type.STRING },
                      palette: { type: Type.ARRAY, items: { type: Type.STRING } },
                      svg: { type: Type.STRING },
                    },
                    required: ['name', 'description', 'svg'],
                  },
                },
              },
              required: ['icons'],
            },
          },
        })
      );

      const parsed = JSON.parse((response.text || '{}').trim());
      const rawIcons = Array.isArray(parsed?.icons) ? parsed.icons : [];
      const icons = rawIcons
        .slice(0, 3)
        .map((item: any, idx: number) => {
          const cleanSvg = sanitizeSvgMarkup(String(item?.svg || ''));
          if (!cleanSvg) return null;
          const palette = Array.isArray(item?.palette)
            ? item.palette
                .map((c: unknown) => (typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c.trim()) ? c.trim() : ''))
                .filter(Boolean)
                .slice(0, 4)
            : [primaryColor, secondaryColor];
          return {
            id: `svg-${Date.now()}-${idx + 1}`,
            name: String(item?.name || `Ícone ${idx + 1}`).trim().slice(0, 60),
            description: String(item?.description || '').trim().slice(0, 140),
            style,
            palette: palette.length > 0 ? palette : [primaryColor, secondaryColor],
            svg: cleanSvg,
          };
        })
        .filter(Boolean);

      if (icons.length === 0) {
        return res.status(500).json({
          error: 'A IA retornou SVGs fora do padrão geométrico seguro. Tente reformular a descrição do ícone.',
        });
      }

      return res.json({
        icons,
        model: 'gemini-4-hydrogen',
      });
    } catch (error: any) {
      const status = Number(error?.status || error?.statusCode || 500);
      const httpStatus = status >= 400 && status < 600 ? status : 500;
      recordGeminiDiagnostic({
        err: error,
        route: '/api/gemini/svg-icons',
        model: 'gemini-4-hydrogen',
        httpStatus,
      });

      if (isGeminiQuotaExhaustedError(error)) {
        console.warn('[Gemini SVG Icons] Cota temporária 429 atingida — servindo ícones vetoriais locais.');
        const concept = typeof req.body?.concept === 'string' ? req.body.concept.trim() : 'Ícone Caminhões';
        const style =
          req.body?.style === 'duotone' ||
          req.body?.style === 'gradiente-3d' ||
          req.body?.style === 'selo-badge'
            ? req.body.style
            : 'material-minimal';
        const primaryColor = normalizeHexColor(req.body?.primaryColor, '#1d4ed8');
        const secondaryColor = normalizeHexColor(req.body?.secondaryColor, '#0ea5e9');
        return res.json({
          icons: buildLocalSvgIconsContingency({ concept, style, primaryColor, secondaryColor }),
          model: 'motor-local-contingencia',
          quotaFallback: true,
        });
      }

      console.warn('[Gemini SVG Icons] Falha:', error?.message || status);
      return res.status(httpStatus).json({
        error:
          status === 403 || status === 400
            ? 'Chave da API Gemini inválida ou sem permissão. Verifique em Settings > Secrets.'
            : 'Não foi possível gerar os ícones vetoriais agora.',
      });
    }
  });

  // Multimodal Smart Social Share Copy Generator (analyzes vehicle photo + specs)
  app.post('/api/gemini/social-copy', requirePaidPlan('revenda'), async (req, res) => {
    const validated = validateSocialCopyAiRequest(req.body);
    if (!validated.ok) {
      return res.status(400).json({ error: validated.error });
    }

    const ai = getAiClient();
    if (!ai) {
      return res.status(400).json({
        error:
          'Chave GEMINI_API_KEY não configurada no servidor. Configure em Settings > Secrets para ativar a análise de foto com IA.',
      });
    }

    const d = validated.data;
    const channelInstruction =
      d.channel === 'whatsapp'
        ? 'WhatsApp (use negrito com *asteriscos*, leitura rápida em celular, link clicável e chamada direta)'
        : d.channel === 'facebook'
          ? 'Facebook Feed/Marketplace (abertura forte, lista escaneável com pontos técnicos, chamada para mensagem/WhatsApp e link)'
          : 'Instagram Feed/Reels (gancho curto na 1ª linha, texto envolvente sem link clicável no meio e CTA para Direct/WhatsApp)';

    const toneInstruction =
      d.tone === 'oferta'
        ? 'tom de oferta comercial urgente destacando oportunidade'
        : d.tone === 'curto-foto'
          ? 'texto ultracurto de 2 a 4 linhas ideal para acompanhar foto no Status/Stories'
          : d.tone === 'premium'
            ? 'tom consultivo destacando clareza das informações e negociação direta com o anunciante'
            : 'tom direto e técnico para compradores de caminhões e frotistas';

    const promptText = [
      'Você é um especialista brasileiro em divulgação digital de anúncios de caminhões e veículos pesados para um portal de classificados.',
      `Crie um pacote de compartilhamento para ${channelInstruction}, usando ${toneInstruction}.`,
      d.imageDataUrl
        ? 'Analise visualmente a foto anexada do veículo (cor, estado aparente da cabine, carroceria, iluminação) e cite apenas detalhes reais visíveis ou informados abaixo, sem inventar especificações, revisões, documentação em dia, procedência garantida ou propriedade pela plataforma.'
        : 'Baseie-se apenas nas especificações reais informadas abaixo, sem inventar dados, garantias, procedência verificada, documentação pronta ou propriedade pela plataforma.',
      `Veículo: ${d.titulo}`,
      d.ano ? `Ano: ${d.ano}` : '',
      d.preco ? `Preço: ${d.preco}` : '',
      d.quilometragem ? `Quilometragem: ${d.quilometragem}` : '',
      d.cidadeEstado ? `Localização: ${d.cidadeEstado}` : '',
      d.specs ? `Especificações: ${d.specs}` : '',
      d.customHighlight ? `Diferencial informado pelo vendedor: ${d.customHighlight}` : '',
      d.contactPhone ? `Contato/WhatsApp: ${d.contactPhone}` : '',
      d.listingUrl ? `Link do anúncio: ${d.listingUrl}` : '',
      'Responda estritamente em português do Brasil seguindo o schema JSON.',
    ]
      .filter(Boolean)
      .join('\n');

    const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
    let usedPhotoVision = false;

    if (d.imageDataUrl) {
      const match = d.imageDataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,(.+)$/i);
      if (match) {
        const mime = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
        parts.push({
          inlineData: {
            mimeType: mime,
            data: match[2].replace(/\s+/g, ''),
          },
        });
        usedPhotoVision = true;
      }
    }
    parts.push({ text: promptText });

    try {
      const { result: response } = await executeWithGeminiPool('Legenda Social', (client) =>
        client.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: { parts },
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                hook: {
                  type: Type.STRING,
                  description: 'Frase de abertura curta e chamativa para o anúncio.',
                },
                photoQuickCaption: {
                  type: Type.STRING,
                  description:
                    'Descrição rápida de 1 a 2 frases curtas pronta para acompanhar a foto no WhatsApp ou Stories.',
                },
                caption: {
                  type: Type.STRING,
                  description: 'Legenda completa otimizada para o canal escolhido.',
                },
                hashtags: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: 'Lista de 4 a 8 hashtags brasileiras relevantes para o veículo.',
                },
              },
              required: ['hook', 'photoQuickCaption', 'caption', 'hashtags'],
            },
          },
        })
      );

      const rawText = (response.text || '').trim();
      const parsed = JSON.parse(rawText);

      return res.json({
        hook: String(parsed.hook || ''),
        photoQuickCaption: String(parsed.photoQuickCaption || ''),
        caption: String(parsed.caption || ''),
        hashtags: Array.isArray(parsed.hashtags)
          ? parsed.hashtags.map((h: unknown) => String(h).trim()).filter(Boolean).slice(0, 10)
          : [],
        model: 'gemini-4-hydrogen',
        usedPhotoVision,
      });
    } catch (error: any) {
      const status = Number(error?.status || error?.statusCode || 500);
      const httpStatus = status >= 400 && status < 600 ? status : 500;
      recordGeminiDiagnostic({
        err: error,
        route: '/api/gemini/social-copy',
        model: 'gemini-4-hydrogen',
        httpStatus,
      });
      if (isGeminiQuotaExhaustedError(error)) {
        console.warn('[Gemini Social Copy] Cota temporária 429 atingida — servindo legenda social determinística.');
        const hook = `${d.titulo}${d.ano ? ` (${d.ano})` : ''}${d.preco ? ` — ${d.preco}` : ''}`;
        const photoQuickCaption = [
          hook,
          [d.quilometragem, d.cidadeEstado].filter(Boolean).join(' · '),
        ]
          .filter(Boolean)
          .join(' | ');
        const caption = [
          d.channel === 'whatsapp' ? `*${hook}*` : hook,
          [d.specs, d.quilometragem ? `KM: ${d.quilometragem}` : '', d.cidadeEstado ? `Local: ${d.cidadeEstado}` : '']
            .filter(Boolean)
            .join(' · '),
          d.customHighlight || 'Informações declaradas pelo anunciante. Consulte disponibilidade e condições diretamente.',
          d.contactPhone ? `Contato/WhatsApp: ${d.contactPhone}` : '',
          d.listingUrl ? `Link do anúncio: ${d.listingUrl}` : '',
        ]
          .filter(Boolean)
          .join('\n');
        return res.json({
          hook,
          photoQuickCaption,
          caption,
          hashtags: ['#CaminhoesAVenda', '#CaminhoesBrasil', '#TransporteRodoviario', '#FrotaPesada', '#Caminhoneiros'],
          model: 'motor-local-contingencia',
          quotaFallback: true,
          usedPhotoVision: false,
        });
      }
      console.warn('[Gemini Social Copy] Falha:', error?.message || status);
      return res.status(httpStatus).json({
        error:
          status === 403 || status === 400
            ? 'Chave da API Gemini sem permissão ou inválida. Verifique Settings > Secrets.'
            : 'Não foi possível gerar a legenda com a IA Gemini agora.',
      });
    }
  });

  // Multi-channel AI Promo Kit (generates Facebook, Instagram & WhatsApp captions in one call)
  // AI Creative Director for Ad Artworks, WhatsApp Status, Instagram Square & Reels
  app.post('/api/gemini/creative-studio', requirePaidPlan('destaque'), async (req, res) => {
    const validated = validateCreativeStudioAiRequest(req.body);
    if (!validated.ok) {
      return res.status(400).json({ error: validated.error });
    }

    const ai = getAiClient();
    if (!ai) {
      return res.status(400).json({
        error:
          'Chave GEMINI_API_KEY não configurada no servidor. Configure em Settings > Secrets para ativar a IA criativa.',
      });
    }

    const d = validated.data;
    const objectiveGuide =
      d.objective === 'abaixo-fipe'
        ? 'Destaque economia real, oportunidade comercial e valor abaixo da média de mercado/FIPE.'
        : d.objective === 'revenda-premium'
          ? 'Tom consultivo destacando clareza das informações fornecidas pelo anunciante e negociação direta.'
          : d.objective === 'financiamento'
            ? 'Enfatize consulta direta de condições com o anunciante sem prometer aprovação de crédito, taxas fixas ou financiamento garantido.'
            : 'Tom direto e objetivo para incentivar o contato direto com o anunciante via WhatsApp e Instagram.';

    const promptText = [
      'Você é um diretor de criação e especialista brasileiro em anúncios de caminhões e veículos pesados para WhatsApp Status, Instagram Feed (1:1 e 4:5) e Reels (9:16).',
      objectiveGuide,
      'Use estritamente os dados reais abaixo. Nunca invente ano, quilometragem, preço, revisões, procedência garantida, documentação em dia, disponibilidade garantida ou propriedade pela plataforma.',
      'Regras de comprimento para caber perfeitamente em artes visuais:',
      '- kicker: 2 a 4 palavras curtas em português (máx 28 caracteres), ex: "VEÍCULO ANUNCIADO"',
      '- headline: título forte e limpo para arte (máx 42 caracteres)',
      '- subheadline: linha complementar objetiva (máx 68 caracteres)',
      '- specChips: exatamente 4 itens técnicos ultracurtos (máx 16 caracteres cada), ex: ["Ano 2020", "Tração 6x2", "Chapecó/SC", "Diesel"]',
      '- ctaText: chamada direta para falar com o anunciante no WhatsApp (máx 38 caracteres)',
      '- reelsScenes: exatamente 4 frases curtas de impacto para aparecerem na tela durante o vídeo Reels (máx 40 caracteres cada): Cena 1 gancho visual, Cena 2 dados informados, Cena 3 preço anunciado, Cena 4 CTA WhatsApp.',
      '- captions: 3 legendas prontas para copiar e colar: whatsapp (com *negrito*, sem hashtags), instagramFeed (gancho na 1ª linha + bullets + 6 hashtags), reelsStatus (curta para Reels/Status com 4 hashtags).',
      '',
      `Veículo: ${d.title}`,
      `Marca / Modelo: ${d.brand} ${d.model}`,
      d.yearText ? `Ano: ${d.yearText}` : '',
      `Preço: ${d.priceText}`,
      d.fipeText ? `Comparativo FIPE / Selo: ${d.fipeText}` : '',
      d.kmText ? `Quilometragem: ${d.kmText}` : '',
      d.traction ? `Tração: ${d.traction}` : '',
      d.bodyType ? `Carroceria / Implemento: ${d.bodyType}` : '',
      `Localização: ${d.cityState}`,
      d.brandName ? `Loja / Portal: ${d.brandName}` : '',
      d.whatsapp ? `WhatsApp: ${d.whatsapp}` : '',
      d.listingUrl ? `Link: ${d.listingUrl}` : '',
      d.description ? `Descrição original: ${d.description}` : '',
      'Responda estritamente em JSON válido seguindo o schema.',
    ]
      .filter(Boolean)
      .join('\n');

    try {
      const { result: response } = await executeWithGeminiPool('Estúdio Criativo', (client) =>
        client.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: promptText,
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                kicker: { type: Type.STRING },
                headline: { type: Type.STRING },
                subheadline: { type: Type.STRING },
                specChips: { type: Type.ARRAY, items: { type: Type.STRING } },
                ctaText: { type: Type.STRING },
                reelsScenes: { type: Type.ARRAY, items: { type: Type.STRING } },
                captions: {
                  type: Type.OBJECT,
                  properties: {
                    whatsapp: { type: Type.STRING },
                    instagramFeed: { type: Type.STRING },
                    reelsStatus: { type: Type.STRING },
                  },
                  required: ['whatsapp', 'instagramFeed', 'reelsStatus'],
                },
              },
              required: [
                'kicker',
                'headline',
                'subheadline',
                'specChips',
                'ctaText',
                'reelsScenes',
                'captions',
              ],
            },
          },
        })
      );

      const parsed = JSON.parse((response.text || '{}').trim());
      return res.json({
        kicker: String(parsed.kicker || 'OPORTUNIDADE').trim().slice(0, 34),
        headline: String(parsed.headline || d.title).trim().slice(0, 64),
        subheadline: String(parsed.subheadline || '').trim().slice(0, 90),
        specChips: Array.isArray(parsed.specChips)
          ? parsed.specChips
              .map((item: unknown) => String(item || '').trim().slice(0, 22))
              .filter(Boolean)
              .slice(0, 4)
          : [],
        ctaText: String(parsed.ctaText || 'Chame no WhatsApp').trim().slice(0, 50),
        reelsScenes: Array.isArray(parsed.reelsScenes)
          ? parsed.reelsScenes
              .map((item: unknown) => String(item || '').trim().slice(0, 48))
              .filter(Boolean)
              .slice(0, 4)
          : [],
        captions: {
          whatsapp: String(parsed.captions?.whatsapp || '').trim(),
          instagramFeed: String(parsed.captions?.instagramFeed || '').trim(),
          reelsStatus: String(parsed.captions?.reelsStatus || '').trim(),
        },
        model: 'gemini-4-hydrogen',
      });
    } catch (err: any) {
      const status = Number(err?.status || err?.statusCode || 502);
      const httpStatus = status >= 400 && status < 600 ? status : 502;
      recordGeminiDiagnostic({
        err,
        route: '/api/gemini/creative-studio',
        model: 'gemini-4-hydrogen',
        httpStatus,
      });
      if (isGeminiQuotaExhaustedError(err)) {
        console.warn('[Gemini Creative Studio] Cota temporária 429 atingida — servindo direção criativa local.');
        const kicker =
          d.objective === 'abaixo-fipe'
            ? 'OPORTUNIDADE ABAIXO DA FIPE'
            : d.objective === 'revenda-premium'
              ? 'DESTAQUE EM ESTOQUE'
              : 'VEÍCULO ANUNCIADO';
        const chips = [
          d.yearText ? `Ano ${d.yearText}` : '',
          d.traction ? `Tração ${d.traction}` : '',
          d.kmText || '',
          d.cityState || 'Brasil',
        ]
          .filter(Boolean)
          .slice(0, 4);
        const waCaption = `*${d.title}*${d.yearText ? ` (${d.yearText})` : ''}\nValor: *${d.priceText}*\nLocal: ${d.cityState}${d.whatsapp ? `\nWhatsApp: ${d.whatsapp}` : ''}${d.listingUrl ? `\nConfira: ${d.listingUrl}` : ''}`;
        return res.json({
          kicker,
          headline: d.title.slice(0, 42),
          subheadline: `${d.priceText} · ${d.cityState} · Negociação direta com o anunciante`.slice(0, 68),
          specChips: chips,
          ctaText: d.whatsapp ? `WhatsApp ${d.whatsapp}`.slice(0, 38) : 'Chame no WhatsApp',
          reelsScenes: [
            d.title.slice(0, 38),
            chips.join(' · ').slice(0, 38),
            `Valor: ${d.priceText}`.slice(0, 38),
            'Fale direto com o anunciante',
          ],
          captions: {
            whatsapp: waCaption,
            instagramFeed: `${d.title} (${d.priceText})\n• Local: ${d.cityState}\n• Consulte diretamente com o anunciante.\n\n#CaminhoesAVenda #CaminhoesBrasil #TransporteRodoviario #FrotaPesada`,
            reelsStatus: `${d.title} · ${d.priceText} em ${d.cityState}. Chame no WhatsApp! #CaminhoesAVenda #Caminhoneiros`,
          },
          model: 'motor-local-contingencia',
          quotaFallback: true,
        });
      }
      console.warn('[Gemini Creative Studio] Falha:', err?.message || status);
      const msg = err?.message || 'Não foi possível gerar o pacote criativo com a IA agora.';
      return res.status(502).json({ error: msg });
    }
  });

  // Strict same-Supabase public image CORS proxy for Canvas PNG & Reels export (zero SSRF)
  app.get('/api/media/image-proxy', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    const cfg = getServerSupabaseConfig();
    if (!rawUrl || !cfg.configured || !cfg.host) {
      return res.status(400).json({ error: 'URL de mídia inválida ou Supabase não configurado.' });
    }

    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      return res.status(400).json({ error: 'Formato de URL inválido.' });
    }

    if (
      parsed.protocol !== 'https:' ||
      parsed.hostname.toLowerCase() !== cfg.host.toLowerCase() ||
      !parsed.pathname.startsWith('/storage/v1/object/public/')
    ) {
      return res.status(403).json({
        error: 'Proxy de imagem restrito às mídias públicas do projeto Supabase conectado.',
      });
    }

    try {
      const upstream = await fetch(parsed.toString(), {
        method: 'GET',
        signal: AbortSignal.timeout(8000),
      });
      if (!upstream.ok) {
        return res.status(upstream.status).end();
      }
      const contentType = upstream.headers.get('content-type') || '';
      if (!contentType.toLowerCase().startsWith('image/')) {
        return res.status(415).json({ error: 'Tipo de arquivo não suportado pelo proxy de imagem.' });
      }
      const buf = Buffer.from(await upstream.arrayBuffer());
      if (buf.length > 10 * 1024 * 1024) {
        return res.status(413).json({ error: 'Imagem excede o limite de 10 MB.' });
      }
      const etag = computeWeakEtag(buf);
      res.setHeader('Content-Type', contentType);
      res.setHeader('ETag', etag);
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      applyStaticCacheHeaders(res, '/api/media/image-proxy', {
        isProd: process.env.NODE_ENV === 'production',
      });
      if (req.headers['if-none-match'] === etag) {
        return res.status(304).end();
      }
      return res.send(buf);
    } catch {
      return res.status(502).end();
    }
  });

  app.post('/api/gemini/promo-kit', requirePaidPlan('revenda'), async (req, res) => {
    const validated = validatePromoKitAiRequest(req.body);
    if (!validated.ok) {
      return res.status(400).json({ error: validated.error });
    }

    const ai = getAiClient();
    if (!ai) {
      return res.status(400).json({
        error:
          'Chave GEMINI_API_KEY não configurada no servidor. Configure em Settings > Secrets para gerar legendas com IA.',
      });
    }

    const d = validated.data;
    const toneDesc =
      d.tone === 'oferta'
        ? 'tom comercial de oportunidade e urgência para fechamento rápido'
        : d.tone === 'premium'
          ? 'tom consultivo destacando clareza das informações e negociação direta com o anunciante'
          : 'tom direto e técnico voltado a caminhoneiros, transportadoras e frotistas';

    const promptText = [
      'Você é um especialista brasileiro em divulgação digital de anúncios de caminhões e veículos pesados para um portal de classificados.',
      `Crie um Pacote de Divulgação completo para acompanhar um vídeo de anúncio (${d.videoFormatLabel || 'MP4 otimizado para redes sociais'}), usando ${toneDesc}.`,
      d.imageDataUrl
        ? 'Analise visualmente a foto do veículo anexada (cor, cabine, carroceria, estado visual aparente) e mencione apenas atributos reais visíveis ou informados abaixo, sem inventar revisões, documentação em dia, garantias ou propriedade pela plataforma.'
        : 'Use estritamente os dados informados abaixo, sem inventar especificações, revisões, procedência garantida ou propriedade pela plataforma.',
      'Regras por rede social:',
      '1) Facebook: abertura forte, lista escaneável com marcadores (•), chamada para assistir ao vídeo e chamar no WhatsApp/link, mais 4 a 6 hashtags.',
      '2) Instagram: gancho curto na 1ª linha (antes do "ver mais"), texto envolvente para Reels/Feed sem links clicáveis no meio, CTA para Direct/WhatsApp e 6 a 10 hashtags brasileiras.',
      '3) WhatsApp: formatação nativa com *negrito*, texto objetivo em blocos curtos para celular, menção ao vídeo anexado, contato e link, SEM bloco de hashtags.',
      '',
      `Veículo / Título: ${d.title}`,
      d.priceText ? `Preço: ${d.priceText}` : '',
      d.subtitle ? `Detalhes (ano/km/cidade): ${d.subtitle}` : '',
      d.badge ? `Etiqueta: ${d.badge}` : '',
      d.highlight ? `Diferencial do vendedor: ${d.highlight}` : '',
      d.whatsapp ? `WhatsApp: ${d.whatsapp}` : '',
      d.listingUrl ? `Link do anúncio: ${d.listingUrl}` : '',
      'Responda estritamente em português do Brasil seguindo o schema JSON.',
    ]
      .filter(Boolean)
      .join('\n');

    const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
    let usedPhotoVision = false;

    if (d.imageDataUrl) {
      const match = d.imageDataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,(.+)$/i);
      if (match) {
        const mime = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
        parts.push({
          inlineData: {
            mimeType: mime,
            data: match[2].replace(/\s+/g, ''),
          },
        });
        usedPhotoVision = true;
      }
    }
    parts.push({ text: promptText });

    try {
      const { result: response } = await executeWithGeminiPool('Pacote de Divulgação', (client) =>
        client.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: { parts },
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                facebook: {
                  type: Type.OBJECT,
                  properties: {
                    headline: { type: Type.STRING },
                    body: { type: Type.STRING },
                    hashtags: { type: Type.ARRAY, items: { type: Type.STRING } },
                  },
                  required: ['headline', 'body', 'hashtags'],
                },
                instagram: {
                  type: Type.OBJECT,
                  properties: {
                    headline: { type: Type.STRING },
                    body: { type: Type.STRING },
                    hashtags: { type: Type.ARRAY, items: { type: Type.STRING } },
                  },
                  required: ['headline', 'body', 'hashtags'],
                },
                whatsapp: {
                  type: Type.OBJECT,
                  properties: {
                    headline: { type: Type.STRING },
                    body: { type: Type.STRING },
                  },
                  required: ['headline', 'body'],
                },
              },
              required: ['facebook', 'instagram', 'whatsapp'],
            },
          },
        })
      );

      const rawText = (response.text || '').trim();
      const parsed = JSON.parse(rawText);

      const normalizeChannel = (
        channel: 'facebook' | 'instagram' | 'whatsapp',
        node: any,
        includeTags: boolean
      ) => {
        const headline = String(node?.headline || d.title).trim();
        const body = String(node?.body || '').trim();
        const hashtags = includeTags && Array.isArray(node?.hashtags)
          ? node.hashtags
              .map((h: unknown) => {
                const s = String(h).trim();
                return s ? (s.startsWith('#') ? s : `#${s}`) : '';
              })
              .filter(Boolean)
              .slice(0, 10)
          : [];
        const readyToPaste =
          includeTags && hashtags.length > 0 && !body.includes('#')
            ? `${body}\n\n${hashtags.join(' ')}`.trim()
            : body;
        return { channel, headline, body, hashtags, readyToPaste };
      };

      return res.json({
        facebook: normalizeChannel('facebook', parsed.facebook, true),
        instagram: normalizeChannel('instagram', parsed.instagram, true),
        whatsapp: normalizeChannel('whatsapp', parsed.whatsapp, false),
        source: 'ia',
        model: 'gemini-4-hydrogen',
        usedPhotoVision,
      });
    } catch (error: any) {
      const status = Number(error?.status || error?.statusCode || 500);
      const httpStatus = status >= 400 && status < 600 ? status : 500;
      recordGeminiDiagnostic({
        err: error,
        route: '/api/gemini/promo-kit',
        model: 'gemini-4-hydrogen',
        httpStatus,
      });
      if (isGeminiQuotaExhaustedError(error)) {
        console.warn('[Gemini Promo Kit] Cota temporária 429 atingida — servindo pacote de divulgação local.');
        const localPack = buildLocalPromoKitCaptions(
          {
            title: d.title,
            priceText: d.priceText,
            subtitle: d.subtitle,
            badge: d.badge,
            whatsapp: d.whatsapp,
            highlight: d.highlight,
            listingUrl: d.listingUrl,
            videoFormatLabel: d.videoFormatLabel,
          },
          d.tone
        );
        return res.json({
          ...localPack,
          model: 'motor-local-contingencia',
          quotaFallback: true,
          usedPhotoVision: false,
        });
      }
      console.warn('[Gemini Promo Kit] Falha:', error?.message || status);
      return res.status(httpStatus).json({
        error:
          status === 403 || status === 400
            ? 'Chave da API Gemini sem permissão ou inválida. Verifique Settings > Secrets.'
            : 'Não foi possível gerar as legendas do pacote com a IA Gemini agora.',
      });
    }
  });

  // Paid Ads Intelligence Engine (Meta Ads FB/IG, YouTube In-Stream/Shorts, Google Search, TikTok)
  app.post('/api/gemini/paid-ads', requirePaidPlan('revenda'), async (req, res) => {
    const validated = validatePaidAdsCampaignRequest(req.body);
    if (!validated.ok) {
      return res.status(400).json({ error: validated.error });
    }

    const ai = getAiClient();
    if (!ai) {
      return res.status(400).json({
        error:
          'Chave GEMINI_API_KEY não configurada no servidor. Configure em Settings > Secrets para gerar campanhas de tráfego pago com IA.',
      });
    }

    const d = validated.data;
    const objectiveDesc =
      d.objective === 'leads_whatsapp'
        ? 'Gerar conversas e orçamentos qualificados direto no WhatsApp'
        : d.objective === 'video_views_youtube'
          ? 'Maximizar retenção de vídeo e cliques no YouTube In-Stream / Shorts'
          : d.objective === 'remarketing_fipe'
            ? 'Impactar novamente visitantes do portal destacando economia na Tabela FIPE'
            : 'Gerar tráfego qualificado de compradores e transportadoras para o catálogo';

    const angleDesc =
      d.angle === 'abaixo_fipe'
        ? 'Foco em oportunidade real abaixo da Tabela FIPE e transparência de valor'
        : d.angle === 'frota_revenda'
          ? 'Foco em frotistas, transportadoras, revendas parceiras e negociação direta com o anunciante'
          : d.angle === 'urgencia_feirao'
            ? 'Foco em feirão de anúncios e consulta direta de disponibilidade com o anunciante'
            : 'Foco institucional no portal brasileiro especializado em anúncios de veículos pesados';

    const vehiclesSummary =
      d.scope === 'portal'
        ? 'Campanha institucional do portal de classificados Caminhões à Venda (divulgação de anúncios de terceiros, referência FIPE e negociação direta entre comprador e anunciante para caminhões, carretas e máquinas pesadas).'
        : d.vehicles
            .map((v, idx) => {
              const precoFmt = v.preco > 0 ? `R$ ${v.preco.toLocaleString('pt-BR')}` : 'Sob consulta';
              const fipeFmt = v.precoFipe ? ` (FIPE R$ ${v.precoFipe.toLocaleString('pt-BR')})` : '';
              return `${idx + 1}. ${v.titulo} (${v.ano}) | ${precoFmt}${fipeFmt} | ${v.quilometragem.toLocaleString('pt-BR')} km | ${v.cidadeEstado}${v.tracao ? ` | ${v.tracao}` : ''}${v.cambio ? ` | ${v.cambio}` : ''}`;
            })
            .join('\n');

    const promptText = [
      'Você é um Gestor de Tráfego Pago Sênior e Copywriter Brasileiro especializado em divulgação de anúncios de caminhões, carretas, implementos e veículos pesados.',
      'Gere uma campanha completa de anúncios patrocinados pronta para rodar no Meta Ads (Facebook/Instagram), YouTube Ads (In-Stream Pulável e Shorts), Google Ads (Pesquisa) e TikTok Ads.',
      'Regra jurídica obrigatória: o portal Caminhões à Venda atua apenas na divulgação de anúncios publicados por terceiros e parceiros. NÃO atribua propriedade, venda direta, garantia de procedência, laudo aprovado, revisão garantida, documentação garantida ou disponibilidade imediata à plataforma.',
      d.primaryImageDataUrl
        ? 'Analise visualmente a foto do veículo anexada para enriquecer o roteiro visual e os ganchos sem inventar dados técnicos não informados.'
        : 'Baseie-se exclusivamente nos dados reais abaixo, sem inventar características inexistentes.',
      '',
      `Escopo da Campanha: ${d.scope === 'portal' ? 'Divulgação Nacional do Portal' : `Anúncios Selecionados (${d.vehicles.length} veículo(s))`}`,
      `Objetivo Principal: ${objectiveDesc}`,
      `Ângulo Criativo: ${angleDesc}`,
      `Orçamento Diário: R$ ${d.dailyBudgetBrl.toLocaleString('pt-BR')}/dia`,
      `Regiões-Alvo: ${d.targetStates.length > 0 ? d.targetStates.join(', ') : 'Todo o Brasil'}`,
      `Portal / URL Base: ${d.portalUrl}`,
      d.whatsapp ? `WhatsApp de Contato: ${d.whatsapp}` : '',
      'Dados dos Veículos Anunciados:',
      vehiclesSummary,
      '',
      'REGRAS OBRIGATÓRIAS POR PLATAFORMA:',
      '- Meta Ads: headline até 40 caracteres, linkDescription até 30 caracteres, 2 variações de primaryText claras e objetivas (A direta comercial, B destaque FIPE + negociação direta com o anunciante), interesses reais de transporte/caminhoneiros.',
      '- YouTube Ads: hook0to5s impactante nos primeiros 5 segundos antes do botão Pular Anúncio, body5to20s com ficha técnica/valor informado pelo anunciante, cta20to30s claro apontando para o botão/link.',
      '- Google Ads: 5 headlines com NO MÁXIMO 30 caracteres cada; 3 descriptions com NO MÁXIMO 90 caracteres cada; keywordsExact com correspondência exata; negativeKeywords evitando miniaturas/jogos/vagas.',
      '- TikTok Ads: gancho visual curto para vídeo vertical, legenda objetiva e hashtags brasileiras.',
      'Responda estritamente em português do Brasil no JSON estruturado solicitado.',
    ]
      .filter(Boolean)
      .join('\n');

    const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
    let usedPhotoVision = false;

    if (d.primaryImageDataUrl) {
      const match = d.primaryImageDataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,(.+)$/i);
      if (match) {
        const mime = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
        parts.push({
          inlineData: {
            mimeType: mime,
            data: match[2].replace(/\s+/g, ''),
          },
        });
        usedPhotoVision = true;
      }
    }
    parts.push({ text: promptText });

    try {
      const invokePaidAdsModel = async () => {
        const { result } = await executeWithGeminiPool('Tráfego Pago', (client) =>
          client.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: { parts },
            config: {
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  strategySummary: {
                    type: Type.OBJECT,
                    properties: {
                      recommendedObjective: { type: Type.STRING },
                      targetAudienceSummary: { type: Type.STRING },
                      abTestHookTip: { type: Type.STRING },
                      conversionSetupTip: { type: Type.STRING },
                    },
                    required: [
                      'recommendedObjective',
                      'targetAudienceSummary',
                      'abTestHookTip',
                      'conversionSetupTip',
                    ],
                  },
                  metaAds: {
                    type: Type.OBJECT,
                    properties: {
                      primaryText: { type: Type.STRING },
                      primaryTextAlt: { type: Type.STRING },
                      headline: { type: Type.STRING },
                      linkDescription: { type: Type.STRING },
                      ctaButton: { type: Type.STRING },
                      interests: { type: Type.ARRAY, items: { type: Type.STRING } },
                      placements: { type: Type.ARRAY, items: { type: Type.STRING } },
                    },
                    required: [
                      'primaryText',
                      'primaryTextAlt',
                      'headline',
                      'linkDescription',
                      'ctaButton',
                      'interests',
                      'placements',
                    ],
                  },
                  youtubeAds: {
                    type: Type.OBJECT,
                    properties: {
                      hook0to5s: { type: Type.STRING },
                      body5to20s: { type: Type.STRING },
                      cta20to30s: { type: Type.STRING },
                      videoTitle: { type: Type.STRING },
                      shortsTitle: { type: Type.STRING },
                      companionBannerText: { type: Type.STRING },
                      targetingChannelsAndKeywords: {
                        type: Type.ARRAY,
                        items: { type: Type.STRING },
                      },
                    },
                    required: [
                      'hook0to5s',
                      'body5to20s',
                      'cta20to30s',
                      'videoTitle',
                      'shortsTitle',
                      'companionBannerText',
                      'targetingChannelsAndKeywords',
                    ],
                  },
                  googleAds: {
                    type: Type.OBJECT,
                    properties: {
                      headlines: { type: Type.ARRAY, items: { type: Type.STRING } },
                      descriptions: { type: Type.ARRAY, items: { type: Type.STRING } },
                      keywordsExact: { type: Type.ARRAY, items: { type: Type.STRING } },
                      negativeKeywords: { type: Type.ARRAY, items: { type: Type.STRING } },
                      sitelinks: { type: Type.ARRAY, items: { type: Type.STRING } },
                    },
                    required: [
                      'headlines',
                      'descriptions',
                      'keywordsExact',
                      'negativeKeywords',
                      'sitelinks',
                    ],
                  },
                  tiktokAds: {
                    type: Type.OBJECT,
                    properties: {
                      sparkHook: { type: Type.STRING },
                      caption: { type: Type.STRING },
                      hashtags: { type: Type.ARRAY, items: { type: Type.STRING } },
                    },
                    required: ['sparkHook', 'caption', 'hashtags'],
                  },
                },
                required: ['strategySummary', 'metaAds', 'youtubeAds', 'googleAds', 'tiktokAds'],
              },
            },
          })
        );
        return result;
      };

      let response;
      try {
        response = await invokePaidAdsModel();
      } catch (firstErr: any) {
        const firstStatus = Number(firstErr?.status || firstErr?.statusCode || 500);
        if (firstStatus === 503 || firstStatus === 500) {
          await new Promise((resolve) => setTimeout(resolve, 600));
          response = await invokePaidAdsModel();
        } else {
          throw firstErr;
        }
      }

      const rawText = (response.text || '').trim();
      const parsed = JSON.parse(rawText) as Record<string, unknown>;
      const normalized = normalizePaidAdsAiResponse(parsed);

      return res.json({
        ...normalized,
        model: 'gemini-4-hydrogen',
        usedPhotoVision,
      });
    } catch (error: any) {
      const status = Number(error?.status || error?.statusCode || 500);
      const httpStatus = status >= 400 && status < 600 ? status : 500;
      recordGeminiDiagnostic({
        err: error,
        route: '/api/gemini/paid-ads',
        model: 'gemini-4-hydrogen',
        httpStatus,
      });
      if (isGeminiQuotaExhaustedError(error)) {
        console.warn('[Gemini Paid Ads] Cota temporária 429 atingida — servindo plano de tráfego pago determinístico.');
        const localPack = buildInstantPaidAdsPack(d);
        return res.json({
          ...localPack,
          model: 'motor-local-contingencia',
          quotaFallback: true,
          usedPhotoVision: false,
        });
      }
      console.warn('[Gemini Paid Ads] Falha:', error?.message || status);
      return res.status(httpStatus).json({
        error:
          status === 403 || status === 400
            ? 'Chave da API Gemini sem permissão ou inválida. Verifique Settings > Secrets.'
            : status === 503
              ? 'O serviço da API Gemini está temporariamente indisponível (503). Aguarde alguns instantes e tente novamente.'
              : 'Não foi possível gerar a campanha de anúncios pagos com a IA Gemini agora.',
      });
    }
  });

  // Image Generation & Photo Editing using Gemini Image Model (gemini-3.1-flash-lite-image) with strict seller/admin access & usage quota
  app.post('/api/gemini/generate-image', requirePaidPlan('destaque'), async (req, res) => {
    const auth = verifySessionFromRequest(req);
    const actorKey = auth?.uid || req.ip || 'anon';
    if (
      !enforceRateLimitForActor(
        paidMediaAiUsageLimiter,
        `paid-media:${actorKey}`,
        res,
        'Limite de segurança de uso (5 gerações/hora por conta) atingido para geração de imagens.'
      )
    ) {
      return;
    }
    try {
      const {
        prompt,
        aspectRatio = '16:9',
        model = 'gemini-3.1-flash-lite-image',
        sourceImageDataUrl,
      } = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;

      const cleanPrompt = typeof prompt === 'string' ? prompt.trim() : '';
      if (!cleanPrompt) {
        return res.status(400).json({ error: 'O comando de descrição (prompt) é obrigatório.' });
      }

      let validatedSourceImage: { mimeType: string; base64Data: string } | null = null;
      if (typeof sourceImageDataUrl === 'string' && sourceImageDataUrl.trim()) {
        const imgCheck = parseValidatedImageDataUrl(sourceImageDataUrl);
        if (!imgCheck.ok) {
          return res.status(400).json({ error: imgCheck.error });
        }
        validatedSourceImage = imgCheck.value;
      }

      const safeAspectRatio = sanitizeImageAspectRatio(aspectRatio, '16:9');
      const selectedModel =
        model === 'gemini-nano-banana-3' || model === 'gemini-3-pro-image'
          ? model
          : 'gemini-3.1-flash-lite-image';

      const ai = getAiClient();
      if (!ai) {
        const diag = recordGeminiDiagnostic({
          err: new Error('GEMINI_API_KEY não configurada no servidor.'),
          route: '/api/gemini/generate-image',
          model: selectedModel,
          httpStatus: 400,
        });
        return res.status(400).json({
          error: 'Chave GEMINI_API_KEY não configurada. Configure sua chave no painel Settings > Secrets.',
          requiresApiKey: true,
          diagnostic: diag,
        });
      }

      const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
      if (validatedSourceImage) {
        parts.push({
          inlineData: {
            mimeType: validatedSourceImage.mimeType,
            data: validatedSourceImage.base64Data,
          },
        });
      }
      parts.push({ text: cleanPrompt });

      const response = await ai.models.generateContent({
        model: selectedModel,
        contents: { parts },
        config: {
          imageConfig: {
            aspectRatio: safeAspectRatio,
          },
        },
      });

      let imageUrl = '';
      let textResponse = '';

      for (const part of response.candidates?.[0]?.content?.parts ?? []) {
        if ((part as { thought?: boolean }).thought) continue;
        if (part.inlineData?.data) {
          const base64EncodeString: string = part.inlineData.data;
          const mime = part.inlineData.mimeType ?? 'image/png';
          imageUrl = `data:${mime};base64,${base64EncodeString}`;
        } else if (part.text) {
          textResponse += part.text;
        }
      }

      if (!imageUrl) {
        return res.status(500).json({
          error: 'O modelo não retornou uma imagem gerada. Verifique se sua chave possui suporte ao modelo de imagem.',
          text: textResponse,
        });
      }

      return res.json({
        imageUrl,
        text: textResponse,
        model: selectedModel,
      });
    } catch (error: any) {
      console.error('Erro ao gerar imagem com Gemini:', error);
      const status = Number(error?.status || error?.statusCode || 500);
      const httpStatus = status >= 400 && status < 600 ? status : 500;
      const diag = recordGeminiDiagnostic({
        err: error,
        route: '/api/gemini/generate-image',
        model: String(req.body?.model || 'gemini-3.1-flash-lite-image'),
        httpStatus,
      });
      return res.status(httpStatus).json({
        error:
          diag.responseMessage ||
          error?.message ||
          'Erro ao gerar imagem com o modelo Gemini. Verifique sua chave de API em Settings > Secrets.',
        diagnostic: diag,
      });
    }
  });

  // Multi-account pool status (strictly sanitized metadata; never returns API keys)
  app.get('/api/gemini/video-accounts', requireAdmin, (_req, res) => {
    return res.json(videoAccountPool.getPublicSnapshot());
  });

  app.post('/api/gemini/video-accounts/strategy', requireAdmin, (req, res) => {
    const requested = req.body?.strategy;
    if (requested !== 'round-robin' && requested !== 'failover') {
      return res.status(400).json({
        error: 'Estratégia inválida. Escolha "round-robin" ou "failover".',
      });
    }
    videoAccountPool.setStrategy(requested);
    return res.json(videoAccountPool.getPublicSnapshot());
  });

  app.post('/api/gemini/video-accounts/reset-cooldowns', requireAdmin, (_req, res) => {
    videoAccountPool.resetCooldowns();
    return res.json(videoAccountPool.getPublicSnapshot());
  });

  // Image-to-Video Animation using Gemini Interactions API (gemini-omni-1.2-flash)
  // with strict seller/admin access, per-user usage quota, multi-account rotation & failover
  app.post('/api/gemini/animate-video', requireAdmin, async (req, res) => {
    const auth = verifySessionFromRequest(req);
    const actorKey = auth?.uid || req.ip || 'anon';
    if (
      !enforceRateLimitForActor(
        paidMediaAiUsageLimiter,
        `paid-media:${actorKey}`,
        res,
        'Limite de segurança de uso (5 gerações/hora por conta) atingido para geração de vídeos IA.'
      )
    ) {
      return;
    }
    const validation = validateAnimateVideoRequest(req.body || {});
    if (!validation.ok) {
      return res.status(400).json({
        error: validation.error,
        pool: videoAccountPool.getPublicSnapshot(),
      });
    }

    const rawStrategy = req.body?.strategy;
    const strategyOverride: PoolStrategy | undefined =
      rawStrategy === 'round-robin' || rawStrategy === 'failover' ? rawStrategy : undefined;
    const preferredAccountId =
      typeof req.body?.preferredAccountId === 'string' && req.body.preferredAccountId !== 'auto'
        ? req.body.preferredAccountId.trim()
        : undefined;

    const candidates = videoAccountPool.getCandidateOrder({
      preferredAccountId,
      strategyOverride,
    });

    if (candidates.length === 0) {
      return res.status(400).json({
        error: classifyGeminiVideoError(400, 'Chave GEMINI_API_KEY não configurada'),
        pool: videoAccountPool.getPublicSnapshot(),
      });
    }

    const { mimeType, base64Data, extraImages, prompt, aspectRatio, duration, resolution } =
      validation.value;
    const cinemaPrompt = buildDualMotionCinemaPrompt({
      basePrompt: prompt,
      extraPhotosCount: extraImages.length,
    });
    const failoverTrail: FailoverAttemptRecord[] = [];
    let lastStatus = 500;
    let lastErrorMessage = '';

    for (const account of candidates) {
      try {
        const ai = createAiClientForKey(account.apiKey);
        const inputParts: Array<
          | { type: 'image'; mime_type: string; data: string }
          | { type: 'text'; text: string }
        > = [
          {
            type: 'image',
            mime_type: mimeType,
            data: base64Data,
          },
          ...extraImages.map((img) => ({
            type: 'image' as const,
            mime_type: img.mimeType,
            data: img.base64Data,
          })),
          {
            type: 'text',
            text: cinemaPrompt,
          },
        ];

        const interaction = await ai.interactions.create(
          {
            model: 'gemini-omni-1.2-flash',
            input: inputParts,
            background: false,
            store: false,
            stream: false,
            response_format: {
              type: 'video',
              aspect_ratio: aspectRatio,
              duration,
              resolution,
            },
          },
          { timeout: 300000 }
        );

        const videoPart = interaction.output_video;
        if (videoPart?.data || videoPart?.uri) {
          const videoMime = videoPart.mime_type || 'video/mp4';
          const videoUrl = videoPart.data
            ? `data:${videoMime};base64,${videoPart.data}`
            : videoPart.uri!;

          videoAccountPool.recordSuccess(
            account.id,
            `Vídeo ${resolution.toUpperCase()} ${aspectRatio} (${duration}) gerado`
          );
          failoverTrail.push({
            accountId: account.id,
            accountLabel: account.label,
            outcome: 'sucesso',
          });

          return res.json({
            videoUrl,
            mimeType: videoMime,
            aspectRatio,
            duration,
            resolution,
            model: 'gemini-omni-1.2-flash',
            usedAccountId: account.id,
            usedAccountLabel: account.label,
            attemptsCount: failoverTrail.length,
            failoverTrail,
            pool: videoAccountPool.getPublicSnapshot(),
          });
        }

        lastStatus = 500;
        lastErrorMessage =
          'O modelo gemini-omni-1.2-flash concluiu a requisição mas não retornou dados de vídeo.';
        const failure = videoAccountPool.recordFailure(account.id, 500, lastErrorMessage);
        failoverTrail.push({
          accountId: account.id,
          accountLabel: account.label,
          outcome: 'falha',
          statusCode: 500,
          reason: failure.summary,
        });
        if (!failure.retryNextAccount) break;
      } catch (error: any) {
        const status = Number(error?.status || error?.statusCode || 500);
        lastStatus = status >= 400 && status < 600 ? status : 500;
        lastErrorMessage = error?.message || '';
        const failure = videoAccountPool.recordFailure(account.id, lastStatus, lastErrorMessage);
        failoverTrail.push({
          accountId: account.id,
          accountLabel: account.label,
          outcome: 'falha',
          statusCode: lastStatus,
          reason: failure.summary,
        });
        console.error(`Falha ao gerar vídeo na conta ${account.id} (status ${lastStatus}).`);
        if (!failure.retryNextAccount) break;
      }
    }

    const baseMessage = classifyGeminiVideoError(lastStatus, lastErrorMessage);
    const multiAccountNote =
      failoverTrail.length > 1
        ? ` (${failoverTrail.length} contas testadas automaticamente sem sucesso.)`
        : '';

    recordGeminiDiagnostic({
      err: new Error(lastErrorMessage || baseMessage),
      route: '/api/gemini/animate-video',
      model: 'gemini-omni-1.2-flash',
      httpStatus: lastStatus,
      accountId: failoverTrail[failoverTrail.length - 1]?.accountId,
    });

    return res.status(lastStatus).json({
      error: `${baseMessage}${multiAccountNote}`,
      attemptsCount: failoverTrail.length,
      failoverTrail,
      pool: videoAccountPool.getPublicSnapshot(),
    });
  });

  // Diagnostics, pool connectivity check, free-tier visual lab & local video director routes
  const geminiHandlers = createGeminiRouteHandlers({
    getAiClient,
    createAiClientForKey,
    videoAccountPool,
    getActorKey: (req) => verifySessionFromRequest(req)?.uid || req.ip || 'anonymous',
  });

  app.get('/api/gemini/diagnostics', requireAdmin, geminiHandlers.handleGetDiagnostics);
  app.get('/api/gemini/video-diagnostics', requireAdmin, geminiHandlers.handleGetDiagnostics);
  app.get('/api/gemini/video-accounts/check', requireAdmin, geminiHandlers.handleCheckVideoPool);
  app.post('/api/gemini/video-accounts/check', requireAdmin, geminiHandlers.handleCheckVideoPool);
  app.post(
    '/api/gemini/analyze-vehicle-image',
    requireRoles('comprador', 'vendedor', 'revenda', 'admin'),
    geminiHandlers.handleAnalyzeVehicleImage
  );
  app.post(
    '/api/gemini/refine-vehicle-art',
    requireRoles('comprador', 'vendedor', 'revenda', 'admin'),
    geminiHandlers.handleRefineVehicleArt
  );
  app.post(
    '/api/gemini/direct-video-4k',
    requireRoles('comprador', 'vendedor', 'revenda', 'admin'),
    geminiHandlers.handleDirectVideo4k
  );

  // Zero-API local MP4 (H.264 yuv420p + AAC + faststart) finalizer.
  // Guarantees exact container duration and universal compatibility with Facebook,
  // Instagram Reels, WhatsApp Status, iOS, and Android.
  app.post(
    '/api/video/finalize-mp4',
    requireAdmin,
    express.raw({ type: ['video/*', 'application/octet-stream'], limit: '80mb' }),
    async (req, res) => {
      const body = req.body;
      if (!Buffer.isBuffer(body) || body.length < 256) {
        return res.status(400).json({ error: 'Arquivo de vídeo inválido ou vazio.' });
      }

      const durationSec = clampFinalizeDurationSec(req.query.duration);
      const token = crypto.randomUUID();
      const inputPath = path.join(os.tmpdir(), `cav-in-${token}.webm`);
      const outputPath = path.join(os.tmpdir(), `cav-out-${token}.mp4`);

      try {
        await fs.writeFile(inputPath, body);

        await execFileAsync(
          'ffmpeg',
          [
            '-y',
            '-hide_banner',
            '-loglevel',
            'error',
            '-i',
            inputPath,
            '-t',
            String(durationSec),
            '-vf',
            'scale=trunc(iw/2)*2:trunc(ih/2)*2',
            '-c:v',
            'libx264',
            '-preset',
            'fast',
            '-crf',
            '18',
            '-maxrate',
            '10000k',
            '-bufsize',
            '20000k',
            '-pix_fmt',
            'yuv420p',
            '-profile:v',
            'high',
            '-level',
            '4.2',
            '-colorspace',
            'bt709',
            '-color_primaries',
            'bt709',
            '-color_trc',
            'bt709',
            '-vsync',
            'cfr',
            '-r',
            '30',
            '-g',
            '60',
            '-keyint_min',
            '60',
            '-sc_threshold',
            '0',
            '-c:a',
            'aac',
            '-b:a',
            '128k',
            '-ar',
            '44100',
            '-ac',
            '2',
            '-movflags',
            '+faststart',
            outputPath,
          ],
          { timeout: 60_000, maxBuffer: 4 * 1024 * 1024 }
        );

        const mp4Buffer = await fs.readFile(outputPath);
        res.setHeader('Content-Type', 'video/mp4');
        res.setHeader('Content-Length', String(mp4Buffer.length));
        res.setHeader('Cache-Control', 'no-store');
        return res.status(200).send(mp4Buffer);
      } catch (err) {
        console.error('Erro ao finalizar MP4 local com ffmpeg:', err);
        return res.status(500).json({
          error: 'Não foi possível finalizar o vídeo em MP4 no momento.',
        });
      } finally {
        await fs.unlink(inputPath).catch(() => {});
        await fs.unlink(outputPath).catch(() => {});
      }
    }
  );

  // Zero-cost local FFmpeg Commercial Master Assembler:
  // Combines user-uploaded Google Flow / real camera scene clips (slots 1..6),
  // fills unfilled chapters automatically, mixes microphone voiceover + road soundtrack,
  // and returns an H.264/AAC +faststart MP4 ready for WhatsApp, Reels, and YouTube.
  app.post(
    '/api/video/assemble-commercial',
    requireAdmin,
    express.raw({ type: 'multipart/form-data', limit: '160mb' }),
    async (req, res) => {
      const contentType = req.headers['content-type'] || '';
      if (!contentType.includes('multipart/form-data') || !Buffer.isBuffer(req.body) || req.body.length === 0) {
        return res.status(400).json({
          error: 'Envie os clipes e configurações em multipart/form-data.',
        });
      }

      if (req.body.length > MAX_TOTAL_ASSEMBLY_BYTES) {
        return res.status(413).json({
          error: `O pacote total ultrapassou o limite de ${Math.round(MAX_TOTAL_ASSEMBLY_BYTES / (1024 * 1024))} MB.`,
        });
      }

      try {
        const webReq = new Request('http://localhost/api/video/assemble-commercial', {
          method: 'POST',
          headers: { 'content-type': contentType },
          body: new Uint8Array(req.body),
        });
        const formData = await webReq.formData();

        const rawConfigStr = formData.get('config');
        let rawConfig: Record<string, unknown> = {};
        if (typeof rawConfigStr === 'string' && rawConfigStr.trim()) {
          try {
            rawConfig = JSON.parse(rawConfigStr);
          } catch {
            return res.status(400).json({ error: 'Configuração JSON da montagem inválida.' });
          }
        }
        const options = normalizeAssemblyRequestOptions(rawConfig);

        const uploadedClipsBySceneId = new Map<string, UploadedBinaryPart>();
        let voiceover: UploadedBinaryPart | null = null;

        for (const [fieldName, value] of formData.entries()) {
          if (typeof value === 'string') continue;
          const fileEntry = value as File;

          if (fieldName.startsWith('scene_')) {
            const sceneId = fieldName.slice('scene_'.length).trim();
            const matchedPack = getFlowScenePackById(sceneId);
            const scriptPacks = getDefaultFlowScenePacks(options.scriptId);
            if (!matchedPack || !scriptPacks.some((p) => p.sceneId === sceneId)) {
              return res.status(400).json({ error: `Cena desconhecida para o roteiro selecionado: ${sceneId}` });
            }
            const clipCheck = validateUploadedSceneClip({
              name: fileEntry.name || `${sceneId}.mp4`,
              type: fileEntry.type || '',
              size: fileEntry.size,
            });
            if (!clipCheck.ok) {
              return res.status(400).json({ error: clipCheck.error });
            }
            const arrBuf = await fileEntry.arrayBuffer();
            uploadedClipsBySceneId.set(sceneId, {
              buffer: Buffer.from(arrBuf),
              filename: fileEntry.name || `${sceneId}.mp4`,
              mimeType: fileEntry.type || 'video/mp4',
            });
          } else if (fieldName === 'voiceover') {
            const voiceCheck = validateUploadedVoiceover({
              name: fileEntry.name || 'locucao.webm',
              type: fileEntry.type || '',
              size: fileEntry.size,
            });
            if (!voiceCheck.ok) {
              return res.status(400).json({ error: voiceCheck.error });
            }
            const arrBuf = await fileEntry.arrayBuffer();
            voiceover = {
              buffer: Buffer.from(arrBuf),
              filename: fileEntry.name || 'locucao.webm',
              mimeType: fileEntry.type || 'audio/webm',
            };
          }
        }

        const result = await assembleCommercialVideoWithFfmpeg({
          options,
          uploadedClipsBySceneId,
          voiceover,
        });

        res.setHeader('Content-Type', 'video/mp4');
        res.setHeader('Content-Length', String(result.sizeBytes));
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('X-Video-Duration', String(result.durationSec));
        res.setHeader('X-Video-Resolution', `${result.width}x${result.height}`);
        res.setHeader('X-Real-Scenes-Count', String(result.realScenesCount));
        res.setHeader('X-Has-Voiceover', result.hasVoiceover ? '1' : '0');
        return res.status(200).send(result.mp4Buffer);
      } catch (err: any) {
        console.error('[CommercialAssembler] Erro na montagem FFmpeg:', err);
        return res.status(500).json({
          error: 'Não foi possível concluir a montagem do MP4 no servidor. Verifique se os clipes enviados estão íntegros e tente novamente.',
        });
      }
    }
  );

  // Dedicated Facebook Video Optimizer:
  // Automatically resizes any source video to 4:5 (1080x1350) or 1:1 (1080x1080),
  // applies Facebook-ideal H.264 bitrate (5.5/5.0 Mbps VBV), 30fps CFR, Closed GOP 2s,
  // BT.709 color tags, and embeds essential MP4 metadata (mp42, +faststart, title, comment,
  // creation_time, rotate=0) verified via ffprobe.
  app.post(
    '/api/video/export-facebook',
    requireAdmin,
    express.raw({ type: ['video/*', 'application/octet-stream'], limit: '80mb' }),
    async (req, res) => {
      const body = req.body;
      if (!Buffer.isBuffer(body) || body.length < 256) {
        return res.status(400).json({ error: 'Arquivo de vídeo inválido ou vazio.' });
      }

      const validated = validateFacebookExportOptions({
        format: req.query.format,
        cropMode: req.query.cropMode,
        title: req.query.title,
        comment: req.query.comment,
        duration: req.query.duration,
      });

      if (!validated.ok) {
        return res.status(400).json({ error: validated.error });
      }

      const token = crypto.randomUUID();
      const inputPath = path.join(os.tmpdir(), `cav-fb-in-${token}.bin`);
      const outputPath = path.join(os.tmpdir(), `cav-fb-out-${token}.mp4`);

      try {
        await fs.writeFile(inputPath, body);

        const ffmpegArgs = buildFacebookFfmpegArgs({
          inputPath,
          outputPath,
          options: validated.value,
        });

        await execFileAsync('ffmpeg', ffmpegArgs, {
          timeout: 90_000,
          maxBuffer: 4 * 1024 * 1024,
        });

        let probeSummary = null;
        try {
          const { stdout } = await execFileAsync(
            'ffprobe',
            [
              '-v',
              'quiet',
              '-print_format',
              'json',
              '-show_format',
              '-show_streams',
              outputPath,
            ],
            { timeout: 15_000, maxBuffer: 2 * 1024 * 1024 }
          );
          probeSummary = parseFacebookProbeOutput(stdout);
        } catch {
          // Optional probe telemetry — do not fail export if ffprobe output is unavailable
        }

        const mp4Buffer = await fs.readFile(outputPath);
        const filename = buildFacebookExportFilename(validated.value.title, validated.value.format);

        res.setHeader('Content-Type', 'video/mp4');
        res.setHeader('Content-Length', String(mp4Buffer.length));
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('X-Facebook-Export-Filename', filename);
        res.setHeader(
          'X-Facebook-Export-Dims',
          probeSummary
            ? `${probeSummary.width}x${probeSummary.height}`
            : `${validated.value.profile.width}x${validated.value.profile.height}`
        );
        res.setHeader(
          'X-Facebook-Export-Bitrate-Kbps',
          String(probeSummary?.bitrateKbps || validated.value.profile.targetBitrateKbps)
        );
        res.setHeader('X-Facebook-Export-Fps', String(probeSummary?.fps || 30));
        res.setHeader(
          'X-Facebook-Export-Duration',
          String(probeSummary?.durationSec || validated.value.maxDurationSec || 0)
        );
        res.setHeader('X-Facebook-Export-Codec', probeSummary?.codec || 'h264');
        res.setHeader('X-Facebook-Export-Brand', probeSummary?.majorBrand || 'mp42');
        res.setHeader(
          'X-Facebook-Export-DAR',
          probeSummary?.displayAspectRatio || validated.value.format
        );
        res.setHeader('X-Facebook-Export-Audio', probeSummary?.hasAudio ? 'aac' : 'none');

        return res.status(200).send(mp4Buffer);
      } catch (err) {
        console.error('Erro ao exportar vídeo otimizado para Facebook:', err);
        return res.status(500).json({
          error:
            'Não foi possível processar o vídeo para o Facebook. Verifique se o arquivo é um vídeo válido (MP4, WebM ou MOV).',
        });
      } finally {
        await fs.unlink(inputPath).catch(() => {});
        await fs.unlink(outputPath).catch(() => {});
      }
    }
  );

  // Supabase Integration: Connection Status (never exposes secret keys)
  app.get('/api/supabase/status', requireAdmin, async (req, res) => {
    const cfg = getServerSupabaseConfig();
    const forceRefresh = req.query.refresh === 'true' || req.query.refresh === '1';
    if (!cfg.configured || !cfg.client) {
      return res.json({
        configured: false,
        error: cfg.error,
        availableTables: [],
        detectedTables: {
          profiles: cfg.defaultProfilesTable || null,
          listings: cfg.defaultListingsTable || null,
          images: cfg.defaultImagesTable || null,
        },
      });
    }

    try {
      const availableTables = await discoverSupabasePublicTables(cfg, { forceRefresh });
      const [profilesFound, listingsFound, imagesFound] = await Promise.all([
        resolveSupabaseTable(
          cfg.client,
          undefined,
          cfg.defaultProfilesTable,
          DEFAULT_PROFILE_TABLE_CANDIDATES,
          availableTables
        ),
        resolveSupabaseTable(
          cfg.client,
          undefined,
          cfg.defaultListingsTable,
          DEFAULT_LISTING_TABLE_CANDIDATES,
          availableTables
        ),
        resolveSupabaseTable(
          cfg.client,
          undefined,
          cfg.defaultImagesTable,
          DEFAULT_IMAGE_TABLE_CANDIDATES,
          availableTables
        ),
      ]);

      return res.json({
        configured: true,
        host: cfg.host,
        keyMode: cfg.keyMode,
        availableTables,
        detectedTables: {
          profiles: profilesFound?.table || null,
          profilesCount: profilesFound?.count ?? null,
          listings: listingsFound?.table || null,
          listingsCount: listingsFound?.count ?? null,
          images: imagesFound?.table || null,
          imagesCount: imagesFound?.count ?? null,
        },
      });
    } catch (err: any) {
      return res.status(502).json({
        configured: true,
        host: cfg.host,
        keyMode: cfg.keyMode,
        error: err?.message || 'Falha ao verificar tabelas no projeto Supabase.',
      });
    }
  });

  // Supabase Integration: 1-row diagnostic probe per table (classifies credentials vs RLS vs query structure)
  app.get('/api/supabase/diagnostic', requireAdmin, async (req, res) => {
    const testedAt = new Date().toISOString();
    const rawTablesParam = typeof req.query.tables === 'string' ? req.query.tables : 'anuncios,trucks';
    const requestedTables = Array.from(
      new Set(
        rawTablesParam
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean)
      )
    ).slice(0, 6);

    const tablesToCheck = requestedTables.length > 0 ? requestedTables : ['anuncios', 'trucks'];
    const invalidTable = tablesToCheck.find((t) => !isValidSqlIdentifier(t));
    if (invalidTable) {
      return res.status(400).json({
        ok: false,
        configured: false,
        testedAt,
        source: 'server-api',
        summaryCategory: 'estrutura',
        summaryHint: `Nome de tabela inválido: "${invalidTable}". Use apenas letras, números e underline.`,
        tables: [],
      });
    }

    const blockedPrivateTables = new Set<string>([
      ...DEFAULT_PROFILE_TABLE_CANDIDATES,
      'auth',
      'sessions',
      'tokens',
      'payments',
      'pagamentos',
      'leads',
      'messages',
      'mensagens',
      'audit_logs',
    ]);
    const forbiddenTable = tablesToCheck.find((t) => blockedPrivateTables.has(t.toLowerCase()));
    if (forbiddenTable) {
      return res.status(403).json({
        ok: false,
        configured: true,
        testedAt,
        source: 'server-api',
        summaryCategory: 'rls',
        summaryHint: `Tabela "${forbiddenTable}" contém dados privados e não pode ser exposta pelo diagnóstico público. Teste tabelas de catálogo como "anuncios" ou "trucks".`,
        tables: [],
      });
    }

    const cfg = getServerSupabaseConfig();
    if (!cfg.configured || !cfg.client) {
      return res.json({
        ok: false,
        configured: false,
        testedAt,
        source: 'server-api',
        summaryCategory: 'credenciais',
        summaryHint: `Erro de CREDENCIAIS: ${cfg.error || 'SUPABASE_URL ou chave do Supabase não configurada.'}`,
        tables: [],
      });
    }

    const results: SupabaseTableProbeResult[] = [];
    for (const table of tablesToCheck) {
      try {
        const { data, count, error, status } = await cfg.client
          .from(table)
          .select('*', { count: 'exact' })
          .limit(1);

        if (error) {
          const classified = classifySupabaseError({ ...error, status }, cfg.keyMode);
          results.push({
            table,
            ok: false,
            category: classified.category,
            rowCount: null,
            columns: [],
            sampleRow: null,
            errorCode: error.code || String(status || ''),
            errorMessage: error.message,
            hint: classified.hint,
          });
        } else {
          const firstRow =
            Array.isArray(data) && data.length > 0 ? (data[0] as Record<string, unknown>) : null;
          if (!firstRow) {
            results.push({
              table,
              ok: false,
              category: cfg.keyMode === 'anon' ? 'rls' : 'vazia',
              rowCount: typeof count === 'number' ? count : 0,
              columns: [],
              sampleRow: null,
              hint:
                cfg.keyMode === 'anon'
                  ? 'Consulta sem erro, mas 0 linhas retornadas. Com chave anon, revise a política RLS de SELECT.'
                  : 'Consulta executada com sucesso, mas a tabela possui 0 registros.',
            });
          } else {
            results.push({
              table,
              ok: true,
              category: 'ok',
              rowCount: typeof count === 'number' ? count : data.length,
              columns: Object.keys(firstRow),
              sampleRow: sanitizeDiagnosticRow(firstRow),
              hint: `Sucesso! 1 linha lida de "${table}" (total na tabela: ${count ?? data.length}).`,
            });
          }
        }
      } catch (err: any) {
        const classified = classifySupabaseError({ message: err?.message }, cfg.keyMode);
        results.push({
          table,
          ok: false,
          category: classified.category,
          rowCount: null,
          columns: [],
          sampleRow: null,
          errorMessage: err?.message || 'Erro inesperado ao consultar tabela.',
          hint: classified.hint,
        });
      }
    }

    const anyOk = results.some((r) => r.ok);
    const firstFailure = results.find((r) => !r.ok);
    return res.json({
      ok: anyOk,
      configured: true,
      host: cfg.host,
      keyMode: cfg.keyMode,
      testedAt,
      source: 'server-api',
      summaryCategory: anyOk ? 'ok' : firstFailure?.category || 'desconhecido',
      summaryHint: anyOk
        ? `Conexão OK! Tabela(s) retornando dados: ${results
            .filter((r) => r.ok)
            .map((r) => `${r.table} (${r.rowCount ?? 1} reg.)`)
            .join(', ')}.`
        : firstFailure?.hint || 'Nenhuma tabela retornou registros.',
      tables: results,
    });
  });

  // Supabase Integration: List available profiles for selection
  app.get('/api/supabase/profiles', requireAdmin, async (req, res) => {
    const cfg = getServerSupabaseConfig();
    if (!cfg.configured || !cfg.client) {
      return res.status(503).json({ error: cfg.error });
    }

    const profilesTableParam =
      typeof req.query.profilesTable === 'string' && req.query.profilesTable !== 'auto'
        ? req.query.profilesTable.trim()
        : undefined;
    if (profilesTableParam && !isValidSqlIdentifier(profilesTableParam)) {
      return res.status(400).json({ error: 'Nome de tabela de perfis inválido.' });
    }

    const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '';
    const rawLimit = Number(req.query.limit ?? 25);
    const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(50, Math.round(rawLimit))) : 25;

    try {
      const resolved = await resolveSupabaseTable(
        cfg.client,
        profilesTableParam,
        cfg.defaultProfilesTable,
        DEFAULT_PROFILE_TABLE_CANDIDATES
      );

      if (!resolved) {
        return res.status(404).json({
          error:
            'Nenhuma tabela de perfis encontrada (profiles, perfis, usuarios ou users). Informe o nome exato da tabela nas opções avançadas.',
        });
      }

      const { data, error } = await cfg.client.from(resolved.table).select('*').limit(limit);
      if (error) {
        return res.status(502).json({ error: `Erro ao listar perfis: ${error.message}` });
      }

      let mapped = (Array.isArray(data) ? data : []).map((row, idx) =>
        mapSupabaseRowToUserProfile(row as Record<string, unknown>, idx)
      );

      if (q) {
        const needle = q.toLowerCase();
        mapped = mapped.filter(
          (p) =>
            p.nome.toLowerCase().includes(needle) ||
            p.email.toLowerCase().includes(needle) ||
            p.id.toLowerCase().includes(needle)
        );
      }

      return res.json({
        profilesTable: resolved.table,
        profiles: mapped,
      });
    } catch (err: any) {
      return res.status(500).json({
        error: err?.message || 'Não foi possível consultar os perfis no Supabase.',
      });
    }
  });

  // Supabase Integration: Pull a specific profile + all its listings (and related images) for testing
  app.post('/api/supabase/pull-profile', requireAdmin, async (req, res) => {
    const cfg = getServerSupabaseConfig();
    if (!cfg.configured || !cfg.client) {
      return res.status(503).json({ error: cfg.error });
    }

    const validated = validatePullProfileRequest(req.body);
    if (!validated.ok) {
      return res.status(400).json({ error: validated.error });
    }

    const { profileId, email, profilesTable, listingsTable, imagesTable, limit } = validated.value;

    try {
      const resolvedProfiles = await resolveSupabaseTable(
        cfg.client,
        profilesTable,
        cfg.defaultProfilesTable,
        DEFAULT_PROFILE_TABLE_CANDIDATES
      );

      if (!resolvedProfiles) {
        return res.status(404).json({
          error:
            'Tabela de perfis não encontrada no Supabase. Informe o nome da tabela (ex.: profiles ou perfis).',
        });
      }

      // 1. Fetch target profile (by profileId, by email, or first available profile)
      let rawProfileRow: Record<string, unknown> | null = null;
      if (profileId) {
        for (const idCol of ['id', 'user_id', 'uid'] as const) {
          const { data, error } = await cfg.client
            .from(resolvedProfiles.table)
            .select('*')
            .eq(idCol, profileId)
            .limit(1);
          if (!error && Array.isArray(data) && data.length > 0) {
            rawProfileRow = data[0] as Record<string, unknown>;
            break;
          }
          if (error && !isMissingTableOrColumnError(error)) {
            throw new Error(error.message);
          }
        }
      } else if (email) {
        const { data, error } = await cfg.client
          .from(resolvedProfiles.table)
          .select('*')
          .ilike('email', email)
          .limit(1);
        if (error && !isMissingTableOrColumnError(error)) {
          throw new Error(error.message);
        }
        if (Array.isArray(data) && data.length > 0) {
          rawProfileRow = data[0] as Record<string, unknown>;
        }
      } else {
        const { data, error } = await cfg.client
          .from(resolvedProfiles.table)
          .select('*')
          .limit(1);
        if (error) throw new Error(error.message);
        if (Array.isArray(data) && data.length > 0) {
          rawProfileRow = data[0] as Record<string, unknown>;
        }
      }

      if (!rawProfileRow) {
        return res.status(404).json({
          error:
            'Perfil não encontrado no Supabase com esse filtro. Verifique o e-mail/ID ou liste os perfis disponíveis.',
        });
      }

      const mappedProfile = mapSupabaseRowToUserProfile(rawProfileRow, 0);

      // 2. Fetch listings owned by this profile
      const resolvedListings = await resolveSupabaseTable(
        cfg.client,
        listingsTable,
        cfg.defaultListingsTable,
        DEFAULT_LISTING_TABLE_CANDIDATES
      );

      let rawListingRows: Record<string, unknown>[] = [];
      let matchedFkColumn: string | null = null;

      if (resolvedListings) {
        for (const fkCol of LISTING_OWNER_FK_COLUMNS) {
          const { data, error } = await cfg.client
            .from(resolvedListings.table)
            .select('*')
            .eq(fkCol, mappedProfile.id)
            .limit(limit);

          if (!error) {
            matchedFkColumn = fkCol;
            rawListingRows = Array.isArray(data) ? (data as Record<string, unknown>[]) : [];
            break;
          }
          if (!isMissingTableOrColumnError(error)) {
            throw new Error(error.message);
          }
        }
      }

      // 3. Optionally fetch separate images table rows for these listings
      const resolvedImages = await resolveSupabaseTable(
        cfg.client,
        imagesTable,
        cfg.defaultImagesTable,
        DEFAULT_IMAGE_TABLE_CANDIDATES
      );

      const imagesByListingId =
        resolvedImages && rawListingRows.length > 0
          ? await fetchRelatedImagesForListings(
              cfg.client,
              resolvedImages.table,
              rawListingRows.map((r) => String(r.id ?? r.anuncio_id ?? r.truck_id ?? '').trim()),
              cfg.host || 'default'
            )
          : new Map<string, Record<string, unknown>[]>();

      const storageBucket = await resolveSupabaseStorageBucket(
        cfg,
        resolvedImages?.table,
        imagesByListingId
      );

      const mappedTrucks = rawListingRows.map((row, idx) => {
        const rawId = String(row.id ?? row.anuncio_id ?? row.truck_id ?? '').trim();
        const extraImgs = rawId ? imagesByListingId.get(rawId) : undefined;
        return mapSupabaseRowToTruckItem(row, mappedProfile, idx, extraImgs, {
          supabaseBaseUrl: cfg.url,
          storageBucket,
        });
      });

      return res.json({
        profile: mappedProfile,
        trucks: mappedTrucks,
        meta: {
          host: cfg.host,
          profilesTable: resolvedProfiles.table,
          listingsTable: resolvedListings?.table || null,
          imagesTable: resolvedImages?.table || null,
          matchedFkColumn,
          totalListings: mappedTrucks.length,
        },
      });
    } catch (err: any) {
      console.error('Erro ao puxar perfil e anúncios do Supabase:', err);
      return res.status(500).json({
        error: err?.message || 'Erro interno ao consultar o Supabase.',
      });
    }
  });

  // Supabase Integration: Serve production-ready SQL schema + RLS script for 1-click setup
  app.get('/api/supabase/schema-sql', requireAdmin, async (req, res) => {
    try {
      const requested = String(req.query.file || '').trim().toLowerCase();
      if (requested === 'control_plane') {
        const sql = await fs.readFile(
          path.join(__dirname, 'supabase', 'control_plane_extensions.sql'),
          'utf8'
        );
        return res.json({ sql, file: 'control_plane_extensions.sql' });
      }
      if (requested === 'all') {
        const files = [
          'schema_profiles_rls.sql',
          'schema_site_appearance_storage.sql',
          'schema_laudos_inspecao.sql',
          'control_plane_extensions.sql',
        ];
        const parts = await Promise.all(
          files.map(async (f) => {
            const content = await fs.readFile(path.join(__dirname, 'supabase', f), 'utf8');
            return `-- >>> FILE: supabase/${f}\n${content}`;
          })
        );
        return res.json({ sql: parts.join('\n\n'), files });
      }
      const schemaPath = path.join(__dirname, 'supabase', 'schema_profiles_rls.sql');
      const sql = await fs.readFile(schemaPath, 'utf8');
      return res.json({ sql, file: 'schema_profiles_rls.sql' });
    } catch {
      return res.status(404).json({ error: 'Script SQL de configuração do Supabase não encontrado.' });
    }
  });

  // Auth: Register new user account with social links & company info (never allows admin self-registration)
  app.post('/api/auth/register', async (req, res) => {
    await userProfileStore.ensureLoaded();
    const validated = validateRegistrationPayload(req.body || {});
    if (!validated.ok) {
      const status = validated.error.toLowerCase().includes('administrador') ? 403 : 400;
      return res.status(status).json({ error: validated.error });
    }

    const data = validated.value;
    if (serverAccountsByEmail.has(data.email) || userProfileStore.findByEmailSync(data.email)) {
      return res.status(409).json({
        error: 'Já existe uma conta cadastrada com este e-mail. Faça login para continuar.',
      });
    }

    const sessionSlot = activeServerSessions.reserveSlot();
    if (!sessionSlot) {
      return res.status(503).json({
        error: 'Capacidade de sessões temporariamente esgotada. Tente novamente em instantes.',
      });
    }

    try {
      const nowIso = new Date().toISOString();
      const newId: string = crypto.randomUUID();

      // If Supabase service_role is configured, also register user in Supabase Auth safely
      let finalId: string = newId;
      const cfg = getServerSupabaseConfig();
      if (cfg.configured && cfg.client && cfg.keyMode === 'service_role') {
        try {
          const { data: authCreated } = await cfg.client.auth.admin.createUser({
            email: data.email,
            password: data.senha,
            email_confirm: true,
            user_metadata: {
              nome: data.nome,
              role: data.role,
              empresa_nome: data.empresa_nome || null,
            },
          });
          if (authCreated?.user?.id) {
            finalId = authCreated.user.id;
          }
        } catch {
          // Fallback to UUID if Supabase Auth already has email or is disabled
        }
      }

      const profile: UserProfile = {
        id: finalId,
        email: data.email,
        nome: data.nome,
        telefone: data.telefone,
        whatsapp: data.whatsapp,
        facebook_url: data.facebook_url,
        instagram_url: data.instagram_url,
        empresa_nome: data.empresa_nome,
        empresa_url: data.empresa_url,
        cidade: data.cidade,
        estado: data.estado,
        role: data.role,
        ativo: true,
        created_at: nowIso,
        updated_at: nowIso,
        ultimo_acesso: 'Agora',
      };

      const passwordHash = hashPasswordScrypt(data.senha);
      const syncResult = await persistProfileToSupabase(profile);
      profile.supabase_synced = syncResult.synced;
      await userProfileStore.upsertProfile(profile, { passwordHash });

      const record: StoredServerAccount = {
        profile,
        passwordHash,
      };
      serverAccountsByEmail.set(profile.email, record);
      serverAccountsById.set(profile.id, record);

      let provisionedPartner = null;
      if (profile.role === 'revenda') {
        const prov = await adminPersistenceStore.ensurePartnerForRevendaProfile(profile);
        provisionedPartner = prov.partner;
        await adminPersistenceStore.appendAuditLog({
          actor_id: profile.id,
          actor_email: profile.email,
          actor_role: profile.role,
          acao: 'PROVISIONAMENTO_REVENDA',
          recurso: `partner:${prov.partner.id}`,
          detalhes: `Nova conta revenda (${profile.email}) provisionou a loja "${prov.partner.nome}" (${prov.partner.id}) sem pré-verificação.`,
        });
      }

      const effectiveProfile = adminPersistenceStore.applyUserOverrideSync(profile);
      const token = issueSessionToken(effectiveProfile, sessionSlot);
      if (!token) {
        return res.status(503).json({
          error: 'Capacidade de sessões temporariamente esgotada. Tente fazer login novamente em instantes.',
        });
      }
      setSessionCookie(res, req, token);
      return res.status(201).json({
        user: effectiveProfile,
        partner: provisionedPartner,
        token,
        supabaseSynced: syncResult.synced,
        supabaseMessage: syncResult.message,
      });
    } finally {
      sessionSlot.release();
    }
  });

  // Auth: Login with server-side scrypt verification (or Supabase Auth if configured)
  app.post('/api/auth/login', async (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const senha = typeof req.body?.senha === 'string' ? req.body.senha : '';
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const identityLimitKey = createLoginAttemptKey(clientIp, email || '<missing-email>');
    const now = Date.now();

    const decision = loginIdentityAttemptLimiter.check(identityLimitKey, now);
    if (!decision.allowed) {
      res.setHeader('Retry-After', String(decision.retryAfterSeconds));
      return res.status(429).json({
        error: 'Muitas tentativas de login. Aguarde alguns minutos e tente novamente.',
      });
    }

    // Reserve the attempt before password verification/Supabase awaits so parallel requests cannot bypass the limit.
    loginIdentityAttemptLimiter.record(identityLimitKey, now);

    if (!email || !senha) {
      return res.status(400).json({ error: 'Informe e-mail e senha para entrar.' });
    }

    await adminPersistenceStore.ensureLoaded();
    await userProfileStore.ensureLoaded();

    // 1. Verify against in-memory or durable server accounts
    let localAcc = serverAccountsByEmail.get(email);
    if (!localAcc) {
      const storedRecord = userProfileStore.findByEmailSync(email);
      if (storedRecord?.passwordHash) {
        const storedProfile = userProfileStore.toUserProfile(storedRecord);
        localAcc = { profile: storedProfile, passwordHash: storedRecord.passwordHash };
        serverAccountsByEmail.set(email, localAcc);
        serverAccountsById.set(storedProfile.id, localAcc);
      } else if (storedRecord?.google_email && !storedRecord.passwordHash) {
        return res.status(401).json({
          error: 'Esta conta utiliza acesso vinculado ao Google. Clique em "Continuar com Google" para entrar.',
        });
      }
    }

    if (localAcc) {
      if (!verifyPasswordScrypt(senha, localAcc.passwordHash)) {
        return res.status(401).json({ error: 'E-mail ou senha incorretos.' });
      }
      const effectiveLocal = adminPersistenceStore.applyUserOverrideSync(
        userProfileStore.mergeStoredProfile(localAcc.profile)
      );
      if (!effectiveLocal.ativo) {
        return res.status(403).json({ error: 'Esta conta está temporariamente desativada.' });
      }
      const updated: UserProfile = {
        ...effectiveLocal,
        ultimo_acesso: 'Agora',
      };
      localAcc.profile = updated;
      loginIdentityAttemptLimiter.clear(identityLimitKey);
      const token = issueSessionToken(updated);
      if (!token) {
        return res.status(503).json({ error: 'Capacidade de sessões temporariamente esgotada. Tente novamente em instantes.' });
      }
      setSessionCookie(res, req, token);
      return res.json({
        user: updated,
        token,
      });
    }

    // 2. If Supabase is configured, try authenticating via Supabase Auth
    const cfg = getServerSupabaseConfig();
    if (cfg.configured && cfg.client) {
      try {
        const { data: sbAuth, error: sbErr } = await cfg.client.auth.signInWithPassword({
          email,
          password: senha,
        });
        if (!sbErr && sbAuth?.user) {
          const resolved = await resolveSupabaseTable(
            cfg.client,
            undefined,
            cfg.defaultProfilesTable,
            DEFAULT_PROFILE_TABLE_CANDIDATES
          );
          let mapped: UserProfile | null = null;
          if (resolved) {
            const { data: rows } = await cfg.client
              .from(resolved.table)
              .select('*')
              .eq('id', sbAuth.user.id)
              .limit(1);
            if (Array.isArray(rows) && rows.length > 0) {
              mapped = mapSupabaseRowToUserProfile(rows[0] as Record<string, unknown>, 0);
            }
          }
          if (!mapped) {
            const nowIso = new Date().toISOString();
            mapped = {
              id: sbAuth.user.id,
              email,
              nome: String(sbAuth.user.user_metadata?.nome || email.split('@')[0]),
              telefone: String(sbAuth.user.user_metadata?.telefone || ''),
              role: 'vendedor',
              ativo: true,
              supabase_synced: true,
              created_at: nowIso,
              updated_at: nowIso,
              ultimo_acesso: 'Agora',
            };
          }
          mapped = adminPersistenceStore.applyUserOverrideSync(
            userProfileStore.mergeStoredProfile(mapped)
          );
          if (!mapped.ativo) {
            return res.status(403).json({ error: 'Esta conta está temporariamente desativada.' });
          }
          loginIdentityAttemptLimiter.clear(identityLimitKey);
          const token = issueSessionToken(mapped);
          if (!token) {
            return res.status(503).json({ error: 'Capacidade de sessões temporariamente esgotada. Tente novamente em instantes.' });
          }
          setSessionCookie(res, req, token);
          return res.json({
            user: mapped,
            token,
          });
        }
      } catch {
        // Fall through to generic 401
      }
    }

    return res.status(401).json({
      error: 'Credenciais inválidas. Verifique seu e-mail e senha ou crie uma conta.',
    });
  });

  // Auth: Restore authenticated session across browser refreshes via HttpOnly cookie
  app.get('/api/auth/me', async (req, res) => {
    await adminPersistenceStore.ensureLoaded();
    await userProfileStore.ensureLoaded();
    const rawToken = extractRequestToken(req);
    const auth = verifyRawSessionToken(rawToken);
    if (!auth || !rawToken) {
      if (parseCookieValue(req.headers.cookie, SESSION_COOKIE_NAME)) {
        clearSessionCookie(res, req);
      }
      return res.json({ authenticated: false, user: null });
    }
    const storedRecord = userProfileStore.getByIdSync(auth.uid);
    const baseProfile =
      serverAccountsById.get(auth.uid)?.profile ||
      sessionProfilesById.get(auth.uid) ||
      (storedRecord ? userProfileStore.toUserProfile(storedRecord) : null);
    const mergedProfile = baseProfile ? userProfileStore.mergeStoredProfile(baseProfile) : null;
    const profile = mergedProfile ? adminPersistenceStore.applyUserOverrideSync(mergedProfile) : null;
    if (!profile || !profile.ativo || profile.role !== auth.role) {
      activeServerSessions.revoke(auth.sid);
      clearSessionCookie(res, req);
      return res.json({ authenticated: false, user: null });
    }
    rememberSessionProfile(profile);
    return res.json({
      authenticated: true,
      user: profile,
      token: rawToken,
    });
  });

  // Auth: Revoke this server-side session; subsequent use of its bearer token or cookie is rejected.
  app.post('/api/auth/logout', (req, res) => {
    const auth = verifySessionFromRequest(req);
    if (auth) activeServerSessions.revoke(auth.sid);
    clearSessionCookie(res, req);
    return res.status(204).end();
  });

  // Auth (DEV ONLY): Issue a real signed server session for local quick-profile testing.
  // Strictly disabled in production so demo buttons can NEVER grant privileges in production.
  app.post('/api/auth/dev-session', async (req, res) => {
    if (process.env.NODE_ENV === 'production') {
      return res.status(404).json({ error: 'Endpoint indisponível em produção.' });
    }
    await adminPersistenceStore.ensureLoaded();
    await userProfileStore.ensureLoaded();
    const requestedRole = typeof req.body?.role === 'string' ? req.body.role.trim().toLowerCase() : '';
    const allowedDevRoles: Record<
      UserRole,
      { id: string; email: string; nome: string; telefone: string; role: UserRole }
    > = {
      comprador: {
        id: 'user-comprador-1',
        email: 'marcos.comprador@fretebr.com.br',
        nome: 'Marcos Oliveira',
        telefone: '11988887777',
        role: 'comprador',
      },
      vendedor: {
        id: 'user-vendedor-1',
        email: 'joao.transportes@gmail.com',
        nome: 'João da Silva Transportes',
        telefone: '11999998888',
        role: 'vendedor',
      },
      revenda: {
        id: 'user-revenda-1',
        email: 'contato@transparana.com.br',
        nome: 'TransParaná Caminhões',
        telefone: '41997776666',
        role: 'revenda',
      },
      admin: {
        id: 'user-admin-1',
        email: 'admin@caminhoesavenda.com',
        nome: 'Administrador Caminhões à Venda',
        telefone: '1140028922',
        role: 'admin',
      },
    };

    const devTemplate = allowedDevRoles[requestedRole as UserRole];
    if (!devTemplate) {
      return res.status(400).json({ error: 'Perfil de desenvolvimento inválido.' });
    }

    const nowIso = new Date().toISOString();
    const devUser: UserProfile = adminPersistenceStore.applyUserOverrideSync(
      userProfileStore.mergeStoredProfile({
        ...devTemplate,
        ativo: true,
        created_at: nowIso,
        updated_at: nowIso,
        ultimo_acesso: 'Agora',
      })
    );

    if (!devUser.ativo) {
      return res.status(403).json({ error: 'Esta conta está temporariamente desativada.' });
    }

    const token = issueSessionToken(devUser);
    if (!token) {
      return res.status(503).json({ error: 'Capacidade de sessões temporariamente esgotada.' });
    }
    setSessionCookie(res, req, token);
    return res.json({ user: devUser, token, devSession: true });
  });

  function resolveAppOriginForAuth(req: express.Request): string {
    const configured = (process.env.APP_URL || '').trim();
    if (configured) {
      try {
        return new URL(configured).origin;
      } catch {
        // fallback below if APP_URL is malformed
      }
    }
    const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'http')
      .split(',')[0]
      .trim();
    const host = String(req.headers['x-forwarded-host'] || req.get('host') || `localhost:${PORT}`);
    return `${proto}://${host}`;
  }

  function verifySameOriginMutation(req: express.Request): boolean {
    const authHeader = req.headers.authorization;
    if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
      return true;
    }
    const expectedOrigin = resolveAppOriginForAuth(req);
    const reqOrigin = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
    if (reqOrigin) {
      return reqOrigin === expectedOrigin;
    }
    const referer = typeof req.headers.referer === 'string' ? req.headers.referer.trim() : '';
    if (referer) {
      try {
        return new URL(referer).origin === expectedOrigin;
      } catch {
        return false;
      }
    }
    return false;
  }

  function resolveEffectiveProfileForAuth(auth: SessionPayload): UserProfile {
    const nowIso = new Date().toISOString();
    const stored = userProfileStore.getByIdSync(auth.uid);
    const existingAccount = serverAccountsById.get(auth.uid)?.profile;
    const cached = sessionProfilesById.get(auth.uid);
    const base: UserProfile = existingAccount ||
      cached ||
      (stored ? userProfileStore.toUserProfile(stored) : {
        id: auth.uid,
        email: auth.email,
        nome: auth.email.split('@')[0] || 'Usuário',
        telefone: '',
        role: auth.role,
        ativo: true,
        created_at: nowIso,
        updated_at: nowIso,
      });
    return adminPersistenceStore.applyUserOverrideSync(userProfileStore.mergeStoredProfile(base));
  }

  // Profile: Authenticated user updates own profile & social links (owner-only, blocks role escalation)
  app.put('/api/profile/me', async (req, res) => {
    const auth = verifySessionFromRequest(req);
    if (!auth) {
      return res.status(401).json({ error: 'Sessão expirada ou não autenticada. Faça login novamente.' });
    }
    if (!verifySameOriginMutation(req)) {
      return res.status(403).json({ error: 'Origem da requisição inválida.' });
    }

    await userProfileStore.ensureLoaded();
    await adminPersistenceStore.ensureLoaded();

    const validated = validateProfileUpdatePayload(req.body || {}, auth.role);
    if (!validated.ok) {
      const status = validated.error.toLowerCase().includes('administrador') ? 403 : 400;
      return res.status(status).json({ error: validated.error });
    }

    const nowIso = new Date().toISOString();
    const existing = serverAccountsById.get(auth.uid);
    const baseProfile = resolveEffectiveProfileForAuth(auth);

    const { unlink_google: unlinkGoogleRequested, ...safeFields } = validated.value;
    const nextProfile: UserProfile = {
      ...baseProfile,
      ...safeFields,
      id: auth.uid,
      email: auth.email,
      // Always preserve server-verified Google binding unless explicitly unlinked
      google_email: unlinkGoogleRequested ? undefined : baseProfile.google_email,
      google_sub: unlinkGoogleRequested ? undefined : baseProfile.google_sub,
      google_avatar_url: unlinkGoogleRequested ? undefined : baseProfile.google_avatar_url,
      google_linked_at: unlinkGoogleRequested ? undefined : baseProfile.google_linked_at,
      updated_at: nowIso,
    };

    if (
      baseProfile.role === 'comprador' &&
      (nextProfile.role === 'vendedor' || nextProfile.role === 'revenda')
    ) {
      const activationCheck = validateSellerActivationRequirements(nextProfile);
      if (!activationCheck.ok) {
        return res.status(400).json({ error: activationCheck.error });
      }
    }

    const syncResult = await persistProfileToSupabase(nextProfile);
    nextProfile.supabase_synced = syncResult.synced;
    await userProfileStore.upsertProfile(nextProfile, { clearGoogle: Boolean(unlinkGoogleRequested) });

    if (existing) {
      existing.profile = nextProfile;
    }

    const token = issueSessionToken(nextProfile);
    if (token) {
      setSessionCookie(res, req, token);
    }
    return res.json({
      user: nextProfile,
      ...(token ? { token } : {}),
      supabaseSynced: syncResult.synced,
      supabaseMessage: syncResult.message,
    });
  });

  // Profile Avatar Upload: Saves to Supabase Storage (bucket 'avatars' when configured) or local file storage
  app.post('/api/profile/avatar', async (req, res) => {
    const auth = verifySessionFromRequest(req);
    if (!auth) {
      return res.status(401).json({ error: 'Sessão expirada ou não autenticada. Faça login novamente.' });
    }
    if (!verifySameOriginMutation(req)) {
      return res.status(403).json({ error: 'Origem da requisição inválida.' });
    }

    await userProfileStore.ensureLoaded();
    await adminPersistenceStore.ensureLoaded();

    const baseProfile = resolveEffectiveProfileForAuth(auth);
    const nowIso = new Date().toISOString();
    const removeRequested = req.body?.remove === true;
    const useGoogleAvatar = req.body?.useGoogleAvatar === true;

    let nextAvatarUrl: string | undefined;
    let storageOrigin: 'supabase' | 'server-local' | 'google' | 'removed' = 'server-local';

    if (removeRequested) {
      nextAvatarUrl = undefined;
      storageOrigin = 'removed';
    } else if (useGoogleAvatar) {
      if (!baseProfile.google_avatar_url) {
        return res.status(400).json({ error: 'Nenhuma foto da conta Google está disponível neste perfil.' });
      }
      nextAvatarUrl = baseProfile.google_avatar_url;
      storageOrigin = 'google';
    } else {
      const validated = validateAvatarDataUrl(req.body?.imageDataUrl);
      if (!validated.ok) {
        return res.status(400).json({ error: validated.error });
      }

      const cfg = getServerSupabaseConfig();
      const avatarBucket =
        (process.env.SUPABASE_STORAGE_BUCKET || '').trim() || 'avatars';
      if (cfg.configured && cfg.client) {
        const storagePath = `${auth.uid}/avatar-${Date.now()}.${validated.ext}`;
        try {
          const { error: uploadError } = await cfg.client.storage
            .from(avatarBucket)
            .upload(storagePath, validated.buffer, {
              contentType: validated.mimeType,
              upsert: true,
              cacheControl: '31536000',
            });
          if (!uploadError) {
            const { data: pubData } = cfg.client.storage
              .from(avatarBucket)
              .getPublicUrl(storagePath);
            if (pubData?.publicUrl) {
              nextAvatarUrl = pubData.publicUrl;
              storageOrigin = 'supabase';
            }
          }
        } catch {
          // Fallback cleanly to local server file persistence
        }
      }

      if (!nextAvatarUrl) {
        const localSaved = await userProfileStore.saveLocalAvatarFile(
          auth.uid,
          req.body?.imageDataUrl
        );
        if (!localSaved.ok) {
          return res.status(400).json({ error: localSaved.error });
        }
        nextAvatarUrl = localSaved.avatarUrl;
        storageOrigin = 'server-local';
      }
    }

    const nextProfile: UserProfile = {
      ...baseProfile,
      avatar_url: nextAvatarUrl,
      updated_at: nowIso,
    };

    const syncResult = await persistProfileToSupabase(nextProfile);
    nextProfile.supabase_synced = syncResult.synced;
    await userProfileStore.upsertProfile(nextProfile);

    const existing = serverAccountsById.get(auth.uid);
    if (existing) {
      existing.profile = nextProfile;
    }

    const token = issueSessionToken(nextProfile);
    if (token) {
      setSessionCookie(res, req, token);
    }

    return res.json({
      ok: true,
      avatarUrl: nextAvatarUrl || null,
      storage: storageOrigin,
      user: nextProfile,
      ...(token ? { token } : {}),
      supabaseSynced: syncResult.synced,
      supabaseMessage: syncResult.message,
    });
  });

  // Serve locally persisted avatar images with strict path confinement & safe headers
  app.get('/api/media/avatars/:filename', async (req, res) => {
    const filePath = userProfileStore.resolveAvatarFilePath(req.params.filename);
    if (!filePath) {
      return res.status(404).end();
    }
    try {
      const buf = await fs.readFile(filePath);
      const ext = path.extname(filePath).toLowerCase();
      const contentType =
        ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      return res.send(buf);
    } catch {
      return res.status(404).end();
    }
  });

  // Google Account OAuth 2.0 (Link existing profile OR Login/Register with Google)
  app.get('/api/profile/google/status', async (req, res) => {
    await userProfileStore.ensureLoaded();
    const auth = verifySessionFromRequest(req);
    const appOrigin = resolveAppOriginForAuth(req);
    const callbackUrl = getGoogleProfileCallbackUrl(appOrigin);
    const clientId = (process.env.GOOGLE_OAUTH_CLIENT_ID || '').trim();
    const clientSecret = (process.env.GOOGLE_OAUTH_CLIENT_SECRET || '').trim();
    const profile = auth ? resolveEffectiveProfileForAuth(auth) : null;

    return res.json({
      configured: Boolean(clientId && clientSecret),
      callbackUrl,
      linkedEmail: profile?.google_email || null,
      linkedAt: profile?.google_linked_at || null,
      hasGoogleAvatar: Boolean(profile?.google_avatar_url),
      googleAvatarUrl: profile?.google_avatar_url || null,
    });
  });

  app.get('/api/profile/google/oauth/url', (req, res) => {
    const mode: GoogleProfileOAuthMode = req.query.mode === 'login' ? 'login' : 'link';
    const auth = verifySessionFromRequest(req);
    if (mode === 'link' && !auth) {
      return res.status(401).json({
        error: 'Faça login antes de vincular sua conta Google ao perfil.',
      });
    }

    const appOrigin = resolveAppOriginForAuth(req);
    const callbackUrl = getGoogleProfileCallbackUrl(appOrigin);
    const clientId = (process.env.GOOGLE_OAUTH_CLIENT_ID || '').trim();
    const clientSecret = (process.env.GOOGLE_OAUTH_CLIENT_SECRET || '').trim();

    if (!clientId || !clientSecret) {
      return res.status(503).json({
        error:
          'Google OAuth não configurado no servidor. Adicione GOOGLE_OAUTH_CLIENT_ID e GOOGLE_OAUTH_CLIENT_SECRET em Settings > Secrets.',
        needsSetup: true,
        callbackUrl,
        requiredSecrets: ['GOOGLE_OAUTH_CLIENT_ID', 'GOOGLE_OAUTH_CLIENT_SECRET'],
      });
    }

    const { state, nonce, maxAgeSec } = createGoogleOAuthState({
      mode,
      userId: auth?.uid,
      appOrigin,
    });

    const cookieAttrs = [
      `${GOOGLE_OAUTH_NONCE_COOKIE}=${encodeURIComponent(nonce)}`,
      'Path=/auth/profile-google/callback',
      'HttpOnly',
      'SameSite=None',
      `Max-Age=${maxAgeSec}`,
    ];
    if (isSecureCookieRequest(req)) {
      cookieAttrs.push('Secure');
    }
    res.setHeader('Set-Cookie', cookieAttrs.join('; '));

    return res.json({
      url: buildGoogleProfileAuthUrl({
        clientId,
        callbackUrl,
        state,
        loginHint: auth?.email,
      }),
      callbackUrl,
    });
  });

  app.get(['/auth/profile-google/callback', '/auth/profile-google/callback/'], async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const clearNonceAttrs = [
      `${GOOGLE_OAUTH_NONCE_COOKIE}=`,
      'Path=/auth/profile-google/callback',
      'HttpOnly',
      'SameSite=None',
      'Max-Age=0',
    ];
    if (isSecureCookieRequest(req)) {
      clearNonceAttrs.push('Secure');
    }

    const sendHtmlResult = (
      status: number,
      ok: boolean,
      mode: GoogleProfileOAuthMode,
      message: string,
      extraCookies: string[] = []
    ) => {
      res.setHeader('Set-Cookie', [clearNonceAttrs.join('; '), ...extraCookies]);
      return res.status(status).type('html').send(
        renderGoogleOAuthCallbackHtml({ ok, mode, message })
      );
    };

    const rawError = typeof req.query.error === 'string' ? req.query.error.trim() : '';
    const code = typeof req.query.code === 'string' ? req.query.code.trim() : '';
    const state = typeof req.query.state === 'string' ? req.query.state.trim() : '';
    const nonce = parseCookieValue(req.headers.cookie, GOOGLE_OAUTH_NONCE_COOKIE);

    if (rawError) {
      consumeGoogleOAuthState(state, nonce);
      const msg =
        rawError === 'access_denied'
          ? 'Autorização cancelada na tela do Google.'
          : `O Google recusou a autorização (${rawError}).`;
      return sendHtmlResult(200, false, 'link', msg);
    }

    if (!code || !state) {
      return sendHtmlResult(400, false, 'link', 'Parâmetros de autorização inválidos ou ausentes.');
    }

    const entry = consumeGoogleOAuthState(state, nonce);
    if (!entry) {
      return sendHtmlResult(
        400,
        false,
        'link',
        'Sessão de autenticação expirada ou inválida. Tente conectar novamente pelo painel.'
      );
    }

    const clientId = (process.env.GOOGLE_OAUTH_CLIENT_ID || '').trim();
    const clientSecret = (process.env.GOOGLE_OAUTH_CLIENT_SECRET || '').trim();
    if (!clientId || !clientSecret) {
      return sendHtmlResult(
        200,
        false,
        entry.mode,
        'Credenciais GOOGLE_OAUTH_CLIENT_ID / GOOGLE_OAUTH_CLIENT_SECRET não configuradas no servidor.'
      );
    }

    const callbackUrl = getGoogleProfileCallbackUrl(entry.appOrigin);
    const exchanged = await exchangeGoogleProfileCode({
      code,
      clientId,
      clientSecret,
      callbackUrl,
    });
    if (!exchanged.ok) {
      return sendHtmlResult(200, false, entry.mode, exchanged.error);
    }

    await userProfileStore.ensureLoaded();
    await adminPersistenceStore.ensureLoaded();

    const { userInfo } = exchanged;
    const nowIso = new Date().toISOString();

    if (entry.mode === 'link') {
      if (!entry.userId) {
        return sendHtmlResult(401, false, 'link', 'Sessão do usuário não identificada para vínculo.');
      }

      const conflictBySub = userProfileStore.findByGoogleSubSync(userInfo.sub);
      if (conflictBySub && conflictBySub.id !== entry.userId) {
        return sendHtmlResult(
          200,
          false,
          'link',
          'Esta conta Google já está vinculada a outro cadastro no portal.'
        );
      }

      const existingAcc = serverAccountsById.get(entry.userId)?.profile;
      const cachedProfile = sessionProfilesById.get(entry.userId);
      const storedRecord = userProfileStore.getByIdSync(entry.userId);
      const baseProfile: UserProfile | null =
        existingAcc ||
        cachedProfile ||
        (storedRecord ? userProfileStore.toUserProfile(storedRecord) : null);

      if (!baseProfile) {
        return sendHtmlResult(401, false, 'link', 'Perfil não encontrado. Faça login novamente.');
      }

      const effectiveBase = adminPersistenceStore.applyUserOverrideSync(
        userProfileStore.mergeStoredProfile(baseProfile)
      );

      const updatedProfile: UserProfile = {
        ...effectiveBase,
        google_email: userInfo.email,
        google_sub: userInfo.sub,
        google_avatar_url: userInfo.picture || effectiveBase.google_avatar_url,
        google_linked_at: nowIso,
        avatar_url: effectiveBase.avatar_url || userInfo.picture,
        updated_at: nowIso,
      };

      const syncResult = await persistProfileToSupabase(updatedProfile);
      updatedProfile.supabase_synced = syncResult.synced;
      await userProfileStore.upsertProfile(updatedProfile);

      const inMemAcc = serverAccountsById.get(entry.userId);
      if (inMemAcc) {
        inMemAcc.profile = updatedProfile;
      }
      rememberSessionProfile(updatedProfile);

      const freshToken = issueSessionToken(updatedProfile);
      const extraCookies: string[] = [];
      if (freshToken) {
        const attrs = [
          `${SESSION_COOKIE_NAME}=${encodeURIComponent(freshToken)}`,
          'Path=/',
          'HttpOnly',
          'SameSite=Lax',
          `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`,
        ];
        if (isSecureCookieRequest(req)) attrs.push('Secure');
        extraCookies.push(attrs.join('; '));
      }

      return sendHtmlResult(
        200,
        true,
        'link',
        `Conta Google (${userInfo.email}) vinculada com sucesso ao seu perfil!`,
        extraCookies
      );
    }

    // mode === 'login': find existing account by google_sub, google_email, or primary email; else create one
    let matchedRecord =
      userProfileStore.findByGoogleSubSync(userInfo.sub) ||
      userProfileStore.findByGoogleEmailSync(userInfo.email) ||
      userProfileStore.findByEmailSync(userInfo.email);

    let targetProfile: UserProfile | null = matchedRecord
      ? userProfileStore.toUserProfile(matchedRecord)
      : serverAccountsByEmail.get(userInfo.email)?.profile || null;

    if (!targetProfile) {
      const newId = crypto.randomUUID();
      targetProfile = {
        id: newId,
        email: userInfo.email,
        nome: userInfo.name || userInfo.email.split('@')[0] || 'Usuário Google',
        telefone: '',
        avatar_url: userInfo.picture,
        google_email: userInfo.email,
        google_sub: userInfo.sub,
        google_avatar_url: userInfo.picture,
        google_linked_at: nowIso,
        role: 'vendedor',
        ativo: true,
        created_at: nowIso,
        updated_at: nowIso,
        ultimo_acesso: 'Agora',
      };
    } else {
      targetProfile = {
        ...targetProfile,
        google_email: userInfo.email,
        google_sub: userInfo.sub,
        google_avatar_url: userInfo.picture || targetProfile.google_avatar_url,
        google_linked_at: targetProfile.google_linked_at || nowIso,
        avatar_url: targetProfile.avatar_url || userInfo.picture,
        ultimo_acesso: 'Agora',
        updated_at: nowIso,
      };
    }

    targetProfile = adminPersistenceStore.applyUserOverrideSync(targetProfile);
    if (!targetProfile.ativo) {
      return sendHtmlResult(200, false, 'login', 'Esta conta está temporariamente desativada.');
    }

    const syncResult = await persistProfileToSupabase(targetProfile);
    targetProfile.supabase_synced = syncResult.synced;
    await userProfileStore.upsertProfile(targetProfile);
    rememberSessionProfile(targetProfile);

    const loginToken = issueSessionToken(targetProfile);
    const extraCookies: string[] = [];
    if (loginToken) {
      const attrs = [
        `${SESSION_COOKIE_NAME}=${encodeURIComponent(loginToken)}`,
        'Path=/',
        'HttpOnly',
        'SameSite=Lax',
        `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`,
      ];
      if (isSecureCookieRequest(req)) attrs.push('Secure');
      extraCookies.push(attrs.join('; '));
    }

    return sendHtmlResult(
      200,
      true,
      'login',
      `Bem-vindo, ${targetProfile.nome}! Acesso autenticado com Google.`,
      extraCookies
    );
  });

  app.post('/api/profile/google/unlink', async (req, res) => {
    const auth = verifySessionFromRequest(req);
    if (!auth) {
      return res.status(401).json({ error: 'Sessão expirada ou não autenticada. Faça login novamente.' });
    }
    if (!verifySameOriginMutation(req)) {
      return res.status(403).json({ error: 'Origem da requisição inválida.' });
    }

    await userProfileStore.ensureLoaded();
    await adminPersistenceStore.ensureLoaded();

    const baseProfile = resolveEffectiveProfileForAuth(auth);
    const nextProfile: UserProfile = {
      ...baseProfile,
      google_email: undefined,
      google_sub: undefined,
      google_avatar_url: undefined,
      google_linked_at: undefined,
      updated_at: new Date().toISOString(),
    };

    const syncResult = await persistProfileToSupabase(nextProfile);
    nextProfile.supabase_synced = syncResult.synced;
    await userProfileStore.upsertProfile(nextProfile, { clearGoogle: true });

    const existing = serverAccountsById.get(auth.uid);
    if (existing) {
      existing.profile = nextProfile;
    }

    const token = issueSessionToken(nextProfile);
    if (token) {
      setSessionCookie(res, req, token);
    }

    return res.json({
      ok: true,
      user: nextProfile,
      ...(token ? { token } : {}),
      supabaseSynced: syncResult.synced,
      supabaseMessage: syncResult.message,
    });
  });

  // -------------------------------------------------------------------------
  // SEO Técnico Server-Side (/robots.txt, /sitemap.xml) & Live Supabase Catalog
  // -------------------------------------------------------------------------
  interface LiveCatalogResult {
    source: 'supabase' | 'development-local';
    supabaseConfigured: boolean;
    host?: string;
    listingsTable: string | null;
    imagesTable: string | null;
    totalCount: number;
    availableTables: DiscoveredTableInfo[];
    listings: TruckItem[];
    error?: string;
  }

  interface CachedCatalogPayload {
    result: LiveCatalogResult;
    jsonBuffer: Buffer;
    gzipBuffer: Buffer;
    brBuffer: Buffer | null;
    etag: string;
  }

  const catalogSwrCache = new SwrCache<CachedCatalogPayload>({
    freshTtlMs: 60_000, // 60s fresh instant cache (< 2ms response)
    staleTtlMs: 10 * 60_000, // 10 min stale-while-revalidate (instant + background refresh)
    maxEntries: 16, // Cap memory footprint across distinct query variations
  });

  const LISTINGS_DATA_DIR = path.resolve(__dirname, 'data');
  const LOCAL_LISTINGS_STORE_FILE = path.resolve(LISTINGS_DATA_DIR, 'listings-store.json');
  const isListingsStorePathSafe =
    LOCAL_LISTINGS_STORE_FILE.startsWith(LISTINGS_DATA_DIR + path.sep) &&
    path.dirname(LOCAL_LISTINGS_STORE_FILE) === LISTINGS_DATA_DIR;

  async function readLocalListingsStore(): Promise<LocalListingsStoreData> {
    if (!isListingsStorePathSafe) return createEmptyLocalListingsStore();
    try {
      const raw = await fs.readFile(LOCAL_LISTINGS_STORE_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<LocalListingsStoreData>;
      return {
        upserted:
          parsed.upserted && typeof parsed.upserted === 'object' ? parsed.upserted : {},
        deletedIds: Array.isArray(parsed.deletedIds)
          ? parsed.deletedIds.filter((id): id is string => typeof id === 'string')
          : [],
        updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '',
      };
    } catch {
      return createEmptyLocalListingsStore();
    }
  }

  async function writeLocalListingsStore(store: LocalListingsStoreData): Promise<void> {
    if (!isListingsStorePathSafe) return;
    await fs.mkdir(LISTINGS_DATA_DIR, { recursive: true });
    const tmpFile = `${LOCAL_LISTINGS_STORE_FILE}.${process.pid}.${Date.now()}.tmp`;
    const nextStore: LocalListingsStoreData = {
      upserted: store.upserted,
      deletedIds: Array.from(new Set(store.deletedIds)).slice(0, 1000),
      updatedAt: new Date().toISOString(),
    };
    await fs.writeFile(tmpFile, JSON.stringify(nextStore, null, 2), 'utf8');
    await fs.rename(tmpFile, LOCAL_LISTINGS_STORE_FILE);
  }

  async function applySevenDayRepublishSweep(listings: TruckItem[]): Promise<TruckItem[]> {
    const { updatedTrucks, republishedIds } = applySevenDayAutoRepublish(listings);
    if (republishedIds.length > 0) {
      try {
        const localStore = await readLocalListingsStore();
        const updatedMap = new Map(updatedTrucks.map((t) => [t.id, t]));
        for (const id of republishedIds) {
          const item = updatedMap.get(id);
          if (item) {
            localStore.upserted[id] = item;
          }
        }
        await writeLocalListingsStore(localStore);
      } catch {
        // Non-fatal: refreshed timestamps are still served
      }
    }
    return updatedTrucks;
  }

  async function syncOwnerListingsFlags(
    ownerUserId: string,
    patch: { destaque?: boolean; verificado?: boolean }
  ): Promise<void> {
    try {
      const catalog = await loadPublicCatalogForServer();
      const targets = catalog.filter(
        (item) => item.user_id === ownerUserId && !item.vendido && item.status_publicacao !== 'arquivado'
      );
      if (targets.length === 0) return;
      const localStore = await readLocalListingsStore();
      const nowIso = new Date().toISOString();
      for (const item of targets) {
        localStore.upserted[item.id] = {
          ...item,
          ...(typeof patch.destaque === 'boolean' ? { destaque: patch.destaque } : {}),
          ...(typeof patch.verificado === 'boolean' ? { verificado: patch.verificado } : {}),
          updated_at: nowIso,
        };
      }
      await writeLocalListingsStore(localStore);
      catalogSwrCache.invalidateAll();
    } catch {
      // Non-fatal sync
    }
  }

  function resolveOwnerRole(ownerId: string, fallbackRole: string): string {
    const ov = adminPersistenceStore.getUserOverrideSync(ownerId);
    if (ov?.role) return ov.role;
    const acc = serverAccountsById.get(ownerId)?.profile || sessionProfilesById.get(ownerId);
    if (acc?.role) return acc.role;
    const initial = INITIAL_USERS.find((u) => u.id === ownerId);
    return initial?.role || fallbackRole;
  }

  function getAllEffectiveProfilesForNotifications(): UserProfile[] {
    const map = new Map<string, UserProfile>();
    for (const u of INITIAL_USERS) {
      map.set(u.id, adminPersistenceStore.applyUserOverrideSync(u));
    }
    for (const p of sessionProfilesById.values()) {
      map.set(p.id, adminPersistenceStore.applyUserOverrideSync(p));
    }
    for (const acc of serverAccountsById.values()) {
      map.set(acc.profile.id, adminPersistenceStore.applyUserOverrideSync(acc.profile));
    }
    return Array.from(map.values());
  }

  async function triggerListingWorkflowNotifications(
    event: 'created' | 'approved',
    truck: TruckItem,
    req: express.Request
  ) {
    try {
      const allUsers = getAllEffectiveProfilesForNotifications();
      const owner = allUsers.find((u) => u.id === truck.user_id);
      const origin = resolveRequestOrigin(req);
      return await platformNotificationsStore.processListingEvent({
        event,
        truck,
        ownerName: owner?.empresa_nome || owner?.nome,
        allUsers,
        appOrigin: origin,
        sendEmailBatch: resendEmailBatchSender,
      });
    } catch {
      return null;
    }
  }

  async function fetchSupabaseCatalogFresh(options?: {
    listingsTable?: string;
    imagesTable?: string;
    limit?: number;
    forceRefreshSchema?: boolean;
  }): Promise<LiveCatalogResult> {
    const cfg = getServerSupabaseConfig();
    if (!cfg.configured || !cfg.client) {
      const localStore = await readLocalListingsStore();
      const mergedLocal = await applySevenDayRepublishSweep(
        mergeCatalogWithLocalListings(INITIAL_TRUCKS, localStore)
      );
      return {
        source: 'development-local',
        supabaseConfigured: false,
        listingsTable: null,
        imagesTable: null,
        totalCount: mergedLocal.length,
        availableTables: [],
        listings: mergedLocal,
      };
    }

    const limit = Math.max(1, Math.min(500, Math.round(Number(options?.limit) || 250)));
    const availableTables = await discoverSupabasePublicTables(cfg, {
      forceRefresh: options?.forceRefreshSchema,
    });

    const [resolvedListings, resolvedImages] = await Promise.all([
      resolveSupabaseTable(
        cfg.client,
        options?.listingsTable,
        cfg.defaultListingsTable,
        DEFAULT_LISTING_TABLE_CANDIDATES,
        availableTables
      ),
      resolveSupabaseTable(
        cfg.client,
        options?.imagesTable,
        cfg.defaultImagesTable,
        DEFAULT_IMAGE_TABLE_CANDIDATES,
        availableTables
      ),
    ]);

    if (!resolvedListings) {
      return {
        source: 'supabase',
        supabaseConfigured: true,
        host: cfg.host,
        listingsTable: null,
        imagesTable: resolvedImages?.table || null,
        totalCount: 0,
        availableTables,
        listings: [],
        error:
          'Nenhuma tabela de anúncios encontrada automaticamente no Supabase. Selecione a tabela no Painel Técnico.',
      };
    }

    // Order newest first; remember whether created_at exists to avoid repeated fallback round-trips
    const orderCacheKey = `${cfg.host || 'default'}::${resolvedListings.table}`;
    const supportsCreatedAt = listingsOrderSupportCache.get(orderCacheKey);
    let rows: Record<string, unknown>[] = [];

    if (supportsCreatedAt === false) {
      const fallbackQuery = await cfg.client
        .from(resolvedListings.table)
        .select('*')
        .limit(limit);
      if (fallbackQuery.error) {
        throw new Error(fallbackQuery.error.message);
      }
      rows = Array.isArray(fallbackQuery.data)
        ? (fallbackQuery.data as Record<string, unknown>[])
        : [];
    } else {
      const orderedQuery = await cfg.client
        .from(resolvedListings.table)
        .select('*')
        .order('created_at', { ascending: false })
        .limit(limit);

      if (!orderedQuery.error && Array.isArray(orderedQuery.data)) {
        listingsOrderSupportCache.set(orderCacheKey, true);
        rows = orderedQuery.data as Record<string, unknown>[];
      } else if (isMissingTableOrColumnError(orderedQuery.error)) {
        listingsOrderSupportCache.set(orderCacheKey, false);
        const fallbackQuery = await cfg.client
          .from(resolvedListings.table)
          .select('*')
          .limit(limit);
        if (fallbackQuery.error) {
          throw new Error(fallbackQuery.error.message);
        }
        rows = Array.isArray(fallbackQuery.data)
          ? (fallbackQuery.data as Record<string, unknown>[])
          : [];
      } else if (orderedQuery.error) {
        throw new Error(orderedQuery.error.message);
      }
    }

    // Attach separate image table rows (e.g. truck_images / anuncio_imagens) in parallel using cached FK
    const imagesByListingId =
      resolvedImages && rows.length > 0
        ? await fetchRelatedImagesForListings(
            cfg.client,
            resolvedImages.table,
            rows.map((r) => String(r.id ?? r.anuncio_id ?? r.truck_id ?? '').trim()),
            cfg.host || 'default'
          )
        : new Map<string, Record<string, unknown>[]>();

    const storageBucket = await resolveSupabaseStorageBucket(
      cfg,
      resolvedImages?.table,
      imagesByListingId
    );

    const mapped = rows.map((row, idx) => {
      const rawId = String(row.id ?? row.anuncio_id ?? row.truck_id ?? '').trim();
      const extraImgs = rawId ? imagesByListingId.get(rawId) : undefined;
      return mapSupabaseRowToTruckItem(row, null, idx, extraImgs, {
        supabaseBaseUrl: cfg.url,
        storageBucket,
      });
    });

    // Overlay any local-server tombstones or upserted items (e.g. dev seller items whose user_id isn't in Supabase auth.users)
    const localStore = await readLocalListingsStore();
    const mergedListings =
      Object.keys(localStore.upserted).length > 0 || localStore.deletedIds.length > 0
        ? mergeCatalogWithLocalListings(mapped, localStore)
        : mapped;
    const finalListings = await applySevenDayRepublishSweep(mergedListings);

    return {
      source: 'supabase',
      supabaseConfigured: true,
      host: cfg.host,
      listingsTable: resolvedListings.table,
      imagesTable: resolvedImages?.table || null,
      totalCount: finalListings.length,
      availableTables,
      listings: finalListings,
    };
  }

  async function loadSupabaseCatalogCached(options?: {
    listingsTable?: string;
    imagesTable?: string;
    limit?: number;
    forceRefresh?: boolean;
  }): Promise<{ payload: CachedCatalogPayload; cacheState: 'hit' | 'stale' | 'miss' }> {
    const limit = Math.max(1, Math.min(500, Math.round(Number(options?.limit) || 250)));
    const cacheKey = `${options?.listingsTable || 'auto'}::${options?.imagesTable || 'auto'}::${limit}`;
    const lookup = await catalogSwrCache.getOrFetch(
      cacheKey,
      async () => {
        const result = await fetchSupabaseCatalogFresh({
          listingsTable: options?.listingsTable,
          imagesTable: options?.imagesTable,
          limit,
          forceRefreshSchema: options?.forceRefresh,
        });
        const jsonBuffer = Buffer.from(JSON.stringify(result), 'utf8');
        const gzipBuffer = gzipSync(jsonBuffer, { level: 6 });
        const brCompressed = compressPayloadBuffer(jsonBuffer, 'br');
        const brBuffer = brCompressed.encoding === 'br' ? brCompressed.buffer : null;
        const etag = `"cat-${crypto.createHash('sha1').update(jsonBuffer).digest('base64url').slice(0, 16)}"`;
        return { result, jsonBuffer, gzipBuffer, brBuffer, etag };
      },
      { forceRefresh: options?.forceRefresh }
    );
    return { payload: lookup.value, cacheState: lookup.cacheState };
  }

  async function loadPublicCatalogForServer(): Promise<TruckItem[]> {
    let baseList: TruckItem[] = INITIAL_TRUCKS;
    try {
      const { payload } = await loadSupabaseCatalogCached({ limit: 250 });
      if (Array.isArray(payload.result.listings)) {
        baseList = payload.result.listings;
      }
    } catch {
      // Fallback smoothly to demo catalog
    }
    try {
      const xmlOverlay = await readPersistedXmlOverlay(path.resolve(__dirname, 'data'));
      if (xmlOverlay.length > 0) {
        const merged = new Map<string, TruckItem>();
        for (const item of baseList) merged.set(item.id, item);
        for (const item of xmlOverlay) merged.set(item.id, item);
        return Array.from(merged.values());
      }
    } catch {
      // Non-fatal
    }
    return baseList;
  }

  function resolveRequestOrigin(req: express.Request): string {
    const configuredUrl = (process.env.APP_URL || '').trim();
    if (configuredUrl) return configuredUrl.replace(/\/+$/, '');
    const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'http').split(',')[0].trim();
    const host = String(req.headers['x-forwarded-host'] || req.get('host') || `localhost:${PORT}`);
    return `${proto}://${host}`;
  }

  const SEO_CONFIG_FILE = path.resolve(LISTINGS_DATA_DIR, 'seo-config.json');
  const isSeoConfigPathSafe =
    SEO_CONFIG_FILE.startsWith(LISTINGS_DATA_DIR + path.sep) &&
    path.dirname(SEO_CONFIG_FILE) === LISTINGS_DATA_DIR;
  let cachedSeoConfig: { value: PortalSeoConfig; expiresAt: number } | null = null;

  async function readPersistedSeoConfig(options?: { forceRefresh?: boolean }): Promise<PortalSeoConfig> {
    const now = Date.now();
    if (!options?.forceRefresh && cachedSeoConfig && cachedSeoConfig.expiresAt > now) {
      return cachedSeoConfig.value;
    }

    let resolved: PortalSeoConfig = { ...DEFAULT_PORTAL_SEO_CONFIG };
    let loadedFromLocal = false;

    if (isSeoConfigPathSafe) {
      try {
        const raw = await fs.readFile(SEO_CONFIG_FILE, 'utf8');
        const parsed = JSON.parse(raw) as Partial<PortalSeoConfig>;
        resolved = normalizePortalSeoConfig(parsed);
        loadedFromLocal = true;
      } catch {
        // File does not exist yet — use defaults or check Supabase
      }
    }

    if (!loadedFromLocal) {
      const cfg = getServerSupabaseConfig();
      if (cfg.configured && cfg.client) {
        try {
          const tables = await discoverSupabasePublicTables(cfg);
          const cfgTable = tables.find((t) => t.name === 'portal_config');
          if (cfgTable) {
            const { data, error } = await cfg.client
              .from(cfgTable.name)
              .select('value, updated_at')
              .eq('key', 'seo_config')
              .maybeSingle();
            if (!error && data && data.value && typeof data.value === 'object') {
              resolved = normalizePortalSeoConfig({
                ...(data.value as Partial<PortalSeoConfig>),
                updatedAt:
                  typeof (data as { updated_at?: unknown }).updated_at === 'string'
                    ? String((data as { updated_at?: unknown }).updated_at)
                    : undefined,
              });
            }
          }
        } catch {
          // Non-fatal fallback to defaults
        }
      }
    }

    cachedSeoConfig = { value: resolved, expiresAt: now + 30_000 };
    return resolved;
  }

  async function writePersistedSeoConfig(config: PortalSeoConfig): Promise<{
    config: PortalSeoConfig;
    syncedToSupabase: boolean;
    warning?: string;
  }> {
    const stamped: PortalSeoConfig = {
      ...normalizePortalSeoConfig(config),
      updatedAt: new Date().toISOString(),
    };

    if (isSeoConfigPathSafe) {
      await fs.mkdir(LISTINGS_DATA_DIR, { recursive: true });
      const tmpFile = `${SEO_CONFIG_FILE}.${process.pid}.${Date.now()}.tmp`;
      await fs.writeFile(tmpFile, JSON.stringify(stamped, null, 2), 'utf8');
      await fs.rename(tmpFile, SEO_CONFIG_FILE);
    }

    cachedSeoConfig = { value: stamped, expiresAt: Date.now() + 30_000 };

    let syncedToSupabase = false;
    let warning: string | undefined;
    const cfg = getServerSupabaseConfig();
    if (cfg.configured && cfg.client) {
      try {
        const tables = await discoverSupabasePublicTables(cfg);
        const cfgTable = tables.find((t) => t.name === 'portal_config');
        if (cfgTable) {
          const { error } = await cfg.client
            .from(cfgTable.name)
            .upsert(
              {
                key: 'seo_config',
                value: stamped,
                updated_at: stamped.updatedAt,
              },
              { onConflict: 'key' }
            );
          if (!error) {
            syncedToSupabase = true;
          } else {
            warning = `Salvo localmente no servidor; Supabase portal_config retornou: ${error.message}`;
          }
        }
      } catch (err: any) {
        warning = err?.message
          ? `Salvo localmente no servidor; falha ao sincronizar no Supabase: ${err.message}`
          : undefined;
      }
    }

    return { config: stamped, syncedToSupabase, warning };
  }

  // Public read-only SEO config for client SPA hydration (no secrets)
  app.get('/api/seo/config', async (_req, res) => {
    try {
      const config = await readPersistedSeoConfig();
      res.setHeader('Cache-Control', 'public, max-age=60');
      return res.json({ ok: true, config });
    } catch {
      return res.json({ ok: true, config: DEFAULT_PORTAL_SEO_CONFIG });
    }
  });

  // Server-authoritative Admin SEO & OpenGraph configuration update
  app.put('/api/admin/seo/config', requireAdmin, async (req, res) => {
    try {
      const payload =
        req.body && typeof req.body === 'object'
          ? (req.body as Partial<PortalSeoConfig>)
          : {};
      const validation = validatePortalSeoConfig(payload);
      if (!validation.ok) {
        return res.status(400).json({ error: validation.error });
      }
      const saved = await writePersistedSeoConfig(validation.normalized);
      return res.json({
        ok: true,
        config: saved.config,
        syncedToSupabase: saved.syncedToSupabase,
        warning: saved.warning,
      });
    } catch (err: any) {
      return res.status(500).json({
        error: err?.message || 'Erro ao salvar configurações de SEO e OpenGraph.',
      });
    }
  });

  // Protected live preview of sitemap.xml, URL counts, and robots.txt for the Admin SEO panel
  app.get('/api/admin/seo/sitemap-preview', requireAdmin, async (req, res) => {
    try {
      const [config, catalog] = await Promise.all([
        readPersistedSeoConfig({ forceRefresh: true }),
        loadPublicCatalogForServer(),
      ]);
      const origin = resolveRequestOrigin(req);
      const report = buildSitemapReport(origin, catalog, new Date().toISOString(), config);
      const robotsTxt = buildRobotsTxt(origin, config);
      return res.json({
        ok: true,
        config,
        report,
        robotsTxt,
        catalogCount: catalog.length,
        approvedActiveCount: catalog.filter(
          (t) => t.status_publicacao === 'aprovado' && !t.vendido
        ).length,
      });
    } catch (err: any) {
      return res.status(500).json({
        error: err?.message || 'Erro ao gerar prévia do sitemap.xml dinâmico.',
      });
    }
  });

  app.get('/robots.txt', async (req, res) => {
    try {
      const seoConfig = await readPersistedSeoConfig();
      res.setHeader('Cache-Control', 'public, max-age=300');
      res.type('text/plain; charset=utf-8').send(buildRobotsTxt(resolveRequestOrigin(req), seoConfig));
    } catch {
      res.type('text/plain; charset=utf-8').send(buildRobotsTxt(resolveRequestOrigin(req)));
    }
  });

  app.get('/sitemap.xml', async (req, res) => {
    try {
      const [seoConfig, catalog] = await Promise.all([
        readPersistedSeoConfig(),
        loadPublicCatalogForServer(),
      ]);
      const xml = buildSitemapXml(resolveRequestOrigin(req), catalog, new Date().toISOString(), seoConfig);
      res.setHeader('Cache-Control', 'public, max-age=300');
      res.type('application/xml; charset=utf-8').send(xml);
    } catch {
      res.type('application/xml; charset=utf-8').send(buildSitemapXml(resolveRequestOrigin(req), INITIAL_TRUCKS));
    }
  });

  // Live Dynamic Catalog Feed for Meta Automotive Inventory Ads (AIA)
  // Automatically excludes sold/inactive listings (baixa automática).
  app.get('/api/feeds/meta-aia.xml', async (req, res) => {
    try {
      const catalog = await loadPublicCatalogForServer();
      const xml = buildMetaAiaXmlFeed(catalog, resolveRequestOrigin(req));
      res.setHeader('Cache-Control', 'public, max-age=300');
      res.type('application/xml; charset=utf-8').send(xml);
    } catch {
      const xml = buildMetaAiaXmlFeed(INITIAL_TRUCKS, resolveRequestOrigin(req));
      res.setHeader('Cache-Control', 'public, max-age=60');
      res.type('application/xml; charset=utf-8').send(xml);
    }
  });

  app.get('/api/feeds/meta-aia.csv', async (req, res) => {
    try {
      const catalog = await loadPublicCatalogForServer();
      const csv = buildMetaAiaCsvFeed(catalog, resolveRequestOrigin(req));
      res.setHeader('Cache-Control', 'public, max-age=300');
      res.setHeader('Content-Disposition', 'inline; filename="caminhoes-a-venda-meta-aia.csv"');
      res.type('text/csv; charset=utf-8').send(csv);
    } catch {
      const csv = buildMetaAiaCsvFeed(INITIAL_TRUCKS, resolveRequestOrigin(req));
      res.setHeader('Cache-Control', 'public, max-age=60');
      res.type('text/csv; charset=utf-8').send(csv);
    }
  });

  // -------------------------------------------------------------------------
  // Diagnóstico de Prontidão (Desenvolvimento AI Studio -> Produção Go-Live)
  // -------------------------------------------------------------------------
  app.get('/api/system/readiness', requireAdmin, (_req, res) => {
    const report = evaluateProductionReadiness({
      NODE_ENV: process.env.NODE_ENV,
      GEMINI_API_KEY: process.env.GEMINI_API_KEY,
      SUPABASE_URL: process.env.SUPABASE_URL,
      SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
      SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY,
      SESSION_SECRET: process.env.SESSION_SECRET,
      APP_URL: process.env.APP_URL,
      PIX_WEBHOOK_SECRET: process.env.PIX_WEBHOOK_SECRET,
    });
    return res.json(report);
  });

  // -------------------------------------------------------------------------
  // Consulta / Estimativa Tabela FIPE Caminhões & Pesados (com Cache TTL)
  // -------------------------------------------------------------------------
  const fipeCache = new BoundedTtlCache<ReturnType<typeof estimateHeavyVehicleFipe>>(250);

  app.get('/api/fipe/estimate', async (req, res) => {
    const marca = String(req.query.marca || '').trim();
    const modelo = String(req.query.modelo || '').trim();
    const ano = Number(req.query.ano) || undefined;
    const perfil = String(req.query.perfil || 'caminhoes') as CategoriaVeiculo;

    const cacheKey = `${perfil}:${marca.toLowerCase()}:${modelo.toLowerCase()}:${ano || ''}`;
    const cached = fipeCache.get(cacheKey);
    if (cached) {
      res.setHeader('Cache-Control', 'public, max-age=300');
      return res.json(cached);
    }

    const fallback = estimateHeavyVehicleFipe({
      marca,
      modelo,
      ano,
      perfil,
      referenceYear: 2026,
    });

    // Try live Parallelum FIPE Heavy Trucks brands API quickly (2s timeout) if marca is provided
    if (marca && perfil === 'caminhoes') {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 2000);
        const brandsResp = await fetch('https://parallelum.com.br/fipe/api/v1/caminhoes/marcas', {
          signal: controller.signal,
        });
        clearTimeout(timer);

        if (brandsResp.ok) {
          const brands = (await brandsResp.json()) as Array<{ codigo: string; nome: string }>;
          const brandNeedle = marca.toLowerCase().split(/\s+/)[0];
          const matchedBrand = brands.find((b) =>
            b.nome.toLowerCase().includes(brandNeedle)
          );
          if (matchedBrand && modelo) {
            const c2 = new AbortController();
            const t2 = setTimeout(() => c2.abort(), 2000);
            const modelsResp = await fetch(
              `https://parallelum.com.br/fipe/api/v1/caminhoes/marcas/${encodeURIComponent(matchedBrand.codigo)}/modelos`,
              { signal: c2.signal }
            );
            clearTimeout(t2);
            if (modelsResp.ok) {
              const modelsJson = (await modelsResp.json()) as {
                modelos?: Array<{ codigo: number; nome: string }>;
              };
              const modelNeedle = modelo.toLowerCase().replace(/[^a-z0-9]/g, '');
              const matchedModel = (modelsJson.modelos || []).find((m) =>
                m.nome.toLowerCase().replace(/[^a-z0-9]/g, '').includes(modelNeedle.slice(0, 5))
              );
              if (matchedModel && ano) {
                const c3 = new AbortController();
                const t3 = setTimeout(() => c3.abort(), 2000);
                const yearsResp = await fetch(
                  `https://parallelum.com.br/fipe/api/v1/caminhoes/marcas/${encodeURIComponent(matchedBrand.codigo)}/modelos/${matchedModel.codigo}/anos`,
                  { signal: c3.signal }
                );
                clearTimeout(t3);
                if (yearsResp.ok) {
                  const years = (await yearsResp.json()) as Array<{ codigo: string; nome: string }>;
                  const matchedYear = years.find((y) => y.codigo.startsWith(String(ano)));
                  if (matchedYear) {
                    const c4 = new AbortController();
                    const t4 = setTimeout(() => c4.abort(), 2000);
                    const valResp = await fetch(
                      `https://parallelum.com.br/fipe/api/v1/caminhoes/marcas/${encodeURIComponent(matchedBrand.codigo)}/modelos/${matchedModel.codigo}/anos/${encodeURIComponent(matchedYear.codigo)}`,
                      { signal: c4.signal }
                    );
                    clearTimeout(t4);
                    if (valResp.ok) {
                      const fipeData = (await valResp.json()) as {
                        Valor?: string;
                        Modelo?: string;
                        MesReferencia?: string;
                      };
                      const parsedDigits = String(fipeData.Valor || '')
                        .replace(/[^\d,]/g, '')
                        .replace(',', '.');
                      const parsedNumeric = Math.round(Number(parsedDigits) || 0);
                      if (parsedNumeric > 1000) {
                        const liveResult = {
                          precoFipe: parsedNumeric,
                          source: 'brasilapi' as const,
                          referenciaLabel: `Tabela FIPE (${fipeData.MesReferencia || 'Oficial'})`,
                          matchedModel: fipeData.Modelo || matchedModel.nome,
                          confidence: 'alta' as const,
                        };
                        fipeCache.set(cacheKey, liveResult, 1000 * 60 * 30);
                        res.setHeader('Cache-Control', 'public, max-age=300');
                        return res.json(liveResult);
                      }
                    }
                  }
                }
              }
            }
          }
        }
      } catch {
        // Silent graceful fallback to calibrated heavy-vehicle FIPE reference
      }
    }

    fipeCache.set(cacheKey, fallback, 1000 * 60 * 10);
    res.setHeader('Cache-Control', 'public, max-age=300');
    return res.json(fallback);
  });

  // -------------------------------------------------------------------------
  // Catálogo Híbrido & Sincronização de Anúncios com Supabase (Dev -> Go-Live)
  // -------------------------------------------------------------------------
  app.get('/api/listings', async (req, res) => {
    const tableParam =
      typeof req.query.table === 'string' && req.query.table.trim() && req.query.table !== 'auto'
        ? req.query.table.trim()
        : undefined;
    const imagesTableParam =
      typeof req.query.imagesTable === 'string' &&
      req.query.imagesTable.trim() &&
      req.query.imagesTable !== 'auto'
        ? req.query.imagesTable.trim()
        : undefined;
    const forceRefresh = req.query.refresh === 'true' || req.query.refresh === '1';

    if (tableParam && !isValidSqlIdentifier(tableParam)) {
      return res.status(400).json({ error: 'Nome da tabela de anúncios inválido.' });
    }
    if (imagesTableParam && !isValidSqlIdentifier(imagesTableParam)) {
      return res.status(400).json({ error: 'Nome da tabela de imagens inválido.' });
    }

    const rawLimit = Number(req.query.limit ?? 250);
    const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(500, Math.round(rawLimit))) : 250;

    try {
      const { payload, cacheState } = await loadSupabaseCatalogCached({
        listingsTable: tableParam,
        imagesTable: imagesTableParam,
        limit,
        forceRefresh,
      });

      const auth = verifySessionFromRequest(req);
      const isAdmin = auth?.role === 'admin';
      const allListings = payload.result.listings || [];
      const visibleListings = isAdmin
        ? allListings
        : allListings.filter((item) => {
            const pubStatus = (item.status_publicacao || 'aprovado').toLowerCase();
            if (pubStatus === 'aprovado' && !item.suspenso && !item.pausado_denuncias) return true;
            return Boolean(auth && item.user_id && item.user_id === auth.uid);
          });

      const hasFilteredHiddenItems = visibleListings.length !== allListings.length;
      const isPrivateScope = Boolean(auth);

      if (!hasFilteredHiddenItems && !isPrivateScope) {
        res.setHeader('ETag', payload.etag);
        res.setHeader('Vary', 'Accept-Encoding, Authorization, Cookie');
        res.setHeader('X-Catalog-Cache', cacheState);
        res.setHeader(
          'Cache-Control',
          forceRefresh ? 'no-cache' : 'public, max-age=30, stale-while-revalidate=300'
        );

        if (!forceRefresh && req.headers['if-none-match'] === payload.etag) {
          return res.status(304).end();
        }

        const acceptEncoding = String(req.headers['accept-encoding'] || '');
        const negotiated = selectBestEncoding(acceptEncoding);
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        if (negotiated === 'br' && payload.brBuffer) {
          res.setHeader('Content-Encoding', 'br');
          res.setHeader('Content-Length', String(payload.brBuffer.length));
          return res.status(200).send(payload.brBuffer);
        }
        if (negotiated === 'gzip' || acceptEncoding.includes('gzip')) {
          res.setHeader('Content-Encoding', 'gzip');
          res.setHeader('Content-Length', String(payload.gzipBuffer.length));
          return res.status(200).send(payload.gzipBuffer);
        }

        res.setHeader('Content-Length', String(payload.jsonBuffer.length));
        return res.status(200).send(payload.jsonBuffer);
      }

      const scopedResult: LiveCatalogResult = {
        ...payload.result,
        totalCount: visibleListings.length,
        listings: visibleListings,
      };
      res.setHeader('Vary', 'Accept-Encoding, Authorization, Cookie');
      res.setHeader(
        'Cache-Control',
        isPrivateScope ? 'private, no-store' : forceRefresh ? 'no-cache' : 'public, max-age=30, stale-while-revalidate=300'
      );
      return res.json(scopedResult);
    } catch (err: any) {
      return res.status(500).json({
        error: err?.message || 'Falha ao consultar anúncios no Supabase.',
      });
    }
  });

  const supabaseTableSchemaCache = new Map<
    string,
    { columns: Set<string>; sampleUserId: string | null }
  >();

  async function inspectSupabaseListingTableSchema(
    client: SupabaseClient,
    tableName: string
  ): Promise<{ columns: Set<string>; sampleUserId: string | null }> {
    const cached = supabaseTableSchemaCache.get(tableName);
    if (cached && cached.columns.size > 0) return cached;
    try {
      const { data } = await client.from(tableName).select('*').limit(1);
      const sample =
        Array.isArray(data) && data.length > 0 ? (data[0] as Record<string, unknown>) : null;
      if (sample) {
        const columns = new Set(Object.keys(sample));
        const rawUid = String(sample.user_id ?? sample.vendedor_id ?? '').trim();
        const sampleUserId = isUuidString(rawUid) ? rawUid : null;
        const info = { columns, sampleUserId };
        supabaseTableSchemaCache.set(tableName, info);
        return info;
      }
    } catch {
      // Fallback to default schema heuristic
    }
    return { columns: new Set<string>(), sampleUserId: null };
  }

  // Helper: sync listing gallery rows to optional separate images table in Supabase
  async function syncSupabaseListingImages(
    cfg: ReturnType<typeof getServerSupabaseConfig>,
    listingId: string,
    imagens: TruckItem['imagens'],
    ownerUuid?: string | null
  ): Promise<void> {
    if (!cfg.configured || !cfg.client) return;
    try {
      const dbListingId = stripSupabaseIdPrefix(listingId);
      const resolvedImages = await resolveSupabaseTable(
        cfg.client,
        undefined,
        cfg.defaultImagesTable,
        DEFAULT_IMAGE_TABLE_CANDIDATES
      );
      if (!resolvedImages) return;
      const isTruckImages = resolvedImages.table.includes('truck');
      const fkCol = isTruckImages ? 'truck_id' : 'anuncio_id';
      if (isTruckImages && !isUuidString(dbListingId)) return;

      const schemaInfo = await inspectSupabaseListingTableSchema(cfg.client, resolvedImages.table);
      const cols = schemaInfo.columns;
      const effectiveOwnerUuid =
        ownerUuid && isUuidString(ownerUuid) ? ownerUuid : schemaInfo.sampleUserId;

      await cfg.client.from(resolvedImages.table).delete().eq(fkCol, dbListingId);
      if (Array.isArray(imagens) && imagens.length > 0) {
        const imageRows = imagens.map((img, idx) => {
          const rowId = isUuidString(img.id) ? img.id : crypto.randomUUID();
          const row: Record<string, unknown> = {
            id: rowId,
            [fkCol]: dbListingId,
            image_url: img.image_url,
            ordem: img.ordem ?? idx + 1,
            principal: Boolean(img.principal) || idx === 0,
          };
          if (cols.has('storage_path')) {
            row.storage_path = img.image_url;
          }
          if (cols.has('user_id') && effectiveOwnerUuid) {
            row.user_id = effectiveOwnerUuid;
          }
          return row;
        });
        await cfg.client.from(resolvedImages.table).insert(imageRows);
      }
    } catch {
      // Non-fatal if images are stored inline in galeria_imagens/imagem_principal/fotos
    }
  }

  // POST /api/listings — Create listing (Supabase primary DB + local server store fallback)
  app.post('/api/listings', requireRoles('comprador', 'vendedor', 'revenda', 'admin'), async (req, res) => {
    const auth = verifySessionFromRequest(req);
    if (!auth) {
      return res.status(401).json({ ok: false, error: 'Sessão inválida ou expirada.' });
    }

    const validated = validateCreateListingPayload(req.body, auth);
    if (!validated.ok) {
      return res.status(400).json({ ok: false, error: validated.error });
    }

    const currentCatalog = await loadPublicCatalogForServer();

    // Server-side plan listing quota enforcement (Admin is unrestricted)
    if (auth.role !== 'admin') {
      const planQuota = await adminPersistenceStore.getListingLimitForUser(auth.uid, auth.role);
      const activeOwnedCount = currentCatalog.filter(
        (item) => item.user_id === auth.uid && !item.vendido && item.status_publicacao !== 'arquivado'
      ).length;
      if (activeOwnedCount >= planQuota.listingLimit) {
        return res.status(403).json({
          ok: false,
          code: 'PLAN_LIMIT_REACHED',
          listingLimit: planQuota.listingLimit,
          activeCount: activeOwnedCount,
          planId: planQuota.planId,
          error: `Seu plano atual (${planQuota.planName}) permite até ${planQuota.listingLimit} anúncio(s) ativo(s). Assine um plano superior em /planos para publicar mais veículos.`,
        });
      }
    }

    const newTruck = validated.truck;
    const ownerRole = resolveOwnerRole(newTruck.user_id, auth.role);

    // 0. Server-authoritative Spam Protection (rate-limit + link/pattern spam filter)
    const spamActorKey = auth.uid || String(req.ip || 'unknown');
    const spamPayloadCheck = checkListingSpamPayload(newTruck);
    if (spamPayloadCheck.isSpam && auth.role !== 'admin') {
      await intelligenceCenterStore.recordSpamEvent({
        actorKey: spamActorKey,
        userId: auth.uid,
        reason: spamPayloadCheck.reason || 'Padrão de spam detectado.',
        listingTitulo: newTruck.titulo,
      });
      return res.status(400).json({
        ok: false,
        code: 'SPAM_BLOCKED',
        error: spamPayloadCheck.reason || 'Conteúdo bloqueado pela proteção anti-spam.',
      });
    }
    const spamRate = await intelligenceCenterStore.checkAndTrackSubmissionSpam({
      actorKey: spamActorKey,
      userId: auth.uid,
      role: auth.role,
      titulo: newTruck.titulo,
    });
    if (!spamRate.allowed) {
      return res.status(429).json({
        ok: false,
        code: 'SPAM_RATE_LIMIT',
        error: spamRate.reason,
      });
    }

    // 1. Server-authoritative duplicate check + Intelligence Quality Evaluation (0-100)
    const intelConfig = await intelligenceCenterStore.getConfig();
    const intelEval = evaluateListingSubmissionIntelligence(
      newTruck,
      currentCatalog,
      intelConfig
    );
    const dupCheck = intelEval.duplicate;
    if (dupCheck.shouldBlock && auth.role !== 'admin') {
      return res.status(409).json({
        ok: false,
        code: 'DUPLICATE_LISTING',
        duplicateOfId: dupCheck.matchedListingId,
        duplicateOfTitle: dupCheck.matchedListingTitle,
        error:
          dupCheck.reason ||
          'Anúncio duplicado detectado. Edite seu anúncio já existente ou aguarde o reanúncio automático de 7 dias.',
      });
    }
    if (dupCheck.isDuplicate && !dupCheck.sameOwner) {
      newTruck.possivel_duplicado = true;
      newTruck.duplicado_referencia_id = dupCheck.matchedListingId;
      newTruck.duplicado_motivo = dupCheck.reason;
    }

    // 2. Server-authoritative automatic Destaque (plan with destaque_automatico OR admin)
    const autoFeature = await adminPersistenceStore.shouldAutoFeatureForUser(
      newTruck.user_id,
      ownerRole
    );
    if (auth.role === 'admin') {
      newTruck.destaque = req.body?.destaque !== undefined ? Boolean(req.body.destaque) : autoFeature;
    } else {
      newTruck.destaque = autoFeature;
    }

    // 3. Inherit Cadastro Conferido from user account verification
    await adminPersistenceStore.ensureLoaded();
    if (auth.role !== 'admin') {
      newTruck.verificado = adminPersistenceStore.isUserVerifiedSync(newTruck.user_id);
    } else if (req.body?.verificado === undefined) {
      newTruck.verificado = adminPersistenceStore.isUserVerifiedSync(newTruck.user_id);
    }

    // 4. Server-authoritative quality score (0-100) + auto-rejection + unrealistic price alert
    newTruck.quality_score = intelEval.quality.score;
    newTruck.quality_band = intelEval.quality.band;
    newTruck.quality_suggestions = intelEval.quality.suggestions;
    newTruck.alerta_preco_irreal = intelEval.alertaPrecoIrreal;
    newTruck.confirmado_em = newTruck.created_at;
    if (auth.role !== 'admin' && intelEval.shouldAutoReject) {
      newTruck.status_publicacao = 'reprovado';
      newTruck.status = 'Reprovado';
      newTruck.motivos_reprovacao =
        intelEval.quality.criticalIssues.length > 0
          ? intelEval.quality.criticalIssues
          : intelEval.quality.suggestions;
      newTruck.motivo_reprovacao = newTruck.motivos_reprovacao.join(' ');
      newTruck.published_at = undefined;
      newTruck.republished_at = undefined;
      await adminPersistenceStore.appendAuditLog({
        actor_id: 'sistema-qualidade',
        actor_email: 'sistema@caminhoesavenda',
        actor_role: 'admin',
        acao: 'REPROVACAO_AUTOMATICA_QUALIDADE',
        recurso: `listing:${newTruck.id}`,
        detalhes: `Anúncio "${newTruck.titulo}" (nota ${intelEval.quality.score}/100) reprovado automaticamente: ${newTruck.motivo_reprovacao}`,
      });
    }

    const cfg = getServerSupabaseConfig();

    if (cfg.configured && cfg.client) {
      try {
        const resolved = await resolveSupabaseTable(
          cfg.client,
          undefined,
          cfg.defaultListingsTable,
          DEFAULT_LISTING_TABLE_CANDIDATES
        );
        if (resolved) {
          const schemaInfo = await inspectSupabaseListingTableSchema(cfg.client, resolved.table);
          const rawDbId = stripSupabaseIdPrefix(newTruck.id);
          const dbUuid = isUuidString(rawDbId) ? rawDbId : crypto.randomUUID();
          const normalizedTruck: TruckItem = {
            ...newTruck,
            id: `sb-${dbUuid}`,
          };

          const row = buildSupabaseListingRow(
            { ...normalizedTruck, id: dbUuid },
            {
              tableName: resolved.table,
              knownColumns: schemaInfo.columns,
              fallbackOwnerUuid: schemaInfo.sampleUserId,
            }
          );

          const { data: insertedRows, error } = await cfg.client
            .from(resolved.table)
            .insert(row)
            .select('*');

          if (!error) {
            const persistedRow =
              Array.isArray(insertedRows) && insertedRows.length > 0
                ? (insertedRows[0] as Record<string, unknown>)
                : row;
            const ownerUuid = isUuidString(String(persistedRow.user_id || ''))
              ? String(persistedRow.user_id)
              : schemaInfo.sampleUserId;

            await syncSupabaseListingImages(cfg, dbUuid, normalizedTruck.imagens, ownerUuid);

            // Also record in local store if actor's session uid differs from the DB UUID FK so the creator maintains session ownership
            if (auth.uid !== ownerUuid) {
              const localStore = await readLocalListingsStore();
              localStore.upserted[normalizedTruck.id] = {
                ...normalizedTruck,
                user_id: auth.uid,
              };
              localStore.deletedIds = localStore.deletedIds.filter((id) => id !== normalizedTruck.id);
              await writeLocalListingsStore(localStore);
            }

            catalogSwrCache.invalidateAll();
            const createdListingForNotif: TruckItem = {
              ...normalizedTruck,
              user_id: auth.uid,
            };
            const notifSummary = await triggerListingWorkflowNotifications(
              'created',
              createdListingForNotif,
              req
            );
            return res.status(201).json({
              ok: true,
              storage: 'supabase',
              table: resolved.table,
              listing: createdListingForNotif,
              notifications: notifSummary || undefined,
              message: `Anúncio salvo no Supabase (${resolved.table}) com sucesso!`,
            });
          }
        }
      } catch {
        // Fall through to local-server persistence if Supabase insert fails (e.g. FK constraint for non-Supabase dev user)
      }
    }

    try {
      const localStore = await readLocalListingsStore();
      localStore.upserted[newTruck.id] = newTruck;
      localStore.deletedIds = localStore.deletedIds.filter((id) => id !== newTruck.id);
      await writeLocalListingsStore(localStore);
      catalogSwrCache.invalidateAll();

      const notifSummary = await triggerListingWorkflowNotifications('created', newTruck, req);

      return res.status(201).json({
        ok: true,
        storage: 'local-server',
        listing: newTruck,
        notifications: notifSummary || undefined,
        message: 'Anúncio salvo no banco local do servidor.',
      });
    } catch (err: any) {
      return res.status(500).json({
        ok: false,
        error: err?.message || 'Erro ao salvar anúncio localmente.',
      });
    }
  });

  // PATCH /api/listings/:id — Update listing with strict server-side ownership & privilege checks
  app.patch('/api/listings/:id', requireRoles('comprador', 'vendedor', 'revenda', 'admin'), async (req, res) => {
    const auth = verifySessionFromRequest(req);
    if (!auth) {
      return res.status(401).json({ ok: false, error: 'Sessão inválida ou expirada.' });
    }

    const listingId = typeof req.params.id === 'string' ? req.params.id.trim() : '';
    if (!isValidListingId(listingId)) {
      return res.status(400).json({ ok: false, error: 'Identificador do anúncio inválido.' });
    }
    const dbListingId = stripSupabaseIdPrefix(listingId);
    const localStore = await readLocalListingsStore();
    const localEntry = localStore.upserted[listingId] || localStore.upserted[`sb-${dbListingId}`];
    const cfg = getServerSupabaseConfig();

    if (cfg.configured && cfg.client && isUuidString(dbListingId)) {
      try {
        const resolved = await resolveSupabaseTable(
          cfg.client,
          undefined,
          cfg.defaultListingsTable,
          DEFAULT_LISTING_TABLE_CANDIDATES
        );
        if (resolved) {
          const currentQuery = await cfg.client
            .from(resolved.table)
            .select('*')
            .eq('id', dbListingId)
            .maybeSingle();

          if (!currentQuery.error && currentQuery.data) {
            const schemaInfo = await inspectSupabaseListingTableSchema(cfg.client, resolved.table);
            const mappedExisting = mapSupabaseRowToTruckItem(
              currentQuery.data as Record<string, unknown>,
              null,
              0
            );
            const existing: TruckItem = localEntry
              ? { ...mappedExisting, ...localEntry, id: mappedExisting.id }
              : mappedExisting;

            if (auth.role !== 'admin' && existing.user_id !== auth.uid) {
              return res.status(403).json({
                ok: false,
                error: 'Você não tem permissão para editar este anúncio.',
              });
            }

            const validated = validateUpdateListingPayload(req.body, existing, auth);
            if (!validated.ok) {
              return res.status(400).json({ ok: false, error: validated.error });
            }

            const patchCatalog = await loadPublicCatalogForServer();
            const patchDup = detectDuplicateListing(validated.updated, patchCatalog, existing.id);
            if (patchDup.shouldBlock && auth.role !== 'admin') {
              return res.status(409).json({
                ok: false,
                code: 'DUPLICATE_LISTING',
                duplicateOfId: patchDup.matchedListingId,
                duplicateOfTitle: patchDup.matchedListingTitle,
                error: patchDup.reason || 'Alteração gera duplicidade com outro anúncio seu ativo.',
              });
            }
            if (patchDup.isDuplicate && !patchDup.sameOwner) {
              validated.updated.possivel_duplicado = true;
              validated.updated.duplicado_referencia_id = patchDup.matchedListingId;
              validated.updated.duplicado_motivo = patchDup.reason;
            }

            const targetOwnerRole = resolveOwnerRole(validated.updated.user_id, auth.role);
            const targetAutoFeature = await adminPersistenceStore.shouldAutoFeatureForUser(
              validated.updated.user_id,
              targetOwnerRole
            );
            if (auth.role !== 'admin') {
              validated.updated.destaque = targetAutoFeature;
              validated.updated.verificado = adminPersistenceStore.isUserVerifiedSync(
                validated.updated.user_id
              );
              const isResubmitOrFixingRejected =
                existing.status_publicacao === 'reprovado' || req.body?.resubmit_for_review === true;
              if (isResubmitOrFixingRejected) {
                const qEval = evaluateListingAutoQuality(validated.updated);
                validated.updated.alerta_preco_irreal = qEval.alertaPrecoIrreal;
                if (!qEval.approvedForReview) {
                  validated.updated.status_publicacao = 'reprovado';
                  validated.updated.status = 'Reprovado';
                  validated.updated.motivos_reprovacao = qEval.reasons;
                  validated.updated.motivo_reprovacao = qEval.summary;
                } else {
                  validated.updated.status_publicacao = 'pendente';
                  validated.updated.status = 'Pendente';
                  validated.updated.motivos_reprovacao = undefined;
                  validated.updated.motivo_reprovacao = undefined;
                }
              }
            } else if (
              validated.updated.status_publicacao === 'aprovado' &&
              existing.status_publicacao !== 'aprovado' &&
              req.body?.destaque === undefined
            ) {
              validated.updated.destaque = targetAutoFeature;
            }
            const updatedQuality = evaluateQualityScore(validated.updated);
            validated.updated.quality_score = updatedQuality.score;
            validated.updated.quality_band = updatedQuality.band;
            validated.updated.quality_suggestions = updatedQuality.suggestions;
            validated.updated.confirmado_em = validated.updated.updated_at;
            validated.updated.aviso_confirmacao_enviado_em = undefined;
            validated.updated.prioridade_reduzida = false;
            validated.updated.alerta_preco_irreal = isUnrealisticPriceBelowFipe(
              validated.updated.preco,
              validated.updated.preco_fipe
            );

            const row = buildSupabaseListingRow(validated.updated, {
              tableName: resolved.table,
              knownColumns: schemaInfo.columns,
              fallbackOwnerUuid: String(
                (currentQuery.data as Record<string, unknown>).user_id || schemaInfo.sampleUserId || ''
              ),
            });
            delete row.id;
            delete row.created_at;

            const { error: updateErr } = await cfg.client
              .from(resolved.table)
              .update(row)
              .eq('id', dbListingId);

            if (updateErr) {
              return res.status(502).json({
                ok: false,
                storage: 'supabase',
                error: `Erro ao atualizar anúncio no Supabase: ${updateErr.message}`,
              });
            }

            if (req.body && req.body.imagens !== undefined) {
              const ownerUuid = String(
                (currentQuery.data as Record<string, unknown>).user_id || schemaInfo.sampleUserId || ''
              );
              await syncSupabaseListingImages(cfg, dbListingId, validated.updated.imagens, ownerUuid);
            }

            // Persist any extended fields (e.g. reservado/verificado if not a dedicated column in legacy table) in local overlay
            localStore.upserted[validated.updated.id] = validated.updated;
            localStore.deletedIds = localStore.deletedIds.filter(
              (id) => id !== validated.updated.id && id !== dbListingId
            );
            await writeLocalListingsStore(localStore);

            catalogSwrCache.invalidateAll();
            if (
              auth.role === 'admin' &&
              existing.status_publicacao !== validated.updated.status_publicacao
            ) {
              await adminPersistenceStore.appendAuditLog({
                actor_id: auth.uid,
                actor_email: auth.email,
                actor_role: auth.role,
                acao:
                  validated.updated.status_publicacao === 'aprovado'
                    ? 'APROVACAO_ANUNCIO'
                    : validated.updated.status_publicacao === 'reprovado'
                      ? 'REPROVACAO_ANUNCIO'
                      : 'MODERACAO_ANUNCIO',
                recurso: `listing:${validated.updated.id}`,
                detalhes:
                  validated.updated.status_publicacao === 'reprovado'
                    ? `Anúncio "${validated.updated.titulo}" reprovado — Motivo: ${validated.updated.motivo_reprovacao || 'não informado'}.`
                    : `Anúncio "${validated.updated.titulo}" alterado para ${validated.updated.status_publicacao}.`,
              });
            }
            if (
              validated.updated.status_publicacao === 'aprovado' &&
              (existing.status_publicacao !== 'aprovado' ||
                (validated.updated.repasse && validated.updated.abaixo_fipe))
            ) {
              await triggerListingWorkflowNotifications('approved', validated.updated, req);
            }
            return res.json({
              ok: true,
              storage: 'supabase',
              table: resolved.table,
              listing: validated.updated,
              message: `Anúncio atualizado no Supabase (${resolved.table})!`,
            });
          }
        }
      } catch (err: any) {
        return res.status(502).json({
          ok: false,
          storage: 'supabase',
          error: err?.message || 'Erro ao atualizar anúncio no Supabase.',
        });
      }
    }

    try {
      const merged = mergeCatalogWithLocalListings(INITIAL_TRUCKS, localStore);
      const existing =
        localEntry ||
        merged.find((t) => t.id === listingId || stripSupabaseIdPrefix(t.id) === dbListingId);
      if (!existing) {
        return res.status(404).json({ ok: false, error: 'Anúncio não encontrado.' });
      }
      if (auth.role !== 'admin' && existing.user_id !== auth.uid) {
        return res.status(403).json({
          ok: false,
          error: 'Você não tem permissão para editar este anúncio.',
        });
      }

      const validated = validateUpdateListingPayload(req.body, existing, auth);
      if (!validated.ok) {
        return res.status(400).json({ ok: false, error: validated.error });
      }

      const patchDup = detectDuplicateListing(validated.updated, merged, existing.id);
      if (patchDup.shouldBlock && auth.role !== 'admin') {
        return res.status(409).json({
          ok: false,
          code: 'DUPLICATE_LISTING',
          duplicateOfId: patchDup.matchedListingId,
          duplicateOfTitle: patchDup.matchedListingTitle,
          error: patchDup.reason || 'Alteração gera duplicidade com outro anúncio seu ativo.',
        });
      }
      if (patchDup.isDuplicate && !patchDup.sameOwner) {
        validated.updated.possivel_duplicado = true;
        validated.updated.duplicado_referencia_id = patchDup.matchedListingId;
        validated.updated.duplicado_motivo = patchDup.reason;
      }

      const targetOwnerRole = resolveOwnerRole(validated.updated.user_id, auth.role);
      const targetAutoFeature = await adminPersistenceStore.shouldAutoFeatureForUser(
        validated.updated.user_id,
        targetOwnerRole
      );
      if (auth.role !== 'admin') {
        validated.updated.destaque = targetAutoFeature;
        validated.updated.verificado = adminPersistenceStore.isUserVerifiedSync(
          validated.updated.user_id
        );
        const isResubmitOrFixingRejected =
          existing.status_publicacao === 'reprovado' || req.body?.resubmit_for_review === true;
        if (isResubmitOrFixingRejected) {
          const qEval = evaluateListingAutoQuality(validated.updated);
          validated.updated.alerta_preco_irreal = qEval.alertaPrecoIrreal;
          if (!qEval.approvedForReview) {
            validated.updated.status_publicacao = 'reprovado';
            validated.updated.status = 'Reprovado';
            validated.updated.motivos_reprovacao = qEval.reasons;
            validated.updated.motivo_reprovacao = qEval.summary;
          } else {
            validated.updated.status_publicacao = 'pendente';
            validated.updated.status = 'Pendente';
            validated.updated.motivos_reprovacao = undefined;
            validated.updated.motivo_reprovacao = undefined;
          }
        }
      } else if (
        validated.updated.status_publicacao === 'aprovado' &&
        existing.status_publicacao !== 'aprovado' &&
        req.body?.destaque === undefined
      ) {
        validated.updated.destaque = targetAutoFeature;
      }
      const updatedQuality = evaluateQualityScore(validated.updated);
      validated.updated.quality_score = updatedQuality.score;
      validated.updated.quality_band = updatedQuality.band;
      validated.updated.quality_suggestions = updatedQuality.suggestions;
      validated.updated.confirmado_em = validated.updated.updated_at;
      validated.updated.aviso_confirmacao_enviado_em = undefined;
      validated.updated.prioridade_reduzida = false;
      validated.updated.alerta_preco_irreal = isUnrealisticPriceBelowFipe(
        validated.updated.preco,
        validated.updated.preco_fipe
      );

      localStore.upserted[existing.id] = validated.updated;
      localStore.deletedIds = localStore.deletedIds.filter((id) => id !== existing.id);
      await writeLocalListingsStore(localStore);
      catalogSwrCache.invalidateAll();

      const updatedElig = validateTruckDistributionEligibility(validated.updated, {
        uid: auth.uid,
        role: 'admin',
      });
      if (!updatedElig.ok && cancelUnavailableTruckTasksHook) {
        await cancelUnavailableTruckTasksHook(existing.id, updatedElig.error).catch(() => undefined);
      }

      if (
        auth.role === 'admin' &&
        existing.status_publicacao !== validated.updated.status_publicacao
      ) {
        await adminPersistenceStore.appendAuditLog({
          actor_id: auth.uid,
          actor_email: auth.email,
          actor_role: auth.role,
          acao:
            validated.updated.status_publicacao === 'aprovado'
              ? 'APROVACAO_ANUNCIO'
              : validated.updated.status_publicacao === 'reprovado'
                ? 'REPROVACAO_ANUNCIO'
                : 'MODERACAO_ANUNCIO',
          recurso: `listing:${existing.id}`,
          detalhes:
            validated.updated.status_publicacao === 'reprovado'
              ? `Anúncio "${validated.updated.titulo}" reprovado — Motivo: ${validated.updated.motivo_reprovacao || 'não informado'}.`
              : `Anúncio "${validated.updated.titulo}" alterado para ${validated.updated.status_publicacao}.`,
        });
      }

      if (
        validated.updated.status_publicacao === 'aprovado' &&
        (existing.status_publicacao !== 'aprovado' ||
          (validated.updated.repasse && validated.updated.abaixo_fipe))
      ) {
        await triggerListingWorkflowNotifications('approved', validated.updated, req);
      }

      return res.json({
        ok: true,
        storage: 'local-server',
        listing: validated.updated,
        message: 'Anúncio atualizado no banco local do servidor.',
      });
    } catch (err: any) {
      return res.status(500).json({
        ok: false,
        error: err?.message || 'Erro ao atualizar anúncio localmente.',
      });
    }
  });

  // DELETE /api/listings/:id — Permanently delete listing (Supabase primary DB + local tombstone)
  app.delete('/api/listings/:id', requireRoles('comprador', 'vendedor', 'revenda', 'admin'), async (req, res) => {
    const auth = verifySessionFromRequest(req);
    if (!auth) {
      return res.status(401).json({ ok: false, error: 'Sessão inválida ou expirada.' });
    }

    const listingId = typeof req.params.id === 'string' ? req.params.id.trim() : '';
    if (!isValidListingId(listingId)) {
      return res.status(400).json({ ok: false, error: 'Identificador do anúncio inválido.' });
    }
    const dbListingId = stripSupabaseIdPrefix(listingId);
    const localStore = await readLocalListingsStore();
    const localEntry = localStore.upserted[listingId] || localStore.upserted[`sb-${dbListingId}`];
    const cfg = getServerSupabaseConfig();

    if (cfg.configured && cfg.client && isUuidString(dbListingId)) {
      try {
        const resolved = await resolveSupabaseTable(
          cfg.client,
          undefined,
          cfg.defaultListingsTable,
          DEFAULT_LISTING_TABLE_CANDIDATES
        );
        if (resolved) {
          const currentQuery = await cfg.client
            .from(resolved.table)
            .select('id, user_id')
            .eq('id', dbListingId)
            .maybeSingle();

          if (!currentQuery.error && currentQuery.data) {
            const dbOwnerId = String((currentQuery.data as Record<string, unknown>).user_id || '');
            const effectiveOwnerId = localEntry?.user_id || dbOwnerId;
            if (auth.role !== 'admin' && effectiveOwnerId !== auth.uid && dbOwnerId !== auth.uid) {
              return res.status(403).json({
                ok: false,
                error: 'Você não tem permissão para excluir este anúncio.',
              });
            }

            await syncSupabaseListingImages(cfg, dbListingId, []);
            const { error: delErr } = await cfg.client
              .from(resolved.table)
              .delete()
              .eq('id', dbListingId);

            if (delErr) {
              return res.status(502).json({
                ok: false,
                storage: 'supabase',
                error: `Erro ao excluir anúncio no Supabase: ${delErr.message}`,
              });
            }

            delete localStore.upserted[listingId];
            delete localStore.upserted[`sb-${dbListingId}`];
            localStore.deletedIds = localStore.deletedIds.filter(
              (id) => id !== listingId && id !== `sb-${dbListingId}` && id !== dbListingId
            );
            await writeLocalListingsStore(localStore);

            catalogSwrCache.invalidateAll();
            await adminPersistenceStore.appendAuditLog({
              actor_id: auth.uid,
              actor_email: auth.email,
              actor_role: auth.role,
              acao: 'EXCLUSAO_ANUNCIO',
              recurso: `listing:${listingId}`,
              detalhes: `Anúncio ${listingId} excluído do Supabase (${resolved.table}).`,
            });
            return res.json({
              ok: true,
              id: listingId,
              storage: 'supabase',
              table: resolved.table,
              message: `Anúncio excluído do Supabase (${resolved.table}) com sucesso!`,
            });
          }
        }
      } catch (err: any) {
        return res.status(502).json({
          ok: false,
          storage: 'supabase',
          error: err?.message || 'Erro ao excluir anúncio no Supabase.',
        });
      }
    }

    try {
      const merged = mergeCatalogWithLocalListings(INITIAL_TRUCKS, localStore);
      const existing =
        localEntry ||
        merged.find((t) => t.id === listingId || stripSupabaseIdPrefix(t.id) === dbListingId);
      if (!existing) {
        return res.status(404).json({ ok: false, error: 'Anúncio não encontrado.' });
      }
      if (auth.role !== 'admin' && existing.user_id !== auth.uid) {
        return res.status(403).json({
          ok: false,
          error: 'Você não tem permissão para excluir este anúncio.',
        });
      }

      delete localStore.upserted[listingId];
      delete localStore.upserted[existing.id];
      if (!localStore.deletedIds.includes(existing.id)) {
        localStore.deletedIds.push(existing.id);
      }
      await writeLocalListingsStore(localStore);
      catalogSwrCache.invalidateAll();
      await adminPersistenceStore.appendAuditLog({
        actor_id: auth.uid,
        actor_email: auth.email,
        actor_role: auth.role,
        acao: 'EXCLUSAO_ANUNCIO',
        recurso: `listing:${existing.id}`,
        detalhes: `Anúncio "${existing.titulo}" (${existing.id}) excluído do banco local do servidor.`,
      });

      return res.json({
        ok: true,
        id: existing.id,
        storage: 'local-server',
        message: 'Anúncio excluído do banco local do servidor.',
      });
    } catch (err: any) {
      return res.status(500).json({
        ok: false,
        error: err?.message || 'Erro ao excluir anúncio localmente.',
      });
    }
  });

  app.post('/api/listings/sync', requireRoles('comprador', 'vendedor', 'revenda', 'admin'), async (req, res) => {
    const rawTruck = req.body?.truck as Partial<TruckItem> | undefined;
    if (!rawTruck || !rawTruck.id || !isValidListingId(rawTruck.id) || !rawTruck.titulo) {
      return res.status(400).json({ error: 'Dados do anúncio inválidos para sincronização.' });
    }
    const auth = verifySessionFromRequest(req);
    if (!auth || (auth.role !== 'admin' && rawTruck.user_id && rawTruck.user_id !== auth.uid)) {
      return res.status(auth ? 403 : 401).json({
        error: auth ? 'Você só pode sincronizar anúncios da sua própria conta.' : 'Sessão inválida.',
      });
    }

    const dbListingId = stripSupabaseIdPrefix(rawTruck.id);
    const localStore = await readLocalListingsStore();
    const existingLocal = localStore.upserted[rawTruck.id] || localStore.upserted[`sb-${dbListingId}`];
    if (existingLocal && auth.role !== 'admin' && existingLocal.user_id !== auth.uid) {
      return res.status(403).json({ error: 'Você só pode sincronizar anúncios da sua própria conta.' });
    }

    const sanitizedResult = existingLocal
      ? validateUpdateListingPayload(rawTruck, existingLocal, auth)
      : validateCreateListingPayload(rawTruck, auth);
    if (!sanitizedResult.ok) {
      return res.status(400).json({ error: sanitizedResult.error });
    }
    const safeTruck = 'updated' in sanitizedResult ? sanitizedResult.updated : sanitizedResult.truck;

    const cfg = getServerSupabaseConfig();
    if (!cfg.configured || !cfg.client) {
      return res.json({
        synced: false,
        mode: 'development',
        message: 'Em desenvolvimento: anúncio salvo localmente. Conecte o Supabase para sincronizar no banco oficial.',
      });
    }

    try {
      const resolved = await resolveSupabaseTable(
        cfg.client,
        undefined,
        cfg.defaultListingsTable,
        DEFAULT_LISTING_TABLE_CANDIDATES
      );
      if (!resolved) {
        return res.json({
          synced: false,
          mode: 'schema-pending',
          message: 'Tabela public.anuncios não encontrada no Supabase. Execute o script SQL no Admin Técnico.',
        });
      }

      const schemaInfo = await inspectSupabaseListingTableSchema(cfg.client, resolved.table);
      let effectiveTruck = safeTruck;
      if (isUuidString(dbListingId)) {
        const currentDb = await cfg.client
          .from(resolved.table)
          .select('*')
          .eq('id', dbListingId)
          .maybeSingle();
        if (!currentDb.error && currentDb.data) {
          const mapped = mapSupabaseRowToTruckItem(currentDb.data as Record<string, unknown>, null, 0);
          if (auth.role !== 'admin' && mapped.user_id !== auth.uid) {
            return res.status(403).json({ error: 'Você só pode sincronizar anúncios da sua própria conta.' });
          }
          const revalidated = validateUpdateListingPayload(rawTruck, mapped, auth);
          if (!revalidated.ok) {
            return res.status(400).json({ error: revalidated.error });
          }
          effectiveTruck = revalidated.updated;
        }
      }

      const row = buildSupabaseListingRow(effectiveTruck, {
        tableName: resolved.table,
        knownColumns: schemaInfo.columns,
        fallbackOwnerUuid: schemaInfo.sampleUserId,
      });

      const { error } = await cfg.client.from(resolved.table).upsert(row, { onConflict: 'id' });

      if (error) {
        return res.status(502).json({ synced: false, error: error.message });
      }

      catalogSwrCache.invalidateAll();

      return res.json({
        synced: true,
        table: resolved.table,
        listing: effectiveTruck,
        message: 'Anúncio sincronizado com o banco Supabase!',
      });
    } catch (err: any) {
      return res.status(500).json({ synced: false, error: err?.message || 'Erro ao sincronizar anúncio.' });
    }
  });

  // ============================================================================
  // MASS BROADCAST & PROMOTION ENGINE (/api/broadcast/*)
  // Real server persistence + Supabase contact extraction + Email/WhatsApp dispatch
  // ============================================================================
  interface BroadcastLocalStore {
    campaigns: BroadcastCampaign[];
    globalBanner: GlobalBannerConfig | null;
    adSenseConfig: AdSenseSettings | null;
    siteSettings: SiteSettings | null;
  }

  const BROADCAST_DATA_DIR = path.resolve(__dirname, 'data');
  const BROADCAST_STORE_FILE = path.resolve(BROADCAST_DATA_DIR, 'broadcast-store.json');
  const SITE_ASSETS_DIR = path.resolve(BROADCAST_DATA_DIR, 'site-assets');
  const isStorePathSafe =
    BROADCAST_STORE_FILE.startsWith(__dirname + path.sep) &&
    path.dirname(BROADCAST_STORE_FILE) === BROADCAST_DATA_DIR;

  let cachedBroadcastStore: BroadcastLocalStore | null = null;

  function cloneBroadcastStore(store: BroadcastLocalStore): BroadcastLocalStore {
    return {
      campaigns: [...store.campaigns],
      globalBanner: store.globalBanner ? { ...store.globalBanner } : null,
      adSenseConfig: store.adSenseConfig ? { ...store.adSenseConfig } : null,
      siteSettings: store.siteSettings ? { ...store.siteSettings } : null,
    };
  }

  async function readBroadcastStore(): Promise<BroadcastLocalStore> {
    if (!isStorePathSafe) {
      return { campaigns: [], globalBanner: null, adSenseConfig: null, siteSettings: null };
    }
    if (cachedBroadcastStore) {
      return cloneBroadcastStore(cachedBroadcastStore);
    }
    try {
      const raw = await fs.readFile(BROADCAST_STORE_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<BroadcastLocalStore>;
      const parsedAdSense =
        parsed.adSenseConfig && typeof parsed.adSenseConfig === 'object'
          ? validateAdSenseSettings(parsed.adSenseConfig)
          : null;
      const parsedSiteSettings =
        parsed.siteSettings && typeof parsed.siteSettings === 'object'
          ? validateSiteSettingsInput(parsed.siteSettings, DEFAULT_SITE_SETTINGS)
          : null;
      cachedBroadcastStore = {
        campaigns: Array.isArray(parsed.campaigns) ? parsed.campaigns.slice(0, 100) : [],
        globalBanner:
          parsed.globalBanner && typeof parsed.globalBanner === 'object'
            ? (parsed.globalBanner as GlobalBannerConfig)
            : null,
        adSenseConfig: parsedAdSense && parsedAdSense.ok ? parsedAdSense.value : null,
        siteSettings:
          parsedSiteSettings && parsedSiteSettings.ok ? parsedSiteSettings.value : null,
      };
      return cloneBroadcastStore(cachedBroadcastStore);
    } catch {
      cachedBroadcastStore = { campaigns: [], globalBanner: null, adSenseConfig: null, siteSettings: null };
      return cloneBroadcastStore(cachedBroadcastStore);
    }
  }

  async function writeBroadcastStore(store: BroadcastLocalStore): Promise<void> {
    if (!isStorePathSafe) return;
    await fs.mkdir(BROADCAST_DATA_DIR, { recursive: true });
    const normalizedStore: BroadcastLocalStore = {
      campaigns: store.campaigns.slice(0, 100),
      globalBanner: store.globalBanner,
      adSenseConfig: store.adSenseConfig,
      siteSettings: store.siteSettings,
    };
    const tmpFile = path.resolve(
      BROADCAST_DATA_DIR,
      `broadcast-store.${process.pid}.${Date.now()}.tmp`
    );
    if (!tmpFile.startsWith(BROADCAST_DATA_DIR + path.sep)) return;
    await fs.writeFile(tmpFile, JSON.stringify(normalizedStore, null, 2), 'utf8');
    await fs.rename(tmpFile, BROADCAST_STORE_FILE);
    cachedBroadcastStore = cloneBroadcastStore(normalizedStore);
  }

  function getBroadcastProvidersConfig() {
    const resendApiKey = (process.env.RESEND_API_KEY || '').trim();
    const resendFromEmail =
      (process.env.RESEND_FROM_EMAIL || '').trim() || 'ofertas@caminhoesavenda.com';
    const waCloudToken = (process.env.WHATSAPP_CLOUD_TOKEN || '').trim();
    const waPhoneNumberId = (process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim();
    const waWebhookRaw = (process.env.WHATSAPP_WEBHOOK_URL || '').trim();
    const waWebhookValidated = waWebhookRaw ? validateWebhookHttpsUrl(waWebhookRaw) : null;
    const waWebhookUrl = waWebhookValidated && waWebhookValidated.ok ? waWebhookValidated.url : '';
    const waWebhookSecret = (process.env.WHATSAPP_WEBHOOK_SECRET || '').trim();

    const emailConfigured = resendApiKey.length > 0;
    const waMetaConfigured = waCloudToken.length > 0 && waPhoneNumberId.length > 0;
    const waWebhookConfigured = waWebhookUrl.length > 0;

    return {
      resendApiKey,
      resendFromEmail,
      emailConfigured,
      waCloudToken,
      waPhoneNumberId,
      waMetaConfigured,
      waWebhookUrl,
      waWebhookSecret,
      waWebhookConfigured,
      waProvider: (waMetaConfigured
        ? 'meta-cloud'
        : waWebhookConfigured
          ? 'webhook'
          : 'assisted') as 'meta-cloud' | 'webhook' | 'assisted',
    };
  }

  app.get('/api/broadcast/providers', requireBroadcastUser, async (req, res) => {
    const auth = verifySessionToken(req.headers.authorization || undefined);
    const isAdmin = auth?.role === 'admin';
    if (!isAdmin) {
      return res.json({
        email: {
          configured: false,
          provider: 'assisted',
        },
        whatsapp: {
          configured: false,
          provider: 'assisted',
        },
        persistence: {
          serverStore: isStorePathSafe,
          supabaseConfigured: false,
          supabaseCampaignsTable: null,
        },
      });
    }

    const cfg = getServerSupabaseConfig();
    const providers = getBroadcastProvidersConfig();
    let supabaseCampaignsTable: string | null = null;

    if (cfg.configured && cfg.client) {
      try {
        const tables = await discoverSupabasePublicTables(cfg);
        const match = tables.find(
          (t) => t.name === 'campanhas_divulgacao' || t.name === 'broadcast_campaigns'
        );
        if (match) supabaseCampaignsTable = match.name;
      } catch {
        // Optional discovery
      }
    }

    return res.json({
      email: {
        configured: providers.emailConfigured,
        provider: providers.emailConfigured ? 'resend' : 'assisted',
        fromEmail: providers.emailConfigured ? providers.resendFromEmail : undefined,
      },
      whatsapp: {
        configured: providers.waMetaConfigured || providers.waWebhookConfigured,
        provider: providers.waProvider,
      },
      persistence: {
        serverStore: isStorePathSafe,
        supabaseConfigured: cfg.configured,
        supabaseCampaignsTable,
      },
    });
  });

  app.get('/api/broadcast/state', requireBroadcastUser, async (req, res) => {
    const auth = verifySessionToken(req.headers.authorization || undefined);
    const isAdmin = auth?.role === 'admin';
    const localStore = await readBroadcastStore();
    const cfg = getServerSupabaseConfig();
    let campaigns = localStore.campaigns;
    let source: 'supabase' | 'server-store' = 'server-store';

    if (isAdmin && cfg.configured && cfg.client) {
      try {
        const tables = await discoverSupabasePublicTables(cfg);
        const campTable = tables.find(
          (t) => t.name === 'campanhas_divulgacao' || t.name === 'broadcast_campaigns'
        );
        if (campTable) {
          const { data, error } = await cfg.client
            .from(campTable.name)
            .select('*')
            .order('created_at', { ascending: false })
            .limit(80);
          if (!error && Array.isArray(data) && data.length > 0) {
            const seen = new Set<string>();
            const merged: BroadcastCampaign[] = [];
            for (const row of data) {
              const v = validateCampaignInput(row);
              if (v.ok && !seen.has(v.value.id)) {
                seen.add(v.value.id);
                merged.push(v.value);
              }
            }
            for (const c of localStore.campaigns) {
              if (!seen.has(c.id)) {
                seen.add(c.id);
                merged.push(c);
              }
            }
            campaigns = merged.slice(0, 100);
            source = 'supabase';
          }
        }
      } catch {
        // Fall back seamlessly to local server store
      }
    }

    if (!isAdmin) {
      campaigns = campaigns.filter((c) => Boolean(auth?.uid && c.owner_user_id === auth.uid));
    }

    let adSenseConfig = isAdmin ? localStore.adSenseConfig : null;
    if (isAdmin && !adSenseConfig && cfg.configured && cfg.client) {
      try {
        const tables = await discoverSupabasePublicTables(cfg);
        const cfgTable = tables.find((t) => t.name === 'portal_config');
        if (cfgTable) {
          const { data } = await cfg.client
            .from(cfgTable.name)
            .select('value')
            .eq('key', 'adsense_config')
            .maybeSingle();
          if (data?.value) {
            const v = validateAdSenseSettings(data.value);
            if (v.ok) adSenseConfig = v.value;
          }
        }
      } catch {
        // Optional Supabase portal_config hydration
      }
    }

    return res.json({
      campaigns,
      globalBanner: localStore.globalBanner,
      ...(isAdmin ? { adSenseConfig } : {}),
      source,
    });
  });

  app.post('/api/broadcast/campaigns', requireBroadcastUser, async (req, res) => {
    const auth = verifySessionToken(req.headers.authorization || undefined);
    if (!auth) {
      return res.status(401).json({ error: 'Sessão expirada ou não autenticada.' });
    }
    const isAdmin = auth.role === 'admin';
    const validated = validateCampaignInput(req.body);
    if (!validated.ok) {
      return res.status(400).json({ error: validated.error });
    }

    if (!isAdmin && validated.value.canal === 'portal') {
      return res.status(403).json({ error: 'Apenas administradores podem registrar campanhas globais do portal.' });
    }

    const campaign: BroadcastCampaign = {
      ...validated.value,
      owner_user_id: auth.uid,
      segmento: isAdmin ? validated.value.segmento : 'personalizada',
    };

    try {
      const store = await readBroadcastStore();
      store.campaigns = [
        campaign,
        ...store.campaigns.filter((c) => c.id !== campaign.id),
      ].slice(0, 100);
      await writeBroadcastStore(store);

      let syncedToSupabase = false;
      const cfg = getServerSupabaseConfig();
      if (isAdmin && cfg.configured && cfg.client) {
        try {
          const tables = await discoverSupabasePublicTables(cfg);
          const campTable = tables.find(
            (t) => t.name === 'campanhas_divulgacao' || t.name === 'broadcast_campaigns'
          );
          if (campTable) {
            const { owner_user_id: _owner, ...supabasePayload } = campaign;
            const { error } = await cfg.client
              .from(campTable.name)
              .upsert(supabasePayload, { onConflict: 'id' });
            if (!error) syncedToSupabase = true;
          }
        } catch {
          // Best-effort Supabase mirror
        }
      }

      return res.status(201).json({ ok: true, campaign, syncedToSupabase });
    } catch (err: any) {
      return res.status(500).json({
        error: err?.message || 'Erro ao salvar campanha no servidor.',
      });
    }
  });

  app.delete('/api/broadcast/campaigns/:id', requireBroadcastUser, async (req, res) => {
    const auth = verifySessionToken(req.headers.authorization || undefined);
    if (!auth) {
      return res.status(401).json({ error: 'Sessão expirada ou não autenticada.' });
    }
    const isAdmin = auth.role === 'admin';
    const rawId = typeof req.params.id === 'string' ? req.params.id.trim() : '';
    if (!/^[a-zA-Z0-9_-]{3,80}$/.test(rawId)) {
      return res.status(400).json({ error: 'ID de campanha inválido.' });
    }

    try {
      const store = await readBroadcastStore();
      const target = store.campaigns.find((c) => c.id === rawId);
      if (!isAdmin) {
        if (!target) {
          return res.status(404).json({ error: 'Campanha não encontrada.' });
        }
        if (target.owner_user_id !== auth.uid) {
          return res.status(403).json({ error: 'Você só pode excluir campanhas criadas pela sua conta.' });
        }
      }

      store.campaigns = store.campaigns.filter((c) => c.id !== rawId);
      await writeBroadcastStore(store);

      const cfg = getServerSupabaseConfig();
      if (isAdmin && cfg.configured && cfg.client) {
        try {
          const tables = await discoverSupabasePublicTables(cfg);
          const campTable = tables.find(
            (t) => t.name === 'campanhas_divulgacao' || t.name === 'broadcast_campaigns'
          );
          if (campTable) {
            await cfg.client.from(campTable.name).delete().eq('id', rawId);
          }
        } catch {
          // Best-effort
        }
      }

      return res.json({ ok: true, id: rawId });
    } catch (err: any) {
      return res.status(500).json({
        error: err?.message || 'Erro ao remover campanha.',
      });
    }
  });

  app.get('/api/broadcast/banner', async (_req, res) => {
    try {
      const store = await readBroadcastStore();
      let globalBanner = store.globalBanner ?? null;

      if (!globalBanner) {
        const cfg = getServerSupabaseConfig();
        if (cfg.configured && cfg.client) {
          try {
            const tables = await discoverSupabasePublicTables(cfg);
            const cfgTable = tables.find((t) => t.name === 'portal_config');
            if (cfgTable) {
              const { data } = await cfg.client
                .from(cfgTable.name)
                .select('value')
                .eq('key', 'global_banner')
                .maybeSingle();
              if (data?.value) {
                const validated = validateGlobalBannerInput(data.value);
                if (validated.ok) {
                  globalBanner = validated.value;
                }
              }
            }
          } catch {
            // Best-effort fallback to local server store
          }
        }
      }

      res.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=120');
      return res.json({ ok: true, globalBanner });
    } catch (err: any) {
      return res.status(500).json({
        ok: false,
        error: err?.message || 'Erro ao ler faixa promocional.',
      });
    }
  });

  app.put('/api/broadcast/banner', requireAdmin, async (req, res) => {
    const validated = validateGlobalBannerInput(req.body);
    if (!validated.ok) {
      return res.status(400).json({ error: validated.error });
    }
    const banner = validated.value;

    try {
      const store = await readBroadcastStore();
      store.globalBanner = banner;
      await writeBroadcastStore(store);

      let syncedToSupabase = false;
      const cfg = getServerSupabaseConfig();
      if (cfg.configured && cfg.client) {
        try {
          const tables = await discoverSupabasePublicTables(cfg);
          const cfgTable = tables.find((t) => t.name === 'portal_config');
          if (cfgTable) {
            const { error } = await cfg.client
              .from(cfgTable.name)
              .upsert(
                { key: 'global_banner', value: banner, updated_at: banner.updated_at },
                { onConflict: 'key' }
              );
            if (!error) syncedToSupabase = true;
          }
        } catch {
          // Best-effort
        }
      }

      return res.json({ ok: true, globalBanner: banner, syncedToSupabase });
    } catch (err: any) {
      return res.status(500).json({
        error: err?.message || 'Erro ao salvar faixa promocional.',
      });
    }
  });

  app.get('/api/adsense/config', async (_req, res) => {
    try {
      const store = await readBroadcastStore();
      res.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=120');
      return res.json({ ok: true, adSenseConfig: store.adSenseConfig });
    } catch (err: any) {
      return res.status(500).json({
        ok: false,
        error: err?.message || 'Erro ao ler configuração do Google AdSense.',
      });
    }
  });

  app.put('/api/adsense/config', requireAdmin, async (req, res) => {
    const validated = validateAdSenseSettings(req.body);
    if (!validated.ok) {
      return res.status(400).json({ error: validated.error });
    }
    const adSenseConfig = validated.value;

    try {
      const store = await readBroadcastStore();
      const prevSponsorsById = new Map(
        (store.adSenseConfig?.directSponsors || []).map((s) => [s.id, s])
      );
      if (Array.isArray(adSenseConfig.directSponsors)) {
        adSenseConfig.directSponsors = adSenseConfig.directSponsors.map((sponsor) => {
          const prev = prevSponsorsById.get(sponsor.id);
          if (!prev) return sponsor;
          return {
            ...sponsor,
            impressoes: Math.max(prev.impressoes || 0, sponsor.impressoes || 0),
            cliques: Math.max(prev.cliques || 0, sponsor.cliques || 0),
          };
        });
      }
      store.adSenseConfig = adSenseConfig;
      await writeBroadcastStore(store);

      let syncedToSupabase = false;
      const cfg = getServerSupabaseConfig();
      if (cfg.configured && cfg.client) {
        try {
          const tables = await discoverSupabasePublicTables(cfg);
          const cfgTable = tables.find((t) => t.name === 'portal_config');
          if (cfgTable) {
            const { error } = await cfg.client
              .from(cfgTable.name)
              .upsert(
                { key: 'adsense_config', value: adSenseConfig, updated_at: adSenseConfig.updated_at },
                { onConflict: 'key' }
              );
            if (!error) syncedToSupabase = true;
          }
        } catch {
          // Best-effort Supabase mirror
        }
      }

      return res.json({ ok: true, adSenseConfig, syncedToSupabase });
    } catch (err: any) {
      return res.status(500).json({
        error: err?.message || 'Erro ao salvar configuração do Google AdSense.',
      });
    }
  });

  // ============================================================================
  // SITE APPEARANCE, HERO COVER & ICON PACKS (/api/site-settings*)
  // ============================================================================
  app.get('/api/site-settings', async (_req, res) => {
    try {
      const store = await readBroadcastStore();
      let siteSettings: SiteSettings = store.siteSettings || DEFAULT_SITE_SETTINGS;
      let source: 'supabase' | 'server-store' | 'default' = store.siteSettings
        ? 'server-store'
        : 'default';
      let supabaseTableReady = false;
      let supabaseBucketReady = false;

      const cfg = getServerSupabaseConfig();
      if (cfg.configured && cfg.client) {
        try {
          const tables = await discoverSupabasePublicTables(cfg);
          const cfgTable = tables.find((t) => t.name === 'portal_config');
          if (cfgTable) {
            supabaseTableReady = true;
            const { data } = await cfg.client
              .from(cfgTable.name)
              .select('value')
              .eq('key', 'site_settings')
              .maybeSingle();
            if (data?.value && typeof data.value === 'object') {
              const validated = validateSiteSettingsInput(data.value, DEFAULT_SITE_SETTINGS);
              if (validated.ok) {
                siteSettings = validated.value;
                source = 'supabase';
              }
            }
          }
        } catch {
          // Fallback silently to local store
        }
        try {
          const { data: buckets } = await cfg.client.storage.listBuckets();
          if (Array.isArray(buckets) && buckets.some((b) => b.id === 'site-assets' || b.name === 'site-assets')) {
            supabaseBucketReady = true;
          }
        } catch {
          // Storage check is best-effort
        }
      }

      res.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=120');
      return res.json({
        ok: true,
        siteSettings,
        source,
        supabaseConfigured: Boolean(cfg.configured && cfg.client),
        supabaseTableReady,
        supabaseBucketReady,
      });
    } catch (err: any) {
      return res.status(500).json({
        error: err?.message || 'Erro ao carregar configurações de aparência do site.',
      });
    }
  });

  app.put('/api/site-settings', requireAdmin, async (req, res) => {
    try {
      const store = await readBroadcastStore();
      const validated = validateSiteSettingsInput(
        req.body,
        store.siteSettings || DEFAULT_SITE_SETTINGS
      );
      if (!validated.ok) {
        return res.status(400).json({ error: validated.error });
      }
      const siteSettings = validated.value;
      store.siteSettings = siteSettings;
      await writeBroadcastStore(store);

      let syncedToSupabase = false;
      let supabaseWarning: string | undefined;
      const cfg = getServerSupabaseConfig();
      if (cfg.configured && cfg.client) {
        try {
          const tables = await discoverSupabasePublicTables(cfg);
          const cfgTable = tables.find((t) => t.name === 'portal_config');
          if (cfgTable) {
            const { error } = await cfg.client
              .from(cfgTable.name)
              .upsert(
                {
                  key: 'site_settings',
                  value: siteSettings,
                  updated_at: new Date().toISOString(),
                },
                { onConflict: 'key' }
              );
            if (!error) {
              syncedToSupabase = true;
            } else {
              supabaseWarning = `Tabela portal_config retornou erro: ${error.message}`;
            }
          } else {
            supabaseWarning =
              'Tabela public.portal_config ainda não foi criada no Supabase. Execute o SQL na aba Supabase.';
          }
        } catch (err: any) {
          supabaseWarning = err?.message || 'Falha ao sincronizar com Supabase.';
        }
      }

      return res.json({
        ok: true,
        siteSettings,
        syncedToSupabase,
        supabaseConfigured: Boolean(cfg.configured && cfg.client),
        warning: supabaseWarning,
      });
    } catch (err: any) {
      return res.status(500).json({
        error: err?.message || 'Erro ao salvar aparência do site.',
      });
    }
  });

  app.post('/api/site-settings/upload-asset', requireAdmin, async (req, res) => {
    const validated = validateUploadedImagePayload(req.body);
    if (!validated.ok) {
      return res.status(400).json({ error: validated.error });
    }
    const { mimeType, extension, buffer, folder } = validated.value;
    const filename = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${extension}`;
    const storagePath = `appearance/${folder}/${filename}`;

    const cfg = getServerSupabaseConfig();
    if (cfg.configured && cfg.client) {
      try {
        const { error: uploadError } = await cfg.client.storage
          .from('site-assets')
          .upload(storagePath, buffer, {
            contentType: mimeType,
            upsert: false,
            cacheControl: '31536000',
          });
        if (!uploadError) {
          const { data: publicUrlData } = cfg.client.storage
            .from('site-assets')
            .getPublicUrl(storagePath);
          if (publicUrlData?.publicUrl) {
            return res.json({
              ok: true,
              url: publicUrlData.publicUrl,
              storage: 'supabase',
              bucket: 'site-assets',
              path: storagePath,
            });
          }
        }
      } catch {
        // Fall through to local server asset storage with clear notice
      }
    }

    try {
      const targetDir = path.resolve(SITE_ASSETS_DIR, folder);
      if (!targetDir.startsWith(SITE_ASSETS_DIR + path.sep)) {
        return res.status(400).json({ error: 'Pasta de destino inválida.' });
      }
      await fs.mkdir(targetDir, { recursive: true });
      const targetFile = path.resolve(targetDir, filename);
      if (!targetFile.startsWith(targetDir + path.sep)) {
        return res.status(400).json({ error: 'Nome de arquivo inválido.' });
      }
      await fs.writeFile(targetFile, buffer);

      return res.json({
        ok: true,
        url: `/api/site-assets/${folder}/${filename}`,
        storage: 'server-local',
        warning:
          cfg.configured && cfg.client
            ? 'Bucket "site-assets" não disponível no Supabase Storage; imagem salva no servidor local.'
            : 'Supabase Storage não configurado; imagem salva no servidor local.',
      });
    } catch (err: any) {
      return res.status(500).json({
        error: err?.message || 'Erro ao gravar arquivo de imagem.',
      });
    }
  });

  app.get('/api/site-assets/:folder/:filename', async (req, res) => {
    const folder = typeof req.params.folder === 'string' ? req.params.folder.trim() : '';
    const filename = typeof req.params.filename === 'string' ? req.params.filename.trim() : '';
    if (folder !== 'covers' && folder !== 'icons') {
      return res.status(404).end();
    }
    if (!/^[a-z0-9-]+\.(png|jpg|webp)$/.test(filename)) {
      return res.status(404).end();
    }

    const targetDir = path.resolve(SITE_ASSETS_DIR, folder);
    const targetFile = path.resolve(targetDir, filename);
    if (!targetFile.startsWith(targetDir + path.sep)) {
      return res.status(403).end();
    }

    try {
      const bytes = await fs.readFile(targetFile);
      const ext = path.extname(filename).toLowerCase();
      const contentType =
        ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
      const etag = computeWeakEtag(bytes);
      res.setHeader('Content-Type', contentType);
      res.setHeader('ETag', etag);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      applyStaticCacheHeaders(res, `/api/site-assets/${folder}/${filename}`, {
        isProd: process.env.NODE_ENV === 'production',
      });
      if (req.headers['if-none-match'] === etag) {
        return res.status(304).end();
      }
      return res.send(bytes);
    } catch {
      return res.status(404).end();
    }
  });

  const sponsorEventCooldown = new Map<string, number>();

  app.post('/api/adsense/sponsors/:id/event', async (req, res) => {
    const rawId = typeof req.params?.id === 'string' ? req.params.id.trim() : '';
    const rawType = typeof req.body?.type === 'string' ? req.body.type.trim() : '';

    if (!/^[a-zA-Z0-9_-]{3,64}$/.test(rawId)) {
      return res.status(400).json({ ok: false, error: 'Identificador do patrocinador inválido.' });
    }
    if (rawType !== 'impression' && rawType !== 'click') {
      return res.status(400).json({ ok: false, error: 'Tipo de evento inválido.' });
    }

    const clientIp =
      (typeof req.headers['x-forwarded-for'] === 'string'
        ? req.headers['x-forwarded-for'].split(',')[0]?.trim()
        : req.socket?.remoteAddress) || 'unknown';
    const throttleKey = `${clientIp}:${rawId}:${rawType}`;
    const nowMs = Date.now();
    const lastMs = sponsorEventCooldown.get(throttleKey) || 0;
    if (nowMs - lastMs < 1500) {
      return res.json({ ok: true, throttled: true });
    }
    sponsorEventCooldown.set(throttleKey, nowMs);
    if (sponsorEventCooldown.size > 2000) {
      for (const [key, ts] of sponsorEventCooldown.entries()) {
        if (nowMs - ts > 60_000) sponsorEventCooldown.delete(key);
      }
    }

    try {
      const store = await readBroadcastStore();
      const sponsors = store.adSenseConfig?.directSponsors;
      if (!Array.isArray(sponsors)) {
        return res.status(404).json({ ok: false, error: 'Patrocinador não encontrado.' });
      }
      const target = sponsors.find((s) => s.id === rawId);
      if (!target) {
        return res.status(404).json({ ok: false, error: 'Patrocinador não encontrado.' });
      }

      if (rawType === 'impression') {
        target.impressoes = Math.min(100_000_000, Math.max(0, Number(target.impressoes) || 0) + 1);
      } else {
        target.cliques = Math.min(100_000_000, Math.max(0, Number(target.cliques) || 0) + 1);
      }
      await writeBroadcastStore(store);

      return res.json({
        ok: true,
        id: target.id,
        impressoes: target.impressoes,
        cliques: target.cliques,
      });
    } catch {
      return res.status(500).json({ ok: false, error: 'Erro ao registrar métrica do patrocinador.' });
    }
  });

  app.get('/ads.txt', async (_req, res) => {
    try {
      const store = await readBroadcastStore();
      const line = generateAdsTxtSnippet(store.adSenseConfig?.publisherId || '');
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=300');
      if (line) {
        return res.send(`${line}\n`);
      }
      return res.send(
        '# Google AdSense ads.txt - Configure o Publisher ID em /admin/publicidade\n'
      );
    } catch {
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      return res.send('# Google AdSense ads.txt indisponivel no momento\n');
    }
  });

  app.get('/api/broadcast/recipients', requireAdmin, async (_req, res) => {
    const cfg = getServerSupabaseConfig();
    if (!cfg.configured || !cfg.client) {
      return res.json({
        recipients: [],
        counts: { profiles: 0, listingSellers: 0, total: 0 },
        supabaseConfigured: false,
      });
    }

    try {
      const { payload } = await loadSupabaseCatalogCached({ limit: 250 });
      const listings = payload.result.source === 'supabase' ? payload.result.listings : [];
      let profiles: UserProfile[] = [];

      const resolvedProfiles = await resolveSupabaseTable(
        cfg.client,
        undefined,
        cfg.defaultProfilesTable,
        DEFAULT_PROFILE_TABLE_CANDIDATES,
        payload.result.availableTables
      );

      if (resolvedProfiles) {
        const { data, error } = await cfg.client
          .from(resolvedProfiles.table)
          .select('*')
          .limit(250);
        if (!error && Array.isArray(data)) {
          profiles = data.map((row, idx) =>
            mapSupabaseRowToUserProfile(row as Record<string, unknown>, idx)
          );
        }
      }

      const recipients = extractRecipientsFromSupabaseData(profiles, listings);
      const profilesCount = recipients.filter((r) => r.id.startsWith('sb-prof-')).length;
      const sellersCount = recipients.filter((r) => r.id.startsWith('sb-seller-')).length;

      return res.json({
        recipients,
        counts: {
          profiles: profilesCount,
          listingSellers: sellersCount,
          total: recipients.length,
        },
        supabaseConfigured: true,
      });
    } catch (err: any) {
      return res.status(500).json({
        recipients: [],
        counts: { profiles: 0, listingSellers: 0, total: 0 },
        supabaseConfigured: true,
        error: err?.message || 'Erro ao buscar contatos reais no Supabase.',
      });
    }
  });

  app.post('/api/broadcast/send-email', requireAdmin, async (req, res) => {
    const validated = validateEmailDispatchPayload(req.body);
    if (!validated.ok) {
      return res.status(400).json({ error: validated.error });
    }
    const { subject, html, text, recipients } = validated.value;
    const providers = getBroadcastProvidersConfig();

    if (!providers.emailConfigured) {
      return res.json({
        ok: true,
        configured: false,
        mode: 'assisted',
        provider: 'assisted',
        sentCount: 0,
        failedCount: 0,
        totalRequested: recipients.length,
        message:
          'Envio assistido pronto: abra seu cliente de e-mail com CCO ou baixe o HTML. Para envio 100% automático pelo servidor, adicione RESEND_API_KEY nas configurações.',
      });
    }

    let sentCount = 0;
    let failedCount = 0;
    const errors: string[] = [];

    for (const recipient of recipients) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 10_000);
        const resp = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${providers.resendApiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: providers.resendFromEmail,
            to: [recipient.email],
            subject,
            html: html || undefined,
            text,
          }),
          signal: controller.signal,
        });
        clearTimeout(timer);

        if (resp.ok) {
          sentCount += 1;
        } else {
          failedCount += 1;
          const errBody = await resp.json().catch(() => ({} as Record<string, unknown>));
          const errMsg =
            typeof errBody?.message === 'string' ? errBody.message : `HTTP ${resp.status}`;
          if (errors.length < 5) errors.push(`${recipient.email}: ${errMsg}`);
        }
      } catch (err: any) {
        failedCount += 1;
        if (errors.length < 5) {
          errors.push(`${recipient.email}: ${err?.message || 'falha de rede'}`);
        }
      }
    }

    return res.json({
      ok: sentCount > 0,
      configured: true,
      mode: 'automatic',
      provider: 'resend',
      sentCount,
      failedCount,
      totalRequested: recipients.length,
      message:
        failedCount === 0
          ? `${sentCount} e-mail(s) enviados automaticamente via Resend!`
          : `${sentCount} enviado(s) e ${failedCount} com falha via Resend.`,
      errors: errors.length > 0 ? errors : undefined,
    });
  });

  app.post('/api/broadcast/send-whatsapp', requireAdmin, async (req, res) => {
    const validated = validateWhatsAppDispatchPayload(req.body);
    if (!validated.ok) {
      return res.status(400).json({ error: validated.error });
    }
    const { message, campaignName, recipients } = validated.value;
    const providers = getBroadcastProvidersConfig();

    if (providers.waMetaConfigured) {
      let sentCount = 0;
      let failedCount = 0;
      const errors: string[] = [];
      const endpoint = `https://graph.facebook.com/v20.0/${encodeURIComponent(
        providers.waPhoneNumberId
      )}/messages`;

      for (const recipient of recipients) {
        try {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 10_000);
          const resp = await fetch(endpoint, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${providers.waCloudToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              messaging_product: 'whatsapp',
              recipient_type: 'individual',
              to: recipient.phone,
              type: 'text',
              text: {
                preview_url: true,
                body: message,
              },
            }),
            signal: controller.signal,
          });
          clearTimeout(timer);

          if (resp.ok) {
            sentCount += 1;
          } else {
            failedCount += 1;
            const errData = await resp.json().catch(() => ({} as any));
            const errMsg = errData?.error?.message || `HTTP ${resp.status}`;
            if (errors.length < 5) errors.push(`${recipient.nome}: ${errMsg}`);
          }
        } catch (err: any) {
          failedCount += 1;
          if (errors.length < 5) {
            errors.push(`${recipient.nome}: ${err?.message || 'falha de rede'}`);
          }
        }
      }

      return res.json({
        ok: sentCount > 0,
        configured: true,
        mode: 'automatic',
        provider: 'meta-cloud',
        sentCount,
        failedCount,
        totalRequested: recipients.length,
        message:
          failedCount === 0
            ? `${sentCount} mensagem(ns) enviadas automaticamente via WhatsApp Cloud API!`
            : `${sentCount} enviada(s) e ${failedCount} com falha via WhatsApp Cloud API.`,
        errors: errors.length > 0 ? errors : undefined,
      });
    }

    if (providers.waWebhookConfigured) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 12_000);
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
        };
        if (providers.waWebhookSecret) {
          headers['X-Webhook-Secret'] = providers.waWebhookSecret;
        }
        const resp = await fetch(providers.waWebhookUrl, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            event: 'whatsapp_mass_broadcast',
            campaignName,
            message,
            recipients,
            timestamp: new Date().toISOString(),
          }),
          signal: controller.signal,
        });
        clearTimeout(timer);

        if (resp.ok) {
          return res.json({
            ok: true,
            configured: true,
            mode: 'automatic',
            provider: 'webhook',
            sentCount: recipients.length,
            failedCount: 0,
            totalRequested: recipients.length,
            message: `Lote de ${recipients.length} contato(s) entregue ao Webhook WhatsApp!`,
          });
        }

        return res.status(502).json({
          ok: false,
          configured: true,
          mode: 'automatic',
          provider: 'webhook',
          sentCount: 0,
          failedCount: recipients.length,
          totalRequested: recipients.length,
          error: `Webhook retornou HTTP ${resp.status}.`,
        });
      } catch (err: any) {
        return res.status(502).json({
          ok: false,
          configured: true,
          mode: 'automatic',
          provider: 'webhook',
          sentCount: 0,
          failedCount: recipients.length,
          totalRequested: recipients.length,
          error: err?.message || 'Falha ao acionar Webhook WhatsApp.',
        });
      }
    }

    return res.json({
      ok: true,
      configured: false,
      mode: 'assisted',
      provider: 'assisted',
      sentCount: 0,
      failedCount: 0,
      totalRequested: recipients.length,
      message:
        'Fila interativa de WhatsApp pronta! Use "Enviar Próximo da Fila" para disparar 1-a-1 com zero bloqueio ou configure WHATSAPP_CLOUD_TOKEN / WHATSAPP_WEBHOOK_URL.',
    });
  });

  app.post('/api/broadcast/bulk-update-trucks', requireAdmin, async (req, res) => {
    const validated = validateBulkTruckUpdateInput(req.body);
    if (!validated.ok) {
      return res.status(400).json({ error: validated.error });
    }
    const { ids, updates } = validated.value;
    const cfg = getServerSupabaseConfig();

    if (!cfg.configured || !cfg.client) {
      return res.json({
        ok: true,
        updatedCount: ids.length,
        syncedToSupabase: false,
        message: 'Atualização aplicada localmente (Supabase não configurado).',
      });
    }

    try {
      const availableTables = await discoverSupabasePublicTables(cfg);
      const resolved = await resolveSupabaseTable(
        cfg.client,
        undefined,
        cfg.defaultListingsTable,
        DEFAULT_LISTING_TABLE_CANDIDATES,
        availableTables
      );
      if (!resolved) {
        return res.json({
          ok: true,
          updatedCount: ids.length,
          syncedToSupabase: false,
          message: 'Tabela de anúncios não encontrada no Supabase.',
        });
      }

      const dbIds = ids.map((id) => (id.startsWith('sb-') ? id.slice(3) : id));
      const ptPayload: Record<string, unknown> = {};
      if (updates.destaque !== undefined) ptPayload.destaque = updates.destaque;
      if (updates.verificado !== undefined) ptPayload.verificado = updates.verificado;

      let { error } = await cfg.client
        .from(resolved.table)
        .update(ptPayload)
        .in('id', dbIds);

      if (error && isMissingTableOrColumnError(error)) {
        const enPayload: Record<string, unknown> = {};
        if (updates.destaque !== undefined) enPayload.featured = updates.destaque;
        if (updates.verificado !== undefined) enPayload.verified = updates.verificado;
        const retry = await cfg.client
          .from(resolved.table)
          .update(enPayload)
          .in('id', dbIds);
        error = retry.error;
      }

      if (error) {
        return res.status(502).json({
          ok: false,
          updatedCount: 0,
          syncedToSupabase: false,
          error: `Erro ao atualizar lote no Supabase: ${error.message}`,
        });
      }

      catalogSwrCache.invalidateAll();

      return res.json({
        ok: true,
        updatedCount: dbIds.length,
        syncedToSupabase: true,
        table: resolved.table,
        message: `${dbIds.length} anúncio(s) atualizados no Supabase!`,
      });
    } catch (err: any) {
      return res.status(500).json({
        ok: false,
        updatedCount: 0,
        syncedToSupabase: false,
        error: err?.message || 'Erro ao sincronizar atualização em lote.',
      });
    }
  });

  // Hook shared across PATCH /api/listings/:id and moderation actions to auto-cancel scheduled posts on sold/suspended
  let cancelUnavailableTruckTasksHook:
    | ((truckId: string, reason: string) => Promise<void>)
    | null = null;

  // Central Multicanal de Divulgação (OAuth Oficial, Fila, Status, Webhooks, Telegram Bot e XML Importer)
  const multichannelHandle = registerMultichannelRoutes(app, {
    dataDir: path.resolve(__dirname, 'data'),
    sessionSecret: SESSION_SIGNING_SECRET,
    requireAdmin,
    requireBroadcastUser,
    verifySessionToken,
    verifyAuth: (req) => verifySessionFromRequest(req),
    getCatalog: loadPublicCatalogForServer,
  });

  cancelUnavailableTruckTasksHook = async (truckId: string, reason: string) => {
    await multichannelHandle.cancelUnavailableTruckTasks(
      new Set([truckId]),
      new Map([[truckId, reason]])
    );
  };

  // Captação e Fila de Leads de Parceiros com Consentimento LGPD (Financiamento, Seguro/Rastreador e Laudo)
  registerPartnerLeadRoutes(app, {
    dataDir: path.resolve(__dirname, 'data'),
    requireBroadcastUser,
    verifySessionToken,
    getCatalog: loadPublicCatalogForServer,
  });

  // Gerador Inteligente de Laudo de Inspeção Comercial (Persistência, Versionamento, Permissões e Assistente IA)
  registerCommercialInspectionRoutes(app, {
    dataDir: path.resolve(__dirname, 'data'),
    requireBroadcastUser,
    verifySessionToken,
    getCatalog: loadPublicCatalogForServer,
    getAiClient,
  });

  // Coleta de Dados via WhatsApp para Documentos PDF (Contrato, Recibo, Autorização e Carta Bancária)
  registerDocumentFillRoutes(app, {
    dataDir: path.resolve(__dirname, 'data'),
    requireBroadcastUser,
    verifySessionToken,
    getCatalog: loadPublicCatalogForServer,
  });

  // Persistência Administrativa Real de Usuários (/admin/usuarios), Verificação de Cadastro e Selo de Revendas (/admin/revendas)
  registerAdminPersistenceRoutes(app, {
    store: adminPersistenceStore,
    requireAdmin,
    requireAuthenticated: requireRoles('comprador', 'vendedor', 'revenda', 'admin'),
    verifyAuth: (req) => verifySessionFromRequest(req),
    activeServerSessions,
    listServerProfiles: () => {
      const map = new Map<string, UserProfile>();
      for (const p of sessionProfilesById.values()) map.set(p.id, p);
      for (const acc of serverAccountsById.values()) map.set(acc.profile.id, acc.profile);
      return Array.from(map.values());
    },
    applyProfileMutationInMemory: (userId, patch) => {
      const acc = serverAccountsById.get(userId);
      const cached = sessionProfilesById.get(userId);
      const base = acc?.profile || cached;
      if (!base) return null;
      const updated: UserProfile = {
        ...base,
        ...(patch.role ? { role: patch.role } : {}),
        ...(typeof patch.ativo === 'boolean' ? { ativo: patch.ativo } : {}),
        updated_at: new Date().toISOString(),
      };
      if (acc) acc.profile = updated;
      sessionProfilesById.set(userId, updated);
      return updated;
    },
    applyProfileVerificationInMemory: (userId, patch) => {
      const acc = serverAccountsById.get(userId);
      const cached = sessionProfilesById.get(userId);
      const base = acc?.profile || cached;
      if (!base) return null;
      const updated: UserProfile = {
        ...base,
        cadastro_conferido: patch.cadastro_conferido,
        ...(patch.cadastro_conferido_em ? { cadastro_conferido_em: patch.cadastro_conferido_em } : {}),
        ...(patch.cadastro_perfil ? { cadastro_perfil: patch.cadastro_perfil } : {}),
        ...(patch.cadastro_documento_tipo ? { cadastro_documento_tipo: patch.cadastro_documento_tipo } : {}),
        ...(patch.cadastro_documento_mascarado
          ? { cadastro_documento_mascarado: patch.cadastro_documento_mascarado }
          : {}),
        ...(patch.whatsapp ? { whatsapp: patch.whatsapp } : {}),
        ...(patch.cidade ? { cidade: patch.cidade } : {}),
        ...(patch.estado ? { estado: patch.estado } : {}),
        ...(patch.empresa_nome ? { empresa_nome: patch.empresa_nome } : {}),
        updated_at: new Date().toISOString(),
      };
      if (acc) acc.profile = updated;
      sessionProfilesById.set(userId, updated);
      return updated;
    },
    onUserPlanChanged: async (userId, autoFeature) => {
      await syncOwnerListingsFlags(userId, { destaque: autoFeature });
    },
    onUserVerificationChanged: async (userId, verified) => {
      await syncOwnerListingsFlags(userId, { verificado: verified });
    },
    syncUserToSupabase: (profile) => persistProfileToSupabase(profile),
  });

  // Denúncias de anúncios (público + fila administrativa + pausa automática a partir de 3 denúncias distintas)
  const listingReportsStore = new ListingReportsStore(path.resolve(__dirname, 'data'));
  registerListingReportsRoutes(app, {
    store: listingReportsStore,
    sessionSalt: SESSION_SIGNING_SECRET,
    requireAdmin,
    verifyAuth: (req) => verifySessionFromRequest(req),
    getCatalog: loadPublicCatalogForServer,
    onAutoPauseListing: async (listingId, distinctReportsCount) => {
      const catalog = await loadPublicCatalogForServer();
      const target = catalog.find((item) => item.id === listingId);
      if (!target) return;
      const localStore = await readLocalListingsStore();
      localStore.upserted[target.id] = {
        ...target,
        status_publicacao: 'pendente',
        status: 'Pendente',
        pausado_denuncias: true,
        denuncias_count: distinctReportsCount,
        updated_at: new Date().toISOString(),
      };
      await writeLocalListingsStore(localStore);
      catalogSwrCache.invalidateAll();
    },
    onAdminListingAction: async (listingId, action, actor, motivo) => {
      const catalog = await loadPublicCatalogForServer();
      const target = catalog.find((item) => item.id === listingId);
      if (!target) return;
      const localStore = await readLocalListingsStore();
      const nowIso = new Date().toISOString();
      if (action === 'pausar') {
        localStore.upserted[target.id] = {
          ...target,
          status_publicacao: 'pendente',
          status: 'Pendente',
          pausado_denuncias: true,
          moderated_by: actor.uid,
          moderated_at: nowIso,
          updated_at: nowIso,
        };
      } else if (action === 'reprovar') {
        localStore.upserted[target.id] = {
          ...target,
          status_publicacao: 'reprovado',
          status: 'Reprovado',
          pausado_denuncias: false,
          motivo_reprovacao: motivo || 'Anúncio reprovado após análise de denúncias.',
          moderated_by: actor.uid,
          moderated_at: nowIso,
          updated_at: nowIso,
        };
      } else if (action === 'reativar') {
        localStore.upserted[target.id] = {
          ...target,
          status_publicacao: 'aprovado',
          status: 'Publicado',
          pausado_denuncias: false,
          republished_at: target.republished_at || target.published_at || nowIso,
          moderated_by: actor.uid,
          moderated_at: nowIso,
          updated_at: nowIso,
        };
      }
      await writeLocalListingsStore(localStore);
      catalogSwrCache.invalidateAll();
    },
    appendAuditLog: (entry) => adminPersistenceStore.appendAuditLog(entry),
  });

  // Notificações de fluxo do admin, alertas de correção ao criador, push por modelo parecido e e-mail de repasse abaixo da FIPE
  registerPlatformNotificationRoutes(app, {
    store: platformNotificationsStore,
    verifyAuth: (req) => verifySessionFromRequest(req),
    requireAdmin,
    getCatalog: loadPublicCatalogForServer,
    onMarkListingNeedsCorrection: async (listingId, motivo, actor) => {
      const catalog = await loadPublicCatalogForServer();
      const target = catalog.find((item) => item.id === listingId);
      if (!target) return;
      const localStore = await readLocalListingsStore();
      const nowIso = new Date().toISOString();
      localStore.upserted[target.id] = {
        ...target,
        status_publicacao: 'reprovado',
        status: 'Reprovado',
        motivo_reprovacao: motivo,
        motivos_reprovacao: [motivo],
        moderated_by: actor.uid,
        moderated_at: nowIso,
        updated_at: nowIso,
      };
      await writeLocalListingsStore(localStore);
      catalogSwrCache.invalidateAll();
    },
    appendAuditLog: (entry) => adminPersistenceStore.appendAuditLog(entry),
  });

  // Central de Inteligência de Anúncios (backend único: usuário restrito aos próprios anúncios + admin completo + rotina 7d/monitoramento)
  const saveIntelligenceUpdatedTrucks = async (trucksToSave: readonly TruckItem[]) => {
    if (trucksToSave.length === 0) return;
    const localStore = await readLocalListingsStore();
    for (const item of trucksToSave) {
      localStore.upserted[item.id] = item;
    }
    await writeLocalListingsStore(localStore);
    catalogSwrCache.invalidateAll();
  };

  registerIntelligenceCenterRoutes(app, {
    store: intelligenceCenterStore,
    verifyAuth: (req) => verifySessionFromRequest(req),
    requireAdmin,
    getCatalog: loadPublicCatalogForServer,
    getAllUsers: async () => getAllEffectiveProfilesForNotifications(),
    getReports: () => listingReportsStore.listReports(),
    getAuditLogs: async (limit = 150) => {
      const state = await adminPersistenceStore.ensureLoaded();
      return (state.auditLogs || []).slice(0, limit);
    },
    getUserPlanSummary: async (userId, role) => {
      const [limitInfo, autoDestaque] = await Promise.all([
        adminPersistenceStore.getListingLimitForUser(userId, role as UserProfile['role']),
        adminPersistenceStore.shouldAutoFeatureForUser(userId, role),
      ]);
      return {
        ...limitInfo,
        autoDestaque,
      };
    },
    saveUpdatedTrucks: saveIntelligenceUpdatedTrucks,
    notificationsStore: platformNotificationsStore,
    appendAuditLog: (entry) => adminPersistenceStore.appendAuditLog(entry),
    onAdminModerationAction: async ({ listingId, action, actor, motivo }) => {
      const catalog = await loadPublicCatalogForServer();
      const target = catalog.find((item) => item.id === listingId);
      if (!target) {
        return { ok: false, status: 404, error: 'Anúncio não encontrado.' };
      }

      const nowIso = new Date().toISOString();
      if (action === 'remover') {
        const localStore = await readLocalListingsStore();
        delete localStore.upserted[target.id];
        if (!localStore.deletedIds.includes(target.id)) {
          localStore.deletedIds.push(target.id);
        }
        await writeLocalListingsStore(localStore);
        catalogSwrCache.invalidateAll();
        await adminPersistenceStore.appendAuditLog({
          actor_id: actor.uid,
          actor_email: actor.email || '',
          actor_role: actor.role,
          acao: 'ADMIN_REMOVER_ANUNCIO',
          recurso: `listing:${target.id}`,
          detalhes: `Anúncio "${target.titulo}" removido pela Central de Inteligência.`,
        });
        return { ok: true };
      }

      const next: TruckItem = { ...target, updated_at: nowIso };
      let auditAction = 'ADMIN_INTELIGENCIA_ACAO';
      let auditDetail = `Ação ${action} aplicada em "${target.titulo}".`;

      if (action === 'aprovar') {
        const ownerRole = resolveOwnerRole(target.user_id, 'vendedor');
        const autoFeat = await adminPersistenceStore.shouldAutoFeatureForUser(target.user_id, ownerRole);
        next.status_publicacao = 'aprovado';
        next.status = 'Publicado';
        next.suspenso = false;
        next.suspenso_motivo = undefined;
        next.pausado_denuncias = false;
        next.motivo_reprovacao = undefined;
        next.motivos_reprovacao = undefined;
        next.published_at = target.published_at || nowIso;
        next.republished_at = target.republished_at || nowIso;
        next.destaque = target.destaque || autoFeat;
        next.moderated_by = actor.uid;
        next.moderated_at = nowIso;
        auditAction = 'APROVACAO_ANUNCIO';
      } else if (action === 'reprovar' || action === 'solicitar_correcao') {
        const reasonText =
          motivo || 'Ajuste fotos, descrição e especificações técnicas para nova aprovação.';
        next.status_publicacao = 'reprovado';
        next.status = 'Reprovado';
        next.motivo_reprovacao = reasonText;
        next.motivos_reprovacao = [reasonText];
        next.moderated_by = actor.uid;
        next.moderated_at = nowIso;
        auditAction = 'REPROVACAO_CORRECAO_ANUNCIO';
        auditDetail = `${auditDetail} Motivo: ${reasonText}`;
        if (target.user_id) {
          await platformNotificationsStore.addNotification({
            recipient_user_id: target.user_id,
            type: 'correcao_anuncio',
            title: `Correção solicitada: ${target.titulo}`,
            message: reasonText,
            listing_id: target.id,
            listing_titulo: target.titulo,
            action_label: 'Corrigir e Reenviar',
            action_route: '/painel/anuncios',
            metadata: { quality_issues: [reasonText] },
          });
        }
      } else if (action === 'suspender') {
        next.suspenso = true;
        next.suspenso_motivo = motivo || 'Suspenso temporariamente pela moderação.';
        next.moderated_by = actor.uid;
        next.moderated_at = nowIso;
        auditAction = 'SUSPENSAO_ANUNCIO';
      } else if (action === 'reativar') {
        next.suspenso = false;
        next.suspenso_motivo = undefined;
        next.pausado_denuncias = false;
        next.prioridade_reduzida = false;
        next.confirmado_em = nowIso;
        next.status_publicacao = 'aprovado';
        next.status = 'Publicado';
        auditAction = 'REATIVACAO_ANUNCIO';
      } else if (action === 'destacar') {
        next.destaque = true;
        auditAction = 'DESTAQUE_MANUAL_ADMIN';
      } else if (action === 'remover_destaque') {
        next.destaque = false;
        auditAction = 'REMOCAO_DESTAQUE_ADMIN';
      } else if (action === 'marcar_vendido') {
        next.vendido = true;
        next.reservado = false;
        next.status_negociacao = 'vendido';
        next.status = 'Vendido';
        auditAction = 'MARCAR_VENDIDO_ADMIN';
      } else if (action === 'reabrir') {
        next.vendido = false;
        next.reservado = false;
        next.status_negociacao = 'disponivel';
        next.status = next.status_publicacao === 'aprovado' ? 'Publicado' : 'Pendente';
        auditAction = 'REABRIR_ANUNCIO_ADMIN';
      }

      const q = evaluateQualityScore(next);
      next.quality_score = q.score;
      next.quality_band = q.band;
      next.quality_suggestions = q.suggestions;

      await saveIntelligenceUpdatedTrucks([next]);
      const nextElig = validateTruckDistributionEligibility(next, { uid: actor.uid, role: 'admin' });
      if (!nextElig.ok && cancelUnavailableTruckTasksHook) {
        await cancelUnavailableTruckTasksHook(target.id, nextElig.error).catch(() => undefined);
      }
      await adminPersistenceStore.appendAuditLog({
        actor_id: actor.uid,
        actor_email: actor.email || '',
        actor_role: actor.role,
        acao: auditAction,
        recurso: `listing:${target.id}`,
        detalhes: auditDetail,
      });
      return { ok: true, truck: next };
    },
  });

  // Guarded persistent background scheduler (runs 7d renewal + availability monitoring without duplicate timers)
  const runMaintenanceCycle = (source: 'boot_sweep' | 'scheduled') =>
    intelligenceCenterStore
      .runScheduledMaintenance({
        source,
        getCatalog: loadPublicCatalogForServer,
        getReports: () => listingReportsStore.listReports(),
        saveUpdatedTrucks: saveIntelligenceUpdatedTrucks,
        notificationsStore: platformNotificationsStore,
        appendAuditLog: (entry) => adminPersistenceStore.appendAuditLog(entry),
      })
      .catch(() => undefined);

  setTimeout(() => void runMaintenanceCycle('boot_sweep'), 4000);
  const maintenanceTimer = setInterval(() => void runMaintenanceCycle('scheduled'), 6 * 60 * 60 * 1000);
  if (typeof maintenanceTimer.unref === 'function') {
    maintenanceTimer.unref();
  }

  // Eventos server-side deduplicados de visualização e clique no WhatsApp (com isolamento por dono/admin)
  const listingMetricsStore = new ListingMetricsStore(path.resolve(__dirname, 'data'));
  registerListingMetricsRoutes(app, {
    dataDir: path.resolve(__dirname, 'data'),
    store: listingMetricsStore,
    sessionSalt: SESSION_SIGNING_SECRET,
    requireAuthenticated: requireRoles('comprador', 'vendedor', 'revenda', 'admin'),
    verifyAuth: (req) => verifySessionFromRequest(req),
    getCatalog: loadPublicCatalogForServer,
    countPartnerLeads: async ({ scope, ownerUid, period }) => {
      try {
        const raw = await fs.readFile(
          path.resolve(__dirname, 'data', 'partner-leads.json'),
          'utf8'
        );
        const parsed = JSON.parse(raw) as { leads?: Array<{ ownerUserId?: string; createdAt?: string }> };
        const leads = Array.isArray(parsed?.leads) ? parsed.leads : [];
        const periodDays = period === '7d' ? 7 : period === '30d' ? 30 : null;
        const cutoff = periodDays !== null ? Date.now() - periodDays * 24 * 60 * 60 * 1000 : null;
        return leads.filter((lead) => {
          if (scope === 'owner' && lead.ownerUserId !== ownerUid) return false;
          if (cutoff !== null) {
            const ts = Date.parse(String(lead.createdAt || ''));
            if (!Number.isFinite(ts) || ts < cutoff) return false;
          }
          return true;
        }).length;
      } catch {
        return 0;
      }
    },
  });

  // Central de Metas Diárias, Melhores Horários, IA Multiprovedor e Automação de Divulgação
  const aiOrchestrator = new MultiProviderAiOrchestrator({ env: process.env });
  const growthOperationsStore = new GrowthOperationsStore(path.resolve(__dirname, 'data'));
  registerGrowthOperationsRoutes(app, {
    store: growthOperationsStore,
    multichannelHandle,
    aiOrchestrator,
    notificationsStore: platformNotificationsStore,
    requireAdmin,
    requireBroadcastUser,
    verifyAuth: (req) => verifySessionFromRequest(req),
    getCatalog: loadPublicCatalogForServer,
    getMetricEvents: () => listingMetricsStore.getEvents(),
    getSellerPlanMeta: async (uid) => {
      const [limitInfo, autoDestaque] = await Promise.all([
        adminPersistenceStore.getListingLimitForUser(uid, 'vendedor'),
        adminPersistenceStore.shouldAutoFeatureForUser(uid, 'vendedor'),
      ]);
      return {
        autoDestaque,
        listingLimit: limitInfo.listingLimit,
      };
    },
    appendAuditLog: async (entry) => {
      await adminPersistenceStore.appendAuditLog(entry);
    },
  });

  const runGrowthAutomationTick = (trigger: 'boot' | 'scheduled') =>
    growthOperationsStore
      .runAutomationCycle({
        trigger,
        multichannelHandle,
        getCatalog: loadPublicCatalogForServer,
        getMetricEvents: () => listingMetricsStore.getEvents(),
        aiOrchestrator,
        notificationsStore: platformNotificationsStore,
      })
      .catch(() => undefined);

  setTimeout(() => void runGrowthAutomationTick('boot'), 7000);
  const growthTimer = setInterval(() => void runGrowthAutomationTick('scheduled'), 5 * 60 * 1000);
  if (typeof growthTimer.unref === 'function') {
    growthTimer.unref();
  }

  const isProduction = process.env.NODE_ENV === 'production';

  // Apply aggressive HTTP cache headers for catalog photos, hashed bundles, and fonts
  app.use((req, res, next) => {
    if (req.method === 'GET' || req.method === 'HEAD') {
      applyStaticCacheHeaders(res, req.path, { isProd: isProduction });
    }
    next();
  });

  const httpServer = http.createServer(app);
  applyHttpConnectionOptimizations(httpServer);

  let viteDevServer: Awaited<ReturnType<typeof createViteServer>> | null = null;

  if (!isProduction) {
    const devServer = resolveViteDevServerSettings(process.env, { httpServer });

    // Serve direct truck photo & font requests with ETag + Cache-Control before Vite's no-cache static handler
    const serveDirectStaticMediaInDev = (
      mountPrefix: string,
      targetDir: string
    ): express.RequestHandler => {
      const staticHandler = express.static(targetDir, {
        etag: true,
        lastModified: true,
        fallthrough: true,
        setHeaders: (res, filePath) => {
          const rel = `/${path.relative(targetDir, filePath).replace(/\\/g, '/')}`;
          const logicalPath = `${mountPrefix}${rel}`;
          applyStaticCacheHeaders(res, logicalPath, { isProd: false });
        },
      });
      return (req, res, next) => {
        if (req.method !== 'GET' && req.method !== 'HEAD') return next();
        const q = req.query as Record<string, unknown> | undefined;
        if (q && ('import' in q || 'url' in q || 'raw' in q || 'inline' in q)) {
          return next();
        }
        return staticHandler(req, res, next);
      };
    };

    app.use(
      '/src/assets/images',
      serveDirectStaticMediaInDev('/src/assets/images', path.join(__dirname, 'src/assets/images'))
    );
    app.use(
      '/assets/aistudio',
      serveDirectStaticMediaInDev('/assets/aistudio', path.join(__dirname, 'public/assets/aistudio'))
    );
    app.use('/fonts', serveDirectStaticMediaInDev('/fonts', path.join(__dirname, 'public/fonts')));

    viteDevServer = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: devServer.hmr,
        ws: devServer.ws,
        watch: devServer.watch,
      },
      appType: 'spa',
    });

    if (devServer.hmrDisabled) {
      const noopViteClientStub = buildNoopViteClientStub();
      app.get('/@vite/client', (_req, res) => {
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        return res.status(200).send(noopViteClientStub);
      });
    }

    app.use(viteDevServer.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');

    // Serve pre-compressed Brotli (.br) / Gzip (.gz) bundles built by Vite before static fallback
    app.use(createPrecompressedStaticMiddleware(distPath));

    // Serve Service Worker & Web App Manifest directly with no-cache and zero redirect
    for (const swAsset of ['/sw.js', '/registerSW.js', '/manifest.webmanifest']) {
      app.get(swAsset, (_req, res, next) => {
        const filePath = path.join(distPath, swAsset.slice(1));
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.sendFile(filePath, (err) => {
          if (err) next();
        });
      });
    }

    app.use(
      '/src/assets/images',
      express.static(path.join(__dirname, 'src/assets/images'), {
        maxAge: '365d',
        immutable: true,
        etag: true,
        lastModified: true,
        setHeaders: (res, filePath) => {
          const rel = `/${path.relative(path.join(__dirname, 'src/assets/images'), filePath).replace(/\\/g, '/')}`;
          applyStaticCacheHeaders(res, `/src/assets/images${rel}`, { isProd: true });
        },
      })
    );
    app.use(
      '/assets',
      express.static(path.join(distPath, 'assets'), {
        maxAge: '365d',
        immutable: true,
        etag: true,
        lastModified: true,
        setHeaders: (res, filePath) => {
          const rel = `/${path.relative(path.join(distPath, 'assets'), filePath).replace(/\\/g, '/')}`;
          applyStaticCacheHeaders(res, `/assets${rel}`, { isProd: true });
        },
      })
    );
    app.use(
      express.static(distPath, {
        etag: true,
        lastModified: true,
        setHeaders: (res, filePath) => {
          const rel = `/${path.relative(distPath, filePath).replace(/\\/g, '/')}`;
          applyStaticCacheHeaders(res, rel, { isProd: true });
        },
      })
    );
    app.get('*', async (req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      try {
        const origin = resolveRequestOrigin(req);
        const [rawHtml, seoConfig] = await Promise.all([
          fs.readFile(indexFile, 'utf8'),
          readPersistedSeoConfig(),
        ]);
        res.setHeader('Cache-Control', 'no-cache');
        if (req.path.startsWith('/caminhoes/')) {
          const truckId = decodeURIComponent(req.path.split('/')[2] || '').trim();
          const catalog = await loadPublicCatalogForServer();
          const matched = truckId ? catalog.find((t) => t.id === truckId) : undefined;
          if (matched) {
            return res
              .type('text/html; charset=utf-8')
              .send(injectTruckOpenGraphIntoHtml(rawHtml, matched, origin, seoConfig));
          }
          return res
            .type('text/html; charset=utf-8')
            .send(
              injectRouteSeoIntoHtml(rawHtml, req.originalUrl || req.path, {
                origin,
                trucks: catalog,
                seoConfig,
              })
            );
        }
        return res
          .type('text/html; charset=utf-8')
          .send(
            injectRouteSeoIntoHtml(rawHtml, req.originalUrl || req.path, {
              origin,
              seoConfig,
            })
          );
      } catch {
        return res.sendFile(indexFile);
      }
    });
  }

  // Periodic memory sweep (unref'd so it never blocks shutdown) to release expired cache entries
  const memorySweepTimer = setInterval(() => {
    const now = Date.now();
    catalogSwrCache.pruneExpired(now);
    discoveredTablesCache.pruneExpired(now);
    fipeCache.pruneExpired(now);
    for (const [key, ts] of sponsorEventCooldown.entries()) {
      if (now - ts > 60_000) sponsorEventCooldown.delete(key);
    }
  }, 5 * 60_000);
  memorySweepTimer.unref();

  // Periodic 7-day auto-republish sweep (unref'd hourly interval + initial startup pass)
  const autoRepublishTimer = setInterval(() => {
    void loadPublicCatalogForServer().catch(() => {});
  }, 60 * 60_000);
  autoRepublishTimer.unref();

  let shuttingDown = false;
  const gracefulShutdown = () => {
    if (shuttingDown) return;
    shuttingDown = true;
    clearInterval(memorySweepTimer);
    clearInterval(autoRepublishTimer);
    void viteDevServer?.close().catch(() => {});
    httpServer.close(() => {
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 5_000).unref();
  };
  process.once('SIGTERM', gracefulShutdown);
  process.once('SIGINT', gracefulShutdown);

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
    // Pre-warm catalog & run initial 7-day auto-republish check in the background
    setTimeout(() => {
      void loadSupabaseCatalogCached({ limit: 250 }).catch(() => {
        // Ignore startup pre-warm failure; live requests will retry automatically
      });
    }, 150);
  });
}

startServer();
