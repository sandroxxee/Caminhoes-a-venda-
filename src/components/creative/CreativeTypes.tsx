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
  if (themeId === 'galeria-branca') {
    return (
      <span className="w-9 h-10 rounded-md border border-slate-300 shrink-0 flex flex-col justify-between p-1 overflow-hidden bg-[#f7f7f5]">
        <span className="w-1/2 h-0.5 rounded-full bg-slate-900 block" />
        <span className="w-full h-5 rounded-[2px] bg-slate-200 border border-slate-300/70 block" />
        <span className="space-y-0.5">
          <span className="w-3/4 h-1 rounded-full bg-slate-900 block" />
          <span className="w-1/2 h-0.5 rounded-full bg-slate-400 block" />
        </span>
      </span>
    );
  }

  if (themeId === 'assinatura-grafite') {
    return (
      <span className="w-9 h-10 rounded-md border border-slate-700 shrink-0 flex flex-col overflow-hidden bg-[#0b0e14]">
        <span className="w-full h-6 bg-slate-700/70 block" />
        <span className="w-full h-[1.5px] block" style={{ backgroundColor: accent }} />
        <span className="p-1 space-y-0.5 flex-1 flex flex-col justify-center">
          <span className="w-3/4 h-1 rounded-full bg-white block" />
          <span className="w-1/2 h-0.5 rounded-full bg-slate-400 block" />
        </span>
      </span>
    );
  }

  if (themeId === 'estudio-livre') {
    return (
      <span className="w-9 h-10 rounded-md border border-dashed border-slate-500 shrink-0 flex flex-col justify-between p-1 overflow-hidden bg-[#06080c]">
        <span className="flex items-center justify-between">
          <span className="w-2.5 h-1 rounded-full bg-white/70 block" />
          <span className="w-2 h-1 rounded-full border border-white/40 block" />
        </span>
        <span className="w-3/4 h-1.5 rounded-[1px] border border-amber-400/70 self-center block" />
        <span className="space-y-0.5">
          <span className="w-2/3 h-1 rounded-full bg-white block" />
          <span className="w-1/2 h-0.5 rounded-full block" style={{ backgroundColor: accent }} />
        </span>
      </span>
    );
  }

  // showroom-obsidian
  return (
    <span className="w-9 h-10 rounded-md border border-slate-700 shrink-0 flex flex-col justify-between p-1 overflow-hidden bg-gradient-to-b from-[#161c26] via-[#0d1118] to-[#05070a]">
      <span className="w-1/2 h-0.5 rounded-full bg-white/75 block" />
      <span className="space-y-0.5">
        <span className="w-2.5 h-[1.5px] block" style={{ backgroundColor: accent }} />
        <span className="w-4/5 h-1 rounded-full bg-white block" />
        <span className="w-1/2 h-1 rounded-full block" style={{ backgroundColor: accent }} />
      </span>
    </span>
  );
};
