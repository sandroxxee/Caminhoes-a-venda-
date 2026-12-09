import React, { Suspense, lazy, startTransition, useEffect, useMemo, useRef, useState } from 'react';
import type { TruckItem, UserProfile } from '../types';
import {
  getLastDetailPrerenderCandidateId,
  scheduleDetailComponentPrerender,
  selectPrerenderCandidateTruck,
  subscribeDetailPrerenderCandidate,
} from '../utils/detailPrerender';

const LazyDetailCriticalPrerenderView = lazy(() =>
  import('./DetailCriticalSections').then((m) => ({
    default: m.DetailCriticalPrerenderView,
  }))
);

export interface DetailPrerenderBoundaryProps {
  currentPath: string;
  trucks: readonly TruckItem[];
  users: readonly UserProfile[];
  canUseMarketingTools: boolean;
}

/**
 * Offscreen Suspense pre-rendering boundary triggered via `requestIdleCallback`
 * right after initial load. Instantiates the critical parts of the truck detail page
 * (uncropped hero gallery + title/price + technical specs + seller CTA box) in a
 * non-interactive container without firing view tracking, SEO meta updates, or ads.
 */
export const DetailPrerenderBoundary: React.FC<DetailPrerenderBoundaryProps> = ({
  currentPath,
  trucks,
  users,
  canUseMarketingTools,
}) => {
  const cleanPath = (currentPath || '/').split('?')[0];
  const isAlreadyOnDetail = cleanPath.startsWith('/caminhoes/');
  const [idleReady, setIdleReady] = useState(false);
  const [preferredTruckId, setPreferredTruckId] = useState<string | null>(() =>
    getLastDetailPrerenderCandidateId()
  );
  const hostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return subscribeDetailPrerenderCandidate((truckId) => {
      startTransition(() => {
        setPreferredTruckId(truckId);
      });
    });
  }, []);

  useEffect(() => {
    if (import.meta.env.DEV) return;
    if (isAlreadyOnDetail || trucks.length === 0) return;
    return scheduleDetailComponentPrerender({
      currentPath: cleanPath,
      hasTrucks: trucks.length > 0,
      onCriticalReady: () => {
        startTransition(() => {
          setIdleReady(true);
        });
      },
    });
  }, [cleanPath, isAlreadyOnDetail, trucks.length]);

  useEffect(() => {
    const node = hostRef.current as (HTMLDivElement & { inert?: boolean }) | null;
    if (node) {
      node.inert = true;
    }
  }, [idleReady, isAlreadyOnDetail]);

  const candidateTruck = useMemo(() => {
    if (!idleReady || isAlreadyOnDetail) return null;
    return selectPrerenderCandidateTruck(trucks, preferredTruckId);
  }, [idleReady, isAlreadyOnDetail, trucks, preferredTruckId]);

  const sellerProfile = useMemo(() => {
    if (!candidateTruck) return null;
    return users.find((u) => u.id === candidateTruck.user_id) ?? null;
  }, [users, candidateTruck]);

  if (!idleReady || isAlreadyOnDetail || !candidateTruck) {
    return null;
  }

  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      data-testid="detail-suspense-prerender"
      className="fixed -left-[9999px] top-0 w-[1024px] h-[1px] overflow-hidden opacity-0 pointer-events-none select-none"
    >
      <Suspense fallback={null}>
        <LazyDetailCriticalPrerenderView
          truck={candidateTruck}
          sellerProfile={sellerProfile}
          canUseMarketingTools={canUseMarketingTools}
        />
      </Suspense>
    </div>
  );
};
