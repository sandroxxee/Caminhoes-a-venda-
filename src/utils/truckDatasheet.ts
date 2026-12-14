import QRCode from 'qrcode';
import type { PartnerStore, TruckItem, UserProfile } from '../types';
import { formatCurrencyBRL } from './bankValuation';
import { getEffectiveNegotiationStatus } from './truckEdit';

export type DatasheetFontFamily = 'site' | 'helvetica' | 'times' | 'courier';
export type DatasheetFontScale = 'compacta' | 'padrao' | 'grande';
export type DatasheetTitleCase = 'normal' | 'maiusculas';
export type DatasheetThemeMode = 'claro' | 'escuro';
export type DatasheetLayoutStyle = 'oferta' | 'classico' | 'vitrine' | 'oportunidade3d';

export type DatasheetIconName =
  | 'truck'
  | 'truckFront'
  | 'engine'
  | 'axle'
  | 'clipboardCheck'
  | 'steeringWheel'
  | 'suspension'
  | 'info'
  | 'handshake'
  | 'whatsapp'
  | 'calendar'
  | 'gauge'
  | 'box'
  | 'cog'
  | 'zap'
  | 'sliders'
  | 'fuel'
  | 'palette'
  | 'tag'
  | 'mapPin'
  | 'phone'
  | 'shieldCheck'
  | 'star'
  | 'fileText'
  | 'user'
  | 'check'
  | 'camera'
  | 'trendingDown'
  | 'building'
  | 'scale'
  | 'creditCard'
  | 'award'
  | 'mail';

export interface DatasheetSpecItem {
  icon: DatasheetIconName;
  label: string;
  value: string;
}

export interface DatasheetBadgeItem {
  icon: DatasheetIconName;
  label: string;
  tone: 'blue' | 'emerald' | 'amber' | 'slate';
}

export interface DatasheetTypographyConfig {
  fontFamily: DatasheetFontFamily;
  fontScale: DatasheetFontScale;
  titleCase: DatasheetTitleCase;
  themeMode: DatasheetThemeMode;
}

export interface DatasheetFontPreset {
  id: DatasheetFontFamily;
  label: string;
  shortLabel: string;
  description: string;
  previewCssClass: string;
  previewDisplayClass: string;
}

export const DATASHEET_FONT_PRESETS: readonly DatasheetFontPreset[] = [
  {
    id: 'site',
    label: 'Padrão do Site (Outfit + Jakarta)',
    shortLabel: 'Site',
    description: 'Mesmas fontes oficiais do portal Caminhões à Venda',
    previewCssClass: 'font-sans',
    previewDisplayClass: 'font-display',
  },
  {
    id: 'helvetica',
    label: 'Moderna (Sans)',
    shortLabel: 'Sans',
    description: 'Fonte limpa padrão PDF — leve e universal',
    previewCssClass: 'font-sans',
    previewDisplayClass: 'font-sans',
  },
  {
    id: 'times',
    label: 'Clássica (Serif)',
    shortLabel: 'Serif',
    description: 'Formal e editorial — ideal para propostas impressas',
    previewCssClass: 'font-serif',
    previewDisplayClass: 'font-serif',
  },
  {
    id: 'courier',
    label: 'Técnica (Mono)',
    shortLabel: 'Mono',
    description: 'Estilo ficha técnica e engenharia',
    previewCssClass: 'font-mono',
    previewDisplayClass: 'font-mono',
  },
];

export const DATASHEET_FONT_SCALES: Record<
  DatasheetFontScale,
  { label: string; multiplier: number; previewTextClass: string }
> = {
  compacta: { label: 'Compacta', multiplier: 0.92, previewTextClass: 'text-[10px]' },
  padrao: { label: 'Padrão', multiplier: 1.0, previewTextClass: 'text-[11px]' },
  grande: { label: 'Grande', multiplier: 1.1, previewTextClass: 'text-xs' },
};

export interface TruckDatasheetOptions {
  baseUrl?: string;
  includeGallery?: boolean;
  maxExtraPhotos?: number;
  includePrice?: boolean;
  /**
   * Optional WhatsApp direct contact QR code (never encodes the listing URL).
   * Defaults to false so generated PDFs stay clean and link-free.
   */
  includeWhatsappQr?: boolean;
  /** @deprecated Listing link QR is no longer embedded in the PDF. */
  includeQrCode?: boolean;
  sellerName?: string;
  sellerPhone?: string;
  sellerCityUf?: string;
  customHeaderTitle?: string;
  customTitle?: string;
  customDescription?: string;
  customNotes?: string;
  selectedPhotoUrls?: string[];
  fontFamily?: DatasheetFontFamily;
  fontScale?: DatasheetFontScale;
  titleCase?: DatasheetTitleCase;
  themeMode?: DatasheetThemeMode;
  layoutStyle?: DatasheetLayoutStyle;
  /** Optional 2-line hero highlight ribbon (e.g. "Excelente estado" / "Pronto para trabalhar!"). */
  customHeroHighlightTop?: string;
  customHeroHighlightBottom?: string;
  /** Controls for "Oportunidade 3D" full-screen embossed sticker layout */
  includeYearBadge?: boolean;
  includeSpecsBadges?: boolean;
  includeOpportunityBadge?: boolean;
  includeRoundSeal?: boolean;
  stickerTopLine1?: string;
  stickerTopLine2?: string;
  stickerTopRibbon?: string;
  stickerRoundSealTop?: string;
  stickerRoundSealBottom?: string;
  stickerBrandLine?: string;
  stickerModelLine?: string;
  stickerModelTag?: string;
  stickerPill1?: string;
  stickerPill2?: string;
  stickerPill3?: string;
  stickerPill4?: string;
  stickerPriceLabel?: string;
  stickerPriceCustomValue?: string;
  stickerPriceSubline?: string;
  stickerPriceBottomTag?: string;
  stickerCtaText?: string;
  photoFilterPreset?:
    | 'natural'
    | 'vibrant'
    | 'warm_sunset'
    | 'high_contrast'
    | 'vivo_3d'
    | 'sol_estrada'
    | 'catalogo_hd';
  stageBackgroundMode?:
    | 'estudio_padrao'
    | 'vitrine_social_navy'
    | 'vitrine_moldura_3d'
    | 'tela_cheia_ajustada';
  truckZoom?: number;
  truckOffsetX?: number;
  truckOffsetY?: number;
  autoCenterTruck?: boolean;
}

export interface TruckDatasheetModel {
  listingUrl: string;
  displayUrl: string;
  filename: string;
  headerTitle: string;
  vehicleTitle: string;
  vehicleDescription: string;
  statusLabel: string;
  statusKey: 'disponivel' | 'reservado' | 'em_negociacao' | 'vendido';
  statusColor: [number, number, number];
  badges: string[];
  badgeItems: DatasheetBadgeItem[];
  orderedPhotos: string[];
  primaryPhoto: string | null;
  galleryPhotos: string[];
  fipeDiscountPercent: number | null;
  fipeSavingsAmount: number | null;
  specRows: [string, string, string, string][];
  specItems: DatasheetSpecItem[];
  ofertaSpecItems: DatasheetSpecItem[];
  universalSpecItems: DatasheetSpecItem[];
  brandMonogram: string;
  quickHighlights: DatasheetSpecItem[];
  sellerDisplayName: string;
  sellerDisplayPhone: string;
  sellerDisplayLocation: string;
  whatsappContactUrl: string | null;
  typography: DatasheetTypographyConfig;
  layoutStyle: DatasheetLayoutStyle;
}

const DEFAULT_PUBLIC_ORIGIN = 'https://caminhoesavenda.com';

const CATEGORY_LABELS: Record<string, string> = {
  caminhoes: 'Caminhões',
  carretas: 'Carretas / Implementos',
  implementos: 'Implementos Rodoviários',
  maquinas: 'Máquinas Pesadas',
  pecas: 'Peças e Acessórios',
};

const NEGOTIATION_META: Record<
  'disponivel' | 'reservado' | 'em_negociacao' | 'vendido',
  { label: string; color: [number, number, number] }
> = {
  disponivel: { label: 'DISPONÍVEL', color: [21, 128, 61] },
  reservado: { label: 'RESERVADO', color: [202, 138, 4] },
  em_negociacao: { label: 'EM NEGOCIAÇÃO', color: [2, 132, 199] },
  vendido: { label: 'VENDIDO', color: [185, 28, 28] },
};

/**
 * Cleans emojis and non-WinAnsi Unicode symbols so PDF fonts
 * never render garbled characters in Portuguese text.
 */
export function sanitizePdfText(raw?: string | null): string {
  if (!raw) return '';
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/[\u2022\u00B7]/g, '-')
    .replace(/\u00A0/g, ' ')
    // Strip surrogate pairs (emojis) & unsupported symbol blocks while preserving Latin-1 accented chars
    .replace(/[^\x09\x0A\x20-\x7E\xA1-\xFF]/g, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function applyTitleCase(text: string, mode: DatasheetTitleCase): string {
  const clean = (text || '').trim();
  if (!clean) return '';
  return mode === 'maiusculas' ? clean.toLocaleUpperCase('pt-BR') : clean;
}

export function resolveDatasheetTypography(
  options?: Pick<TruckDatasheetOptions, 'fontFamily' | 'fontScale' | 'titleCase' | 'themeMode'>
): DatasheetTypographyConfig {
  const fontFamily: DatasheetFontFamily =
    options?.fontFamily === 'helvetica' ||
    options?.fontFamily === 'times' ||
    options?.fontFamily === 'courier'
      ? options.fontFamily
      : 'site';
  const fontScale: DatasheetFontScale =
    options?.fontScale === 'compacta' || options?.fontScale === 'grande'
      ? options.fontScale
      : 'padrao';
  const titleCase: DatasheetTitleCase =
    options?.titleCase === 'maiusculas' ? 'maiusculas' : 'normal';
  const themeMode: DatasheetThemeMode =
    options?.themeMode === 'escuro' ? 'escuro' : 'claro';
  return { fontFamily, fontScale, titleCase, themeMode };
}

export function buildWhatsappContactUrl(rawPhone?: string): string | null {
  if (!rawPhone) return null;
  const digits = rawPhone.replace(/\D/g, '');
  if (digits.length < 10) return null;
  const normalized = digits.startsWith('55') && digits.length >= 12 ? digits : `55${digits}`;
  return `https://wa.me/${normalized}`;
}

export function sanitizeSlug(text: string): string {
  return (text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase()
    .slice(0, 56);
}

export function resolveSiteOrigin(baseUrl?: string): string {
  const candidate =
    (baseUrl && baseUrl.trim()) ||
    (typeof window !== 'undefined' && window.location?.origin ? window.location.origin : '') ||
    DEFAULT_PUBLIC_ORIGIN;

  if (/^https?:\/\//i.test(candidate)) {
    return candidate.replace(/\/+$/, '');
  }
  return DEFAULT_PUBLIC_ORIGIN;
}

export function buildTruckListingUrl(truckId: string, baseUrl?: string): string {
  const origin = resolveSiteOrigin(baseUrl);
  const safeId = encodeURIComponent((truckId || '').trim());
  return `${origin}/caminhoes/${safeId}`;
}

export function formatDisplayUrl(url: string): string {
  return url.replace(/^https?:\/\//i, '').replace(/\/+$/, '');
}

export function buildTruckDatasheetFilename(truck: TruckItem, customTitle?: string): string {
  const slug =
    sanitizeSlug(customTitle?.trim() || truck.titulo || `${truck.marca}-${truck.modelo}`) ||
    'veiculo';
  const idSlug = sanitizeSlug(truck.id) || 'anuncio';
  return `ficha-tecnica-${slug}-${idSlug}.pdf`;
}

export function orderTruckPhotosForDatasheet(
  truck: TruckItem,
  selectedPhotoUrls?: string[],
  maxPhotos = 5
): string[] {
  const limit = Math.max(1, Math.min(8, maxPhotos));
  const rawSorted = [...(truck.imagens || [])]
    .filter((img) => Boolean(img && typeof img.image_url === 'string' && img.image_url.trim()))
    .sort((a, b) => {
      if (a.principal !== b.principal) return a.principal ? -1 : 1;
      return (a.ordem ?? 999) - (b.ordem ?? 999);
    })
    .map((img) => img.image_url.trim());

  const sourceList =
    selectedPhotoUrls && selectedPhotoUrls.length > 0
      ? selectedPhotoUrls.map((u) => u.trim()).filter(Boolean)
      : rawSorted;

  const seen = new Set<string>();
  const unique: string[] = [];
  for (const url of sourceList) {
    if (!seen.has(url)) {
      seen.add(url);
      unique.push(url);
    }
    if (unique.length >= limit) break;
  }
  return unique;
}

export function formatWhatsappDisplay(raw?: string): string {
  if (!raw) return 'Consulte o anunciante';
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 13 && digits.startsWith('55')) {
    return `(${digits.slice(2, 4)}) ${digits.slice(4, 9)}-${digits.slice(9)}`;
  }
  if (digits.length === 12 && digits.startsWith('55')) {
    return `(${digits.slice(2, 4)}) ${digits.slice(4, 8)}-${digits.slice(8)}`;
  }
  if (digits.length === 11) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
  }
  if (digits.length === 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return raw.trim();
}

export function buildTruckDatasheetModel(
  truck: TruckItem,
  siteSettings: { phone: string; email: string },
  options: TruckDatasheetOptions = {}
): TruckDatasheetModel {
  const listingUrl = buildTruckListingUrl(truck.id, options.baseUrl);
  const displayUrl = formatDisplayUrl(listingUrl);
  const typography = resolveDatasheetTypography(options);

  const rawHeaderTitle = options.customHeaderTitle?.trim() || 'Ficha Técnica do Veículo';
  const headerTitle = applyTitleCase(rawHeaderTitle, typography.titleCase);

  const rawVehicleTitle =
    options.customTitle?.trim() || truck.titulo || `${truck.marca} ${truck.modelo}`.trim();
  const vehicleTitle = applyTitleCase(rawVehicleTitle, typography.titleCase);

  const vehicleDescription =
    (options.customDescription !== undefined ? options.customDescription : truck.descricao || '')
      .trim() ||
    'Informações fornecidas pelo anunciante. Consulte disponibilidade e agende verificação presencial diretamente com o anunciante.';

  const filename = buildTruckDatasheetFilename(truck, options.customTitle);

  const statusKey = getEffectiveNegotiationStatus(truck);
  const statusMeta = NEGOTIATION_META[statusKey] || NEGOTIATION_META.disponivel;

  const includeGallery = options.includeGallery !== false;
  const maxExtraPhotos = options.maxExtraPhotos ?? 4;
  const orderedPhotos = orderTruckPhotosForDatasheet(
    truck,
    options.selectedPhotoUrls,
    includeGallery ? 1 + maxExtraPhotos : 1
  );
  const primaryPhoto = orderedPhotos[0] || null;
  const galleryPhotos = includeGallery ? orderedPhotos.slice(1, 1 + maxExtraPhotos) : [];

  let fipeDiscountPercent: number | null = null;
  let fipeSavingsAmount: number | null = null;
  if (truck.preco_fipe && truck.preco_fipe > 0 && truck.preco > 0 && truck.preco < truck.preco_fipe) {
    fipeSavingsAmount = Math.round(truck.preco_fipe - truck.preco);
    fipeDiscountPercent = Math.round(((truck.preco_fipe - truck.preco) / truck.preco_fipe) * 100);
  }

  const badgeItems: DatasheetBadgeItem[] = [];
  if (truck.verificado) {
    badgeItems.push({ icon: 'shieldCheck', label: 'Cadastro Conferido', tone: 'blue' });
  }
  if (truck.abaixo_fipe || (fipeDiscountPercent !== null && fipeDiscountPercent >= 3)) {
    badgeItems.push({
      icon: 'trendingDown',
      label:
        fipeDiscountPercent && fipeDiscountPercent > 0
          ? `${fipeDiscountPercent}% Abaixo da FIPE`
          : 'Abaixo da FIPE',
      tone: 'emerald',
    });
  }
  if (truck.destaque) {
    badgeItems.push({ icon: 'star', label: 'Destaque', tone: 'amber' });
  }
  badgeItems.push({ icon: 'mapPin', label: `${truck.cidade}/${truck.estado}`, tone: 'slate' });

  const badges = badgeItems.map((b) => b.label);

  const categoryLabel = CATEGORY_LABELS[truck.perfil] || truck.perfil.toUpperCase();
  const hasKm = Number.isFinite(truck.quilometragem) && truck.quilometragem > 0;
  const kmDisplay = hasKm ? `${truck.quilometragem.toLocaleString('pt-BR')} km` : '';

  const specRows: [string, string, string, string][] = [
    ['Marca', truck.marca || 'Não informada', 'Modelo', truck.modelo || 'Não informado'],
    ['Ano Fab. / Mod.', `${truck.ano_fabricacao} / ${truck.ano_modelo}`, 'Quilometragem', kmDisplay],
    ['Categoria', categoryLabel, 'Carroceria', truck.carroceria || 'Não informada'],
    ['Tração', truck.tracao || 'Não informada', 'Motor / Potência', truck.motor || 'Consulte descrição'],
    ['Câmbio', truck.cambio || 'Não informado', 'Combustível', truck.combustivel || 'Diesel'],
    ['Cor', truck.cor || 'Não informada', 'Localização', `${truck.cidade}/${truck.estado}`],
  ];

  const specItems: DatasheetSpecItem[] = [
    { icon: 'truck', label: 'Marca / Modelo', value: `${truck.marca || ''} ${truck.modelo || ''}`.trim() || 'Não informado' },
    { icon: 'calendar', label: 'Ano Fab. / Mod.', value: `${truck.ano_fabricacao} / ${truck.ano_modelo}` },
    { icon: 'gauge', label: 'Quilometragem', value: kmDisplay },
    { icon: 'box', label: 'Carroceria', value: truck.carroceria || 'Não informada' },
    { icon: 'cog', label: 'Tração', value: truck.tracao || 'Não informada' },
    { icon: 'zap', label: 'Motor / Potência', value: truck.motor || 'Consulte descrição' },
    { icon: 'sliders', label: 'Câmbio', value: truck.cambio || 'Não informado' },
    { icon: 'fuel', label: 'Combustível', value: truck.combustivel || 'Diesel' },
    { icon: 'palette', label: 'Cor', value: truck.cor || 'Não informada' },
    { icon: 'tag', label: 'Categoria', value: categoryLabel },
    { icon: 'mapPin', label: 'Localização', value: `${truck.cidade}/${truck.estado}` },
    { icon: 'shieldCheck', label: 'Situação', value: statusMeta.label },
  ];

  // Smart commercial specs for the Oferta HD 3x4 grid (exact 12-card arrangement)
  const descLower = `${truck.titulo || ''} ${vehicleDescription || ''}`
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  const arCondicionadoVal = /(sem ar|nao possui ar|nao tem ar)/.test(descLower)
    ? 'Não possui'
    : /(ar condicionado|ar-condicionado|ar digital|ar gelando|climatizador|completo)/.test(descLower)
      ? 'Sim (Equipado)'
      : 'Consulte';

  const direcaoVal = /(direcao eletrica|eletro-hidraulica|eletrohidraulica)/.test(descLower)
    ? 'Eletro-hidráulica'
    : /(direcao mecanica)/.test(descLower)
      ? 'Mecânica'
      : 'Hidráulica';

  const suspensaoVal = /(suspensao a ar|suspensao pneumatica|bolsa de ar|pneumatica)/.test(descLower)
    ? 'Pneumática (Ar)'
    : /(suspensao mista)/.test(descLower)
      ? 'Mista (Mola/Ar)'
      : /(feixe de mola|molas|metalica)/.test(descLower)
        ? 'Metálica (Molas)'
        : 'Consulte';

  const ofertaSpecItems: DatasheetSpecItem[] = [
    { icon: 'truck', label: 'MARCA / MODELO', value: `${truck.marca || ''} ${truck.modelo || ''}`.trim() || 'Não informado' },
    { icon: 'calendar', label: 'ANO FAB. / MOD.', value: `${truck.ano_fabricacao} / ${truck.ano_modelo}` },
    { icon: 'engine', label: 'MOTOR / POTÊNCIA', value: truck.motor || 'Consulte' },
    { icon: 'truckFront', label: 'CATEGORIA', value: categoryLabel },
    { icon: 'axle', label: 'TRAÇÃO', value: truck.tracao || 'Consulte' },
    { icon: 'clipboardCheck', label: 'AR-CONDICIONADO', value: arCondicionadoVal },
    { icon: 'fileText', label: 'CÂMBIO', value: truck.cambio || 'Consulte' },
    { icon: 'cog', label: 'CARROCERIA', value: truck.carroceria || 'Consulte' },
    { icon: 'steeringWheel', label: 'DIREÇÃO', value: direcaoVal },
    { icon: 'fuel', label: 'COMBUSTÍVEL', value: truck.combustivel || 'Diesel' },
    { icon: 'gauge', label: 'QUILOMETRAGEM', value: kmDisplay },
    { icon: 'suspension', label: 'SUSPENSÃO', value: suspensaoVal },
  ];

  const layoutStyle: DatasheetLayoutStyle =
    options.layoutStyle === 'classico'
      ? 'classico'
      : options.layoutStyle === 'vitrine'
        ? 'vitrine'
        : options.layoutStyle === 'oportunidade3d'
          ? 'oportunidade3d'
          : 'oferta';

  // Neutral brand monogram (works cleanly for any brand without hardcoding manufacturer logos)
  const rawBrand = (truck.marca || '').trim();
  const brandMonogram = (() => {
    if (!rawBrand) return 'CV';
    const clean = rawBrand
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9\s-]/g, '')
      .trim();
    const parts = clean.split(/[\s-]+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
    return clean.slice(0, 2).toUpperCase() || 'CV';
  })();

  // Adaptive 9-spec universal grid (3x3) that fits ANY heavy vehicle configuration cleanly:
  // trucks, tractors (cavalo mecânico), trailers/carretas, implements, or heavy machinery.
  const isTrailerOrImplement =
    truck.perfil === 'carretas' || truck.perfil === 'implementos' || truck.perfil === 'pecas';
  const brandModelVal = `${truck.marca || ''} ${truck.modelo || ''}`.trim() || 'Consultar';
  const yearPairVal =
    truck.ano_fabricacao && truck.ano_modelo
      ? `${truck.ano_fabricacao} / ${truck.ano_modelo}`
      : String(truck.ano_modelo || truck.ano_fabricacao || 'Consultar');
  const cityUfVal = options.sellerCityUf?.trim() || `${truck.cidade}/${truck.estado}`;

  const universalSpecItems: DatasheetSpecItem[] = isTrailerOrImplement
    ? [
        // Col 1
        { icon: 'truck', label: 'Marca / Modelo', value: brandModelVal },
        { icon: 'calendar', label: 'Ano Fab. / Mod.', value: yearPairVal },
        { icon: 'tag', label: 'Categoria', value: categoryLabel },
        // Col 2
        { icon: 'box', label: 'Implemento / Tipo', value: truck.carroceria || 'Consultar' },
        { icon: 'axle', label: 'Configuração / Eixos', value: truck.tracao || 'Consultar' },
        { icon: 'suspension', label: 'Suspensão', value: suspensaoVal },
        // Col 3
        { icon: 'palette', label: 'Cor', value: truck.cor || 'Consultar' },
        { icon: 'mapPin', label: 'Localização', value: cityUfVal },
        { icon: 'shieldCheck', label: 'Situação', value: statusMeta.label },
      ]
    : [
        // Col 1
        { icon: 'truck', label: 'Marca / Modelo', value: brandModelVal },
        { icon: 'calendar', label: 'Ano Fab. / Mod.', value: yearPairVal },
        {
          icon: 'box',
          label: truck.carroceria && truck.carroceria !== 'Outra' ? 'Carroceria' : 'Categoria',
          value:
            truck.carroceria && truck.carroceria !== 'Outra' ? truck.carroceria : categoryLabel,
        },
        // Col 2
        { icon: 'fuel', label: 'Combustível', value: truck.combustivel || 'Diesel' },
        {
          icon: truck.tracao ? 'axle' : 'steeringWheel',
          label: truck.tracao ? 'Tração / Config.' : 'Direção',
          value: truck.tracao || direcaoVal,
        },
        { icon: 'cog', label: 'Transmissão', value: truck.cambio || 'Consultar' },
        // Col 3
        ...(hasKm
          ? [
              { icon: 'gauge' as const, label: 'Quilometragem', value: kmDisplay },
              { icon: 'engine' as const, label: 'Motor / Potência', value: truck.motor || 'Consultar' },
              {
                icon: (suspensaoVal !== 'Consulte' ? 'suspension' : 'mapPin') as DatasheetIconName,
                label: suspensaoVal !== 'Consulte' ? 'Suspensão' : 'Localização',
                value: suspensaoVal !== 'Consulte' ? suspensaoVal : cityUfVal,
              },
            ]
          : [
              { icon: 'engine' as const, label: 'Motor / Potência', value: truck.motor || 'Consultar' },
              ...(suspensaoVal !== 'Consulte'
                ? [
                    { icon: 'suspension' as const, label: 'Suspensão', value: suspensaoVal },
                    { icon: 'mapPin' as const, label: 'Localização', value: cityUfVal },
                  ]
                : [
                    { icon: 'mapPin' as const, label: 'Localização', value: cityUfVal },
                    truck.cor?.trim()
                      ? { icon: 'palette' as const, label: 'Cor', value: truck.cor.trim() }
                      : { icon: 'shieldCheck' as const, label: 'Situação', value: statusMeta.label },
                  ]),
            ]),
      ];

  const quickHighlights: DatasheetSpecItem[] = [
    { icon: 'calendar', label: 'Ano', value: `${truck.ano_fabricacao}/${truck.ano_modelo}` },
    hasKm
      ? { icon: 'gauge', label: 'Quilometragem', value: kmDisplay }
      : { icon: 'fuel', label: 'Combustível', value: truck.combustivel || 'Diesel' },
    { icon: 'zap', label: 'Motor', value: truck.motor || 'Consulte' },
    { icon: 'mapPin', label: 'Localização', value: `${truck.cidade}/${truck.estado}` },
  ];

  const sellerDisplayName = options.sellerName?.trim() || 'Anunciante Independente';
  const rawPhone =
    options.sellerPhone?.trim() || truck.whatsapp || truck.telefone || siteSettings.phone;
  const sellerDisplayPhone = formatWhatsappDisplay(rawPhone);
  const sellerDisplayLocation =
    options.sellerCityUf?.trim() || `${truck.cidade}/${truck.estado}`;
  const whatsappContactUrl = buildWhatsappContactUrl(rawPhone);

  return {
    listingUrl,
    displayUrl,
    filename,
    headerTitle,
    vehicleTitle,
    vehicleDescription,
    statusLabel: statusMeta.label,
    statusKey,
    statusColor: statusMeta.color,
    badges,
    badgeItems,
    orderedPhotos,
    primaryPhoto,
    galleryPhotos,
    fipeDiscountPercent,
    fipeSavingsAmount,
    specRows,
    specItems,
    ofertaSpecItems,
    universalSpecItems,
    brandMonogram,
    quickHighlights,
    sellerDisplayName,
    sellerDisplayPhone,
    sellerDisplayLocation,
    whatsappContactUrl,
    typography,
    layoutStyle,
  };
}

export interface ResolveTruckDatasheetContactInput {
  truck: Pick<TruckItem, 'whatsapp' | 'telefone' | 'revenda_id'>;
  partnerStore?: Pick<PartnerStore, 'nome' | 'whatsapp' | 'telefone'> | null;
  sellerProfile?: Pick<UserProfile, 'id' | 'role' | 'nome' | 'empresa_nome' | 'whatsapp' | 'telefone'> | null;
  siteSettings?: { phone?: string | null };
  defaultSellerName?: string | null;
  defaultSellerPhone?: string | null;
}

export interface ResolvedDatasheetContact {
  sellerName: string;
  sellerPhone: string;
  source: 'truck' | 'partner' | 'seller' | 'site' | 'empty';
}

function normalizeComparePhoneDigits(raw?: string | null): string {
  const digits = (raw || '').replace(/\D/g, '');
  if (!digits) return '';
  return digits.startsWith('55') && digits.length >= 12 ? digits.slice(2) : digits;
}

function isFacebookFallbackPlaceholderPhone(raw?: string | null): boolean {
  const digits = normalizeComparePhoneDigits(raw);
  return digits === '11999990000';
}

function isPortalAdminIdentity(
  profile?: Pick<UserProfile, 'id' | 'role' | 'nome' | 'empresa_nome'> | null,
  fallbackName?: string | null
): boolean {
  if (profile) {
    if (profile.role === 'admin' || profile.id === 'user-admin-1') return true;
    const emp = (profile.empresa_nome || '').trim().toLowerCase();
    if (emp === 'caminhões à venda oficial' || emp === 'caminhoes a venda oficial') return true;
  }
  const nameLower = (fallbackName || '').trim().toLowerCase();
  return (
    nameLower === 'caminhões à venda oficial' ||
    nameLower === 'caminhoes a venda oficial' ||
    nameLower === 'carlos administrador'
  );
}

/**
 * Resolves the authoritative advertiser WhatsApp & display name for a listing's
 * visual datasheet / PDF:
 *   1. Listing's own `truck.whatsapp` / `truck.telefone`
 *   2. Linked dealership `partnerStore.whatsapp` / `partnerStore.telefone`
 *   3. Non-admin `sellerProfile` / `defaultSellerPhone`
 *   4. Portal `siteSettings.phone` as last resort
 * Prevents a logged-in admin or generic portal seed profile (`(11) 99999-0001` /
 * "Caminhões à Venda Oficial") from shadowing the ad's actual WhatsApp.
 */
export function resolveTruckDatasheetContact(
  input: ResolveTruckDatasheetContactInput
): ResolvedDatasheetContact {
  const { truck, partnerStore, sellerProfile, siteSettings, defaultSellerName, defaultSellerPhone } =
    input;

  const truckRawPhone = (truck.whatsapp || '').trim() || (truck.telefone || '').trim();
  const partnerRawPhone =
    (partnerStore?.whatsapp || '').trim() || (partnerStore?.telefone || '').trim();
  const profileRawPhone =
    (sellerProfile?.whatsapp || '').trim() || (sellerProfile?.telefone || '').trim();
  const fallbackDefaultPhone = (defaultSellerPhone || '').trim();
  const siteRawPhone = (siteSettings?.phone || '').trim();

  let pickedRaw = '';
  let source: ResolvedDatasheetContact['source'] = 'empty';

  if (truckRawPhone && !(isFacebookFallbackPlaceholderPhone(truckRawPhone) && partnerRawPhone)) {
    pickedRaw = truckRawPhone;
    source = 'truck';
  } else if (partnerRawPhone) {
    pickedRaw = partnerRawPhone;
    source = 'partner';
  } else if (profileRawPhone) {
    pickedRaw = profileRawPhone;
    source = 'seller';
  } else if (fallbackDefaultPhone) {
    pickedRaw = fallbackDefaultPhone;
    source = 'seller';
  } else if (siteRawPhone) {
    pickedRaw = siteRawPhone;
    source = 'site';
  }

  const sellerPhone = pickedRaw
    ? pickedRaw.replace(/\D/g, '').length >= 10
      ? formatWhatsappDisplay(pickedRaw)
      : pickedRaw
    : '';

  const pickedDigits = normalizeComparePhoneDigits(pickedRaw);
  const adminDigits = normalizeComparePhoneDigits(profileRawPhone || fallbackDefaultPhone);
  const phoneDiffersFromAdmin =
    Boolean(pickedDigits) && Boolean(adminDigits) && pickedDigits !== adminDigits;

  let sellerName = '';
  if (partnerStore?.nome?.trim()) {
    sellerName = partnerStore.nome.trim();
  } else {
    const candidateName =
      sellerProfile?.empresa_nome?.trim() ||
      sellerProfile?.nome?.trim() ||
      defaultSellerName?.trim() ||
      '';

    const suppressAdminBrand =
      isPortalAdminIdentity(sellerProfile, candidateName) &&
      (source === 'truck' || source === 'partner') &&
      (phoneDiffersFromAdmin || !adminDigits);

    sellerName = suppressAdminBrand ? '' : candidateName;
  }

  return {
    sellerName,
    sellerPhone,
    source,
  };
}

export function formatDatasheetPriceSummary(truck: TruckItem): {
  priceText: string;
  fipeText: string | null;
  savingsText: string | null;
} {
  const priceText = formatCurrencyBRL(truck.preco);
  if (!truck.preco_fipe || truck.preco_fipe <= 0) {
    return { priceText, fipeText: null, savingsText: null };
  }
  const fipeText = `Ref. FIPE: ${formatCurrencyBRL(truck.preco_fipe)}`;
  if (truck.preco < truck.preco_fipe) {
    const diff = truck.preco_fipe - truck.preco;
    const pct = Math.round((diff / truck.preco_fipe) * 100);
    return {
      priceText,
      fipeText,
      savingsText: `Economia de ${formatCurrencyBRL(diff)} (${pct}% abaixo)`,
    };
  }
  return { priceText, fipeText, savingsText: null };
}

export async function generateTruckQrCodeDataUrl(
  targetUrl: string,
  width = 320
): Promise<string | null> {
  const cleanUrl = (targetUrl || '').trim();
  if (!cleanUrl) return null;

  try {
    return await QRCode.toDataURL(cleanUrl, {
      errorCorrectionLevel: 'M',
      margin: 1,
      width,
      color: {
        dark: '#040a18',
        light: '#ffffff',
      },
    });
  } catch {
    return null;
  }
}
