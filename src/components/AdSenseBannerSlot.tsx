import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, ExternalLink, MessageCircle, Sparkles } from 'lucide-react';
import type {
  AdSenseSettings,
  AdSenseSlotConfig,
  AdTargetingContext,
  DirectSponsorBanner,
} from '../types';
import {
  DIRECT_SPONSOR_CATEGORY_OPTIONS,
  VEHICLE_CATEGORY_TARGETING_OPTIONS,
  canRenderSlot,
  classifyDestinationUrl,
  isValidAdSlotId,
  isValidPublisherId,
  isVipAdFreeProtected,
  isWhatsAppGroupUrl,
  isWhatsAppUrl,
  selectDirectSponsorForSlot,
} from '../utils/adSenseSlots';
import {
  COOKIE_CONSENT_EVENT,
  ensureAdSenseScriptLoaded,
  hasCookieConsentAccepted,
  pushAdSenseUnit,
} from '../utils/adSenseLoader';
import { trackDirectSponsorEventApi } from '../services/broadcastService';
import { useNavigateActions } from '../context/AppContext';

interface AdSenseBannerSlotProps {
  slot: AdSenseSlotConfig;
  settings: AdSenseSettings;
  occurrenceIndex?: number;
  targeting?: AdTargetingContext;
  className?: string;
}

const VEHICLE_CATEGORY_LABEL_MAP = new Map(
  VEHICLE_CATEGORY_TARGETING_OPTIONS.map((opt) => [opt.id, opt.label])
);

const FORMAT_MIN_HEIGHT: Record<AdSenseSlotConfig['formato'], string> = {
  auto: 'min-h-[112px]',
  fluid: 'min-h-[120px]',
  horizontal: 'min-h-[96px]',
  rectangle: 'min-h-[250px]',
};

const CATEGORY_LABEL_MAP = new Map(
  DIRECT_SPONSOR_CATEGORY_OPTIONS.map((opt) => [opt.id, opt.label])
);

const SPONSOR_THEME_STYLES: Record<
  DirectSponsorBanner['temaCor'],
  {
    wrapper: string;
    eyebrow: string;
    title: string;
    subtitle: string;
    cta: string;
  }
> = {
  azul: {
    wrapper:
      'bg-gradient-to-r from-[#0a1c42] via-[#0e2a62] to-[#123d8a] border-blue-400/35 text-white',
    eyebrow: 'text-[#7dd3fc]',
    title: 'text-white',
    subtitle: 'text-blue-100/90',
    cta: 'bg-white text-[#0e2a62] hover:bg-blue-50',
  },
  verde: {
    wrapper:
      'bg-gradient-to-r from-[#062d20] via-[#0b4733] to-[#116448] border-emerald-400/35 text-white',
    eyebrow: 'text-emerald-300',
    title: 'text-white',
    subtitle: 'text-emerald-100/90',
    cta: 'bg-white text-[#0b4733] hover:bg-emerald-50',
  },
  dourado: {
    wrapper:
      'bg-gradient-to-r from-[#3a2605] via-[#593a09] to-[#7c510d] border-amber-400/40 text-white',
    eyebrow: 'text-amber-300',
    title: 'text-white',
    subtitle: 'text-amber-100/90',
    cta: 'bg-amber-300 text-slate-950 hover:bg-amber-200',
  },
  escuro: {
    wrapper:
      'bg-gradient-to-r from-slate-950 via-slate-900 to-slate-800 border-slate-600/45 text-white',
    eyebrow: 'text-sky-300',
    title: 'text-white',
    subtitle: 'text-slate-300',
    cta: 'bg-[#1877f2] text-white hover:bg-[#0f5fc8]',
  },
};

function isSafeHref(url: string): boolean {
  const trimmed = (url || '').trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return true;
  return /^https?:\/\//i.test(trimmed);
}

export const AdSenseBannerSlot: React.FC<AdSenseBannerSlotProps> = ({
  slot,
  settings,
  occurrenceIndex = 1,
  targeting,
  className = '',
}) => {
  const { navigate } = useNavigateActions();
  const containerRef = useRef<HTMLElement | null>(null);
  const insRef = useRef<HTMLModElement | null>(null);
  const trackedImpressionsRef = useRef<Set<string>>(new Set());

  const [adStatus, setAdStatus] = useState<'loading' | 'filled' | 'unfilled' | 'blocked'>('loading');
  const [cookieConsented, setCookieConsented] = useState<boolean>(() => hasCookieConsentAccepted());
  const [isNearViewport, setIsNearViewport] = useState<boolean>(
    () => typeof IntersectionObserver === 'undefined'
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncConsent = () => setCookieConsented(hasCookieConsentAccepted());
    window.addEventListener(COOKIE_CONSENT_EVENT, syncConsent);
    window.addEventListener('storage', syncConsent);
    return () => {
      window.removeEventListener(COOKIE_CONSENT_EVENT, syncConsent);
      window.removeEventListener('storage', syncConsent);
    };
  }, []);

  const vipBlocked = isVipAdFreeProtected(settings, targeting);
  const eligible = !vipBlocked && canRenderSlot(slot, settings, targeting);
  const hasLiveIds = isValidPublisherId(settings.publisherId) && isValidAdSlotId(slot.slotId);
  const consentBlocked = settings.respeitarCookies && !cookieConsented;

  const prioritySponsor = useMemo(
    () =>
      eligible
        ? selectDirectSponsorForSlot(
            settings,
            slot.placement,
            occurrenceIndex,
            'priority_direct',
            new Date(),
            targeting
          )
        : null,
    [eligible, settings, slot.placement, occurrenceIndex, targeting]
  );

  const fallbackSponsor = useMemo(
    () =>
      eligible
        ? selectDirectSponsorForSlot(
            settings,
            slot.placement,
            occurrenceIndex,
            'fallback_only',
            new Date(),
            targeting
          )
        : null,
    [eligible, settings, slot.placement, occurrenceIndex, targeting]
  );

  const shouldLoadLiveAd = !prioritySponsor && eligible && hasLiveIds && !consentBlocked;

  const activeDirectSponsor: DirectSponsorBanner | null = useMemo(() => {
    if (!eligible) return null;
    if (prioritySponsor) return prioritySponsor;
    if (
      fallbackSponsor &&
      (!hasLiveIds || consentBlocked || adStatus === 'blocked' || adStatus === 'unfilled')
    ) {
      return fallbackSponsor;
    }
    return null;
  }, [eligible, prioritySponsor, fallbackSponsor, hasLiveIds, consentBlocked, adStatus]);

  // Observe proximity to viewport for lazy AdSense loading and accurate direct sponsor impressions
  useEffect(() => {
    if ((!shouldLoadLiveAd && !activeDirectSponsor) || isNearViewport) return;
    const node = containerRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setIsNearViewport(true);
      return;
    }

    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setIsNearViewport(true);
          io.disconnect();
        }
      },
      { rootMargin: '250px 0px', threshold: 0.01 }
    );
    io.observe(node);
    return () => io.disconnect();
  }, [shouldLoadLiveAd, activeDirectSponsor, isNearViewport]);

  // Load Google AdSense asynchronously and detect blocked/unfilled responses (including silent AdBlock)
  useEffect(() => {
    if (!shouldLoadLiveAd || !isNearViewport) return;

    let active = true;
    let fillTimer: number | null = null;
    setAdStatus('loading');
    const insEl = insRef.current;

    void ensureAdSenseScriptLoaded(settings.publisherId).then((scriptStatus) => {
      if (!active) return;
      if (scriptStatus === 'error') {
        setAdStatus('blocked');
        return;
      }
      pushAdSenseUnit(insEl);

      // Guard against silent AdBlock extensions or empty inventory that never emit data-ad-status
      if (typeof window !== 'undefined') {
        fillTimer = window.setTimeout(() => {
          if (!active || !insEl) return;
          const attrStatus = insEl.getAttribute('data-ad-status');
          if (attrStatus === 'filled') {
            setAdStatus('filled');
            return;
          }
          if (attrStatus === 'unfilled' || insEl.offsetHeight < 20) {
            setAdStatus('unfilled');
          }
        }, 3500);
      }
    });

    if (!insEl || typeof MutationObserver === 'undefined') {
      return () => {
        active = false;
        if (fillTimer !== null) window.clearTimeout(fillTimer);
      };
    }

    const observer = new MutationObserver(() => {
      const status = insEl.getAttribute('data-ad-status');
      if (status === 'filled') {
        if (fillTimer !== null) window.clearTimeout(fillTimer);
        setAdStatus('filled');
      } else if (status === 'unfilled') {
        if (fillTimer !== null) window.clearTimeout(fillTimer);
        setAdStatus('unfilled');
      }
    });

    observer.observe(insEl, {
      attributes: true,
      attributeFilter: ['data-ad-status', 'data-adsbygoogle-status'],
    });

    return () => {
      active = false;
      if (fillTimer !== null) window.clearTimeout(fillTimer);
      observer.disconnect();
    };
  }, [
    shouldLoadLiveAd,
    isNearViewport,
    settings.publisherId,
    slot.slotId,
    slot.formato,
    slot.layoutKey,
    occurrenceIndex,
  ]);

  // Track real direct sponsor impression once per (sponsorId, occurrence) when near viewport
  useEffect(() => {
    if (!activeDirectSponsor || !isNearViewport) return;
    const key = `${activeDirectSponsor.id}:${occurrenceIndex}`;
    if (trackedImpressionsRef.current.has(key)) return;
    trackedImpressionsRef.current.add(key);
    void trackDirectSponsorEventApi(activeDirectSponsor.id, 'impression');
  }, [activeDirectSponsor, occurrenceIndex, isNearViewport]);

  if (!eligible) return null;

  // In production mode (preview off), collapse cleanly if ad was unfilled/blocked AND no direct sponsor fallback exists
  if (
    !settings.modoPreviewAdmin &&
    !activeDirectSponsor &&
    (adStatus === 'unfilled' || adStatus === 'blocked' || consentBlocked)
  ) {
    return null;
  }

  const showPreviewSurface =
    !activeDirectSponsor && settings.modoPreviewAdmin && (!hasLiveIds || adStatus !== 'filled');

  const sponsorTheme = activeDirectSponsor
    ? SPONSOR_THEME_STYLES[activeDirectSponsor.temaCor] || SPONSOR_THEME_STYLES.azul
    : null;
  const sponsorIsInternal = activeDirectSponsor
    ? activeDirectSponsor.destinoUrl.startsWith('/') && !activeDirectSponsor.destinoUrl.startsWith('//')
    : false;
  const sponsorSafeHref =
    activeDirectSponsor && isSafeHref(activeDirectSponsor.destinoUrl)
      ? activeDirectSponsor.destinoUrl
      : '#';

  const linkClassification = activeDirectSponsor
    ? classifyDestinationUrl(activeDirectSponsor.destinoUrl)
    : 'none';
  const isWhatsApp =
    linkClassification === 'whatsapp_group' || linkClassification === 'whatsapp_direct';
  const isWhatsAppGroup = linkClassification === 'whatsapp_group';

  const handleSponsorClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (!activeDirectSponsor) return;
    void trackDirectSponsorEventApi(activeDirectSponsor.id, 'click');
    if (sponsorIsInternal && sponsorSafeHref !== '#') {
      e.preventDefault();
      navigate(sponsorSafeHref);
    }
  };

  return (
    <aside
      ref={containerRef}
      aria-label={
        activeDirectSponsor
          ? `${slot.rotuloPatrocinado || 'Publicidade'} — ${activeDirectSponsor.nomeAnunciante}`
          : `${slot.rotuloPatrocinado || 'Publicidade'} — ${slot.nome}`
      }
      data-testid={`adsense-slot-${slot.id}-${occurrenceIndex}`}
      data-adsense-placement={slot.placement}
      data-adsense-source={activeDirectSponsor ? 'direct-sponsor' : 'adsense'}
      className={`w-full rounded-2xl border border-slate-200 dark:border-blue-500/25 bg-slate-50/90 dark:bg-[#081229] px-4 py-3 transition-colors ${className}`}
    >
      <div className="flex items-center justify-between gap-2 mb-2 text-[11px] font-medium text-slate-500 dark:text-slate-400">
        <span>
          {activeDirectSponsor
            ? `${slot.rotuloPatrocinado || 'Publicidade'} · ${activeDirectSponsor.nomeAnunciante}`
            : slot.rotuloPatrocinado || 'Publicidade'}
        </span>
        {settings.modoPreviewAdmin && (
          <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {activeDirectSponsor
              ? `${activeDirectSponsor.tipoConteudo === 'apenas_imagem' ? 'Banner Imagem' : activeDirectSponsor.modoExibicao === 'priority_direct' ? 'Patrocinador Direto' : 'Fallback AdSense'} · ${slot.nome}`
              : `${slot.nome} · ${slot.formato}${slot.slotId ? ` · #${slot.slotId}` : ' · sem slot ID'}`}
            {targeting?.categoria && targeting.categoria !== 'todos'
              ? ` · ${VEHICLE_CATEGORY_LABEL_MAP.get(targeting.categoria) || targeting.categoria}`
              : ''}
          </span>
        )}
      </div>

      <div className={`relative w-full overflow-hidden rounded-xl ${FORMAT_MIN_HEIGHT[slot.formato]}`}>
        {shouldLoadLiveAd && !activeDirectSponsor && (
          <ins
            ref={insRef}
            className={`adsbygoogle block w-full text-center ${
              showPreviewSurface ? 'absolute inset-0 opacity-0 pointer-events-none' : ''
            }`}
            data-ad-client={settings.publisherId}
            data-ad-slot={slot.slotId}
            data-ad-format={slot.formato}
            {...(slot.formato === 'fluid' && slot.layoutKey
              ? { 'data-ad-layout-key': slot.layoutKey }
              : {})}
            data-full-width-responsive={slot.fullWidthResponsive ? 'true' : 'false'}
            {...(settings.modoPreviewAdmin ? { 'data-adtest': 'on' } : {})}
          />
        )}

        {activeDirectSponsor && (
          activeDirectSponsor.tipoConteudo === 'apenas_imagem' && activeDirectSponsor.imagemUrl ? (
            sponsorSafeHref && sponsorSafeHref !== '#' ? (
              <a
                href={sponsorSafeHref}
                target={sponsorIsInternal ? undefined : '_blank'}
                rel={sponsorIsInternal ? undefined : 'noopener noreferrer sponsored'}
                onClick={handleSponsorClick}
                data-testid={`direct-sponsor-banner-${activeDirectSponsor.id}`}
                className="group relative block w-full overflow-hidden rounded-xl border border-slate-200 dark:border-blue-500/30 bg-black/10 shadow-xs hover:shadow-md transition-all duration-200 cursor-pointer"
              >
                <img
                  src={activeDirectSponsor.imagemUrl}
                  alt={activeDirectSponsor.titulo || activeDirectSponsor.nomeAnunciante}
                  loading="lazy"
                  className="w-full h-auto max-h-[380px] object-cover sm:object-contain mx-auto group-hover:scale-[1.01] transition-transform duration-300"
                />
                {isWhatsApp && (
                  <div className="absolute bottom-3 right-3 bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-1.5 rounded-full text-xs font-black shadow-lg flex items-center gap-1.5 backdrop-blur-xs transition-transform group-hover:scale-105">
                    <MessageCircle className="w-4 h-4 fill-white" />
                    <span>{isWhatsAppGroup ? 'Entrar no Grupo WhatsApp' : 'Falar no WhatsApp'}</span>
                  </div>
                )}
                {!isWhatsApp && !sponsorIsInternal && (
                  <div className="absolute top-3 right-3 bg-black/60 hover:bg-black/80 text-white/90 p-1.5 rounded-lg text-[10px] font-bold shadow flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Visitar site</span>
                  </div>
                )}
              </a>
            ) : (
              <div
                data-testid={`direct-sponsor-banner-${activeDirectSponsor.id}`}
                className="relative block w-full overflow-hidden rounded-xl border border-slate-200 dark:border-blue-500/30 bg-black/10 shadow-xs"
              >
                <img
                  src={activeDirectSponsor.imagemUrl}
                  alt={activeDirectSponsor.titulo || activeDirectSponsor.nomeAnunciante}
                  loading="lazy"
                  className="w-full h-auto max-h-[380px] object-cover sm:object-contain mx-auto"
                />
              </div>
            )
          ) : (
            sponsorTheme && (
              <a
                href={sponsorSafeHref}
                target={sponsorIsInternal ? undefined : '_blank'}
                rel={sponsorIsInternal ? undefined : 'noopener noreferrer sponsored'}
                onClick={handleSponsorClick}
                data-testid={`direct-sponsor-banner-${activeDirectSponsor.id}`}
                className={`group flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 rounded-xl border p-4 transition-transform duration-150 hover:brightness-105 ${sponsorTheme.wrapper}`}
              >
                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 min-w-0 flex-1">
                  {activeDirectSponsor.imagemUrl && (
                    <div className="w-full sm:w-44 h-28 sm:h-24 rounded-lg overflow-hidden bg-black/25 shrink-0 border border-white/15">
                      <img
                        src={activeDirectSponsor.imagemUrl}
                        alt={activeDirectSponsor.nomeAnunciante}
                        loading="lazy"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    </div>
                  )}

                  <div className="space-y-1 min-w-0">
                    <div className={`text-[11px] font-bold tracking-wide uppercase flex items-center gap-2 ${sponsorTheme.eyebrow}`}>
                      <span>{CATEGORY_LABEL_MAP.get(activeDirectSponsor.categoria) || 'Parceiro Comercial'} · {activeDirectSponsor.nomeAnunciante}</span>
                      {isWhatsAppGroup && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-200 text-[10px] font-black">
                          <MessageCircle className="w-2.5 h-2.5 fill-current" /> grupo whatsapp
                        </span>
                      )}
                    </div>
                    <div className={`text-sm sm:text-base font-black leading-snug ${sponsorTheme.title}`}>
                      {activeDirectSponsor.titulo}
                    </div>
                    {activeDirectSponsor.subtitulo && (
                      <p className={`text-xs leading-relaxed line-clamp-2 ${sponsorTheme.subtitle}`}>
                        {activeDirectSponsor.subtitulo}
                      </p>
                    )}
                  </div>
                </div>

                <div className="shrink-0 flex sm:flex-col items-center sm:items-end justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-extrabold whitespace-nowrap transition-colors ${sponsorTheme.cta}`}
                  >
                    <span>{activeDirectSponsor.ctaTexto}</span>
                    {isWhatsApp ? (
                      <MessageCircle className="w-3.5 h-3.5 fill-current" />
                    ) : sponsorIsInternal ? (
                      <ArrowRight className="w-3.5 h-3.5" />
                    ) : (
                      <ExternalLink className="w-3.5 h-3.5" />
                    )}
                  </span>
                </div>
              </a>
            )
          )
        )}

        {showPreviewSurface && (
          <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 rounded-xl border border-dashed border-slate-300 dark:border-blue-400/35 bg-white/90 dark:bg-[#050d20]/90 px-4 py-4 min-h-[96px]">
            <div className="space-y-1 max-w-xl">
              <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <span>Espaço Google AdSense — {slot.nome}</span>
                <span className="font-mono tabular-nums text-[10px] px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-400/30">
                  {settings.publisherId || 'ca-pub-não-definido'} · slot {slot.slotId || 'pendente'}
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {hasLiveIds
                  ? consentBlocked
                    ? 'Aguardando consentimento de cookies (LGPD) para carregar anúncio.'
                    : 'Modo Prévia ativo (data-adtest="on"): o banner real do Google AdSense será exibido aqui em produção.'
                  : 'Configure seu Publisher ID (ca-pub-...) e ID de slot, cadastre um Patrocinador Direto, ou crie uma arte profissional com IA para este espaço.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => navigate('/admin/publicidade')}
                className="px-3.5 py-2 bg-[#1877f2] hover:bg-[#0f5fc8] text-white rounded-xl text-xs font-extrabold transition cursor-pointer shadow"
              >
                Configurar AdSense / Patrocinadores
              </button>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
