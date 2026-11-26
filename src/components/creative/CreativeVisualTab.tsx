import React, { useState } from 'react';
import { Check, Upload, Type as TypeIcon, ChevronDown, ChevronUp } from 'lucide-react';
import {
  CREATIVE_THEMES,
  CREATIVE_ACCENT_SWATCHES,
  CREATIVE_STAGE_LAYOUT_MODES,
  CREATIVE_BRAND_ICON_OPTIONS,
  CREATIVE_BUILTIN_FONTS,
  CREATIVE_TEXT_3D_STYLES,
  CREATIVE_CTA_BUTTON_STYLES,
  CREATIVE_BALLOON_STYLES,
  REELS_ASPECT_FILL_MODES,
  installCustomCreativeFont,
  type CreativeThemeId,
  type CreativeStudioConfig,
  type CreativeDraggableElementId,
} from '../../utils/socialCreativeStudio';
import { TruckVisibilityControls } from './TruckVisibilityControls';
import { ThemeMiniPreviewSwatch } from './CreativeTypes';

export interface CreativeVisualTabProps {
  config: CreativeStudioConfig;
  showAllCanvasTextEditors: boolean;
  onSelectTheme: (themeId: CreativeThemeId) => void;
  onUpdateConfig: (patch: Partial<CreativeStudioConfig>) => void;
  onSetSinglePhotoArtMode: () => void;
  onSetMultiPhotoArtMode: () => void;
  onToggleShowAllCanvasTextEditors: () => void;
  onSelectCanvasElement: (elementId: CreativeDraggableElementId) => void;
}

export const CreativeVisualTab: React.FC<CreativeVisualTabProps> = ({
  config,
  showAllCanvasTextEditors,
  onSelectTheme,
  onUpdateConfig,
  onSetSinglePhotoArtMode,
  onSetMultiPhotoArtMode,
  onToggleShowAllCanvasTextEditors,
  onSelectCanvasElement,
}) => {
  const [showAdvancedTexts, setShowAdvancedTexts] = useState(false);

  return (
    <div className="space-y-3">
      {/* 1. Theme Selection (Compact 2x2 Grid) */}
      <div className="space-y-1">
        <span className="text-[11px] font-extrabold text-slate-800 dark:text-slate-200 block">
          Tema Visual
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
            <span className="text-[10px] font-bold text-slate-600 dark:text-slate-300">Cor:</span>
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
                { key: 'showMosaic', label: 'Mosaico' },
              ] as const
            ).map((item) => {
              const checked = config[item.key];
              return (
                <button
                  key={item.key}
                  type="button"
                  aria-pressed={checked}
                  onClick={() => {
                    if (item.key === 'showMosaic') {
                      if (checked) {
                        onSetSinglePhotoArtMode();
                      } else {
                        onSetMultiPhotoArtMode();
                      }
                      return;
                    }
                    onUpdateConfig({ [item.key]: !checked });
                  }}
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

      {/* 4. Estilo 3D, Tipografia e Proporção */}
      <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-blue-500/20">
        {/* Palco Mode Selector */}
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
                    : 'bg-slate-50 dark:bg-[#050c1d] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-blue-500/20'
                }`}
              >
                {mode.label}
              </button>
            );
          })}
        </div>

        {/* Font, 3D Style, Button & Balloon in 2x2 Grid */}
        <div className="grid grid-cols-2 gap-1.5">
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

          <div>
            <select
              aria-label="Efeito 3D das Letras"
              value={config.text3dStyle || 'cromado-3d'}
              onChange={(e) =>
                onUpdateConfig({ text3dStyle: e.target.value as CreativeStudioConfig['text3dStyle'] })
              }
              className="w-full px-2 py-1 rounded-md bg-white dark:bg-[#0b162f] border border-slate-300 dark:border-blue-500/30 text-[10px] font-bold text-slate-900 dark:text-white"
            >
              {CREATIVE_TEXT_3D_STYLES.map((st) => (
                <option key={st.id} value={st.id}>
                  Efeito: {st.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <select
              aria-label="Estilo do Botão WhatsApp"
              value={config.ctaButtonStyle || 'esmeralda-3d'}
              onChange={(e) =>
                onUpdateConfig({ ctaButtonStyle: e.target.value as CreativeStudioConfig['ctaButtonStyle'] })
              }
              className="w-full px-2 py-1 rounded-md bg-white dark:bg-[#0b162f] border border-slate-300 dark:border-blue-500/30 text-[10px] font-bold text-slate-900 dark:text-white"
            >
              {CREATIVE_CTA_BUTTON_STYLES.map((btn) => (
                <option key={btn.id} value={btn.id}>
                  Botão: {btn.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <select
              aria-label="Balão ou Selo Flutuante 3D"
              value={config.balloonStyle || 'nenhum'}
              onChange={(e) =>
                onUpdateConfig({
                  balloonStyle: e.target.value as CreativeStudioConfig['balloonStyle'],
                  balloonText: config.balloonText || 'ÚNICO DONO • REVISADO!',
                })
              }
              className="w-full px-2 py-1 rounded-md bg-white dark:bg-[#0b162f] border border-slate-300 dark:border-blue-500/30 text-[10px] font-bold text-slate-900 dark:text-white"
            >
              {CREATIVE_BALLOON_STYLES.map((bal) => (
                <option key={bal.id} value={bal.id}>
                  Balão: {bal.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* 9:16 Aspect Fill Mode (Compact Segmented Pills - ZERO Tutorial Bloat!) */}
        <div
          data-testid="studio-aspect-fill-3d-panel"
          className="space-y-1"
        >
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

        {/* 3 Upload Buttons in One Clean Line */}
        <div className="grid grid-cols-3 gap-1 pt-1">
          {/* Logo Loja */}
          <label className="py-1 px-1.5 rounded-md border border-slate-200 dark:border-blue-500/25 bg-white dark:bg-[#0b162f] text-[10px] font-extrabold text-slate-700 dark:text-slate-200 flex items-center justify-center gap-1 cursor-pointer hover:bg-slate-50 dark:hover:bg-white/5 truncate">
            <Upload className="w-3 h-3 text-[#1877f2]" />
            <span className="truncate">{config.brandLogoDataUrl ? 'Logo OK' : 'Subir Logo'}</span>
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = () => {
                  if (typeof reader.result === 'string') {
                    onUpdateConfig({ brandLogoDataUrl: reader.result });
                  }
                };
                reader.readAsDataURL(file);
                e.target.value = '';
              }}
            />
          </label>

          {/* Ícone Marca */}
          <select
            aria-label="Selecionar ícone de marca"
            value={config.brandIconOverride || 'auto'}
            onChange={(e) =>
              onUpdateConfig({
                brandIconOverride: e.target.value as CreativeStudioConfig['brandIconOverride'],
              })
            }
            className="py-1 px-1 rounded-md border border-slate-200 dark:border-blue-500/25 bg-white dark:bg-[#0b162f] text-[10px] font-bold text-slate-700 dark:text-slate-200 truncate cursor-pointer"
          >
            {CREATIVE_BRAND_ICON_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>

          {/* Selo PNG */}
          <label className="py-1 px-1.5 rounded-md border border-slate-200 dark:border-blue-500/25 bg-white dark:bg-[#0b162f] text-[10px] font-extrabold text-slate-700 dark:text-slate-200 flex items-center justify-center gap-1 cursor-pointer hover:bg-slate-50 dark:hover:bg-white/5 truncate">
            <Upload className="w-3 h-3 text-emerald-500" />
            <span className="truncate">{config.customStickerDataUrl ? 'Selo OK' : 'Subir Selo'}</span>
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = () => {
                  if (typeof reader.result === 'string') {
                    onUpdateConfig({ customStickerDataUrl: reader.result });
                  }
                };
                reader.readAsDataURL(file);
                e.target.value = '';
              }}
            />
          </label>
        </div>
      </div>

      {/* 5. Direct Canvas Custom Overlay & Advanced Fields (Collapsible Accordion) */}
      <div
        data-testid="studio-all-texts-editor-panel"
        className="pt-2 border-t border-slate-200 dark:border-blue-500/20 space-y-2"
      >
        <div className="flex items-center gap-1.5">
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
            placeholder="Frase 3D livre na tela (arraste no canvas)..."
            className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#050c1d] border border-amber-400/60 text-xs font-extrabold text-slate-900 dark:text-white"
          />
          <button
            type="button"
            onClick={() => setShowAdvancedTexts(!showAdvancedTexts)}
            className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-blue-500/25 bg-slate-50 dark:bg-[#050c1d] text-slate-700 dark:text-slate-200 text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <span>Campos 3D</span>
            {showAdvancedTexts ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </button>
        </div>

        {showAdvancedTexts && (
          <div className="space-y-1.5 p-2 rounded-lg bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/20">
            <div className="grid grid-cols-3 gap-1">
              <input
                type="text"
                data-testid="studio-hero3d-line1"
                maxLength={20}
                value={config.hero3dLine1Override ?? ''}
                onChange={(e) => onUpdateConfig({ hero3dLine1Override: e.target.value })}
                placeholder="Linha 1 (Ex: VW)"
                className="w-full px-1.5 py-1 rounded bg-white dark:bg-[#0b162f] border border-slate-300 dark:border-blue-500/30 text-[10px] font-extrabold text-slate-900 dark:text-white"
              />
              <input
                type="text"
                data-testid="studio-hero3d-line2"
                maxLength={24}
                value={config.hero3dLine2Override ?? ''}
                onChange={(e) => onUpdateConfig({ hero3dLine2Override: e.target.value })}
                placeholder="Linha 2 (Família)"
                className="w-full px-1.5 py-1 rounded bg-white dark:bg-[#0b162f] border border-slate-300 dark:border-blue-500/30 text-[10px] font-extrabold text-slate-900 dark:text-white"
              />
              <input
                type="text"
                data-testid="studio-hero3d-line3"
                maxLength={20}
                value={config.hero3dLine3Override ?? ''}
                onChange={(e) => onUpdateConfig({ hero3dLine3Override: e.target.value })}
                placeholder="Linha 3 (Modelo)"
                className="w-full px-1.5 py-1 rounded bg-white dark:bg-[#0b162f] border border-slate-300 dark:border-blue-500/30 text-[10px] font-extrabold text-slate-900 dark:text-white"
              />
            </div>

            <div className="grid grid-cols-2 gap-1">
              <input
                type="text"
                data-testid="studio-modelbar-override"
                maxLength={28}
                value={config.modelBarTextOverride ?? ''}
                onChange={(e) => onUpdateConfig({ modelBarTextOverride: e.target.value })}
                placeholder="Barra Central (Ex: 17250 4x2)"
                className="w-full px-1.5 py-1 rounded bg-white dark:bg-[#0b162f] border border-slate-300 dark:border-blue-500/30 text-[10px] font-extrabold text-slate-900 dark:text-white"
              />
              <input
                type="text"
                maxLength={68}
                value={config.heroQuoteOverride ?? ''}
                onChange={(e) => onUpdateConfig({ heroQuoteOverride: e.target.value })}
                placeholder="Frase abaixo do 3D"
                className="w-full px-1.5 py-1 rounded bg-white dark:bg-[#0b162f] border border-slate-300 dark:border-blue-500/30 text-[10px] text-slate-900 dark:text-white"
              />
            </div>

            <div className="grid grid-cols-3 gap-1">
              <input
                type="text"
                maxLength={14}
                value={config.yearBadgeTextOverride ?? ''}
                onChange={(e) => onUpdateConfig({ yearBadgeTextOverride: e.target.value })}
                placeholder="Selo Ano"
                className="w-full px-1.5 py-1 rounded bg-white dark:bg-[#0b162f] border border-slate-300 dark:border-blue-500/30 text-[10px] font-bold text-slate-900 dark:text-white"
              />
              <input
                type="text"
                maxLength={26}
                value={config.headerLine1Override ?? ''}
                onChange={(e) => onUpdateConfig({ headerLine1Override: e.target.value })}
                placeholder="Topo Linha 1"
                className="w-full px-1.5 py-1 rounded bg-white dark:bg-[#0b162f] border border-slate-300 dark:border-blue-500/30 text-[10px] text-slate-900 dark:text-white"
              />
              <input
                type="text"
                maxLength={28}
                value={config.headerLine2Override ?? ''}
                onChange={(e) => onUpdateConfig({ headerLine2Override: e.target.value })}
                placeholder="Topo Linha 2"
                className="w-full px-1.5 py-1 rounded bg-white dark:bg-[#0b162f] border border-slate-300 dark:border-blue-500/30 text-[10px] text-slate-900 dark:text-white"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
