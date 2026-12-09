import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  Globe,
  Image as ImageIcon,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Share2,
  ShieldCheck,
  Sparkles,
  Truck,
  XCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  DEFAULT_PORTAL_SEO_CONFIG,
  VEHICLE_SEO_TOKENS,
  auditPortalSeoConfig,
  normalizePortalSeoConfig,
  renderVehicleSeoTemplate,
  validatePortalSeoConfig,
  type PortalSeoConfig,
  type SitemapChangeFreq,
} from '../utils/seoConfig';
import {
  buildRobotsTxt,
  buildSitemapReport,
  type SitemapBuildReport,
} from '../utils/seoServerMeta';
import { buildTruckOpenGraphMeta } from '../utils/openGraphCard';

export const PORTAL_SEO_UPDATED_EVENT = 'portal-seo-config-updated';

type SeoTabId = 'opengraph' | 'vehicles' | 'sitemap';

function parseMultilinePaths(raw: string): string[] {
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function getCharMeterTone(len: number, minIdeal: number, maxIdeal: number): {
  label: string;
  badgeClass: string;
} {
  if (len >= minIdeal && len <= maxIdeal) {
    return {
      label: `Ideal (${len})`,
      badgeClass:
        'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-400/30',
    };
  }
  if (len < minIdeal) {
    return {
      label: `Curto (${len})`,
      badgeClass:
        'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-400/30',
    };
  }
  return {
    label: `Longo (${len})`,
    badgeClass:
      'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-400/30',
  };
}

export const AdminSeoPage: React.FC = () => {
  const { trucks, showToast, navigate } = useApp();

  const [activeTab, setActiveTab] = useState<SeoTabId>('opengraph');
  const [config, setConfig] = useState<PortalSeoConfig>(DEFAULT_PORTAL_SEO_CONFIG);
  const [savedConfig, setSavedConfig] = useState<PortalSeoConfig>(DEFAULT_PORTAL_SEO_CONFIG);
  const [extraPathsText, setExtraPathsText] = useState('');
  const [robotsDisallowText, setRobotsDisallowText] = useState('');
  const [serverReport, setServerReport] = useState<SitemapBuildReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [selectedTruckId, setSelectedTruckId] = useState<string>('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [ogImgError, setOgImgError] = useState(false);

  const approvedActiveTrucks = useMemo(
    () => trucks.filter((t) => t.status_publicacao === 'aprovado' && !t.vendido),
    [trucks]
  );

  const previewTruck = useMemo(() => {
    const pool = approvedActiveTrucks.length > 0 ? approvedActiveTrucks : trucks;
    if (pool.length === 0) return null;
    if (selectedTruckId) {
      const found = pool.find((t) => t.id === selectedTruckId);
      if (found) return found;
    }
    return pool[0];
  }, [approvedActiveTrucks, trucks, selectedTruckId]);

  useEffect(() => {
    if (!selectedTruckId && previewTruck?.id) {
      setSelectedTruckId(previewTruck.id);
    }
  }, [selectedTruckId, previewTruck]);

  const loadFromServer = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const resp = await fetch('/api/admin/seo/sitemap-preview', {
        credentials: 'include',
        headers: { Accept: 'application/json' },
      });
      if (!resp.ok) {
        const body = await resp.json().catch(() => ({}));
        throw new Error(
          body?.error ||
            (resp.status === 401 || resp.status === 403
              ? 'Sessão administrativa expirada ou sem permissão para configurar SEO.'
              : `Falha ao carregar configurações de SEO (HTTP ${resp.status}).`)
        );
      }
      const data = await resp.json();
      const loaded = normalizePortalSeoConfig(data?.config);
      setConfig(loaded);
      setSavedConfig(loaded);
      setExtraPathsText(loaded.sitemapExtraPaths.join('\n'));
      setRobotsDisallowText(loaded.robotsExtraDisallow.join('\n'));
      if (data?.report) {
        setServerReport(data.report as SitemapBuildReport);
      }
      setOgImgError(false);
    } catch (err: any) {
      setLoadError(err?.message || 'Não foi possível carregar as configurações de SEO do servidor.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadFromServer();
  }, [loadFromServer]);

  const draftConfig = useMemo<PortalSeoConfig>(
    () =>
      normalizePortalSeoConfig({
        ...config,
        sitemapExtraPaths: parseMultilinePaths(extraPathsText),
        robotsExtraDisallow: parseMultilinePaths(robotsDisallowText),
      }),
    [config, extraPathsText, robotsDisallowText]
  );

  const isDirty = useMemo(() => {
    const stripUpdated = (c: PortalSeoConfig) => {
      const { updatedAt: _omit, ...rest } = c;
      return JSON.stringify(rest);
    };
    return stripUpdated(draftConfig) !== stripUpdated(savedConfig);
  }, [draftConfig, savedConfig]);

  const currentOrigin = useMemo(() => {
    if (draftConfig.canonicalBaseUrl) return draftConfig.canonicalBaseUrl;
    if (typeof window !== 'undefined' && window.location?.origin) return window.location.origin;
    return 'https://caminhoesavenda.com';
  }, [draftConfig.canonicalBaseUrl]);

  const auditResult = useMemo(
    () => auditPortalSeoConfig(draftConfig, approvedActiveTrucks.length),
    [draftConfig, approvedActiveTrucks.length]
  );

  const liveSitemapReport = useMemo(
    () => buildSitemapReport(currentOrigin, trucks, new Date().toISOString(), draftConfig),
    [currentOrigin, trucks, draftConfig]
  );

  const liveRobotsTxt = useMemo(
    () => buildRobotsTxt(currentOrigin, draftConfig),
    [currentOrigin, draftConfig]
  );

  const vehiclePreview = useMemo(() => {
    if (!previewTruck) return null;
    const title = renderVehicleSeoTemplate(
      draftConfig.vehicleTitleTemplate,
      previewTruck,
      draftConfig,
      110
    );
    const description = renderVehicleSeoTemplate(
      draftConfig.vehicleDescriptionTemplate,
      previewTruck,
      draftConfig,
      160
    );
    const og = buildTruckOpenGraphMeta(previewTruck, {
      baseUrl: currentOrigin,
      siteName: draftConfig.siteName,
    });
    const rawImg =
      previewTruck.imagens?.find((i) => i.principal)?.image_url ||
      previewTruck.imagens?.[0]?.image_url ||
      draftConfig.defaultOgImage;
    const imageUrl = /^https?:\/\//i.test(rawImg)
      ? rawImg
      : `${currentOrigin}${rawImg.startsWith('/') ? '' : '/'}${rawImg}`;

    const jsonLd = draftConfig.includeVehicleJsonLd
      ? og.jsonLd
      : {
          '@context': 'https://schema.org',
          '@type': 'WebPage',
          name: title,
          description,
          url: `${currentOrigin}/caminhoes/${encodeURIComponent(previewTruck.id)}`,
        };

    return {
      title,
      description,
      url: `${currentOrigin}/caminhoes/${encodeURIComponent(previewTruck.id)}`,
      imageUrl,
      jsonLdString: JSON.stringify(jsonLd, null, 2),
    };
  }, [previewTruck, draftConfig, currentOrigin]);

  const resolvedDefaultOgImage = useMemo(() => {
    const raw = draftConfig.defaultOgImage || DEFAULT_PORTAL_SEO_CONFIG.defaultOgImage;
    if (/^https?:\/\//i.test(raw) || raw.startsWith('data:')) return raw;
    return `${currentOrigin}${raw.startsWith('/') ? '' : '/'}${raw}`;
  }, [draftConfig.defaultOgImage, currentOrigin]);

  const handleSave = async () => {
    if (saving) return;
    const check = validatePortalSeoConfig({
      ...config,
      sitemapExtraPaths: parseMultilinePaths(extraPathsText),
      robotsExtraDisallow: parseMultilinePaths(robotsDisallowText),
    });
    if (!check.ok) {
      showToast(check.error || 'Revise os campos de SEO antes de salvar.', 'error');
      return;
    }

    setSaving(true);
    setSaveNotice(null);
    try {
      const resp = await fetch('/api/admin/seo/config', {
        method: 'PUT',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(check.normalized),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        throw new Error(data?.error || `Falha ao salvar SEO (HTTP ${resp.status}).`);
      }

      const persisted = normalizePortalSeoConfig(data.config || check.normalized);
      setConfig(persisted);
      setSavedConfig(persisted);
      setExtraPathsText(persisted.sitemapExtraPaths.join('\n'));
      setRobotsDisallowText(persisted.robotsExtraDisallow.join('\n'));

      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent(PORTAL_SEO_UPDATED_EVENT, { detail: persisted })
        );
      }

      const notice = data.syncedToSupabase
        ? 'Salvo no servidor e sincronizado com Supabase. /sitemap.xml e /robots.txt atualizados.'
        : data.warning ||
          'Salvo no servidor local (data/seo-config.json). /sitemap.xml, /robots.txt e OpenGraph já refletem a nova configuração.';
      setSaveNotice(notice);
      showToast('Configurações de SEO, OpenGraph e Sitemap salvas no servidor!', 'success');

      // Refresh server preview metrics to stay 100% aligned
      const previewResp = await fetch('/api/admin/seo/sitemap-preview', {
        credentials: 'include',
        headers: { Accept: 'application/json' },
      });
      if (previewResp.ok) {
        const previewData = await previewResp.json().catch(() => null);
        if (previewData?.report) {
          setServerReport(previewData.report as SitemapBuildReport);
        }
      }
    } catch (err: any) {
      showToast(err?.message || 'Erro ao salvar configurações de SEO.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleRestoreDefaults = () => {
    setConfig({ ...DEFAULT_PORTAL_SEO_CONFIG });
    setExtraPathsText('');
    setRobotsDisallowText('');
    setOgImgError(false);
    showToast('Valores padrão carregados no formulário. Clique em "Salvar no Servidor" para aplicar.', 'info');
  };

  const handleCopyText = async (key: string, text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      showToast(`${label} copiado para a área de transferência.`, 'success');
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2000);
    } catch {
      showToast('Não foi possível copiar automaticamente. Selecione o texto manualmente.', 'warning');
    }
  };

  const handleDownloadXml = () => {
    const blob = new Blob([liveSitemapReport.xml], { type: 'application/xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sitemap.xml';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('Arquivo sitemap.xml baixado.', 'success');
  };

  const insertToken = (
    field: 'vehicleTitleTemplate' | 'vehicleDescriptionTemplate',
    token: string
  ) => {
    setConfig((prev) => ({
      ...prev,
      [field]: `${prev[field]}${prev[field].endsWith(' ') || prev[field].length === 0 ? '' : ' '}${token}`,
    }));
  };

  const titleMeter = getCharMeterTone(config.homeTitle.length, 30, 60);
  const descMeter = getCharMeterTone(config.homeDescription.length, 120, 160);

  return (
    <div className="site-container py-6 space-y-6">
      {/* Header Banner */}
      <section className="rounded-2xl bg-gradient-to-br from-[#081229] via-[#0e1f48] to-[#132b63] text-white p-5 sm:p-6 border border-blue-500/30 shadow-md">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-sky-300">
              <Globe className="w-4 h-4" />
              <span>SEO Técnico · OpenGraph · Google Sitemap Dinâmico</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
              Configuração de Meta Tags OpenGraph &amp; Sitemap.xml
            </h1>
            <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
              Controle como os caminhões aparecem no Google, WhatsApp, Facebook e X. O arquivo{' '}
              <code className="px-1.5 py-0.5 rounded bg-white/10 text-sky-200 font-mono text-[11px]">
                /sitemap.xml
              </code>{' '}
              e o{' '}
              <code className="px-1.5 py-0.5 rounded bg-white/10 text-sky-200 font-mono text-[11px]">
                /robots.txt
              </code>{' '}
              são atualizados dinamicamente a partir do estoque aprovado.
            </p>
          </div>

          {/* Score + Primary Actions */}
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <div
              data-testid="seo-health-score"
              className="flex items-center gap-3 px-4 py-2.5 rounded-xl bg-white/10 border border-white/15 backdrop-blur-xs"
            >
              <div
                className={`w-11 h-11 rounded-xl flex items-center justify-center font-black text-lg tabular-nums ${
                  auditResult.score >= 85
                    ? 'bg-emerald-400 text-slate-950'
                    : auditResult.score >= 60
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-rose-500 text-white'
                }`}
              >
                {auditResult.score}
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider font-bold text-slate-300">
                  Saúde SEO
                </p>
                <p className="text-xs font-extrabold text-white">
                  {auditResult.score >= 85
                    ? 'Otimizado p/ Google'
                    : auditResult.score >= 60
                      ? 'Ajustes recomendados'
                      : 'Atenção crítica'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleRestoreDefaults}
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold bg-white/10 hover:bg-white/20 text-white border border-white/15 cursor-pointer transition-colors disabled:opacity-50"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Restaurar Padrão</span>
            </button>

            <button
              type="button"
              data-testid="seo-save-button"
              onClick={handleSave}
              disabled={saving || loading}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-extrabold bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-sm cursor-pointer transition-colors disabled:opacity-60"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Salvando...' : isDirty ? 'Salvar no Servidor *' : 'Salvar no Servidor'}</span>
            </button>
          </div>
        </div>

        {/* Status Bar */}
        <div className="mt-4 pt-3 border-t border-white/15 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-200">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-300" />
              Persistência autoritativa no servidor
            </span>
            {savedConfig.updatedAt && (
              <span className="text-slate-300">
                Última gravação:{' '}
                {new Date(savedConfig.updatedAt).toLocaleString('pt-BR')}
              </span>
            )}
            {isDirty && (
              <span className="px-2 py-0.5 rounded-md bg-amber-400 text-slate-950 font-extrabold">
                Alterações não salvas
              </span>
            )}
          </div>
          <div className="flex items-center gap-3">
            <a
              href="/sitemap.xml"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-bold text-sky-300 hover:text-white underline underline-offset-2"
            >
              <span>Abrir /sitemap.xml</span>
              <ExternalLink className="w-3 h-3" />
            </a>
            <a
              href="/robots.txt"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-bold text-sky-300 hover:text-white underline underline-offset-2"
            >
              <span>Abrir /robots.txt</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
      </section>

      {loadError && (
        <div
          role="alert"
          className="rounded-xl border border-rose-300 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-950/40 p-4 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2 text-xs font-bold text-rose-800 dark:text-rose-200">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{loadError}</span>
          </div>
          <button
            type="button"
            onClick={loadFromServer}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-rose-600 text-white hover:bg-rose-700 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Tentar novamente</span>
          </button>
        </div>
      )}

      {saveNotice && (
        <div
          role="status"
          className="rounded-xl border border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/30 px-4 py-3 flex items-center gap-2 text-xs font-bold text-emerald-900 dark:text-emerald-200"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <span>{saveNotice}</span>
        </div>
      )}

      {/* Navigation Tabs */}
      <div
        role="tablist"
        aria-label="Seções de configuração de SEO"
        className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-blue-500/25 pb-3"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'opengraph'}
          data-testid="seo-tab-opengraph"
          onClick={() => setActiveTab('opengraph')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-extrabold cursor-pointer transition-colors ${
            activeTab === 'opengraph'
              ? 'bg-[#1877f2] text-white shadow-sm'
              : 'bg-slate-100 hover:bg-slate-200 text-slate-700 dark:bg-[#0d1836] dark:hover:bg-[#132450] dark:text-slate-200'
          }`}
        >
          <Share2 className="w-4 h-4" />
          <span>1. Meta Tags &amp; OpenGraph Global</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'vehicles'}
          data-testid="seo-tab-vehicles"
          onClick={() => setActiveTab('vehicles')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-extrabold cursor-pointer transition-colors ${
            activeTab === 'vehicles'
              ? 'bg-[#1877f2] text-white shadow-sm'
              : 'bg-slate-100 hover:bg-slate-200 text-slate-700 dark:bg-[#0d1836] dark:hover:bg-[#132450] dark:text-slate-200'
          }`}
        >
          <Truck className="w-4 h-4" />
          <span>2. Templates por Caminhão &amp; Schema.org</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'sitemap'}
          data-testid="seo-tab-sitemap"
          onClick={() => setActiveTab('sitemap')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-extrabold cursor-pointer transition-colors ${
            activeTab === 'sitemap'
              ? 'bg-[#1877f2] text-white shadow-sm'
              : 'bg-slate-100 hover:bg-slate-200 text-slate-700 dark:bg-[#0d1836] dark:hover:bg-[#132450] dark:text-slate-200'
          }`}
        >
          <FileCode2 className="w-4 h-4" />
          <span>3. Sitemap.xml Dinâmico &amp; Robots.txt</span>
          <span
            className={`px-1.5 py-0.5 rounded-md text-[10px] font-black tabular-nums ${
              activeTab === 'sitemap'
                ? 'bg-white/20 text-white'
                : 'bg-blue-100 text-blue-800 dark:bg-blue-500/20 dark:text-sky-300'
            }`}
          >
            {liveSitemapReport.totalUrls} URLs
          </span>
        </button>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-slate-200 dark:border-blue-500/25 bg-white dark:bg-[#0d1836] p-10 text-center space-y-3">
          <div className="w-8 h-8 mx-auto rounded-full border-3 border-blue-500/30 border-t-[#1877f2] animate-spin" />
          <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
            Carregando configurações de OpenGraph e sitemap dinâmico do servidor...
          </p>
        </div>
      ) : (
        <>
          {/* TAB 1: GLOBAL META TAGS & OPENGRAPH */}
          {activeTab === 'opengraph' && (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
              {/* Left Form */}
              <div className="xl:col-span-7 space-y-5">
                <div className="rounded-2xl border border-slate-200 dark:border-blue-500/25 bg-white dark:bg-[#0d1836] p-5 space-y-4 shadow-xs">
                  <h2 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                    <Search className="w-4 h-4 text-[#1877f2]" />
                    <span>Identidade Principal no Google &amp; Domínio Canônico</span>
                  </h2>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="seo-site-name"
                        className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1"
                      >
                        Nome do Portal (og:site_name)
                      </label>
                      <input
                        id="seo-site-name"
                        type="text"
                        maxLength={80}
                        value={config.siteName}
                        onChange={(e) => setConfig((prev) => ({ ...prev, siteName: e.target.value }))}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-blue-500/30 bg-white dark:bg-[#081229] text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1877f2]"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="seo-canonical-base"
                        className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1"
                      >
                        Domínio Canônico (opcional — vazio usa domínio atual)
                      </label>
                      <input
                        id="seo-canonical-base"
                        type="url"
                        placeholder="https://caminhoesavenda.com.br"
                        value={config.canonicalBaseUrl}
                        onChange={(e) =>
                          setConfig((prev) => ({ ...prev, canonicalBaseUrl: e.target.value }))
                        }
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-blue-500/30 bg-white dark:bg-[#081229] text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1877f2]"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label
                        htmlFor="seo-home-title"
                        className="text-xs font-bold text-slate-700 dark:text-slate-200"
                      >
                        Título Principal (Title &amp; og:title — ideal 30 a 60 caracteres)
                      </label>
                      <span
                        className={`px-2 py-0.5 rounded-md border text-[10px] font-extrabold tabular-nums ${titleMeter.badgeClass}`}
                      >
                        {titleMeter.label}
                      </span>
                    </div>
                    <input
                      id="seo-home-title"
                      type="text"
                      maxLength={110}
                      value={config.homeTitle}
                      onChange={(e) => setConfig((prev) => ({ ...prev, homeTitle: e.target.value }))}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-blue-500/30 bg-white dark:bg-[#081229] text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1877f2]"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label
                        htmlFor="seo-home-desc"
                        className="text-xs font-bold text-slate-700 dark:text-slate-200"
                      >
                        Meta Description Principal (ideal 120 a 160 caracteres)
                      </label>
                      <span
                        className={`px-2 py-0.5 rounded-md border text-[10px] font-extrabold tabular-nums ${descMeter.badgeClass}`}
                      >
                        {descMeter.label}
                      </span>
                    </div>
                    <textarea
                      id="seo-home-desc"
                      rows={3}
                      maxLength={240}
                      value={config.homeDescription}
                      onChange={(e) =>
                        setConfig((prev) => ({ ...prev, homeDescription: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-blue-500/30 bg-white dark:bg-[#081229] text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1877f2]"
                    />
                  </div>
                </div>

                {/* OpenGraph & Social Cards */}
                <div className="rounded-2xl border border-slate-200 dark:border-blue-500/25 bg-white dark:bg-[#0d1836] p-5 space-y-4 shadow-xs">
                  <h2 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                    <ImageIcon className="w-4 h-4 text-[#1877f2]" />
                    <span>OpenGraph (WhatsApp / Facebook / LinkedIn) &amp; X (Twitter)</span>
                  </h2>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="sm:col-span-2">
                      <label
                        htmlFor="seo-og-image"
                        className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1"
                      >
                        Imagem OpenGraph Padrão (1200×630 recomendado — caminho local ou URL HTTPS)
                      </label>
                      <input
                        id="seo-og-image"
                        type="text"
                        value={config.defaultOgImage}
                        onChange={(e) => {
                          setOgImgError(false);
                          setConfig((prev) => ({ ...prev, defaultOgImage: e.target.value }));
                        }}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-blue-500/30 bg-white dark:bg-[#081229] text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1877f2]"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label
                        htmlFor="seo-og-alt"
                        className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1"
                      >
                        Texto Alternativo da Imagem (og:image:alt)
                      </label>
                      <input
                        id="seo-og-alt"
                        type="text"
                        maxLength={140}
                        value={config.ogImageAlt}
                        onChange={(e) => setConfig((prev) => ({ ...prev, ogImageAlt: e.target.value }))}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-blue-500/30 bg-white dark:bg-[#081229] text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1877f2]"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="seo-twitter-card"
                        className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1"
                      >
                        Formato Twitter / X Card
                      </label>
                      <select
                        id="seo-twitter-card"
                        value={config.twitterCard}
                        onChange={(e) =>
                          setConfig((prev) => ({
                            ...prev,
                            twitterCard:
                              e.target.value === 'summary' ? 'summary' : 'summary_large_image',
                          }))
                        }
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-blue-500/30 bg-white dark:bg-[#081229] text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1877f2]"
                      >
                        <option value="summary_large_image">
                          summary_large_image (Imagem Grande — Recomendado)
                        </option>
                        <option value="summary">summary (Miniatura Quadrada)</option>
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="seo-twitter-site"
                        className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1"
                      >
                        Perfil X / Twitter (twitter:site)
                      </label>
                      <input
                        id="seo-twitter-site"
                        type="text"
                        placeholder="@caminhoesavenda"
                        value={config.twitterSite}
                        onChange={(e) =>
                          setConfig((prev) => ({ ...prev, twitterSite: e.target.value }))
                        }
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-blue-500/30 bg-white dark:bg-[#081229] text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1877f2]"
                      />
                    </div>
                  </div>
                </div>

                {/* Search Console Verification & Indexing Toggle */}
                <div className="rounded-2xl border border-slate-200 dark:border-blue-500/25 bg-white dark:bg-[#0d1836] p-5 space-y-4 shadow-xs">
                  <h2 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-[#1877f2]" />
                    <span>Verificação Search Console &amp; Controle de Indexação</span>
                  </h2>

                  <div className="flex items-start justify-between gap-4 p-3.5 rounded-xl border border-slate-200 dark:border-blue-500/20 bg-slate-50 dark:bg-[#081229]">
                    <div>
                      <p className="text-xs font-extrabold text-slate-900 dark:text-white">
                        Permitir Indexação no Google e Bing (index, follow)
                      </p>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                        Desative apenas em ambientes de teste/homologação. Quando desligado, o
                        robots.txt bloqueia todos os robôs e injeta noindex.
                      </p>
                    </div>
                    <label className="inline-flex items-center cursor-pointer shrink-0">
                      <input
                        type="checkbox"
                        checked={config.robotsIndexEnabled}
                        onChange={(e) =>
                          setConfig((prev) => ({
                            ...prev,
                            robotsIndexEnabled: e.target.checked,
                          }))
                        }
                        className="w-4 h-4 rounded accent-[#1877f2] cursor-pointer"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="seo-google-verif"
                        className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1"
                      >
                        Google Search Console (google-site-verification)
                      </label>
                      <input
                        id="seo-google-verif"
                        type="text"
                        placeholder="Código content do Google Search Console"
                        value={config.googleSiteVerification}
                        onChange={(e) =>
                          setConfig((prev) => ({
                            ...prev,
                            googleSiteVerification: e.target.value,
                          }))
                        }
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-blue-500/30 bg-white dark:bg-[#081229] text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1877f2]"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="seo-bing-verif"
                        className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1"
                      >
                        Bing Webmaster Tools (msvalidate.01)
                      </label>
                      <input
                        id="seo-bing-verif"
                        type="text"
                        placeholder="Código content do Bing Webmaster"
                        value={config.bingSiteVerification}
                        onChange={(e) =>
                          setConfig((prev) => ({
                            ...prev,
                            bingSiteVerification: e.target.value,
                          }))
                        }
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-blue-500/30 bg-white dark:bg-[#081229] text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1877f2]"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Right Column: Live SERP + OG Social Card + Audit Checklist */}
              <div className="xl:col-span-5 space-y-5">
                {/* Google SERP Preview */}
                <div className="rounded-2xl border border-slate-200 dark:border-blue-500/25 bg-white dark:bg-[#0d1836] p-5 space-y-3 shadow-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Prévia no Google (Página Inicial)
                    </span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300">
                      {draftConfig.robotsIndexEnabled ? 'index, follow' : 'noindex'}
                    </span>
                  </div>
                  <div className="rounded-xl bg-white dark:bg-[#111c3a] border border-slate-200 dark:border-blue-500/20 p-4 space-y-1">
                    <div className="flex items-center gap-2">
                      <div className="w-6 h-6 rounded-full bg-[#1877f2] text-white flex items-center justify-center text-[10px] font-black">
                        {draftConfig.siteName.slice(0, 1).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                          {draftConfig.siteName}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {currentOrigin}/
                        </p>
                      </div>
                    </div>
                    <p className="text-base font-bold text-[#1a0dab] dark:text-sky-400 leading-snug line-clamp-2 pt-1">
                      {draftConfig.homeTitle}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-3">
                      {draftConfig.homeDescription}
                    </p>
                  </div>
                </div>

                {/* OpenGraph Card Preview */}
                <div className="rounded-2xl border border-slate-200 dark:border-blue-500/25 bg-white dark:bg-[#0d1836] p-5 space-y-3 shadow-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Prévia OpenGraph (WhatsApp / Facebook / X)
                    </span>
                    <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                      {draftConfig.twitterCard}
                    </span>
                  </div>
                  <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-blue-500/30 bg-slate-50 dark:bg-[#081229]">
                    <div className="aspect-[1200/630] bg-slate-200 dark:bg-[#0f2049] relative overflow-hidden">
                      {!ogImgError ? (
                        <img
                          src={resolvedDefaultOgImage}
                          alt={draftConfig.ogImageAlt}
                          onError={() => setOgImgError(true)}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center text-slate-500 dark:text-slate-400 p-4 text-center">
                          <ImageIcon className="w-8 h-8 mb-1 opacity-60" />
                          <span className="text-[11px] font-semibold">
                            Não foi possível carregar a imagem OpenGraph informada
                          </span>
                        </div>
                      )}
                    </div>
                    <div className="p-3.5 space-y-1">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 truncate">
                        {currentOrigin.replace(/^https?:\/\//, '')}
                      </p>
                      <p className="text-sm font-extrabold text-slate-900 dark:text-white line-clamp-2">
                        {draftConfig.homeTitle}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                        {draftConfig.homeDescription}
                      </p>
                    </div>
                  </div>
                </div>

                {/* SEO Audit Breakdown */}
                <div className="rounded-2xl border border-slate-200 dark:border-blue-500/25 bg-white dark:bg-[#0d1836] p-5 space-y-3 shadow-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-slate-900 dark:text-white">
                      Diagnóstico de Boas Práticas Google
                    </span>
                    <span className="text-xs font-black text-[#1877f2] tabular-nums">
                      {auditResult.score}/100
                    </span>
                  </div>
                  <ul className="space-y-2">
                    {auditResult.checks.map((item) => (
                      <li
                        key={item.id}
                        className="flex items-start gap-2.5 text-xs p-2.5 rounded-xl bg-slate-50 dark:bg-[#081229] border border-slate-200/70 dark:border-blue-500/15"
                      >
                        {item.status === 'ok' ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                        ) : item.status === 'warn' ? (
                          <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                        ) : (
                          <XCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                        )}
                        <div className="min-w-0">
                          <p className="font-bold text-slate-900 dark:text-white">{item.label}</p>
                          <p className="text-[11px] text-slate-600 dark:text-slate-300">
                            {item.detail}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: PER-VEHICLE TEMPLATES & SCHEMA.ORG */}
          {activeTab === 'vehicles' && (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
              <div className="xl:col-span-7 space-y-5">
                <div className="rounded-2xl border border-slate-200 dark:border-blue-500/25 bg-white dark:bg-[#0d1836] p-5 space-y-4 shadow-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-[#1877f2]" />
                      <span>Templates Dinâmicos para Páginas de Caminhões (/caminhoes/:id)</span>
                    </h2>
                  </div>

                  {/* Variable Tokens Helper */}
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#081229] border border-slate-200 dark:border-blue-500/20 space-y-2">
                    <p className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                      Clique em uma variável para inserir no template de título ou descrição:
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {VEHICLE_SEO_TOKENS.map((item) => (
                        <button
                          key={item.token}
                          type="button"
                          onClick={() => insertToken('vehicleTitleTemplate', item.token)}
                          title={`Inserir ${item.label} no Título`}
                          className="px-2 py-1 rounded-lg text-[11px] font-mono font-bold bg-white dark:bg-[#0d1c40] border border-slate-200 dark:border-blue-500/30 text-[#1877f2] dark:text-sky-300 hover:bg-blue-50 dark:hover:bg-blue-500/20 cursor-pointer transition-colors"
                        >
                          {item.token}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="seo-vehicle-title-tpl"
                      className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1"
                    >
                      Template de Título do Anúncio (Title &amp; og:title)
                    </label>
                    <input
                      id="seo-vehicle-title-tpl"
                      type="text"
                      maxLength={160}
                      value={config.vehicleTitleTemplate}
                      onChange={(e) =>
                        setConfig((prev) => ({ ...prev, vehicleTitleTemplate: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-blue-500/30 bg-white dark:bg-[#081229] text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1877f2]"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label
                        htmlFor="seo-vehicle-desc-tpl"
                        className="text-xs font-bold text-slate-700 dark:text-slate-200"
                      >
                        Template de Descrição do Anúncio (Meta Description &amp; og:description)
                      </label>
                      <button
                        type="button"
                        onClick={() => insertToken('vehicleDescriptionTemplate', '{cidade}/{uf}')}
                        className="text-[11px] font-bold text-[#1877f2] hover:underline cursor-pointer"
                      >
                        + Inserir {'{cidade}/{uf}'}
                      </button>
                    </div>
                    <textarea
                      id="seo-vehicle-desc-tpl"
                      rows={3}
                      maxLength={280}
                      value={config.vehicleDescriptionTemplate}
                      onChange={(e) =>
                        setConfig((prev) => ({
                          ...prev,
                          vehicleDescriptionTemplate: e.target.value,
                        }))
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-blue-500/30 bg-white dark:bg-[#081229] text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1877f2]"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                    <div>
                      <label
                        htmlFor="seo-vehicle-og-type"
                        className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1"
                      >
                        Tipo OpenGraph dos Anúncios (og:type)
                      </label>
                      <select
                        id="seo-vehicle-og-type"
                        value={config.vehicleOgType}
                        onChange={(e) =>
                          setConfig((prev) => ({
                            ...prev,
                            vehicleOgType: e.target.value === 'website' ? 'website' : 'product',
                          }))
                        }
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-blue-500/30 bg-white dark:bg-[#081229] text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1877f2]"
                      >
                        <option value="product">product (Recomendado para veículos à venda)</option>
                        <option value="website">website (Página padrão)</option>
                      </select>
                    </div>

                    <div className="space-y-2.5 pt-1">
                      <label className="flex items-center gap-2.5 text-xs font-bold text-slate-800 dark:text-slate-100 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={config.includeVehiclePriceInOg}
                          onChange={(e) =>
                            setConfig((prev) => ({
                              ...prev,
                              includeVehiclePriceInOg: e.target.checked,
                            }))
                          }
                          className="w-4 h-4 rounded accent-[#1877f2]"
                        />
                        <span>Exibir preço em R$ no token {'{preco}'}</span>
                      </label>

                      <label className="flex items-center gap-2.5 text-xs font-bold text-slate-800 dark:text-slate-100 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={config.includeVehicleJsonLd}
                          onChange={(e) =>
                            setConfig((prev) => ({
                              ...prev,
                              includeVehicleJsonLd: e.target.checked,
                            }))
                          }
                          className="w-4 h-4 rounded accent-[#1877f2]"
                        />
                        <span>Injetar Schema.org Vehicle + Offer (JSON-LD)</span>
                      </label>
                    </div>
                  </div>
                </div>

                {/* Schema.org JSON-LD Preview */}
                {vehiclePreview && (
                  <div className="rounded-2xl border border-slate-200 dark:border-blue-500/25 bg-white dark:bg-[#0d1836] p-5 space-y-3 shadow-xs">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-xs font-black text-slate-900 dark:text-white">
                        Prévia do JSON-LD injetado no &lt;head&gt; (Google Rich Results)
                      </h3>
                      <button
                        type="button"
                        onClick={() =>
                          handleCopyText('jsonld', vehiclePreview.jsonLdString, 'JSON-LD')
                        }
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-slate-100 hover:bg-slate-200 dark:bg-white/10 dark:hover:bg-white/20 text-slate-700 dark:text-slate-200 cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        <span>{copiedKey === 'jsonld' ? 'Copiado!' : 'Copiar JSON-LD'}</span>
                      </button>
                    </div>
                    <pre className="p-3.5 rounded-xl bg-slate-950 text-emerald-300 text-[11px] font-mono overflow-x-auto max-h-72 leading-relaxed">
                      {vehiclePreview.jsonLdString}
                    </pre>
                  </div>
                )}
              </div>

              {/* Right Column: Live Vehicle Preview */}
              <div className="xl:col-span-5 space-y-5">
                <div className="rounded-2xl border border-slate-200 dark:border-blue-500/25 bg-white dark:bg-[#0d1836] p-5 space-y-4 shadow-xs">
                  <div>
                    <label
                      htmlFor="seo-truck-picker"
                      className="block text-xs font-extrabold text-slate-800 dark:text-slate-100 mb-1.5"
                    >
                      Simular com um caminhão real do catálogo
                    </label>
                    <select
                      id="seo-truck-picker"
                      value={previewTruck?.id || ''}
                      onChange={(e) => setSelectedTruckId(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-blue-500/30 bg-white dark:bg-[#081229] text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1877f2]"
                    >
                      {(approvedActiveTrucks.length > 0 ? approvedActiveTrucks : trucks).map(
                        (truck) => (
                          <option key={truck.id} value={truck.id}>
                            {truck.titulo} — {truck.cidade}/{truck.estado} (R${' '}
                            {Math.round(truck.preco || 0).toLocaleString('pt-BR')})
                          </option>
                        )
                      )}
                    </select>
                  </div>

                  {!vehiclePreview || !previewTruck ? (
                    <div className="p-6 rounded-xl bg-slate-50 dark:bg-[#081229] text-center space-y-2">
                      <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
                        Nenhum caminhão encontrado no catálogo para simulação.
                      </p>
                      <button
                        type="button"
                        onClick={() => navigate('/admin/anuncios')}
                        className="px-3 py-1.5 rounded-lg bg-[#1877f2] text-white text-xs font-bold cursor-pointer"
                      >
                        Abrir Catálogo de Anúncios
                      </button>
                    </div>
                  ) : (
                    <>
                      {/* Truck Google SERP */}
                      <div className="rounded-xl bg-white dark:bg-[#111c3a] border border-slate-200 dark:border-blue-500/20 p-4 space-y-1">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Google Search Preview
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {vehiclePreview.url}
                        </p>
                        <p className="text-sm font-bold text-[#1a0dab] dark:text-sky-400 leading-snug">
                          {vehiclePreview.title}
                        </p>
                        {draftConfig.includeVehicleJsonLd && previewTruck.preco > 0 && (
                          <p className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                            R$ {Math.round(previewTruck.preco).toLocaleString('pt-BR')} · Em estoque ·{' '}
                            {previewTruck.cidade}/{previewTruck.estado}
                          </p>
                        )}
                        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                          {vehiclePreview.description}
                        </p>
                      </div>

                      {/* Truck WhatsApp / Facebook OG Card */}
                      <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-blue-500/30 bg-slate-50 dark:bg-[#081229]">
                        <div className="aspect-[16/9] bg-slate-200 dark:bg-[#0f2049] overflow-hidden">
                          <img
                            src={vehiclePreview.imageUrl}
                            alt={previewTruck.titulo}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="p-3.5 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 truncate">
                              {currentOrigin.replace(/^https?:\/\//, '')}
                            </span>
                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-blue-100 dark:bg-blue-500/20 text-blue-800 dark:text-sky-300">
                              og:{draftConfig.vehicleOgType}
                            </span>
                          </div>
                          <p className="text-sm font-extrabold text-slate-900 dark:text-white line-clamp-2">
                            {vehiclePreview.title}
                          </p>
                          <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                            {vehiclePreview.description}
                          </p>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: SITEMAP.XML & ROBOTS.TXT */}
          {activeTab === 'sitemap' && (
            <div className="space-y-6">
              {/* Live KPI Summary Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                <div className="rounded-xl border border-slate-200 dark:border-blue-500/25 bg-white dark:bg-[#0d1836] p-4">
                  <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                    Total de URLs
                  </p>
                  <p
                    data-testid="sitemap-total-urls"
                    className="text-2xl font-black text-slate-900 dark:text-white tabular-nums mt-1"
                  >
                    {liveSitemapReport.totalUrls}
                  </p>
                  {serverReport && serverReport.totalUrls !== liveSitemapReport.totalUrls && (
                    <p className="text-[10px] font-bold text-amber-600 dark:text-amber-300 mt-0.5">
                      No ar agora: {serverReport.totalUrls}
                    </p>
                  )}
                </div>

                <div className="rounded-xl border border-slate-200 dark:border-blue-500/25 bg-white dark:bg-[#0d1836] p-4">
                  <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                    Caminhões Indexados
                  </p>
                  <p className="text-2xl font-black text-[#1877f2] tabular-nums mt-1">
                    {liveSitemapReport.vehicleCount}
                  </p>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Prioridade {draftConfig.sitemapVehiclePriority} · {draftConfig.sitemapVehicleChangefreq}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 dark:border-blue-500/25 bg-white dark:bg-[#0d1836] p-4">
                  <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                    Tags &lt;image:image&gt;
                  </p>
                  <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400 tabular-nums mt-1">
                    {liveSitemapReport.imageTagCount}
                  </p>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Google Imagens (até 4/anúncio)
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 dark:border-blue-500/25 bg-white dark:bg-[#0d1836] p-4">
                  <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                    Categorias &amp; Estáticas
                  </p>
                  <p className="text-2xl font-black text-slate-900 dark:text-white tabular-nums mt-1">
                    {liveSitemapReport.categoryCount + liveSitemapReport.staticCount}
                  </p>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                    {liveSitemapReport.categoryCount} categorias · {liveSitemapReport.staticCount} fixas
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 dark:border-blue-500/25 bg-white dark:bg-[#0d1836] p-4">
                  <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                    Rotas Extras
                  </p>
                  <p className="text-2xl font-black text-slate-900 dark:text-white tabular-nums mt-1">
                    {liveSitemapReport.customCount}
                  </p>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Landings de marca/UF
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                {/* Sitemap Rules Controls */}
                <div className="xl:col-span-5 space-y-5">
                  <div className="rounded-2xl border border-slate-200 dark:border-blue-500/25 bg-white dark:bg-[#0d1836] p-5 space-y-4 shadow-xs">
                    <h2 className="text-sm font-black text-slate-900 dark:text-white">
                      Regras de Geração do /sitemap.xml
                    </h2>

                    <div className="space-y-3">
                      <label className="flex items-start gap-2.5 text-xs cursor-pointer">
                        <input
                          type="checkbox"
                          checked={config.sitemapIncludeVehicles}
                          onChange={(e) =>
                            setConfig((prev) => ({
                              ...prev,
                              sitemapIncludeVehicles: e.target.checked,
                            }))
                          }
                          className="w-4 h-4 mt-0.5 rounded accent-[#1877f2]"
                        />
                        <span>
                          <strong className="block text-slate-900 dark:text-white">
                            Incluir páginas individuais de caminhões (/caminhoes/:id)
                          </strong>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            Apenas anúncios com status aprovado são indexados.
                          </span>
                        </span>
                      </label>

                      <label className="flex items-start gap-2.5 text-xs cursor-pointer">
                        <input
                          type="checkbox"
                          checked={config.sitemapIncludeImageTags}
                          onChange={(e) =>
                            setConfig((prev) => ({
                              ...prev,
                              sitemapIncludeImageTags: e.target.checked,
                            }))
                          }
                          className="w-4 h-4 mt-0.5 rounded accent-[#1877f2]"
                        />
                        <span>
                          <strong className="block text-slate-900 dark:text-white">
                            Google Image Sitemap (&lt;image:image&gt;)
                          </strong>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            Envia até 4 fotos reais de cada caminhão com título e cidade/UF para o
                            Google Imagens.
                          </span>
                        </span>
                      </label>

                      <label className="flex items-start gap-2.5 text-xs cursor-pointer">
                        <input
                          type="checkbox"
                          checked={config.sitemapIncludeCategories}
                          onChange={(e) =>
                            setConfig((prev) => ({
                              ...prev,
                              sitemapIncludeCategories: e.target.checked,
                            }))
                          }
                          className="w-4 h-4 mt-0.5 rounded accent-[#1877f2]"
                        />
                        <span>
                          <strong className="block text-slate-900 dark:text-white">
                            Incluir categorias (/caminhoes, /carretas, /implementos, /maquinas, /pecas)
                          </strong>
                        </span>
                      </label>

                      <label className="flex items-start gap-2.5 text-xs cursor-pointer">
                        <input
                          type="checkbox"
                          checked={config.sitemapIncludeInstitutional}
                          onChange={(e) =>
                            setConfig((prev) => ({
                              ...prev,
                              sitemapIncludeInstitutional: e.target.checked,
                            }))
                          }
                          className="w-4 h-4 mt-0.5 rounded accent-[#1877f2]"
                        />
                        <span>
                          <strong className="block text-slate-900 dark:text-white">
                            Incluir páginas institucionais (Sobre, Ajuda, Segurança)
                          </strong>
                        </span>
                      </label>

                      <label className="flex items-start gap-2.5 text-xs cursor-pointer">
                        <input
                          type="checkbox"
                          checked={config.sitemapIncludeSoldVehicles}
                          onChange={(e) =>
                            setConfig((prev) => ({
                              ...prev,
                              sitemapIncludeSoldVehicles: e.target.checked,
                            }))
                          }
                          className="w-4 h-4 mt-0.5 rounded accent-[#1877f2]"
                        />
                        <span>
                          <strong className="block text-slate-900 dark:text-white">
                            Manter caminhões já vendidos no sitemap
                          </strong>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            Recomendado deixar desmarcado para priorizar estoque disponível no Google.
                          </span>
                        </span>
                      </label>
                    </div>

                    <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-200 dark:border-blue-500/20">
                      <div>
                        <label
                          htmlFor="seo-changefreq"
                          className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1"
                        >
                          Frequência (changefreq)
                        </label>
                        <select
                          id="seo-changefreq"
                          value={config.sitemapVehicleChangefreq}
                          onChange={(e) =>
                            setConfig((prev) => ({
                              ...prev,
                              sitemapVehicleChangefreq: e.target.value as SitemapChangeFreq,
                            }))
                          }
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-blue-500/30 bg-white dark:bg-[#081229] text-xs font-semibold text-slate-900 dark:text-white"
                        >
                          <option value="hourly">hourly (A cada hora)</option>
                          <option value="daily">daily (Diária — Recomendado)</option>
                          <option value="weekly">weekly (Semanal)</option>
                          <option value="monthly">monthly (Mensal)</option>
                        </select>
                      </div>

                      <div>
                        <label
                          htmlFor="seo-priority"
                          className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1"
                        >
                          Prioridade dos Anúncios
                        </label>
                        <select
                          id="seo-priority"
                          value={config.sitemapVehiclePriority}
                          onChange={(e) =>
                            setConfig((prev) => ({
                              ...prev,
                              sitemapVehiclePriority: e.target.value,
                            }))
                          }
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-blue-500/30 bg-white dark:bg-[#081229] text-xs font-semibold text-slate-900 dark:text-white"
                        >
                          <option value="1.0">1.0 (Máxima)</option>
                          <option value="0.9">0.9 (Muito Alta)</option>
                          <option value="0.85">0.85 (Recomendado)</option>
                          <option value="0.8">0.8 (Alta)</option>
                          <option value="0.7">0.7 (Média)</option>
                          <option value="0.6">0.6 (Secundária)</option>
                        </select>
                      </div>
                    </div>

                    <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-blue-500/20">
                      <div>
                        <label
                          htmlFor="seo-extra-paths"
                          className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1"
                        >
                          Rotas Extras no Sitemap (1 por linha — ex: páginas de marca ou estado)
                        </label>
                        <textarea
                          id="seo-extra-paths"
                          data-testid="seo-extra-paths-input"
                          rows={3}
                          placeholder={'/caminhoes?marca=Scania\n/caminhoes?marca=Volvo\n/mapa?uf=SP'}
                          value={extraPathsText}
                          onChange={(e) => setExtraPathsText(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-blue-500/30 bg-white dark:bg-[#081229] text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1877f2]"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="seo-robots-disallow"
                          className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1"
                        >
                          Bloqueios Extras no robots.txt (Disallow — 1 rota por linha)
                        </label>
                        <textarea
                          id="seo-robots-disallow"
                          rows={2}
                          placeholder={'/rascunhos\n/teste-interno'}
                          value={robotsDisallowText}
                          onChange={(e) => setRobotsDisallowText(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-blue-500/30 bg-white dark:bg-[#081229] text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1877f2]"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Live XML & robots.txt Inspector */}
                <div className="xl:col-span-7 space-y-5">
                  <div className="rounded-2xl border border-slate-200 dark:border-blue-500/25 bg-white dark:bg-[#0d1836] p-5 space-y-3 shadow-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-black text-slate-900 dark:text-white">
                          Prévia em Tempo Real do /sitemap.xml
                        </h3>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {isDirty
                            ? 'Prévia com rascunho atual. Salve no servidor para atualizar a rota pública /sitemap.xml.'
                            : 'Sincronizado com o servidor. Pronto para envio no Google Search Console.'}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyText('sitemap', liveSitemapReport.xml, 'Sitemap XML')
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-100 hover:bg-slate-200 dark:bg-white/10 dark:hover:bg-white/20 text-slate-700 dark:text-slate-200 cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          <span>{copiedKey === 'sitemap' ? 'Copiado!' : 'Copiar XML'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleDownloadXml}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-[#1877f2] hover:bg-blue-600 text-white cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Baixar .xml</span>
                        </button>
                      </div>
                    </div>

                    <pre
                      data-testid="sitemap-xml-preview"
                      className="p-4 rounded-xl bg-slate-950 text-sky-200 text-[11px] font-mono overflow-x-auto max-h-96 leading-relaxed"
                    >
                      {liveSitemapReport.xml}
                    </pre>
                  </div>

                  <div className="rounded-2xl border border-slate-200 dark:border-blue-500/25 bg-white dark:bg-[#0d1836] p-5 space-y-3 shadow-xs">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-black text-slate-900 dark:text-white">
                        Prévia do /robots.txt
                      </h3>
                      <button
                        type="button"
                        onClick={() => handleCopyText('robots', liveRobotsTxt, 'robots.txt')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-100 hover:bg-slate-200 dark:bg-white/10 dark:hover:bg-white/20 text-slate-700 dark:text-slate-200 cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        <span>{copiedKey === 'robots' ? 'Copiado!' : 'Copiar robots.txt'}</span>
                      </button>
                    </div>
                    <pre
                      data-testid="robots-txt-preview"
                      className="p-4 rounded-xl bg-slate-950 text-emerald-300 text-[11px] font-mono overflow-x-auto leading-relaxed"
                    >
                      {liveRobotsTxt}
                    </pre>
                  </div>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
