import type { jsPDF as JsPDFType } from 'jspdf';
import type {
  DatasheetFontFamily,
  DatasheetIconName,
  DatasheetThemeMode,
} from './truckDatasheet';

export type RgbColor = [number, number, number];

export interface DatasheetPdfPalette {
  mode: DatasheetThemeMode;
  pageBg: RgbColor;
  mastheadBg: RgbColor;
  mastheadCardBg: RgbColor;
  brandBlue: RgbColor;
  brandBlueDeep: RgbColor;
  skyCyan: RgbColor;
  gold: RgbColor;
  amber: RgbColor;
  emerald: RgbColor;
  emeraldBg: RgbColor;
  emeraldBorder: RgbColor;
  cardBg: RgbColor;
  cardMutedBg: RgbColor;
  cardBorder: RgbColor;
  textPrimary: RgbColor;
  textSecondary: RgbColor;
  textMuted: RgbColor;
  iconPillBg: RgbColor;
  iconStroke: RgbColor;
  sectionBarBg: RgbColor;
  sectionBarText: RgbColor;
  noteBg: RgbColor;
  noteBorder: RgbColor;
  noteTitle: RgbColor;
  contactBg: RgbColor;
  contactBorder: RgbColor;
  photoFrameBg: RgbColor;
}

export function getDatasheetPdfPalette(mode: DatasheetThemeMode = 'claro'): DatasheetPdfPalette {
  if (mode === 'escuro') {
    return {
      mode: 'escuro',
      pageBg: [4, 10, 24], // #040a18 — exact site dark bg
      mastheadBg: [3, 7, 19], // #030713
      mastheadCardBg: [9, 19, 43], // #09132b
      brandBlue: [24, 119, 242], // #1877f2
      brandBlueDeep: [29, 78, 216], // #1d4ed8
      skyCyan: [56, 189, 248], // #38bdf8
      gold: [250, 204, 21], // #facc15
      amber: [245, 158, 11], // #f59e0b
      emerald: [52, 211, 153], // #34d399
      emeraldBg: [6, 40, 32],
      emeraldBorder: [16, 185, 129],
      cardBg: [9, 19, 43], // #09132b
      cardMutedBg: [13, 27, 58],
      cardBorder: [30, 58, 110],
      textPrimary: [248, 250, 252],
      textSecondary: [226, 232, 240],
      textMuted: [148, 163, 184],
      iconPillBg: [17, 38, 82],
      iconStroke: [56, 189, 248],
      sectionBarBg: [13, 27, 58],
      sectionBarText: [248, 250, 252],
      noteBg: [38, 28, 8],
      noteBorder: [202, 138, 4],
      noteTitle: [250, 204, 21],
      contactBg: [9, 19, 43],
      contactBorder: [56, 189, 248],
      photoFrameBg: [7, 15, 34],
    };
  }

  // Default 'claro': Site Navy Masthead + Crisp Editorial A4 Reading Canvas
  return {
    mode: 'claro',
    pageBg: [255, 255, 255],
    mastheadBg: [4, 10, 24], // #040a18 — exact site header navy
    mastheadCardBg: [12, 26, 58],
    brandBlue: [24, 119, 242], // #1877f2
    brandBlueDeep: [29, 78, 216], // #1d4ed8
    skyCyan: [56, 189, 248], // #38bdf8
    gold: [250, 204, 21], // #facc15
    amber: [217, 119, 6], // #d97706
    emerald: [21, 128, 61], // #15803d
    emeraldBg: [236, 253, 245], // #ecfdf5
    emeraldBorder: [16, 185, 129], // #10b981
    cardBg: [255, 255, 255],
    cardMutedBg: [248, 250, 252], // #f8fafc
    cardBorder: [226, 232, 240], // #e2e8f0
    textPrimary: [15, 23, 42], // #0f172a
    textSecondary: [51, 65, 85], // #334155
    textMuted: [100, 116, 139], // #64748b
    iconPillBg: [239, 246, 255], // #eff6ff
    iconStroke: [24, 119, 242], // #1877f2
    sectionBarBg: [7, 17, 39], // #071127
    sectionBarText: [255, 255, 255],
    noteBg: [254, 252, 232],
    noteBorder: [234, 179, 8],
    noteTitle: [133, 77, 14],
    contactBg: [248, 250, 252],
    contactBorder: [24, 119, 242],
    photoFrameBg: [241, 245, 249],
  };
}

export interface PdfPhotoSlot {
  x: number;
  y: number;
  w: number;
  h: number;
  role: 'hero' | 'thumb';
  aspectRatio: number;
}

export interface PdfPhotoShowcaseLayout {
  slots: PdfPhotoSlot[];
  highlightPanel: { x: number; y: number; w: number; h: number } | null;
  totalHeight: number;
}

/**
 * Computes balanced photographic bounding boxes for 1 to 5 truck photos so every
 * frame maintains a natural camera aspect ratio (1.02:1 to 1.84:1) — never
 * slicing trucks into extreme panoramic strips.
 */
export function computePhotoShowcaseLayout(
  photoCount: number,
  originX: number,
  originY: number,
  contentW: number,
  maxHeight = 72
): PdfPhotoShowcaseLayout {
  const count = Math.max(0, Math.min(5, photoCount));
  if (count === 0) {
    return { slots: [], highlightPanel: null, totalHeight: 0 };
  }

  const gap = 3;
  const totalH = Math.max(58, Math.min(76, maxHeight));

  if (count === 1) {
    // Hero 122×totalH (1.65–1.85:1) + Right Quick Highlights Strip 57×totalH
    const heroW = 122;
    const sideW = contentW - heroW - gap;
    return {
      slots: [
        { x: originX, y: originY, w: heroW, h: totalH, role: 'hero', aspectRatio: heroW / totalH },
      ],
      highlightPanel: { x: originX + heroW + gap, y: originY, w: sideW, h: totalH },
      totalHeight: totalH,
    };
  }

  if (count === 2) {
    // Two balanced side-by-side showroom frames (~1.48:1 — classic 4:3 / 3:2)
    const w = (contentW - gap) / 2;
    const h = Math.min(60, totalH);
    return {
      slots: [
        { x: originX, y: originY, w, h, role: 'hero', aspectRatio: w / h },
        { x: originX + w + gap, y: originY, w, h, role: 'thumb', aspectRatio: w / h },
      ],
      highlightPanel: null,
      totalHeight: h,
    };
  }

  if (count === 3) {
    // Left Hero 115×totalH (~1.6:1) + Right 2 stacked 64×half (~1.8:1)
    const heroW = 115;
    const rightW = contentW - heroW - gap;
    const rightH = (totalH - gap) / 2;
    const rx = originX + heroW + gap;
    return {
      slots: [
        { x: originX, y: originY, w: heroW, h: totalH, role: 'hero', aspectRatio: heroW / totalH },
        { x: rx, y: originY, w: rightW, h: rightH, role: 'thumb', aspectRatio: rightW / rightH },
        {
          x: rx,
          y: originY + rightH + gap,
          w: rightW,
          h: rightH,
          role: 'thumb',
          aspectRatio: rightW / rightH,
        },
      ],
      highlightPanel: null,
      totalHeight: totalH,
    };
  }

  if (count === 4) {
    // Left Hero 106×totalH (~1.5:1) + Right Top 73×52% + Right Bottom 2
    const heroW = 106;
    const rightW = contentW - heroW - gap;
    const rx = originX + heroW + gap;
    const topH = Math.round(totalH * 0.52 * 10) / 10;
    const botH = totalH - topH - gap;
    const subGap = 2.5;
    const botW = (rightW - subGap) / 2;
    return {
      slots: [
        { x: originX, y: originY, w: heroW, h: totalH, role: 'hero', aspectRatio: heroW / totalH },
        { x: rx, y: originY, w: rightW, h: topH, role: 'thumb', aspectRatio: rightW / topH },
        {
          x: rx,
          y: originY + topH + gap,
          w: botW,
          h: botH,
          role: 'thumb',
          aspectRatio: botW / botH,
        },
        {
          x: rx + botW + subGap,
          y: originY + topH + gap,
          w: botW,
          h: botH,
          role: 'thumb',
          aspectRatio: botW / botH,
        },
      ],
      highlightPanel: null,
      totalHeight: totalH,
    };
  }

  // 5 photos: Classic 1 + 4 Bento Grid -> Left Hero 102×totalH (~1.45:1) + Right 2×2
  const heroW = 102;
  const rightW = contentW - heroW - gap;
  const rx = originX + heroW + gap;
  const subGap = 2.4;
  const cellW = (rightW - subGap) / 2;
  const cellH = (totalH - subGap) / 2;
  return {
    slots: [
      { x: originX, y: originY, w: heroW, h: totalH, role: 'hero', aspectRatio: heroW / totalH },
      { x: rx, y: originY, w: cellW, h: cellH, role: 'thumb', aspectRatio: cellW / cellH },
      {
        x: rx + cellW + subGap,
        y: originY,
        w: cellW,
        h: cellH,
        role: 'thumb',
        aspectRatio: cellW / cellH,
      },
      {
        x: rx,
        y: originY + cellH + subGap,
        w: cellW,
        h: cellH,
        role: 'thumb',
        aspectRatio: cellW / cellH,
      },
      {
        x: rx + cellW + subGap,
        y: originY + cellH + subGap,
        w: cellW,
        h: cellH,
        role: 'thumb',
        aspectRatio: cellW / cellH,
      },
    ],
    highlightPanel: null,
    totalHeight: totalH,
  };
}

// ============================================================================
// Site Font Embedding (Outfit Bold + Plus Jakarta Sans Regular & Bold)
// ============================================================================

const fontBase64Cache = new Map<string, string>();

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  if (typeof btoa === 'function') {
    return btoa(binary);
  }
  return Buffer.from(bytes).toString('base64');
}

async function fetchFontAsBase64(publicPath: string): Promise<string | null> {
  const cached = fontBase64Cache.get(publicPath);
  if (cached) return cached;

  try {
    if (typeof window !== 'undefined' && typeof fetch === 'function') {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 4500);
      try {
        const res = await fetch(publicPath, { signal: controller.signal });
        if (res.ok) {
          const buf = await res.arrayBuffer();
          if (buf.byteLength > 1000) {
            const b64 = arrayBufferToBase64(buf);
            fontBase64Cache.set(publicPath, b64);
            return b64;
          }
        }
      } finally {
        window.clearTimeout(timer);
      }
    }
  } catch {
    // Graceful fallback handled below
  }

  // Node.js fallback (for CLI / visual verification scripts)
  if (typeof process !== 'undefined' && process.versions?.node) {
    try {
      const fs = await import('node:fs/promises');
      const path = await import('node:path');
      const diskPath = path.join(process.cwd(), 'public', publicPath.replace(/^\/+/, ''));
      const data = await fs.readFile(diskPath);
      if (data.byteLength > 1000) {
        const b64 = data.toString('base64');
        fontBase64Cache.set(publicPath, b64);
        return b64;
      }
    } catch {
      return null;
    }
  }

  return null;
}

export interface ResolvedPdfFonts {
  displayFont: string;
  bodyFont: string;
  isSiteFontEmbedded: boolean;
}

/**
 * Registers the official Caminhões à Venda site fonts (Outfit + Plus Jakarta Sans)
 * on the jsPDF instance when `fontFamily === 'site'`. Falls back safely to
 * Helvetica if fonts cannot be loaded.
 */
export async function registerDatasheetFonts(
  doc: JsPDFType,
  fontFamily: DatasheetFontFamily
): Promise<ResolvedPdfFonts> {
  if (fontFamily !== 'site') {
    return {
      displayFont: fontFamily,
      bodyFont: fontFamily,
      isSiteFontEmbedded: false,
    };
  }

  try {
    const [outfitBold, jakartaRegular, jakartaBold] = await Promise.all([
      fetchFontAsBase64('/fonts/Outfit-Bold.ttf'),
      fetchFontAsBase64('/fonts/PlusJakartaSans-Regular.ttf'),
      fetchFontAsBase64('/fonts/PlusJakartaSans-Bold.ttf'),
    ]);

    if (outfitBold && jakartaRegular && jakartaBold) {
      doc.addFileToVFS('Outfit-Bold.ttf', outfitBold);
      doc.addFont('Outfit-Bold.ttf', 'Outfit', 'bold');
      doc.addFont('Outfit-Bold.ttf', 'Outfit', 'normal');

      doc.addFileToVFS('PlusJakartaSans-Regular.ttf', jakartaRegular);
      doc.addFont('PlusJakartaSans-Regular.ttf', 'PlusJakartaSans', 'normal');

      doc.addFileToVFS('PlusJakartaSans-Bold.ttf', jakartaBold);
      doc.addFont('PlusJakartaSans-Bold.ttf', 'PlusJakartaSans', 'bold');

      return {
        displayFont: 'Outfit',
        bodyFont: 'PlusJakartaSans',
        isSiteFontEmbedded: true,
      };
    }
  } catch {
    // Fallback to helvetica
  }

  return {
    displayFont: 'helvetica',
    bodyFont: 'helvetica',
    isSiteFontEmbedded: false,
  };
}

// ============================================================================
// Vector Site Brand Emblem (exact vector translation of /public/icon.svg)
// ============================================================================

export function drawSiteBrandLogo(
  doc: JsPDFType,
  x: number,
  y: number,
  sizeMm = 12
): void {
  const s = sizeMm / 64;
  const px = (v: number) => x + v * s;
  const py = (v: number) => y + v * s;

  // Outer rounded navy badge + subtle electric blue border
  doc.setFillColor(4, 10, 24);
  doc.setDrawColor(29, 78, 216);
  doc.setLineWidth(Math.max(0.28, 2 * s));
  doc.roundedRect(x, y, sizeMm, sizeMm, 13 * s, 13 * s, 'FD');

  // Cargo box (#1d4ed8)
  doc.setFillColor(29, 78, 216);
  doc.roundedRect(px(10), py(20), 31 * s, 21 * s, 2.5 * s, 2.5 * s, 'F');

  // Truck cab (#38bdf8) — beveled polygon
  doc.setFillColor(56, 189, 248);
  doc.roundedRect(px(41), py(25), 14 * s, 16 * s, 2.5 * s, 2.5 * s, 'F');

  // Windshield (#040a18)
  doc.setFillColor(4, 10, 24);
  doc.roundedRect(px(43.5), py(27.5), 8.2 * s, 4.6 * s, 1 * s, 1 * s, 'F');

  // Yellow & Silver cargo stripes (#facc15 & #e2e8f0)
  doc.setFillColor(250, 204, 21);
  doc.roundedRect(px(15), py(25), 20 * s, 3.2 * s, 1.4 * s, 1.4 * s, 'F');
  doc.setFillColor(226, 232, 240);
  doc.roundedRect(px(15), py(31), 14 * s, 2.8 * s, 1.2 * s, 1.2 * s, 'F');

  // Front & rear wheels (#0f172a with #facc15 gold rims & hubs)
  const drawWheel = (cx: number, cy: number) => {
    doc.setFillColor(15, 23, 42);
    doc.setDrawColor(250, 204, 21);
    doc.setLineWidth(Math.max(0.32, 2.3 * s));
    doc.circle(px(cx), py(cy), 5.3 * s, 'FD');
    doc.setFillColor(250, 204, 21);
    doc.circle(px(cx), py(cy), 1.8 * s, 'F');
  };
  drawWheel(20, 43);
  drawWheel(46, 43);
}

/**
 * Draws the site's signature `.horizon-glow` multi-tone accent rule
 * (deep blue -> electric blue -> bright cyan -> gold touch).
 */
export function drawSiteHorizonRule(
  doc: JsPDFType,
  x: number,
  y: number,
  width: number,
  height = 1.15
): void {
  const seg1 = width * 0.28;
  const seg2 = width * 0.44;
  const seg3 = width - seg1 - seg2;

  doc.setFillColor(29, 78, 216); // #1d4ed8
  doc.rect(x, y, seg1, height, 'F');
  doc.setFillColor(56, 189, 248); // #38bdf8
  doc.rect(x + seg1, y, seg2, height, 'F');
  doc.setFillColor(24, 119, 242); // #1877f2
  doc.rect(x + seg1 + seg2, y, seg3, height, 'F');

  // Subtle gold bottom hairline matching site gold accents
  doc.setFillColor(250, 204, 21);
  doc.rect(x, y + height, width, 0.35, 'F');
}

// ============================================================================
// Crisp Native Vector Icons (Lucide-style geometry in mm coordinates)
// ============================================================================

export function drawPdfIconBadge(
  doc: JsPDFType,
  icon: DatasheetIconName,
  x: number,
  y: number,
  boxSize: number,
  bgColor: RgbColor,
  strokeColor: RgbColor,
  radius = 1.6,
  borderColor?: RgbColor
): void {
  doc.setFillColor(...bgColor);
  if (borderColor) {
    doc.setDrawColor(...borderColor);
    doc.setLineWidth(0.25);
    doc.roundedRect(x, y, boxSize, boxSize, radius, radius, 'FD');
  } else {
    doc.roundedRect(x, y, boxSize, boxSize, radius, radius, 'F');
  }
  const iconSize = boxSize * 0.54;
  const offset = (boxSize - iconSize) / 2;
  drawPdfIcon(doc, icon, x + offset, y + offset, iconSize, strokeColor);
}

export function drawPdfIcon(
  doc: JsPDFType,
  icon: DatasheetIconName,
  x: number,
  y: number,
  size: number,
  color: RgbColor
): void {
  const u = size / 10; // 0..10 normalized icon grid
  const px = (vx: number) => x + vx * u;
  const py = (vy: number) => y + vy * u;

  doc.setDrawColor(...color);
  doc.setFillColor(...color);
  doc.setLineWidth(Math.max(0.28, size * 0.092));
  doc.setLineCap('round');
  doc.setLineJoin('round');

  switch (icon) {
    case 'truck': {
      // Cargo trailer + beveled cab + windshield + dual wheel hubs
      doc.roundedRect(px(0.7), py(2.0), 5.5 * u, 4.7 * u, 0.7 * u, 0.7 * u, 'S');
      doc.line(px(6.2), py(3.2), px(8.2), py(3.2));
      doc.line(px(8.2), py(3.2), px(9.3), py(4.9));
      doc.line(px(9.3), py(4.9), px(9.3), py(6.7));
      doc.line(px(6.2), py(6.7), px(9.3), py(6.7));
      doc.line(px(7.0), py(4.6), px(8.4), py(4.6));
      doc.circle(px(2.6), py(7.7), 1.05 * u, 'S');
      doc.circle(px(2.6), py(7.7), 0.3 * u, 'F');
      doc.circle(px(7.6), py(7.7), 1.05 * u, 'S');
      doc.circle(px(7.6), py(7.7), 0.3 * u, 'F');
      break;
    }
    case 'calendar': {
      doc.roundedRect(px(1.2), py(2.1), 7.6 * u, 6.8 * u, 1.1 * u, 1.1 * u, 'S');
      doc.line(px(1.2), py(4.3), px(8.8), py(4.3));
      doc.line(px(3.2), py(1.0), px(3.2), py(2.6));
      doc.line(px(6.8), py(1.0), px(6.8), py(2.6));
      doc.circle(px(3.3), py(6.1), 0.48 * u, 'F');
      doc.circle(px(5.0), py(6.1), 0.48 * u, 'F');
      doc.circle(px(6.7), py(6.1), 0.48 * u, 'F');
      doc.circle(px(3.3), py(7.5), 0.48 * u, 'F');
      doc.circle(px(5.0), py(7.5), 0.48 * u, 'F');
      break;
    }
    case 'gauge': {
      // Crisp speedometer dial + ticks + needle
      doc.circle(px(5.0), py(5.3), 3.8 * u, 'S');
      doc.line(px(2.6), py(5.3), px(3.3), py(5.3));
      doc.line(px(5.0), py(2.4), px(5.0), py(3.1));
      doc.line(px(7.4), py(5.3), px(6.7), py(5.3));
      doc.line(px(5.0), py(5.7), px(7.0), py(3.6));
      doc.circle(px(5.0), py(5.7), 0.78 * u, 'F');
      doc.line(px(2.7), py(7.5), px(7.3), py(7.5));
      break;
    }
    case 'box': {
      doc.roundedRect(px(1.3), py(2.1), 7.4 * u, 6.6 * u, 0.9 * u, 0.9 * u, 'S');
      doc.line(px(1.3), py(4.5), px(8.7), py(4.5));
      doc.line(px(5.0), py(2.1), px(5.0), py(8.7));
      doc.line(px(3.0), py(3.3), px(4.0), py(3.3));
      break;
    }
    case 'cog': {
      doc.circle(px(5.0), py(5.0), 3.0 * u, 'S');
      doc.circle(px(5.0), py(5.0), 1.2 * u, 'S');
      // 8 radial gear teeth
      doc.line(px(5.0), py(0.9), px(5.0), py(2.0));
      doc.line(px(5.0), py(8.0), px(5.0), py(9.1));
      doc.line(px(0.9), py(5.0), px(2.0), py(5.0));
      doc.line(px(8.0), py(5.0), px(9.1), py(5.0));
      doc.line(px(2.1), py(2.1), px(2.9), py(2.9));
      doc.line(px(7.1), py(7.1), px(7.9), py(7.9));
      doc.line(px(7.9), py(2.1), px(7.1), py(2.9));
      doc.line(px(2.9), py(7.1), px(2.1), py(7.9));
      break;
    }
    case 'zap': {
      doc.line(px(5.8), py(1.0), px(2.2), py(5.4));
      doc.line(px(2.2), py(5.4), px(5.0), py(5.4));
      doc.line(px(5.0), py(5.4), px(4.2), py(9.0));
      doc.line(px(4.2), py(9.0), px(7.8), py(4.6));
      doc.line(px(7.8), py(4.6), px(5.0), py(4.6));
      doc.line(px(5.0), py(4.6), px(5.8), py(1.0));
      break;
    }
    case 'sliders': {
      doc.line(px(1.3), py(2.7), px(8.7), py(2.7));
      doc.line(px(1.3), py(5.1), px(8.7), py(5.1));
      doc.line(px(1.3), py(7.5), px(8.7), py(7.5));
      doc.circle(px(3.5), py(2.7), 0.9 * u, 'F');
      doc.circle(px(6.6), py(5.1), 0.9 * u, 'F');
      doc.circle(px(4.3), py(7.5), 0.9 * u, 'F');
      break;
    }
    case 'fuel': {
      doc.roundedRect(px(1.5), py(1.6), 4.7 * u, 7.2 * u, 0.8 * u, 0.8 * u, 'S');
      doc.roundedRect(px(2.3), py(2.5), 3.1 * u, 2.0 * u, 0.35 * u, 0.35 * u, 'S');
      doc.line(px(6.2), py(3.2), px(7.9), py(3.2));
      doc.line(px(7.9), py(3.2), px(7.9), py(7.0));
      doc.line(px(7.9), py(7.0), px(6.9), py(7.7));
      doc.line(px(0.9), py(8.8), px(6.8), py(8.8));
      break;
    }
    case 'palette': {
      doc.circle(px(5.0), py(5.0), 3.7 * u, 'S');
      doc.circle(px(3.4), py(3.8), 0.65 * u, 'F');
      doc.circle(px(5.5), py(3.1), 0.65 * u, 'F');
      doc.circle(px(6.8), py(4.8), 0.65 * u, 'F');
      doc.circle(px(4.3), py(6.6), 0.78 * u, 'F');
      break;
    }
    case 'tag': {
      doc.line(px(1.7), py(1.7), px(5.3), py(1.7));
      doc.line(px(5.3), py(1.7), px(8.7), py(5.2));
      doc.line(px(8.7), py(5.2), px(5.2), py(8.7));
      doc.line(px(5.2), py(8.7), px(1.7), py(5.3));
      doc.line(px(1.7), py(5.3), px(1.7), py(1.7));
      doc.circle(px(3.6), py(3.6), 0.68 * u, 'F');
      break;
    }
    case 'mapPin': {
      doc.circle(px(5.0), py(3.9), 2.7 * u, 'S');
      doc.circle(px(5.0), py(3.9), 0.95 * u, 'F');
      doc.line(px(2.7), py(5.5), px(5.0), py(9.0));
      doc.line(px(7.3), py(5.5), px(5.0), py(9.0));
      break;
    }
    case 'phone': {
      doc.roundedRect(px(2.5), py(1.1), 5.0 * u, 7.8 * u, 1.1 * u, 1.1 * u, 'S');
      doc.line(px(4.2), py(2.2), px(5.8), py(2.2));
      doc.circle(px(5.0), py(7.5), 0.58 * u, 'F');
      break;
    }
    case 'shieldCheck': {
      doc.line(px(5.0), py(1.0), px(8.4), py(2.3));
      doc.line(px(8.4), py(2.3), px(8.1), py(5.6));
      doc.line(px(8.1), py(5.6), px(5.0), py(9.0));
      doc.line(px(5.0), py(9.0), px(1.9), py(5.6));
      doc.line(px(1.9), py(5.6), px(1.6), py(2.3));
      doc.line(px(1.6), py(2.3), px(5.0), py(1.0));
      doc.line(px(3.4), py(5.1), px(4.6), py(6.3));
      doc.line(px(4.6), py(6.3), px(6.9), py(3.7));
      break;
    }
    case 'star': {
      doc.line(px(5.0), py(1.1), px(6.1), py(3.8));
      doc.line(px(6.1), py(3.8), px(8.9), py(4.0));
      doc.line(px(8.9), py(4.0), px(6.7), py(5.9));
      doc.line(px(6.7), py(5.9), px(7.4), py(8.7));
      doc.line(px(7.4), py(8.7), px(5.0), py(7.1));
      doc.line(px(5.0), py(7.1), px(2.6), py(8.7));
      doc.line(px(2.6), py(8.7), px(3.3), py(5.9));
      doc.line(px(3.3), py(5.9), px(1.1), py(4.0));
      doc.line(px(1.1), py(4.0), px(3.9), py(3.8));
      doc.line(px(3.9), py(3.8), px(5.0), py(1.1));
      break;
    }
    case 'trendingDown': {
      doc.line(px(1.3), py(2.8), px(4.3), py(5.7));
      doc.line(px(4.3), py(5.7), px(6.0), py(4.0));
      doc.line(px(6.0), py(4.0), px(8.7), py(7.2));
      doc.line(px(6.4), py(7.2), px(8.7), py(7.2));
      doc.line(px(8.7), py(5.0), px(8.7), py(7.2));
      break;
    }
    case 'fileText': {
      doc.roundedRect(px(1.8), py(1.1), 6.4 * u, 7.8 * u, 0.9 * u, 0.9 * u, 'S');
      doc.line(px(3.2), py(3.3), px(6.8), py(3.3));
      doc.line(px(3.2), py(5.1), px(6.8), py(5.1));
      doc.line(px(3.2), py(6.9), px(5.5), py(6.9));
      break;
    }
    case 'user': {
      doc.circle(px(5.0), py(3.2), 1.8 * u, 'S');
      doc.line(px(1.9), py(8.5), px(2.9), py(6.6));
      doc.line(px(2.9), py(6.6), px(7.1), py(6.6));
      doc.line(px(7.1), py(6.6), px(8.1), py(8.5));
      break;
    }
    case 'camera': {
      doc.roundedRect(px(1.1), py(2.8), 7.8 * u, 5.5 * u, 0.9 * u, 0.9 * u, 'S');
      doc.line(px(3.3), py(2.8), px(3.9), py(1.7));
      doc.line(px(3.9), py(1.7), px(6.1), py(1.7));
      doc.line(px(6.1), py(1.7), px(6.7), py(2.8));
      doc.circle(px(5.0), py(5.5), 1.5 * u, 'S');
      break;
    }
    case 'building': {
      // Institutional bank / dealership building
      doc.roundedRect(px(1.8), py(1.4), 6.4 * u, 7.4 * u, 0.7 * u, 0.7 * u, 'S');
      doc.line(px(1.0), py(8.8), px(9.0), py(8.8));
      doc.line(px(3.5), py(3.2), px(4.3), py(3.2));
      doc.line(px(5.7), py(3.2), px(6.5), py(3.2));
      doc.line(px(3.5), py(5.0), px(4.3), py(5.0));
      doc.line(px(5.7), py(5.0), px(6.5), py(5.0));
      doc.line(px(4.4), py(8.8), px(4.4), py(6.8));
      doc.line(px(4.4), py(6.8), px(5.6), py(6.8));
      doc.line(px(5.6), py(6.8), px(5.6), py(8.8));
      break;
    }
    case 'scale': {
      // Legal balance scale for contracts
      doc.line(px(5.0), py(1.4), px(5.0), py(8.6));
      doc.line(px(2.6), py(8.6), px(7.4), py(8.6));
      doc.line(px(1.6), py(3.0), px(8.4), py(3.0));
      doc.line(px(2.4), py(3.0), px(1.4), py(5.8));
      doc.line(px(2.4), py(3.0), px(3.4), py(5.8));
      doc.line(px(1.2), py(5.8), px(3.6), py(5.8));
      doc.line(px(7.6), py(3.0), px(6.6), py(5.8));
      doc.line(px(7.6), py(3.0), px(8.6), py(5.8));
      doc.line(px(6.4), py(5.8), px(8.8), py(5.8));
      break;
    }
    case 'creditCard': {
      doc.roundedRect(px(1.1), py(2.2), 7.8 * u, 5.6 * u, 0.9 * u, 0.9 * u, 'S');
      doc.line(px(1.1), py(4.3), px(8.9), py(4.3));
      doc.line(px(2.5), py(6.2), px(4.6), py(6.2));
      break;
    }
    case 'award': {
      // Valuation seal / ribbon medal
      doc.circle(px(5.0), py(3.8), 2.5 * u, 'S');
      doc.circle(px(5.0), py(3.8), 0.9 * u, 'F');
      doc.line(px(3.8), py(6.1), px(3.2), py(9.0));
      doc.line(px(3.2), py(9.0), px(5.0), py(7.9));
      doc.line(px(5.0), py(7.9), px(6.8), py(9.0));
      doc.line(px(6.8), py(9.0), px(6.2), py(6.1));
      break;
    }
    case 'mail': {
      doc.roundedRect(px(1.2), py(2.1), 7.6 * u, 5.8 * u, 0.8 * u, 0.8 * u, 'S');
      doc.line(px(1.5), py(2.6), px(5.0), py(5.3));
      doc.line(px(8.5), py(2.6), px(5.0), py(5.3));
      break;
    }
    case 'truckFront': {
      // Front-view heavy truck cabin with windshield, grille, headlights & wheels
      doc.roundedRect(px(2.0), py(1.3), 6.0 * u, 6.2 * u, 1.0 * u, 1.0 * u, 'S');
      doc.roundedRect(px(2.7), py(2.1), 4.6 * u, 2.2 * u, 0.4 * u, 0.4 * u, 'S');
      doc.line(px(3.2), py(5.3), px(6.8), py(5.3));
      doc.line(px(3.5), py(6.1), px(6.5), py(6.1));
      doc.circle(px(2.9), py(6.6), 0.45 * u, 'F');
      doc.circle(px(7.1), py(6.6), 0.45 * u, 'F');
      doc.line(px(2.8), py(7.5), px(2.8), py(8.8));
      doc.line(px(7.2), py(7.5), px(7.2), py(8.8));
      doc.line(px(1.2), py(3.0), px(1.2), py(4.6));
      doc.line(px(8.8), py(3.0), px(8.8), py(4.6));
      break;
    }
    case 'engine': {
      // Heavy diesel engine block with intake, pulley & flywheel
      doc.roundedRect(px(2.1), py(3.0), 5.6 * u, 4.5 * u, 0.8 * u, 0.8 * u, 'S');
      doc.line(px(3.4), py(1.7), px(6.6), py(1.7));
      doc.line(px(5.0), py(1.7), px(5.0), py(3.0));
      doc.line(px(1.0), py(4.1), px(1.0), py(6.4));
      doc.line(px(1.0), py(5.2), px(2.1), py(5.2));
      doc.line(px(7.7), py(4.3), px(8.9), py(4.3));
      doc.line(px(8.9), py(3.6), px(8.9), py(7.0));
      doc.line(px(7.7), py(6.3), px(8.9), py(6.3));
      doc.circle(px(4.9), py(5.3), 1.15 * u, 'S');
      doc.circle(px(4.9), py(5.3), 0.45 * u, 'F');
      break;
    }
    case 'axle': {
      // H-shaped 4-wheel drivetrain / traction chassis icon
      doc.roundedRect(px(1.2), py(1.6), 1.6 * u, 2.8 * u, 0.4 * u, 0.4 * u, 'F');
      doc.roundedRect(px(1.2), py(5.6), 1.6 * u, 2.8 * u, 0.4 * u, 0.4 * u, 'F');
      doc.roundedRect(px(7.2), py(1.6), 1.6 * u, 2.8 * u, 0.4 * u, 0.4 * u, 'F');
      doc.roundedRect(px(7.2), py(5.6), 1.6 * u, 2.8 * u, 0.4 * u, 0.4 * u, 'F');
      doc.line(px(2.0), py(4.4), px(2.0), py(5.6));
      doc.line(px(8.0), py(4.4), px(8.0), py(5.6));
      doc.line(px(2.0), py(5.0), px(8.0), py(5.0));
      doc.circle(px(5.0), py(5.0), 0.85 * u, 'F');
      break;
    }
    case 'clipboardCheck': {
      // Rounded checkbox / clipboard verification badge
      doc.roundedRect(px(1.7), py(1.4), 6.6 * u, 7.2 * u, 1.1 * u, 1.1 * u, 'S');
      doc.line(px(3.5), py(1.4), px(6.5), py(1.4));
      doc.line(px(3.2), py(5.3), px(4.5), py(6.6));
      doc.line(px(4.5), py(6.6), px(7.0), py(3.6));
      break;
    }
    case 'steeringWheel': {
      // Steering wheel with center hub & 3 spokes
      doc.circle(px(5.0), py(5.0), 3.7 * u, 'S');
      doc.circle(px(5.0), py(5.0), 1.1 * u, 'S');
      doc.line(px(1.4), py(4.5), px(3.9), py(4.9));
      doc.line(px(8.6), py(4.5), px(6.1), py(4.9));
      doc.line(px(5.0), py(6.1), px(5.0), py(8.6));
      break;
    }
    case 'suspension': {
      // Diagonal coil-over shock absorber
      doc.circle(px(2.2), py(7.8), 0.85 * u, 'S');
      doc.circle(px(7.8), py(2.2), 0.85 * u, 'S');
      doc.line(px(2.8), py(7.2), px(7.2), py(2.8));
      doc.line(px(3.2), py(5.2), px(4.8), py(6.8));
      doc.line(px(4.2), py(4.2), px(5.8), py(5.8));
      doc.line(px(5.2), py(3.2), px(6.8), py(4.8));
      break;
    }
    case 'info': {
      doc.circle(px(5.0), py(5.0), 3.9 * u, 'S');
      doc.circle(px(5.0), py(3.1), 0.55 * u, 'F');
      doc.line(px(5.0), py(4.5), px(5.0), py(7.3));
      break;
    }
    case 'handshake': {
      // Stylized business handshake
      doc.line(px(1.2), py(4.6), px(3.4), py(2.8));
      doc.line(px(3.4), py(2.8), px(5.4), py(4.2));
      doc.line(px(8.8), py(4.6), px(6.6), py(2.8));
      doc.line(px(6.6), py(2.8), px(4.6), py(4.2));
      doc.line(px(1.6), py(5.4), px(4.6), py(7.6));
      doc.line(px(4.6), py(7.6), px(8.4), py(5.4));
      doc.line(px(3.6), py(5.4), px(5.6), py(6.6));
      doc.line(px(4.6), py(4.8), px(6.4), py(6.0));
      break;
    }
    case 'whatsapp': {
      doc.circle(px(5.0), py(4.8), 3.7 * u, 'S');
      doc.line(px(2.2), py(7.6), px(1.4), py(8.9));
      doc.line(px(1.4), py(8.9), px(3.3), py(8.3));
      doc.line(px(3.5), py(3.6), px(4.3), py(5.4));
      doc.line(px(4.3), py(5.4), px(6.3), py(6.3));
      break;
    }
    case 'check':
    default: {
      doc.line(px(1.7), py(5.4), px(4.1), py(7.7));
      doc.line(px(4.1), py(7.7), px(8.4), py(2.5));
      break;
    }
  }
}
