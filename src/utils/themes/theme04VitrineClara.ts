import type {
  CreativeAnimationFrameState,
  CreativeRenderAssets,
  CreativeStudioConfig,
  CreativeThemeSpec,
} from '../socialCreativeStudio';
import {
  FONT_DISPLAY,
  FONT_MONO,
  FONT_UI,
  type ThemeSharedHelpers,
  computeProportionalColWidths,
  draw3dGlossyPill,
  draw3dPanel,
  drawCover,
  drawQrFrame,
  drawReelsSceneFloatingCaption,
  drawRoundedRect,
  drawUnifiedBrandLogo,
  drawWhatsAppIconMini,
  formatSpecDisplay,
  wrapLines,
} from './theme3dPrimitives';
import {
  allocateHorizontalSlot,
  fitTextSize,
  fitTextWithEllipsis,
  wrapBalancedTwoLines,
} from '../canvasThemePrimitives';
import { getTruckVisibilityModeSpec } from '../../creative/truckVisibilityEnhance';

// ============================================================================
// 4. VITRINE EDITORIAL (vitrine-clara)
// Editorial claro de revista automotiva com elevação 3D, molduras brancas
// esculpidas, selo editorial 3D e rodapé marinho premium.
// ============================================================================
export function drawVitrineClaraFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  config: CreativeStudioConfig,
  assets: CreativeRenderAssets,
  theme: CreativeThemeSpec,
  helpers: ThemeSharedHelpers,
  anim?: CreativeAnimationFrameState
): void {
  const isVertical = height > width * 1.35;
  const isWide = width > height * 1.3;
  const isPortrait = height > width * 1.1 && !isVertical;
  const scale = width / 1080;
  const s = (n: number) => Math.round(n * scale);

  const accent = config.accentColor || theme.defaultAccent || '#1877f2';
  const headlineParts = helpers.splitHeadline(config.headline, config.specItems);
  const specs = helpers.dedupeSpecs(config.specItems, headlineParts);
  const wordmark = helpers.splitWordmark(config.brandName);

  ctx.save();
  ctx.clearRect(0, 0, width, height);

  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, '#ffffff');
  bg.addColorStop(0.65, '#f8fafc');
  bg.addColorStop(1, '#e8eef7');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  const topGrad = ctx.createLinearGradient(0, 0, width, 0);
  topGrad.addColorStop(0, accent);
  topGrad.addColorStop(1, '#0f172a');
  ctx.fillStyle = topGrad;
  ctx.fillRect(0, 0, width, s(10));

  const pad = isWide ? s(38) : s(44);

  // --- 16:9 DAYLIGHT EDITORIAL WIDE ---
  if (isWide) {
    const innerH = height - pad * 2 - s(10);
    const photoW = Math.round((width - pad * 2) * 0.54);
    const infoX = pad + photoW + s(32);
    const infoW = width - pad - infoX;

    ctx.save();
    ctx.shadowColor = 'rgba(15, 23, 42, 0.18)';
    ctx.shadowBlur = s(28);
    ctx.shadowOffsetY = s(10);
    drawRoundedRect(ctx, pad, pad + s(6), photoW, innerH, s(20));
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.restore();

    ctx.save();
    drawRoundedRect(ctx, pad, pad + s(6), photoW, innerH, s(20));
    ctx.clip();
    helpers.drawAnimatedStage(ctx, pad, pad + s(6), photoW, innerH, assets, anim, {
      useSmartFraming: true,
      zoomAmplitude: 0.055,
      staticZoom: 1.0,
    });
    ctx.restore();
    drawRoundedRect(ctx, pad, pad + s(6), photoW, innerH, s(20));
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.12)';
    ctx.lineWidth = s(2);
    ctx.stroke();

    let y = pad + s(6);
    drawUnifiedBrandLogo(ctx, assets, infoX, y, s(62), accent, true, helpers, anim);
    const vitBrandX = infoX + s(76);
    const vitBrandW = Math.max(s(80), infoW - s(76));
    ctx.textBaseline = 'top';
    const vw1 = fitTextWithEllipsis(ctx, wordmark.line1, vitBrandW, s(23), s(14), 900, false, FONT_DISPLAY);
    ctx.fillStyle = '#0f172a';
    ctx.font = `900 ${vw1.fontSize}px ${FONT_DISPLAY}`;
    ctx.fillText(vw1.text, vitBrandX, y + s(4));
    const vw2 = fitTextWithEllipsis(ctx, wordmark.line2 || 'CATÁLOGO OFICIAL', vitBrandW, s(16), s(11), 800, false, FONT_DISPLAY);
    ctx.fillStyle = accent;
    ctx.font = `800 ${vw2.fontSize}px ${FONT_DISPLAY}`;
    ctx.fillText(vw2.text, vitBrandX, y + s(32));
    y += s(78);

    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(infoX, y, infoW, s(2));
    y += s(18);

    if (config.kicker) {
      const kFit = fitTextWithEllipsis(ctx, config.kicker.toUpperCase(), infoW, s(14), s(10.5), 800, false, FONT_MONO);
      ctx.fillStyle = accent;
      ctx.font = `800 ${kFit.fontSize}px ${FONT_MONO}`;
      ctx.fillText(kFit.text, infoX, y);
      y += s(24);
    }

    const headSzV = fitTextSize(ctx, config.headline, infoW, s(34), s(20), 900, false, FONT_DISPLAY);
    ctx.fillStyle = '#0f172a';
    ctx.font = `900 ${headSzV}px ${FONT_DISPLAY}`;
    const hLines = wrapLines(ctx, config.headline, infoW, 2);
    hLines.forEach((line) => {
      ctx.fillText(line, infoX, y);
      y += Math.round(headSzV * 1.18);
    });
    y += s(12);

    const cW = Math.floor((infoW - s(10)) / 2);
    specs.slice(0, 4).forEach((raw, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const cx = infoX + col * (cW + s(10));
      const cy = y + row * s(50);
      const sp = formatSpecDisplay(raw, helpers);
      draw3dPanel(ctx, cx, cy, cW, s(42), s(10), {
        topFill: '#ffffff',
        botFill: '#f1f5f9',
        borderColor: '#cbd5e1',
        borderWidth: s(1.3),
        shadowColor: 'rgba(15, 23, 42, 0.12)',
        shadowBlur: s(10),
        shadowOffsetY: s(3),
      });
      helpers.drawSpecIcon(ctx, sp.icon, cx + s(20), cy + s(21), s(20), accent, '#f8fafc');
      const txt = sp.secondary && sp.icon === 'location' ? `${sp.primary}/${sp.secondary}` : sp.primary;
      const spFit = fitTextWithEllipsis(ctx, txt, Math.max(s(40), cW - s(46)), s(15.5), s(11), 700, false, FONT_UI);
      ctx.fillStyle = '#0f172a';
      ctx.font = `700 ${spFit.fontSize}px ${FONT_UI}`;
      ctx.textBaseline = 'middle';
      ctx.fillText(spFit.text, cx + s(38), cy + s(21));
    });

    const bottomY = height - pad;
    const qrSz = config.showQrCode && assets.qrImage ? s(104) : 0;
    const ctaW = qrSz > 0 ? infoW - qrSz - s(16) : infoW;

    if (config.showPrice) {
      const pfV = fitTextWithEllipsis(ctx, config.priceText, ctaW, s(44), s(24), 900, false, FONT_DISPLAY);
      ctx.fillStyle = '#0f172a';
      ctx.font = `900 ${pfV.fontSize}px ${FONT_DISPLAY}`;
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(pfV.text, infoX, bottomY - s(68));
    } else {
      ctx.fillStyle = '#475569';
      ctx.font = `700 ${s(17)}px ${FONT_UI}`;
      ctx.textBaseline = 'alphabetic';
      ctx.fillText('Consulte condições de catálogo', infoX, bottomY - s(68));
    }
    const ctaH = s(52);
    draw3dGlossyPill(ctx, infoX, bottomY - ctaH, ctaW, ctaH, s(12), '#22c55e', '#16a34a', '#15803d', '#86efac', s(1.5), helpers, anim, 0.25);
    drawWhatsAppIconMini(ctx, infoX + s(26), bottomY - ctaH / 2, s(14));
    const waFitV = fitTextWithEllipsis(ctx, `WhatsApp ${config.whatsapp}`, Math.max(s(60), ctaW - s(60)), s(19), s(12), 800, false, FONT_DISPLAY);
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 ${waFitV.fontSize}px ${FONT_DISPLAY}`;
    ctx.textBaseline = 'middle';
    ctx.fillText(waFitV.text, infoX + s(48), bottomY - ctaH / 2);

    if (qrSz > 0 && assets.qrImage) {
      drawQrFrame(ctx, assets.qrImage, width - pad - qrSz, bottomY - qrSz, qrSz, s(12), '#0f172a', s(2.5));
    }

    ctx.restore();
    return;
  }

  // --- 9:16, 4:5, 1:1 SWISS-CLEAN DAYLIGHT EDITORIAL ---
  const contentW = width - pad * 2;
  const topSafe = isVertical ? (anim ? s(54) : s(36)) : isPortrait ? s(34) : s(28);
  const headerH = isVertical ? s(110) : isPortrait ? s(84) : s(72);

  const logoSz = isVertical ? s(96) : isPortrait ? s(76) : s(64);
  drawUnifiedBrandLogo(ctx, assets, pad, topSafe + Math.round((headerH - logoSz) / 2), logoSz, accent, true, helpers, anim);

  const wmX = pad + logoSz + s(18);
  const rightClaimTxt1 = 'CATÁLOGO VERIFICADO';
  const rightClaimTxt2 = 'Compra · Venda · Troca';
  ctx.font = `700 ${isVertical ? s(18) : s(14)}px ${FONT_MONO}`;
  const rW1 = ctx.measureText(rightClaimTxt1).width;
  ctx.font = `800 ${isVertical ? s(20) : s(16)}px ${FONT_UI}`;
  const rW2 = ctx.measureText(rightClaimTxt2).width;
  const rightReserved = Math.max(rW1, rW2);
  const wmSlotV = allocateHorizontalSlot(wmX, rightReserved, width - pad, s(14));
  const wmAvailV = Math.max(s(100), wmSlotV.availableWidth);

  const wmY = topSafe + Math.round(headerH * 0.14);
  ctx.textBaseline = 'top';
  const vm1 = fitTextWithEllipsis(ctx, wordmark.line1, wmAvailV, isVertical ? s(38) : isPortrait ? s(30) : s(25), s(16), 900, false, FONT_DISPLAY);
  ctx.fillStyle = '#0f172a';
  ctx.font = `900 ${vm1.fontSize}px ${FONT_DISPLAY}`;
  ctx.fillText(vm1.text, wmX, wmY);
  if (wordmark.line2) {
    const vm2 = fitTextWithEllipsis(ctx, wordmark.line2, wmAvailV, isVertical ? s(32) : isPortrait ? s(25) : s(21), s(14), 900, false, FONT_DISPLAY);
    ctx.fillStyle = accent;
    ctx.font = `900 ${vm2.fontSize}px ${FONT_DISPLAY}`;
    ctx.fillText(vm2.text, wmX, wmY + Math.round(vm1.fontSize * 1.04));
  }

  ctx.textAlign = 'right';
  ctx.fillStyle = '#475569';
  ctx.font = `700 ${isVertical ? s(18) : s(14.5)}px ${FONT_MONO}`;
  ctx.fillText(rightClaimTxt1, width - pad, topSafe + Math.round(headerH * 0.27));
  ctx.fillStyle = '#0f172a';
  ctx.font = `800 ${isVertical ? s(20) : s(16)}px ${FONT_UI}`;
  ctx.fillText(rightClaimTxt2, width - pad, topSafe + Math.round(headerH * 0.56));
  ctx.textAlign = 'left';

  const ruleY = topSafe + headerH + s(10);
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(pad, ruleY, contentW, s(2));

  const visSpec = getTruckVisibilityModeSpec(config.visibilityMode);
  const visScale = visSpec.overlayScale;
  const useMosaic = config.showMosaic && assets.photos.length >= 2 && !anim;
  const trustH = Math.round((isVertical ? s(62) : isPortrait ? s(46) : s(38)) * visScale);
  const footerCardH = Math.round((isVertical ? s(218) : isPortrait ? s(160) : s(134)) * visScale);
  const specH = Math.round((isVertical ? s(96) : isPortrait ? s(74) : s(60)) * visScale);
  const titleH = Math.round((isVertical ? s(138) : isPortrait ? s(104) : s(86)) * visScale);
  const mosaicH = useMosaic ? (isVertical ? s(172) : isPortrait ? s(126) : s(100)) : 0;
  const gap = isVertical ? s(20) : isPortrait ? s(14) : s(10);

  const trustY = height - trustH - s(10);
  const footerY = trustY - gap - footerCardH;
  const specY = footerY - gap - specH;
  const titleY = specY - gap - titleH;
  const mosaicY = useMosaic ? titleY - gap - mosaicH : titleY;
  const photoTopY = ruleY + (isVertical ? s(20) : s(14));
  const photoBottomY = useMosaic ? mosaicY - gap : titleY - gap;
  const photoH = Math.max(s(200), photoBottomY - photoTopY);

  // 2. Sculpted 3D Elevated Studio Photo Mat
  ctx.save();
  ctx.shadowColor = 'rgba(15, 23, 42, 0.2)';
  ctx.shadowBlur = s(32);
  ctx.shadowOffsetY = s(12);
  drawRoundedRect(ctx, pad, photoTopY, contentW, photoH, s(22));
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.restore();

  ctx.save();
  drawRoundedRect(ctx, pad + s(6), photoTopY + s(6), contentW - s(12), photoH - s(12), s(18));
  ctx.clip();
  helpers.drawAnimatedStage(ctx, pad + s(6), photoTopY + s(6), contentW - s(12), photoH - s(12), assets, anim, {
    useSmartFraming: true,
    zoomAmplitude: 0.06,
    staticZoom: 1.0,
    placeholderTop: '#cbd5e1',
    placeholderBottom: '#94a3b8',
  });
  ctx.restore();

  if (config.kicker) {
    const kTxt = config.kicker.toUpperCase().slice(0, 28);
    const kFont = isVertical ? s(21) : s(16.5);
    ctx.font = `800 ${kFont}px ${FONT_DISPLAY}`;
    const kw = Math.min(contentW - s(48), ctx.measureText(kTxt).width + s(38));
    const kh = isVertical ? s(46) : s(36);
    draw3dGlossyPill(ctx, pad + s(22), photoTopY + s(22), kw, kh, s(10), accent, accent, '#0f172a', 'rgba(255,255,255,0.4)', s(1.4), helpers, anim, 0.25);
    ctx.fillStyle = '#ffffff';
    ctx.textBaseline = 'middle';
    ctx.fillText(kTxt, pad + s(41), photoTopY + s(22) + kh / 2 + s(1));
  }

  if (anim?.photoCounterLabel) {
    helpers.drawPhotoCounter(ctx, pad + contentW - s(22), photoTopY + s(22), s, anim.photoCounterLabel, accent, FONT_DISPLAY);
  }
  if (anim?.sceneCaption) {
    drawReelsSceneFloatingCaption(
      ctx,
      pad + s(22),
      photoBottomY - s(72),
      contentW - s(44),
      s(56),
      s,
      anim.sceneCaption,
      accent,
      anim,
      helpers
    );
  }

  // 3. White-Matted 3D Gallery Thumbnails
  if (useMosaic) {
    const extras = assets.photos.slice(1, 4);
    const mGap = s(14);
    const tw = Math.floor((contentW - mGap * (extras.length - 1)) / extras.length);
    extras.forEach((img, idx) => {
      const tx = pad + idx * (tw + mGap);
      ctx.save();
      ctx.shadowColor = 'rgba(15, 23, 42, 0.16)';
      ctx.shadowBlur = s(14);
      ctx.shadowOffsetY = s(5);
      drawRoundedRect(ctx, tx, mosaicY, tw, mosaicH, s(14));
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.restore();

      ctx.save();
      drawRoundedRect(ctx, tx + s(5), mosaicY + s(5), tw - s(10), mosaicH - s(10), s(10));
      ctx.clip();
      drawCover(ctx, img, tx + s(5), mosaicY + s(5), tw - s(10), mosaicH - s(10), helpers.getPhotoAdj?.(idx + 1));
      ctx.restore();
    });
  }

  ctx.textBaseline = 'top';
  let ty = titleY;
  if (headlineParts.brandLine) {
    const eyebrowTxt = [headlineParts.brandLine.toUpperCase(), headlineParts.yearLine.toUpperCase()].filter(Boolean).join('  ·  ');
    const ebFit = fitTextWithEllipsis(ctx, eyebrowTxt, contentW, isVertical ? s(25) : isPortrait ? s(20) : s(17), s(12), 800, false, FONT_MONO);
    ctx.fillStyle = accent;
    ctx.font = `800 ${ebFit.fontSize}px ${FONT_MONO}`;
    ctx.fillText(ebFit.text, pad, ty);
    ty += isVertical ? s(34) : isPortrait ? s(27) : s(22);
  }

  const modelFull = [headlineParts.modelHighlight, headlineParts.tractionSuffix].filter(Boolean).join(' ');
  const mFitV = fitTextWithEllipsis(ctx, modelFull, contentW, isVertical ? s(60) : isPortrait ? s(47) : s(39), s(20), 900, false, FONT_DISPLAY);
  ctx.fillStyle = '#0f172a';
  ctx.font = `900 ${mFitV.fontSize}px ${FONT_DISPLAY}`;
  ctx.fillText(mFitV.text, pad, ty);

  if (config.subheadline && isVertical) {
    const subFit = fitTextWithEllipsis(ctx, config.subheadline, contentW, s(22), s(14), 600, false, FONT_UI);
    ctx.fillStyle = '#475569';
    ctx.font = `600 ${subFit.fontSize}px ${FONT_UI}`;
    ctx.fillText(subFit.text, pad, ty + Math.round(mFitV.fontSize * 1.12));
  }

  // 5. Elevated 3D Architectural Spec Bar
  draw3dPanel(ctx, pad, specY, contentW, specH, s(16), {
    topFill: '#ffffff',
    botFill: '#f1f5f9',
    borderColor: '#cbd5e1',
    borderWidth: s(1.8),
    topSpecular: 'rgba(255, 255, 255, 0.9)',
    shadowColor: 'rgba(15, 23, 42, 0.14)',
    shadowBlur: s(14),
    shadowOffsetY: s(5),
  });

  const specList = specs.slice(0, 4);
  const parsedVit = specList.map((raw) => {
    const sp = formatSpecDisplay(raw, helpers);
    const txt = sp.secondary && sp.icon === 'location' ? `${sp.primary}/${sp.secondary}` : sp.primary;
    return { sp, txt };
  });
  const vitColWidths = computeProportionalColWidths(
    contentW,
    parsedVit.map((p) => p.txt)
  );
  let cxVit = pad;
  parsedVit.forEach(({ sp, txt }, idx) => {
    const colW = vitColWidths[idx] ?? contentW / Math.max(1, parsedVit.length);
    const cx = cxVit;
    cxVit += colW;
    if (idx > 0) {
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(Math.round(cx), specY + s(14), s(2), specH - s(28));
    }
    const icoSz = Math.round(specH * 0.42);
    helpers.drawSpecIcon(ctx, sp.icon, cx + s(24), specY + specH * 0.5, icoSz, accent, '#f8fafc');
    const txtMax = Math.max(s(32), colW - s(52));
    const baseTf = isVertical ? s(23) : isPortrait ? s(18.5) : s(15.5);
    ctx.font = `800 ${baseTf}px ${FONT_UI}`;
    const spLines = wrapBalancedTwoLines(ctx, txt, txtMax);
    ctx.fillStyle = '#0f172a';
    ctx.textBaseline = 'middle';
    if (spLines.length === 2 && ctx.measureText(txt).width > txtMax) {
      const f1 = fitTextWithEllipsis(ctx, spLines[0], txtMax, Math.round(baseTf * 0.86), s(10.5), 800, false, FONT_UI);
      const f2 = fitTextWithEllipsis(ctx, spLines[1], txtMax, Math.round(baseTf * 0.86), s(10.5), 800, false, FONT_UI);
      const sz = Math.min(f1.fontSize, f2.fontSize);
      ctx.font = `800 ${sz}px ${FONT_UI}`;
      ctx.fillText(f1.text, cx + s(44), specY + specH * 0.36);
      ctx.fillText(f2.text, cx + s(44), specY + specH * 0.67);
    } else {
      const spFit = fitTextWithEllipsis(ctx, txt, txtMax, baseTf, s(10.5), 800, false, FONT_UI);
      ctx.font = `800 ${spFit.fontSize}px ${FONT_UI}`;
      ctx.fillText(spFit.text, cx + s(44), specY + specH * 0.5 + s(1));
    }
  });

  // 6. Signature Navy-Anchored 3D Daylight Conversion Card
  draw3dPanel(ctx, pad, footerY, contentW, footerCardH, s(20), {
    topFill: '#172542',
    botFill: '#0b1222',
    borderColor: `${accent}66`,
    borderWidth: s(1.8),
    topSpecular: 'rgba(255, 255, 255, 0.18)',
    shadowColor: 'rgba(15, 23, 42, 0.28)',
    shadowBlur: s(24),
    shadowOffsetY: s(8),
  });

  const qrSz = config.showQrCode && assets.qrImage ? footerCardH - s(28) : 0;
  const fPad = s(26);
  const leftW = qrSz > 0 ? contentW - qrSz - fPad * 2 - s(16) : contentW - fPad * 2;

  if (config.showPrice) {
    const fipeFit = fitTextWithEllipsis(
      ctx,
      (config.fipeCompareText || 'VALOR À VISTA / FINANCIAMENTO').toUpperCase(),
      leftW,
      isVertical ? s(17) : s(13.5),
      s(10.5),
      700,
      false,
      FONT_MONO
    );
    ctx.fillStyle = '#94a3b8';
    ctx.font = `700 ${fipeFit.fontSize}px ${FONT_MONO}`;
    ctx.textBaseline = 'top';
    ctx.fillText(fipeFit.text, pad + fPad, footerY + s(18));

    const pFit = fitTextWithEllipsis(
      ctx,
      config.priceText,
      leftW,
      isVertical ? s(66) : isPortrait ? s(50) : s(42),
      s(24),
      900,
      false,
      FONT_DISPLAY
    );
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${pFit.fontSize}px ${FONT_DISPLAY}`;
    ctx.fillText(pFit.text, pad + fPad, footerY + (isVertical ? s(44) : s(34)));
  } else {
    const noPriceFit = fitTextWithEllipsis(
      ctx,
      'Atendimento Especializado',
      leftW,
      isVertical ? s(32) : s(24),
      s(16),
      800,
      false,
      FONT_DISPLAY
    );
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 ${noPriceFit.fontSize}px ${FONT_DISPLAY}`;
    ctx.textBaseline = 'top';
    ctx.fillText(noPriceFit.text, pad + fPad, footerY + s(30));
  }

  const waH = config.showPrice
    ? (isVertical ? s(58) : isPortrait ? s(44) : s(38))
    : (isVertical ? s(74) : isPortrait ? s(56) : s(48));
  const waY = config.showPrice ? footerY + footerCardH - waH - s(16) : footerY + footerCardH - waH - s(24);
  const waBtnW = leftW;
  draw3dGlossyPill(ctx, pad + fPad, waY, waBtnW, waH, waH / 2, '#22c55e', '#16a34a', '#15803d', '#86efac', s(1.5), helpers, anim, 0.35);
  drawWhatsAppIconMini(ctx, pad + fPad + s(28), waY + waH / 2, Math.round(waH * 0.28));
  const waFitFoot = fitTextWithEllipsis(
    ctx,
    `WhatsApp ${config.whatsapp}`,
    Math.max(s(80), waBtnW - s(72)),
    isVertical ? s(23) : isPortrait ? s(18) : s(15.5),
    s(12),
    800,
    false,
    FONT_DISPLAY
  );
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 ${waFitFoot.fontSize}px ${FONT_DISPLAY}`;
  ctx.textBaseline = 'middle';
  ctx.fillText(waFitFoot.text, pad + fPad + s(54), waY + waH / 2 + s(1));

  if (qrSz > 0 && assets.qrImage) {
    drawQrFrame(ctx, assets.qrImage, pad + contentW - qrSz - s(14), footerY + s(14), qrSz, s(14), accent, s(3));
  }

  const trustLine = 'Negociação Segura   ·   Veículos Revisados   ·   Atendimento em Todo o Brasil';
  const trFitV = fitTextWithEllipsis(ctx, trustLine, width - s(36), isVertical ? s(20) : isPortrait ? s(16) : s(13.5), s(10), 700, false, FONT_UI);
  ctx.fillStyle = '#475569';
  ctx.font = `700 ${trFitV.fontSize}px ${FONT_UI}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(trFitV.text, width / 2, trustY + trustH / 2);
  ctx.textAlign = 'left';

  helpers.drawReelsGuides(ctx, width, height, s, accent, anim);
  ctx.restore();
}
