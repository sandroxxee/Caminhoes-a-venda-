import { useRef, useEffect, useCallback } from 'react';
import {
  hitTestAnuncioOficialElement,
  type CreativeDraggableElementId,
  type CreativeElementTransform,
  type CreativeStudioConfig,
  getPhotoAdjustment,
} from '../../utils/socialCreativeStudio';
import {
  clampPhotoZoom,
  clampPhotoOffset,
  type PhotoFrameAdjustment,
} from '../../creative/truckVisibilityEnhance';

export interface UseCreativeStudioGesturesProps {
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  config: CreativeStudioConfig | null;
  dragTargetMode: 'auto' | CreativeDraggableElementId;
  activeCanvasPhotoUrl: string;
  activeCanvasPhotoIndex: number;
  onSelectCanvasElement: (elementId: CreativeDraggableElementId) => void;
  onUpdateElementTransform: (
    elementId: CreativeDraggableElementId,
    patch: Partial<CreativeElementTransform>
  ) => void;
  onUpdatePhotoAdjustment: (photoUrl: string, patch: Partial<PhotoFrameAdjustment>) => void;
}

export function useCreativeStudioGestures({
  canvasRef,
  config,
  dragTargetMode,
  activeCanvasPhotoUrl,
  activeCanvasPhotoIndex,
  onSelectCanvasElement,
  onUpdateElementTransform,
  onUpdatePhotoAdjustment,
}: UseCreativeStudioGesturesProps) {
  const panDragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    targetId: CreativeDraggableElementId;
    baseOffsetX: number;
    baseOffsetY: number;
    photoUrl: string;
  } | null>(null);

  // Wheel zoom handler
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !config || !activeCanvasPhotoUrl) return;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const current = getPhotoAdjustment(config, activeCanvasPhotoUrl, activeCanvasPhotoIndex);
      const delta = e.deltaY < 0 ? 0.06 : -0.06;
      onUpdatePhotoAdjustment(activeCanvasPhotoUrl, {
        zoom: clampPhotoZoom(current.zoom + delta),
      });
    };

    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', onWheel);
  }, [canvasRef, config, activeCanvasPhotoUrl, activeCanvasPhotoIndex, onUpdatePhotoAdjustment]);

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (!config) return;
      const rect = e.currentTarget.getBoundingClientRect();
      const normX = rect.width > 0 ? (e.clientX - rect.left) / rect.width : 0.5;
      const normY = rect.height > 0 ? (e.clientY - rect.top) / rect.height : 0.5;

      const resolvedTarget: CreativeDraggableElementId =
        dragTargetMode === 'auto'
          ? hitTestAnuncioOficialElement(normX, normY)
          : dragTargetMode;

      onSelectCanvasElement(resolvedTarget);

      if (resolvedTarget === 'photo') {
        if (!activeCanvasPhotoUrl) return;
        const adj = getPhotoAdjustment(config, activeCanvasPhotoUrl, activeCanvasPhotoIndex);
        panDragRef.current = {
          pointerId: e.pointerId,
          startX: e.clientX,
          startY: e.clientY,
          targetId: 'photo',
          baseOffsetX: adj.offsetX,
          baseOffsetY: adj.offsetY,
          photoUrl: activeCanvasPhotoUrl,
        };
      } else {
        const tf = config.elementTransforms?.[resolvedTarget] || {
          dx: 0,
          dy: 0,
          scale: 1,
        };
        panDragRef.current = {
          pointerId: e.pointerId,
          startX: e.clientX,
          startY: e.clientY,
          targetId: resolvedTarget,
          baseOffsetX: tf.dx,
          baseOffsetY: tf.dy,
          photoUrl: activeCanvasPhotoUrl,
        };
      }
      e.currentTarget.setPointerCapture?.(e.pointerId);
    },
    [
      config,
      dragTargetMode,
      activeCanvasPhotoUrl,
      activeCanvasPhotoIndex,
      onSelectCanvasElement,
    ]
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      const drag = panDragRef.current;
      if (!drag || drag.pointerId !== e.pointerId) return;
      const rect = e.currentTarget.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const dxNorm = (e.clientX - drag.startX) / rect.width;
      const dyNorm = (e.clientY - drag.startY) / rect.height;

      if (drag.targetId === 'photo') {
        onUpdatePhotoAdjustment(drag.photoUrl, {
          offsetX: clampPhotoOffset(drag.baseOffsetX + dxNorm * 0.9),
          offsetY: clampPhotoOffset(drag.baseOffsetY + dyNorm * 0.9),
        });
      } else {
        onUpdateElementTransform(drag.targetId, {
          dx: drag.baseOffsetX + dxNorm,
          dy: drag.baseOffsetY + dyNorm,
        });
      }
    },
    [onUpdatePhotoAdjustment, onUpdateElementTransform]
  );

  const handlePointerUp = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    if (panDragRef.current?.pointerId === e.pointerId) {
      panDragRef.current = null;
      e.currentTarget.releasePointerCapture?.(e.pointerId);
    }
  }, []);

  const handlePointerCancel = useCallback(() => {
    panDragRef.current = null;
  }, []);

  return {
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    handlePointerCancel,
  };
}
