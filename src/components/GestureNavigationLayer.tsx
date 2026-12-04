import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  evaluateEdgeSwipe,
  isEditableElement,
  shouldIgnoreSwipeTarget,
  type EdgeSwipeEvaluation,
} from '../utils/navigationHistory';

interface ActiveGestureVisual {
  direction: 'back' | 'forward';
  progress: number;
  shouldCommit: boolean;
  label: string;
}

export const GestureNavigationLayer: React.FC = () => {
  const {
    canGoBack,
    canGoForward,
    backDestination,
    forwardDestination,
    goBack,
    goForward,
  } = useApp();

  const [gestureVisual, setGestureVisual] = useState<ActiveGestureVisual | null>(null);

  const navRef = useRef({
    canGoBack,
    canGoForward,
    backLabel: backDestination?.label || 'Início',
    forwardLabel: forwardDestination?.label || 'Avançar',
    goBack,
    goForward,
  });

  navRef.current = {
    canGoBack,
    canGoForward,
    backLabel: backDestination?.label || 'Início',
    forwardLabel: forwardDestination?.label || 'Avançar',
    goBack,
    goForward,
  };

  // Global touch edge-swipe listener (left edge -> Voltar, right edge -> Avançar)
  useEffect(() => {
    if (typeof window === 'undefined') return;

    let tracking = false;
    let startX = 0;
    let startY = 0;
    let lastEval: EdgeSwipeEvaluation | null = null;

    const resetGesture = () => {
      tracking = false;
      lastEval = null;
      setGestureVisual(null);
    };

    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) {
        resetGesture();
        return;
      }
      if (shouldIgnoreSwipeTarget(e.target)) {
        tracking = false;
        return;
      }
      const touch = e.touches[0];
      const viewportWidth = window.innerWidth || 390;
      const edgeZonePx = viewportWidth < 768 ? 48 : 36;
      const nearLeft = touch.clientX <= edgeZonePx && navRef.current.canGoBack;
      const nearRight =
        touch.clientX >= viewportWidth - edgeZonePx && navRef.current.canGoForward;

      if (!nearLeft && !nearRight) {
        tracking = false;
        return;
      }

      tracking = true;
      startX = touch.clientX;
      startY = touch.clientY;
      lastEval = null;
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (!tracking || e.touches.length !== 1) return;
      const touch = e.touches[0];
      const evaluation = evaluateEdgeSwipe({
        startX,
        startY,
        currentX: touch.clientX,
        currentY: touch.clientY,
        viewportWidth: window.innerWidth || 390,
        canGoBack: navRef.current.canGoBack,
        canGoForward: navRef.current.canGoForward,
      });

      // Cancel gesture if user clearly started scrolling vertically
      if (!evaluation.active && Math.abs(touch.clientY - startY) > 26) {
        resetGesture();
        return;
      }

      lastEval = evaluation;
      if (evaluation.active && evaluation.direction) {
        setGestureVisual({
          direction: evaluation.direction,
          progress: evaluation.progress,
          shouldCommit: evaluation.shouldCommit,
          label:
            evaluation.direction === 'back'
              ? navRef.current.backLabel
              : navRef.current.forwardLabel,
        });
      } else {
        setGestureVisual(null);
      }
    };

    const handleTouchEnd = () => {
      if (!tracking) return;
      const evalToRun = lastEval;
      resetGesture();

      if (!evalToRun?.shouldCommit || !evalToRun.direction) return;

      try {
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          navigator.vibrate(12);
        }
      } catch {
        // Ignore haptics errors on unsupported devices
      }

      if (evalToRun.direction === 'back') {
        navRef.current.goBack();
      } else if (evalToRun.direction === 'forward') {
        navRef.current.goForward();
      }
    };

    window.addEventListener('touchstart', handleTouchStart, { passive: true });
    window.addEventListener('touchmove', handleTouchMove, { passive: true });
    window.addEventListener('touchend', handleTouchEnd, { passive: true });
    window.addEventListener('touchcancel', resetGesture, { passive: true });

    return () => {
      window.removeEventListener('touchstart', handleTouchStart);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchend', handleTouchEnd);
      window.removeEventListener('touchcancel', resetGesture);
    };
  }, []);

  // Desktop keyboard shortcuts: Alt + ArrowLeft (Voltar) / Alt + ArrowRight (Avançar)
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (isEditableElement(e.target)) return;

      if (e.key === 'ArrowLeft' && navRef.current.canGoBack) {
        e.preventDefault();
        navRef.current.goBack();
      } else if (e.key === 'ArrowRight' && navRef.current.canGoForward) {
        e.preventDefault();
        navRef.current.goForward();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  if (!gestureVisual) {
    return null;
  }

  const isBack = gestureVisual.direction === 'back';
  const offsetPx = Math.round(gestureVisual.progress * 20);
  const translateX = isBack ? offsetPx : -offsetPx;

  return (
    <div
      aria-live="polite"
      data-testid="gesture-nav-indicator"
      className={`fixed top-1/2 z-[90] pointer-events-none select-none ${
        isBack ? 'left-3' : 'right-3'
      }`}
      style={{
        transform: `translate3d(${translateX}px, -50%, 0) scale(${0.92 + gestureVisual.progress * 0.08})`,
        opacity: Math.max(0.35, gestureVisual.progress),
      }}
    >
      <div
        className={`flex items-center gap-2 px-3.5 py-2.5 rounded-2xl shadow-xl border text-xs font-extrabold whitespace-nowrap transition-colors duration-100 ${
          gestureVisual.shouldCommit
            ? 'bg-[#1d4ed8] text-white border-blue-400/70'
            : 'bg-white/95 text-slate-900 border-slate-200 dark:bg-[#09132b]/95 dark:text-white dark:border-blue-500/40'
        }`}
      >
        {isBack ? (
          <>
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span>Voltar · {gestureVisual.label}</span>
          </>
        ) : (
          <>
            <span>Avançar · {gestureVisual.label}</span>
            <ArrowRight className="w-4 h-4 shrink-0" />
          </>
        )}
      </div>
    </div>
  );
};
