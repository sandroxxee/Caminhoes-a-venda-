import {
  FONT_DISPLAY_HEAVY,
  FONT_BODY,
  drawRoundedRectPath,
} from './canvasThemePrimitives';

/**
 * High-Precision 3D Vector Truck Brand Emblem Engine (Volvo, Scania, Volkswagen/VW, Ford, Iveco, Mercedes-Benz, MAN, DAF, Agrale).
 * Automatically detects the truck manufacturer from brandName, modelHighlight, or full headline
 * and renders authentic 3D chrome/metallic automotive badges (like the Volvo Iron Mark on the VM 330 Silo reference).
 */

export type TruckBrandKey =
  | 'volvo'
  | 'scania'
  | 'volkswagen'
  | 'ford'
  | 'iveco'
  | 'mercedes'
  | 'man'
  | 'daf'
  | 'agrale'
  | 'generic';

const MODEL_TOKEN_BRAND_MAP: Array<{ pattern: RegExp; brand: TruckBrandKey; label: string }> = [
  // Volvo
  {
    pattern: /\b(volvo|fh\s*\d{2,3}|fm\s*\d{2,3}|fmx\s*\d{2,3}|vm\s*\d{2,3}|nh\s*\d{1,2}|nl\s*\d{1,2})\b/i,
    brand: 'volvo',
    label: 'VOLVO',
  },
  // Scania
  {
    pattern: /\b(scania|opticruise|v8|streamline|highline|super\s+\d{3}|[rpgst]\s*-?\s*(?:360|380|400|410|420|440|450|460|480|500|540|560|580|620|770)|113[h]?|124[g]?|112)\b/i,
    brand: 'scania',
    label: 'SCANIA',
  },
  // Mercedes-Benz
  {
    pattern: /\b(mercedes(?:[-\s]*benz)?|m\.?\s*benz|mb\b|actros|axor|atego|accelo|arocs|atron|ls\s*\d{4}|l\s*1620|1620|1935|1938|2426|2428|2430|2544|2644|2651|1719|1419|710|1113|1313|1513)\b/i,
    brand: 'mercedes',
    label: 'MERCEDES-BENZ',
  },
  // Volkswagen / VW
  {
    pattern: /\b(volkswagen|vw\b|constellation|meteor|delivery|worker|titan|(?:8|9|10|11|13|15|17|19|23|24|25|26|30|31|32)[\.\s-]\d{3}|17250|24250|24280|19320|19330|25390|25420|8150|9150)\b/i,
    brand: 'volkswagen',
    label: 'VOLKSWAGEN',
  },
  // Ford
  {
    pattern: /\b(ford|cargo|f-\s*(?:350|4000|12000|14000)|c-\s*\d{4}|2422|2428|2429|1722|1723|1519|1317|815|816)\b/i,
    brand: 'ford',
    label: 'FORD',
  },
  // Iveco
  {
    pattern: /\b(iveco|s-way|stralis|tector|hi-way|hi-road|eurocargo|eurotech|vertis|daily|cursor)\b/i,
    brand: 'iveco',
    label: 'IVECO',
  },
  // MAN
  {
    pattern: /\b(man\b|tgx|tgs|tGM|tGL|28\.440|29\.440|29\.480|33\.440)\b/i,
    brand: 'man',
    label: 'MAN',
  },
  // DAF
  {
    pattern: /\b(daf\b|xf\s*\d{2,3}|cf\s*\d{2,3}|lf\s*\d{2,3}|xf\s*105)\b/i,
    brand: 'daf',
    label: 'DAF',
  },
  // Agrale
  {
    pattern: /\b(agrale|marru[aá]|a8700|a10000|14000\s*s)\b/i,
    brand: 'agrale',
    label: 'AGRALE',
  },
];

export function detectTruckBrandKey(
  brandText: string,
  modelText = '',
  fullHeadline = ''
): TruckBrandKey {
  const combined = `${brandText || ''} ${modelText || ''} ${fullHeadline || ''}`
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();

  for (const entry of MODEL_TOKEN_BRAND_MAP) {
    if (entry.pattern.test(combined)) {
      return entry.brand;
    }
  }
  return 'generic';
}

export function resolveTruckBrandDisplayName(brandKey: TruckBrandKey, rawBrand = ''): string {
  switch (brandKey) {
    case 'volvo':
      return 'VOLVO';
    case 'scania':
      return 'SCANIA';
    case 'volkswagen':
      return 'VOLKSWAGEN';
    case 'ford':
      return 'FORD';
    case 'iveco':
      return 'IVECO';
    case 'mercedes':
      return 'MERCEDES-BENZ';
    case 'man':
      return 'MAN';
    case 'daf':
      return 'DAF';
    case 'agrale':
      return 'AGRALE';
    default:
      return (rawBrand || 'PESADOS').trim().toUpperCase();
  }
}

/**
 * Strips leading brand word from a title so the model banner reads cleanly like "VM 330 Silo"
 * while the brand is represented by the 3D chrome vector emblem on the right.
 */
export function stripLeadingBrandFromModelTitle(rawHeadline: string): {
  modelDisplay: string;
  detectedBrand: TruckBrandKey;
} {
  const clean = (rawHeadline || '').trim();
  const detectedBrand = detectTruckBrandKey('', '', clean);
  const stripped = clean
    .replace(
      /^(?:mercedes[-\s]+benz|m\.?\s*benz|volkswagen|vw|volvo|scania|ford|iveco|man|daf|agrale)\s+/i,
      ''
    )
    .replace(/(?:[\s–—-]+)?(?:ano\s*)?(?:19|20)\d{2}(?:\s*\/\s*(?:19|20)?\d{2})?\s*$/i, '')
    .trim();
  return {
    modelDisplay: stripped || clean,
    detectedBrand,
  };
}

/**
 * Splits a model headline into the Metallic Silver-White main model code (e.g. "VM 330")
 * and the vibrant Orange-Gold implement/highlight word (e.g. "Silo") matching the reference image.
 */
export function splitModelMainAndHighlight(modelDisplay: string): {
  whitePart: string;
  orangePart: string;
} {
  const clean = (modelDisplay || 'Oferta Especial').trim().replace(/\s+/g, ' ');
  const words = clean.split(' ').filter(Boolean);
  if (words.length <= 1) {
    return { whitePart: clean, orangePart: '' };
  }
  if (words.length === 2) {
    return { whitePart: words[0], orangePart: words[1] };
  }
  // If 3+ words (e.g. "VM 330 Silo", "FH 540 6x4", "Constellation 24.280 Baú"),
  // keep the model prefix + numbers in silver-white and the trailing word(s) in orange-gold.
  if (/^\d/.test(words[1]) && words.length === 3) {
    return {
      whitePart: `${words[0]} ${words[1]}`,
      orangePart: words[2],
    };
  }
  return {
    whitePart: words.slice(0, -1).join(' '),
    orangePart: words[words.length - 1],
  };
}

function createChromeGradient(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number
): CanvasGradient {
  const grad = ctx.createLinearGradient(cx - r, cy - r, cx + r * 0.9, cy + r);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.18, '#e2e8f0');
  grad.addColorStop(0.36, '#94a3b8');
  grad.addColorStop(0.54, '#f8fafc');
  grad.addColorStop(0.76, '#64748b');
  grad.addColorStop(0.92, '#cbd5e1');
  grad.addColorStop(1, '#334155');
  return grad;
}

function drawChromeOuterMedallion(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  innerFillTop = '#07142e',
  innerFillBot = '#020714'
) {
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
  ctx.shadowBlur = Math.max(8, Math.round(radius * 0.28));
  ctx.shadowOffsetY = Math.max(3, Math.round(radius * 0.1));

  // Outer dark seal base
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fillStyle = '#030816';
  ctx.fill();
  ctx.restore();

  // Outer 3D Chrome Bevel Ring
  const outerRingW = Math.max(3, radius * 0.15);
  const ringRadius = radius - outerRingW * 0.55;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, ringRadius, 0, Math.PI * 2);
  ctx.strokeStyle = createChromeGradient(ctx, cx, cy, radius);
  ctx.lineWidth = outerRingW;
  ctx.stroke();

  // Inner dark metallic recess
  const innerR = radius - outerRingW * 1.05;
  const bgGrad = ctx.createRadialGradient(
    cx - innerR * 0.25,
    cy - innerR * 0.3,
    innerR * 0.08,
    cx,
    cy,
    innerR
  );
  bgGrad.addColorStop(0, innerFillTop);
  bgGrad.addColorStop(1, innerFillBot);
  ctx.beginPath();
  ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
  ctx.fillStyle = bgGrad;
  ctx.fill();

  // Crisp inner chrome highlight rim
  ctx.beginPath();
  ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.lineWidth = Math.max(1, radius * 0.025);
  ctx.stroke();
  ctx.restore();
}

/**
 * Renders an authentic 3D Metallic Chrome Vector Truck Brand Emblem at (cx, cy) with outer `radius`.
 */
export function drawTruckBrandEmblemBadge(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  brandKey: TruckBrandKey,
  rawBrandName = ''
): void {
  ctx.save();

  switch (brandKey) {
    case 'volvo': {
      // Authentic 3D Volvo Iron Mark (exact match to Volvo VM 330 Silo reference!)
      // Thick 3D metallic silver ring + diagonal top-right arrow protruding outside ring + royal blue VOLVO bar across center
      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.75)';
      ctx.shadowBlur = Math.max(10, Math.round(radius * 0.28));
      ctx.shadowOffsetY = Math.max(3, Math.round(radius * 0.1));

      const ringR = radius * 0.72;
      const ringW = Math.max(5, radius * 0.22);

      // Dark hollow cavity shadow disc behind the ring
      ctx.beginPath();
      ctx.arc(cx, cy, ringR + ringW * 0.36, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(2, 8, 23, 0.88)';
      ctx.fill();

      const chromeGrad = createChromeGradient(ctx, cx, cy, radius);

      // Diagonal arrow shaft + arrow head at 45° top-right
      const angle = -Math.PI / 4; // -45 deg (top-right)
      const tipDist = radius * 0.98;
      const tipX = cx + Math.cos(angle) * tipDist;
      const tipY = cy + Math.sin(angle) * tipDist;
      const shaftStartDist = ringR + ringW * 0.2;
      const shaftStartX = cx + Math.cos(angle) * shaftStartDist;
      const shaftStartY = cy + Math.sin(angle) * shaftStartDist;

      ctx.strokeStyle = chromeGrad;
      ctx.lineWidth = Math.max(4, radius * 0.17);
      ctx.lineCap = 'butt';
      ctx.beginPath();
      ctx.moveTo(shaftStartX, shaftStartY);
      ctx.lineTo(tipX - Math.cos(angle) * radius * 0.08, tipY - Math.sin(angle) * radius * 0.08);
      ctx.stroke();

      // Arrow wings at top-right corner
      const wingLen = radius * 0.34;
      ctx.fillStyle = chromeGrad;
      ctx.beginPath();
      ctx.moveTo(tipX, tipY);
      ctx.lineTo(tipX - wingLen, tipY);
      ctx.lineTo(tipX - wingLen, tipY + radius * 0.13);
      ctx.lineTo(tipX - radius * 0.13, tipY + radius * 0.13);
      ctx.lineTo(tipX - radius * 0.13, tipY + wingLen);
      ctx.lineTo(tipX, tipY + wingLen);
      ctx.closePath();
      ctx.fill();

      // Main 3D Metallic Chrome Volvo Circle Ring
      ctx.beginPath();
      ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
      ctx.strokeStyle = chromeGrad;
      ctx.lineWidth = ringW;
      ctx.stroke();

      // Inner dark bezel highlight
      ctx.beginPath();
      ctx.arc(cx, cy, ringR - ringW * 0.48, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.lineWidth = Math.max(1.5, radius * 0.035);
      ctx.stroke();

      // Outer specular rim on ring
      ctx.beginPath();
      ctx.arc(cx, cy, ringR + ringW * 0.46, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.lineWidth = Math.max(1.2, radius * 0.025);
      ctx.stroke();

      // Royal Blue horizontal bar across the Volvo ring
      const barW = (ringR + ringW * 0.56) * 2;
      const barH = Math.max(14, Math.round(radius * 0.31));
      const barX = cx - barW / 2;
      const barY = cy - barH / 2;

      drawRoundedRectPath(ctx, barX, barY, barW, barH, Math.max(2, radius * 0.04));
      const blueBarGrad = ctx.createLinearGradient(barX, barY, barX, barY + barH);
      blueBarGrad.addColorStop(0, '#1d4ed8');
      blueBarGrad.addColorStop(0.5, '#1e3a8a');
      blueBarGrad.addColorStop(1, '#0f215c');
      ctx.fillStyle = blueBarGrad;
      ctx.fill();

      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = Math.max(1.5, radius * 0.035);
      ctx.stroke();

      // Crisp white "VOLVO" Egyptian-serif bold wordmark inside the blue bar
      const fontSize = Math.max(9, Math.round(barH * 0.68));
      ctx.fillStyle = '#ffffff';
      ctx.font = `900 ${fontSize}px "Georgia", ${FONT_DISPLAY_HEAVY}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      // Spaced letters for authentic Volvo iron mark look
      ctx.fillText('V O L V O', cx, cy + radius * 0.015);
      ctx.restore();
      break;
    }

    case 'scania': {
      // Authentic Scania Medallion: Chrome ring, crimson-navy core, Golden Crowned Griffin emblem + SCANIA wordmark
      drawChromeOuterMedallion(ctx, cx, cy, radius, '#0c1e4a', '#040b1e');
      const chromeGrad = createChromeGradient(ctx, cx, cy, radius * 0.8);

      // Scania 4-point Gear/Sunburst rim points inside medallion
      ctx.save();
      ctx.strokeStyle = 'rgba(248, 250, 252, 0.35)';
      ctx.lineWidth = Math.max(1.5, radius * 0.04);
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 0.74, 0, Math.PI * 2);
      ctx.stroke();

      // Golden Crowned Griffin Silhouette above SCANIA bar
      const gY = cy - radius * 0.16;
      const gR = radius * 0.38;
      const goldGrad = ctx.createLinearGradient(cx - gR, gY - gR, cx + gR, gY + gR);
      goldGrad.addColorStop(0, '#fef08a');
      goldGrad.addColorStop(0.5, '#f59e0b');
      goldGrad.addColorStop(1, '#dc2626');

      // Crowned head vector
      ctx.fillStyle = goldGrad;
      ctx.beginPath();
      ctx.moveTo(cx - gR * 0.55, gY + gR * 0.45);
      ctx.quadraticCurveTo(cx - gR * 0.65, gY - gR * 0.25, cx - gR * 0.2, gY - gR * 0.55);
      // 3 crown spikes
      ctx.lineTo(cx - gR * 0.25, gY - gR * 0.95);
      ctx.lineTo(cx - gR * 0.02, gY - gR * 0.65);
      ctx.lineTo(cx + gR * 0.12, gY - gR * 1.0);
      ctx.lineTo(cx + gR * 0.25, gY - gR * 0.62);
      ctx.lineTo(cx + gR * 0.48, gY - gR * 0.88);
      ctx.lineTo(cx + gR * 0.42, gY - gR * 0.42);
      // Griffin beak & neck curve
      ctx.quadraticCurveTo(cx + gR * 0.85, gY - gR * 0.2, cx + gR * 0.45, gY + gR * 0.12);
      ctx.quadraticCurveTo(cx + gR * 0.25, gY + gR * 0.45, cx - gR * 0.55, gY + gR * 0.45);
      ctx.closePath();
      ctx.fill();

      // Metallic Blue & Chrome SCANIA Ribbon across lower half
      const barW = radius * 1.66;
      const barH = Math.max(13, Math.round(radius * 0.3));
      const barX = cx - barW / 2;
      const barY = cy + radius * 0.18;
      drawRoundedRectPath(ctx, barX, barY, barW, barH, Math.max(3, radius * 0.06));
      ctx.fillStyle = '#09193f';
      ctx.fill();
      ctx.strokeStyle = chromeGrad;
      ctx.lineWidth = Math.max(1.5, radius * 0.04);
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = `900 ${Math.max(9, Math.round(barH * 0.66))}px ${FONT_DISPLAY_HEAVY}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('SCANIA', cx, barY + barH * 0.52);
      ctx.restore();
      break;
    }

    case 'mercedes': {
      // Authentic 3D Chrome Mercedes-Benz Three-Pointed Star inside Chrome Ring
      drawChromeOuterMedallion(ctx, cx, cy, radius, '#0b1936', '#020614');
      const starR = radius * 0.77;
      const chromeGrad = createChromeGradient(ctx, cx, cy, starR);

      ctx.save();
      // Inner ring around star tips
      ctx.beginPath();
      ctx.arc(cx, cy, starR, 0, Math.PI * 2);
      ctx.strokeStyle = chromeGrad;
      ctx.lineWidth = Math.max(2.5, radius * 0.085);
      ctx.stroke();

      // 3D Faceted 3-Pointed Star
      const angles = [-Math.PI / 2, Math.PI / 6, (5 * Math.PI) / 6];
      const innerWaist = starR * 0.22;

      for (let i = 0; i < 3; i++) {
        const a = angles[i];
        const aLeft = a - Math.PI / 3;
        const aRight = a + Math.PI / 3;

        const tipX = cx + Math.cos(a) * (starR - radius * 0.03);
        const tipY = cy + Math.sin(a) * (starR - radius * 0.03);
        const leftX = cx + Math.cos(aLeft) * innerWaist;
        const leftY = cy + Math.sin(aLeft) * innerWaist;
        const rightX = cx + Math.cos(aRight) * innerWaist;
        const rightY = cy + Math.sin(aRight) * innerWaist;

        // Light facet
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(tipX, tipY);
        ctx.lineTo(leftX, leftY);
        ctx.closePath();
        ctx.fillStyle = '#f8fafc';
        ctx.fill();

        // Shaded chrome facet
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(tipX, tipY);
        ctx.lineTo(rightX, rightY);
        ctx.closePath();
        ctx.fillStyle = '#94a3b8';
        ctx.fill();
      }
      ctx.restore();
      break;
    }

    case 'volkswagen': {
      // Authentic 3D Chrome VW Emblem (interlocking V over W inside chrome ring on royal blue background)
      drawChromeOuterMedallion(ctx, cx, cy, radius, '#1d4ed8', '#0a1e5e');
      const r = radius * 0.68;
      const chromeGrad = createChromeGradient(ctx, cx, cy, r);

      ctx.save();
      ctx.strokeStyle = chromeGrad;
      ctx.lineWidth = Math.max(3, radius * 0.105);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Inner chrome ring
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();

      // Top "V"
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.42, cy - r * 0.72);
      ctx.lineTo(cx, cy + r * 0.02);
      ctx.lineTo(cx + r * 0.42, cy - r * 0.72);
      ctx.stroke();

      // Bottom "W"
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.68, cy - r * 0.22);
      ctx.lineTo(cx - r * 0.3, cy + r * 0.66);
      ctx.lineTo(cx, cy + r * 0.14);
      ctx.lineTo(cx + r * 0.3, cy + r * 0.66);
      ctx.lineTo(cx + r * 0.68, cy - r * 0.22);
      ctx.stroke();

      // Thin horizontal notch gap separating V and W
      ctx.strokeStyle = '#0d256e';
      ctx.lineWidth = Math.max(1.8, radius * 0.045);
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.22, cy + r * 0.05);
      ctx.lineTo(cx + r * 0.22, cy + r * 0.05);
      ctx.stroke();
      ctx.restore();
      break;
    }

    case 'ford': {
      // Authentic Ford Centennial Chrome-Framed Blue Oval inside medallion
      drawChromeOuterMedallion(ctx, cx, cy, radius, '#08142c', '#020612');
      const ovalRx = radius * 0.82;
      const ovalRy = radius * 0.5;
      const chromeGrad = createChromeGradient(ctx, cx, cy, radius);

      ctx.save();
      // Outer chrome oval rim
      ctx.beginPath();
      ctx.ellipse(cx, cy, ovalRx, ovalRy, 0, 0, Math.PI * 2);
      const blueOval = ctx.createRadialGradient(
        cx - ovalRx * 0.2,
        cy - ovalRy * 0.25,
        ovalRy * 0.1,
        cx,
        cy,
        ovalRx
      );
      blueOval.addColorStop(0, '#2563eb');
      blueOval.addColorStop(0.65, '#1d4ed8');
      blueOval.addColorStop(1, '#0c2166');
      ctx.fillStyle = blueOval;
      ctx.fill();
      ctx.strokeStyle = chromeGrad;
      ctx.lineWidth = Math.max(2.5, radius * 0.09);
      ctx.stroke();

      // Inner white hairline oval
      ctx.beginPath();
      ctx.ellipse(cx, cy, ovalRx * 0.89, ovalRy * 0.84, 0, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
      ctx.lineWidth = Math.max(1.2, radius * 0.028);
      ctx.stroke();

      // Iconic Ford Script Typography
      ctx.fillStyle = '#ffffff';
      ctx.font = `italic 900 ${Math.max(12, Math.round(radius * 0.48))}px "Georgia", ${FONT_DISPLAY_HEAVY}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Ford', cx, cy + radius * 0.02);
      ctx.restore();
      break;
    }

    case 'iveco': {
      // Authentic 3D Metallic Chrome IVECO Shield Medallion
      drawChromeOuterMedallion(ctx, cx, cy, radius, '#0a1c42', '#03091a');
      const barW = radius * 1.54;
      const barH = Math.max(14, Math.round(radius * 0.42));
      const barX = cx - barW / 2;
      const barY = cy - barH / 2;

      ctx.save();
      // Orange-gold speed accent arcs above & below IVECO
      ctx.strokeStyle = '#f97316';
      ctx.lineWidth = Math.max(2.2, radius * 0.065);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 0.66, -Math.PI * 0.72, -Math.PI * 0.28);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 0.66, Math.PI * 0.28, Math.PI * 0.72);
      ctx.stroke();

      // Bold Chrome "IVECO" geometric lettering
      const fontSz = Math.max(11, Math.round(barH * 0.76));
      ctx.fillStyle = '#ffffff';
      ctx.font = `900 ${fontSz}px ${FONT_DISPLAY_HEAVY}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('IVECO', cx, barY + barH * 0.52);
      ctx.restore();
      break;
    }

    case 'man': {
      // Authentic MAN Chrome Arch & Lion Crest Medallion
      drawChromeOuterMedallion(ctx, cx, cy, radius, '#0b1d45', '#020818');
      const chromeGrad = createChromeGradient(ctx, cx, cy, radius);

      ctx.save();
      // Iconic MAN curved upper arch
      ctx.strokeStyle = chromeGrad;
      ctx.lineWidth = Math.max(2.5, radius * 0.08);
      ctx.beginPath();
      ctx.arc(cx, cy + radius * 0.08, radius * 0.66, Math.PI * 1.12, Math.PI * 1.88);
      ctx.stroke();

      // Bold "MAN" block letters
      ctx.fillStyle = '#ffffff';
      ctx.font = `900 ${Math.max(12, Math.round(radius * 0.44))}px ${FONT_DISPLAY_HEAVY}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('MAN', cx, cy + radius * 0.08);
      ctx.restore();
      break;
    }

    case 'daf': {
      // Authentic DAF Chrome & Royal Blue/Red Wing Medallion
      drawChromeOuterMedallion(ctx, cx, cy, radius, '#0b1e4a', '#020818');
      ctx.save();
      ctx.fillStyle = '#ffffff';
      ctx.font = `900 ${Math.max(12, Math.round(radius * 0.46))}px ${FONT_DISPLAY_HEAVY}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('DAF', cx, cy - radius * 0.03);

      // Signature red underline bar
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(cx - radius * 0.48, cy + radius * 0.24, radius * 0.96, Math.max(3, radius * 0.08));
      ctx.restore();
      break;
    }

    default: {
      drawChromeOuterMedallion(ctx, cx, cy, radius, '#0b1e4a', '#030818');
      const label = resolveTruckBrandDisplayName(brandKey, rawBrandName).slice(0, 6);
      ctx.save();
      ctx.fillStyle = '#ffffff';
      ctx.font = `italic 900 ${Math.max(10, Math.round(radius * (label.length > 3 ? 0.28 : 0.42)))}px ${FONT_DISPLAY_HEAVY}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, cx, cy);
      ctx.restore();
      break;
    }
  }

  ctx.restore();
}
