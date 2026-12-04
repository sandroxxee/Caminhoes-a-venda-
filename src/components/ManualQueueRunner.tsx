import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Link2,
  Play,
  Rss,
  SkipForward,
  Sparkles,
} from 'lucide-react';
import type { DistributionTaskItem } from '../utils/multichannelEngine';
import { PLACEMENT_FORMAT_SPECS, formatCurrencyBrl } from '../utils/multichannelEngine';
import {
  getManualQueueCandidates,
  isSafeHttpUrl,
  resolveManualComposerTarget,
} from '../utils/multichannelQueueHelpers';

interface ManualQueueRunnerProps {
  distributions: DistributionTaskItem[];
  onConfirmPublished: (taskId: string, publishedUrl?: string) => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

export const ManualQueueRunner: React.FC<ManualQueueRunnerProps> = ({
  distributions,
  onConfirmPublished,
  onNotify,
}) => {
  const candidates = useMemo(() => getManualQueueCandidates(distributions), [distributions]);
  const [selectedTaskId, setSelectedTaskId] = useState<string>('');
  const [publishedUrlInput, setPublishedUrlInput] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (candidates.length === 0) {
      setSelectedTaskId('');
      return;
    }
    if (!candidates.some((c) => c.id === selectedTaskId)) {
      setSelectedTaskId(candidates[0].id);
      setPublishedUrlInput('');
    }
  }, [candidates, selectedTaskId]);

  const activeIndex = useMemo(() => {
    if (candidates.length === 0) return -1;
    const idx = candidates.findIndex((c) => c.id === selectedTaskId);
    return idx >= 0 ? idx : 0;
  }, [candidates, selectedTaskId]);

  const currentTask = activeIndex >= 0 ? candidates[activeIndex] : null;
  const publishedCount = useMemo(
    () => distributions.filter((d) => d.status === 'publicado').length,
    [distributions]
  );
  const totalInRun = publishedCount + candidates.length;
  const progressPct = totalInRun > 0 ? Math.round((publishedCount / totalInRun) * 100) : 0;

  if (!currentTask) {
    return (
      <div
        data-testid="mc-manual-runner-empty"
        className="rounded-2xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/70 dark:bg-emerald-950/20 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
      >
        <div className="flex items-center gap-2.5">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <div>
            <div className="text-xs font-black text-slate-900 dark:text-white">
              Fila Manual 1-a-1 zerada ({publishedCount} publicado(s) no histórico)
            </div>
            <div className="text-[11px] text-slate-600 dark:text-slate-300">
              Adicione veículos na aba &ldquo;1. Distribuição&rdquo; para publicar rapidamente nas suas contas logadas (FB Marketplace, Grupos, Instagram, OLX, TikTok, WhatsApp).
            </div>
          </div>
        </div>
      </div>
    );
  }

  const composer = resolveManualComposerTarget(currentTask);
  const placementSpec = PLACEMENT_FORMAT_SPECS[currentTask.placementId];
  const fullCopyText = [currentTask.headline, '', currentTask.description].filter(Boolean).join('\n');

  const copyCaption = async (silent = false) => {
    try {
      await navigator.clipboard.writeText(fullCopyText);
      setCopiedId(currentTask.id);
      window.setTimeout(() => setCopiedId((prev) => (prev === currentTask.id ? null : prev)), 2200);
      if (!silent) {
        onNotify(`Texto adaptado para ${composer.shortName} copiado!`, 'success');
      }
    } catch {
      if (!silent) {
        onNotify('Não foi possível acessar a área de transferência.', 'error');
      }
    }
  };

  const handleDownloadMedia = async () => {
    const imgUrl = currentTask.truckImageUrl;
    if (!imgUrl || !isSafeHttpUrl(imgUrl)) {
      onNotify('Este item não possui foto pública direta para download.', 'info');
      return;
    }
    try {
      const resp = await fetch(imgUrl);
      if (!resp.ok) throw new Error('fetch_failed');
      const blob = await resp.blob();
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objUrl;
      const slug = currentTask.truckTitle
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 42);
      a.download = `${slug || 'veiculo'}-${currentTask.placementId}.jpg`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(objUrl), 1500);
      onNotify('Foto baixada! Basta anexar na aba aberta da rede.', 'success');
    } catch {
      onNotify('Download bloqueado pela origem da foto. Clique com botão direito na miniatura para salvar.', 'info');
    }
  };

  const handleConfirm = async () => {
    const trimmedUrl = publishedUrlInput.trim();
    if (trimmedUrl && !isSafeHttpUrl(trimmedUrl)) {
      onNotify('Informe uma URL válida começando com https:// ou deixe em branco.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      await onConfirmPublished(currentTask.id, trimmedUrl || undefined);
      setPublishedUrlInput('');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSkip = () => {
    if (candidates.length <= 1) return;
    const nextIdx = (activeIndex + 1) % candidates.length;
    setSelectedTaskId(candidates[nextIdx].id);
    setPublishedUrlInput('');
  };

  return (
    <div
      data-testid="mc-manual-queue-runner"
      className="rounded-2xl border-2 border-[#1877f2]/40 dark:border-[#38bdf8]/40 bg-white dark:bg-[#0b162f] p-4 shadow-sm space-y-3"
    >
      {/* Top Runner Header + Progress */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-200 dark:border-blue-900/50">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-[#1877f2] text-white text-[10px] font-black uppercase tracking-wider shrink-0">
            <Play className="w-3 h-3" />
            Fila Manual 1-a-1
          </span>
          <h3 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white truncate">
            Logar na Conta e Divulgar — Item {activeIndex + 1} de {candidates.length} pendente(s)
          </h3>
        </div>
        <div className="flex items-center gap-2 text-[11px] font-bold text-slate-600 dark:text-slate-300">
          <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-black tabular-nums">
            {publishedCount} publicado(s)
          </span>
          <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-800 dark:text-amber-300 font-black tabular-nums">
            {candidates.length} na fila
          </span>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-blue-950 overflow-hidden">
        <div
          className="h-full rounded-full bg-gradient-to-r from-[#1877f2] to-emerald-500 transition-all duration-300"
          style={{ width: `${Math.max(8, progressPct)}%` }}
        />
      </div>

      {/* Main Split: Active Item Executor + Pending Queue Selector */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3.5">
        {/* Left 8 cols: Active Step-by-step Card */}
        <div className="xl:col-span-8 space-y-3">
          {/* Vehicle + Destination */}
          <div className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/20">
            {currentTask.truckImageUrl ? (
              <img
                src={currentTask.truckImageUrl}
                alt={currentTask.truckTitle}
                className="w-16 h-12 rounded-lg object-cover border border-slate-200 dark:border-blue-500/25 shrink-0"
              />
            ) : (
              <div className="w-16 h-12 rounded-lg bg-slate-200 dark:bg-slate-800 flex items-center justify-center text-[10px] font-bold text-slate-500 shrink-0">
                Sem foto
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-black text-slate-900 dark:text-white truncate">
                  {currentTask.truckTitle}
                </span>
                {currentTask.truckPrice > 0 && (
                  <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-black tabular-nums">
                    {formatCurrencyBrl(currentTask.truckPrice)}
                  </span>
                )}
                <span className="px-2 py-0.5 rounded bg-blue-500/15 text-[#1877f2] dark:text-[#38bdf8] text-[10px] font-extrabold">
                  {placementSpec?.label || composer.shortName}
                </span>
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                {composer.accountHint} · Mídia: {composer.mediaHint}
              </div>
            </div>
          </div>

          {/* Caption Preview */}
          <div className="rounded-xl bg-slate-50 dark:bg-[#060f24] border border-dashed border-slate-300 dark:border-blue-500/30 p-2.5">
            <div className="flex items-center justify-between gap-2 mb-1">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Texto + Link UTM prontos para colar ({composer.shortName})
              </span>
              {copiedId === currentTask.id && (
                <span className="text-[10px] font-extrabold text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1">
                  <Check className="w-3 h-3" /> Copiado!
                </span>
              )}
            </div>
            <p className="text-[11px] font-mono text-slate-700 dark:text-slate-200 whitespace-pre-line line-clamp-4 leading-relaxed">
              {fullCopyText}
            </p>
          </div>

          {/* Step 1-2-3 Action Buttons */}
          <div className="flex flex-wrap sm:flex-nowrap items-stretch gap-2">
            <button
              type="button"
              onClick={() => void copyCaption(false)}
              className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-[#060f24] hover:bg-slate-200 dark:hover:bg-white/10 border border-slate-300 dark:border-blue-500/30 text-slate-900 dark:text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition whitespace-nowrap shrink-0"
            >
              {copiedId === currentTask.id ? (
                <Check className="w-3.5 h-3.5 text-emerald-600" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>1. Copiar Texto</span>
            </button>

            <button
              type="button"
              onClick={() => void handleDownloadMedia()}
              className="px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-500/15 hover:bg-amber-100 dark:hover:bg-amber-500/25 border border-amber-300 dark:border-amber-500/35 text-amber-900 dark:text-amber-200 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>2. Baixar Foto</span>
            </button>

            <a
              href={composer.url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => void copyCaption(true)}
              data-testid="mc-runner-open-composer"
              className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-[#1877f2] hover:bg-[#0f5fc8] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition shadow-sm"
              title="Copia o texto automaticamente e abre o compositor oficial na sua conta logada"
            >
              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">3. {composer.actionLabel}</span>
            </a>
          </div>

          {/* Step 4: Paste Published URL + Confirm & Next */}
          <div className="pt-2 border-t border-slate-200 dark:border-blue-900/50 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <div className="relative flex-1">
              <Link2 className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="url"
                value={publishedUrlInput}
                onChange={(e) => setPublishedUrlInput(e.target.value)}
                placeholder="4. Cole aqui o link publicado (opcional) para auditoria..."
                className="w-full pl-8 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-[#060f24] border border-slate-300 dark:border-blue-500/30 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#1877f2]"
              />
            </div>

            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleConfirm()}
              data-testid="mc-runner-confirm-next"
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap transition"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{submitting ? 'Salvando...' : 'Confirmar & Próximo'}</span>
            </button>

            {candidates.length > 1 && (
              <button
                type="button"
                onClick={handleSkip}
                className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap transition"
              >
                <SkipForward className="w-3.5 h-3.5" />
                <span>Pular</span>
              </button>
            )}
          </div>
        </div>

        {/* Right 4 cols: Compact Pending Queue Picker */}
        <div className="xl:col-span-4 rounded-xl bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/20 p-2.5 flex flex-col gap-1.5 max-h-[260px] overflow-y-auto">
          <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 px-1 pb-1">
            Próximos da Fila ({candidates.length})
          </div>
          {candidates.map((item, idx) => {
            const isActive = item.id === currentTask.id;
            const target = resolveManualComposerTarget(item);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setSelectedTaskId(item.id);
                  setPublishedUrlInput('');
                }}
                className={`w-full text-left p-2 rounded-lg border text-xs transition cursor-pointer flex items-center justify-between gap-2 ${
                  isActive
                    ? 'bg-blue-50 dark:bg-blue-500/20 border-[#1877f2] dark:border-[#38bdf8]'
                    : 'bg-white dark:bg-[#0b162f] border-slate-200 dark:border-blue-500/15 hover:border-blue-400'
                }`}
              >
                <div className="min-w-0">
                  <div className="font-extrabold text-slate-900 dark:text-white truncate text-[11px]">
                    {idx + 1}. {target.shortName}
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                    {item.truckTitle}
                  </div>
                </div>
                <span
                  className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase shrink-0 ${
                    isActive
                      ? 'bg-[#1877f2] text-white'
                      : item.status === 'erro_integracao'
                        ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                        : 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                  }`}
                >
                  {isActive ? 'Em Foco' : item.status === 'erro_integracao' ? 'Fallback' : 'Fila'}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

interface MetaAiaFeedStripProps {
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

export const MetaAiaFeedStrip: React.FC<MetaAiaFeedStripProps> = ({ onNotify }) => {
  const [copied, setCopied] = useState(false);
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://caminhoesavenda.com';
  const xmlUrl = `${origin}/api/feeds/meta-aia.xml`;
  const csvUrl = `${origin}/api/feeds/meta-aia.csv`;

  const handleCopyFeed = async () => {
    try {
      await navigator.clipboard.writeText(xmlUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
      onNotify('URL do Feed Dinâmico Meta AIA (XML) copiada!', 'success');
    } catch {
      onNotify('Não foi possível copiar a URL do feed.', 'error');
    }
  };

  return (
    <div
      data-testid="mc-meta-aia-feed-strip"
      className="rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/70 dark:bg-emerald-950/20 px-3.5 py-2.5 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5"
    >
      <div className="flex items-start sm:items-center gap-2.5 min-w-0">
        <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
          <Rss className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-black text-slate-900 dark:text-white">
              Feed Dinâmico Meta AIA (Catálogo Automotivo 24h)
            </span>
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-600/15 text-emerald-800 dark:text-emerald-300 text-[10px] font-extrabold">
              <Sparkles className="w-3 h-3" /> Baixa automática de vendidos
            </span>
          </div>
          <p className="text-[11px] text-slate-600 dark:text-slate-300 truncate">
            Cole no Meta Commerce Manager para retargeting automático no Facebook, Marketplace, Instagram e Reels:{' '}
            <span className="font-mono text-emerald-800 dark:text-emerald-300">{xmlUrl}</span>
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={() => void handleCopyFeed()}
          className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer transition whitespace-nowrap"
        >
          {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copied ? 'Copiado' : 'Copiar XML'}</span>
        </button>
        <a
          href={xmlUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#0b162f] border border-emerald-300 dark:border-emerald-500/35 text-emerald-800 dark:text-emerald-300 text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap"
        >
          <ExternalLink className="w-3 h-3" />
          <span>Ver XML</span>
        </a>
        <a
          href={csvUrl}
          download="caminhoes-a-venda-meta-aia.csv"
          className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#0b162f] border border-slate-300 dark:border-blue-500/30 text-slate-700 dark:text-slate-200 text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap"
        >
          <Download className="w-3 h-3" />
          <span>CSV</span>
        </a>
      </div>
    </div>
  );
};
