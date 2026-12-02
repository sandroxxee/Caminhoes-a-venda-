import React from 'react';
import {
  ListOrdered,
  Play,
  Pause,
  RotateCcw,
  Trash2,
  XCircle,
  CheckCircle2,
  AlertTriangle,
  Clock,
  RefreshCw,
} from 'lucide-react';
import {
  VideoQueueJob,
  getVideoQueueCounts,
} from '../utils/videoJobQueue';

interface VideoJobQueuePanelProps {
  jobs: VideoQueueJob[];
  paused: boolean;
  resumedNoticeCount: number;
  activeJobId: string | null;
  onTogglePaused: () => void;
  onCancelJob: (jobId: string) => void;
  onRetryJob: (jobId: string) => void;
  onRemoveJob: (jobId: string) => void;
  onClearFinished: () => void;
  onDismissResumedNotice: () => void;
}

function getStatusBadge(job: VideoQueueJob) {
  switch (job.status) {
    case 'processing':
      return {
        label: 'Processando',
        className:
          'bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-600/25 dark:text-[#38bdf8] dark:border-blue-400/40',
        icon: <RefreshCw className="w-3 h-3 animate-spin shrink-0" />,
      };
    case 'queued':
      return {
        label: job.resumeCount > 0 ? `Retomado (${job.resumeCount}x)` : 'Na fila',
        className:
          'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-500/20 dark:text-[#fde047] dark:border-amber-400/40',
        icon: <Clock className="w-3 h-3 shrink-0" />,
      };
    case 'completed':
      return {
        label: 'Concluído',
        className:
          'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-500/20 dark:text-[#4ade80] dark:border-emerald-400/40',
        icon: <CheckCircle2 className="w-3 h-3 shrink-0" />,
      };
    case 'failed':
      return {
        label: 'Falhou',
        className:
          'bg-red-100 text-red-800 border-red-200 dark:bg-red-500/20 dark:text-red-300 dark:border-red-400/40',
        icon: <AlertTriangle className="w-3 h-3 shrink-0" />,
      };
    case 'cancelled':
      return {
        label: 'Cancelado',
        className:
          'bg-slate-200 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-600',
        icon: <XCircle className="w-3 h-3 shrink-0" />,
      };
  }
}

export const VideoJobQueuePanel: React.FC<VideoJobQueuePanelProps> = ({
  jobs,
  paused,
  resumedNoticeCount,
  activeJobId,
  onTogglePaused,
  onCancelJob,
  onRetryJob,
  onRemoveJob,
  onClearFinished,
  onDismissResumedNotice,
}) => {
  if (jobs.length === 0) return null;

  const counts = getVideoQueueCounts(jobs);
  const hasFinished = counts.completed + counts.failed + counts.cancelled > 0;
  const orderedJobs = [...jobs].sort((a, b) => {
    const priority = (status: VideoQueueJob['status']) => {
      if (status === 'processing') return 0;
      if (status === 'queued') return 1;
      if (status === 'failed') return 2;
      if (status === 'completed') return 3;
      return 4;
    };
    const pDiff = priority(a.status) - priority(b.status);
    if (pDiff !== 0) return pDiff;
    return b.createdAt - a.createdAt;
  });

  return (
    <section
      data-testid="video-job-queue-panel"
      aria-label="Fila persistente de solicitações de vídeo"
      className="rounded-lg border border-slate-200 dark:border-blue-500/25 bg-slate-50 dark:bg-[#050c1d] p-3 space-y-2.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <ListOrdered className="w-4 h-4 text-[#1877f2] dark:text-[#38bdf8] shrink-0" />
          <span className="text-xs font-extrabold text-slate-800 dark:text-white truncate">
            Fila Persistente de Vídeos
          </span>
          <span className="text-[10.5px] font-bold px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 dark:bg-[#0b1836] dark:text-slate-200 tabular-nums">
            {counts.pending > 0
              ? `${counts.processing > 0 ? '1 ativa · ' : ''}${counts.queued} na fila`
              : `${counts.total} no histórico`}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {counts.pending > 0 && (
            <button
              type="button"
              data-testid="queue-pause-toggle-btn"
              onClick={onTogglePaused}
              className={`px-2.5 py-1 rounded text-[11px] font-extrabold inline-flex items-center gap-1 border transition-colors cursor-pointer ${
                paused
                  ? 'bg-emerald-600 hover:bg-emerald-500 text-white border-emerald-500'
                  : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-300 dark:bg-[#09132b] dark:hover:bg-[#0d1c3d] dark:text-slate-200 dark:border-blue-500/30'
              }`}
            >
              {paused ? (
                <>
                  <Play className="w-3 h-3" /> Retomar Fila
                </>
              ) : (
                <>
                  <Pause className="w-3 h-3" /> Pausar Fila
                </>
              )}
            </button>
          )}
          {hasFinished && (
            <button
              type="button"
              data-testid="queue-clear-finished-btn"
              onClick={onClearFinished}
              className="px-2 py-1 rounded text-[11px] font-bold text-slate-600 hover:text-red-700 dark:text-slate-300 dark:hover:text-white bg-white hover:bg-red-50 dark:bg-[#09132b] dark:hover:bg-red-950/50 border border-slate-200 dark:border-blue-500/25 inline-flex items-center gap-1 transition-colors cursor-pointer"
            >
              <Trash2 className="w-3 h-3" /> Limpar
            </button>
          )}
        </div>
      </div>

      {resumedNoticeCount > 0 && (
        <div
          data-testid="queue-auto-resumed-banner"
          className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-blue-50 border border-blue-200 text-blue-900 dark:bg-blue-950/50 dark:border-blue-400/35 dark:text-blue-100 text-[11px]"
        >
          <span className="font-semibold">
            {resumedNoticeCount === 1
              ? '1 solicitação interrompida foi recuperada do armazenamento local e retomada automaticamente.'
              : `${resumedNoticeCount} solicitações interrompidas foram recuperadas e retomadas automaticamente.`}
          </span>
          <button
            type="button"
            onClick={onDismissResumedNotice}
            className="text-[10.5px] font-extrabold underline shrink-0 cursor-pointer"
          >
            Ocultar
          </button>
        </div>
      )}

      {paused && counts.queued > 0 && (
        <div className="px-2.5 py-1.5 rounded bg-amber-50 border border-amber-200 text-amber-900 dark:bg-amber-950/40 dark:border-amber-400/35 dark:text-amber-100 text-[11px] font-semibold">
          Fila pausada — {counts.queued} solicitação(ões) salva(s) aguardando retomada.
        </div>
      )}

      <div className="space-y-1.5 max-h-56 overflow-y-auto pr-0.5">
        {orderedJobs.map((job) => {
          const badge = getStatusBadge(job);
          const isCurrentActive = job.id === activeJobId;
          const timeLabel = new Date(job.createdAt).toLocaleTimeString('pt-BR', {
            hour: '2-digit',
            minute: '2-digit',
          });
          const resLabel =
            job.engineMode === 'local'
              ? job.resolution.toUpperCase()
              : `${job.aiResolution.toUpperCase()} IA`;

          return (
            <div
              key={job.id}
              data-testid={`queue-job-item-${job.id}`}
              className={`rounded-md border px-2.5 py-2 flex items-start justify-between gap-2 text-xs transition-colors ${
                isCurrentActive
                  ? 'bg-white border-blue-300 dark:bg-[#09132b] dark:border-[#38bdf8]/50'
                  : 'bg-white/80 border-slate-200 dark:bg-[#09132b]/70 dark:border-blue-500/20'
              }`}
            >
              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-extrabold ${badge.className}`}
                  >
                    {badge.icon}
                    {badge.label}
                  </span>
                  <span className="font-extrabold text-slate-900 dark:text-white truncate max-w-[220px]">
                    {job.label}
                  </span>
                  <span className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                    {resLabel} · {job.formatMode === 'both' ? '9:16 + 16:9' : job.formatMode} · {job.duration} · {timeLabel}
                  </span>
                </div>

                {job.errorMessage ? (
                  <p className="text-[11px] text-red-700 dark:text-red-300 line-clamp-2">
                    {job.errorMessage}
                  </p>
                ) : job.lastProgressNote ? (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {job.lastProgressNote}
                  </p>
                ) : null}

                {job.status === 'completed' && job.resultClipsMeta.length > 0 && (
                  <p className="text-[10.5px] text-emerald-700 dark:text-emerald-300 font-semibold tabular-nums">
                    {job.resultClipsMeta
                      .map((c) => `${c.aspectRatio} (${c.resolutionLabel})`)
                      .join(' · ')}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-1 shrink-0 pt-0.5">
                {(job.status === 'queued' || job.status === 'processing') && (
                  <button
                    type="button"
                    title="Cancelar solicitação"
                    onClick={() => onCancelJob(job.id)}
                    className="p-1 rounded text-slate-500 hover:text-red-600 dark:text-slate-400 dark:hover:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                  </button>
                )}
                {(job.status === 'failed' || job.status === 'cancelled' || job.status === 'completed') &&
                  job.photos.length > 0 && (
                    <button
                      type="button"
                      title={job.status === 'completed' ? 'Gerar novamente' : 'Tentar novamente'}
                      onClick={() => onRetryJob(job.id)}
                      className="p-1 rounded text-slate-500 hover:text-[#1877f2] dark:text-slate-400 dark:hover:text-[#38bdf8] hover:bg-blue-50 dark:hover:bg-blue-950/40 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  )}
                {job.status !== 'processing' && (
                  <button
                    type="button"
                    title="Remover da fila"
                    onClick={() => onRemoveJob(job.id)}
                    className="p-1 rounded text-slate-400 hover:text-red-600 dark:hover:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
