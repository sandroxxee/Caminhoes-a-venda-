import React from 'react';
import { Palette, Film, Type as TypeIcon, MessageCircle, ImageIcon } from 'lucide-react';
import { getPremiumTheme } from '../creative/minimalistLayoutEngine';
import { FeiraoCarrosselPanel } from '../components/creative/FeiraoCarrosselPanel';
import { CreativeHeaderBar } from '../components/creative/CreativeHeaderBar';
import { CreativeVehicleStep } from '../components/creative/CreativeVehicleStep';
import { CreativeVisualTab } from '../components/creative/CreativeVisualTab';
import { CreativeReelsTab } from '../components/creative/CreativeReelsTab';
import { CreativeTextosTab } from '../components/creative/CreativeTextosTab';
import { CreativeLegendasTab } from '../components/creative/CreativeLegendasTab';
import { CreativeStageCanvas } from '../components/creative/CreativeStageCanvas';
import { CreativeFormatStrip } from '../components/creative/CreativeFormatStrip';
import { useCreativeStudioController } from '../components/creative/useCreativeStudioController';

const INSPECTOR_TABS = [
  { id: 'visual', label: 'Estilo', icon: Palette },
  { id: 'reels', label: 'Reels', icon: Film },
  { id: 'textos', label: 'Textos', icon: TypeIcon },
  { id: 'legendas', label: 'Legendas', icon: MessageCircle },
] as const;

export const PanelCreativeStudioPage: React.FC = () => {
  const {
    state,
    dispatch,
    studioTrucks,
    filteredTrucks,
    activeTruck,
    allTruckPhotos,
    originUrl,
    navigate,
    showToast,
    stageCanvasRef,
    miniCanvasRefs,
    effectiveCaptions,
    reelsPlaybackState,
    activeCanvasPhotoIndex,
    activeCanvasPhotoUrl,
    handlers,
  } = useCreativeStudioController();

  const { config } = state;

  if (!activeTruck || !config) {
    return (
      <div className="site-container py-12">
        <div className="bg-white dark:bg-[#0B0E14] border border-slate-200/80 dark:border-white/10 rounded-2xl p-10 text-center space-y-4 max-w-xl mx-auto">
          <ImageIcon className="w-10 h-10 text-slate-400 mx-auto" />
          <h1 className="text-xl font-black tracking-tight text-slate-900 dark:text-white">
            Nenhum anúncio disponível no estúdio
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Cadastre um anúncio ou sincronize seu catálogo para criar artes minimalistas de Status,
            Instagram e Reels.
          </p>
          <div className="flex items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => navigate('/anunciar')}
              className="px-4 py-2.5 rounded-xl bg-slate-950 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-200 text-white dark:text-slate-950 text-xs font-extrabold cursor-pointer transition-colors"
            >
              Publicar Primeiro Anúncio
            </button>
            <button
              type="button"
              onClick={() => navigate('/painel')}
              className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-white/15 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer hover:bg-slate-50 dark:hover:bg-white/5 transition-colors"
            >
              Voltar ao Painel
            </button>
          </div>
        </div>
      </div>
    );
  }

  const activePremiumTheme = getPremiumTheme(config.theme);

  return (
    <div
      className="site-container py-3 sm:py-4 space-y-3.5"
      data-testid="panel-creative-studio-page"
    >
      <CreativeHeaderBar
        studioMode={state.studioMode}
        onSetStudioMode={(mode) => dispatch({ type: 'SET_STUDIO_MODE', mode })}
        isGeneratingAi={state.isGeneratingAi}
        onGenerateWithAi={() => void handlers.handleGenerateWithAi(Boolean(state.aiGeneratedModel))}
        aiGeneratedModel={state.aiGeneratedModel}
        isExportingKit={state.isExportingKit}
        isLoadingAssets={state.isLoadingAssets}
        onExportAllFourKit={() => void handlers.handleExportAllFourKit()}
        aiError={state.aiError}
        onClearAiError={() => dispatch({ type: 'CLEAR_AI_ERROR' })}
        availableTrucksCount={studioTrucks.filter((t) => !t.vendido).length}
        onNavigateBack={() => navigate('/painel')}
        onOpenAiLab={() =>
          navigate(
            activeTruck
              ? `/painel/estudio-ia?truckId=${encodeURIComponent(activeTruck.id)}`
              : '/painel/estudio-ia'
          )
        }
      />

      {state.studioMode === 'feirao' ? (
        <FeiraoCarrosselPanel
          trucks={studioTrucks}
          brandName={config.brandName}
          whatsapp={config.whatsapp}
          catalogUrl={`${originUrl}/caminhoes`}
          activeTheme={activePremiumTheme.id}
          activeFormat={config.format}
          accentColor={config.accentColor}
          brandLogoDataUrl={config.brandLogoDataUrl}
          onChangeBrandLogo={(dataUrl) => dispatch({ type: 'SET_BRAND_LOGO', dataUrl })}
          visibilityMode={config.visibilityMode || 'equilibrado'}
          photoEnhancement={config.photoEnhancement || 'showroom'}
          attentionBadge={config.attentionBadge || 'none'}
          showToast={showToast}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* LEFT RAIL: Vehicle selector + Minimalist 4-Tab Inspector */}
          <aside className="lg:col-span-5 bg-white dark:bg-[#0B0E14] border border-slate-200/90 dark:border-white/10 rounded-2xl divide-y divide-slate-200/80 dark:divide-white/10 shadow-xs">
            <CreativeVehicleStep
              studioTrucks={studioTrucks}
              filteredTrucks={filteredTrucks}
              activeTruck={activeTruck}
              searchQuery={state.searchQuery}
              config={config}
              allTruckPhotos={allTruckPhotos}
              onSearchChange={(query) => dispatch({ type: 'SET_SEARCH_QUERY', query })}
              onSelectTruck={(truckId) => dispatch({ type: 'SELECT_TRUCK', truckId })}
              onUploadImageFile={handlers.handleUploadImageFile}
              onSetSinglePhotoMode={handlers.handleSetSinglePhotoArtMode}
              onSetMultiPhotoMode={handlers.handleSetMultiPhotoArtMode}
              onSelectAllPhotos={handlers.handleSelectAllPhotos}
              onRestoreBrandLogo={() => dispatch({ type: 'SET_BRAND_LOGO', dataUrl: undefined })}
              onSelectSinglePhoto={(url) => dispatch({ type: 'SELECT_SINGLE_PHOTO', url })}
              onTogglePhotoSelection={handlers.handleTogglePhotoSelection}
              onPromoteHeroPhoto={(url) => dispatch({ type: 'PROMOTE_HERO_PHOTO', url })}
            />

            <div className="p-3 sm:p-4 space-y-3">
              <div
                role="tablist"
                aria-label="Etapas de edição do criativo"
                className="grid grid-cols-4 gap-1 p-1 bg-slate-100/90 dark:bg-white/[0.04] rounded-xl border border-slate-200/80 dark:border-white/10"
              >
                {INSPECTOR_TABS.map((tab) => {
                  const Icon = tab.icon;
                  const active = state.inspectorTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      data-testid={`studio-inspector-tab-${tab.id}`}
                      aria-selected={active}
                      onClick={() => dispatch({ type: 'SET_INSPECTOR_TAB', tab: tab.id })}
                      className={`py-1.5 px-1.5 rounded-lg text-[11px] font-extrabold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-slate-950 dark:bg-white text-white dark:text-slate-950 shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              {state.inspectorTab === 'visual' && (
                <CreativeVisualTab
                  config={config}
                  onSelectTheme={handlers.handleSelectTheme}
                  onUpdateConfig={handlers.handleUpdateConfig}
                  onSelectCanvasElement={(elementId) =>
                    dispatch({ type: 'SELECT_CANVAS_ELEMENT', elementId })
                  }
                />
              )}

              {state.inspectorTab === 'reels' && (
                <CreativeReelsTab
                  config={config}
                  allTruckPhotos={allTruckPhotos}
                  reelsPlaybackState={reelsPlaybackState}
                  draggedPhotoIdx={state.draggedPhotoIdx}
                  dragOverPhotoIdx={state.dragOverPhotoIdx}
                  onUpdateConfig={handlers.handleUpdateConfig}
                  onSetPreviewMode={(mode) => dispatch({ type: 'SET_PREVIEW_MODE', mode })}
                  onResetReelsProgress={() =>
                    dispatch({ type: 'SET_REELS_PROGRESS', progress: 0 })
                  }
                  onStartPlayReels={() => dispatch({ type: 'SET_PLAYING_REELS', playing: true })}
                  onJumpToReelsSlide={handlers.handleJumpToReelsSlide}
                  onMovePhotoOrder={(index, delta) =>
                    dispatch({ type: 'MOVE_PHOTO_ORDER', index, delta })
                  }
                  onTogglePhotoSelection={handlers.handleTogglePhotoSelection}
                  onSelectSinglePhoto={(url) => dispatch({ type: 'SELECT_SINGLE_PHOTO', url })}
                  onReorderPhotosDragDrop={(fromIndex, toIndex) =>
                    dispatch({ type: 'REORDER_PHOTOS', fromIndex, toIndex })
                  }
                  onSetDraggedPhotoIdx={(index) =>
                    dispatch({ type: 'SET_DRAGGED_PHOTO_IDX', index })
                  }
                  onSetDragOverPhotoIdx={(index) =>
                    dispatch({ type: 'SET_DRAG_OVER_PHOTO_IDX', index })
                  }
                  onSwitchToTextosTab={() => dispatch({ type: 'SET_INSPECTOR_TAB', tab: 'textos' })}
                />
              )}

              {state.inspectorTab === 'textos' && (
                <CreativeTextosTab
                  config={config}
                  objective={state.objective}
                  isGeneratingAi={state.isGeneratingAi}
                  onUpdateConfig={handlers.handleUpdateConfig}
                  onSetObjective={(objective) => dispatch({ type: 'SET_OBJECTIVE', objective })}
                  onGenerateWithAi={handlers.handleGenerateWithAi}
                  onResetToDefaults={handlers.handleResetTextsToDefault}
                />
              )}

              {state.inspectorTab === 'legendas' && (
                <CreativeLegendasTab
                  captionChannel={state.captionChannel}
                  effectiveCaptions={effectiveCaptions}
                  copiedKey={state.copiedKey}
                  onSelectChannel={(channel) => dispatch({ type: 'SET_CAPTION_CHANNEL', channel })}
                  onUpdateCustomCaption={(channel, text) =>
                    dispatch({ type: 'SET_CUSTOM_CAPTION', channel, text })
                  }
                  onCopyCaption={handlers.handleCopyCaption}
                />
              )}
            </div>
          </aside>

          {/* RIGHT RAIL: Active Minimalist Theme Spec + Sticky Canvas Stage + 4-Format Strip */}
          <section className="lg:col-span-7 lg:sticky lg:top-4 space-y-3.5">
            <div className="px-3.5 py-2 rounded-xl bg-white dark:bg-[#0B0E14] border border-slate-200/90 dark:border-white/10 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className="w-3 h-3 rounded-full border border-slate-300 dark:border-white/25 shrink-0"
                  style={{ backgroundColor: activePremiumTheme.palette.canvasBg }}
                />
                <span className="text-xs font-black tracking-tight text-slate-950 dark:text-white truncate">
                  {activePremiumTheme.label}
                </span>
                <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 truncate">
                  {activePremiumTheme.layoutTag}
                </span>
              </div>
              <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400 hidden sm:inline">
                Alto contraste · Espaço negativo
              </span>
            </div>

            <CreativeStageCanvas
              canvasRef={stageCanvasRef}
              config={config}
              previewMode={state.previewMode}
              isLoadingAssets={state.isLoadingAssets}
              isPlayingReels={state.isPlayingReels}
              reelsPreviewProgress={state.reelsPreviewProgress}
              reelsPlaybackState={reelsPlaybackState}
              dragTargetMode={state.dragTargetMode}
              selectedCanvasElement={state.selectedCanvasElement}
              activeCanvasPhotoUrl={activeCanvasPhotoUrl}
              activeCanvasPhotoIndex={activeCanvasPhotoIndex}
              isExportingVideo={state.isExportingVideo}
              videoExportProgress={state.videoExportProgress}
              copiedKey={state.copiedKey}
              onSelectFormat={handlers.handleSelectFormat}
              onSetPreviewMode={(mode) => dispatch({ type: 'SET_PREVIEW_MODE', mode })}
              onCycleTheme={handlers.handleCycleTheme}
              onToggleSafeZone={() => dispatch({ type: 'TOGGLE_SAFE_ZONE' })}
              onSelectCanvasElement={(elementId) =>
                dispatch({ type: 'SELECT_CANVAS_ELEMENT', elementId })
              }
              onSetDragTargetMode={(mode) => dispatch({ type: 'SET_DRAG_TARGET_MODE', mode })}
              onUpdateElementTransform={handlers.handleUpdateElementTransform}
              onResetElementTransform={handlers.handleResetElementTransform}
              onResetAllElementTransforms={handlers.handleResetAllElementTransforms}
              onSelectEditingPhoto={handlers.handleSelectEditingPhoto}
              onUpdatePhotoAdjustment={handlers.handleUpdatePhotoAdjustment}
              onResetPhotoAdjustment={handlers.handleResetPhotoAdjustment}
              onApplyAdjustmentToAll={handlers.handleApplyAdjustmentToAll}
              onStepReelsSlide={handlers.handleStepReelsSlide}
              onTogglePlayReels={handlers.handleTogglePlayReels}
              onScrubReelsProgress={handlers.handleScrubReelsProgress}
              onDownloadActivePng={() => void handlers.handleDownloadActivePng()}
              onCopyActivePng={() => void handlers.handleCopyActivePng()}
              onExportReelsVideo={() => void handlers.handleExportReelsVideo()}
            />

            <CreativeFormatStrip
              config={config}
              miniCanvasRefs={miniCanvasRefs}
              onSelectFormat={handlers.handleSelectFormat}
            />
          </section>
        </div>
      )}
    </div>
  );
};
