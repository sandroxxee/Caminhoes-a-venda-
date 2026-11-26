import React from 'react';
import { Smartphone, Square, RectangleVertical, Monitor } from 'lucide-react';
import type { CreativeFormatId, CreativeThemeId } from '../../utils/socialCreativeStudio';

export type InspectorTab = 'visual' | 'reels' | 'textos' | 'legendas';
export type CaptionChannel = 'whatsapp' | 'instagramFeed' | 'reelsStatus';
export type PreviewMode = 'static' | 'reels';
export type StudioWorkspaceMode = 'individual' | 'feirao';

export function triggerDownloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export const FORMAT_ICONS: Record<CreativeFormatId, React.ComponentType<{ className?: string }>> = {
  'status-reels': Smartphone,
  'insta-square': Square,
  'insta-portrait': RectangleVertical,
  'whatsapp-wide': Monitor,
};

export const ThemeMiniPreviewSwatch: React.FC<{ themeId: CreativeThemeId; accent: string }> = ({
  themeId,
  accent,
}) => {
  if (themeId === 'vitrine-clara') {
    return (
      <span className="w-10 h-11 rounded-lg border border-slate-300 shrink-0 flex flex-col justify-between p-1 overflow-hidden bg-[#f8fafc]">
        <span className="flex items-center justify-between">
          <span className="w-1/2 h-1 rounded-full bg-slate-900 block" />
          <span className="w-2 h-1 rounded-full block" style={{ backgroundColor: accent }} />
        </span>
        <span className="w-full h-4 rounded-[3px] bg-slate-200 border border-slate-300 block" />
        <span className="w-full h-2.5 rounded-[3px] bg-[#0f172a] flex items-center justify-between px-0.5">
          <span className="w-3/5 h-1 rounded-full bg-white/90 block" />
          <span className="w-1.5 h-1.5 rounded-[1px] bg-emerald-400 block" />
        </span>
      </span>
    );
  }

  if (themeId === 'anuncio-oficial') {
    return (
      <span className="w-10 h-11 rounded-lg border border-orange-400/50 shrink-0 flex flex-col justify-between p-1 overflow-hidden bg-gradient-to-b from-[#020617] via-[#07163b] to-[#01030a]">
        <span className="w-full h-1 rounded-sm bg-orange-500 border-b border-yellow-300 block" />
        <span className="w-full h-3.5 rounded-[2px] bg-blue-950 border border-orange-400/60 block" />
        <span className="grid grid-cols-3 gap-0.5">
          <span className="h-1.5 rounded-[1px] bg-orange-400/80 border border-orange-400/50" />
          <span className="h-1.5 rounded-[1px] bg-orange-400/60 border border-orange-400/50" />
          <span className="h-1.5 rounded-[1px] bg-orange-400/80 border border-orange-400/50" />
        </span>
        <span className="space-y-0.5">
          <span className="w-full h-1 rounded-[2px] bg-orange-500 block" />
          <span className="w-full h-1 rounded-full bg-emerald-400 block" />
        </span>
      </span>
    );
  }

  if (themeId === 'supremo-concessionaria') {
    return (
      <span className="w-10 h-11 rounded-lg border border-yellow-400/50 shrink-0 flex flex-col justify-between p-1 overflow-hidden bg-gradient-to-b from-[#020617] via-[#051336] to-[#01040f]">
        <span className="w-full h-1 rounded-sm bg-yellow-400 border-b border-white block" />
        <span className="w-full h-3.5 rounded-[2px] bg-blue-900/90 border border-yellow-400/60 block" />
        <span className="grid grid-cols-3 gap-0.5">
          <span className="h-1.5 rounded-[1px] bg-sky-400/80 border border-yellow-400/50" />
          <span className="h-1.5 rounded-[1px] bg-sky-400/60 border border-yellow-400/50" />
          <span className="h-1.5 rounded-[1px] bg-sky-400/80 border border-yellow-400/50" />
        </span>
        <span className="space-y-0.5">
          <span className="w-full h-1 rounded-[2px] bg-yellow-400 block" />
          <span className="w-full h-1 rounded-full bg-emerald-400 block" />
        </span>
      </span>
    );
  }

  // concessionaria-ouro
  return (
    <span className="w-10 h-11 rounded-lg border border-blue-400/35 shrink-0 flex flex-col justify-between p-1 overflow-hidden bg-gradient-to-b from-[#06183f] via-[#0c2d6b] to-[#041028]">
      <span className="w-full h-1 rounded-sm bg-white/90 border-b border-amber-400/70 block" />
      <span className="w-full h-3.5 rounded-[2px] bg-sky-300/75 border border-white/25 block" />
      <span className="grid grid-cols-3 gap-0.5">
        <span className="h-1.5 rounded-[1px] bg-sky-300/65 border border-amber-400/70" />
        <span className="h-1.5 rounded-[1px] bg-sky-300/55 border border-amber-400/70" />
        <span className="h-1.5 rounded-[1px] bg-sky-300/65 border border-amber-400/70" />
      </span>
      <span className="space-y-0.5">
        <span className="w-full h-1 rounded-[2px] block" style={{ backgroundColor: accent }} />
        <span className="w-full h-1 rounded-full bg-[#22c55e] block" />
      </span>
    </span>
  );
};
