import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import {
  DEFAULT_COMMERCIAL_BRAND,
  getCommercialScriptPreset,
  type CommercialSceneSpec,
} from './commercialVideoEngine';
import {
  MAX_CLIP_DURATION_SEC,
  MIN_CLIP_DURATION_SEC,
  type FlowAssemblyOptions,
} from './googleFlowCommercial';

const execFileAsync = promisify(execFile);

export interface UploadedBinaryPart {
  buffer: Buffer;
  filename: string;
  mimeType: string;
}

export interface AssembleCommercialParams {
  options: FlowAssemblyOptions;
  uploadedClipsBySceneId: Map<string, UploadedBinaryPart>;
  voiceover?: UploadedBinaryPart | null;
  scenes?: readonly CommercialSceneSpec[];
}

export interface AssembleCommercialResult {
  mp4Buffer: Buffer;
  durationSec: number;
  width: number;
  height: number;
  sizeBytes: number;
  realScenesCount: number;
  hasVoiceover: boolean;
}

function wrapTextLines(text: string, maxChars: number): string {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.join('\n');
}

function escapeFfmpegPath(p: string): string {
  return p.replace(/\\/g, '/').replace(/:/g, '\\:').replace(/'/g, "\\'");
}

function safeExtFromFilename(filename: string, fallback: string): string {
  const ext = path.extname(filename || '').toLowerCase().replace(/[^a-z0-9.]/g, '');
  if (ext && ext.length <= 6) return ext;
  return fallback;
}

async function probeMediaDurationSec(filePath: string): Promise<number | null> {
  try {
    const { stdout } = await execFileAsync(
      'ffprobe',
      [
        '-v',
        'error',
        '-show_entries',
        'format=duration',
        '-of',
        'default=noprint_wrappers=1:nokey=1',
        filePath,
      ],
      { timeout: 15_000 }
    );
    const parsed = Number.parseFloat(stdout.trim());
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  } catch {
    return null;
  }
}

async function probeVideoSummary(filePath: string): Promise<{
  durationSec: number;
  width: number;
  height: number;
}> {
  try {
    const { stdout } = await execFileAsync(
      'ffprobe',
      [
        '-v',
        'error',
        '-select_streams',
        'v:0',
        '-show_entries',
        'stream=width,height:format=duration',
        '-of',
        'json',
        filePath,
      ],
      { timeout: 15_000 }
    );
    const parsed = JSON.parse(stdout || '{}');
    const stream = parsed?.streams?.[0] || {};
    const duration = Number.parseFloat(parsed?.format?.duration || '0');
    return {
      durationSec: Number.isFinite(duration) && duration > 0 ? Number(duration.toFixed(2)) : 0,
      width: Number(stream.width) || 0,
      height: Number(stream.height) || 0,
    };
  } catch {
    return { durationSec: 0, width: 0, height: 0 };
  }
}

async function buildOverlayFilters(params: {
  scene: CommercialSceneSpec;
  sceneIndex: number;
  totalScenes: number;
  width: number;
  height: number;
  isPortrait: boolean;
  tmpDir: string;
  options: FlowAssemblyOptions;
  fontBold: string;
  fontRegular: string;
}): Promise<string[]> {
  const {
    scene,
    sceneIndex,
    totalScenes,
    width,
    height,
    isPortrait,
    tmpDir,
    options,
    fontBold,
    fontRegular,
  } = params;

  const isClosing = sceneIndex === totalScenes - 1;
  const padX = isPortrait ? 48 : 68;
  const topY = isPortrait ? 52 : 38;
  const scrimTopH = isPortrait ? 140 : 102;
  const scrimBotY = isPortrait ? 760 : 410;
  const scrimBotH = height - scrimBotY;

  const brandFile = path.join(tmpDir, `${scene.id}-brand.txt`);
  const kickerFile = path.join(tmpDir, `${scene.id}-kicker.txt`);
  const headlineFile = path.join(tmpDir, `${scene.id}-headline.txt`);
  const footerFile = path.join(tmpDir, `${scene.id}-footer.txt`);

  const brandLine = `${options.brandName.toUpperCase()}  |  ${String(sceneIndex + 1).padStart(2, '0')}/${String(totalScenes).padStart(2, '0')}`;
  const headlineWrapped = wrapTextLines(scene.headline, isPortrait ? 22 : 34);
  const footerLine = isClosing
    ? [options.websiteDisplay, options.whatsappDisplay, options.ctaLabel].filter(Boolean).join('  ·  ')
    : `${scene.accentLabel}  ·  ${options.websiteDisplay}`;

  await Promise.all([
    fs.writeFile(brandFile, brandLine, 'utf8'),
    fs.writeFile(kickerFile, scene.chapterLabel, 'utf8'),
    fs.writeFile(headlineFile, headlineWrapped, 'utf8'),
    fs.writeFile(footerFile, footerLine, 'utf8'),
  ]);

  const kickerY = isPortrait ? 840 : 458;
  const headlineY = isPortrait ? 882 : 494;
  const headlineFontSize = isPortrait ? 42 : 44;
  const footerY = height - (isPortrait ? 78 : 50);

  const boldEsc = escapeFfmpegPath(fontBold);
  const regEsc = escapeFfmpegPath(fontRegular);

  return [
    `drawbox=x=0:y=0:w=${width}:h=${scrimTopH}:color=#040a18@0.56:t=fill`,
    `drawbox=x=0:y=${scrimBotY}:w=${width}:h=${scrimBotH}:color=#040a18@0.72:t=fill`,
    `drawbox=x=${padX}:y=${topY + 32}:w=60:h=4:color=#facc15@1:t=fill`,
    `drawbox=x=${padX}:y=${height - 22}:w=${width - padX * 2}:h=4:color=#ffffff@0.20:t=fill`,
    `drawbox=x=${padX}:y=${height - 22}:w=${Math.round(((sceneIndex + 1) / totalScenes) * (width - padX * 2))}:h=4:color=#facc15@0.95:t=fill`,
    `drawtext=fontfile='${boldEsc}':textfile='${escapeFfmpegPath(brandFile)}':x=${padX}:y=${topY}:fontsize=${isPortrait ? 22 : 20}:fontcolor=#ffffff@0.96`,
    `drawtext=fontfile='${boldEsc}':textfile='${escapeFfmpegPath(kickerFile)}':x=${padX}:y=${kickerY}:fontsize=${isPortrait ? 20 : 18}:fontcolor=#facc15@1`,
    `drawtext=fontfile='${boldEsc}':textfile='${escapeFfmpegPath(headlineFile)}':x=${padX}:y=${headlineY}:fontsize=${headlineFontSize}:line_spacing=8:fontcolor=#ffffff@1`,
    `drawtext=fontfile='${regEsc}':textfile='${escapeFfmpegPath(footerFile)}':x=${padX}:y=${footerY}:fontsize=${isPortrait ? 18 : 16}:fontcolor=${isClosing ? '#facc15' : '#e2e8f0'}@0.94`,
  ];
}

async function generateRoadSoundtrackWav(
  outWavPath: string,
  totalDurationSec: number,
  volume: number
): Promise<void> {
  const chordExpr = [
    `0.16*sin(2*PI*(if(lt(mod(t,16),4),73.42,if(lt(mod(t,16),8),61.74,if(lt(mod(t,16),12),49.00,55.00))))*t)`,
    `0.12*sin(2*PI*(if(lt(mod(t,16),4),146.83,if(lt(mod(t,16),8),123.47,if(lt(mod(t,16),12),146.83,110.00))))*t)`,
    `0.09*sin(2*PI*(if(lt(mod(t,16),4),220.00,if(lt(mod(t,16),8),185.00,if(lt(mod(t,16),12),196.00,164.81))))*t)*(0.82+0.18*sin(2*PI*0.5*t))`,
    `0.06*sin(2*PI*(if(lt(mod(t,16),4),293.66,if(lt(mod(t,16),8),293.66,if(lt(mod(t,16),12),246.94,220.00))))*t)*(0.75+0.25*sin(2*PI*1.0*t))`,
  ].join('+');

  const safeVol = Math.max(0.05, Math.min(1.0, volume));
  const fadeOutStart = Math.max(1, totalDurationSec - 1.8);

  await execFileAsync(
    'ffmpeg',
    [
      '-y',
      '-hide_banner',
      '-loglevel',
      'error',
      '-f',
      'lavfi',
      '-i',
      `aevalsrc='${chordExpr}':s=44100:d=${totalDurationSec.toFixed(2)}`,
      '-af',
      `lowpass=f=950,afade=t=in:st=0:d=1.0,afade=t=out:st=${fadeOutStart.toFixed(2)}:d=1.8,volume=${safeVol.toFixed(2)}`,
      '-ac',
      '2',
      '-ar',
      '44100',
      outWavPath,
    ],
    { timeout: 60_000 }
  );
}

/**
 * Assembles a broadcast-ready MP4 combining user-uploaded Google Flow / real camera clips,
 * fallback scenes for any unfilled chapters, optional editorial brand overlays,
 * recorded voiceover narration, and road soundtrack using local FFmpeg.
 */
export async function assembleCommercialVideoWithFfmpeg(
  params: AssembleCommercialParams
): Promise<AssembleCommercialResult> {
  const { options, uploadedClipsBySceneId, voiceover } = params;
  const preset = getCommercialScriptPreset(options.scriptId);
  const scenes = params.scenes && params.scenes.length > 0 ? params.scenes : preset.scenes;

  const isPortrait = options.format === '9:16';
  const width = isPortrait ? 720 : 1280;
  const height = isPortrait ? 1280 : 720;
  const fps = 30;

  const fontBold = path.resolve(process.cwd(), 'public/fonts/Outfit-Bold.ttf');
  const fontRegular = path.resolve(process.cwd(), 'public/fonts/PlusJakartaSans-Bold.ttf');
  const officialMp4Path = path.resolve(
    process.cwd(),
    'public',
    (isPortrait ? preset.officialReelsMp4Url : preset.officialMp4Url).replace(/^\/+/, '')
  );

  const isDefaultBrand =
    options.brandName === DEFAULT_COMMERCIAL_BRAND.brandName &&
    options.websiteDisplay === DEFAULT_COMMERCIAL_BRAND.websiteDisplay &&
    (options.ctaLabel === preset.defaultCtaLabel ||
      options.ctaLabel === DEFAULT_COMMERCIAL_BRAND.ctaLabel);

  let hasOfficialMp4 = false;
  try {
    await fs.access(officialMp4Path);
    hasOfficialMp4 = true;
  } catch {
    hasOfficialMp4 = false;
  }

  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'cav-flow-assemble-'));

  try {
    const normalizedClipPaths: string[] = [];
    let totalDurationSec = 0;
    let realScenesCount = 0;

    for (let i = 0; i < scenes.length; i++) {
      const scene = scenes[i];
      const outClipPath = path.join(tmpDir, `norm-scene-${String(i + 1).padStart(2, '0')}.mp4`);
      const uploaded = uploadedClipsBySceneId.get(scene.id);

      if (uploaded) {
        realScenesCount += 1;
        const ext = safeExtFromFilename(uploaded.filename, '.mp4');
        const rawInputPath = path.join(tmpDir, `raw-scene-${i + 1}${ext}`);
        await fs.writeFile(rawInputPath, uploaded.buffer);

        const probed = await probeMediaDurationSec(rawInputPath);
        const clipDuration = Math.max(
          MIN_CLIP_DURATION_SEC,
          Math.min(MAX_CLIP_DURATION_SEC, probed ?? scene.durationSec)
        );
        const fadeOutStart = Math.max(0.4, clipDuration - 0.35);

        const filters: string[] = [
          `scale=${width}:${height}:force_original_aspect_ratio=increase`,
          `crop=${width}:${height}`,
          `setsar=1`,
          `fps=${fps}`,
        ];

        if (options.includeOverlays) {
          const overlays = await buildOverlayFilters({
            scene,
            sceneIndex: i,
            totalScenes: scenes.length,
            width,
            height,
            isPortrait,
            tmpDir,
            options,
            fontBold,
            fontRegular,
          });
          filters.push(...overlays);
        }

        filters.push(
          `fade=t=in:st=0:d=0.35`,
          `fade=t=out:st=${fadeOutStart.toFixed(2)}:d=0.35`,
          `format=yuv420p`
        );

        await execFileAsync(
          'ffmpeg',
          [
            '-y',
            '-hide_banner',
            '-loglevel',
            'error',
            '-i',
            rawInputPath,
            '-t',
            clipDuration.toFixed(2),
            '-vf',
            filters.join(','),
            '-r',
            String(fps),
            '-c:v',
            'libx264',
            '-preset',
            'fast',
            '-crf',
            '22',
            '-pix_fmt',
            'yuv420p',
            '-an',
            outClipPath,
          ],
          { timeout: 90_000, maxBuffer: 8 * 1024 * 1024 }
        );

        totalDurationSec += clipDuration;
        normalizedClipPaths.push(outClipPath);
      } else if (hasOfficialMp4 && options.includeOverlays && isDefaultBrand) {
        // Fast-slice exact official rendered scene to keep assembly crisp and speedy
        await execFileAsync(
          'ffmpeg',
          [
            '-y',
            '-hide_banner',
            '-loglevel',
            'error',
            '-ss',
            String(scene.startSec),
            '-t',
            String(scene.durationSec),
            '-i',
            officialMp4Path,
            '-vf',
            `scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height},setsar=1,fps=${fps},format=yuv420p`,
            '-r',
            String(fps),
            '-c:v',
            'libx264',
            '-preset',
            'fast',
            '-crf',
            '22',
            '-pix_fmt',
            'yuv420p',
            '-an',
            outClipPath,
          ],
          { timeout: 60_000, maxBuffer: 4 * 1024 * 1024 }
        );
        totalDurationSec += scene.durationSec;
        normalizedClipPaths.push(outClipPath);
      } else {
        // Render fallback scene directly from high-res scene photography with optional custom brand overlays
        const imagePath = path.resolve(process.cwd(), scene.imageDiskPath);
        const clipDuration = scene.durationSec;
        const fadeOutStart = Math.max(0.5, clipDuration - 0.35);

        const filters: string[] = [
          `scale=${width}:${height}:force_original_aspect_ratio=increase`,
          `crop=${width}:${height}`,
          `setsar=1`,
          `fps=${fps}`,
        ];

        if (options.includeOverlays) {
          const overlays = await buildOverlayFilters({
            scene,
            sceneIndex: i,
            totalScenes: scenes.length,
            width,
            height,
            isPortrait,
            tmpDir,
            options,
            fontBold,
            fontRegular,
          });
          filters.push(...overlays);
        }

        filters.push(
          `fade=t=in:st=0:d=0.35`,
          `fade=t=out:st=${fadeOutStart.toFixed(2)}:d=0.35`,
          `format=yuv420p`
        );

        await execFileAsync(
          'ffmpeg',
          [
            '-y',
            '-hide_banner',
            '-loglevel',
            'error',
            '-loop',
            '1',
            '-i',
            imagePath,
            '-t',
            String(clipDuration),
            '-vf',
            filters.join(','),
            '-r',
            String(fps),
            '-c:v',
            'libx264',
            '-preset',
            'fast',
            '-crf',
            '22',
            '-pix_fmt',
            'yuv420p',
            '-an',
            outClipPath,
          ],
          { timeout: 60_000, maxBuffer: 4 * 1024 * 1024 }
        );
        totalDurationSec += clipDuration;
        normalizedClipPaths.push(outClipPath);
      }
    }

    const concatListPath = path.join(tmpDir, 'concat.txt');
    const concatContent = normalizedClipPaths
      .map((p) => `file '${p.replace(/'/g, "'\\''")}'`)
      .join('\n');
    await fs.writeFile(concatListPath, concatContent, 'utf8');

    const finalAudioPath = path.join(tmpDir, 'final-audio.wav');
    const hasVoiceover = Boolean(voiceover && voiceover.buffer.length > 0);
    const safeTotalSec = Math.max(4, totalDurationSec);

    if (hasVoiceover && voiceover) {
      const voiceExt = safeExtFromFilename(voiceover.filename, '.webm');
      const rawVoicePath = path.join(tmpDir, `voiceover${voiceExt}`);
      await fs.writeFile(rawVoicePath, voiceover.buffer);

      if (options.includeSoundtrack && options.soundtrackVolume > 0.01) {
        const musicPath = path.join(tmpDir, 'soundtrack.wav');
        const duckedMusicVol = Math.min(0.28, Math.max(0.06, options.soundtrackVolume * 0.55));
        await generateRoadSoundtrackWav(musicPath, safeTotalSec, duckedMusicVol);

        await execFileAsync(
          'ffmpeg',
          [
            '-y',
            '-hide_banner',
            '-loglevel',
            'error',
            '-i',
            musicPath,
            '-i',
            rawVoicePath,
            '-filter_complex',
            `[0:a]aresample=44100,aformat=channel_layouts=stereo[bg];[1:a]aresample=44100,aformat=channel_layouts=stereo,dynaudnorm,volume=${options.voiceVolume.toFixed(2)},apad=whole_dur=${safeTotalSec.toFixed(2)}[vx];[bg][vx]amix=inputs=2:duration=first:dropout_transition=2:normalize=0[outa]`,
            '-map',
            '[outa]',
            '-t',
            safeTotalSec.toFixed(2),
            '-ac',
            '2',
            '-ar',
            '44100',
            finalAudioPath,
          ],
          { timeout: 60_000 }
        );
      } else {
        await execFileAsync(
          'ffmpeg',
          [
            '-y',
            '-hide_banner',
            '-loglevel',
            'error',
            '-i',
            rawVoicePath,
            '-af',
            `aresample=44100,aformat=channel_layouts=stereo,dynaudnorm,volume=${options.voiceVolume.toFixed(2)},apad=whole_dur=${safeTotalSec.toFixed(2)}`,
            '-t',
            safeTotalSec.toFixed(2),
            '-ac',
            '2',
            '-ar',
            '44100',
            finalAudioPath,
          ],
          { timeout: 60_000 }
        );
      }
    } else if (options.includeSoundtrack && options.soundtrackVolume > 0.01) {
      await generateRoadSoundtrackWav(
        finalAudioPath,
        safeTotalSec,
        Math.max(0.2, Math.min(0.95, options.soundtrackVolume * 1.4))
      );
    } else {
      await execFileAsync(
        'ffmpeg',
        [
          '-y',
          '-hide_banner',
          '-loglevel',
          'error',
          '-f',
          'lavfi',
          '-i',
          `anullsrc=channel_layout=stereo:sample_rate=44100`,
          '-t',
          safeTotalSec.toFixed(2),
          '-ac',
          '2',
          '-ar',
          '44100',
          finalAudioPath,
        ],
        { timeout: 30_000 }
      );
    }

    const outputMp4Path = path.join(tmpDir, 'commercial-master.mp4');
    await execFileAsync(
      'ffmpeg',
      [
        '-y',
        '-hide_banner',
        '-loglevel',
        'error',
        '-f',
        'concat',
        '-safe',
        '0',
        '-i',
        concatListPath,
        '-i',
        finalAudioPath,
        '-map',
        '0:v:0',
        '-map',
        '1:a:0',
        '-c:v',
        'libx264',
        '-preset',
        'fast',
        '-crf',
        '22',
        '-pix_fmt',
        'yuv420p',
        '-profile:v',
        'high',
        '-level',
        '4.1',
        '-r',
        String(fps),
        '-c:a',
        'aac',
        '-b:a',
        '128k',
        '-ar',
        '44100',
        '-ac',
        '2',
        '-shortest',
        '-movflags',
        '+faststart',
        '-metadata',
        `title=${options.brandName} — Comercial`,
        outputMp4Path,
      ],
      { timeout: 120_000, maxBuffer: 8 * 1024 * 1024 }
    );

    const [mp4Buffer, probed] = await Promise.all([
      fs.readFile(outputMp4Path),
      probeVideoSummary(outputMp4Path),
    ]);

    return {
      mp4Buffer,
      durationSec: probed.durationSec || Number(safeTotalSec.toFixed(2)),
      width: probed.width || width,
      height: probed.height || height,
      sizeBytes: mp4Buffer.length,
      realScenesCount,
      hasVoiceover,
    };
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
}
