import React, { memo } from 'react';
import {
  MapPin,
  ShieldCheck,
  Phone,
  MessageSquare,
  Share2,
  Eye,
  Globe,
  Facebook,
  Instagram,
  Bell,
  BellRing,
  TrendingDown,
} from 'lucide-react';
import type { TruckItem, UserProfile } from '../types';
import { ListingImageGallery } from './ListingImageGallery';
import { sanitizeSafeMediaUrl } from '../utils/supabaseProfileMapper';
import { getEffectiveNegotiationStatus } from '../utils/truckEdit';
import type { TruckPriceMonitorSummary } from '../utils/priceAlerts';
import { buildTruckSpecCells } from '../utils/mobileDetailSummary';

const brlFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  maximumFractionDigits: 0,
});

export function formatDetailPriceBrl(val: number): string {
  if (!Number.isFinite(val) || val <= 0) {
    return 'Valor a consultar';
  }
  return brlFormatter.format(val);
}

export const DetailTitlePriceCard: React.FC<{
  truck: TruckItem;
  priceMonitor?: TruckPriceMonitorSummary;
}> = memo(({ truck, priceMonitor }) => {
  const negotiationStatus = getEffectiveNegotiationStatus(truck);

  return (
    <div className="bg-white dark:bg-slate-800 rounded-3xl p-6 border border-slate-200 dark:border-slate-700 shadow-sm space-y-4">
      <div className="flex flex-wrap gap-2">
        {truck.destaque && (
          <span className="bg-amber-500 text-white text-[10px] font-black px-3 py-1 rounded-full uppercase">
            Destaque
          </span>
        )}
        {truck.verificado && (
          <span
            title="Cadastro conferido editorialmente pela plataforma. Não substitui vistoria mecânica ou documental presencial."
            className="bg-[#1877f2] text-white text-[10px] font-black px-3 py-1 rounded-full uppercase"
          >
            Cadastro Conferido
          </span>
        )}
        {truck.abaixo_fipe && (
          <span className="bg-emerald-600 text-white text-[10px] font-black px-3 py-1 rounded-full uppercase">
            Abaixo da FIPE
          </span>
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
        {truck.perfil === 'pecas' && !truck.preco_fipe ? (
          <div>
            <span className="text-xs text-slate-400">Categoria</span>
            <div className="text-sm font-semibold text-slate-600 dark:text-slate-300">
              {truck.carroceria || 'Peças e Acessórios'}
            </div>
          </div>
        ) : (
          <div>
            <span className="text-xs text-slate-400">Tabela FIPE</span>
            <div className="text-sm font-semibold text-slate-500 line-through">
              {truck.preco_fipe ? formatDetailPriceBrl(truck.preco_fipe) : 'Sob consulta'}
            </div>
          </div>
        )}
        <div>
          <span className="text-xs text-slate-400">Preço</span>
          <div className="text-2xl sm:text-3xl font-black text-[#1877f2]">
            {formatDetailPriceBrl(truck.preco)}
          </div>
          {priceMonitor?.isWatched && priceMonitor.totalSavingsFromBaseline > 0 && (
            <div className="mt-1 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-500/20 border border-emerald-300 dark:border-emerald-400/50 text-emerald-700 dark:text-emerald-200 text-[11px] font-extrabold">
              <TrendingDown className="w-3.5 h-3.5" />
              <span>
                Baixou {formatDetailPriceBrl(priceMonitor.totalSavingsFromBaseline)} (-{priceMonitor.totalSavingsPercentFromBaseline}%)
              </span>
            </div>
          )}
          {priceMonitor?.isWatched && priceMonitor.totalSavingsFromBaseline === 0 && priceMonitor.watch && (
            <div className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-400/40 text-amber-800 dark:text-amber-200 text-[11px] font-bold">
              <BellRing className="w-3 h-3" />
              <span>Monitorado em {formatDetailPriceBrl(priceMonitor.watch.baseline_preco)}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
});

DetailTitlePriceCard.displayName = 'DetailTitlePriceCard';

export const DetailSpecificationsCard: React.FC<{ truck: TruckItem }> = memo(({ truck }) => {
  const { specCells, hasUsageMetric, isHourMeterCategory, isPartsCategory } =
    buildTruckSpecCells(truck);

  return (
    <div className="bg-white dark:bg-slate-800 rounded-2xl p-6 border border-slate-200 dark:border-slate-700 shadow-sm space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-bold text-slate-900 dark:text-white">Especificações Técnicas</h3>
        {!hasUsageMetric && !isPartsCategory && (
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            {isHourMeterCategory
              ? 'Horímetro sob consulta'
              : 'Quilometragem sob consulta'}
          </span>
        )}
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5 text-xs">
        {specCells.map((cell) => (
          <div key={cell.label} className="bg-slate-50 dark:bg-slate-900/60 p-3.5 rounded-xl space-y-1">
            <span className="text-slate-400 font-medium">{cell.label}</span>
            <p className="font-bold text-slate-900 dark:text-white">{cell.value}</p>
          </div>
        ))}
      </div>
    </div>
  );
});

DetailSpecificationsCard.displayName = 'DetailSpecificationsCard';

export const DetailSellerDescriptionCard: React.FC<{ descricao: string }> = memo(
  ({ descricao }) => (
    <div className="bg-white dark:bg-slate-800 rounded-2xl p-6 border border-slate-200 dark:border-slate-700 shadow-sm space-y-3">
      <h3 className="text-base font-bold text-slate-900 dark:text-white">Descrição</h3>
      <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
        {descricao}
      </p>
    </div>
  )
);

DetailSellerDescriptionCard.displayName = 'DetailSellerDescriptionCard';

export interface DetailSellerSidebarProps {
  truck: TruckItem;
  sellerProfile: UserProfile | null;
  whatsappUrl: string;
  canUseMarketingTools?: boolean;
  isAuthenticated?: boolean;
  isPriceWatched?: boolean;
  onTogglePriceWatch?: () => void;
  onTrackWhatsApp?: () => void;
  onOpenContact?: () => void;
  onOpenShare?: () => void;
}

export const DetailSellerSidebar: React.FC<DetailSellerSidebarProps> = memo(
  ({
    truck,
    sellerProfile,
    whatsappUrl,
    isAuthenticated = false,
    onTrackWhatsApp,
    onOpenContact,
  }) => {
    const sellerFacebook = sanitizeSafeMediaUrl(sellerProfile?.facebook_url);
    const sellerInstagram = sanitizeSafeMediaUrl(sellerProfile?.instagram_url);
    const sellerSite = sanitizeSafeMediaUrl(sellerProfile?.empresa_url);

    return (
      <div className="bg-white dark:bg-slate-800 rounded-2xl p-6 border border-slate-200 dark:border-slate-700 shadow-sm space-y-5 sticky top-24">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 bg-blue-100 dark:bg-blue-950 text-[#1877f2] rounded-xl flex items-center justify-center font-black text-base shrink-0">
            {truck.marca.substring(0, 2).toUpperCase()}
          </div>
          <div className="min-w-0">
            <h4 className="text-sm font-bold text-slate-900 dark:text-white truncate">
              {sellerProfile?.empresa_nome || sellerProfile?.nome || 'Anunciante'}
            </h4>
            <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
              <MapPin className="w-3 h-3 text-red-500" /> {truck.cidade}/{truck.estado}
              {truck.verificado && (
                <span className="inline-flex items-center gap-0.5 text-[#1877f2] dark:text-[#38bdf8] font-semibold ml-1">
                  · <ShieldCheck className="w-3 h-3" /> Conferido
                </span>
              )}
            </p>
          </div>
        </div>

        <div className="space-y-2.5">
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onTrackWhatsApp}
            className="btn-ui btn-ui-success btn-ui-lg w-full"
          >
            <Phone className="w-4 h-4 fill-white" />
            <span>Conversar no WhatsApp</span>
          </a>

          <button
            type="button"
            onClick={onOpenContact}
            className="btn-ui btn-ui-primary btn-ui-lg w-full"
          >
            <MessageSquare className="w-4 h-4" />
            <span>{isAuthenticated ? 'Enviar Mensagem no Chat' : 'Enviar Proposta'}</span>
          </button>

          {(sellerFacebook || sellerInstagram || sellerSite) && (
            <div
              data-testid="seller-social-links"
              className="pt-3 border-t border-slate-100 dark:border-slate-700 space-y-2"
            >
              <div className="text-[11px] font-bold text-slate-400">
                Canais do anunciante
              </div>
              <div className="flex flex-wrap gap-2">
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
            </div>
          )}
        </div>

        <div className="flex justify-between text-[11px] text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-700">
          <span className="flex items-center gap-1">
            <Eye className="w-3.5 h-3.5" /> {truck.views} visualizações
          </span>
          <span>ID: {truck.id}</span>
        </div>
      </div>
    );
  }
);

DetailSellerSidebar.displayName = 'DetailSellerSidebar';

/**
 * Pure side-effect-free pre-render view of the critical Truck Detail sections.
 * Mounted offscreen inside Suspense during browser idle windows so gallery normalization,
 * primary hero image decode cache, specs, and seller card trees are already instantiated
 * before the user clicks from listing to detail.
 */
export const DetailCriticalPrerenderView: React.FC<{
  truck: TruckItem;
  sellerProfile: UserProfile | null;
  canUseMarketingTools: boolean;
}> = memo(({ truck, sellerProfile, canUseMarketingTools }) => {
  const images =
    truck.imagens && truck.imagens.length > 0
      ? truck.imagens
      : [
          {
            id: '1',
            image_url: '/src/assets/images/truck_actros_white_1794670547112.jpg',
            principal: true,
            ordem: 1,
          },
        ];

  return (
    <div className="site-container py-6 space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-6">
          <ListingImageGallery images={images} title={truck.titulo} />
          <DetailTitlePriceCard truck={truck} />
          <DetailSpecificationsCard truck={truck} />
          <DetailSellerDescriptionCard descricao={truck.descricao} />
        </div>
        <div className="lg:col-span-1 space-y-6">
          <DetailSellerSidebar
            truck={truck}
            sellerProfile={sellerProfile}
            whatsappUrl={`https://wa.me/${truck.whatsapp}`}
            canUseMarketingTools={canUseMarketingTools}
          />
        </div>
      </div>
    </div>
  );
});

DetailCriticalPrerenderView.displayName = 'DetailCriticalPrerenderView';
