import React, { useState, useMemo, memo } from 'react';
import { useApp } from '../context/AppContext';
import { TruckCard } from '../components/TruckCard';
import { CategoryRow } from '../components/CategoryRow';
import { OptimizedImage } from '../components/OptimizedImage';
import {
  Icon3DTrustShield,
  Icon3DTrustHandshake,
  Icon3DTrustSupport,
  Icon3DTrustBrazil,
} from '../components/Icons3D';
import { Search, Check, ArrowRight, ChevronsRight } from 'lucide-react';
import { AdSenseBannerSlot } from '../components/AdSenseBannerSlot';
import { getActiveSlotsByPlacement } from '../utils/adSenseSlots';

export const Home: React.FC = memo(() => {
  const { trucks, navigate, prefetch, siteSettings, adSenseConfig } = useApp();
  const [searchTerm, setSearchTerm] = useState('');

  const homeAdSlots = useMemo(
    () => getActiveSlotsByPlacement(adSenseConfig, 'home_between_sections'),
    [adSenseConfig]
  );

  const featuredTrucks = useMemo(
    () => trucks.filter(t => t.status_publicacao === 'aprovado' && !t.vendido).slice(0, 4),
    [trucks]
  );

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchTerm.trim()) {
      navigate(`/caminhoes?q=${encodeURIComponent(searchTerm)}`);
    } else {
      navigate('/caminhoes');
    }
  };

  return (
    <div className="bg-white text-slate-900 dark:bg-[#040a18] dark:text-white pb-12 transition-colors duration-150">
      {/* HERO SECTION - Frameless Full-Bleed Edge-to-Edge */}
      <section className="relative min-h-[420px] sm:min-h-[470px] flex flex-col justify-between overflow-hidden">
        {/* Full-bleed Hero Background Image */}
        <div className="absolute inset-0 z-0">
          <OptimizedImage
            src="/src/assets/images/hero_actros_highway_1794670548233.jpg"
            alt="Mercedes-Benz Actros na Rodovia"
            variant="hero"
            priority
            wrapperClassName="w-full h-full"
            className="w-full h-full object-cover object-right sm:object-center"
          />
          {/* Left-to-right gradient scrim so typography pops while truck on the right stays bright */}
          <div className="absolute inset-0 bg-gradient-to-r from-[#03091a]/92 via-[#040d24]/70 to-transparent" />
          <div className="hidden dark:block absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#040a18] via-[#040a18]/80 to-transparent" />
          <div className="dark:hidden absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/45 to-transparent" />
        </div>

        {/* Main Hero Content */}
        <div className="site-container pt-8 sm:pt-12 pb-10 relative z-10">
          <div className="max-w-2xl space-y-4">
            <h1 className="font-display italic font-black tracking-tight leading-[0.95] text-4xl sm:text-6xl text-white drop-shadow-[0_4px_18px_rgba(0,0,0,0.85)]">
              Seu próximo <br />
              <span className="text-[#facc15] text-5xl sm:text-7xl block my-0.5 drop-shadow-[0_4px_20px_rgba(250,204,21,0.35)]">
                caminhão
              </span>
              está aqui!
            </h1>

            <p className="text-[15px] sm:text-[18px] text-white font-bold max-w-lg leading-snug text-crisp-hero">
              {siteSettings.heroSubtitle}
            </p>

            {/* 3 Gold Checkmarks */}
            <div className="space-y-2 pt-1">
              <div className="flex items-center gap-2.5 text-[13px] sm:text-[15px] font-bold text-white text-crisp-hero">
                <Check className="w-4.5 h-4.5 text-[#facc15] stroke-[3.5]" />
                <span>Anúncios verificados</span>
              </div>
              <div className="flex items-center gap-2.5 text-[13px] sm:text-[15px] font-bold text-white text-crisp-hero">
                <Check className="w-4.5 h-4.5 text-[#facc15] stroke-[3.5]" />
                <span>Negociação direta</span>
              </div>
              <div className="flex items-center gap-2.5 text-[13px] sm:text-[15px] font-bold text-white text-crisp-hero">
                <Check className="w-4.5 h-4.5 text-[#facc15] stroke-[3.5]" />
                <span>Suporte especializado</span>
              </div>
            </div>
          </div>

          {/* Wide Floating Search Bar */}
          <div className="mt-8 sm:mt-10 max-w-4xl mx-auto">
            <form
              onSubmit={handleSearchSubmit}
              className="bg-white rounded-full p-1.5 pl-5 border border-slate-200/90 shadow-[0_14px_34px_rgba(0,0,0,0.35)] flex items-center gap-2"
            >
              <Search className="w-5 h-5 text-slate-500 shrink-0" />
              <input
                type="text"
                placeholder="Pesquise por marca, modelo, cidade ou palavra-chave..."
                value={searchTerm}
                onFocus={() => prefetch('/caminhoes')}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full bg-transparent text-slate-800 placeholder-slate-500 text-xs sm:text-sm font-medium focus:outline-none py-2"
              />
              <button
                type="submit"
                onPointerEnter={() => prefetch('/caminhoes')}
                className="btn-modern-cta btn-modern-cta-blue bg-gradient-to-b from-[#2563eb] to-[#1d4ed8] hover:from-[#3b82f6] hover:to-[#2563eb] text-white px-7 sm:px-9 py-2.5 sm:py-3 rounded-full text-xs sm:text-sm font-extrabold shadow-[0_4px_15px_rgba(37,99,235,0.45)] flex items-center gap-2 shrink-0 cursor-pointer group"
              >
                <Search className="w-4 h-4 group-hover:scale-110 transition-transform duration-200" />
                <span>Buscar</span>
              </button>
            </form>
          </div>
        </div>
      </section>

      {/* 8-CATEGORY BAR WITH METALLIC SVG ICONS */}
      <section className="cv-auto-categories">
        <CategoryRow />
      </section>

      {/* ANÚNCIOS EM DESTAQUE SECTION */}
      <section className="site-container pt-7 space-y-5 cv-auto-featured">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ChevronsRight className="w-7 h-7 text-[#1d4ed8] dark:text-[#38bdf8] stroke-[3]" />
            <h2 className="font-display italic text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight text-crisp">
              Anúncios em Destaque
            </h2>
          </div>

          <button
            type="button"
            onClick={() => navigate('/caminhoes')}
            onPointerEnter={() => prefetch('/caminhoes')}
            onFocus={() => prefetch('/caminhoes')}
            className="btn-modern-pill text-[13px] font-bold text-slate-800 hover:text-[#1d4ed8] bg-slate-100 hover:bg-blue-50 border border-slate-200 dark:border-transparent dark:text-white dark:hover:text-[#fde047] dark:bg-[#0a1836] dark:hover:bg-[#132a5c] px-4 py-1.5 rounded-full flex items-center gap-1.5 cursor-pointer group"
          >
            <span>Ver Todos os Anúncios</span>
            <ArrowRight className="w-4 h-4 text-[#1d4ed8] dark:text-[#38bdf8] group-hover:translate-x-1 transition-transform duration-200" />
          </button>
        </div>

        {/* Featured Cards Grid spanning edge-to-edge */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 xl:gap-6">
          {featuredTrucks.map(truck => (
            <TruckCard key={truck.id} truck={truck} />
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

      {/* TRUST STRIP + SLANTED YELLOW "ANUNCIE GRÁTIS" BANNER IN A SINGLE UNIFIED BAR */}
      <section className="site-container pt-9 cv-auto">
        <div className="bg-slate-50 border border-slate-200/90 shadow-sm dark:border-transparent dark:bg-gradient-to-r dark:from-[#071128] dark:via-[#0a1836] dark:to-[#08132c] rounded-2xl dark:shadow-[0_10px_35px_rgba(0,0,0,0.55)] overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
          {/* Left 4 Trust Columns (7 cols on desktop) */}
          <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-4 py-4 px-2">
            {/* 1. Compra Segura e Transparente */}
            <div className="flex flex-col items-center justify-center text-center px-3 py-2 group">
              <div className="icon-3d-stage w-13 h-13 mb-2.5">
                <Icon3DTrustShield className="w-9 h-9" />
              </div>
              <span className="text-[13px] font-bold text-slate-800 dark:text-white leading-tight text-crisp">
                Compra Segura <br /> e Transparente
              </span>
            </div>

            {/* 2. Negociação Direta */}
            <div className="flex flex-col items-center justify-center text-center px-3 py-2 group">
              <div className="icon-3d-stage w-13 h-13 mb-2.5">
                <Icon3DTrustHandshake className="w-10 h-9" />
              </div>
              <span className="text-[13px] font-bold text-slate-800 dark:text-white leading-tight text-crisp">
                Negociação <br /> Direta
              </span>
            </div>

            {/* 3. Suporte Especializado em Todo o Brasil */}
            <div className="flex flex-col items-center justify-center text-center px-3 py-2 group">
              <div className="icon-3d-stage w-13 h-13 mb-2.5">
                <Icon3DTrustSupport className="w-9 h-9" />
              </div>
              <span className="text-[13px] font-bold text-slate-800 dark:text-white leading-tight text-crisp">
                Suporte Especializado <br /> em Todo o Brasil
              </span>
            </div>

            {/* 4. Anuncie Grátis em Minutos */}
            <div className="flex flex-col items-center justify-center text-center px-3 py-2 group">
              <div className="icon-3d-stage w-13 h-13 mb-2.5">
                <Icon3DTrustBrazil className="w-9 h-9" />
              </div>
              <span className="text-[13px] font-bold text-slate-800 dark:text-white leading-tight text-crisp">
                Anuncie Grátis <br /> em Minutos
              </span>
            </div>
          </div>

          {/* Right Slanted Yellow/Gold CTA Banner (5 cols on desktop) */}
          <div
            onClick={() => navigate('/anunciar')}
            onPointerEnter={() => prefetch('/anunciar')}
            className="btn-modern-cta lg:col-span-5 bg-gradient-to-r from-[#facc15] via-[#eab308] to-[#f59e0b] text-slate-950 px-6 sm:px-8 py-3 flex items-center justify-between gap-3 relative overflow-hidden cursor-pointer group banner-slant"
          >
            <div className="space-y-0 relative z-10 pl-2 lg:pl-6">
              <div className="font-display italic font-black text-2xl sm:text-[28px] leading-[0.95] tracking-tight text-slate-950">
                ANUNCIE
              </div>
              <div className="font-display italic font-black text-3xl sm:text-[34px] leading-[0.95] tracking-tight text-[#14532d]">
                GRÁTIS
              </div>
              <div className="text-[11px] sm:text-xs font-extrabold italic text-slate-950 flex items-center gap-1 pt-1 whitespace-nowrap">
                <span>Seu caminhão para todo o Brasil!</span>
                <ChevronsRight className="w-3.5 h-3.5 text-slate-950 group-hover:translate-x-1 transition-transform" />
              </div>
            </div>

            <div className="w-40 sm:w-48 h-24 sm:h-28 shrink-0 relative z-10 flex items-center justify-end">
              <OptimizedImage
                src="/src/assets/images/truck_banner_side_1794670549725.jpg"
                alt="Anuncie Grátis seu Caminhão"
                variant="card"
                fit="cover"
                wrapperClassName="w-full h-full rounded-lg shadow-md"
                className="w-full h-full object-cover transform-gpu group-hover:scale-105 transition-transform duration-200"
              />
            </div>
          </div>
        </div>
      </section>
    </div>
  );
});

Home.displayName = 'Home';
