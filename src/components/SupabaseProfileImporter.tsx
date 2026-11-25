import React, { useState, useEffect, useCallback } from 'react';
import { useApp } from '../context/AppContext';
import type { TruckItem, UserProfile } from '../types';
import {
  fetchSupabaseStatus,
  listSupabaseProfiles,
  pullSupabaseProfileWithListings,
  fetchSupabaseSchemaSql,
  type SupabaseStatusResponse,
} from '../services/supabaseSyncService';
import {
  Database,
  RefreshCw,
  Search,
  DownloadCloud,
  CheckCircle2,
  AlertTriangle,
  UserCheck,
  RotateCcw,
  ExternalLink,
  Film,
  Truck,
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
  ShieldCheck,
  Copy,
  Download,
} from 'lucide-react';

interface LastPullMeta {
  profilesTable: string;
  listingsTable: string | null;
  imagesTable: string | null;
  matchedFkColumn: string | null;
  totalListings: number;
}

export const SupabaseProfileImporter: React.FC = () => {
  const {
    navigate,
    showToast,
    supabaseTestSession,
    supabaseCatalogMeta,
    refreshSupabaseCatalog,
    importSupabaseProfileForTest,
    clearSupabaseTestImport,
  } = useApp();

  const [status, setStatus] = useState<SupabaseStatusResponse | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);

  const [searchQuery, setSearchQuery] = useState('');
  const [profiles, setProfiles] = useState<UserProfile[]>([]);
  const [profilesTableUsed, setProfilesTableUsed] = useState<string>('');
  const [loadingProfiles, setLoadingProfiles] = useState(false);

  const [pullingId, setPullingId] = useState<string | null>(null);
  const [replaceCatalog, setReplaceCatalog] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [showAdvanced, setShowAdvanced] = useState(false);
  const [customProfilesTable, setCustomProfilesTable] = useState('');
  const [customListingsTable, setCustomListingsTable] = useState('');
  const [customImagesTable, setCustomImagesTable] = useState('');

  const [lastPulledTrucks, setLastPulledTrucks] = useState<TruckItem[]>([]);
  const [lastPullMeta, setLastPullMeta] = useState<LastPullMeta | null>(null);
  const [showSchemaSql, setShowSchemaSql] = useState(false);
  const [schemaSql, setSchemaSql] = useState<string>('');
  const [loadingSql, setLoadingSql] = useState(false);

  const handleToggleSchemaSql = async () => {
    const next = !showSchemaSql;
    setShowSchemaSql(next);
    if (next && !schemaSql) {
      setLoadingSql(true);
      const res = await fetchSupabaseSchemaSql();
      setLoadingSql(false);
      if (res.sql) {
        setSchemaSql(res.sql);
      } else {
        showToast(res.error || 'Erro ao carregar SQL de configuração.', 'error');
      }
    }
  };

  const handleCopySql = async () => {
    if (!schemaSql) return;
    try {
      await navigator.clipboard.writeText(schemaSql);
      showToast('Script SQL + RLS copiado! Cole no SQL Editor do Supabase.', 'success');
    } catch {
      showToast('Não foi possível copiar automaticamente. Selecione o texto abaixo.', 'warning');
    }
  };

  const handleDownloadSql = () => {
    if (!schemaSql) return;
    const blob = new Blob([schemaSql], { type: 'text/sql;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'supabase_profiles_redes_rls.sql';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('Arquivo supabase_profiles_redes_rls.sql baixado!', 'success');
  };

  const loadStatus = useCallback(async (forceRefresh = false) => {
    setLoadingStatus(true);
    setErrorMsg(null);
    const res = await fetchSupabaseStatus({ refresh: forceRefresh });
    setStatus(res);
    setLoadingStatus(false);
  }, []);

  useEffect(() => {
    void loadStatus(false);
  }, [loadStatus]);

  const handleListProfiles = async () => {
    setLoadingProfiles(true);
    setErrorMsg(null);
    const res = await listSupabaseProfiles({
      q: searchQuery,
      profilesTable: customProfilesTable.trim() || undefined,
      limit: 30,
    });
    setLoadingProfiles(false);

    if (res.error) {
      setErrorMsg(res.error);
      setProfiles([]);
      return;
    }

    setProfilesTableUsed(res.profilesTable || '');
    setProfiles(res.profiles);
    if (res.profiles.length === 0) {
      showToast('Nenhum perfil encontrado com esse filtro no Supabase.', 'info');
    }
  };

  const handlePullProfile = async (target?: { profileId?: string; email?: string }) => {
    const key = target?.profileId || target?.email || 'manual';
    setPullingId(key);
    setErrorMsg(null);

    const trimmedQuery = searchQuery.trim();
    const isEmail = trimmedQuery.includes('@');

    const res = await pullSupabaseProfileWithListings({
      profileId: target?.profileId || (!target && trimmedQuery && !isEmail ? trimmedQuery : undefined),
      email: target?.email || (!target && trimmedQuery && isEmail ? trimmedQuery : undefined),
      profilesTable: customProfilesTable.trim() || undefined,
      listingsTable: customListingsTable.trim() || undefined,
      imagesTable: customImagesTable.trim() || undefined,
      limit: 40,
    });

    setPullingId(null);

    if (res.error || !res.profile) {
      const msg = res.error || 'Não foi possível importar este perfil do Supabase.';
      setErrorMsg(msg);
      showToast(msg, 'error');
      return;
    }

    const pulledTrucks = res.trucks || [];
    setLastPulledTrucks(pulledTrucks);
    setLastPullMeta(res.meta || null);

    importSupabaseProfileForTest(res.profile, pulledTrucks, {
      replaceCatalog,
      switchActiveUser: true,
    });
  };

  const isConfigured = Boolean(status?.configured);

  return (
    <section
      aria-label="Importar Perfil e Anúncios do Supabase para Testes"
      data-testid="supabase-profile-importer"
      className="bg-white dark:bg-[#09132b] border border-slate-200 dark:border-blue-500/30 rounded-2xl p-5 sm:p-6 space-y-5 shadow-sm dark:shadow-lg"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-blue-500/20">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-300 dark:border-emerald-400/35 flex items-center justify-center shrink-0">
            <Database className="w-5 h-5 text-emerald-700 dark:text-[#4ade80]" />
          </div>
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
                Catálogo ao Vivo &amp; Perfis do Supabase
              </h2>
              {loadingStatus ? (
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Verificando...</span>
              ) : isConfigured ? (
                <span className="text-[11px] font-extrabold text-emerald-800 dark:text-[#4ade80] bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-300 dark:border-emerald-500/30 px-2 py-0.5 rounded-md inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" /> Conectado ({status?.host})
                </span>
              ) : (
                <span className="text-[11px] font-extrabold text-amber-800 dark:text-[#fde047] bg-amber-50 dark:bg-amber-500/15 border border-amber-300 dark:border-amber-400/30 px-2 py-0.5 rounded-md">
                  Aguardando Secrets
                </span>
              )}
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Os anúncios do seu Supabase são carregados automaticamente no portal. Escolha a tabela de origem ou sincronize novamente a qualquer momento.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            void loadStatus(true);
            void refreshSupabaseCatalog({ silent: false, forceRefresh: true });
          }}
          disabled={loadingStatus || supabaseCatalogMeta.loading}
          className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#050c1d] hover:bg-blue-50 dark:hover:bg-blue-950/60 border border-slate-300 dark:border-blue-500/30 text-xs font-bold text-blue-700 dark:text-[#38bdf8] inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loadingStatus || supabaseCatalogMeta.loading ? 'animate-spin' : ''}`} />
          Sincronizar Agora
        </button>
      </div>

      {/* Live Supabase Catalog Banner (Active Site Feed) */}
      {isConfigured && (
        <div
          data-testid="supabase-live-catalog-banner"
          className="rounded-xl bg-blue-50/70 dark:bg-[#050c1d] border border-blue-200 dark:border-blue-500/35 p-4 space-y-3"
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="space-y-1 text-xs">
              <div className="font-extrabold text-slate-900 dark:text-white flex items-center gap-2 flex-wrap">
                <Truck className="w-4 h-4 text-blue-600 dark:text-[#38bdf8] shrink-0" />
                <span>
                  Catálogo ao Vivo no Site:{' '}
                  <strong className="text-emerald-700 dark:text-[#4ade80]">
                    {supabaseCatalogMeta.loading
                      ? 'Carregando...'
                      : `${supabaseCatalogMeta.loadedCount} anúncio(s) ativo(s)`}
                  </strong>
                  {supabaseCatalogMeta.listingsTable && (
                    <span className="text-slate-600 dark:text-slate-300 font-semibold">
                      {' '}
                      · tabela <code className="text-blue-700 dark:text-[#38bdf8]">{supabaseCatalogMeta.listingsTable}</code>
                    </span>
                  )}
                </span>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-300">
                {supabaseCatalogMeta.loadedCount > 0
                  ? 'Estes anúncios reais do seu banco Supabase já estão visíveis na Home, em Listagem (/caminhoes) e em Todos os Anúncios.'
                  : 'Se seus anúncios estiverem em outra tabela do Supabase, clique na tabela desejada abaixo para carregar imediatamente.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => navigate('/caminhoes')}
                className="px-3 py-1.5 rounded-lg bg-[#1d4ed8] hover:bg-[#2563eb] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" /> Ver no Site
              </button>
              <button
                type="button"
                disabled={supabaseCatalogMeta.loading}
                onClick={() =>
                  void refreshSupabaseCatalog({
                    listingsTable: customListingsTable.trim() || undefined,
                    imagesTable: customImagesTable.trim() || undefined,
                    silent: false,
                    forceRefresh: true,
                  })
                }
                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <DownloadCloud className="w-3.5 h-3.5" />
                {supabaseCatalogMeta.loading ? 'Sincronizando...' : 'Recarregar Anúncios'}
              </button>
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={supabaseCatalogMeta.includeDemo}
              onChange={(e) =>
                void refreshSupabaseCatalog({
                  includeDemo: e.target.checked,
                  silent: false,
                })
              }
              className="rounded border-slate-300 dark:border-blue-500/40 bg-white dark:bg-[#09132b] accent-blue-600"
            />
            <span>Misturar anúncios de demonstração junto com os anúncios reais do Supabase</span>
          </label>

          {(status?.availableTables || supabaseCatalogMeta.availableTables).length > 0 && (
            <div className="pt-2 border-t border-blue-200/70 dark:border-blue-500/20 space-y-1.5">
              <div className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                Tabelas detectadas no seu Supabase (clique para usar como tabela de anúncios):
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(status?.availableTables && status.availableTables.length > 0
                  ? status.availableTables
                  : supabaseCatalogMeta.availableTables
                ).map((tbl) => {
                  const isActive = supabaseCatalogMeta.listingsTable === tbl.name;
                  return (
                    <button
                      key={tbl.name}
                      type="button"
                      disabled={supabaseCatalogMeta.loading}
                      onClick={() => {
                        setCustomListingsTable(tbl.name);
                        void refreshSupabaseCatalog({
                          listingsTable: tbl.name,
                          silent: false,
                        });
                      }}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-bold border transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-emerald-600 text-white border-emerald-500'
                          : 'bg-white dark:bg-[#09132b] text-slate-800 dark:text-slate-200 border-slate-300 dark:border-blue-500/30 hover:border-blue-500 dark:hover:border-[#38bdf8]'
                      }`}
                    >
                      {tbl.name}
                      {typeof tbl.count === 'number' ? ` (${tbl.count})` : ''}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Active Test Session Banner */}
      {supabaseTestSession && (
        <div
          data-testid="supabase-active-session"
          className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-500/40 p-4 flex flex-col md:flex-row md:items-center justify-between gap-3"
        >
          <div className="space-y-1 text-xs">
            <div className="font-extrabold text-emerald-800 dark:text-[#4ade80] flex items-center gap-1.5">
              <UserCheck className="w-4 h-4 shrink-0" />
              <span>
                Perfil de Teste Ativo: {supabaseTestSession.profile.nome} ({supabaseTestSession.profile.email})
              </span>
            </div>
            <p className="text-slate-700 dark:text-slate-200">
              {supabaseTestSession.importedCount} anúncio(s) importado(s) do Supabase
              {lastPullMeta?.listingsTable ? ` (tabela ${lastPullMeta.listingsTable})` : ''} · pronto para testar no Painel, Estúdio Vídeo IA e Divulgação.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => navigate('/painel/anuncios')}
              className="px-3 py-1.5 rounded-lg bg-[#1d4ed8] hover:bg-[#2563eb] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Truck className="w-3.5 h-3.5" /> Meus Anúncios
            </button>
            <button
              type="button"
              onClick={() => navigate('/animar-video')}
              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Film className="w-3.5 h-3.5" /> Testar Vídeo IA
            </button>
            <button
              type="button"
              onClick={() => {
                clearSupabaseTestImport();
                setLastPulledTrucks([]);
                setLastPullMeta(null);
              }}
              className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#050c1d] hover:bg-red-50 dark:hover:bg-red-950/60 border border-red-300 dark:border-red-400/35 text-red-700 dark:text-red-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Restaurar Originais
            </button>
          </div>
        </div>
      )}

      {/* Server-side Configuration Guidance when Secrets are not yet set */}
      {!loadingStatus && !isConfigured && (
        <div
          data-testid="supabase-setup-guide"
          className="rounded-xl bg-amber-50/70 dark:bg-[#050c1d] border border-amber-300 dark:border-amber-400/35 p-4 space-y-3"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-[#fde047] shrink-0 mt-0.5" />
            <div className="space-y-1 text-xs">
              <p className="font-extrabold text-slate-900 dark:text-white">
                Conecte seu projeto Supabase com segurança via Settings &gt; Secrets
              </p>
              <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                Por segurança, as chaves do Supabase ficam apenas no servidor (nunca digitadas no navegador). Adicione estas variáveis em{' '}
                <strong className="text-slate-900 dark:text-white">Settings &gt; Secrets</strong> e clique em{' '}
                <strong className="text-blue-700 dark:text-[#38bdf8]">Testar Conexão</strong>:
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
            <div className="rounded-lg bg-white dark:bg-[#09132b] border border-slate-200 dark:border-blue-500/20 px-3 py-2">
              <code className="text-emerald-700 dark:text-[#4ade80] font-bold">SUPABASE_URL</code>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                URL HTTPS do projeto (ex.: https://seuprojeto.supabase.co)
              </p>
            </div>
            <div className="rounded-lg bg-white dark:bg-[#09132b] border border-slate-200 dark:border-blue-500/20 px-3 py-2">
              <code className="text-emerald-700 dark:text-[#4ade80] font-bold">SUPABASE_SERVICE_ROLE_KEY</code>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                Ou <code className="text-blue-700 dark:text-[#38bdf8]">SUPABASE_ANON_KEY</code> (leitura das tabelas de perfis e anúncios)
              </p>
            </div>
          </div>

          <p className="text-[11px] text-slate-600 dark:text-slate-400">
            Detecção automática de tabelas: <code className="text-slate-800 dark:text-slate-200 font-semibold">profiles / perfis / usuarios</code>,{' '}
            <code className="text-slate-800 dark:text-slate-200 font-semibold">anuncios / caminhoes / trucks / veiculos</code> e{' '}
            <code className="text-slate-800 dark:text-slate-200 font-semibold">anuncio_imagens / truck_images</code>. Opcionalmente, fixe os nomes via{' '}
            <code className="text-slate-800 dark:text-slate-200 font-semibold">SUPABASE_PROFILES_TABLE</code> e{' '}
            <code className="text-slate-800 dark:text-slate-200 font-semibold">SUPABASE_LISTINGS_TABLE</code>.
          </p>
        </div>
      )}

      {/* Detected Tables Summary (when connected) */}
      {isConfigured && status?.detectedTables && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
          <div className="rounded-lg bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/20 px-3 py-2">
            <span className="text-[10.5px] font-bold uppercase text-slate-500 dark:text-slate-400 block">Tabela de Perfis</span>
            <strong className="text-slate-900 dark:text-white">
              {status.detectedTables.profiles || 'Não detectada'}
              {typeof status.detectedTables.profilesCount === 'number'
                ? ` (${status.detectedTables.profilesCount})`
                : ''}
            </strong>
          </div>
          <div className="rounded-lg bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/20 px-3 py-2">
            <span className="text-[10.5px] font-bold uppercase text-slate-500 dark:text-slate-400 block">Tabela de Anúncios</span>
            <strong className="text-slate-900 dark:text-white">
              {status.detectedTables.listings || 'Não detectada'}
              {typeof status.detectedTables.listingsCount === 'number'
                ? ` (${status.detectedTables.listingsCount})`
                : ''}
            </strong>
          </div>
          <div className="rounded-lg bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/20 px-3 py-2">
            <span className="text-[10.5px] font-bold uppercase text-slate-500 dark:text-slate-400 block">Tabela de Imagens</span>
            <strong className="text-slate-900 dark:text-white">
              {status.detectedTables.images || 'Coluna inline / fallback'}
            </strong>
          </div>
        </div>
      )}

      {/* Search & Pull Controls */}
      <div className="space-y-3">
        <div className="flex flex-col md:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Digite e-mail ou ID do perfil (ou deixe vazio para puxar o 1º perfil)..."
              className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/30 rounded-lg pl-9 pr-3 py-2.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-blue-600 dark:focus:border-[#38bdf8]"
            />
          </div>

          <button
            type="button"
            disabled={!isConfigured || loadingProfiles}
            onClick={() => void handleListProfiles()}
            className="px-4 py-2.5 rounded-lg bg-blue-50 dark:bg-[#0b1836] hover:bg-blue-100 dark:hover:bg-[#10244d] disabled:opacity-50 disabled:cursor-not-allowed border border-blue-300 dark:border-blue-500/35 text-xs font-extrabold text-blue-700 dark:text-[#38bdf8] inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
          >
            <Search className="w-3.5 h-3.5" />
            {loadingProfiles ? 'Buscando...' : 'Listar Perfis'}
          </button>

          <button
            type="button"
            disabled={!isConfigured || pullingId !== null}
            onClick={() => void handlePullProfile()}
            className="px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shadow"
          >
            <DownloadCloud className="w-3.5 h-3.5" />
            {pullingId === 'manual' ? 'Puxando...' : 'Puxar Perfil + Anúncios'}
          </button>
        </div>

        {/* Mode & Advanced Table Names */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
          <label className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-200 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={replaceCatalog}
              onChange={(e) => setReplaceCatalog(e.target.checked)}
              className="rounded border-slate-300 dark:border-blue-500/40 bg-white dark:bg-[#050c1d] accent-emerald-600 dark:accent-emerald-500"
            />
            <span>Isolar catálogo temporariamente (mostrar somente os anúncios deste perfil)</span>
          </label>

          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            className="text-[11px] font-bold text-blue-700 dark:text-[#38bdf8] hover:text-blue-900 dark:hover:text-white inline-flex items-center gap-1 cursor-pointer"
          >
            <SlidersHorizontal className="w-3 h-3" />
            Nomes de tabelas personalizados
            {showAdvanced ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </button>
        </div>

        {showAdvanced && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 p-3 rounded-lg bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/20">
            <div>
              <label htmlFor="sb-profiles-table" className="text-[10.5px] font-bold text-slate-600 dark:text-slate-400 block mb-1">
                Tabela de Perfis
              </label>
              <input
                id="sb-profiles-table"
                type="text"
                value={customProfilesTable}
                onChange={(e) => setCustomProfilesTable(e.target.value)}
                placeholder="auto (profiles / perfis)"
                className="w-full bg-white dark:bg-[#09132b] border border-slate-300 dark:border-blue-500/25 rounded-md px-2.5 py-1.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500"
              />
            </div>
            <div>
              <label htmlFor="sb-listings-table" className="text-[10.5px] font-bold text-slate-600 dark:text-slate-400 block mb-1">
                Tabela de Anúncios
              </label>
              <input
                id="sb-listings-table"
                type="text"
                value={customListingsTable}
                onChange={(e) => setCustomListingsTable(e.target.value)}
                placeholder="auto (anuncios / caminhoes)"
                className="w-full bg-white dark:bg-[#09132b] border border-slate-300 dark:border-blue-500/25 rounded-md px-2.5 py-1.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500"
              />
            </div>
            <div>
              <label htmlFor="sb-images-table" className="text-[10.5px] font-bold text-slate-600 dark:text-slate-400 block mb-1">
                Tabela de Imagens (opcional)
              </label>
              <input
                id="sb-images-table"
                type="text"
                value={customImagesTable}
                onChange={(e) => setCustomImagesTable(e.target.value)}
                placeholder="auto (anuncio_imagens)"
                className="w-full bg-white dark:bg-[#09132b] border border-slate-300 dark:border-blue-500/25 rounded-md px-2.5 py-1.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500"
              />
            </div>
          </div>
        )}
      </div>

      {/* Error Message */}
      {errorMsg && (
        <div
          role="alert"
          className="rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-300 dark:border-red-500/45 px-3.5 py-2.5 text-xs text-red-800 dark:text-red-100 flex items-start gap-2"
        >
          <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Profile Picker List */}
      {profiles.length > 0 && (
        <div className="space-y-2">
          <div className="text-xs font-extrabold text-slate-800 dark:text-slate-200">
            Perfis encontrados em <code className="text-blue-700 dark:text-[#38bdf8]">{profilesTableUsed}</code> ({profiles.length}):
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-72 overflow-y-auto pr-1">
            {profiles.map((prof) => (
              <div
                key={prof.id}
                className="rounded-lg bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/25 p-3 flex items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">{prof.nome}</div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-300 truncate">{prof.email}</div>
                  <div className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">
                    {prof.role} · {prof.telefone}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={pullingId !== null}
                  onClick={() => void handlePullProfile({ profileId: prof.id })}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-[11px] font-extrabold shrink-0 cursor-pointer transition-colors"
                >
                  {pullingId === prof.id ? 'Puxando...' : 'Puxar'}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Imported Listings Quick Preview */}
      {lastPulledTrucks.length > 0 && (
        <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-blue-500/20">
          <div className="text-xs font-extrabold text-slate-800 dark:text-slate-200">
            Anúncios carregados para teste ({lastPulledTrucks.length}):
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {lastPulledTrucks.slice(0, 6).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(`/caminhoes/${item.id}`)}
                className="rounded-lg bg-slate-50 dark:bg-[#050c1d] hover:border-blue-500 dark:hover:border-[#38bdf8]/70 border border-slate-200 dark:border-blue-500/25 p-2.5 flex items-center gap-2.5 text-left transition-colors cursor-pointer group"
              >
                <img
                  src={item.imagens[0]?.image_url}
                  alt={item.titulo}
                  referrerPolicy="no-referrer"
                  className="w-14 h-11 rounded object-cover bg-slate-200 dark:bg-slate-900 shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate group-hover:text-blue-700 dark:group-hover:text-[#fde047]">
                    {item.titulo}
                  </div>
                  <div className="text-[11px] font-bold text-emerald-700 dark:text-[#4ade80] tabular-nums">
                    R$ {item.preco.toLocaleString('pt-BR')}
                  </div>
                  <div className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">
                    {item.ano_modelo} · {item.cidade}/{item.estado}
                  </div>
                </div>
                <ExternalLink className="w-3.5 h-3.5 text-slate-400 group-hover:text-slate-700 dark:group-hover:text-white shrink-0" />
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Supabase SQL Schema + RLS Security Setup (1-Click Copy/Download) */}
      <div className="pt-3 border-t border-slate-200 dark:border-blue-500/20 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs">
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-[#4ade80] shrink-0" />
            <span className="font-extrabold text-slate-900 dark:text-white">
              Configuração de Tabelas, Redes Sociais &amp; Segurança RLS no Supabase
            </span>
          </div>
          <button
            type="button"
            data-testid="toggle-supabase-sql-btn"
            onClick={() => void handleToggleSchemaSql()}
            className="px-3 py-1.5 rounded-lg bg-emerald-50 dark:bg-[#050c1d] hover:bg-emerald-100 dark:hover:bg-blue-950/60 border border-emerald-300 dark:border-emerald-500/35 text-xs font-bold text-emerald-800 dark:text-[#4ade80] inline-flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <Database className="w-3.5 h-3.5" />
            {showSchemaSql ? 'Ocultar Script SQL + RLS' : 'Ver Script SQL + Políticas RLS'}
          </button>
        </div>

        {showSchemaSql && (
          <div
            data-testid="supabase-sql-panel"
            className="rounded-xl bg-slate-50 dark:bg-[#050c1d] border border-emerald-300 dark:border-emerald-500/30 p-4 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] text-slate-600 dark:text-slate-300">
                Cole este script no <strong className="text-slate-900 dark:text-white">SQL Editor do Supabase</strong> para criar as colunas de WhatsApp, Facebook, Instagram e Página da Empresa com <strong className="text-emerald-700 dark:text-[#4ade80]">RLS ativo</strong>, proteção contra auto-promoção para Admin e visão pública segura.
              </p>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleCopySql()}
                  disabled={!schemaSql}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Copy className="w-3 h-3" /> Copiar SQL
                </button>
                <button
                  type="button"
                  onClick={handleDownloadSql}
                  disabled={!schemaSql}
                  className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#0b1836] hover:bg-blue-50 dark:hover:bg-blue-950 border border-blue-300 dark:border-blue-500/35 text-blue-700 dark:text-[#38bdf8] text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Download className="w-3 h-3" /> Baixar .sql
                </button>
              </div>
            </div>

            {loadingSql ? (
              <div className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">Carregando script SQL...</div>
            ) : (
              <pre className="max-h-64 overflow-auto rounded-lg bg-slate-900 dark:bg-[#020612] border border-slate-700 dark:border-blue-500/20 p-3 text-[11px] text-emerald-200 font-mono leading-relaxed whitespace-pre">
                {schemaSql}
              </pre>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
