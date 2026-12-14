import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import {
  COMMERCIAL_SCRIPTS,
  DEFAULT_COMMERCIAL_BRAND,
  type CommercialAspectRatio,
  type CommercialSceneSpec,
  type CommercialScriptPreset,
} from '../src/utils/commercialVideoEngine';

const execFileAsync = promisify(execFile);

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

async function renderSceneClip(params: {
  scene: CommercialSceneSpec;
  sceneIndex: number;
  totalScenes: number;
  ctaLabel: string;
  format: CommercialAspectRatio;
  tmpDir: string;
  outClipPath: string;
  fontBold: string;
  fontRegular: string;
}): Promise<void> {
  const {
    scene,
    sceneIndex,
    totalScenes,
    ctaLabel,
    format,
    tmpDir,
    outClipPath,
    fontBold,
    fontRegular,
  } = params;

  const isPortrait = format === '9:16';
  const width = isPortrait ? 720 : 1280;
  const height = isPortrait ? 1280 : 720;
  const fps = 30;
  const frames = Math.round(scene.durationSec * fps);

  const imagePath = path.resolve(process.cwd(), scene.imageDiskPath);
  const brandFile = path.join(tmpDir, `${scene.id}-${format}-brand.txt`);
  const kickerFile = path.join(tmpDir, `${scene.id}-${format}-kicker.txt`);
  const headlineFile = path.join(tmpDir, `${scene.id}-${format}-headline.txt`);
  const subFile = path.join(tmpDir, `${scene.id}-${format}-sub.txt`);
  const footerFile = path.join(tmpDir, `${scene.id}-${format}-footer.txt`);

  const isClosing = sceneIndex === totalScenes - 1;
  const brandLine = `${DEFAULT_COMMERCIAL_BRAND.brandName.toUpperCase()}  |  ${String(sceneIndex + 1).padStart(2, '0')}/${String(totalScenes).padStart(2, '0')}`;
  const headlineWrapped = wrapTextLines(scene.headline, isPortrait ? 20 : 30);
  const subWrapped = wrapTextLines(scene.subheadline, isPortrait ? 34 : 58);
  const footerLine = isClosing
    ? `${DEFAULT_COMMERCIAL_BRAND.websiteDisplay}  ·  ${ctaLabel}`
    : `${scene.accentLabel}  ·  ${DEFAULT_COMMERCIAL_BRAND.websiteDisplay}`;

  await Promise.all([
    fs.writeFile(brandFile, brandLine, 'utf8'),
    fs.writeFile(kickerFile, scene.chapterLabel, 'utf8'),
    fs.writeFile(headlineFile, headlineWrapped, 'utf8'),
    fs.writeFile(subFile, subWrapped, 'utf8'),
    fs.writeFile(footerFile, footerLine, 'utf8'),
  ]);

  const padX = isPortrait ? 52 : 76;
  const topY = isPortrait ? 64 : 44;
  const scrimTopH = isPortrait ? 200 : 124;
  const scrimBotY = isPortrait ? 620 : 310;
  const scrimBotH = height - scrimBotY;

  const kickerY = isPortrait ? 720 : 378;
  const headlineY = isPortrait ? 764 : 418;
  const headlineLineCount = headlineWrapped.split('\n').length;
  const headlineFontSize = isPortrait ? 48 : 50;
  const subY = headlineY + headlineLineCount * (headlineFontSize + 10) + 14;
  const footerY = height - (isPortrait ? 88 : 56);

  // Smooth zoompan motion tailored to each scene
  let zoomExpr = `min(1.12,1.0+0.0005*on)`;
  let xExpr = `iw/2-(iw/zoom/2)`;
  let yExpr = `ih/2-(ih/zoom/2)`;
  if (scene.motion === 'zoom-out') {
    zoomExpr = `max(1.02,1.12-0.00045*on)`;
  } else if (scene.motion === 'pan-right') {
    zoomExpr = `1.10`;
    xExpr = `(iw-iw/zoom)*(on/${Math.max(1, frames)})`;
  } else if (scene.motion === 'pan-left') {
    zoomExpr = `1.10`;
    xExpr = `(iw-iw/zoom)*(1-on/${Math.max(1, frames)})`;
  }

  const boldEsc = escapeFfmpegPath(fontBold);
  const regEsc = escapeFfmpegPath(fontRegular);

  const vf = [
    // Upscale and cover-crop to exact target aspect ratio before zoompan
    `scale=${width * 2}:${height * 2}:force_original_aspect_ratio=increase`,
    `crop=${width * 2}:${height * 2}`,
    `zoompan=z='${zoomExpr}':x='${xExpr}':y='${yExpr}':d=${frames}:s=${width}x${height}:fps=${fps}`,
    // Subtle dark vignette / editorial readability scrims
    `drawbox=x=0:y=0:w=${width}:h=${scrimTopH}:color=#040a18@0.68:t=fill`,
    `drawbox=x=0:y=${scrimBotY}:w=${width}:h=${scrimBotH}:color=#040a18@0.82:t=fill`,
    // Gold road accent rule under brand header & above footer
    `drawbox=x=${padX}:y=${topY + 34}:w=64:h=4:color=#facc15@1:t=fill`,
    `drawbox=x=${padX}:y=${height - 26}:w=${width - padX * 2}:h=4:color=#ffffff@0.20:t=fill`,
    `drawbox=x=${padX}:y=${height - 26}:w=${Math.round(((sceneIndex + 1) / totalScenes) * (width - padX * 2))}:h=4:color=#facc15@0.95:t=fill`,
    // Brand header
    `drawtext=fontfile='${boldEsc}':textfile='${escapeFfmpegPath(brandFile)}':x=${padX}:y=${topY}:fontsize=${isPortrait ? 24 : 22}:fontcolor=#ffffff@0.96`,
    // Chapter kicker in warm road gold
    `drawtext=fontfile='${boldEsc}':textfile='${escapeFfmpegPath(kickerFile)}':x=${padX}:y=${kickerY}:fontsize=${isPortrait ? 22 : 19}:fontcolor=#facc15@1`,
    // Main editorial headline
    `drawtext=fontfile='${boldEsc}':textfile='${escapeFfmpegPath(headlineFile)}':x=${padX}:y=${headlineY}:fontsize=${headlineFontSize}:line_spacing=10:fontcolor=#ffffff@1`,
    // Supporting narrative subtitle
    `drawtext=fontfile='${regEsc}':textfile='${escapeFfmpegPath(subFile)}':x=${padX}:y=${subY}:fontsize=${isPortrait ? 24 : 22}:line_spacing=8:fontcolor=#e2e8f0@0.94`,
    // Bottom channel / CTA line
    `drawtext=fontfile='${boldEsc}':textfile='${escapeFfmpegPath(footerFile)}':x=${padX}:y=${footerY}:fontsize=${isPortrait ? 19 : 16}:fontcolor=${isClosing ? '#facc15' : '#94a3b8'}@0.95`,
    // Smooth fade in/out per scene
    `fade=t=in:st=0:d=0.45`,
    `fade=t=out:st=${Math.max(0.5, scene.durationSec - 0.45)}:d=0.45`,
    `format=yuv420p`,
  ].join(',');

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
      String(scene.durationSec),
      '-vf',
      vf,
      '-r',
      String(fps),
      '-c:v',
      'libx264',
      '-preset',
      'medium',
      '-crf',
      '22',
      '-pix_fmt',
      'yuv420p',
      '-an',
      outClipPath,
    ],
    { timeout: 120_000, maxBuffer: 8 * 1024 * 1024 }
  );
}

async function generateSoundtrackWav(outWavPath: string, totalDurationSec: number): Promise<void> {
  // Warm grounded 4-chord acoustic-style road pad (D -> Bm -> G -> A) with gentle pulse
  // Switches chord cleanly every 4 seconds across the full commercial duration.
  const chordExpr = [
    // Bass root + warm fifth + soft octave pad with gentle 2Hz rhythmic pulse
    `0.16*sin(2*PI*(if(lt(mod(t,16),4),73.42,if(lt(mod(t,16),8),61.74,if(lt(mod(t,16),12),49.00,55.00))))*t)`,
    `0.12*sin(2*PI*(if(lt(mod(t,16),4),146.83,if(lt(mod(t,16),8),123.47,if(lt(mod(t,16),12),146.83,110.00))))*t)`,
    `0.09*sin(2*PI*(if(lt(mod(t,16),4),220.00,if(lt(mod(t,16),8),185.00,if(lt(mod(t,16),12),196.00,164.81))))*t)*(0.82+0.18*sin(2*PI*0.5*t))`,
    `0.06*sin(2*PI*(if(lt(mod(t,16),4),293.66,if(lt(mod(t,16),8),293.66,if(lt(mod(t,16),12),246.94,220.00))))*t)*(0.75+0.25*sin(2*PI*1.0*t))`,
  ].join('+');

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
      `aevalsrc='${chordExpr}':s=44100:d=${totalDurationSec}`,
      '-af',
      `lowpass=f=950,afade=t=in:st=0:d=1.2,afade=t=out:st=${Math.max(1, totalDurationSec - 2.0)}:d=2.0,volume=0.85`,
      '-ac',
      '2',
      '-ar',
      '44100',
      outWavPath,
    ],
    { timeout: 60_000 }
  );
}

async function renderCommercialVariant(
  preset: CommercialScriptPreset,
  format: CommercialAspectRatio,
  outputUrlPath: string
): Promise<void> {
  const tmpDir = await fs.mkdtemp(
    path.join(os.tmpdir(), `cav-commercial-${preset.id}-${format.replace(':', 'x')}-`)
  );
  const fontBold = path.resolve(process.cwd(), 'public/fonts/Outfit-Bold.ttf');
  const fontRegular = path.resolve(process.cwd(), 'public/fonts/PlusJakartaSans-Bold.ttf');
  const outputPath = path.resolve(process.cwd(), 'public', outputUrlPath.replace(/^\/+/, ''));

  await fs.mkdir(path.dirname(outputPath), { recursive: true });

  try {
    const clipPaths: string[] = [];
    for (let i = 0; i < preset.scenes.length; i++) {
      const scene = preset.scenes[i];
      const clipPath = path.join(tmpDir, `scene-${String(i + 1).padStart(2, '0')}.mp4`);
      await renderSceneClip({
        scene,
        sceneIndex: i,
        totalScenes: preset.scenes.length,
        ctaLabel: preset.defaultCtaLabel,
        format,
        tmpDir,
        outClipPath: clipPath,
        fontBold,
        fontRegular,
      });
      clipPaths.push(clipPath);
    }

    const totalSec = preset.scenes.reduce((acc, s) => acc + s.durationSec, 0);
    const audioPath = path.join(tmpDir, 'soundtrack.wav');
    await generateSoundtrackWav(audioPath, totalSec);

    const concatListPath = path.join(tmpDir, 'concat.txt');
    const concatContent = clipPaths.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join('\n');
    await fs.writeFile(concatListPath, concatContent, 'utf8');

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
        audioPath,
        '-map',
        '0:v:0',
        '-map',
        '1:a:0',
        '-c:v',
        'libx264',
        '-preset',
        'medium',
        '-crf',
        '23',
        '-pix_fmt',
        'yuv420p',
        '-profile:v',
        'high',
        '-level',
        '4.1',
        '-r',
        '30',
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
        `title=${DEFAULT_COMMERCIAL_BRAND.brandName} — ${preset.title}`,
        '-metadata',
        `comment=${preset.heroHeadline}`,
        outputPath,
      ],
      { timeout: 120_000, maxBuffer: 8 * 1024 * 1024 }
    );

    const stat = await fs.stat(outputPath);
    console.log(
      `[CommercialVideo] Generated ${preset.id} (${format}) -> ${outputPath} (${(stat.size / 1024 / 1024).toFixed(2)} MB)`
    );
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
}

async function main() {
  const scriptArg = process.argv.find((arg) => arg.startsWith('--script='));
  const targetScriptId = scriptArg ? scriptArg.slice('--script='.length).trim() : '';

  const targets = targetScriptId
    ? COMMERCIAL_SCRIPTS.filter((item) => item.id === targetScriptId)
    : COMMERCIAL_SCRIPTS;

  if (targets.length === 0) {
    throw new Error(`Script "${targetScriptId}" not found.`);
  }

  for (const preset of targets) {
    await renderCommercialVariant(preset, '16:9', preset.officialMp4Url);
    await renderCommercialVariant(preset, '9:16', preset.officialReelsMp4Url);
  }
}

main().catch((err) => {
  console.error('[CommercialVideo] Failed to render commercial MP4:', err);
  process.exit(1);
});
