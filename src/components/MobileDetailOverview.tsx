import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Eye,
  Facebook,
  Globe,
  Instagram,
  MapPin,
  Share2,
  ShieldCheck,
  TrendingDown,
  BellRing,
} from 'lucide-react';
import type { TruckItem, UserProfile } from '../types';
import type { TruckPriceMonitorSummary } from '../utils/priceAlerts';
import {
  buildMobileQuickHighlights,
  buildMobileStatusMeta,
  buildTruckSpecCells,
  getMobileDescriptionPreview,
  type MobileStatusItem,
} from '../utils/mobileDetailSummary';
import { sanitizeSafeMediaUrl } from '../utils/supabaseProfileMapper';
import { formatDetailPriceBrl } from './DetailCriticalSections';

export type MobileDetailTab = 'resumo' | 'ficha' | 'anunciante';

export interface MobileDetailOverviewProps {
  truck: TruckItem;
  sellerProfile: UserProfile | null;
  priceMonitor?: TruckPriceMonitorSummary;
  canUseMarketingTools: boolean;
  onOpenShare?: () => void;
}

const STATUS_TONE_CLASSES: Record<MobileStatusItem['tone'], string> = {
  amber: 'text-amber-700 dark:text-amber-300',
  blue: 'text-[#1877f2] dark:text-[#38bdf8]',
  emerald: 'text-emerald-700 dark:text-emerald-300',
  sky: 'text-sky-700 dark:text-sky-300',
  red: 'text-red-600 dark:text-red-400',
};

/**
 * Mobile-only compact listing overview (<768px / `md:hidden`).
 * Brings title, price, FIPE, 4 priority specs, description, technical sheet, and seller info
 * into one cohesive, low-scroll foreground sheet while leaving desktop completely untouched.
 */
export const MobileDetailOverview: React.FC<MobileDetailOverviewProps> = memo(
  ({ truck, sellerProfile, priceMonitor, canUseMarketingTools, onOpenShare }) => {
    const [activeTab, setActiveTab] = useState<MobileDetailTab>('resumo');
    const [expandDescription, setExpandDescription] = useState(false);
    const tabSectionRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
      setActiveTab('resumo');
      setExpandDescription(false);
    }, [truck.id]);

    const handleSelectTab = useCallback((nextTab: MobileDetailTab) => {
      setActiveTab(nextTab);
      if (typeof window === 'undefined') return;
      window.requestAnimationFrame(() => {
        const el = tabSectionRef.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        const visibleBottom = window.innerHeight - 76;
        if (rect.top > visibleBottom - 120) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      });
    }, []);

    const { specCells, hasUsageMetric, isHourMeterCategory, isPartsCategory } = useMemo(
      () => buildTruckSpecCells(truck),
      [truck]
    );
    const quickHighlights = useMemo(() => buildMobileQuickHighlights(truck), [truck]);
    const statusItems = useMemo(() => buildMobileStatusMeta(truck), [truck]);
    const descriptionPreview = useMemo(
      () => getMobileDescriptionPreview(truck.descricao),
      [truck.descricao]
    );

    const sellerName =
      sellerProfile?.empresa_nome || sellerProfile?.nome || 'Anunciante Independente';
    const sellerFacebook = sanitizeSafeMediaUrl(sellerProfile?.facebook_url);
    const sellerInstagram = sanitizeSafeMediaUrl(sellerProfile?.instagram_url);
    const sellerSite = sanitizeSafeMediaUrl(sellerProfile?.empresa_url);

    return (
      <section
        data-testid="mobile-detail-overview"
        aria-label="Resumo do anúncio"
        className="md:hidden bg-white dark:bg-[#0b162f] rounded-2xl border border-slate-200 dark:border-blue-500/25 shadow-sm overflow-hidden"
      >
        {/* Foreground Header: Status metadata + Title + Price & FIPE */}
        <div className="px-4 pt-3 pb-2.5 space-y-1.5">
          {statusItems.length > 0 && (
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] font-extrabold tracking-tight">
              {statusItems.map((item, idx) => (
                <React.Fragment key={item.key}>
                  {idx > 0 && (
                    <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                      ·
                    </span>
                  )}
                  <span
                    data-testid={item.key === 'reservado' ? 'mobile-detail-status-reservado' : undefined}
                    className={STATUS_TONE_CLASSES[item.tone]}
                  >
                    {item.label}
                  </span>
                </React.Fragment>
              ))}
            </div>
          )}

          <h1 className="text-[18px] font-black leading-snug tracking-tight text-slate-900 dark:text-white text-balance">
            {truck.titulo}
          </h1>

          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 pt-0.5">
            <div className="text-[26px] leading-none font-black text-[#1877f2] dark:text-[#38bdf8] tabular-nums">
              {formatDetailPriceBrl(truck.preco)}
            </div>
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
              FIPE:{' '}
              <span className={truck.preco_fipe ? 'line-through text-slate-500 dark:text-slate-400' : ''}>
                {truck.preco_fipe ? formatDetailPriceBrl(truck.preco_fipe) : 'Sob consulta'}
              </span>
            </div>
          </div>

          {priceMonitor?.isWatched && priceMonitor.totalSavingsFromBaseline > 0 && (
            <div className="inline-flex items-center gap-1 text-[11px] font-extrabold text-emerald-700 dark:text-emerald-300">
              <TrendingDown className="w-3.5 h-3.5 shrink-0" />
              <span>
                Baixou {formatDetailPriceBrl(priceMonitor.totalSavingsFromBaseline)} (-
                {priceMonitor.totalSavingsPercentFromBaseline}%)
              </span>
            </div>
          )}
          {priceMonitor?.isWatched &&
            priceMonitor.totalSavingsFromBaseline === 0 &&
            priceMonitor.watch && (
              <div className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-800 dark:text-amber-300">
                <BellRing className="w-3 h-3 shrink-0" />
                <span>Monitorado em {formatDetailPriceBrl(priceMonitor.watch.baseline_preco)}</span>
              </div>
            )}
        </div>

        {/* 4 Essential Buyer Highlights — directly in foreground, hairline separated */}
        {quickHighlights.length > 0 && (
          <dl
            data-testid="mobile-detail-highlights"
            className="grid grid-cols-2 gap-px bg-slate-100 dark:bg-blue-950/70 border-y border-slate-100 dark:border-blue-500/20"
          >
            {quickHighlights.map((item) => (
              <div
                key={item.key}
                className="bg-slate-50/85 dark:bg-[#081226] px-3.5 py-2 flex items-baseline justify-between gap-2 min-w-0"
              >
                <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400 shrink-0">
                  {item.label}
                </dt>
                <dd className="text-xs font-extrabold text-slate-900 dark:text-white tabular-nums truncate text-right">
                  {item.value}
                </dd>
              </div>
            ))}
          </dl>
        )}

        {/* Segmented Tab Bar: Resumo | Ficha | Anunciante */}
        <div
          ref={tabSectionRef}
          role="tablist"
          aria-label="Seções de detalhes do veículo"
          className="grid grid-cols-3 border-b border-slate-200 dark:border-blue-500/20 bg-slate-50/60 dark:bg-[#071022]"
        >
          <button
            type="button"
            role="tab"
            id="mobile-tab-resumo"
            aria-selected={activeTab === 'resumo'}
            aria-controls="mobile-panel-resumo"
            data-testid="mobile-tab-resumo"
            onClick={() => handleSelectTab('resumo')}
            className={`min-h-[44px] px-2 text-xs font-extrabold whitespace-nowrap transition-colors border-b-2 cursor-pointer ${
              activeTab === 'resumo'
                ? 'border-[#1877f2] dark:border-[#38bdf8] text-[#1877f2] dark:text-[#38bdf8] bg-white dark:bg-[#0b162f]'
                : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            Resumo
          </button>
          <button
            type="button"
            role="tab"
            id="mobile-tab-ficha"
            aria-selected={activeTab === 'ficha'}
            aria-controls="mobile-panel-ficha"
            data-testid="mobile-tab-ficha"
            onClick={() => handleSelectTab('ficha')}
            className={`min-h-[44px] px-2 text-xs font-extrabold whitespace-nowrap transition-colors border-b-2 cursor-pointer ${
              activeTab === 'ficha'
                ? 'border-[#1877f2] dark:border-[#38bdf8] text-[#1877f2] dark:text-[#38bdf8] bg-white dark:bg-[#0b162f]'
                : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            Ficha ({specCells.length})
          </button>
          <button
            type="button"
            role="tab"
            id="mobile-tab-anunciante"
            aria-selected={activeTab === 'anunciante'}
            aria-controls="mobile-panel-anunciante"
            data-testid="mobile-tab-anunciante"
            onClick={() => handleSelectTab('anunciante')}
            className={`min-h-[44px] px-2 text-xs font-extrabold whitespace-nowrap transition-colors border-b-2 cursor-pointer ${
              activeTab === 'anunciante'
                ? 'border-[#1877f2] dark:border-[#38bdf8] text-[#1877f2] dark:text-[#38bdf8] bg-white dark:bg-[#0b162f]'
                : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            Anunciante
          </button>
        </div>

        {/* Tab 1: Resumo (Description + Quick Seller Bar) */}
        {activeTab === 'resumo' && (
          <div
            role="tabpanel"
            id="mobile-panel-resumo"
            aria-labelledby="mobile-tab-resumo"
            className="px-4 py-3.5 space-y-3"
          >
            {descriptionPreview.text ? (
              <div className="space-y-1.5">
                <p className="text-[13px] text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-line">
                  {expandDescription ? truck.descricao.trim() : descriptionPreview.text}
                </p>
                {descriptionPreview.isTruncated && (
                  <button
                    type="button"
                    onClick={() => setExpandDescription((prev) => !prev)}
                    className="min-h-[36px] text-xs font-extrabold text-[#1877f2] dark:text-[#38bdf8] cursor-pointer"
                  >
                    {expandDescription ? 'Mostrar menos' : 'Ler descrição completa'}
                  </button>
                )}
              </div>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Descrição detalhada sob consulta diretamente com o anunciante.
              </p>
            )}

            {/* Quick Seller Strip (1 tap to Anunciante tab) */}
            <button
              type="button"
              onClick={() => handleSelectTab('anunciante')}
              className="w-full min-h-[44px] pt-2.5 border-t border-slate-100 dark:border-blue-500/15 flex items-center justify-between gap-2.5 text-left cursor-pointer"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-950 text-[#1877f2] dark:text-[#38bdf8] flex items-center justify-center font-black text-xs shrink-0">
                  {truck.marca.substring(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                    {sellerName}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {truck.cidade}/{truck.estado} · {truck.views} visualizações
                  </div>
                </div>
              </div>
              <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-[#1877f2] dark:text-[#38bdf8] shrink-0 whitespace-nowrap">
                Ver dados
                <ChevronRight className="w-3.5 h-3.5" />
              </span>
            </button>
          </div>
        )}

        {/* Tab 2: Ficha Técnica Completa */}
        {activeTab === 'ficha' && (
          <div
            role="tabpanel"
            id="mobile-panel-ficha"
            aria-labelledby="mobile-tab-ficha"
            className="px-4 py-3.5 space-y-2.5"
          >
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5">
              {specCells.map((cell) => (
                <div
                  key={cell.key}
                  className="pb-2 border-b border-slate-100 dark:border-blue-500/15 min-w-0"
                >
                  <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                    {cell.label}
                  </dt>
                  <dd className="text-xs font-bold text-slate-900 dark:text-white tabular-nums mt-0.5 break-words">
                    {cell.value}
                  </dd>
                </div>
              ))}
            </dl>
            {!hasUsageMetric && !isPartsCategory && (
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {isHourMeterCategory
                  ? 'Horímetro sob consulta com o anunciante.'
                  : 'Quilometragem sob consulta com o anunciante.'}
              </p>
            )}
          </div>
        )}

        {/* Tab 3: Anunciante & Aviso Legal */}
        {activeTab === 'anunciante' && (
          <div
            role="tabpanel"
            id="mobile-panel-anunciante"
            aria-labelledby="mobile-tab-anunciante"
            className="px-4 py-3.5 space-y-3"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-blue-100 dark:bg-blue-950 text-[#1877f2] dark:text-[#38bdf8] rounded-xl flex items-center justify-center font-black text-sm shrink-0">
                {truck.marca.substring(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                  {sellerName}
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Anúncio publicado por terceiro{truck.verificado ? ' · Cadastro conferido' : ''}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300 flex items-center gap-1 mt-0.5">
                  <MapPin className="w-3 h-3 text-red-500 shrink-0" />
                  <span>
                    {truck.cidade}/{truck.estado}
                  </span>
                </p>
              </div>
            </div>

            {(sellerSite || sellerFacebook || sellerInstagram) && (
              <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100 dark:border-blue-500/15">
                {sellerSite && (
                  <a
                    href={sellerSite}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-ui btn-ui-secondary btn-ui-sm"
                  >
                    <Globe className="w-3.5 h-3.5 text-[#1877f2] dark:text-[#38bdf8]" /> Site
                  </a>
                )}
                {sellerFacebook && (
                  <a
                    href={sellerFacebook}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-ui btn-ui-secondary btn-ui-sm"
                  >
                    <Facebook className="w-3.5 h-3.5 text-[#1877f2]" /> Facebook
                  </a>
                )}
                {sellerInstagram && (
                  <a
                    href={sellerInstagram}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-ui btn-ui-secondary btn-ui-sm"
                  >
                    <Instagram className="w-3.5 h-3.5 text-pink-500" /> Instagram
                  </a>
                )}
              </div>
            )}

            <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400 pt-2 border-t border-slate-100 dark:border-blue-500/15 tabular-nums">
              <span className="inline-flex items-center gap-1">
                <Eye className="w-3.5 h-3.5" /> {truck.views} visualizações
              </span>
              <span className="truncate max-w-[55%]" title={truck.id}>
                ID: {truck.id}
              </span>
            </div>
          </div>
        )}
      </section>
    );
  }
);

MobileDetailOverview.displayName = 'MobileDetailOverview';
