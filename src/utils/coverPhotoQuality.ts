import type { TruckImage } from '../types';

export type CoverQualityLevel = 'excelente' | 'boa' | 'atencao' | 'critica';

export type CoverCheckStatus = 'ok' | 'atencao' | 'critico' | 'indisponivel';

export interface CoverPixelMetrics {
  /** Average perceived luminance from 0 (pure black) to 255 (pure white). */
  avgLuminance: number;
  /** Standard deviation of luminance (contrast spread, typically 0–100). */
  contrastStdDev: number;
  /** Normalized edge/Laplacian sharpness score from 0 to 100. */
  sharpnessIndex: number;
}

export interface CoverPhotoInputMetrics {
  width: number;
  height: number;
  galleryCount: number;
  hasCustomCover: boolean;
  pixelMetrics?: CoverPixelMetrics | null;
  crossOriginRestricted?: boolean;
  loadFailed?: boolean;
}

export interface CoverQualityCheckItem {
  id: 'resolucao' | 'enquadramento' | 'iluminacao' | 'nitidez' | 'galeria';
  label: string;
  status: CoverCheckStatus;
  measuredValue: string;
  detail: string;
}

export interface CoverPhotoQualityReport {
  level: CoverQualityLevel;
  levelLabel: string;
  score: number;
  width: number;
  height: number;
  aspectRatio: number;
  aspectLabel: string;
  orientation: 'horizontal' | 'quadrada' | 'vertical' | 'desconhecida';
  pixelAnalysisAvailable: boolean;
  loadFailed: boolean;
  checks: CoverQualityCheckItem[];
  recommendations: string[];
}

export interface CoverQualitySummaryCounts {
  total: number;
  excelente: number;
  boa: number;
  atencao: number;
  critica: number;
  pendentes: number;
}

export const COVER_QUALITY_LABELS: Record<CoverQualityLevel, string> = {
  excelente: 'Capa pronta',
  boa: 'Boa qualidade',
  atencao: 'Ajuste recomendado',
  critica: 'Precisa trocar',
};

export function formatAspectRatioLabel(width: number, height: number): string {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return '—';
  }
  const ratio = width / height;
  if (Math.abs(ratio - 16 / 9) <= 0.08) return '16:9';
  if (Math.abs(ratio - 16 / 10) <= 0.07) return '16:10';
  if (Math.abs(ratio - 3 / 2) <= 0.06) return '3:2';
  if (Math.abs(ratio - 4 / 3) <= 0.06) return '4:3';
  if (Math.abs(ratio - 1) <= 0.06) return '1:1';
  if (Math.abs(ratio - 3 / 4) <= 0.06) return '3:4';
  if (Math.abs(ratio - 9 / 16) <= 0.06) return '9:16';
  return `${ratio.toFixed(2)}:1`;
}

export function classifyOrientation(
  width: number,
  height: number
): 'horizontal' | 'quadrada' | 'vertical' | 'desconhecida' {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return 'desconhecida';
  }
  const ratio = width / height;
  if (ratio >= 1.15) return 'horizontal';
  if (ratio <= 0.9) return 'vertical';
  return 'quadrada';
}

/**
 * Evaluates cover photo quality strictly from real measured image metrics.
 * When cross-origin restrictions prevent pixel sampling, scores proportionally
 * on resolution, framing and gallery coverage and marks pixel checks transparently.
 */
export function evaluateCoverPhotoMetrics(
  input: CoverPhotoInputMetrics
): CoverPhotoQualityReport {
  const width = Math.max(0, Math.round(input.width || 0));
  const height = Math.max(0, Math.round(input.height || 0));
  const galleryCount = Math.max(0, Math.round(input.galleryCount || 0));
  const aspectRatio = width > 0 && height > 0 ? width / height : 0;
  const aspectLabel = formatAspectRatioLabel(width, height);
  const orientation = classifyOrientation(width, height);
  const recommendations: string[] = [];

  if (!input.hasCustomCover || input.loadFailed || width === 0 || height === 0) {
    const failReason = !input.hasCustomCover
      ? 'Anúncio sem foto real de capa enviada'
      : 'Não foi possível carregar a imagem de capa';

    return {
      level: 'critica',
      levelLabel: COVER_QUALITY_LABELS.critica,
      score: 0,
      width,
      height,
      aspectRatio,
      aspectLabel: '—',
      orientation: 'desconhecida',
      pixelAnalysisAvailable: false,
      loadFailed: Boolean(input.loadFailed),
      checks: [
        {
          id: 'resolucao',
          label: 'Resolução',
          status: 'critico',
          measuredValue: width > 0 && height > 0 ? `${width} × ${height} px` : 'Indisponível',
          detail: failReason,
        },
        {
          id: 'enquadramento',
          label: 'Proporção na vitrine',
          status: 'critico',
          measuredValue: '—',
          detail: 'Envie uma foto horizontal (4:3 ou 16:9) mostrando o caminhão inteiro.',
        },
        {
          id: 'iluminacao',
          label: 'Iluminação e contraste',
          status: 'indisponivel',
          measuredValue: 'Não analisado',
          detail: 'Disponível assim que uma foto válida for carregada.',
        },
        {
          id: 'nitidez',
          label: 'Nitidez',
          status: 'indisponivel',
          measuredValue: 'Não analisado',
          detail: 'Disponível assim que uma foto válida for carregada.',
        },
        {
          id: 'galeria',
          label: 'Cobertura da galeria',
          status: galleryCount > 0 ? 'atencao' : 'critico',
          measuredValue: `${galleryCount} foto${galleryCount === 1 ? '' : 's'}`,
          detail:
            galleryCount === 0
              ? 'Adicione ao menos 4 fotos reais (frente, lateral, cabine e pneus).'
              : 'Verifique se o link da foto de capa ainda está acessível.',
        },
      ],
      recommendations: [
        !input.hasCustomCover
          ? 'Envie uma foto real do veículo na horizontal (ex.: 1280 × 960 px) em luz natural.'
          : 'A imagem de capa falhou ao carregar — substitua ou reenvie a foto em "Editar fotos".',
      ],
    };
  }

  let earnedWeight = 0;
  let totalWeight = 0;
  const checks: CoverQualityCheckItem[] = [];

  // 1. Resolution (weight 30)
  const minSide = Math.min(width, height);
  const megapixels = (width * height) / 1_000_000;
  let resStatus: CoverCheckStatus = 'ok';
  let resPoints = 30;
  let resDetail = 'Alta definição para catálogo, lightbox e fichas PDF.';
  if (width < 640 || height < 420 || megapixels < 0.3) {
    resStatus = 'critico';
    resPoints = 8;
    resDetail = 'Resolução baixa — a foto ficará borrada ou pixelizada na vitrine.';
    recommendations.push('Substitua a capa por uma foto com pelo menos 1200 × 800 px.');
  } else if (width < 1024 || minSide < 640 || megapixels < 0.65) {
    resStatus = 'atencao';
    resPoints = 20;
    resDetail = 'Resolução aceitável no celular, mas perde detalhe em telas grandes.';
    recommendations.push('Se tiver a foto original do celular, prefira largura acima de 1200 px.');
  }
  totalWeight += 30;
  earnedWeight += resPoints;
  checks.push({
    id: 'resolucao',
    label: 'Resolução',
    status: resStatus,
    measuredValue: `${width} × ${height} px`,
    detail: resDetail,
  });

  // 2. Aspect ratio / Framing (weight 25)
  let aspectStatus: CoverCheckStatus = 'ok';
  let aspectPoints = 25;
  let aspectDetail = 'Enquadramento horizontal ideal para os cartões 4:3 do catálogo.';
  if (aspectRatio < 0.9) {
    aspectStatus = 'critico';
    aspectPoints = 8;
    aspectDetail = 'Foto vertical (celular em pé) — a vitrine horizontal corta parte do caminhão.';
    recommendations.push('Fotografe com o celular na horizontal (4:3 ou 16:9) para não cortar cabine ou carroceria.');
  } else if (aspectRatio < 1.15) {
    aspectStatus = 'atencao';
    aspectPoints = 18;
    aspectDetail = 'Foto quase quadrada — haverá pequeno recorte superior/inferior no catálogo.';
    recommendations.push('No recorte 4:3, confira se teto e para-choque continuam visíveis.');
  } else if (aspectRatio > 1.95) {
    aspectStatus = 'atencao';
    aspectPoints = 17;
    aspectDetail = 'Foto muito panorâmica — as extremidades laterais podem ser cortadas no cartão 4:3.';
    recommendations.push('Prefira proporção 4:3 ou 16:9 para manter o caminhão inteiro enquadrado.');
  }
  totalWeight += 25;
  earnedWeight += aspectPoints;
  checks.push({
    id: 'enquadramento',
    label: 'Proporção na vitrine',
    status: aspectStatus,
    measuredValue: `${aspectLabel} · ${orientation}`,
    detail: aspectDetail,
  });

  // 3 & 4. Pixel-based lighting & sharpness (weight 20 + 15 when readable)
  const pixelAnalysisAvailable = Boolean(input.pixelMetrics && !input.crossOriginRestricted);
  if (pixelAnalysisAvailable && input.pixelMetrics) {
    const lum = Math.round(input.pixelMetrics.avgLuminance);
    const contrast = Math.round(input.pixelMetrics.contrastStdDev);
    const sharp = Math.round(input.pixelMetrics.sharpnessIndex);

    let lightStatus: CoverCheckStatus = 'ok';
    let lightPoints = 20;
    let lightDetail = 'Exposição e contraste equilibrados para leitura rápida do veículo.';
    if (lum < 50) {
      lightStatus = 'critico';
      lightPoints = 6;
      lightDetail = 'Imagem muito escura — dificulta enxergar detalhes de lataria e pneus.';
      recommendations.push('Tire a foto de capa em área aberta e bem iluminada, evitando contraluz.');
    } else if (lum > 222) {
      lightStatus = 'atencao';
      lightPoints = 11;
      lightDetail = 'Imagem muito clara/estourada — perda de detalhes na lataria branca/prata.';
      recommendations.push('Evite sol direto estourado na cabine; fotografe à meia-sombra ou fim de tarde.');
    } else if (contrast < 22) {
      lightStatus = 'atencao';
      lightPoints = 12;
      lightDetail = 'Contraste baixo — aparência opaca ou com neblina na lente.';
      recommendations.push('Limpe a lente da câmera e evite fotos contra o sol para melhorar o contraste.');
    } else if (lum < 72 || lum > 205) {
      lightStatus = 'atencao';
      lightPoints = 15;
      lightDetail =
        lum < 72
          ? 'Levemente subexposta (um pouco escura).'
          : 'Levemente superexposta (muito clara).';
    }
    totalWeight += 20;
    earnedWeight += lightPoints;
    checks.push({
      id: 'iluminacao',
      label: 'Iluminação e contraste',
      status: lightStatus,
      measuredValue: `Luz ${lum}/255 · Contraste ${contrast}`,
      detail: lightDetail,
    });

    let sharpStatus: CoverCheckStatus = 'ok';
    let sharpPoints = 15;
    let sharpDetail = 'Boa definição de contornos, grade frontal e detalhes do veículo.';
    if (sharp < 12) {
      sharpStatus = 'critico';
      sharpPoints = 4;
      sharpDetail = 'Foto tremida ou fora de foco — compromete a confiança do comprador.';
      recommendations.push('Refaça a foto com o celular firme e toque na cabine para travar o foco.');
    } else if (sharp < 24) {
      sharpStatus = 'atencao';
      sharpPoints = 10;
      sharpDetail = 'Nitidez moderada — pode ser foto reencaminhada/comprimida por mensageiro.';
      recommendations.push('Evite usar fotos reencaminhadas várias vezes pelo WhatsApp sem opção HD.');
    }
    totalWeight += 15;
    earnedWeight += sharpPoints;
    checks.push({
      id: 'nitidez',
      label: 'Nitidez',
      status: sharpStatus,
      measuredValue: `Índice ${sharp}/100`,
      detail: sharpDetail,
    });
  } else {
    checks.push({
      id: 'iluminacao',
      label: 'Iluminação e contraste',
      status: 'indisponivel',
      measuredValue: 'Origem externa',
      detail: 'Servidor externo bloqueou a leitura de pixels no navegador; resolução e corte continuam válidos.',
    });
    checks.push({
      id: 'nitidez',
      label: 'Nitidez',
      status: 'indisponivel',
      measuredValue: 'Origem externa',
      detail: 'Amostragem de foco indisponível para URLs sem cabeçalho CORS.',
    });
  }

  // 5. Gallery coverage (weight 10)
  let galleryStatus: CoverCheckStatus = 'ok';
  let galleryPoints = 10;
  let galleryDetail = 'Galeria completa para dar segurança ao comprador.';
  if (galleryCount <= 1) {
    galleryStatus = 'atencao';
    galleryPoints = 4;
    galleryDetail = 'Apenas 1 foto — anúncios com 4+ ângulos geram mais contatos qualificados.';
    recommendations.push('Adicione fotos da cabine, painel, motor/chassi e pneus.');
  } else if (galleryCount < 4) {
    galleryStatus = 'atencao';
    galleryPoints = 7;
    galleryDetail = 'Boa base, mas vale complementar com interior e detalhes mecânicos.';
  }
  totalWeight += 10;
  earnedWeight += galleryPoints;
  checks.push({
    id: 'galeria',
    label: 'Cobertura da galeria',
    status: galleryStatus,
    measuredValue: `${galleryCount} foto${galleryCount === 1 ? '' : 's'}`,
    detail: galleryDetail,
  });

  const score = totalWeight > 0 ? Math.round((earnedWeight / totalWeight) * 100) : 0;
  const hasCriticalCheck = checks.some((c) => c.status === 'critico');

  let level: CoverQualityLevel;
  if (hasCriticalCheck || score < 55) {
    level = score < 48 || (resStatus === 'critico' && aspectStatus === 'critico') ? 'critica' : 'atencao';
    if (resStatus === 'critico' || (checks.filter((c) => c.status === 'critico').length >= 1 && score < 60)) {
      level = 'critica';
    }
  } else if (score >= 86) {
    level = 'excelente';
  } else if (score >= 70) {
    level = 'boa';
  } else {
    level = 'atencao';
  }

  return {
    level,
    levelLabel: COVER_QUALITY_LABELS[level],
    score,
    width,
    height,
    aspectRatio,
    aspectLabel,
    orientation,
    pixelAnalysisAvailable,
    loadFailed: false,
    checks,
    recommendations,
  };
}

/**
 * Computes real luminance, contrast and Laplacian sharpness on a small canvas sample.
 * Accepts any RGBA pixel array (useful both in browser Canvas and unit tests).
 */
export function computePixelQualityMetrics(
  rgba: Uint8ClampedArray,
  width: number,
  height: number
): CoverPixelMetrics {
  const pixelCount = width * height;
  if (pixelCount <= 0 || rgba.length < pixelCount * 4) {
    return { avgLuminance: 0, contrastStdDev: 0, sharpnessIndex: 0 };
  }

  const gray = new Float32Array(pixelCount);
  let sum = 0;
  for (let i = 0; i < pixelCount; i += 1) {
    const offset = i * 4;
    const lum = 0.299 * rgba[offset] + 0.587 * rgba[offset + 1] + 0.114 * rgba[offset + 2];
    gray[i] = lum;
    sum += lum;
  }

  const avgLuminance = sum / pixelCount;
  let varianceSum = 0;
  for (let i = 0; i < pixelCount; i += 1) {
    const diff = gray[i] - avgLuminance;
    varianceSum += diff * diff;
  }
  const contrastStdDev = Math.sqrt(varianceSum / pixelCount);

  // Laplacian edge energy across interior pixels
  let lapAbsSum = 0;
  let lapCount = 0;
  if (width >= 3 && height >= 3) {
    for (let y = 1; y < height - 1; y += 1) {
      const row = y * width;
      for (let x = 1; x < width - 1; x += 1) {
        const idx = row + x;
        const lap =
          4 * gray[idx] -
          gray[idx - 1] -
          gray[idx + 1] -
          gray[idx - width] -
          gray[idx + width];
        lapAbsSum += Math.abs(lap);
        lapCount += 1;
      }
    }
  }

  const meanLap = lapCount > 0 ? lapAbsSum / lapCount : 0;
  // Calibrated for 160x120 natural vehicle photography: ~3..45 mean Laplacian maps to 0..100
  const sharpnessIndex = Math.max(0, Math.min(100, Math.round((meanLap / 36) * 100)));

  return {
    avgLuminance: Math.round(avgLuminance * 10) / 10,
    contrastStdDev: Math.round(contrastStdDev * 10) / 10,
    sharpnessIndex,
  };
}

/**
 * Reorders a truck's image list immutably so the chosen image becomes the cover (index 0, principal: true).
 */
export function promoteTruckCoverImage(
  images: readonly TruckImage[],
  targetImageId: string
): TruckImage[] {
  if (!Array.isArray(images) || images.length === 0) return [];
  const idx = images.findIndex((img) => img.id === targetImageId);
  if (idx <= 0) {
    return images.map((img, i) => ({
      ...img,
      principal: i === 0,
      ordem: i,
    }));
  }
  const chosen = images[idx];
  const rest = images.filter((_, i) => i !== idx);
  return [chosen, ...rest].map((img, i) => ({
    ...img,
    principal: i === 0,
    ordem: i,
  }));
}

export function summarizeCoverQualityReports(
  truckIds: readonly string[],
  reportsByKey: ReadonlyMap<string, CoverPhotoQualityReport>
): CoverQualitySummaryCounts {
  const counts: CoverQualitySummaryCounts = {
    total: truckIds.length,
    excelente: 0,
    boa: 0,
    atencao: 0,
    critica: 0,
    pendentes: 0,
  };
  for (const id of truckIds) {
    const report = reportsByKey.get(id);
    if (!report) {
      counts.pendentes += 1;
      continue;
    }
    counts[report.level] += 1;
  }
  return counts;
}

// Browser-side cached image analyzer
const analysisCache = new Map<string, CoverPhotoQualityReport>();

function loadBrowserImage(url: string, withCors: boolean): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (withCors) {
      img.crossOrigin = 'anonymous';
    }
    img.referrerPolicy = 'no-referrer';
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Falha ao carregar imagem'));
    img.src = url;
  });
}

function sampleImagePixels(img: HTMLImageElement): CoverPixelMetrics | null {
  if (typeof document === 'undefined') return null;
  const maxDim = 160;
  const nw = img.naturalWidth || img.width;
  const nh = img.naturalHeight || img.height;
  if (nw <= 0 || nh <= 0) return null;

  const scale = Math.min(1, maxDim / Math.max(nw, nh));
  const sw = Math.max(4, Math.round(nw * scale));
  const sh = Math.max(4, Math.round(nh * scale));

  const canvas = document.createElement('canvas');
  canvas.width = sw;
  canvas.height = sh;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  try {
    ctx.drawImage(img, 0, 0, sw, sh);
    const data = ctx.getImageData(0, 0, sw, sh).data;
    return computePixelQualityMetrics(data, sw, sh);
  } catch {
    // Tainted canvas due to external CORS restriction
    return null;
  }
}

export async function analyzeCoverPhotoUrl(
  imageUrl: string | undefined | null,
  galleryCount: number,
  hasCustomCover: boolean
): Promise<CoverPhotoQualityReport> {
  const cleanUrl = (imageUrl || '').trim();
  if (!hasCustomCover || !cleanUrl) {
    return evaluateCoverPhotoMetrics({
      width: 0,
      height: 0,
      galleryCount,
      hasCustomCover: false,
    });
  }

  const cacheKey = `${cleanUrl}::${galleryCount}::${hasCustomCover ? '1' : '0'}`;
  const cached = analysisCache.get(cacheKey);
  if (cached) return cached;

  let img: HTMLImageElement | null = null;
  let crossOriginRestricted = false;
  let pixelMetrics: CoverPixelMetrics | null = null;

  try {
    img = await loadBrowserImage(cleanUrl, true);
    pixelMetrics = sampleImagePixels(img);
    if (!pixelMetrics) {
      crossOriginRestricted = true;
    }
  } catch {
    // Retry without CORS so we can still measure real naturalWidth / naturalHeight
    try {
      img = await loadBrowserImage(cleanUrl, false);
      crossOriginRestricted = true;
    } catch {
      const failedReport = evaluateCoverPhotoMetrics({
        width: 0,
        height: 0,
        galleryCount,
        hasCustomCover: true,
        loadFailed: true,
      });
      analysisCache.set(cacheKey, failedReport);
      return failedReport;
    }
  }

  const report = evaluateCoverPhotoMetrics({
    width: img.naturalWidth || img.width,
    height: img.naturalHeight || img.height,
    galleryCount,
    hasCustomCover: true,
    pixelMetrics,
    crossOriginRestricted,
  });

  if (analysisCache.size > 200) {
    const firstKey = analysisCache.keys().next().value;
    if (firstKey) analysisCache.delete(firstKey);
  }
  analysisCache.set(cacheKey, report);
  return report;
}
