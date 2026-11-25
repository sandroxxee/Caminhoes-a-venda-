import QRCode from 'qrcode';
import type { TruckItem } from '../types';
import { formatCurrencyBRL } from './bankValuation';
import { getEffectiveNegotiationStatus } from './truckEdit';

export interface TruckDatasheetOptions {
  baseUrl?: string;
  includeGallery?: boolean;
  maxExtraPhotos?: number;
  includePrice?: boolean;
  includeQrCode?: boolean;
  sellerName?: string;
  sellerPhone?: string;
  sellerCityUf?: string;
  customNotes?: string;
  selectedPhotoUrls?: string[];
}

export interface TruckDatasheetModel {
  listingUrl: string;
  displayUrl: string;
  filename: string;
  statusLabel: string;
  statusKey: 'disponivel' | 'reservado' | 'em_negociacao' | 'vendido';
  statusColor: [number, number, number];
  badges: string[];
  orderedPhotos: string[];
  primaryPhoto: string | null;
  galleryPhotos: string[];
  fipeDiscountPercent: number | null;
  fipeSavingsAmount: number | null;
  specRows: [string, string, string, string][];
  sellerDisplayName: string;
  sellerDisplayPhone: string;
  sellerDisplayLocation: string;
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

export function buildTruckDatasheetFilename(truck: TruckItem): string {
  const slug = sanitizeSlug(truck.titulo || `${truck.marca}-${truck.modelo}`) || 'veiculo';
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
  if (!raw) return 'Consulte no portal';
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
  const filename = buildTruckDatasheetFilename(truck);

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

  const badges: string[] = [];
  if (truck.verificado) badges.push('Anúncio Verificado');
  if (truck.abaixo_fipe || (fipeDiscountPercent !== null && fipeDiscountPercent >= 3)) {
    badges.push(
      fipeDiscountPercent && fipeDiscountPercent > 0
        ? `${fipeDiscountPercent}% Abaixo da FIPE`
        : 'Abaixo da Tabela FIPE'
    );
  }
  if (truck.destaque) badges.push('Destaque do Portal');
  badges.push(`${truck.cidade}/${truck.estado}`);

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

  const sellerDisplayName =
    options.sellerName?.trim() || 'Anunciante Verificado · Caminhões à Venda';
  const rawPhone =
    options.sellerPhone?.trim() || truck.whatsapp || truck.telefone || siteSettings.phone;
  const sellerDisplayPhone = formatWhatsappDisplay(rawPhone);
  const sellerDisplayLocation =
    options.sellerCityUf?.trim() || `${truck.cidade}/${truck.estado}`;

  return {
    listingUrl,
    displayUrl,
    filename,
    statusLabel: statusMeta.label,
    statusKey,
    statusColor: statusMeta.color,
    badges,
    orderedPhotos,
    primaryPhoto,
    galleryPhotos,
    fipeDiscountPercent,
    fipeSavingsAmount,
    specRows,
    sellerDisplayName,
    sellerDisplayPhone,
    sellerDisplayLocation,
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
  listingUrl: string,
  width = 320
): Promise<string | null> {
  const cleanUrl = (listingUrl || '').trim();
  if (!cleanUrl) return null;

  try {
    return await QRCode.toDataURL(cleanUrl, {
      errorCorrectionLevel: 'M',
      margin: 1,
      width,
      color: {
        dark: '#0a1633',
        light: '#ffffff',
      },
    });
  } catch {
    return null;
  }
}
