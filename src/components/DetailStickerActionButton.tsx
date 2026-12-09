import React, { useState, useEffect, memo } from 'react';
import { DynamicSiteIcon } from './Icons3D';
import type { SiteIconKey } from '../utils/siteAppearance';

export interface DetailStickerActionButtonProps {
  iconKey?: SiteIconKey;
  iconSrc?: string;
  label: string;
  onClick: () => void;
  fallbackIcon: React.ReactNode;
  testId?: string;
  active?: boolean;
  activeTone?: 'rose' | 'emerald' | 'amber' | 'blue';
  ariaPressed?: boolean;
}

const ACTIVE_DOT_MAP: Record<NonNullable<DetailStickerActionButtonProps['activeTone']>, string> = {
  rose: 'bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.65)]',
  emerald: 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.65)]',
  amber: 'bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.65)]',
  blue: 'bg-blue-500 shadow-[0_0_8px_rgba(59,130,246,0.65)]',
};

/**
 * Loose borderless 3D icon action button (enlarged on desktop) featuring photorealistic
 * 3D studio assets so vehicle photos remain the primary focal anchor on detail views.
 */
export const DetailStickerActionButton: React.FC<DetailStickerActionButtonProps> = memo(
  ({
    iconKey,
    iconSrc,
    label,
    onClick,
    fallbackIcon,
    testId,
    active = false,
    activeTone = 'blue',
    ariaPressed,
  }) => {
    const [imgFailed, setImgFailed] = useState(false);

    useEffect(() => {
      setImgFailed(false);
    }, [iconSrc, iconKey]);

    return (
      <button
        type="button"
        data-testid={testId}
        aria-label={label}
        aria-pressed={ariaPressed}
        title={label}
        onClick={onClick}
        className={`group relative shrink-0 w-11 h-11 md:w-12 md:h-12 rounded-2xl border-0 bg-transparent hover:bg-slate-100/55 dark:hover:bg-white/5 flex items-center justify-center cursor-pointer transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 active:scale-95 ${
          active ? 'scale-105' : ''
        }`}
      >
        {iconKey ? (
          <span className="icon-3d-stage w-8 h-8 md:w-10 md:h-10">
            <DynamicSiteIcon iconKey={iconKey} preset="action" />
          </span>
        ) : imgFailed || !iconSrc ? (
          <span className="w-6 h-6 flex items-center justify-center text-slate-700 dark:text-slate-200">
            {fallbackIcon}
          </span>
        ) : (
          <img
            src={iconSrc}
            alt=""
            aria-hidden="true"
            width={40}
            height={40}
            draggable={false}
            loading="eager"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="icon-3d-img w-8 h-8 md:w-10 md:h-10 object-contain select-none pointer-events-none transform-gpu"
          />
        )}

        {active && (
          <span
            aria-hidden="true"
            className={`absolute -bottom-0.5 left-1/2 -translate-x-1/2 w-5 h-[3px] rounded-full ${ACTIVE_DOT_MAP[activeTone]}`}
          />
        )}

        {/* Quiet desktop hover/focus tooltip so secondary labels never compete with vehicle photography */}
        <span
          role="tooltip"
          className="pointer-events-none hidden md:block opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity duration-150 absolute top-full mt-1.5 left-1/2 -translate-x-1/2 z-30 whitespace-nowrap rounded-lg bg-slate-900/95 dark:bg-slate-950 text-white text-[11px] font-semibold px-2.5 py-1 shadow-md border border-white/10"
        >
          {label}
        </span>
      </button>
    );
  }
);

DetailStickerActionButton.displayName = 'DetailStickerActionButton';
