import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildIconifySvgUrl,
  DEFAULT_SITE_SETTINGS,
  ICON_PACK_CATALOG,
  resolveIconRenderSpec,
  sanitizeAppearanceAssetUrl,
  validateSiteSettingsInput,
  validateUploadedImagePayload,
} from './siteAppearance';

// Minimal valid 1x1 PNG base64
const VALID_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aN9UAAAAASUVORK5CYII=';

test('sanitizeAppearanceAssetUrl accepts local assets, HTTPS URLs, and safe PNG data URLs', () => {
  assert.equal(
    sanitizeAppearanceAssetUrl('/src/assets/images/hero_actros_highway_1794670548233.jpg').ok,
    true
  );
  assert.equal(
    sanitizeAppearanceAssetUrl('https://cdn.example.com/site-assets/capa.webp').ok,
    true
  );
  assert.equal(sanitizeAppearanceAssetUrl(VALID_PNG_DATA_URL).ok, true);
});

test('sanitizeAppearanceAssetUrl blocks SVG data URLs, javascript URLs, traversal, and internal hosts', () => {
  assert.equal(
    sanitizeAppearanceAssetUrl('data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+PC9zdmc+').ok,
    false
  );
  assert.equal(sanitizeAppearanceAssetUrl('javascript:alert(1)').ok, false);
  assert.equal(sanitizeAppearanceAssetUrl('/src/assets/../../server.ts').ok, false);
  assert.equal(sanitizeAppearanceAssetUrl('https://localhost/secret.png').ok, false);
  assert.equal(sanitizeAppearanceAssetUrl('https://127.0.0.1/secret.png').ok, false);
  assert.equal(sanitizeAppearanceAssetUrl('https://169.254.169.254/latest/meta-data').ok, false);
  assert.equal(sanitizeAppearanceAssetUrl('http://insecure.example.com/capa.jpg').ok, false);
});

test('validateUploadedImagePayload verifies PNG magic bytes and rejects spoofed payload', () => {
  const valid = validateUploadedImagePayload({ dataUrl: VALID_PNG_DATA_URL, folder: 'covers' });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.value.mimeType, 'image/png');
    assert.equal(valid.value.extension, 'png');
    assert.equal(valid.value.folder, 'covers');
  }

  // Spoofed PNG header containing plain text instead of PNG magic bytes
  const spoofed = validateUploadedImagePayload({
    dataUrl: `data:image/png;base64,${Buffer.from('not a real png file at all').toString('base64')}`,
    folder: 'icons',
  });
  assert.equal(spoofed.ok, false);

  // SVG upload must be rejected
  const svg = validateUploadedImagePayload({
    dataUrl: `data:image/svg+xml;base64,${Buffer.from('<svg></svg>').toString('base64')}`,
    folder: 'icons',
  });
  assert.equal(svg.ok, false);
});

test('validateSiteSettingsInput installs custom Iconify packs and keeps built-in packs intact', () => {
  const solarPack = ICON_PACK_CATALOG.find((p) => p.id === 'solar-duotone')!;
  const res = validateSiteSettingsInput({
    ...DEFAULT_SITE_SETTINGS,
    heroImageUrl: 'https://storage.example.com/site-assets/covers/hero.webp',
    heroImagePosition: 'center',
    heroOverlayOpacity: 70,
    activeIconPackId: 'solar-duotone',
    installedIconPacks: [solarPack],
    iconColorMode: 'gold',
  });

  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.value.activeIconPackId, 'solar-duotone');
    assert.equal(res.value.installedIconPacks.some((p) => p.id === '3d-realista'), true);
    assert.equal(res.value.installedIconPacks.some((p) => p.id === '3d-oficial'), true);
    assert.equal(res.value.installedIconPacks.some((p) => p.id === 'lucide-minimal'), true);
    assert.equal(res.value.installedIconPacks.some((p) => p.id === 'solar-duotone'), true);
  }
});

test('resolveIconRenderSpec prioritizes custom overrides, then active pack (3D, Lucide, Iconify)', () => {
  const solarPack = ICON_PACK_CATALOG.find((p) => p.id === 'solar-duotone')!;
  const settings = {
    ...DEFAULT_SITE_SETTINGS,
    activeIconPackId: 'solar-duotone',
    installedIconPacks: [...DEFAULT_SITE_SETTINGS.installedIconPacks, solarPack],
    iconColorMode: 'gold' as const,
    customIconOverrides: {
      caminhoes: 'https://cdn.example.com/custom-truck.png',
    },
  };

  const customSpec = resolveIconRenderSpec('caminhoes', settings);
  assert.equal(customSpec.kind, 'custom-image');

  const iconifySpec = resolveIconRenderSpec('home', settings);
  assert.equal(iconifySpec.kind, 'iconify');
  if (iconifySpec.kind === 'iconify') {
    assert.match(iconifySpec.src, /^https:\/\/api\.iconify\.design\/solar\//);
    assert.match(iconifySpec.src, /color=%23d97706/);
  }

  const lucideSpec = resolveIconRenderSpec('home', {
    ...settings,
    activeIconPackId: 'lucide-minimal',
  });
  assert.equal(lucideSpec.kind, 'lucide');
});

test('buildIconifySvgUrl rejects invalid prefix or path traversal characters', () => {
  assert.equal(buildIconifySvgUrl('../evil', 'truck'), '');
  assert.equal(buildIconifySvgUrl('tabler', 'truck?foo=bar'), '');
  assert.equal(
    buildIconifySvgUrl('tabler', 'truck', '#1e3a8a'),
    'https://api.iconify.design/tabler/truck.svg?color=%231e3a8a'
  );
});

test('validateSiteSettingsInput sanitizes heroTypography fonts, layers, and blocks invalid font/color injection', () => {
  const res = validateSiteSettingsInput({
    ...DEFAULT_SITE_SETTINGS,
    heroTypography: {
      installedFontIds: ['barlow-condensed', 'kaushan-script', 'evil-font;import()'],
      headlineFontId: 'barlow-condensed',
      headlineColorTheme: 'electric-blue',
      headlineTiltDeg: -99,
      calloutEnabled: true,
      calloutFontId: 'kaushan-script',
      ribbonEnabled: true,
      customLayers: [
        {
          id: 'promo-1',
          text: 'FEIRÃO ESPECIAL!',
          fontId: 'permanent-marker',
          color: '#38bdf8',
          sizePx: 42,
          xPercent: 60,
          yPercent: 25,
          tiltDeg: -6,
          italic: false,
          uppercase: true,
          stroke: true,
          swoosh: true,
        },
        {
          id: 'bad-color',
          text: 'Teste cor inválida',
          fontId: 'not-a-font',
          color: 'red;background:url(evil)',
          sizePx: 999,
          xPercent: 200,
          yPercent: -50,
          tiltDeg: 90,
        },
      ],
    },
  });

  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.value.heroTypography.headlineFontId, 'barlow-condensed');
    assert.equal(res.value.heroTypography.headlineTiltDeg, -10);
    assert.equal(res.value.heroTypography.installedFontIds.includes('permanent-marker'), true);
    assert.equal(
      res.value.heroTypography.installedFontIds.some((id) => String(id).includes('evil')),
      false
    );
    assert.equal(res.value.heroTypography.customLayers.length, 2);
    assert.equal(res.value.heroTypography.customLayers[1].fontId, 'kaushan-script');
    assert.equal(res.value.heroTypography.customLayers[1].color, '#38bdf8');
    assert.equal(res.value.heroTypography.customLayers[1].sizePx, 72);
    assert.equal(res.value.heroTypography.customLayers[1].xPercent, 92);
    assert.equal(res.value.heroTypography.customLayers[1].yPercent, 6);
  }
});
