import type {
  AdSenseFormat,
  AdSensePlacement,
  AdSenseSettings,
  AdSenseSlotConfig,
  AdTargetingContext,
  CategoriaVeiculo,
  DirectSponsorBanner,
  DirectSponsorCategory,
  DirectSponsorContentType,
  DirectSponsorMode,
  DirectSponsorPlacement,
  TruckItem,
} from '../types';

export const ADSENSE_PUBLISHER_REGEX = /^ca-pub-\d{10,20}$/;
export const ADSENSE_SLOT_ID_REGEX = /^\d{6,15}$/;
export const ADSENSE_LAYOUT_KEY_REGEX = /^[-+a-zA-Z0-9]{4,40}$/;
export const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export const VEHICLE_CATEGORY_TARGETING_OPTIONS: ReadonlyArray<{
  id: CategoriaVeiculo;
  label: string;
}> = [
  { id: 'caminhoes', label: 'Caminhões Pesados' },
  { id: 'carretas', label: 'Carretas' },
  { id: 'implementos', label: 'Implementos' },
  { id: 'onibus', label: 'Ônibus' },
  { id: 'utilitarios', label: 'Utilitários e Vans' },
  { id: 'maquinas', label: 'Máquinas Pesadas' },
  { id: 'agricola', label: 'Agrícola e Tratores' },
  { id: 'pecas', label: 'Peças e Acessórios' },
];

export const DIRECT_SPONSOR_CATEGORY_OPTIONS: ReadonlyArray<{
  id: DirectSponsorCategory;
  label: string;
}> = [
  { id: 'financiadora', label: 'Financiadora / Banco' },
  { id: 'consorcio', label: 'Consórcio de Pesados' },
  { id: 'seguradora', label: 'Seguradora / Rastreamento' },
  { id: 'revenda', label: 'Revenda / Concessionária' },
  { id: 'pecas_servicos', label: 'Peças, Pneus & Serviços' },
  { id: 'outro', label: 'Parceiro Comercial' },
];

export const DIRECT_SPONSOR_MODE_OPTIONS: ReadonlyArray<{
  id: DirectSponsorMode;
  label: string;
  description: string;
}> = [
  {
    id: 'fallback_only',
    label: 'Fallback do AdSense',
    description: 'Entra automaticamente quando o AdSense não preencher ou houver AdBlock.',
  },
  {
    id: 'priority_direct',
    label: 'Prioridade Direta',
    description: 'Exibe este patrocinador diretamente no slot, acima da rede programática.',
  },
];

export const DIRECT_SPONSOR_CONTENT_TYPE_OPTIONS: ReadonlyArray<{
  id: DirectSponsorContentType;
  label: string;
  description: string;
}> = [
  {
    id: 'card_texto',
    label: 'Card Completo (Texto + Botão + Thumbnail)',
    description: 'Layout comercial com título, subtítulo, botão e imagem em miniatura.',
  },
  {
    id: 'apenas_imagem',
    label: 'Apenas Imagem (Banner Gráfico 100%)',
    description: 'Exibe a arte gráfica completa em largura total (Photoshop, Canva, IA). Com ou sem link.',
  },
];

export const ADSENSE_PLACEMENT_OPTIONS: ReadonlyArray<{
  id: AdSensePlacement;
  label: string;
  description: string;
}> = [
  {
    id: 'listings_in_feed',
    label: 'Entre listagens (In-Feed)',
    description: 'Inserido automaticamente a cada N caminhões na grade de busca (/caminhoes).',
  },
  {
    id: 'listings_top',
    label: 'Topo das listagens',
    description: 'Banner horizontal exibido acima da grade de resultados em /caminhoes.',
  },
  {
    id: 'home_between_sections',
    label: 'Home (pós-destaques)',
    description: 'Banner responsivo entre os anúncios em destaque e a barra institucional da Home.',
  },
  {
    id: 'listing_detail',
    label: 'Página do anúncio (não-VIP)',
    description: 'Banner contextual exibido na página de detalhes, bloqueado automaticamente em planos Destaque VIP.',
  },
];

export const ADSENSE_FORMAT_OPTIONS: ReadonlyArray<{
  id: AdSenseFormat;
  label: string;
  description: string;
}> = [
  { id: 'auto', label: 'Responsivo (auto)', description: 'Ajusta altura e largura ao container.' },
  { id: 'fluid', label: 'In-Feed Nativo (fluid)', description: 'Ideal entre listagens com layout-key.' },
  { id: 'horizontal', label: 'Banner Horizontal', description: 'Formato leaderboard 728x90 / 970x90.' },
  { id: 'rectangle', label: 'Retângulo Médio', description: 'Formato 336x280 / 300x250 responsivo.' },
];

export interface MarketingBannerPreset {
  id: string;
  badge: string;
  nomeAnunciante: string;
  categoria: DirectSponsorCategory;
  titulo: string;
  subtitulo: string;
  ctaTexto: string;
  destinoUrl: string;
  imagemUrl: string;
  temaCor: DirectSponsorBanner['temaCor'];
  tipoConteudo?: DirectSponsorContentType;
  recomendacaoUso: string;
}

export const ANUNCIE_AQUI_MARKETING_PRESETS: ReadonlyArray<MarketingBannerPreset> = [
  {
    id: 'preset-anuncie-frotas',
    badge: 'Mais Popular · Frotistas',
    nomeAnunciante: 'Caminhões à Venda · Espaço Comercial',
    categoria: 'revenda',
    titulo: 'Anuncie Sua Marca Aqui · Alcance Mais de 50 Mil Compradores de Pesados',
    subtitulo: 'A maior vitrine do transporte rodoviário. Destaque sua revenda, concessionária ou transportadora para quem decide a compra.',
    ctaTexto: 'Anunciar Minha Empresa',
    destinoUrl: '/contato',
    imagemUrl: '/assets/banners/anuncie_aqui_frotas.jpg',
    temaCor: 'azul',
    tipoConteudo: 'card_texto',
    recomendacaoUso: 'Ideal para monetizar espaços vazios e atrair novos anunciantes e revendas parceiras.',
  },
  {
    id: 'preset-whatsapp-grupo-vip',
    badge: 'Comunidade · Grupo WhatsApp',
    nomeAnunciante: 'Grupo VIP de Ofertas & Repasse',
    categoria: 'revenda',
    titulo: 'Participe do Maior Grupo no WhatsApp de Ofertas e Repasse de Pesados',
    subtitulo: 'Receba caminhões, carretas e cavalos mecânicos com preço de oportunidade direto no seu WhatsApp.',
    ctaTexto: 'Entrar no Grupo WhatsApp',
    destinoUrl: 'https://chat.whatsapp.com/GExemploCaminhoesPesados',
    imagemUrl: '/assets/banners/anuncie_aqui_frotas.jpg',
    temaCor: 'verde',
    tipoConteudo: 'card_texto',
    recomendacaoUso: 'Gera leads imediatos ao canalizar motoristas e compradores para seu grupo ou canal no WhatsApp.',
  },
  {
    id: 'preset-banner-grafico-imagem',
    badge: 'Banner 100% Imagem · Full Width',
    nomeAnunciante: 'Arte Gráfica Promocional',
    categoria: 'outro',
    titulo: 'Banner Publicitário Gráfico (Apenas Imagem)',
    subtitulo: '',
    ctaTexto: 'Acessar Link',
    destinoUrl: 'https://wa.me/5511999999999?text=Ola,%20vi%20o%20banner%20no%20portal%20Caminhoes%20a%20Venda',
    imagemUrl: '/assets/banners/anuncie_aqui_pecas.jpg',
    temaCor: 'azul',
    tipoConteudo: 'apenas_imagem',
    recomendacaoUso: 'Exibe a arte completa em tela cheia sem textos por cima. Ideal para artes feitas no Canva, Photoshop ou IA com link direto para WhatsApp ou site parceiro.',
  },
  {
    id: 'preset-financiamento-pesado',
    badge: 'Crédito & Financiamento',
    nomeAnunciante: 'Crédito Pesado · Financiamentos',
    categoria: 'financiadora',
    titulo: 'Financiamento de Caminhões com 1ª Parcela em até 90 Dias',
    subtitulo: 'Condições especiais para motoristas autônomos e frotistas. Simule sem burocracia com as menores taxas do mercado.',
    ctaTexto: 'Simular Financiamento',
    destinoUrl: '/contato',
    imagemUrl: '/assets/banners/anuncie_aqui_financiamento.jpg',
    temaCor: 'verde',
    tipoConteudo: 'card_texto',
    recomendacaoUso: 'Excelente para parcerias com bancos, cooperativas de crédito e correspondentes bancários.',
  },
  {
    id: 'preset-pecas-implementos',
    badge: 'Peças & Oficinas',
    nomeAnunciante: 'Rede Diesel Peças & Implementos',
    categoria: 'pecas_servicos',
    titulo: 'Peças Genuínas, Implementos e Pneus com Entrega para Todo o País',
    subtitulo: 'A maior rede de peças pesadas, semi-reboques e manutenção com garantia de fábrica e entrega rápida.',
    ctaTexto: 'Conferir Catálogo',
    destinoUrl: '/caminhoes?categoria=pecas',
    imagemUrl: '/assets/banners/anuncie_aqui_pecas.jpg',
    temaCor: 'escuro',
    tipoConteudo: 'card_texto',
    recomendacaoUso: 'Perfeito para distribuidoras de autopeças, recapagens de pneus e fabricantes de implementos.',
  },
  {
    id: 'preset-consorcio-rodoviario',
    badge: 'Consórcio & Frotas',
    nomeAnunciante: 'Consórcio Nacional Rodoviário',
    categoria: 'consorcio',
    titulo: 'Cartas de Crédito Contempladas para Renovar sua Frota sem Juros',
    subtitulo: 'Planeje a compra do cavalo mecânico ou carreta com parcelas reduzidas e suporte de especialistas.',
    ctaTexto: 'Consultar Cartas',
    destinoUrl: '/contato',
    imagemUrl: '/assets/banners/anuncie_aqui_financiamento.jpg',
    temaCor: 'dourado',
    tipoConteudo: 'card_texto',
    recomendacaoUso: 'Gera alto interesse entre motoristas autônomos e pequenas frotas buscando expansão.',
  },
];

export const DEFAULT_ADSENSE_SETTINGS: AdSenseSettings = {
  habilitado: false,
  publisherId: '',
  autoAds: false,
  modoPreviewAdmin: true,
  respeitarCookies: false,
  bloquearAnunciosEmDestaqueVip: true,
  slots: [
    {
      id: 'slot-infeed-principal',
      nome: 'Banner In-Feed Catálogo',
      slotId: '',
      placement: 'listings_in_feed',
      formato: 'auto',
      layoutKey: '',
      fullWidthResponsive: true,
      ativo: true,
      ordem: 1,
      intervaloCards: 4,
      maxPorPagina: 3,
      rotuloPatrocinado: 'Publicidade',
      categoriasAlvo: [],
    },
    {
      id: 'slot-listings-topo',
      nome: 'Leaderboard Topo Listagem',
      slotId: '',
      placement: 'listings_top',
      formato: 'horizontal',
      layoutKey: '',
      fullWidthResponsive: true,
      ativo: false,
      ordem: 2,
      intervaloCards: 4,
      maxPorPagina: 1,
      rotuloPatrocinado: 'Publicidade',
      categoriasAlvo: [],
    },
    {
      id: 'slot-home-destaques',
      nome: 'Banner Home Pós-Destaques',
      slotId: '',
      placement: 'home_between_sections',
      formato: 'auto',
      layoutKey: '',
      fullWidthResponsive: true,
      ativo: false,
      ordem: 3,
      intervaloCards: 4,
      maxPorPagina: 1,
      rotuloPatrocinado: 'Publicidade',
      categoriasAlvo: [],
    },
    {
      id: 'slot-detail-anuncio',
      nome: 'Banner Página do Anúncio',
      slotId: '',
      placement: 'listing_detail',
      formato: 'horizontal',
      layoutKey: '',
      fullWidthResponsive: true,
      ativo: true,
      ordem: 4,
      intervaloCards: 4,
      maxPorPagina: 1,
      rotuloPatrocinado: 'Publicidade',
      categoriasAlvo: [],
    },
  ],
  directSponsors: [],
};

export function normalizePublisherId(raw: string): string {
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return '';
  if (/^\d{10,20}$/.test(trimmed)) {
    return `ca-pub-${trimmed}`;
  }
  if (/^pub-\d{10,20}$/.test(trimmed)) {
    return `ca-${trimmed}`;
  }
  return trimmed;
}

export function isValidPublisherId(raw: string): boolean {
  return ADSENSE_PUBLISHER_REGEX.test(raw.trim());
}

export function isValidAdSlotId(raw: string): boolean {
  return ADSENSE_SLOT_ID_REGEX.test(raw.trim());
}

export function isValidLayoutKey(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  return ADSENSE_LAYOUT_KEY_REGEX.test(trimmed);
}

export function buildAdSenseScriptUrl(publisherId: string): string | null {
  const normalized = normalizePublisherId(publisherId);
  if (!isValidPublisherId(normalized)) return null;
  return `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(normalized)}`;
}

export function generateAdSenseHeadSnippet(publisherId: string): string {
  const normalized = normalizePublisherId(publisherId) || 'ca-pub-0000000000000000';
  return `<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${normalized}" crossorigin="anonymous"></script>`;
}

export function generateAdsTxtSnippet(publisherId: string): string | null {
  const normalized = normalizePublisherId(publisherId);
  if (!isValidPublisherId(normalized)) return null;
  const pubOnly = normalized.replace(/^ca-/, '');
  return `google.com, ${pubOnly}, DIRECT, f08c47fec0942fa0`;
}

function clampInteger(value: unknown, min: number, max: number, fallback: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.round(num)));
}

const VALID_PLACEMENTS = new Set<AdSensePlacement>([
  'listings_in_feed',
  'listings_top',
  'home_between_sections',
  'listing_detail',
]);

const VALID_FORMATS = new Set<AdSenseFormat>(['auto', 'fluid', 'horizontal', 'rectangle']);

const VALID_VEHICLE_CATEGORIES = new Set<CategoriaVeiculo>([
  'caminhoes',
  'carretas',
  'implementos',
  'maquinas',
  'pecas',
]);

export function sanitizeTargetCategories(raw: unknown): CategoriaVeiculo[] {
  if (!Array.isArray(raw)) return [];
  const unique = new Set<CategoriaVeiculo>();
  for (const item of raw) {
    if (typeof item === 'string' && VALID_VEHICLE_CATEGORIES.has(item as CategoriaVeiculo)) {
      unique.add(item as CategoriaVeiculo);
    }
  }
  return Array.from(unique);
}

export function sanitizeTargetPriceRange(
  rawMin: unknown,
  rawMax: unknown,
  entityLabel: string
): { ok: true; precoMin?: number; precoMax?: number } | { ok: false; error: string } {
  const parseOptionalPrice = (val: unknown): number | undefined => {
    if (val === undefined || val === null || val === '') return undefined;
    const n = Number(val);
    if (!Number.isFinite(n) || n <= 0) return undefined;
    return Math.min(100_000_000, Math.round(n));
  };

  const precoMin = parseOptionalPrice(rawMin);
  const precoMax = parseOptionalPrice(rawMax);

  if (precoMin !== undefined && precoMax !== undefined && precoMin > precoMax) {
    return {
      ok: false,
      error: `Faixa de preço inválida para "${entityLabel}": o preço máximo deve ser maior ou igual ao mínimo.`,
    };
  }
  return { ok: true, precoMin, precoMax };
}

export function validateAdSenseSlot(
  raw: unknown,
  fallbackIndex = 0
): { ok: true; value: AdSenseSlotConfig } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Dados do slot publicitário inválidos.' };
  }
  const obj = raw as Record<string, unknown>;

  const rawId =
    typeof obj.id === 'string' && /^[a-zA-Z0-9_-]{3,64}$/.test(obj.id.trim())
      ? obj.id.trim()
      : `slot-${Date.now()}-${fallbackIndex + 1}`;

  const nome = typeof obj.nome === 'string' ? obj.nome.trim().slice(0, 80) : '';
  if (nome.length < 2) {
    return { ok: false, error: 'Informe um nome com pelo menos 2 caracteres para o slot.' };
  }

  const slotId = typeof obj.slotId === 'string' ? obj.slotId.trim() : '';
  if (slotId && !isValidAdSlotId(slotId)) {
    return {
      ok: false,
      error: `ID do slot "${nome}" inválido. Use apenas números (6 a 15 dígitos) fornecidos pelo Google AdSense.`,
    };
  }

  const placement = VALID_PLACEMENTS.has(obj.placement as AdSensePlacement)
    ? (obj.placement as AdSensePlacement)
    : 'listings_in_feed';

  const formato = VALID_FORMATS.has(obj.formato as AdSenseFormat)
    ? (obj.formato as AdSenseFormat)
    : 'auto';

  const layoutKey = typeof obj.layoutKey === 'string' ? obj.layoutKey.trim() : '';
  if (layoutKey && !isValidLayoutKey(layoutKey)) {
    return {
      ok: false,
      error: `Layout key do slot "${nome}" contém caracteres inválidos.`,
    };
  }

  const rotuloRaw =
    typeof obj.rotuloPatrocinado === 'string' ? obj.rotuloPatrocinado.trim().slice(0, 32) : '';

  const categoriasAlvo = sanitizeTargetCategories(obj.categoriasAlvo);
  const priceRange = sanitizeTargetPriceRange(obj.precoMin, obj.precoMax, nome);
  if (!priceRange.ok) {
    return priceRange;
  }

  return {
    ok: true,
    value: {
      id: rawId,
      nome,
      slotId,
      placement,
      formato,
      layoutKey,
      fullWidthResponsive: obj.fullWidthResponsive !== false,
      ativo: Boolean(obj.ativo),
      ordem: clampInteger(obj.ordem, 1, 99, fallbackIndex + 1),
      intervaloCards: clampInteger(obj.intervaloCards, 2, 24, 4),
      maxPorPagina: clampInteger(obj.maxPorPagina, 1, 6, 3),
      rotuloPatrocinado: rotuloRaw || 'Publicidade',
      categoriasAlvo,
      precoMin: priceRange.precoMin,
      precoMax: priceRange.precoMax,
      updated_at: new Date().toISOString(),
    },
  };
}

const VALID_SPONSOR_CATEGORIES = new Set<DirectSponsorCategory>([
  'seguradora',
  'consorcio',
  'financiadora',
  'revenda',
  'pecas_servicos',
  'outro',
]);

const VALID_SPONSOR_PLACEMENTS = new Set<DirectSponsorPlacement>([
  'all',
  'listings_in_feed',
  'listings_top',
  'home_between_sections',
  'listing_detail',
]);

const VALID_SPONSOR_MODES = new Set<DirectSponsorMode>(['fallback_only', 'priority_direct']);
const VALID_SPONSOR_THEMES = new Set<DirectSponsorBanner['temaCor']>([
  'azul',
  'verde',
  'dourado',
  'escuro',
]);

export function isWhatsAppUrl(url?: string): boolean {
  if (!url) return false;
  const trimmed = url.trim().toLowerCase();
  return (
    trimmed.includes('chat.whatsapp.com') ||
    trimmed.includes('wa.me') ||
    trimmed.includes('api.whatsapp.com') ||
    trimmed.startsWith('whatsapp://')
  );
}

export function isWhatsAppGroupUrl(url?: string): boolean {
  if (!url) return false;
  const trimmed = url.trim().toLowerCase();
  return trimmed.includes('chat.whatsapp.com');
}

export type SponsorLinkClassification =
  | 'whatsapp_group'
  | 'whatsapp_direct'
  | 'external'
  | 'internal'
  | 'none';

export function classifyDestinationUrl(url?: string): SponsorLinkClassification {
  if (!url || !url.trim()) return 'none';
  const trimmed = url.trim().toLowerCase();
  if (trimmed.includes('chat.whatsapp.com')) return 'whatsapp_group';
  if (
    trimmed.includes('wa.me') ||
    trimmed.includes('api.whatsapp.com') ||
    trimmed.startsWith('whatsapp://')
  ) {
    return 'whatsapp_direct';
  }
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return 'internal';
  return 'external';
}

export function sanitizeSponsorDestinationUrl(
  raw: unknown,
  allowEmpty = false
): { ok: true; url: string } | { ok: false; error: string } {
  if (raw === undefined || raw === null) {
    if (allowEmpty) return { ok: true, url: '' };
    return { ok: false, error: 'Informe o link de destino do patrocinador.' };
  }
  if (typeof raw !== 'string') {
    if (allowEmpty) return { ok: true, url: '' };
    return { ok: false, error: 'Informe o link de destino do patrocinador.' };
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    if (allowEmpty) return { ok: true, url: '' };
    return { ok: false, error: 'Informe o link de destino do patrocinador.' };
  }
  if (trimmed.length > 500) {
    return { ok: false, error: 'Link de destino muito longo (máximo 500 caracteres).' };
  }

  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('data:') ||
    lower.startsWith('vbscript:') ||
    lower.startsWith('file:') ||
    lower.startsWith('blob:')
  ) {
    return {
      ok: false,
      error: 'Protocolo de link não permitido. Use https://, link do WhatsApp ou rota interna (/...).',
    };
  }

  // Allow safe internal portal routes
  if (trimmed.startsWith('/') && !trimmed.startsWith('//') && !trimmed.includes('\\')) {
    return { ok: true, url: trimmed };
  }

  // Direct whatsapp:// protocol if used by app
  if (lower.startsWith('whatsapp://')) {
    return { ok: true, url: trimmed };
  }

  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return { ok: false, error: 'Apenas links HTTP ou HTTPS são permitidos.' };
    }
    const host = parsed.hostname.toLowerCase();
    if (
      !host ||
      !host.includes('.') ||
      host === 'localhost' ||
      /^127\.|^10\.|^192\.168\.|^169\.254\./.test(host)
    ) {
      return { ok: false, error: 'Informe um domínio público válido para o link do patrocinador.' };
    }
    return { ok: true, url: parsed.toString() };
  } catch {
    return { ok: false, error: 'URL de destino inválida.' };
  }
}

export function sanitizeSponsorImageUrl(
  raw: unknown
): { ok: true; url?: string } | { ok: false; error: string } {
  if (raw === undefined || raw === null) return { ok: true, url: undefined };
  if (typeof raw !== 'string') return { ok: false, error: 'Imagem do banner inválida.' };
  const trimmed = raw.trim();
  if (!trimmed) return { ok: true, url: undefined };

  if (trimmed.startsWith('/') && !trimmed.startsWith('//') && !trimmed.includes('\\')) {
    return { ok: true, url: trimmed };
  }

  if (/^data:image\/(?:jpeg|jpg|png|webp|gif);base64,[a-zA-Z0-9+/=]+$/i.test(trimmed)) {
    if (trimmed.length > 480_000) {
      return {
        ok: false,
        error: 'A imagem enviada é muito grande. Use um banner otimizado de até 350 KB.',
      };
    }
    return { ok: true, url: trimmed };
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return { ok: false, error: 'Use uma URL HTTPS ou envie uma imagem JPG/PNG/WebP.' };
    }
    return { ok: true, url: parsed.toString() };
  } catch {
    return { ok: false, error: 'URL de imagem do banner inválida.' };
  }
}

export function validateDirectSponsorBanner(
  raw: unknown,
  fallbackIndex = 0
): { ok: true; value: DirectSponsorBanner } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Dados do patrocinador direto inválidos.' };
  }
  const obj = raw as Record<string, unknown>;

  const id =
    typeof obj.id === 'string' && /^[a-zA-Z0-9_-]{3,64}$/.test(obj.id.trim())
      ? obj.id.trim()
      : `sponsor-${Date.now()}-${fallbackIndex + 1}`;

  const tipoConteudo: DirectSponsorContentType =
    obj.tipoConteudo === 'apenas_imagem' ? 'apenas_imagem' : 'card_texto';

  const nomeAnunciante =
    typeof obj.nomeAnunciante === 'string' ? obj.nomeAnunciante.trim().slice(0, 80) : '';
  if (nomeAnunciante.length < 2) {
    return { ok: false, error: 'Informe o nome do anunciante/parceiro (mínimo 2 caracteres).' };
  }

  const imgCheck = sanitizeSponsorImageUrl(obj.imagemUrl);
  if (!imgCheck.ok) {
    return imgCheck;
  }
  if (tipoConteudo === 'apenas_imagem' && !imgCheck.url) {
    return {
      ok: false,
      error: 'Para criar um banner no modo "Apenas Imagem", selecione ou envie a imagem da arte publicitária.',
    };
  }

  let titulo = typeof obj.titulo === 'string' ? obj.titulo.trim().slice(0, 110) : '';
  if (tipoConteudo === 'apenas_imagem') {
    if (!titulo) {
      titulo = nomeAnunciante || 'Banner Promocional';
    }
  } else if (titulo.length < 4) {
    return { ok: false, error: 'Informe um título chamativo para o banner (mínimo 4 caracteres).' };
  }

  const subtitulo =
    typeof obj.subtitulo === 'string' && obj.subtitulo.trim()
      ? obj.subtitulo.trim().slice(0, 180)
      : undefined;

  const ctaRaw = typeof obj.ctaTexto === 'string' ? obj.ctaTexto.trim().slice(0, 32) : '';
  const ctaTexto = ctaRaw || (tipoConteudo === 'apenas_imagem' ? 'Acessar' : 'Saiba Mais');

  const allowEmptyDest =
    tipoConteudo === 'apenas_imagem' && (!obj.destinoUrl || String(obj.destinoUrl).trim() === '');
  const destCheck = sanitizeSponsorDestinationUrl(obj.destinoUrl, allowEmptyDest);
  if (!destCheck.ok) {
    return destCheck;
  }

  const categoria = VALID_SPONSOR_CATEGORIES.has(obj.categoria as DirectSponsorCategory)
    ? (obj.categoria as DirectSponsorCategory)
    : 'financiadora';

  const placement = VALID_SPONSOR_PLACEMENTS.has(obj.placement as DirectSponsorPlacement)
    ? (obj.placement as DirectSponsorPlacement)
    : 'all';

  const modoExibicao = VALID_SPONSOR_MODES.has(obj.modoExibicao as DirectSponsorMode)
    ? (obj.modoExibicao as DirectSponsorMode)
    : 'fallback_only';

  const temaCor = VALID_SPONSOR_THEMES.has(obj.temaCor as DirectSponsorBanner['temaCor'])
    ? (obj.temaCor as DirectSponsorBanner['temaCor'])
    : 'azul';

  const dataInicio =
    typeof obj.dataInicio === 'string' && ISO_DATE_REGEX.test(obj.dataInicio.trim())
      ? obj.dataInicio.trim()
      : undefined;
  const dataFim =
    typeof obj.dataFim === 'string' && ISO_DATE_REGEX.test(obj.dataFim.trim())
      ? obj.dataFim.trim()
      : undefined;

  if (dataInicio && dataFim && dataInicio > dataFim) {
    return {
      ok: false,
      error: `Período inválido para "${nomeAnunciante}": a data final deve ser igual ou posterior à data inicial.`,
    };
  }

  const categoriasAlvo = sanitizeTargetCategories(obj.categoriasAlvo);
  const priceRange = sanitizeTargetPriceRange(obj.precoMin, obj.precoMax, nomeAnunciante);
  if (!priceRange.ok) {
    return priceRange;
  }

  return {
    ok: true,
    value: {
      id,
      nomeAnunciante,
      categoria,
      titulo,
      subtitulo,
      ctaTexto,
      destinoUrl: destCheck.url,
      imagemUrl: imgCheck.url,
      placement,
      modoExibicao,
      prioridade: clampInteger(obj.prioridade, 1, 99, fallbackIndex + 1),
      temaCor,
      tipoConteudo,
      ativo: Boolean(obj.ativo),
      categoriasAlvo,
      precoMin: priceRange.precoMin,
      precoMax: priceRange.precoMax,
      dataInicio,
      dataFim,
      impressoes: clampInteger(obj.impressoes, 0, 100_000_000, 0),
      cliques: clampInteger(obj.cliques, 0, 100_000_000, 0),
      updated_at: new Date().toISOString(),
    },
  };
}

export function isSponsorWithinSchedule(
  sponsor: DirectSponsorBanner,
  now: Date = new Date()
): boolean {
  const today = now.toISOString().slice(0, 10);
  if (sponsor.dataInicio && today < sponsor.dataInicio) return false;
  if (sponsor.dataFim && today > sponsor.dataFim) return false;
  return true;
}

export function isVipAdFreeProtected(
  settings: AdSenseSettings,
  context?: AdTargetingContext
): boolean {
  return Boolean(settings.bloquearAnunciosEmDestaqueVip !== false && context?.isVipAdFree);
}

export function isTruckVipAdFree(
  truck: Pick<TruckItem, 'destaque' | 'user_id'>,
  vipUserIds: readonly string[] = []
): boolean {
  if (truck.destaque) return true;
  return Boolean(truck.user_id && vipUserIds.includes(truck.user_id));
}

export function matchesCategoryAndPriceTargeting(
  rule: { categoriasAlvo?: CategoriaVeiculo[]; precoMin?: number; precoMax?: number },
  context?: AdTargetingContext
): { matched: boolean; specificity: number } {
  let specificity = 0;

  const targetCategories = Array.isArray(rule.categoriasAlvo) ? rule.categoriasAlvo : [];
  const activeCategory =
    context?.categoria && context.categoria !== 'todos' ? context.categoria : undefined;

  if (targetCategories.length > 0) {
    if (!activeCategory || !targetCategories.includes(activeCategory)) {
      return { matched: false, specificity: 0 };
    }
    specificity += 2;
  }

  const hasPriceRule =
    (typeof rule.precoMin === 'number' && rule.precoMin > 0) ||
    (typeof rule.precoMax === 'number' && rule.precoMax > 0);

  if (hasPriceRule) {
    const ruleMin = typeof rule.precoMin === 'number' && rule.precoMin > 0 ? rule.precoMin : 0;
    const ruleMax =
      typeof rule.precoMax === 'number' && rule.precoMax > 0 ? rule.precoMax : Number.POSITIVE_INFINITY;

    const refPrice =
      typeof context?.precoReferencia === 'number' && context.precoReferencia > 0
        ? context.precoReferencia
        : undefined;
    const filterMin =
      typeof context?.precoMinFiltro === 'number' && context.precoMinFiltro > 0
        ? context.precoMinFiltro
        : undefined;
    const filterMax =
      typeof context?.precoMaxFiltro === 'number' && context.precoMaxFiltro > 0
        ? context.precoMaxFiltro
        : undefined;

    if (refPrice !== undefined) {
      if (refPrice < ruleMin || refPrice > ruleMax) {
        return { matched: false, specificity: 0 };
      }
      specificity += 1;
    } else if (filterMin !== undefined || filterMax !== undefined) {
      const ctxMin = filterMin ?? 0;
      const ctxMax = filterMax ?? Number.POSITIVE_INFINITY;
      // Overlap check between [ctxMin, ctxMax] and [ruleMin, ruleMax]
      if (ctxMax < ruleMin || ctxMin > ruleMax) {
        return { matched: false, specificity: 0 };
      }
      specificity += 1;
    } else {
      // Price-segmented banners only trigger when a matching price context is active
      return { matched: false, specificity: 0 };
    }
  }

  return { matched: true, specificity };
}

export function getEligibleDirectSponsors(
  settings: AdSenseSettings,
  placement: AdSensePlacement,
  modeFilter?: DirectSponsorMode,
  now: Date = new Date(),
  context?: AdTargetingContext
): DirectSponsorBanner[] {
  if (isVipAdFreeProtected(settings, context)) return [];

  const list = Array.isArray(settings.directSponsors) ? settings.directSponsors : [];
  return list
    .map((sponsor) => {
      if (!sponsor.ativo) return null;
      if (sponsor.placement !== 'all' && sponsor.placement !== placement) return null;
      if (modeFilter && sponsor.modoExibicao !== modeFilter) return null;
      if (!isSponsorWithinSchedule(sponsor, now)) return null;
      const targeting = matchesCategoryAndPriceTargeting(sponsor, context);
      if (!targeting.matched) return null;
      return { sponsor, specificity: targeting.specificity };
    })
    .filter(
      (entry): entry is { sponsor: DirectSponsorBanner; specificity: number } => entry !== null
    )
    .sort((a, b) => {
      if (b.specificity !== a.specificity) return b.specificity - a.specificity;
      return a.sponsor.prioridade - b.sponsor.prioridade;
    })
    .map((entry) => entry.sponsor);
}

export function selectDirectSponsorForSlot(
  settings: AdSenseSettings,
  placement: AdSensePlacement,
  occurrenceIndex = 1,
  modeFilter?: DirectSponsorMode,
  now: Date = new Date(),
  context?: AdTargetingContext
): DirectSponsorBanner | null {
  const eligible = getEligibleDirectSponsors(settings, placement, modeFilter, now, context);
  if (eligible.length === 0) return null;
  const idx = Math.abs(Math.max(1, occurrenceIndex) - 1) % eligible.length;
  return eligible[idx];
}

export function validateAdSenseSettings(
  raw: unknown
): { ok: true; value: AdSenseSettings } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Configuração do Google AdSense inválida.' };
  }
  const obj = raw as Record<string, unknown>;
  const habilitado = Boolean(obj.habilitado);
  const autoAds = Boolean(obj.autoAds);
  const modoPreviewAdmin = Boolean(obj.modoPreviewAdmin);
  const respeitarCookies = Boolean(obj.respeitarCookies);
  const bloquearAnunciosEmDestaqueVip = obj.bloquearAnunciosEmDestaqueVip !== false;

  const rawPublisher = typeof obj.publisherId === 'string' ? obj.publisherId : '';
  const publisherId = normalizePublisherId(rawPublisher);

  if (publisherId && !isValidPublisherId(publisherId)) {
    return {
      ok: false,
      error: 'Publisher ID inválido. Use o formato oficial ca-pub-XXXXXXXXXXXXXXXX.',
    };
  }

  const rawSponsors = Array.isArray(obj.directSponsors) ? obj.directSponsors.slice(0, 30) : [];
  const directSponsors: DirectSponsorBanner[] = [];
  const seenSponsorIds = new Set<string>();

  for (let i = 0; i < rawSponsors.length; i++) {
    const validatedSponsor = validateDirectSponsorBanner(rawSponsors[i], i);
    if (!validatedSponsor.ok) {
      return validatedSponsor;
    }
    if (!seenSponsorIds.has(validatedSponsor.value.id)) {
      seenSponsorIds.add(validatedSponsor.value.id);
      directSponsors.push(validatedSponsor.value);
    }
  }
  directSponsors.sort((a, b) => a.prioridade - b.prioridade);

  const hasActiveSponsor = directSponsors.some((s) => s.ativo);

  if (habilitado && !modoPreviewAdmin && !isValidPublisherId(publisherId) && !hasActiveSponsor) {
    return {
      ok: false,
      error:
        'Informe um Publisher ID válido (ca-pub-...), ative o Modo Prévia ou cadastre ao menos 1 Patrocinador Direto ativo.',
    };
  }

  const rawSlots = Array.isArray(obj.slots) ? obj.slots.slice(0, 20) : [];
  const slots: AdSenseSlotConfig[] = [];
  const seenIds = new Set<string>();

  for (let i = 0; i < rawSlots.length; i++) {
    const validated = validateAdSenseSlot(rawSlots[i], i);
    if (!validated.ok) {
      return validated;
    }
    if (!seenIds.has(validated.value.id)) {
      seenIds.add(validated.value.id);
      slots.push(validated.value);
    }
  }

  slots.sort((a, b) => a.ordem - b.ordem);

  return {
    ok: true,
    value: {
      habilitado,
      publisherId,
      autoAds,
      modoPreviewAdmin,
      respeitarCookies,
      bloquearAnunciosEmDestaqueVip,
      slots,
      directSponsors,
      updated_at: new Date().toISOString(),
    },
  };
}

export function canRenderSlot(
  slot: AdSenseSlotConfig,
  settings: AdSenseSettings,
  context?: AdTargetingContext
): boolean {
  if (!settings.habilitado || !slot.ativo) return false;
  if (isVipAdFreeProtected(settings, context)) return false;
  if (!matchesCategoryAndPriceTargeting(slot, context).matched) return false;
  if (settings.modoPreviewAdmin) return true;
  if (getEligibleDirectSponsors(settings, slot.placement, undefined, new Date(), context).length > 0) {
    return true;
  }
  return isValidPublisherId(settings.publisherId) && isValidAdSlotId(slot.slotId);
}

export function getActiveSlotsByPlacement(
  settings: AdSenseSettings,
  placement: AdSensePlacement,
  context?: AdTargetingContext
): AdSenseSlotConfig[] {
  if (!settings.habilitado) return [];
  if (isVipAdFreeProtected(settings, context)) return [];
  return settings.slots
    .map((slot) => {
      if (slot.placement !== placement) return null;
      if (!canRenderSlot(slot, settings, context)) return null;
      const targeting = matchesCategoryAndPriceTargeting(slot, context);
      return { slot, specificity: targeting.specificity };
    })
    .filter((entry): entry is { slot: AdSenseSlotConfig; specificity: number } => entry !== null)
    .sort((a, b) => {
      if (b.specificity !== a.specificity) return b.specificity - a.specificity;
      return a.slot.ordem - b.slot.ordem;
    })
    .map((entry) => entry.slot);
}

export type ListingsFeedEntry<T> =
  | { type: 'item'; item: T; itemIndex: number; key: string }
  | { type: 'ad'; slot: AdSenseSlotConfig; occurrenceIndex: number; key: string };

/**
 * Interleaves active `listings_in_feed` Google AdSense slots between truck listings
 * without mutating the original array, respecting category/price targeting and VIP blocks.
 */
export function buildListingsFeedWithAds<T extends { id: string }>(
  items: readonly T[],
  settings: AdSenseSettings,
  context?: AdTargetingContext
): ListingsFeedEntry<T>[] {
  const baseEntries: ListingsFeedEntry<T>[] = items.map((item, idx) => ({
    type: 'item',
    item,
    itemIndex: idx,
    key: `item-${item.id}`,
  }));

  if (items.length === 0) return baseEntries;
  if (isVipAdFreeProtected(settings, context)) return baseEntries;

  const activeInFeedSlots = getActiveSlotsByPlacement(settings, 'listings_in_feed', context);
  if (activeInFeedSlots.length === 0) return baseEntries;

  const primaryInterval = Math.max(2, activeInFeedSlots[0].intervaloCards || 4);
  const slotUsageCount = new Map<string, number>();
  const globalMaxAds = activeInFeedSlots.reduce(
    (sum, s) => sum + Math.max(1, s.maxPorPagina || 1),
    0
  );

  const result: ListingsFeedEntry<T>[] = [];
  let insertedTotal = 0;
  let rotationCursor = 0;

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    result.push({
      type: 'item',
      item,
      itemIndex: i,
      key: `item-${item.id}`,
    });

    const cardsShown = i + 1;
    const hasMoreItemsAfter = i < items.length - 1;
    if (
      insertedTotal < globalMaxAds &&
      cardsShown % primaryInterval === 0 &&
      (hasMoreItemsAfter || cardsShown === primaryInterval)
    ) {
      let chosenSlot: AdSenseSlotConfig | null = null;
      for (let attempt = 0; attempt < activeInFeedSlots.length; attempt++) {
        const candidate = activeInFeedSlots[(rotationCursor + attempt) % activeInFeedSlots.length];
        const used = slotUsageCount.get(candidate.id) || 0;
        if (used < Math.max(1, candidate.maxPorPagina || 1)) {
          chosenSlot = candidate;
          rotationCursor = (rotationCursor + attempt + 1) % activeInFeedSlots.length;
          break;
        }
      }

      if (chosenSlot) {
        const occurrenceIndex = (slotUsageCount.get(chosenSlot.id) || 0) + 1;
        slotUsageCount.set(chosenSlot.id, occurrenceIndex);
        insertedTotal += 1;
        result.push({
          type: 'ad',
          slot: chosenSlot,
          occurrenceIndex,
          key: `ad-${chosenSlot.id}-${occurrenceIndex}-${cardsShown}`,
        });
      }
    }
  }

  return result;
}
