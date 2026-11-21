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
    canvasFilter: 'contrast(1.03) saturate(1.04)',
  },
  {
    id: 'showroom',
    label: 'Concessionária',
    canvasFilter: 'contrast(1.1) saturate(1.12) brightness(1.03)',
  },
  {
    id: 'golden-hour',
    label: 'Pôr do Sol',
    canvasFilter: 'contrast(1.08) saturate(1.18) sepia(0.14) brightness(1.02)',
  },
  {
    id: 'night-pro',
    label: 'Cinema Noturno',
    canvasFilter: 'contrast(1.16) saturate(1.06) brightness(0.94)',
  },
] as const;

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
    bgScale: 1.16 + 0.04 * ease,
    bgPanX: -0.35 + 0.7 * ease,
    bgPanY: -0.08 + 0.16 * ease,
    fgScale: 1.09 + 0.15 * ease,
    fgPanX: -0.78 + 1.56 * ease,
    fgPanY: 0.14 * Math.sin(p * Math.PI),
    lightPulse: 0.5 + 0.5 * Math.sin(p * Math.PI * 3),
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
