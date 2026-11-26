import React from 'react';
import { Check, Copy, ExternalLink } from 'lucide-react';
import { buildWhatsAppShareUrl } from '../../utils/smartShare';

export type CaptionChannel = 'whatsapp' | 'instagramFeed' | 'reelsStatus';

export interface CreativeLegendasTabProps {
  captionChannel: CaptionChannel;
  effectiveCaptions: Record<CaptionChannel, string>;
  copiedKey: string | null;
  onSelectChannel: (channel: CaptionChannel) => void;
  onUpdateCustomCaption: (channel: CaptionChannel, text: string) => void;
  onCopyCaption: (channel: CaptionChannel) => Promise<void>;
}

export const CreativeLegendasTab: React.FC<CreativeLegendasTabProps> = ({
  captionChannel,
  effectiveCaptions,
  copiedKey,
  onSelectChannel,
  onUpdateCustomCaption,
  onCopyCaption,
}) => {
  const CHANNELS: { id: CaptionChannel; label: string }[] = [
    { id: 'whatsapp', label: 'WhatsApp' },
    { id: 'instagramFeed', label: 'Instagram' },
    { id: 'reelsStatus', label: 'Reels / Status' },
  ];

  return (
    <div className="space-y-3">
      {/* Channel Switcher */}
      <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-[#050c1d] rounded-lg border border-slate-200 dark:border-blue-500/20">
        {CHANNELS.map((ch) => (
          <button
            key={ch.id}
            type="button"
            onClick={() => onSelectChannel(ch.id)}
            className={`py-1.5 px-2 rounded text-[11px] font-extrabold transition-colors cursor-pointer whitespace-nowrap ${
              captionChannel === ch.id
                ? 'bg-[#1877f2] text-white'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {ch.label}
          </button>
        ))}
      </div>

      {/* Caption Textarea & Character Count */}
      <div className="space-y-1">
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-bold text-slate-600 dark:text-slate-300">
            Legenda pronta (editável)
          </span>
          <span className="text-slate-500 dark:text-slate-400 tabular-nums">
            {effectiveCaptions[captionChannel]?.length || 0} caracteres
          </span>
        </div>
        <textarea
          rows={8}
          value={effectiveCaptions[captionChannel] || ''}
          onChange={(e) => onUpdateCustomCaption(captionChannel, e.target.value)}
          className="w-full p-3 rounded-xl bg-slate-50 dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/30 text-xs text-slate-900 dark:text-slate-100 leading-relaxed focus:outline-none focus:border-[#1877f2]"
        />
      </div>

      {/* Copy and External Action Buttons */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => void onCopyCaption(captionChannel)}
          className="flex-1 py-2.5 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
        >
          {copiedKey === `caption-${captionChannel}` ? (
            <>
              <Check className="w-4 h-4" />
              <span>Copiado!</span>
            </>
          ) : (
            <>
              <Copy className="w-4 h-4" />
              <span>Copiar Legenda</span>
            </>
          )}
        </button>

        {captionChannel === 'whatsapp' && (
          <a
            href={buildWhatsAppShareUrl(effectiveCaptions.whatsapp || '')}
            target="_blank"
            rel="noopener noreferrer"
            className="py-2.5 px-3 rounded-lg border border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-[#4ade80] text-xs font-extrabold inline-flex items-center gap-1.5"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>WhatsApp</span>
          </a>
        )}
      </div>
    </div>
  );
};
