import {
  drawTruckSpecVectorIcon,
  type TruckSpecIconKind,
} from '../truckSpecIcons';
import { drawSmartCenteredPhoto } from '../smartPhotoFraming';
import {
  detectTruckBrandKey,
  drawTruckBrandEmblemBadge,
  stripLeadingBrandFromModelTitle,
  splitModelMainAndHighlight,
} from '../truckBrandEmblems';
import {
  getTruckVisibilityModeSpec,
  computeTruckPhotoFilterCss,
  sanitizePhotoAdjustment,
  type TruckVisibilityMode,
  type PhotoEnhancementPreset,
  type AttentionBadgeId,
  type PhotoFrameAdjustment,
} from '../../creative/truckVisibilityEnhance';
import {
  FONT_DISPLAY_HEAVY,
  FONT_BODY,
  fitTextSize,
  fitTextWithEllipsis,
  wrapBalancedTwoLines,
  computeProportionalColWidths,
  allocateHorizontalSlot,
  drawRoundedRectPath,
} from '../canvasThemePrimitives';

export interface AnuncioOficialHeadlineParts {
  brandLine: string;
  modelHighlight: string;
  tractionSuffix: string;
  yearLine: string;
}

export interface AnuncioOficialBrandWordmark {
  line1: string;
  line2: string;
}

export interface AnuncioOficialSpecEntry {
  icon: TruckSpecIconKind;
  text: string;
  subtext?: string;
}

export interface AnuncioOficialAnimationHooks {
  progress: number;
  slideIndex: number;
  slideCount?: number;
  slideProgress: number;
  textAnim?: 'dinamico' | 'suave' | 'urgencia' | 'fixo';
  showReflections?: boolean;
  sceneCaption?: string;
  photoCounterLabel?: string;
  drawSafeZoneGuide?: boolean;
  renderAnimatedStage?: (rx: number, ry: number, rw: number, rh: number) => void;
  drawSheen?: (
    x: number,
    y: number,
    w: number,
    h: number,
    sweepPhase: number,
    opacity?: number,
    tint?: string
  ) => void;
  drawFlares?: (photoTopY: number, photoH: number) => void;
  drawReelsGuides?: () => void;
}

export interface AnuncioOficialRenderInput {
  heroPhoto: HTMLImageElement | null;
  extraPhotos: HTMLImageElement[];
  brandLogoImg: HTMLImageElement | null;
  customLogoImg?: HTMLImageElement | null;
  qrImage: HTMLImageElement | null;
  wordmark: AnuncioOficialBrandWordmark;
  headlineParts: AnuncioOficialHeadlineParts;
  fullHeadline?: string;
  specs: AnuncioOficialSpecEntry[];
  pricePrefix: string;
  priceAmount: string;
  badgeText: string;
  whatsappText: string;
  quickCaption?: string;
  taglineLines?: [string, string, string];
  showPrice: boolean;
  showBadge: boolean;
  showWhatsapp: boolean;
  showQuickCaption?: boolean;
  showThumbnails: boolean;
  showQrCode: boolean;
  accentColor?: string;
  visibilityMode?: TruckVisibilityMode;
  photoEnhancement?: PhotoEnhancementPreset;
  attentionBadge?: AttentionBadgeId;
  photoZoom?: number;
  photoOffsetX?: number;
  photoOffsetY?: number;
  heroAdjustment?: PhotoFrameAdjustment;
  extraPhotoAdjustments?: PhotoFrameAdjustment[];
  animHooks?: AnuncioOficialAnimationHooks;
  /** Modular stage mode: 'foco-caminhao-3d' (default), 'imagem-limpa-3d' (full-canvas photo + floating 3D layers, no colored background boxes), or 'so-caminhao' (100% clean image/video) */
  stageLayoutMode?: 'foco-caminhao-3d' | 'imagem-limpa-3d' | 'so-caminhao';
  showHeaderLayer?: boolean;
  showYearStatusBadges?: boolean;
  show3dHeroText?: boolean;
  showModelBarLayer?: boolean;
  showSpecsLayer?: boolean;
  showFooterLayer?: boolean;
  customFontFamily?: string;
  text3dStyle?: 'cromado-3d' | 'ouro-solar-3d' | 'neon-glow-3d' | 'carbono-3d' | 'minimal-clean';
  ctaButtonStyle?: 'esmeralda-3d' | 'vidro-neon' | 'ouro-imperial' | 'carbono-minimal' | 'oculto';
  balloonStyle?: 'nenhum' | 'balao-fala-3d' | 'explosao-oferta' | 'capsula-neon' | 'etiqueta-3d';
  balloonText?: string;
  brandIconOverride?: 'auto' | 'vw' | 'scania' | 'volvo' | 'mercedes' | 'ford' | 'iveco' | 'man' | 'daf' | 'custom' | 'oculto';
  customBrandIconImg?: HTMLImageElement | null;
  customStickerImg?: HTMLImageElement | null;
  customStickerPosition?: 'topo-direita' | 'centro-direita' | 'inferior-esquerdo' | 'tela-inteira';
  aspectFillMode?: 'depth-3d-smart' | 'cover-crop' | 'contain-clean';
  /** Free 3D overlay text written with the installed/selected font */
  customOverlayText?: string;
  /** Editable text overrides for every text element visible on the canvas */
  headerLine1Override?: string;
  headerLine2Override?: string;
  headerRightTaglineOverride?: string;
  yearBadgeLabelOverride?: string;
  yearBadgeTextOverride?: string;
  hero3dLine1Override?: string;
  hero3dLine2Override?: string;
  hero3dLine3Override?: string;
  heroQuoteOverride?: string;
  modelBarTextOverride?: string;
  priceLabelOverride?: string;
  whatsappSubtextOverride?: string;
  footerBadgeLine1Override?: string;
  footerBadgeLine2Override?: string;
  /** Per-element drag & scale transforms so any element on screen can be moved and resized */
  elementTransforms?: Partial<Record<CreativeDraggableElementId, CreativeElementTransform>>;
  /** Currently selected element ID in the interactive editor (draws a subtle selection guide in preview only) */
  selectedElementId?: CreativeDraggableElementId | null;
}

export type CreativeDraggableElementId =
  | 'photo'
  | 'headerLogo'
  | 'headerTitle'
  | 'headerTagline'
  | 'yearBadge'
  | 'statusBadge'
  | 'hero3dText'
  | 'customText'
  | 'modelBar'
  | 'brandEmblem'
  | 'balloon'
  | 'sticker'
  | 'specBar'
  | 'pricePlaque'
  | 'whatsappBtn'
  | 'footerBadge';

export interface CreativeElementTransform {
  /** Normalized horizontal offset relative to canvas width (-0.95..+0.95) */
  dx: number;
  /** Normalized vertical offset relative to canvas height (-0.95..+0.95) */
  dy: number;
  /** Scale multiplier (0.35..2.6, default 1) */
  scale: number;
}

export interface RenderedElementBound {
  id: CreativeDraggableElementId;
  /** Normalized bounding box [0..1] */
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  zOrder: number;
}

const lastRenderedElementBounds = new Map<CreativeDraggableElementId, RenderedElementBound>();

export function getLastRenderedAnuncioElementBounds(): RenderedElementBound[] {
  return Array.from(lastRenderedElementBounds.values()).sort((a, b) => b.zOrder - a.zOrder);
}

/**
 * Hit-tests a normalized canvas click coordinate `(normX, normY)` in `[0..1]`
 * against all visible elements rendered in the most recent frame.
 * Returns the topmost hit element ID, or `'photo'` if clicked on the truck photo background.
 */
export function hitTestAnuncioOficialElement(
  normX: number,
  normY: number
): CreativeDraggableElementId {
  const sorted = getLastRenderedAnuncioElementBounds();
  for (const b of sorted) {
    if (b.id === 'photo') continue;
    if (normX >= b.x0 && normX <= b.x1 && normY >= b.y0 && normY <= b.y1) {
      return b.id;
    }
  }
  return 'photo';
}

function withElementTransform(
  ctx: CanvasRenderingContext2D,
  canvasW: number,
  canvasH: number,
  id: CreativeDraggableElementId,
  boxX: number,
  boxY: number,
  boxW: number,
  boxH: number,
  zOrder: number,
  input: AnuncioOficialRenderInput,
  drawFn: () => void
): void {
  const raw = input.elementTransforms?.[id];
  const dxPx = (raw?.dx ?? 0) * canvasW;
  const dyPx = (raw?.dy ?? 0) * canvasH;
  const scale = Math.max(0.35, Math.min(2.6, raw?.scale ?? 1));

  const cx = boxX + boxW * 0.5;
  const cy = boxY + boxH * 0.5;
  const finalCx = cx + dxPx;
  const finalCy = cy + dyPx;
  const finalW = boxW * scale;
  const finalH = boxH * scale;

  lastRenderedElementBounds.set(id, {
    id,
    x0: (finalCx - finalW * 0.5) / Math.max(1, canvasW),
    y0: (finalCy - finalH * 0.5) / Math.max(1, canvasH),
    x1: (finalCx + finalW * 0.5) / Math.max(1, canvasW),
    y1: (finalCy + finalH * 0.5) / Math.max(1, canvasH),
    zOrder,
  });

  ctx.save();
  if (dxPx !== 0 || dyPx !== 0 || scale !== 1) {
    ctx.translate(finalCx, finalCy);
    if (scale !== 1) {
      ctx.scale(scale, scale);
    }
    ctx.translate(-cx, -cy);
  }
  drawFn();

  if (input.selectedElementId === id && id !== 'photo') {
    ctx.save();
    const pad = Math.max(4, Math.round(canvasW * 0.006));
    drawRoundedRectPath(
      ctx,
      boxX - pad,
      boxY - pad,
      boxW + pad * 2,
      boxH + pad * 2,
      Math.max(8, Math.round(canvasW * 0.012))
    );
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.92)';
    ctx.lineWidth = Math.max(2, Math.round(canvasW * 0.003));
    ctx.setLineDash([Math.max(6, Math.round(canvasW * 0.01)), Math.max(4, Math.round(canvasW * 0.007))]);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  drawRoundedRectPath(ctx, x, y, w, h, r);
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  role: 'hero' | 'thumbnail' = 'thumbnail',
  nudgeX = 0,
  nudgeY = 0,
  zoom = 1,
  filterCss = 'none',
  aspectFillMode?: 'depth-3d-smart' | 'cover-crop' | 'contain-clean'
): void {
  drawSmartCenteredPhoto(ctx, img, dx, dy, dw, dh, {
    role,
    nudgeX,
    nudgeY,
    zoom,
    filterCss,
    aspectFillMode,
  });
}

/**
 * Draws multi-layer 3D extruded metallic typography (brushed chrome silver or vibrant orange-gold)
 * with deep drop shadow, solid 3D bevel depth layers, metallic gradient fill, and specular top rim.
 */
function draw3dExtrudedMetallicText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  fontSize: number,
  palette: 'silver' | 'orange' | 'white',
  options?: {
    align?: CanvasTextAlign;
    baseline?: CanvasTextBaseline;
    depth?: number;
    italic?: boolean;
    accentOrange?: string;
    accentGold?: string;
    accentDeep?: string;
    fontFamily?: string;
    style3d?: 'cromado-3d' | 'ouro-solar-3d' | 'neon-glow-3d' | 'carbono-3d' | 'minimal-clean';
  }
): number {
  if (!text) return 0;
  const align = options?.align ?? 'left';
  const baseline = options?.baseline ?? 'alphabetic';
  const italic = options?.italic !== false;
  const style3d = options?.style3d ?? 'cromado-3d';
  const fontFam = options?.fontFamily || FONT_DISPLAY_HEAVY;
  const rawDepth = Math.max(2, Math.round(options?.depth ?? Math.max(3, fontSize * 0.075)));
  const depth = style3d === 'minimal-clean' ? 1 : rawDepth;
  const accentOrange = options?.accentOrange || '#f97316';
  const accentGold = options?.accentGold || '#facc15';
  const accentDeep = options?.accentDeep || '#c2410c';

  const effectivePalette =
    style3d === 'ouro-solar-3d' && palette === 'silver' ? 'orange' : palette;

  ctx.save();
  ctx.font = `${italic ? 'italic ' : ''}900 ${fontSize}px ${fontFam}`;
  ctx.textAlign = align;
  ctx.textBaseline = baseline;

  const measuredW = ctx.measureText(text).width;

  // 1. Deep ambient drop shadow or Neon Glow aura on first layer
  ctx.save();
  if (style3d === 'neon-glow-3d') {
    ctx.shadowColor = effectivePalette === 'orange' ? accentOrange : '#38bdf8';
    ctx.shadowBlur = Math.max(14, Math.round(fontSize * 0.36));
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
    ctx.fillStyle = effectivePalette === 'orange' ? accentGold : '#e0f2fe';
    ctx.fillText(text, x, y);
  } else {
    ctx.shadowColor = 'rgba(0, 0, 0, 0.9)';
    ctx.shadowBlur = Math.max(8, Math.round(fontSize * 0.24));
    ctx.shadowOffsetX = Math.round(depth * 0.55);
    ctx.shadowOffsetY = Math.round(depth * 1.15);
    ctx.fillStyle = '#020617';
    ctx.fillText(text, x + depth * 0.5, y + depth * 0.85);
  }
  ctx.restore();

  // 2. Solid 3D extrusion bevel stack (back-to-front)
  if (style3d !== 'minimal-clean') {
    for (let i = depth; i >= 1; i--) {
      const ratio = i / depth;
      const ox = i * 0.48;
      const oy = i * 0.78;
      if (style3d === 'neon-glow-3d') {
        ctx.fillStyle = ratio > 0.5 ? '#082f49' : '#0284c7';
      } else if (style3d === 'carbono-3d') {
        ctx.fillStyle = ratio > 0.5 ? '#020617' : '#1e293b';
      } else if (effectivePalette === 'orange') {
        ctx.fillStyle = ratio > 0.55 ? '#431407' : '#7c2d12';
      } else {
        ctx.fillStyle = ratio > 0.6 ? '#091326' : ratio > 0.3 ? '#1e293b' : '#475569';
      }
      ctx.fillText(text, x + ox, y + oy);
    }
  }

  // 3. Outer contour stroke for razor-sharp readability over sunlit truck photos
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;
  ctx.lineWidth =
    style3d === 'minimal-clean'
      ? Math.max(1.5, Math.round(fontSize * 0.035))
      : Math.max(2, Math.round(fontSize * 0.065));
  ctx.strokeStyle =
    style3d === 'neon-glow-3d'
      ? 'rgba(2, 132, 199, 0.92)'
      : effectivePalette === 'orange'
        ? 'rgba(45, 12, 4, 0.92)'
        : 'rgba(4, 10, 24, 0.92)';
  ctx.strokeText(text, x, y);

  // 4. Brushed metallic vertical gradient face
  const topY =
    baseline === 'top'
      ? y
      : baseline === 'middle'
        ? y - fontSize * 0.52
        : y - fontSize * 0.88;
  const botY = topY + fontSize * 1.05;
  const faceGrad = ctx.createLinearGradient(x, topY, x, botY);

  if (style3d === 'minimal-clean') {
    faceGrad.addColorStop(0, effectivePalette === 'orange' ? accentGold : '#ffffff');
    faceGrad.addColorStop(1, effectivePalette === 'orange' ? accentOrange : '#f1f5f9');
  } else if (style3d === 'carbono-3d') {
    faceGrad.addColorStop(0, '#f8fafc');
    faceGrad.addColorStop(0.35, '#94a3b8');
    faceGrad.addColorStop(0.65, '#334155');
    faceGrad.addColorStop(1, '#0f172a');
  } else if (style3d === 'neon-glow-3d') {
    faceGrad.addColorStop(0, '#ffffff');
    faceGrad.addColorStop(0.45, '#e0f2fe');
    faceGrad.addColorStop(1, '#38bdf8');
  } else if (effectivePalette === 'orange') {
    faceGrad.addColorStop(0, '#fef08a');
    faceGrad.addColorStop(0.24, accentGold);
    faceGrad.addColorStop(0.55, accentOrange);
    faceGrad.addColorStop(0.82, accentDeep);
    faceGrad.addColorStop(1, '#9a3412');
  } else if (effectivePalette === 'white') {
    faceGrad.addColorStop(0, '#ffffff');
    faceGrad.addColorStop(0.6, '#f8fafc');
    faceGrad.addColorStop(1, '#cbd5e1');
  } else {
    // Brushed 3D Chrome Silver ('silver') matching "VW / CONSTELLATION / 24.250"
    faceGrad.addColorStop(0, '#ffffff');
    faceGrad.addColorStop(0.22, '#f1f5f9');
    faceGrad.addColorStop(0.48, '#94a3b8');
    faceGrad.addColorStop(0.54, '#f8fafc');
    faceGrad.addColorStop(0.82, '#cbd5e1');
    faceGrad.addColorStop(1, '#64748b');
  }

  ctx.fillStyle = faceGrad;
  ctx.fillText(text, x, y);

  // 5. Crisp specular top bevel highlight
  ctx.lineWidth = Math.max(1, Math.round(fontSize * 0.022));
  ctx.strokeStyle =
    effectivePalette === 'orange' ? 'rgba(254, 249, 195, 0.72)' : 'rgba(255, 255, 255, 0.82)';
  ctx.strokeText(text, x - 0.5, y - 0.7);

  ctx.restore();
  return measuredW;
}

/**
 * Splits the truck brand & model into the 3-line 3D Extruded Chrome Stack
 * displayed on the lower-left of the full-bleed truck photo (e.g. "VW" / "CONSTELLATION" / "24.250").
 */
function buildHero3dOverlayStack(
  brandKey: ReturnType<typeof detectTruckBrandKey>,
  brandLine: string,
  modelDisplay: string,
  whitePart: string
): {
  line1Brand: string;
  line2Family: string;
  line3Model: string;
} {
  const brandCodeMap: Record<string, string> = {
    vw: 'VW',
    volkswagen: 'VW',
    scania: 'SCANIA',
    volvo: 'VOLVO',
    mercedes: 'MERCEDES',
    ford: 'FORD',
    iveco: 'IVECO',
    man: 'MAN',
    daf: 'DAF',
  };

  const defaultFamilyMap: Record<string, string> = {
    vw: 'CONSTELLATION',
    volkswagen: 'CONSTELLATION',
    scania: 'HIGHLINE',
    volvo: 'LINHA FH / VM',
    mercedes: 'LINHA ATEGO',
    ford: 'LINHA CARGO',
    iveco: 'TECTOR',
    man: 'TGX',
    daf: 'LINHA XF',
  };

  const line1Brand =
    brandCodeMap[brandKey] ||
    (brandLine || 'CAMINHÃO')
      .replace(/^caminh[aã]o\s+/i, '')
      .trim()
      .split(/\s+/)[0]
      ?.toUpperCase() ||
    'OFERTA';

  const cleanModel = (modelDisplay || whitePart || '').trim().toUpperCase();
  const knownFamilies = [
    'CONSTELLATION',
    'DELIVERY',
    'WORKER',
    'TITAN',
    'TRACTOR',
    'CARGO',
    'HIGHLINE',
    'STREAMLINE',
    'TOPLINE',
    'ACTROS',
    'ATEGO',
    'ACCELO',
    'AXOR',
    'ATRON',
    'STRALIS',
    'HI-WAY',
    'TECTOR',
    'EUROCARGO',
    'DAILY',
    'TGX',
  ];

  let line2Family = '';
  let line3Model = cleanModel;

  for (const fam of knownFamilies) {
    if (cleanModel.includes(fam)) {
      line2Family = fam;
      const stripped = cleanModel.replace(fam, '').replace(/\s+/g, ' ').trim();
      if (stripped) {
        line3Model = stripped;
      }
      break;
    }
  }

  if (!line2Family) {
    const tokens = cleanModel.split(/\s+/).filter(Boolean);
    if (tokens.length >= 2 && /^[A-ZÀ-Ú]{3,}$/.test(tokens[0])) {
      line2Family = tokens[0];
      line3Model = tokens.slice(1).join(' ');
    } else {
      line2Family = defaultFamilyMap[brandKey] || 'LINHA PESADA';
      line3Model = whitePart || cleanModel || 'OFERTA';
    }
  }

  // Format 4-5 digit VW/MAN numeric model codes with a dot in the 3D hero stack (e.g. "17250" -> "17.250", "24250" -> "24.250")
  if (
    (brandKey === 'volkswagen' || line1Brand === 'VW') &&
    /^\d{4,5}(\b|\s)/.test(line3Model) &&
    !line3Model.includes('.')
  ) {
    line3Model = line3Model.replace(/^(\d{2})(\d{3})\b/, '$1.$2');
  }

  return {
    line1Brand,
    line2Family,
    line3Model,
  };
}

/**
 * Draws a glowing horizontal warm orange light flare along a bar or plaque top rim.
 */
function drawWarmRimFlare(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radiusX: number,
  radiusY: number,
  accentOrange: string,
  accentGold: string
): void {
  ctx.save();
  const flare = ctx.createRadialGradient(cx, cy, 0, cx, cy, radiusX);
  flare.addColorStop(0, '#ffffff');
  flare.addColorStop(0.22, accentGold);
  flare.addColorStop(0.55, `${accentOrange}aa`);
  flare.addColorStop(1, 'rgba(249, 115, 22, 0)');
  ctx.fillStyle = flare;
  ctx.beginPath();
  ctx.ellipse(cx, cy, radiusX, radiusY, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * Draws a Slanted Rounded Parallelogram Path (used for the "ANO 2015",
 * "PRONTO PARA TRABALHAR!", "VM 330 Silo" title bar, and "APENAS R$ 330.000" price ribbon).
 */
function drawSlantedParallelogramPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  slantX: number,
  radius: number
): void {
  const r = Math.max(0, Math.min(radius, h * 0.42, w * 0.25));
  const tlX = x + Math.max(0, slantX);
  const trX = x + w;
  const brX = x + w - Math.max(0, slantX);
  const blX = x;

  ctx.beginPath();
  ctx.moveTo(tlX + r, y);
  ctx.lineTo(trX - r, y);
  ctx.quadraticCurveTo(trX, y, trX - (slantX / h) * r, y + r);
  ctx.lineTo(brX + (slantX / h) * r, y + h - r);
  ctx.quadraticCurveTo(brX, y + h, brX - r, y + h);
  ctx.lineTo(blX + r, y + h);
  ctx.quadraticCurveTo(blX, y + h, blX + (slantX / h) * r, y + h - r);
  ctx.lineTo(tlX - (slantX / h) * r, y + r);
  ctx.quadraticCurveTo(tlX, y, tlX + r, y);
  ctx.closePath();
}

/**
 * Draws the 3D Shield + Frontal Heavy Truck Emblem (top-left of header, matching Volvo VM 330 Silo reference)
 */
function draw3dTruckShieldCrest(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  accentOrange: string,
  accentGold: string
): void {
  ctx.save();
  ctx.translate(x, y);
  const u = size / 100;

  ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
  ctx.shadowBlur = 12 * u;
  ctx.shadowOffsetY = 4 * u;

  // 1. Orange-Gold Shield Backing on Left
  const shieldGrad = ctx.createLinearGradient(6 * u, 10 * u, 88 * u, 92 * u);
  shieldGrad.addColorStop(0, accentGold);
  shieldGrad.addColorStop(0.5, accentOrange);
  shieldGrad.addColorStop(1, '#c2410c');

  ctx.beginPath();
  ctx.moveTo(8 * u, 26 * u);
  ctx.lineTo(54 * u, 10 * u);
  ctx.lineTo(90 * u, 24 * u);
  ctx.lineTo(82 * u, 76 * u);
  ctx.lineTo(48 * u, 92 * u);
  ctx.lineTo(14 * u, 78 * u);
  ctx.closePath();
  ctx.fillStyle = '#040b1d';
  ctx.fill();
  ctx.lineWidth = 4.2 * u;
  ctx.strokeStyle = shieldGrad;
  ctx.stroke();

  // Inner orange vertical stripe inside shield
  ctx.fillStyle = shieldGrad;
  ctx.beginPath();
  ctx.moveTo(14 * u, 30 * u);
  ctx.lineTo(30 * u, 23 * u);
  ctx.lineTo(32 * u, 74 * u);
  ctx.lineTo(18 * u, 72 * u);
  ctx.closePath();
  ctx.fill();

  // 2. 3D White Heavy Truck Cab bursting out of shield
  ctx.fillStyle = '#f8fafc';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 2.4 * u;

  // Cab roof & body
  ctx.beginPath();
  ctx.moveTo(32 * u, 16 * u);
  ctx.quadraticCurveTo(58 * u, 7 * u, 82 * u, 18 * u);
  ctx.lineTo(88 * u, 76 * u);
  ctx.lineTo(28 * u, 78 * u);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Dark Windshield
  ctx.fillStyle = '#071126';
  ctx.beginPath();
  ctx.moveTo(37 * u, 25 * u);
  ctx.lineTo(79 * u, 25 * u);
  ctx.lineTo(82 * u, 42 * u);
  ctx.lineTo(35 * u, 42 * u);
  ctx.closePath();
  ctx.fill();

  // Front Black & Silver Grille slats
  ctx.fillStyle = '#0b152c';
  drawRoundedRect(ctx, 41 * u, 47 * u, 38 * u, 22 * u, 4 * u);
  ctx.fill();

  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2 * u;
  for (let row = 0; row < 3; row++) {
    const gy = (52 + row * 5.5) * u;
    ctx.beginPath();
    ctx.moveTo(45 * u, gy);
    ctx.lineTo(75 * u, gy);
    ctx.stroke();
  }

  // Headlights
  ctx.fillStyle = '#fef08a';
  ctx.fillRect(32 * u, 62 * u, 7 * u, 5 * u);
  ctx.fillRect(80 * u, 62 * u, 6 * u, 5 * u);

  // Front Bumper & Wheels
  ctx.fillStyle = '#1e293b';
  drawRoundedRect(ctx, 27 * u, 71 * u, 63 * u, 9 * u, 3 * u);
  ctx.fill();

  ctx.fillStyle = '#020617';
  drawRoundedRect(ctx, 30 * u, 78 * u, 13 * u, 11 * u, 3 * u);
  ctx.fill();
  drawRoundedRect(ctx, 73 * u, 78 * u, 13 * u, 11 * u, 3 * u);
  ctx.fill();

  ctx.restore();
}

function drawTrustFooterVectorIcon(
  ctx: CanvasRenderingContext2D,
  kind: 'handshake' | 'shield' | 'pin',
  cx: number,
  cy: number,
  size: number,
  color: string
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(2.2, size * 0.085);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const r = size * 0.48;

  if (kind === 'handshake') {
    ctx.beginPath();
    ctx.moveTo(-r * 0.92, -r * 0.05);
    ctx.lineTo(-r * 0.46, -r * 0.48);
    ctx.lineTo(-r * 0.04, -r * 0.2);
    ctx.lineTo(r * 0.44, -r * 0.48);
    ctx.lineTo(r * 0.92, -r * 0.02);
    ctx.lineTo(r * 0.54, r * 0.46);
    ctx.lineTo(r * 0.08, r * 0.62);
    ctx.lineTo(-r * 0.5, r * 0.38);
    ctx.closePath();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-r * 0.25, r * 0.16);
    ctx.lineTo(r * 0.2, r * 0.42);
    ctx.moveTo(-r * 0.05, r * 0.02);
    ctx.lineTo(r * 0.36, r * 0.28);
    ctx.stroke();
  } else if (kind === 'shield') {
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.88);
    ctx.lineTo(r * 0.72, -r * 0.54);
    ctx.lineTo(r * 0.72, r * 0.08);
    ctx.quadraticCurveTo(r * 0.72, r * 0.68, 0, r * 0.92);
    ctx.quadraticCurveTo(-r * 0.72, r * 0.68, -r * 0.72, r * 0.08);
    ctx.lineTo(-r * 0.72, -r * 0.54);
    ctx.closePath();
    ctx.stroke();

    ctx.lineWidth = Math.max(2.5, size * 0.11);
    ctx.beginPath();
    ctx.moveTo(-r * 0.28, r * 0.02);
    ctx.lineTo(-r * 0.06, r * 0.26);
    ctx.lineTo(r * 0.34, -r * 0.22);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(0, -r * 0.22, r * 0.52, Math.PI, 0, false);
    ctx.quadraticCurveTo(r * 0.52, r * 0.26, 0, r * 0.78);
    ctx.quadraticCurveTo(-r * 0.52, r * 0.26, -r * 0.52, -r * 0.22);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#030816';
    ctx.beginPath();
    ctx.arc(0, -r * 0.22, r * 0.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Draws the Bottom-Right "Caminhões - em Oferta -" Speed-Truck Badge (exact match to Volvo VM 330 Silo reference!)
 */
function drawBottomRightSpeedTruckBadge(
  ctx: CanvasRenderingContext2D,
  rightX: number,
  centerY: number,
  badgeW: number,
  badgeH: number,
  s: (n: number) => number,
  accentOrange: string,
  accentGold: string,
  line1Text?: string,
  line2Text?: string,
  fontFamily?: string
): void {
  const x = rightX - badgeW;
  const y = centerY - badgeH * 0.5;
  ctx.save();

  // 1. Speed lines + Orange Box Trailer + Dark Truck Cab above the pill
  const truckTopY = y - badgeH * 0.38;
  const truckH = badgeH * 0.58;
  const trailerX = x + badgeW * 0.2;
  const trailerW = badgeW * 0.44;

  // Dynamic orange speed streaks extending left
  ctx.strokeStyle = accentOrange;
  ctx.lineWidth = Math.max(2, s(3));
  ctx.lineCap = 'round';
  const streaks = [0.18, 0.38, 0.58, 0.78];
  streaks.forEach((ratio, idx) => {
    const sy = truckTopY + truckH * ratio;
    const len = badgeW * (0.14 + (idx % 2) * 0.08);
    ctx.beginPath();
    ctx.moveTo(trailerX - len, sy);
    ctx.lineTo(trailerX + s(6), sy);
    ctx.stroke();
  });

  // Orange Trailer Box
  const trGrad = ctx.createLinearGradient(trailerX, truckTopY, trailerX + trailerW, truckTopY + truckH);
  trGrad.addColorStop(0, accentGold);
  trGrad.addColorStop(1, accentOrange);
  ctx.fillStyle = trGrad;
  ctx.beginPath();
  ctx.moveTo(trailerX + s(8), truckTopY);
  ctx.lineTo(trailerX + trailerW, truckTopY - s(4));
  ctx.lineTo(trailerX + trailerW - s(4), truckTopY + truckH);
  ctx.lineTo(trailerX, truckTopY + truckH);
  ctx.closePath();
  ctx.fill();

  // Dark Vector Truck Cab on right of trailer
  const cabX = trailerX + trailerW - s(2);
  const cabW = badgeW * 0.24;
  ctx.fillStyle = '#050b18';
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = Math.max(1.5, s(2));
  ctx.beginPath();
  ctx.moveTo(cabX, truckTopY - s(2));
  ctx.lineTo(cabX + cabW * 0.78, truckTopY + s(4));
  ctx.lineTo(cabX + cabW, truckTopY + truckH * 0.55);
  ctx.lineTo(cabX + cabW, truckTopY + truckH);
  ctx.lineTo(cabX - s(2), truckTopY + truckH);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 2. Dark Slanted Pill Container with Orange Rim: "Caminhões - em Oferta -"
  const pillY = y + badgeH * 0.14;
  const pillH = badgeH * 0.86;
  const slant = Math.round(pillH * 0.22);

  ctx.shadowColor = 'rgba(0, 0, 0, 0.75)';
  ctx.shadowBlur = s(12);
  drawSlantedParallelogramPath(ctx, x, pillY, badgeW, pillH, slant, s(14));
  ctx.fillStyle = '#040917';
  ctx.fill();
  ctx.strokeStyle = accentOrange;
  ctx.lineWidth = Math.max(2, s(2.8));
  ctx.stroke();

  // Typography inside badge
  const f1 = Math.max(s(14), Math.round(pillH * 0.39));
  const f2 = Math.max(s(12), Math.round(pillH * 0.34));
  const midX = x + badgeW * 0.5;

  ctx.shadowBlur = 0;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.fillStyle = '#ffffff';
  ctx.font = `italic 900 ${f1}px ${fontFamily || FONT_DISPLAY_HEAVY}`;
  ctx.fillText(line1Text || 'Caminhões', midX, pillY + pillH * 0.34);

  ctx.fillStyle = accentOrange;
  ctx.font = `italic 900 ${f2}px ${fontFamily || FONT_DISPLAY_HEAVY}`;
  ctx.fillText(line2Text || '– em Oferta –', midX, pillY + pillH * 0.73);

  ctx.restore();
}

function drawWhatsAppOfficialBubble(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number
): void {
  ctx.save();
  ctx.translate(cx, cy);

  // Outer white circle ring with bottom-left tail (true WhatsApp logo!)
  ctx.strokeStyle = '#ffffff';
  ctx.fillStyle = '#ffffff';
  ctx.lineWidth = Math.max(3, radius * 0.16);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.84, Math.PI * 0.82, Math.PI * 2.58, false);
  ctx.lineTo(-radius * 0.88, radius * 0.86);
  ctx.closePath();
  ctx.stroke();

  // Inner phone handset vector
  ctx.beginPath();
  ctx.moveTo(-radius * 0.34, -radius * 0.36);
  ctx.quadraticCurveTo(-radius * 0.44, -radius * 0.02, -radius * 0.1, radius * 0.26);
  ctx.quadraticCurveTo(radius * 0.14, radius * 0.44, radius * 0.38, radius * 0.34);
  ctx.lineTo(radius * 0.46, radius * 0.16);
  ctx.lineTo(radius * 0.26, radius * 0.06);
  ctx.lineTo(radius * 0.16, radius * 0.16);
  ctx.quadraticCurveTo(0, radius * 0.1, -radius * 0.14, -radius * 0.12);
  ctx.lineTo(-radius * 0.04, -radius * 0.24);
  ctx.lineTo(-radius * 0.18, -radius * 0.44);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * Draws customizable 3D Floating Callout Balloons / Promotional Badges over the truck stage:
 * - 'balao-fala-3d': Glossy 3D speech bubble with pointer tail
 * - 'explosao-oferta': Starburst / comic impact explosion seal
 * - 'capsula-neon': Futuristic glowing neon glass pill
 * - 'etiqueta-3d': Metallic 3D price/promo tag with rivet hole
 */
function drawFloating3dBalloon(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  style: NonNullable<AnuncioOficialRenderInput['balloonStyle']>,
  text: string,
  s: (n: number) => number,
  accentOrange: string,
  accentGold: string,
  fontFamily: string
): void {
  if (!style || style === 'nenhum' || !text.trim()) return;
  const cleanText = text.trim().toUpperCase();

  ctx.save();
  const cx = x + w * 0.5;
  const cy = y + h * 0.5;

  if (style === 'explosao-oferta') {
    const spikes = 16;
    const outerR = Math.min(w, h) * 0.56;
    const innerR = outerR * 0.78;
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.82)';
    ctx.shadowBlur = s(18);
    ctx.shadowOffsetY = s(5);
    ctx.beginPath();
    for (let i = 0; i < spikes * 2; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const angle = (i * Math.PI) / spikes - Math.PI / 2;
      const px = cx + Math.cos(angle) * (r * (w / Math.max(1, h)) * 0.78);
      const py = cy + Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    const grad = ctx.createLinearGradient(x, y, x + w, y + h);
    grad.addColorStop(0, accentGold);
    grad.addColorStop(0.55, accentOrange);
    grad.addColorStop(1, '#b91c1c');
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.lineWidth = Math.max(2, s(3));
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.restore();
  } else if (style === 'balao-fala-3d') {
    const r = Math.min(s(22), h * 0.38);
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.8)';
    ctx.shadowBlur = s(16);
    ctx.shadowOffsetY = s(5);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + w * 0.38, y + h);
    ctx.lineTo(x + w * 0.22, y + h + s(18));
    ctx.lineTo(x + w * 0.26, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
    const bg = ctx.createLinearGradient(x, y, x, y + h);
    bg.addColorStop(0, '#ffffff');
    bg.addColorStop(1, '#e2e8f0');
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.lineWidth = Math.max(2.5, s(3.5));
    ctx.strokeStyle = accentOrange;
    ctx.stroke();
    ctx.restore();
  } else if (style === 'capsula-neon') {
    ctx.save();
    ctx.shadowColor = '#38bdf8';
    ctx.shadowBlur = s(20);
    drawRoundedRect(ctx, x, y, w, h, h * 0.5);
    const bg = ctx.createLinearGradient(x, y, x + w, y + h);
    bg.addColorStop(0, 'rgba(3, 105, 161, 0.92)');
    bg.addColorStop(0.5, 'rgba(15, 23, 42, 0.95)');
    bg.addColorStop(1, 'rgba(29, 78, 216, 0.92)');
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.lineWidth = Math.max(2, s(2.8));
    ctx.strokeStyle = '#38bdf8';
    ctx.stroke();
    ctx.restore();
  } else {
    // 'etiqueta-3d'
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.82)';
    ctx.shadowBlur = s(16);
    ctx.shadowOffsetY = s(5);
    ctx.beginPath();
    ctx.moveTo(x + s(22), y);
    ctx.lineTo(x + w - s(12), y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + s(12));
    ctx.lineTo(x + w, y + h - s(12));
    ctx.quadraticCurveTo(x + w, y + h, x + w - s(12), y + h);
    ctx.lineTo(x + s(22), y + h);
    ctx.lineTo(x, cy);
    ctx.closePath();
    const bg = ctx.createLinearGradient(x, y, x + w, y + h);
    bg.addColorStop(0, '#1e293b');
    bg.addColorStop(0.5, '#0f172a');
    bg.addColorStop(1, '#020617');
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.lineWidth = Math.max(2, s(2.8));
    ctx.strokeStyle = accentGold;
    ctx.stroke();

    // Metallic rivet hole
    ctx.beginPath();
    ctx.arc(x + s(16), cy, s(5), 0, Math.PI * 2);
    ctx.fillStyle = accentOrange;
    ctx.fill();
    ctx.restore();
  }

  // Render fitted balloon text
  const maxTextW = w - s(28);
  const fSize = fitTextSize(
    ctx,
    cleanText,
    maxTextW,
    Math.round(h * 0.38),
    s(12),
    900,
    true,
    fontFamily
  );
  ctx.font = `italic 900 ${fSize}px ${fontFamily}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (style === 'balao-fala-3d') {
    ctx.fillStyle = '#0f172a';
    ctx.fillText(cleanText, cx, cy);
  } else {
    draw3dExtrudedMetallicText(ctx, cleanText, cx, cy, fSize, 'white', {
      align: 'center',
      baseline: 'middle',
      depth: Math.max(2, s(2.5)),
      fontFamily,
    });
  }

  ctx.restore();
}

/**
 * Draws an extra user-uploaded transparent PNG sticker / clean image overlay at the selected position.
 */
function drawCustomOverlaySticker(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  width: number,
  height: number,
  position: NonNullable<AnuncioOficialRenderInput['customStickerPosition']>,
  s: (n: number) => number
): void {
  const iw = img.naturalWidth || img.width || 240;
  const ih = img.naturalHeight || img.height || 240;
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  if (position === 'tela-inteira') {
    const ratio = Math.min(width / iw, height / ih);
    const dw = iw * ratio;
    const dh = ih * ratio;
    ctx.drawImage(img, (width - dw) / 2, (height - dh) / 2, dw, dh);
    ctx.restore();
    return;
  }

  const boxSize = Math.round(Math.min(width, height) * 0.22);
  const ratio = Math.min(boxSize / iw, boxSize / ih);
  const dw = iw * ratio;
  const dh = ih * ratio;
  const pad = s(28);

  let dx = width - pad - dw;
  let dy = pad + s(190);
  if (position === 'centro-direita') {
    dx = width - pad - dw;
    dy = Math.round(height * 0.42 - dh * 0.5);
  } else if (position === 'inferior-esquerdo') {
    dx = pad;
    dy = Math.round(height * 0.56 - dh * 0.5);
  }

  ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
  ctx.shadowBlur = s(14);
  ctx.shadowOffsetY = s(4);
  ctx.drawImage(img, dx, dy, dw, dh);
  ctx.restore();
}

/**
 * Renders the Flagship "Anúncio Oficial (Logo de Marca 3D + Texto 3D Metálico + Foco no Caminhão)"
 * across all 4 formats (9:16, 4:5, 1:1, 16:9) and live 30fps Reels Animado (with 2.5D Depth Parallax).
 */
export function drawAnuncioOficialPoster(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  input: AnuncioOficialRenderInput
): void {
  lastRenderedElementBounds.clear();

  const isWide = width > height * 1.25; // 16:9 WhatsApp Card
  const isVertical = height >= width * 1.45; // 9:16 Status/Reels
  const isPortrait = height >= width * 1.12 && !isVertical; // 4:5 Feed

  const scale = isWide ? height / 675 : width / 1080;
  const s = (n: number) => Math.round(n * scale);
  const animHooks = input.animHooks;
  const isAnimatedReels = Boolean(animHooks);

  const accentOrange =
    !input.accentColor ||
    input.accentColor.toLowerCase() === '#eab308' ||
    input.accentColor.toLowerCase() === '#facc15' ||
    input.accentColor.toLowerCase() === '#f97316'
      ? '#f97316'
      : input.accentColor;
  const accentGold = '#facc15';
  const accentDeep = '#ea580c';

  const visMode = getTruckVisibilityModeSpec(input.visibilityMode);
  const photoFilterCss = computeTruckPhotoFilterCss(input.photoEnhancement);
  const photoTransform = input.elementTransforms?.photo;
  const heroAdj = sanitizePhotoAdjustment({
    zoom: (input.heroAdjustment?.zoom ?? input.photoZoom ?? 1) * (photoTransform?.scale ?? 1),
    offsetX: (input.heroAdjustment?.offsetX ?? input.photoOffsetX ?? 0) - (photoTransform?.dx ?? 0),
    offsetY: (input.heroAdjustment?.offsetY ?? input.photoOffsetY ?? 0) - (photoTransform?.dy ?? 0),
  });

  const rawFullTitle =
    input.fullHeadline ||
    `${input.headlineParts.brandLine || ''} ${input.headlineParts.modelHighlight || ''}`.trim();
  const detectedBrandKey = detectTruckBrandKey(
    input.headlineParts.brandLine,
    input.headlineParts.modelHighlight,
    rawFullTitle
  );
  const brandKey: ReturnType<typeof detectTruckBrandKey> =
    input.brandIconOverride &&
    input.brandIconOverride !== 'auto' &&
    input.brandIconOverride !== 'custom' &&
    input.brandIconOverride !== 'oculto'
      ? input.brandIconOverride === 'vw'
        ? 'volkswagen'
        : input.brandIconOverride
      : detectedBrandKey;
  const { modelDisplay } = stripLeadingBrandFromModelTitle(
    input.headlineParts.modelHighlight || rawFullTitle
  );
  const fullModelWithTraction = [modelDisplay, input.headlineParts.tractionSuffix]
    .filter(Boolean)
    .join(' ');
  const { whitePart: autoWhitePart, orangePart: autoOrangePart } = splitModelMainAndHighlight(
    input.modelBarTextOverride?.trim() || fullModelWithTraction
  );
  const whitePart = autoWhitePart;
  const orangePart = autoOrangePart;

  const yearDigits =
    input.yearBadgeTextOverride?.trim() ||
    (input.headlineParts.yearLine || '')
      .replace(/^ano\s+/i, '')
      .trim() ||
    '2024';

  const baseHero3dStack = buildHero3dOverlayStack(
    brandKey,
    input.headlineParts.brandLine,
    modelDisplay,
    whitePart
  );
  const hero3dStack = {
    line1Brand: input.hero3dLine1Override?.trim() || baseHero3dStack.line1Brand,
    line2Family: input.hero3dLine2Override?.trim() || baseHero3dStack.line2Family,
    line3Model: input.hero3dLine3Override?.trim() || baseHero3dStack.line3Model,
  };

  const stageMode = input.stageLayoutMode || 'foco-caminhao-3d';
  const isCleanPhotoStage = stageMode === 'imagem-limpa-3d' || stageMode === 'so-caminhao';
  const isPurePhotoOnly = stageMode === 'so-caminhao';
  const activeFontFamily = input.customFontFamily?.trim() || FONT_DISPLAY_HEAVY;
  const activeText3dStyle = input.text3dStyle || 'cromado-3d';
  const activeCtaStyle = input.ctaButtonStyle || 'esmeralda-3d';
  const activeAspectFillMode = input.aspectFillMode || (isVertical ? 'depth-3d-smart' : undefined);

  const showHeaderLayer = !isPurePhotoOnly && input.showHeaderLayer !== false;
  const showYearStatusBadges = !isPurePhotoOnly && input.showYearStatusBadges !== false;
  const show3dHeroText = !isPurePhotoOnly && input.show3dHeroText !== false;
  const showModelBarLayer = !isPurePhotoOnly && input.showModelBarLayer !== false;
  const showSpecsLayer = !isPurePhotoOnly && input.showSpecsLayer !== false;
  const showFooterLayer = !isPurePhotoOnly && !isCleanPhotoStage && input.showFooterLayer !== false;

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // 1. Deep Midnight Navy & Cobalt Carbon Backdrop
  const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
  bgGrad.addColorStop(0, '#020817');
  bgGrad.addColorStop(0.22, '#06183d');
  bgGrad.addColorStop(0.68, '#030b1e');
  bgGrad.addColorStop(1, '#01040c');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  if (!isCleanPhotoStage) {
    // Ambient royal-blue glow behind lower dock
    const centerAura = ctx.createRadialGradient(
      width * 0.5,
      height * 0.62,
      s(30),
      width * 0.5,
      height * 0.62,
      width * 0.72
    );
    centerAura.addColorStop(0, 'rgba(29, 78, 216, 0.36)');
    centerAura.addColorStop(0.55, 'rgba(14, 116, 144, 0.14)');
    centerAura.addColorStop(1, 'rgba(2, 8, 23, 0)');
    ctx.fillStyle = centerAura;
    ctx.fillRect(0, 0, width, height);

    // Orange diagonal corner wedge at top-right matching reference
    ctx.save();
    const wedgeGrad = ctx.createLinearGradient(width * 0.76, 0, width, height * 0.18);
    wedgeGrad.addColorStop(0, '#fb923c');
    wedgeGrad.addColorStop(1, '#c2410c');
    ctx.fillStyle = wedgeGrad;
    ctx.beginPath();
    ctx.moveTo(width * 0.84, height * 0.055);
    ctx.lineTo(width, height * 0.035);
    ctx.lineTo(width, height * 0.135);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Dedicated 16:9 Wide Layout for WhatsApp Landscape Card ("Mesmo Padrão nos 4 Formatos")
  if (isWide && !isCleanPhotoStage) {
    drawAnuncioOficialWideCard(ctx, width, height, input, {
      s,
      accentOrange,
      accentGold,
      accentDeep,
      brandKey,
      whitePart,
      orangePart,
      yearDigits,
      photoFilterCss,
      heroAdj,
    });
    if (input.customStickerImg) {
      withElementTransform(
        ctx,
        width,
        height,
        'sticker',
        width * 0.72,
        height * 0.12,
        width * 0.22,
        height * 0.22,
        95,
        input,
        () => {
          drawCustomOverlaySticker(
            ctx,
            input.customStickerImg!,
            width,
            height,
            input.customStickerPosition || 'topo-direita',
            s
          );
        }
      );
    }
    ctx.restore();
    return;
  }

  // Vertical / Portrait / Square Layout (9:16, 4:5, 1:1)
  const pad = s(28);
  const contentW = width - pad * 2;
  const extraPhotos =
    !isAnimatedReels && !isCleanPhotoStage && input.showThumbnails
      ? input.extraPhotos.slice(0, 3)
      : [];
  const hasThumbs = extraPhotos.length > 0;
  const hasPrice = !isPurePhotoOnly && input.showPrice;
  const hasWhatsapp = !isPurePhotoOnly && input.showWhatsapp && activeCtaStyle !== 'oculto';
  const hasQr = Boolean(input.showQrCode && input.qrImage);

  const headerH = isVertical ? s(192) : isPortrait ? s(144) : s(116);
  const footerH = showFooterLayer ? (isVertical ? s(140) : isPortrait ? s(104) : s(82)) : s(24);
  const priceCtaRowH =
    hasPrice || hasWhatsapp ? (isVertical ? s(134) : isPortrait ? s(100) : s(82)) : 0;
  const specBarH = showSpecsLayer ? (isVertical ? s(84) : isPortrait ? s(64) : s(52)) : 0;
  const thumbH = hasThumbs ? (isVertical ? s(186) : isPortrait ? s(130) : s(96)) : 0;
  const titleBarH = showModelBarLayer ? (isVertical ? s(108) : isPortrait ? s(84) : s(68)) : 0;

  const gapFooter = showFooterLayer ? (isVertical ? s(16) : isPortrait ? s(10) : s(8)) : s(12);
  const gapPrice =
    hasPrice || hasWhatsapp ? (isVertical ? s(16) : isPortrait ? s(10) : s(8)) : 0;
  const gapSpec = showSpecsLayer ? (isVertical ? s(14) : isPortrait ? s(10) : s(8)) : 0;
  const gapThumb = hasThumbs ? (isVertical ? s(16) : isPortrait ? s(10) : s(8)) : 0;

  const footerTopY = height - footerH;
  const priceRowY = footerTopY - gapFooter - priceCtaRowH;
  const specY = priceRowY - gapPrice - specBarH;
  const thumbY = hasThumbs ? specY - gapSpec - thumbH : specY - gapSpec;
  const titleBarY = (hasThumbs ? thumbY - gapThumb : specY - gapSpec) - titleBarH;

  // Full-Bleed Edge-to-Edge Hero Truck Photo Stage
  const heroStageX = 0;
  const heroStageY = isCleanPhotoStage || !showHeaderLayer ? 0 : headerH - s(16);
  const heroStageW = width;
  const heroStageH = isCleanPhotoStage
    ? height
    : Math.max(
        s(240),
        (showModelBarLayer ? titleBarY + Math.round(titleBarH * 0.52) : specY) - heroStageY
      );

  // Register hero photo bounds at zOrder 1
  lastRenderedElementBounds.set('photo', {
    id: 'photo',
    x0: heroStageX / Math.max(1, width),
    y0: heroStageY / Math.max(1, height),
    x1: (heroStageX + heroStageW) / Math.max(1, width),
    y1: (heroStageY + heroStageH) / Math.max(1, height),
    zOrder: 1,
  });

  // Kinetic Reels choreography offsets
  const slideProg = animHooks ? animHooks.slideProgress : 1;
  const totalProg = animHooks ? animHooks.progress : 0;
  const textEnterT = animHooks
    ? animHooks.textAnim === 'fixo'
      ? 1
      : Math.min(1, slideProg / 0.24)
    : 1;
  const textEase = 1 - Math.pow(1 - textEnterT, 3);
  const textSlideOffsetX = animHooks ? Math.round((1 - textEase) * -s(38)) : 0;
  const ctaPulseScale =
    animHooks && animHooks.textAnim !== 'fixo'
      ? 1 + Math.sin(totalProg * Math.PI * 8) * 0.016
      : 1;

  // 2. Full-Bleed Hero Truck Stage (supports 2.5D Depth Parallax & non-proportional 3D depth framing)
  {
    ctx.save();
    ctx.beginPath();
    ctx.rect(heroStageX, heroStageY, heroStageW, heroStageH);
    ctx.clip();

    if (animHooks?.renderAnimatedStage) {
      animHooks.renderAnimatedStage(heroStageX, heroStageY, heroStageW, heroStageH);
    } else if (input.heroPhoto) {
      drawCoverImage(
        ctx,
        input.heroPhoto,
        heroStageX,
        heroStageY,
        heroStageW,
        heroStageH,
        'hero',
        heroAdj.offsetX,
        heroAdj.offsetY,
        heroAdj.zoom,
        photoFilterCss,
        activeAspectFillMode
      );
    } else {
      const phGrad = ctx.createLinearGradient(
        heroStageX,
        heroStageY,
        heroStageX + heroStageW,
        heroStageY + heroStageH
      );
      phGrad.addColorStop(0, '#1e3a8a');
      phGrad.addColorStop(1, '#091534');
      ctx.fillStyle = phGrad;
      ctx.fillRect(heroStageX, heroStageY, heroStageW, heroStageH);
    }

    if (visMode.spotlightStrength > 0) {
      const spot = ctx.createRadialGradient(
        width * 0.56,
        heroStageY + heroStageH * 0.46,
        s(24),
        width * 0.56,
        heroStageY + heroStageH * 0.46,
        heroStageW * 0.68
      );
      spot.addColorStop(
        0,
        `rgba(255, 255, 255, ${(visMode.spotlightStrength * 0.16).toFixed(3)})`
      );
      spot.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = spot;
      ctx.fillRect(heroStageX, heroStageY, heroStageW, heroStageH);
    }

    if (!isCleanPhotoStage) {
      // Smooth top feathering where full-bleed sky meets the midnight navy header
      const topBlendH = isVertical ? s(58) : s(42);
      const topBlend = ctx.createLinearGradient(0, heroStageY, 0, heroStageY + topBlendH);
      topBlend.addColorStop(0, '#04102b');
      topBlend.addColorStop(0.45, 'rgba(4, 16, 43, 0.55)');
      topBlend.addColorStop(1, 'rgba(4, 16, 43, 0)');
      ctx.fillStyle = topBlend;
      ctx.fillRect(0, heroStageY, width, topBlendH);

      // Smooth bottom feathering into the dark carbon dock below
      const botBlendH = isVertical ? s(88) : s(64);
      const botBlendY = heroStageY + heroStageH - botBlendH;
      const botBlend = ctx.createLinearGradient(0, botBlendY, 0, heroStageY + heroStageH);
      botBlend.addColorStop(0, 'rgba(3, 11, 30, 0)');
      botBlend.addColorStop(0.65, 'rgba(3, 11, 30, 0.72)');
      botBlend.addColorStop(1, '#030b1e');
      ctx.fillStyle = botBlend;
      ctx.fillRect(0, botBlendY, width, botBlendH);
    }

    if (show3dHeroText) {
      // Subtle lower-left cinematic contrast aura behind the floating 3D metallic typography
      const auraTopY = heroStageY + Math.round(heroStageH * 0.36);
      const auraH = heroStageH - Math.round(heroStageH * 0.36);
      const leftTextAura = ctx.createRadialGradient(
        width * 0.18,
        heroStageY + heroStageH * 0.72,
        s(20),
        width * 0.22,
        heroStageY + heroStageH * 0.72,
        width * 0.54
      );
      leftTextAura.addColorStop(0, 'rgba(2, 6, 18, 0.64)');
      leftTextAura.addColorStop(0.58, 'rgba(2, 6, 18, 0.28)');
      leftTextAura.addColorStop(1, 'rgba(2, 6, 18, 0)');
      ctx.fillStyle = leftTextAura;
      ctx.fillRect(0, auraTopY, width * 0.75, auraH);
    }

    if (animHooks?.showReflections && animHooks.drawFlares) {
      animHooks.drawFlares(heroStageY, heroStageH);
    }

    ctx.restore();
  }

  // Helper to render Free 3D Overlay Text written with the installed font ('customText')
  const renderCustomFree3dOverlayText = () => {
    const rawCustom = input.customOverlayText?.trim();
    if (!rawCustom) return;
    const lines = rawCustom
      .split(/\r?\n|\//)
      .map((l) => l.trim())
      .filter(Boolean)
      .slice(0, 4);
    if (lines.length === 0) return;

    const maxCustomW = Math.round(width * 0.84);
    const baseSize = isVertical ? s(62) : isPortrait ? s(48) : s(38);
    const widestLine = lines.reduce((a, b) => (a.length >= b.length ? a : b), lines[0]);
    const fittedFont = fitTextSize(
      ctx,
      widestLine,
      maxCustomW,
      baseSize,
      s(20),
      900,
      true,
      activeFontFamily
    );
    const lineH = Math.round(fittedFont * 1.14);
    const blockH = lines.length * lineH;
    const boxW = Math.min(maxCustomW, Math.round(widestLine.length * fittedFont * 0.66 + s(40)));
    const boxX = Math.round((width - boxW) * 0.5);
    const boxY = Math.round(heroStageY + heroStageH * 0.28 - blockH * 0.5);

    withElementTransform(
      ctx,
      width,
      height,
      'customText',
      boxX,
      boxY,
      boxW,
      blockH,
      90,
      input,
      () => {
        lines.forEach((line, idx) => {
          draw3dExtrudedMetallicText(
            ctx,
            line,
            width * 0.5,
            boxY + idx * lineH + Math.round(lineH * 0.5),
            fittedFont,
            idx % 2 === 1 ? 'orange' : 'silver',
            {
              align: 'center',
              baseline: 'middle',
              depth: Math.max(3, s(5)),
              fontFamily: activeFontFamily,
              style3d: activeText3dStyle,
              accentOrange,
              accentGold,
              accentDeep,
            }
          );
        });
      }
    );
  };

  // If 'so-caminhao' (100% Imagem Limpa / Vídeo Limpo Sem Textos Fixos), draw optional uploaded logo/sticker/free text and return!
  if (isPurePhotoOnly) {
    if (input.customLogoImg) {
      const logoBox = Math.round(headerH * 0.72);
      withElementTransform(
        ctx,
        width,
        height,
        'headerLogo',
        pad,
        pad,
        logoBox,
        logoBox,
        80,
        input,
        () => {
          const iw = input.customLogoImg!.naturalWidth || logoBox;
          const ih = input.customLogoImg!.naturalHeight || logoBox;
          const ratio = Math.min(logoBox / iw, logoBox / ih);
          ctx.save();
          ctx.shadowColor = 'rgba(0, 0, 0, 0.7)';
          ctx.shadowBlur = s(12);
          ctx.drawImage(input.customLogoImg!, pad, pad, iw * ratio, ih * ratio);
          ctx.restore();
        }
      );
    }
    renderCustomFree3dOverlayText();
    if (input.customStickerImg) {
      const stBox = Math.round(Math.min(width, height) * 0.22);
      withElementTransform(
        ctx,
        width,
        height,
        'sticker',
        width - pad - stBox,
        pad + s(190),
        stBox,
        stBox,
        92,
        input,
        () => {
          drawCustomOverlaySticker(
            ctx,
            input.customStickerImg!,
            width,
            height,
            input.customStickerPosition || 'topo-direita',
            s
          );
        }
      );
    }
    if (animHooks?.drawReelsGuides) {
      animHooks.drawReelsGuides();
    }
    ctx.restore();
    return;
  }

  // 3. Top Navy Header with 3D Truck Shield + "Caminhões à Venda Oficial" + Right Trust Lockup
  if (showHeaderLayer) {
    const logoSize = Math.round(headerH * 0.78);
    const logoX = pad;
    const logoY = Math.round((headerH - logoSize) * 0.42);

    withElementTransform(
      ctx,
      width,
      height,
      'headerLogo',
      logoX,
      logoY,
      logoSize,
      logoSize,
      50,
      input,
      () => {
        if (input.customLogoImg) {
          const cBox = Math.round(logoSize * 0.88);
          const cY = Math.round((headerH - cBox) * 0.44);
          ctx.save();
          drawRoundedRect(ctx, logoX, cY, cBox, cBox, s(16));
          ctx.clip();
          drawCoverImage(ctx, input.customLogoImg, logoX, cY, cBox, cBox, 'thumbnail');
          ctx.restore();
          drawRoundedRect(ctx, logoX, cY, cBox, cBox, s(16));
          ctx.strokeStyle = accentOrange;
          ctx.lineWidth = s(2.5);
          ctx.stroke();
        } else if (input.brandLogoImg) {
          const iw = input.brandLogoImg.naturalWidth || logoSize;
          const ih = input.brandLogoImg.naturalHeight || logoSize;
          const ratio = Math.min(logoSize / iw, logoSize / ih);
          const dw = iw * ratio;
          const dh = ih * ratio;
          ctx.save();
          ctx.shadowColor = 'rgba(0, 0, 0, 0.75)';
          ctx.shadowBlur = s(14);
          ctx.drawImage(
            input.brandLogoImg,
            logoX + (logoSize - dw) / 2,
            logoY + (logoSize - dh) / 2,
            dw,
            dh
          );
          ctx.restore();
        } else {
          draw3dTruckShieldCrest(ctx, logoX, logoY, logoSize, accentOrange, accentGold);
        }
      }
    );

    const rightBlockW = Math.round(width * 0.31);
    const wmX = logoX + logoSize + s(12);
    const { availableWidth: wmAvailW } = allocateHorizontalSlot(
      wmX,
      rightBlockW + pad,
      width,
      s(12)
    );
    const wmMaxW = Math.max(s(180), wmAvailW);

    const rawLine1 = input.headerLine1Override?.trim() || input.wordmark.line1 || 'Caminhões';
    const rawLine2 =
      input.headerLine2Override?.trim() ||
      (!input.wordmark.line2 || /^à\s*venda$/i.test(input.wordmark.line2.trim())
        ? 'à Venda Oficial'
        : input.wordmark.line2);

    const wm1Size = fitTextSize(
      ctx,
      rawLine1,
      wmMaxW,
      isVertical ? s(54) : isPortrait ? s(42) : s(36),
      s(20),
      900,
      true,
      activeFontFamily
    );
    const wm2Size = fitTextSize(
      ctx,
      rawLine2,
      wmMaxW,
      isVertical ? s(44) : isPortrait ? s(34) : s(28),
      s(16),
      900,
      true,
      activeFontFamily
    );

    const wmBlockH = Math.round(wm1Size * 0.94 + wm2Size * 1.04);
    const wmTopY = Math.max(s(10), Math.round((headerH - wmBlockH) * 0.36));

    withElementTransform(
      ctx,
      width,
      height,
      'headerTitle',
      wmX,
      wmTopY,
      wmMaxW,
      wmBlockH + s(10),
      52,
      input,
      () => {
        ctx.save();
        ctx.translate(wmX, wmTopY);
        ctx.rotate((-2.2 * Math.PI) / 180);

        // Line 1: 3D Extruded Chrome White "Caminhões"
        draw3dExtrudedMetallicText(ctx, rawLine1, 0, 0, wm1Size, 'silver', {
          align: 'left',
          baseline: 'top',
          depth: Math.max(3, s(4)),
          fontFamily: activeFontFamily,
          style3d: activeText3dStyle,
        });

        // Line 2: 3D Extruded Orange-Gold "à Venda Oficial"
        const l2Y = Math.round(wm1Size * 0.9);
        const line2W = draw3dExtrudedMetallicText(ctx, rawLine2, 0, l2Y, wm2Size, 'orange', {
          align: 'left',
          baseline: 'top',
          depth: Math.max(2, s(3)),
          accentOrange,
          accentGold,
          accentDeep,
          fontFamily: activeFontFamily,
          style3d: activeText3dStyle,
        });

        // Golden-Orange Curved Swoosh Underline beneath "à Venda Oficial"
        const swooshW = Math.min(wmMaxW * 0.95, line2W * 0.96);
        const swooshY = l2Y + wm2Size + s(5);
        const l2Grad = ctx.createLinearGradient(0, swooshY - s(4), swooshW, swooshY + s(4));
        l2Grad.addColorStop(0, accentGold);
        l2Grad.addColorStop(0.5, accentOrange);
        l2Grad.addColorStop(1, accentDeep);
        ctx.strokeStyle = l2Grad;
        ctx.lineWidth = Math.max(2.5, s(4));
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(s(8), swooshY + s(4));
        ctx.quadraticCurveTo(swooshW * 0.48, swooshY - s(6), swooshW, swooshY - s(1));
        ctx.stroke();
        ctx.restore();
      }
    );

    // Header Right: 3-line Slanted Tagline ("Tradição • Confiança / e as Melhores / Negociações!")
    const rightCx = width - pad - Math.round(rightBlockW * 0.48);
    const rightCy = Math.round(headerH * 0.44);
    const tf = isVertical ? s(23) : isPortrait ? s(18) : s(15.5);

    const customTagLines = input.headerRightTaglineOverride
      ? input.headerRightTaglineOverride
          .split(/\r?\n|\//)
          .map((l) => l.trim())
          .filter(Boolean)
      : [];
    const tagL1 = customTagLines[0] || 'Tradição • Confiança';
    const tagL2 = customTagLines[1] || 'e as Melhores';
    const tagL3 = customTagLines[2] || 'Negociações!';

    withElementTransform(
      ctx,
      width,
      height,
      'headerTagline',
      width - pad - rightBlockW,
      s(14),
      rightBlockW,
      headerH - s(28),
      51,
      input,
      () => {
        ctx.save();
        ctx.translate(rightCx, rightCy);
        ctx.rotate((-2.5 * Math.PI) / 180);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.shadowColor = 'rgba(0, 0, 0, 0.78)';
        ctx.shadowBlur = s(7);

        ctx.fillStyle = '#ffffff';
        ctx.font = `italic 800 ${tf}px ${activeFontFamily}`;
        ctx.fillText(tagL1, 0, -Math.round(tf * 1.15));
        ctx.fillText(tagL2, 0, 0);

        ctx.fillStyle = accentOrange;
        ctx.font = `italic 900 ${Math.round(tf * 1.08)}px ${activeFontFamily}`;
        ctx.fillText(tagL3, 0, Math.round(tf * 1.18));
        ctx.restore();
      }
    );
  }

  // 3A. Top-Left 3D Carbon Slanted Year Badge ("ANO / 2012") with Orange-Chrome Rim
  if (showYearStatusBadges) {
    const anoW = isVertical ? s(168) : isPortrait ? s(136) : s(116);
    const anoH = isVertical ? s(112) : isPortrait ? s(88) : s(74);
    const anoX = pad;
    const anoY = (showHeaderLayer ? headerH : s(28)) + s(4);
    const anoSlant = Math.round(anoH * 0.15);
    const yearLabelText = input.yearBadgeLabelOverride?.trim() || 'ANO';

    withElementTransform(
      ctx,
      width,
      height,
      'yearBadge',
      anoX,
      anoY,
      anoW,
      anoH,
      60,
      input,
      () => {
        ctx.save();
        ctx.shadowColor = 'rgba(0, 0, 0, 0.78)';
        ctx.shadowBlur = s(16);
        ctx.shadowOffsetY = s(5);
        drawSlantedParallelogramPath(ctx, anoX, anoY, anoW, anoH, anoSlant, s(15));
        const anoBg = ctx.createLinearGradient(anoX, anoY, anoX, anoY + anoH);
        anoBg.addColorStop(0, 'rgba(15, 23, 42, 0.96)');
        anoBg.addColorStop(0.55, 'rgba(7, 12, 26, 0.98)');
        anoBg.addColorStop(1, 'rgba(2, 6, 16, 0.99)');
        ctx.fillStyle = anoBg;
        ctx.fill();

        const anoBorder = ctx.createLinearGradient(anoX, anoY, anoX + anoW, anoY + anoH);
        anoBorder.addColorStop(0, accentOrange);
        anoBorder.addColorStop(0.45, '#e2e8f0');
        anoBorder.addColorStop(1, accentOrange);
        ctx.strokeStyle = anoBorder;
        ctx.lineWidth = Math.max(2, s(2.8));
        ctx.stroke();

        const anoMidX = anoX + anoW * 0.5;
        draw3dExtrudedMetallicText(
          ctx,
          yearLabelText,
          anoMidX + s(2),
          anoY + anoH * 0.28,
          Math.round(anoH * 0.27),
          'white',
          {
            align: 'center',
            baseline: 'middle',
            depth: Math.max(2, s(2.5)),
            fontFamily: activeFontFamily,
          }
        );

        const fittedYearFont = fitTextSize(
          ctx,
          yearDigits,
          anoW - anoSlant - s(16),
          Math.round(anoH * 0.48),
          s(18),
          900,
          true,
          activeFontFamily
        );
        draw3dExtrudedMetallicText(
          ctx,
          yearDigits,
          anoMidX - s(1),
          anoY + anoH * 0.69,
          fittedYearFont,
          'orange',
          {
            align: 'center',
            baseline: 'middle',
            depth: Math.max(2, s(3.2)),
            accentOrange,
            accentGold,
            accentDeep,
            fontFamily: activeFontFamily,
          }
        );
        ctx.restore();
      }
    );
  }

  // 3B. Top-Right 3D Carbon Slanted Status Badge ("PRONTO / PARA / TRABALHAR!")
  if (showYearStatusBadges && input.showBadge) {
    const stW = isVertical ? s(232) : isPortrait ? s(188) : s(164);
    const stH = isVertical ? s(136) : isPortrait ? s(106) : s(90);
    const stX = width - pad - stW;
    const stY = (showHeaderLayer ? headerH : s(28)) + s(2);
    const stSlant = Math.round(stH * 0.15);

    withElementTransform(
      ctx,
      width,
      height,
      'statusBadge',
      stX,
      stY,
      stW,
      stH,
      61,
      input,
      () => {
        ctx.save();
        ctx.shadowColor = 'rgba(0, 0, 0, 0.8)';
        ctx.shadowBlur = s(16);
        ctx.shadowOffsetY = s(5);
        drawSlantedParallelogramPath(ctx, stX, stY, stW, stH, stSlant, s(15));
        const stBg = ctx.createLinearGradient(stX, stY, stX, stY + stH);
        stBg.addColorStop(0, 'rgba(15, 23, 42, 0.96)');
        stBg.addColorStop(0.55, 'rgba(6, 11, 24, 0.98)');
        stBg.addColorStop(1, 'rgba(2, 6, 16, 0.99)');
        ctx.fillStyle = stBg;
        ctx.fill();

        const stBorder = ctx.createLinearGradient(stX, stY, stX + stW, stY + stH);
        stBorder.addColorStop(0, '#e2e8f0');
        stBorder.addColorStop(0.5, '#94a3b8');
        stBorder.addColorStop(1, accentOrange);
        ctx.strokeStyle = stBorder;
        ctx.lineWidth = Math.max(2, s(2.8));
        ctx.stroke();

        const rawStatus = (input.badgeText || '').trim().toUpperCase();
        let lineA = 'PRONTO';
        let lineB = 'PARA';
        let lineC = 'TRABALHAR!';

        if (rawStatus.includes('/')) {
          const slashParts = rawStatus
            .split('/')
            .map((p) => p.trim())
            .filter(Boolean);
          lineA = slashParts[0] || 'PRONTO';
          lineB = slashParts[1] || 'PARA';
          lineC = slashParts.slice(2).join(' ') || 'TRABALHAR!';
        } else if (
          rawStatus &&
          !rawStatus.includes('PRONTO PARA RODAR') &&
          !rawStatus.includes('PRONTO PARA TRABALHAR')
        ) {
          const tokens = rawStatus.split(/\s+/).filter(Boolean);
          if (tokens.length === 1) {
            lineA = 'OFERTA';
            lineB = 'ESPECIAL';
            lineC = tokens[0];
          } else if (tokens.length === 2) {
            lineA = tokens[0];
            lineB = 'PRONTO P/';
            lineC = tokens[1];
          } else {
            lineA = tokens[0];
            lineB = tokens[1];
            lineC = tokens.slice(2).join(' ');
          }
        }

        const stMidX = stX + stW * 0.5;
        ctx.translate(stMidX, stY + stH * 0.5);
        ctx.rotate((-2.6 * Math.PI) / 180);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        const maxStInnerW = stW - stSlant * 1.8 - s(14);
        const fA = fitTextSize(
          ctx,
          lineA,
          maxStInnerW,
          Math.round(stH * 0.25),
          s(12),
          900,
          true,
          activeFontFamily
        );
        const fB = fitTextSize(
          ctx,
          lineB,
          maxStInnerW,
          Math.round(stH * 0.22),
          s(11),
          900,
          true,
          activeFontFamily
        );
        const fC = fitTextSize(
          ctx,
          lineC,
          maxStInnerW,
          Math.round(stH * 0.24),
          s(11),
          900,
          true,
          activeFontFamily
        );

        draw3dExtrudedMetallicText(ctx, lineA, 0, -stH * 0.26, fA, 'white', {
          align: 'center',
          baseline: 'middle',
          depth: Math.max(2, s(2.5)),
          fontFamily: activeFontFamily,
        });
        draw3dExtrudedMetallicText(ctx, lineB, 0, -stH * 0.02, fB, 'white', {
          align: 'center',
          baseline: 'middle',
          depth: Math.max(2, s(2.5)),
          fontFamily: activeFontFamily,
        });
        draw3dExtrudedMetallicText(ctx, lineC, 0, stH * 0.22, fC, 'orange', {
          align: 'center',
          baseline: 'middle',
          depth: Math.max(2, s(2.5)),
          accentOrange,
          accentGold,
          accentDeep,
          fontFamily: activeFontFamily,
        });

        const swW = maxStInnerW * 0.76;
        const swY = stH * 0.38;
        ctx.strokeStyle = accentOrange;
        ctx.lineWidth = Math.max(2, s(3));
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-swW * 0.5, swY + s(2));
        ctx.quadraticCurveTo(0, swY - s(4), swW * 0.5, swY);
        ctx.stroke();
        ctx.restore();
      }
    );
  }

  // 3C. Floating 3D Extruded Metallic Chrome Typography ("VW / CONSTELLATION / 24.250")
  // + Glowing Vertical Orange Bar + 3-Line Italic Quote directly on the Lower-Left of the Truck Photo!
  if (show3dHeroText) {
    const stackX = pad + s(6) + textSlideOffsetX;
    const maxStackW = Math.round(width * 0.54);

    // Resolve quote lines (uses user override first, then active Reels scene caption, then signature quote)
    let quoteLines: string[] = [
      'Força, eficiência',
      'e confiança em cada',
      'quilômetro.',
    ];
    if (input.heroQuoteOverride?.trim()) {
      const customQ = input.heroQuoteOverride
        .split(/\r?\n|\//)
        .map((l) => l.trim())
        .filter(Boolean);
      if (customQ.length > 0) {
        quoteLines = customQ.slice(0, 4);
      }
    } else if (input.taglineLines && input.taglineLines.length === 3) {
      quoteLines = [...input.taglineLines];
    } else if (animHooks?.sceneCaption && animHooks.sceneCaption.trim()) {
      const words = animHooks.sceneCaption.trim().split(/\s+/);
      if (words.length >= 4) {
        const third = Math.ceil(words.length / 3);
        quoteLines = [
          words.slice(0, third).join(' '),
          words.slice(third, third * 2).join(' '),
          words.slice(third * 2).join(' '),
        ].filter(Boolean);
      }
    }

    const quoteFont = isVertical ? s(28) : isPortrait ? s(21) : s(17);
    const quoteLineH = Math.round(quoteFont * 1.22);
    const quoteBlockH = quoteLines.length * quoteLineH;
    const anchorBottomY = showModelBarLayer ? titleBarY : specY;
    const quoteBottomY = anchorBottomY - (isVertical ? s(22) : s(14));
    const quoteTopY = quoteBottomY - quoteBlockH;

    // 3-Tier 3D Metallic Chrome Stack above the quote block
    const fBrand = fitTextSize(
      ctx,
      hero3dStack.line1Brand,
      maxStackW,
      isVertical ? s(84) : isPortrait ? s(62) : s(48),
      s(26),
      900,
      true,
      activeFontFamily
    );
    const fFamily = fitTextSize(
      ctx,
      hero3dStack.line2Family,
      maxStackW,
      isVertical ? s(52) : isPortrait ? s(38) : s(30),
      s(18),
      900,
      true,
      activeFontFamily
    );
    const fModel = fitTextSize(
      ctx,
      hero3dStack.line3Model,
      maxStackW,
      isVertical ? s(82) : isPortrait ? s(60) : s(46),
      s(24),
      900,
      true,
      activeFontFamily
    );

    const modelBaselineY = quoteTopY - (isVertical ? s(20) : s(14));
    const familyBaselineY = modelBaselineY - Math.round(fModel * 0.88);
    const brandBaselineY = familyBaselineY - Math.round(fFamily * 0.96);
    const stackTopY = brandBaselineY - fBrand;
    const stackTotalH = Math.max(s(120), quoteBottomY - stackTopY);

    withElementTransform(
      ctx,
      width,
      height,
      'hero3dText',
      stackX,
      stackTopY,
      maxStackW,
      stackTotalH,
      70,
      input,
      () => {
        ctx.save();
        ctx.globalAlpha = textEase;

        // Tier 1: "VW" (Huge 3D Extruded Chrome Silver)
        draw3dExtrudedMetallicText(
          ctx,
          hero3dStack.line1Brand,
          stackX,
          brandBaselineY,
          fBrand,
          'silver',
          {
            align: 'left',
            baseline: 'alphabetic',
            depth: Math.max(4, s(6.5)),
            fontFamily: activeFontFamily,
            style3d: activeText3dStyle,
            accentOrange,
            accentGold,
            accentDeep,
          }
        );

        // Tier 2: "CONSTELLATION" (Medium-Large 3D Extruded Chrome Silver)
        draw3dExtrudedMetallicText(
          ctx,
          hero3dStack.line2Family,
          stackX + s(2),
          familyBaselineY,
          fFamily,
          'silver',
          {
            align: 'left',
            baseline: 'alphabetic',
            depth: Math.max(3, s(4.5)),
            fontFamily: activeFontFamily,
            style3d: activeText3dStyle,
            accentOrange,
            accentGold,
            accentDeep,
          }
        );

        // Tier 3: "24.250" (Huge 3D Extruded Chrome Silver)
        draw3dExtrudedMetallicText(
          ctx,
          hero3dStack.line3Model,
          stackX,
          modelBaselineY,
          fModel,
          'silver',
          {
            align: 'left',
            baseline: 'alphabetic',
            depth: Math.max(4, s(6.5)),
            fontFamily: activeFontFamily,
            style3d: activeText3dStyle,
            accentOrange,
            accentGold,
            accentDeep,
          }
        );

        // Glowing Vertical Slanted Orange Bar + 3-line Italic Quote below 3D Stack
        const barW = Math.max(4, s(7));
        const barH = quoteBlockH - s(4);
        const barX = stackX + s(2);
        const barY = quoteTopY + s(2);

        ctx.save();
        ctx.shadowColor = accentOrange;
        ctx.shadowBlur = s(14);
        const barGrad = ctx.createLinearGradient(barX, barY, barX, barY + barH);
        barGrad.addColorStop(0, accentGold);
        barGrad.addColorStop(0.5, accentOrange);
        barGrad.addColorStop(1, accentDeep);
        ctx.fillStyle = barGrad;
        ctx.beginPath();
        ctx.moveTo(barX + s(4), barY);
        ctx.lineTo(barX + barW + s(4), barY);
        ctx.lineTo(barX + barW, barY + barH);
        ctx.lineTo(barX, barY + barH);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        // 3-Line Italic White Quote with Deep Shadow
        const quoteTextX = barX + barW + s(16);
        ctx.save();
        ctx.font = `italic 600 ${quoteFont}px ${activeFontFamily}`;
        ctx.fillStyle = '#f8fafc';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.shadowColor = 'rgba(0, 0, 0, 0.92)';
        ctx.shadowBlur = s(10);
        ctx.shadowOffsetY = s(2);

        quoteLines.forEach((line, idx) => {
          ctx.fillText(line, quoteTextX, quoteTopY + idx * quoteLineH);
        });
        ctx.restore();

        ctx.restore();
      }
    );
  }

  // Render Free 3D Text written with Installed Font (if entered by user)
  renderCustomFree3dOverlayText();

  // 3D Floating Balloon Callout (if enabled by user)
  if (input.balloonStyle && input.balloonStyle !== 'nenhum' && input.balloonText?.trim()) {
    const balW = isVertical ? s(310) : isPortrait ? s(250) : s(210);
    const balH = isVertical ? s(92) : isPortrait ? s(74) : s(62);
    const balX = width - pad - balW;
    const balY = (showModelBarLayer ? titleBarY : specY) - balH - (isVertical ? s(110) : s(82));
    withElementTransform(
      ctx,
      width,
      height,
      'balloon',
      balX,
      balY,
      balW,
      balH,
      85,
      input,
      () => {
        drawFloating3dBalloon(
          ctx,
          balX,
          balY,
          balW,
          balH,
          input.balloonStyle!,
          input.balloonText!,
          s,
          accentOrange,
          accentGold,
          activeFontFamily
        );
      }
    );
  }

  // 4. Overlapping 3D Carbon Slanted Title Bar ("17250 4x2") + Glowing Orange Top Rim Flare + Large 3D Chrome Brand Emblem
  if (showModelBarLayer) {
    const hasEmblem = input.brandIconOverride !== 'oculto';
    const emblemRadius = hasEmblem ? (isVertical ? s(86) : isPortrait ? s(68) : s(54)) : 0;
    const emblemCx = width - pad - emblemRadius - s(6);
    const emblemCy = titleBarY + Math.round(titleBarH * 0.42);

    const barSlant = Math.round(titleBarH * 0.36);
    const barW = Math.round(emblemCx - emblemRadius * 0.48 - pad + barSlant * 0.6);

    withElementTransform(
      ctx,
      width,
      height,
      'modelBar',
      pad,
      titleBarY,
      barW,
      titleBarH,
      65,
      input,
      () => {
        ctx.save();
        ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
        ctx.shadowBlur = s(20);
        ctx.shadowOffsetY = s(6);
        drawSlantedParallelogramPath(ctx, pad, titleBarY, barW, titleBarH, barSlant, s(18));

        const dockBg = ctx.createLinearGradient(pad, titleBarY, pad + barW, titleBarY + titleBarH);
        dockBg.addColorStop(0, '#040914');
        dockBg.addColorStop(0.5, '#0b1528');
        dockBg.addColorStop(1, '#030712');
        ctx.fillStyle = dockBg;
        ctx.fill();

        // Subtle carbon diagonal weave lines inside the 3D bar
        ctx.save();
        ctx.clip();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.03)';
        ctx.lineWidth = Math.max(1, s(1.5));
        const step = s(12);
        for (let cx = pad - titleBarH; cx < pad + barW + titleBarH; cx += step) {
          ctx.beginPath();
          ctx.moveTo(cx, titleBarY);
          ctx.lineTo(cx - titleBarH * 0.7, titleBarY + titleBarH);
          ctx.stroke();
        }
        if (animHooks?.showReflections && animHooks.drawSheen) {
          animHooks.drawSheen(pad, titleBarY, barW, titleBarH, totalProg * 2.1, 0.28);
        }
        ctx.restore();

        // Metallic chrome + glowing orange top border around slanted title dock
        const chromeBorder = ctx.createLinearGradient(
          pad,
          titleBarY,
          pad + barW,
          titleBarY + titleBarH
        );
        chromeBorder.addColorStop(0, '#94a3b8');
        chromeBorder.addColorStop(0.32, accentOrange);
        chromeBorder.addColorStop(0.65, '#e2e8f0');
        chromeBorder.addColorStop(1, '#64748b');
        ctx.strokeStyle = chromeBorder;
        ctx.lineWidth = Math.max(2.2, s(3.2));
        ctx.stroke();
        ctx.restore();

        // Warm Glowing Orange Rim Flare centered on the top edge of the 3D carbon bar
        drawWarmRimFlare(
          ctx,
          pad + barW * 0.42,
          titleBarY + s(1),
          barW * 0.26,
          s(7),
          accentOrange,
          accentGold
        );

        // Render 3D Extruded Silver-Chrome Model Code ("17250") + 3D Extruded Orange-Gold Suffix ("4x2")
        const maxTitleTextW = barW - barSlant * 1.45 - s(36);
        const fullCombined = orangePart ? `${whitePart} ${orangePart}` : whitePart;
        const titleFont = fitTextSize(
          ctx,
          fullCombined,
          maxTitleTextW,
          isVertical ? s(80) : isPortrait ? s(62) : s(50),
          s(24),
          900,
          true,
          activeFontFamily
        );

        ctx.save();
        ctx.font = `italic 900 ${titleFont}px ${activeFontFamily}`;
        const whiteW = ctx.measureText(whitePart).width;
        const orangeW = orangePart ? ctx.measureText(` ${orangePart}`).width : 0;
        const totalTextW = whiteW + orangeW;
        const textStartX =
          pad + barSlant * 0.55 + Math.max(s(16), (barW - barSlant - totalTextW) * 0.45);
        const textMidY = titleBarY + titleBarH * 0.53;

        draw3dExtrudedMetallicText(ctx, whitePart, textStartX, textMidY, titleFont, 'silver', {
          align: 'left',
          baseline: 'middle',
          depth: Math.max(3, s(5.5)),
          fontFamily: activeFontFamily,
          style3d: activeText3dStyle,
        });

        if (orangePart) {
          draw3dExtrudedMetallicText(
            ctx,
            ` ${orangePart}`,
            textStartX + whiteW,
            textMidY,
            titleFont,
            'orange',
            {
              align: 'left',
              baseline: 'middle',
              depth: Math.max(3, s(5.5)),
              accentOrange,
              accentGold,
              accentDeep,
              fontFamily: activeFontFamily,
              style3d: activeText3dStyle,
            }
          );
        }
        ctx.restore();
      }
    );

    // Render Large 3D Chrome Vector Brand Emblem Medallion OR Custom Uploaded Brand Icon PNG/SVG
    if (hasEmblem) {
      withElementTransform(
        ctx,
        width,
        height,
        'brandEmblem',
        emblemCx - emblemRadius,
        emblemCy - emblemRadius,
        emblemRadius * 2,
        emblemRadius * 2,
        75,
        input,
        () => {
          if (input.customBrandIconImg) {
            const boxSz = emblemRadius * 2;
            const iw = input.customBrandIconImg.naturalWidth || boxSz;
            const ih = input.customBrandIconImg.naturalHeight || boxSz;
            const ratio = Math.min(boxSz / iw, boxSz / ih);
            const dw = iw * ratio;
            const dh = ih * ratio;
            ctx.save();
            ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
            ctx.shadowBlur = s(18);
            ctx.shadowOffsetY = s(5);
            ctx.drawImage(
              input.customBrandIconImg,
              emblemCx - dw * 0.5,
              emblemCy - dh * 0.5,
              dw,
              dh
            );
            ctx.restore();
          } else {
            drawTruckBrandEmblemBadge(
              ctx,
              emblemCx,
              emblemCy,
              emblemRadius,
              brandKey,
              input.headlineParts.brandLine
            );
          }
        }
      );
    }
  }

  // 5. 3-Photo Gallery Strip with Clean Silver-Blue Metallic Borders (Static multi-photo mode only)
  if (hasThumbs) {
    const tCount = extraPhotos.length;
    const tGap = isVertical ? s(16) : s(12);
    const tW = Math.floor((contentW - tGap * (tCount - 1)) / tCount);
    const tRadius = isVertical ? s(18) : s(14);

    extraPhotos.forEach((photo, idx) => {
      const tx = pad + idx * (tW + tGap);
      const tAdj = sanitizePhotoAdjustment(input.extraPhotoAdjustments?.[idx]);

      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
      ctx.shadowBlur = s(12);
      ctx.shadowOffsetY = s(4);
      drawRoundedRect(ctx, tx, thumbY, tW, thumbH, tRadius);
      ctx.fillStyle = '#061534';
      ctx.fill();
      ctx.restore();

      ctx.save();
      drawRoundedRect(ctx, tx, thumbY, tW, thumbH, tRadius);
      ctx.clip();
      drawCoverImage(
        ctx,
        photo,
        tx,
        thumbY,
        tW,
        thumbH,
        'thumbnail',
        tAdj.offsetX,
        tAdj.offsetY,
        tAdj.zoom,
        photoFilterCss
      );
      ctx.restore();

      ctx.save();
      drawRoundedRect(ctx, tx, thumbY, tW, thumbH, tRadius);
      ctx.strokeStyle = 'rgba(203, 213, 225, 0.78)';
      ctx.lineWidth = Math.max(2, s(2.4));
      ctx.stroke();
      ctx.restore();
    });
  }

  // 6. Dark Glossy Pill Spec Bar with Orange Vector Icons ("Tanque | Diesel | Ijui/RS | Doc. OK")
  if (showSpecsLayer) {
    withElementTransform(
      ctx,
      width,
      height,
      'specBar',
      pad,
      specY,
      contentW,
      specBarH,
      62,
      input,
      () => {
        const barR = Math.round(specBarH * 0.44);
        ctx.save();
        ctx.shadowColor = 'rgba(0, 0, 0, 0.7)';
        ctx.shadowBlur = s(14);
        drawRoundedRect(ctx, pad, specY, contentW, specBarH, barR);
        const barBg = ctx.createLinearGradient(pad, specY, pad, specY + specBarH);
        barBg.addColorStop(0, 'rgba(10, 18, 36, 0.96)');
        barBg.addColorStop(1, 'rgba(3, 7, 18, 0.98)');
        ctx.fillStyle = barBg;
        ctx.fill();
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.52)';
        ctx.lineWidth = Math.max(1.5, s(2));
        ctx.stroke();

        const specs = input.specs.slice(0, 4);
        const iconSize = Math.round(specBarH * 0.54);
        const baseTextFont = isVertical ? s(26) : isPortrait ? s(20) : s(16.5);
        const displayStrs = specs.map((it) => (it.subtext ? `${it.text}/${it.subtext}` : it.text));
        const colWidths = computeProportionalColWidths(contentW, displayStrs, 8, 22);

        let curX = pad;
        specs.forEach((item, idx) => {
          const colW = colWidths[idx] ?? contentW / Math.max(1, specs.length);
          const centerY = specY + specBarH * 0.5;

          if (idx > 0) {
            ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
            ctx.fillRect(
              Math.round(curX),
              Math.round(specY + specBarH * 0.2),
              Math.max(1, s(1.6)),
              Math.round(specBarH * 0.6)
            );
          }

          const textMaxW = Math.max(s(40), colW - iconSize - s(22));
          const str = displayStrs[idx];
          ctx.font = `700 ${baseTextFont}px ${FONT_BODY}`;
          const fitsOneLine = ctx.measureText(str).width <= textMaxW;

          if (fitsOneLine || str.length <= 14) {
            const fitted = fitTextWithEllipsis(
              ctx,
              str,
              textMaxW,
              baseTextFont,
              s(12),
              700,
              false,
              FONT_BODY
            );
            ctx.font = `700 ${fitted.fontSize}px ${FONT_BODY}`;
            const textW = ctx.measureText(fitted.text).width;
            const groupW = iconSize + s(10) + textW;
            const startX = curX + Math.max(s(8), (colW - groupW) / 2);

            drawTruckSpecVectorIcon(
              ctx,
              item.icon,
              startX + iconSize * 0.5,
              centerY,
              iconSize,
              accentOrange,
              '#030816'
            );
            ctx.fillStyle = '#ffffff';
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            ctx.fillText(fitted.text, startX + iconSize + s(10), centerY + s(0.5));
          } else {
            const twoFont = Math.max(s(12), Math.round(baseTextFont * 0.74));
            ctx.font = `700 ${twoFont}px ${FONT_BODY}`;
            const lines = wrapBalancedTwoLines(ctx, str, textMaxW);
            const widest = Math.max(...lines.map((l) => ctx.measureText(l).width));
            const groupW = iconSize + s(10) + widest;
            const startX = curX + Math.max(s(8), (colW - groupW) / 2);

            drawTruckSpecVectorIcon(
              ctx,
              item.icon,
              startX + iconSize * 0.5,
              centerY,
              iconSize,
              accentOrange,
              '#030816'
            );
            ctx.fillStyle = '#ffffff';
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            if (lines.length === 2) {
              ctx.fillText(
                lines[0],
                startX + iconSize + s(10),
                centerY - Math.round(twoFont * 0.56)
              );
              ctx.fillText(
                lines[1],
                startX + iconSize + s(10),
                centerY + Math.round(twoFont * 0.56)
              );
            } else {
              ctx.fillText(lines[0] || str, startX + iconSize + s(10), centerY);
            }
          }

          curX += colW;
        });
        ctx.restore();
      }
    );
  }

  // 7. Side-by-Side 3D Conversion Row: Slanted Orange Price Plaque ("APENAS / R$ 270.000") + 3D Emerald WhatsApp Pill
  {
    const gapBetween = s(14);
    const priceW = hasPrice
      ? hasWhatsapp
        ? Math.round(contentW * 0.53)
        : contentW
      : 0;
    const ctaX = hasPrice ? pad + priceW + gapBetween : pad;
    const ctaW = hasPrice ? contentW - priceW - gapBetween : contentW;

    if (hasPrice) {
      withElementTransform(
        ctx,
        width,
        height,
        'pricePlaque',
        pad,
        priceRowY,
        priceW,
        priceCtaRowH,
        66,
        input,
        () => {
          const slant = Math.round(priceCtaRowH * 0.16);
          ctx.save();
          if (ctaPulseScale !== 1) {
            const pcx = pad + priceW * 0.5;
            const pcy = priceRowY + priceCtaRowH * 0.5;
            ctx.translate(pcx, pcy);
            ctx.scale(ctaPulseScale, ctaPulseScale);
            ctx.translate(-pcx, -pcy);
          }

          ctx.save();
          ctx.shadowColor = 'rgba(249, 115, 22, 0.48)';
          ctx.shadowBlur = s(24);
          ctx.shadowOffsetY = s(5);

          drawSlantedParallelogramPath(ctx, pad, priceRowY, priceW, priceCtaRowH, slant, s(20));
          const ribGrad = ctx.createLinearGradient(
            pad,
            priceRowY,
            pad + priceW,
            priceRowY + priceCtaRowH
          );
          ribGrad.addColorStop(0, '#fbbf24');
          ribGrad.addColorStop(0.45, accentOrange);
          ribGrad.addColorStop(1, accentDeep);
          ctx.fillStyle = ribGrad;
          ctx.fill();

          if (animHooks?.showReflections && animHooks.drawSheen) {
            ctx.save();
            ctx.clip();
            animHooks.drawSheen(
              pad,
              priceRowY,
              priceW,
              priceCtaRowH,
              totalProg * 2.4 + 0.25,
              0.42
            );
            ctx.restore();
          }

          ctx.strokeStyle = 'rgba(254, 240, 138, 0.65)';
          ctx.lineWidth = Math.max(1.5, s(2.2));
          ctx.stroke();
          ctx.restore();

          // Bright top-edge light flare on the orange price plaque
          drawWarmRimFlare(
            ctx,
            pad + priceW * 0.48,
            priceRowY + s(2),
            priceW * 0.34,
            s(8),
            accentOrange,
            accentGold
          );

          // "APENAS" label in top-left of price ribbon
          const priceTopLabel = input.priceLabelOverride?.trim() ?? 'APENAS';
          const apenasFont = Math.max(s(13), Math.round(priceCtaRowH * 0.2));
          ctx.fillStyle = '#050b16';
          ctx.font = `italic 900 ${apenasFont}px ${activeFontFamily}`;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'top';
          if (priceTopLabel) {
            ctx.fillText(
              priceTopLabel,
              pad + slant + s(18),
              priceRowY + Math.round(priceCtaRowH * 0.11)
            );
          }

          // "R$ 270.000" heavy italic below APENAS
          const innerMaxW = priceW - slant * 1.8 - s(24);
          const prefixStr = input.pricePrefix ? `${input.pricePrefix} ` : '';
          const prefixFont = Math.round(priceCtaRowH * 0.34);
          let amountFont = Math.round(priceCtaRowH * 0.56);

          ctx.font = `italic 900 ${prefixFont}px ${activeFontFamily}`;
          const prefW = prefixStr ? ctx.measureText(prefixStr).width : 0;

          ctx.font = `italic 900 ${amountFont}px ${activeFontFamily}`;
          while (
            amountFont > s(20) &&
            ctx.measureText(input.priceAmount).width > innerMaxW - prefW
          ) {
            amountFont -= 2;
            ctx.font = `italic 900 ${amountFont}px ${activeFontFamily}`;
          }

          const totalPW = prefW + ctx.measureText(input.priceAmount).width;
          const pStartX = pad + slant * 0.55 + Math.max(s(14), (priceW - slant - totalPW) * 0.46);
          const baselineY = priceRowY + Math.round(priceCtaRowH * 0.85);

          ctx.textBaseline = 'alphabetic';
          if (prefixStr) {
            ctx.font = `italic 900 ${prefixFont}px ${activeFontFamily}`;
            ctx.fillText(input.pricePrefix, pStartX, baselineY - Math.round(amountFont * 0.06));
          }
          ctx.font = `italic 900 ${amountFont}px ${activeFontFamily}`;
          ctx.fillText(input.priceAmount, pStartX + prefW, baselineY);
          ctx.restore();
        }
      );
    }

    if (hasWhatsapp) {
      withElementTransform(
        ctx,
        width,
        height,
        'whatsappBtn',
        ctaX,
        priceRowY,
        ctaW,
        priceCtaRowH,
        67,
        input,
        () => {
          const qrBoxSize = hasQr ? Math.round(priceCtaRowH * 0.82) : 0;
          const pillW = ctaW;
          const pillR = Math.round(priceCtaRowH * 0.48);

          ctx.save();
          if (activeCtaStyle === 'vidro-neon') {
            ctx.shadowColor = 'rgba(56, 189, 248, 0.55)';
          } else if (activeCtaStyle === 'ouro-imperial') {
            ctx.shadowColor = 'rgba(245, 158, 11, 0.55)';
          } else if (activeCtaStyle === 'carbono-minimal') {
            ctx.shadowColor = 'rgba(0, 0, 0, 0.75)';
          } else {
            ctx.shadowColor = 'rgba(22, 163, 74, 0.54)';
          }
          ctx.shadowBlur = s(24);
          ctx.shadowOffsetY = s(5);

          drawRoundedRect(ctx, ctaX, priceRowY, pillW, priceCtaRowH, pillR);
          const ctaGrad = ctx.createLinearGradient(ctaX, priceRowY, ctaX, priceRowY + priceCtaRowH);
          if (activeCtaStyle === 'vidro-neon') {
            ctaGrad.addColorStop(0, 'rgba(14, 165, 233, 0.92)');
            ctaGrad.addColorStop(0.55, 'rgba(3, 105, 161, 0.95)');
            ctaGrad.addColorStop(1, 'rgba(12, 74, 110, 0.98)');
          } else if (activeCtaStyle === 'ouro-imperial') {
            ctaGrad.addColorStop(0, '#facc15');
            ctaGrad.addColorStop(0.55, '#ea580c');
            ctaGrad.addColorStop(1, '#9a3412');
          } else if (activeCtaStyle === 'carbono-minimal') {
            ctaGrad.addColorStop(0, '#1e293b');
            ctaGrad.addColorStop(0.55, '#0f172a');
            ctaGrad.addColorStop(1, '#020617');
          } else {
            ctaGrad.addColorStop(0, '#22c55e');
            ctaGrad.addColorStop(0.55, '#16a34a');
            ctaGrad.addColorStop(1, '#14532d');
          }
          ctx.fillStyle = ctaGrad;
          ctx.fill();

          if (animHooks?.showReflections && animHooks.drawSheen) {
            ctx.save();
            ctx.clip();
            animHooks.drawSheen(
              ctaX,
              priceRowY,
              pillW,
              priceCtaRowH,
              totalProg * 2.4 + 0.62,
              0.35
            );
            ctx.restore();
          }

          ctx.strokeStyle =
            activeCtaStyle === 'vidro-neon'
              ? 'rgba(125, 211, 252, 0.85)'
              : activeCtaStyle === 'ouro-imperial'
                ? 'rgba(254, 240, 138, 0.85)'
                : activeCtaStyle === 'carbono-minimal'
                  ? 'rgba(148, 163, 184, 0.68)'
                  : 'rgba(134, 239, 172, 0.72)';
          ctx.lineWidth = Math.max(1.8, s(2.4));
          ctx.stroke();
          ctx.restore();

          const iconR = Math.round(priceCtaRowH * 0.28);
          const iconCx = ctaX + iconR + s(18);
          const iconCy = priceRowY + priceCtaRowH * 0.5;
          drawWhatsAppOfficialBubble(ctx, iconCx, iconCy, iconR);

          const rawPhone =
            (input.whatsappText || '')
              .replace(/^whatsapp\s*/i, '')
              .trim() || '(49) 99936-2681';
          const subCtaLabel = input.whatsappSubtextOverride?.trim() || 'Entre em Contato';
          const textLeftX = iconCx + iconR + s(12);
          const qrReserve = hasQr ? qrBoxSize + s(14) : s(16);
          const availTextW = Math.max(s(80), ctaX + pillW - qrReserve - textLeftX);
          const textCenterX = textLeftX + availTextW * 0.5;

          const phoneFont = fitTextSize(
            ctx,
            rawPhone,
            availTextW,
            Math.round(priceCtaRowH * 0.31),
            s(13),
            900,
            false,
            activeFontFamily
          );
          const subCtaFont = fitTextSize(
            ctx,
            subCtaLabel,
            availTextW,
            Math.round(priceCtaRowH * 0.22),
            s(11),
            700,
            false,
            FONT_BODY
          );

          ctx.save();
          ctx.fillStyle = '#ffffff';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.shadowColor = 'rgba(0, 0, 0, 0.42)';
          ctx.shadowBlur = s(6);

          ctx.font = `900 ${phoneFont}px ${activeFontFamily}`;
          ctx.fillText(rawPhone, textCenterX, priceRowY + priceCtaRowH * 0.37);

          ctx.font = `700 ${subCtaFont}px ${FONT_BODY}`;
          ctx.fillText(subCtaLabel, textCenterX, priceRowY + priceCtaRowH * 0.71);
          ctx.restore();

          if (hasQr && input.qrImage) {
            const qx = ctaX + pillW - qrBoxSize - s(12);
            const qy = priceRowY + Math.round((priceCtaRowH - qrBoxSize) * 0.5);
            ctx.save();
            drawRoundedRect(ctx, qx, qy, qrBoxSize, qrBoxSize, s(12));
            ctx.fillStyle = '#ffffff';
            ctx.fill();
            ctx.clip();
            ctx.drawImage(
              input.qrImage,
              qx + s(4),
              qy + s(4),
              qrBoxSize - s(8),
              qrBoxSize - s(8)
            );
            ctx.restore();
          }
        }
      );
    }
  }

  // 8. Neon Cyan-Blue Horizon Line + 3-Pillar Trust Footer + Bottom-Right "Caminhões - em Oferta -" Speed Truck Badge
  if (showFooterLayer) {
    const fY = footerTopY;
    const fH = footerH;

    // Electric Blue-Cyan Neon Horizon Glow Line
    ctx.save();
    const glowLineGrad = ctx.createLinearGradient(0, fY, width, fY);
    glowLineGrad.addColorStop(0, 'rgba(56, 189, 248, 0.1)');
    glowLineGrad.addColorStop(0.28, '#38bdf8');
    glowLineGrad.addColorStop(0.5, '#e0f2fe');
    glowLineGrad.addColorStop(0.72, '#38bdf8');
    glowLineGrad.addColorStop(1, 'rgba(56, 189, 248, 0.15)');
    ctx.strokeStyle = glowLineGrad;
    ctx.lineWidth = Math.max(2, s(3));
    ctx.shadowColor = '#38bdf8';
    ctx.shadowBlur = s(14);
    ctx.beginPath();
    ctx.moveTo(pad, fY);
    ctx.lineTo(width - pad, fY);
    ctx.stroke();
    ctx.restore();

    const badgeW = isVertical ? s(310) : isPortrait ? s(256) : s(226);
    const badgeH = Math.round(fH * 0.76);
    const pillarsAreaW = contentW - badgeW - s(16);

    const pillars: Array<{
      icon: 'handshake' | 'shield' | 'pin';
      line1: string;
      line2: string;
    }> = [
      { icon: 'handshake', line1: 'Negociação', line2: 'Direta' },
      { icon: 'shield', line1: 'Compra', line2: 'Segura' },
      { icon: 'pin', line1: 'Atendimento', line2: 'em Todo o Brasil' },
    ];

    const colW = pillarsAreaW / 3;
    const iconSz = Math.round(fH * 0.3);
    const labelFont = isVertical ? s(20) : isPortrait ? s(15.5) : s(13);

    pillars.forEach((p, idx) => {
      const colX = pad + idx * colW;
      const cx = colX + colW * 0.5;

      if (idx > 0) {
        ctx.fillStyle = 'rgba(249, 115, 22, 0.35)';
        ctx.fillRect(
          Math.round(colX),
          Math.round(fY + fH * 0.18),
          Math.max(1, s(1.5)),
          Math.round(fH * 0.64)
        );
      }

      drawTrustFooterVectorIcon(
        ctx,
        p.icon,
        cx,
        fY + Math.round(fH * 0.28),
        iconSz,
        accentOrange
      );

      ctx.save();
      ctx.fillStyle = '#ffffff';
      ctx.font = `700 ${labelFont}px ${FONT_BODY}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(p.line1, cx, fY + Math.round(fH * 0.61));
      ctx.fillText(p.line2, cx, fY + Math.round(fH * 0.8));
      ctx.restore();
    });

    // Bottom-Right "Caminhões - em Oferta -" Speed Truck Emblem
    withElementTransform(
      ctx,
      width,
      height,
      'footerBadge',
      width - pad - badgeW,
      fY + fH * 0.54 - badgeH * 0.5,
      badgeW,
      badgeH,
      58,
      input,
      () => {
        drawBottomRightSpeedTruckBadge(
          ctx,
          width - pad,
          fY + fH * 0.54,
          badgeW,
          badgeH,
          s,
          accentOrange,
          accentGold,
          input.footerBadgeLine1Override?.trim(),
          input.footerBadgeLine2Override?.trim(),
          activeFontFamily
        );
      }
    );
  }

  // 9. Optional user-uploaded transparent PNG Sticker / Overlay
  if (input.customStickerImg) {
    const stBox = Math.round(Math.min(width, height) * 0.22);
    const pos = input.customStickerPosition || 'topo-direita';
    const stX = pos === 'inferior-esquerdo' ? pad : width - pad - stBox;
    const stY =
      pos === 'centro-direita'
        ? Math.round(height * 0.42 - stBox * 0.5)
        : pos === 'inferior-esquerdo'
          ? Math.round(height * 0.56 - stBox * 0.5)
          : pad + s(190);

    withElementTransform(
      ctx,
      width,
      height,
      'sticker',
      stX,
      stY,
      stBox,
      stBox,
      92,
      input,
      () => {
        drawCustomOverlaySticker(
          ctx,
          input.customStickerImg!,
          width,
          height,
          pos,
          s
        );
      }
    );
  }

  if (animHooks?.drawReelsGuides) {
    animHooks.drawReelsGuides();
  }

  ctx.restore();
}

/**
 * 16:9 Landscape Card Adaptation ("Mesmo Padrão nos 4 Formatos") preserving the exact
 * visual identity (3D Truck Shield, Slanted Year & Status badges, 3D Chrome Brand Emblem,
 * 3-photo strip, spec bar, slanted orange price ribbon & green WhatsApp button).
 */
function drawAnuncioOficialWideCard(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  input: AnuncioOficialRenderInput,
  cfg: {
    s: (n: number) => number;
    accentOrange: string;
    accentGold: string;
    accentDeep: string;
    brandKey: ReturnType<typeof detectTruckBrandKey>;
    whitePart: string;
    orangePart: string;
    yearDigits: string;
    photoFilterCss: string;
    heroAdj: PhotoFrameAdjustment;
  }
): void {
  const {
    s,
    accentOrange,
    accentGold,
    accentDeep,
    brandKey,
    whitePart,
    orangePart,
    yearDigits,
    photoFilterCss,
    heroAdj,
  } = cfg;

  const pad = s(22);
  const headerH = s(92);
  const footerH = s(64);
  const bodyTopY = headerH + s(6);
  const bodyH = height - bodyTopY - footerH - s(10);

  // Header
  const logoSize = Math.round(headerH * 0.82);
  if (input.customLogoImg) {
    ctx.save();
    drawRoundedRect(ctx, pad, s(10), logoSize, logoSize, s(12));
    ctx.clip();
    drawCoverImage(ctx, input.customLogoImg, pad, s(10), logoSize, logoSize, 'thumbnail');
    ctx.restore();
  } else {
    draw3dTruckShieldCrest(ctx, pad, s(8), logoSize, accentOrange, accentGold);
  }

  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#ffffff';
  ctx.font = `italic 900 ${s(30)}px ${FONT_DISPLAY_HEAVY}`;
  ctx.fillText(input.wordmark.line1 || 'Caminhões', pad + logoSize + s(12), s(12));

  ctx.fillStyle = accentOrange;
  ctx.font = `italic 900 ${s(26)}px ${FONT_DISPLAY_HEAVY}`;
  ctx.fillText(
    input.wordmark.line2 || 'à Venda Oficial',
    pad + logoSize + s(12),
    s(44)
  );
  ctx.restore();

  // Left Column: Hero Photo + ANO + Status Badges
  const leftW = Math.round((width - pad * 3) * 0.5);
  const rightX = pad * 2 + leftW;
  const rightW = width - pad - rightX;

  ctx.save();
  drawRoundedRect(ctx, pad, bodyTopY, leftW, bodyH, s(18));
  ctx.clip();
  if (input.heroPhoto) {
    drawCoverImage(
      ctx,
      input.heroPhoto,
      pad,
      bodyTopY,
      leftW,
      bodyH,
      'hero',
      heroAdj.offsetX,
      heroAdj.offsetY,
      heroAdj.zoom,
      photoFilterCss
    );
  }
  ctx.restore();

  ctx.save();
  drawRoundedRect(ctx, pad, bodyTopY, leftW, bodyH, s(18));
  ctx.strokeStyle = accentOrange;
  ctx.lineWidth = s(2.5);
  ctx.stroke();
  ctx.restore();

  // Year Badge on Hero
  drawSlantedParallelogramPath(ctx, pad + s(10), bodyTopY + s(10), s(96), s(58), s(8), s(10));
  ctx.fillStyle = 'rgba(5, 10, 24, 0.94)';
  ctx.fill();
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = s(1.8);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = `italic 900 ${s(14)}px ${FONT_DISPLAY_HEAVY}`;
  ctx.textAlign = 'center';
  ctx.fillText('ANO', pad + s(58), bodyTopY + s(27));
  ctx.fillStyle = accentOrange;
  ctx.font = `italic 900 ${s(24)}px ${FONT_DISPLAY_HEAVY}`;
  ctx.fillText(yearDigits, pad + s(58), bodyTopY + s(52));

  // Right Column: Title Bar + 3D Brand Emblem + Thumbs + Specs + Price + WhatsApp
  const titleH = s(68);
  const emblemR = s(40);
  const emblemCx = rightX + rightW - emblemR - s(4);
  const emblemCy = bodyTopY + titleH * 0.5;

  drawSlantedParallelogramPath(
    ctx,
    rightX,
    bodyTopY,
    rightW - emblemR * 1.4,
    titleH,
    s(18),
    s(14)
  );
  ctx.fillStyle = '#050d21';
  ctx.fill();
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = s(2);
  ctx.stroke();

  const fullTitle = orangePart ? `${whitePart} ${orangePart}` : whitePart;
  const tf = fitTextSize(
    ctx,
    fullTitle,
    rightW - emblemR * 2 - s(36),
    s(36),
    s(18),
    900,
    true,
    FONT_DISPLAY_HEAVY
  );
  ctx.save();
  ctx.font = `italic 900 ${tf}px ${FONT_DISPLAY_HEAVY}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(whitePart, rightX + s(20), bodyTopY + titleH * 0.52);
  if (orangePart) {
    const wW = ctx.measureText(whitePart).width;
    ctx.fillStyle = accentOrange;
    ctx.fillText(` ${orangePart}`, rightX + s(20) + wW, bodyTopY + titleH * 0.52);
  }
  ctx.restore();

  drawTruckBrandEmblemBadge(
    ctx,
    emblemCx,
    emblemCy,
    emblemR,
    brandKey,
    input.headlineParts.brandLine
  );

  // Thumbs in Right Column
  let curRightY = bodyTopY + titleH + s(10);
  const extraPhotos = input.showThumbnails ? input.extraPhotos.slice(0, 3) : [];
  if (extraPhotos.length > 0) {
    const tH = s(92);
    const tGap = s(8);
    const tW = Math.floor((rightW - tGap * (extraPhotos.length - 1)) / extraPhotos.length);
    extraPhotos.forEach((p, idx) => {
      const tx = rightX + idx * (tW + tGap);
      ctx.save();
      drawRoundedRect(ctx, tx, curRightY, tW, tH, s(10));
      ctx.clip();
      drawCoverImage(ctx, p, tx, curRightY, tW, tH, 'thumbnail', 0, 0, 1, photoFilterCss);
      ctx.restore();
      drawRoundedRect(ctx, tx, curRightY, tW, tH, s(10));
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = s(1.6);
      ctx.stroke();
    });
    curRightY += tH + s(10);
  }

  // Spec Bar
  const specH = s(46);
  drawRoundedRect(ctx, rightX, curRightY, rightW, specH, s(16));
  ctx.fillStyle = 'rgba(5, 11, 24, 0.96)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
  ctx.lineWidth = s(1.5);
  ctx.stroke();

  const specs = input.specs.slice(0, 4);
  const colW = rightW / Math.max(1, specs.length);
  specs.forEach((it, idx) => {
    const cx = rightX + idx * colW;
    const midY = curRightY + specH * 0.5;
    drawTruckSpecVectorIcon(ctx, it.icon, cx + s(20), midY, s(22), accentOrange, '#030816');
    const label = it.subtext ? `${it.text}/${it.subtext}` : it.text;
    const fitted = fitTextWithEllipsis(ctx, label, colW - s(38), s(14), s(10), 700, false, FONT_BODY);
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 ${fitted.fontSize}px ${FONT_BODY}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(fitted.text, cx + s(34), midY);
  });
  curRightY += specH + s(10);

  // Price + WhatsApp CTA Row
  const remH = Math.max(s(64), bodyTopY + bodyH - curRightY);
  const pW = Math.round(rightW * 0.52);
  drawSlantedParallelogramPath(ctx, rightX, curRightY, pW, remH, s(12), s(14));
  const ribGrad = ctx.createLinearGradient(rightX, curRightY, rightX + pW, curRightY + remH);
  ribGrad.addColorStop(0, '#fbbf24');
  ribGrad.addColorStop(0.5, accentOrange);
  ribGrad.addColorStop(1, accentDeep);
  ctx.fillStyle = ribGrad;
  ctx.fill();

  ctx.fillStyle = '#040916';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = `italic 900 ${s(12)}px ${FONT_DISPLAY_HEAVY}`;
  ctx.fillText('APENAS', rightX + s(20), curRightY + s(8));

  const fullPrice = `${input.pricePrefix ? `${input.pricePrefix} ` : ''}${input.priceAmount}`;
  const pf = fitTextSize(ctx, fullPrice, pW - s(32), s(34), s(18), 900, true, FONT_DISPLAY_HEAVY);
  ctx.font = `italic 900 ${pf}px ${FONT_DISPLAY_HEAVY}`;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(fullPrice, rightX + s(18), curRightY + remH - s(12));

  // Green WhatsApp CTA
  const wX = rightX + pW + s(10);
  const wW = rightW - pW - s(10);
  drawRoundedRect(ctx, wX, curRightY, wW, remH, Math.round(remH * 0.46));
  ctx.fillStyle = '#16a34a';
  ctx.fill();
  drawWhatsAppOfficialBubble(ctx, wX + s(26), curRightY + remH * 0.5, s(16));

  const rawPhone =
    (input.whatsappText || '').replace(/^whatsapp\s*/i, '').trim() || '(49) 99936-2681';
  const wf = fitTextSize(ctx, rawPhone, wW - s(54), s(20), s(12), 900, false, FONT_DISPLAY_HEAVY);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 ${wf}px ${FONT_DISPLAY_HEAVY}`;
  ctx.fillText(rawPhone, wX + s(44) + (wW - s(52)) * 0.5, curRightY + remH * 0.38);
  ctx.font = `700 ${s(13)}px ${FONT_BODY}`;
  ctx.fillText('Entre em Contato', wX + s(44) + (wW - s(52)) * 0.5, curRightY + remH * 0.72);

  // Footer
  const fY = height - footerH;
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = s(2);
  ctx.beginPath();
  ctx.moveTo(pad, fY);
  ctx.lineTo(width - pad, fY);
  ctx.stroke();

  ctx.fillStyle = '#e2e8f0';
  ctx.font = `700 ${s(14)}px ${FONT_BODY}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    'Negociação Direta   •   Compra Segura   •   Atendimento em Todo o Brasil',
    pad,
    fY + footerH * 0.5
  );

  drawBottomRightSpeedTruckBadge(
    ctx,
    width - pad,
    fY + footerH * 0.52,
    s(210),
    Math.round(footerH * 0.78),
    s,
    accentOrange,
    accentGold
  );
}
