/**
 * Pure Canvas 2D cinematic showroom visual effects for heavy-truck posters & videos.
 * Provides depth lighting, chrome/glass reflections, drifting bokeh glints,
 * diagonal racing stripes, glossy bevels, and silky easing curves (100% offline).
 */

export function easeOutQuart(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 4);
}

export function easeInOutQuint(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c < 0.5 ? 16 * c * c * c * c * c : 1 - Math.pow(-2 * c + 2, 5) / 2;
}

/** Smooth bell-shaped intensity pulse [0..1..0] for cinematic transition light-leaks */
export function transitionLightLeakPulse(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return Math.sin(c * Math.PI);
}

/**
 * Adds rich royal-navy metallic depth, ambient showroom light cones,
 * and subtle diagonal studio sheen to the poster/video backdrop.
 */
export function drawShowroomBackdropDepth(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  accentHex = '#facc15',
  phase = 0
): void {
  const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
  bgGrad.addColorStop(0, '#010716');
  bgGrad.addColorStop(0.45, '#041438');
  bgGrad.addColorStop(0.78, '#061c4c');
  bgGrad.addColorStop(1, '#02091b');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Subtle breathing cobalt radial core
  const driftX = width * (0.48 + Math.sin(phase * Math.PI * 2) * 0.06);
  const coreGlow = ctx.createRadialGradient(
    driftX,
    height * 0.72,
    width * 0.04,
    driftX,
    height * 0.72,
    width * 0.78
  );
  coreGlow.addColorStop(0, 'rgba(37, 99, 235, 0.34)');
  coreGlow.addColorStop(0.55, 'rgba(29, 78, 216, 0.14)');
  coreGlow.addColorStop(1, 'rgba(2, 9, 28, 0)');
  ctx.fillStyle = coreGlow;
  ctx.fillRect(0, 0, width, height);

  // Warm subtle golden accent rim reflection in bottom-right corner
  const goldGlow = ctx.createRadialGradient(
    width * 0.92,
    height * 0.86,
    width * 0.02,
    width * 0.92,
    height * 0.86,
    width * 0.48
  );
  goldGlow.addColorStop(0, `${accentHex}24`);
  goldGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = goldGlow;
  ctx.fillRect(0, 0, width, height);

  // Subtle diagonal architectural light stripes across lower navy panel
  ctx.save();
  ctx.globalAlpha = 0.055;
  ctx.fillStyle = '#93c5fd';
  for (let i = -1; i < 4; i++) {
    const sx = width * (0.15 + i * 0.28);
    ctx.beginPath();
    ctx.moveTo(sx, 0);
    ctx.lineTo(sx + width * 0.06, 0);
    ctx.lineTo(sx - width * 0.18, height);
    ctx.lineTo(sx - width * 0.24, height);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Adds cinematic showroom depth & realistic lighting to a truck photo stage:
 * - Overhead studio spotlight cone (adds 3D volume to cab & tank/body)
 * - Directional subtle rim glow
 * - Soft photographic corner vignette (draws the eye squarely onto the truck)
 * - Optional animated sweeping chrome/paint reflection beam & bokeh glints
 */
export function drawTruckPhotoDepthAndReflections(
  ctx: CanvasRenderingContext2D,
  rx: number,
  ry: number,
  rw: number,
  rh: number,
  options: {
    progress?: number;
    showReflections?: boolean;
    accentHex?: string;
    vignetteStrength?: number;
  } = {}
): void {
  const progress = options.progress ?? 0;
  const showReflections = options.showReflections ?? true;
  const accentHex = options.accentHex || '#facc15';
  const vignetteStrength = options.vignetteStrength ?? 0.36;

  ctx.save();
  ctx.beginPath();
  ctx.rect(rx, ry, rw, rh);
  ctx.clip();

  // 1. Subtle overhead studio spotlight cone (only when reflections/motion enabled or very gentle)
  const spotAlpha = showReflections ? 0.14 : 0.05;
  const spotX = rx + rw * (0.52 + Math.sin(progress * Math.PI * 2) * 0.05);
  const spotGrad = ctx.createRadialGradient(
    spotX,
    ry - rh * 0.06,
    rw * 0.04,
    spotX,
    ry + rh * 0.35,
    Math.max(rw, rh) * 0.72
  );
  spotGrad.addColorStop(0, `rgba(255, 252, 235, ${spotAlpha})`);
  spotGrad.addColorStop(0.45, `rgba(186, 230, 253, ${(spotAlpha * 0.3).toFixed(3)})`);
  spotGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = spotGrad;
  ctx.fillRect(rx, ry, rw, rh);

  // 2. Subtle warm golden rim highlight on upper-right edge (only visible in dynamic reflections)
  if (showReflections) {
    const rimGrad = ctx.createRadialGradient(
      rx + rw * 0.88,
      ry + rh * 0.26,
      rw * 0.02,
      rx + rw * 0.88,
      ry + rh * 0.26,
      rw * 0.45
    );
    rimGrad.addColorStop(0, `${accentHex}14`);
    rimGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = rimGrad;
    ctx.fillRect(rx, ry, rw, rh);
  }

  // 3. Soft photographic edge vignette (keeps center crisp and original tones un-darkened)
  const effVig = showReflections ? vignetteStrength * 0.7 : vignetteStrength * 0.4;
  const vigGrad = ctx.createRadialGradient(
    rx + rw * 0.52,
    ry + rh * 0.46,
    Math.min(rw, rh) * 0.34,
    rx + rw * 0.5,
    ry + rh * 0.5,
    Math.max(rw, rh) * 0.76
  );
  vigGrad.addColorStop(0, 'rgba(2, 8, 23, 0)');
  vigGrad.addColorStop(0.75, `rgba(2, 8, 23, ${(effVig * 0.32).toFixed(3)})`);
  vigGrad.addColorStop(1, `rgba(2, 8, 23, ${effVig.toFixed(3)})`);
  ctx.fillStyle = vigGrad;
  ctx.fillRect(rx, ry, rw, rh);

  // 4. Crisp subtle top glass highlight edge
  const topGlint = ctx.createLinearGradient(rx, ry, rx, ry + Math.max(10, rh * 0.04));
  topGlint.addColorStop(0, showReflections ? 'rgba(255, 255, 255, 0.12)' : 'rgba(255, 255, 255, 0.05)');
  topGlint.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = topGlint;
  ctx.fillRect(rx, ry, rw, Math.max(10, rh * 0.04));

  if (showReflections) {
    // 5. Slow sweeping showroom chrome reflection beam across vehicle
    const sweepCycle = (progress * 1.45) % 1;
    const beamX = rx - rw * 0.35 + sweepCycle * (rw * 1.75);
    const beamW = rw * 0.32;
    const beamGrad = ctx.createLinearGradient(beamX - beamW * 0.5, ry, beamX + beamW * 0.5, ry + rh);
    beamGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
    beamGrad.addColorStop(0.45, 'rgba(255, 250, 230, 0.11)');
    beamGrad.addColorStop(0.55, 'rgba(255, 255, 255, 0.18)');
    beamGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(beamX - beamW * 0.25, ry);
    ctx.lineTo(beamX + beamW * 0.45, ry);
    ctx.lineTo(beamX + beamW * 0.05, ry + rh);
    ctx.lineTo(beamX - beamW * 0.65, ry + rh);
    ctx.closePath();
    ctx.fill();

    // 6. Subtle floating showroom lens glints / chrome sparkles (positioned near periphery, never blocking grille)
    const glints = [
      { x0: 0.14, y0: 0.22, r: 0.011, speed: 1.2, phase: 0.08 },
      { x0: 0.86, y0: 0.20, r: 0.013, speed: 1.5, phase: 0.32 },
      { x0: 0.80, y0: 0.56, r: 0.010, speed: 1.3, phase: 0.58 },
      { x0: 0.22, y0: 0.62, r: 0.009, speed: 1.1, phase: 0.78 },
      { x0: 0.90, y0: 0.76, r: 0.011, speed: 1.4, phase: 0.19 },
    ];

    glints.forEach((g) => {
      const twinkle = Math.max(0, Math.sin((progress * g.speed * 3.0 + g.phase) * Math.PI * 2));
      if (twinkle < 0.08) return;
      const gx = rx + rw * (g.x0 + Math.sin((progress + g.phase) * Math.PI * 2) * 0.02);
      const gy = ry + rh * (g.y0 - ((progress * 0.06 + g.phase) % 0.1));
      const rad = Math.max(4, rw * g.r * (0.75 + twinkle * 0.5));

      const rg = ctx.createRadialGradient(gx, gy, 0, gx, gy, rad * 2.4);
      rg.addColorStop(0, `rgba(255, 255, 255, ${(0.58 * twinkle).toFixed(3)})`);
      rg.addColorStop(0.45, `${accentHex}44`);
      rg.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(gx, gy, rad * 2.4, 0, Math.PI * 2);
      ctx.fill();

      // Delicate 4-point chrome star glint at peak twinkle
      if (twinkle > 0.62) {
        ctx.strokeStyle = `rgba(255, 255, 255, ${(0.52 * twinkle).toFixed(3)})`;
        ctx.lineWidth = Math.max(1.2, rw * 0.0018);
        ctx.beginPath();
        ctx.moveTo(gx - rad * 1.5, gy);
        ctx.lineTo(gx + rad * 1.5, gy);
        ctx.moveTo(gx, gy - rad * 1.5);
        ctx.lineTo(gx, gy + rad * 1.5);
        ctx.stroke();
      }
    });
  }

  ctx.restore();
}

/**
 * Draws a warm cinematic golden light-leak bloom during transition midpoint (t in 0..1)
 * so transitions between trucks feel silky like a pro TV commercial.
 */
export function drawTransitionLightLeak(
  ctx: CanvasRenderingContext2D,
  rx: number,
  ry: number,
  rw: number,
  rh: number,
  transitionProgress: number,
  accentHex = '#facc15'
): void {
  const pulse = transitionLightLeakPulse(transitionProgress);
  if (pulse <= 0.04) return;

  ctx.save();
  ctx.beginPath();
  ctx.rect(rx, ry, rw, rh);
  ctx.clip();

  const cx = rx + rw * (0.15 + transitionProgress * 0.7);
  const cy = ry + rh * 0.42;
  const rad = Math.max(rw, rh) * 0.62;
  const leak = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
  leak.addColorStop(0, `rgba(255, 250, 220, ${(pulse * 0.32).toFixed(3)})`);
  leak.addColorStop(0.42, `${accentHex}${Math.round(pulse * 56).toString(16).padStart(2, '0')}`);
  leak.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = leak;
  ctx.fillRect(rx, ry, rw, rh);
  ctx.restore();
}

/**
 * Draws the iconic VW 17250 triple slanted golden racing stripes (///)
 */
export function drawGoldenRacingStripes(
  ctx: CanvasRenderingContext2D,
  startX: number,
  y: number,
  height: number,
  maxRightX: number,
  goldLight = '#facc15',
  goldDeep = '#f59e0b'
): void {
  const slant = Math.round(height * 0.42);
  const barW = Math.max(8, Math.round(height * 0.4));
  const gap = Math.max(5, Math.round(height * 0.22));
  const tailW = Math.max(barW * 1.8, Math.round(maxRightX - startX - barW * 2 - gap * 2 - slant));
  const widths = [barW, barW, tailW];

  ctx.save();
  let curX = startX;
  widths.forEach((bw) => {
    if (bw <= 4 || curX + bw > maxRightX) return;
    const g = ctx.createLinearGradient(curX, y, curX + bw, y + height);
    g.addColorStop(0, '#fef08a');
    g.addColorStop(0.55, goldLight);
    g.addColorStop(1, goldDeep);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(curX + slant, y);
    ctx.lineTo(curX + slant + bw, y);
    ctx.lineTo(curX + bw, y + height);
    ctx.lineTo(curX, y + height);
    ctx.closePath();
    ctx.fill();
    curX += bw + gap;
  });
  ctx.restore();
}

/**
 * Draws a crisp glossy metallic specular sweep across any already-clipped banner or CTA pill.
 */
export function drawGlossySpecularSweep(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  phase: number,
  opacity = 0.48
): void {
  const cycle = ((phase % 1) + 1) % 1;
  if (cycle > 0.65) return;
  const norm = cycle / 0.65;
  const bandW = Math.max(46, w * 0.28);
  const cx = x - bandW + norm * (w + bandW * 2);

  ctx.save();
  const grad = ctx.createLinearGradient(cx - bandW * 0.5, y, cx + bandW * 0.5, y + h);
  grad.addColorStop(0, 'rgba(255, 255, 255, 0)');
  grad.addColorStop(0.45, `rgba(255, 255, 255, ${(opacity * 0.85).toFixed(3)})`);
  grad.addColorStop(0.55, `rgba(255, 255, 255, ${opacity.toFixed(3)})`);
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(cx - bandW * 0.25, y - 2);
  ctx.lineTo(cx + bandW * 0.55, y - 2);
  ctx.lineTo(cx + bandW * 0.15, y + h + 2);
  ctx.lineTo(cx - bandW * 0.65, y + h + 2);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * Draws crisp vector trust footer icons (handshake, shield, pin) matching the VW 17250 footer.
 */
export function drawShowroomTrustIcon(
  ctx: CanvasRenderingContext2D,
  kind: 'handshake' | 'shield' | 'pin',
  cx: number,
  cy: number,
  size: number,
  color = '#facc15'
): void {
  ctx.save();
  ctx.translate(cx, cy);
  const u = size / 32;
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(2, 2.4 * u);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (kind === 'shield') {
    ctx.beginPath();
    ctx.moveTo(0, -13 * u);
    ctx.lineTo(11 * u, -8.5 * u);
    ctx.lineTo(10 * u, 2 * u);
    ctx.quadraticCurveTo(8 * u, 10 * u, 0, 14 * u);
    ctx.quadraticCurveTo(-8 * u, 10 * u, -10 * u, 2 * u);
    ctx.lineTo(-11 * u, -8.5 * u);
    ctx.closePath();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-4.5 * u, 0.5 * u);
    ctx.lineTo(-1.2 * u, 4 * u);
    ctx.lineTo(5 * u, -3.5 * u);
    ctx.stroke();
  } else if (kind === 'pin') {
    ctx.beginPath();
    ctx.arc(0, -3.5 * u, 8.5 * u, Math.PI * 0.85, Math.PI * 0.15, false);
    ctx.lineTo(0, 13 * u);
    ctx.closePath();
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, -3.5 * u, 3 * u, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Stylized handshake / verified deal badge
    ctx.beginPath();
    ctx.moveTo(-12 * u, -2 * u);
    ctx.lineTo(-4 * u, -8 * u);
    ctx.lineTo(3 * u, -2 * u);
    ctx.lineTo(12 * u, -7 * u);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-10 * u, 3 * u);
    ctx.lineTo(-2 * u, 9 * u);
    ctx.lineTo(7 * u, 4 * u);
    ctx.lineTo(12 * u, -1 * u);
    ctx.stroke();
  }
  ctx.restore();
}
