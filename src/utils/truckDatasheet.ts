import QRCode from 'qrcode';
import type { TruckItem } from '../types';
import { formatCurrencyBRL } from './bankValuation';
import { getEffectiveNegotiationStatus } from './truckEdit';

export type DatasheetFontFamily = 'site' | 'helvetica' | 'times' | 'courier';
export type DatasheetFontScale = 'compacta' | 'padrao' | 'grande';
export type DatasheetTitleCase = 'normal' | 'maiusculas';
export type DatasheetThemeMode = 'claro' | 'escuro';

export type DatasheetIconName =
  | 'truck'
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
  | 'trendingDown';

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
  quickHighlights: DatasheetSpecItem[];
  sellerDisplayName: string;
  sellerDisplayPhone: string;
  sellerDisplayLocation: string;
  whatsappContactUrl: string | null;
  typography: DatasheetTypographyConfig;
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
  const kmDisplay =
    truck.quilometragem > 0 ? `${truck.quilometragem.toLocaleString('pt-BR')} km` : 'Zero km / Novo';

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

  const quickHighlights: DatasheetSpecItem[] = [
    { icon: 'calendar', label: 'Ano', value: `${truck.ano_fabricacao}/${truck.ano_modelo}` },
    { icon: 'gauge', label: 'Quilometragem', value: kmDisplay },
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
    quickHighlights,
    sellerDisplayName,
    sellerDisplayPhone,
    sellerDisplayLocation,
    whatsappContactUrl,
    typography,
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
