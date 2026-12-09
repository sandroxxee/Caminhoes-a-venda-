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

const brlFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  maximumFractionDigits: 0,
});

export function formatDetailPriceBrl(val: number): string {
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
        <div>
          <span className="text-xs text-slate-400">Preço de Referência FIPE:</span>
          <div className="text-sm font-semibold text-slate-500 line-through">
            {truck.preco_fipe ? formatDetailPriceBrl(truck.preco_fipe) : 'Consulte Tabela'}
          </div>
        </div>
        <div>
          <span className="text-xs text-slate-400">Preço Informado pelo Anunciante:</span>
          <div className="text-2xl sm:text-3xl font-black text-[#1877f2]">
            {formatDetailPriceBrl(truck.preco)}
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            Disponibilidade e condições sujeitas à confirmação com o anunciante.
          </p>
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

const CATEGORY_DISPLAY_LABELS: Record<string, string> = {
  caminhoes: 'Caminhões',
  carretas: 'Carretas',
  implementos: 'Implementos',
  maquinas: 'Máquinas Pesadas',
  agricola: 'Agrícola',
  onibus: 'Ônibus',
  utilitarios: 'Utilitários',
  pecas: 'Peças',
  acessorios: 'Acessórios',
};

export const DetailSpecificationsCard: React.FC<{ truck: TruckItem }> = memo(({ truck }) => {
  const cleanVal = (v?: string | null) => {
    if (!v || typeof v !== 'string') return '';
    const t = v.trim();
    if (/^(n[aã]o\s+informad[oa]|sem\s+informa[cç][aã]o|novo\s*\/\s*zero|-|n\/a)$/i.test(t)) {
      return '';
    }
    return t;
  };

  const brandModel = `${cleanVal(truck.marca)} ${cleanVal(truck.modelo)}`.trim();
  const categoryLabel = truck.perfil ? CATEGORY_DISPLAY_LABELS[truck.perfil] || cleanVal(truck.perfil) : '';
  const isHourMeterCategory = truck.perfil === 'maquinas' || truck.perfil === 'agricola';
  const isPartsCategory = truck.perfil === 'pecas';
  const hasUsageMetric = Number.isFinite(truck.quilometragem) && truck.quilometragem > 0;
  const carroceria = cleanVal(truck.carroceria);
  const tracao = cleanVal(truck.tracao);
  const cambio = cleanVal(truck.cambio);
  const motor = cleanVal(truck.motor);
  const combustivel = cleanVal(truck.combustivel);
  const cor = cleanVal(truck.cor);
  const localizacao = [cleanVal(truck.cidade), cleanVal(truck.estado)].filter(Boolean).join('/');

  const specCells: Array<{ label: string; value: string }> = [
    brandModel ? { label: 'Marca / Modelo', value: brandModel } : null,
    categoryLabel ? { label: 'Categoria', value: categoryLabel } : null,
    truck.ano_fabricacao || truck.ano_modelo
      ? {
          label: 'Ano Fab/Mod',
          value: `${truck.ano_fabricacao || truck.ano_modelo}/${truck.ano_modelo || truck.ano_fabricacao}`,
        }
      : null,
    hasUsageMetric
      ? {
          label: isHourMeterCategory ? 'Horímetro' : 'Quilometragem',
          value: `${Math.round(truck.quilometragem).toLocaleString('pt-BR')} ${isHourMeterCategory ? 'h' : 'km'}`,
        }
      : null,
    carroceria ? { label: isPartsCategory ? 'Tipo / Aplicação' : 'Carroceria', value: carroceria } : null,
    tracao && !(isPartsCategory && tracao.toLowerCase() === 'não se aplica')
      ? { label: isPartsCategory ? 'Procedência / Condição' : 'Tração', value: tracao }
      : null,
    cambio ? { label: 'Transmissão / Câmbio', value: cambio } : null,
    motor ? { label: 'Potência / Motor', value: motor } : null,
    combustivel ? { label: 'Combustível', value: combustivel } : null,
    cor ? { label: 'Cor', value: cor } : null,
    localizacao ? { label: 'Localização', value: localizacao } : null,
  ].filter((item): item is { label: string; value: string } => item !== null);

  return (
    <div className="bg-white dark:bg-slate-800 rounded-3xl p-6 border border-slate-200 dark:border-slate-700 shadow-sm space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-bold text-slate-900 dark:text-white">Especificações Técnicas</h3>
        {!hasUsageMetric && !isPartsCategory && (
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            {isHourMeterCategory
              ? 'Horímetro sob consulta com o anunciante'
              : 'Quilometragem sob consulta com o anunciante'}
          </span>
        )}
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-xs">
        {specCells.map((cell) => (
          <div key={cell.label} className="bg-slate-50 dark:bg-slate-900/60 p-3.5 rounded-2xl space-y-1">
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
    <div className="bg-white dark:bg-slate-800 rounded-3xl p-6 border border-slate-200 dark:border-slate-700 shadow-sm space-y-4">
      <div className="space-y-1">
        <h3 className="text-base font-bold text-slate-900 dark:text-white">Descrição Fornecida pelo Anunciante</h3>
        <p className="text-[11px] text-slate-500 dark:text-slate-400">
          Informações, fotografias, preços e características fornecidos pelo anunciante independente.
        </p>
      </div>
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
  canUseMarketingTools: boolean;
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
    canUseMarketingTools,
    isPriceWatched = false,
    onTogglePriceWatch,
    onTrackWhatsApp,
    onOpenContact,
    onOpenShare,
  }) => {
    const sellerFacebook = sanitizeSafeMediaUrl(sellerProfile?.facebook_url);
    const sellerInstagram = sanitizeSafeMediaUrl(sellerProfile?.instagram_url);
    const sellerSite = sanitizeSafeMediaUrl(sellerProfile?.empresa_url);

    return (
      <div className="bg-white dark:bg-slate-800 rounded-3xl p-6 border border-slate-200 dark:border-slate-700 shadow-sm space-y-6 sticky top-24">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 bg-blue-100 dark:bg-blue-950 text-[#1877f2] rounded-2xl flex items-center justify-center font-black text-lg">
            {truck.marca.substring(0, 2).toUpperCase()}
          </div>
          <div className="min-w-0">
            <h4 className="text-sm font-bold text-slate-900 dark:text-white truncate">
              {sellerProfile?.empresa_nome || sellerProfile?.nome || 'Anunciante Independente'}
            </h4>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Anúncio publicado por terceiro{truck.verificado ? ' · Cadastro conferido' : ''}
            </p>
            <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
              <MapPin className="w-3 h-3 text-red-500" /> {truck.cidade}/{truck.estado}
            </p>
          </div>
        </div>

        <div className="space-y-3">
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onTrackWhatsApp}
            className="btn-modern-cta btn-modern-cta-green w-full bg-[#25d366] hover:bg-[#20ba5a] text-white py-3.5 px-4 rounded-2xl text-xs font-bold shadow-md flex items-center justify-center gap-2"
          >
            <Phone className="w-4 h-4 fill-white" /> Conversar no WhatsApp
          </a>

          <button
            type="button"
            onClick={onOpenContact}
            className="btn-modern-cta btn-modern-cta-blue w-full bg-[#1877f2] hover:bg-[#0f5fc8] text-white py-3.5 px-4 rounded-2xl text-xs font-bold shadow-md flex items-center justify-center gap-2 cursor-pointer"
          >
            <MessageSquare className="w-4 h-4" /> Enviar Proposta por Chat
          </button>

          {onTogglePriceWatch && (
            <button
              type="button"
              data-testid="sidebar-monitor-price-btn"
              aria-pressed={isPriceWatched}
              onClick={onTogglePriceWatch}
              className={`w-full py-3 px-4 rounded-2xl text-xs font-extrabold border flex items-center justify-center gap-2 cursor-pointer transition ${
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
          )}

          {canUseMarketingTools && (
            <button
              type="button"
              data-testid="open-smart-share-sidebar-btn"
              onClick={onOpenShare}
              className="w-full bg-sky-500/10 hover:bg-sky-500/20 border border-sky-500/35 text-sky-700 dark:text-sky-300 py-3 px-4 rounded-2xl text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer transition"
            >
              <Share2 className="w-4 h-4 text-[#38bdf8]" />
              <span>Kit Redes Sociais (Foto + Legenda IA)</span>
            </button>
          )}

          {(sellerFacebook || sellerInstagram || sellerSite) && (
            <div
              data-testid="seller-social-links"
              className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2"
            >
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                Canais Oficiais{' '}
                {sellerProfile?.empresa_nome
                  ? `· ${sellerProfile.empresa_nome}`
                  : 'do Anunciante'}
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

        <div className="bg-slate-50 dark:bg-slate-900/60 p-4 rounded-2xl border border-slate-100 dark:border-slate-800 space-y-2 text-[11px] text-slate-600 dark:text-slate-300">
          <div className="flex items-center gap-2 text-slate-800 dark:text-slate-200 font-bold text-xs">
            <ShieldCheck className="w-4 h-4 text-[#1877f2]" /> Aviso de Responsabilidade e Segurança
          </div>
          <p className="leading-relaxed">
            Anúncio publicado por anunciante independente. Informações, fotos, preços e características são fornecidos pelo anunciante. Verifique pessoalmente o estado do veículo, documentação, procedência e disponibilidade, e trate negociação e pagamento diretamente com as partes responsáveis pela comercialização. A plataforma atua na divulgação dos anúncios e na aproximação entre interessados.
          </p>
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
