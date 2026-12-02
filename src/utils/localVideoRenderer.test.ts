import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getCanvasDimensions,
  getRecommendedBitrate,
  parseDurationSeconds,
  formatBrWhatsappDisplay,
  easeOutCubic,
  computeOverlaySafeMargins,
  computeKenBurnsFrame,
  computeCoverDrawRect,
  computeSlideTimeline,
  pickSupportedVideoMimeType,
} from './localVideoRenderer';
import { createVideoFrameCompositor } from './videoFrameCompositor';

test('getCanvasDimensions returns exact HD, Full HD 1080p, and 2K QHD dimensions', () => {
  assert.deepEqual(getCanvasDimensions('16:9', '720p'), { width: 1280, height: 720 });
  assert.deepEqual(getCanvasDimensions('9:16', '720p'), { width: 720, height: 1280 });
  assert.deepEqual(getCanvasDimensions('16:9', '1080p'), { width: 1920, height: 1080 });
  assert.deepEqual(getCanvasDimensions('9:16', '1080p'), { width: 1080, height: 1920 });
  assert.deepEqual(getCanvasDimensions('16:9', '1440p'), { width: 2560, height: 1440 });
  assert.deepEqual(getCanvasDimensions('9:16', '1440p'), { width: 1440, height: 2560 });
  // Defaults to Full HD 1080p
  assert.deepEqual(getCanvasDimensions('16:9'), { width: 1920, height: 1080 });
});

test('getRecommendedBitrate scales cleanly with resolution for sharp exports', () => {
  assert.ok(getRecommendedBitrate('1440p', false) > getRecommendedBitrate('1080p', false));
  assert.ok(getRecommendedBitrate('1080p', false) > getRecommendedBitrate('720p', false));
  assert.ok(getRecommendedBitrate('1080p', false) >= 10_000_000);
});

test('formatBrWhatsappDisplay formats 55-prefixed and 10/11-digit BR numbers cleanly', () => {
  assert.equal(formatBrWhatsappDisplay('5541999887766'), '(41) 99988-7766');
  assert.equal(formatBrWhatsappDisplay('11988776655'), '(11) 98877-6655');
  assert.equal(formatBrWhatsappDisplay('(11) 4002-8922'), '(11) 4002-8922');
  assert.equal(formatBrWhatsappDisplay(''), '');
});

test('parseDurationSeconds maps 5s, 8s, and 10s accurately', () => {
  assert.equal(parseDurationSeconds('5s'), 5);
  assert.equal(parseDurationSeconds('8s'), 8);
  assert.equal(parseDurationSeconds('10s'), 10);
});

test('computeCoverDrawRect guarantees full canvas coverage without black gaps across Full HD & 2K', () => {
  const presets = ['orbit-showcase', 'highway-motion', 'detail-push', 'reels-dynamic'];
  for (const preset of presets) {
    for (const progress of [0, 0.25, 0.5, 0.75, 1]) {
      const frame = computeKenBurnsFrame(preset, progress);
      assert.ok(frame.scale >= 1.08, `scale must stay >= 1.08 for ${preset}`);

      for (const dims of [
        { width: 1920, height: 1080 },
        { width: 1080, height: 1920 },
        { width: 2560, height: 1440 },
      ]) {
        const rect = computeCoverDrawRect(1920, 1080, dims.width, dims.height, frame);
        assert.ok(rect.x <= 0.01, `left edge covered (${preset}, x=${rect.x})`);
        assert.ok(rect.y <= 0.01, `top edge covered (${preset}, y=${rect.y})`);
        assert.ok(rect.x + rect.width >= dims.width - 0.01, 'right edge covered');
        assert.ok(rect.y + rect.height >= dims.height - 0.01, 'bottom edge covered');
      }
    }
  }

  // Landscape 16:9 photo framed in 9:16 Reels should damp horizontal travel so the vehicle stays centered
  const widePortrait = computeCoverDrawRect(1920, 1080, 1080, 1920, {
    scale: 1.15,
    panX: 0.85,
    panY: 0,
    sheenX: 0.5,
    warmGlow: 0,
  });
  const centerOffsetPx = Math.abs(widePortrait.x - (1080 - widePortrait.width) / 2);
  assert.ok(centerOffsetPx <= 240, `9:16 landscape pan should stay near vehicle center, got ${centerOffsetPx}px`);
});

test('computeSlideTimeline handles single photo and multi-photo crossfade cleanly', () => {
  const single = computeSlideTimeline(1, 0.6);
  assert.equal(single.currentIndex, 0);
  assert.equal(single.blendNextAlpha, 0);

  const midFirst = computeSlideTimeline(3, 0.1);
  assert.equal(midFirst.currentIndex, 0);
  assert.equal(midFirst.blendNextAlpha, 0);

  const crossfading = computeSlideTimeline(3, 0.31);
  assert.equal(crossfading.currentIndex, 0);
  assert.equal(crossfading.nextIndex, 1);
  assert.ok(crossfading.blendNextAlpha > 0 && crossfading.blendNextAlpha < 1);

  const lastSlide = computeSlideTimeline(3, 0.99);
  assert.equal(lastSlide.currentIndex, 2);
  assert.equal(lastSlide.blendNextAlpha, 0);
});

test('pickSupportedVideoMimeType prefers VP9/VP8 WebM or MP4 when supported', () => {
  const vp9 = pickSupportedVideoMimeType((m) => m === 'video/webm;codecs=vp9');
  assert.equal(vp9.mimeType, 'video/webm;codecs=vp9');
  assert.equal(vp9.extension, 'webm');

  const mp4 = pickSupportedVideoMimeType((m) => m === 'video/mp4');
  assert.equal(mp4.mimeType, 'video/mp4');
  assert.equal(mp4.extension, 'mp4');
});

test('easeOutCubic clamps inputs and eases rapidly out to 1', () => {
  assert.equal(easeOutCubic(-0.2), 0);
  assert.equal(easeOutCubic(0), 0);
  assert.ok(easeOutCubic(0.5) > 0.8);
  assert.equal(easeOutCubic(1), 1);
  assert.equal(easeOutCubic(1.5), 1);
});

test('computeOverlaySafeMargins elevates 9:16 Reels bottom inset above social overlays', () => {
  const vertical = computeOverlaySafeMargins(true, 1);
  const horizontal = computeOverlaySafeMargins(false, 1);

  assert.ok(vertical.bottomInset >= 200, 'Reels vertical bottom inset clears social UI');
  assert.ok(vertical.bottomInset > horizontal.bottomInset);
  assert.ok(vertical.topY > horizontal.topY);
});

test('createVideoFrameCompositor emits structured DEBUG memory transitions for bake, frames, and dispose', () => {
  const createMockCtx = () => {
    const noop = () => {};
    const gradient = { addColorStop: noop };
    return {
      imageSmoothingEnabled: true,
      imageSmoothingQuality: 'high',
      filter: 'none',
      globalAlpha: 1,
      globalCompositeOperation: 'source-over',
      fillStyle: '#000',
      strokeStyle: '#000',
      lineWidth: 1,
      font: '12px sans-serif',
      textAlign: 'left',
      shadowColor: 'transparent',
      shadowBlur: 0,
      shadowOffsetY: 0,
      save: noop,
      restore: noop,
      beginPath: noop,
      rect: noop,
      clip: noop,
      translate: noop,
      rotate: noop,
      scale: noop,
      moveTo: noop,
      lineTo: noop,
      stroke: noop,
      fillRect: noop,
      fillText: noop,
      drawImage: noop,
      measureText: () => ({ width: 50 }),
      createLinearGradient: () => gradient,
      createRadialGradient: () => gradient,
      getImageData: (_x: number, _y: number, w: number, h: number) => ({
        data: new Uint8ClampedArray(w * h * 4),
      }),
    };
  };

  const makeSurface = (w: number, h: number) => {
    const ctx = createMockCtx();
    return {
      width: w,
      height: h,
      getContext: () => ctx,
    } as unknown as HTMLCanvasElement;
  };

  const events: Array<{ stage: string; meta: Record<string, any> }> = [];
  const srcA = makeSurface(800, 600);
  const srcB = makeSurface(800, 600);

  const compositor = createVideoFrameCompositor({
    sources: [srcA, srcB],
    width: 1280,
    height: 720,
    engineId: 'showroom-led',
    presetId: 'orbit-showcase',
    colorGrade: 'showroom',
    overlay: {
      enabled: true,
      style: 'cinema',
      badge: 'DESTAQUE',
      title: 'Scania R450',
      priceText: 'R$ 580.000',
      subtitle: '2022',
      whatsapp: '11999887766',
    },
    isVertical: false,
    createSurface: makeSurface,
    debugSampleEveryNFrames: 10,
    onDebug: (stage, meta) => {
      events.push({ stage, meta });
    },
  });

  const outCtx = createMockCtx() as unknown as CanvasRenderingContext2D;
  // Frame 1 (start), frame 10 (crossfade/sample), frame 20 (final)
  compositor.drawFrameAt(outCtx, 0, 1);
  compositor.drawFrameAt(outCtx, 0.45, 10);
  compositor.drawFrameAt(outCtx, 1, 20);
  compositor.dispose();

  const stages = events.map((e) => e.stage);
  assert.ok(stages.includes('compositor:highlight-anchors'));
  assert.ok(stages.includes('compositor:color-grade-bake'));
  assert.ok(stages.includes('compositor:bokeh-radial-mask'));
  assert.ok(stages.includes('frame:clear-surface'));
  assert.ok(stages.includes('frame:vehicle-layer-transform'));
  assert.ok(stages.includes('frame:slide-crossfade'));
  assert.ok(stages.includes('frame:vignette-and-overlay'));
  assert.ok(stages.includes('compositor:dispose'));

  const disposeEv = events.find((e) => e.stage === 'compositor:dispose');
  assert.ok(disposeEv);
  assert.ok(disposeEv!.meta.bufferBefore.totalBytes > 0);
  assert.equal(disposeEv!.meta.bufferAfter.totalBytes, 0);
  assert.ok(disposeEv!.meta.memoryDeltaBytes < 0);
});
