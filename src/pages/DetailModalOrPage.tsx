import React, { useState, useEffect, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { TruckCard } from '../components/TruckCard';
import { OptimizedImage } from '../components/OptimizedImage';
import { 
  MapPin, Calendar, Gauge, ShieldCheck, Star, Heart, MessageSquare, Phone, 
  Share2, ArrowLeft, Eye, CheckCircle2, ChevronRight, User, Shield, Info, ExternalLink, FileText, Image as ImageIcon, X, Calculator, Globe, Facebook, Instagram, Edit3, BookmarkCheck
} from 'lucide-react';
import { generateTruckListingPdf } from '../utils/pdfDocuments';
import { SmartShareModal } from '../components/SmartShareModal';
import { TruckOpenGraphCardGenerator } from '../components/TruckOpenGraphCardGenerator';
import { FinancingSimulatorModal } from '../components/FinancingSimulatorModal';
import { EditTruckModal } from '../components/EditTruckModal';
import { DetailPageSkeleton } from '../components/PageSkeleton';
import { buildTruckOpenGraphMeta, syncDocumentOpenGraphMeta } from '../utils/openGraphCard';
import { sanitizeSafeMediaUrl } from '../utils/supabaseProfileMapper';
import { canUserEditTruck, getEffectiveNegotiationStatus } from '../utils/truckEdit';
import { resolveDetailLoadingState } from '../utils/skeletonState';

const brlFormatter = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });

export const DetailPage: React.FC<{ truckId: string; isLoading?: boolean }> = ({
  truckId,
  isLoading = false,
}) => {
  const {
    currentUser,
    userRole,
    trucks,
    users,
    siteSettings,
    favorites,
    toggleFavorite,
    trackView,
    trackWhatsApp,
    sendChatMessage,
    updateTruck,
    markReserved,
    navigate,
    showToast,
  } = useApp();

  const truck = useMemo(() => trucks.find(t => t.id === truckId) || trucks[0], [trucks, truckId]);
  const sellerProfile = useMemo(
    () => (truck ? users.find((u) => u.id === truck.user_id) || null : null),
    [users, truck]
  );
  const sellerFacebook = sanitizeSafeMediaUrl(sellerProfile?.facebook_url);
  const sellerInstagram = sanitizeSafeMediaUrl(sellerProfile?.instagram_url);
  const sellerSite = sanitizeSafeMediaUrl(sellerProfile?.empresa_url);
  const [selectedImgIndex, setSelectedImgIndex] = useState(0);
  const [fullscreenModal, setFullscreenModal] = useState(false);
  const [contactMessage, setContactMessage] = useState('');
  const [showContactModal, setShowContactModal] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [showOgModal, setShowOgModal] = useState(false);
  const [showFinancingModal, setShowFinancingModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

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
  const canEditListing = canUserEditTruck(truck, currentUser, userRole);
  const negotiationStatus = getEffectiveNegotiationStatus(truck);
  const images =
    truck.imagens && truck.imagens.length > 0
      ? truck.imagens
      : [{ id: '1', image_url: '/src/assets/images/truck_actros_white_1794670547112.jpg', principal: true, ordem: 1 }];

  const formatPrice = (val: number) => brlFormatter.format(val);

  const whatsappUrl = `https://wa.me/${truck.whatsapp}?text=${encodeURIComponent(
    `Olá! Vi seu anúncio "${truck.titulo}" no portal Caminhões à Venda e gostaria de negociar.`
  )}`;

  const handleShare = () => {
    setShowShareModal(true);
  };

  const handleSendProposal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!contactMessage.trim()) return;
    sendChatMessage(truck.id, truck.user_id, contactMessage);
    setContactMessage('');
    setShowContactModal(false);
  };

  const relatedTrucks = useMemo(
    () =>
      trucks
        .filter((t) => t.id !== truck.id && (t.marca === truck.marca || t.perfil === truck.perfil))
        .slice(0, 3),
    [trucks, truck.id, truck.marca, truck.perfil]
  );

  return (
    <div className="site-container py-6 sm:py-8 space-y-8">
      {/* Breadcrumb & Back */}
      <div className="flex items-center justify-between">
        <button
          onClick={() => navigate('/caminhoes')}
          className="flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-[#1877f2] transition"
        >
          <ArrowLeft className="w-4 h-4" /> Voltar para listagem
        </button>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={downloadingPdf}
            onClick={async () => {
              setDownloadingPdf(true);
              try {
                await generateTruckListingPdf(truck, siteSettings);
                showToast('Ficha técnica do anúncio baixada em PDF!', 'success');
              } catch {
                showToast('Não foi possível gerar o PDF do anúncio.', 'error');
              } finally {
                setDownloadingPdf(false);
              }
            }}
            className="btn-modern-cta btn-modern-cta-blue p-2.5 bg-[#1877f2] hover:bg-[#0f5fc8] disabled:opacity-60 text-white rounded-xl shadow-xs flex items-center gap-1.5 text-xs font-bold cursor-pointer whitespace-nowrap"
          >
            <FileText className="w-4 h-4" />
            <span>{downloadingPdf ? 'Gerando PDF...' : 'Baixar PDF'}</span>
          </button>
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
            onClick={() => toggleFavorite(truck.id)}
            className="btn-modern-pill p-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xs text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 flex items-center gap-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <Heart className={`w-4 h-4 ${isFavorite ? 'text-red-500 fill-red-500' : ''}`} />
            <span>{isFavorite ? 'Favoritado' : 'Favoritar'}</span>
          </button>
          <button
            type="button"
            data-testid="open-og-card-modal-btn"
            onClick={() => setShowOgModal(true)}
            className="btn-modern-pill p-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xs text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 flex items-center gap-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <ImageIcon className="w-4 h-4 text-emerald-500" />
            <span>Cartão OG</span>
          </button>
          <button
            type="button"
            onClick={handleShare}
            className="btn-modern-pill p-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xs text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 flex items-center gap-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <Share2 className="w-4 h-4 text-[#1877f2]" />
            <span>Compartilhar</span>
          </button>
          {canEditListing && (
            <div data-testid="detail-owner-actions" className="flex flex-wrap items-center gap-2">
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
          {/* Main Gallery */}
          <div className="bg-white dark:bg-slate-800 rounded-3xl p-4 border border-slate-200 dark:border-slate-700 shadow-sm space-y-4">
            <div className="relative aspect-[16/10] rounded-2xl overflow-hidden bg-slate-900 group cursor-pointer" onClick={() => setFullscreenModal(true)}>
              <OptimizedImage
                src={images[selectedImgIndex]?.image_url}
                alt={truck.titulo}
                variant="detail"
                priority
                wrapperClassName="w-full h-full"
                className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
              />
              <div className="absolute bottom-3 right-3 bg-black/70 text-white text-xs px-3 py-1.5 rounded-xl font-bold flex items-center gap-1.5">
                <Eye className="w-3.5 h-3.5" /> Clique para ampliar
              </div>
            </div>

            {/* Thumbnails */}
            <div className="flex items-center gap-3 overflow-x-auto pb-2">
              {images.map((img, idx) => (
                <button
                  key={img.id || idx}
                  type="button"
                  onClick={() => setSelectedImgIndex(idx)}
                  className={`relative w-20 h-14 rounded-xl overflow-hidden shrink-0 border-2 transition cursor-pointer ${
                    selectedImgIndex === idx ? 'border-[#1877f2] scale-105' : 'border-transparent opacity-70 hover:opacity-100'
                  }`}
                >
                  <OptimizedImage
                    src={img.image_url}
                    alt={`${truck.titulo} - foto ${idx + 1}`}
                    variant="thumb"
                    wrapperClassName="w-full h-full"
                    className="w-full h-full object-cover"
                  />
                </button>
              ))}
            </div>
          </div>

          {/* Title & Price Card */}
          <div className="bg-white dark:bg-slate-800 rounded-3xl p-6 border border-slate-200 dark:border-slate-700 shadow-sm space-y-4">
            <div className="flex flex-wrap gap-2">
              {truck.destaque && (
                <span className="bg-amber-500 text-white text-[10px] font-black px-3 py-1 rounded-full uppercase">Destaque</span>
              )}
              {truck.verificado && (
                <span className="bg-[#1877f2] text-white text-[10px] font-black px-3 py-1 rounded-full uppercase">Verificado</span>
              )}
              {truck.abaixo_fipe && (
                <span className="bg-emerald-600 text-white text-[10px] font-black px-3 py-1 rounded-full uppercase">Abaixo da FIPE</span>
              )}
              {negotiationStatus === 'reservado' && (
                <span
                  data-testid="detail-badge-reservado"
                  className="bg-amber-400 text-slate-950 text-[10px] font-black px-3 py-1 rounded-full uppercase"
                >
                  Reservado
                </span>
              )}
              {negotiationStatus === 'em_negociacao' && (
                <span className="bg-sky-400 text-slate-950 text-[10px] font-black px-3 py-1 rounded-full uppercase">
                  Em Negociação
                </span>
              )}
              {negotiationStatus === 'vendido' && (
                <span className="bg-red-600 text-white text-[10px] font-black px-3 py-1 rounded-full uppercase">
                  Vendido
                </span>
              )}
            </div>

            <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
              {truck.titulo}
            </h1>

            <div className="flex items-center justify-between flex-wrap gap-4 pt-2 border-t border-slate-100 dark:border-slate-700">
              <div>
                <span className="text-xs text-slate-400">Preço de Referência FIPE:</span>
                <div className="text-sm font-semibold text-slate-500 line-through">
                  {truck.preco_fipe ? formatPrice(truck.preco_fipe) : 'Consulte Tabela'}
                </div>
              </div>
              <div>
                <span className="text-xs text-slate-400">Preço do Anúncio:</span>
                <div className="text-2xl sm:text-3xl font-black text-[#1877f2]">
                  {formatPrice(truck.preco)}
                </div>
              </div>
            </div>
          </div>

          {/* Specifications Table */}
          <div className="bg-white dark:bg-slate-800 rounded-3xl p-6 border border-slate-200 dark:border-slate-700 shadow-sm space-y-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">Especificações Técnicas</h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-xs">
              <div className="bg-slate-50 dark:bg-slate-900/60 p-3.5 rounded-2xl space-y-1">
                <span className="text-slate-400 font-medium">Marca / Modelo</span>
                <p className="font-bold text-slate-900 dark:text-white">{truck.marca} {truck.modelo}</p>
              </div>
              <div className="bg-slate-50 dark:bg-slate-900/60 p-3.5 rounded-2xl space-y-1">
                <span className="text-slate-400 font-medium">Ano Fab/Mod</span>
                <p className="font-bold text-slate-900 dark:text-white">{truck.ano_fabricacao}/{truck.ano_modelo}</p>
              </div>
              <div className="bg-slate-50 dark:bg-slate-900/60 p-3.5 rounded-2xl space-y-1">
                <span className="text-slate-400 font-medium">Quilometragem</span>
                <p className="font-bold text-slate-900 dark:text-white">{truck.quilometragem > 0 ? `${truck.quilometragem.toLocaleString('pt-BR')} km` : 'Novo / Zero'}</p>
              </div>
              <div className="bg-slate-50 dark:bg-slate-900/60 p-3.5 rounded-2xl space-y-1">
                <span className="text-slate-400 font-medium">Carroceria</span>
                <p className="font-bold text-slate-900 dark:text-white">{truck.carroceria || 'Não informada'}</p>
              </div>
              <div className="bg-slate-50 dark:bg-slate-900/60 p-3.5 rounded-2xl space-y-1">
                <span className="text-slate-400 font-medium">Tração</span>
                <p className="font-bold text-slate-900 dark:text-white">{truck.tracao || 'Não informada'}</p>
              </div>
              <div className="bg-slate-50 dark:bg-slate-900/60 p-3.5 rounded-2xl space-y-1">
                <span className="text-slate-400 font-medium">Câmbio</span>
                <p className="font-bold text-slate-900 dark:text-white">{truck.cambio || 'Não informado'}</p>
              </div>
              <div className="bg-slate-50 dark:bg-slate-900/60 p-3.5 rounded-2xl space-y-1">
                <span className="text-slate-400 font-medium">Combustível</span>
                <p className="font-bold text-slate-900 dark:text-white">{truck.combustivel || 'Diesel'}</p>
              </div>
              <div className="bg-slate-50 dark:bg-slate-900/60 p-3.5 rounded-2xl space-y-1">
                <span className="text-slate-400 font-medium">Cor</span>
                <p className="font-bold text-slate-900 dark:text-white">{truck.cor || 'Não informada'}</p>
              </div>
              <div className="bg-slate-50 dark:bg-slate-900/60 p-3.5 rounded-2xl space-y-1">
                <span className="text-slate-400 font-medium">Localização</span>
                <p className="font-bold text-slate-900 dark:text-white">{truck.cidade}/{truck.estado}</p>
              </div>
            </div>
          </div>

          {/* Description */}
          <div className="bg-white dark:bg-slate-800 rounded-3xl p-6 border border-slate-200 dark:border-slate-700 shadow-sm space-y-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">Descrição do Vendedor</h3>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
              {truck.descricao}
            </p>
          </div>
        </div>

        {/* Right Column: Contact & Seller Box */}
        <div className="lg:col-span-1 space-y-6">
          <div className="bg-white dark:bg-slate-800 rounded-3xl p-6 border border-slate-200 dark:border-slate-700 shadow-sm space-y-6 sticky top-24">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 bg-blue-100 dark:bg-blue-950 text-[#1877f2] rounded-2xl flex items-center justify-center font-black text-lg">
                {truck.marca.substring(0, 2).toUpperCase()}
              </div>
              <div>
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">Anunciante Verificado</h4>
                <p className="text-xs text-slate-500 flex items-center gap-1">
                  <MapPin className="w-3 h-3 text-red-500" /> {truck.cidade}/{truck.estado}
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => trackWhatsApp(truck.id)}
                className="btn-modern-cta btn-modern-cta-green w-full bg-[#25d366] hover:bg-[#20ba5a] text-white py-3.5 px-4 rounded-2xl text-xs font-bold shadow-md flex items-center justify-center gap-2"
              >
                <Phone className="w-4 h-4 fill-white" /> Conversar no WhatsApp
              </a>

              <button
                type="button"
                onClick={() => setShowContactModal(true)}
                className="btn-modern-cta btn-modern-cta-blue w-full bg-[#1877f2] hover:bg-[#0f5fc8] text-white py-3.5 px-4 rounded-2xl text-xs font-bold shadow-md flex items-center justify-center gap-2 cursor-pointer"
              >
                <MessageSquare className="w-4 h-4" /> Enviar Proposta por Chat
              </button>

                <button
                type="button"
                data-testid="open-smart-share-sidebar-btn"
                onClick={() => setShowShareModal(true)}
                className="w-full bg-sky-500/10 hover:bg-sky-500/20 border border-sky-500/35 text-sky-700 dark:text-sky-300 py-3 px-4 rounded-2xl text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer transition"
              >
                <Share2 className="w-4 h-4 text-[#38bdf8]" />
                <span>Kit Redes Sociais (Foto + Legenda IA)</span>
              </button>

              {(sellerFacebook || sellerInstagram || sellerSite) && (
                <div
                  data-testid="seller-social-links"
                  className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2"
                >
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                    Canais Oficiais {sellerProfile?.empresa_nome ? `· ${sellerProfile.empresa_nome}` : 'do Anunciante'}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {sellerSite && (
                      <a
                        href={sellerSite}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-sky-300 hover:border-sky-400 transition"
                      >
                        <Globe className="w-3.5 h-3.5 text-[#38bdf8]" /> Página da Empresa
                      </a>
                    )}
                    {sellerFacebook && (
                      <a
                        href={sellerFacebook}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-blue-300 hover:border-blue-400 transition"
                      >
                        <Facebook className="w-3.5 h-3.5 text-[#1877f2]" /> Facebook
                      </a>
                    )}
                    {sellerInstagram && (
                      <a
                        href={sellerInstagram}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-pink-300 hover:border-pink-400 transition"
                      >
                        <Instagram className="w-3.5 h-3.5 text-pink-400" /> Instagram
                      </a>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="bg-slate-50 dark:bg-slate-900/60 p-4 rounded-2xl border border-slate-100 dark:border-slate-800 space-y-2 text-xs text-slate-500">
              <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300 font-semibold">
                <ShieldCheck className="w-4 h-4 text-[#1877f2]" /> Dicas de Segurança
              </div>
              <p className="leading-relaxed">
                Nunca pague nenhum valor antecipado antes de vistoriar o veículo pessoalmente. A plataforma conecta as partes e não garante a negociação financeira.
              </p>
            </div>

            <div className="flex justify-between text-[11px] text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-700">
              <span className="flex items-center gap-1"><Eye className="w-3.5 h-3.5" /> {truck.views} visualizações</span>
              <span>ID: {truck.id}</span>
            </div>
          </div>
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

      {/* Fullscreen Gallery Modal */}
      {fullscreenModal && (
        <div className="fixed inset-0 z-50 bg-black/95 flex flex-col justify-between p-6">
          <div className="flex justify-between items-center text-white">
            <span className="text-xs font-semibold">{truck.titulo} ({selectedImgIndex + 1}/{images.length})</span>
            <button
              onClick={() => setFullscreenModal(false)}
              className="bg-white/10 hover:bg-white/20 text-white px-4 py-2 rounded-xl text-xs font-bold"
            >
              Fechar [ESC]
            </button>
          </div>
          <div className="flex-1 flex items-center justify-center p-4">
            <img src={images[selectedImgIndex]?.image_url} alt="" className="max-h-[80vh] max-w-full object-contain rounded-xl" />
          </div>
        </div>
      )}

      {/* Chat Proposal Modal */}
      {showContactModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-800 p-6 rounded-3xl max-w-md w-full space-y-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">Enviar Proposta / Mensagem</h3>
            <p className="text-xs text-slate-500">O vendedor receberá sua mensagem instantaneamente no painel.</p>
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
      {showShareModal && (
        <SmartShareModal
          truck={truck}
          siteSettings={siteSettings}
          initialPhotoUrl={images[selectedImgIndex]?.image_url}
          onClose={() => setShowShareModal(false)}
          onNotify={(msg, type = 'info') => showToast(msg, type)}
        />
      )}

      {/* Dynamic Open Graph 1200x630 Card Modal */}
      {showOgModal && (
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
            <TruckOpenGraphCardGenerator
              trucks={[truck]}
              sitePhone={siteSettings.phone}
              siteName="Caminhões à Venda"
              embedded
              onNotify={(msg, type = 'info') => showToast(msg, type)}
            />
          </div>
        </div>
      )}

      {/* Heavy-Vehicle Financing Simulator Modal */}
      {showFinancingModal && (
        <FinancingSimulatorModal
          trucks={[truck]}
          initialTruckId={truck.id}
          sitePhone={siteSettings.phone}
          onClose={() => setShowFinancingModal(false)}
          onNotify={(msg, type = 'info') => showToast(msg, type)}
        />
      )}

      {/* Owner / Admin Edit Truck Modal */}
      {canEditListing && showEditModal && (
        <EditTruckModal
          truck={truck}
          allowAdminFlags={userRole === 'admin'}
          onSave={updateTruck}
          onClose={() => setShowEditModal(false)}
        />
      )}
    </div>
  );
};
