import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCleanStudioPhotoPrompt,
  buildDefaultArtProposal,
  ensureDistinctProposals,
  parseValidatedImageDataUrl,
  sanitizeArtProposal,
  sanitizeImageAspectRatio,
  sanitizePhotoDiagnosis,
  sanitizeVehicleContext,
} from './aiImageLabEngine';
import { buildToneLut, computeSmartCropRect } from './aiEditorialRenderer';
import { resolveRoutePrefetchKey } from '../utils/performanceUtils';

const SAMPLE_BASE64 = 'A'.repeat(200);

test('parseValidatedImageDataUrl accepts valid jpeg/png/webp data URLs and blocks unsafe inputs', () => {
  const okJpeg = parseValidatedImageDataUrl(`data:image/jpeg;base64,${SAMPLE_BASE64}`);
  assert.equal(okJpeg.ok, true);
  if (okJpeg.ok) {
    assert.equal(okJpeg.value.mimeType, 'image/jpeg');
  }

  const okWebp = parseValidatedImageDataUrl(`data:image/webp;base64,${SAMPLE_BASE64}`);
  assert.equal(okWebp.ok, true);

  // Blocks arbitrary external URLs (SSRF prevention)
  const badUrl = parseValidatedImageDataUrl('http://169.254.169.254/latest/meta-data/');
  assert.equal(badUrl.ok, false);

  // Blocks SVG (XSS vector)
  const badSvg = parseValidatedImageDataUrl(`data:image/svg+xml;base64,${SAMPLE_BASE64}`);
  assert.equal(badSvg.ok, false);

  // Blocks oversized payload
  const huge = parseValidatedImageDataUrl(`data:image/png;base64,${'A'.repeat(8_100_000)}`);
  assert.equal(huge.ok, false);
});

test('ensureDistinctProposals always guarantees 3 unique editorial archetypes', () => {
  const ctx = sanitizeVehicleContext({
    titulo: 'VW Constellation 24.260 6x2 Tanque',
    marca: 'Volkswagen',
    modelo: '24.260 6x2',
    ano: '2022',
    preco: 'R$ 560.000',
    carroceria: 'Tanque Inox',
  });

  // Even if model duplicates archetypes or sends invalid values, 3 distinct archetypes emerge
  const proposals = ensureDistinctProposals(
    [
      { archetype: 'fullbleed_editorial', headline: 'VW 24.260 Tanque' },
      { archetype: 'fullbleed_editorial', headline: 'Outra Capa' },
      { archetype: 'invalid_layout', headline: 'Terceira' },
    ],
    ctx
  );

  assert.equal(proposals.length, 3);
  const uniqueArchetypes = new Set(proposals.map((p) => p.archetype));
  assert.equal(uniqueArchetypes.size, 3);
});

test('sanitizeArtProposal and sanitizePhotoDiagnosis clamp out-of-range numeric values and invalid hex colors', () => {
  const ctx = sanitizeVehicleContext({ titulo: 'Scania R450 Highline' });
  const sanitized = sanitizeArtProposal(
    {
      archetype: 'showroom_spotlight',
      palette: {
        bgHex: 'not-a-color',
        accentHex: '#fc0',
      },
      crop: { focalX: 99, focalY: -5, zoom: 12 },
      grade: { exposure: 4, contrast: -9, clarity: 5, skyTintStrength: 2 },
    },
    ctx,
    0
  );

  assert.equal(sanitized.palette.bgHex, '#0b0d12');
  assert.equal(sanitized.palette.accentHex, '#ffcc00');
  assert.equal(sanitized.crop.focalX, 0.85);
  assert.equal(sanitized.crop.focalY, 0.15);
  assert.equal(sanitized.crop.zoom, 1.85);
  assert.equal(sanitized.grade.exposure, 0.35);
  assert.equal(sanitized.grade.contrast, -0.25);
  assert.equal(sanitized.grade.clarity, 0.55);
  assert.equal(sanitized.grade.skyTintStrength, 0.7);

  const diag = sanitizePhotoDiagnosis(
    {
      summary: 'Cabine limpa com porta aberta à direita.',
      detectedIssues: ['Porta aberta', 'Céu nublado'],
      visualStrengths: ['Tanque inox brilhando'],
      focalBox: { focalX: 0.35, focalY: 0.5, zoom: 1.3 },
      dominantHex: '#123456',
      recommendedSurfaceMode: 'light',
    },
    ctx
  );
  assert.equal(diag.focalBox.focalX, 0.35);
  assert.equal(diag.recommendedSurfaceMode, 'light');
  assert.equal(diag.detectedIssues.length, 2);
});

test('buildToneLut produces valid 256-byte LUT and computeSmartCropRect respects focal offset & image bounds', () => {
  const lut = buildToneLut({ exposure: 0.1, contrast: 0.25, clarity: 0.3 });
  assert.equal(lut.length, 256);
  assert.ok(lut[0] >= 0 && lut[0] <= 255);
  assert.ok(lut[255] >= lut[128] && lut[128] >= lut[0]);

  // Shifting focalX left (e.g., to crop out an open door on the right edge) shifts sx left cleanly
  const centered = computeSmartCropRect(1600, 1200, 1080, 1920, {
    focalX: 0.5,
    focalY: 0.5,
    zoom: 1.2,
  });
  const shiftedLeft = computeSmartCropRect(1600, 1200, 1080, 1920, {
    focalX: 0.32,
    focalY: 0.5,
    zoom: 1.2,
  });

  assert.ok(shiftedLeft.sx < centered.sx);
  assert.ok(shiftedLeft.sx >= 0);
  assert.ok(shiftedLeft.sx + shiftedLeft.sw <= 1600.01);
  assert.ok(shiftedLeft.sy >= 0);
  assert.ok(shiftedLeft.sy + shiftedLeft.sh <= 1200.01);

  const defaultProp = buildDefaultArtProposal({ titulo: 'Volvo FH 540' }, 'swiss_dossier');
  assert.equal(defaultProp.archetype, 'swiss_dossier');
  assert.equal(resolveRoutePrefetchKey('/painel/estudio-ia'), 'panel-estudio-ia');
});

test('buildCleanStudioPhotoPrompt includes plate/logo removal and scene instructions safely', () => {
  const ctx = sanitizeVehicleContext({
    titulo: 'Scania R450 6x2',
    marca: 'Scania',
    modelo: 'R450',
    ano: '2021',
    tracao: '6x2',
  });
  const prompt = buildCleanStudioPhotoPrompt({
    vehicle: ctx,
    presetId: 'neutral_yard',
    removePlates: true,
    removeLogos: true,
    customInstruction: 'Manter faróis acesos',
  });

  assert.match(prompt, /Scania R450/);
  assert.match(prompt, /placa de identificação veicular/i);
  assert.match(prompt, /logomarcas de terceiros/i);
  assert.match(prompt, /pátio externo neutro/i);
  assert.match(prompt, /Manter faróis acesos/);

  assert.equal(sanitizeImageAspectRatio('4:5'), '4:5');
  assert.equal(sanitizeImageAspectRatio('invalid-ratio', '16:9'), '16:9');
});
