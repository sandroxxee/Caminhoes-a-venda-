export type LocalEngineId =
  | 'parallax-3d'
  | 'showroom-led'
  | 'highway-speed'
  | 'editorial-clean';

export type ColorGradeId = 'natural' | 'showroom' | 'golden-hour' | 'night-pro';

export type SoundtrackId = 'none' | 'commercial-beat' | 'cinema-epic';

export interface LocalVideoEngineSpec {
  id: LocalEngineId;
  name: string;
  tag: string;
  description: string;
}

export interface ColorGradeSpec {
  id: ColorGradeId;
  label: string;
  canvasFilter: string;
}

export interface SoundtrackSpec {
  id: SoundtrackId;
  label: string;
  desc: string;
  bpm: number;
}

export interface HighlightAnchor {
  /** Normalized X in [0, 1] */
  x: number;
  /** Normalized Y in [0, 1] */
  y: number;
  /** Relative luminance strength in [0, 1] */
  intensity: number;
}

export interface ParallaxLayerMotion {
  bgScale: number;
  bgPanX: number;
  bgPanY: number;
  fgScale: number;
  fgPanX: number;
  fgPanY: number;
  lightPulse: number;
}

export const LOCAL_VIDEO_ENGINES: readonly LocalVideoEngineSpec[] = [
  {
    id: 'parallax-3d',
    name: 'Cinema 3D Parallax',
    tag: 'Profundidade 2.5D',
    description: 'Separa plano de fundo com bokeh suave e movimento em camadas de câmera.',
  },
  {
    id: 'showroom-led',
    name: 'Showroom LED & Brilho',
    tag: 'Detecção de Faróis',
    description: 'Detecta faróis e cromados na foto para animar brilhos LED e reflexo de estúdio.',
  },
  {
    id: 'highway-speed',
    name: 'Rodovia & Velocidade',
    tag: 'Motion + Luz Solar',
    description: 'Adiciona sensação de velocidade nas bordas, feixes solares e vibração sutil.',
  },
  {
    id: 'editorial-clean',
    name: 'Editorial Clássico',
    tag: 'Fidelidade Pura',
    description: 'Movimento suave de alta precisão preservando 100% da foto original.',
  },
] as const;

export const COLOR_GRADE_PRESETS: readonly ColorGradeSpec[] = [
  {
    id: 'natural',
    label: 'Original Nítido',
    canvasFilter: 'contrast(1.06) saturate(1.06) brightness(1.01)',
  },
  {
    id: 'showroom',
    label: 'Concessionária',
    canvasFilter: 'contrast(1.13) saturate(1.15) brightness(1.04)',
  },
  {
    id: 'golden-hour',
    label: 'Pôr do Sol',
    canvasFilter: 'contrast(1.1) saturate(1.2) sepia(0.14) brightness(1.03)',
  },
  {
    id: 'night-pro',
    label: 'Cinema Noturno',
    canvasFilter: 'contrast(1.18) saturate(1.08) brightness(0.95)',
  },
] as const;

export type StudioQuickStyleId =
  | 'reels-viral-3d'
  | 'showroom-led-pro'
  | 'estrada-dourada'
  | 'editorial-limpo';

export interface StudioQuickStyleSpec {
  id: StudioQuickStyleId;
  name: string;
  tagline: string;
  engineId: LocalEngineId;
  colorGrade: ColorGradeId;
  motionPresetId: string;
  soundtrack: SoundtrackId;
  overlayStyle: 'cinema' | 'strip' | 'minimal';
}

export const STUDIO_QUICK_STYLES: readonly StudioQuickStyleSpec[] = [
  {
    id: 'reels-viral-3d',
    name: 'Reels Viral 3D',
    tagline: 'Profundidade 2.5D · Cor vívida · Batida',
    engineId: 'parallax-3d',
    colorGrade: 'showroom',
    motionPresetId: 'reels-dynamic',
    soundtrack: 'commercial-beat',
    overlayStyle: 'cinema',
  },
  {
    id: 'showroom-led-pro',
    name: 'Showroom LED',
    tagline: 'Brilho nos faróis · Órbita cinema',
    engineId: 'showroom-led',
    colorGrade: 'showroom',
    motionPresetId: 'orbit-showcase',
    soundtrack: 'cinema-epic',
    overlayStyle: 'cinema',
  },
  {
    id: 'estrada-dourada',
    name: 'Estrada Dourada',
    tagline: 'Luz pôr do sol · Movimento rodovia',
    engineId: 'highway-speed',
    colorGrade: 'golden-hour',
    motionPresetId: 'highway-motion',
    soundtrack: 'commercial-beat',
    overlayStyle: 'strip',
  },
  {
    id: 'editorial-limpo',
    name: 'Editorial Limpo',
    tagline: 'Fidelidade pura · Zoom suave · Sem áudio',
    engineId: 'editorial-clean',
    colorGrade: 'natural',
    motionPresetId: 'detail-push',
    soundtrack: 'none',
    overlayStyle: 'minimal',
  },
] as const;

export function findMatchingQuickStyleId(config: {
  engineId: LocalEngineId;
  colorGrade: ColorGradeId;
  motionPresetId: string;
  soundtrack: SoundtrackId;
  overlayStyle: 'cinema' | 'strip' | 'minimal';
}): StudioQuickStyleId | null {
  const match = STUDIO_QUICK_STYLES.find(
    (style) =>
      style.engineId === config.engineId &&
      style.colorGrade === config.colorGrade &&
      style.motionPresetId === config.motionPresetId &&
      style.soundtrack === config.soundtrack &&
      style.overlayStyle === config.overlayStyle
  );
  return match ? match.id : null;
}

/**
 * Computes a crisp, commercial-grade micro zoom-settle boost at the start of a slide
 * so multi-photo Reels cuts feel energetic and intentional without ever shrinking scale < 1.08.
 */
export function computeSlideTransitionPunch(
  slideProgress: number,
  isMultiSlide: boolean
): number {
  if (!isMultiSlide) return 0;
  const p = Math.max(0, Math.min(1, slideProgress));
  if (p < 0.16) {
    const t = 1 - p / 0.16;
    // Cubic ease-out landing settle: +0.055 -> 0
    return Number((0.055 * t * t * t).toFixed(4));
  }
  if (p > 0.84) {
    const t = (p - 0.84) / 0.16;
    // Subtle push right into the crossfade: 0 -> +0.032
    return Number((0.032 * t * t).toFixed(4));
  }
  return 0;
}

export const SOUNDTRACK_PRESETS: readonly SoundtrackSpec[] = [
  {
    id: 'none',
    label: 'Sem Áudio',
    desc: 'Vídeo silencioso',
    bpm: 0,
  },
  {
    id: 'commercial-beat',
    label: 'Batida Comercial',
    desc: 'Grave moderno + ritmo limpo',
    bpm: 112,
  },
  {
    id: 'cinema-epic',
    label: 'Cinema Automotivo',
    desc: 'Acorde grave + impacto suave',
    bpm: 84,
  },
] as const;

export function getColorGradeFilter(gradeId: ColorGradeId): string {
  return (
    COLOR_GRADE_PRESETS.find((g) => g.id === gradeId)?.canvasFilter ||
    COLOR_GRADE_PRESETS[0].canvasFilter
  );
}

/**
 * Pure local computer-vision bright-spot detector.
 * Scans an RGBA downsampled buffer inside the vehicle zone (y: 35%..82%) to locate
 * prominent bright areas (headlights, DRL strips, chrome grille reflections) so the
 * Showroom LED engine can pulse realistic light flares without any external API.
 */
export function detectHighlightAnchors(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  maxAnchors: number = 3
): HighlightAnchor[] {
  if (!rgba || width <= 0 || height <= 0 || rgba.length < width * height * 4) {
    return [];
  }

  const yStart = Math.floor(height * 0.36);
  const yEnd = Math.floor(height * 0.82);
  const xStart = Math.floor(width * 0.1);
  const xEnd = Math.floor(width * 0.9);

  const candidates: Array<{ x: number; y: number; lum: number }> = [];
  const step = Math.max(1, Math.floor(Math.min(width, height) / 48));

  for (let y = yStart; y < yEnd; y += step) {
    for (let x = xStart; x < xEnd; x += step) {
      const idx = (y * width + x) * 4;
      const r = rgba[idx];
      const g = rgba[idx + 1];
      const b = rgba[idx + 2];
      // Perceptual luminance
      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      // Favor crisp white/warm/cool specular highlights
      if (lum >= 0.84) {
        candidates.push({ x: x / width, y: y / height, lum });
      }
    }
  }

  if (candidates.length === 0) {
    // Graceful vehicle-front fallback coordinates
    return [
      { x: 0.36, y: 0.62, intensity: 0.55 },
      { x: 0.64, y: 0.62, intensity: 0.55 },
    ].slice(0, maxAnchors);
  }

  // Sort brightest first and enforce spatial separation so anchors don't stack on one pixel
  candidates.sort((a, b) => b.lum - a.lum);
  const picked: HighlightAnchor[] = [];
  const minDistSq = 0.14 * 0.14;

  for (const c of candidates) {
    const tooClose = picked.some((p) => {
      const dx = p.x - c.x;
      const dy = p.y - c.y;
      return dx * dx + dy * dy < minDistSq;
    });
    if (!tooClose) {
      picked.push({
        x: Number(c.x.toFixed(3)),
        y: Number(c.y.toFixed(3)),
        intensity: Number(Math.min(1, (c.lum - 0.7) / 0.3).toFixed(3)),
      });
      if (picked.length >= maxAnchors) break;
    }
  }

  return picked;
}

/**
 * Computes two-layer 2.5D parallax camera motion.
 * Background moves slower & stays slightly wider to create genuine optical depth.
 */
export function computeParallaxLayers(rawProgress: number): ParallaxLayerMotion {
  const p = Math.max(0, Math.min(1, rawProgress));
  const ease = -(Math.cos(Math.PI * p) - 1) / 2;

  return {
    bgScale: 1.18 + 0.05 * ease,
    bgPanX: -0.32 + 0.64 * ease,
    bgPanY: -0.07 + 0.14 * ease,
    fgScale: 1.1 + 0.16 * ease,
    fgPanX: -0.82 + 1.64 * ease,
    fgPanY: 0.14 * Math.sin(p * Math.PI),
    lightPulse: 0.5 + 0.5 * Math.sin(p * Math.PI * 3),
  };
}

export interface DualLayerCameraRig {
  /** Subtle cinematic camera Steadicam roll in radians (safe within over-scaled cover margin) */
  cameraRollRad: number;
  /** Independent foreground vehicle micro-drift X (pixels ratio) */
  subjectDriftX: number;
  /** Independent foreground vehicle suspension/breathing Y (pixels ratio) */
  subjectBreathY: number;
  /** Specular paint/glass reflection sweep normalized position [-0.25, 1.25] */
  reflectionSweepX: number;
  /** Specular paint/glass reflection opacity [0, 0.35] */
  reflectionAlpha: number;
  /** Subtle showroom/asphalt floor reflection intensity [0, 0.28] */
  floorReflectionAlpha: number;
}

/**
 * Coordinates simultaneous movement of BOTH the camera rig (roll + zoom/pan)
 * AND the vehicle/environment image plane (counter-drift, suspension breathing,
 * and dynamic paint/glass specular reflection sweeps).
 */
export function computeDualLayerCameraRig(
  slideProgress: number,
  globalProgress: number,
  engineId: LocalEngineId
): DualLayerCameraRig {
  const sp = Math.max(0, Math.min(1, slideProgress));
  const gp = Math.max(0, Math.min(1, globalProgress));
  const ease = -(Math.cos(Math.PI * sp) - 1) / 2;

  // Gentle Steadicam roll capped to +-0.008 rad (~0.45 deg) so over-scaled cover-fit never exposes corners
  const rollAmplitude =
    engineId === 'highway-speed'
      ? 0.0075
      : engineId === 'parallax-3d'
        ? 0.0065
        : engineId === 'showroom-led'
          ? 0.005
          : 0.003;
  const cameraRollRad = Number((Math.sin(sp * Math.PI * 2) * rollAmplitude).toFixed(5));

  // Subject/image independent micro-motion (counter-drift + subtle suspension/chassis breathing)
  const subjectDriftX = Number(((ease - 0.5) * (engineId === 'editorial-clean' ? 0.012 : 0.024)).toFixed(4));
  const subjectBreathY = Number(
    (
      Math.sin(gp * Math.PI * (engineId === 'highway-speed' ? 14 : 4)) *
      (engineId === 'highway-speed' ? 0.007 : 0.0035)
    ).toFixed(5)
  );

  // Diagonal sky/studio reflection gliding dynamically across metallic bodywork & windshield
  const reflectionSweepX = Number((-0.25 + sp * 1.5).toFixed(4));
  const reflectionAlpha =
    engineId === 'showroom-led'
      ? 0.24
      : engineId === 'parallax-3d'
        ? 0.19
        : engineId === 'highway-speed'
          ? 0.21
          : 0.11;

  // Glossy showroom floor / wet asphalt mirror shimmer
  const floorReflectionAlpha =
    engineId === 'showroom-led'
      ? 0.24
      : engineId === 'parallax-3d'
        ? 0.16
        : engineId === 'highway-speed'
          ? 0.12
          : 0;

  return {
    cameraRollRad,
    subjectDriftX,
    subjectBreathY,
    reflectionSweepX,
    reflectionAlpha,
    floorReflectionAlpha,
  };
}

export interface SynthNoteEvent {
  timeSec: number;
  freqHz: number;
  durationSec: number;
  type: 'bass' | 'pad' | 'kick' | 'hat';
  gain: number;
}

/**
 * Generates deterministic, royalty-free procedural soundtrack events for Web Audio API.
 */
export function buildSoundtrackSchedule(
  soundtrackId: SoundtrackId,
  durationSeconds: number
): SynthNoteEvent[] {
  if (soundtrackId === 'none' || durationSeconds <= 0) return [];

  const events: SynthNoteEvent[] = [];

  if (soundtrackId === 'commercial-beat') {
    const beatSec = 60 / 112;
    const bassNotes = [65.41, 65.41, 73.42, 82.41]; // C2, C2, D2, E2
    const totalBeats = Math.ceil(durationSeconds / beatSec);

    for (let i = 0; i < totalBeats; i++) {
      const t = i * beatSec;
      if (t >= durationSeconds) break;
      events.push({
        timeSec: t,
        freqHz: 58,
        durationSec: 0.14,
        type: 'kick',
        gain: 0.24,
      });
      if (i % 2 === 0) {
        events.push({
          timeSec: t,
          freqHz: bassNotes[(i / 2) % bassNotes.length],
          durationSec: beatSec * 1.6,
          type: 'bass',
          gain: 0.15,
        });
      }
      const hatTime = t + beatSec * 0.5;
      if (hatTime < durationSeconds) {
        events.push({
          timeSec: hatTime,
          freqHz: 6500,
          durationSec: 0.04,
          type: 'hat',
          gain: 0.05,
        });
      }
    }
    return events;
  }

  // 'cinema-epic': warm deep cinematic chord swells + gentle pulse
  const chordFreqs = [130.81, 196.0, 246.94]; // C3, G3, B3
  for (const freq of chordFreqs) {
    events.push({
      timeSec: 0,
      freqHz: freq,
      durationSec: durationSeconds,
      type: 'pad',
      gain: 0.06,
    });
  }
  const pulseStep = 60 / 84;
  const pulses = Math.ceil(durationSeconds / (pulseStep * 2));
  for (let i = 0; i < pulses; i++) {
    const t = i * pulseStep * 2;
    if (t >= durationSeconds) break;
    events.push({
      timeSec: t,
      freqHz: 52,
      durationSec: 0.28,
      type: 'kick',
      gain: 0.2,
    });
  }
  return events;
}
