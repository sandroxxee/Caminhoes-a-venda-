import React, { useState, useEffect, useMemo, Suspense, lazy } from 'react';
import { useApp } from '../context/AppContext';
import { TruckCard } from '../components/TruckCard';
import { ListingImageGallery } from '../components/ListingImageGallery';
import {
  DetailTitlePriceCard,
  DetailSpecificationsCard,
  DetailSellerDescriptionCard,
  DetailSellerSidebar,
  formatDetailPriceBrl,
} from '../components/DetailCriticalSections';
import {
  ShieldCheck,
  Star,
  Heart,
  Share2,
  ArrowLeft,
  Image as ImageIcon,
  X,
  Calculator,
  Edit3,
  BookmarkCheck,
  FileText,
  Bell,
  BellRing,
  TrendingDown,
  Check,
  Shield,
  FileCheck2,
  ClipboardCheck,
} from 'lucide-react';
import { DetailPageSkeleton } from '../components/PageSkeleton';
import { buildTruckOpenGraphMeta, syncDocumentOpenGraphMeta } from '../utils/openGraphCard';
import { canUserEditTruck, canUserManageTruckMedia, getMissingTruckSpecs } from '../utils/truckEdit';
import { getTruckPriceMonitorSummary } from '../utils/priceAlerts';
import { resolveDetailLoadingState } from '../utils/skeletonState';
import { AdSenseBannerSlot } from '../components/AdSenseBannerSlot';
import { buildTruckListingUrl, findTruckBySlugOrId } from '../utils/smartShare';
import {
  getActiveSlotsByPlacement,
  isTruckVipAdFree,
  isVipAdFreeProtected,
} from '../utils/adSenseSlots';
import type { AdTargetingContext } from '../types';

const SmartShareModal = lazy(() =>
  import('../components/SmartShareModal').then((m) => ({ default: m.SmartShareModal }))
);
const TruckOpenGraphCardGenerator = lazy(() =>
  import('../components/TruckOpenGraphCardGenerator').then((m) => ({
    default: m.TruckOpenGraphCardGenerator,
  }))
);
const FinancingSimulatorModal = lazy(() =>
  import('../components/FinancingSimulatorModal').then((m) => ({
    default: m.FinancingSimulatorModal,
  }))
);
const EditTruckModal = lazy(() =>
  import('../components/EditTruckModal').then((m) => ({ default: m.EditTruckModal }))
);
const TruckDatasheetModal = lazy(() =>
  import('../components/TruckDatasheetModal').then((m) => ({ default: m.TruckDatasheetModal }))
);
const InsuranceQuoteModal = lazy(() =>
  import('../components/InsuranceQuoteModal').then((m) => ({ default: m.InsuranceQuoteModal }))
);
const VehicleInspectionModal = lazy(() =>
  import('../components/VehicleInspectionModal').then((m) => ({
    default: m.VehicleInspectionModal,
  }))
);
const CommercialInspectionModal = lazy(() =>
  import('../components/CommercialInspectionModal').then((m) => ({
    default: m.CommercialInspectionModal,
  }))
);

export const DetailPage: React.FC<{ truckId: string; isLoading?: boolean }> = ({
  truckId,
  isLoading = false,
}) => {
  const {
    currentUser,
    userRole,
    permissions,
    trucks,
    users,
    partners,
    siteSettings,
    adSenseConfig,
    vipUserIds,
    favorites,
    toggleFavorite,
    priceWatches,
    priceAlerts,
    togglePriceWatch,
    markPriceAlertRead,
    trackView,
    trackWhatsApp,
    sendChatMessage,
    updateTruck,
    markReserved,
    navigate,
    goBack,
    backDestination,
    showToast,
  } = useApp();

  const truck = useMemo(() => findTruckBySlugOrId(trucks, truckId) || null, [trucks, truckId]);
  const sellerProfile = useMemo(
    () => (truck ? users.find((u) => u.id === truck.user_id) || null : null),
    [users, truck]
  );
  const partnerStore = useMemo(
    () => (truck?.revenda_id ? partners.find((p) => p.id === truck.revenda_id) || null : null),
    [partners, truck?.revenda_id]
  );
  const [selectedImgIndex, setSelectedImgIndex] = useState(0);
  const [contactMessage, setContactMessage] = useState('');
  const [showContactModal, setShowContactModal] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [showOgModal, setShowOgModal] = useState(false);
  const [showFinancingModal, setShowFinancingModal] = useState(false);
  const [showInsuranceModal, setShowInsuranceModal] = useState(false);
  const [showInspectionModal, setShowInspectionModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showDatasheetModal, setShowDatasheetModal] = useState(false);
  const [showCommercialInspectionModal, setShowCommercialInspectionModal] = useState(false);

  useEffect(() => {
    if (truck) {
      trackView(truck.id);
      const origin = typeof window !== 'undefined' ? window.location.origin : 'https://caminhoesavenda.com';
      syncDocumentOpenGraphMeta(
        buildTruckOpenGraphMeta(truck, {
          baseUrl: origin,
          siteName: 'Caminhões à Venda',
        })
      );
    }
  }, [truckId, truck?.id]);

  const relatedTrucks = useMemo(
    () =>
      truck
        ? trucks
            .filter((t) => t.id !== truck.id && (t.marca === truck.marca || t.perfil === truck.perfil))
            .slice(0, 3)
        : [],
    [trucks, truck]
  );

  const detailState = resolveDetailLoadingState({
    isLoading,
    truckPresent: Boolean(truck),
  });

  if (detailState === 'skeleton') {
    return <DetailPageSkeleton />;
  }

  if (detailState === 'not-found' || !truck) {
    return (
      <div className="site-container py-20 text-center space-y-4">
        <h2 className="text-xl font-bold text-slate-900 dark:text-white">Anúncio não encontrado</h2>
        <button onClick={() => navigate('/caminhoes')} className="bg-[#1877f2] text-white px-5 py-2.5 rounded-xl text-xs font-bold cursor-pointer">
          Voltar para Listagem
        </button>
      </div>
    );
  }

  const isFavorite = favorites.includes(truck.id);
  const priceMonitorSummary = getTruckPriceMonitorSummary(
    truck.id,
    truck.preco,
    priceWatches,
    priceAlerts
  );
  const isPriceWatched = priceMonitorSummary.isWatched;
  const canEditListing = canUserEditTruck(truck, currentUser, userRole);
  const canManageCreativeForTruck =
    canUserManageTruckMedia(truck, currentUser, userRole) && permissions.canUseMarketingTools;
  const images =
    truck.imagens && truck.imagens.length > 0
      ? truck.imagens
      : [{ id: '1', image_url: '/src/assets/images/truck_actros_white_1794670547112.jpg', principal: true, ordem: 1 }];

  const formatPrice = formatDetailPriceBrl;

  const whatsappUrl = `https://wa.me/${truck.whatsapp}?text=${encodeURIComponent(
    `Olá! Vi seu anúncio "${truck.titulo}" no portal Caminhões à Venda e gostaria de confirmar disponibilidade e condições diretamente com você.`
  )}`;

  const handleShare = async () => {
    if (canManageCreativeForTruck) {
      setShowShareModal(true);
      return;
    }
    const shareUrl = buildTruckListingUrl(
      truck,
      typeof window !== 'undefined' ? window.location.origin : 'https://caminhoesavenda.com'
    );
    try {
      if (typeof navigator !== 'undefined' && navigator.share) {
        await navigator.share({
          title: truck.titulo,
          text: `${truck.titulo} — ${formatPrice(truck.preco)}`,
          url: shareUrl,
        });
        return;
      }
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
        showToast('Link do anúncio copiado para compartilhar!', 'success');
        return;
      }
    } catch {
      // User cancelled native share or clipboard unavailable
    }
    showToast(`Compartilhe este anúncio: ${shareUrl}`, 'info');
  };

  const handleSendProposal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!contactMessage.trim()) return;
    sendChatMessage(truck.id, truck.user_id, contactMessage);
    setContactMessage('');
    setShowContactModal(false);
  };

  return (
    <div className="site-container py-5 sm:py-6 space-y-6">
      {/* Quick Actions */}
      <div className="flex items-center justify-end">
        <div className="flex flex-wrap items-center gap-2">
          {permissions.canDownloadPdfReports && (
            <button
              type="button"
              data-testid="detail-datasheet-pdf-btn"
              onClick={() => setShowDatasheetModal(true)}
              className="btn-modern-cta btn-modern-cta-blue p-2.5 bg-[#1877f2] hover:bg-[#0f5fc8] text-white rounded-xl shadow-xs flex items-center gap-1.5 text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              <FileText className="w-4 h-4" />
              <span>Ficha Técnica PDF</span>
            </button>
          )}
          <button
            type="button"
            data-testid="open-financing-modal-btn"
            onClick={() => setShowFinancingModal(true)}
            className="btn-modern-cta p-2.5 bg-sky-600 hover:bg-sky-500 text-white rounded-xl shadow-xs flex items-center gap-1.5 text-xs font-bold cursor-pointer whitespace-nowrap"
          >
            <Calculator className="w-4 h-4" />
            <span>Simular Financiamento</span>
          </button>
          <button
            type="button"
            data-testid="open-insurance-modal-btn"
            onClick={() => setShowInsuranceModal(true)}
            className="btn-modern-pill p-2.5 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-500/15 dark:hover:bg-emerald-500/25 border border-emerald-300 dark:border-emerald-400/50 rounded-xl shadow-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-1.5 text-xs font-bold cursor-pointer whitespace-nowrap"
          >
            <Shield className="w-4 h-4 text-emerald-600 dark:text-emerald-300" />
            <span>Cotar Seguro &amp; Rastreador</span>
          </button>
          <button
            type="button"
            data-testid="open-inspection-modal-btn"
            onClick={() => setShowInspectionModal(true)}
            className="btn-modern-pill p-2.5 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-500/15 dark:hover:bg-indigo-500/25 border border-indigo-300 dark:border-indigo-400/50 rounded-xl shadow-xs text-indigo-800 dark:text-indigo-200 flex items-center gap-1.5 text-xs font-bold cursor-pointer whitespace-nowrap"
          >
            <FileCheck2 className="w-4 h-4 text-indigo-600 dark:text-indigo-300" />
            <span>Laudo &amp; Procedência</span>
          </button>
          <button
            type="button"
            onClick={() => toggleFavorite(truck.id)}
            className="btn-modern-pill p-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xs text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 flex items-center gap-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <Heart className={`w-4 h-4 ${isFavorite ? 'text-red-500 fill-red-500' : ''}`} />
            <span>{isFavorite ? 'Favoritado' : 'Favoritar'}</span>
          </button>
          <button
            type="button"
            data-testid="detail-monitor-price-btn"
            aria-pressed={isPriceWatched}
            onClick={() => togglePriceWatch(truck.id)}
            className={`btn-modern-pill p-2.5 border rounded-xl shadow-xs flex items-center gap-1.5 text-xs font-bold cursor-pointer whitespace-nowrap transition ${
              isPriceWatched
                ? 'bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-500/20 dark:hover:bg-emerald-500/30 border-emerald-400 dark:border-emerald-400/60 text-emerald-800 dark:text-emerald-200'
                : 'bg-amber-50 hover:bg-amber-100 dark:bg-amber-500/15 dark:hover:bg-amber-500/25 border-amber-300 dark:border-amber-400/50 text-amber-900 dark:text-[#fde047]'
            }`}
          >
            {isPriceWatched ? (
              <BellRing className="w-4 h-4 text-emerald-600 dark:text-emerald-300" />
            ) : (
              <Bell className="w-4 h-4 text-amber-600 dark:text-[#fde047]" />
            )}
            <span>{isPriceWatched ? 'Monitorando Preço' : 'Monitorar Preço'}</span>
          </button>
          {canManageCreativeForTruck && (
            <>
              <button
                type="button"
                data-testid="open-og-card-modal-btn"
                onClick={() => setShowOgModal(true)}
                className="btn-modern-pill p-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xs text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 flex items-center gap-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                <ImageIcon className="w-4 h-4 text-emerald-500" />
                <span>Cartão OG</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => void handleShare()}
            className="btn-modern-pill p-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xs text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 flex items-center gap-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <Share2 className="w-4 h-4 text-[#1877f2]" />
            <span>Compartilhar</span>
          </button>
          {canEditListing && (
            <div data-testid="detail-owner-actions" className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="detail-generate-commercial-inspection-btn"
                onClick={() => setShowCommercialInspectionModal(true)}
                className="btn-modern-pill p-2.5 bg-emerald-600 hover:bg-emerald-700 border border-emerald-500 rounded-xl shadow-xs text-white flex items-center gap-1.5 text-xs font-extrabold cursor-pointer whitespace-nowrap"
              >
                <ClipboardCheck className="w-4 h-4" />
                <span>Gerar Dossiê Visual</span>
              </button>
              <button
                type="button"
                data-testid="detail-edit-truck-btn"
                onClick={() => setShowEditModal(true)}
                className="btn-modern-pill p-2.5 bg-blue-50 hover:bg-blue-100 dark:bg-[#0b1836] dark:hover:bg-[#122654] border border-blue-200 dark:border-blue-400/50 rounded-xl shadow-xs text-blue-700 dark:text-[#38bdf8] flex items-center gap-1.5 text-xs font-extrabold cursor-pointer whitespace-nowrap"
              >
                <Edit3 className="w-4 h-4" />
                <span>Editar Anúncio</span>
              </button>
              <button
                type="button"
                data-testid="detail-reserve-truck-btn"
                onClick={() => markReserved(truck.id, !truck.reservado)}
                className={`btn-modern-pill p-2.5 rounded-xl shadow-xs flex items-center gap-1.5 text-xs font-extrabold cursor-pointer whitespace-nowrap border ${
                  truck.reservado
                    ? 'bg-amber-500 hover:bg-amber-400 border-amber-400 text-slate-950'
                    : 'bg-amber-50 hover:bg-amber-100 dark:bg-[#0b1836] dark:hover:bg-amber-500/20 border-amber-300 dark:border-amber-400/50 text-amber-800 dark:text-[#fde047]'
                }`}
              >
                <BookmarkCheck className="w-4 h-4" />
                <span>{truck.reservado ? 'Disponível' : 'Marcar Reservado'}</span>
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left Column: Gallery & Description */}
        <div className="lg:col-span-2 space-y-6">
          {/* Main Responsive Uncropped Gallery + Lightbox */}
          <ListingImageGallery
            images={images}
            title={truck.titulo}
            selectedIndex={selectedImgIndex}
            onSelectedIndexChange={setSelectedImgIndex}
          />

          {/* Visual Price Drop Alert Banner */}
          {(priceMonitorSummary.totalSavingsFromBaseline > 0 || priceMonitorSummary.latestAlert) && (
            <div
              role="status"
              data-testid="detail-price-drop-alert"
              className="rounded-3xl border border-emerald-400/80 dark:border-emerald-400/50 bg-emerald-50 dark:bg-emerald-950/40 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm"
            >
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                  <TrendingDown className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <div className="text-sm font-black text-emerald-900 dark:text-emerald-200">
                    Alerta de Redução de Preço!
                  </div>
                  <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                    {priceMonitorSummary.latestAlert
                      ? `O anunciante reduziu o valor de ${formatPrice(priceMonitorSummary.latestAlert.previous_preco)} para ${formatPrice(truck.preco)} (-${formatPrice(priceMonitorSummary.latestAlert.drop_amount)} / -${priceMonitorSummary.latestAlert.drop_percent}%).`
                      : `Este anúncio está ${formatPrice(priceMonitorSummary.totalSavingsFromBaseline)} (-${priceMonitorSummary.totalSavingsPercentFromBaseline}%) abaixo do valor inicial monitorado (${formatPrice(priceMonitorSummary.watch?.baseline_preco || truck.preco)}).`}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {priceMonitorSummary.latestAlert && !priceMonitorSummary.latestAlert.read && (
                  <button
                    type="button"
                    data-testid="detail-mark-price-alert-read-btn"
                    onClick={() => markPriceAlertRead(priceMonitorSummary.latestAlert!.id)}
                    className="px-3 py-2 rounded-xl bg-white dark:bg-[#0b162f] border border-emerald-300 dark:border-emerald-500/40 text-emerald-800 dark:text-emerald-200 text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" /> Marcar como lido
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => navigate('/painel')}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold cursor-pointer"
                >
                  Ver no Painel
                </button>
              </div>
            </div>
          )}

          {/* Title & Price Card */}
          <DetailTitlePriceCard truck={truck} priceMonitor={priceMonitorSummary} />

          {/* Notification Alert for Advertiser when Listing has Blank Technical Specifications */}
          {canEditListing && (() => {
            const missingSpecs = getMissingTruckSpecs(truck);
            if (missingSpecs.length === 0) return null;
            return (
              <div
                role="status"
                data-testid="detail-missing-specs-alert"
                className="rounded-3xl border border-amber-400/80 dark:border-amber-400/50 bg-amber-50 dark:bg-amber-950/35 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm"
              >
                <div className="space-y-1.5">
                  <div className="text-sm font-black text-amber-900 dark:text-[#fde047] flex items-center gap-2">
                    <BellRing className="w-4 h-4 shrink-0" />
                    <span>
                      Complete seu anúncio ({missingSpecs.length}{' '}
                      {missingSpecs.length === 1 ? 'informação em branco' : 'informações em branco'})
                    </span>
                  </div>
                  <p className="text-xs font-semibold text-amber-800 dark:text-amber-200 leading-relaxed">
                    Campos em branco ficam ocultos para os compradores. Adicione quando quiser:{' '}
                    <strong>{missingSpecs.map((s) => s.label).join(', ')}</strong>.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowEditModal(true)}
                  className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0 cursor-pointer shadow-xs"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Adicionar no Editar</span>
                </button>
              </div>
            );
          })()}

          {/* Specifications Table */}
          <DetailSpecificationsCard truck={truck} />

          {/* Description */}
          <DetailSellerDescriptionCard descricao={truck.descricao} />

          {/* Contextual Segmented Ad Slot — automatically suppressed on Destaque VIP listings */}
          {(() => {
            const isVipListing = isTruckVipAdFree(truck, vipUserIds);
            const detailTargeting: AdTargetingContext = {
              categoria: truck.perfil,
              precoReferencia: truck.preco,
              isVipAdFree: isVipListing,
            };
            const vipBlocked = isVipAdFreeProtected(adSenseConfig, detailTargeting);
            const detailSlots = getActiveSlotsByPlacement(
              adSenseConfig,
              'listing_detail',
              detailTargeting
            );

            if (vipBlocked) {
              if (adSenseConfig.habilitado && (userRole === 'admin' || canEditListing)) {
                return (
                  <div
                    data-testid="vip-adfree-shield"
                    className="flex items-center gap-2.5 rounded-2xl border border-amber-300/70 dark:border-amber-500/35 bg-amber-50/70 dark:bg-amber-950/25 px-4 py-3 text-xs font-semibold text-amber-900 dark:text-amber-200"
                  >
                    <ShieldCheck className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                    <span>
                      Blindagem Destaque VIP ativa: banners de terceiros e concorrentes bloqueados automaticamente nesta página.
                    </span>
                  </div>
                );
              }
              return null;
            }

            if (detailSlots.length === 0) return null;

            return (
              <AdSenseBannerSlot
                slot={detailSlots[0]}
                settings={adSenseConfig}
                occurrenceIndex={1}
                targeting={detailTargeting}
              />
            );
          })()}
        </div>

        {/* Right Column: Contact & Seller Box */}
        <div className="lg:col-span-1 space-y-6">
          <DetailSellerSidebar
            truck={truck}
            sellerProfile={sellerProfile}
            whatsappUrl={whatsappUrl}
            canUseMarketingTools={canManageCreativeForTruck}
            isPriceWatched={isPriceWatched}
            onTogglePriceWatch={() => togglePriceWatch(truck.id)}
            onTrackWhatsApp={() => trackWhatsApp(truck.id)}
            onOpenContact={() => setShowContactModal(true)}
            onOpenShare={() => setShowShareModal(true)}
          />
        </div>
      </div>

      {/* Related Trucks */}
      {relatedTrucks.length > 0 && (
        <div className="space-y-6 pt-10">
          <h2 className="text-xl font-black text-slate-900 dark:text-white">Anúncios Relacionados</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-5 xl:gap-6">
            {relatedTrucks.map(t => (
              <TruckCard key={t.id} truck={t} />
            ))}
          </div>
        </div>
      )}

      {/* Chat Proposal Modal */}
      {showContactModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-800 p-6 rounded-3xl max-w-md w-full space-y-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">Enviar Mensagem ao Anunciante</h3>
            <p className="text-xs text-slate-500">Sua mensagem será encaminhada diretamente ao anunciante. A negociação, vistoria e eventual pagamento ocorrem diretamente entre comprador e vendedor.</p>
            <form onSubmit={handleSendProposal} className="space-y-4">
              <textarea
                rows={4}
                placeholder="Olá, tenho interesse neste veículo. Qual o melhor valor à vista?"
                value={contactMessage}
                onChange={(e) => setContactMessage(e.target.value)}
                className="w-full bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-xs"
                required
              />
              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowContactModal(false)}
                  className="px-4 py-2 bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-semibold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#1877f2] text-white rounded-xl text-xs font-bold"
                >
                  Enviar Mensagem
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Smart Social Share Studio Modal (Facebook, Instagram, WhatsApp + Visual Card + AI) */}
      {canManageCreativeForTruck && showShareModal && (
        <Suspense fallback={null}>
          <SmartShareModal
            truck={truck}
            siteSettings={siteSettings}
            initialPhotoUrl={images[selectedImgIndex]?.image_url}
            onClose={() => setShowShareModal(false)}
            onNotify={(msg, type = 'info') => showToast(msg, type)}
          />
        </Suspense>
      )}

      {/* Dynamic Open Graph 1200x630 Card Modal */}
      {canManageCreativeForTruck && showOgModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Gerador de Cartão Open Graph"
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setShowOgModal(false)}
        >
          <div
            className="w-full max-w-4xl bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/30 rounded-3xl p-5 sm:p-6 space-y-4 my-auto shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-blue-900/60">
              <div>
                <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                  Cartão Open Graph (1200×630)
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Imagem otimizada para prévia de link no Facebook, WhatsApp, LinkedIn, Telegram e X
                </p>
              </div>
              <button
                type="button"
                aria-label="Fechar gerador de cartão Open Graph"
                onClick={() => setShowOgModal(false)}
                className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#060f24] dark:hover:bg-white/10 border border-slate-200 dark:border-blue-500/25 text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <Suspense fallback={null}>
              <TruckOpenGraphCardGenerator
                trucks={[truck]}
                sitePhone={siteSettings.phone}
                siteName="Caminhões à Venda"
                embedded
                onNotify={(msg, type = 'info') => showToast(msg, type)}
              />
            </Suspense>
          </div>
        </div>
      )}

      {/* Heavy-Vehicle Financing Simulator Modal */}
      {showFinancingModal && (
        <Suspense fallback={null}>
          <FinancingSimulatorModal
            trucks={[truck]}
            initialTruckId={truck.id}
            sitePhone={siteSettings.phone}
            onClose={() => setShowFinancingModal(false)}
            onNotify={(msg, type = 'info') => showToast(msg, type)}
          />
        </Suspense>
      )}

      {/* Contextual Insurance, Vehicle Protection & GPS Tracker Quote Modal */}
      {showInsuranceModal && (
        <Suspense fallback={null}>
          <InsuranceQuoteModal
            truck={truck}
            onClose={() => setShowInsuranceModal(false)}
            onNotify={(msg, type = 'info') => showToast(msg, type)}
          />
        </Suspense>
      )}

      {/* Contextual Cautelar Inspection & History Check Modal */}
      {showInspectionModal && (
        <Suspense fallback={null}>
          <VehicleInspectionModal
            truck={truck}
            onClose={() => setShowInspectionModal(false)}
            onNotify={(msg, type = 'info') => showToast(msg, type)}
          />
        </Suspense>
      )}

      {/* Owner / Admin Edit Truck Modal */}
      {canEditListing && showEditModal && (
        <Suspense fallback={null}>
          <EditTruckModal
            truck={truck}
            allowAdminFlags={userRole === 'admin'}
            onSave={updateTruck}
            onClose={() => setShowEditModal(false)}
          />
        </Suspense>
      )}

      {/* Technical Datasheet PDF Modal (hidden from unauthenticated visitors) */}
      {permissions.canDownloadPdfReports && showDatasheetModal && (
        <Suspense fallback={null}>
          <TruckDatasheetModal
            truck={truck}
            siteSettings={siteSettings}
            partnerStore={partnerStore}
            sellerProfile={sellerProfile}
            onClose={() => setShowDatasheetModal(false)}
            onSuccess={(filename) => {
              showToast(`Ficha Técnica (${filename}) baixada em PDF!`, 'success');
            }}
            onError={(msg) => showToast(msg, 'error')}
          />
        </Suspense>
      )}

      {/* Intelligent Commercial Inspection Report Modal (authorized owner / dealer / admin) */}
      {canEditListing && showCommercialInspectionModal && (
        <Suspense fallback={null}>
          <CommercialInspectionModal
            truck={truck}
            currentUser={currentUser}
            userRole={userRole}
            sellerProfile={sellerProfile}
            isVipPro={Boolean(currentUser && vipUserIds.includes(currentUser.id))}
            onClose={() => setShowCommercialInspectionModal(false)}
            onNotify={(msg, type = 'info') => showToast(msg, type)}
          />
        </Suspense>
      )}
    </div>
  );
};
