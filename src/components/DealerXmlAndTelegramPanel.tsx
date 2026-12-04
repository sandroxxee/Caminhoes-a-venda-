import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Database,
  FileCode2,
  KeyRound,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
  Trash2,
  Upload,
  X,
  Zap,
} from 'lucide-react';
import type { TruckItem } from '../types';
import {
  formatCurrencyBrl,
  type ConnectedAccountStatus,
  type MultichannelOperationLog,
} from '../utils/multichannelEngine';
import {
  SAMPLE_DEALER_XML_FEED,
  isValidTelegramBotToken,
  normalizeTelegramChannelId,
  type DealerXmlFeedConfig,
  type DealerXmlSyncDiff,
} from '../utils/dealerXmlFeedParser';
import type {
  XmlSchedulerConfig,
  XmlSchedulerIntervalMinutes,
} from '../utils/channelAttribution';
import {
  applyDealerXmlFeedApi,
  configureTelegramBotApi,
  deleteDealerXmlFeedApi,
  disconnectProviderAccountApi,
  previewDealerXmlFeedApi,
  registerDealerXmlFeedApi,
  syncAllDealerXmlFeedsApi,
  testProviderConnectionApi,
  updateXmlSchedulerApi,
} from '../services/multichannelService';

interface DealerXmlImporterPanelProps {
  xmlFeeds: DealerXmlFeedConfig[];
  xmlScheduler?: XmlSchedulerConfig;
  isPanelMode?: boolean;
  onFeedsChange: (feeds: DealerXmlFeedConfig[], logs?: MultichannelOperationLog[]) => void;
  onSchedulerChange?: (scheduler: XmlSchedulerConfig, logs?: MultichannelOperationLog[]) => void;
  onApplyCatalogBatch: (batch: {
    created: TruckItem[];
    updated: TruckItem[];
    markedSoldIds: string[];
    sourceLabel?: string;
  }) => void;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info' | 'warning') => void;
}

export const DealerXmlImporterPanel: React.FC<DealerXmlImporterPanelProps> = ({
  xmlFeeds,
  xmlScheduler,
  isPanelMode = false,
  onFeedsChange,
  onSchedulerChange,
  onApplyCatalogBatch,
  onNotify,
}) => {
  const [mode, setMode] = useState<'url' | 'paste'>('url');
  const [sourceName, setSourceName] = useState('Revenda Parceira');
  const [sourceId, setSourceId] = useState('revenda-xml');
  const [feedUrl, setFeedUrl] = useState('');
  const [xmlContent, setXmlContent] = useState('');
  const [defaultWhatsapp, setDefaultWhatsapp] = useState('');
  const [autoDelistMissing, setAutoDelistMissing] = useState(true);
  const [previewDiff, setPreviewDiff] = useState<DealerXmlSyncDiff | null>(null);
  const [busyAction, setBusyAction] = useState<'preview' | 'apply' | 'save' | 'scheduler' | 'sync-all' | string | null>(null);
  const [schedEnabled, setSchedEnabled] = useState<boolean>(Boolean(xmlScheduler?.enabled));
  const [schedInterval, setSchedInterval] = useState<XmlSchedulerIntervalMinutes>(
    xmlScheduler?.intervalMinutes || 60
  );
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (xmlScheduler) {
      setSchedEnabled(Boolean(xmlScheduler.enabled));
      setSchedInterval(xmlScheduler.intervalMinutes || 60);
    }
  }, [xmlScheduler?.enabled, xmlScheduler?.intervalMinutes]);

  if (isPanelMode) {
    return null;
  }

  const handleSaveScheduler = async (nextEnabled: boolean, nextInterval: XmlSchedulerIntervalMinutes) => {
    setBusyAction('scheduler');
    try {
      const res = await updateXmlSchedulerApi({
        enabled: nextEnabled,
        intervalMinutes: nextInterval,
      });
      if (!res.ok || !res.xmlScheduler) {
        onNotify(res.error || 'Erro ao salvar agendador automático XML.', 'error');
        return;
      }
      setSchedEnabled(res.xmlScheduler.enabled);
      setSchedInterval(res.xmlScheduler.intervalMinutes);
      onSchedulerChange?.(res.xmlScheduler, res.logs);
      onNotify(
        res.xmlScheduler.enabled
          ? `Agendador XML ativo no servidor (a cada ${res.xmlScheduler.intervalMinutes} min).`
          : 'Agendador automático XML pausado.',
        'success'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleSyncAllNow = async () => {
    setBusyAction('sync-all');
    try {
      const res = await syncAllDealerXmlFeedsApi();
      if (!res.ok) {
        onNotify(res.error || 'Erro ao sincronizar fontes XML.', 'error');
        return;
      }
      if (res.xmlFeeds) onFeedsChange(res.xmlFeeds, res.logs);
      if (res.xmlScheduler) onSchedulerChange?.(res.xmlScheduler, res.logs);
      if (
        (res.createdTrucks && res.createdTrucks.length > 0) ||
        (res.updatedTrucks && res.updatedTrucks.length > 0) ||
        (res.markedSoldIds && res.markedSoldIds.length > 0)
      ) {
        onApplyCatalogBatch({
          created: res.createdTrucks || [],
          updated: res.updatedTrucks || [],
          markedSoldIds: res.markedSoldIds || [],
          sourceLabel: 'Sincronização em lote XML',
        });
      }
      const r = res.result;
      if (!r || r.feedsChecked === 0) {
        onNotify('Nenhuma fonte XML com URL salva para sincronizar em lote.', 'info');
      } else {
        onNotify(
          `Lote concluído (${r.feedsSucceeded}/${r.feedsChecked} fonte(s)): +${r.createdCount} novo(s), ↻${r.updatedCount} atualizado(s), ✕${r.delistedCount} baixa(s).`,
          r.feedsFailed > 0 ? 'warning' : 'success'
        );
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleLoadSample = () => {
    setMode('paste');
    setSourceName('Revenda Modelo Sul');
    setSourceId('revenda-sul');
    setXmlContent(SAMPLE_DEALER_XML_FEED);
    setPreviewDiff(null);
    onNotify('XML de exemplo (2 caminhões) carregado. Clique em "Analisar Feed (Prévia)".', 'info');
  };

  const handleUploadXmlFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      onNotify('Arquivo XML maior que 5 MB não é permitido.', 'error');
      return;
    }
    const text = await file.text();
    setMode('paste');
    setXmlContent(text);
    setPreviewDiff(null);
    onNotify(`Arquivo "${file.name}" carregado para prévia.`, 'info');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handlePreview = async (overrideFeed?: DealerXmlFeedConfig) => {
    setBusyAction(overrideFeed ? `preview-${overrideFeed.id}` : 'preview');
    try {
      const res = await previewDealerXmlFeedApi(
        overrideFeed
          ? {
              feedId: overrideFeed.id,
              feedUrl: overrideFeed.feedUrl,
              sourceId: overrideFeed.id,
              autoDelistMissing: overrideFeed.autoDelistMissing,
              defaultWhatsapp: overrideFeed.defaultWhatsapp,
            }
          : {
              feedUrl: mode === 'url' ? feedUrl.trim() : undefined,
              xmlContent: mode === 'paste' ? xmlContent.trim() : undefined,
              sourceId: sourceId.trim() || 'revenda-xml',
              autoDelistMissing,
              defaultWhatsapp: defaultWhatsapp.trim() || undefined,
            }
      );
      if (!res.ok || !res.diff) {
        onNotify(res.error || 'Falha ao analisar feed XML.', 'error');
        return;
      }
      setPreviewDiff(res.diff);
      onNotify(
        `Prévia pronta (${res.diff.totalParsed} lido(s)): ${res.diff.toCreate.length} novo(s), ${res.diff.toUpdate.length} atualizado(s), ${res.diff.toMarkSoldIds.length} baixa(s).`,
        'success'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleApply = async (overrideFeed?: DealerXmlFeedConfig) => {
    setBusyAction(overrideFeed ? `apply-${overrideFeed.id}` : 'apply');
    try {
      const res = await applyDealerXmlFeedApi(
        overrideFeed
          ? {
              feedId: overrideFeed.id,
              feedUrl: overrideFeed.feedUrl,
              sourceId: overrideFeed.id,
              autoDelistMissing: overrideFeed.autoDelistMissing,
              defaultWhatsapp: overrideFeed.defaultWhatsapp,
            }
          : {
              feedUrl: mode === 'url' ? feedUrl.trim() : undefined,
              xmlContent: mode === 'paste' ? xmlContent.trim() : undefined,
              sourceId: sourceId.trim() || 'revenda-xml',
              autoDelistMissing,
              defaultWhatsapp: defaultWhatsapp.trim() || undefined,
            }
      );
      if (!res.ok || !res.diff) {
        onNotify(res.error || 'Falha ao aplicar sincronização XML.', 'error');
        return;
      }
      if (res.xmlFeeds) {
        onFeedsChange(res.xmlFeeds, res.logs);
      }
      onApplyCatalogBatch({
        created: res.diff.toCreate,
        updated: res.diff.toUpdate,
        markedSoldIds: res.diff.toMarkSoldIds,
        sourceLabel: overrideFeed?.name || sourceName || sourceId,
      });
      setPreviewDiff(res.diff);
      onNotify(
        res.message ||
          `Sincronização concluída: ${res.diff.toCreate.length} novo(s), ${res.diff.toUpdate.length} atualizado(s), ${res.diff.toMarkSoldIds.length} baixa(s)!`,
        'success'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveFeed = async () => {
    if (!sourceName.trim()) {
      onNotify('Informe o nome da revenda/fonte XML.', 'warning');
      return;
    }
    setBusyAction('save');
    try {
      const res = await registerDealerXmlFeedApi({
        name: sourceName.trim(),
        feedUrl: feedUrl.trim(),
        defaultWhatsapp: defaultWhatsapp.trim() || undefined,
        autoDelistMissing,
      });
      if (!res.ok || !res.xmlFeeds) {
        onNotify(res.error || 'Não foi possível salvar a fonte XML.', 'error');
        return;
      }
      onFeedsChange(res.xmlFeeds, res.logs);
      onNotify(`Fonte XML "${sourceName.trim()}" salva com sucesso!`, 'success');
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeleteFeed = async (id: string) => {
    setBusyAction(`del-${id}`);
    try {
      const res = await deleteDealerXmlFeedApi(id);
      if (!res.ok || !res.xmlFeeds) {
        onNotify(res.error || 'Erro ao remover fonte XML.', 'error');
        return;
      }
      onFeedsChange(res.xmlFeeds);
      onNotify('Fonte XML removida.', 'info');
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div
      data-testid="mc-dealer-xml-importer"
      className="rounded-2xl border border-indigo-200 dark:border-indigo-500/35 bg-indigo-50/40 dark:bg-[#08142e] p-4 space-y-3.5"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-indigo-200/70 dark:border-blue-900/60">
        <div className="flex items-start sm:items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0">
            <Database className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <h3 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white">
                Importador XML de Estoque das Revendas (Entrada + Baixa Automática)
              </h3>
              <span className="px-1.5 py-0.5 rounded bg-indigo-600/15 text-indigo-800 dark:text-indigo-300 text-[10px] font-extrabold">
                Autocerto · RevendaMais · Adset · Meta AIA · OLX
              </span>
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-300">
              Importa caminhões via link XML da revenda ou arquivo .xml e marca automaticamente como <strong>Vendido</strong> os veículos removidos do estoque (sincronizando com o Feed Meta AIA).
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            data-testid="mc-xml-load-sample-btn"
            onClick={handleLoadSample}
            className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#0b162f] hover:bg-indigo-100 dark:hover:bg-white/10 border border-indigo-300 dark:border-indigo-500/40 text-indigo-800 dark:text-indigo-200 text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer transition whitespace-nowrap"
          >
            <FileCode2 className="w-3.5 h-3.5" />
            <span>Carregar Exemplo (2 caminhões)</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".xml,application/xml,text/xml"
            onChange={(e) => void handleUploadXmlFile(e)}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#0b162f] hover:bg-slate-100 dark:hover:bg-white/10 border border-slate-300 dark:border-blue-500/30 text-slate-700 dark:text-slate-200 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Subir .XML</span>
          </button>
        </div>
      </div>

      {/* Mode Switch + Inputs */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
        <div className="lg:col-span-8 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-lg bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/30 p-0.5 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setMode('url')}
                className={`px-2.5 py-1 rounded-md cursor-pointer transition ${
                  mode === 'url'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Link XML da Revenda
              </button>
              <button
                type="button"
                data-testid="mc-xml-mode-paste"
                onClick={() => setMode('paste')}
                className={`px-2.5 py-1 rounded-md cursor-pointer transition ${
                  mode === 'paste'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Colar / Arquivo XML
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
            <input
              type="text"
              value={sourceName}
              onChange={(e) => setSourceName(e.target.value)}
              placeholder="Nome da Revenda"
              aria-label="Nome da revenda ou fonte XML"
              className="sm:col-span-7 px-3 py-1.5 rounded-lg bg-white dark:bg-[#0b162f] border border-slate-300 dark:border-blue-500/30 text-xs text-slate-900 dark:text-white"
            />

            <input
              type="text"
              value={sourceId}
              onChange={(e) => setSourceId(e.target.value)}
              placeholder="Código fonte (ex: rev-sul)"
              aria-label="Identificador da fonte XML"
              className="sm:col-span-5 px-3 py-1.5 rounded-lg bg-white dark:bg-[#0b162f] border border-slate-300 dark:border-blue-500/30 text-xs font-mono text-slate-900 dark:text-white"
            />
          </div>

          {mode === 'url' ? (
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <input
                type="url"
                value={feedUrl}
                onChange={(e) => setFeedUrl(e.target.value)}
                placeholder="https://estoque.suarevenda.com.br/integracao/caminhoes.xml"
                aria-label="URL pública do feed XML da revenda"
                className="sm:col-span-7 px-3 py-2 rounded-xl bg-white dark:bg-[#0b162f] border border-slate-300 dark:border-blue-500/30 text-xs font-mono text-slate-900 dark:text-white"
              />
              <input
                type="text"
                value={defaultWhatsapp}
                onChange={(e) => setDefaultWhatsapp(e.target.value)}
                placeholder="WhatsApp (opcional)"
                aria-label="WhatsApp padrão da revenda"
                className="sm:col-span-5 px-3 py-2 rounded-xl bg-white dark:bg-[#0b162f] border border-slate-300 dark:border-blue-500/30 text-xs text-slate-900 dark:text-white"
              />
            </div>
          ) : (
            <textarea
              data-testid="mc-xml-paste-textarea"
              value={xmlContent}
              onChange={(e) => setXmlContent(e.target.value)}
              rows={4}
              placeholder="Cole aqui o conteúdo XML (<estoque><veiculo>...</veiculo></estoque> ou <listings><listing>...</listing></listings>)"
              className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#0b162f] border border-slate-300 dark:border-blue-500/30 text-[11px] font-mono text-slate-900 dark:text-white"
            />
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex items-center gap-2 text-[11px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={autoDelistMissing}
                onChange={(e) => setAutoDelistMissing(e.target.checked)}
                className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span>Baixa automática: marcar como Vendido veículos que saírem deste XML</span>
            </label>

            <div className="flex flex-wrap items-center gap-1.5">
              {mode === 'url' && (
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => void handleSaveFeed()}
                  className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#0b162f] hover:bg-slate-100 dark:hover:bg-white/10 border border-slate-300 dark:border-blue-500/30 text-slate-800 dark:text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Salvar Fonte</span>
                </button>
              )}
              <button
                type="button"
                data-testid="mc-xml-preview-btn"
                disabled={busyAction !== null}
                onClick={() => void handlePreview()}
                className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${busyAction === 'preview' ? 'animate-spin' : ''}`} />
                <span>{busyAction === 'preview' ? 'Analisando...' : 'Analisar Feed (Prévia)'}</span>
              </button>
              {previewDiff && (
                <button
                  type="button"
                  data-testid="mc-xml-apply-btn"
                  disabled={busyAction !== null}
                  onClick={() => void handleApply()}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{busyAction === 'apply' ? 'Aplicando...' : 'Aplicar Sincronização'}</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Right 4 cols: Saved Feeds List */}
        <div className="lg:col-span-4 rounded-xl bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 p-2.5 space-y-2 max-h-[210px] overflow-y-auto">
          <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Fontes XML Cadastradas ({xmlFeeds.length})
          </div>
          {xmlFeeds.length === 0 ? (
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              Nenhuma URL fixa salva ainda. Cadastre o link XML de cada revenda parceira ou teste agora com &ldquo;Carregar Exemplo&rdquo;.
            </p>
          ) : (
            <div className="space-y-1.5">
              {xmlFeeds.map((f) => (
                <div
                  key={f.id}
                  className="p-2 rounded-lg bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/20 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-[11px] font-extrabold text-slate-900 dark:text-white truncate">
                      {f.name}
                    </div>
                    <div className="text-[10px] font-mono text-slate-500 truncate">
                      {f.feedUrl || 'Upload manual'}
                    </div>
                    {f.lastSyncSummary && (
                      <div className="text-[10px] text-emerald-700 dark:text-emerald-300 font-semibold">
                        +{f.lastSyncSummary.createdCount} · ↻{f.lastSyncSummary.updatedCount} · ✕{f.lastSyncSummary.delistedCount} baixas
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {f.feedUrl && (
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => void handleApply(f)}
                        title="Sincronizar agora"
                        className="p-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white cursor-pointer disabled:opacity-50"
                      >
                        <RefreshCw className="w-3 h-3" />
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => void handleDeleteFeed(f.id)}
                      aria-label={`Remover fonte XML ${f.name}`}
                      className="p-1.5 rounded-lg bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400 cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Auto-Sync Scheduler Bar (Server-side periodic sync) */}
      <div
        data-testid="mc-xml-scheduler-bar"
        className="rounded-xl bg-white dark:bg-[#0b162f] border border-indigo-200/80 dark:border-blue-500/30 px-3 py-2.5 flex flex-wrap items-center justify-between gap-2.5"
      >
        <div className="flex items-center gap-2 min-w-0">
          <Clock className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-black text-slate-900 dark:text-white">
              <span>Agendador Automático no Servidor</span>
              <span
                data-testid="mc-xml-scheduler-status"
                className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold ${
                  schedEnabled
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-[#4ade80]'
                    : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {schedEnabled ? `Ativo (${schedInterval} min)` : 'Pausado'}
              </span>
            </div>
            <div className="text-[10px] text-slate-500 dark:text-slate-400">
              {xmlScheduler?.lastRunResult
                ? `Última execução: ${xmlScheduler.lastRunResult.feedsSucceeded}/${xmlScheduler.lastRunResult.feedsChecked} fonte(s) · +${xmlScheduler.lastRunResult.createdCount} · ✕${xmlScheduler.lastRunResult.delistedCount} baixas`
                : 'Atualiza todas as URLs salvas automaticamente com baixa de vendidos sem clique manual.'}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <select
            data-testid="mc-xml-scheduler-interval"
            aria-label="Intervalo de sincronização XML"
            value={schedInterval}
            onChange={(e) => setSchedInterval(Number(e.target.value) as XmlSchedulerIntervalMinutes)}
            className="px-2 py-1 rounded-lg bg-slate-50 dark:bg-[#060f24] border border-slate-300 dark:border-blue-500/30 text-[11px] font-bold text-slate-800 dark:text-white cursor-pointer"
          >
            <option value={15}>A cada 15 min</option>
            <option value={30}>A cada 30 min</option>
            <option value={60}>A cada 1 hora</option>
            <option value={180}>A cada 3 horas</option>
            <option value={360}>A cada 6 horas</option>
            <option value={720}>A cada 12 horas</option>
            <option value={1440}>A cada 24 horas</option>
          </select>

          <button
            type="button"
            data-testid="mc-xml-scheduler-toggle"
            disabled={busyAction !== null}
            onClick={() => void handleSaveScheduler(!schedEnabled, schedInterval)}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold cursor-pointer transition disabled:opacity-50 ${
              schedEnabled
                ? 'bg-rose-50 dark:bg-rose-500/15 border border-rose-300 dark:border-rose-500/40 text-rose-700 dark:text-rose-300 hover:bg-rose-100'
                : 'bg-emerald-600 hover:bg-emerald-500 text-white'
            }`}
          >
            {schedEnabled ? 'Pausar Agenda' : 'Ativar Agenda'}
          </button>

          {schedEnabled && schedInterval !== xmlScheduler?.intervalMinutes && (
            <button
              type="button"
              data-testid="mc-xml-scheduler-save-btn"
              disabled={busyAction !== null}
              onClick={() => void handleSaveScheduler(true, schedInterval)}
              className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-extrabold cursor-pointer disabled:opacity-50"
            >
              Salvar Intervalo
            </button>
          )}

          <button
            type="button"
            data-testid="mc-xml-sync-all-btn"
            disabled={busyAction !== null || xmlFeeds.filter((f) => Boolean(f.feedUrl)).length === 0}
            onClick={() => void handleSyncAllNow()}
            className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/15 border border-slate-300 dark:border-blue-500/30 text-slate-800 dark:text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3 h-3 ${busyAction === 'sync-all' ? 'animate-spin' : ''}`} />
            <span>Sincronizar Todas</span>
          </button>
        </div>
      </div>

      {/* Preview Diff Result Strip */}
      {previewDiff && (
        <div
          data-testid="mc-xml-preview-result"
          className="rounded-xl bg-white dark:bg-[#0b162f] border border-indigo-200 dark:border-indigo-500/35 p-3 space-y-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-extrabold">
              <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-[#4ade80]">
                +{previewDiff.toCreate.length} Novo(s)
              </span>
              <span className="px-2 py-0.5 rounded bg-blue-500/15 text-[#1877f2] dark:text-[#38bdf8]">
                ↻ {previewDiff.toUpdate.length} Atualizado(s)
              </span>
              <span className="px-2 py-0.5 rounded bg-rose-500/15 text-rose-700 dark:text-rose-300">
                ✕ {previewDiff.toMarkSoldIds.length} Baixa Automática
              </span>
              <span className="px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                = {previewDiff.unchangedCount} Inalterado(s)
              </span>
              <span className="text-[10px] font-mono text-slate-500">
                Formato: {previewDiff.format} · Fonte: {previewDiff.sourceId}
              </span>
            </div>
          </div>

          {(previewDiff.toCreate.length > 0 ||
            previewDiff.toUpdate.length > 0 ||
            previewDiff.toMarkSoldTitles.length > 0) && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-[11px]">
              {previewDiff.toCreate.slice(0, 4).map((t) => (
                <div
                  key={t.id}
                  className="p-2 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-500/30"
                >
                  <div className="font-extrabold text-slate-900 dark:text-white truncate">
                    + {t.titulo}
                  </div>
                  <div className="text-[10px] text-emerald-700 dark:text-emerald-300 font-bold">
                    {formatCurrencyBrl(t.preco)} · {t.cidade}/{t.estado}
                  </div>
                </div>
              ))}
              {previewDiff.toUpdate.slice(0, 4).map((t) => (
                <div
                  key={t.id}
                  className="p-2 rounded-lg bg-blue-50/70 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-500/30"
                >
                  <div className="font-extrabold text-slate-900 dark:text-white truncate">
                    ↻ {t.titulo}
                  </div>
                  <div className="text-[10px] text-[#1877f2] dark:text-[#38bdf8] font-bold">
                    Novo valor: {formatCurrencyBrl(t.preco)} · {t.quilometragem.toLocaleString('pt-BR')} km
                  </div>
                </div>
              ))}
              {previewDiff.toMarkSoldTitles.slice(0, 4).map((item) => (
                <div
                  key={item.id}
                  className="p-2 rounded-lg bg-rose-50/70 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-500/30"
                >
                  <div className="font-extrabold text-rose-800 dark:text-rose-200 truncate">
                    ✕ Baixa Automática: {item.titulo}
                  </div>
                  <div className="text-[10px] text-rose-600 dark:text-rose-300">
                    Removido do XML — será marcado como Vendido
                  </div>
                </div>
              ))}
            </div>
          )}

          {previewDiff.warnings.length > 0 && (
            <div className="text-[11px] text-amber-800 dark:text-amber-200 flex items-start gap-1.5">
              <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>{previewDiff.warnings.slice(0, 3).join(' · ')}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

interface TelegramBotCardProps {
  account?: ConnectedAccountStatus;
  isPanelMode?: boolean;
  onAccountsUpdated: (accounts: ConnectedAccountStatus[], logs?: MultichannelOperationLog[]) => void;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info' | 'warning') => void;
}

export const TelegramBotCard: React.FC<TelegramBotCardProps> = ({
  account,
  isPanelMode = false,
  onAccountsUpdated,
  onNotify,
}) => {
  const [showModal, setShowModal] = useState(false);
  const [botToken, setBotToken] = useState('');
  const [channelId, setChannelId] = useState(account?.externalAccountIdMasked || '');
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  const connected = Boolean(account?.connected);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidTelegramBotToken(botToken.trim())) {
      onNotify('Formato de Bot Token inválido (use o token gerado pelo @BotFather).', 'error');
      return;
    }
    const normalizedChannel = normalizeTelegramChannelId(channelId);
    if (!normalizedChannel) {
      onNotify('Informe o @canal ou ID numérico (ex: @caminhoesavenda ou -100...).', 'error');
      return;
    }
    setSaving(true);
    try {
      const res = await configureTelegramBotApi({
        botToken: botToken.trim(),
        channelId: normalizedChannel,
      });
      if (!res.ok || !res.accounts) {
        onNotify(res.error || 'Falha ao configurar Bot Telegram.', 'error');
        return;
      }
      onAccountsUpdated(res.accounts, res.logs);
      setBotToken('');
      setShowModal(false);
      onNotify(res.message || 'Telegram Bot configurado com segurança!', 'success');
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    try {
      const res = await testProviderConnectionApi('telegram_bot');
      if (res.accounts) onAccountsUpdated(res.accounts);
      if (!res.ok) {
        onNotify(res.error || 'Falha ao testar conexão com Telegram Bot API.', 'error');
        return;
      }
      onNotify(res.testResult?.message || 'Telegram Bot conectado e verificado!', 'success');
    } finally {
      setTesting(false);
    }
  };

  const handleDisconnect = async () => {
    const res = await disconnectProviderAccountApi('telegram_bot');
    if (res.accounts) onAccountsUpdated(res.accounts);
    if (res.ok) {
      onNotify('Telegram Bot desconectado.', 'info');
    } else {
      onNotify(res.error || 'Não foi possível desconectar.', 'error');
    }
  };

  return (
    <>
      <div
        data-testid="mc-telegram-bot-card"
        className="rounded-2xl border border-sky-200 dark:border-sky-500/35 bg-sky-50/40 dark:bg-[#08152f] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
      >
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-sky-500 text-white flex items-center justify-center shrink-0">
            <Send className="w-5 h-5" />
          </div>
          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="px-2 py-0.5 rounded bg-sky-500 text-white text-[10px] font-black uppercase">
                API Gratuita Instantânea
              </span>
              <h4 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white">
                Telegram Bot Oficial (Canal &amp; Grupo de Ofertas)
              </h4>
              <span
                className={`px-2 py-0.5 rounded text-[10px] font-extrabold ${
                  connected
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-[#4ade80]'
                    : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {connected ? `Conectado · ${account?.externalAccountIdMasked}` : 'Pronto para configurar'}
              </span>
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-300">
              Publica foto + legenda + link direto no seu Canal do Telegram via <span className="font-mono">sendPhoto</span> oficial (sem App Review, sem custo por mensagem). Token criptografado em AES-256-GCM no servidor.
            </p>
            {account?.testResult && (
              <p
                className={`text-[11px] font-bold ${
                  account.testResult.ok
                    ? 'text-emerald-700 dark:text-[#4ade80]'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                Último teste ({account.testResult.latencyMs}ms): {account.testResult.message}
              </p>
            )}
          </div>
        </div>

        {!isPanelMode && (
          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <button
              type="button"
              data-testid="mc-telegram-configure-btn"
              onClick={() => setShowModal(true)}
              className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap"
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>{connected ? 'Atualizar Bot' : 'Configurar Bot Telegram'}</span>
            </button>
            {connected && (
              <>
                <button
                  type="button"
                  disabled={testing}
                  onClick={() => void handleTest()}
                  className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#0b162f] border border-sky-300 dark:border-sky-500/35 text-sky-800 dark:text-sky-200 text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>{testing ? 'Testando...' : 'Testar'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleDisconnect()}
                  className="px-2.5 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs font-bold cursor-pointer"
                >
                  Desconectar
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {/* Modal de Configuração Telegram Bot */}
      {showModal && (
        <div
          data-testid="mc-telegram-modal"
          className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4"
        >
          <div className="bg-white dark:bg-[#0b162f] rounded-2xl border border-slate-200 dark:border-blue-500/30 max-w-md w-full p-5 shadow-2xl space-y-4 text-slate-900 dark:text-white">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-200 dark:border-blue-900/50">
              <div>
                <span className="text-[10px] font-mono font-bold uppercase text-sky-600 dark:text-sky-400">
                  Telegram Bot API Oficial (Grátis)
                </span>
                <h3 className="text-sm font-black">Configurar Bot &amp; Canal de Ofertas</h3>
              </div>
              <button
                type="button"
                aria-label="Fechar configuração Telegram"
                onClick={() => setShowModal(false)}
                className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSave(e)} className="space-y-3 text-xs">
              <div className="space-y-1">
                <label htmlFor="tg-bot-token" className="font-bold block">
                  Bot Token (gerado no @BotFather) <span className="text-rose-500">*</span>
                </label>
                <input
                  id="tg-bot-token"
                  type="password"
                  required
                  value={botToken}
                  onChange={(e) => setBotToken(e.target.value)}
                  placeholder="123456789:AAH..."
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-blue-500/30 font-mono text-xs"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="tg-channel-id" className="font-bold block">
                  Canal ou Grupo destino <span className="text-rose-500">*</span>
                </label>
                <input
                  id="tg-channel-id"
                  type="text"
                  required
                  value={channelId}
                  onChange={(e) => setChannelId(e.target.value)}
                  placeholder="@caminhoesavenda_ofertas ou -1001234567890"
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-blue-500/30 font-mono text-xs"
                />
                <p className="text-[10px] text-slate-500 dark:text-slate-400">
                  Adicione o seu bot como Administrador com permissão de postar mensagens no canal.
                </p>
              </div>

              <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-500/30 p-2.5 text-[11px] text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>O token fica criptografado (AES-256-GCM) exclusivamente no servidor e nunca retorna ao navegador.</span>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-extrabold cursor-pointer disabled:opacity-50"
                >
                  {saving ? 'Salvando...' : 'Salvar Bot Oficial'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
};
