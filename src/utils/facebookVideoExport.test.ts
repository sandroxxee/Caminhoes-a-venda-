import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FACEBOOK_EXPORT_PROFILES,
  sanitizeFacebookMetadataText,
  validateFacebookExportOptions,
  buildFacebookFilterGraph,
  buildFacebookFfmpegArgs,
  buildFacebookExportFilename,
  parseFacebookProbeOutput,
  getFacebookExportChecklist,
} from './facebookVideoExport';

test('validateFacebookExportOptions validates 4:5 and 1:1 presets and rejects invalid values', () => {
  const v45 = validateFacebookExportOptions({
    format: '4:5',
    cropMode: 'blur-fit',
    title: 'Mercedes-Benz Actros 2651',
    comment: 'R$ 680.000 · WhatsApp (11) 4002-8922',
    duration: '8',
  });
  assert.equal(v45.ok, true);
  if (v45.ok) {
    assert.equal(v45.value.profile.width, 1080);
    assert.equal(v45.value.profile.height, 1350);
    assert.equal(v45.value.profile.targetBitrateKbps, 5500);
    assert.equal(v45.value.maxDurationSec, 8);
  }

  const v11 = validateFacebookExportOptions({
    format: '1:1',
    cropMode: 'smart-crop',
    title: 'Scania R450',
  });
  assert.equal(v11.ok, true);
  if (v11.ok) {
    assert.equal(v11.value.profile.width, 1080);
    assert.equal(v11.value.profile.height, 1080);
    assert.equal(v11.value.profile.targetBitrateKbps, 5000);
    assert.equal(v11.value.cropMode, 'smart-crop');
  }

  const badFormat = validateFacebookExportOptions({ format: '16:9' });
  assert.equal(badFormat.ok, false);

  const badCrop = validateFacebookExportOptions({ format: '4:5', cropMode: 'stretch' });
  assert.equal(badCrop.ok, false);
});

test('sanitizeFacebookMetadataText removes control chars and enforces length bounds', () => {
  const cleaned = sanitizeFacebookMetadataText('  Actros\n2651\r\t\x00Top  ', 'Fallback', 20);
  assert.equal(cleaned, 'Actros 2651 Top');
  assert.equal(sanitizeFacebookMetadataText('   ', 'Fallback', 40), 'Fallback');
});

test('buildFacebookFilterGraph generates valid blur-fit and smart-crop filters with SAR 1:1 and exact DAR', () => {
  const blur45 = buildFacebookFilterGraph(FACEBOOK_EXPORT_PROFILES['4:5'], 'blur-fit');
  assert.match(blur45, /scale=1080:1350/);
  assert.match(blur45, /boxblur=18:2/);
  assert.match(blur45, /setsar=1,setdar=4\/5\[vout\]/);

  const crop11 = buildFacebookFilterGraph(FACEBOOK_EXPORT_PROFILES['1:1'], 'smart-crop');
  assert.match(crop11, /scale=1080:1080:force_original_aspect_ratio=increase/);
  assert.match(crop11, /crop=1080:1080/);
  assert.match(crop11, /setsar=1,setdar=1\/1\[vout\]/);
});

test('buildFacebookFfmpegArgs sets Facebook bitrate, CFR 30fps, BT.709, faststart, mp42 and essential metadata', () => {
  const validated = validateFacebookExportOptions({
    format: '4:5',
    cropMode: 'blur-fit',
    title: 'Volvo FH 540 2022',
    comment: 'R$ 720.000 · Caminhões à Venda',
    duration: '10',
  });
  assert.equal(validated.ok, true);
  if (!validated.ok) return;

  const args = buildFacebookFfmpegArgs({
    inputPath: '/tmp/in.webm',
    outputPath: '/tmp/out.mp4',
    options: validated.value,
    creationTimeIso: '2026-11-20T18:00:00.000Z',
  });

  const joined = args.join(' ');
  assert.ok(args.includes('-b:v') && args.includes('5500k'));
  assert.ok(args.includes('-maxrate') && args.includes('6500k'));
  assert.ok(args.includes('-pix_fmt') && args.includes('yuv420p'));
  assert.ok(args.includes('-vsync') && args.includes('cfr'));
  assert.ok(args.includes('-brand') && args.includes('mp42'));
  assert.ok(args.includes('+faststart+write_colr'));
  assert.ok(joined.includes('title=Volvo FH 540 2022'));
  assert.ok(joined.includes('creation_time=2026-11-20T18:00:00.000Z'));
  assert.ok(joined.includes('rotate=0'));
  assert.ok(joined.includes('language=por'));
  assert.ok(args.includes('-colorspace') && args.includes('bt709'));
  assert.ok(args.includes('0:a?'));
});

test('buildFacebookExportFilename and parseFacebookProbeOutput work accurately', () => {
  const filename = buildFacebookExportFilename('Mercedes-Benz Actros 2651 (2023)', '4:5');
  assert.equal(filename, 'facebook-4x5-1080x1350-mercedes-benz-actros-2651-2023.mp4');

  const probe = parseFacebookProbeOutput(
    JSON.stringify({
      streams: [
        {
          codec_type: 'video',
          codec_name: 'h264',
          width: 1080,
          height: 1350,
          pix_fmt: 'yuv420p',
          avg_frame_rate: '30/1',
          bit_rate: '5480000',
          display_aspect_ratio: '4:5',
        },
        {
          codec_type: 'audio',
          codec_name: 'aac',
        },
      ],
      format: {
        duration: '5.033',
        tags: {
          major_brand: 'mp42',
          title: 'Mercedes-Benz Actros 2651',
        },
      },
    })
  );

  assert.ok(probe);
  assert.equal(probe.width, 1080);
  assert.equal(probe.height, 1350);
  assert.equal(probe.fps, 30);
  assert.equal(probe.bitrateKbps, 5480);
  assert.equal(probe.hasAudio, true);
  assert.equal(probe.displayAspectRatio, '4:5');
  assert.equal(probe.majorBrand, 'mp42');
  assert.equal(probe.title, 'Mercedes-Benz Actros 2651');

  const checklist = getFacebookExportChecklist('1:1');
  assert.equal(checklist.length, 4);
  assert.match(checklist[0], /1080×1080/);
});
