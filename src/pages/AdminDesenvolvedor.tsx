import React, { useEffect, useState } from 'react';
import { useApp } from '../context/AppContext';
import { ArrowLeft, CheckCircle2, Server, Zap, ShieldCheck, Globe, Clock, RefreshCw, AlertTriangle, Share2, HardDrive } from 'lucide-react';
import { Icon3DTerminal } from '../components/Icons3D';
import { SupabaseProfileImporter } from '../components/SupabaseProfileImporter';
import { GeminiErrorDiagnosticPanel } from '../components/GeminiErrorDiagnosticPanel';
import { BrowserCacheCleanupModal } from '../components/BrowserCacheCleanupModal';
import { fetchGeminiDiagnostics } from '../services/geminiService';
import { getServerAuthHeaders } from '../services/authService';
import type { GeminiBackendErrorDiagnostic } from '../utils/videoDebugLogger';
import type { ProductionReadinessReport } from '../utils/runtimeMode';

export const AdminDesenvolvedor: React.FC = () => {
  const { navigate, showToast } = useApp();
  const [readiness, setReadiness] = useState<ProductionReadinessReport | null>(null);
  const [loadingReadiness, setLoadingReadiness] = useState(false);
  const [readinessError, setReadinessError] = useState<string | null>(null);
  const [geminiErrors, setGeminiErrors] = useState<GeminiBackendErrorDiagnostic[]>([]);
  const [loadingDiagnostics, setLoadingDiagnostics] = useState(false);
  const [showCleanupModal, setShowCleanupModal] = useState(false);

  const fetchReadiness = async () => {
    setLoadingReadiness(true);
    setReadinessError(null);
    try {
      const resp = await fetch('/api/system/readiness', {
        credentials: 'same-origin',
        headers: getServerAuthHeaders(),
      });
      if (resp.ok) {
        const data = (await resp.json()) as ProductionReadinessReport;
        setReadiness(data);
      } else {
        const errData = await resp.json().catch(() => ({}));
        setReadinessError(
          errData?.error || `Não foi possível carregar o checklist (HTTP ${resp.status}).`
        );
      }
    } catch {
      setReadinessError('Erro de conexão ao consultar /api/system/readiness.');
    } finally {
      setLoadingReadiness(false);
    }
  };

  const loadGeminiDiagnostics = async () => {
    setLoadingDiagnostics(true);
    try {
      const data = await fetchGeminiDiagnostics();
      if (data) {
        setGeminiErrors(data.errors);
      }
    } finally {
      setLoadingDiagnostics(false);
    }
  };

  useEffect(() => {
    fetchReadiness();
    void loadGeminiDiagnostics();
  }, []);

  return (
    <div className="site-container py-8 space-y-8">
      <div className="flex flex-wrap justify-between items-center gap-4 bg-white dark:bg-[#0b162f] p-6 rounded-3xl shadow-sm border border-slate-200 dark:border-blue-500/25">
        <div className="flex items-center gap-4">
          <div className="icon-3d-stage w-14 h-14 shrink-0">
            <Icon3DTerminal className="w-14 h-14" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white text-crisp">
              Painel Técnico &amp; Dev
            </h1>
            <p className="text-[13px] text-slate-600 dark:text-slate-300 font-medium">Status das rotas Express, prontidão para publicação (Go-Live), importação Supabase e Gemini server-side</p>
          </div>
        </div>
        <button
          type="button"
          data-testid="admin-dev-open-cache-cleanup-btn"
          onClick={() => setShowCleanupModal(true)}
          className="btn-ui btn-ui-secondary shrink-0"
        >
          <HardDrive className="w-4 h-4 text-[#1d4ed8] dark:text-[#38bdf8]" />
          <span>Limpar Cache e Memória</span>
        </button>
      </div>

      {/* Checklist de Virada: Desenvolvimento (AI Studio) -> Produção (Go-Live) */}
      <div
        data-testid="admin-readiness-panel"
        className="bg-white dark:bg-[#0b162f] p-6 sm:p-8 rounded-3xl border border-slate-200 dark:border-blue-500/25 shadow-sm space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#1877f2] dark:text-[#38bdf8]">
              Modo Atual: {readiness?.environment === 'production' ? 'Produção' : 'Desenvolvimento (AI Studio)'}
            </span>
            <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white mt-0.5">
              O que já roda agora vs. o que se liga ao publicar (Go-Live)
            </h2>
          </div>
          <div className="flex items-center gap-2">
            {readiness && (
              <span className="px-3 py-1 rounded-full bg-blue-50 dark:bg-blue-500/15 border border-blue-200 dark:border-blue-400/35 text-xs font-black text-[#1877f2] dark:text-[#38bdf8] tabular-nums">
                {readiness.readyChecks}/{readiness.totalChecks} prontos p/ produção
              </span>
            )}
            <button
              type="button"
              onClick={fetchReadiness}
              disabled={loadingReadiness}
              aria-label="Atualizar checklist de prontidão"
              className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#071024] dark:hover:bg-blue-900/40 border border-slate-200 dark:border-blue-500/25 text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${loadingReadiness ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {readinessError && (
          <div className="p-4 rounded-2xl bg-red-50/80 dark:bg-red-950/30 border border-red-200 dark:border-red-500/30 text-xs text-red-800 dark:text-red-200 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
            <span>{readinessError}</span>
          </div>
        )}

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
          {(readiness?.items || []).map((item) => (
            <div
              key={item.id}
              data-testid={`readiness-item-${item.id}`}
              className="p-4 rounded-2xl bg-slate-50 dark:bg-[#071024] border border-slate-200 dark:border-blue-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-bold text-slate-900 dark:text-white">{item.title}</span>
                  <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                    ({item.envKeys.join(', ')})
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300">{item.description}</p>
                <p className="text-[11px] text-blue-700 dark:text-[#38bdf8] font-medium">
                  Em Dev: {item.devNote} · Ao Publicar: {item.prodAction}
                </p>
              </div>
              <span
                className={`px-3 py-1 rounded-full text-xs font-extrabold inline-flex items-center gap-1 shrink-0 self-start sm:self-center ${
                  item.stage === 'pronto_producao'
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:border-transparent dark:bg-emerald-500/20 dark:text-[#4ade80]'
                    : item.stage === 'ativo_dev'
                      ? 'bg-sky-50 text-sky-700 border border-sky-200 dark:border-transparent dark:bg-sky-500/20 dark:text-[#38bdf8]'
                      : 'bg-amber-50 text-amber-800 border border-amber-200 dark:border-transparent dark:bg-amber-500/20 dark:text-[#fde047]'
                }`}
              >
                {item.stage === 'pronto_producao' ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" /> Pronto
                  </>
                ) : item.stage === 'ativo_dev' ? (
                  <>
                    <Zap className="w-3.5 h-3.5" /> Ativo em Dev
                  </>
                ) : (
                  <>
                    <Clock className="w-3.5 h-3.5" /> Ligar no Go-Live
                  </>
                )}
              </span>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 pt-1 text-xs">
          <a
            href="/sitemap.xml"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-50 hover:bg-slate-100 dark:bg-[#071024] dark:hover:bg-[#11244d] border border-slate-200 dark:border-blue-500/30 text-[#1877f2] dark:text-[#38bdf8] font-bold"
          >
            <Globe className="w-3.5 h-3.5" /> Ver /sitemap.xml Dinâmico
          </a>
          <a
            href="/robots.txt"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-50 hover:bg-slate-100 dark:bg-[#071024] dark:hover:bg-[#11244d] border border-slate-200 dark:border-blue-500/30 text-slate-700 dark:text-slate-200 font-bold"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-[#4ade80]" /> Ver /robots.txt
          </a>
        </div>
      </div>

      {/* Supabase Profile + Listings Importer for Testing */}
      <SupabaseProfileImporter />

      <div className="bg-white dark:bg-[#0b162f] p-6 sm:p-8 rounded-3xl border border-slate-200 dark:border-blue-500/25 shadow-sm space-y-6">
        <h3 className="text-base font-extrabold text-slate-900 dark:text-white">Status dos Serviços Integrados</h3>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-[13px]">
          <div className="flex items-center justify-between gap-3 p-4 bg-slate-50 dark:bg-[#071024] rounded-2xl border border-slate-200 dark:border-blue-500/20">
            <div className="flex items-center gap-3">
              <Server className="w-5 h-5 text-[#1877f2] dark:text-[#38bdf8] shrink-0" />
              <div>
                <p className="font-bold text-slate-900 dark:text-white">Servidor Full-Stack Express (server.ts)</p>
                <p className="text-slate-600 dark:text-slate-300">Rotas /api/supabase/*, /api/listings*, /api/fipe/*, /api/video/* e /api/gemini/*</p>
              </div>
            </div>
            <span className="bg-emerald-50 text-emerald-700 dark:bg-emerald-500/20 dark:text-[#4ade80] font-bold px-3 py-1 rounded-full flex items-center gap-1 shrink-0">
              <CheckCircle2 className="w-3.5 h-3.5" /> Online
            </span>
          </div>

          <div className="flex items-center justify-between gap-3 p-4 bg-slate-50 dark:bg-[#071024] rounded-2xl border border-slate-200 dark:border-blue-500/20">
            <div className="flex items-center gap-3">
              <Zap className="w-5 h-5 text-purple-600 dark:text-[#c084fc] shrink-0" />
              <div>
                <p className="font-bold text-slate-900 dark:text-white">Google Gemini AI API (@google/genai)</p>
                <p className="text-slate-600 dark:text-slate-300">Modo gratuito ativo: gemini-4-hydrogen (raciocínio XHIGH, Pesquisa Web, leitura/criação de PDFs e ícones SVG/PNG)</p>
              </div>
            </div>
            <span className="bg-emerald-50 text-emerald-700 dark:bg-emerald-500/20 dark:text-[#4ade80] font-bold px-3 py-1 rounded-full flex items-center gap-1 shrink-0">
              <CheckCircle2 className="w-3.5 h-3.5" /> Ativo
            </span>
          </div>

          <div className="flex items-center justify-between gap-3 p-4 bg-slate-50 dark:bg-[#071024] rounded-2xl border border-slate-200 dark:border-blue-500/20">
            <div className="flex items-center gap-3">
              <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-[#4ade80] shrink-0" />
              <div>
                <p className="font-bold text-slate-900 dark:text-white">SEO Dinâmico, OpenGraph &amp; Schema.org JSON-LD</p>
                <p className="text-slate-600 dark:text-slate-300">/sitemap.xml, /robots.txt e injeção OpenGraph por veículo em produção</p>
              </div>
            </div>
            <span className="bg-emerald-50 text-emerald-700 dark:bg-emerald-500/20 dark:text-[#4ade80] font-bold px-3 py-1 rounded-full flex items-center gap-1 shrink-0">
              <CheckCircle2 className="w-3.5 h-3.5" /> Configurado
            </span>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-slate-50 dark:bg-[#071024] rounded-2xl border border-slate-200 dark:border-blue-500/20">
            <div className="flex items-center gap-3">
              <Server className="w-5 h-5 text-[#1877f2] dark:text-[#38bdf8] shrink-0" />
              <div>
                <p className="font-bold text-slate-900 dark:text-white">Pipeline Local MP4 Social (/api/video/finalize-mp4)</p>
                <p className="text-slate-600 dark:text-slate-300">
                  FFmpeg H.264 High · yuv420p · BT.709 · 30 fps CFR · Closed GOP 2s · AAC 128k · +faststart
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => navigate('/admin/guia-video')}
              className="px-3.5 py-2 rounded-xl bg-[#1d4ed8] hover:bg-[#1e40af] text-white text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Abrir Guia Técnico de Vídeo
            </button>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-slate-50 dark:bg-[#071024] rounded-2xl border border-slate-200 dark:border-blue-500/20">
            <div className="flex items-center gap-3">
              <Share2 className="w-5 h-5 text-[#1877f2] dark:text-[#38bdf8] shrink-0" />
              <div>
                <p className="font-bold text-slate-900 dark:text-white">Central Multicanal &amp; Google OAuth</p>
                <p className="text-slate-600 dark:text-slate-300">
                  GOOGLE_OAUTH_CLIENT_ID / SECRET · YouTube Data API v3 &amp; Google Ads (/admin/divulgacao)
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => navigate('/admin/divulgacao')}
              className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Abrir Central Multicanal
            </button>
          </div>
        </div>
      </div>

      {/* Diagnósticos Recentes da API Gemini (Backend) */}
      <div
        data-testid="admin-gemini-diagnostics-panel"
        className="bg-white dark:bg-[#0b162f] p-6 sm:p-8 rounded-3xl border border-slate-200 dark:border-blue-500/25 shadow-sm space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#1877f2] dark:text-[#38bdf8]">
              Observabilidade Backend · GET /api/gemini/diagnostics
            </span>
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white mt-0.5">
              Logs Recentes de Erro da API Gemini ({geminiErrors.length})
            </h3>
          </div>
          <button
            type="button"
            onClick={() => void loadGeminiDiagnostics()}
            disabled={loadingDiagnostics}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#071024] dark:hover:bg-blue-900/40 border border-slate-200 dark:border-blue-500/25 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingDiagnostics ? 'animate-spin' : ''}`} />
            Atualizar logs
          </button>
        </div>

        {geminiErrors.length === 0 ? (
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-[#071024] border border-slate-200 dark:border-blue-500/20 text-xs text-slate-600 dark:text-slate-300 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-[#4ade80] shrink-0" />
            <span>
              Nenhuma falha da API Gemini registrada nesta instância do servidor até o momento.
            </span>
          </div>
        ) : (
          <div className="space-y-3">
            {geminiErrors.map((diag, idx) => (
              <div
                key={`${diag.traceId}-${idx}`}
                className="p-3 rounded-2xl bg-red-50/70 dark:bg-red-950/30 border border-red-200 dark:border-red-500/30 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-extrabold text-red-900 dark:text-red-200">
                    <AlertTriangle className="w-3.5 h-3.5 text-red-600 dark:text-red-400 shrink-0" />
                    {diag.route} · {diag.model}
                  </span>
                  <span className="text-[11px] font-mono text-slate-600 dark:text-slate-400">
                    {new Date(diag.timestamp).toLocaleString('pt-BR')}
                  </span>
                </div>
                <GeminiErrorDiagnosticPanel
                  diagnostic={diag}
                  defaultOpen={idx === 0}
                  onCopySuccess={() => showToast('Diagnóstico copiado.', 'info')}
                />
              </div>
            ))}
          </div>
        )}
      </div>
      {showCleanupModal && (
        <BrowserCacheCleanupModal
          onClose={() => setShowCleanupModal(false)}
          onCleanupComplete={(report) =>
            showToast(
              `Cache limpo: ${report.deletedIndexedDbNames.length} IndexedDB e ${report.removedLocalStorageKeys.length} chave(s) removidas.`,
              'success'
            )
          }
        />
      )}
    </div>
  );
};

