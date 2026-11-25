import React, { useEffect, useState } from 'react';
import { ArrowLeft, LayoutGrid, Megaphone } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Icon3DMegaphone } from '../components/Icons3D';
import {
  AdvertisingCenterSection,
  type CampaignDestination,
} from '../components/AdvertisingCenterSection';
import { AdSenseSlotManager } from '../components/AdSenseSlotManager';
import { SmartShareModal } from '../components/SmartShareModal';
import type { TruckItem } from '../types';

type PublicidadeTab = 'adsense' | 'campanhas';

export const AdminPublicidade: React.FC = () => {
  const {
    trucks,
    siteSettings,
    campaigns,
    adSenseConfig,
    updateAdSenseConfig,
    activeRoute,
    showToast,
    navigate,
    prefetch,
  } = useApp();

  const [activeTab, setActiveTab] = useState<PublicidadeTab>(() => {
    const queryStr = activeRoute.includes('?') ? activeRoute.split('?')[1] : window.location.search;
    const params = new URLSearchParams(queryStr);
    return params.get('tab') === 'campanhas' ? 'campanhas' : 'adsense';
  });
  const [shareModalTruckId, setShareModalTruckId] = useState<string | null>(null);
  const [shareModalPhotoUrl, setShareModalPhotoUrl] = useState<string | undefined>(undefined);
  const [activeTruckIds, setActiveTruckIds] = useState<string[]>([]);

  useEffect(() => {
    const queryStr = activeRoute.includes('?') ? activeRoute.split('?')[1] : window.location.search;
    const tabParam = new URLSearchParams(queryStr).get('tab');
    if (tabParam === 'campanhas' || tabParam === 'adsense') {
      setActiveTab(tabParam);
    }
  }, [activeRoute]);

  const activeSlotsCount = adSenseConfig.slots.filter((s) => s.ativo).length;

  const handleStartCampaign = (truck: TruckItem, destination: CampaignDestination) => {
    setActiveTruckIds([truck.id]);
    const params = new URLSearchParams({
      truckId: truck.id,
      destino: destination,
    });
    navigate(`/admin/divulgacao?${params.toString()}`);
  };

  return (
    <div className="site-container py-8 space-y-6">
      {/* Dedicated Screen Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white dark:bg-[#0b162f] p-6 rounded-3xl border border-slate-200 dark:border-blue-500/25">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 flex items-center justify-center shrink-0">
            <Icon3DMegaphone className="w-13 h-13" />
          </div>
          <div>
            <button
              type="button"
              onClick={() => navigate('/admin')}
              className="text-[13px] font-bold text-[#1877f2] dark:text-[#38bdf8] hover:underline flex items-center gap-1 mb-0.5 cursor-pointer transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Voltar ao Admin
            </button>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white text-crisp">
              Central Inteligente de Publicidade
            </h1>
            <p className="text-[13px] text-slate-600 dark:text-slate-200 font-medium max-w-2xl">
              Gerencie os slots automáticos do Google AdSense exibidos entre as listagens de
              caminhões e crie campanhas com os anúncios reais do portal.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 border-t md:border-t-0 md:border-l border-slate-200 dark:border-blue-500/25 pt-4 md:pt-0 md:pl-6 shrink-0">
          <div className="text-right">
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-300">
              Slots AdSense
            </div>
            <div className="text-xl font-black text-[#1877f2] dark:text-[#38bdf8] tabular-nums">
              {activeSlotsCount}/{adSenseConfig.slots.length}
            </div>
          </div>
          <div className="text-right">
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-300">
              Anúncios no portal
            </div>
            <div className="text-xl font-black text-slate-900 dark:text-white tabular-nums">
              {trucks.length}
            </div>
          </div>
          <div className="text-right">
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-300">
              Campanhas
            </div>
            <div className="text-xl font-black text-emerald-700 dark:text-[#4ade80] tabular-nums">
              {campaigns.length}
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigate('/admin/divulgacao')}
            onPointerEnter={() => prefetch('/admin/divulgacao')}
            className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-[#060f24] hover:bg-slate-200 dark:hover:bg-white/10 border border-slate-300 dark:border-blue-500/35 text-slate-800 dark:text-white text-xs font-extrabold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Megaphone className="w-4 h-4 text-[#1877f2] dark:text-[#38bdf8]" />
            <span>Ir para Divulgação &amp; Tráfego Pago</span>
          </button>
        </div>
      </div>

      {/* Section Switcher */}
      <div
        role="tablist"
        aria-label="Módulos da Central de Publicidade"
        className="flex flex-wrap items-center gap-2 border-b border-slate-200 dark:border-blue-500/20 pb-3"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'adsense'}
          data-testid="publicidade-tab-adsense"
          onClick={() => setActiveTab('adsense')}
          className={`px-4 py-2.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-2 border transition-colors cursor-pointer ${
            activeTab === 'adsense'
              ? 'bg-[#1877f2] border-[#1877f2] text-white'
              : 'bg-white dark:bg-[#0b162f] border-slate-200 dark:border-blue-500/25 text-slate-700 dark:text-slate-200 hover:border-blue-400'
          }`}
        >
          <LayoutGrid className="w-4 h-4" />
          <span>Slots Google AdSense</span>
          <span
            className={`font-mono tabular-nums text-[11px] px-1.5 py-0.5 rounded-md ${
              activeTab === 'adsense'
                ? 'bg-white/20 text-white'
                : 'bg-slate-100 dark:bg-[#060f24] text-slate-600 dark:text-slate-300'
            }`}
          >
            {adSenseConfig.habilitado ? 'Ativo' : 'Inativo'} · {activeSlotsCount}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'campanhas'}
          data-testid="publicidade-tab-campanhas"
          onClick={() => setActiveTab('campanhas')}
          className={`px-4 py-2.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-2 border transition-colors cursor-pointer ${
            activeTab === 'campanhas'
              ? 'bg-[#1877f2] border-[#1877f2] text-white'
              : 'bg-white dark:bg-[#0b162f] border-slate-200 dark:border-blue-500/25 text-slate-700 dark:text-slate-200 hover:border-blue-400'
          }`}
        >
          <Megaphone className="w-4 h-4" />
          <span>Catálogo &amp; Campanhas de Veículos</span>
          <span
            className={`font-mono tabular-nums text-[11px] px-1.5 py-0.5 rounded-md ${
              activeTab === 'campanhas'
                ? 'bg-white/20 text-white'
                : 'bg-slate-100 dark:bg-[#060f24] text-slate-600 dark:text-slate-300'
            }`}
          >
            {trucks.length}
          </span>
        </button>
      </div>

      {activeTab === 'adsense' ? (
        <AdSenseSlotManager
          settings={adSenseConfig}
          catalogCount={trucks.length}
          onSaveSettings={updateAdSenseConfig}
          onOpenListingsPreview={() => navigate('/caminhoes')}
          onNotify={(msg, type = 'info') => showToast(msg, type)}
        />
      ) : (
        /* Real Listings Catalog + Media & Details Preview + Campaign Launcher */
        <AdvertisingCenterSection
          trucks={trucks}
          activeCampaignTruckIds={activeTruckIds}
          onStartCampaign={handleStartCampaign}
          onOpenArtStudio={(truck, photoUrl) => {
            setShareModalPhotoUrl(photoUrl);
            setShareModalTruckId(truck.id);
          }}
          onOpenVideoStudio={(truck, photoUrl) => {
            const targetPhoto = photoUrl || truck.imagens?.[0]?.image_url;
            if (targetPhoto) {
              try {
                sessionStorage.setItem('cv_video_studio_photo', targetPhoto);
              } catch {
                // ignore storage quota errors
              }
            }
            navigate('/animar-video');
          }}
          onOpenListing={(truckId) => navigate(`/caminhoes/${truckId}`)}
          onOpenPublishListing={() => navigate('/anunciar')}
          onNotify={(msg, type = 'info') => showToast(msg, type)}
        />
      )}

      {shareModalTruckId &&
        (() => {
          const modalTruck = trucks.find((t) => t.id === shareModalTruckId);
          if (!modalTruck) return null;
          return (
            <SmartShareModal
              truck={modalTruck}
              siteSettings={siteSettings}
              initialPhotoUrl={shareModalPhotoUrl}
              onClose={() => {
                setShareModalTruckId(null);
                setShareModalPhotoUrl(undefined);
              }}
              onNotify={(msg, type = 'info') => showToast(msg, type)}
              onOpenVideoStudio={(photoUrl) => {
                try {
                  sessionStorage.setItem('cv_video_studio_photo', photoUrl);
                } catch {
                  // ignore storage restrictions
                }
                setShareModalTruckId(null);
                setShareModalPhotoUrl(undefined);
                navigate('/animar-video');
              }}
            />
          );
        })()}
    </div>
  );
};
