export type HeroFontId =
  | 'outfit'
  | 'barlow-condensed'
  | 'racing-sans-one'
  | 'exo-2'
  | 'russo-one'
  | 'kaushan-script'
  | 'yellowtail'
  | 'permanent-marker'
  | 'pacifico'
  | 'caveat'
  | 'orbitron'
  | 'chakra-petch';

export type HeroFontCategory = 'automotivo' | 'brush' | 'futurista' | 'editorial';

export interface HeroFontDefinition {
  id: HeroFontId;
  name: string;
  category: HeroFontCategory;
  categoryLabel: string;
  cssFamily: string;
  googleSpec: string;
  sampleText: string;
  description: string;
  builtin?: boolean;
}

export const HERO_FONT_CATALOG: HeroFontDefinition[] = [
  {
    id: 'outfit',
    name: 'Outfit Black',
    category: 'editorial',
    categoryLabel: 'Editorial Padrão',
    cssFamily: "'Outfit', system-ui, sans-serif",
    googleSpec: 'Outfit:wght@700;800;900',
    sampleText: 'Seu próximo caminhão',
    description: 'Fonte padrão limpa e geométrica do portal.',
    builtin: true,
  },
  {
    id: 'barlow-condensed',
    name: 'Barlow Condensed Black',
    category: 'automotivo',
    categoryLabel: 'Automotivo Pesado',
    cssFamily: "'Barlow Condensed', system-ui, sans-serif",
    googleSpec: 'Barlow+Condensed:ital,wght@0,800;0,900;1,800;1,900',
    sampleText: 'O MAIOR PORTAL DE CAMINHÕES DO BRASIL!',
    description: 'Itálico condensado de impacto — igual ao título principal da arte.',
    builtin: true,
  },
  {
    id: 'racing-sans-one',
    name: 'Racing Sans One',
    category: 'automotivo',
    categoryLabel: 'Automotivo Pesado',
    cssFamily: "'Racing Sans One', system-ui, sans-serif",
    googleSpec: 'Racing+Sans+One',
    sampleText: 'CAMINHÕES À VENDA',
    description: 'Velocidade e força automotiva com inclinação esportiva nativa.',
    builtin: true,
  },
  {
    id: 'exo-2',
    name: 'Exo 2 ExtraBold Italic',
    category: 'automotivo',
    categoryLabel: 'Automotivo Pesado',
    cssFamily: "'Exo 2', system-ui, sans-serif",
    googleSpec: 'Exo+2:ital,wght@0,800;0,900;1,800;1,900',
    sampleText: 'COMPRA • VENDA • NEGOCIA',
    description: 'Moderna, tecnológica e marcante para frotas e revendas.',
  },
  {
    id: 'russo-one',
    name: 'Russo One',
    category: 'automotivo',
    categoryLabel: 'Automotivo Pesado',
    cssFamily: "'Russo One', system-ui, sans-serif",
    googleSpec: 'Russo+One',
    sampleText: 'FEIRÃO DE PESADOS',
    description: 'Letras largas e robustas de alta leitura à distância.',
  },
  {
    id: 'kaushan-script',
    name: 'Kaushan Script (Brush)',
    category: 'brush',
    categoryLabel: 'Brush / Manuscrita',
    cssFamily: "'Kaushan Script', cursive",
    googleSpec: 'Kaushan+Script',
    sampleText: 'Seu próximo caminhão está aqui!',
    description: 'Letra pincelada inclinada — igual à chamada no canto direito da imagem.',
    builtin: true,
  },
  {
    id: 'yellowtail',
    name: 'Yellowtail (Pincel Clássico)',
    category: 'brush',
    categoryLabel: 'Brush / Manuscrita',
    cssFamily: "'Yellowtail', cursive",
    googleSpec: 'Yellowtail',
    sampleText: 'As melhores ofertas!',
    description: 'Cursiva fluida estilo letreiro automotivo americano.',
  },
  {
    id: 'permanent-marker',
    name: 'Permanent Marker',
    category: 'brush',
    categoryLabel: 'Brush / Manuscrita',
    cssFamily: "'Permanent Marker', cursive",
    googleSpec: 'Permanent+Marker',
    sampleText: 'OFERTA IMPERDÍVEL!',
    description: 'Traço firme de pincel marcador para promoções e feirões.',
  },
  {
    id: 'pacifico',
    name: 'Pacifico Script',
    category: 'brush',
    categoryLabel: 'Brush / Manuscrita',
    cssFamily: "'Pacifico', cursive",
    googleSpec: 'Pacifico',
    sampleText: 'Estrada e trabalho!',
    description: 'Manuscrita encorpada com excelente contraste sobre fotos.',
  },
  {
    id: 'caveat',
    name: 'Caveat Bold',
    category: 'brush',
    categoryLabel: 'Brush / Manuscrita',
    cssFamily: "'Caveat', cursive",
    googleSpec: 'Caveat:wght@700',
    sampleText: 'Negociação direta!',
    description: 'Escrita natural e ágil para recados rápidos na capa.',
  },
  {
    id: 'orbitron',
    name: 'Orbitron Black',
    category: 'futurista',
    categoryLabel: 'Futurista / Logo',
    cssFamily: "'Orbitron', system-ui, sans-serif",
    googleSpec: 'Orbitron:wght@700;900',
    sampleText: 'CAMINHÕES À VENDA',
    description: 'Geométrica larga estilo logotipo automotivo premium.',
  },
  {
    id: 'chakra-petch',
    name: 'Chakra Petch Italic',
    category: 'futurista',
    categoryLabel: 'Futurista / Logo',
    cssFamily: "'Chakra Petch', system-ui, sans-serif",
    googleSpec: 'Chakra+Petch:ital,wght@0,700;1,700',
    sampleText: 'PORTAL Nº1 DO BRASIL',
    description: 'Industrial chanfrada para visual técnico de concessionária.',
  },
];

export const HERO_FONT_BY_ID: Record<HeroFontId, HeroFontDefinition> = HERO_FONT_CATALOG.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<HeroFontId, HeroFontDefinition>
);

export const DEFAULT_INSTALLED_FONT_IDS: HeroFontId[] = [
  'outfit',
  'barlow-condensed',
  'racing-sans-one',
  'kaushan-script',
  'yellowtail',
  'orbitron',
];

export type HeroColorTheme =
  | 'gold'
  | 'electric-blue'
  | 'chrome-blue'
  | 'fire-amber'
  | 'pure-white';

export type HeroRibbonTheme = 'blue-glow' | 'gold-dark' | 'emerald';

export interface HeroTextLayer {
  id: string;
  text: string;
  fontId: HeroFontId;
  color: string;
  sizePx: number;
  xPercent: number;
  yPercent: number;
  tiltDeg: number;
  italic: boolean;
  uppercase: boolean;
  stroke: boolean;
  swoosh: boolean;
}

export interface HeroTypographyConfig {
  installedFontIds: HeroFontId[];
  headlineFontId: HeroFontId;
  headlineItalic: boolean;
  headlineUppercase: boolean;
  headlineTiltDeg: number;
  headlineScale: number;
  headlineColorTheme: HeroColorTheme;
  headlineStroke: boolean;
  headlineSwoosh: boolean;
  calloutEnabled: boolean;
  calloutLine1: string;
  calloutLine2: string;
  calloutFontId: HeroFontId;
  calloutColorTheme: 'electric-blue' | 'gold' | 'pure-white';
  calloutTiltDeg: number;
  calloutSwoosh: boolean;
  ribbonEnabled: boolean;
  ribbonLine1: string;
  ribbonLine2: string;
  ribbonTheme: HeroRibbonTheme;
  customLayers: HeroTextLayer[];
}

export const DEFAULT_HERO_TYPOGRAPHY: HeroTypographyConfig = {
  installedFontIds: DEFAULT_INSTALLED_FONT_IDS,
  headlineFontId: 'outfit',
  headlineItalic: true,
  headlineUppercase: false,
  headlineTiltDeg: 0,
  headlineScale: 100,
  headlineColorTheme: 'gold',
  headlineStroke: true,
  headlineSwoosh: false,
  calloutEnabled: false,
  calloutLine1: 'Seu próximo caminhão',
  calloutLine2: 'está aqui!',
  calloutFontId: 'kaushan-script',
  calloutColorTheme: 'electric-blue',
  calloutTiltDeg: -6,
  calloutSwoosh: true,
  ribbonEnabled: false,
  ribbonLine1: 'As melhores ofertas,',
  ribbonLine2: 'em um só lugar!',
  ribbonTheme: 'blue-glow',
  customLayers: [],
};

export interface HeroTypographyPreset {
  id: string;
  label: string;
  description: string;
  heroTitleTop: string;
  heroTitleHighlight: string;
  heroTitleBottom: string;
  typography: Partial<HeroTypographyConfig>;
}

export const HERO_TYPOGRAPHY_PRESETS: HeroTypographyPreset[] = [
  {
    id: 'portal-azul-brush',
    label: 'Portal Azul & Brush (Estilo da sua Imagem)',
    description:
      'Título pesado itálico em branco + azul elétrico com swoosh, chamada manuscrita Brush no topo direito e faixa diagonal azul.',
    heroTitleTop: 'O MAIOR PORTAL',
    heroTitleHighlight: 'DE CAMINHÕES',
    heroTitleBottom: 'DO BRASIL!',
    typography: {
      headlineFontId: 'barlow-condensed',
      headlineItalic: true,
      headlineUppercase: true,
      headlineTiltDeg: -2,
      headlineScale: 108,
      headlineColorTheme: 'electric-blue',
      headlineStroke: true,
      headlineSwoosh: true,
      calloutEnabled: true,
      calloutLine1: 'Seu próximo caminhão',
      calloutLine2: 'está aqui!',
      calloutFontId: 'kaushan-script',
      calloutColorTheme: 'electric-blue',
      calloutTiltDeg: -6,
      calloutSwoosh: true,
      ribbonEnabled: true,
      ribbonLine1: 'As melhores ofertas,',
      ribbonLine2: 'em um só lugar!',
      ribbonTheme: 'blue-glow',
    },
  },
  {
    id: 'classico-ouro',
    label: 'Clássico Ouro & Estrada',
    description: 'Visual clássico do portal com destaque dourado e leitura direta.',
    heroTitleTop: 'Seu próximo',
    heroTitleHighlight: 'caminhão',
    heroTitleBottom: 'está aqui!',
    typography: {
      headlineFontId: 'outfit',
      headlineItalic: true,
      headlineUppercase: false,
      headlineTiltDeg: 0,
      headlineScale: 100,
      headlineColorTheme: 'gold',
      headlineStroke: true,
      headlineSwoosh: false,
      calloutEnabled: false,
      ribbonEnabled: false,
    },
  },
  {
    id: 'feirao-impacto',
    label: 'Feirão Impacto & Marcador',
    description: 'Letras largas automotivas com chamada em pincel marcador e destaque fogo.',
    heroTitleTop: 'FEIRÃO NACIONAL',
    heroTitleHighlight: 'DE PESADOS',
    heroTitleBottom: 'DIRETO DA REVENDA!',
    typography: {
      headlineFontId: 'russo-one',
      headlineItalic: true,
      headlineUppercase: true,
      headlineTiltDeg: -3,
      headlineScale: 102,
      headlineColorTheme: 'fire-amber',
      headlineStroke: true,
      headlineSwoosh: true,
      calloutEnabled: true,
      calloutLine1: 'Ofertas anunciadas',
      calloutLine2: 'todo dia!',
      calloutFontId: 'permanent-marker',
      calloutColorTheme: 'gold',
      calloutTiltDeg: -5,
      calloutSwoosh: true,
      ribbonEnabled: true,
      ribbonLine1: 'Negociação direta',
      ribbonLine2: 'em todo o Brasil!',
      ribbonTheme: 'gold-dark',
    },
  },
  {
    id: 'showroom-futurista',
    label: 'Showroom Futurista Prata',
    description: 'Estilo logotipo tecnológico com Orbitron e acabamento cromado azul.',
    heroTitleTop: 'CAMINHÕES',
    heroTitleHighlight: 'À VENDA',
    heroTitleBottom: 'COMPRA • VENDA • NEGOCIA',
    typography: {
      headlineFontId: 'orbitron',
      headlineItalic: true,
      headlineUppercase: true,
      headlineTiltDeg: -1,
      headlineScale: 96,
      headlineColorTheme: 'chrome-blue',
      headlineStroke: true,
      headlineSwoosh: true,
      calloutEnabled: true,
      calloutLine1: 'Seu próximo caminhão',
      calloutLine2: 'está aqui!',
      calloutFontId: 'yellowtail',
      calloutColorTheme: 'electric-blue',
      calloutTiltDeg: -6,
      calloutSwoosh: true,
      ribbonEnabled: true,
      ribbonLine1: 'As melhores ofertas,',
      ribbonLine2: 'em um só lugar!',
      ribbonTheme: 'blue-glow',
    },
  },
];

const VALID_FONT_ID_SET = new Set<string>(HERO_FONT_CATALOG.map((f) => f.id));
const VALID_COLOR_THEMES = new Set<HeroColorTheme>([
  'gold',
  'electric-blue',
  'chrome-blue',
  'fire-amber',
  'pure-white',
]);
const VALID_RIBBON_THEMES = new Set<HeroRibbonTheme>(['blue-glow', 'gold-dark', 'emerald']);
const SAFE_HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;

export function isValidHeroFontId(val: unknown): val is HeroFontId {
  return typeof val === 'string' && VALID_FONT_ID_SET.has(val);
}

export function getHeroFontFamily(fontId: HeroFontId): string {
  return HERO_FONT_BY_ID[fontId]?.cssFamily || HERO_FONT_BY_ID.outfit.cssFamily;
}

export function buildGoogleFontsStylesheetUrl(fontIds: HeroFontId[]): string | null {
  const uniqueSpecs: string[] = [];
  const seen = new Set<HeroFontId>();
  for (const id of fontIds) {
    if (!isValidHeroFontId(id) || seen.has(id)) continue;
    seen.add(id);
    uniqueSpecs.push(`family=${HERO_FONT_BY_ID[id].googleSpec}`);
  }
  if (uniqueSpecs.length === 0) return null;
  return `https://fonts.googleapis.com/css2?${uniqueSpecs.join('&')}&display=swap`;
}

/**
 * Safely injects/updates a single Google Fonts <link> element in document.head
 * strictly from our curated allowlist (zero arbitrary URL/CSS injection).
 */
export function ensureHeroFontsLoaded(fontIds: HeroFontId[]): void {
  if (typeof document === 'undefined') return;
  const href = buildGoogleFontsStylesheetUrl(fontIds);
  if (!href) return;
  const linkId = 'cv-dynamic-hero-fonts';
  let link = document.getElementById(linkId) as HTMLLinkElement | null;
  if (link && link.href === href) return;
  if (!link) {
    link = document.createElement('link');
    link.id = linkId;
    link.rel = 'stylesheet';
    document.head.appendChild(link);
  }
  link.href = href;
}

export function sanitizeHeroTypographyConfig(
  raw: unknown,
  fallback: HeroTypographyConfig = DEFAULT_HERO_TYPOGRAPHY
): HeroTypographyConfig {
  if (!raw || typeof raw !== 'object') return fallback;
  const input = raw as Record<string, unknown>;

  const installedSet = new Set<HeroFontId>(DEFAULT_INSTALLED_FONT_IDS);
  if (Array.isArray(input.installedFontIds)) {
    for (const item of input.installedFontIds.slice(0, 20)) {
      if (isValidHeroFontId(item)) installedSet.add(item);
    }
  }

  const headlineFontId: HeroFontId = isValidHeroFontId(input.headlineFontId)
    ? input.headlineFontId
    : fallback.headlineFontId;
  installedSet.add(headlineFontId);

  const calloutFontId: HeroFontId = isValidHeroFontId(input.calloutFontId)
    ? input.calloutFontId
    : fallback.calloutFontId;
  installedSet.add(calloutFontId);

  const clampNum = (val: unknown, min: number, max: number, def: number): number => {
    const n = Number(val);
    if (!Number.isFinite(n)) return def;
    return Math.max(min, Math.min(max, Math.round(n)));
  };

  const cleanStr = (val: unknown, maxLen: number, def: string): string => {
    if (typeof val !== 'string') return def;
    return val.trim().slice(0, maxLen);
  };

  const headlineColorTheme: HeroColorTheme = VALID_COLOR_THEMES.has(
    input.headlineColorTheme as HeroColorTheme
  )
    ? (input.headlineColorTheme as HeroColorTheme)
    : fallback.headlineColorTheme;

  const calloutColorTheme: 'electric-blue' | 'gold' | 'pure-white' =
    input.calloutColorTheme === 'electric-blue' ||
    input.calloutColorTheme === 'gold' ||
    input.calloutColorTheme === 'pure-white'
      ? input.calloutColorTheme
      : fallback.calloutColorTheme;

  const ribbonTheme: HeroRibbonTheme = VALID_RIBBON_THEMES.has(input.ribbonTheme as HeroRibbonTheme)
    ? (input.ribbonTheme as HeroRibbonTheme)
    : fallback.ribbonTheme;

  const customLayers: HeroTextLayer[] = [];
  if (Array.isArray(input.customLayers)) {
    for (const rawLayer of input.customLayers.slice(0, 6)) {
      if (!rawLayer || typeof rawLayer !== 'object') continue;
      const obj = rawLayer as Record<string, unknown>;
      const text = cleanStr(obj.text, 80, '');
      if (!text) continue;
      const id =
        typeof obj.id === 'string' && /^[a-zA-Z0-9_-]{2,40}$/.test(obj.id.trim())
          ? obj.id.trim()
          : `layer-${customLayers.length + 1}`;
      const fontId: HeroFontId = isValidHeroFontId(obj.fontId) ? obj.fontId : 'kaushan-script';
      installedSet.add(fontId);
      const color =
        typeof obj.color === 'string' && SAFE_HEX_COLOR_REGEX.test(obj.color.trim())
          ? obj.color.trim()
          : '#38bdf8';

      customLayers.push({
        id,
        text,
        fontId,
        color,
        sizePx: clampNum(obj.sizePx, 16, 72, 30),
        xPercent: clampNum(obj.xPercent, 4, 92, 50),
        yPercent: clampNum(obj.yPercent, 6, 90, 22),
        tiltDeg: clampNum(obj.tiltDeg, -20, 20, -4),
        italic: Boolean(obj.italic),
        uppercase: Boolean(obj.uppercase),
        stroke: obj.stroke !== false,
        swoosh: Boolean(obj.swoosh),
      });
    }
  } else if (input.customLayers === undefined) {
    customLayers.push(...fallback.customLayers);
  }

  return {
    installedFontIds: Array.from(installedSet),
    headlineFontId,
    headlineItalic:
      typeof input.headlineItalic === 'boolean' ? input.headlineItalic : fallback.headlineItalic,
    headlineUppercase:
      typeof input.headlineUppercase === 'boolean'
        ? input.headlineUppercase
        : fallback.headlineUppercase,
    headlineTiltDeg: clampNum(input.headlineTiltDeg, -10, 10, fallback.headlineTiltDeg),
    headlineScale: clampNum(input.headlineScale, 75, 130, fallback.headlineScale),
    headlineColorTheme,
    headlineStroke:
      typeof input.headlineStroke === 'boolean' ? input.headlineStroke : fallback.headlineStroke,
    headlineSwoosh:
      typeof input.headlineSwoosh === 'boolean' ? input.headlineSwoosh : fallback.headlineSwoosh,
    calloutEnabled:
      typeof input.calloutEnabled === 'boolean' ? input.calloutEnabled : fallback.calloutEnabled,
    calloutLine1: cleanStr(input.calloutLine1, 50, fallback.calloutLine1) || fallback.calloutLine1,
    calloutLine2: cleanStr(input.calloutLine2, 50, fallback.calloutLine2) || fallback.calloutLine2,
    calloutFontId,
    calloutColorTheme,
    calloutTiltDeg: clampNum(input.calloutTiltDeg, -14, 14, fallback.calloutTiltDeg),
    calloutSwoosh:
      typeof input.calloutSwoosh === 'boolean' ? input.calloutSwoosh : fallback.calloutSwoosh,
    ribbonEnabled:
      typeof input.ribbonEnabled === 'boolean' ? input.ribbonEnabled : fallback.ribbonEnabled,
    ribbonLine1: cleanStr(input.ribbonLine1, 45, fallback.ribbonLine1) || fallback.ribbonLine1,
    ribbonLine2: cleanStr(input.ribbonLine2, 45, fallback.ribbonLine2) || fallback.ribbonLine2,
    ribbonTheme,
    customLayers,
  };
}
