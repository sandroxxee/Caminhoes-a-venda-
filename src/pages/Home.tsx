import React, { useState, useMemo, useEffect, memo } from 'react';
import { useApp } from '../context/AppContext';
import { TruckCard } from '../components/TruckCard';
import { CategoryRow } from '../components/CategoryRow';
import { HeroCoverComposition } from '../components/HeroCoverComposition';
import { Search, ArrowRight, ChevronsRight, MapPin, ShieldCheck, MessageSquare, Store } from 'lucide-react';
import { AdSenseBannerSlot } from '../components/AdSenseBannerSlot';
import { getActiveSlotsByPlacement } from '../utils/adSenseSlots';
import { scheduleCatalogImageWarmup } from '../utils/imageCacheWarmup';
import { resolveHomeAuthCopy } from '../utils/siteCopy';
import { ALL_BRAZIL_UFS } from '../utils/listingDescriptionParser';
import { rankCatalogWithSmartDistribution } from '../utils/intelligenceCenter';

const HOME_QUICK_BRANDS = ['Scania', 'Volvo', 'Mercedes-Benz', 'DAF', 'Iveco', 'Volkswagen'] as const;

export const Home: React.FC = memo(() => {
  const { trucks, navigate, prefetch, siteSettings, adSenseConfig, currentUser, permissions } = useApp();
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedUf, setSelectedUf] = useState('');

  const homeCopy = useMemo(
    () =>
      resolveHomeAuthCopy({
        isAuthenticated: permissions.isAuthenticated,
        mode: permissions.mode,
        userName: currentUser?.nome,
        defaultHeroSubtitle: siteSettings.heroSubtitle,
      }),
    [permissions.isAuthenticated, permissions.mode, currentUser?.nome, siteSettings.heroSubtitle]
  );

  const homeAdSlots = useMemo(
    () => getActiveSlotsByPlacement(adSenseConfig, 'home_between_sections'),
    [adSenseConfig]
  );

  const featuredTrucks = useMemo(
    () =>
      rankCatalogWithSmartDistribution(
        trucks.filter(
          (t) =>
            t.status_publicacao === 'aprovado' &&
            !t.vendido &&
            !t.suspenso &&
            !t.pausado_denuncias
        )
      ).slice(0, 8),
    [trucks]
  );

  useEffect(() => {
    const approved = trucks.filter(
      (t) =>
        t.status_publicacao === 'aprovado' &&
        !t.vendido &&
        !t.suspenso &&
        !t.pausado_denuncias
    );
    return scheduleCatalogImageWarmup(approved, {
      variant: 'card',
      maxListings: 16,
      photosPerTruck: 1,
    });
  }, [trucks]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (searchTerm.trim()) {
      params.set('q', searchTerm.trim());
    }
    if (selectedUf) {
      params.set('estado', selectedUf);
    }
    const qs = params.toString();
    navigate(qs ? `/caminhoes?${qs}` : '/caminhoes');
  };

  return (
    <div className="bg-white text-slate-900 dark:bg-[#040a18] dark:text-white pb-12 transition-colors duration-150">
      {/* Clean Hero Banner */}
      <HeroCoverComposition settings={siteSettings}>
        <div className="space-y-2.5 pb-3 sm:pb-5">
          <p className="text-[13.5px] sm:text-[17px] text-white/95 font-semibold max-w-xl leading-snug text-crisp-hero">
            {homeCopy.heroSubtitle}
          </p>
          <div className="hidden sm:flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[12px] font-semibold text-white/90 text-crisp-hero">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[#fde047] shrink-0" />
              Procedência verificada
            </span>
            <span className="inline-flex items-center gap-1.5">
              <MessageSquare className="w-4 h-4 text-[#38bdf8] shrink-0" />
              Negociação direta
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Store className="w-4 h-4 text-emerald-400 shrink-0" />
              Revendas parceiras
            </span>
          </div>
        </div>
      </HeroCoverComposition>

      {/* Elevated Overlapping Search Bar + UF Selector + Quick Brands */}
      <div className="site-container -mt-7 sm:-mt-8 relative z-20 hero-search-enter">
        <div className="max-w-4xl">
          <form
            onSubmit={handleSearchSubmit}
            className="bg-white dark:bg-[#091530] rounded-2xl p-1.5 pl-3 sm:pl-4 border border-slate-200/95 dark:border-blue-500/35 shadow-[0_14px_34px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_38px_rgba(0,0,0,0.55)] flex items-center gap-1.5 sm:gap-2"
          >
            <Search className="w-4 h-4 text-slate-500 dark:text-sky-300 shrink-0" />
            <input
              type="text"
              aria-label="Buscar caminhões por marca, modelo ou cidade"
              placeholder="Buscar marca, modelo ou cidade..."
              value={searchTerm}
              onFocus={() => prefetch('/caminhoes')}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full min-w-0 bg-transparent text-slate-800 dark:text-white placeholder-slate-500 dark:placeholder-slate-400 text-xs sm:text-sm font-medium focus:outline-none py-2.5"
            />
            <div className="hidden sm:flex items-center gap-1.5 pl-3 border-l border-slate-200 dark:border-blue-800/60 shrink-0">
              <MapPin className="w-4 h-4 text-[#1d4ed8] dark:text-[#38bdf8] shrink-0" />
              <select
                aria-label="Filtrar por estado"
                value={selectedUf}
                onChange={(e) => setSelectedUf(e.target.value)}
                onFocus={() => prefetch('/caminhoes')}
                className="bg-transparent text-xs font-bold text-slate-700 dark:text-slate-200 focus:outline-none cursor-pointer pr-1 py-2"
              >
                <option value="" className="bg-white text-slate-900 dark:bg-[#091530] dark:text-white">
                  Todos os estados
                </option>
                {ALL_BRAZIL_UFS.map((item) => (
                  <option
                    key={item.uf}
                    value={item.uf}
                    className="bg-white text-slate-900 dark:bg-[#091530] dark:text-white"
                  >
                    {item.uf} — {item.name}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="submit"
              onPointerEnter={() => prefetch('/caminhoes')}
              className="btn-ui btn-ui-primary shrink-0 px-4 sm:px-6 rounded-xl"
            >
              <Search className="w-4 h-4 shrink-0" />
              <span className="sm:hidden">Buscar</span>
              <span className="hidden sm:inline">Buscar caminhões</span>
            </button>
          </form>

          <div className="mt-2.5 flex items-center gap-3 overflow-x-auto no-scrollbar px-1 text-[11.5px]">
            <span className="text-slate-500 dark:text-slate-400 font-semibold shrink-0">
              Mais buscados:
            </span>
            <div className="flex items-center gap-3 shrink-0">
              {HOME_QUICK_BRANDS.map((brand) => (
                <button
                  key={brand}
                  type="button"
                  onClick={() => navigate(`/caminhoes?marca=${encodeURIComponent(brand)}`)}
                  onPointerEnter={() => prefetch('/caminhoes')}
                  className="btn-modern-link font-bold text-slate-700 hover:text-[#1d4ed8] dark:text-slate-300 dark:hover:text-[#38bdf8] cursor-pointer whitespace-nowrap"
                >
                  {brand}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* 8-Category Bar */}
      <section className="cv-auto-categories">
        <CategoryRow />
      </section>

      {/* Featured Listings */}
      <section className="site-container pt-7 space-y-5 cv-auto-featured">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ChevronsRight className="w-6 h-6 text-[#1d4ed8] dark:text-[#38bdf8] stroke-[2.8]" />
            <h2 className="font-display text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
              {homeCopy.featuredTitle}
            </h2>
          </div>

          <button
            type="button"
            onClick={() => navigate('/caminhoes')}
            onPointerEnter={() => prefetch('/caminhoes')}
            onFocus={() => prefetch('/caminhoes')}
            className="btn-ui btn-ui-secondary btn-ui-sm"
          >
            <span>{homeCopy.featuredActionLabel}</span>
            <ArrowRight className="w-4 h-4 text-[#1877f2] dark:text-[#38bdf8]" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 xl:gap-6">
          {featuredTrucks.map((truck, idx) => (
            <TruckCard key={truck.id} truck={truck} priority={idx < 2} staggerIndex={idx} />
          ))}
        </div>
      </section>

      {homeAdSlots.length > 0 && (
        <section className="site-container pt-7 space-y-4 cv-auto-ads">
          {homeAdSlots.slice(0, 2).map((slot) => (
            <AdSenseBannerSlot
              key={`home-${slot.id}`}
              slot={slot}
              settings={adSenseConfig}
              occurrenceIndex={1}
            />
          ))}
        </section>
      )}

      {/* Clean Auth-Aware Action Strip (replaces bloated trust strip & slanted promo banner) */}
      <section className="site-container pt-8 cv-auto" data-testid="home-auth-cta-strip">
        <div className="bg-slate-50 dark:bg-[#09132b] border border-slate-200 dark:border-blue-500/25 rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
              {homeCopy.ctaTitle}
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
              {homeCopy.ctaDescription}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              data-testid="home-cta-primary-btn"
              onClick={() => navigate(homeCopy.primaryButtonRoute)}
              onPointerEnter={() => prefetch(homeCopy.primaryButtonRoute)}
              className={`btn-ui ${
                homeCopy.primaryButtonVariant === 'success' ? 'btn-ui-success' : 'btn-ui-primary'
              }`}
            >
              <span>{homeCopy.primaryButtonLabel}</span>
            </button>
            <button
              type="button"
              data-testid="home-cta-secondary-btn"
              onClick={() => navigate(homeCopy.secondaryButtonRoute)}
              onPointerEnter={() => prefetch(homeCopy.secondaryButtonRoute)}
              className="btn-ui btn-ui-secondary"
            >
              <span>{homeCopy.secondaryButtonLabel}</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
});

Home.displayName = 'Home';
