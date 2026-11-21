/**
 * Pure Facebook Video Export specification, validation, metadata sanitization,
 * and FFmpeg argument builder.
 *
 * Guarantees Facebook Feed & Marketplace compatibility:
 * - Resizes automatically to 4:5 (1080x1350) or 1:1 (1080x1080) with SAR 1:1 & exact DAR
 * - Targets ideal Facebook H.264 bitrate (5.5 Mbps for 4:5, 5.0 Mbps for 1:1) with VBV ceiling
 * - Enforces 30 fps CFR, Closed GOP 2s (60 frames), High Profile 4.1, yuv420p, BT.709 color tags
 * - Writes essential MP4 container metadata (mp42 brand, +faststart, +write_colr, title, comment,
 *   creation_time, encoder, language=por, rotate=0) to prevent Facebook ingestion/display errors
 */

export type FacebookExportFormat = '4:5' | '1:1';
export type FacebookCropMode = 'blur-fit' | 'smart-crop';

export interface FacebookExportProfile {
  id: FacebookExportFormat;
  label: string;
  shortLabel: string;
  placement: string;
  width: number;
  height: number;
  darExpr: string;
  targetBitrateKbps: number;
  maxrateKbps: number;
  bufsizeKbps: number;
  audioBitrateKbps: number;
  fps: 30;
  gopFrames: 60;
  h264Profile: 'high';
  h264Level: '4.1';
}

export const FACEBOOK_EXPORT_PROFILES: Record<FacebookExportFormat, FacebookExportProfile> = {
  '4:5': {
    id: '4:5',
    label: '4:5 Feed Vertical (1080×1350)',
    shortLabel: '4:5 · 1080×1350',
    placement: 'Máximo destaque no Feed Mobile do Facebook e Instagram',
    width: 1080,
    height: 1350,
    darExpr: '4/5',
    targetBitrateKbps: 5500,
    maxrateKbps: 6500,
    bufsizeKbps: 13000,
    audioBitrateKbps: 128,
    fps: 30,
    gopFrames: 60,
    h264Profile: 'high',
    h264Level: '4.1',
  },
  '1:1': {
    id: '1:1',
    label: '1:1 Feed Quadrado (1080×1080)',
    shortLabel: '1:1 · 1080×1080',
    placement: 'Feed Padrão, Páginas, Grupos e Facebook Marketplace',
    width: 1080,
    height: 1080,
    darExpr: '1/1',
    targetBitrateKbps: 5000,
    maxrateKbps: 6000,
    bufsizeKbps: 12000,
    audioBitrateKbps: 128,
    fps: 30,
    gopFrames: 60,
    h264Profile: 'high',
    h264Level: '4.1',
  },
};

export interface FacebookExportValidatedOptions {
  format: FacebookExportFormat;
  cropMode: FacebookCropMode;
  title: string;
  comment: string;
  maxDurationSec: number | null;
  profile: FacebookExportProfile;
}

export type FacebookExportValidationResult =
  | { ok: true; value: FacebookExportValidatedOptions }
  | { ok: false; error: string };

export interface FacebookProbeSummary {
  width: number;
  height: number;
  codec: string;
  pixelFormat: string;
  fps: number;
  durationSec: number;
  bitrateKbps: number;
  hasAudio: boolean;
  displayAspectRatio: string;
  majorBrand: string;
  title: string;
}

/**
 * Strips control characters, newlines, and excess whitespace from MP4 metadata values
 * so tags embedded via FFmpeg remain safe and cleanly readable across Meta ingest pipelines.
 */
export function sanitizeFacebookMetadataText(
  raw: unknown,
  fallback: string,
  maxLength: number
): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength)
    .trim();
  return cleaned || fallback;
}

export function validateFacebookExportOptions(raw: {
  format?: unknown;
  cropMode?: unknown;
  title?: unknown;
  comment?: unknown;
  duration?: unknown;
}): FacebookExportValidationResult {
  const formatRaw = typeof raw.format === 'string' ? raw.format.trim() : '4:5';
  if (formatRaw !== '4:5' && formatRaw !== '1:1') {
    return {
      ok: false,
      error: 'Formato inválido para Facebook. Escolha "4:5" (1080×1350) ou "1:1" (1080×1080).',
    };
  }

  const cropRaw = typeof raw.cropMode === 'string' ? raw.cropMode.trim() : 'blur-fit';
  if (cropRaw !== 'blur-fit' && cropRaw !== 'smart-crop') {
    return {
      ok: false,
      error: 'Modo de enquadramento inválido. Use "blur-fit" ou "smart-crop".',
    };
  }

  let maxDurationSec: number | null = null;
  if (raw.duration !== undefined && raw.duration !== '' && raw.duration !== null) {
    const num = Number(raw.duration);
    if (Number.isFinite(num) && num > 0) {
      maxDurationSec = Math.max(2, Math.min(180, Math.round(num * 10) / 10));
    }
  }

  const title = sanitizeFacebookMetadataText(raw.title, 'Anúncio Caminhões à Venda', 110);
  const comment = sanitizeFacebookMetadataText(
    raw.comment,
    `Vídeo otimizado para Facebook ${formatRaw} (MP4 H.264 30fps CFR · Caminhões à Venda)`,
    220
  );

  return {
    ok: true,
    value: {
      format: formatRaw,
      cropMode: cropRaw,
      title,
      comment,
      maxDurationSec,
      profile: FACEBOOK_EXPORT_PROFILES[formatRaw],
    },
  };
}

/**
 * Builds the FFmpeg filter_complex graph that converts any source video (16:9, 9:16, etc.)
 * into exact 4:5 (1080x1350) or 1:1 (1080x1080) with SAR 1:1 and explicit DAR.
 */
export function buildFacebookFilterGraph(
  profile: FacebookExportProfile,
  cropMode: FacebookCropMode
): string {
  const { width: w, height: h, darExpr } = profile;

  if (cropMode === 'smart-crop') {
    return `[0:v]scale=${w}:${h}:force_original_aspect_ratio=increase:flags=lanczos,crop=${w}:${h},setsar=1,setdar=${darExpr}[vout]`;
  }

  // Default 'blur-fit': preserves 100% of the truck & editorial text inside the 4:5 or 1:1 canvas
  // over a rich softly blurred version of the video itself (no black letterbox bars).
  return [
    `[0:v]split=2[bg][fg]`,
    `[bg]scale=${w}:${h}:force_original_aspect_ratio=increase:flags=bilinear,crop=${w}:${h},boxblur=18:2,eq=brightness=-0.08:saturation=1.08[bgf]`,
    `[fg]scale=${w}:${h}:force_original_aspect_ratio=decrease:flags=lanczos[fgf]`,
    `[bgf][fgf]overlay=(W-w)/2:(H-h)/2:shortest=1,setsar=1,setdar=${darExpr}[vout]`,
  ].join(';');
}

/**
 * Builds the complete argument array for `execFile('ffmpeg', args)` (zero shell interpolation).
 */
export function buildFacebookFfmpegArgs(params: {
  inputPath: string;
  outputPath: string;
  options: FacebookExportValidatedOptions;
  creationTimeIso?: string;
}): string[] {
  const { inputPath, outputPath, options } = params;
  const { profile, cropMode, title, comment, maxDurationSec } = options;
  const creationTime = params.creationTimeIso || new Date().toISOString();
  const filterGraph = buildFacebookFilterGraph(profile, cropMode);

  const args: string[] = [
    '-y',
    '-hide_banner',
    '-loglevel',
    'error',
    '-i',
    inputPath,
  ];

  if (maxDurationSec !== null) {
    args.push('-t', String(maxDurationSec));
  }

  args.push(
    '-filter_complex',
    filterGraph,
    '-map',
    '[vout]',
    '-map',
    '0:a?',
    // Strip broken source tags (e.g., bad rotation/duration atoms) before writing clean metadata
    '-map_metadata',
    '-1',
    // H.264 High Profile 4.1 with Facebook-ideal target bitrate & VBV ceiling
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-b:v',
    `${profile.targetBitrateKbps}k`,
    '-maxrate',
    `${profile.maxrateKbps}k`,
    '-bufsize',
    `${profile.bufsizeKbps}k`,
    '-pix_fmt',
    'yuv420p',
    '-profile:v',
    profile.h264Profile,
    '-level',
    profile.h264Level,
    // Strict Rec.709 (BT.709) SDR color signaling for Meta / iOS / Android consistency
    '-colorspace',
    'bt709',
    '-color_primaries',
    'bt709',
    '-color_trc',
    'bt709',
    '-color_range',
    'tv',
    // Constant Frame Rate 30fps + Closed GOP 2s (60 frames)
    '-vsync',
    'cfr',
    '-r',
    String(profile.fps),
    '-g',
    String(profile.gopFrames),
    '-keyint_min',
    String(profile.gopFrames),
    '-sc_threshold',
    '0',
    // Universal AAC-LC Stereo 128 kbps 44.1 kHz audio (applied cleanly when audio stream exists)
    '-c:a',
    'aac',
    '-b:a',
    `${profile.audioBitrateKbps}k`,
    '-ar',
    '44100',
    '-ac',
    '2',
    // Essential MP4 container & stream metadata for Facebook recognition
    '-brand',
    'mp42',
    '-movflags',
    '+faststart+write_colr',
    '-metadata',
    `title=${title}`,
    '-metadata',
    `comment=${comment}`,
    '-metadata',
    'encoder=CaminhoesAVenda Facebook Optimizer',
    '-metadata',
    `creation_time=${creationTime}`,
    '-metadata:s:v:0',
    'rotate=0',
    '-metadata:s:v:0',
    'language=por',
    '-metadata:s:a:0',
    'language=por',
    outputPath
  );

  return args;
}

export function buildFacebookExportFilename(title: string, format: FacebookExportFormat): string {
  const profile = FACEBOOK_EXPORT_PROFILES[format];
  const slug = (title || 'caminhao')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 42);

  const safeSlug = slug || 'caminhao';
  const ratioTag = format.replace(':', 'x');
  return `facebook-${ratioTag}-${profile.width}x${profile.height}-${safeSlug}.mp4`;
}

function parseFrameRateFraction(raw: unknown): number {
  if (typeof raw !== 'string' || !raw.includes('/')) {
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : 30;
  }
  const [numStr, denStr] = raw.split('/');
  const num = Number(numStr);
  const den = Number(denStr);
  if (!Number.isFinite(num) || !Number.isFinite(den) || den <= 0) return 30;
  return Math.round((num / den) * 100) / 100;
}

/**
 * Parses JSON output from `ffprobe -v quiet -print_format json -show_format -show_streams`
 * into a clean verification summary.
 */
export function parseFacebookProbeOutput(rawJson: string): FacebookProbeSummary | null {
  try {
    const parsed = JSON.parse(rawJson);
    const streams = Array.isArray(parsed?.streams) ? parsed.streams : [];
    const videoStream = streams.find((s: any) => s?.codec_type === 'video');
    const audioStream = streams.find((s: any) => s?.codec_type === 'audio');
    if (!videoStream) return null;

    const format = parsed?.format || {};
    const tags = format?.tags || {};
    const rawBitrate = Number(videoStream.bit_rate || format.bit_rate || 0);
    const durationSec = Number(format.duration || videoStream.duration || 0);

    return {
      width: Number(videoStream.width || 0),
      height: Number(videoStream.height || 0),
      codec: String(videoStream.codec_name || 'h264'),
      pixelFormat: String(videoStream.pix_fmt || 'yuv420p'),
      fps: parseFrameRateFraction(videoStream.avg_frame_rate || videoStream.r_frame_rate),
      durationSec: Number.isFinite(durationSec) ? Math.round(durationSec * 10) / 10 : 0,
      bitrateKbps: Number.isFinite(rawBitrate) && rawBitrate > 0 ? Math.round(rawBitrate / 1000) : 0,
      hasAudio: Boolean(audioStream),
      displayAspectRatio: String(videoStream.display_aspect_ratio || ''),
      majorBrand: String(tags.major_brand || 'mp42').trim(),
      title: String(tags.title || '').trim(),
    };
  } catch {
    return null;
  }
}

export function getFacebookExportChecklist(format: FacebookExportFormat): readonly string[] {
  const p = FACEBOOK_EXPORT_PROFILES[format];
  return [
    `Dimensão exata ${p.width}×${p.height} px (${format}) com SAR 1:1 e DAR ${p.darExpr}`,
    `Bitrate alvo ${(p.targetBitrateKbps / 1000).toFixed(1)} Mbps (teto ${(p.maxrateKbps / 1000).toFixed(1)} Mbps) · H.264 High 4.1`,
    '30 fps constantes (CFR) · Keyframe a cada 2s (GOP 60) · yuv420p · BT.709',
    'Metadados MP4 essenciais: brand mp42, +faststart, +write_colr, título, data e rotate=0',
  ];
}
