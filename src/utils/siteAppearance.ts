import {
  DEFAULT_HERO_TYPOGRAPHY,
  sanitizeHeroTypographyConfig,
  type HeroTypographyConfig,
} from './heroTypography';

export type HeroImagePosition = 'center' | 'right' | 'left' | 'top' | 'bottom';

export type IconColorMode = 'brand' | 'gold' | 'emerald' | 'mono';

export type IconPackSource = 'builtin-3d' | 'builtin-lucide' | 'iconify';

export type SiteIconKey =
  | 'home'
  | 'anunciar'
  | 'favoritos'
  | 'usuario'
  | 'admin'
  | 'megafone'
  | 'caminhoes'
  | 'carretas'
  | 'implementos'
  | 'pecas'
  | 'servicos'
  | 'acessorios'
  | 'maquinas'
  | 'agricola'
  | 'onibus'
  | 'utilitarios'
  | 'moderacao'
  | 'revendas'
  | 'usuarios'
  | 'planos'
  | 'metricas'
  | 'ia'
  | 'aparencia'
  | 'dev'
  | 'seguranca'
  | 'chat'
  | 'pdfs'
  | 'avaliacao'
  | 'proposta'
  | 'publicidade'
  | 'mapa'
  | 'video'
  | 'notificacoes'
  | 'busca'
  | 'entrar'
  | 'cadastro'
  | 'painel'
  | 'ultimo'
  | 'tema-dia'
  | 'tema-noite'
  | 'cache'
  | 'contato'
  | 'sair'
  | 'seo'
  | 'guia-video'
  | 'artes'
  | 'detail-pdf'
  | 'detail-financing'
  | 'detail-insurance'
  | 'detail-inspection'
  | 'detail-heart-idle'
  | 'detail-bell'
  | 'detail-bell-active'
  | 'detail-og-card'
  | 'detail-share'
  | 'detail-dossier'
  | 'detail-edit'
  | 'detail-bookmark';

export type Studio3DVectorKey =
  | 'pdfs'
  | 'avaliacao'
  | 'proposta'
  | 'publicidade'
  | 'mapa'
  | 'video'
  | 'notificacoes';

export interface InstalledIconPack {
  id: string;
  name: string;
  description: string;
  source: IconPackSource;
  /** Iconify collection prefix (e.g. "tabler", "ph", "solar", "fluent-emoji-flat") */
  prefix?: string;
  /** Optional custom per-slot icon names inside the Iconify prefix */
  iconMap?: Partial<Record<SiteIconKey, string>>;
  /** True when multi-color icons (like fluent-emoji-flat) should keep original palette */
  multicolor?: boolean;
  builtin?: boolean;
  installedAt?: string;
}

export interface LaunchMenuSettings {
  showFreightNav: boolean;
  showMapNav: boolean;
  showPlansNav: boolean;
  showPartnersNav: boolean;
  showCommercialShowcase: boolean;
}

export const DEFAULT_LAUNCH_MENU_SETTINGS: LaunchMenuSettings = {
  showFreightNav: true,
  showMapNav: true,
  showPlansNav: true,
  showPartnersNav: true,
  showCommercialShowcase: false,
};

export interface SiteSettings {
  phone: string;
  email: string;
  tagline: string;
  brandNameTop?: string;
  brandNameHighlight?: string;
  brandLogoUrl?: string;
  brandSubtitle: string;
  heroSubtitle: string;
  heroTitleTop: string;
  heroTitleHighlight: string;
  heroTitleBottom: string;
  heroImageUrl: string;
  heroImagePosition: HeroImagePosition;
  heroOverlayOpacity: number;
  activeIconPackId: string;
  installedIconPacks: InstalledIconPack[];
  launchModules?: LaunchMenuSettings;
  iconColorMode: IconColorMode;
  customIconOverrides: Partial<Record<SiteIconKey, string>>;
  heroTypography: HeroTypographyConfig;
}

export interface HeroCoverPreset {
  id: string;
  label: string;
  subtitle: string;
  url: string;
  recommendedPosition: HeroImagePosition;
}

export const HERO_COVER_PRESETS: HeroCoverPreset[] = [
  {
    id: 'rodovia-actros',
    label: 'Rodovia Clássica (Padrão)',
    subtitle: 'Pesado na estrada ao pôr do sol',
    url: '/src/assets/images/hero_actros_highway_1794670548233.jpg',
    recommendedPosition: 'right',
  },
  {
    id: 'destaque-premium',
    label: 'Caminhão Destaque Premium',
    subtitle: 'Ângulo imponente de frota premium',
    url: '/src/assets/images/caminhao_destaque_premium_1795757549838.jpg',
    recommendedPosition: 'center',
  },
  {
    id: 'showroom-tech',
    label: 'Showroom Tecnológico',
    subtitle: 'Visual corporativo moderno de concessionária',
    url: '/src/assets/images/showroom_tecnologico_premium_1795758806370.jpg',
    recommendedPosition: 'center',
  },
  {
    id: 'patrocinio-master',
    label: 'Pátio Master Showroom',
    subtitle: 'Frota alinhada para destaque de revendas',
    url: '/src/assets/images/patrocinio_master_showroom_1795631888336.jpg',
    recommendedPosition: 'center',
  },
  {
    id: 'lancamento-banner',
    label: 'Novidade & Lançamento',
    subtitle: 'Clima promocional para campanhas',
    url: '/src/assets/images/novidade_lancamento_banner_1795757878915.jpg',
    recommendedPosition: 'center',
  },
  {
    id: 'scania-azul',
    label: 'Scania Azul na Estrada',
    subtitle: 'Contraste forte com o tema azul escuro',
    url: '/src/assets/images/truck_scania_blue_1794670549072.jpg',
    recommendedPosition: 'right',
  },
  {
    id: 'arte-portal-3-caminhoes',
    label: 'Arte Portal 3 Caminhões (Referência)',
    subtitle: 'Banner Mercedes, Scania e Volvo ao pôr do sol',
    url: '/assets/aistudio/O_maior_portal_de_caminh_es_do_Brasil_d2846ab7.webp',
    recommendedPosition: 'center',
  },
];

export interface SiteIconDefinition {
  key: SiteIconKey;
  label: string;
  group: 'navegacao' | 'categorias' | 'painel';
  local3dSrc: string;
  /** Photorealistic studio 3D transparent WebP asset used by the unified '3d-realista' pack */
  realista3dSrc: string;
  /** When defined, legacy '3d-oficial' pack renders the studio 3D vector emblem */
  studio3dVectorKey?: Studio3DVectorKey;
  lucideName:
    | 'Home'
    | 'Megaphone'
    | 'Heart'
    | 'User'
    | 'ShieldCheck'
    | 'Truck'
    | 'Container'
    | 'Wrench'
    | 'Hammer'
    | 'Sparkles'
    | 'Tractor'
    | 'Bus'
    | 'Car'
    | 'Clock'
    | 'Store'
    | 'Users'
    | 'CreditCard'
    | 'BarChart3'
    | 'Palette'
    | 'Terminal'
    | 'Lock'
    | 'MessageCircle'
    | 'FileText'
    | 'ClipboardCheck'
    | 'BriefcaseBusiness'
    | 'BadgeDollarSign'
    | 'MapPin'
    | 'Clapperboard'
    | 'Bell'
    | 'BellRing'
    | 'Wheat'
    | 'Search'
    | 'LogIn'
    | 'UserPlus'
    | 'LayoutDashboard'
    | 'Sun'
    | 'Moon'
    | 'HardDrive'
    | 'Phone'
    | 'LogOut'
    | 'Globe'
    | 'Film'
    | 'Calculator'
    | 'Shield'
    | 'FileCheck2'
    | 'Image'
    | 'Share2'
    | 'Edit3'
    | 'BookmarkCheck';
  iconifyMaps: {
    tabler: string;
    ph: string;
    solar: string;
    'fluent-emoji-flat': string;
    'material-symbols': string;
    generic: string;
  };
}

export const SITE_ICON_DEFINITIONS: Record<SiteIconKey, SiteIconDefinition> = {
  home: {
    key: 'home',
    label: 'Início',
    group: 'navegacao',
    local3dSrc: '/assets/icons3d/home.webp',
    realista3dSrc: '/assets/icons3d-realista/home.webp',
    lucideName: 'Home',
    iconifyMaps: {
      tabler: 'home-2',
      ph: 'house-duotone',
      solar: 'home-2-bold-duotone',
      'fluent-emoji-flat': 'house',
      'material-symbols': 'home-rounded',
      generic: 'home',
    },
  },
  anunciar: {
    key: 'anunciar',
    label: 'Anunciar',
    group: 'navegacao',
    local3dSrc: '/assets/icons3d/anunciar.webp',
    realista3dSrc: '/assets/icons3d-realista/anunciar.webp',
    lucideName: 'Megaphone',
    iconifyMaps: {
      tabler: 'speakerphone',
      ph: 'megaphone-duotone',
      solar: 'megaphone-bold-duotone',
      'fluent-emoji-flat': 'loudspeaker',
      'material-symbols': 'campaign-rounded',
      generic: 'megaphone',
    },
  },
  favoritos: {
    key: 'favoritos',
    label: 'Favoritos',
    group: 'navegacao',
    local3dSrc: '/assets/icons3d/favoritos.webp',
    realista3dSrc: '/assets/icons3d-realista/favoritos.webp',
    lucideName: 'Heart',
    iconifyMaps: {
      tabler: 'heart-filled',
      ph: 'heart-duotone',
      solar: 'heart-bold-duotone',
      'fluent-emoji-flat': 'red-heart',
      'material-symbols': 'favorite-rounded',
      generic: 'heart',
    },
  },
  usuario: {
    key: 'usuario',
    label: 'Usuário / Conta',
    group: 'navegacao',
    local3dSrc: '/assets/icons3d/usuario.webp',
    realista3dSrc: '/assets/icons3d-realista/usuario.webp',
    lucideName: 'User',
    iconifyMaps: {
      tabler: 'user-circle',
      ph: 'user-circle-duotone',
      solar: 'user-circle-bold-duotone',
      'fluent-emoji-flat': 'bust-in-silhouette',
      'material-symbols': 'account-circle',
      generic: 'user',
    },
  },
  admin: {
    key: 'admin',
    label: 'Admin / Escudo',
    group: 'navegacao',
    local3dSrc: '/assets/icons3d/admin.webp',
    realista3dSrc: '/assets/icons3d-realista/admin.webp',
    lucideName: 'ShieldCheck',
    iconifyMaps: {
      tabler: 'shield-check',
      ph: 'shield-check-duotone',
      solar: 'shield-check-bold-duotone',
      'fluent-emoji-flat': 'shield',
      'material-symbols': 'verified-user-rounded',
      generic: 'shield',
    },
  },
  megafone: {
    key: 'megafone',
    label: 'Divulgação',
    group: 'painel',
    local3dSrc: '/assets/icons3d/megafone.webp',
    realista3dSrc: '/assets/icons3d-realista/megafone.webp',
    lucideName: 'Megaphone',
    iconifyMaps: {
      tabler: 'broadcast',
      ph: 'broadcast-duotone',
      solar: 'volume-loud-bold-duotone',
      'fluent-emoji-flat': 'megaphone',
      'material-symbols': 'podcasts-rounded',
      generic: 'bullhorn',
    },
  },
  caminhoes: {
    key: 'caminhoes',
    label: 'Caminhões',
    group: 'categorias',
    local3dSrc: '/assets/icons3d-realista/caminhoes.webp',
    realista3dSrc: '/assets/icons3d-realista/caminhoes.webp',
    lucideName: 'Truck',
    iconifyMaps: {
      tabler: 'truck',
      ph: 'truck-duotone',
      solar: 'delivery-bold-duotone',
      'fluent-emoji-flat': 'articulated-lorry',
      'material-symbols': 'local-shipping-rounded',
      generic: 'truck',
    },
  },
  carretas: {
    key: 'carretas',
    label: 'Carretas / Semirreboques',
    group: 'categorias',
    local3dSrc: '/assets/icons3d-realista/carretas.webp',
    realista3dSrc: '/assets/icons3d-realista/carretas.webp',
    lucideName: 'Container',
    iconifyMaps: {
      tabler: 'truck-delivery',
      ph: 'truck-trailer-duotone',
      solar: 'box-minimalistic-bold-duotone',
      'fluent-emoji-flat': 'articulated-lorry',
      'material-symbols': 'rv-hookup-rounded',
      generic: 'truck-trailer',
    },
  },
  implementos: {
    key: 'implementos',
    label: 'Implementos',
    group: 'categorias',
    local3dSrc: '/assets/icons3d-realista/implementos.webp',
    realista3dSrc: '/assets/icons3d-realista/implementos.webp',
    lucideName: 'Container',
    iconifyMaps: {
      tabler: 'truck-loading',
      ph: 'shipping-container-duotone',
      solar: 'box-bold-duotone',
      'fluent-emoji-flat': 'delivery-truck',
      'material-symbols': 'rv-hookup-rounded',
      generic: 'truck-trailer',
    },
  },
  pecas: {
    key: 'pecas',
    label: 'Peças',
    group: 'categorias',
    local3dSrc: '/assets/icons3d-realista/pecas.webp',
    realista3dSrc: '/assets/icons3d-realista/pecas.webp',
    lucideName: 'Wrench',
    iconifyMaps: {
      tabler: 'settings-cog',
      ph: 'gear-six-duotone',
      solar: 'settings-bold-duotone',
      'fluent-emoji-flat': 'gear',
      'material-symbols': 'settings-rounded',
      generic: 'cog',
    },
  },
  servicos: {
    key: 'servicos',
    label: 'Serviços',
    group: 'categorias',
    local3dSrc: '/assets/icons3d/servicos.webp',
    realista3dSrc: '/assets/icons3d-realista/servicos.webp',
    lucideName: 'Hammer',
    iconifyMaps: {
      tabler: 'tool',
      ph: 'wrench-duotone',
      solar: 'hammer-bold-duotone',
      'fluent-emoji-flat': 'wrench',
      'material-symbols': 'build-rounded',
      generic: 'wrench',
    },
  },
  acessorios: {
    key: 'acessorios',
    label: 'Acessórios',
    group: 'categorias',
    local3dSrc: '/assets/icons3d/acessorios.webp',
    realista3dSrc: '/assets/icons3d-realista/acessorios.webp',
    lucideName: 'Sparkles',
    iconifyMaps: {
      tabler: 'sparkles',
      ph: 'sparkle-duotone',
      solar: 'stars-bold-duotone',
      'fluent-emoji-flat': 'sparkles',
      'material-symbols': 'auto-awesome-rounded',
      generic: 'star',
    },
  },
  maquinas: {
    key: 'maquinas',
    label: 'Máquinas',
    group: 'categorias',
    local3dSrc: '/assets/icons3d-realista/maquinas.webp',
    realista3dSrc: '/assets/icons3d-realista/maquinas.webp',
    lucideName: 'Tractor',
    iconifyMaps: {
      tabler: 'tractor',
      ph: 'tractor-duotone',
      solar: 'wheel-bold-duotone',
      'fluent-emoji-flat': 'tractor',
      'material-symbols': 'agriculture-rounded',
      generic: 'tractor',
    },
  },
  agricola: {
    key: 'agricola',
    label: 'Agrícola / Tratores',
    group: 'categorias',
    local3dSrc: '/assets/icons3d-realista/agricola.webp',
    realista3dSrc: '/assets/icons3d-realista/agricola.webp',
    lucideName: 'Wheat',
    iconifyMaps: {
      tabler: 'plant-2',
      ph: 'tractor-duotone',
      solar: 'leaf-bold-duotone',
      'fluent-emoji-flat': 'tractor',
      'material-symbols': 'agriculture-rounded',
      generic: 'tractor',
    },
  },
  onibus: {
    key: 'onibus',
    label: 'Ônibus',
    group: 'categorias',
    local3dSrc: '/assets/icons3d-realista/onibus.webp',
    realista3dSrc: '/assets/icons3d-realista/onibus.webp',
    lucideName: 'Bus',
    iconifyMaps: {
      tabler: 'bus',
      ph: 'bus-duotone',
      solar: 'bus-bold-duotone',
      'fluent-emoji-flat': 'bus',
      'material-symbols': 'directions-bus-rounded',
      generic: 'bus',
    },
  },
  utilitarios: {
    key: 'utilitarios',
    label: 'Utilitários',
    group: 'categorias',
    local3dSrc: '/assets/icons3d-realista/utilitarios.webp',
    realista3dSrc: '/assets/icons3d-realista/utilitarios.webp',
    lucideName: 'Car',
    iconifyMaps: {
      tabler: 'car',
      ph: 'van-duotone',
      solar: 'wheel-angle-bold-duotone',
      'fluent-emoji-flat': 'pickup-truck',
      'material-symbols': 'airport-shuttle-rounded',
      generic: 'car',
    },
  },
  moderacao: {
    key: 'moderacao',
    label: 'Moderação / Fila',
    group: 'painel',
    local3dSrc: '/assets/icons3d/moderacao.webp',
    realista3dSrc: '/assets/icons3d-realista/moderacao.webp',
    lucideName: 'Clock',
    iconifyMaps: {
      tabler: 'clock-check',
      ph: 'clock-countdown-duotone',
      solar: 'clock-circle-bold-duotone',
      'fluent-emoji-flat': 'alarm-clock',
      'material-symbols': 'schedule-rounded',
      generic: 'clock',
    },
  },
  revendas: {
    key: 'revendas',
    label: 'Revendas / Lojas',
    group: 'painel',
    local3dSrc: '/assets/icons3d/revendas.webp',
    realista3dSrc: '/assets/icons3d-realista/revendas.webp',
    lucideName: 'Store',
    iconifyMaps: {
      tabler: 'building-store',
      ph: 'storefront-duotone',
      solar: 'shop-bold-duotone',
      'fluent-emoji-flat': 'convenience-store',
      'material-symbols': 'storefront-rounded',
      generic: 'store',
    },
  },
  usuarios: {
    key: 'usuarios',
    label: 'Usuários',
    group: 'painel',
    local3dSrc: '/assets/icons3d/usuarios.webp',
    realista3dSrc: '/assets/icons3d-realista/usuarios.webp',
    lucideName: 'Users',
    iconifyMaps: {
      tabler: 'users',
      ph: 'users-three-duotone',
      solar: 'users-group-two-rounded-bold-duotone',
      'fluent-emoji-flat': 'busts-in-silhouette',
      'material-symbols': 'group-rounded',
      generic: 'users',
    },
  },
  planos: {
    key: 'planos',
    label: 'Planos & Pagamento',
    group: 'painel',
    local3dSrc: '/assets/icons3d/planos.webp',
    realista3dSrc: '/assets/icons3d-realista/planos.webp',
    lucideName: 'CreditCard',
    iconifyMaps: {
      tabler: 'credit-card',
      ph: 'credit-card-duotone',
      solar: 'card-bold-duotone',
      'fluent-emoji-flat': 'credit-card',
      'material-symbols': 'credit-card-rounded',
      generic: 'credit-card',
    },
  },
  metricas: {
    key: 'metricas',
    label: 'Métricas',
    group: 'painel',
    local3dSrc: '/assets/icons3d/metricas.webp',
    realista3dSrc: '/assets/icons3d-realista/metricas.webp',
    lucideName: 'BarChart3',
    iconifyMaps: {
      tabler: 'chart-bar',
      ph: 'chart-bar-duotone',
      solar: 'chart-2-bold-duotone',
      'fluent-emoji-flat': 'bar-chart',
      'material-symbols': 'bar-chart-rounded',
      generic: 'chart-bar',
    },
  },
  ia: {
    key: 'ia',
    label: 'Recursos IA',
    group: 'painel',
    local3dSrc: '/assets/icons3d/ia.webp',
    realista3dSrc: '/assets/icons3d-realista/ia.webp',
    lucideName: 'Sparkles',
    iconifyMaps: {
      tabler: 'wand',
      ph: 'magic-wand-duotone',
      solar: 'magic-stick-3-bold-duotone',
      'fluent-emoji-flat': 'magic-wand',
      'material-symbols': 'auto-fix-high-rounded',
      generic: 'sparkles',
    },
  },
  aparencia: {
    key: 'aparencia',
    label: 'Aparência',
    group: 'painel',
    local3dSrc: '/assets/icons3d/aparencia.webp',
    realista3dSrc: '/assets/icons3d-realista/aparencia.webp',
    lucideName: 'Palette',
    iconifyMaps: {
      tabler: 'palette',
      ph: 'palette-duotone',
      solar: 'pallete-2-bold-duotone',
      'fluent-emoji-flat': 'artist-palette',
      'material-symbols': 'palette-rounded',
      generic: 'palette',
    },
  },
  dev: {
    key: 'dev',
    label: 'Dev & Sistema',
    group: 'painel',
    local3dSrc: '/assets/icons3d/dev.webp',
    realista3dSrc: '/assets/icons3d-realista/dev.webp',
    lucideName: 'Terminal',
    iconifyMaps: {
      tabler: 'terminal-2',
      ph: 'terminal-window-duotone',
      solar: 'code-square-bold-duotone',
      'fluent-emoji-flat': 'laptop',
      'material-symbols': 'terminal-rounded',
      generic: 'terminal',
    },
  },
  seguranca: {
    key: 'seguranca',
    label: 'Segurança',
    group: 'painel',
    local3dSrc: '/assets/icons3d/seguranca.webp',
    realista3dSrc: '/assets/icons3d-realista/seguranca.webp',
    lucideName: 'Lock',
    iconifyMaps: {
      tabler: 'lock-check',
      ph: 'lock-key-duotone',
      solar: 'lock-keyhole-bold-duotone',
      'fluent-emoji-flat': 'locked',
      'material-symbols': 'lock-rounded',
      generic: 'lock',
    },
  },
  chat: {
    key: 'chat',
    label: 'Mensagens / Chat',
    group: 'painel',
    local3dSrc: '/assets/icons3d/chat.webp',
    realista3dSrc: '/assets/icons3d-realista/chat.webp',
    lucideName: 'MessageCircle',
    iconifyMaps: {
      tabler: 'messages',
      ph: 'chats-circle-duotone',
      solar: 'chat-round-dots-bold-duotone',
      'fluent-emoji-flat': 'speech-balloon',
      'material-symbols': 'forum-rounded',
      generic: 'chat',
    },
  },
  pdfs: {
    key: 'pdfs',
    label: 'Central de PDFs',
    group: 'painel',
    local3dSrc: '/assets/icons3d/admin.webp',
    realista3dSrc: '/assets/icons3d-realista/pdfs.webp',
    studio3dVectorKey: 'pdfs',
    lucideName: 'FileText',
    iconifyMaps: {
      tabler: 'file-type-pdf',
      ph: 'file-pdf-duotone',
      solar: 'document-text-bold-duotone',
      'fluent-emoji-flat': 'page-facing-up',
      'material-symbols': 'picture-as-pdf-rounded',
      generic: 'file-text',
    },
  },
  avaliacao: {
    key: 'avaliacao',
    label: 'Carta de Avaliação / Laudo',
    group: 'painel',
    local3dSrc: '/assets/icons3d/admin.webp',
    realista3dSrc: '/assets/icons3d-realista/avaliacao.webp',
    studio3dVectorKey: 'avaliacao',
    lucideName: 'ClipboardCheck',
    iconifyMaps: {
      tabler: 'clipboard-check',
      ph: 'clipboard-text-duotone',
      solar: 'clipboard-check-bold-duotone',
      'fluent-emoji-flat': 'clipboard',
      'material-symbols': 'assignment-turned-in-rounded',
      generic: 'clipboard-check',
    },
  },
  proposta: {
    key: 'proposta',
    label: 'Proposta Comercial',
    group: 'painel',
    local3dSrc: '/assets/icons3d/planos.webp',
    realista3dSrc: '/assets/icons3d-realista/proposta.webp',
    studio3dVectorKey: 'proposta',
    lucideName: 'BriefcaseBusiness',
    iconifyMaps: {
      tabler: 'briefcase-2',
      ph: 'briefcase-duotone',
      solar: 'case-round-bold-duotone',
      'fluent-emoji-flat': 'briefcase',
      'material-symbols': 'business-center-rounded',
      generic: 'briefcase',
    },
  },
  publicidade: {
    key: 'publicidade',
    label: 'Publicidade & AdSense',
    group: 'painel',
    local3dSrc: '/assets/icons3d/megafone.webp',
    realista3dSrc: '/assets/icons3d-realista/publicidade.webp',
    studio3dVectorKey: 'publicidade',
    lucideName: 'BadgeDollarSign',
    iconifyMaps: {
      tabler: 'ad-2',
      ph: 'presentation-chart-duotone',
      solar: 'bill-check-bold-duotone',
      'fluent-emoji-flat': 'loudspeaker',
      'material-symbols': 'campaign-rounded',
      generic: 'megaphone',
    },
  },
  mapa: {
    key: 'mapa',
    label: 'Mapa Regional',
    group: 'navegacao',
    local3dSrc: '/assets/icons3d/home.webp',
    realista3dSrc: '/assets/icons3d-realista/mapa.webp',
    studio3dVectorKey: 'mapa',
    lucideName: 'MapPin',
    iconifyMaps: {
      tabler: 'map-pin-2',
      ph: 'map-pin-duotone',
      solar: 'map-point-bold-duotone',
      'fluent-emoji-flat': 'round-pushpin',
      'material-symbols': 'location-on-rounded',
      generic: 'map-pin',
    },
  },
  video: {
    key: 'video',
    label: 'Estúdio de Vídeo IA',
    group: 'painel',
    local3dSrc: '/assets/icons3d/ia.webp',
    realista3dSrc: '/assets/icons3d-realista/video.webp',
    studio3dVectorKey: 'video',
    lucideName: 'Clapperboard',
    iconifyMaps: {
      tabler: 'movie',
      ph: 'film-slate-duotone',
      solar: 'clapperboard-play-bold-duotone',
      'fluent-emoji-flat': 'clapper-board',
      'material-symbols': 'movie-rounded',
      generic: 'video',
    },
  },
  notificacoes: {
    key: 'notificacoes',
    label: 'Notificações / Alertas',
    group: 'navegacao',
    local3dSrc: '/assets/icons3d/moderacao.webp',
    realista3dSrc: '/assets/icons3d-realista/notificacoes.webp',
    studio3dVectorKey: 'notificacoes',
    lucideName: 'Bell',
    iconifyMaps: {
      tabler: 'bell-ringing',
      ph: 'bell-ringing-duotone',
      solar: 'bell-bing-bold-duotone',
      'fluent-emoji-flat': 'bell',
      'material-symbols': 'notifications-active-rounded',
      generic: 'bell',
    },
  },
  busca: {
    key: 'busca',
    label: 'Busca Rápida',
    group: 'navegacao',
    local3dSrc: '/assets/icons3d-realista/busca.webp',
    realista3dSrc: '/assets/icons3d-realista/busca.webp',
    lucideName: 'Search',
    iconifyMaps: {
      tabler: 'search',
      ph: 'magnifying-glass-duotone',
      solar: 'magnifer-bold-duotone',
      'fluent-emoji-flat': 'magnifying-glass-tilted-left',
      'material-symbols': 'search-rounded',
      generic: 'search',
    },
  },
  entrar: {
    key: 'entrar',
    label: 'Entrar na Conta',
    group: 'navegacao',
    local3dSrc: '/assets/icons3d-realista/entrar.webp',
    realista3dSrc: '/assets/icons3d-realista/entrar.webp',
    lucideName: 'LogIn',
    iconifyMaps: {
      tabler: 'login-2',
      ph: 'sign-in-duotone',
      solar: 'login-2-bold-duotone',
      'fluent-emoji-flat': 'key',
      'material-symbols': 'login-rounded',
      generic: 'login',
    },
  },
  cadastro: {
    key: 'cadastro',
    label: 'Criar Conta',
    group: 'navegacao',
    local3dSrc: '/assets/icons3d-realista/cadastro.webp',
    realista3dSrc: '/assets/icons3d-realista/cadastro.webp',
    lucideName: 'UserPlus',
    iconifyMaps: {
      tabler: 'user-plus',
      ph: 'user-plus-duotone',
      solar: 'user-plus-bold-duotone',
      'fluent-emoji-flat': 'bust-in-silhouette',
      'material-symbols': 'person-add-rounded',
      generic: 'user-plus',
    },
  },
  painel: {
    key: 'painel',
    label: 'Meu Painel',
    group: 'navegacao',
    local3dSrc: '/assets/icons3d-realista/painel.webp',
    realista3dSrc: '/assets/icons3d-realista/painel.webp',
    lucideName: 'LayoutDashboard',
    iconifyMaps: {
      tabler: 'layout-dashboard',
      ph: 'squares-four-duotone',
      solar: 'widget-5-bold-duotone',
      'fluent-emoji-flat': 'card-index-dividers',
      'material-symbols': 'dashboard-rounded',
      generic: 'dashboard',
    },
  },
  ultimo: {
    key: 'ultimo',
    label: 'Últimos Anúncios',
    group: 'navegacao',
    local3dSrc: '/assets/icons3d-realista/ultimo.webp',
    realista3dSrc: '/assets/icons3d-realista/ultimo.webp',
    lucideName: 'Clock',
    iconifyMaps: {
      tabler: 'clock-hour-4',
      ph: 'clock-duotone',
      solar: 'clock-circle-bold-duotone',
      'fluent-emoji-flat': 'three-oclock',
      'material-symbols': 'schedule-rounded',
      generic: 'clock',
    },
  },
  'tema-dia': {
    key: 'tema-dia',
    label: 'Modo Claro',
    group: 'navegacao',
    local3dSrc: '/assets/icons3d-realista/tema-dia.webp',
    realista3dSrc: '/assets/icons3d-realista/tema-dia.webp',
    lucideName: 'Sun',
    iconifyMaps: {
      tabler: 'sun',
      ph: 'sun-duotone',
      solar: 'sun-bold-duotone',
      'fluent-emoji-flat': 'sun',
      'material-symbols': 'light-mode-rounded',
      generic: 'sun',
    },
  },
  'tema-noite': {
    key: 'tema-noite',
    label: 'Modo Escuro',
    group: 'navegacao',
    local3dSrc: '/assets/icons3d-realista/tema-noite.webp',
    realista3dSrc: '/assets/icons3d-realista/tema-noite.webp',
    lucideName: 'Moon',
    iconifyMaps: {
      tabler: 'moon-stars',
      ph: 'moon-stars-duotone',
      solar: 'moon-stars-bold-duotone',
      'fluent-emoji-flat': 'crescent-moon',
      'material-symbols': 'dark-mode-rounded',
      generic: 'moon',
    },
  },
  cache: {
    key: 'cache',
    label: 'Limpar Cache',
    group: 'navegacao',
    local3dSrc: '/assets/icons3d-realista/cache.webp',
    realista3dSrc: '/assets/icons3d-realista/cache.webp',
    lucideName: 'HardDrive',
    iconifyMaps: {
      tabler: 'database-cog',
      ph: 'hard-drive-duotone',
      solar: 'server-square-bold-duotone',
      'fluent-emoji-flat': 'floppy-disk',
      'material-symbols': 'storage-rounded',
      generic: 'hard-drive',
    },
  },
  contato: {
    key: 'contato',
    label: 'Contato / Telefone',
    group: 'navegacao',
    local3dSrc: '/assets/icons3d-realista/contato.webp',
    realista3dSrc: '/assets/icons3d-realista/contato.webp',
    lucideName: 'Phone',
    iconifyMaps: {
      tabler: 'phone-call',
      ph: 'phone-call-duotone',
      solar: 'phone-calling-bold-duotone',
      'fluent-emoji-flat': 'telephone-receiver',
      'material-symbols': 'call-rounded',
      generic: 'phone',
    },
  },
  sair: {
    key: 'sair',
    label: 'Sair da Conta',
    group: 'navegacao',
    local3dSrc: '/assets/icons3d-realista/sair.webp',
    realista3dSrc: '/assets/icons3d-realista/sair.webp',
    lucideName: 'LogOut',
    iconifyMaps: {
      tabler: 'logout-2',
      ph: 'sign-out-duotone',
      solar: 'logout-2-bold-duotone',
      'fluent-emoji-flat': 'door',
      'material-symbols': 'logout-rounded',
      generic: 'logout',
    },
  },
  seo: {
    key: 'seo',
    label: 'Google SEO',
    group: 'painel',
    local3dSrc: '/assets/icons3d-realista/seo.webp',
    realista3dSrc: '/assets/icons3d-realista/seo.webp',
    lucideName: 'Globe',
    iconifyMaps: {
      tabler: 'world-search',
      ph: 'globe-hemisphere-west-duotone',
      solar: 'global-bold-duotone',
      'fluent-emoji-flat': 'globe-showing-americas',
      'material-symbols': 'public-rounded',
      generic: 'globe',
    },
  },
  'guia-video': {
    key: 'guia-video',
    label: 'Guia Renderizador Vídeo',
    group: 'painel',
    local3dSrc: '/assets/icons3d-realista/guia-video.webp',
    realista3dSrc: '/assets/icons3d-realista/guia-video.webp',
    lucideName: 'Film',
    iconifyMaps: {
      tabler: 'movie',
      ph: 'film-strip-duotone',
      solar: 'video-library-bold-duotone',
      'fluent-emoji-flat': 'film-frames',
      'material-symbols': 'video-file-rounded',
      generic: 'film',
    },
  },
  artes: {
    key: 'artes',
    label: 'Estúdio de Artes',
    group: 'painel',
    local3dSrc: '/assets/icons3d-realista/artes.webp',
    realista3dSrc: '/assets/icons3d-realista/artes.webp',
    lucideName: 'Palette',
    iconifyMaps: {
      tabler: 'brush',
      ph: 'paint-brush-duotone',
      solar: 'pallete-2-bold-duotone',
      'fluent-emoji-flat': 'framed-picture',
      'material-symbols': 'brush-rounded',
      generic: 'palette',
    },
  },
  'detail-pdf': {
    key: 'detail-pdf',
    label: 'Ficha Técnica PDF',
    group: 'painel',
    local3dSrc: '/assets/icons3d/detail-pdf.webp',
    realista3dSrc: '/assets/icons3d-realista/detail-pdf.webp',
    lucideName: 'FileText',
    iconifyMaps: {
      tabler: 'file-type-pdf',
      ph: 'file-pdf-duotone',
      solar: 'document-text-bold-duotone',
      'fluent-emoji-flat': 'page-facing-up',
      'material-symbols': 'picture-as-pdf-rounded',
      generic: 'file-text',
    },
  },
  'detail-financing': {
    key: 'detail-financing',
    label: 'Simular Financiamento',
    group: 'painel',
    local3dSrc: '/assets/icons3d/detail-financing.webp',
    realista3dSrc: '/assets/icons3d-realista/detail-financing.webp',
    lucideName: 'Calculator',
    iconifyMaps: {
      tabler: 'calculator',
      ph: 'calculator-duotone',
      solar: 'calculator-bold-duotone',
      'fluent-emoji-flat': 'abacus',
      'material-symbols': 'calculate-rounded',
      generic: 'calculator',
    },
  },
  'detail-insurance': {
    key: 'detail-insurance',
    label: 'Seguro & Rastreador',
    group: 'painel',
    local3dSrc: '/assets/icons3d/detail-insurance.webp',
    realista3dSrc: '/assets/icons3d-realista/detail-insurance.webp',
    lucideName: 'Shield',
    iconifyMaps: {
      tabler: 'shield-lock',
      ph: 'shield-plus-duotone',
      solar: 'shield-check-bold-duotone',
      'fluent-emoji-flat': 'shield',
      'material-symbols': 'health-and-safety-rounded',
      generic: 'shield',
    },
  },
  'detail-inspection': {
    key: 'detail-inspection',
    label: 'Laudo & Procedência',
    group: 'painel',
    local3dSrc: '/assets/icons3d/detail-inspection.webp',
    realista3dSrc: '/assets/icons3d-realista/detail-inspection.webp',
    lucideName: 'FileCheck2',
    iconifyMaps: {
      tabler: 'file-check',
      ph: 'file-magnifying-glass-duotone',
      solar: 'document-add-bold-duotone',
      'fluent-emoji-flat': 'check-mark-button',
      'material-symbols': 'fact-check-rounded',
      generic: 'file-check',
    },
  },
  'detail-heart-idle': {
    key: 'detail-heart-idle',
    label: 'Favoritar (Inativo)',
    group: 'navegacao',
    local3dSrc: '/assets/icons3d/detail-heart-idle.webp',
    realista3dSrc: '/assets/icons3d-realista/detail-heart-idle.webp',
    lucideName: 'Heart',
    iconifyMaps: {
      tabler: 'heart',
      ph: 'heart-duotone',
      solar: 'heart-bold-duotone',
      'fluent-emoji-flat': 'white-heart',
      'material-symbols': 'favorite-border-rounded',
      generic: 'heart',
    },
  },
  'detail-bell': {
    key: 'detail-bell',
    label: 'Monitorar Preço',
    group: 'navegacao',
    local3dSrc: '/assets/icons3d/detail-bell.webp',
    realista3dSrc: '/assets/icons3d-realista/detail-bell.webp',
    lucideName: 'Bell',
    iconifyMaps: {
      tabler: 'bell',
      ph: 'bell-duotone',
      solar: 'bell-bold-duotone',
      'fluent-emoji-flat': 'bell',
      'material-symbols': 'notifications-rounded',
      generic: 'bell',
    },
  },
  'detail-bell-active': {
    key: 'detail-bell-active',
    label: 'Monitorando Preço',
    group: 'navegacao',
    local3dSrc: '/assets/icons3d/detail-bell-active.webp',
    realista3dSrc: '/assets/icons3d-realista/detail-bell-active.webp',
    lucideName: 'BellRing',
    iconifyMaps: {
      tabler: 'bell-ringing',
      ph: 'bell-ringing-duotone',
      solar: 'bell-bing-bold-duotone',
      'fluent-emoji-flat': 'bell',
      'material-symbols': 'notifications-active-rounded',
      generic: 'bell',
    },
  },
  'detail-og-card': {
    key: 'detail-og-card',
    label: 'Cartão OG Social',
    group: 'painel',
    local3dSrc: '/assets/icons3d/detail-og-card.webp',
    realista3dSrc: '/assets/icons3d-realista/detail-og-card.webp',
    lucideName: 'Image',
    iconifyMaps: {
      tabler: 'photo-share',
      ph: 'image-square-duotone',
      solar: 'gallery-wide-bold-duotone',
      'fluent-emoji-flat': 'framed-picture',
      'material-symbols': 'image-rounded',
      generic: 'image',
    },
  },
  'detail-share': {
    key: 'detail-share',
    label: 'Compartilhar Anúncio',
    group: 'navegacao',
    local3dSrc: '/assets/icons3d/detail-share.webp',
    realista3dSrc: '/assets/icons3d-realista/detail-share.webp',
    lucideName: 'Share2',
    iconifyMaps: {
      tabler: 'share',
      ph: 'share-network-duotone',
      solar: 'share-bold-duotone',
      'fluent-emoji-flat': 'link',
      'material-symbols': 'share-rounded',
      generic: 'share',
    },
  },
  'detail-dossier': {
    key: 'detail-dossier',
    label: 'Gerar Dossiê Visual',
    group: 'painel',
    local3dSrc: '/assets/icons3d/detail-dossier.webp',
    realista3dSrc: '/assets/icons3d-realista/detail-dossier.webp',
    lucideName: 'ClipboardCheck',
    iconifyMaps: {
      tabler: 'folder-check',
      ph: 'folder-open-duotone',
      solar: 'folder-with-files-bold-duotone',
      'fluent-emoji-flat': 'file-folder',
      'material-symbols': 'folder-open-rounded',
      generic: 'folder',
    },
  },
  'detail-edit': {
    key: 'detail-edit',
    label: 'Editar Anúncio',
    group: 'painel',
    local3dSrc: '/assets/icons3d/detail-edit.webp',
    realista3dSrc: '/assets/icons3d-realista/detail-edit.webp',
    lucideName: 'Edit3',
    iconifyMaps: {
      tabler: 'edit',
      ph: 'pencil-simple-duotone',
      solar: 'pen-new-square-bold-duotone',
      'fluent-emoji-flat': 'pencil',
      'material-symbols': 'edit-square-rounded',
      generic: 'edit',
    },
  },
  'detail-bookmark': {
    key: 'detail-bookmark',
    label: 'Marcar Reservado',
    group: 'painel',
    local3dSrc: '/assets/icons3d/detail-bookmark.webp',
    realista3dSrc: '/assets/icons3d-realista/detail-bookmark.webp',
    lucideName: 'BookmarkCheck',
    iconifyMaps: {
      tabler: 'bookmark-check',
      ph: 'bookmark-simple-duotone',
      solar: 'bookmark-opened-bold-duotone',
      'fluent-emoji-flat': 'bookmark',
      'material-symbols': 'bookmark-added-rounded',
      generic: 'bookmark',
    },
  },
};

export const ALL_SITE_ICON_KEYS = Object.keys(SITE_ICON_DEFINITIONS) as SiteIconKey[];

export const DEFAULT_INSTALLED_ICON_PACKS: InstalledIconPack[] = [
  {
    id: '3d-realista',
    name: '3D Realista Unificado (Padrão)',
    description: 'Pacote 3D fotorrealista de estúdio unificado em todo o portal — objetos soltos sem moldura (100% offline).',
    source: 'builtin-3d',
    multicolor: true,
    builtin: true,
  },
  {
    id: '3d-oficial',
    name: '3D Oficial Caminhões',
    description: 'Pacote nativo 3D WebP de alta definição (100% offline/local).',
    source: 'builtin-3d',
    multicolor: true,
    builtin: true,
  },
  {
    id: 'lucide-minimal',
    name: 'Lucide Vetorial Limpo',
    description: 'Ícones vetoriais minimalistas leves já embutidos no sistema.',
    source: 'builtin-lucide',
    multicolor: false,
    builtin: true,
  },
];

export const ICON_PACK_CATALOG: InstalledIconPack[] = [
  ...DEFAULT_INSTALLED_ICON_PACKS,
  {
    id: 'fluent-color',
    name: 'Fluent Color Flat',
    description: 'Ícones coloridos modernos estilo Microsoft Fluent (via Iconify CDN).',
    source: 'iconify',
    prefix: 'fluent-emoji-flat',
    multicolor: true,
  },
  {
    id: 'solar-duotone',
    name: 'Solar Bold Duotone',
    description: 'Visual premium em dois tons com bordas arredondadas (via Iconify CDN).',
    source: 'iconify',
    prefix: 'solar',
    multicolor: false,
  },
  {
    id: 'phosphor-duotone',
    name: 'Phosphor Duotone',
    description: 'Traço técnico sofisticado ideal para marketplaces automotivos.',
    source: 'iconify',
    prefix: 'ph',
    multicolor: false,
  },
  {
    id: 'tabler-pro',
    name: 'Tabler Icons Pro',
    description: 'Biblioteca aberta com +5.000 ícones nítidos e bem proporcionados.',
    source: 'iconify',
    prefix: 'tabler',
    multicolor: false,
  },
  {
    id: 'material-symbols',
    name: 'Google Material Symbols',
    description: 'Padrão Google arredondado de leitura imediata em desktop e celular.',
    source: 'iconify',
    prefix: 'material-symbols',
    multicolor: false,
  },
];

export const DEFAULT_SITE_SETTINGS: SiteSettings = {
  phone: '(11) 99999-9999',
  email: 'contato@caminhoesavenda.com',
  tagline: 'Portal brasileiro de anúncios de caminhões e veículos pesados',
  brandNameTop: 'CAMINHÕES',
  brandNameHighlight: 'À VENDA',
  brandLogoUrl: '',
  brandSubtitle: 'Portal de Anúncios de Veículos Pesados',
  heroSubtitle:
    'Portal brasileiro de classificados para divulgar e encontrar caminhões, implementos, máquinas e utilitários anunciados por terceiros, com negociação direta entre comprador e anunciante.',
  heroTitleTop: 'Seu próximo',
  heroTitleHighlight: 'caminhão',
  heroTitleBottom: 'está aqui!',
  heroImageUrl: '/src/assets/images/hero_actros_highway_1794670548233.jpg',
  heroImagePosition: 'right',
  heroOverlayOpacity: 82,
  activeIconPackId: '3d-realista',
  installedIconPacks: DEFAULT_INSTALLED_ICON_PACKS,
  iconColorMode: 'brand',
  customIconOverrides: {},
  heroTypography: DEFAULT_HERO_TYPOGRAPHY,
  launchModules: DEFAULT_LAUNCH_MENU_SETTINGS,
};

export const ICON_COLOR_HEX: Record<IconColorMode, string> = {
  brand: '#1e3a8a',
  gold: '#d97706',
  emerald: '#059669',
  mono: '#334155',
};

const ICONIFY_PREFIX_REGEX = /^[a-z0-9][a-z0-9-]{1,31}$/;
const ICONIFY_NAME_REGEX = /^[a-z0-9][a-z0-9-]{0,63}$/;
const SAFE_LOCAL_ASSET_REGEX =
  /^\/(src\/assets|assets|api\/site-assets)\/[a-zA-Z0-9._/-]+\.(png|jpe?g|webp|avif)$/i;
const RASTER_DATA_URL_REGEX = /^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/;

export const MAX_UPLOAD_ASSET_BYTES = 2.5 * 1024 * 1024; // 2.5 MB raw image
const MAX_DATA_URL_CHARS = 3_600_000;

export function validateIconifyPrefix(prefix: string): boolean {
  return ICONIFY_PREFIX_REGEX.test(prefix.trim().toLowerCase());
}

export function validateIconifyIconName(name: string): boolean {
  return ICONIFY_NAME_REGEX.test(name.trim().toLowerCase());
}

function isBlockedHost(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return true;
  }
  if (/^10\./.test(host) || /^192\.168\./.test(host) || /^169\.254\./.test(host)) {
    return true;
  }
  if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(host)) {
    return true;
  }
  return false;
}

export function sanitizeAppearanceAssetUrl(
  raw: unknown
): { ok: true; url: string } | { ok: false; error: string } {
  if (typeof raw !== 'string') {
    return { ok: false, error: 'URL de imagem inválida.' };
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, error: 'URL de imagem vazia.' };
  }
  if (trimmed.includes('..')) {
    return { ok: false, error: 'Caminho de imagem não permitido.' };
  }

  // 1. Safe bundled/public relative asset path
  if (SAFE_LOCAL_ASSET_REGEX.test(trimmed)) {
    return { ok: true, url: trimmed };
  }

  // 2. Safe raster base64 data URL (PNG, JPEG, WEBP only - NO SVG!)
  if (trimmed.startsWith('data:')) {
    if (trimmed.length > MAX_DATA_URL_CHARS) {
      return { ok: false, error: 'Imagem muito grande. Use arquivo de até 2,5 MB.' };
    }
    if (!RASTER_DATA_URL_REGEX.test(trimmed)) {
      return {
        ok: false,
        error: 'Formato não permitido. Use apenas PNG, JPG ou WEBP (SVG bloqueado por segurança).',
      };
    }
    return { ok: true, url: trimmed };
  }

  // 3. Public HTTPS image URL
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') {
      return { ok: false, error: 'A imagem externa deve usar HTTPS seguro.' };
    }
    if (isBlockedHost(parsed.hostname)) {
      return { ok: false, error: 'Endereço interno/privado não é permitido.' };
    }
    if (parsed.username || parsed.password) {
      return { ok: false, error: 'Credenciais na URL não são permitidas.' };
    }
    return { ok: true, url: parsed.toString() };
  } catch {
    return { ok: false, error: 'Informe uma URL HTTPS válida ou faça upload da imagem.' };
  }
}

export interface ValidatedUploadPayload {
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
  extension: 'png' | 'jpg' | 'webp';
  buffer: Uint8Array;
  dataUrl: string;
  folder: 'covers' | 'icons';
}

function decodeBase64ToBytes(b64: string): Uint8Array {
  if (typeof Buffer !== 'undefined') {
    const buf = Buffer.from(b64, 'base64');
    return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  }
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

function matchesMagicBytes(bytes: Uint8Array, mime: 'image/png' | 'image/jpeg' | 'image/webp'): boolean {
  if (bytes.length < 12) return false;
  if (mime === 'image/png') {
    return bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  }
  if (mime === 'image/jpeg') {
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (mime === 'image/webp') {
    return (
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50
    );
  }
  return false;
}

export function validateUploadedImagePayload(
  raw: unknown
): { ok: true; value: ValidatedUploadPayload } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Payload de upload inválido.' };
  }
  const body = raw as Record<string, unknown>;
  const dataUrl = typeof body.dataUrl === 'string' ? body.dataUrl.trim() : '';
  const folder = body.folder === 'icons' ? 'icons' : 'covers';

  if (!dataUrl || dataUrl.length > MAX_DATA_URL_CHARS) {
    return { ok: false, error: 'Arquivo ausente ou excede o limite de 2,5 MB.' };
  }

  const match = RASTER_DATA_URL_REGEX.exec(dataUrl);
  if (!match) {
    return {
      ok: false,
      error: 'Apenas imagens PNG, JPG ou WEBP são permitidas para upload.',
    };
  }

  const rawSubtype = match[1].toLowerCase();
  const mimeType: 'image/png' | 'image/jpeg' | 'image/webp' =
    rawSubtype === 'png' ? 'image/png' : rawSubtype === 'webp' ? 'image/webp' : 'image/jpeg';
  const extension: 'png' | 'jpg' | 'webp' =
    mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';

  let bytes: Uint8Array;
  try {
    bytes = decodeBase64ToBytes(match[2]);
  } catch {
    return { ok: false, error: 'Falha ao decodificar a imagem enviada.' };
  }

  if (bytes.byteLength === 0 || bytes.byteLength > MAX_UPLOAD_ASSET_BYTES) {
    return { ok: false, error: 'A imagem deve ter no máximo 2,5 MB.' };
  }

  if (!matchesMagicBytes(bytes, mimeType)) {
    return {
      ok: false,
      error: 'O conteúdo do arquivo não corresponde a uma imagem PNG, JPG ou WEBP válida.',
    };
  }

  return {
    ok: true,
    value: {
      mimeType,
      extension,
      buffer: bytes,
      dataUrl: `data:${mimeType};base64,${match[2]}`,
      folder,
    },
  };
}

function sanitizeInstalledIconPacks(raw: unknown): InstalledIconPack[] {
  const byId = new Map<string, InstalledIconPack>();
  // Built-in packs are always available so the site never loses icons
  for (const builtin of DEFAULT_INSTALLED_ICON_PACKS) {
    byId.set(builtin.id, builtin);
  }

  if (!Array.isArray(raw)) {
    return Array.from(byId.values());
  }

  for (const item of raw.slice(0, 24)) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const id = typeof obj.id === 'string' ? obj.id.trim().toLowerCase() : '';
    if (!id || !/^[a-z0-9][a-z0-9-]{1,40}$/.test(id)) continue;
    if (byId.has(id)) continue;

    const source = obj.source === 'iconify' ? 'iconify' : null;
    if (!source) continue;

    const prefix = typeof obj.prefix === 'string' ? obj.prefix.trim().toLowerCase() : '';
    if (!validateIconifyPrefix(prefix)) continue;

    const name =
      typeof obj.name === 'string' && obj.name.trim()
        ? obj.name.trim().slice(0, 60)
        : `Pacote ${prefix}`;
    const description =
      typeof obj.description === 'string' && obj.description.trim()
        ? obj.description.trim().slice(0, 140)
        : `Coleção Iconify (${prefix}).`;

    let iconMap: Partial<Record<SiteIconKey, string>> | undefined;
    if (obj.iconMap && typeof obj.iconMap === 'object') {
      const cleaned: Partial<Record<SiteIconKey, string>> = {};
      for (const key of ALL_SITE_ICON_KEYS) {
        const val = (obj.iconMap as Record<string, unknown>)[key];
        if (typeof val === 'string' && validateIconifyIconName(val)) {
          cleaned[key] = val.trim().toLowerCase();
        }
      }
      if (Object.keys(cleaned).length > 0) iconMap = cleaned;
    }

    byId.set(id, {
      id,
      name,
      description,
      source: 'iconify',
      prefix,
      iconMap,
      multicolor: Boolean(obj.multicolor),
      builtin: false,
      installedAt: typeof obj.installedAt === 'string' ? obj.installedAt.slice(0, 40) : undefined,
    });
  }

  return Array.from(byId.values());
}

export function validateSiteSettingsInput(
  raw: unknown,
  fallback: SiteSettings = DEFAULT_SITE_SETTINGS
): { ok: true; value: SiteSettings } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Configurações de aparência inválidas.' };
  }
  const input = raw as Record<string, unknown>;

  const str = (key: keyof SiteSettings, maxLen: number): string => {
    const val = input[key];
    if (typeof val === 'string') {
      const cleaned = val.trim().slice(0, maxLen);
      return cleaned || String(fallback[key]);
    }
    return String(fallback[key]);
  };

  let heroImageUrl = fallback.heroImageUrl;
  if (typeof input.heroImageUrl === 'string' && input.heroImageUrl.trim()) {
    const checked = sanitizeAppearanceAssetUrl(input.heroImageUrl);
    if (!checked.ok) {
      return { ok: false, error: `Foto de capa inválida: ${checked.error}` };
    }
    heroImageUrl = checked.url;
  }

  const validPositions: HeroImagePosition[] = ['center', 'right', 'left', 'top', 'bottom'];
  const heroImagePosition: HeroImagePosition = validPositions.includes(
    input.heroImagePosition as HeroImagePosition
  )
    ? (input.heroImagePosition as HeroImagePosition)
    : fallback.heroImagePosition;

  const rawOpacity = Number(input.heroOverlayOpacity);
  const heroOverlayOpacity = Number.isFinite(rawOpacity)
    ? Math.max(35, Math.min(95, Math.round(rawOpacity)))
    : fallback.heroOverlayOpacity;

  const validColors: IconColorMode[] = ['brand', 'gold', 'emerald', 'mono'];
  const iconColorMode: IconColorMode = validColors.includes(input.iconColorMode as IconColorMode)
    ? (input.iconColorMode as IconColorMode)
    : fallback.iconColorMode;

  const installedIconPacks =
    input.installedIconPacks !== undefined
      ? sanitizeInstalledIconPacks(input.installedIconPacks)
      : fallback.installedIconPacks;

  const requestedPackId =
    typeof input.activeIconPackId === 'string'
      ? input.activeIconPackId.trim().toLowerCase()
      : fallback.activeIconPackId;

  const activeIconPackId = installedIconPacks.some((p) => p.id === requestedPackId)
    ? requestedPackId
    : '3d-realista';

  const customIconOverrides: Partial<Record<SiteIconKey, string>> = {};
  if (input.customIconOverrides && typeof input.customIconOverrides === 'object') {
    for (const key of ALL_SITE_ICON_KEYS) {
      const val = (input.customIconOverrides as Record<string, unknown>)[key];
      if (typeof val === 'string' && val.trim()) {
        const checked = sanitizeAppearanceAssetUrl(val);
        if (!checked.ok) {
          return {
            ok: false,
            error: `Ícone personalizado (${SITE_ICON_DEFINITIONS[key].label}): ${checked.error}`,
          };
        }
        customIconOverrides[key] = checked.url;
      }
    }
  } else if (input.customIconOverrides === undefined) {
    Object.assign(customIconOverrides, fallback.customIconOverrides);
  }

  let brandLogoUrl = fallback.brandLogoUrl || '';
  if (typeof input.brandLogoUrl === 'string') {
    const trimmedLogo = input.brandLogoUrl.trim();
    if (!trimmedLogo) {
      brandLogoUrl = '';
    } else {
      const checkedLogo = sanitizeAppearanceAssetUrl(trimmedLogo);
      if (!checkedLogo.ok) {
        return { ok: false, error: `Logo da marca inválida: ${checkedLogo.error}` };
      }
      brandLogoUrl = checkedLogo.url;
    }
  }

  const rawBrandTop =
    typeof input.brandNameTop === 'string' && input.brandNameTop.trim()
      ? input.brandNameTop.trim().slice(0, 40)
      : fallback.brandNameTop || 'CAMINHÕES';
  const rawBrandHighlight =
    typeof input.brandNameHighlight === 'string' && input.brandNameHighlight.trim()
      ? input.brandNameHighlight.trim().slice(0, 40)
      : fallback.brandNameHighlight || 'À VENDA';

  const rawModules =
    input.launchModules && typeof input.launchModules === 'object'
      ? (input.launchModules as Record<string, unknown>)
      : null;
  const fallbackModules = fallback.launchModules || DEFAULT_LAUNCH_MENU_SETTINGS;
  const launchModules: LaunchMenuSettings = {
    showFreightNav:
      typeof rawModules?.showFreightNav === 'boolean'
        ? rawModules.showFreightNav
        : fallbackModules.showFreightNav,
    showMapNav:
      typeof rawModules?.showMapNav === 'boolean'
        ? rawModules.showMapNav
        : fallbackModules.showMapNav,
    showPlansNav:
      typeof rawModules?.showPlansNav === 'boolean'
        ? rawModules.showPlansNav
        : fallbackModules.showPlansNav,
    showPartnersNav:
      typeof rawModules?.showPartnersNav === 'boolean'
        ? rawModules.showPartnersNav
        : fallbackModules.showPartnersNav,
    showCommercialShowcase:
      typeof rawModules?.showCommercialShowcase === 'boolean'
        ? rawModules.showCommercialShowcase
        : fallbackModules.showCommercialShowcase,
  };

  return {
    ok: true,
    value: {
      phone: str('phone', 40),
      email: str('email', 120),
      tagline: str('tagline', 160),
      brandNameTop: rawBrandTop,
      brandNameHighlight: rawBrandHighlight,
      brandLogoUrl,
      brandSubtitle: str('brandSubtitle', 100),
      heroSubtitle: str('heroSubtitle', 320),
      heroTitleTop: str('heroTitleTop', 60),
      heroTitleHighlight: str('heroTitleHighlight', 60),
      heroTitleBottom: str('heroTitleBottom', 60),
      heroImageUrl,
      heroImagePosition,
      heroOverlayOpacity,
      activeIconPackId,
      installedIconPacks,
      iconColorMode,
      customIconOverrides,
      heroTypography: sanitizeHeroTypographyConfig(input.heroTypography, fallback.heroTypography),
      launchModules,
    },
  };
}

export function mergeWithDefaultSiteSettings(raw: unknown): SiteSettings {
  const validated = validateSiteSettingsInput(raw, DEFAULT_SITE_SETTINGS);
  return validated.ok ? validated.value : DEFAULT_SITE_SETTINGS;
}

export function buildIconifySvgUrl(
  prefix: string,
  iconName: string,
  colorHex?: string
): string {
  const safePrefix = prefix.trim().toLowerCase();
  const safeName = iconName.trim().toLowerCase();
  if (!validateIconifyPrefix(safePrefix) || !validateIconifyIconName(safeName)) {
    return '';
  }
  const base = `https://api.iconify.design/${encodeURIComponent(safePrefix)}/${encodeURIComponent(safeName)}.svg`;
  if (colorHex && /^#[0-9a-fA-F]{6}$/.test(colorHex)) {
    return `${base}?color=${encodeURIComponent(colorHex)}`;
  }
  return base;
}

export type IconRenderSpec =
  | { kind: 'custom-image'; src: string; fallbackSrc: string; studio3dVectorKey?: Studio3DVectorKey; lucideName: SiteIconDefinition['lucideName'] }
  | { kind: '3d-local'; src: string; lucideName: SiteIconDefinition['lucideName'] }
  | { kind: '3d-studio-svg'; studio3dVectorKey: Studio3DVectorKey; fallbackSrc: string; lucideName: SiteIconDefinition['lucideName'] }
  | {
      kind: 'lucide';
      lucideName: SiteIconDefinition['lucideName'];
      colorHex: string;
      fallbackSrc: string;
    }
  | { kind: 'iconify'; src: string; fallbackSrc: string; studio3dVectorKey?: Studio3DVectorKey; lucideName: SiteIconDefinition['lucideName'] };

export function resolveIconRenderSpec(
  iconKey: SiteIconKey,
  settings: SiteSettings
): IconRenderSpec {
  const def = SITE_ICON_DEFINITIONS[iconKey];
  const activePack =
    settings.installedIconPacks.find((p) => p.id === settings.activeIconPackId) ||
    DEFAULT_INSTALLED_ICON_PACKS[0];
  const isUnifiedRealistaPack = activePack.id === '3d-realista';
  const fallbackSrc = isUnifiedRealistaPack ? def.realista3dSrc : def.local3dSrc;

  // 1. Per-slot custom icon override always wins
  const customUrl = settings.customIconOverrides?.[iconKey];
  if (customUrl) {
    return {
      kind: 'custom-image',
      src: customUrl,
      fallbackSrc,
      studio3dVectorKey: isUnifiedRealistaPack ? undefined : def.studio3dVectorKey,
      lucideName: def.lucideName,
    };
  }

  // 2. Built-in 3D local pack
  if (activePack.source === 'builtin-3d') {
    if (isUnifiedRealistaPack) {
      return {
        kind: '3d-local',
        src: def.realista3dSrc,
        lucideName: def.lucideName,
      };
    }
    if (def.studio3dVectorKey) {
      return {
        kind: '3d-studio-svg',
        studio3dVectorKey: def.studio3dVectorKey,
        fallbackSrc,
        lucideName: def.lucideName,
      };
    }
    return { kind: '3d-local', src: fallbackSrc, lucideName: def.lucideName };
  }

  // 3. Built-in Lucide vector pack
  if (activePack.source === 'builtin-lucide') {
    return {
      kind: 'lucide',
      lucideName: def.lucideName,
      colorHex: ICON_COLOR_HEX[settings.iconColorMode] || ICON_COLOR_HEX.brand,
      fallbackSrc,
    };
  }

  // 4. Installed Iconify pack
  const prefix = activePack.prefix || '';
  const mappedName =
    activePack.iconMap?.[iconKey] ||
    (prefix === 'tabler'
      ? def.iconifyMaps.tabler
      : prefix === 'ph'
        ? def.iconifyMaps.ph
        : prefix === 'solar'
          ? def.iconifyMaps.solar
          : prefix === 'fluent-emoji-flat'
            ? def.iconifyMaps['fluent-emoji-flat']
            : prefix === 'material-symbols'
              ? def.iconifyMaps['material-symbols']
              : def.iconifyMaps.generic);

  const colorHex = activePack.multicolor
    ? undefined
    : ICON_COLOR_HEX[settings.iconColorMode] || ICON_COLOR_HEX.brand;
  const iconifyUrl = buildIconifySvgUrl(prefix, mappedName, colorHex);

  if (!iconifyUrl) {
    if (def.studio3dVectorKey) {
      return {
        kind: '3d-studio-svg',
        studio3dVectorKey: def.studio3dVectorKey,
        fallbackSrc,
        lucideName: def.lucideName,
      };
    }
    return { kind: '3d-local', src: fallbackSrc, lucideName: def.lucideName };
  }
  return {
    kind: 'iconify',
    src: iconifyUrl,
    fallbackSrc,
    studio3dVectorKey: def.studio3dVectorKey,
    lucideName: def.lucideName,
  };
}
