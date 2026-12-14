import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  Download,
  Volume2,
  VolumeX,
  Film,
  SlidersHorizontal,
  Mic,
  Copy,
  Check,
  ArrowUpRight,
  Loader2,
  Square,
  Subtitles,
  AlertCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  applyBrandPlaceholders,
  buildCommercialTimeline,
  buildFullCommercialVoiceoverScript,
  COMMERCIAL_FORMATS,
  COMMERCIAL_SCRIPTS,
  DEFAULT_COMMERCIAL_BRAND,
  formatTimecodeMmSs,
  getCommercialFormatSpec,
  getCommercialScriptPreset,
  getCommercialTotalDurationSec,
  isValidCommercialScriptId,
  renderCommercialFrame,
  resolveCommercialSceneAtTime,
  scheduleCommercialSoundtrack,
  type CommercialAspectRatio,
  type CommercialBrandConfig,
  type CommercialSceneSpec,
  type CommercialScriptId,
} from '../utils/commercialVideoEngine';
import { GoogleFlowProductionPanel } from '../components/GoogleFlowProductionPanel';

type PlayerMode = 'official-mp4' | 'google-flow' | 'interactive-studio';
type VoiceOption = 'Charon' | 'Fenrir' | 'Kore';
type DistributionChannelTab = 'whatsapp' | 'reels' | 'meta' | 'youtube' | 'stories';

const VOICE_OPTIONS: ReadonlyArray<{ id: VoiceOption; label: string }> = [
  { id: 'Charon', label: 'Voz Grave · Estrada & Confiança' },
  { id: 'Fenrir', label: 'Voz Firme · Comercial Direto' },
  { id: 'Kore', label: 'Voz Clara · Institucional' },
];

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function base64ToBlob(base64: string, mimeType: string): Blob {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

export const CommercialVideoPage: React.FC = () => {
  const { navigate, prefetch, siteSettings, permissions, showToast } = useApp();

  const [activeScriptId, setActiveScriptId] = useState<CommercialScriptId>(() => {
    if (typeof window !== 'undefined') {
      const param = new URLSearchParams(window.location.search).get('roteiro');
      if (isValidCommercialScriptId(param)) {
        return param;
      }
    }
    return 'revendas-estoque-gira';
  });

  const activePreset = useMemo(
    () => getCommercialScriptPreset(activeScriptId),
    [activeScriptId]
  );

  const [playerMode, setPlayerMode] = useState<PlayerMode>('official-mp4');
  const [officialFormat, setOfficialFormat] = useState<'16:9' | '9:16'>('16:9');
  const [studioFormat, setStudioFormat] = useState<CommercialAspectRatio>('16:9');
  const [showCaptions, setShowCaptions] = useState(true);
  const [muted, setMuted] = useState(false);
  const [activeKitTab, setActiveKitTab] = useState<DistributionChannelTab>('whatsapp');
  const [copiedKitKey, setCopiedKitKey] = useState<string | null>(null);

  const [brand, setBrand] = useState<CommercialBrandConfig>(() => ({
    ...DEFAULT_COMMERCIAL_BRAND,
    ctaLabel: getCommercialScriptPreset('revendas-estoque-gira').defaultCtaLabel,
    whatsappDisplay: siteSettings.phone?.trim() || DEFAULT_COMMERCIAL_BRAND.whatsappDisplay,
  }));

  const [sceneEdits, setSceneEdits] = useState<
    Record<string, Partial<Pick<CommercialSceneSpec, 'headline' | 'subheadline' | 'narration'>>>
  >({});
  const [editingSceneId, setEditingSceneId] = useState<string>(
    () => getCommercialScriptPreset('revendas-estoque-gira').scenes[0].id
  );

  const scenes = useMemo(() => {
    const overrides = Object.entries(sceneEdits).map(([id, patch]) => ({
      id,
      ...patch,
    }));
    return buildCommercialTimeline(overrides, activeScriptId);
  }, [sceneEdits, activeScriptId]);

  const totalDurationSec = useMemo(() => getCommercialTotalDurationSec(scenes), [scenes]);
  const formatSpec = useMemo(() => getCommercialFormatSpec(studioFormat), [studioFormat]);

  // Interactive playback state
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTimeSec, setCurrentTimeSec] = useState(0);
  const [imagesReadyCount, setImagesReadyCount] = useState(0);
  const [copiedScript, setCopiedScript] = useState(false);

  // Voiceover (Gemini TTS) state
  const [selectedVoice, setSelectedVoice] = useState<VoiceOption>('Charon');
  const [isGeneratingVoice, setIsGeneratingVoice] = useState(false);
  const [voiceAudioUrl, setVoiceAudioUrl] = useState<string | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  // Recording / MP4 export state
  const [isRecording, setIsRecording] = useState(false);
  const [recordProgressPct, setRecordProgressPct] = useState(0);
  const [recordStageLabel, setRecordStageLabel] = useState('');
  const [exportError, setExportError] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const officialVideoRef = useRef<HTMLVideoElement | null>(null);
  const imagesMapRef = useRef<Map<string, HTMLImageElement | null>>(new Map());
  const rafRef = useRef<number | null>(null);
  const lastFrameMsRef = useRef<number>(0);
  const currentTimeRef = useRef<number>(0);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const soundtrackRef = useRef<{ stop: () => void } | null>(null);
  const voiceAudioElRef = useRef<HTMLAudioElement | null>(null);
  const recordingAbortRef = useRef<boolean>(false);

  // Preload all 6 chapter images whenever the active script changes for crisp 60fps canvas rendering
  useEffect(() => {
    let cancelled = false;
    void Promise.all(
      activePreset.scenes.map(async (scene) => {
        if (imagesMapRef.current.has(scene.id) && imagesMapRef.current.get(scene.id)) {
          return;
        }
        const loaded = await loadImage(scene.imageUrl);
        if (!cancelled) {
          imagesMapRef.current.set(scene.id, loaded);
        }
      })
    ).then(() => {
      if (!cancelled) {
        setImagesReadyCount((c) => c + 1);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [activePreset]);

  // Revoke generated voice blob URL on cleanup
  useEffect(() => {
    return () => {
      if (voiceAudioUrl) {
        URL.revokeObjectURL(voiceAudioUrl);
      }
    };
  }, [voiceAudioUrl]);

  const stopPreviewAudio = useCallback(() => {
    if (soundtrackRef.current) {
      soundtrackRef.current.stop();
      soundtrackRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (voiceAudioElRef.current) {
      voiceAudioElRef.current.pause();
    }
  }, []);

  // Draw current frame whenever time, format, brand, edits, or images change
  const drawFrameAt = useCallback(
    (timeSec: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      if (canvas.width !== formatSpec.width || canvas.height !== formatSpec.height) {
        canvas.width = formatSpec.width;
        canvas.height = formatSpec.height;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      renderCommercialFrame({
        ctx,
        width: formatSpec.width,
        height: formatSpec.height,
        currentTimeSec: timeSec,
        scenes,
        brand,
        imagesBySceneId: imagesMapRef.current,
        showCaptions,
      });
    },
    [brand, formatSpec.height, formatSpec.width, scenes, showCaptions]
  );

  useEffect(() => {
    currentTimeRef.current = currentTimeSec;
    if (playerMode === 'interactive-studio') {
      drawFrameAt(currentTimeSec);
    }
  }, [currentTimeSec, drawFrameAt, imagesReadyCount, playerMode]);

  // Animation loop during interactive studio playback
  useEffect(() => {
    if (!isPlaying || playerMode !== 'interactive-studio' || isRecording) {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      return;
    }

    lastFrameMsRef.current = performance.now();

    if (!muted) {
      try {
        const AudioCtor =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioCtor) {
          const ctx = new AudioCtor();
          audioCtxRef.current = ctx;
          soundtrackRef.current = scheduleCommercialSoundtrack(ctx, ctx.destination, totalDurationSec, {
            volume: voiceAudioUrl ? 0.08 : 0.16,
            startOffsetSec: currentTimeRef.current,
          });
        }
      } catch {
        // Ignore audio context autoplay restrictions
      }
      if (voiceAudioUrl && voiceAudioElRef.current) {
        voiceAudioElRef.current.currentTime = Math.min(
          currentTimeRef.current,
          Math.max(0, (voiceAudioElRef.current.duration || totalDurationSec) - 0.1)
        );
        void voiceAudioElRef.current.play().catch(() => {});
      }
    }

    const tick = (nowMs: number) => {
      const dt = Math.min(0.1, Math.max(0, (nowMs - lastFrameMsRef.current) / 1000));
      lastFrameMsRef.current = nowMs;
      const nextTime = currentTimeRef.current + dt;

      if (nextTime >= totalDurationSec) {
        currentTimeRef.current = totalDurationSec;
        setCurrentTimeSec(totalDurationSec);
        drawFrameAt(totalDurationSec - 0.01);
        setIsPlaying(false);
        stopPreviewAudio();
        return;
      }

      currentTimeRef.current = nextTime;
      setCurrentTimeSec(nextTime);
      drawFrameAt(nextTime);
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);

    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      stopPreviewAudio();
    };
  }, [drawFrameAt, isPlaying, isRecording, muted, playerMode, stopPreviewAudio, totalDurationSec, voiceAudioUrl]);

  const handleTogglePlay = () => {
    if (isRecording) return;
    if (isPlaying) {
      setIsPlaying(false);
      stopPreviewAudio();
      return;
    }
    if (currentTimeSec >= totalDurationSec - 0.1) {
      setCurrentTimeSec(0);
      currentTimeRef.current = 0;
    }
    setIsPlaying(true);
  };

  const handleRestart = () => {
    if (isRecording) return;
    stopPreviewAudio();
    setCurrentTimeSec(0);
    currentTimeRef.current = 0;
    drawFrameAt(0);
    setIsPlaying(true);
  };

  const handleJumpToScene = (scene: CommercialSceneSpec) => {
    setEditingSceneId(scene.id);
    if (playerMode === 'official-mp4' || playerMode === 'google-flow') {
      if (playerMode !== 'official-mp4') {
        setPlayerMode('official-mp4');
      }
      window.setTimeout(() => {
        const video = officialVideoRef.current;
        if (video) {
          video.currentTime = scene.startSec;
          void video.play().catch(() => {});
        }
      }, 60);
      return;
    }
    stopPreviewAudio();
    setCurrentTimeSec(scene.startSec);
    currentTimeRef.current = scene.startSec;
    drawFrameAt(scene.startSec);
    setIsPlaying(true);
  };

  const handleSelectScript = (nextScriptId: CommercialScriptId) => {
    if (nextScriptId === activeScriptId || isRecording) return;
    const nextPreset = getCommercialScriptPreset(nextScriptId);
    setIsPlaying(false);
    stopPreviewAudio();
    setActiveScriptId(nextScriptId);
    setSceneEdits({});
    setEditingSceneId(nextPreset.scenes[0].id);
    setCurrentTimeSec(0);
    currentTimeRef.current = 0;
    setVoiceError(null);
    setExportError(null);
    setBrand((prev) => {
      const isDefaultCta = COMMERCIAL_SCRIPTS.some((s) => s.defaultCtaLabel === prev.ctaLabel);
      return {
        ...prev,
        ctaLabel: isDefaultCta ? nextPreset.defaultCtaLabel : prev.ctaLabel,
      };
    });
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('roteiro', nextScriptId);
      window.history.replaceState({}, '', url.toString());
    }
  };

  const handleCopyFullScript = async () => {
    const script = buildFullCommercialVoiceoverScript(scenes, brand);
    try {
      await navigator.clipboard.writeText(script);
      setCopiedScript(true);
      showToast(`Roteiro completo (${activePreset.shortTitle}) copiado.`, 'success');
      window.setTimeout(() => setCopiedScript(false), 2400);
    } catch {
      showToast('Não foi possível copiar automaticamente.', 'warning');
    }
  };

  const handleCopyKitText = async (key: string, text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKitKey(key);
      showToast(`${label} copiado para a área de transferência.`, 'success');
      window.setTimeout(() => setCopiedKitKey((curr) => (curr === key ? null : curr)), 2200);
    } catch {
      showToast('Não foi possível copiar automaticamente.', 'warning');
    }
  };

  const handleGenerateVoiceover = async () => {
    setVoiceError(null);
    if (!permissions.isAuthenticated) {
      setVoiceError('Entre na sua conta para gerar a locução de estúdio com Gemini TTS.');
      return;
    }

    setIsGeneratingVoice(true);
    try {
      const script = buildFullCommercialVoiceoverScript(scenes, brand);
      const response = await fetch('/api/gemini/commercial-voiceover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          script,
          voiceName: selectedVoice,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.audioBase64) {
        throw new Error(data?.error || 'Não foi possível gerar a locução comercial.');
      }

      const wavBlob = base64ToBlob(data.audioBase64, data.mimeType || 'audio/wav');
      const nextUrl = URL.createObjectURL(wavBlob);
      setVoiceAudioUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return nextUrl;
      });
      showToast('Locução comercial gerada! Aperte Play para ouvir junto com o vídeo.', 'success');
    } catch (err: any) {
      setVoiceError(err?.message || 'Erro ao gerar a locução comercial.');
    } finally {
      setIsGeneratingVoice(false);
    }
  };

  const handleRecordAndDownloadCustomVideo = async () => {
    if (isRecording) {
      recordingAbortRef.current = true;
      return;
    }

    setExportError(null);
    if (playerMode !== 'interactive-studio') {
      setPlayerMode('interactive-studio');
    }

    const canvas = canvasRef.current;
    if (!canvas || typeof MediaRecorder === 'undefined') {
      setExportError('Seu navegador não suporta gravação de vídeo via Canvas. Use o MP4 oficial pronto.');
      return;
    }

    setIsPlaying(false);
    stopPreviewAudio();
    recordingAbortRef.current = false;
    setIsRecording(true);
    setRecordProgressPct(0);
    setRecordStageLabel('Gravando cenas em alta definição...');

    let recordAudioCtx: AudioContext | null = null;
    let recordSoundtrack: { stop: () => void } | null = null;
    let voiceSourceNode: AudioBufferSourceNode | null = null;

    try {
      const videoStream = canvas.captureStream(30);
      const combinedTracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()];

      const AudioCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;

      if (AudioCtor) {
        recordAudioCtx = new AudioCtor();
        const dest = recordAudioCtx.createMediaStreamDestination();
        recordSoundtrack = scheduleCommercialSoundtrack(recordAudioCtx, dest, totalDurationSec, {
          volume: voiceAudioUrl ? 0.09 : 0.2,
          startOffsetSec: 0,
        });

        if (voiceAudioUrl) {
          try {
            const resp = await fetch(voiceAudioUrl);
            const arrBuf = await resp.arrayBuffer();
            const decoded = await recordAudioCtx.decodeAudioData(arrBuf);
            voiceSourceNode = recordAudioCtx.createBufferSource();
            voiceSourceNode.buffer = decoded;
            const voiceGain = recordAudioCtx.createGain();
            voiceGain.gain.value = 0.95;
            voiceSourceNode.connect(voiceGain);
            voiceGain.connect(dest);
            voiceSourceNode.start(recordAudioCtx.currentTime + 0.05);
          } catch {
            // Continue with soundtrack only if voiceover decode fails
          }
        }

        dest.stream.getAudioTracks().forEach((track) => combinedTracks.push(track));
      }

      const combinedStream = new MediaStream(combinedTracks);
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
        ? 'video/webm;codecs=vp9,opus'
        : MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
          ? 'video/webm;codecs=vp8,opus'
          : 'video/webm';

      const recorder = new MediaRecorder(combinedStream, {
        mimeType,
        videoBitsPerSecond: 4_500_000,
      });

      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };

      const recordingFinished = new Promise<Blob>((resolve, reject) => {
        recorder.onerror = () => reject(new Error('Falha durante a gravação do vídeo comercial.'));
        recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
      });

      recorder.start(250);
      const startPerf = performance.now();

      await new Promise<void>((resolve) => {
        const renderStep = () => {
          if (recordingAbortRef.current) {
            resolve();
            return;
          }
          const elapsedSec = (performance.now() - startPerf) / 1000;
          const clampedSec = Math.min(totalDurationSec, elapsedSec);
          drawFrameAt(clampedSec);
          setCurrentTimeSec(clampedSec);
          setRecordProgressPct(Math.min(99, Math.round((clampedSec / totalDurationSec) * 100)));

          if (elapsedSec >= totalDurationSec) {
            resolve();
            return;
          }
          requestAnimationFrame(renderStep);
        };
        requestAnimationFrame(renderStep);
      });

      if (recorder.state !== 'inactive') {
        recorder.stop();
      }
      recordSoundtrack?.stop();
      try {
        voiceSourceNode?.stop();
      } catch {
        // already stopped
      }

      const webmBlob = await recordingFinished;
      if (recordingAbortRef.current) {
        setRecordStageLabel('');
        setIsRecording(false);
        return;
      }

      let finalBlob = webmBlob;
      let extension = 'webm';

      if (permissions.isAuthenticated) {
        setRecordStageLabel('Convertendo para MP4 universal (H.264 + AAC)...');
        try {
          const finalizeRes = await fetch(
            `/api/video/finalize-mp4?duration=${encodeURIComponent(String(totalDurationSec))}`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'video/webm' },
              body: webmBlob,
            }
          );
          if (finalizeRes.ok) {
            finalBlob = await finalizeRes.blob();
            extension = 'mp4';
          }
        } catch {
          // Graceful fallback to direct WebM download
        }
      }

      const url = URL.createObjectURL(finalBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${activePreset.downloadSlug}-${studioFormat.replace(':', 'x')}.${extension}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 5000);

      setRecordProgressPct(100);
      showToast(
        extension === 'mp4'
          ? 'Vídeo comercial MP4 personalizado baixado com sucesso!'
          : 'Vídeo comercial WebM baixado! Entre na conta para converter automaticamente em MP4.',
        'success'
      );
    } catch (err: any) {
      setExportError(err?.message || 'Não foi possível concluir a gravação do vídeo comercial.');
    } finally {
      recordSoundtrack?.stop();
      if (recordAudioCtx) {
        void recordAudioCtx.close().catch(() => {});
      }
      setIsRecording(false);
      setRecordStageLabel('');
    }
  };

  const activePlaybackScene = useMemo(
    () => resolveCommercialSceneAtTime(scenes, currentTimeSec).scene,
    [scenes, currentTimeSec]
  );

  const selectedEditScene = useMemo(
    () => scenes.find((s) => s.id === editingSceneId) || scenes[0],
    [scenes, editingSceneId]
  );

  const activeOfficialVideoUrl =
    officialFormat === '9:16' ? activePreset.officialReelsMp4Url : activePreset.officialMp4Url;

  const renderedKit = useMemo(() => {
    const kit = activePreset.distributionKit;
    return {
      whatsappBroadcast: applyBrandPlaceholders(kit.whatsappBroadcast, brand),
      reelsTiktokFull: `${applyBrandPlaceholders(kit.reelsTiktokCaption, brand)}\n\n${kit.reelsHashtags.join(' ')}`,
      metaAdsPrimaryText: applyBrandPlaceholders(kit.metaAdsPrimaryText, brand),
      metaAdsHeadline: applyBrandPlaceholders(kit.metaAdsHeadline, brand),
      youtubeTitle: applyBrandPlaceholders(kit.youtubeTitle, brand),
      youtubeDescription: applyBrandPlaceholders(kit.youtubeDescription, brand),
      storiesFrames: kit.storiesFrames.map((frame) => ({
        ...frame,
        onScreenText: applyBrandPlaceholders(frame.onScreenText, brand),
      })),
    };
  }, [activePreset, brand]);

  return (
    <div className="bg-white text-slate-900 dark:bg-[#040a18] dark:text-white min-h-screen pb-16 transition-colors duration-150">
      {voiceAudioUrl && (
        <audio ref={voiceAudioElRef} src={voiceAudioUrl} preload="auto" className="hidden" />
      )}

      {/* Editorial Header Strip */}
      <section className="border-b border-slate-200 dark:border-slate-800/80 bg-slate-50/70 dark:bg-[#060f23]">
        <div className="site-container py-8 sm:py-10 space-y-6">
          {/* Script Switcher Bar */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-5 border-b border-slate-200 dark:border-slate-800/80">
            <div className="space-y-0.5">
              <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
                Escolha o roteiro de divulgação ({COMMERCIAL_SCRIPTS.length} campanhas prontas com imagens e MP4)
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Público: <strong className="text-slate-900 dark:text-white">{activePreset.audience}</strong>
              </p>
            </div>

            <div
              role="tablist"
              aria-label="Selecionar roteiro comercial"
              className="inline-flex flex-wrap items-center p-1 rounded-xl bg-slate-200/80 dark:bg-slate-900 border border-slate-300/70 dark:border-slate-700/80 self-start md:self-auto gap-1"
            >
              {COMMERCIAL_SCRIPTS.map((script) => {
                const selected = script.id === activeScriptId;
                return (
                  <button
                    key={script.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    disabled={isRecording}
                    onClick={() => handleSelectScript(script.id)}
                    className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      selected
                        ? 'bg-white dark:bg-[#1877f2] text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {script.shortTitle}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="space-y-2.5 max-w-3xl">
              <p className="text-xs font-semibold text-[#1d4ed8] dark:text-[#38bdf8]">
                {activePreset.kickerLabel}
              </p>
              <h1
                className="font-display text-3xl sm:text-4xl lg:text-[42px] font-black tracking-tight text-slate-900 dark:text-white leading-[1.08]"
                style={{ textWrap: 'balance' }}
              >
                {activePreset.heroHeadline}
              </h1>
              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">
                {activePreset.heroDescription}
              </p>
            </div>

            {/* Clean Segmented Mode Switcher */}
            <div
              role="tablist"
              aria-label="Modo de visualização do vídeo comercial"
              className="inline-flex flex-wrap items-center p-1 rounded-xl bg-slate-200/80 dark:bg-slate-900 border border-slate-300/70 dark:border-slate-700/80 self-start lg:self-end shrink-0 gap-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={playerMode === 'official-mp4'}
                onClick={() => {
                  setIsPlaying(false);
                  stopPreviewAudio();
                  setPlayerMode('official-mp4');
                }}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5 ${
                  playerMode === 'official-mp4'
                    ? 'bg-white dark:bg-[#1877f2] text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Film className="w-3.5 h-3.5" />
                <span>MP4 Oficial Pronto</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={playerMode === 'google-flow'}
                onClick={() => {
                  setIsPlaying(false);
                  stopPreviewAudio();
                  setPlayerMode('google-flow');
                }}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5 ${
                  playerMode === 'google-flow'
                    ? 'bg-white dark:bg-[#1877f2] text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Film className="w-3.5 h-3.5" />
                <span>Produção Google Flow</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={playerMode === 'interactive-studio'}
                onClick={() => setPlayerMode('interactive-studio')}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5 ${
                  playerMode === 'interactive-studio'
                    ? 'bg-white dark:bg-[#1877f2] text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Personalizar &amp; Gravar</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Primary Cinema Viewport + Controls */}
      <section className="site-container pt-8 space-y-8">
        {playerMode === 'google-flow' ? (
          <GoogleFlowProductionPanel
            scriptId={activeScriptId}
            scriptTitle={`${activePreset.shortTitle} · ${activePreset.title}`}
            downloadSlug={activePreset.downloadSlug}
            scenes={scenes}
            brand={brand}
            onBrandChange={setBrand}
            isAuthenticated={permissions.isAuthenticated}
            onRequireLogin={() => navigate('/login')}
            showToast={showToast}
          />
        ) : playerMode === 'official-mp4' ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Dominant Cinema Stage */}
            <div className="lg:col-span-8 space-y-4">
              <div className="bg-[#040a18] rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 shadow-lg flex items-center justify-center">
                <video
                  key={activeOfficialVideoUrl}
                  ref={officialVideoRef}
                  src={activeOfficialVideoUrl}
                  poster={activePreset.posterImageUrl}
                  controls
                  playsInline
                  preload="metadata"
                  className={
                    officialFormat === '9:16'
                      ? 'w-full max-w-[380px] aspect-[9/16] bg-black'
                      : 'w-full aspect-video bg-black'
                  }
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setOfficialFormat('16:9')}
                    className={`px-3 py-1.5 rounded-md text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                      officialFormat === '16:9'
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Widescreen 16:9 (1280×720)
                  </button>
                  <button
                    type="button"
                    onClick={() => setOfficialFormat('9:16')}
                    className={`px-3 py-1.5 rounded-md text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                      officialFormat === '9:16'
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Reels / Status 9:16 (720×1280)
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <a
                    href={activeOfficialVideoUrl}
                    download={
                      officialFormat === '9:16'
                        ? `${activePreset.downloadSlug}-reels-9x16.mp4`
                        : `${activePreset.downloadSlug}-hd-16x9.mp4`
                    }
                    className="btn-ui btn-ui-primary whitespace-nowrap shrink-0"
                  >
                    <Download className="w-4 h-4" />
                    <span>Baixar MP4 ({officialFormat})</span>
                  </a>
                  <button
                    type="button"
                    onClick={handleCopyFullScript}
                    className="btn-ui btn-ui-secondary whitespace-nowrap shrink-0"
                  >
                    {copiedScript ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                    <span>{copiedScript ? 'Roteiro Copiado' : 'Copiar Roteiro'}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Right Editorial Spec & Script Sidebar */}
            <aside className="lg:col-span-4 space-y-6 border-t lg:border-t-0 lg:border-l border-slate-200 dark:border-slate-800 pt-6 lg:pt-0 lg:pl-7">
              <div className="space-y-2">
                <h2 className="text-lg font-black text-slate-900 dark:text-white">
                  Pronto para publicar agora
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  Renderizado em H.264 (`yuv420p`, 30 fps) com áudio AAC estéreo e `faststart` — abre sem travar no WhatsApp, Instagram Reels, Facebook, YouTube e TV de pátio.
                </p>
              </div>

              <dl className="grid grid-cols-2 gap-4 py-4 border-y border-slate-200 dark:border-slate-800 text-xs">
                <div>
                  <dt className="text-slate-500 dark:text-slate-400">Duração</dt>
                  <dd className="text-sm font-black text-slate-900 dark:text-white tabular-nums mt-0.5">
                    00:48 · 6 cenas
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500 dark:text-slate-400">Formatos prontos</dt>
                  <dd className="text-sm font-black text-slate-900 dark:text-white tabular-nums mt-0.5">
                    16:9 HD · 9:16 Reels
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500 dark:text-slate-400">Codec vídeo</dt>
                  <dd className="text-sm font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                    H.264 High · 30 fps
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500 dark:text-slate-400">Áudio</dt>
                  <dd className="text-sm font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                    AAC 128 kbps · Estéreo
                  </dd>
                </div>
              </dl>

              <div className="space-y-2.5">
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Quer gerar cenas reais no Google Flow com custo zero?
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  Abra o estúdio Google Flow para pegar os 6 prompts prontos, baixar as imagens-ingrediente, gravar sua voz pelo microfone e fechar o MP4 final no FFmpeg local.
                </p>
                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => setPlayerMode('google-flow')}
                    className="btn-ui btn-ui-primary w-full justify-center"
                  >
                    <Film className="w-4 h-4" />
                    <span>Abrir Produção Google Flow</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPlayerMode('interactive-studio')}
                    className="btn-ui btn-ui-secondary w-full justify-center"
                  >
                    <SlidersHorizontal className="w-4 h-4" />
                    <span>Abrir Estúdio Personalizável</span>
                  </button>
                </div>
              </div>
            </aside>
          </div>
        ) : (
          /* Interactive Studio Mode */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Live Canvas Preview */}
            <div className="lg:col-span-7 space-y-4">
              <div className="bg-[#040a18] rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 shadow-lg flex items-center justify-center p-2 sm:p-3">
                <canvas
                  ref={canvasRef}
                  width={formatSpec.width}
                  height={formatSpec.height}
                  className={
                    studioFormat === '9:16'
                      ? 'w-full max-w-[340px] aspect-[9/16] rounded-xl bg-[#050b18]'
                      : studioFormat === '1:1'
                        ? 'w-full max-w-[520px] aspect-square rounded-xl bg-[#050b18]'
                        : 'w-full aspect-video rounded-xl bg-[#050b18]'
                  }
                />
              </div>

              {/* Scrubber & Playback Controls */}
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <span className="text-xs font-mono font-bold text-slate-600 dark:text-slate-300 tabular-nums w-11">
                    {formatTimecodeMmSs(currentTimeSec)}
                  </span>
                  <input
                    type="range"
                    aria-label="Linha do tempo do comercial"
                    min={0}
                    max={totalDurationSec}
                    step={0.1}
                    value={currentTimeSec}
                    disabled={isRecording}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setCurrentTimeSec(val);
                      currentTimeRef.current = val;
                      drawFrameAt(val);
                    }}
                    className="w-full accent-[#1877f2] cursor-pointer"
                  />
                  <span className="text-xs font-mono font-bold text-slate-500 dark:text-slate-400 tabular-nums w-11 text-right">
                    {formatTimecodeMmSs(totalDurationSec)}
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleTogglePlay}
                      disabled={isRecording}
                      className="btn-ui btn-ui-primary whitespace-nowrap shrink-0"
                    >
                      {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                      <span>{isPlaying ? 'Pausar' : 'Assistir Prévia'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleRestart}
                      disabled={isRecording}
                      aria-label="Reiniciar do início"
                      className="btn-ui btn-ui-secondary px-3"
                    >
                      <RotateCcw className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setMuted((m) => !m)}
                      disabled={isRecording}
                      aria-label={muted ? 'Ativar áudio' : 'Silenciar áudio'}
                      className="btn-ui btn-ui-secondary px-3"
                    >
                      {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowCaptions((c) => !c)}
                      disabled={isRecording}
                      aria-label={showCaptions ? 'Ocultar legenda' : 'Mostrar legenda'}
                      className={`btn-ui px-3 ${showCaptions ? 'btn-ui-secondary text-[#1d4ed8] dark:text-[#38bdf8]' : 'btn-ui-secondary'}`}
                    >
                      <Subtitles className="w-4 h-4" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={handleRecordAndDownloadCustomVideo}
                    className={`btn-ui whitespace-nowrap shrink-0 ${
                      isRecording ? 'bg-red-600 hover:bg-red-700 text-white' : 'btn-ui-success'
                    }`}
                  >
                    {isRecording ? (
                      <>
                        <Square className="w-3.5 h-3.5" />
                        <span>Cancelar ({recordProgressPct}%)</span>
                      </>
                    ) : (
                      <>
                        <Download className="w-4 h-4" />
                        <span>Gravar e Baixar ({studioFormat})</span>
                      </>
                    )}
                  </button>
                </div>

                {isRecording && (
                  <div className="space-y-1.5 pt-1" role="status">
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-200">
                      <span>{recordStageLabel}</span>
                      <span className="tabular-nums">{recordProgressPct}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-[#1877f2] transition-all duration-150"
                        style={{ width: `${recordProgressPct}%` }}
                      />
                    </div>
                  </div>
                )}

                {exportError && (
                  <p className="text-xs font-semibold text-red-700 dark:text-red-300 flex items-center gap-1.5">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{exportError}</span>
                  </p>
                )}

                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Cena atual: <strong className="text-slate-800 dark:text-slate-200">{activePlaybackScene.chapterLabel}</strong> · {activePlaybackScene.accentLabel}
                </p>
              </div>
            </div>

            {/* Right Customization Panel */}
            <aside className="lg:col-span-5 space-y-6 border-t lg:border-t-0 lg:border-l border-slate-200 dark:border-slate-800 pt-6 lg:pt-0 lg:pl-7">
              {/* Aspect Ratio Selector */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                  Formato do vídeo
                </label>
                <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800">
                  {COMMERCIAL_FORMATS.map((fmt) => (
                    <button
                      key={fmt.id}
                      type="button"
                      disabled={isRecording}
                      onClick={() => setStudioFormat(fmt.id)}
                      className={`py-2 px-2 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                        studioFormat === fmt.id
                          ? 'bg-white dark:bg-[#1877f2] text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {fmt.shortLabel}
                    </button>
                  ))}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">{formatSpec.usage}</p>
              </div>

              {/* Brand & Contact Inputs */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                <div className="space-y-1">
                  <label htmlFor="comm-brand" className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                    Nome da plataforma / revenda
                  </label>
                  <input
                    id="comm-brand"
                    type="text"
                    value={brand.brandName}
                    onChange={(e) => setBrand((b) => ({ ...b, brandName: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1877f2]"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="comm-whatsapp" className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                    WhatsApp / Telefone
                  </label>
                  <input
                    id="comm-whatsapp"
                    type="text"
                    value={brand.whatsappDisplay}
                    onChange={(e) => setBrand((b) => ({ ...b, whatsappDisplay: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1877f2]"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="comm-site" className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                    Site exibido no rodapé
                  </label>
                  <input
                    id="comm-site"
                    type="text"
                    value={brand.websiteDisplay}
                    onChange={(e) => setBrand((b) => ({ ...b, websiteDisplay: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1877f2]"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="comm-cta" className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                    Chamada final
                  </label>
                  <input
                    id="comm-cta"
                    type="text"
                    value={brand.ctaLabel}
                    onChange={(e) => setBrand((b) => ({ ...b, ctaLabel: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1877f2]"
                  />
                </div>
              </div>

              {/* Studio Voiceover Generator (Gemini 3.8 TTS) */}
              <div className="space-y-3 pt-4 border-t border-slate-200 dark:border-slate-800">
                <div className="space-y-1">
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    Locução em português (opcional)
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    Gera narração de estúdio no tom de quem conhece a lida e mistura com a trilha sonora ao assistir ou gravar.
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <select
                    aria-label="Timbre do locutor"
                    value={selectedVoice}
                    onChange={(e) => setSelectedVoice(e.target.value as VoiceOption)}
                    className="flex-1 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-900 dark:text-white"
                  >
                    {VOICE_OPTIONS.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={isGeneratingVoice || isRecording}
                    onClick={handleGenerateVoiceover}
                    className="btn-ui btn-ui-secondary whitespace-nowrap shrink-0"
                  >
                    {isGeneratingVoice ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Mic className="w-4 h-4" />
                    )}
                    <span>{isGeneratingVoice ? 'Gerando...' : 'Gerar Locução'}</span>
                  </button>
                </div>

                {voiceAudioUrl && (
                  <audio controls src={voiceAudioUrl} className="w-full h-9" />
                )}

                {voiceError && (
                  <p className="text-xs font-semibold text-amber-800 dark:text-amber-300 flex items-start gap-1.5">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{voiceError}</span>
                  </p>
                )}
              </div>

              {/* Edit Active Scene Copy */}
              <div className="space-y-3 pt-4 border-t border-slate-200 dark:border-slate-800">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="edit-scene-select" className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    Ajustar texto de uma cena
                  </label>
                  <button
                    type="button"
                    onClick={() => setSceneEdits({})}
                    className="text-xs font-semibold text-[#1d4ed8] dark:text-[#38bdf8] hover:underline cursor-pointer"
                  >
                    Restaurar original
                  </button>
                </div>
                <select
                  id="edit-scene-select"
                  value={editingSceneId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setEditingSceneId(nextId);
                    const target = scenes.find((s) => s.id === nextId);
                    if (target) {
                      setCurrentTimeSec(target.startSec + 1.2);
                    }
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-900 dark:text-white"
                >
                  {scenes.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.chapterLabel} ({formatTimecodeMmSs(s.startSec)}–{formatTimecodeMmSs(s.endSec)})
                    </option>
                  ))}
                </select>

                <input
                  type="text"
                  aria-label="Título da cena"
                  value={selectedEditScene.headline}
                  onChange={(e) =>
                    setSceneEdits((prev) => ({
                      ...prev,
                      [selectedEditScene.id]: {
                        ...prev[selectedEditScene.id],
                        headline: e.target.value,
                      },
                    }))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-900 dark:text-white"
                />
                <textarea
                  rows={2}
                  aria-label="Subtítulo da cena"
                  value={selectedEditScene.subheadline}
                  onChange={(e) =>
                    setSceneEdits((prev) => ({
                      ...prev,
                      [selectedEditScene.id]: {
                        ...prev[selectedEditScene.id],
                        subheadline: e.target.value,
                      },
                    }))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-100"
                />
              </div>
            </aside>
          </div>
        )}
      </section>

      {/* 6-Chapter Storyboard & Live System Proof */}
      <section className="site-container pt-14 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div className="space-y-1">
            <h2 className="font-display text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight">
              {activePreset.storyboardHeading}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Objetivo: {activePreset.objective}. Baixe cada imagem em alta resolução, assista a cena ou abra o módulo correspondente no portal.
            </p>
          </div>
          <button
            type="button"
            onClick={handleCopyFullScript}
            className="btn-ui btn-ui-secondary btn-ui-sm self-start sm:self-auto whitespace-nowrap shrink-0"
          >
            {copiedScript ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
            <span>{copiedScript ? 'Roteiro copiado' : 'Copiar texto da locução'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {scenes.map((scene) => (
            <article
              key={scene.id}
              className="flex flex-col justify-between bg-slate-50/70 dark:bg-[#09132b] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden"
            >
              <div>
                <div className="relative aspect-[16/9] bg-slate-900 overflow-hidden">
                  <img
                    src={scene.imageUrl}
                    alt={scene.headline}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                    loading="lazy"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
                  <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between text-xs font-semibold text-white/95">
                    <span>{scene.chapterLabel}</span>
                    <span className="font-mono tabular-nums">
                      {formatTimecodeMmSs(scene.startSec)} – {formatTimecodeMmSs(scene.endSec)}
                    </span>
                  </div>
                </div>

                <div className="p-5 space-y-3">
                  <div className="space-y-1">
                    <h3 className="text-base font-black text-slate-900 dark:text-white leading-snug">
                      {scene.headline}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {scene.accentLabel} · {scene.systemModuleLabel}
                    </p>
                  </div>

                  <p className="text-xs sm:text-[13px] text-slate-700 dark:text-slate-200 leading-relaxed italic">
                    &ldquo;{scene.narration}&rdquo;
                  </p>

                  <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-300 pt-1">
                    {scene.systemHighlights.map((hl) => (
                      <li key={hl}>· {hl}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800/90 flex items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => handleJumpToScene(scene)}
                    className="text-xs font-bold text-[#1d4ed8] dark:text-[#38bdf8] hover:underline inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>Ver cena</span>
                  </button>
                  <a
                    href={scene.imageUrl}
                    download={`${activePreset.downloadSlug}-cena-${String(scene.order).padStart(2, '0')}.jpg`}
                    className="text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-[#1d4ed8] dark:hover:text-[#38bdf8] inline-flex items-center gap-1 whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Foto</span>
                  </a>
                </div>
                <button
                  type="button"
                  onPointerEnter={() => prefetch(scene.systemRoute)}
                  onClick={() => navigate(scene.systemRoute)}
                  className="text-xs font-bold text-slate-700 dark:text-slate-200 hover:text-[#1d4ed8] dark:hover:text-[#38bdf8] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <span>Testar módulo</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Multichannel Distribution Kit (Ready-to-Publish Copies) */}
      <section className="site-container pt-14 space-y-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div className="space-y-1">
            <h2 className="font-display text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight">
              Kit pronto de divulgação · {activePreset.title}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Textos, legendas, títulos de anúncio e sequência de Stories já preenchidos com sua marca ({brand.brandName}), site ({brand.websiteDisplay}) e WhatsApp ({brand.whatsappDisplay}).
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Canais do kit de divulgação"
            className="inline-flex flex-wrap items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 self-start md:self-auto gap-1"
          >
            {(
              [
                { id: 'whatsapp', label: 'WhatsApp' },
                { id: 'reels', label: 'Reels & TikTok' },
                { id: 'meta', label: 'Meta Ads' },
                { id: 'youtube', label: 'YouTube' },
                { id: 'stories', label: 'Stories (4 quadros)' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeKitTab === tab.id}
                onClick={() => setActiveKitTab(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeKitTab === tab.id
                    ? 'bg-white dark:bg-[#1877f2] text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="border border-slate-200 dark:border-slate-800 rounded-2xl bg-slate-50/70 dark:bg-[#09132b] p-5 sm:p-6 space-y-4">
          {activeKitTab === 'whatsapp' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-black text-slate-900 dark:text-white">
                    Mensagem pronta para lista de transmissão e grupos de WhatsApp
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Envie junto com o vídeo 9:16 Reels ou 16:9 HD baixado acima.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    handleCopyKitText('whatsapp', renderedKit.whatsappBroadcast, 'Texto de WhatsApp')
                  }
                  className="btn-ui btn-ui-primary btn-ui-sm whitespace-nowrap shrink-0"
                >
                  {copiedKitKey === 'whatsapp' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  <span>{copiedKitKey === 'whatsapp' ? 'Copiado!' : 'Copiar mensagem'}</span>
                </button>
              </div>
              <pre className="whitespace-pre-wrap font-sans text-xs sm:text-sm text-slate-800 dark:text-slate-100 bg-white dark:bg-[#040a18] border border-slate-200 dark:border-slate-800 rounded-xl p-4 leading-relaxed">
                {renderedKit.whatsappBroadcast}
              </pre>
            </div>
          )}

          {activeKitTab === 'reels' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-black text-slate-900 dark:text-white">
                    Legenda completa com hashtags para Instagram Reels, TikTok e Kwai
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Combine com o MP4 vertical 9:16 pronto para publicação.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    handleCopyKitText('reels', renderedKit.reelsTiktokFull, 'Legenda de Reels/TikTok')
                  }
                  className="btn-ui btn-ui-primary btn-ui-sm whitespace-nowrap shrink-0"
                >
                  {copiedKitKey === 'reels' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  <span>{copiedKitKey === 'reels' ? 'Copiado!' : 'Copiar legenda'}</span>
                </button>
              </div>
              <pre className="whitespace-pre-wrap font-sans text-xs sm:text-sm text-slate-800 dark:text-slate-100 bg-white dark:bg-[#040a18] border border-slate-200 dark:border-slate-800 rounded-xl p-4 leading-relaxed">
                {renderedKit.reelsTiktokFull}
              </pre>
            </div>
          )}

          {activeKitTab === 'meta' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-black text-slate-900 dark:text-white">
                    Anúncio patrocinado para Meta Ads (Facebook &amp; Instagram)
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Copie o texto principal e o título para campanhas de mensagens no WhatsApp ou tráfego pro site.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    handleCopyKitText(
                      'meta',
                      `TÍTULO: ${renderedKit.metaAdsHeadline}\n\nTEXTO PRINCIPAL:\n${renderedKit.metaAdsPrimaryText}`,
                      'Anúncio Meta Ads'
                    )
                  }
                  className="btn-ui btn-ui-primary btn-ui-sm whitespace-nowrap shrink-0"
                >
                  {copiedKitKey === 'meta' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  <span>{copiedKitKey === 'meta' ? 'Copiado!' : 'Copiar anúncio'}</span>
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-white dark:bg-[#040a18] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-1">
                  <p className="text-xs font-bold text-slate-500 dark:text-slate-400">Título do anúncio</p>
                  <p className="text-sm font-black text-slate-900 dark:text-white">
                    {renderedKit.metaAdsHeadline}
                  </p>
                </div>
                <div className="md:col-span-2 bg-white dark:bg-[#040a18] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-1">
                  <p className="text-xs font-bold text-slate-500 dark:text-slate-400">Texto principal</p>
                  <p className="text-xs sm:text-sm text-slate-800 dark:text-slate-100 leading-relaxed">
                    {renderedKit.metaAdsPrimaryText}
                  </p>
                </div>
              </div>
            </div>
          )}

          {activeKitTab === 'youtube' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-black text-slate-900 dark:text-white">
                    Título e descrição SEO para YouTube e YouTube Shorts
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Use 16:9 HD para vídeo normal ou 9:16 Reels para Shorts.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    handleCopyKitText(
                      'youtube',
                      `${renderedKit.youtubeTitle}\n\n${renderedKit.youtubeDescription}`,
                      'Título e descrição YouTube'
                    )
                  }
                  className="btn-ui btn-ui-primary btn-ui-sm whitespace-nowrap shrink-0"
                >
                  {copiedKitKey === 'youtube' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  <span>{copiedKitKey === 'youtube' ? 'Copiado!' : 'Copiar YouTube'}</span>
                </button>
              </div>
              <div className="bg-white dark:bg-[#040a18] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5">
                <p className="text-sm font-black text-slate-900 dark:text-white">
                  {renderedKit.youtubeTitle}
                </p>
                <pre className="whitespace-pre-wrap font-sans text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                  {renderedKit.youtubeDescription}
                </pre>
              </div>
            </div>
          )}

          {activeKitTab === 'stories' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-black text-slate-900 dark:text-white">
                    Roteiro de 4 quadros para Instagram Stories e WhatsApp Status
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Baixe as fotos das cenas acima e publique na sequência com figurinha de link.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    handleCopyKitText(
                      'stories',
                      renderedKit.storiesFrames
                        .map((f) => `${f.frameLabel} — ${f.visualCue}\nTexto na tela: ${f.onScreenText}`)
                        .join('\n\n'),
                      'Sequência de Stories'
                    )
                  }
                  className="btn-ui btn-ui-primary btn-ui-sm whitespace-nowrap shrink-0"
                >
                  {copiedKitKey === 'stories' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  <span>{copiedKitKey === 'stories' ? 'Copiado!' : 'Copiar 4 quadros'}</span>
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {renderedKit.storiesFrames.map((frame) => (
                  <div
                    key={frame.frameLabel}
                    className="bg-white dark:bg-[#040a18] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2"
                  >
                    <p className="text-xs font-extrabold text-[#1d4ed8] dark:text-[#38bdf8]">
                      {frame.frameLabel}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 leading-snug">
                      {frame.visualCue}
                    </p>
                    <p className="text-xs sm:text-[13px] font-bold text-slate-900 dark:text-white leading-snug">
                      &ldquo;{frame.onScreenText}&rdquo;
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
