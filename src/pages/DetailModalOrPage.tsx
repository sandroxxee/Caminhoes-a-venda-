import React, { useState, useEffect, useMemo, Suspense, lazy } from 'react';
import { useApp } from '../context/AppContext';
import { TruckCard } from '../components/TruckCard';
import { ListingImageGallery } from '../components/ListingImageGallery';
import { DetailStickerActionButton } from '../components/DetailStickerActionButton';
import { MobileDetailOverview } from '../components/MobileDetailOverview';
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
  MessageCircle,
  Send,
  Flag,
  AlertTriangle,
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
const ReportListingModal = lazy(() =>
  import('../components/ReportListingModal').then((m) => ({ default: m.ReportListingModal }))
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
  const [showReportModal, setShowReportModal] = useState(false);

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
            .filter(
              (t) =>
                t.id !== truck.id &&
                t.status_publicacao === 'aprovado' &&
                !t.vendido &&
                (t.marca === truck.marca || t.perfil === truck.perfil)
            )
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
    <div className="site-container py-2.5 md:py-6 space-y-3 md:space-y-6">
      {/* Quick Actions: compact uniform 3D sticker icons so vehicle photography remains the focal anchor */}
      <div className="flex items-center justify-between md:justify-end gap-2">
        <div
          data-testid="detail-quick-actions-bar"
          className="flex flex-nowrap md:flex-wrap items-center gap-2 overflow-x-auto md:overflow-visible no-scrollbar w-full md:w-auto py-0.5"
        >
          {permissions.canDownloadPdfReports && (
            <DetailStickerActionButton
              testId="detail-datasheet-pdf-btn"
              iconKey="detail-pdf"
              label="Ficha Técnica PDF"
              onClick={() => setShowDatasheetModal(true)}
              fallbackIcon={<FileText className="w-5 h-5 text-[#1877f2]" />}
            />
          )}
          <DetailStickerActionButton
            testId="open-financing-modal-btn"
            iconKey="detail-financing"
            label="Simular Financiamento"
            onClick={() => setShowFinancingModal(true)}
            fallbackIcon={<Calculator className="w-5 h-5 text-sky-600" />}
          />
          <DetailStickerActionButton
            testId="open-insurance-modal-btn"
            iconKey="detail-insurance"
            label="Cotar Seguro & Rastreador"
            onClick={() => setShowInsuranceModal(true)}
            fallbackIcon={<Shield className="w-5 h-5 text-emerald-600" />}
          />
          <DetailStickerActionButton
            testId="open-inspection-modal-btn"
            iconKey="detail-inspection"
            label="Laudo & Procedência"
            onClick={() => setShowInspectionModal(true)}
            fallbackIcon={<FileCheck2 className="w-5 h-5 text-indigo-600" />}
          />
          <DetailStickerActionButton
            iconKey={isFavorite ? 'favoritos' : 'detail-heart-idle'}
            label={isFavorite ? 'Favoritado' : 'Favoritar'}
            active={isFavorite}
            activeTone="rose"
            ariaPressed={isFavorite}
            onClick={() => toggleFavorite(truck.id)}
            fallbackIcon={<Heart className={`w-5 h-5 ${isFavorite ? 'text-red-500 fill-red-500' : 'text-slate-600'}`} />}
          />
          <DetailStickerActionButton
            testId="detail-monitor-price-btn"
            iconKey={isPriceWatched ? 'detail-bell-active' : 'detail-bell'}
            label={isPriceWatched ? 'Monitorando Preço' : 'Monitorar Preço'}
            active={isPriceWatched}
            activeTone="emerald"
            ariaPressed={isPriceWatched}
            onClick={() => togglePriceWatch(truck.id)}
            fallbackIcon={
              isPriceWatched ? (
                <BellRing className="w-5 h-5 text-emerald-600" />
              ) : (
                <Bell className="w-5 h-5 text-amber-600" />
              )
            }
          />
          {canManageCreativeForTruck && (
            <DetailStickerActionButton
              testId="open-og-card-modal-btn"
              iconKey="detail-og-card"
              label="Cartão OG"
              onClick={() => setShowOgModal(true)}
              fallbackIcon={<ImageIcon className="w-5 h-5 text-emerald-600" />}
            />
          )}
          <DetailStickerActionButton
            iconKey="detail-share"
            label="Compartilhar"
            onClick={() => void handleShare()}
            fallbackIcon={<Share2 className="w-5 h-5 text-[#1877f2]" />}
          />
          {!canEditListing && (
            <DetailStickerActionButton
              testId="detail-report-listing-btn"
              label="Denunciar anúncio"
              onClick={() => setShowReportModal(true)}
              fallbackIcon={<Flag className="w-5 h-5 text-red-500" />}
            />
          )}
          {canEditListing && (
            <div data-testid="detail-owner-actions" className="flex flex-nowrap items-center gap-2 shrink-0 pl-1.5 ml-0.5 border-l border-slate-200 dark:border-slate-700">
              <DetailStickerActionButton
                testId="detail-generate-commercial-inspection-btn"
                iconKey="detail-dossier"
                label="Gerar Dossiê Visual"
                onClick={() => setShowCommercialInspectionModal(true)}
                fallbackIcon={<ClipboardCheck className="w-5 h-5 text-emerald-600" />}
              />
              <DetailStickerActionButton
                testId="detail-edit-truck-btn"
                iconKey="detail-edit"
                label="Editar Anúncio"
                onClick={() => setShowEditModal(true)}
                fallbackIcon={<Edit3 className="w-5 h-5 text-blue-600" />}
              />
              <DetailStickerActionButton
                testId="detail-reserve-truck-btn"
                iconKey="detail-bookmark"
                label={truck.reservado ? 'Cancelar reserva' : 'Marcar Reservado'}
                active={Boolean(truck.reservado)}
                activeTone="amber"
                ariaPressed={Boolean(truck.reservado)}
                onClick={() => markReserved(truck.id, !truck.reservado)}
                fallbackIcon={<BookmarkCheck className="w-5 h-5 text-amber-600" />}
              />
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 md:gap-8">
        {/* Left Column: Gallery & Description */}
        <div className="lg:col-span-2 min-w-0 space-y-3.5 md:space-y-6">
          {/* Main Responsive Uncropped Gallery + Lightbox */}
          <ListingImageGallery
            images={images}
            title={truck.titulo}
            selectedIndex={selectedImgIndex}
            onSelectedIndexChange={setSelectedImgIndex}
          />

          {/* Mobile-Only Compact Foreground Overview (replaces 4 stacked balloons on <768px) */}
          <MobileDetailOverview
            truck={truck}
            sellerProfile={sellerProfile}
            priceMonitor={priceMonitorSummary}
            canUseMarketingTools={canManageCreativeForTruck}
            onOpenShare={() => setShowShareModal(true)}
          />

          {/* Discreet anti-fraud caution alert when price is >40% below FIPE */}
          {truck.alerta_preco_irreal && (
            <div
              role="status"
              data-testid="detail-unrealistic-price-alert"
              className="rounded-2xl border border-amber-300 dark:border-amber-500/45 bg-amber-50 dark:bg-amber-950/35 px-4 py-3 flex items-start gap-3 text-xs text-amber-900 dark:text-amber-200"
            >
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="font-extrabold">Atenção ao valor anunciado (muito abaixo da Tabela FIPE)</p>
                <p className="text-[11px] opacity-90">
                  Verifique presencialmente o veículo, documentação e nunca faça transferências antecipadas antes de confirmar a procedência.
                </p>
              </div>
            </div>
          )}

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

          {/* Desktop Title & Price Card (hidden on mobile where MobileDetailOverview handles foreground summary) */}
          <div className="hidden md:block">
            <DetailTitlePriceCard truck={truck} priceMonitor={priceMonitorSummary} />
          </div>

          {/* Desktop Specifications Table */}
          <div className="hidden md:block">
            <DetailSpecificationsCard truck={truck} />
          </div>

          {/* Desktop Description */}
          <div className="hidden md:block">
            <DetailSellerDescriptionCard descricao={truck.descricao} />
          </div>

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

            if (vipBlocked || detailSlots.length === 0) return null;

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

        {/* Right Column: Desktop Contact & Seller Box (hidden on mobile where sticky CTA + Anunciante tab handle this) */}
        <div className="hidden md:block lg:col-span-1 space-y-6">
          <DetailSellerSidebar
            truck={truck}
            sellerProfile={sellerProfile}
            whatsappUrl={whatsappUrl}
            canUseMarketingTools={canManageCreativeForTruck}
            isAuthenticated={permissions.isAuthenticated}
            onTrackWhatsApp={() => trackWhatsApp(truck.id)}
            onOpenContact={() => setShowContactModal(true)}
          />
        </div>
      </div>

      {/* Related Trucks — horizontal swipe carousel on mobile, full multi-column grid on desktop */}
      {relatedTrucks.length > 0 && (
        <div className="space-y-3 md:space-y-6 pt-3 md:pt-10">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-base md:text-xl font-black text-slate-900 dark:text-white">
              Anúncios Relacionados
            </h2>
            <span className="md:hidden text-[11px] font-medium text-slate-400">
              Deslize para ver
            </span>
          </div>
          <div
            data-no-swipe-nav="true"
            className="flex md:grid overflow-x-auto md:overflow-visible snap-x snap-mandatory gap-3 pt-1.5 -mt-1.5 pb-2 md:pt-0 md:mt-0 md:pb-0 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 md:gap-5 xl:gap-6 no-scrollbar"
          >
            {relatedTrucks.map((t, idx) => (
              <div
                key={t.id}
                className="w-[80vw] max-w-[290px] shrink-0 snap-start md:w-auto md:max-w-none md:shrink"
              >
                <TruckCard truck={t} staggerIndex={idx} />
              </div>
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
              <div className="flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowContactModal(false)}
                  className="btn-ui btn-ui-secondary btn-ui-sm"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="btn-ui btn-ui-primary btn-ui-sm"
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

      {/* Report Listing Modal */}
      {showReportModal && (
        <Suspense fallback={null}>
          <ReportListingModal
            listingId={truck.id}
            listingTitle={truck.titulo}
            onClose={() => setShowReportModal(false)}
            onSuccess={(msg) => showToast(msg, 'success')}
          />
        </Suspense>
      )}

      {/* Mobile-Only Sticky Conversion Bar (replaces MobileBottomNav on /caminhoes/:id — zero desktop footprint) */}
      <div
        data-testid="detail-mobile-sticky-cta"
        data-no-swipe-nav="true"
        className="md:hidden no-print fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#050d22]/95 backdrop-blur-md border-t border-slate-200 dark:border-blue-500/30 px-3 py-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom))] shadow-[0_-6px_24px_rgba(15,23,42,0.12)] dark:shadow-[0_-6px_28px_rgba(0,0,0,0.5)]"
      >
        <div className="flex items-center justify-between gap-2.5">
          <div className="min-w-0">
            <p className="text-[10px] font-bold text-slate-500 dark:text-slate-400 truncate">
              {truck.cidade}/{truck.estado} · {truck.ano_fabricacao}
            </p>
            <p className="text-base font-black text-slate-900 dark:text-white tabular-nums truncate">
              {formatPrice(truck.preco)}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              data-testid="detail-mobile-proposal-btn"
              onClick={() => setShowContactModal(true)}
              className="btn-ui btn-ui-secondary min-h-[44px] px-3.5"
            >
              <Send className="w-4 h-4 text-[#1877f2] dark:text-[#38bdf8] shrink-0" />
              <span>{permissions.isAuthenticated ? 'Chat' : 'Proposta'}</span>
            </button>
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="detail-mobile-whatsapp-btn"
              onClick={() => trackWhatsApp(truck.id)}
              className="btn-ui btn-ui-success min-h-[44px] px-4"
            >
              <MessageCircle className="w-4 h-4 shrink-0" />
              <span>WhatsApp</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
