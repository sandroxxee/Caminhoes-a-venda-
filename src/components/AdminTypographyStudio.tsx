import React, { useEffect, useState } from 'react';
import {
  Type,
  Sparkles,
  Plus,
  Trash2,
  Download,
  Check,
  Move,
  Sliders,
  Wand2,
} from 'lucide-react';
import {
  HERO_FONT_CATALOG,
  HERO_TYPOGRAPHY_PRESETS,
  ensureHeroFontsLoaded,
  getHeroFontFamily,
  type HeroColorTheme,
  type HeroFontId,
  type HeroRibbonTheme,
  type HeroTextLayer,
  type HeroTypographyConfig,
  type HeroTypographyPreset,
} from '../utils/heroTypography';
import type { SiteSettings } from '../utils/siteAppearance';
import { HeroCoverComposition, exportHeroCoverToPng } from './HeroCoverComposition';

interface AdminTypographyStudioProps {
  form: SiteSettings;
  saving: boolean;
  onChangeForm: (next: SiteSettings) => void;
  onSaveAndPublish: (next: SiteSettings) => Promise<void>;
  onNotify: (msg: string, type: 'success' | 'info' | 'warning' | 'error') => void;
}

const HEADLINE_COLOR_OPTIONS: Array<{ value: HeroColorTheme; label: string; swatch: string }> = [
  { value: 'electric-blue', label: 'Branco + Azul Elétrico', swatch: '#38bdf8' },
  { value: 'gold', label: 'Branco + Dourado', swatch: '#facc15' },
  { value: 'chrome-blue', label: 'Prata + Azul', swatch: '#60a5fa' },
  { value: 'fire-amber', label: 'Branco + Laranja Fogo', swatch: '#fb923c' },
  { value: 'pure-white', label: 'Branco Puro', swatch: '#ffffff' },
];

const RIBBON_THEME_OPTIONS: Array<{ value: HeroRibbonTheme; label: string; swatch: string }> = [
  { value: 'blue-glow', label: 'Azul Portal', swatch: '#0284c7' },
  { value: 'gold-dark', label: 'Dourado Premium', swatch: '#d97706' },
  { value: 'emerald', label: 'Verde Esmeralda', swatch: '#059669' },
];

const QUICK_LAYER_COLORS = ['#38bdf8', '#facc15', '#ffffff', '#fb923c', '#4ade80', '#f43f5e'];

export const AdminTypographyStudio: React.FC<AdminTypographyStudioProps> = ({
  form,
  saving,
  onChangeForm,
  onSaveAndPublish,
  onNotify,
}) => {
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(
    form.heroTypography.customLayers[0]?.id || null
  );
  const [exportingPng, setExportingPng] = useState(false);

  const typo = form.heroTypography;

  // Load all catalog fonts inside the Admin Studio so every font card displays its real typeface!
  useEffect(() => {
    ensureHeroFontsLoaded(HERO_FONT_CATALOG.map((f) => f.id));
  }, []);

  const updateTypo = (patch: Partial<HeroTypographyConfig>) => {
    const nextTypo: HeroTypographyConfig = { ...typo, ...patch };
    onChangeForm({ ...form, heroTypography: nextTypo });
  };

  const handleApplyPreset = async (preset: HeroTypographyPreset) => {
    const installedSet = new Set<HeroFontId>(typo.installedFontIds);
    if (preset.typography.headlineFontId) installedSet.add(preset.typography.headlineFontId);
    if (preset.typography.calloutFontId) installedSet.add(preset.typography.calloutFontId);

    const nextForm: SiteSettings = {
      ...form,
      heroTitleTop: preset.heroTitleTop,
      heroTitleHighlight: preset.heroTitleHighlight,
      heroTitleBottom: preset.heroTitleBottom,
      heroTypography: {
        ...typo,
        ...preset.typography,
        installedFontIds: Array.from(installedSet),
      },
    };
    onChangeForm(nextForm);
    await onSaveAndPublish(nextForm);
  };

  const handleInstallFont = (fontId: HeroFontId, applyTo?: 'headline' | 'callout') => {
    const installedSet = new Set<HeroFontId>(typo.installedFontIds);
    installedSet.add(fontId);
    const patch: Partial<HeroTypographyConfig> = {
      installedFontIds: Array.from(installedSet),
    };
    if (applyTo === 'headline') patch.headlineFontId = fontId;
    if (applyTo === 'callout') {
      patch.calloutFontId = fontId;
      patch.calloutEnabled = true;
    }
    updateTypo(patch);
    onNotify(
      applyTo === 'headline'
        ? 'Fonte instalada e aplicada no Título Principal!'
        : applyTo === 'callout'
          ? 'Fonte Brush instalada e aplicada na Chamada!'
          : 'Fonte instalada na biblioteca do portal!',
      'success'
    );
  };

  const handleAddCustomLayer = () => {
    if (typo.customLayers.length >= 6) {
      onNotify('Limite máximo de 6 textos livres sobre a capa atingido.', 'warning');
      return;
    }
    const newLayer: HeroTextLayer = {
      id: `texto-${Date.now().toString(36)}`,
      text: 'Oferta Especial!',
      fontId: 'kaushan-script',
      color: '#38bdf8',
      sizePx: 34,
      xPercent: 52,
      yPercent: 24 + typo.customLayers.length * 10,
      tiltDeg: -5,
      italic: false,
      uppercase: false,
      stroke: true,
      swoosh: true,
    };
    const installedSet = new Set<HeroFontId>(typo.installedFontIds);
    installedSet.add(newLayer.fontId);
    updateTypo({
      installedFontIds: Array.from(installedSet),
      customLayers: [...typo.customLayers, newLayer],
    });
    setSelectedLayerId(newLayer.id);
  };

  const handleUpdateLayer = (layerId: string, patch: Partial<HeroTextLayer>) => {
    const installedSet = new Set<HeroFontId>(typo.installedFontIds);
    if (patch.fontId) installedSet.add(patch.fontId);
    updateTypo({
      installedFontIds: Array.from(installedSet),
      customLayers: typo.customLayers.map((l) => (l.id === layerId ? { ...l, ...patch } : l)),
    });
  };

  const handleMoveLayer = (layerId: string, xPercent: number, yPercent: number) => {
    handleUpdateLayer(layerId, { xPercent, yPercent });
  };

  const handleDeleteLayer = (layerId: string) => {
    const remaining = typo.customLayers.filter((l) => l.id !== layerId);
    updateTypo({ customLayers: remaining });
    if (selectedLayerId === layerId) {
      setSelectedLayerId(remaining[0]?.id || null);
    }
  };

  const handleDownloadPng = async () => {
    if (exportingPng) return;
    setExportingPng(true);
    try {
      const ok = await exportHeroCoverToPng(form);
      if (ok) {
        onNotify('Arte da capa exportada em PNG (1600×720)!', 'success');
      } else {
        onNotify(
          'Não foi possível exportar PNG devido a bloqueio CORS da imagem externa. Use upload direto ou capa do portal.',
          'warning'
        );
      }
    } finally {
      setExportingPng(false);
    }
  };

  const selectedLayer = typo.customLayers.find((l) => l.id === selectedLayerId) || null;
  const installedFonts = HERO_FONT_CATALOG.filter((f) => typo.installedFontIds.includes(f.id));

  return (
    <div className="space-y-6">
      {/* 1. LIVE INTERACTIVE STUDIO PREVIEW */}
      <div className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 rounded-3xl overflow-hidden shadow-sm">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-blue-500/20 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Type className="w-4 h-4 text-[#1877f2]" />
            <span className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-200">
              Estúdio Ao Vivo — Escreva e Arraste Textos Sobre a Foto
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleAddCustomLayer}
              className="px-3.5 py-1.5 rounded-xl bg-[#08142c] dark:bg-[#1877f2] text-white text-xs font-bold flex items-center gap-1.5 hover:opacity-90 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Adicionar Texto na Foto
            </button>
            <button
              type="button"
              disabled={exportingPng}
              onClick={() => void handleDownloadPng()}
              className="px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-blue-500/30 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-blue-950/50 flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <Download className="w-3.5 h-3.5" />
              {exportingPng ? 'Gerando PNG...' : 'Baixar Arte (PNG)'}
            </button>
          </div>
        </div>

        <HeroCoverComposition
          settings={form}
          previewMode
          interactive
          selectedLayerId={selectedLayerId}
          onSelectLayer={setSelectedLayerId}
          onMoveLayer={handleMoveLayer}
        >
          <p className="text-xs sm:text-sm text-white/95 font-bold max-w-md leading-snug">
            {form.heroSubtitle}
          </p>
        </HeroCoverComposition>

        {typo.customLayers.length > 0 && (
          <div className="px-5 py-2.5 bg-slate-50 dark:bg-[#060f24] border-t border-slate-200 dark:border-blue-500/20 text-[11px] font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-2">
            <Move className="w-3.5 h-3.5 text-[#1877f2] shrink-0" />
            <span>
              Dica: clique e arraste qualquer texto livre diretamente em cima da foto acima para posicionar exatamente onde quiser.
            </span>
          </div>
        )}
      </div>

      {/* 2. ONE-CLICK PRO STYLE PRESETS */}
      <div className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 rounded-3xl p-6 space-y-4 shadow-sm">
        <div>
          <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Wand2 className="w-4 h-4 text-amber-500" /> Estilos Tipográficos Prontos (1 Clique)
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Aplique instantaneamente o visual automotivo + letra Brush + faixa diagonal da sua imagem de referência e personalize os textos depois.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {HERO_TYPOGRAPHY_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              disabled={saving}
              onClick={() => void handleApplyPreset(preset)}
              className="text-left rounded-2xl p-4 border border-slate-200 dark:border-blue-500/25 bg-slate-50/70 dark:bg-[#060f24] hover:border-[#1877f2] hover:bg-blue-50/40 dark:hover:bg-blue-950/40 transition flex flex-col justify-between gap-2.5 cursor-pointer disabled:opacity-60"
            >
              <div className="space-y-1">
                <div className="text-xs font-black text-slate-900 dark:text-white">
                  {preset.label}
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                  {preset.description}
                </p>
              </div>
              <div className="text-[11px] font-extrabold text-[#1877f2] dark:text-[#38bdf8]">
                Aplicar e publicar →
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* 3. HEADLINE + BRUSH CALLOUT + DIAGONAL RIBBON CONTROLS */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left: Main Headline Typography Controls */}
        <div className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 rounded-3xl p-6 space-y-4 shadow-sm">
          <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Sliders className="w-4 h-4 text-[#1877f2]" /> Estilo do Título Principal (Esquerda)
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                Fonte do Título
              </label>
              <select
                value={typo.headlineFontId}
                onChange={(e) => updateTypo({ headlineFontId: e.target.value as HeroFontId })}
                className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 rounded-xl px-3 py-2.5 text-xs text-slate-900 dark:text-white"
              >
                {installedFonts.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name} ({f.categoryLabel})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                Tema de Cor do Título
              </label>
              <select
                value={typo.headlineColorTheme}
                onChange={(e) =>
                  updateTypo({ headlineColorTheme: e.target.value as HeroColorTheme })
                }
                className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 rounded-xl px-3 py-2.5 text-xs text-slate-900 dark:text-white"
              >
                {HEADLINE_COLOR_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <div className="flex justify-between text-[11px] font-bold text-slate-700 dark:text-slate-300">
                <span>Tamanho da Letra</span>
                <span className="text-[#1877f2]">{typo.headlineScale}%</span>
              </div>
              <input
                type="range"
                min={75}
                max={130}
                value={typo.headlineScale}
                onChange={(e) => updateTypo({ headlineScale: Number(e.target.value) })}
                className="w-full accent-[#1877f2] cursor-pointer"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-[11px] font-bold text-slate-700 dark:text-slate-300">
                <span>Inclinação Dinâmica</span>
                <span className="text-[#1877f2]">{typo.headlineTiltDeg}°</span>
              </div>
              <input
                type="range"
                min={-10}
                max={10}
                value={typo.headlineTiltDeg}
                onChange={(e) => updateTypo({ headlineTiltDeg: Number(e.target.value) })}
                className="w-full accent-[#1877f2] cursor-pointer"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-3 pt-1">
            <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={typo.headlineItalic}
                onChange={(e) => updateTypo({ headlineItalic: e.target.checked })}
              />
              Itálico
            </label>
            <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={typo.headlineUppercase}
                onChange={(e) => updateTypo({ headlineUppercase: e.target.checked })}
              />
              MAIÚSCULAS
            </label>
            <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={typo.headlineStroke}
                onChange={(e) => updateTypo({ headlineStroke: e.target.checked })}
              />
              Contorno 3D Escuro
            </label>
            <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={typo.headlineSwoosh}
                onChange={(e) => updateTypo({ headlineSwoosh: e.target.checked })}
              />
              Traço Luminoso (Swoosh)
            </label>
          </div>
        </div>

        {/* Right: Brush Callout + Diagonal Ribbon */}
        <div className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 rounded-3xl p-6 space-y-5 shadow-sm">
          {/* Top-right Brush Callout */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                Chamada Manuscrita / Brush (Topo Direito)
              </h3>
              <label className="flex items-center gap-2 text-xs font-bold text-[#1877f2] cursor-pointer">
                <input
                  type="checkbox"
                  checked={typo.calloutEnabled}
                  onChange={(e) => updateTypo({ calloutEnabled: e.target.checked })}
                />
                Exibir na Capa
              </label>
            </div>

            {typo.calloutEnabled && (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    maxLength={50}
                    value={typo.calloutLine1}
                    onChange={(e) => updateTypo({ calloutLine1: e.target.value })}
                    placeholder="Seu próximo caminhão"
                    className="bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                  <input
                    type="text"
                    maxLength={50}
                    value={typo.calloutLine2}
                    onChange={(e) => updateTypo({ calloutLine2: e.target.value })}
                    placeholder="está aqui!"
                    className="bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <select
                    value={typo.calloutFontId}
                    onChange={(e) => updateTypo({ calloutFontId: e.target.value as HeroFontId })}
                    className="bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                  >
                    {installedFonts.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={typo.calloutColorTheme}
                    onChange={(e) =>
                      updateTypo({
                        calloutColorTheme: e.target.value as 'electric-blue' | 'gold' | 'pure-white',
                      })
                    }
                    className="bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="electric-blue">Azul Ciano</option>
                    <option value="gold">Dourado</option>
                    <option value="pure-white">Branco</option>
                  </select>
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer px-2">
                    <input
                      type="checkbox"
                      checked={typo.calloutSwoosh}
                      onChange={(e) => updateTypo({ calloutSwoosh: e.target.checked })}
                    />
                    Arco Branco
                  </label>
                </div>
              </div>
            )}
          </div>

          <hr className="border-slate-200 dark:border-blue-500/20" />

          {/* Bottom-right Diagonal Ribbon */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                Faixa Diagonal (Canto Inferior Direito)
              </h3>
              <label className="flex items-center gap-2 text-xs font-bold text-[#1877f2] cursor-pointer">
                <input
                  type="checkbox"
                  checked={typo.ribbonEnabled}
                  onChange={(e) => updateTypo({ ribbonEnabled: e.target.checked })}
                />
                Exibir na Capa
              </label>
            </div>

            {typo.ribbonEnabled && (
              <div className="space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    maxLength={45}
                    value={typo.ribbonLine1}
                    onChange={(e) => updateTypo({ ribbonLine1: e.target.value })}
                    placeholder="As melhores ofertas,"
                    className="bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                  <input
                    type="text"
                    maxLength={45}
                    value={typo.ribbonLine2}
                    onChange={(e) => updateTypo({ ribbonLine2: e.target.value })}
                    placeholder="em um só lugar!"
                    className="bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  {RIBBON_THEME_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => updateTypo({ ribbonTheme: opt.value })}
                      className={`px-3 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1.5 border cursor-pointer ${
                        typo.ribbonTheme === opt.value
                          ? 'border-[#1877f2] bg-blue-50 dark:bg-blue-950/50 text-slate-900 dark:text-white'
                          : 'border-slate-200 dark:border-blue-500/20 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <span
                        className="w-3 h-3 rounded-full inline-block"
                        style={{ backgroundColor: opt.swatch }}
                      />
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 4. CUSTOM DRAGGABLE TEXT LAYERS INSPECTOR */}
      {typo.customLayers.length > 0 && (
        <div className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 rounded-3xl p-6 space-y-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-black text-slate-900 dark:text-white">
              Textos Livres na Foto ({typo.customLayers.length}/6)
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {typo.customLayers.map((layer, idx) => (
                <button
                  key={layer.id}
                  type="button"
                  onClick={() => setSelectedLayerId(layer.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                    selectedLayerId === layer.id
                      ? 'bg-[#1877f2] text-white'
                      : 'bg-slate-100 dark:bg-[#060f24] text-slate-700 dark:text-slate-300'
                  }`}
                >
                  #{idx + 1}: {layer.text.slice(0, 18)}
                </button>
              ))}
            </div>
          </div>

          {selectedLayer && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5 pt-2">
              <div className="space-y-1 md:col-span-2">
                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  Texto na Foto
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={selectedLayer.text}
                  onChange={(e) => handleUpdateLayer(selectedLayer.id, { text: e.target.value })}
                  className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  Fonte
                </label>
                <select
                  value={selectedLayer.fontId}
                  onChange={(e) =>
                    handleUpdateLayer(selectedLayer.id, { fontId: e.target.value as HeroFontId })
                  }
                  className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                >
                  {installedFonts.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  Cor da Letra
                </label>
                <div className="flex items-center gap-1.5">
                  {QUICK_LAYER_COLORS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => handleUpdateLayer(selectedLayer.id, { color: hex })}
                      className={`w-6 h-6 rounded-full border-2 cursor-pointer ${
                        selectedLayer.color.toLowerCase() === hex
                          ? 'border-[#1877f2] scale-110'
                          : 'border-slate-300 dark:border-slate-600'
                      }`}
                      style={{ backgroundColor: hex }}
                      aria-label={`Cor ${hex}`}
                    />
                  ))}
                  <input
                    type="color"
                    value={selectedLayer.color}
                    onChange={(e) => handleUpdateLayer(selectedLayer.id, { color: e.target.value })}
                    className="w-7 h-7 rounded cursor-pointer bg-transparent"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  <span>Tamanho</span>
                  <span>{selectedLayer.sizePx}px</span>
                </div>
                <input
                  type="range"
                  min={16}
                  max={72}
                  value={selectedLayer.sizePx}
                  onChange={(e) =>
                    handleUpdateLayer(selectedLayer.id, { sizePx: Number(e.target.value) })
                  }
                  className="w-full accent-[#1877f2]"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  <span>Inclinação</span>
                  <span>{selectedLayer.tiltDeg}°</span>
                </div>
                <input
                  type="range"
                  min={-20}
                  max={20}
                  value={selectedLayer.tiltDeg}
                  onChange={(e) =>
                    handleUpdateLayer(selectedLayer.id, { tiltDeg: Number(e.target.value) })
                  }
                  className="w-full accent-[#1877f2]"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  <span>Posição Horizontal (X)</span>
                  <span>{selectedLayer.xPercent}%</span>
                </div>
                <input
                  type="range"
                  min={4}
                  max={92}
                  value={selectedLayer.xPercent}
                  onChange={(e) =>
                    handleUpdateLayer(selectedLayer.id, { xPercent: Number(e.target.value) })
                  }
                  className="w-full accent-[#1877f2]"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  <span>Posição Vertical (Y)</span>
                  <span>{selectedLayer.yPercent}%</span>
                </div>
                <input
                  type="range"
                  min={6}
                  max={90}
                  value={selectedLayer.yPercent}
                  onChange={(e) =>
                    handleUpdateLayer(selectedLayer.id, { yPercent: Number(e.target.value) })
                  }
                  className="w-full accent-[#1877f2]"
                />
              </div>

              <div className="md:col-span-2 lg:col-span-4 flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex flex-wrap gap-3">
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedLayer.italic}
                      onChange={(e) =>
                        handleUpdateLayer(selectedLayer.id, { italic: e.target.checked })
                      }
                    />
                    Itálico
                  </label>
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedLayer.uppercase}
                      onChange={(e) =>
                        handleUpdateLayer(selectedLayer.id, { uppercase: e.target.checked })
                      }
                    />
                    MAIÚSCULAS
                  </label>
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedLayer.stroke}
                      onChange={(e) =>
                        handleUpdateLayer(selectedLayer.id, { stroke: e.target.checked })
                      }
                    />
                    Contorno 3D
                  </label>
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedLayer.swoosh}
                      onChange={(e) =>
                        handleUpdateLayer(selectedLayer.id, { swoosh: e.target.checked })
                      }
                    />
                    Swoosh Embaixo
                  </label>
                </div>

                <button
                  type="button"
                  onClick={() => handleDeleteLayer(selectedLayer.id)}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Remover Texto
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 5. INSTALLABLE GOOGLE FONTS LIBRARY */}
      <div className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 rounded-3xl p-6 space-y-4 shadow-sm">
        <div>
          <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-500" /> Biblioteca de Fontes Instaláveis (Google Fonts)
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Instale e aplique fontes automotivas pesadas, manuscritas Brush e futuristas sem precisar baixar arquivos nem recompilar o site.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {HERO_FONT_CATALOG.map((font) => {
            const isInstalled = typo.installedFontIds.includes(font.id);
            const isHeadline = typo.headlineFontId === font.id;
            const isCallout = typo.calloutEnabled && typo.calloutFontId === font.id;
            return (
              <div
                key={font.id}
                className={`rounded-2xl p-4 border transition flex flex-col justify-between gap-3 ${
                  isHeadline || isCallout
                    ? 'border-[#1877f2] bg-blue-50/40 dark:bg-blue-950/30'
                    : 'border-slate-200 dark:border-blue-500/20 bg-slate-50/60 dark:bg-[#060f24]'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-bold text-slate-500 dark:text-slate-400">
                      {font.categoryLabel}
                    </span>
                    {isInstalled && (
                      <span className="font-extrabold text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                        <Check className="w-3 h-3" /> Instalada
                      </span>
                    )}
                  </div>

                  <div
                    className="text-xl text-slate-900 dark:text-white leading-tight truncate py-1"
                    style={{ fontFamily: getHeroFontFamily(font.id) }}
                  >
                    {font.sampleText}
                  </div>

                  <div className="text-xs font-extrabold text-slate-800 dark:text-slate-100">
                    {font.name}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                    {font.description}
                  </p>
                </div>

                <div className="flex flex-wrap gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() => handleInstallFont(font.id, 'headline')}
                    className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold cursor-pointer ${
                      isHeadline
                        ? 'bg-[#1877f2] text-white'
                        : 'bg-[#08142c] dark:bg-blue-900/60 text-white hover:opacity-90'
                    }`}
                  >
                    {isHeadline ? 'No Título' : 'Usar no Título'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleInstallFont(font.id, 'callout')}
                    className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold cursor-pointer ${
                      isCallout
                        ? 'bg-sky-600 text-white'
                        : 'border border-slate-300 dark:border-blue-500/30 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-blue-950/50'
                    }`}
                  >
                    {isCallout ? 'Na Chamada' : 'Usar na Chamada'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
