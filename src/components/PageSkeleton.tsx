import React, { memo } from 'react';
import { getSkeletonCardCount, resolveRouteSkeletonVariant } from '../utils/skeletonState';

const SkeletonBlock: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div
    aria-hidden="true"
    className={`skeleton-shimmer rounded-lg bg-slate-200 dark:bg-[#0d1d42] ${className}`}
  />
);

export const TruckCardSkeleton: React.FC = memo(() => (
  <div
    aria-hidden="true"
    data-testid="truck-card-skeleton"
    className="truck-card-perf bg-white dark:bg-gradient-to-b dark:from-[#0a1633] dark:via-[#071126] dark:to-[#050c1d] rounded-2xl border border-slate-200 dark:border-blue-500/25 shadow-xs dark:shadow-[0_6px_20px_rgba(0,0,0,0.45)] overflow-hidden flex flex-col"
  >
    {/* Media slot matching TruckCard aspect-[16/11] */}
    <div className="relative aspect-[16/11] bg-slate-100 dark:bg-[#060f24] overflow-hidden">
      <SkeletonBlock className="w-full h-full rounded-none" />
      <div className="absolute top-2.5 left-2.5 w-20 h-5 rounded-md bg-slate-300/80 dark:bg-[#122654]/90" />
      <div className="absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-slate-300/80 dark:bg-[#122654]/90" />
    </div>

    {/* Body slot matching TruckCard title, year/axle, and price/compare row */}
    <div className="px-4 pt-3 pb-4 flex-1 flex flex-col justify-between space-y-3">
      <div className="space-y-2">
        <SkeletonBlock className="h-4 w-4/5" />
        <div className="flex items-center gap-3">
          <SkeletonBlock className="h-3.5 w-14" />
          <SkeletonBlock className="h-3.5 w-12" />
        </div>
      </div>

      <div className="pt-1 flex items-center justify-between gap-2">
        <SkeletonBlock className="h-6 w-32" />
        <SkeletonBlock className="h-7 w-22 rounded-lg" />
      </div>
    </div>
  </div>
));

TruckCardSkeleton.displayName = 'TruckCardSkeleton';

export const ListingsGridSkeleton: React.FC<{ count?: number; label?: string }> = memo(
  ({ count = 6, label = 'Carregando veículos...' }) => {
    const safeCount = getSkeletonCardCount(count);
    return (
      <div
        role="status"
        aria-live="polite"
        aria-label={label}
        data-testid="listings-grid-skeleton"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-5 xl:gap-6"
      >
        <span className="sr-only">{label}</span>
        {Array.from({ length: safeCount }).map((_, idx) => (
          <TruckCardSkeleton key={idx} />
        ))}
      </div>
    );
  }
);

ListingsGridSkeleton.displayName = 'ListingsGridSkeleton';

export const ListingsPageSkeleton: React.FC<{ cardCount?: number }> = memo(({ cardCount = 6 }) => (
  <div
    role="status"
    aria-live="polite"
    aria-label="Carregando listagem de veículos"
    data-testid="listings-page-skeleton"
    className="site-container py-8 pb-24 space-y-6"
  >
    <span className="sr-only">Carregando listagem de veículos...</span>

    {/* Header bar skeleton */}
    <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-white dark:bg-[#09132b] p-6 rounded-3xl border border-slate-200 dark:border-blue-500/25 shadow-sm dark:shadow-lg">
      <div className="space-y-2 w-full md:w-1/2">
        <SkeletonBlock className="h-6 w-64 max-w-full" />
        <SkeletonBlock className="h-3.5 w-80 max-w-full" />
      </div>
      <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto">
        <SkeletonBlock className="h-10 w-32 rounded-xl" />
        <SkeletonBlock className="h-10 w-32 rounded-xl" />
        <SkeletonBlock className="h-10 w-36 rounded-xl" />
      </div>
    </div>

    {/* Sidebar + Grid */}
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 xl:gap-8">
      <aside className="lg:col-span-3">
        <div className="bg-white dark:bg-[#09132b] p-6 rounded-3xl border border-slate-200 dark:border-blue-500/25 space-y-5 shadow-sm dark:shadow-lg">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-blue-500/20">
            <SkeletonBlock className="h-4 w-32" />
            <SkeletonBlock className="h-4 w-14" />
          </div>
          {Array.from({ length: 5 }).map((_, idx) => (
            <div key={idx} className="space-y-1.5">
              <SkeletonBlock className="h-3 w-24" />
              <SkeletonBlock className="h-9 w-full rounded-xl" />
            </div>
          ))}
          <div className="grid grid-cols-2 gap-2">
            <SkeletonBlock className="h-9 w-full rounded-xl" />
            <SkeletonBlock className="h-9 w-full rounded-xl" />
          </div>
        </div>
      </aside>

      <div className="lg:col-span-9">
        <ListingsGridSkeleton count={cardCount} />
      </div>
    </div>
  </div>
));

ListingsPageSkeleton.displayName = 'ListingsPageSkeleton';

export const DetailPageSkeleton: React.FC = memo(() => (
  <div
    role="status"
    aria-live="polite"
    aria-label="Carregando detalhes do veículo"
    data-testid="detail-page-skeleton"
    className="site-container py-8 space-y-8"
  >
    <span className="sr-only">Carregando detalhes do veículo...</span>

    {/* Top action row */}
    <div className="flex flex-wrap items-center justify-between gap-3">
      <SkeletonBlock className="h-5 w-40" />
      <div className="flex flex-wrap items-center gap-2">
        <SkeletonBlock className="h-9 w-28 rounded-xl" />
        <SkeletonBlock className="h-9 w-40 rounded-xl" />
        <SkeletonBlock className="h-9 w-24 rounded-xl" />
        <SkeletonBlock className="h-9 w-28 rounded-xl" />
      </div>
    </div>

    {/* Main 2/3 + 1/3 layout */}
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
      {/* Left Gallery & Details */}
      <div className="lg:col-span-2 space-y-6">
        <div className="bg-white dark:bg-[#09132b] rounded-3xl p-4 border border-slate-200 dark:border-blue-500/25 shadow-sm space-y-4">
          <SkeletonBlock className="aspect-[16/10] w-full rounded-2xl" />
          <div className="flex items-center gap-3 overflow-hidden">
            {Array.from({ length: 4 }).map((_, idx) => (
              <SkeletonBlock key={idx} className="w-20 h-14 rounded-xl shrink-0" />
            ))}
          </div>
        </div>

        {/* Title & Price */}
        <div className="bg-white dark:bg-[#09132b] rounded-3xl p-6 border border-slate-200 dark:border-blue-500/25 shadow-sm space-y-4">
          <div className="flex gap-2">
            <SkeletonBlock className="h-5 w-20 rounded-full" />
            <SkeletonBlock className="h-5 w-24 rounded-full" />
          </div>
          <SkeletonBlock className="h-7 w-3/4" />
          <div className="flex items-center justify-between gap-4 pt-3 border-t border-slate-200 dark:border-blue-500/15">
            <div className="space-y-1.5">
              <SkeletonBlock className="h-3 w-32" />
              <SkeletonBlock className="h-4 w-28" />
            </div>
            <div className="space-y-1.5">
              <SkeletonBlock className="h-3 w-28" />
              <SkeletonBlock className="h-8 w-40" />
            </div>
          </div>
        </div>

        {/* Specs Grid */}
        <div className="bg-white dark:bg-[#09132b] rounded-3xl p-6 border border-slate-200 dark:border-blue-500/25 shadow-sm space-y-4">
          <SkeletonBlock className="h-5 w-44" />
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            {Array.from({ length: 9 }).map((_, idx) => (
              <div key={idx} className="bg-slate-50 dark:bg-[#050c1d] p-3.5 rounded-2xl space-y-2">
                <SkeletonBlock className="h-3 w-20" />
                <SkeletonBlock className="h-4 w-28" />
              </div>
            ))}
          </div>
        </div>

        {/* Description */}
        <div className="bg-white dark:bg-[#09132b] rounded-3xl p-6 border border-slate-200 dark:border-blue-500/25 shadow-sm space-y-3">
          <SkeletonBlock className="h-5 w-40" />
          <SkeletonBlock className="h-3.5 w-full" />
          <SkeletonBlock className="h-3.5 w-11/12" />
          <SkeletonBlock className="h-3.5 w-3/4" />
        </div>
      </div>

      {/* Right Contact Box */}
      <div className="lg:col-span-1 space-y-6">
        <div className="bg-white dark:bg-[#09132b] rounded-3xl p-6 border border-slate-200 dark:border-blue-500/25 shadow-sm space-y-5">
          <div className="flex items-center gap-3">
            <SkeletonBlock className="w-12 h-12 rounded-2xl shrink-0" />
            <div className="space-y-2 flex-1">
              <SkeletonBlock className="h-4 w-36" />
              <SkeletonBlock className="h-3 w-24" />
            </div>
          </div>
          <div className="space-y-3">
            <SkeletonBlock className="h-11 w-full rounded-2xl" />
            <SkeletonBlock className="h-11 w-full rounded-2xl" />
            <SkeletonBlock className="h-10 w-full rounded-2xl" />
          </div>
          <SkeletonBlock className="h-24 w-full rounded-2xl" />
        </div>
      </div>
    </div>

    {/* Related section */}
    <div className="space-y-5 pt-4">
      <SkeletonBlock className="h-6 w-52" />
      <ListingsGridSkeleton count={3} label="Carregando anúncios relacionados..." />
    </div>
  </div>
));

DetailPageSkeleton.displayName = 'DetailPageSkeleton';

export const DefaultPageSkeleton: React.FC = memo(() => (
  <div
    role="status"
    aria-live="polite"
    aria-label="Carregando página"
    data-testid="default-page-skeleton"
    className="site-container py-10 space-y-6"
  >
    <span className="sr-only">Carregando página...</span>
    <div className="bg-white dark:bg-[#09132b] p-6 rounded-3xl border border-slate-200 dark:border-blue-500/25 space-y-3">
      <SkeletonBlock className="h-6 w-60 max-w-full" />
      <SkeletonBlock className="h-4 w-96 max-w-full" />
    </div>
    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
      <SkeletonBlock className="h-44 rounded-3xl" />
      <SkeletonBlock className="h-44 rounded-3xl" />
      <SkeletonBlock className="h-44 rounded-3xl" />
    </div>
  </div>
));

DefaultPageSkeleton.displayName = 'DefaultPageSkeleton';

export const RouteLoadingSkeleton: React.FC<{ pathname: string }> = ({ pathname }) => {
  const variant = resolveRouteSkeletonVariant(pathname);
  if (variant === 'listings') return <ListingsPageSkeleton />;
  if (variant === 'detail') return <DetailPageSkeleton />;
  return <DefaultPageSkeleton />;
};
