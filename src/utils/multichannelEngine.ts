import type { TruckItem } from '../types';
import { buildTruckCleanSlug, buildTruckListingUrl } from './smartShare';

// ============================================================================
// 1. TIPOS & MODELOS DA CENTRAL MULTICANAL DE DIVULGAÇÃO
// ============================================================================

export type MultichannelPlatformId =
  | 'meta_ads'
  | 'facebook_organic'
  | 'instagram_organic'
  | 'youtube'
  | 'google_ads'
  | 'mercado_livre'
  | 'whatsapp'
  | 'classificados'
  | 'video_curto'
  | 'social_extra';

export type MultichannelPlacementId =
  | 'facebook_feed'
  | 'instagram_feed'
  | 'facebook_stories'
  | 'instagram_stories'
  | 'instagram_reels'
  | 'facebook_reels'
  | 'facebook_marketplace'
  | 'youtube_video'
  | 'youtube_shorts'
  | 'google_search'
  | 'google_display'
  | 'google_demand_gen'
  | 'google_pmax'
  | 'mercado_livre_veiculos'
  | 'olx_classificados'
  | 'webmotors_veiculos'
  | 'whatsapp_comercial'
  | 'whatsapp_chat'
  | 'whatsapp_status'
  | 'tiktok_video'
  | 'kwai_video'
  | 'telegram_broadcast'
  | 'email_comercial';

export type DistributionStatus =
  | 'preparando'
  | 'aguardando_aprovacao'
  | 'pronto_para_publicar'
  | 'publicado'
  | 'em_analise'
  | 'reprovado'
  | 'pausado'
  | 'erro_integracao';

export type ConnectedAccountProviderId =
  | 'facebook_business'
  | 'instagram_professional'
  | 'whatsapp_business'
  | 'meta_ad_account'
  | 'google_ads'
  | 'youtube'
  | 'mercado_livre'
  | 'telegram_bot';

export interface MetaPageOption {
  id: string;
  name: string;
  category?: string;
  instagramAccountId?: string;
  instagramUsername?: string;
}

export interface ConnectionTestResult {
  ok: boolean;
  latencyMs: number;
  checkedAt: string;
  message: string;
  scopes: string[];
  httpStatus?: number;
  errorCode?: string | number;
}

export interface PlatformDiagnosticSpec {
  platformId: MultichannelPlatformId;
  providerAccountId: ConnectedAccountProviderId | 'whatsapp_cloud';
  name: string;
  officialApiName: string;
  oauthSupported: boolean;
  schedulingSupported: boolean;
  paidAdsSupported: boolean;
  supportedPlacements: MultichannelPlacementId[];
  requiredScopes: string[];
  requiredEnvVars: string[];
  externalApprovalRequired: string;
  commercialPackageRequired: string | null;
  technicalLimitations: string[];
  assistedFallbackDescription: string;
}

export interface PlacementFormatSpec {
  id: MultichannelPlacementId;
  platformId: MultichannelPlatformId;
  label: string;
  aspectRatio: '1:1' | '4:5' | '4:3' | '9:16' | '16:9' | 'text' | 'listing';
  dimensionsLabel: string;
  mediaType: 'image' | 'video' | 'hybrid' | 'catalog_item' | 'message';
  supportsScheduling: boolean;
  maxCaptionLength: number;
  notes: string;
}

export interface AdaptedDistributionPayload {
  truckId: string;
  truckTitle: string;
  platformId: MultichannelPlatformId;
  placementId: MultichannelPlacementId;
  aspectRatio: PlacementFormatSpec['aspectRatio'];
  dimensionsLabel: string;
  mediaType: PlacementFormatSpec['mediaType'];
  primaryMediaUrl: string;
  galleryUrls: string[];
  videoUrl?: string;
  headline: string;
  description: string;
  hashtags: string[];
  commercialCta: string;
  trackableLink: string;
  cleanLink: string;
  whatsappDirectLink: string;
  priceBrl: number;
  scheduledAt?: string;
  officialApiPayloadPreview: Record<string, unknown>;
}

export interface DistributionTaskItem {
  id: string;
  idempotencyKey: string;
  truckId: string;
  truckTitle: string;
  truckPrice: number;
  truckImageUrl: string;
  platformId: MultichannelPlatformId;
  placementId: MultichannelPlacementId;
  status: DistributionStatus;
  executionMode: 'api_oficial' | 'manual_assistido';
  headline: string;
  description: string;
  hashtags: string[];
  commercialCta: string;
  trackableLink: string;
  scheduledAt?: string;
  externalId?: string;
  publishedUrl?: string;
  errorMessage?: string;
  attempts: number;
  maxAttempts: number;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  publishedAt?: string;
}

export type PaidCampaignObjective =
  | 'mensagens_whatsapp'
  | 'trafego_anuncio'
  | 'captacao_leads'
  | 'conversoes_catalogo'
  | 'alcance_regional';

export interface PaidCampaignConfig {
  id: string;
  idempotencyKey: string;
  truckId: string;
  truckTitle: string;
  truckPrice: number;
  platformId: 'meta_ads' | 'google_ads';
  campaignName: string;
  objective: PaidCampaignObjective;
  targetAudienceSummary: string;
  estadoUf: string;
  cidade: string;
  radiusKm: number;
  interests: string[];
  ageMin: number;
  ageMax: number;
  extraCriteria: string;
  dailyBudgetBrl: number;
  totalBudgetBrl: number;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  durationDays: number;
  estimatedTotalBrl: number;
  placements: MultichannelPlacementId[];
  creativeFormat: '1:1' | '9:16' | '16:9';
  creativeMediaUrl: string;
  headline: string;
  primaryText: string;
  ctaLabel: string;
  destinationType: 'site' | 'whatsapp';
  destinationUrl: string;
  adminConfirmed: boolean;
  adminConfirmedBy?: string;
  adminConfirmedAt?: string;
  status: DistributionStatus;
  executionMode: 'api_oficial' | 'manual_assistido';
  externalCampaignId?: string;
  errorMessage?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ConnectedAccountStatus {
  providerId: ConnectedAccountProviderId;
  label: string;
  connected: boolean;
  oauthClientConfigured: boolean;
  accountName?: string;
  externalAccountIdMasked?: string;
  scopesGranted: string[];
  tokenExpiresAt?: string;
  lastVerifiedAt?: string;
  requiresAppReview: boolean;
  requiresCommercialPlan: boolean;
  requirementNotice: string;
  errorMessage?: string;
  // Metadados especializados da Meta Suite
  pagesAvailable?: MetaPageOption[];
  activePageId?: string;
  activePageName?: string;
  activeInstagramId?: string;
  activeInstagramUsername?: string;
  wabaId?: string;
  phoneNumberId?: string;
  phoneNumberDisplay?: string;
  testResult?: ConnectionTestResult;
  canRenewToken?: boolean;
  tokenTypeLabel?: string;
}

export interface MultichannelOperationLog {
  id: string;
  timestamp: string;
  actorId: string;
  actorRole: string;
  platformId: MultichannelPlatformId | ConnectedAccountProviderId | 'system' | 'xml_importer';
  action:
    | 'prepare_distribution'
    | 'enqueue_distribution'
    | 'approve_distribution'
    | 'publish_official_api'
    | 'publish_assisted'
    | 'retry_distribution'
    | 'pause_distribution'
    | 'webhook_update'
    | 'create_paid_campaign'
    | 'confirm_paid_campaign'
    | 'pause_paid_campaign'
    | 'oauth_connect'
    | 'oauth_disconnect'
    | 'duplicate_blocked'
    | 'test_connection'
    | 'renew_token'
    | 'select_page'
    | 'configure_telegram_bot'
    | 'register_xml_feed'
    | 'xml_feed_sync'
    | 'xml_scheduler_config'
    | 'xml_scheduler_run';
  targetId: string;
  status: 'ok' | 'warning' | 'error';
  message: string;
  externalId?: string;
}

// ============================================================================
// 2. DIAGNÓSTICO OFICIAL DAS INTEGRAÇÕES, LIMITAÇÕES E DEPENDÊNCIAS
// ============================================================================

export const MULTICHANNEL_DIAGNOSTIC_SPECS: readonly PlatformDiagnosticSpec[] = [
  {
    platformId: 'meta_ads',
    providerAccountId: 'meta_ad_account',
    name: 'Meta Ads (Facebook & Instagram Patrocinado)',
    officialApiName: 'Meta Marketing API v22.0 (act_{ad_account_id}/campaigns, /adsets, /ads)',
    oauthSupported: true,
    schedulingSupported: true,
    paidAdsSupported: true,
    supportedPlacements: [
      'facebook_feed',
      'instagram_feed',
      'facebook_stories',
      'instagram_stories',
      'instagram_reels',
      'facebook_reels',
    ],
    requiredScopes: ['ads_management', 'ads_read', 'business_management', 'pages_read_engagement'],
    requiredEnvVars: ['META_APP_ID', 'META_APP_SECRET', 'META_AD_ACCOUNT_ID'],
    externalApprovalRequired:
      'Exige App Review da Meta para ads_management em modo Live, verificação de empresa no Meta Business Suite e método de pagamento ativo na Conta de Anúncios.',
    commercialPackageRequired: 'Faturamento direto na Conta de Anúncios Meta (cartão, boleto ou PIX pré-pago).',
    technicalLimitations: [
      'Nunca inicia veiculação sem confirmação explícita do administrador e método de pagamento válido.',
      'Criativos de vídeo para Reels/Stories exigem proporção 9:16 (H.264/MP4) e duração entre 3s e 90s.',
    ],
    assistedFallbackDescription:
      'Gera pacote completo (Criativo PNG 1080x1080 e 1080x1920, Feed CSV de Catálogo Automotivo Meta, copy A/B, interesses de segmentação e payload JSON da campanha) para importação imediata no Meta Ads Manager.',
  },
  {
    platformId: 'facebook_organic',
    providerAccountId: 'facebook_business',
    name: 'Facebook Business (Feed, Stories e Reels Orgânico)',
    officialApiName: 'Meta Graph API v22.0 (/{page_id}/photos, /{page_id}/videos, /{page_id}/video_reels)',
    oauthSupported: true,
    schedulingSupported: true,
    paidAdsSupported: false,
    supportedPlacements: ['facebook_feed', 'facebook_stories', 'facebook_reels'],
    requiredScopes: ['pages_manage_posts', 'pages_read_engagement', 'pages_show_list'],
    requiredEnvVars: ['META_APP_ID', 'META_APP_SECRET', 'META_PAGE_ID'],
    externalApprovalRequired:
      'Exige Página Comercial Facebook vinculada ao Meta Business e permissão pages_manage_posts aprovada.',
    commercialPackageRequired: null,
    technicalLimitations: [
      'O Facebook Marketplace não possui API pública aberta para vendedores independentes fora de parceiros homologados Meta Automotive Inventory Ads; publicações via Graph API vão para a Página Comercial (Feed, Stories e Reels).',
      'Agendamento nativo na Graph API requer scheduled_publish_time entre 10 minutos e 30 dias no futuro.',
    ],
    assistedFallbackDescription:
      'Prepara imagem/vídeo otimizado, descrição escaneável com ficha técnica do caminhão, link rastreável UTM e atalho para publicação assistida no Meta Business Suite.',
  },
  {
    platformId: 'instagram_organic',
    providerAccountId: 'instagram_professional',
    name: 'Instagram Profissional (Feed, Stories e Reels)',
    officialApiName: 'Instagram Graph API v22.0 (/{ig_user_id}/media & /{ig_user_id}/media_publish)',
    oauthSupported: true,
    schedulingSupported: true,
    paidAdsSupported: false,
    supportedPlacements: ['instagram_feed', 'instagram_stories', 'instagram_reels'],
    requiredScopes: ['instagram_basic', 'instagram_content_publish', 'pages_show_list'],
    requiredEnvVars: ['META_APP_ID', 'META_APP_SECRET', 'INSTAGRAM_BUSINESS_ACCOUNT_ID'],
    externalApprovalRequired:
      'Exige conta Instagram Profissional (Comercial ou Criador) vinculada a uma Página do Facebook e permissão instagram_content_publish.',
    commercialPackageRequired: null,
    technicalLimitations: [
      'A API oficial do Instagram exige URL pública HTTPS para a mídia (imagens JPEG/PNG ou vídeos MP4) no momento de criar o container /{ig_user_id}/media.',
      'Links no texto da legenda do Feed/Reels não são clicáveis nativamente no Instagram; o adaptador inclui CTA direcionando para Bio/Direct/Sticker de Link nos Stories.',
      'Limite oficial da API: até 50 publicações por conta a cada 24 horas.',
    ],
    assistedFallbackDescription:
      'Gera arte 1:1 (Feed) ou 9:16 (Stories/Reels), legenda com gancho comercial, 15 hashtags de caminhões/transporte e pacote para publicação via Creator Studio ou celular.',
  },
  {
    platformId: 'youtube',
    providerAccountId: 'youtube',
    name: 'YouTube & YouTube Shorts',
    officialApiName: 'YouTube Data API v3 (videos.insert)',
    oauthSupported: true,
    schedulingSupported: true,
    paidAdsSupported: false,
    supportedPlacements: ['youtube_video', 'youtube_shorts'],
    requiredScopes: ['https://www.googleapis.com/auth/youtube.upload', 'https://www.googleapis.com/auth/youtube.readonly'],
    requiredEnvVars: ['GOOGLE_OAUTH_CLIENT_ID', 'GOOGLE_OAUTH_CLIENT_SECRET'],
    externalApprovalRequired:
      'Exige projeto no Google Cloud Console com YouTube Data API v3 ativada e verificação OAuth para uploads públicos fora de modo de teste.',
    commercialPackageRequired: null,
    technicalLimitations: [
      'A cota padrão da YouTube Data API v3 é de 10.000 unidades/dia, e cada chamada videos.insert consome 1.600 unidades (~6 uploads por dia sem extensão de cota).',
      'Vídeos enviados por projetos OAuth não verificados pelo Google ficam restritos ao modo Privado até auditoria da conta Google Cloud.',
      'YouTube Shorts requer vídeo vertical (9:16) de até 60 segundos com #Shorts no título ou descrição.',
    ],
    assistedFallbackDescription:
      'Prepara título SEO automotivo (máx. 100 caracteres), descrição completa com capítulos, tags, #Shorts e roteiro/vídeo do anúncio para upload direto no YouTube Studio.',
  },
  {
    platformId: 'google_ads',
    providerAccountId: 'google_ads',
    name: 'Google Ads (Pesquisa, Display, Demand Gen e Performance Max)',
    officialApiName: 'Google Ads API 2026 (Google Cloud Console · customers/{customer_id}/googleAds:mutate)',
    oauthSupported: true,
    schedulingSupported: true,
    paidAdsSupported: true,
    supportedPlacements: ['google_search', 'google_display', 'google_demand_gen', 'google_pmax'],
    requiredScopes: ['https://www.googleapis.com/auth/adwords'],
    requiredEnvVars: [
      'GOOGLE_OAUTH_CLIENT_ID',
      'GOOGLE_OAUTH_CLIENT_SECRET',
      'GOOGLE_ADS_CUSTOMER_ID',
    ],
    externalApprovalRequired:
      'Ativação via Google Cloud Console (Google Ads API habilitada no projeto + OAuth 2.0). Developer Token legado é opcional em 2026.',
    commercialPackageRequired: 'Conta Google Ads com faturamento ativo configurado.',
    technicalLimitations: [
      'Projetos OAuth recém-criados operam em contas de teste até publicação do consent screen no Google Cloud Console.',
      'Vehicle Ads no Performance Max exigem vínculo com Google Merchant Center habilitado para o programa de veículos.',
    ],
    assistedFallbackDescription:
      'Exporta planilha CSV oficial compatível com Google Ads Editor (títulos de 30 caracteres, descrições de 90 caracteres, palavras-chave e feed de veículos) para importação em 1 clique.',
  },
  {
    platformId: 'mercado_livre',
    providerAccountId: 'mercado_livre',
    name: 'Mercado Livre Veículos (Classificados Pesados)',
    officialApiName: 'Mercado Livre REST API (POST https://api.mercadolibre.com/items — Categoria MLB1743)',
    oauthSupported: true,
    schedulingSupported: false,
    paidAdsSupported: false,
    supportedPlacements: ['mercado_livre_veiculos'],
    requiredScopes: ['read', 'write', 'offline_access'],
    requiredEnvVars: ['MERCADOLIVRE_APP_ID', 'MERCADOLIVRE_CLIENT_SECRET'],
    externalApprovalRequired:
      'Exige aplicativo registrado no Mercado Livre Developers Brasil (developers.mercadolivre.com.br) e autorização OAuth da conta vendedora.',
    commercialPackageRequired:
      'Exige contratação de Pacote Comercial de Classificados de Veículos (Imóveis/Veículos — listing_type_id silver, gold ou gold_premium) ativo na conta Mercado Livre da revenda.',
    technicalLimitations: [
      'A categoria Carros, Motos e Outros > Caminhões (MLB1743) não aceita publicação gratuita sem cota de classificados ativa na conta Mercado Livre.',
      'Exige atributos obrigatórios estruturados (BRAND, MODEL, VEHICLE_YEAR, KILOMETERS, FUEL_TYPE) e localização (state/city) compatível com a árvore do Mercado Livre.',
    ],
    assistedFallbackDescription:
      'Monta o payload JSON oficial MLB1743 validado + ficha formatada com título de 60 caracteres, atributos técnicos, fotos e preço para publicação assistida na Central de Vendedores do Mercado Livre.',
  },
  {
    platformId: 'whatsapp',
    providerAccountId: 'whatsapp_cloud',
    name: 'WhatsApp Comercial & Cloud API',
    officialApiName: 'Meta WhatsApp Business Cloud API v22.0 (/{phone_number_id}/messages)',
    oauthSupported: false,
    schedulingSupported: false,
    paidAdsSupported: false,
    supportedPlacements: ['whatsapp_comercial'],
    requiredScopes: ['whatsapp_business_messaging'],
    requiredEnvVars: ['WHATSAPP_CLOUD_TOKEN', 'WHATSAPP_PHONE_NUMBER_ID'],
    externalApprovalRequired:
      'Para disparos iniciados pela empresa fora da janela de 24h, a Meta exige Templates aprovados no WhatsApp Manager.',
    commercialPackageRequired: 'Cobrança por conversa comercial da Meta WhatsApp Cloud API (ou uso gratuito via fila assistida wa.me).',
    technicalLimitations: [
      'Mensagens de texto livre via Cloud API só são entregues se o destinatário interagiu nas últimas 24h; fora dessa janela, exige template aprovado ou envio assistido 1-a-1.',
    ],
    assistedFallbackDescription:
      'Gera card comercial formatado com negrito nativo do WhatsApp, link limpo rastreável e acionamento imediato 1-a-1 via wa.me.',
  },
] as const;

export const PLACEMENT_FORMAT_SPECS: Record<MultichannelPlacementId, PlacementFormatSpec> = {
  facebook_feed: {
    id: 'facebook_feed',
    platformId: 'facebook_organic',
    label: 'Facebook Feed',
    aspectRatio: '1:1',
    dimensionsLabel: '1080 × 1080 px (1:1)',
    mediaType: 'image',
    supportsScheduling: true,
    maxCaptionLength: 2200,
    notes: 'Suporta link clicável direto para o anúncio original no portal e galeria de fotos.',
  },
  instagram_feed: {
    id: 'instagram_feed',
    platformId: 'instagram_organic',
    label: 'Instagram Feed',
    aspectRatio: '1:1',
    dimensionsLabel: '1080 × 1080 px (1:1)',
    mediaType: 'image',
    supportsScheduling: true,
    maxCaptionLength: 2200,
    notes: 'Gancho forte nas 2 primeiras linhas, ficha técnica e até 15 hashtags segmentadas.',
  },
  facebook_stories: {
    id: 'facebook_stories',
    platformId: 'facebook_organic',
    label: 'Facebook Stories',
    aspectRatio: '9:16',
    dimensionsLabel: '1080 × 1920 px (9:16)',
    mediaType: 'hybrid',
    supportsScheduling: true,
    maxCaptionLength: 300,
    notes: 'Formato vertical tela cheia com preço em destaque e chamada para toque no link.',
  },
  instagram_stories: {
    id: 'instagram_stories',
    platformId: 'instagram_organic',
    label: 'Instagram Stories',
    aspectRatio: '9:16',
    dimensionsLabel: '1080 × 1920 px (9:16)',
    mediaType: 'hybrid',
    supportsScheduling: true,
    maxCaptionLength: 300,
    notes: 'Ideal para figurinha de Link (Sticker) apontando para o anúncio ou WhatsApp.',
  },
  instagram_reels: {
    id: 'instagram_reels',
    platformId: 'instagram_organic',
    label: 'Instagram Reels',
    aspectRatio: '9:16',
    dimensionsLabel: '1080 × 1920 px (9:16 Vídeo)',
    mediaType: 'video',
    supportsScheduling: true,
    maxCaptionLength: 2200,
    notes: 'Vídeo vertical 9:16 com roteiro de gancho nos primeiros 3 segundos e legenda técnica.',
  },
  facebook_reels: {
    id: 'facebook_reels',
    platformId: 'facebook_organic',
    label: 'Facebook Reels',
    aspectRatio: '9:16',
    dimensionsLabel: '1080 × 1920 px (9:16 Vídeo)',
    mediaType: 'video',
    supportsScheduling: true,
    maxCaptionLength: 2200,
    notes: 'Compatível quando o anúncio possui vídeo ou animação gerada no estúdio 9:16.',
  },
  youtube_video: {
    id: 'youtube_video',
    platformId: 'youtube',
    label: 'YouTube (Vídeo Horizontal)',
    aspectRatio: '16:9',
    dimensionsLabel: '1920 × 1080 px (16:9)',
    mediaType: 'video',
    supportsScheduling: true,
    maxCaptionLength: 5000,
    notes: 'Título SEO automotivo (até 100 caracteres), descrição completa com link clicável e tags.',
  },
  youtube_shorts: {
    id: 'youtube_shorts',
    platformId: 'youtube',
    label: 'YouTube Shorts',
    aspectRatio: '9:16',
    dimensionsLabel: '1080 × 1920 px (9:16 até 60s)',
    mediaType: 'video',
    supportsScheduling: true,
    maxCaptionLength: 4000,
    notes: 'Inclui #Shorts obrigatório, chamada rápida de preço/ano e link do anúncio.',
  },
  google_search: {
    id: 'google_search',
    platformId: 'google_ads',
    label: 'Google Ads — Rede de Pesquisa',
    aspectRatio: 'text',
    dimensionsLabel: 'RSA (Títulos 30c / Descrições 90c)',
    mediaType: 'message',
    supportsScheduling: true,
    maxCaptionLength: 90,
    notes: 'Anúncio responsivo de pesquisa para compradores buscando modelo, marca e caminhão à venda.',
  },
  google_display: {
    id: 'google_display',
    platformId: 'google_ads',
    label: 'Google Ads — Rede de Display',
    aspectRatio: '16:9',
    dimensionsLabel: '1200 × 628 px (1.91:1) & 1080 × 1080 px',
    mediaType: 'image',
    supportsScheduling: true,
    maxCaptionLength: 90,
    notes: 'Banner responsivo para portais automotivos, agronegócio e logística.',
  },
  google_demand_gen: {
    id: 'google_demand_gen',
    platformId: 'google_ads',
    label: 'Google Ads — Demand Gen (YouTube/Discover/Gmail)',
    aspectRatio: '9:16',
    dimensionsLabel: '1080 × 1080 px + 1080 × 1920 px',
    mediaType: 'hybrid',
    supportsScheduling: true,
    maxCaptionLength: 90,
    notes: 'Impacta frotistas e transportadores no feed do YouTube, Google Discover e Gmail.',
  },
  google_pmax: {
    id: 'google_pmax',
    platformId: 'google_ads',
    label: 'Google Ads — Performance Max',
    aspectRatio: '1:1',
    dimensionsLabel: 'Grupo de Recursos Multiformato',
    mediaType: 'hybrid',
    supportsScheduling: true,
    maxCaptionLength: 90,
    notes: 'Combina imagens, vídeo, títulos e sinais de público comprador de pesados.',
  },
  mercado_livre_veiculos: {
    id: 'mercado_livre_veiculos',
    platformId: 'mercado_livre',
    label: 'Mercado Livre — Publicação de Veículos (MLB1743)',
    aspectRatio: 'listing',
    dimensionsLabel: 'Ficha Oficial MLB1743 (1200 × 900 px)',
    mediaType: 'catalog_item',
    supportsScheduling: false,
    maxCaptionLength: 5000,
    notes: 'Mapeia marca, modelo, ano, km, tração, preço e fotos para o padrão Mercado Livre.',
  },
  whatsapp_comercial: {
    id: 'whatsapp_comercial',
    platformId: 'whatsapp',
    label: 'WhatsApp — Card Comercial & Contato Direto',
    aspectRatio: '1:1',
    dimensionsLabel: 'Card + Link Direto wa.me',
    mediaType: 'message',
    supportsScheduling: false,
    maxCaptionLength: 4096,
    notes: 'Formatação nativa com asteriscos, ficha resumida, link limpo e CTA de negociação.',
  },
  facebook_marketplace: {
    id: 'facebook_marketplace',
    platformId: 'facebook_organic',
    label: 'Facebook Marketplace',
    aspectRatio: '1:1',
    dimensionsLabel: '1080 × 1080 px (Cadastro Assistido)',
    mediaType: 'image',
    supportsScheduling: false,
    maxCaptionLength: 2000,
    notes: 'Cadastro assistido otimizado para classificados de veículos pesados com título e preço estruturados.',
  },
  whatsapp_chat: {
    id: 'whatsapp_chat',
    platformId: 'whatsapp',
    label: 'WhatsApp — Conversa Direta',
    aspectRatio: 'text',
    dimensionsLabel: 'Mensagem Direta 1-a-1',
    mediaType: 'message',
    supportsScheduling: false,
    maxCaptionLength: 4000,
    notes: 'Texto comercial pronto para compartilhamento direto em chats e grupos de frotistas.',
  },
  whatsapp_status: {
    id: 'whatsapp_status',
    platformId: 'whatsapp',
    label: 'WhatsApp — Status Vertical',
    aspectRatio: '9:16',
    dimensionsLabel: '1080 × 1920 px (Status 9:16)',
    mediaType: 'hybrid',
    supportsScheduling: false,
    maxCaptionLength: 300,
    notes: 'Card vertical em tela cheia para Status do WhatsApp com preço e chamada de contato.',
  },
  tiktok_video: {
    id: 'tiktok_video',
    platformId: 'video_curto',
    label: 'TikTok — Vídeo & Vitrine',
    aspectRatio: '9:16',
    dimensionsLabel: '1080 × 1920 px (9:16 até 60s)',
    mediaType: 'video',
    supportsScheduling: true,
    maxCaptionLength: 2200,
    notes: 'Vídeo vertical otimizado para TikTok com legenda escaneável e hashtags de transporte.',
  },
  kwai_video: {
    id: 'kwai_video',
    platformId: 'video_curto',
    label: 'Kwai — Vídeo de Caminhões',
    aspectRatio: '9:16',
    dimensionsLabel: '1080 × 1920 px (9:16 Vídeo)',
    mediaType: 'video',
    supportsScheduling: true,
    maxCaptionLength: 2200,
    notes: 'Formato vertical para Kwai com foco em caminhoneiros e frotistas regionais.',
  },
  telegram_broadcast: {
    id: 'telegram_broadcast',
    platformId: 'social_extra',
    label: 'Telegram — Grupos e Canais',
    aspectRatio: '1:1',
    dimensionsLabel: 'Post com Foto + Botões Markdown',
    mediaType: 'hybrid',
    supportsScheduling: true,
    maxCaptionLength: 4000,
    notes: 'Formato Markdown otimizado para disparo em canais e grupos públicos do Telegram.',
  },
  olx_classificados: {
    id: 'olx_classificados',
    platformId: 'classificados',
    label: 'OLX — Veículos & Pesados',
    aspectRatio: '4:3',
    dimensionsLabel: 'Ficha OLX (1024 × 768 px)',
    mediaType: 'catalog_item',
    supportsScheduling: false,
    maxCaptionLength: 5000,
    notes: 'Mapeia categoria de caminhões OLX, título otimizado para busca e ficha técnica.',
  },
  webmotors_veiculos: {
    id: 'webmotors_veiculos',
    platformId: 'classificados',
    label: 'Webmotors — Catálogo Especializado',
    aspectRatio: '4:3',
    dimensionsLabel: 'Ficha Webmotors Pesados',
    mediaType: 'catalog_item',
    supportsScheduling: false,
    maxCaptionLength: 5000,
    notes: 'Estrutura compatível com o portal Webmotors para inventário de veículos pesados.',
  },
  email_comercial: {
    id: 'email_comercial',
    platformId: 'social_extra',
    label: 'E-mail Comercial & Newsletter',
    aspectRatio: '16:9',
    dimensionsLabel: 'Newsletter HTML Responsiva',
    mediaType: 'message',
    supportsScheduling: true,
    maxCaptionLength: 10000,
    notes: 'E-mail HTML em lote com múltiplos veículos, ficha resumida e links rastreáveis.',
  },
};

export const DISTRIBUTION_STATUS_LABELS: Record<
  DistributionStatus,
  { label: string; badgeClass: string; description: string }
> = {
  preparando: {
    label: 'Preparando',
    badgeClass:
      'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700',
    description: 'Adaptando fotos, copy, link rastreável e payload da plataforma.',
  },
  aguardando_aprovacao: {
    label: 'Aguardando aprovação',
    badgeClass:
      'bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-200 border-amber-300 dark:border-amber-500/35',
    description: 'Aguardando revisão ou confirmação explícita do administrador.',
  },
  pronto_para_publicar: {
    label: 'Pronto para publicar',
    badgeClass:
      'bg-blue-50 dark:bg-blue-500/15 text-[#1877f2] dark:text-[#38bdf8] border-blue-200 dark:border-blue-500/35',
    description: 'Validado e liberado para envio via API oficial ou publicação assistida.',
  },
  publicado: {
    label: 'Publicado',
    badgeClass:
      'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-[#4ade80] border-emerald-200 dark:border-emerald-500/35',
    description: 'Distribuição concluída e registrada com identificador da operação.',
  },
  em_analise: {
    label: 'Em análise',
    badgeClass:
      'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-500/35',
    description: 'Submetido à revisão de políticas da plataforma externa (Meta / Google / ML).',
  },
  reprovado: {
    label: 'Reprovado',
    badgeClass:
      'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/35',
    description: 'Recusado pela política da plataforma ou bloqueado na revisão.',
  },
  pausado: {
    label: 'Pausado',
    badgeClass:
      'bg-slate-200 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-600',
    description: 'Distribuição ou campanha temporariamente pausada pelo administrador.',
  },
  erro_integracao: {
    label: 'Erro de integração',
    badgeClass:
      'bg-red-50 dark:bg-red-500/15 text-red-700 dark:text-red-300 border-red-300 dark:border-red-500/40',
    description: 'Falha na chamada à API externa ou credencial expirada/ausente.',
  },
};

// ============================================================================
// 3. FUNÇÕES AUXILIARES DE FONTE ÚNICA (SINGLE SOURCE OF TRUTH DO VEÍCULO)
// ============================================================================

export function formatCurrencyBrl(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return 'Sob consulta';
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0,
  }).format(Math.round(value));
}

export function extractVehiclePrimaryMedia(truck: TruckItem): {
  primaryImageUrl: string;
  galleryUrls: string[];
  videoUrl?: string;
} {
  const rawList: Array<TruckItem['imagens'][number] | string> = Array.isArray(truck.imagens)
    ? [...truck.imagens]
    : [];
  const sorted = rawList.sort((a, b) => {
    if (typeof a === 'string' || typeof b === 'string') return 0;
    if (a.principal && !b.principal) return -1;
    if (!a.principal && b.principal) return 1;
    return (a.ordem ?? 999) - (b.ordem ?? 999);
  });
  const galleryUrls = sorted
    .map((img) => {
      if (typeof img === 'string') return img.trim();
      return typeof img?.image_url === 'string' ? img.image_url.trim() : '';
    })
    .filter(Boolean);

  return {
    primaryImageUrl: galleryUrls[0] || '',
    galleryUrls,
    videoUrl: typeof truck.video_url === 'string' && truck.video_url.trim() ? truck.video_url.trim() : undefined,
  };
}

export function buildMultichannelTrackableUrl(
  truck: TruckItem,
  originUrl: string,
  platformId: MultichannelPlatformId,
  placementId: MultichannelPlacementId,
  campaignName?: string
): { cleanUrl: string; trackableUrl: string } {
  const cleanUrl = buildTruckListingUrl(truck, originUrl);
  const slugCampaign = (campaignName || `divulgacao-${buildTruckCleanSlug(truck)}`)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);

  const params = new URLSearchParams({
    utm_source: platformId,
    utm_medium: placementId,
    utm_campaign: slugCampaign || 'central-multicanal',
    utm_content: truck.id,
  });

  return {
    cleanUrl,
    trackableUrl: `${cleanUrl}?${params.toString()}`,
  };
}

export function buildVehicleHashtags(truck: TruckItem, placementId: MultichannelPlacementId): string[] {
  const brandTag = `#${(truck.marca || 'Caminhao').replace(/[^a-zA-Z0-9]/g, '')}`;
  const modelTag = `#${(truck.modelo || '').replace(/[^a-zA-Z0-9]/g, '').slice(0, 22)}`;
  const stateTag = truck.estado ? `#Caminhoes${truck.estado.toUpperCase()}` : '#CaminhoesBrasil';
  const base = [
    brandTag,
    modelTag.length > 2 ? modelTag : null,
    stateTag,
    '#CaminhoesAVenda',
    '#CaminhoesEmOferta',
    '#TransporteRodoviario',
    '#Frotistas',
    '#Caminhoneiros',
    truck.tracao ? `#Tracao${truck.tracao.replace(/[^a-zA-Z0-9]/g, '')}` : null,
    truck.abaixo_fipe ? '#AbaixoDaFipe' : null,
    placementId === 'youtube_shorts' || placementId === 'instagram_reels' || placementId === 'facebook_reels'
      ? '#Shorts'
      : null,
  ].filter((item): item is string => Boolean(item));

  return Array.from(new Set(base));
}

export function buildDirectWhatsAppCommercialUrl(
  truck: TruckItem,
  sitePhone: string,
  cleanUrl: string
): string {
  const rawPhone = (truck.whatsapp || truck.telefone || sitePhone || '').replace(/\D/g, '');
  const normalizedPhone =
    rawPhone.length >= 10 && !rawPhone.startsWith('55') ? `55${rawPhone}` : rawPhone;
  const text = `Olá! Vi o anúncio do *${truck.titulo}* (${truck.ano_fabricacao}/${truck.ano_modelo}) por *${formatCurrencyBrl(truck.preco)}* em ${truck.cidade}/${truck.estado} (${cleanUrl}) e gostaria de mais informações.`;
  return normalizedPhone
    ? `https://wa.me/${normalizedPhone}?text=${encodeURIComponent(text)}`
    : `https://wa.me/?text=${encodeURIComponent(text)}`;
}

// ============================================================================
// 4. ADAPTADORES INDEPENDENTES POR PLATAFORMA (ZERO MISTURA DE REGRAS)
// ============================================================================

export interface PlatformAdapter {
  readonly platformId: MultichannelPlatformId;
  adapt(
    truck: TruckItem,
    placementId: MultichannelPlacementId,
    options: {
      originUrl: string;
      sitePhone: string;
      campaignName?: string;
      scheduledAt?: string;
      customNote?: string;
    }
  ): AdaptedDistributionPayload;
}

/**
 * Adaptador 1: Facebook Orgânico (Feed, Stories e Reels)
 * Regras exclusivas da Meta Graph API para Páginas Comerciais Facebook.
 */
export const FacebookOrganicAdapter: PlatformAdapter = {
  platformId: 'facebook_organic',
  adapt(truck, placementId, options) {
    const spec = PLACEMENT_FORMAT_SPECS[placementId] || PLACEMENT_FORMAT_SPECS.facebook_feed;
    const media = extractVehiclePrimaryMedia(truck);
    const { cleanUrl, trackableUrl } = buildMultichannelTrackableUrl(
      truck,
      options.originUrl,
      'facebook_organic',
      placementId,
      options.campaignName
    );
    const waLink = buildDirectWhatsAppCommercialUrl(truck, options.sitePhone, cleanUrl);
    const hashtags = buildVehicleHashtags(truck, placementId);
    const priceFormatted = formatCurrencyBrl(truck.preco);
    const kmFormatted =
      truck.quilometragem > 0 ? `${truck.quilometragem.toLocaleString('pt-BR')} km` : 'Novo / 0 km';

    const headline = `${truck.titulo} (${truck.ano_fabricacao}/${truck.ano_modelo}) — ${priceFormatted}`;
    const isShort = placementId === 'facebook_stories';

    const descriptionLines = isShort
      ? [
          `🚛 ${truck.titulo}`,
          `💰 ${priceFormatted} · 📍 ${truck.cidade}/${truck.estado}`,
          `Ano ${truck.ano_fabricacao}/${truck.ano_modelo} · ${kmFormatted}`,
          `👉 Veja fotos e chame o anunciante: ${trackableUrl}`,
        ]
      : [
          `🚛 ${truck.titulo.toUpperCase()} — ${truck.cidade}/${truck.estado}`,
          '',
          `💰 Valor anunciado: ${priceFormatted}${
            truck.abaixo_fipe && truck.preco_fipe ? ` (FIPE: ${formatCurrencyBrl(truck.preco_fipe)})` : ''
          }`,
          `📅 Ano: ${truck.ano_fabricacao}/${truck.ano_modelo}`,
          `🛣️ Quilometragem: ${kmFormatted}`,
          truck.tracao ? `⚙️ Tração: ${truck.tracao}` : null,
          truck.cambio ? `🔧 Câmbio: ${truck.cambio}` : null,
          truck.carroceria ? `📦 Carroceria/Implemento: ${truck.carroceria}` : null,
          '',
          truck.descricao ? truck.descricao.trim().slice(0, 600) : null,
          options.customNote ? `\n📌 ${options.customNote.trim()}` : null,
          '',
          `🔗 Ver ficha completa e fotos no portal: ${trackableUrl}`,
          `📲 Contato direto com o anunciante via WhatsApp: ${waLink}`,
          '',
          hashtags.join(' '),
        ].filter((line): line is string => line !== null);

    const description = descriptionLines.join('\n').slice(0, spec.maxCaptionLength);
    const commercialCta = 'Ver Anúncio Completo e Chamar no WhatsApp';

    const scheduledUnix =
      options.scheduledAt && !Number.isNaN(Date.parse(options.scheduledAt))
        ? Math.floor(Date.parse(options.scheduledAt) / 1000)
        : undefined;

    return {
      truckId: truck.id,
      truckTitle: truck.titulo,
      platformId: 'facebook_organic',
      placementId,
      aspectRatio: spec.aspectRatio,
      dimensionsLabel: spec.dimensionsLabel,
      mediaType: spec.mediaType,
      primaryMediaUrl: media.primaryImageUrl,
      galleryUrls: media.galleryUrls,
      videoUrl: media.videoUrl,
      headline,
      description,
      hashtags,
      commercialCta,
      trackableLink: trackableUrl,
      cleanLink: cleanUrl,
      whatsappDirectLink: waLink,
      priceBrl: truck.preco,
      scheduledAt: options.scheduledAt,
      officialApiPayloadPreview: {
        endpoint:
          placementId === 'facebook_reels'
            ? 'POST https://graph.facebook.com/v22.0/{page_id}/video_reels'
            : 'POST https://graph.facebook.com/v22.0/{page_id}/photos',
        url: media.primaryImageUrl,
        caption: description,
        published: !scheduledUnix,
        ...(scheduledUnix ? { scheduled_publish_time: scheduledUnix } : {}),
      },
    };
  },
};

/**
 * Adaptador 2: Instagram Profissional (Feed, Stories e Reels)
 * Regras exclusivas da Instagram Graph API (container /media -> /media_publish, sem URL clicável no meio da legenda).
 */
export const InstagramOrganicAdapter: PlatformAdapter = {
  platformId: 'instagram_organic',
  adapt(truck, placementId, options) {
    const spec = PLACEMENT_FORMAT_SPECS[placementId] || PLACEMENT_FORMAT_SPECS.instagram_feed;
    const media = extractVehiclePrimaryMedia(truck);
    const { cleanUrl, trackableUrl } = buildMultichannelTrackableUrl(
      truck,
      options.originUrl,
      'instagram_organic',
      placementId,
      options.campaignName
    );
    const waLink = buildDirectWhatsAppCommercialUrl(truck, options.sitePhone, cleanUrl);
    const hashtags = buildVehicleHashtags(truck, placementId);
    const priceFormatted = formatCurrencyBrl(truck.preco);
    const kmFormatted =
      truck.quilometragem > 0 ? `${truck.quilometragem.toLocaleString('pt-BR')} km` : 'Novo / 0 km';

    const headline = `${truck.marca} ${truck.modelo} ${truck.ano_fabricacao}/${truck.ano_modelo} em ${truck.cidade}/${truck.estado}`;

    const description =
      placementId === 'instagram_stories'
        ? [
            `🔥 ${truck.titulo}`,
            `💰 ${priceFormatted}`,
            `📍 ${truck.cidade}/${truck.estado} · ${truck.ano_fabricacao}/${truck.ano_modelo}`,
            `🔗 Toque na figurinha de LINK para abrir o anúncio: ${cleanUrl}`,
          ].join('\n')
        : [
            `🔥 ${truck.titulo} (${truck.ano_fabricacao}/${truck.ano_modelo}) disponível em ${truck.cidade}/${truck.estado}!`,
            '',
            `💰 Valor: ${priceFormatted}`,
            `🛣️ Km: ${kmFormatted}`,
            truck.tracao ? `⚙️ Tração: ${truck.tracao}` : null,
            truck.cambio ? `🔧 Câmbio: ${truck.cambio}` : null,
            truck.carroceria ? `📦 Implemento: ${truck.carroceria}` : null,
            '',
            truck.descricao ? truck.descricao.trim().slice(0, 450) : null,
            options.customNote ? `\n📌 ${options.customNote.trim()}` : null,
            '',
            `📲 Comente "QUERO" ou acesse o link na bio / Direct para falar direto com o anunciante:`,
            `👉 ${cleanUrl}`,
            '',
            hashtags.join(' '),
          ]
            .filter((line): line is string => line !== null)
            .join('\n')
            .slice(0, spec.maxCaptionLength);

    const mediaTypeParam =
      placementId === 'instagram_reels'
        ? 'REELS'
        : placementId === 'instagram_stories'
          ? 'STORIES'
          : 'IMAGE';

    return {
      truckId: truck.id,
      truckTitle: truck.titulo,
      platformId: 'instagram_organic',
      placementId,
      aspectRatio: spec.aspectRatio,
      dimensionsLabel: spec.dimensionsLabel,
      mediaType: spec.mediaType,
      primaryMediaUrl: media.primaryImageUrl,
      galleryUrls: media.galleryUrls,
      videoUrl: media.videoUrl,
      headline,
      description,
      hashtags,
      commercialCta:
        placementId === 'instagram_stories'
          ? 'Toque no Sticker de Link para Abrir no Portal'
          : 'Link na Bio ou Chame no Direct / WhatsApp',
      trackableLink: trackableUrl,
      cleanLink: cleanUrl,
      whatsappDirectLink: waLink,
      priceBrl: truck.preco,
      scheduledAt: options.scheduledAt,
      officialApiPayloadPreview: {
        step1_createContainer: 'POST https://graph.facebook.com/v22.0/{ig_user_id}/media',
        step2_publishContainer: 'POST https://graph.facebook.com/v22.0/{ig_user_id}/media_publish',
        media_type: mediaTypeParam,
        ...(mediaTypeParam === 'REELS' && media.videoUrl
          ? { video_url: media.videoUrl }
          : { image_url: media.primaryImageUrl }),
        caption: description,
      },
    };
  },
};

/**
 * Adaptador 3: Meta Ads (Facebook & Instagram Patrocinado)
 * Regras exclusivas da Meta Marketing API (AdCreative + Link Data + Call To Action).
 */
export const MetaAdsAdapter: PlatformAdapter = {
  platformId: 'meta_ads',
  adapt(truck, placementId, options) {
    const spec = PLACEMENT_FORMAT_SPECS[placementId] || PLACEMENT_FORMAT_SPECS.facebook_feed;
    const media = extractVehiclePrimaryMedia(truck);
    const { cleanUrl, trackableUrl } = buildMultichannelTrackableUrl(
      truck,
      options.originUrl,
      'meta_ads',
      placementId,
      options.campaignName
    );
    const waLink = buildDirectWhatsAppCommercialUrl(truck, options.sitePhone, cleanUrl);
    const hashtags = buildVehicleHashtags(truck, placementId);
    const priceFormatted = formatCurrencyBrl(truck.preco);
    const kmFormatted =
      truck.quilometragem > 0 ? `${truck.quilometragem.toLocaleString('pt-BR')} km` : 'Novo / 0 km';

    const headline = `${truck.marca} ${truck.modelo} ${truck.ano_fabricacao}/${truck.ano_modelo} · ${priceFormatted}`.slice(
      0,
      40
    );

    const description = [
      `🚛 ${truck.titulo} em ${truck.cidade}/${truck.estado}`,
      `💰 Valor: ${priceFormatted}${truck.abaixo_fipe ? ' (Oportunidade abaixo da FIPE)' : ''}`,
      `📅 Ano ${truck.ano_fabricacao}/${truck.ano_modelo} · 🛣️ ${kmFormatted}${
        truck.tracao ? ` · ⚙️ ${truck.tracao}` : ''
      }`,
      '',
      'Negociação direta com o anunciante no portal Caminhões em Oferta. Confira fotos reais, ficha técnica e chame no WhatsApp.',
      options.customNote ? `\n${options.customNote.trim()}` : null,
    ]
      .filter((line): line is string => line !== null)
      .join('\n');

    return {
      truckId: truck.id,
      truckTitle: truck.titulo,
      platformId: 'meta_ads',
      placementId,
      aspectRatio: spec.aspectRatio,
      dimensionsLabel: spec.dimensionsLabel,
      mediaType: spec.mediaType,
      primaryMediaUrl: media.primaryImageUrl,
      galleryUrls: media.galleryUrls,
      videoUrl: media.videoUrl,
      headline,
      description,
      hashtags,
      commercialCta: 'Enviar mensagem pelo WhatsApp',
      trackableLink: trackableUrl,
      cleanLink: cleanUrl,
      whatsappDirectLink: waLink,
      priceBrl: truck.preco,
      scheduledAt: options.scheduledAt,
      officialApiPayloadPreview: {
        endpoint: 'POST https://graph.facebook.com/v22.0/act_{ad_account_id}/adcreatives',
        name: `Creative - ${truck.titulo.slice(0, 45)}`,
        object_story_spec: {
          link_data: {
            link: trackableUrl,
            message: description,
            name: headline,
            picture: media.primaryImageUrl,
            call_to_action: {
              type: 'WHATSAPP_MESSAGE',
              value: { link: trackableUrl },
            },
          },
        },
      },
    };
  },
};

/**
 * Adaptador 4: YouTube & YouTube Shorts
 * Regras exclusivas da YouTube Data API v3 (snippet.title <= 100 chars, categoryId 2 = Autos & Vehicles).
 */
export const YouTubeAdapter: PlatformAdapter = {
  platformId: 'youtube',
  adapt(truck, placementId, options) {
    const spec = PLACEMENT_FORMAT_SPECS[placementId] || PLACEMENT_FORMAT_SPECS.youtube_video;
    const media = extractVehiclePrimaryMedia(truck);
    const { cleanUrl, trackableUrl } = buildMultichannelTrackableUrl(
      truck,
      options.originUrl,
      'youtube',
      placementId,
      options.campaignName
    );
    const waLink = buildDirectWhatsAppCommercialUrl(truck, options.sitePhone, cleanUrl);
    const hashtags = buildVehicleHashtags(truck, placementId);
    const priceFormatted = formatCurrencyBrl(truck.preco);
    const isShorts = placementId === 'youtube_shorts';

    const shortsBase = `${truck.titulo} (${truck.ano_fabricacao}/${truck.ano_modelo}) ${priceFormatted} em ${truck.estado}`
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 91);
    const headline = isShorts
      ? `${shortsBase} #Shorts`
      : `${truck.titulo} ${truck.ano_fabricacao}/${truck.ano_modelo} à Venda em ${truck.cidade}/${truck.estado} — ${priceFormatted}`.slice(
          0,
          100
        );

    const description = [
      `${truck.titulo} (${truck.ano_fabricacao}/${truck.ano_modelo}) disponível para negociação direta em ${truck.cidade}/${truck.estado}.`,
      '',
      `👉 Ver anúncio completo e fotos: ${trackableUrl}`,
      `📲 Falar no WhatsApp do anunciante: ${waLink}`,
      '',
      '📋 FICHA TÉCNICA DO VEÍCULO:',
      `• Marca / Modelo: ${truck.marca} ${truck.modelo}`,
      `• Ano: ${truck.ano_fabricacao}/${truck.ano_modelo}`,
      `• Preço anunciado: ${priceFormatted}`,
      `• Quilometragem: ${truck.quilometragem.toLocaleString('pt-BR')} km`,
      truck.tracao ? `• Tração: ${truck.tracao}` : null,
      truck.cambio ? `• Câmbio: ${truck.cambio}` : null,
      truck.carroceria ? `• Carroceria: ${truck.carroceria}` : null,
      `• Localização: ${truck.cidade}/${truck.estado}`,
      '',
      truck.descricao ? `📝 Descrição do anunciante:\n${truck.descricao.trim()}` : null,
      '',
      hashtags.join(' '),
    ]
      .filter((line): line is string => line !== null)
      .join('\n')
      .slice(0, spec.maxCaptionLength);

    return {
      truckId: truck.id,
      truckTitle: truck.titulo,
      platformId: 'youtube',
      placementId,
      aspectRatio: spec.aspectRatio,
      dimensionsLabel: spec.dimensionsLabel,
      mediaType: 'video',
      primaryMediaUrl: media.primaryImageUrl,
      galleryUrls: media.galleryUrls,
      videoUrl: media.videoUrl,
      headline,
      description,
      hashtags,
      commercialCta: 'Acessar Link na Descrição do Vídeo',
      trackableLink: trackableUrl,
      cleanLink: cleanUrl,
      whatsappDirectLink: waLink,
      priceBrl: truck.preco,
      scheduledAt: options.scheduledAt,
      officialApiPayloadPreview: {
        endpoint: 'POST https://www.googleapis.com/upload/youtube/v3/videos?part=snippet,status',
        snippet: {
          title: headline,
          description,
          tags: hashtags.map((h) => h.replace(/^#/, '')),
          categoryId: '2', // Autos & Vehicles
          defaultLanguage: 'pt-BR',
        },
        status: {
          privacyStatus: options.scheduledAt ? 'private' : 'public',
          ...(options.scheduledAt ? { publishAt: new Date(options.scheduledAt).toISOString() } : {}),
          selfDeclaredMadeForKids: false,
        },
      },
    };
  },
};

/**
 * Adaptador 5: Google Ads (Pesquisa, Display, Demand Gen e Performance Max)
 * Regras exclusivas do Google Ads API (Headlines <= 30 chars, Descriptions <= 90 chars).
 */
export const GoogleAdsAdapter: PlatformAdapter = {
  platformId: 'google_ads',
  adapt(truck, placementId, options) {
    const spec = PLACEMENT_FORMAT_SPECS[placementId] || PLACEMENT_FORMAT_SPECS.google_search;
    const media = extractVehiclePrimaryMedia(truck);
    const { cleanUrl, trackableUrl } = buildMultichannelTrackableUrl(
      truck,
      options.originUrl,
      'google_ads',
      placementId,
      options.campaignName
    );
    const waLink = buildDirectWhatsAppCommercialUrl(truck, options.sitePhone, cleanUrl);
    const priceFormatted = formatCurrencyBrl(truck.preco);

    const rsaHeadlines = [
      `${truck.marca} ${truck.modelo}`.slice(0, 30),
      `Ano ${truck.ano_fabricacao}/${truck.ano_modelo} em ${truck.estado}`.slice(0, 30),
      `${priceFormatted} à Venda`.slice(0, 30),
      `Caminhão em ${truck.cidade}`.slice(0, 30),
      `Negociação Direta WhatsApp`.slice(0, 30),
    ];

    const rsaDescriptions = [
      `${truck.titulo} ${truck.ano_fabricacao}/${truck.ano_modelo} em ${truck.cidade}/${truck.estado}. Veja fotos reais.`.slice(
        0,
        90
      ),
      `Preço: ${priceFormatted}. Confira ficha técnica completa e fale direto com o vendedor.`.slice(
        0,
        90
      ),
    ];

    return {
      truckId: truck.id,
      truckTitle: truck.titulo,
      platformId: 'google_ads',
      placementId,
      aspectRatio: spec.aspectRatio,
      dimensionsLabel: spec.dimensionsLabel,
      mediaType: spec.mediaType,
      primaryMediaUrl: media.primaryImageUrl,
      galleryUrls: media.galleryUrls,
      videoUrl: media.videoUrl,
      headline: rsaHeadlines.slice(0, 3).join(' | '),
      description: rsaDescriptions.join(' '),
      hashtags: [],
      commercialCta: 'Ver Anúncio e Falar com Vendedor',
      trackableLink: trackableUrl,
      cleanLink: cleanUrl,
      whatsappDirectLink: waLink,
      priceBrl: truck.preco,
      scheduledAt: options.scheduledAt,
      officialApiPayloadPreview: {
        endpoint: 'POST https://googleads.googleapis.com/v17/customers/{customer_id}/googleAds:mutate',
        campaignType:
          placementId === 'google_pmax'
            ? 'PERFORMANCE_MAX'
            : placementId === 'google_demand_gen'
              ? 'DEMAND_GEN'
              : placementId === 'google_display'
                ? 'DISPLAY'
                : 'SEARCH',
        finalUrls: [trackableUrl],
        headlines: rsaHeadlines.map((text) => ({ text })),
        descriptions: rsaDescriptions.map((text) => ({ text })),
      },
    };
  },
};

/**
 * Adaptador 6: Mercado Livre Veículos (Categoria MLB1743 — Caminhões)
 * Regras exclusivas da API Mercado Livre Items para Classificados de Veículos.
 */
export const MercadoLivreVehiclesAdapter: PlatformAdapter = {
  platformId: 'mercado_livre',
  adapt(truck, placementId, options) {
    const spec = PLACEMENT_FORMAT_SPECS.mercado_livre_veiculos;
    const media = extractVehiclePrimaryMedia(truck);
    const { cleanUrl, trackableUrl } = buildMultichannelTrackableUrl(
      truck,
      options.originUrl,
      'mercado_livre',
      placementId,
      options.campaignName
    );
    const waLink = buildDirectWhatsAppCommercialUrl(truck, options.sitePhone, cleanUrl);

    // Mercado Livre exige título limpo de até 60 caracteres sem símbolos promocionais
    const mlTitle = `${truck.marca} ${truck.modelo} ${truck.ano_fabricacao}/${truck.ano_modelo} ${
      truck.tracao || ''
    }`
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 60);

    // Mercado Livre proíbe links externos ou números de telefone dentro da descrição plain_text
    const mlPlainDescription = [
      `${truck.titulo} (${truck.ano_fabricacao}/${truck.ano_modelo})`,
      '',
      `Localização: ${truck.cidade} - ${truck.estado}`,
      `Quilometragem: ${truck.quilometragem.toLocaleString('pt-BR')} km`,
      truck.tracao ? `Tração: ${truck.tracao}` : null,
      truck.cambio ? `Câmbio: ${truck.cambio}` : null,
      truck.carroceria ? `Carroceria / Implemento: ${truck.carroceria}` : null,
      truck.combustivel ? `Combustível: ${truck.combustivel}` : null,
      truck.cor ? `Cor: ${truck.cor}` : null,
      '',
      truck.descricao ? truck.descricao.replace(/https?:\/\/\S+/gi, '').trim() : null,
      '',
      'Veículo disponível para vistoria presencial mediante agendamento.',
    ]
      .filter((line): line is string => line !== null)
      .join('\n');

    const attributes = [
      { id: 'BRAND', value_name: truck.marca },
      { id: 'MODEL', value_name: truck.modelo },
      { id: 'VEHICLE_YEAR', value_name: String(truck.ano_modelo || truck.ano_fabricacao) },
      { id: 'KILOMETERS', value_name: `${Math.max(0, Math.round(truck.quilometragem || 0))} km` },
      { id: 'FUEL_TYPE', value_name: truck.combustivel || 'Diesel' },
      ...(truck.tracao ? [{ id: 'TRACTION_CONTROL', value_name: truck.tracao }] : []),
    ];

    return {
      truckId: truck.id,
      truckTitle: truck.titulo,
      platformId: 'mercado_livre',
      placementId: 'mercado_livre_veiculos',
      aspectRatio: spec.aspectRatio,
      dimensionsLabel: spec.dimensionsLabel,
      mediaType: spec.mediaType,
      primaryMediaUrl: media.primaryImageUrl,
      galleryUrls: media.galleryUrls,
      videoUrl: media.videoUrl,
      headline: mlTitle,
      description: mlPlainDescription,
      hashtags: [],
      commercialCta: 'Publicar Classificado MLB1743 no Mercado Livre',
      trackableLink: trackableUrl,
      cleanLink: cleanUrl,
      whatsappDirectLink: waLink,
      priceBrl: truck.preco,
      officialApiPayloadPreview: {
        endpoint: 'POST https://api.mercadolibre.com/items',
        title: mlTitle,
        category_id: 'MLB1743', // Caminhões
        price: Math.max(1, Math.round(truck.preco || 0)),
        currency_id: 'BRL',
        available_quantity: 1,
        buying_mode: 'classified',
        listing_type_id: 'silver', // Requer pacote comercial de veículos ativo
        condition: truck.quilometragem === 0 ? 'new' : 'used',
        pictures: media.galleryUrls.slice(0, 12).map((source) => ({ source })),
        attributes,
        location: {
          city: { name: truck.cidade },
          state: { name: truck.estado },
          country: { id: 'BR' },
        },
      },
    };
  },
};

/**
 * Adaptador 7: WhatsApp Comercial
 * Regras exclusivas de compartilhamento de anúncio e contato comercial WhatsApp.
 */
export const WhatsAppCommercialAdapter: PlatformAdapter = {
  platformId: 'whatsapp',
  adapt(truck, placementId, options) {
    const spec = PLACEMENT_FORMAT_SPECS[placementId] || PLACEMENT_FORMAT_SPECS.whatsapp_comercial;
    const media = extractVehiclePrimaryMedia(truck);
    const { cleanUrl, trackableUrl } = buildMultichannelTrackableUrl(
      truck,
      options.originUrl,
      'whatsapp',
      placementId,
      options.campaignName
    );
    const waLink = buildDirectWhatsAppCommercialUrl(truck, options.sitePhone, cleanUrl);
    const priceFormatted = formatCurrencyBrl(truck.preco);
    const kmFormatted =
      truck.quilometragem > 0 ? `${truck.quilometragem.toLocaleString('pt-BR')} km` : 'Novo / 0 km';

    const headline = `*${truck.titulo}* (${truck.ano_fabricacao}/${truck.ano_modelo})`;
    const description = [
      `🚛 *${truck.titulo.toUpperCase()}*`,
      `📍 *Local:* ${truck.cidade}/${truck.estado}`,
      `📅 *Ano:* ${truck.ano_fabricacao}/${truck.ano_modelo}`,
      `🛣️ *Km:* ${kmFormatted}`,
      truck.tracao ? `⚙️ *Tração:* ${truck.tracao}` : null,
      truck.carroceria ? `📦 *Implemento:* ${truck.carroceria}` : null,
      `💰 *Valor:* *${priceFormatted}*`,
      options.customNote ? `\n📌 _${options.customNote.trim()}_` : null,
      '',
      `🔗 *Fotos e ficha completa:* ${cleanUrl}`,
    ]
      .filter((line): line is string => line !== null)
      .join('\n');

    return {
      truckId: truck.id,
      truckTitle: truck.titulo,
      platformId: 'whatsapp',
      placementId: spec.id,
      aspectRatio: spec.aspectRatio,
      dimensionsLabel: spec.dimensionsLabel,
      mediaType: spec.mediaType,
      primaryMediaUrl: media.primaryImageUrl,
      galleryUrls: media.galleryUrls,
      videoUrl: media.videoUrl,
      headline,
      description,
      hashtags: [],
      commercialCta: 'Compartilhar no WhatsApp / Iniciar Conversa Comercial',
      trackableLink: trackableUrl,
      cleanLink: cleanUrl,
      whatsappDirectLink: waLink,
      priceBrl: truck.preco,
      officialApiPayloadPreview: {
        endpoint: 'POST https://graph.facebook.com/v22.0/{phone_number_id}/messages',
        messaging_product: 'whatsapp',
        type: 'text',
        text: {
          preview_url: true,
          body: description,
        },
      },
    };
  },
};

const ClassificadosVehiclesAdapter: PlatformAdapter = {
  platformId: 'classificados',
  adapt(truck, placementId, options) {
    const resolvedPlacement: MultichannelPlacementId =
      placementId === 'webmotors_veiculos' ? 'webmotors_veiculos' : 'olx_classificados';
    const spec = PLACEMENT_FORMAT_SPECS[resolvedPlacement];
    const media = extractVehiclePrimaryMedia(truck);
    const { cleanUrl, trackableUrl } = buildMultichannelTrackableUrl(
      truck,
      options.originUrl,
      'classificados',
      resolvedPlacement,
      options.campaignName
    );
    const waLink = buildDirectWhatsAppCommercialUrl(truck, options.sitePhone, cleanUrl);
    const priceFormatted = formatCurrencyBrl(truck.preco);
    const kmFormatted =
      truck.quilometragem > 0 ? `${truck.quilometragem.toLocaleString('pt-BR')} km` : 'Novo / 0 km';
    const portalName = resolvedPlacement === 'webmotors_veiculos' ? 'Webmotors' : 'OLX Autos';

    const headline = `${truck.titulo} ${truck.ano_fabricacao}/${truck.ano_modelo} — ${truck.cidade}/${truck.estado}`.slice(0, 60);
    const description = [
      `${truck.titulo} — ${priceFormatted}`,
      `Ano/Modelo: ${truck.ano_fabricacao}/${truck.ano_modelo} | Quilometragem: ${kmFormatted}`,
      truck.tracao ? `Tração: ${truck.tracao}` : null,
      truck.cambio ? `Câmbio: ${truck.cambio}` : null,
      truck.carroceria ? `Implemento/Carroceria: ${truck.carroceria}` : null,
      `Localização: ${truck.cidade}/${truck.estado}`,
      options.customNote ? `\nObservação: ${options.customNote.trim()}` : null,
      '',
      truck.descricao ? truck.descricao.slice(0, 1200) : null,
      '',
      `Mais fotos e contato direto: ${cleanUrl}`,
    ]
      .filter((line): line is string => line !== null)
      .join('\n');

    return {
      truckId: truck.id,
      truckTitle: truck.titulo,
      platformId: 'classificados',
      placementId: resolvedPlacement,
      aspectRatio: spec.aspectRatio,
      dimensionsLabel: spec.dimensionsLabel,
      mediaType: spec.mediaType,
      primaryMediaUrl: media.primaryImageUrl,
      galleryUrls: media.galleryUrls,
      videoUrl: media.videoUrl,
      headline,
      description,
      hashtags: [],
      commercialCta: `Publicar na Fila Manual (${portalName})`,
      trackableLink: trackableUrl,
      cleanLink: cleanUrl,
      whatsappDirectLink: waLink,
      priceBrl: truck.preco,
      officialApiPayloadPreview: {
        mode: 'manual_assistido_ou_olx_pro_json',
        portal: portalName,
        title: headline,
        price_brl: truck.preco,
        city: truck.cidade,
        state: truck.estado,
      },
    };
  },
};

const ShortVideoAdapter: PlatformAdapter = {
  platformId: 'video_curto',
  adapt(truck, placementId, options) {
    const resolvedPlacement: MultichannelPlacementId =
      placementId === 'kwai_video' ? 'kwai_video' : 'tiktok_video';
    const spec = PLACEMENT_FORMAT_SPECS[resolvedPlacement];
    const media = extractVehiclePrimaryMedia(truck);
    const { cleanUrl, trackableUrl } = buildMultichannelTrackableUrl(
      truck,
      options.originUrl,
      'video_curto',
      resolvedPlacement,
      options.campaignName
    );
    const waLink = buildDirectWhatsAppCommercialUrl(truck, options.sitePhone, cleanUrl);
    const priceFormatted = formatCurrencyBrl(truck.preco);
    const hashtags = buildVehicleHashtags(truck, resolvedPlacement).slice(0, 8);
    const headline = `${truck.titulo} por ${priceFormatted}! Chama no WhatsApp`;
    const description = [
      `🚛 ${truck.titulo} (${truck.ano_fabricacao}/${truck.ano_modelo}) — ${priceFormatted}!`,
      `📍 ${truck.cidade}/${truck.estado} · Pronto para o trecho.`,
      options.customNote ? options.customNote.trim() : null,
      `👉 Quer simulação ou mais fotos? Link na bio ou acesse: ${cleanUrl}`,
      hashtags.join(' '),
    ]
      .filter((line): line is string => line !== null)
      .join('\n');

    return {
      truckId: truck.id,
      truckTitle: truck.titulo,
      platformId: 'video_curto',
      placementId: resolvedPlacement,
      aspectRatio: spec.aspectRatio,
      dimensionsLabel: spec.dimensionsLabel,
      mediaType: spec.mediaType,
      primaryMediaUrl: media.primaryImageUrl,
      galleryUrls: media.galleryUrls,
      videoUrl: media.videoUrl,
      headline,
      description,
      hashtags,
      commercialCta: 'Abrir TikTok / Kwai Studio e Publicar',
      trackableLink: trackableUrl,
      cleanLink: cleanUrl,
      whatsappDirectLink: waLink,
      priceBrl: truck.preco,
      officialApiPayloadPreview: {
        endpoint:
          resolvedPlacement === 'tiktok_video'
            ? 'POST https://open.tiktokapis.com/v2/post/publish/video/init/'
            : 'manual_assistido_kwai',
        privacy_level: 'PUBLIC_TO_EVERYONE',
        caption: description,
      },
    };
  },
};

const SocialExtraBroadcastAdapter: PlatformAdapter = {
  platformId: 'social_extra',
  adapt(truck, placementId, options) {
    const resolvedPlacement: MultichannelPlacementId =
      placementId === 'email_comercial' ? 'email_comercial' : 'telegram_broadcast';
    const spec = PLACEMENT_FORMAT_SPECS[resolvedPlacement];
    const media = extractVehiclePrimaryMedia(truck);
    const { cleanUrl, trackableUrl } = buildMultichannelTrackableUrl(
      truck,
      options.originUrl,
      'social_extra',
      resolvedPlacement,
      options.campaignName
    );
    const waLink = buildDirectWhatsAppCommercialUrl(truck, options.sitePhone, cleanUrl);
    const priceFormatted = formatCurrencyBrl(truck.preco);
    const kmFormatted =
      truck.quilometragem > 0 ? `${truck.quilometragem.toLocaleString('pt-BR')} km` : 'Novo / 0 km';
    const headline = `${truck.titulo} (${truck.ano_fabricacao}/${truck.ano_modelo}) — ${priceFormatted}`;
    const description = [
      `🚛 ${truck.titulo}`,
      `💰 Valor: ${priceFormatted}`,
      `📅 Ano: ${truck.ano_fabricacao}/${truck.ano_modelo} | 🛣️ ${kmFormatted}`,
      `📍 Local: ${truck.cidade}/${truck.estado}`,
      options.customNote ? `📌 ${options.customNote.trim()}` : null,
      '',
      `🔗 Ver anúncio completo: ${trackableUrl}`,
    ]
      .filter((line): line is string => line !== null)
      .join('\n');

    return {
      truckId: truck.id,
      truckTitle: truck.titulo,
      platformId: 'social_extra',
      placementId: resolvedPlacement,
      aspectRatio: spec.aspectRatio,
      dimensionsLabel: spec.dimensionsLabel,
      mediaType: spec.mediaType,
      primaryMediaUrl: media.primaryImageUrl,
      galleryUrls: media.galleryUrls,
      videoUrl: media.videoUrl,
      headline,
      description,
      hashtags: [],
      commercialCta:
        resolvedPlacement === 'email_comercial'
          ? 'Enviar via Resend / Cliente de E-mail'
          : 'Publicar no Telegram / Canais Extras',
      trackableLink: trackableUrl,
      cleanLink: cleanUrl,
      whatsappDirectLink: waLink,
      priceBrl: truck.preco,
      officialApiPayloadPreview: {
        endpoint:
          resolvedPlacement === 'email_comercial'
            ? 'POST https://api.resend.com/emails'
            : 'POST https://api.telegram.org/bot{TOKEN}/sendPhoto',
        caption: description,
      },
    };
  },
};

const ADAPTER_REGISTRY: Record<MultichannelPlatformId, PlatformAdapter> = {
  meta_ads: MetaAdsAdapter,
  facebook_organic: FacebookOrganicAdapter,
  instagram_organic: InstagramOrganicAdapter,
  youtube: YouTubeAdapter,
  google_ads: GoogleAdsAdapter,
  mercado_livre: MercadoLivreVehiclesAdapter,
  whatsapp: WhatsAppCommercialAdapter,
  classificados: ClassificadosVehiclesAdapter,
  video_curto: ShortVideoAdapter,
  social_extra: SocialExtraBroadcastAdapter,
};

export function getPlatformAdapter(platformId: MultichannelPlatformId): PlatformAdapter {
  const adapter = ADAPTER_REGISTRY[platformId];
  if (!adapter) {
    throw new Error(`Adaptador não registrado para a plataforma: ${platformId}`);
  }
  return adapter;
}

export function adaptVehicleForPlacement(
  truck: TruckItem,
  placementId: MultichannelPlacementId,
  options: {
    originUrl: string;
    sitePhone: string;
    campaignName?: string;
    scheduledAt?: string;
    customNote?: string;
    platformOverride?: MultichannelPlatformId;
  }
): AdaptedDistributionPayload {
  const spec = PLACEMENT_FORMAT_SPECS[placementId];
  if (!spec) {
    throw new Error(`Posicionamento inválido: ${placementId}`);
  }
  const platformId = options.platformOverride || spec.platformId;
  const adapter = getPlatformAdapter(platformId);
  return adapter.adapt(truck, placementId, options);
}

// ============================================================================
// 5. CONTROLE DE DUPLICIDADE, FILA DE TAREFAS E RETENTATIVAS SEGURAS
// ============================================================================

export function computeDistributionIdempotencyKey(params: {
  truckId: string;
  platformId: MultichannelPlatformId;
  placementId: MultichannelPlacementId;
  scheduledAt?: string;
}): string {
  const scheduleBucket = params.scheduledAt ? params.scheduledAt.slice(0, 16) : 'immediate';
  return `dist::${params.truckId.trim()}::${params.platformId}::${params.placementId}::${scheduleBucket}`;
}

export function isDuplicateDistributionTask(
  existingTasks: readonly DistributionTaskItem[],
  candidateKey: string
): DistributionTaskItem | null {
  for (const task of existingTasks) {
    if (
      task.idempotencyKey === candidateKey &&
      task.status !== 'reprovado' &&
      task.status !== 'erro_integracao'
    ) {
      return task;
    }
  }
  return null;
}

export function canRetryDistributionTask(task: DistributionTaskItem): {
  allowed: boolean;
  reason?: string;
} {
  if (task.status !== 'erro_integracao' && task.status !== 'pausado') {
    return {
      allowed: false,
      reason: 'Apenas distribuições com erro de integração ou pausadas podem ser retentadas.',
    };
  }
  if (task.attempts >= task.maxAttempts) {
    return {
      allowed: false,
      reason: `Limite máximo de retentativas (${task.maxAttempts}) atingido para evitar duplicidade.`,
    };
  }
  return { allowed: true };
}

// ============================================================================
// 6. VALIDAÇÃO ESTRITA DE CAMPANHAS PAGAS (CONFIRMAÇÃO EXPLÍCITA OBRIGATÓRIA)
// ============================================================================

export const HEAVY_VEHICLE_AD_INTERESTS: readonly string[] = [
  'Caminhões pesados e transporte rodoviário de cargas',
  'Scania, Volvo Trucks, Mercedes-Benz Caminhões, DAF e Iveco',
  'Implementos rodoviários, carretas graneleiras, sider e basculantes',
  'Agronegócio, transporte de grãos e logística portuária',
  'Frotistas, transportadoras e operadores logísticos (B2B)',
  'Motoristas autônomos (TAC) e compra/renovação de frota',
] as const;

export interface PaidCampaignValidationInput {
  truckId?: string;
  truckTitle?: string;
  truckPrice?: number;
  platformId?: string;
  campaignName?: string;
  objective?: string;
  targetAudienceSummary?: string;
  estadoUf?: string;
  cidade?: string;
  radiusKm?: number;
  interests?: string[];
  ageMin?: number;
  ageMax?: number;
  extraCriteria?: string;
  dailyBudgetBrl?: number;
  totalBudgetBrl?: number;
  startDate?: string;
  endDate?: string;
  placements?: MultichannelPlacementId[];
  creativeFormat?: '1:1' | '9:16' | '16:9';
  creativeMediaUrl?: string;
  headline?: string;
  primaryText?: string;
  ctaLabel?: string;
  destinationType?: 'site' | 'whatsapp';
  destinationUrl?: string;
  adminConfirmed?: boolean;
}

export function calculateCampaignDurationAndEstimate(
  startDate: string,
  endDate: string,
  dailyBudgetBrl: number,
  totalBudgetBrl?: number
): {
  durationDays: number;
  estimatedTotalBrl: number;
  effectiveDailyBrl: number;
} {
  const startMs = Date.parse(startDate);
  const endMs = Date.parse(endDate);
  const rawDays =
    !Number.isNaN(startMs) && !Number.isNaN(endMs) && endMs >= startMs
      ? Math.max(1, Math.round((endMs - startMs) / (1000 * 60 * 60 * 24)) + 1)
      : 7;

  const safeDaily = Math.max(10, Number(dailyBudgetBrl) || 0);
  const computedFromDaily = safeDaily * rawDays;
  const estimatedTotalBrl =
    typeof totalBudgetBrl === 'number' && totalBudgetBrl > 0
      ? Math.min(computedFromDaily, totalBudgetBrl)
      : computedFromDaily;

  return {
    durationDays: rawDays,
    estimatedTotalBrl: Math.round(estimatedTotalBrl * 100) / 100,
    effectiveDailyBrl: Math.round((estimatedTotalBrl / rawDays) * 100) / 100,
  };
}

export function validatePaidCampaignSubmission(
  input: PaidCampaignValidationInput
): { ok: true; value: Omit<PaidCampaignConfig, 'id' | 'createdAt' | 'updatedAt' | 'status' | 'executionMode'> } | { ok: false; error: string } {
  if (!input.adminConfirmed) {
    return {
      ok: false,
      error:
        'BLOQUEIO DE SEGURANÇA: Nenhuma campanha paga pode ser iniciada sem a confirmação explícita do administrador.',
    };
  }

  const truckId = typeof input.truckId === 'string' ? input.truckId.trim() : '';
  if (!truckId) {
    return { ok: false, error: 'Selecione um caminhão cadastrado antes de criar a campanha paga.' };
  }

  const platformId = input.platformId === 'google_ads' ? 'google_ads' : input.platformId === 'meta_ads' ? 'meta_ads' : null;
  if (!platformId) {
    return { ok: false, error: 'Plataforma de campanha paga inválida. Escolha Meta Ads ou Google Ads.' };
  }

  const campaignName = typeof input.campaignName === 'string' ? input.campaignName.trim() : '';
  if (campaignName.length < 4) {
    return { ok: false, error: 'Informe um nome de campanha com pelo menos 4 caracteres.' };
  }

  const estadoUf = typeof input.estadoUf === 'string' ? input.estadoUf.trim().toUpperCase() : 'BR';
  const cidade = typeof input.cidade === 'string' ? input.cidade.trim() : 'Todo o Estado';
  const radiusKm = Number(input.radiusKm) || 50;
  if (radiusKm < 5 || radiusKm > 800) {
    return { ok: false, error: 'O raio geográfico deve estar entre 5 km e 800 km.' };
  }

  const ageMin = Number(input.ageMin) || 25;
  const ageMax = Number(input.ageMax) || 64;
  if (ageMin < 18 || ageMax > 65 || ageMin > ageMax) {
    return { ok: false, error: 'Faixa etária inválida. Use idades entre 18 e 65 anos.' };
  }

  const dailyBudgetBrl = Number(input.dailyBudgetBrl) || 0;
  if (dailyBudgetBrl < 15 || dailyBudgetBrl > 50_000) {
    return { ok: false, error: 'O orçamento diário deve ser de no mínimo R$ 15,00 e no máximo R$ 50.000,00.' };
  }

  const startDate = typeof input.startDate === 'string' ? input.startDate.trim() : '';
  const endDate = typeof input.endDate === 'string' ? input.endDate.trim() : '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
    return { ok: false, error: 'Informe a data inicial e a data final no formato AAAA-MM-DD.' };
  }
  if (Date.parse(endDate) < Date.parse(startDate)) {
    return { ok: false, error: 'A data final da campanha não pode ser anterior à data inicial.' };
  }

  const placements = Array.isArray(input.placements) ? input.placements.filter((p) => Boolean(PLACEMENT_FORMAT_SPECS[p])) : [];
  if (placements.length === 0) {
    return { ok: false, error: 'Selecione pelo menos 1 posicionamento para a campanha patrocinada.' };
  }

  const headline = typeof input.headline === 'string' ? input.headline.trim() : '';
  const primaryText = typeof input.primaryText === 'string' ? input.primaryText.trim() : '';
  if (headline.length < 4 || primaryText.length < 10) {
    return { ok: false, error: 'Preencha o título e o texto criativo da campanha patrocinada.' };
  }

  const destinationType = input.destinationType === 'site' ? 'site' : 'whatsapp';
  const destinationUrl = typeof input.destinationUrl === 'string' ? input.destinationUrl.trim() : '';
  if (!destinationUrl.startsWith('http://') && !destinationUrl.startsWith('https://')) {
    return { ok: false, error: 'URL de destino inválida para a campanha patrocinada.' };
  }

  const { durationDays, estimatedTotalBrl } = calculateCampaignDurationAndEstimate(
    startDate,
    endDate,
    dailyBudgetBrl,
    Number(input.totalBudgetBrl) || undefined
  );

  const totalBudgetBrl = Number(input.totalBudgetBrl) > 0 ? Number(input.totalBudgetBrl) : estimatedTotalBrl;
  const interests = Array.isArray(input.interests) && input.interests.length > 0
    ? input.interests.map((s) => String(s).trim()).filter(Boolean)
    : [HEAVY_VEHICLE_AD_INTERESTS[0]];

  const validObjectives: PaidCampaignObjective[] = [
    'mensagens_whatsapp',
    'trafego_anuncio',
    'captacao_leads',
    'conversoes_catalogo',
    'alcance_regional',
  ];
  const objective: PaidCampaignObjective = validObjectives.includes(input.objective as PaidCampaignObjective)
    ? (input.objective as PaidCampaignObjective)
    : 'mensagens_whatsapp';

  const idempotencyKey = `paid::${truckId}::${platformId}::${campaignName.toLowerCase()}::${startDate}::${endDate}`;

  return {
    ok: true,
    value: {
      idempotencyKey,
      truckId,
      truckTitle: (input.truckTitle || 'Caminhão Anunciado').trim(),
      truckPrice: Number(input.truckPrice) || 0,
      platformId,
      campaignName,
      objective,
      targetAudienceSummary:
        (input.targetAudienceSummary || 'Compradores de caminhões, frotistas e transportadoras').trim(),
      estadoUf,
      cidade,
      radiusKm,
      interests,
      ageMin,
      ageMax,
      extraCriteria: (input.extraCriteria || '').trim(),
      dailyBudgetBrl,
      totalBudgetBrl,
      startDate,
      endDate,
      durationDays,
      estimatedTotalBrl,
      placements,
      creativeFormat: input.creativeFormat || '1:1',
      creativeMediaUrl: (input.creativeMediaUrl || '').trim(),
      headline,
      primaryText,
      ctaLabel: (input.ctaLabel || (destinationType === 'whatsapp' ? 'Falar no WhatsApp' : 'Ver Anúncio no Site')).trim(),
      destinationType,
      destinationUrl,
      adminConfirmed: true,
    },
  };
}
