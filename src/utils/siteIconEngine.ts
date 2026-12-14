import type { HeaderIconKey } from './headerNavConfig';
import type { MobileNavIconKey } from './mobileNavigation';
import {
  SITE_ICON_DEFINITIONS,
  type SiteIconDefinition,
  type SiteIconKey,
} from './siteAppearance';

/**
 * Normalizes any Portuguese label, slug, category, or route fragment for deterministic icon matching.
 */
function normalizeIconToken(raw?: string | null): string {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export interface CategoryIconRule {
  iconKey: SiteIconKey;
  patterns: RegExp[];
}

/**
 * Ordered smart-detection rules for Brazilian heavy-vehicle categories, body types, and portal modules.
 * Specific niches (carretas, agrícola, ônibus, utilitários, máquinas, implementos, peças) are evaluated
 * before the general "caminhoes" fallback so compound titles never misclassify.
 */
const CATEGORY_ICON_RULES: readonly CategoryIconRule[] = [
  {
    iconKey: 'carretas',
    patterns: [
      /\bcarreta(s)?\b/,
      /\bsemirreboque(s)?\b/,
      /\bsemi-?reboque(s)?\b/,
      /\bbitrem\b/,
      /\brodotrem\b/,
      /\bvanderleia\b/,
      /\bprancha\b/,
      /\bjulieta\b/,
      /\breboque(s)?\b/,
    ],
  },
  {
    iconKey: 'agricola',
    patterns: [
      /\bagricola(s)?\b/,
      /\btrator(es)?\b/,
      /\bcolheitadeira(s)?\b/,
      /\bpulverizador(es)?\b/,
      /\bplantadeira(s)?\b/,
      /\bsemeadeira(s)?\b/,
      /\bimplemento\s+agricola\b/,
    ],
  },
  {
    iconKey: 'maquinas',
    patterns: [
      /\bmaquina(s)?\b/,
      /\bescavadeira(s)?\b/,
      /\bretroescavadeira(s)?\b/,
      /\bpa\s+carregadeira\b/,
      /\bcarregadeira(s)?\b/,
      /\bmotoniveladora(s)?\b/,
      /\bempilhadeira(s)?\b/,
      /\bguindaste(s)?\b/,
      /\brolo\s+compactador\b/,
      /\blinha\s+amarela\b/,
    ],
  },
  {
    iconKey: 'onibus',
    patterns: [
      /\bonibus\b/,
      /\bmicro-?onibus\b/,
      /\brodoviario\b/,
      /\bmarcopolo\b/,
      /\bcomil\b/,
      /\bmascarello\b/,
      /\birizar\b/,
      /\bcaio\b/,
    ],
  },
  {
    iconKey: 'utilitarios',
    patterns: [
      /\butilitario(s)?\b/,
      /\bvan(s)?\b/,
      /\bfurgao\b/,
      /\bfurgoes\b/,
      /\bpicape(s)?\b/,
      /\bpickup\b/,
      /\bsprinter\b/,
      /\bmaster\b/,
      /\bducato\b/,
      /\bdaily\b/,
      /\bhr\b/,
      /\bbongo\b/,
    ],
  },
  {
    iconKey: 'implementos',
    patterns: [
      /\bimplemento(s)?\b/,
      /\bcarroceria(s)?\b/,
      /\bbau\b/,
      /\bsider\b/,
      /\bfrigorifico\b/,
      /\bcacamba\b/,
      /\btanque\b/,
      /\bmunck\b/,
      /\bguincho\b/,
      /\bgraneleiro\b/,
      /\bplataforma\b/,
    ],
  },
  {
    iconKey: 'acessorios',
    patterns: [
      /\bacessorio(s)?\b/,
      /\bclimatizador\b/,
      /\bcromado\b/,
      /\biluminacao\b/,
      /\bsom\b/,
    ],
  },
  {
    iconKey: 'pecas',
    patterns: [
      /\bpeca(s)?\b/,
      /\bmotor(es)?\b/,
      /\bcambio(s)?\b/,
      /\bdiferencial\b/,
      /\bpneu(s)?\b/,
      /\broda(s)?\b/,
      /\bautopeca(s)?\b/,
    ],
  },
  {
    iconKey: 'servicos',
    patterns: [
      /\bservico(s)?\b/,
      /\boficina(s)?\b/,
      /\bmanutencao\b/,
      /\bfinanciamento\b/,
      /\bseguro(s)?\b/,
      /\bdespachante\b/,
    ],
  },
  {
    iconKey: 'caminhoes',
    patterns: [
      /\bcaminhao\b/,
      /\bcaminhoes\b/,
      /\bcavalo\s+mecanico\b/,
      /\btoco\b/,
      /\btruck\b/,
      /\bbitruck\b/,
      /\b3\/4\b/,
      /\bvuc\b/,
    ],
  },
];

/**
 * Automatically resolves the best portal SiteIconKey for a vehicle category, body type, or listing label.
 */
export function resolveCategoryIconKey(
  categoryOrText?: string | null,
  fallback: SiteIconKey = 'caminhoes'
): SiteIconKey {
  const token = normalizeIconToken(categoryOrText);
  if (!token) return fallback;

  // Direct exact key match when already a valid SiteIconKey
  if (token in SITE_ICON_DEFINITIONS) {
    return token as SiteIconKey;
  }

  for (const rule of CATEGORY_ICON_RULES) {
    if (rule.patterns.some((rx) => rx.test(token))) {
      return rule.iconKey;
    }
  }

  return fallback;
}

/**
 * Automatically resolves the semantic SiteIconKey for any internal route (public, seller panel, or admin).
 */
export function resolveRouteIconKey(route?: string | null): SiteIconKey {
  const raw = String(route || '/').trim();
  const [rawPath, rawQuery = ''] = raw.split('?');
  const path = normalizeIconToken(rawPath) || '/';
  const params = new URLSearchParams(rawQuery);
  const categoriaParam = params.get('categoria');
  const abaParam = normalizeIconToken(params.get('aba'));

  if (path === '/' || path === '/inicio') return 'home';

  if (path === '/caminhoes' && categoriaParam) {
    return resolveCategoryIconKey(categoriaParam, 'caminhoes');
  }
  if (path === '/caminhoes' || path.startsWith('/anuncio/') || path === '/admin/anuncios' || path === '/painel/anuncios') {
    return 'caminhoes';
  }
  if (path === '/anunciar') return 'anunciar';
  if (path === '/mapa' || path === '/frete' || path === '/calculadora-frete') return 'mapa';
  if (path === '/planos' || path === '/admin/planos') return 'planos';
  if (path.startsWith('/parcerias/revendas') || path === '/admin/revendas') return 'revendas';
  if (path === '/painel/favoritos') return 'favoritos';
  if (path === '/painel/mensagens') return 'chat';
  if (path === '/painel/divulgacao' || path === '/admin/divulgacao') return 'megafone';
  if (path === '/painel/artes') return 'artes';
  if (path === '/painel/estudio-ia' || path === '/admin/assistente') return 'ia';
  if (path === '/estudio-video') return 'video';
  if (path === '/admin/guia-video') return 'guia-video';
  if (path === '/painel' && abaParam === 'notificacoes') return 'notificacoes';
  if (path === '/painel') return 'painel';

  // Admin specialized modules (each with its own dedicated semantic icon)
  if (path === '/admin/pendentes') return 'moderacao';
  if (path === '/admin/pdfs') return 'pdfs';
  if (path === '/admin/carta-avaliacao') return 'avaliacao';
  if (path === '/admin/proposta-revendas') return 'proposta';
  if (path === '/admin/publicidade') return 'publicidade';
  if (path === '/admin/seo') return 'seo';
  if (path === '/admin/usuarios') return 'usuarios';
  if (path === '/admin/metricas') return 'metricas';
  if (path === '/admin/aparencia') return 'aparencia';
  if (path === '/admin/desenvolvedor') return 'dev';
  if (path === '/admin/seguranca') return 'seguranca';
  if (path.startsWith('/admin')) return 'admin';

  return 'home';
}

const HEADER_TO_SITE_ICON_MAP: Record<HeaderIconKey, SiteIconKey> = {
  home: 'home',
  truck: 'caminhoes',
  store: 'revendas',
  login: 'entrar',
  signup: 'cadastro',
  clock: 'ultimo',
  messages: 'chat',
  notifications: 'notificacoes',
  favorites: 'favoritos',
  admin: 'admin',
  panel: 'painel',
  publish: 'anunciar',
  plans: 'planos',
  map: 'mapa',
  freight: 'mapa',
};

const MOBILE_NAV_TO_SITE_ICON_MAP: Record<MobileNavIconKey, SiteIconKey> = {
  home: 'home',
  catalog: 'caminhoes',
  search: 'busca',
  publish: 'anunciar',
  favorites: 'favoritos',
  admin: 'painel',
  pending: 'moderacao',
  account: 'usuario',
};

/**
 * Connects compact Header navigation keys to the unified portal SiteIconKey catalog.
 */
export function resolveHeaderIconToSiteIconKey(headerKey: HeaderIconKey): SiteIconKey {
  return HEADER_TO_SITE_ICON_MAP[headerKey] || 'home';
}

/**
 * Connects MobileBottomNav tab keys to the unified portal SiteIconKey catalog.
 */
export function resolveMobileNavIconToSiteIconKey(mobileKey: MobileNavIconKey): SiteIconKey {
  return MOBILE_NAV_TO_SITE_ICON_MAP[mobileKey] || 'home';
}

/**
 * Returns full catalog metadata for any SiteIconKey with safe fallback.
 */
export function getSiteIconDefinition(iconKey: SiteIconKey): SiteIconDefinition {
  return SITE_ICON_DEFINITIONS[iconKey] || SITE_ICON_DEFINITIONS.caminhoes;
}
