import React, { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Copy,
  Check,
  Search,
  Film,
  RotateCcw,
  SlidersHorizontal,
  ShieldCheck,
  Smartphone,
  Monitor,
} from 'lucide-react';
import {
  SOCIAL_VIDEO_PROFILES,
  PRE_PUBLISH_CHECKLIST,
  UNIVERSAL_FFMPEG_COMMAND,
  SocialPlatformId,
  ExportContainerFormat,
  ExportResolutionId,
  FrameRateMode,
  ExportAudioCodec,
  TroubleshootingCategory,
  getSocialPlatformProfile,
  filterTroubleshootingItems,
  getSafeZonePixelMetrics,
  getOptimalExportConfig,
  evaluateVideoExportConfig,
  buildStudioPresetRoute,
  ExportValidationInput,
} from '../utils/socialVideoGuide';

const CHECKLIST_STORAGE_KEY = 'cav_video_guide_checklist_v1';

function loadCheckedItems(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(CHECKLIST_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export const AdminVideoGuide: React.FC = () => {
  const { navigate, showToast } = useApp();

  const [selectedPlatform, setSelectedPlatform] = useState<SocialPlatformId>('facebook');
  const [safeZoneOrientation, setSafeZoneOrientation] = useState<'9:16' | '16:9'>('9:16');

  // Interactive pre-flight validator state
  const [validatorInput, setValidatorInput] = useState<ExportValidationInput>(() =>
    getOptimalExportConfig('facebook')
  );

  // Troubleshooting filters
  const [issueCategory, setIssueCategory] = useState<TroubleshootingCategory>('todos');
  const [issueQuery, setIssueQuery] = useState('');

  // Pre-publish checklist state
  const [checkedMap, setCheckedMap] = useState<Record<string, boolean>>(() => loadCheckedItems());
  const [copiedCmd, setCopiedCmd] = useState(false);

  const activeProfile = useMemo(
    () => getSocialPlatformProfile(selectedPlatform),
    [selectedPlatform]
  );

  const safeZoneMetrics = useMemo(
    () => getSafeZonePixelMetrics(selectedPlatform, safeZoneOrientation),
    [selectedPlatform, safeZoneOrientation]
  );

  const validation = useMemo(
    () => evaluateVideoExportConfig(validatorInput),
    [validatorInput]
  );

  const filteredIssues = useMemo(
    () => filterTroubleshootingItems(issueCategory, issueQuery),
    [issueCategory, issueQuery]
  );

  const completedChecklistCount = PRE_PUBLISH_CHECKLIST.filter((i) => checkedMap[i.id]).length;

  const handleSelectPlatform = (id: SocialPlatformId) => {
    setSelectedPlatform(id);
    setSafeZoneOrientation(id === 'youtube' ? '16:9' : '9:16');
  };

  const handleValidatorPlatformChange = (platformId: SocialPlatformId) => {
    setValidatorInput((prev) => ({ ...prev, platformId }));
  };

  const handleApplyOptimalPreset = () => {
    const optimal = getOptimalExportConfig(validatorInput.platformId);
    setValidatorInput(optimal);
    showToast('Parâmetros restaurados para o padrão recomendado da rede selecionada.', 'success');
  };

  const handleToggleChecklist = (id: string) => {
    setCheckedMap((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      try {
        localStorage.setItem(CHECKLIST_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota restrictions
      }
      return next;
    });
  };

  const handleResetChecklist = () => {
    setCheckedMap({});
    try {
      localStorage.removeItem(CHECKLIST_STORAGE_KEY);
    } catch {
      // Ignore storage quota restrictions
    }
  };

  const handleCopyCommand = async () => {
    try {
      await navigator.clipboard.writeText(UNIVERSAL_FFMPEG_COMMAND);
      setCopiedCmd(true);
      showToast('Comando FFmpeg copiado para a área de transferência.', 'success');
      window.setTimeout(() => setCopiedCmd(false), 2000);
    } catch {
      showToast('Não foi possível copiar automaticamente. Selecione o comando manualmente.', 'info');
    }
  };

  const specRows: { label: string; value: string; mono?: boolean }[] = [
    { label: 'Contêiner & Entrega', value: activeProfile.container, mono: true },
    { label: 'Codec de Vídeo', value: activeProfile.videoCodec, mono: true },
    { label: 'Subamostragem / Pixels', value: activeProfile.pixelFormat, mono: true },
    { label: 'Espaço de Cor', value: activeProfile.colorSpace, mono: true },
    { label: 'Taxa de Quadros (FPS)', value: activeProfile.frameRate, mono: true },
    { label: 'Estrutura GOP / Keyframes', value: activeProfile.gopStructure, mono: true },
    { label: 'Áudio Padrão', value: activeProfile.audioSpec, mono: true },
    { label: 'Resolução Principal', value: activeProfile.primaryResolution, mono: true },
    { label: 'Resolução Alternativa', value: activeProfile.secondaryResolution, mono: true },
    {
      label: 'Bitrate Alvo (1080p)',
      value: `${activeProfile.recommendedBitrateMbps.min} a ${activeProfile.recommendedBitrateMbps.max} Mbps`,
      mono: true,
    },
    {
      label: 'Duração Recomendada',
      value: activeProfile.recommendedDurationSec.sweetSpotLabel,
    },
    { label: 'Limite Técnico de Duração', value: activeProfile.maxDurationLabel },
    { label: 'Tamanho Máximo de Arquivo', value: activeProfile.maxFileSizeLabel },
  ];

  const verdictStyle =
    validation.verdict === 'otimizado'
      ? 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-500/10 dark:border-emerald-500/35 dark:text-emerald-300'
      : validation.verdict === 'atencao'
        ? 'bg-amber-50 border-amber-200 text-amber-800 dark:bg-amber-500/10 dark:border-amber-500/35 dark:text-amber-200'
        : 'bg-red-50 border-red-200 text-red-800 dark:bg-red-500/10 dark:border-red-500/35 dark:text-red-200';

  return (
    <div className="site-container py-8 space-y-10">
      {/* Page Header */}
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-5 pb-6 border-b border-slate-200 dark:border-blue-500/20">
        <div className="space-y-2 max-w-3xl">
          <button
            type="button"
            onClick={() => navigate('/admin')}
            className="text-xs font-bold text-[#1877f2] hover:text-blue-800 dark:text-[#38bdf8] dark:hover:text-white inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Voltar ao Painel Administrativo
          </button>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight text-balance">
            Guia Técnico de Exportação de Vídeo Social
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Referência oficial de taxa de quadros constante (CFR), contêiner MP4 H.264, duração recomendada,
            bitrates e zonas seguras para publicar anúncios de caminhões no Facebook, Instagram, WhatsApp,
            TikTok e YouTube sem rejeições ou perda de nitidez.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => navigate('/animar-video')}
            className="px-4 py-2.5 rounded-xl bg-[#1d4ed8] hover:bg-[#1e40af] text-white text-sm font-extrabold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Film className="w-4 h-4 shrink-0" />
            Abrir Estúdio de Vídeo
          </button>
        </div>
      </header>

      {/* Active Pipeline Summary Strip (Clean unboxed tabular metadata) */}
      <section
        aria-label="Padrão de exportação ativo no Estúdio de Vídeo do portal"
        className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 shadow-sm rounded-2xl p-5 sm:p-6 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
              Padrão de Exportação Já Aplicado Automaticamente no Portal
            </h2>
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">
            Finalização local em servidor · sem custo de API
          </span>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 pt-2 border-t border-slate-200 dark:border-blue-500/15">
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400 font-medium">Contêiner &amp; Codec</div>
            <div className="text-sm font-bold text-slate-900 dark:text-white font-mono tabular-nums mt-0.5">
              MP4 · H.264 High
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400 font-medium">Taxa de Quadros</div>
            <div className="text-sm font-bold text-slate-900 dark:text-white font-mono tabular-nums mt-0.5">
              30 fps CFR
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400 font-medium">GOP / Keyframes</div>
            <div className="text-sm font-bold text-slate-900 dark:text-white font-mono tabular-nums mt-0.5">
              Closed · 2s (60f)
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400 font-medium">Pixels &amp; Cor</div>
            <div className="text-sm font-bold text-slate-900 dark:text-white font-mono tabular-nums mt-0.5">
              yuv420p · BT.709
            </div>
          </div>
          <div className="col-span-2 lg:col-span-1">
            <div className="text-xs text-slate-500 dark:text-slate-400 font-medium">Áudio &amp; Streaming</div>
            <div className="text-sm font-bold text-slate-900 dark:text-white font-mono tabular-nums mt-0.5">
              AAC 128k · +faststart
            </div>
          </div>
        </div>
      </section>

      {/* Section 1: Official Platform Specifications + Safe Zone Visualizer */}
      <section aria-labelledby="specs-heading" className="space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 id="specs-heading" className="text-xl font-black text-slate-900 dark:text-white">
              01. Especificações Recomendadas por Rede Social
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Selecione a plataforma de destino para consultar parâmetros técnicos exatos e a área segura de texto.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Selecionar rede social"
            className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-[#071024] border border-slate-200 dark:border-blue-500/25 rounded-xl"
          >
            {SOCIAL_VIDEO_PROFILES.map((profile) => {
              const active = profile.id === selectedPlatform;
              return (
                <button
                  key={profile.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => handleSelectPlatform(profile.id)}
                  className={`px-3.5 py-2 rounded-lg text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#1d4ed8] text-white'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white/70 dark:text-slate-300 dark:hover:text-white dark:hover:bg-white/5'
                  }`}
                >
                  {profile.shortName}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Technical Specification Table */}
          <div className="lg:col-span-7 bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 shadow-sm rounded-2xl p-6 flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-200 dark:border-blue-500/15">
                <div>
                  <h3 className="text-lg font-black text-slate-900 dark:text-white">{activeProfile.name}</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{activeProfile.placementLabel}</p>
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-300 font-medium">
                  {activeProfile.aspectRatios.join(' · ')}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <tbody className="divide-y divide-slate-200 dark:divide-blue-500/15 text-sm">
                    {specRows.map((row) => (
                      <tr key={row.label} className="hover:bg-slate-50 dark:hover:bg-white/[0.02] transition-colors">
                        <th
                          scope="row"
                          className="py-2.5 pr-4 font-semibold text-slate-600 dark:text-slate-300 w-44 sm:w-52 align-top text-xs sm:text-[13px]"
                        >
                          {row.label}
                        </th>
                        <td
                          className={`py-2.5 text-slate-900 dark:text-white align-top text-xs sm:text-[13px] ${
                            row.mono ? 'font-mono tabular-nums text-blue-800 dark:text-sky-100' : 'font-medium'
                          }`}
                        >
                          {row.value}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-blue-500/15 space-y-2.5">
                <h4 className="text-xs font-extrabold text-slate-700 dark:text-slate-300">
                  Orientações práticas para {activeProfile.shortName}
                </h4>
                <ul className="space-y-2 text-[13px] text-slate-700 dark:text-slate-200 leading-relaxed list-disc pl-5">
                  {activeProfile.keyRecommendations.map((tip, i) => (
                    <li key={i}>{tip}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-200 dark:border-blue-500/15 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-slate-600 dark:text-slate-300">
                Preset sugerido:{' '}
                <span className="font-bold text-slate-900 dark:text-white font-mono">
                  {activeProfile.studioPreset.label}
                </span>
              </div>
              <button
                type="button"
                onClick={() => navigate(buildStudioPresetRoute(activeProfile.studioPreset))}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Aplicar perfil no Estúdio
                <ArrowRight className="w-3.5 h-3.5 shrink-0" />
              </button>
            </div>
          </div>

          {/* Interactive Safe-Zone Visualizer */}
          <div className="lg:col-span-5 bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 shadow-sm rounded-2xl p-6 flex flex-col justify-between gap-5">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-black text-slate-900 dark:text-white">Mapa de Zona Segura</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Áreas cobertas pela interface do aplicativo
                  </p>
                </div>
                <div
                  role="group"
                  aria-label="Proporção da zona segura"
                  className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-[#071024] border border-slate-200 dark:border-blue-500/25"
                >
                  <button
                    type="button"
                    aria-pressed={safeZoneOrientation === '9:16'}
                    onClick={() => setSafeZoneOrientation('9:16')}
                    className={`px-2.5 py-1.5 rounded-md text-xs font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                      safeZoneOrientation === '9:16'
                        ? 'bg-[#1d4ed8] text-white'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                    }`}
                  >
                    <Smartphone className="w-3.5 h-3.5" /> 9:16
                  </button>
                  <button
                    type="button"
                    aria-pressed={safeZoneOrientation === '16:9'}
                    onClick={() => setSafeZoneOrientation('16:9')}
                    className={`px-2.5 py-1.5 rounded-md text-xs font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                      safeZoneOrientation === '16:9'
                        ? 'bg-[#1d4ed8] text-white'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                    }`}
                  >
                    <Monitor className="w-3.5 h-3.5" /> 16:9
                  </button>
                </div>
              </div>

              {/* Visual Safe Zone Diagram */}
              <div className="flex items-center justify-center py-5 bg-slate-100 dark:bg-[#071024] rounded-xl border border-slate-200 dark:border-blue-500/20">
                <div
                  data-testid="safe-zone-preview"
                  className={`relative bg-slate-900 border border-slate-600/70 rounded-xl overflow-hidden shadow-inner ${
                    safeZoneOrientation === '9:16'
                      ? 'w-[228px] h-[405px]'
                      : 'w-[328px] h-[184px]'
                  }`}
                >
                  {/* Top Restricted Zone */}
                  <div
                    style={{
                      height: `${(safeZoneMetrics.topPx / safeZoneMetrics.height) * 100}%`,
                    }}
                    className="absolute top-0 inset-x-0 bg-red-500/20 border-b border-dashed border-red-400/70 flex items-center justify-center px-2"
                  >
                    <span className="text-[10px] font-mono font-bold text-red-200 text-center tabular-nums">
                      Topo reservado · {safeZoneMetrics.topPx} px
                    </span>
                  </div>

                  {/* Bottom Restricted Zone */}
                  <div
                    style={{
                      height: `${(safeZoneMetrics.bottomPx / safeZoneMetrics.height) * 100}%`,
                    }}
                    className="absolute bottom-0 inset-x-0 bg-red-500/25 border-t border-dashed border-red-400/70 flex flex-col items-center justify-center px-3 text-center gap-1"
                  >
                    <span className="text-[10px] font-mono font-bold text-red-200 tabular-nums">
                      Rodapé UI · {safeZoneMetrics.bottomPx} px
                    </span>
                    <span className="text-[10px] text-red-100/80 leading-tight">
                      Legenda, perfil, áudio e botões
                    </span>
                  </div>

                  {/* Center Safe Window */}
                  <div
                    style={{
                      top: `${(safeZoneMetrics.topPx / safeZoneMetrics.height) * 100}%`,
                      bottom: `${(safeZoneMetrics.bottomPx / safeZoneMetrics.height) * 100}%`,
                      left: `${(safeZoneMetrics.sidePx / safeZoneMetrics.width) * 100}%`,
                      right: `${(safeZoneMetrics.sidePx / safeZoneMetrics.width) * 100}%`,
                    }}
                    className="absolute bg-emerald-500/15 border border-emerald-400/70 flex flex-col items-center justify-center p-2 text-center"
                  >
                    <span className="text-[11px] font-extrabold text-emerald-200">
                      Zona Segura
                    </span>
                    <span className="text-[10px] font-mono text-emerald-100 tabular-nums mt-0.5">
                      {safeZoneMetrics.safeWidth} × {safeZoneMetrics.safeHeight} px
                    </span>
                    <span className="text-[10px] text-slate-200 mt-1 leading-tight">
                      Cabine, modelo, preço e WhatsApp
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="space-y-4 text-xs">
              <p className="text-slate-700 dark:text-slate-200 leading-relaxed">{activeProfile.safeZone.summary}</p>

              <dl className="divide-y divide-slate-200 dark:divide-blue-500/15 border-t border-b border-slate-200 dark:border-blue-500/15 text-xs">
                <div className="py-2.5 flex items-center justify-between gap-3">
                  <dt className="text-slate-600 dark:text-slate-300 font-semibold">Resolução base do quadro</dt>
                  <dd className="font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                    {safeZoneMetrics.width} × {safeZoneMetrics.height} px
                  </dd>
                </div>
                <div className="py-2.5 flex items-center justify-between gap-3">
                  <dt className="text-slate-600 dark:text-slate-300 font-semibold">Janela central livre</dt>
                  <dd className="font-mono tabular-nums font-bold text-emerald-600 dark:text-emerald-300">
                    {safeZoneMetrics.safeWidth} × {safeZoneMetrics.safeHeight} px
                  </dd>
                </div>
                <div className="py-2.5 flex items-center justify-between gap-3">
                  <dt className="text-slate-600 dark:text-slate-300 font-semibold">Faixa de retenção ideal</dt>
                  <dd className="font-mono tabular-nums font-bold text-[#1877f2] dark:text-sky-200">
                    {activeProfile.recommendedDurationSec.min}s a {activeProfile.recommendedDurationSec.max}s
                  </dd>
                </div>
              </dl>

              <div className="grid grid-cols-3 gap-2 font-mono tabular-nums">
                <div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 font-sans">Margem Topo</div>
                  <div className="text-slate-900 dark:text-white font-bold">{safeZoneMetrics.topPx} px</div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 font-sans">Margem Base</div>
                  <div className="text-slate-900 dark:text-white font-bold">{safeZoneMetrics.bottomPx} px</div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 font-sans">Laterais</div>
                  <div className="text-slate-900 dark:text-white font-bold">{safeZoneMetrics.sidePx} px</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: Interactive Export Compatibility Validator */}
      <section aria-labelledby="validator-heading" className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1">
            <h2 id="validator-heading" className="text-xl font-black text-slate-900 dark:text-white">
              02. Simulador e Validador de Compatibilidade Pré-Exportação
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Teste uma configuração de vídeo externa (CapCut, Premiere, celular ou navegador) antes de
              subir para identificar riscos de bloqueio, tela preta ou recompressão.
            </p>
          </div>
          <button
            type="button"
            onClick={handleApplyOptimalPreset}
            className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-100 dark:bg-[#0b162f] dark:hover:bg-[#12234a] border border-slate-200 dark:border-blue-500/30 text-[#1877f2] hover:text-blue-800 dark:text-sky-300 dark:hover:text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5 shrink-0" />
            Aplicar padrão otimizado
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Controls Panel */}
          <div className="lg:col-span-5 bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 shadow-sm rounded-2xl p-6 space-y-4">
            <div className="flex items-center gap-2 pb-3 border-b border-slate-200 dark:border-blue-500/15">
              <SlidersHorizontal className="w-4 h-4 text-[#1877f2] dark:text-[#38bdf8]" />
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">Parâmetros do Arquivo</h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5 sm:col-span-2">
                <label htmlFor="val-platform" className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Rede Social de Destino
                </label>
                <select
                  id="val-platform"
                  value={validatorInput.platformId}
                  onChange={(e) =>
                    handleValidatorPlatformChange(e.target.value as SocialPlatformId)
                  }
                  className="w-full bg-slate-50 dark:bg-[#071024] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2.5 text-sm text-slate-900 dark:text-white font-semibold focus:outline-none focus:border-[#1877f2] dark:focus:border-[#38bdf8]"
                >
                  {SOCIAL_VIDEO_PROFILES.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <label htmlFor="val-container" className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Contêiner e Codec de Vídeo
                </label>
                <select
                  id="val-container"
                  value={validatorInput.container}
                  onChange={(e) =>
                    setValidatorInput((prev) => ({
                      ...prev,
                      container: e.target.value as ExportContainerFormat,
                    }))
                  }
                  className="w-full bg-slate-50 dark:bg-[#071024] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2.5 text-sm text-slate-900 dark:text-white font-semibold focus:outline-none focus:border-[#1877f2] dark:focus:border-[#38bdf8]"
                >
                  <option value="mp4-h264">MP4 · H.264 / AVC (Recomendado)</option>
                  <option value="mp4-hevc">MP4 · H.265 / HEVC</option>
                  <option value="webm-vp9">WebM · VP9 / MediaRecorder</option>
                  <option value="mov-prores">MOV · ProRes / Alta Taxa</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="val-res" className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Resolução
                </label>
                <select
                  id="val-res"
                  value={validatorInput.resolution}
                  onChange={(e) =>
                    setValidatorInput((prev) => ({
                      ...prev,
                      resolution: e.target.value as ExportResolutionId,
                    }))
                  }
                  className="w-full bg-slate-50 dark:bg-[#071024] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2.5 text-sm text-slate-900 dark:text-white font-semibold focus:outline-none focus:border-[#1877f2] dark:focus:border-[#38bdf8]"
                >
                  <option value="720p">HD 720p</option>
                  <option value="1080p">Full HD 1080p</option>
                  <option value="1440p">2K QHD 1440p</option>
                  <option value="4k">4K UHD 2160p</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="val-fps" className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Taxa de Quadros
                </label>
                <select
                  id="val-fps"
                  value={validatorInput.fps}
                  onChange={(e) =>
                    setValidatorInput((prev) => ({
                      ...prev,
                      fps: Number(e.target.value) as 24 | 30 | 60,
                    }))
                  }
                  className="w-full bg-slate-50 dark:bg-[#071024] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2.5 text-sm text-slate-900 dark:text-white font-semibold focus:outline-none focus:border-[#1877f2] dark:focus:border-[#38bdf8]"
                >
                  <option value={24}>24 fps</option>
                  <option value={30}>30 fps (Padrão)</option>
                  <option value={60}>60 fps</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="val-fps-mode" className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Modo de FPS
                </label>
                <select
                  id="val-fps-mode"
                  value={validatorInput.frameRateMode}
                  onChange={(e) =>
                    setValidatorInput((prev) => ({
                      ...prev,
                      frameRateMode: e.target.value as FrameRateMode,
                    }))
                  }
                  className="w-full bg-slate-50 dark:bg-[#071024] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2.5 text-sm text-slate-900 dark:text-white font-semibold focus:outline-none focus:border-[#1877f2] dark:focus:border-[#38bdf8]"
                >
                  <option value="cfr">CFR (Constante)</option>
                  <option value="vfr">VFR (Variável)</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="val-duration" className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Duração (segundos)
                </label>
                <input
                  id="val-duration"
                  type="number"
                  min={1}
                  max={300}
                  value={validatorInput.durationSec}
                  onChange={(e) =>
                    setValidatorInput((prev) => ({
                      ...prev,
                      durationSec: Math.max(1, Math.min(300, Number(e.target.value) || 1)),
                    }))
                  }
                  className="w-full bg-slate-50 dark:bg-[#071024] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2.5 text-sm text-slate-900 dark:text-white font-mono tabular-nums font-semibold focus:outline-none focus:border-[#1877f2] dark:focus:border-[#38bdf8]"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="val-pixel" className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Formato de Pixel
                </label>
                <select
                  id="val-pixel"
                  value={validatorInput.pixelFormat}
                  onChange={(e) =>
                    setValidatorInput((prev) => ({
                      ...prev,
                      pixelFormat: e.target.value as 'yuv420p' | 'yuv444p-10bit',
                    }))
                  }
                  className="w-full bg-slate-50 dark:bg-[#071024] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2.5 text-sm text-slate-900 dark:text-white font-semibold focus:outline-none focus:border-[#1877f2] dark:focus:border-[#38bdf8]"
                >
                  <option value="yuv420p">yuv420p (8-bit 4:2:0)</option>
                  <option value="yuv444p-10bit">10-bit / yuv444p</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="val-audio" className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Codec de Áudio
                </label>
                <select
                  id="val-audio"
                  value={validatorInput.audioCodec}
                  onChange={(e) =>
                    setValidatorInput((prev) => ({
                      ...prev,
                      audioCodec: e.target.value as ExportAudioCodec,
                    }))
                  }
                  className="w-full bg-slate-50 dark:bg-[#071024] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2.5 text-sm text-slate-900 dark:text-white font-semibold focus:outline-none focus:border-[#1877f2] dark:focus:border-[#38bdf8]"
                >
                  <option value="aac-128">AAC-LC 128 kbps</option>
                  <option value="none">Sem faixa de áudio</option>
                  <option value="opus">Opus (WebM)</option>
                </select>
              </div>

              <div className="sm:col-span-2 pt-1">
                <label className="inline-flex items-center gap-2.5 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={validatorInput.hasFaststart}
                    onChange={(e) =>
                      setValidatorInput((prev) => ({ ...prev, hasFaststart: e.target.checked }))
                    }
                    className="w-4 h-4 rounded accent-[#1877f2] dark:accent-[#38bdf8] cursor-pointer"
                  />
                  <span>Incluir flag +faststart (átomo moov no início do arquivo)</span>
                </label>
              </div>
            </div>
          </div>

          {/* Live Diagnostic Results */}
          <div
            aria-live="polite"
            className="lg:col-span-7 bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 shadow-sm rounded-2xl p-6 space-y-5"
          >
            <div className={`p-4 rounded-xl border ${verdictStyle} space-y-1.5`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-black text-sm">
                  {validation.verdict === 'otimizado' ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : validation.verdict === 'atencao' ? (
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                  ) : (
                    <XCircle className="w-4 h-4 shrink-0" />
                  )}
                  <span data-testid="validator-verdict">{validation.verdictLabel}</span>
                </div>
                <div className="text-xs font-mono tabular-nums opacity-95">
                  Peso est.: ~{validation.estimatedSizeMb} MB · Bitrate: ~
                  {validation.recommendedBitrateMbps} Mbps
                </div>
              </div>
              <p className="text-xs leading-relaxed opacity-95">{validation.summary}</p>
            </div>

            <div className="flex items-center gap-4 text-xs text-slate-600 dark:text-slate-300 font-mono tabular-nums">
              <span className="text-emerald-700 dark:text-emerald-300 font-bold">Aprovados: {validation.okCount}</span>
              <span aria-hidden="true" className="text-slate-400 dark:text-slate-500">
                ·
              </span>
              <span className="text-amber-700 dark:text-amber-300 font-bold">Ressalvas: {validation.warnCount}</span>
              <span aria-hidden="true" className="text-slate-400 dark:text-slate-500">
                ·
              </span>
              <span className="text-red-700 dark:text-red-300 font-bold">Críticos: {validation.errorCount}</span>
            </div>

            <ul className="divide-y divide-slate-200 dark:divide-blue-500/15">
              {validation.checks.map((check) => (
                <li key={check.id} className="py-3 flex items-start gap-3">
                  {check.severity === 'ok' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  ) : check.severity === 'atencao' ? (
                    <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  ) : (
                    <XCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                  )}
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex flex-wrap items-baseline gap-x-2">
                      <span className="text-sm font-bold text-slate-900 dark:text-white">{check.label}</span>
                      <span
                        className={`text-[11px] font-bold ${
                          check.severity === 'ok'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : check.severity === 'atencao'
                              ? 'text-amber-700 dark:text-amber-300'
                              : 'text-red-600 dark:text-red-300'
                        }`}
                      >
                        {check.severity === 'ok'
                          ? 'Aprovado'
                          : check.severity === 'atencao'
                            ? 'Atenção'
                            : 'Crítico'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{check.detail}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Section 3: Troubleshooting & Problem Prevention */}
      <section aria-labelledby="troubleshooting-heading" className="space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-1">
            <h2 id="troubleshooting-heading" className="text-xl font-black text-slate-900 dark:text-white">
              03. Prevenção de Problemas Comuns de Exibição
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Causas técnicas documentadas de falhas no Facebook, WhatsApp e Instagram e como o portal protege cada etapa.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <div
              role="group"
              aria-label="Filtrar categoria de problema"
              className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-[#071024] border border-slate-200 dark:border-blue-500/25 rounded-xl"
            >
              {(
                [
                  { id: 'todos', label: 'Todos' },
                  { id: 'facebook', label: 'Facebook / Meta' },
                  { id: 'whatsapp', label: 'WhatsApp' },
                  { id: 'qualidade', label: 'Qualidade & Cor' },
                ] as const
              ).map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  aria-pressed={issueCategory === cat.id}
                  onClick={() => setIssueCategory(cat.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                    issueCategory === cat.id
                      ? 'bg-[#1d4ed8] text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <label htmlFor="issue-search" className="sr-only">
                Buscar erro ou sintoma
              </label>
              <input
                id="issue-search"
                type="search"
                value={issueQuery}
                onChange={(e) => setIssueQuery(e.target.value)}
                placeholder="Buscar erro (ex: 241, tela preta)..."
                className="w-full sm:w-64 bg-slate-50 dark:bg-[#071024] border border-slate-200 dark:border-blue-500/30 rounded-xl pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#1877f2] dark:focus:border-[#38bdf8]"
              />
            </div>
          </div>
        </div>

        {filteredIssues.length === 0 ? (
          <div className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 rounded-2xl p-8 text-center space-y-3">
            <p className="text-sm font-bold text-slate-900 dark:text-white">
              Nenhum diagnóstico encontrado para "{issueQuery}".
            </p>
            <button
              type="button"
              onClick={() => {
                setIssueCategory('todos');
                setIssueQuery('');
              }}
              className="px-4 py-2 rounded-xl bg-[#1d4ed8] text-white text-xs font-extrabold cursor-pointer"
            >
              Limpar filtros
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {filteredIssues.map((item) => (
              <article
                key={item.id}
                className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 shadow-sm rounded-2xl p-6 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="text-xs text-[#1877f2] dark:text-sky-300 font-semibold">{item.platformContext}</div>
                  <h3 className="text-base font-extrabold text-slate-900 dark:text-white leading-snug">
                    {item.symptom}
                  </h3>
                  <dl className="space-y-2.5 text-[13px] leading-relaxed">
                    <div>
                      <dt className="text-xs font-bold text-slate-500 dark:text-slate-400">Causa técnica</dt>
                      <dd className="text-slate-700 dark:text-slate-200 mt-0.5">{item.technicalCause}</dd>
                    </div>
                    <div>
                      <dt className="text-xs font-bold text-slate-500 dark:text-slate-400">Como prevenir</dt>
                      <dd className="text-slate-700 dark:text-slate-200 mt-0.5">{item.preventionAndFix}</dd>
                    </div>
                  </dl>
                </div>

                <div className="pt-3 border-t border-slate-200 dark:border-blue-500/15 text-xs text-emerald-700 dark:text-emerald-300 leading-relaxed">
                  <span className="font-extrabold">Proteção no portal: </span>
                  <span className="text-emerald-800 dark:text-emerald-100/90">{item.portalAutoProtection}</span>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Section 4: Pre-Publish Checklist + Universal FFmpeg Reference */}
      <section aria-label="Checklist rápido e comando FFmpeg de referência" className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Interactive Checklist */}
        <div className="lg:col-span-6 bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 shadow-sm rounded-2xl p-6 flex flex-col justify-between gap-4">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-blue-500/15">
              <div>
                <h2 className="text-base font-black text-slate-900 dark:text-white">Checklist Antes de Publicar</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-0.5">
                  {completedChecklistCount}/{PRE_PUBLISH_CHECKLIST.length} verificados
                </p>
              </div>
              {completedChecklistCount > 0 && (
                <button
                  type="button"
                  onClick={handleResetChecklist}
                  className="text-xs font-bold text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white cursor-pointer"
                >
                  Limpar marcações
                </button>
              )}
            </div>

            <ul className="space-y-3">
              {PRE_PUBLISH_CHECKLIST.map((item) => {
                const checked = Boolean(checkedMap[item.id]);
                return (
                  <li key={item.id}>
                    <label className="flex items-start gap-3 cursor-pointer group">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => handleToggleChecklist(item.id)}
                        className="w-4 h-4 mt-1 rounded accent-emerald-500 cursor-pointer shrink-0"
                      />
                      <span className="space-y-0.5">
                        <span
                          className={`block text-sm font-bold transition-colors ${
                            checked ? 'text-emerald-600 dark:text-emerald-300 line-through' : 'text-slate-900 dark:text-white group-hover:text-[#1877f2] dark:group-hover:text-sky-200'
                          }`}
                        >
                          {item.title}
                        </span>
                        <span className="block text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                          {item.detail}
                        </span>
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>

        {/* Universal FFmpeg Reference Command */}
        <div className="lg:col-span-6 bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 shadow-sm rounded-2xl p-6 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-blue-500/15">
              <div>
                <h2 className="text-base font-black text-slate-900 dark:text-white">
                  Comando FFmpeg Universal (Editores Externos)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Mesmo perfil técnico aplicado na rota local de finalização MP4 do portal
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleCopyCommand()}
                className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-[#071024] dark:hover:bg-[#12234a] border border-slate-200 dark:border-blue-500/30 text-xs font-bold text-[#1877f2] hover:text-blue-900 dark:text-sky-300 dark:hover:text-white inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                {copiedCmd ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> Copiado
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" /> Copiar comando
                  </>
                )}
              </button>
            </div>

            <pre className="bg-slate-900 dark:bg-[#050c1d] border border-slate-700 dark:border-blue-500/20 rounded-xl p-4 text-xs font-mono text-sky-100 overflow-x-auto leading-relaxed">
              <code>{UNIVERSAL_FFMPEG_COMMAND}</code>
            </pre>
          </div>

          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Use este comando caso a revenda receba vídeos brutos de câmera/celular fora do Estúdio e
            queira normalizar para Facebook, Instagram Reels e WhatsApp em uma única passagem.
          </p>
        </div>
      </section>
    </div>
  );
};
