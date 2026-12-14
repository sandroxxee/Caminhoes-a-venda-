import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
  startTransition,
} from 'react';
import {
  TruckItem,
  UserProfile,
  PartnerStore,
  PlanItem,
  ChatMessage,
  UserRole,
  AccessMode,
  AuditLog,
  BroadcastCampaign,
  GlobalBannerConfig,
  AdSenseSettings,
  BankValuationLetter,
  PlatformNotificationItem,
  UserAlertPreferences,
} from '../types';
import {
  dispatchBrowserPlatformNotification,
  fetchMyServerNotificationsApi,
  fetchUserAlertPreferencesApi,
  markAllServerNotificationsReadApi,
  markServerNotificationReadApi,
  saveUserAlertPreferencesApi,
} from '../services/platformNotificationsService';
import { INITIAL_TRUCKS, INITIAL_USERS, INITIAL_PARTNERS, INITIAL_PLANOS } from '../data/mockData';
import { createAuditEntry } from '../utils/adminMetrics';
import {
  STORAGE_LIMITS,
  pruneBoundedList,
  safeStorageRead,
} from '../utils/memoryOptimization';
import { createIdleStorageWriter, IdleStorageWriter } from '../utils/performanceUtils';
import { prefetchRoute, recordRouteClick } from '../utils/routePrefetch';
import {
  createInitialHistory,
  getBackDestination,
  getForwardDestination,
  getRouteMeta,
  normalizeRoute,
  pushHistoryRoute,
  syncPopStateRoute,
  type BackDestination,
  type ForwardDestination,
  type NavigationHistoryState,
  type RouteBreadcrumb,
} from '../utils/navigationHistory';
import {
  getAccessMode,
  getRolePermissions,
  resolvePartnerStoreIdForUser,
  syncPartnerStoreForUser,
  validateProfileUpdatePayload,
  type ProfileSocialUpdateInput,
  type RegistrationPayloadInput,
  type RolePermissions,
} from '../utils/accessControl';
import { resolveNegotiationStateUpdate } from '../utils/truckEdit';
import {
  loginAccountApi,
  logoutAccountApi,
  registerAccountApi,
  requestDevSessionApi,
  restoreSessionApi,
  setServerAuthToken,
  unlinkGoogleAccountApi,
  updateMyProfileApi,
  uploadProfileAvatarApi,
} from '../services/authService';
import {
  fetchAdminUsersApi,
  fetchPlansAndVipApi,
  fetchPublicPartnersApi,
  persistAdminPlanUpdateApi,
  persistAdminUserPlanApi,
  persistAdminUserUpdateApi,
  persistAdminUserVerificationApi,
  persistPartnerVerificationApi,
  persistUserVipStatusApi,
  postListingMetricEventApi,
} from '../services/adminPersistenceService';
import {
  mergeWithDefaultSiteSettings,
  type SiteSettings,
} from '../utils/siteAppearance';
import {
  fetchSiteSettingsApi,
  persistSiteSettingsApi,
  type SiteSettingsPersistResult,
} from '../services/siteAppearanceService';
import { IconPackContext } from './IconPackContext';
import {
  resolveInitialTheme,
  THEME_STORAGE_KEY,
  toggleThemeMode,
  type ThemeMode,
} from '../utils/themeMode';
import {
  fetchLiveSupabaseListings,
  createListingApi,
  updateListingApi,
  deleteListingApi,
  type DiscoveredSupabaseTable,
  type ListingMutationResult,
} from '../services/supabaseSyncService';
import {
  buildLightweightCatalogSnapshot,
  computeCatalogSignature,
} from '../utils/supabaseCatalogCache';
import {
  type PriceWatchItem,
  type PriceDropAlert,
  togglePriceWatchList,
  reconcilePriceWatchesWithCatalog,
  markPriceAlertRead as markAlertReadPure,
  markAllPriceAlertsRead as markAllAlertsReadPure,
  dismissPriceAlert as dismissAlertPure,
  getUnreadPriceAlertsCount,
} from '../utils/priceAlerts';
import {
  clearConversationMessages,
  deleteChatMessageById,
  deleteChatMessagesByIds,
  markAllMessagesReadForUser,
} from '../utils/savedSearchAndChat';
import {
  createChatPreviewSyncBridge,
  mergeSyncedChatMessages,
  type ChatPreviewSyncBridge,
} from '../utils/browserPreviewSync';
import {
  dispatchBrowserChatNotification,
  isConversationTabActive,
} from '../utils/browserChatNotification';
import {
  fetchBroadcastState,
  fetchPublicGlobalBanner,
  persistCampaignApi,
  deleteCampaignApi,
  persistGlobalBannerApi,
  persistAdSenseConfigApi,
  bulkSyncTrucksToSupabaseApi,
} from '../services/broadcastService';
import {
  DEFAULT_ADSENSE_SETTINGS,
  validateAdSenseSettings,
} from '../utils/adSenseSlots';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import {
  loadOfflineCatalogListings,
  saveOfflineCatalogListings,
} from '../utils/offlineCatalogDb';

export interface Toast {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info' | 'warning';
}

export type { SiteSettings };

export interface SiteAppearanceMeta {
  source: 'supabase' | 'server-store' | 'default';
  supabaseConfigured: boolean;
  supabaseTableReady: boolean;
  supabaseBucketReady: boolean;
}

export interface SupabaseTestSession {
  profile: UserProfile;
  importedTruckIds: string[];
  importedCount: number;
  replaceCatalog: boolean;
  importedAt: string;
}

export interface SupabaseCatalogMeta {
  source: 'supabase' | 'local';
  configured: boolean;
  loading: boolean;
  host?: string;
  listingsTable: string | null;
  imagesTable: string | null;
  totalCount: number;
  loadedCount: number;
  includeDemo: boolean;
  availableTables: DiscoveredSupabaseTable[];
  lastSyncedAt?: string;
  error?: string;
}

export interface OfflineCatalogState {
  isOnline: boolean;
  usingOfflineCache: boolean;
  cachedCount: number;
  lastCachedAt?: string;
  source?: 'supabase' | 'local';
}

const SUPABASE_CATALOG_PREFS_KEY = 'cv_supabase_catalog_prefs_v1';
const SUPABASE_CATALOG_CACHE_KEY = 'cv_sb_catalog_cache_v1';
const INITIAL_TRUCK_ID_SET = new Set(INITIAL_TRUCKS.map((t) => t.id));
const TEST_SHOWCASE_TRUCK_IDS = new Set([
  'truck-8',
  'truck-9',
  'truck-10',
  'truck-11',
  'truck-12',
  'truck-13',
]);
const preconnectedHosts = new Set<string>();

function ensurePreconnect(host?: string): void {
  if (!host || typeof document === 'undefined' || preconnectedHosts.has(host)) return;
  const cleanHost = host.replace(/^https?:\/\//i, '').replace(/\/.*$/, '').trim();
  if (!cleanHost || preconnectedHosts.has(cleanHost)) return;
  preconnectedHosts.add(cleanHost);
  preconnectedHosts.add(host);
  try {
    const origin = `https://${cleanHost}`;
    if (document.head.querySelector(`link[rel="preconnect"][href="${origin}"]`)) return;
    const preconnect = document.createElement('link');
    preconnect.rel = 'preconnect';
    preconnect.href = origin;
    preconnect.crossOrigin = 'anonymous';
    document.head.appendChild(preconnect);
  } catch {
    // ignore DOM errors in non-browser environments
  }
}

const DEFAULT_GLOBAL_BANNER: GlobalBannerConfig = {
  ativo: false,
  titulo: 'Feirão Nacional de Pesados: anúncios publicados por parceiros com negociação direta em todo o Brasil.',
  ctaTexto: 'Ver Anúncios',
  ctaRota: '/caminhoes',
  tema: 'azul',
};

const INITIAL_CAMPAIGNS: BroadcastCampaign[] = [
  {
    id: 'camp-1',
    nome: 'Feirão de Cavalo Mecânico — Outubro',
    canal: 'whatsapp',
    segmento: 'revendas',
    destinatarios_count: 18,
    veiculos_count: 4,
    veiculo_ids: ['truck-1', 'truck-2', 'truck-3', 'truck-4'],
    mensagem: 'FEIRÃO DE PESADOS — 4 anúncios selecionados com negociação direta com os anunciantes.',
    status: 'enviada',
    created_at: new Date(Date.now() - 86400000 * 3).toISOString(),
  },
  {
    id: 'camp-2',
    nome: 'Newsletter Semanal de Oportunidades',
    canal: 'email',
    segmento: 'todos',
    destinatarios_count: 42,
    veiculos_count: 3,
    veiculo_ids: ['truck-1', 'truck-3', 'truck-5'],
    mensagem: 'Confira os caminhões anunciados abaixo da tabela FIPE por parceiros no portal Caminhões à Venda.',
    status: 'enviada',
    created_at: new Date(Date.now() - 86400000).toISOString(),
  },
];

const EMPTY_TOASTS: Toast[] = [];

interface ToastContextType {
  toasts: Toast[];
  showToast: (message: string, type?: 'success' | 'error' | 'info' | 'warning') => void;
  removeToast: (id: string) => void;
}

interface NavigateOptions {
  skipClickTracking?: boolean;
  replace?: boolean;
}

interface NavigateActionsContextType {
  navigate: (route: string, options?: NavigateOptions) => void;
  goBack: (fallbackRoute?: string) => void;
  goForward: () => void;
  prefetch: (route: string) => void;
}

interface FavoritesContextType {
  favorites: string[];
  favoriteSet: ReadonlySet<string>;
  toggleFavorite: (truckId: string) => void;
}

interface AppContextType {
  currentUser: UserProfile | null;
  isAuthenticated: boolean;
  userRole: UserRole;
  accessMode: AccessMode;
  permissions: RolePermissions;
  switchRole: (role: AccessMode) => Promise<void> | void;
  logout: () => Promise<void>;
  registerAccount: (
    payload: RegistrationPayloadInput
  ) => Promise<{ ok: boolean; error?: string; supabaseSynced?: boolean; supabaseMessage?: string }>;
  loginAccount: (
    email: string,
    senha: string
  ) => Promise<{ ok: boolean; error?: string; user?: UserProfile }>;
  updateCurrentUserProfile: (
    updates: ProfileSocialUpdateInput
  ) => Promise<{ ok: boolean; error?: string; supabaseSynced?: boolean; supabaseMessage?: string }>;
  uploadCurrentUserAvatar: (payload: {
    imageDataUrl?: string;
    useGoogleAvatar?: boolean;
    remove?: boolean;
  }) => Promise<{
    ok: boolean;
    error?: string;
    avatarUrl?: string | null;
    storage?: string;
    supabaseSynced?: boolean;
    supabaseMessage?: string;
  }>;
  unlinkCurrentUserGoogle: () => Promise<{
    ok: boolean;
    error?: string;
    supabaseSynced?: boolean;
  }>;
  refreshSessionFromServer: () => Promise<{
    authenticated: boolean;
    user?: UserProfile | null;
  }>;
  users: UserProfile[];
  toggleUserActive: (userId: string) => void;
  updateUserRole: (userId: string, role: UserRole) => void;
  updateUserPlan: (
    userId: string,
    plano_id: string,
    plano_status?: 'ativo' | 'inativo'
  ) => Promise<{ ok: boolean; error?: string }>;
  updateUserVerification: (
    userId: string,
    cadastro_conferido: boolean
  ) => Promise<{ ok: boolean; error?: string }>;
  applyVerifiedUserProfile: (updatedUser: UserProfile) => void;
  trucks: TruckItem[];
  partners: PartnerStore[];
  togglePartnerVerified: (partnerId: string) => void;
  planos: PlanItem[];
  updatePlan: (
    planId: string,
    patch: Partial<Omit<PlanItem, 'id'>>
  ) => Promise<{ ok: boolean; error?: string }>;
  vipUserIds: string[];
  toggleUserVip: (userId: string) => void;
  activatePlanForCurrentUser: (plan: PlanItem) => void;
  favorites: string[];
  toggleFavorite: (truckId: string) => void;
  priceWatches: PriceWatchItem[];
  priceAlerts: PriceDropAlert[];
  unreadPriceAlertsCount: number;
  togglePriceWatch: (truckId: string) => void;
  markPriceAlertRead: (alertId: string) => void;
  markAllPriceAlertsRead: () => void;
  dismissPriceAlert: (alertId: string) => void;
  savedSearches: { id: string; termo: string; filtros: any; created_at?: string }[];
  saveSearch: (termo: string, filtros: any) => void;
  removeSavedSearch: (id: string) => void;
  serverNotifications: PlatformNotificationItem[];
  userAlertPreferences: UserAlertPreferences | null;
  refreshServerNotifications: () => Promise<void>;
  markServerNotificationRead: (id: string) => Promise<void>;
  markAllServerNotificationsRead: () => Promise<void>;
  updateUserAlertPreferences: (
    patch: Partial<Omit<UserAlertPreferences, 'user_id' | 'updated_at'>>
  ) => Promise<{ ok: boolean; preferences?: UserAlertPreferences; error?: string }>;
  chatMessages: ChatMessage[];
  activeChatTruckId: string | null;
  setActiveChatTruckId: (truckId: string | null) => void;
  sendChatMessage: (truckId: string, receiverId: string, mensagem: string) => void;
  markConversationRead: (truckId: string) => void;
  markAllConversationsRead: () => void;
  deleteChatMessage: (messageId: string) => boolean;
  deleteChatMessages: (messageIds: string[]) => number;
  clearConversation: (truckId: string) => number;
  addTruck: (
    truck: Omit<TruckItem, 'id' | 'created_at' | 'updated_at' | 'views' | 'visualizacoes' | 'cliques_whatsapp'>
  ) => Promise<{
    ok: boolean;
    error?: string;
    code?: string;
    duplicateOfId?: string;
    duplicateOfTitle?: string;
    listing?: TruckItem;
  }>;
  updateTruck: (id: string, updates: Partial<TruckItem>) => void;
  bulkUpdateTrucks: (ids: string[], updates: Partial<TruckItem>, actionLabel?: string) => void;
  applyXmlSyncBatch: (batch: {
    created: TruckItem[];
    updated: TruckItem[];
    markedSoldIds: string[];
    sourceLabel?: string;
  }) => void;
  deleteTruck: (id: string) => void;
  approveTruck: (id: string) => void;
  rejectTruck: (id: string, motivo: string) => void;
  markSold: (id: string, vendido: boolean) => void;
  markReserved: (id: string, reservado: boolean) => void;
  trackView: (id: string) => void;
  trackWhatsApp: (id: string) => void;
  auditLogs: AuditLog[];
  siteSettings: SiteSettings;
  siteAppearanceMeta: SiteAppearanceMeta;
  updateSiteSettings: (updates: Partial<SiteSettings>) => Promise<SiteSettingsPersistResult>;
  refreshSiteSettings: () => Promise<void>;
  campaigns: BroadcastCampaign[];
  addCampaign: (campaign: Omit<BroadcastCampaign, 'id' | 'created_at'>, silent?: boolean) => void;
  deleteCampaign: (id: string) => void;
  globalBanner: GlobalBannerConfig;
  updateGlobalBanner: (updates: Partial<GlobalBannerConfig>) => void;
  adSenseConfig: AdSenseSettings;
  updateAdSenseConfig: (
    next: AdSenseSettings
  ) => Promise<{ ok: boolean; error?: string; syncedToSupabase?: boolean }>;
  valuationLetters: BankValuationLetter[];
  saveValuationLetter: (letter: Omit<BankValuationLetter, 'id' | 'created_at'>) => BankValuationLetter;
  deleteValuationLetter: (id: string) => void;
  supabaseTestSession: SupabaseTestSession | null;
  supabaseCatalogMeta: SupabaseCatalogMeta;
  offlineCatalogState: OfflineCatalogState;
  refreshSupabaseCatalog: (options?: {
    listingsTable?: string;
    imagesTable?: string;
    includeDemo?: boolean;
    silent?: boolean;
    forceRefresh?: boolean;
  }) => Promise<{ ok: boolean; count: number; error?: string }>;
  importSupabaseProfileForTest: (
    profile: UserProfile,
    importedTrucks: TruckItem[],
    options?: { replaceCatalog?: boolean; switchActiveUser?: boolean }
  ) => void;
  clearSupabaseTestImport: () => void;
  toasts: Toast[];
  showToast: (message: string, type?: 'success' | 'error' | 'info' | 'warning') => void;
  removeToast: (id: string) => void;
  activeRoute: string;
  navigate: (route: string, options?: NavigateOptions) => void;
  goBack: (fallbackRoute?: string) => void;
  goForward: () => void;
  syncFromPopState: (route: string, historyState?: unknown) => void;
  canGoBack: boolean;
  canGoForward: boolean;
  backDestination: BackDestination | null;
  forwardDestination: ForwardDestination | null;
  routeBreadcrumbs: RouteBreadcrumb[];
  currentRouteLabel: string;
  prefetch: (route: string) => void;
  darkMode: boolean;
  setDarkMode: (val: boolean) => void;
  themeMode: ThemeMode;
  toggleTheme: () => void;
}

const ToastContext = createContext<ToastContextType | undefined>(undefined);
const NavigateActionsContext = createContext<NavigateActionsContextType | undefined>(undefined);
const FavoritesContext = createContext<FavoritesContextType | undefined>(undefined);
const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const storage = typeof window !== 'undefined' ? window.localStorage : null;
  const hydratedRef = useRef(false);
  const toastTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const storageWriterRef = useRef<IdleStorageWriter | null>(null);
  if (!storageWriterRef.current) {
    storageWriterRef.current = createIdleStorageWriter(storage);
  }

  const [users, setUsers] = useState<UserProfile[]>(() => {
    const stored = safeStorageRead<UserProfile[]>(storage, 'cv_users_v1', INITIAL_USERS);
    const existingIds = new Set(stored.map((u) => u.id));
    const missingDefaults = INITIAL_USERS.filter((u) => !existingIds.has(u.id));
    return missingDefaults.length > 0 ? [...stored, ...missingDefaults] : stored;
  });
  // A sessão começa sempre como visitante; privilégios só podem vir da autenticação.
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [userRole, setUserRole] = useState<UserRole>('comprador');
  // Security: Keep session bearer token strictly in memory (never localStorage/sessionStorage)
  const authTokenRef = useRef<string | null>(null);
  const initialCatalogBootRef = useRef<{
    trucks: TruckItem[];
    fromSupabaseCache: boolean;
    cachedCount: number;
  } | null>(null);
  if (!initialCatalogBootRef.current) {
    const cachedSupabase = safeStorageRead<TruckItem[]>(storage, SUPABASE_CATALOG_CACHE_KEY, []);
    const storedLocal = safeStorageRead<TruckItem[]>(storage, 'cv_trucks_v2', INITIAL_TRUCKS);
    const savedPrefs = safeStorageRead<{ includeDemo?: boolean }>(storage, SUPABASE_CATALOG_PREFS_KEY, {});
    const demoSeedVersion = storage?.getItem('cv_demo_seed_version_v1') || '';
    let localWithLatestDemo = storedLocal;
    if (demoSeedVersion !== '4') {
      const showcaseById = new Map(
        INITIAL_TRUCKS.filter((t) => TEST_SHOWCASE_TRUCK_IDS.has(t.id)).map((t) => [t.id, t])
      );
      const updatedLocal = storedLocal.map((item) => {
        const fresh = showcaseById.get(item.id);
        return fresh ? { ...item, imagens: fresh.imagens, descricao: fresh.descricao } : item;
      });
      const existingLocalIds = new Set(updatedLocal.map((t) => t.id));
      const missingSeedTrucks = INITIAL_TRUCKS.filter((t) => !existingLocalIds.has(t.id));
      localWithLatestDemo =
        missingSeedTrucks.length > 0 ? [...updatedLocal, ...missingSeedTrucks] : updatedLocal;
      try {
        storage?.setItem('cv_demo_seed_version_v1', '4');
      } catch {
        // Ignore storage quota errors
      }
    }
    const defaultIncludeDemo = savedPrefs.includeDemo !== false;
    if (Array.isArray(cachedSupabase) && cachedSupabase.length > 0) {
      const sbIds = new Set(cachedSupabase.map((t) => t.id));
      const customLocalAds = localWithLatestDemo.filter(
        (t) => !t.id.startsWith('sb-') && !INITIAL_TRUCK_ID_SET.has(t.id) && !sbIds.has(t.id)
      );
      const testShowcaseAds = defaultIncludeDemo
        ? INITIAL_TRUCKS.filter((t) => TEST_SHOWCASE_TRUCK_IDS.has(t.id) && !sbIds.has(t.id))
        : [];
      const legacyDemoAds = defaultIncludeDemo
        ? INITIAL_TRUCKS.filter((t) => !TEST_SHOWCASE_TRUCK_IDS.has(t.id) && !sbIds.has(t.id))
        : [];
      initialCatalogBootRef.current = {
        trucks: [...testShowcaseAds, ...cachedSupabase, ...customLocalAds, ...legacyDemoAds],
        fromSupabaseCache: true,
        cachedCount: cachedSupabase.length,
      };
    } else {
      const testShowcaseAds = localWithLatestDemo.filter((t) => TEST_SHOWCASE_TRUCK_IDS.has(t.id));
      const remainingLocal = localWithLatestDemo.filter((t) => !TEST_SHOWCASE_TRUCK_IDS.has(t.id));
      initialCatalogBootRef.current = {
        trucks: [...testShowcaseAds, ...remainingLocal],
        fromSupabaseCache: false,
        cachedCount: 0,
      };
    }
  }
  const [trucks, setTrucks] = useState<TruckItem[]>(() => initialCatalogBootRef.current!.trucks);
  const [partners, setPartners] = useState<PartnerStore[]>(INITIAL_PARTNERS);
  const [planos, setPlanos] = useState<PlanItem[]>(INITIAL_PLANOS);
  const [vipUserIds, setVipUserIds] = useState<string[]>(() =>
    safeStorageRead<string[]>(storage, 'cv_vip_user_ids_v1', [])
  );
  const planosRef = useRef(planos);
  planosRef.current = planos;
  const vipUserIdsRef = useRef(vipUserIds);
  vipUserIdsRef.current = vipUserIds;
  const [favorites, setFavorites] = useState<string[]>(() =>
    safeStorageRead(storage, 'cv_favorites', [])
  );
  const [priceWatches, setPriceWatches] = useState<PriceWatchItem[]>(() =>
    pruneBoundedList(safeStorageRead(storage, 'cv_price_watches_v1', []), STORAGE_LIMITS.priceWatches)
  );
  const [priceAlerts, setPriceAlerts] = useState<PriceDropAlert[]>(() =>
    pruneBoundedList(safeStorageRead(storage, 'cv_price_alerts_v1', []), STORAGE_LIMITS.priceAlerts)
  );
  const [savedSearches, setSavedSearches] = useState<{ id: string; termo: string; filtros: any; created_at?: string }[]>(() =>
    pruneBoundedList(safeStorageRead(storage, 'cv_saved_searches', []), STORAGE_LIMITS.savedSearches)
  );
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(() =>
    pruneBoundedList(
      safeStorageRead(storage, 'cv_messages', [
        {
          id: 'msg-1',
          truck_id: 'truck-1',
          sender_id: 'user-vendedor-1',
          receiver_id: 'user-admin-1',
          mensagem: 'Olá, tenho interesse neste Mercedes-Benz Actros 2651. Aceita troca?',
          created_at: new Date(Date.now() - 3600000).toISOString(),
          lida: false,
        },
      ]),
      STORAGE_LIMITS.chatMessages
    )
  );
  const [activeChatTruckId, setActiveChatTruckId] = useState<string | null>(null);
  const activeChatTruckIdRef = useRef<string | null>(null);
  activeChatTruckIdRef.current = activeChatTruckId;
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>(() =>
    pruneBoundedList(
      safeStorageRead(storage, 'cv_audit_logs', [
        createAuditEntry(
          'user-admin-1',
          'SISTEMA_INICIADO',
          'Console administrativo inicializado com RLS e validação server-side ativa'
        ),
      ]),
      STORAGE_LIMITS.auditLogs
    )
  );
  const [siteSettings, setSiteSettings] = useState<SiteSettings>(() =>
    mergeWithDefaultSiteSettings(
      safeStorageRead<Partial<SiteSettings>>(storage, 'cv_site_settings', {})
    )
  );
  const [siteAppearanceMeta, setSiteAppearanceMeta] = useState<SiteAppearanceMeta>({
    source: 'default',
    supabaseConfigured: false,
    supabaseTableReady: false,
    supabaseBucketReady: false,
  });
  const siteSettingsRef = useRef<SiteSettings>(siteSettings);
  siteSettingsRef.current = siteSettings;
  const [campaigns, setCampaigns] = useState<BroadcastCampaign[]>(() =>
    pruneBoundedList(safeStorageRead(storage, 'cv_campaigns_v1', INITIAL_CAMPAIGNS), STORAGE_LIMITS.campaigns)
  );
  const [globalBanner, setGlobalBanner] = useState<GlobalBannerConfig>(() => ({
    ...DEFAULT_GLOBAL_BANNER,
    ...safeStorageRead<Partial<GlobalBannerConfig>>(storage, 'cv_global_banner_v1', {}),
  }));
  const [adSenseConfig, setAdSenseConfig] = useState<AdSenseSettings>(() => {
    const stored = safeStorageRead<Partial<AdSenseSettings> | null>(
      storage,
      'cv_adsense_config_v1',
      null
    );
    if (!stored || typeof stored !== 'object') return DEFAULT_ADSENSE_SETTINGS;
    const validated = validateAdSenseSettings({
      ...DEFAULT_ADSENSE_SETTINGS,
      ...stored,
      slots: Array.isArray(stored.slots) ? stored.slots : DEFAULT_ADSENSE_SETTINGS.slots,
    });
    return validated.ok ? validated.value : DEFAULT_ADSENSE_SETTINGS;
  });
  const [valuationLetters, setValuationLetters] = useState<BankValuationLetter[]>(() =>
    pruneBoundedList(
      safeStorageRead(storage, 'cv_valuation_letters_v1', []),
      STORAGE_LIMITS.valuationLetters
    )
  );
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [supabaseTestSession, setSupabaseTestSession] = useState<SupabaseTestSession | null>(null);
  const [supabaseCatalogMeta, setSupabaseCatalogMeta] = useState<SupabaseCatalogMeta>(() => {
    const prefs = safeStorageRead<{
      listingsTable?: string;
      imagesTable?: string;
      includeDemo?: boolean;
    }>(storage, SUPABASE_CATALOG_PREFS_KEY, {});
    const bootedFromCache = Boolean(initialCatalogBootRef.current?.fromSupabaseCache);
    const cachedCount = initialCatalogBootRef.current?.cachedCount ?? 0;
    return {
      source: bootedFromCache ? 'supabase' : 'local',
      configured: bootedFromCache,
      loading: !bootedFromCache,
      listingsTable: prefs.listingsTable || null,
      imagesTable: prefs.imagesTable || null,
      totalCount: bootedFromCache ? cachedCount : INITIAL_TRUCKS.length,
      loadedCount: cachedCount,
      includeDemo: prefs.includeDemo !== false,
      availableTables: [],
    };
  });
  const supabaseCatalogMetaRef = useRef(supabaseCatalogMeta);
  supabaseCatalogMetaRef.current = supabaseCatalogMeta;
  const initialCatalogSig = computeCatalogSignature(initialCatalogBootRef.current?.trucks ?? []);
  const lastCatalogSignatureRef = useRef<string>(initialCatalogSig);
  const lastSupabaseCacheSigRef = useRef<string>('');
  const lastIdbCatalogSigRef = useRef<string>(initialCatalogSig);
  const lastLocalTrucksSigRef = useRef<string>(initialCatalogSig);
  const liveCatalogLoadedRef = useRef<boolean>(false);
  const isOnline = useOnlineStatus();
  const prevOnlineRef = useRef<boolean>(isOnline);
  const [offlineCacheMeta, setOfflineCacheMeta] = useState<{
    usingOfflineCache: boolean;
    cachedCount: number;
    lastCachedAt?: string;
    source?: 'supabase' | 'local';
  }>(() => ({
    usingOfflineCache: !isOnline,
    cachedCount: initialCatalogBootRef.current?.trucks.length ?? 0,
    source: initialCatalogBootRef.current?.fromSupabaseCache ? 'supabase' : 'local',
  }));
  const viewedTruckIdsRef = useRef<Set<string>>(new Set());
  const preSupabaseSnapshotRef = useRef<{
    user: UserProfile | null;
    role: UserRole;
    trucks: TruckItem[];
  } | null>(null);
  const initialRoute =
    typeof window !== 'undefined'
      ? normalizeRoute(window.location.pathname + window.location.search)
      : '/';
  const [activeRoute, setActiveRoute] = useState<string>(initialRoute);
  const [navHistory, setNavHistory] = useState<NavigationHistoryState>(() =>
    createInitialHistory(initialRoute)
  );
  const navHistoryRef = useRef<NavigationHistoryState>(navHistory);
  navHistoryRef.current = navHistory;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const state = window.history.state as { cvNavIndex?: number } | null;
    if (typeof state?.cvNavIndex !== 'number') {
      window.history.replaceState(
        { ...(state && typeof state === 'object' ? state : {}), cvNavIndex: 0 },
        '',
        window.location.pathname + window.location.search
      );
    }
  }, []);
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return resolveInitialTheme(storage?.getItem(THEME_STORAGE_KEY)) === 'dark';
    } catch {
      return false;
    }
  });

  const themeMode: ThemeMode = darkMode ? 'dark' : 'light';

  const toggleTheme = useCallback(() => {
    setDarkMode((prev) => toggleThemeMode(prev ? 'dark' : 'light') === 'dark');
  }, []);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', darkMode);
      document.documentElement.setAttribute('data-theme', darkMode ? 'dark' : 'light');
    }
    try {
      storage?.setItem(THEME_STORAGE_KEY, darkMode ? 'dark' : 'light');
    } catch {
      // ignore storage quota failures
    }
  }, [darkMode, storage]);

  // Refs for stable callbacks without re-creating function references on state changes
  const currentUserRef = useRef(currentUser);
  currentUserRef.current = currentUser;
  const userRoleRef = useRef(userRole);
  userRoleRef.current = userRole;
  const usersRef = useRef(users);
  usersRef.current = users;
  const trucksRef = useRef(trucks);
  trucksRef.current = trucks;
  const partnersRef = useRef(partners);
  partnersRef.current = partners;
  const campaignsRef = useRef(campaigns);
  campaignsRef.current = campaigns;
  const valuationLettersRef = useRef(valuationLetters);
  valuationLettersRef.current = valuationLetters;

  useEffect(() => {
    hydratedRef.current = true;
    const handleFlush = () => {
      storageWriterRef.current?.flushAll();
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        storageWriterRef.current?.flushAll();
      }
    };
    window.addEventListener('pagehide', handleFlush);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('pagehide', handleFlush);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      storageWriterRef.current?.dispose();
      toastTimersRef.current.forEach((timer) => clearTimeout(timer));
      toastTimersRef.current.clear();
    };
  }, []);

  // Hydrate public site-wide banner & partner verification overlays for all visitors
  useEffect(() => {
    let active = true;
    void fetchPublicGlobalBanner().then((remoteBanner) => {
      if (!active || !remoteBanner) return;
      startTransition(() => {
        setGlobalBanner(remoteBanner);
      });
    });
    void fetchPublicPartnersApi().then((res) => {
      if (!active || !res.ok || !res.partners) return;
      const remotePartners = res.partners;
      const remoteById = new Map(remotePartners.map((p) => [p.id, p]));
      startTransition(() => {
        setPartners((prev) => {
          const merged = prev.map((p) => {
            const remote = remoteById.get(p.id);
            return remote
              ? {
                  ...p,
                  ...remote,
                  verificado: remote.verificado,
                  origem: remote.origem || p.origem || 'demo',
                }
              : p;
          });
          for (const remote of remotePartners) {
            if (!merged.some((p) => p.id === remote.id)) {
              merged.push(remote);
            }
          }
          return merged;
        });
      });
    });
    void fetchPlansAndVipApi().then((res) => {
      if (!active || !res.ok) return;
      startTransition(() => {
        if (Array.isArray(res.plans) && res.plans.length > 0) {
          setPlanos(res.plans);
        }
        if (Array.isArray(res.vipUserIds)) {
          setVipUserIds(res.vipUserIds);
          storageWriterRef.current?.enqueue('cv_vip_user_ids_v1', res.vipUserIds);
        }
      });
    });
    return () => {
      active = false;
    };
  }, []);

  // Hydrate privileged server state only after a server-authenticated admin session exists.
  useEffect(() => {
    if (currentUser?.role !== 'admin' || !authTokenRef.current) return;
    let active = true;
    void fetchBroadcastState().then((remote) => {
      if (!active || !remote) return;
      startTransition(() => {
        if (Array.isArray(remote.campaigns) && remote.campaigns.length > 0) {
          setCampaigns((prev) => {
            const seen = new Set<string>();
            const merged: BroadcastCampaign[] = [];
            for (const c of [...remote.campaigns, ...prev]) {
              if (!seen.has(c.id)) {
                seen.add(c.id);
                merged.push(c);
              }
            }
            return pruneBoundedList(merged, STORAGE_LIMITS.campaigns);
          });
        }
        if (remote.globalBanner) {
          setGlobalBanner(remote.globalBanner);
        }
        if (remote.adSenseConfig) {
          const validated = validateAdSenseSettings(remote.adSenseConfig);
          if (validated.ok) {
            setAdSenseConfig(validated.value);
          }
        }
      });
    });
    void fetchAdminUsersApi().then((res) => {
      if (!active || !res.ok || !res.users) return;
      const remoteUsers = res.users;
      startTransition(() => {
        setUsers((prev) => {
          const byId = new Map<string, UserProfile>();
          for (const localUser of prev) {
            byId.set(localUser.id, localUser);
          }
          for (const remoteUser of remoteUsers) {
            byId.set(remoteUser.id, remoteUser);
          }
          return Array.from(byId.values());
        });
      });
    });
    return () => {
      active = false;
    };
  }, [currentUser]);

  // Idle-batched non-blocking persistence (zero main-thread jank on interactions)
  useEffect(() => {
    if (!hydratedRef.current) return;
    storageWriterRef.current?.enqueue('cv_users_v1', users);
  }, [users]);

  useEffect(() => {
    if (!hydratedRef.current) return;
    const currentSig = computeCatalogSignature(trucks);
    if (currentSig === lastLocalTrucksSigRef.current) return;
    lastLocalTrucksSigRef.current = currentSig;

    // Never serialize the full live Supabase catalog into cv_trucks_v2 on every render/view change.
    // When Supabase is active, persist only locally-created custom ads here (Supabase cache lives in cv_sb_catalog_cache_v1).
    if (supabaseCatalogMetaRef.current.source === 'supabase') {
      const customLocalAds = trucks.filter(
        (t) => !t.id.startsWith('sb-') && !INITIAL_TRUCK_ID_SET.has(t.id)
      );
      if (customLocalAds.length > 0) {
        storageWriterRef.current?.enqueue('cv_trucks_v2', customLocalAds);
      }
      return;
    }
    storageWriterRef.current?.enqueue('cv_trucks_v2', trucks);
  }, [trucks]);

  // Hydrate latest loaded catalog from IndexedDB on boot (enables full offline browsing)
  useEffect(() => {
    let active = true;
    void loadOfflineCatalogListings().then((snapshot) => {
      if (!active || snapshot.listings.length === 0) return;

      const meta = snapshot.meta;
      setOfflineCacheMeta((prev) => ({
        ...prev,
        cachedCount: snapshot.listings.length,
        lastCachedAt: meta?.savedAt ?? prev.lastCachedAt,
        source: meta?.source ?? prev.source,
        usingOfflineCache: !navigator.onLine ? true : prev.usingOfflineCache,
      }));

      // Apply IndexedDB listings if live network sync hasn't completed yet and IndexedDB is richer or offline
      if (!liveCatalogLoadedRef.current) {
        const shouldHydrateFromIdb =
          !navigator.onLine ||
          (meta?.source === 'supabase' &&
            snapshot.listings.length >= trucksRef.current.length) ||
          trucksRef.current.length === 0;

        if (shouldHydrateFromIdb) {
          const nextSig = computeCatalogSignature(snapshot.listings);
          if (nextSig !== lastCatalogSignatureRef.current) {
            lastCatalogSignatureRef.current = nextSig;
            lastIdbCatalogSigRef.current = nextSig;
            startTransition(() => {
              setTrucks(snapshot.listings);
            });
          }
          if (meta?.source === 'supabase') {
            startTransition(() => {
              setSupabaseCatalogMeta((prev) => ({
                ...prev,
                source: 'supabase',
                configured: true,
                loading: false,
                host: meta.host ?? prev.host,
                listingsTable: meta.listingsTable ?? prev.listingsTable,
                imagesTable: meta.imagesTable ?? prev.imagesTable,
                totalCount: meta.totalCount,
                loadedCount: snapshot.listings.length,
                lastSyncedAt: meta.savedAt ?? prev.lastSyncedAt,
              }));
            });
          }
        }
      }
    });

    return () => {
      active = false;
    };
  }, []);

  // Automatically persist the latest loaded catalog listings to IndexedDB (debounced off main thread)
  useEffect(() => {
    if (!hydratedRef.current || trucks.length === 0) return;
    const sig = computeCatalogSignature(trucks);
    if (sig === lastIdbCatalogSigRef.current) return;

    const timer = setTimeout(() => {
      const meta = supabaseCatalogMetaRef.current;
      void saveOfflineCatalogListings(trucks, {
        source: meta.source,
        listingsTable: meta.listingsTable,
        imagesTable: meta.imagesTable,
        host: meta.host,
        totalCount: Math.max(meta.totalCount || 0, trucks.length),
      }).then((saved) => {
        if (!saved) return;
        lastIdbCatalogSigRef.current = sig;
        setOfflineCacheMeta((prev) => ({
          ...prev,
          cachedCount: saved.itemCount,
          lastCachedAt: saved.savedAt,
          source: saved.source,
        }));
      });
    }, 250);

    return () => clearTimeout(timer);
  }, [trucks]);

  useEffect(() => {
    if (!hydratedRef.current) return;
    storageWriterRef.current?.enqueue('cv_favorites', favorites);
  }, [favorites]);

  useEffect(() => {
    if (!hydratedRef.current) return;
    storageWriterRef.current?.enqueue('cv_price_watches_v1', priceWatches);
  }, [priceWatches]);

  useEffect(() => {
    if (!hydratedRef.current) return;
    storageWriterRef.current?.enqueue('cv_price_alerts_v1', priceAlerts);
  }, [priceAlerts]);

  useEffect(() => {
    if (!hydratedRef.current) return;
    storageWriterRef.current?.enqueue('cv_saved_searches', savedSearches);
  }, [savedSearches]);

  const chatSyncBridgeRef = useRef<ChatPreviewSyncBridge | null>(null);
  const applyingRemoteChatSyncRef = useRef(false);

  useEffect(() => {
    const bridge = createChatPreviewSyncBridge({
      onRemoteMessages: (remoteMessages) => {
        applyingRemoteChatSyncRef.current = true;
        setChatMessages((prev) => mergeSyncedChatMessages(prev, remoteMessages));
      },
    });
    chatSyncBridgeRef.current = bridge;
    return () => {
      bridge.dispose();
      chatSyncBridgeRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!hydratedRef.current) return;
    storageWriterRef.current?.enqueue('cv_messages', chatMessages);
    if (applyingRemoteChatSyncRef.current) {
      applyingRemoteChatSyncRef.current = false;
      return;
    }
    chatSyncBridgeRef.current?.publish(chatMessages);
  }, [chatMessages]);

  useEffect(() => {
    if (!hydratedRef.current) return;
    storageWriterRef.current?.enqueue('cv_audit_logs', auditLogs);
  }, [auditLogs]);

  useEffect(() => {
    if (!hydratedRef.current) return;
    storageWriterRef.current?.enqueue('cv_site_settings', siteSettings);
  }, [siteSettings]);

  useEffect(() => {
    if (!hydratedRef.current) return;
    storageWriterRef.current?.enqueue('cv_campaigns_v1', campaigns);
  }, [campaigns]);

  useEffect(() => {
    if (!hydratedRef.current) return;
    storageWriterRef.current?.enqueue('cv_global_banner_v1', globalBanner);
  }, [globalBanner]);

  useEffect(() => {
    if (!hydratedRef.current) return;
    storageWriterRef.current?.enqueue('cv_adsense_config_v1', adSenseConfig);
  }, [adSenseConfig]);

  useEffect(() => {
    if (!hydratedRef.current) return;
    storageWriterRef.current?.enqueue('cv_valuation_letters_v1', valuationLetters);
  }, [valuationLetters]);

  const recordAudit = useCallback((acao: string, detalhes: string) => {
    const uid = currentUserRef.current?.id || 'system';
    setAuditLogs((prev) =>
      pruneBoundedList([createAuditEntry(uid, acao, detalhes), ...prev], STORAGE_LIMITS.auditLogs)
    );
  }, []);

  const removeToast = useCallback((id: string) => {
    const existing = toastTimersRef.current.get(id);
    if (existing) {
      clearTimeout(existing);
      toastTimersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (message: string, type: 'success' | 'error' | 'info' | 'warning' = 'success') => {
      const id = Math.random().toString(36).substring(2, 9);
      setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
      const timer = setTimeout(() => {
        removeToast(id);
      }, 4000);
      toastTimersRef.current.set(id, timer);
    },
    [removeToast]
  );

  const navigate = useCallback(
    (route: string, options?: NavigateOptions) => {
      const normalized = normalizeRoute(route);
      prefetchRoute(normalized);
      if (!options?.skipClickTracking) {
        recordRouteClick(normalized);
      }

      const currentScrollY = typeof window !== 'undefined' ? window.scrollY : 0;
      const nextHistory = pushHistoryRoute(navHistoryRef.current, normalized, currentScrollY, {
        replace: options?.replace,
      });
      navHistoryRef.current = nextHistory;
      setNavHistory(nextHistory);

      if (typeof window !== 'undefined') {
        const currentBrowserRoute = normalizeRoute(
          window.location.pathname + window.location.search
        );
        const browserState = window.history.state as { cvMobileMenu?: boolean } | null;
        const shouldReplaceBrowserEntry = Boolean(options?.replace || browserState?.cvMobileMenu);

        if (shouldReplaceBrowserEntry) {
          window.history.replaceState({ cvNavIndex: nextHistory.index }, '', normalized);
        } else if (currentBrowserRoute !== normalized) {
          window.history.pushState({ cvNavIndex: nextHistory.index }, '', normalized);
        }
      }

      startTransition(() => {
        setActiveRoute(normalized);
      });
      if (typeof window !== 'undefined') {
        window.scrollTo(0, 0);
      }
    },
    []
  );

  const syncFromPopState = useCallback((route: string, historyState?: unknown) => {
    const normalized = normalizeRoute(route);
    const current = navHistoryRef.current.entries[navHistoryRef.current.index];
    if (current && current.route === normalized) {
      return;
    }

    const browserIndex =
      historyState &&
      typeof historyState === 'object' &&
      typeof (historyState as { cvNavIndex?: unknown }).cvNavIndex === 'number'
        ? (historyState as { cvNavIndex: number }).cvNavIndex
        : null;

    const currentScrollY = typeof window !== 'undefined' ? window.scrollY : 0;
    const { state: nextHistory, restoreScrollY } = syncPopStateRoute(
      navHistoryRef.current,
      normalized,
      currentScrollY,
      browserIndex
    );
    navHistoryRef.current = nextHistory;
    setNavHistory(nextHistory);
    prefetchRoute(normalized);

    startTransition(() => {
      setActiveRoute(normalized);
    });

    if (typeof window !== 'undefined') {
      requestAnimationFrame(() => {
        window.scrollTo(0, restoreScrollY);
      });
    }
  }, []);

  const goBack = useCallback(
    (fallbackRoute?: string) => {
      const dest = getBackDestination(navHistoryRef.current);
      if (dest?.isHistoryBack && typeof window !== 'undefined') {
        window.history.back();
        return;
      }
      const target = fallbackRoute || dest?.route || '/';
      navigate(target, { skipClickTracking: true });
    },
    [navigate]
  );

  const goForward = useCallback(() => {
    if (navHistoryRef.current.index + 1 < navHistoryRef.current.entries.length && typeof window !== 'undefined') {
      window.history.forward();
    }
  }, []);

  const backDestination = useMemo(() => getBackDestination(navHistory), [navHistory]);
  const forwardDestination = useMemo(() => getForwardDestination(navHistory), [navHistory]);
  const currentRouteMeta = useMemo(() => getRouteMeta(activeRoute), [activeRoute]);
  const canGoBack = Boolean(backDestination);
  const canGoForward = Boolean(forwardDestination);

  const logoutInFlightRef = useRef(false);

  const logout = useCallback(async () => {
    if (logoutInFlightRef.current) return;
    logoutInFlightRef.current = true;
    const prevName = currentUserRef.current?.nome;
    const tokenToRevoke = authTokenRef.current;
    let serverConfirmed = false;
    try {
      serverConfirmed = await logoutAccountApi(tokenToRevoke);
    } finally {
      authTokenRef.current = null;
      setServerAuthToken(null);
      setCurrentUser(null);
      setUserRole('comprador');
      logoutInFlightRef.current = false;
    }
    recordAudit(
      'LOGOUT',
      `Sessão encerrada (${prevName || 'usuário'})${serverConfirmed ? '' : ' [revogação no servidor não confirmada]'}`
    );
    showToast(
      serverConfirmed || !tokenToRevoke
        ? 'Você saiu da sua conta. Navegando como visitante.'
        : 'Sessão encerrada neste navegador, mas não foi possível confirmar a revogação no servidor.',
      serverConfirmed || !tokenToRevoke ? 'info' : 'warning'
    );
    const path = window.location.pathname;
    if (
      path.startsWith('/painel') ||
      path.startsWith('/admin') ||
      path === '/anunciar' ||
      path === '/animar-video'
    ) {
      navigate('/', { skipClickTracking: true });
    }
  }, [navigate, recordAudit, showToast]);

  const switchRole = useCallback(
    async (mode: AccessMode) => {
      if (!import.meta.env.DEV) return;
      if (mode === 'visitante') {
        await logout();
        return;
      }
      authTokenRef.current = null;
      setServerAuthToken(null);
      setUserRole(mode);
      const list = usersRef.current;
      const matched =
        list.find((u) => u.role === mode) ||
        INITIAL_USERS.find((u) => u.role === mode) || {
          ...list[0],
          id: `user-${mode}-preview`,
          role: mode,
          nome: `Usuário (${mode})`,
        };
      setCurrentUser(matched);

      const devSession = await requestDevSessionApi(mode);
      const effectiveUser = devSession.user || matched;
      if (devSession.token) {
        authTokenRef.current = devSession.token;
        setServerAuthToken(devSession.token);
        if (devSession.user) {
          setCurrentUser(devSession.user);
        }
      }
      if (effectiveUser?.role === 'revenda') {
        setPartners((prev) => syncPartnerStoreForUser(prev, effectiveUser));
      }

      recordAudit('TROCA_PERFIL', `Perfil alterado para ${mode.toUpperCase()}`);
      showToast(`Perfil ativo: ${mode.toUpperCase()}`, 'info');
    },
    [logout, recordAudit, showToast]
  );

  const registerAccount = useCallback(
    async (payload: RegistrationPayloadInput) => {
      const resp = await registerAccountApi(payload);
      if (resp.error || !resp.user) {
        return { ok: false, error: resp.error || 'Não foi possível criar a conta.' };
      }

      const newUser = resp.user;
      authTokenRef.current = resp.token || null;
      setServerAuthToken(resp.token || null);

      setUsers((prev) => {
        const filtered = prev.filter((u) => u.email.toLowerCase() !== newUser.email.toLowerCase());
        return [newUser, ...filtered];
      });
      setCurrentUser(newUser);
      setUserRole(newUser.role);
      setPartners((prev) => syncPartnerStoreForUser(prev, newUser));
      recordAudit(
        'CADASTRO_CONTA',
        `Nova conta criada (${newUser.role.toUpperCase()}): ${newUser.nome}${newUser.supabase_synced ? ' [Supabase]' : ''}`
      );
      showToast(
        resp.supabaseSynced
          ? `Conta criada e sincronizada no Supabase! Bem-vindo, ${newUser.nome}.`
          : `Conta criada com sucesso! Bem-vindo, ${newUser.nome}.`,
        'success'
      );

      return {
        ok: true,
        supabaseSynced: resp.supabaseSynced,
        supabaseMessage: resp.supabaseMessage,
      };
    },
    [recordAudit, showToast]
  );

  const loginAccount = useCallback(
    async (email: string, senha: string) => {
      const normalizedEmail = email.trim().toLowerCase();
      const apiResp = await loginAccountApi(normalizedEmail, senha);
      if (apiResp.user) {
        authTokenRef.current = apiResp.token || null;
        setServerAuthToken(apiResp.token || null);
        setUsers((prev) => {
          const filtered = prev.filter((u) => u.id !== apiResp.user!.id && u.email.toLowerCase() !== apiResp.user!.email.toLowerCase());
          return [apiResp.user!, ...filtered];
        });
        setCurrentUser(apiResp.user);
        setUserRole(apiResp.user.role);
        setPartners((prev) => syncPartnerStoreForUser(prev, apiResp.user!));
        recordAudit('LOGIN', `Acesso autenticado: ${apiResp.user.email} (${apiResp.user.role})`);
        showToast(`Bem-vindo, ${apiResp.user.nome}!`, 'success');
        return { ok: true, user: apiResp.user };
      }

      // Allow signing into built-in demo profiles in DEV with a real server-issued dev token
      const demoMatch = usersRef.current.find(
        (u) => u.email.toLowerCase() === normalizedEmail && u.ativo
      );
      if (import.meta.env.DEV && demoMatch && senha.trim().length >= 4) {
        const devSession = await requestDevSessionApi(demoMatch.role);
        authTokenRef.current = devSession.token || null;
        setServerAuthToken(devSession.token || null);
        const activeUser = devSession.user || demoMatch;
        setCurrentUser(activeUser);
        setUserRole(activeUser.role);
        setPartners((prev) => syncPartnerStoreForUser(prev, activeUser));
        recordAudit('LOGIN_DEMO', `Acesso ao perfil de demonstração: ${activeUser.email} (${activeUser.role})`);
        showToast(`Bem-vindo, ${activeUser.nome}!`, 'success');
        return { ok: true, user: activeUser };
      }

      return {
        ok: false,
        error: apiResp.error || 'E-mail ou senha incorretos.',
      };
    },
    [recordAudit, showToast]
  );

  const updateCurrentUserProfile = useCallback(
    async (updates: ProfileSocialUpdateInput) => {
      const activeUser = currentUserRef.current;
      if (!activeUser) {
        return { ok: false, error: 'Faça login para editar seu perfil.' };
      }

      const validated = validateProfileUpdatePayload(updates, activeUser.role);
      if (!validated.ok) {
        return { ok: false, error: validated.error };
      }

      let finalUser: UserProfile = {
        ...activeUser,
        ...validated.value,
        updated_at: new Date().toISOString(),
      };
      let supabaseSynced = Boolean(activeUser.supabase_synced);
      let supabaseMessage: string | undefined;

      if (authTokenRef.current) {
        const apiResp = await updateMyProfileApi(updates, authTokenRef.current);
        if (apiResp.error) {
          return { ok: false, error: apiResp.error };
        }
        if (apiResp.user) {
          finalUser = apiResp.user;
        }
        if (apiResp.token) {
          authTokenRef.current = apiResp.token;
          setServerAuthToken(apiResp.token);
        }
        supabaseSynced = Boolean(apiResp.supabaseSynced);
        supabaseMessage = apiResp.supabaseMessage;
      }

      setCurrentUser(finalUser);
      setUserRole(finalUser.role);
      setUsers((prev) => prev.map((u) => (u.id === finalUser.id ? finalUser : u)));
      setPartners((prev) => syncPartnerStoreForUser(prev, finalUser));
      recordAudit(
        'ATUALIZACAO_PERFIL',
        `Perfil e redes sociais atualizados (${finalUser.nome})`
      );
      showToast(
        supabaseSynced
          ? 'Perfil e redes sociais salvos e sincronizados com o Supabase!'
          : 'Perfil e redes sociais atualizados com sucesso!',
        'success'
      );

      return { ok: true, supabaseSynced, supabaseMessage };
    },
    [recordAudit, showToast]
  );

  const refreshSessionFromServer = useCallback(async () => {
    const restored = await restoreSessionApi();
    if (restored.authenticated && restored.user && restored.token) {
      authTokenRef.current = restored.token;
      setServerAuthToken(restored.token);
      setUsers((prev) => {
        const filtered = prev.filter(
          (u) =>
            u.id !== restored.user!.id &&
            u.email.toLowerCase() !== restored.user!.email.toLowerCase()
        );
        return [restored.user!, ...filtered];
      });
      setCurrentUser(restored.user);
      setUserRole(restored.user.role);
      setPartners((prev) => syncPartnerStoreForUser(prev, restored.user!));
      return { authenticated: true, user: restored.user };
    }
    return { authenticated: false, user: null };
  }, []);

  const uploadCurrentUserAvatar = useCallback(
    async (payload: { imageDataUrl?: string; useGoogleAvatar?: boolean; remove?: boolean }) => {
      const activeUser = currentUserRef.current;
      if (!activeUser) {
        return { ok: false, error: 'Faça login para alterar sua foto de perfil.' };
      }

      if (!authTokenRef.current) {
        return { ok: false, error: 'Sessão de servidor indisponível. Faça login novamente.' };
      }

      const apiResp = await uploadProfileAvatarApi(payload, authTokenRef.current);
      if (apiResp.error || !apiResp.user) {
        return { ok: false, error: apiResp.error || 'Não foi possível salvar a foto de perfil.' };
      }

      const nextUser = apiResp.user;
      if (apiResp.token) {
        authTokenRef.current = apiResp.token;
        setServerAuthToken(apiResp.token);
      }

      setCurrentUser(nextUser);
      setUserRole(nextUser.role);
      setUsers((prev) => prev.map((u) => (u.id === nextUser.id ? nextUser : u)));
      setPartners((prev) => syncPartnerStoreForUser(prev, nextUser));
      recordAudit(
        'FOTO_PERFIL',
        payload.remove
          ? `Foto de perfil removida (${nextUser.nome})`
          : `Foto de perfil atualizada (${nextUser.nome})`
      );
      showToast(
        payload.remove
          ? 'Foto de perfil removida.'
          : apiResp.supabaseSynced
            ? 'Foto de perfil salva no Supabase!'
            : 'Foto de perfil atualizada com sucesso!',
        'success'
      );

      return {
        ok: true,
        avatarUrl: apiResp.avatarUrl ?? nextUser.avatar_url ?? null,
        storage: apiResp.storage,
        supabaseSynced: Boolean(apiResp.supabaseSynced),
        supabaseMessage: apiResp.supabaseMessage,
      };
    },
    [recordAudit, showToast]
  );

  const unlinkCurrentUserGoogle = useCallback(async () => {
    const activeUser = currentUserRef.current;
    if (!activeUser || !authTokenRef.current) {
      return { ok: false, error: 'Faça login para desvincular sua conta Google.' };
    }

    const apiResp = await unlinkGoogleAccountApi(authTokenRef.current);
    if (apiResp.error || !apiResp.user) {
      return { ok: false, error: apiResp.error || 'Não foi possível desvincular a conta Google.' };
    }

    const nextUser = apiResp.user;
    if (apiResp.token) {
      authTokenRef.current = apiResp.token;
      setServerAuthToken(apiResp.token);
    }

    setCurrentUser(nextUser);
    setUsers((prev) => prev.map((u) => (u.id === nextUser.id ? nextUser : u)));
    recordAudit('DESVINCULAR_GOOGLE', `Conta Google desvinculada (${nextUser.nome})`);
    showToast('Conta Google desvinculada do seu perfil.', 'info');
    return { ok: true, supabaseSynced: Boolean(apiResp.supabaseSynced) };
  }, [recordAudit, showToast]);

  const toggleUserActive = useCallback(
    (userId: string) => {
      const target = usersRef.current.find((u) => u.id === userId);
      if (!target) return;
      const previousAtivo = target.ativo;
      const previousUpdatedAt = target.updated_at;
      const nextAtivo = !previousAtivo;

      setUsers((prev) =>
        prev.map((u) =>
          u.id === userId ? { ...u, ativo: nextAtivo, updated_at: new Date().toISOString() } : u
        )
      );

      void persistAdminUserUpdateApi(userId, { ativo: nextAtivo }).then((res) => {
        if (!res.ok) {
          setUsers((prev) =>
            prev.map((u) =>
              u.id === userId ? { ...u, ativo: previousAtivo, updated_at: previousUpdatedAt } : u
            )
          );
          showToast(
            res.error || 'Não foi possível salvar a alteração de status no servidor.',
            'error'
          );
          return;
        }
        if (res.user) {
          setUsers((prev) => prev.map((u) => (u.id === userId ? res.user! : u)));
        }
        recordAudit(
          'STATUS_USUARIO',
          `Usuário ${target.nome || userId} teve status alterado para ${nextAtivo ? 'Ativo' : 'Bloqueado'}`
        );
        showToast(
          nextAtivo ? 'Usuário reativado no servidor.' : 'Usuário bloqueado e sessões revogadas.',
          'success'
        );
      });
    },
    [recordAudit, showToast]
  );

  const updateUserRole = useCallback(
    (userId: string, role: UserRole) => {
      const target = usersRef.current.find((u) => u.id === userId);
      if (!target || target.role === role) return;
      const previousRole = target.role;
      const previousUpdatedAt = target.updated_at;

      setUsers((prev) =>
        prev.map((u) =>
          u.id === userId ? { ...u, role, updated_at: new Date().toISOString() } : u
        )
      );

      void persistAdminUserUpdateApi(userId, { role }).then((res) => {
        if (!res.ok) {
          setUsers((prev) =>
            prev.map((u) =>
              u.id === userId ? { ...u, role: previousRole, updated_at: previousUpdatedAt } : u
            )
          );
          showToast(
            res.error || 'Não foi possível salvar a permissão do usuário no servidor.',
            'error'
          );
          return;
        }
        if (res.user) {
          setUsers((prev) => prev.map((u) => (u.id === userId ? res.user! : u)));
        }
        if (res.partner) {
          const provisioned = res.partner;
          setPartners((prev) => {
            const exists = prev.some((p) => p.id === provisioned.id);
            return exists
              ? prev.map((p) => (p.id === provisioned.id ? provisioned : p))
              : [provisioned, ...prev];
          });
        }
        recordAudit('PERMISSAO_USUARIO', `Cargo de ${target.nome || userId} atualizado para ${role}`);
        showToast(
          res.partner
            ? `Permissão atualizada para ${role} e loja "${res.partner.nome}" provisionada no servidor.`
            : `Permissão atualizada para ${role} no servidor.`,
          'success'
        );
      });
    },
    [recordAudit, showToast]
  );

  const updateUserPlan = useCallback(
    async (
      userId: string,
      plano_id: string,
      plano_status: 'ativo' | 'inativo' = 'ativo'
    ): Promise<{ ok: boolean; error?: string }> => {
      const target = usersRef.current.find((u) => u.id === userId);
      const previousPlanId = target?.plano_id;
      const previousPlanStatus = target?.plano_status;
      const normalizedStatus: 'ativo' | 'inativo' =
        plano_id === 'plano-gratis' ? 'ativo' : plano_status;

      setUsers((prev) =>
        prev.map((u) =>
          u.id === userId
            ? {
                ...u,
                plano_id,
                plano_status: normalizedStatus,
                updated_at: new Date().toISOString(),
              }
            : u
        )
      );

      const normalizedPlanId =
        plano_id === 'plano-revenda' || plano_id === 'plano-destaque'
          ? plano_id
          : 'plano-gratis';
      const res = await persistAdminUserPlanApi(userId, {
        plano_id: normalizedPlanId,
        plano_status: normalizedStatus,
      });
      if (!res.ok) {
        setUsers((prev) =>
          prev.map((u) =>
            u.id === userId
              ? { ...u, plano_id: previousPlanId, plano_status: previousPlanStatus }
              : u
          )
        );
        showToast(res.error || 'Não foi possível atualizar o plano do usuário no servidor.', 'error');
        return { ok: false, error: res.error };
      }

      if (res.user) {
        const updatedUser = res.user;
        setUsers((prev) => prev.map((u) => (u.id === userId ? updatedUser : u)));
        setCurrentUser((prev) => (prev && prev.id === userId ? { ...prev, ...updatedUser } : prev));
      }
      if (Array.isArray(res.vipUserIds)) {
        setVipUserIds(res.vipUserIds);
        storageWriterRef.current?.enqueue('cv_vip_user_ids_v1', res.vipUserIds);
      }

      const planName = planos.find((p) => p.id === plano_id)?.nome || plano_id;
      recordAudit(
        'ALTERACAO_PLANO_USUARIO',
        `Plano de ${target?.nome || userId} alterado para ${planName} (${normalizedStatus})`
      );
      showToast(`Plano de ${target?.nome || 'usuário'} atualizado para ${planName}.`, 'success');
      void fetchLiveSupabaseListings({ refresh: true }).then((cat) => {
        if (Array.isArray(cat.listings) && cat.listings.length > 0) {
          setTrucks(cat.listings);
        }
      });
      return { ok: true };
    },
    [planos, recordAudit, showToast]
  );

  const applyVerifiedUserProfile = useCallback((updatedUser: UserProfile) => {
    setCurrentUser((prev) => (prev && prev.id === updatedUser.id ? { ...prev, ...updatedUser } : prev));
    setUsers((prev) =>
      prev.some((u) => u.id === updatedUser.id)
        ? prev.map((u) => (u.id === updatedUser.id ? { ...u, ...updatedUser } : u))
        : [...prev, updatedUser]
    );
    setTrucks((prev) =>
      prev.map((t) =>
        t.user_id === updatedUser.id
          ? { ...t, verificado: Boolean(updatedUser.cadastro_conferido) }
          : t
      )
    );
  }, []);

  const updateUserVerification = useCallback(
    async (
      userId: string,
      cadastro_conferido: boolean
    ): Promise<{ ok: boolean; error?: string }> => {
      const target = usersRef.current.find((u) => u.id === userId);
      const res = await persistAdminUserVerificationApi(userId, cadastro_conferido);
      if (!res.ok) {
        showToast(res.error || 'Não foi possível atualizar a verificação deste usuário.', 'error');
        return { ok: false, error: res.error };
      }
      if (res.user) {
        applyVerifiedUserProfile(res.user);
      } else {
        setUsers((prev) =>
          prev.map((u) => (u.id === userId ? { ...u, cadastro_conferido } : u))
        );
        setTrucks((prev) =>
          prev.map((t) => (t.user_id === userId ? { ...t, verificado: cadastro_conferido } : t))
        );
      }
      recordAudit(
        'ADMIN_CADASTRO_CONFERIDO',
        cadastro_conferido
          ? `Cadastro Conferido ativado para ${target?.nome || userId}`
          : `Cadastro Conferido revogado para ${target?.nome || userId}`
      );
      showToast(
        cadastro_conferido
          ? `Cadastro Conferido ativado para ${target?.nome || 'usuário'}.`
          : `Cadastro Conferido revogado para ${target?.nome || 'usuário'}.`,
        'success'
      );
      return { ok: true };
    },
    [applyVerifiedUserProfile, recordAudit, showToast]
  );

  const togglePartnerVerified = useCallback(
    (partnerId: string) => {
      const target = partnersRef.current.find((p) => p.id === partnerId);
      if (!target) return;
      const previousVerificado = target.verificado;
      const nextVerificado = !previousVerificado;

      setPartners((prev) =>
        prev.map((p) => (p.id === partnerId ? { ...p, verificado: nextVerificado } : p))
      );

      void persistPartnerVerificationApi(partnerId, nextVerificado).then((res) => {
        if (!res.ok) {
          setPartners((prev) =>
            prev.map((p) => (p.id === partnerId ? { ...p, verificado: previousVerificado } : p))
          );
          showToast(
            res.error || 'Não foi possível salvar a verificação da revenda no servidor.',
            'error'
          );
          return;
        }
        recordAudit(
          'VERIFICACAO_REVENDA',
          `Selo de verificação ${nextVerificado ? 'concedido' : 'removido'} para revenda ${partnerId}`
        );
        showToast('Status de verificação da revenda salvo no servidor.', 'success');
      });
    },
    [recordAudit, showToast]
  );

  const updatePlan = useCallback(
    async (
      planId: string,
      patch: Partial<Omit<PlanItem, 'id'>>
    ): Promise<{ ok: boolean; error?: string }> => {
      const previousPlans = planosRef.current;
      const target = previousPlans.find((p) => p.id === planId);
      if (!target) {
        return { ok: false, error: 'Plano não encontrado.' };
      }

      setPlanos((prev) => prev.map((p) => (p.id === planId ? { ...p, ...patch } : p)));
      const res = await persistAdminPlanUpdateApi(planId, patch);
      if (!res.ok) {
        setPlanos(previousPlans);
        showToast(res.error || 'Não foi possível salvar o plano no servidor.', 'error');
        return { ok: false, error: res.error };
      }
      if (Array.isArray(res.plans)) {
        setPlanos(res.plans);
      } else if (res.plan) {
        setPlanos((prev) => prev.map((p) => (p.id === planId ? res.plan! : p)));
      }
      recordAudit('PLANO_ATUALIZADO', `Plano "${res.plan?.nome || target.nome}" atualizado`);
      showToast(`Plano "${res.plan?.nome || target.nome}" salvo no servidor!`, 'success');
      return { ok: true };
    },
    [recordAudit, showToast]
  );

  const toggleUserVip = useCallback(
    (userId: string) => {
      const previous = vipUserIdsRef.current;
      const isCurrentlyVip = previous.includes(userId);
      const nextVip = !isCurrentlyVip;
      const optimistic = nextVip
        ? Array.from(new Set([...previous, userId]))
        : previous.filter((id) => id !== userId);

      setVipUserIds(optimistic);
      storageWriterRef.current?.enqueue('cv_vip_user_ids_v1', optimistic);

      void persistUserVipStatusApi(userId, nextVip).then((res) => {
        if (!res.ok) {
          setVipUserIds(previous);
          storageWriterRef.current?.enqueue('cv_vip_user_ids_v1', previous);
          showToast(res.error || 'Não foi possível atualizar o status VIP no servidor.', 'error');
          return;
        }
        const serverIds = Array.isArray(res.vipUserIds) ? res.vipUserIds : optimistic;
        setVipUserIds(serverIds);
        storageWriterRef.current?.enqueue('cv_vip_user_ids_v1', serverIds);
        const target = usersRef.current.find((u) => u.id === userId);
        recordAudit(
          'VIP_USUARIO',
          `Selo VIP ${nextVip ? 'ativado' : 'removido'} para ${target?.nome || userId}`
        );
        showToast(
          nextVip ? 'Selo VIP sem anúncios ativado no servidor!' : 'Selo VIP removido.',
          'success'
        );
      });
    },
    [recordAudit, showToast]
  );

  const refreshSiteSettings = useCallback(async () => {
    const res = await fetchSiteSettingsApi();
    if (!res.ok) return;
    if (res.siteSettings) {
      setSiteSettings(mergeWithDefaultSiteSettings(res.siteSettings));
    }
    setSiteAppearanceMeta({
      source: res.source || 'default',
      supabaseConfigured: Boolean(res.supabaseConfigured),
      supabaseTableReady: Boolean(res.supabaseTableReady),
      supabaseBucketReady: Boolean(res.supabaseBucketReady),
    });
  }, []);

  useEffect(() => {
    void refreshSiteSettings();
  }, [refreshSiteSettings]);

  const updateSiteSettings = useCallback(
    async (updates: Partial<SiteSettings>): Promise<SiteSettingsPersistResult> => {
      const merged = mergeWithDefaultSiteSettings({ ...siteSettingsRef.current, ...updates });
      setSiteSettings(merged);

      let serverRes = await persistSiteSettingsApi(merged);
      if (
        !serverRes.ok &&
        serverRes.status === 401 &&
        import.meta.env.DEV &&
        currentUserRef.current?.role === 'admin'
      ) {
        const refreshed = await requestDevSessionApi('admin');
        if (refreshed.token) {
          authTokenRef.current = refreshed.token;
          setServerAuthToken(refreshed.token);
          serverRes = await persistSiteSettingsApi(merged);
        }
      }

      if (serverRes.ok && serverRes.siteSettings) {
        setSiteSettings(mergeWithDefaultSiteSettings(serverRes.siteSettings));
        setSiteAppearanceMeta((prev) => ({
          ...prev,
          source: serverRes.syncedToSupabase ? 'supabase' : 'server-store',
          supabaseConfigured: Boolean(serverRes.supabaseConfigured),
          supabaseTableReady: serverRes.syncedToSupabase ? true : prev.supabaseTableReady,
        }));
        recordAudit(
          'EDICAO_APARENCIA',
          serverRes.syncedToSupabase
            ? 'Aparência, capa e pacote de ícones sincronizados no servidor e Supabase'
            : 'Aparência, capa e pacote de ícones salvos no servidor'
        );
        showToast(
          serverRes.syncedToSupabase
            ? 'Aparência salva no servidor e sincronizada com o Supabase!'
            : 'Aparência salva no servidor com sucesso!',
          'success'
        );
        return serverRes;
      }

      recordAudit(
        'EDICAO_APARENCIA',
        'Aparência atualizada localmente (pendente sincronização administrativa no servidor)'
      );
      showToast(
        serverRes.error
          ? `Aplicado neste navegador (${serverRes.error})`
          : 'Aparência aplicada localmente neste navegador.',
        'warning'
      );
      return serverRes;
    },
    [recordAudit, showToast]
  );

  const toggleFavorite = useCallback(
    (truckId: string) => {
      if (!currentUserRef.current) {
        showToast('Faça login para favoritar anúncios.', 'warning');
        navigate('/login');
        return;
      }
      setFavorites((prev) => {
        const exists = prev.includes(truckId);
        if (exists) {
          showToast('Removido dos favoritos.', 'info');
          return prev.filter((id) => id !== truckId);
        }
        showToast('Anúncio favoritado com sucesso!', 'success');
        return [...prev, truckId];
      });
    },
    [navigate, showToast]
  );

  const priceWatchesRef = useRef<PriceWatchItem[]>(priceWatches);
  priceWatchesRef.current = priceWatches;
  const priceAlertsRef = useRef<PriceDropAlert[]>(priceAlerts);
  priceAlertsRef.current = priceAlerts;

  const togglePriceWatch = useCallback(
    (truckId: string) => {
      const targetTruck = trucksRef.current.find((t) => t.id === truckId);
      if (!targetTruck) return;

      const { watches: nextWatches, action } = togglePriceWatchList(
        priceWatchesRef.current,
        targetTruck,
        new Date().toISOString(),
        STORAGE_LIMITS.priceWatches
      );
      setPriceWatches(nextWatches);

      if (action === 'added') {
        showToast(
          `Monitorando preço de ${targetTruck.titulo}! Você receberá um alerta se o valor cair.`,
          'success'
        );
      } else {
        showToast(`Monitoramento de preço desativado para ${targetTruck.titulo}.`, 'info');
      }
    },
    [showToast]
  );

  const markPriceAlertRead = useCallback((alertId: string) => {
    setPriceAlerts((prev) => markAlertReadPure(prev, alertId));
  }, []);

  const markAllPriceAlertsRead = useCallback(() => {
    setPriceAlerts((prev) => markAllAlertsReadPure(prev));
  }, []);

  const dismissPriceAlert = useCallback((alertId: string) => {
    setPriceAlerts((prev) => dismissAlertPure(prev, alertId));
  }, []);

  // Reconcile monitored trucks against live/edited catalog prices to fire visual & panel alerts
  useEffect(() => {
    if (priceWatchesRef.current.length === 0 || trucks.length === 0) return;

    const result = reconcilePriceWatchesWithCatalog({
      watches: priceWatchesRef.current,
      existingAlerts: priceAlertsRef.current,
      trucks,
      maxAlerts: STORAGE_LIMITS.priceAlerts,
    });

    if (!result.changed) return;

    setPriceWatches(result.watches);
    if (result.newlyTriggered.length > 0) {
      setPriceAlerts(result.alerts);
      const firstAlert = result.newlyTriggered[0];
      const brl = new Intl.NumberFormat('pt-BR', {
        style: 'currency',
        currency: 'BRL',
        maximumFractionDigits: 0,
      });
      if (result.newlyTriggered.length === 1) {
        showToast(
          `Baixa de preço! ${firstAlert.titulo} caiu de ${brl.format(firstAlert.previous_preco)} para ${brl.format(firstAlert.new_preco)} (-${firstAlert.drop_percent}%).`,
          'success'
        );
      } else {
        showToast(
          `${result.newlyTriggered.length} veículos monitorados tiveram redução de preço! Confira no painel.`,
          'success'
        );
      }
      recordAudit(
        'ALERTA_QUEDA_PRECO',
        `${result.newlyTriggered.length} alerta(s) de redução de preço gerado(s): ${firstAlert.titulo}`
      );
    }
  }, [trucks, recordAudit, showToast]);

  const unreadPriceAlertsCount = useMemo(
    () => getUnreadPriceAlertsCount(priceAlerts),
    [priceAlerts]
  );

  const [serverNotifications, setServerNotifications] = useState<PlatformNotificationItem[]>([]);
  const [userAlertPreferences, setUserAlertPreferences] = useState<UserAlertPreferences | null>(null);
  const seenServerNotifIdsRef = useRef<Set<string>>(new Set());
  const initialNotifLoadDoneRef = useRef<boolean>(false);
  const alertPrefsRef = useRef<UserAlertPreferences | null>(null);
  alertPrefsRef.current = userAlertPreferences;

  const mapSavedSearchesForServer = useCallback(
    (list: Array<{ id: string; termo: string; filtros: any }>) =>
      list.slice(0, 25).map((item) => {
        const f = item.filtros || {};
        return {
          termo: typeof f.searchTerm === 'string' && f.searchTerm.trim() ? f.searchTerm.trim() : item.termo,
          categoria: f.selectedCategory && f.selectedCategory !== 'todos' ? String(f.selectedCategory) : undefined,
          marca: f.selectedBrand && f.selectedBrand !== 'todos' ? String(f.selectedBrand) : undefined,
          estado: f.selectedState && f.selectedState !== 'todos' ? String(f.selectedState) : undefined,
          maxPrice: Number(f.maxPrice) > 0 ? Number(f.maxPrice) : undefined,
          minYear: Number(f.minYear) > 0 ? Number(f.minYear) : undefined,
          abaixoFipeOnly: Boolean(f.abaixoFipeOnly),
        };
      }),
    []
  );

  const refreshServerNotifications = useCallback(async () => {
    if (!currentUserRef.current) {
      setServerNotifications([]);
      return;
    }
    const res = await fetchMyServerNotificationsApi();
    if (!res.ok || !Array.isArray(res.notifications)) return;
    const incoming = res.notifications;

    if (initialNotifLoadDoneRef.current) {
      for (const n of incoming) {
        if (!n.read && !seenServerNotifIdsRef.current.has(n.id)) {
          seenServerNotifIdsRef.current.add(n.id);
          if (alertPrefsRef.current?.push_enabled) {
            void dispatchBrowserPlatformNotification(n, navigate);
          }
        }
      }
    } else {
      for (const n of incoming) seenServerNotifIdsRef.current.add(n.id);
      initialNotifLoadDoneRef.current = true;
    }

    setServerNotifications(incoming);
  }, [navigate]);

  useEffect(() => {
    seenServerNotifIdsRef.current.clear();
    initialNotifLoadDoneRef.current = false;
    if (!currentUser) {
      setServerNotifications([]);
      setUserAlertPreferences(null);
      return;
    }

    let cancelled = false;
    void fetchUserAlertPreferencesApi().then((res) => {
      if (!cancelled && res.ok && res.preferences) {
        setUserAlertPreferences(res.preferences);
      }
    });
    void refreshServerNotifications();

    const timer = setInterval(() => {
      if (!cancelled && typeof document !== 'undefined' && !document.hidden) {
        void refreshServerNotifications();
      }
    }, 25_000);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [currentUser?.id, refreshServerNotifications]);

  const markServerNotificationRead = useCallback(async (id: string) => {
    setServerNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    await markServerNotificationReadApi(id);
  }, []);

  const markAllServerNotificationsRead = useCallback(async () => {
    setServerNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    await markAllServerNotificationsReadApi();
  }, []);

  const updateUserAlertPreferences = useCallback(
    async (patch: Partial<Omit<UserAlertPreferences, 'user_id' | 'updated_at'>>) => {
      const res = await saveUserAlertPreferencesApi(patch);
      if (res.ok && res.preferences) {
        setUserAlertPreferences(res.preferences);
      }
      return res;
    },
    []
  );

  const saveSearch = useCallback(
    (termo: string, filtros: any) => {
      const newSearch = {
        id: Math.random().toString(36).substring(2, 9),
        termo,
        filtros,
        created_at: new Date().toISOString(),
      };
      setSavedSearches((prev) => {
        const next = pruneBoundedList([newSearch, ...prev], STORAGE_LIMITS.savedSearches);
        if (currentUserRef.current) {
          void saveUserAlertPreferencesApi({
            saved_searches: mapSavedSearchesForServer(next),
          }).then((res) => {
            if (res.ok && res.preferences) setUserAlertPreferences(res.preferences);
          });
        }
        return next;
      });
      showToast('Busca salva! Você será avisado quando entrarem veículos parecidos.', 'success');
    },
    [showToast, mapSavedSearchesForServer]
  );

  const removeSavedSearch = useCallback(
    (id: string) => {
      setSavedSearches((prev) => {
        const next = prev.filter((item) => item.id !== id);
        if (currentUserRef.current) {
          void saveUserAlertPreferencesApi({
            saved_searches: mapSavedSearchesForServer(next),
          }).then((res) => {
            if (res.ok && res.preferences) setUserAlertPreferences(res.preferences);
          });
        }
        return next;
      });
      showToast('Busca salva removida.', 'info');
    },
    [showToast, mapSavedSearchesForServer]
  );

  const sendChatMessage = useCallback(
    (truckId: string, receiverId: string, mensagem: string) => {
      const user = currentUserRef.current;
      if (!user) {
        showToast('Faça login para enviar mensagens.', 'warning');
        navigate('/login');
        return;
      }
      const newMsg: ChatMessage = {
        id: 'msg-' + Math.random().toString(36).substring(2, 9),
        truck_id: truckId,
        sender_id: user.id,
        receiver_id: receiverId,
        mensagem,
        created_at: new Date().toISOString(),
        lida: false,
      };
      setChatMessages((prev) => [...prev.slice(-(STORAGE_LIMITS.chatMessages - 1)), newMsg]);
      const matchedTruck = trucksRef.current.find((t) => t.id === truckId);
      void import('../services/multichannelService').then((m) =>
        m.recordAttributedChannelAction('lead_submitted', matchedTruck || { id: truckId })
      );
      showToast('Mensagem enviada com sucesso!', 'success');
    },
    [navigate, showToast]
  );

  const chatMessagesRef = useRef<ChatMessage[]>(chatMessages);
  chatMessagesRef.current = chatMessages;

  const markConversationRead = useCallback((truckId: string) => {
    const user = currentUserRef.current;
    if (!user || !truckId) return;
    setChatMessages((prev) => {
      let changed = false;
      const next = prev.map((m) => {
        if (m.truck_id === truckId && !m.lida && m.sender_id !== user.id && m.receiver_id === user.id) {
          changed = true;
          return { ...m, lida: true };
        }
        return m;
      });
      return changed ? next : prev;
    });
  }, []);

  const markAllConversationsRead = useCallback(() => {
    const user = currentUserRef.current;
    if (!user) return;
    const preview = markAllMessagesReadForUser(chatMessagesRef.current, user.id);
    if (preview.markedCount === 0) return;
    setChatMessages((prev) => markAllMessagesReadForUser(prev, user.id).next);
    showToast(`${preview.markedCount} mensagem(ns) marcada(s) como lida(s).`, 'info');
  }, [showToast]);

  const deleteChatMessage = useCallback(
    (messageId: string): boolean => {
      const user = currentUserRef.current;
      if (!user) {
        showToast('Faça login para gerenciar suas mensagens.', 'warning');
        return false;
      }
      const preview = deleteChatMessageById(chatMessagesRef.current, messageId, user);
      if (!preview.removed) return false;
      setChatMessages((prev) => deleteChatMessageById(prev, messageId, user).next);
      recordAudit('EXCLUSAO_MENSAGEM', `Mensagem ${messageId} apagada do chat interno`);
      showToast('Mensagem apagada.', 'info');
      return true;
    },
    [recordAudit, showToast]
  );

  const deleteChatMessages = useCallback(
    (messageIds: string[]): number => {
      const user = currentUserRef.current;
      if (!user || messageIds.length === 0) return 0;
      const idSet = new Set(messageIds);
      const preview = deleteChatMessagesByIds(chatMessagesRef.current, idSet, user);
      if (preview.removedCount === 0) return 0;
      setChatMessages((prev) => deleteChatMessagesByIds(prev, idSet, user).next);
      recordAudit('EXCLUSAO_MENSAGEM', `${preview.removedCount} mensagem(ns) apagada(s) em lote no chat interno`);
      showToast(`${preview.removedCount} mensagem(ns) apagada(s).`, 'info');
      return preview.removedCount;
    },
    [recordAudit, showToast]
  );

  const clearConversation = useCallback(
    (truckId: string): number => {
      const user = currentUserRef.current;
      if (!user || !truckId) return 0;
      const preview = clearConversationMessages(chatMessagesRef.current, truckId, user);
      if (preview.removedCount === 0) return 0;
      setChatMessages((prev) => clearConversationMessages(prev, truckId, user).next);
      recordAudit('LIMPAR_CONVERSA', `${preview.removedCount} mensagem(ns) removida(s) da conversa ${truckId}`);
      showToast(`Conversa limpa (${preview.removedCount} mensagem(ns) removida(s)).`, 'info');
      return preview.removedCount;
    },
    [recordAudit, showToast]
  );

  const initialChatProcessedRef = useRef(false);
  const notifiedChatMsgIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!currentUser) {
      notifiedChatMsgIdsRef.current.clear();
      initialChatProcessedRef.current = false;
      return;
    }

    if (!initialChatProcessedRef.current) {
      for (const msg of chatMessages) {
        if (msg.receiver_id === currentUser.id && !msg.lida) {
          notifiedChatMsgIdsRef.current.add(msg.id);
        }
      }
      initialChatProcessedRef.current = true;
      return;
    }

    for (const msg of chatMessages) {
      if (
        msg.receiver_id === currentUser.id &&
        !msg.lida &&
        !notifiedChatMsgIdsRef.current.has(msg.id)
      ) {
        notifiedChatMsgIdsRef.current.add(msg.id);

        if (isConversationTabActive(activeChatTruckIdRef.current, msg.truck_id)) {
          continue;
        }

        const sender = usersRef.current.find((u) => u.id === msg.sender_id);
        const matchedTruck = trucksRef.current.find((t) => t.id === msg.truck_id);

        void dispatchBrowserChatNotification({
          messageId: msg.id,
          senderName: sender?.nome || 'Comprador Interessado',
          truckTitle: matchedTruck?.titulo,
          truckId: msg.truck_id,
          messageText: msg.mensagem,
          onNavigate: (route) => {
            navigate(route);
          },
        });
      }
    }
  }, [chatMessages, currentUser, navigate]);

  const runListingMutationWithDevRetry = useCallback(
    async (
      exec: () => Promise<ListingMutationResult>
    ): Promise<ListingMutationResult> => {
      let res = await exec();
      const role = currentUserRef.current?.role;
      if (
        !res.ok &&
        res.status === 401 &&
        import.meta.env.DEV &&
        (role === 'vendedor' || role === 'revenda' || role === 'admin')
      ) {
        const refreshed = await requestDevSessionApi(role);
        if (refreshed.token) {
          authTokenRef.current = refreshed.token;
          setServerAuthToken(refreshed.token);
          res = await exec();
        }
      }
      return res;
    },
    []
  );

  const persistListingPatch = useCallback(
    (
      id: string,
      updates: Partial<TruckItem>,
      meta: {
        auditAction: string;
        auditDetail: string;
        successLabel: string;
        successToastType?: 'success' | 'info' | 'warning';
      }
    ) => {
      const normalizedUpdates: Partial<TruckItem> = updates.status_negociacao
        ? { ...updates, ...resolveNegotiationStateUpdate(updates.status_negociacao) }
        : updates;
      const previousTruck = trucksRef.current.find((t) => t.id === id) || null;
      const now = new Date().toISOString();

      setTrucks((prev) =>
        prev.map((t) =>
          t.id === id ? { ...t, ...normalizedUpdates, updated_at: now } : t
        )
      );

      void runListingMutationWithDevRetry(() =>
        updateListingApi(id, normalizedUpdates)
      ).then((res) => {
        if (res.ok && res.listing) {
          const persisted = res.listing;
          setTrucks((prev) => prev.map((t) => (t.id === id ? persisted : t)));
          const storageTag = res.storage === 'supabase' ? 'Supabase' : 'banco local do servidor';
          recordAudit(meta.auditAction, `${meta.auditDetail} [${storageTag}]`);
          showToast(
            `${meta.successLabel} (${storageTag})`,
            meta.successToastType || 'success'
          );
          return;
        }

        if (previousTruck) {
          setTrucks((prev) => prev.map((t) => (t.id === id ? previousTruck : t)));
        }
        showToast(
          res.error || 'Não foi possível salvar a alteração no servidor.',
          'error'
        );
      });
    },
    [recordAudit, runListingMutationWithDevRetry, showToast]
  );

  const addTruck = useCallback(
    async (
      truckData: Omit<TruckItem, 'id' | 'created_at' | 'updated_at' | 'views' | 'visualizacoes' | 'cliques_whatsapp'>
    ): Promise<{
      ok: boolean;
      error?: string;
      code?: string;
      duplicateOfId?: string;
      duplicateOfTitle?: string;
      listing?: TruckItem;
    }> => {
      const user = currentUserRef.current;
      const newId = `truck-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const now = new Date().toISOString();
      const resolvedRevendaId =
        user?.role === 'revenda'
          ? resolvePartnerStoreIdForUser(partnersRef.current, user)
          : user?.role === 'admin'
            ? truckData.revenda_id
            : undefined;
      const payloadWithStore = {
        ...truckData,
        ...(resolvedRevendaId ? { revenda_id: resolvedRevendaId } : {}),
      };
      const newTruck: TruckItem = {
        ...payloadWithStore,
        id: newId,
        views: 0,
        visualizacoes: 0,
        cliques_whatsapp: 0,
        status_publicacao: user?.role === 'admin' ? 'aprovado' : 'pendente',
        status: user?.role === 'admin' ? 'Publicado' : 'Pendente',
        status_negociacao: 'disponivel',
        vendido: false,
        reservado: false,
        created_at: now,
        updated_at: now,
        published_at: user?.role === 'admin' ? now : undefined,
      };
      setTrucks((prev) => [newTruck, ...prev]);

      const res = await runListingMutationWithDevRetry(() =>
        createListingApi({ ...payloadWithStore, id: newId })
      );

      if (res.ok && res.listing) {
        const persisted = res.listing;
        setTrucks((prev) => {
          const replaced = prev.map((t) => (t.id === newId ? persisted : t));
          return replaced.some((t) => t.id === persisted.id)
            ? replaced
            : [persisted, ...replaced];
        });
        const storageTag = res.storage === 'supabase' ? 'Supabase' : 'banco local do servidor';
        recordAudit('NOVO_ANUNCIO', `Anúncio criado: ${persisted.titulo} [${storageTag}]`);
        if (persisted.status_publicacao === 'reprovado') {
          showToast(
            `Anúncio salvo, mas reprovado automaticamente na checagem de qualidade. Ajuste os itens no seu painel.`,
            'warning'
          );
        } else {
          showToast(
            persisted.status_publicacao === 'aprovado'
              ? `Anúncio publicado e salvo no ${storageTag}!`
              : `Anúncio salvo no ${storageTag} e enviado para moderação!`,
            'success'
          );
        }
        navigate(
          user?.role === 'admin'
            ? '/admin/anuncios'
            : user?.role === 'revenda' || persisted.status_publicacao === 'reprovado'
              ? '/painel/anuncios'
              : '/painel'
        );
        return { ok: true, listing: persisted };
      }

      setTrucks((prev) => prev.filter((t) => t.id !== newId));
      showToast(
        res.error || 'Não foi possível salvar o anúncio no servidor.',
        'error'
      );
      return {
        ok: false,
        error: res.error,
        code: res.code,
        duplicateOfId: res.duplicateOfId,
        duplicateOfTitle: res.duplicateOfTitle,
      };
    },
    [navigate, recordAudit, runListingMutationWithDevRetry, showToast]
  );

  const updateTruck = useCallback(
    (id: string, updates: Partial<TruckItem>) => {
      const target = trucksRef.current.find((t) => t.id === id);
      persistListingPatch(id, updates, {
        auditAction: 'ATUALIZACAO_ANUNCIO',
        auditDetail: `Anúncio atualizado: ${target?.titulo || id}`,
        successLabel: 'Anúncio atualizado',
      });
    },
    [persistListingPatch]
  );

  const bulkUpdateTrucks = useCallback(
    (ids: string[], updates: Partial<TruckItem>, actionLabel = 'Atualização em lote') => {
      if (ids.length === 0) return;
      const idSet = new Set(ids);
      const now = new Date().toISOString();
      setTrucks((prev) => prev.map((t) => (idSet.has(t.id) ? { ...t, ...updates, updated_at: now } : t)));
      recordAudit('DIVULGACAO_LOTE', `${actionLabel}: ${ids.length} anúncio(s) atualizado(s)`);
      showToast(`${actionLabel} aplicado a ${ids.length} anúncio(s)!`, 'success');

      if (typeof updates.destaque === 'boolean' || typeof updates.verificado === 'boolean') {
        const supabasePayload: { destaque?: boolean; verificado?: boolean } = {};
        if (typeof updates.destaque === 'boolean') supabasePayload.destaque = updates.destaque;
        if (typeof updates.verificado === 'boolean') supabasePayload.verificado = updates.verificado;
        void bulkSyncTrucksToSupabaseApi(ids, supabasePayload).then((res) => {
          if (res.ok && res.syncedToSupabase) {
            showToast(`Alteração em lote salva no Supabase (${res.updatedCount} anúncio(s)).`, 'info');
          }
        });
      }
    },
    [recordAudit, showToast]
  );

  const applyXmlSyncBatch = useCallback(
    (batch: {
      created: TruckItem[];
      updated: TruckItem[];
      markedSoldIds: string[];
      sourceLabel?: string;
    }) => {
      const updatedMap = new Map(batch.updated.map((t) => [t.id, t]));
      const soldSet = new Set(batch.markedSoldIds);
      const now = new Date().toISOString();

      setTrucks((prev) => {
        const existingIds = new Set(prev.map((t) => t.id));
        const nextList = prev.map((t) => {
          if (updatedMap.has(t.id)) {
            return updatedMap.get(t.id)!;
          }
          if (soldSet.has(t.id)) {
            return {
              ...t,
              vendido: true,
              status: 'Vendido',
              status_negociacao: 'vendido' as const,
              updated_at: now,
            };
          }
          return t;
        });
        const freshCreated = batch.created.filter((t) => !existingIds.has(t.id));
        return [...freshCreated, ...nextList];
      });

      recordAudit(
        'SYNC_XML_REVENDA',
        `Sincronização XML (${batch.sourceLabel || 'Revenda'}): ${batch.created.length} novo(s), ${batch.updated.length} atualizado(s), ${batch.markedSoldIds.length} baixa(s) automática(s)`
      );
    },
    [recordAudit]
  );

  const addCampaign = useCallback(
    (campaignData: Omit<BroadcastCampaign, 'id' | 'created_at'>, silent = false) => {
      const newCampaign: BroadcastCampaign = {
        ...campaignData,
        ...(currentUser?.id && !campaignData.owner_user_id ? { owner_user_id: currentUser.id } : {}),
        id: 'camp-' + Math.random().toString(36).substring(2, 9),
        created_at: new Date().toISOString(),
      };
      setCampaigns((prev) => pruneBoundedList([newCampaign, ...prev], STORAGE_LIMITS.campaigns));
      void persistCampaignApi(newCampaign).then((res) => {
        if (!res.ok && res.error && !silent) {
          showToast(`Registro local salvo, mas o servidor recusou: ${res.error}`, 'warning');
        }
      });
      recordAudit(
        'CAMPANHA_DIVULGACAO',
        `Campanha "${newCampaign.nome}" (${newCampaign.canal}) — ${newCampaign.veiculos_count} veículo(s), ${newCampaign.destinatarios_count} destinatário(s)`
      );
      if (!silent) {
        showToast(`Campanha "${newCampaign.nome}" registrada no histórico.`, 'success');
      }
    },
    [currentUser?.id, recordAudit, showToast]
  );

  const deleteCampaign = useCallback(
    (id: string) => {
      const target = campaignsRef.current.find((c) => c.id === id);
      setCampaigns((prev) => prev.filter((c) => c.id !== id));
      void deleteCampaignApi(id).then((res) => {
        if (!res.ok && res.error) {
          showToast(res.error, 'warning');
        }
      });
      recordAudit('EXCLUSAO_CAMPANHA', `Campanha removida: ${target?.nome || id}`);
      showToast('Campanha removida do histórico.', 'info');
    },
    [recordAudit, showToast]
  );

  const updateGlobalBanner = useCallback(
    (updates: Partial<GlobalBannerConfig>) => {
      setGlobalBanner((prev) => {
        const next = { ...prev, ...updates, updated_at: new Date().toISOString() };
        void persistGlobalBannerApi(next).then((res) => {
          if (!res.ok) {
            showToast(
              res.error || 'Alteração aplicada localmente, mas não foi possível salvar no servidor.',
              'warning'
            );
          } else if (res.syncedToSupabase) {
            showToast('Faixa global sincronizada no servidor e no Supabase.', 'info');
          }
        });
        recordAudit(
          'AVISO_GLOBAL',
          next.ativo ? `Banner global ativado: "${next.titulo}"` : 'Banner global desativado'
        );
        return next;
      });
      showToast(
        updates.ativo === false ? 'Aviso global desativado.' : 'Aviso global salvo e publicado no portal!',
        'success'
      );
    },
    [recordAudit, showToast]
  );

  const updateAdSenseConfig = useCallback(
    async (
      next: AdSenseSettings
    ): Promise<{ ok: boolean; error?: string; syncedToSupabase?: boolean }> => {
      const validated = validateAdSenseSettings(next);
      if (!validated.ok) {
        showToast(validated.error, 'error');
        return { ok: false, error: validated.error };
      }

      const apiRes = await persistAdSenseConfigApi(validated.value);
      if (!apiRes.ok) {
        showToast(apiRes.error || 'Falha ao salvar configuração do Google AdSense.', 'error');
        return { ok: false, error: apiRes.error };
      }

      const persisted = apiRes.adSenseConfig || validated.value;
      setAdSenseConfig(persisted);
      const activeCount = persisted.slots.filter((s) => s.ativo).length;
      recordAudit(
        'ADSENSE_SLOTS',
        `Google AdSense ${persisted.habilitado ? 'ativado' : 'pausado'} (${activeCount}/${persisted.slots.length} slots ativos${persisted.publisherId ? `, ${persisted.publisherId}` : ''})`
      );
      showToast(
        apiRes.syncedToSupabase
          ? 'Configuração do Google AdSense salva e sincronizada!'
          : 'Configuração do Google AdSense salva com sucesso!',
        'success'
      );
      return { ok: true, syncedToSupabase: apiRes.syncedToSupabase };
    },
    [recordAudit, showToast]
  );

  const saveValuationLetter = useCallback(
    (letterData: Omit<BankValuationLetter, 'id' | 'created_at'>): BankValuationLetter => {
      const entry: BankValuationLetter = {
        ...letterData,
        id: 'lav-' + Math.random().toString(36).substring(2, 9),
        created_at: new Date().toISOString(),
      };
      setValuationLetters((prev) => pruneBoundedList([entry, ...prev], STORAGE_LIMITS.valuationLetters));
      recordAudit(
        'CARTA_AVALIACAO_BANCARIA',
        `Laudo ${entry.protocolo} emitido para ${entry.bancoDestinatario} (${entry.marca} ${entry.modelo})`
      );
      showToast(`Carta de avaliação ${entry.protocolo} salva no histórico!`, 'success');
      return entry;
    },
    [recordAudit, showToast]
  );

  const deleteValuationLetter = useCallback(
    (id: string) => {
      const target = valuationLettersRef.current.find((l) => l.id === id);
      setValuationLetters((prev) => prev.filter((l) => l.id !== id));
      recordAudit('EXCLUSAO_CARTA_AVALIACAO', `Carta removida: ${target?.protocolo || id}`);
      showToast('Carta de avaliação removida do histórico.', 'info');
    },
    [recordAudit, showToast]
  );

  const deleteTruck = useCallback(
    (id: string) => {
      const prevList = trucksRef.current;
      const targetIndex = prevList.findIndex((t) => t.id === id);
      const target = targetIndex >= 0 ? prevList[targetIndex] : null;
      setTrucks((prev) => prev.filter((t) => t.id !== id));

      void runListingMutationWithDevRetry(() => deleteListingApi(id)).then((res) => {
        if (res.ok) {
          const storageTag = res.storage === 'supabase' ? 'Supabase' : 'banco local do servidor';
          recordAudit('EXCLUSAO_ANUNCIO', `Anúncio excluído: ${target?.titulo || id} [${storageTag}]`);
          showToast(`Anúncio excluído (${storageTag}).`, 'info');
          return;
        }

        if (target) {
          setTrucks((prev) => {
            if (prev.some((t) => t.id === target.id)) return prev;
            const restored = [...prev];
            restored.splice(Math.min(targetIndex, restored.length), 0, target);
            return restored;
          });
        }
        showToast(
          res.error || 'Não foi possível excluir o anúncio no servidor.',
          'error'
        );
      });
    },
    [recordAudit, runListingMutationWithDevRetry, showToast]
  );

  const approveTruck = useCallback(
    (id: string) => {
      const now = new Date().toISOString();
      const target = trucksRef.current.find((t) => t.id === id);
      persistListingPatch(
        id,
        { status_publicacao: 'aprovado', status: 'Publicado', published_at: now },
        {
          auditAction: 'APROVACAO_ANUNCIO',
          auditDetail: `Anúncio aprovado: ${target?.titulo || id}`,
          successLabel: 'Anúncio aprovado e publicado',
        }
      );
    },
    [persistListingPatch]
  );

  const rejectTruck = useCallback(
    (id: string, motivo: string) => {
      const target = trucksRef.current.find((t) => t.id === id);
      persistListingPatch(
        id,
        { status_publicacao: 'reprovado', status: 'Reprovado', motivo_reprovacao: motivo },
        {
          auditAction: 'REPROVACAO_ANUNCIO',
          auditDetail: `Anúncio reprovado (${motivo}): ${target?.titulo || id}`,
          successLabel: 'Anúncio reprovado',
          successToastType: 'warning',
        }
      );
    },
    [persistListingPatch]
  );

  const markSold = useCallback(
    (id: string, vendido: boolean) => {
      const nextState = resolveNegotiationStateUpdate(vendido ? 'vendido' : 'disponivel');
      const target = trucksRef.current.find((t) => t.id === id);
      persistListingPatch(id, nextState, {
        auditAction: 'STATUS_VENDA_ANUNCIO',
        auditDetail: `${target?.titulo || id}: ${vendido ? 'Marcado como Vendido' : 'Reaberto como Disponível'}`,
        successLabel: vendido ? 'Marcado como Vendido' : 'Disponível novamente',
      });
    },
    [persistListingPatch]
  );

  const markReserved = useCallback(
    (id: string, reservado: boolean) => {
      const nextState = resolveNegotiationStateUpdate(reservado ? 'reservado' : 'disponivel');
      const target = trucksRef.current.find((t) => t.id === id);
      persistListingPatch(id, nextState, {
        auditAction: 'STATUS_RESERVA_ANUNCIO',
        auditDetail: `${target?.titulo || id}: ${reservado ? 'Marcado como Reservado' : 'Reserva liberada (Disponível)'}`,
        successLabel: reservado ? 'Marcado como Reservado' : 'Disponível novamente',
      });
    },
    [persistListingPatch]
  );

  const trackView = useCallback((id: string) => {
    if (!id || viewedTruckIdsRef.current.has(id)) return;
    viewedTruckIdsRef.current.add(id);
    startTransition(() => {
      setTrucks((prev) =>
        prev.map((t) => (t.id === id ? { ...t, views: t.views + 1, visualizacoes: t.visualizacoes + 1 } : t))
      );
    });
    void postListingMetricEventApi(id, 'detail_view');
  }, []);

  const trackWhatsApp = useCallback((id: string) => {
    startTransition(() => {
      setTrucks((prev) => prev.map((t) => (t.id === id ? { ...t, cliques_whatsapp: t.cliques_whatsapp + 1 } : t)));
    });
    void postListingMetricEventApi(id, 'whatsapp_click');
    const matchedTruck = trucksRef.current.find((t) => t.id === id);
    void import('../services/multichannelService').then((m) =>
      m.recordAttributedChannelAction('whatsapp_click', matchedTruck || { id })
    );
  }, []);

  const importSupabaseProfileForTest = useCallback(
    (
      profile: UserProfile,
      importedTrucks: TruckItem[],
      options?: { replaceCatalog?: boolean; switchActiveUser?: boolean }
    ) => {
      const replaceCatalog = Boolean(options?.replaceCatalog);
      const switchActiveUser = options?.switchActiveUser !== false;

      if (!preSupabaseSnapshotRef.current) {
        preSupabaseSnapshotRef.current = {
          user: currentUserRef.current,
          role: userRoleRef.current,
          trucks: trucksRef.current,
        };
      }

      setUsers((prev) => {
        const filtered = prev.filter((u) => u.id !== profile.id);
        return [profile, ...filtered];
      });

      const importedIds = new Set(importedTrucks.map((t) => t.id));
      setTrucks((prev) => {
        if (replaceCatalog) {
          return [...importedTrucks];
        }
        const remaining = prev.filter((t) => !importedIds.has(t.id));
        return [...importedTrucks, ...remaining];
      });

      if (switchActiveUser) {
        setCurrentUser(profile);
        // Preserve admin toolbar access if tester was already in Admin mode
        if (userRoleRef.current !== 'admin') {
          setUserRole(profile.role);
        }
      }

      setSupabaseTestSession({
        profile,
        importedTruckIds: importedTrucks.map((t) => t.id),
        importedCount: importedTrucks.length,
        replaceCatalog,
        importedAt: new Date().toISOString(),
      });

      setAuditLogs((prev) =>
        pruneBoundedList(
          [
            createAuditEntry(
              profile.id,
              'SUPABASE_PERFIL_IMPORTADO',
              `Perfil "${profile.nome}" (${profile.email}) puxado do Supabase com ${importedTrucks.length} anúncio(s) para testes`
            ),
            ...prev,
          ],
          STORAGE_LIMITS.auditLogs
        )
      );

      showToast(
        `Perfil "${profile.nome}" carregado com ${importedTrucks.length} anúncio(s) do Supabase!`,
        'success'
      );
    },
    [showToast]
  );

  const refreshSupabaseCatalog = useCallback(
    async (options?: {
      listingsTable?: string;
      imagesTable?: string;
      includeDemo?: boolean;
      silent?: boolean;
      forceRefresh?: boolean;
    }): Promise<{ ok: boolean; count: number; error?: string }> => {
      const savedPrefs = safeStorageRead<{
        listingsTable?: string;
        imagesTable?: string;
        includeDemo?: boolean;
      }>(storage, SUPABASE_CATALOG_PREFS_KEY, {});

      const requestedTable =
        options?.listingsTable !== undefined
          ? options.listingsTable.trim() || undefined
          : savedPrefs.listingsTable || undefined;
      const requestedImagesTable =
        options?.imagesTable !== undefined
          ? options.imagesTable.trim() || undefined
          : savedPrefs.imagesTable || undefined;
      const includeDemo =
        options?.includeDemo !== undefined
          ? Boolean(options.includeDemo)
          : savedPrefs.includeDemo !== undefined
            ? Boolean(savedPrefs.includeDemo)
            : true;

      if (
        options?.listingsTable !== undefined ||
        options?.imagesTable !== undefined ||
        options?.includeDemo !== undefined
      ) {
        storageWriterRef.current?.enqueue(SUPABASE_CATALOG_PREFS_KEY, {
          listingsTable: requestedTable || '',
          imagesTable: requestedImagesTable || '',
          includeDemo,
        });
      }

      const hasWarmSupabaseCache =
        supabaseCatalogMetaRef.current.source === 'supabase' &&
        supabaseCatalogMetaRef.current.loadedCount > 0;
      if (!options?.silent || !hasWarmSupabaseCache) {
        setSupabaseCatalogMeta((prev) => ({ ...prev, loading: true, error: undefined, includeDemo }));
      }

      const resp = await fetchLiveSupabaseListings({
        table: requestedTable,
        imagesTable: requestedImagesTable,
        limit: 250,
        refresh: options?.forceRefresh === true || (!options?.silent && options?.forceRefresh !== false),
      });

      if (resp.host) {
        ensurePreconnect(resp.host);
      }

      if (!resp.offlineCache) {
        liveCatalogLoadedRef.current = true;
      }

      if (resp.offlineCache) {
        if (resp.listings.length > 0) {
          const nextSig = computeCatalogSignature(resp.listings);
          if (nextSig !== lastCatalogSignatureRef.current) {
            lastCatalogSignatureRef.current = nextSig;
            lastIdbCatalogSigRef.current = nextSig;
            startTransition(() => {
              setTrucks(resp.listings);
            });
          }
        }
        startTransition(() => {
          setOfflineCacheMeta((prev) => ({
            usingOfflineCache: true,
            cachedCount: resp.listings.length > 0 ? resp.listings.length : Math.max(prev.cachedCount, trucksRef.current.length),
            lastCachedAt: resp.cachedAt ?? prev.lastCachedAt,
            source: resp.source === 'supabase' ? 'supabase' : prev.source ?? 'local',
          }));
          setSupabaseCatalogMeta((prev) => ({
            ...prev,
            loading: false,
            error: resp.listings.length > 0 ? undefined : resp.error,
          }));
        });
        return {
          ok: resp.listings.length > 0,
          count: resp.listings.length,
          error: resp.listings.length > 0 ? undefined : resp.error,
        };
      }

      if (!resp.supabaseConfigured) {
        const hasServerListings = !resp.error && Array.isArray(resp.listings);
        if (hasServerListings) {
          const nextSig = computeCatalogSignature(resp.listings);
          if (nextSig !== lastCatalogSignatureRef.current) {
            lastCatalogSignatureRef.current = nextSig;
            startTransition(() => {
              setTrucks(resp.listings);
            });
          }
        }
        const effectiveCount = hasServerListings ? resp.listings.length : trucksRef.current.length;
        startTransition(() => {
          setOfflineCacheMeta((prev) => ({
            ...prev,
            usingOfflineCache: false,
            cachedCount: effectiveCount,
            source: 'local',
          }));
          setSupabaseCatalogMeta({
            source: 'local',
            configured: false,
            loading: false,
            listingsTable: null,
            imagesTable: null,
            totalCount: effectiveCount,
            loadedCount: effectiveCount,
            includeDemo,
            availableTables: [],
            lastSyncedAt: hasServerListings ? new Date().toISOString() : undefined,
            error: resp.error,
          });
        });
        if (!options?.silent && hasServerListings) {
          showToast(
            `${effectiveCount} anúncio(s) sincronizado(s) com o banco local do servidor.`,
            'info'
          );
        }
        return { ok: hasServerListings, count: effectiveCount, error: resp.error };
      }

      if (resp.error && resp.listings.length === 0) {
        startTransition(() => {
          setSupabaseCatalogMeta({
            source: 'supabase',
            configured: true,
            loading: false,
            host: resp.host,
            listingsTable: resp.listingsTable,
            imagesTable: resp.imagesTable,
            totalCount: resp.totalCount,
            loadedCount: 0,
            includeDemo,
            availableTables: resp.availableTables,
            lastSyncedAt: new Date().toISOString(),
            error: resp.error,
          });
        });
        if (!options?.silent) {
          showToast(resp.error, 'warning');
        }
        return { ok: false, count: 0, error: resp.error };
      }

      const supabaseListings = resp.listings;
      if (supabaseListings.length > 0) {
        const sbIds = new Set(supabaseListings.map((t) => t.id));
        const prevTrucks = trucksRef.current;
        const customLocalAds = prevTrucks.filter(
          (t) => !t.id.startsWith('sb-') && !INITIAL_TRUCK_ID_SET.has(t.id) && !sbIds.has(t.id)
        );
        const testShowcaseAds = includeDemo
          ? INITIAL_TRUCKS.filter((t) => TEST_SHOWCASE_TRUCK_IDS.has(t.id) && !sbIds.has(t.id))
          : [];
        const legacyDemoAds = includeDemo
          ? INITIAL_TRUCKS.filter((t) => !TEST_SHOWCASE_TRUCK_IDS.has(t.id) && !sbIds.has(t.id))
          : [];
        const nextTrucks = includeDemo
          ? [...testShowcaseAds, ...supabaseListings, ...customLocalAds, ...legacyDemoAds]
          : [...supabaseListings, ...customLocalAds];

        const nextSig = computeCatalogSignature(nextTrucks);
        if (nextSig !== lastCatalogSignatureRef.current) {
          lastCatalogSignatureRef.current = nextSig;
          startTransition(() => {
            setTrucks(nextTrucks);
          });
        }

        const sbSnapshotSig = computeCatalogSignature(supabaseListings);
        if (sbSnapshotSig !== lastSupabaseCacheSigRef.current) {
          lastSupabaseCacheSigRef.current = sbSnapshotSig;
          storageWriterRef.current?.enqueue(
            SUPABASE_CATALOG_CACHE_KEY,
            buildLightweightCatalogSnapshot(supabaseListings, 60)
          );
        }
      }

      startTransition(() => {
        setOfflineCacheMeta((prev) => ({
          ...prev,
          usingOfflineCache: false,
          cachedCount: supabaseListings.length > 0 ? supabaseListings.length : prev.cachedCount,
          source: 'supabase',
        }));
        setSupabaseCatalogMeta({
          source: 'supabase',
          configured: true,
          loading: false,
          host: resp.host,
          listingsTable: resp.listingsTable,
          imagesTable: resp.imagesTable,
          totalCount: resp.totalCount,
          loadedCount: supabaseListings.length,
          includeDemo,
          availableTables: resp.availableTables,
          lastSyncedAt: new Date().toISOString(),
          error:
            supabaseListings.length === 0
              ? `A tabela "${resp.listingsTable || 'anuncios'}" não retornou anúncios.`
              : undefined,
        });
      });

      if (!options?.silent) {
        if (supabaseListings.length > 0) {
          showToast(
            `${supabaseListings.length} anúncio(s) sincronizado(s) do Supabase (${resp.listingsTable || 'anuncios'})!`,
            'success'
          );
        } else {
          showToast(
            `Nenhum anúncio encontrado na tabela "${resp.listingsTable || 'anuncios'}". Verifique outra tabela abaixo.`,
            'warning'
          );
        }
      }

      return { ok: supabaseListings.length > 0, count: supabaseListings.length };
    },
    [showToast, storage]
  );

  const authSyncBootRef = useRef(false);

  // Restore authenticated session across browser refreshes via HttpOnly cookie, then hydrate catalog
  useEffect(() => {
    let active = true;
    void restoreSessionApi().then((restored) => {
      if (!active) return;
      if (restored.authenticated && restored.user && restored.token) {
        authTokenRef.current = restored.token;
        setServerAuthToken(restored.token);
        setUsers((prev) => {
          const filtered = prev.filter(
            (u) =>
              u.id !== restored.user!.id &&
              u.email.toLowerCase() !== restored.user!.email.toLowerCase()
          );
          return [restored.user!, ...filtered];
        });
        setCurrentUser(restored.user);
        setUserRole(restored.user.role);
        setPartners((prev) => syncPartnerStoreForUser(prev, restored.user!));
        void refreshSupabaseCatalog({ silent: true, forceRefresh: true });
      } else {
        void refreshSupabaseCatalog({ silent: true });
      }
      authSyncBootRef.current = true;
    });
    return () => {
      active = false;
    };
  }, [refreshSupabaseCatalog]);

  // Re-sync catalog when authentication identity changes after initial boot (login/logout/switchRole)
  useEffect(() => {
    if (!authSyncBootRef.current) return;
    void refreshSupabaseCatalog({ silent: true, forceRefresh: true });
  }, [currentUser?.id, currentUser?.role, refreshSupabaseCatalog]);

  // Reflect offline state immediately and re-sync when connectivity returns
  useEffect(() => {
    if (!isOnline) {
      setOfflineCacheMeta((prev) => ({ ...prev, usingOfflineCache: true }));
    } else if (!prevOnlineRef.current && isOnline) {
      void refreshSupabaseCatalog({ silent: true });
    }
    prevOnlineRef.current = isOnline;
  }, [isOnline, refreshSupabaseCatalog]);

  const clearSupabaseTestImport = useCallback(() => {
    const snap = preSupabaseSnapshotRef.current;
    if (snap) {
      setTrucks(snap.trucks);
      setCurrentUser(snap.user);
      setUserRole(snap.role);
      preSupabaseSnapshotRef.current = null;
    } else {
      setTrucks(INITIAL_TRUCKS);
      setCurrentUser(null);
      setUserRole('comprador');
    }
    setSupabaseTestSession(null);
    showToast('Sessão de teste Supabase encerrada e catálogo original restaurado.', 'info');
  }, [showToast]);

  const favoriteSet = useMemo(() => new Set(favorites), [favorites]);

  const toastContextValue = useMemo<ToastContextType>(
    () => ({ toasts, showToast, removeToast }),
    [toasts, showToast, removeToast]
  );

  const navigateActionsValue = useMemo<NavigateActionsContextType>(
    () => ({ navigate, goBack, goForward, prefetch: prefetchRoute }),
    [navigate, goBack, goForward]
  );

  const favoritesContextValue = useMemo<FavoritesContextType>(
    () => ({ favorites, favoriteSet, toggleFavorite }),
    [favorites, favoriteSet, toggleFavorite]
  );

  const offlineCatalogState = useMemo<OfflineCatalogState>(
    () => ({
      isOnline,
      usingOfflineCache: !isOnline || offlineCacheMeta.usingOfflineCache,
      cachedCount: offlineCacheMeta.cachedCount,
      lastCachedAt: offlineCacheMeta.lastCachedAt,
      source: offlineCacheMeta.source,
    }),
    [isOnline, offlineCacheMeta]
  );

  const isAuthenticated = Boolean(currentUser);
  const accessMode = getAccessMode(currentUser, userRole);
  const permissions = useMemo(
    () => getRolePermissions(currentUser, userRole),
    [currentUser, userRole]
  );

  const activatePlanForCurrentUser = useCallback(
    (plan: PlanItem) => {
      if (!import.meta.env.DEV || !currentUser || !plan.destaque_automatico) return;
      setVipUserIds((prev) => {
        if (prev.includes(currentUser.id)) return prev;
        const next = [...prev, currentUser.id];
        storageWriterRef.current?.enqueue('cv_vip_user_ids_v1', next);
        return next;
      });
      setTrucks((prev) => {
        let promoted = 0;
        return prev.map((t) => {
          if (t.user_id === currentUser.id && promoted < plan.limite_anuncios) {
            promoted += 1;
            return t.destaque ? t : { ...t, destaque: true, updated_at: new Date().toISOString() };
          }
          return t;
        });
      });
    },
    [currentUser]
  );

  // Notice `toasts` is intentionally decoupled from AppContext dependencies so showing/hiding
  // a toast NEVER re-renders Header, Home, ListingsPage, or TruckCards!
  const contextValue = useMemo<AppContextType>(
    () => ({
      currentUser,
      isAuthenticated,
      userRole,
      accessMode,
      permissions,
      switchRole,
      logout,
      registerAccount,
      loginAccount,
      updateCurrentUserProfile,
      uploadCurrentUserAvatar,
      unlinkCurrentUserGoogle,
      refreshSessionFromServer,
      users,
      toggleUserActive,
      updateUserRole,
      updateUserPlan,
      updateUserVerification,
      applyVerifiedUserProfile,
      trucks,
      partners,
      togglePartnerVerified,
      planos,
      updatePlan,
      vipUserIds,
      toggleUserVip,
      activatePlanForCurrentUser,
      favorites,
      toggleFavorite,
      priceWatches,
      priceAlerts,
      unreadPriceAlertsCount,
      togglePriceWatch,
      markPriceAlertRead,
      markAllPriceAlertsRead,
      dismissPriceAlert,
      savedSearches,
      saveSearch,
      removeSavedSearch,
      serverNotifications,
      userAlertPreferences,
      refreshServerNotifications,
      markServerNotificationRead,
      markAllServerNotificationsRead,
      updateUserAlertPreferences,
      chatMessages,
      activeChatTruckId,
      setActiveChatTruckId,
      sendChatMessage,
      markConversationRead,
      markAllConversationsRead,
      deleteChatMessage,
      deleteChatMessages,
      clearConversation,
      addTruck,
      updateTruck,
      bulkUpdateTrucks,
      applyXmlSyncBatch,
      deleteTruck,
      approveTruck,
      rejectTruck,
      markSold,
      markReserved,
      trackView,
      trackWhatsApp,
      auditLogs,
      siteSettings,
      siteAppearanceMeta,
      updateSiteSettings,
      refreshSiteSettings,
      campaigns,
      addCampaign,
      deleteCampaign,
      globalBanner,
      updateGlobalBanner,
      adSenseConfig,
      updateAdSenseConfig,
      valuationLetters,
      saveValuationLetter,
      deleteValuationLetter,
      supabaseTestSession,
      supabaseCatalogMeta,
      offlineCatalogState,
      refreshSupabaseCatalog,
      importSupabaseProfileForTest,
      clearSupabaseTestImport,
      toasts: EMPTY_TOASTS,
      showToast,
      removeToast,
      activeRoute,
      navigate,
      goBack,
      goForward,
      syncFromPopState,
      canGoBack,
      canGoForward,
      backDestination,
      forwardDestination,
      routeBreadcrumbs: currentRouteMeta.breadcrumbs,
      currentRouteLabel: currentRouteMeta.label,
      prefetch: prefetchRoute,
      darkMode,
      setDarkMode,
      themeMode,
      toggleTheme,
    }),
    [
      currentUser,
      isAuthenticated,
      userRole,
      accessMode,
      permissions,
      switchRole,
      logout,
      registerAccount,
      loginAccount,
      updateCurrentUserProfile,
      uploadCurrentUserAvatar,
      unlinkCurrentUserGoogle,
      refreshSessionFromServer,
      users,
      toggleUserActive,
      updateUserRole,
      updateUserPlan,
      updateUserVerification,
      applyVerifiedUserProfile,
      trucks,
      partners,
      togglePartnerVerified,
      planos,
      updatePlan,
      vipUserIds,
      toggleUserVip,
      activatePlanForCurrentUser,
      favorites,
      toggleFavorite,
      priceWatches,
      priceAlerts,
      unreadPriceAlertsCount,
      togglePriceWatch,
      markPriceAlertRead,
      markAllPriceAlertsRead,
      dismissPriceAlert,
      savedSearches,
      saveSearch,
      removeSavedSearch,
      serverNotifications,
      userAlertPreferences,
      refreshServerNotifications,
      markServerNotificationRead,
      markAllServerNotificationsRead,
      updateUserAlertPreferences,
      chatMessages,
      activeChatTruckId,
      setActiveChatTruckId,
      sendChatMessage,
      markConversationRead,
      markAllConversationsRead,
      deleteChatMessage,
      deleteChatMessages,
      clearConversation,
      addTruck,
      updateTruck,
      bulkUpdateTrucks,
      applyXmlSyncBatch,
      deleteTruck,
      approveTruck,
      rejectTruck,
      markSold,
      markReserved,
      trackView,
      trackWhatsApp,
      auditLogs,
      siteSettings,
      siteAppearanceMeta,
      updateSiteSettings,
      refreshSiteSettings,
      campaigns,
      addCampaign,
      deleteCampaign,
      globalBanner,
      updateGlobalBanner,
      adSenseConfig,
      updateAdSenseConfig,
      valuationLetters,
      saveValuationLetter,
      deleteValuationLetter,
      supabaseTestSession,
      supabaseCatalogMeta,
      offlineCatalogState,
      refreshSupabaseCatalog,
      importSupabaseProfileForTest,
      clearSupabaseTestImport,
      showToast,
      removeToast,
      activeRoute,
      navigate,
      goBack,
      goForward,
      syncFromPopState,
      canGoBack,
      canGoForward,
      backDestination,
      forwardDestination,
      currentRouteMeta,
      darkMode,
      themeMode,
      toggleTheme,
    ]
  );

  return (
    <NavigateActionsContext.Provider value={navigateActionsValue}>
      <ToastContext.Provider value={toastContextValue}>
        <FavoritesContext.Provider value={favoritesContextValue}>
          <IconPackContext.Provider value={siteSettings}>
            <AppContext.Provider value={contextValue}>
              <div className={darkMode ? 'dark bg-[#040a18] text-slate-100 min-h-screen' : 'bg-white text-[#0f172a] min-h-screen'}>
                {children}
              </div>
            </AppContext.Provider>
          </IconPackContext.Provider>
        </FavoritesContext.Provider>
      </ToastContext.Provider>
    </NavigateActionsContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp must be used within AppProvider');
  return context;
};

export const useToasts = () => {
  const context = useContext(ToastContext);
  if (!context) throw new Error('useToasts must be used within AppProvider');
  return context;
};

export const useNavigateActions = () => {
  const context = useContext(NavigateActionsContext);
  if (!context) throw new Error('useNavigateActions must be used within AppProvider');
  return context;
};

export const useFavorites = () => {
  const context = useContext(FavoritesContext);
  if (!context) throw new Error('useFavorites must be used within AppProvider');
  return context;
};
