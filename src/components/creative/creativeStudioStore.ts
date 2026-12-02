import type { TruckItem } from '../../types';
import {
  CREATIVE_THEMES,
  type CreativeAiCaptions,
  type CreativeDraggableElementId,
  type CreativeElementTransform,
  type CreativeFormatId,
  type CreativeObjectiveId,
  type CreativeRenderAssets,
  type CreativeStudioConfig,
  type CreativeThemeId,
  buildDefaultCreativeConfig,
  getPhotoAdjustment,
  getThemeSpec,
  reorderPhotoList,
  withUpdatedPhotoAdjustment,
} from '../../utils/socialCreativeStudio';
import {
  sanitizePhotoAdjustment,
  type PhotoFrameAdjustment,
} from '../../creative/truckVisibilityEnhance';
import type { CreativeAiCachedPack } from '../../utils/creativeRenderCache';
import type {
  CaptionChannel,
  InspectorTab,
  PreviewMode,
  StudioWorkspaceMode,
} from './CreativeTypes';

export interface CreativeStudioState {
  // Workspace & navigation
  studioMode: StudioWorkspaceMode;
  inspectorTab: InspectorTab;
  captionChannel: CaptionChannel;
  previewMode: PreviewMode;
  searchQuery: string;
  selectedTruckId: string;
  objective: CreativeObjectiveId;

  // Creative document & media
  config: CreativeStudioConfig | null;
  customPhotos: string[];
  customCaptions: Partial<CreativeAiCaptions>;
  assets: CreativeRenderAssets;
  isLoadingAssets: boolean;

  // Interactive canvas & drag state
  editingPhotoIndex: number;
  draggedPhotoIdx: number | null;
  dragOverPhotoIdx: number | null;
  dragTargetMode: 'auto' | CreativeDraggableElementId;
  selectedCanvasElement: CreativeDraggableElementId;

  // Reels playback
  isPlayingReels: boolean;
  reelsPreviewProgress: number;

  // Async jobs & transient UI feedback
  isGeneratingAi: boolean;
  aiGeneratedModel: string | null;
  aiError: string | null;
  isExportingVideo: boolean;
  videoExportProgress: number;
  isExportingKit: boolean;
  copiedKey: string | null;
}

export type CreativeStudioAction =
  | { type: 'SET_SEARCH_QUERY'; query: string }
  | { type: 'SELECT_TRUCK'; truckId: string }
  | {
      type: 'SYNC_TRUCK_CONFIG';
      truck: TruckItem | null;
      brandName: string;
      fallbackPhone?: string;
      baseUrl: string;
    }
  | { type: 'SET_STUDIO_MODE'; mode: StudioWorkspaceMode }
  | { type: 'SET_INSPECTOR_TAB'; tab: InspectorTab }
  | { type: 'SET_CAPTION_CHANNEL'; channel: CaptionChannel }
  | { type: 'SET_PREVIEW_MODE'; mode: PreviewMode }
  | { type: 'SET_OBJECTIVE'; objective: CreativeObjectiveId }
  | { type: 'PATCH_CONFIG'; patch: Partial<CreativeStudioConfig> }
  | { type: 'SELECT_THEME'; themeId: CreativeThemeId }
  | { type: 'CYCLE_THEME'; delta: -1 | 1 }
  | { type: 'SELECT_FORMAT'; formatId: CreativeFormatId }
  | { type: 'TOGGLE_SAFE_ZONE' }
  | { type: 'SET_SINGLE_PHOTO_MODE'; fallbackPhotoUrl?: string }
  | { type: 'SET_MULTI_PHOTO_MODE'; allTruckPhotos: string[] }
  | { type: 'SELECT_SINGLE_PHOTO'; url: string }
  | { type: 'SELECT_ALL_PHOTOS'; allTruckPhotos: string[] }
  | { type: 'TOGGLE_PHOTO_SELECTION'; url: string }
  | { type: 'PROMOTE_HERO_PHOTO'; url: string }
  | { type: 'MOVE_PHOTO_ORDER'; index: number; delta: -1 | 1 }
  | { type: 'REORDER_PHOTOS'; fromIndex: number; toIndex: number }
  | { type: 'ADD_CUSTOM_PHOTO'; dataUrl: string }
  | { type: 'SET_BRAND_LOGO'; dataUrl?: string }
  | { type: 'SET_EDITING_PHOTO_INDEX'; index: number }
  | { type: 'UPDATE_PHOTO_ADJUSTMENT'; photoUrl: string; patch: Partial<PhotoFrameAdjustment> }
  | { type: 'APPLY_ADJUSTMENT_TO_ALL'; adjustment: PhotoFrameAdjustment }
  | { type: 'SET_DRAGGED_PHOTO_IDX'; index: number | null }
  | { type: 'SET_DRAG_OVER_PHOTO_IDX'; index: number | null }
  | { type: 'SET_DRAG_TARGET_MODE'; mode: 'auto' | CreativeDraggableElementId }
  | { type: 'SELECT_CANVAS_ELEMENT'; elementId: CreativeDraggableElementId }
  | {
      type: 'UPDATE_ELEMENT_TRANSFORM';
      elementId: CreativeDraggableElementId;
      patch: Partial<CreativeElementTransform>;
    }
  | { type: 'RESET_ELEMENT_TRANSFORM'; elementId: CreativeDraggableElementId }
  | { type: 'RESET_ALL_ELEMENT_TRANSFORMS' }
  | { type: 'SET_ASSETS_LOADING'; loading: boolean }
  | { type: 'SET_ASSETS'; assets: CreativeRenderAssets }
  | { type: 'SET_PLAYING_REELS'; playing: boolean }
  | { type: 'SET_REELS_PROGRESS'; progress: number; stopPlayback?: boolean }
  | { type: 'AI_START' }
  | { type: 'AI_APPLY_PACK'; pack: CreativeAiCachedPack }
  | { type: 'AI_ERROR'; error: string }
  | { type: 'CLEAR_AI_ERROR' }
  | { type: 'SET_CUSTOM_CAPTION'; channel: CaptionChannel; text: string }
  | {
      type: 'RESET_TEXTS_TO_DEFAULT';
      truck: TruckItem;
      fallbackPhone?: string;
      baseUrl: string;
    }
  | { type: 'SET_EXPORTING_VIDEO'; exporting: boolean; progress?: number }
  | { type: 'SET_VIDEO_EXPORT_PROGRESS'; progress: number }
  | { type: 'SET_EXPORTING_KIT'; exporting: boolean }
  | { type: 'SET_COPIED_KEY'; key: string | null };

const EMPTY_ASSETS: CreativeRenderAssets = {
  photos: [],
  logo: null,
  defaultBrandLogo: null,
  qrImage: null,
};

function syncCoverFramingFields(nextConfig: CreativeStudioConfig): CreativeStudioConfig {
  const coverUrl = nextConfig.selectedPhotoUrls[0];
  const coverAdj = getPhotoAdjustment(nextConfig, coverUrl, 0);
  return {
    ...nextConfig,
    photoZoom: coverAdj.zoom,
    photoOffsetX: coverAdj.offsetX,
    photoOffsetY: coverAdj.offsetY,
  };
}

export function createInitialCreativeStudioState(params: {
  initialTruck: TruckItem | null;
  selectedTruckId: string;
  brandName: string;
  fallbackPhone?: string;
  baseUrl: string;
}): CreativeStudioState {
  const config = params.initialTruck
    ? buildDefaultCreativeConfig(params.initialTruck, {
        brandName: params.brandName,
        fallbackPhone: params.fallbackPhone,
        baseUrl: params.baseUrl,
      })
    : null;

  return {
    studioMode: 'individual',
    inspectorTab: 'visual',
    captionChannel: 'whatsapp',
    previewMode: 'static',
    searchQuery: '',
    selectedTruckId: params.selectedTruckId,
    objective: 'venda-rapida',
    config,
    customPhotos: [],
    customCaptions: {},
    assets: EMPTY_ASSETS,
    isLoadingAssets: false,
    editingPhotoIndex: 0,
    draggedPhotoIdx: null,
    dragOverPhotoIdx: null,
    dragTargetMode: 'auto',
    selectedCanvasElement: 'hero3dText',
    isPlayingReels: false,
    reelsPreviewProgress: 0,
    isGeneratingAi: false,
    aiGeneratedModel: null,
    aiError: null,
    isExportingVideo: false,
    videoExportProgress: 0,
    isExportingKit: false,
    copiedKey: null,
  };
}

export function creativeStudioReducer(
  state: CreativeStudioState,
  action: CreativeStudioAction
): CreativeStudioState {
  switch (action.type) {
    case 'SET_SEARCH_QUERY':
      return { ...state, searchQuery: action.query };

    case 'SELECT_TRUCK':
      if (state.selectedTruckId === action.truckId) return state;
      return { ...state, selectedTruckId: action.truckId };

    case 'SYNC_TRUCK_CONFIG': {
      if (!action.truck) {
        return {
          ...state,
          config: null,
          customCaptions: {},
          customPhotos: [],
          aiGeneratedModel: null,
          aiError: null,
          editingPhotoIndex: 0,
          isPlayingReels: false,
          reelsPreviewProgress: 0,
        };
      }

      const fresh = buildDefaultCreativeConfig(action.truck, {
        brandName: state.config?.brandName || action.brandName,
        fallbackPhone: action.fallbackPhone,
        baseUrl: action.baseUrl,
        objective: state.objective,
      });

      const prev = state.config;
      const mergedConfig: CreativeStudioConfig = prev
        ? {
            ...fresh,
            format: prev.format,
            theme: prev.theme,
            accentColor: prev.accentColor,
            brandName: prev.brandName || fresh.brandName,
            brandLogoDataUrl: prev.brandLogoDataUrl,
            customFontFamily: prev.customFontFamily,
            visibilityMode: prev.visibilityMode,
            photoEnhancement: prev.photoEnhancement,
            showPrice: prev.showPrice,
            showQrCode: prev.showQrCode,
            showSafeZone: prev.showSafeZone,
            reelsDurationSec: prev.reelsDurationSec,
            reelsPhotoMode:
              prev.reelsPhotoMode === 'single'
                ? 'single'
                : fresh.selectedPhotoUrls.length >= 2
                  ? 'multi'
                  : 'single',
            reelsTransition: prev.reelsTransition,
            reelsMotion: prev.reelsMotion,
            reelsTextAnim: prev.reelsTextAnim,
            reelsQuality: prev.reelsQuality || 'fullhd',
            reelsShowReflections: prev.reelsShowReflections,
            reelsShowSceneCaption: prev.reelsShowSceneCaption,
            reelsShowPhotoCounter: prev.reelsShowPhotoCounter,
          }
        : fresh;

      return {
        ...state,
        config: mergedConfig,
        customCaptions: {},
        customPhotos: [],
        aiGeneratedModel: null,
        aiError: null,
        editingPhotoIndex: 0,
        isPlayingReels: false,
        reelsPreviewProgress: 0,
      };
    }

    case 'SET_STUDIO_MODE':
      return {
        ...state,
        studioMode: action.mode,
        isPlayingReels: false,
      };

    case 'SET_INSPECTOR_TAB': {
      if (action.tab === 'reels') {
        return {
          ...state,
          inspectorTab: action.tab,
          previewMode: 'reels',
          config:
            state.config && state.config.format !== 'status-reels'
              ? { ...state.config, format: 'status-reels' }
              : state.config,
        };
      }
      return { ...state, inspectorTab: action.tab };
    }

    case 'SET_CAPTION_CHANNEL':
      return { ...state, captionChannel: action.channel };

    case 'SET_PREVIEW_MODE':
      return {
        ...state,
        previewMode: action.mode,
        isPlayingReels: action.mode === 'static' ? false : state.isPlayingReels,
      };

    case 'SET_OBJECTIVE':
      return { ...state, objective: action.objective };

    case 'PATCH_CONFIG': {
      if (!state.config) return state;
      const nextConfig = { ...state.config, ...action.patch };
      const count = nextConfig.selectedPhotoUrls.length;
      const nextEditingIdx =
        count > 0 && state.editingPhotoIndex >= count ? count - 1 : state.editingPhotoIndex;
      return {
        ...state,
        config: nextConfig,
        editingPhotoIndex: nextEditingIdx,
      };
    }

    case 'SELECT_THEME': {
      if (!state.config) return state;
      const nextTheme = getThemeSpec(action.themeId);
      return {
        ...state,
        config: {
          ...state.config,
          theme: nextTheme.id,
          accentColor: nextTheme.defaultAccent,
          reelsPhotoMode:
            state.config.selectedPhotoUrls.length >= 2 ? 'multi' : state.config.reelsPhotoMode,
        },
      };
    }

    case 'CYCLE_THEME': {
      if (!state.config) return state;
      const currentIdx = CREATIVE_THEMES.findIndex((t) => t.id === state.config?.theme);
      const validIdx = currentIdx >= 0 ? currentIdx : 0;
      const nextIdx = (validIdx + action.delta + CREATIVE_THEMES.length) % CREATIVE_THEMES.length;
      const nextTheme = CREATIVE_THEMES[nextIdx];
      return {
        ...state,
        config: {
          ...state.config,
          theme: nextTheme.id,
          accentColor: nextTheme.defaultAccent,
        },
      };
    }

    case 'SELECT_FORMAT': {
      if (!state.config) return state;
      return {
        ...state,
        isPlayingReels: false,
        previewMode: action.formatId !== 'status-reels' ? 'static' : state.previewMode,
        config: {
          ...state.config,
          format: action.formatId,
        },
      };
    }

    case 'TOGGLE_SAFE_ZONE':
      if (!state.config) return state;
      return {
        ...state,
        config: {
          ...state.config,
          showSafeZone: !state.config.showSafeZone,
        },
      };

    case 'SET_SINGLE_PHOTO_MODE': {
      if (!state.config) return state;
      const hero = state.config.selectedPhotoUrls[0] || action.fallbackPhotoUrl;
      return {
        ...state,
        isPlayingReels: false,
        reelsPreviewProgress: 0,
        editingPhotoIndex: 0,
        config: {
          ...state.config,
          showMosaic: false,
          reelsPhotoMode: 'single',
          selectedPhotoUrls: hero ? [hero] : state.config.selectedPhotoUrls,
        },
      };
    }

    case 'SET_MULTI_PHOTO_MODE': {
      if (!state.config) return state;
      const current = state.config.selectedPhotoUrls;
      const expanded =
        current.length >= 2
          ? current
          : Array.from(new Set([...current, ...action.allTruckPhotos])).slice(0, 4);
      return {
        ...state,
        isPlayingReels: false,
        reelsPreviewProgress: 0,
        config: {
          ...state.config,
          showMosaic: expanded.length >= 2,
          reelsPhotoMode: expanded.length >= 2 ? 'multi' : 'single',
          selectedPhotoUrls: expanded,
        },
      };
    }

    case 'SELECT_SINGLE_PHOTO':
      if (!state.config) return state;
      return {
        ...state,
        isPlayingReels: false,
        reelsPreviewProgress: 0,
        editingPhotoIndex: 0,
        config: syncCoverFramingFields({
          ...state.config,
          showMosaic: false,
          reelsPhotoMode: 'single',
          selectedPhotoUrls: [action.url],
        }),
      };

    case 'SELECT_ALL_PHOTOS': {
      if (!state.config || action.allTruckPhotos.length === 0) return state;
      const all = action.allTruckPhotos.slice(0, 24);
      return {
        ...state,
        config: {
          ...state.config,
          showMosaic: all.length >= 2,
          selectedPhotoUrls: all,
          reelsPhotoMode: all.length >= 2 ? 'multi' : 'single',
        },
      };
    }

    case 'TOGGLE_PHOTO_SELECTION': {
      if (!state.config) return state;
      const exists = state.config.selectedPhotoUrls.includes(action.url);
      if (exists) {
        if (state.config.selectedPhotoUrls.length <= 1) return state;
        const nextUrls = state.config.selectedPhotoUrls.filter((u) => u !== action.url);
        const nextEditingIdx =
          state.editingPhotoIndex >= nextUrls.length ? nextUrls.length - 1 : state.editingPhotoIndex;
        return {
          ...state,
          editingPhotoIndex: Math.max(0, nextEditingIdx),
          config: syncCoverFramingFields({
            ...state.config,
            selectedPhotoUrls: nextUrls,
            reelsPhotoMode: nextUrls.length <= 1 ? 'single' : state.config.reelsPhotoMode,
          }),
        };
      }
      if (state.config.selectedPhotoUrls.length >= 24) return state;
      const nextUrls = [...state.config.selectedPhotoUrls, action.url];
      return {
        ...state,
        config: {
          ...state.config,
          selectedPhotoUrls: nextUrls,
          reelsPhotoMode: nextUrls.length >= 2 ? 'multi' : state.config.reelsPhotoMode,
        },
      };
    }

    case 'PROMOTE_HERO_PHOTO': {
      if (!state.config) return state;
      const without = state.config.selectedPhotoUrls.filter((u) => u !== action.url);
      return {
        ...state,
        editingPhotoIndex: 0,
        config: syncCoverFramingFields({
          ...state.config,
          selectedPhotoUrls: [action.url, ...without].slice(0, 24),
        }),
      };
    }

    case 'MOVE_PHOTO_ORDER': {
      if (!state.config) return state;
      const targetIndex = action.index + action.delta;
      if (targetIndex < 0 || targetIndex >= state.config.selectedPhotoUrls.length) return state;
      return {
        ...state,
        config: syncCoverFramingFields({
          ...state.config,
          selectedPhotoUrls: reorderPhotoList(
            state.config.selectedPhotoUrls,
            action.index,
            targetIndex
          ),
        }),
      };
    }

    case 'REORDER_PHOTOS': {
      if (!state.config || action.fromIndex === action.toIndex) return state;
      return {
        ...state,
        config: syncCoverFramingFields({
          ...state.config,
          selectedPhotoUrls: reorderPhotoList(
            state.config.selectedPhotoUrls,
            action.fromIndex,
            action.toIndex
          ),
        }),
      };
    }

    case 'ADD_CUSTOM_PHOTO':
      if (!state.config) return state;
      return {
        ...state,
        editingPhotoIndex: 0,
        customPhotos: [action.dataUrl, ...state.customPhotos],
        config: syncCoverFramingFields({
          ...state.config,
          selectedPhotoUrls: [action.dataUrl, ...state.config.selectedPhotoUrls].slice(0, 24),
        }),
      };

    case 'SET_BRAND_LOGO':
      if (!state.config) return state;
      return {
        ...state,
        config: {
          ...state.config,
          brandLogoDataUrl: action.dataUrl,
        },
      };

    case 'SET_EDITING_PHOTO_INDEX': {
      const count = state.config?.selectedPhotoUrls.length || 0;
      const clamped = count > 0 ? Math.max(0, Math.min(count - 1, action.index)) : 0;
      return { ...state, editingPhotoIndex: clamped };
    }

    case 'UPDATE_PHOTO_ADJUSTMENT':
      if (!state.config) return state;
      return {
        ...state,
        config: withUpdatedPhotoAdjustment(state.config, action.photoUrl, action.patch),
      };

    case 'APPLY_ADJUSTMENT_TO_ALL': {
      if (!state.config) return state;
      const clean = sanitizePhotoAdjustment(action.adjustment);
      const nextMap: Record<string, PhotoFrameAdjustment> = {
        ...(state.config.photoAdjustments || {}),
      };
      state.config.selectedPhotoUrls.forEach((url) => {
        nextMap[url] = { ...clean };
      });
      return {
        ...state,
        config: {
          ...state.config,
          photoAdjustments: nextMap,
          photoZoom: clean.zoom,
          photoOffsetX: clean.offsetX,
          photoOffsetY: clean.offsetY,
        },
      };
    }

    case 'SET_DRAGGED_PHOTO_IDX':
      return { ...state, draggedPhotoIdx: action.index };

    case 'SET_DRAG_OVER_PHOTO_IDX':
      return { ...state, dragOverPhotoIdx: action.index };

    case 'SET_DRAG_TARGET_MODE':
      return { ...state, dragTargetMode: action.mode };

    case 'SELECT_CANVAS_ELEMENT':
      return {
        ...state,
        selectedCanvasElement: action.elementId,
        config: state.config ? { ...state.config, selectedElementId: action.elementId } : null,
      };

    case 'UPDATE_ELEMENT_TRANSFORM': {
      if (!state.config) return state;
      const current = state.config.elementTransforms?.[action.elementId] || {
        dx: 0,
        dy: 0,
        scale: 1,
      };
      const nextTransform: CreativeElementTransform = {
        dx: Math.max(-0.85, Math.min(0.85, action.patch.dx ?? current.dx)),
        dy: Math.max(-0.85, Math.min(0.85, action.patch.dy ?? current.dy)),
        scale: Math.max(0.4, Math.min(2.4, action.patch.scale ?? current.scale)),
      };
      return {
        ...state,
        selectedCanvasElement: action.elementId,
        config: {
          ...state.config,
          selectedElementId: action.elementId,
          elementTransforms: {
            ...(state.config.elementTransforms || {}),
            [action.elementId]: nextTransform,
          },
        },
      };
    }

    case 'RESET_ELEMENT_TRANSFORM': {
      if (!state.config) return state;
      const nextMap = { ...(state.config.elementTransforms || {}) };
      delete nextMap[action.elementId];
      return {
        ...state,
        config: {
          ...state.config,
          elementTransforms: nextMap,
        },
      };
    }

    case 'RESET_ALL_ELEMENT_TRANSFORMS':
      if (!state.config) return state;
      return {
        ...state,
        config: {
          ...state.config,
          elementTransforms: {},
          selectedElementId: null,
        },
      };

    case 'SET_ASSETS_LOADING':
      return { ...state, isLoadingAssets: action.loading };

    case 'SET_ASSETS':
      return { ...state, assets: action.assets, isLoadingAssets: false };

    case 'SET_PLAYING_REELS':
      return { ...state, isPlayingReels: action.playing };

    case 'SET_REELS_PROGRESS':
      return {
        ...state,
        reelsPreviewProgress: Math.max(0, Math.min(1, action.progress)),
        isPlayingReels: action.stopPlayback ? false : state.isPlayingReels,
      };

    case 'AI_START':
      return { ...state, isGeneratingAi: true, aiError: null };

    case 'AI_APPLY_PACK': {
      if (!state.config) return { ...state, isGeneratingAi: false };
      const res = action.pack;
      return {
        ...state,
        isGeneratingAi: false,
        aiError: null,
        aiGeneratedModel: res.model || 'motor-local',
        config: {
          ...state.config,
          kicker: res.kicker || state.config.kicker,
          headline: res.headline || state.config.headline,
          subheadline: res.subheadline || state.config.subheadline,
          specItems:
            res.specChips && res.specChips.length > 0 ? res.specChips : state.config.specItems,
          ctaText: res.ctaText || state.config.ctaText,
          reelsScenes:
            res.reelsScenes && res.reelsScenes.length > 0
              ? res.reelsScenes
              : state.config.reelsScenes,
        },
        customCaptions: res.captions
          ? {
              whatsapp: res.captions.whatsapp || undefined,
              instagramFeed: res.captions.instagramFeed || undefined,
              reelsStatus: res.captions.reelsStatus || undefined,
            }
          : state.customCaptions,
      };
    }

    case 'AI_ERROR':
      return { ...state, isGeneratingAi: false, aiError: action.error };

    case 'CLEAR_AI_ERROR':
      return { ...state, aiError: null };

    case 'SET_CUSTOM_CAPTION':
      return {
        ...state,
        customCaptions: {
          ...state.customCaptions,
          [action.channel]: action.text,
        },
      };

    case 'RESET_TEXTS_TO_DEFAULT': {
      if (!state.config) return state;
      const reset = buildDefaultCreativeConfig(action.truck, {
        brandName: state.config.brandName,
        fallbackPhone: action.fallbackPhone,
        baseUrl: action.baseUrl,
        objective: state.objective,
      });
      return {
        ...state,
        customCaptions: {},
        aiGeneratedModel: null,
        aiError: null,
        config: {
          ...state.config,
          kicker: reset.kicker,
          headline: reset.headline,
          subheadline: reset.subheadline,
          specItems: reset.specItems,
          ctaText: reset.ctaText,
          reelsScenes: reset.reelsScenes,
        },
      };
    }

    case 'SET_EXPORTING_VIDEO':
      return {
        ...state,
        isPlayingReels: action.exporting ? false : state.isPlayingReels,
        isExportingVideo: action.exporting,
        videoExportProgress: action.progress ?? (action.exporting ? 0 : 0),
      };

    case 'SET_VIDEO_EXPORT_PROGRESS':
      return { ...state, videoExportProgress: action.progress };

    case 'SET_EXPORTING_KIT':
      return { ...state, isExportingKit: action.exporting };

    case 'SET_COPIED_KEY':
      return { ...state, copiedKey: action.key };

    default:
      return state;
  }
}
