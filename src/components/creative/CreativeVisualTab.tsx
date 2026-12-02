import React, { useState } from 'react';
import { Check, Upload, ChevronDown, ChevronUp, SlidersHorizontal } from 'lucide-react';
import {
  CREATIVE_THEMES,
  CREATIVE_ACCENT_SWATCHES,
  CREATIVE_STAGE_LAYOUT_MODES,
  CREATIVE_BRAND_ICON_OPTIONS,
  CREATIVE_BUILTIN_FONTS,
  REELS_ASPECT_FILL_MODES,
  type CreativeThemeId,
  type CreativeStudioConfig,
  type CreativeDraggableElementId,
} from '../../utils/socialCreativeStudio';
import { compressTransparentImageFileToDataUrl } from '../../utils/memoryOptimization';
import { TruckVisibilityControls } from './TruckVisibilityControls';
import { ThemeMiniPreviewSwatch } from './CreativeTypes';

export interface CreativeVisualTabProps {
  config: CreativeStudioConfig;
  onSelectTheme: (themeId: CreativeThemeId) => void;
  onUpdateConfig: (patch: Partial<CreativeStudioConfig>) => void;
  onSelectCanvasElement: (elementId: CreativeDraggableElementId) => void;
}

export const CreativeVisualTab: React.FC<CreativeVisualTabProps> = ({
  config,
  onSelectTheme,
  onUpdateConfig,
  onSelectCanvasElement,
}) => {
  const [showAdvancedOptions, setShowAdvancedOptions] = useState(false);

  return (
    <div className="space-y-3">
      {/* 1. Theme Selection (Minimalist Premium 2x2 Grid) */}
      <div className="space-y-1">
        <span className="text-[11px] font-extrabold text-slate-800 dark:text-slate-200 block">
          Estilo Minimalista
        </span>
        <div className="grid grid-cols-2 gap-1.5">
          {CREATIVE_THEMES.map((theme) => {
            const selected = config.theme === theme.id;
            return (
              <button
                key={theme.id}
                type="button"
                data-testid={`studio-theme-${theme.id}`}
                onClick={() => onSelectTheme(theme.id)}
                className={`w-full text-left p-1.5 rounded-lg border flex items-center justify-between gap-1.5 transition-colors cursor-pointer ${
                  selected
                    ? 'border-[#1877f2] bg-blue-50/80 dark:bg-blue-500/15'
                    : 'border-slate-200 dark:border-blue-500/20 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <ThemeMiniPreviewSwatch themeId={theme.id} accent={theme.defaultAccent} />
                  <span className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                    {theme.label}
                  </span>
                </div>
                {selected && (
                  <Check className="w-3.5 h-3.5 text-[#1877f2] dark:text-[#38bdf8] shrink-0" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. Truck Visibility Controls */}
      <TruckVisibilityControls
        visibilityMode={config.visibilityMode || 'equilibrado'}
        photoEnhancement={config.photoEnhancement || 'natural'}
        attentionBadge={config.attentionBadge || 'none'}
        onChangeVisibilityMode={(visibilityMode) => onUpdateConfig({ visibilityMode })}
        onChangePhotoEnhancement={(photoEnhancement) => onUpdateConfig({ photoEnhancement })}
        onChangeAttentionBadge={(attentionBadge) => onUpdateConfig({ attentionBadge })}
      />

      {/* 3. Accents, Toggles & Brand Info */}
      <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-blue-500/20">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Accent Swatches */}
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] font-bold text-slate-600 dark:text-slate-300">Destaque:</span>
            <div className="flex items-center gap-1">
              {CREATIVE_ACCENT_SWATCHES.map((swatch) => {
                const active = config.accentColor.toLowerCase() === swatch.hex.toLowerCase();
                return (
                  <button
                    key={swatch.hex}
                    type="button"
                    onClick={() => onUpdateConfig({ accentColor: swatch.hex })}
                    title={swatch.label}
                    aria-label={`Cor ${swatch.label}`}
                    className={`w-5 h-5 rounded-full transition-transform cursor-pointer flex items-center justify-center ${
                      active ? 'scale-125 ring-2 ring-slate-900 dark:ring-white ring-offset-1' : 'hover:scale-110'
                    }`}
                    style={{ backgroundColor: swatch.hex }}
                  />
                );
              })}
            </div>
          </div>

          {/* Element Toggles */}
          <div className="flex items-center gap-1">
            {(
              [
                { key: 'showPrice', label: 'Preço' },
                { key: 'showQrCode', label: 'QR' },
              ] as const
            ).map((item) => {
              const checked = config[item.key];
              return (
                <button
                  key={item.key}
                  type="button"
                  aria-pressed={checked}
                  onClick={() => onUpdateConfig({ [item.key]: !checked })}
                  className={`px-2 py-0.5 rounded text-[10px] font-bold border transition-colors cursor-pointer ${
                    checked
                      ? 'bg-slate-900 dark:bg-[#1877f2] text-white border-slate-900 dark:border-[#1877f2]'
                      : 'bg-slate-50 dark:bg-[#050c1d] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-blue-500/20'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Brand Name & WhatsApp */}
        <div className="grid grid-cols-2 gap-2">
          <input
            id="studio-brand-name"
            type="text"
            maxLength={36}
            placeholder="Nome da Loja"
            value={config.brandName}
            onChange={(e) => onUpdateConfig({ brandName: e.target.value })}
            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/30 text-xs font-bold text-slate-900 dark:text-white"
          />
          <input
            id="studio-whatsapp"
            type="text"
            maxLength={24}
            placeholder="WhatsApp da Arte"
            value={config.whatsapp}
            onChange={(e) => onUpdateConfig({ whatsapp: e.target.value })}
            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/30 text-xs font-bold text-slate-900 dark:text-white tabular-nums"
          />
        </div>
      </div>

      {/* 4. Tipografia, Tela Limpa, Proporção e Selos */}
      <div className="pt-2 border-t border-slate-200 dark:border-blue-500/20 space-y-2">
        <button
          type="button"
          data-testid="studio-toggle-advanced-3d"
          aria-expanded={showAdvancedOptions}
          onClick={() => setShowAdvancedOptions((prev) => !prev)}
          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-blue-500/25 bg-slate-50 dark:bg-[#050c1d] hover:bg-slate-100 dark:hover:bg-white/5 text-slate-700 dark:text-slate-200 text-[11px] font-extrabold flex items-center justify-between gap-2 transition-colors cursor-pointer"
        >
          <span className="inline-flex items-center gap-1.5">
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#1877f2] dark:text-[#38bdf8]" />
            <span>Tipografia, Tela Limpa e Selos</span>
          </span>
          {showAdvancedOptions ? (
            <ChevronUp className="w-3.5 h-3.5 shrink-0" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5 shrink-0" />
          )}
        </button>

        {showAdvancedOptions && (
          <div className="space-y-2 p-2 rounded-lg bg-slate-50/70 dark:bg-[#050c1d]/70 border border-slate-200 dark:border-blue-500/20">
            {config.theme !== 'estudio-livre' && (
              <p className="text-[10px] leading-snug text-slate-500 dark:text-slate-400">
                Para arrastar título, preço e selo livremente na arte, selecione{' '}
                <strong className="text-slate-700 dark:text-slate-200">Estúdio Livre</strong>.
              </p>
            )}

            {/* Palco / Tela Limpa */}
            <div className="grid grid-cols-3 gap-1">
              {CREATIVE_STAGE_LAYOUT_MODES.map((mode) => {
                const active = (config.stageLayoutMode || 'foco-caminhao-3d') === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    data-testid={`stage-mode-${mode.id}`}
                    onClick={() => onUpdateConfig({ stageLayoutMode: mode.id })}
                    className={`py-1 px-1.5 rounded-md border text-[10px] font-extrabold transition-colors cursor-pointer text-center truncate ${
                      active
                        ? 'bg-slate-900 dark:bg-[#1877f2] text-white border-slate-900 dark:border-[#1877f2]'
                        : 'bg-white dark:bg-[#0b162f] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-blue-500/20'
                    }`}
                  >
                    {mode.label}
                  </button>
                );
              })}
            </div>

            {/* Fonte Editorial */}
            <div>
              <select
                aria-label="Fonte do Criativo"
                value={config.customFontFamily || CREATIVE_BUILTIN_FONTS[0].family}
                onChange={(e) => onUpdateConfig({ customFontFamily: e.target.value })}
                className="w-full px-2 py-1 rounded-md bg-white dark:bg-[#0b162f] border border-slate-300 dark:border-blue-500/30 text-[10px] font-bold text-slate-900 dark:text-white"
              >
                {CREATIVE_BUILTIN_FONTS.map((f) => (
                  <option key={f.id} value={f.family}>
                    Fonte: {f.label}
                  </option>
                ))}
              </select>
            </div>

            {/* 9:16 Aspect Fill Mode */}
            <div data-testid="studio-aspect-fill-3d-panel" className="space-y-1">
              <div className="grid grid-cols-3 gap-1">
                {REELS_ASPECT_FILL_MODES.map((mode) => {
                  const active = (config.reelsAspectFillMode || 'depth-3d-smart') === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      data-testid={`aspect-fill-mode-${mode.id}`}
                      onClick={() => onUpdateConfig({ reelsAspectFillMode: mode.id })}
                      className={`py-1 px-1 rounded-md border text-[10px] font-extrabold transition-colors cursor-pointer text-center truncate ${
                        active
                          ? 'border-[#1877f2] bg-blue-50 dark:bg-[#1877f2]/20 text-[#1877f2] dark:text-white'
                          : 'border-slate-200 dark:border-blue-500/20 bg-white dark:bg-[#0b162f] text-slate-600 dark:text-slate-300'
                      }`}
                      title={mode.label}
                    >
                      {mode.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Ícone da Marca + Selo PNG */}
            <div className="grid grid-cols-2 gap-1.5 pt-0.5">
              <select
                aria-label="Selecionar ícone de marca"
                value={config.brandIconOverride || 'auto'}
                onChange={(e) =>
                  onUpdateConfig({
                    brandIconOverride: e.target.value as CreativeStudioConfig['brandIconOverride'],
                  })
                }
                className="py-1 px-1.5 rounded-md border border-slate-200 dark:border-blue-500/25 bg-white dark:bg-[#0b162f] text-[10px] font-bold text-slate-700 dark:text-slate-200 truncate cursor-pointer"
              >
                {CREATIVE_BRAND_ICON_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>

              <label className="py-1 px-1.5 rounded-md border border-slate-200 dark:border-blue-500/25 bg-white dark:bg-[#0b162f] text-[10px] font-extrabold text-slate-700 dark:text-slate-200 flex items-center justify-center gap-1 cursor-pointer hover:bg-slate-50 dark:hover:bg-white/5 truncate">
                <Upload className="w-3 h-3 text-emerald-500 shrink-0" />
                <span className="truncate">
                  {config.customStickerDataUrl ? 'Selo OK' : 'Subir Selo PNG'}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (!file || !file.type.startsWith('image/')) return;
                    const compressed = await compressTransparentImageFileToDataUrl(file, 720);
                    if (compressed) {
                      onUpdateConfig({ customStickerDataUrl: compressed });
                    }
                  }}
                />
              </label>
            </div>
          </div>
        )}
      </div>

      {/* 5. Direct Canvas Custom Overlay Note */}
      <div
        data-testid="studio-all-texts-editor-panel"
        className="pt-2 border-t border-slate-200 dark:border-blue-500/20"
      >
        <input
          id="studio-custom-overlay-text"
          data-testid="studio-custom-overlay-text-input"
          type="text"
          maxLength={48}
          value={config.customOverlayText || ''}
          onChange={(e) => {
            const val = e.target.value;
            onSelectCanvasElement('customText');
            onUpdateConfig({
              customOverlayText: val,
              selectedElementId: val.trim() ? 'customText' : config.selectedElementId,
            });
          }}
          placeholder="Frase livre na arte (opcional, arraste no canvas)..."
          className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/30 text-xs font-bold text-slate-900 dark:text-white"
        />
      </div>
    </div>
  );
};
