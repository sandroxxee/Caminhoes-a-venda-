import React from 'react';
import {
  ArrowLeft,
  Film,
  Server,
  Cpu,
  CheckCircle2,
  Sliders,
  ShieldCheck,
  ExternalLink,
} from 'lucide-react';
import { useApp } from '../context/AppContext';

export const AdminGuiaVideoPage: React.FC = () => {
  const { navigate } = useApp();

  return (
    <div className="site-container py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white dark:bg-[#0b162f] p-6 rounded-3xl border border-slate-200 dark:border-blue-500/25 shadow-sm">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-500/15 border border-blue-200 dark:border-blue-400/30 flex items-center justify-center shrink-0">
            <Film className="w-6 h-6 text-[#1877f2] dark:text-[#38bdf8]" />
          </div>
          <div>
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#1877f2] dark:text-[#38bdf8]">
              Pipeline Local Zero-API · FFmpeg &amp; Canvas
            </span>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white text-crisp">
              Guia Técnico de Vídeo &amp; Exportação MP4 Social
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
              Especificação oficial dos endpoints locais `/api/video/finalize-mp4` e `/api/video/export-facebook` sem consumo de API paga.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => navigate('/admin/desenvolvedor')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#071024] dark:hover:bg-blue-900/40 border border-slate-200 dark:border-blue-500/30 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" /> Voltar ao Painel Técnico
          </button>
          <button
            type="button"
            onClick={() => navigate('/painel/estudio-ia')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1877f2] hover:bg-[#1465d1] text-white text-xs font-extrabold cursor-pointer"
          >
            <span>Abrir Laboratório Visual</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white dark:bg-[#0b162f] p-6 rounded-3xl border border-slate-200 dark:border-blue-500/25 space-y-4">
          <div className="flex items-center gap-2.5">
            <Server className="w-5 h-5 text-[#1877f2] dark:text-[#38bdf8]" />
            <h2 className="text-base font-black text-slate-900 dark:text-white">
              1. Finalização Universal MP4 (`POST /api/video/finalize-mp4`)
            </h2>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Recebe o WebM gravado localmente pelo navegador (`OffscreenCanvas` / `MediaRecorder`), corrige metadados de duração e transcodifica com FFmpeg no servidor Express para compatibilidade imediata em iOS, Android, WhatsApp Status, Instagram Reels e Facebook.
          </p>
          <ul className="space-y-2 text-xs text-slate-700 dark:text-slate-200">
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-[#4ade80] shrink-0 mt-0.5" />
              <span><strong>Codec de vídeo:</strong> `libx264` High Profile (`4.2`), pixel format `yuv420p`, espaço de cor `BT.709`.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-[#4ade80] shrink-0 mt-0.5" />
              <span><strong>Cadência e GOP:</strong> `30 fps CFR` (`-vsync cfr -r 30`), Closed GOP de 2 segundos (`-g 60 -keyint_min 60 -sc_threshold 0`).</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-[#4ade80] shrink-0 mt-0.5" />
              <span><strong>Áudio e streaming:</strong> `AAC 128 kbps` (44.1 kHz estéreo) + `-movflags +faststart` (`moov` no início do arquivo).</span>
            </li>
          </ul>
        </section>

        <section className="bg-white dark:bg-[#0b162f] p-6 rounded-3xl border border-slate-200 dark:border-blue-500/25 space-y-4">
          <div className="flex items-center gap-2.5">
            <Sliders className="w-5 h-5 text-emerald-600 dark:text-[#4ade80]" />
            <h2 className="text-base font-black text-slate-900 dark:text-white">
              2. Otimizador Facebook Feed (`POST /api/video/export-facebook`)
            </h2>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Redimensiona qualquer vídeo MP4, WebM ou MOV (até 80 MB) para os formatos recomendados da Meta sem necessidade de chave de API externa.
          </p>
          <ul className="space-y-2 text-xs text-slate-700 dark:text-slate-200">
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-[#4ade80] shrink-0 mt-0.5" />
              <span><strong>Proporções suportadas:</strong> `4:5` (`1080x1350`) e `1:1` (`1080x1080`) com corte inteligente (`crop` ou `pad`).</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-[#4ade80] shrink-0 mt-0.5" />
              <span><strong>Controle VBV e validação:</strong> bitrate calibrado (~5.0–5.5 Mbps) com inspeção automática via `ffprobe` nos headers da resposta.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-[#4ade80] shrink-0 mt-0.5" />
              <span><strong>Limpeza garantida:</strong> arquivos temporários são removidos do `os.tmpdir()` no bloco `finally` após o envio.</span>
            </li>
          </ul>
        </section>

        <section className="bg-white dark:bg-[#0b162f] p-6 rounded-3xl border border-slate-200 dark:border-blue-500/25 space-y-3">
          <div className="flex items-center gap-2.5">
            <Cpu className="w-5 h-5 text-sky-600 dark:text-[#38bdf8]" />
            <h2 className="text-base font-black text-slate-900 dark:text-white">
              3. Renderização no Navegador (`localVideoRenderer.ts`)
            </h2>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Utiliza `OffscreenCanvas` em Web Worker (`videoFrameWorker.ts`) com fallback automático para compositor em memória principal, mapa de profundidade local (`localDepthService.ts`) e liberação explícita de buffers ao concluir ou cancelar.
          </p>
        </section>

        <section className="bg-white dark:bg-[#0b162f] p-6 rounded-3xl border border-slate-200 dark:border-blue-500/25 space-y-3">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-amber-600 dark:text-[#fde047]" />
            <h2 className="text-base font-black text-slate-900 dark:text-white">
              4. Controle de Acesso &amp; Uso
            </h2>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Os endpoints `/api/video/finalize-mp4` e `/api/video/export-facebook` exigem sessão autenticada e operam 100% no servidor próprio com FFmpeg, sem cobrança por token ou dependência de API paga externa.
          </p>
        </section>
      </div>
    </div>
  );
};
