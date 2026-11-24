import React, { useState } from 'react';
import { ArrowLeft, Megaphone } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Icon3DMegaphone } from '../components/Icons3D';
import {
  AdvertisingCenterSection,
  type CampaignDestination,
} from '../components/AdvertisingCenterSection';
import { SmartShareModal } from '../components/SmartShareModal';
import type { TruckItem } from '../types';

export const AdminPublicidade: React.FC = () => {
  const { trucks, siteSettings, campaigns, showToast, navigate, prefetch } = useApp();

  const [shareModalTruckId, setShareModalTruckId] = useState<string | null>(null);
  const [shareModalPhotoUrl, setShareModalPhotoUrl] = useState<string | undefined>(undefined);
  const [activeTruckIds, setActiveTruckIds] = useState<string[]>([]);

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
              Tela dedicada para selecionar anúncios reais do site, revisar fotos, vídeo e ficha
              técnica e iniciar campanhas ou criativos sem duplicar cadastros.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 border-t md:border-t-0 md:border-l border-slate-200 dark:border-blue-500/25 pt-4 md:pt-0 md:pl-6 shrink-0">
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

      {/* Real Listings Catalog + Media & Details Preview + Campaign Launcher */}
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
