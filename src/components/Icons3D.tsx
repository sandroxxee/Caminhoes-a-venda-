import React, { useState, useEffect, useId, memo } from 'react';
import {
  Home,
  Megaphone,
  Heart,
  User,
  ShieldCheck,
  Truck,
  Container,
  Wrench,
  Hammer,
  Sparkles,
  Tractor,
  Bus,
  Car,
  Clock,
  Store,
  Users,
  CreditCard,
  BarChart3,
  Palette,
  Terminal,
  Lock,
  MessageCircle,
} from 'lucide-react';
import { useIconPackSettings } from '../context/IconPackContext';
import {
  resolveIconRenderSpec,
  type SiteIconDefinition,
  type SiteIconKey,
  type SiteSettings,
} from '../utils/siteAppearance';

interface IconProps {
  className?: string;
}

const LUCIDE_ICON_MAP: Record<
  SiteIconDefinition['lucideName'],
  React.ComponentType<{ className?: string; style?: React.CSSProperties; strokeWidth?: number }>
> = {
  Home,
  Megaphone,
  Heart,
  User,
  ShieldCheck,
  Truck,
  Container,
  Wrench,
  Hammer,
  Sparkles,
  Tractor,
  Bus,
  Car,
  Clock,
  Store,
  Users,
  CreditCard,
  BarChart3,
  Palette,
  Terminal,
  Lock,
  MessageCircle,
};

interface DynamicSiteIconProps {
  iconKey: SiteIconKey;
  className?: string;
  /** Optional override settings for live side-by-side pack preview in Admin */
  settingsOverride?: SiteSettings;
}

/**
 * Renders any portal icon using the active icon pack:
 * - Custom per-slot uploaded/HTTPS image
 * - Native 3D WebP sticker (100% local/offline)
 * - Built-in Lucide vector icon
 * - Installed Iconify pack SVG via safe <img> tag with automatic 3D fallback
 */
export const DynamicSiteIcon: React.FC<DynamicSiteIconProps> = memo(
  ({ iconKey, className = 'w-8 h-8', settingsOverride }) => {
    const contextSettings = useIconPackSettings();
    const settings = settingsOverride || contextSettings;
    const spec = resolveIconRenderSpec(iconKey, settings);

    const primarySrc = spec.kind === 'lucide' ? '' : spec.src;
    const [failedPrimary, setFailedPrimary] = useState(false);
    const [failedFallback, setFailedFallback] = useState(false);

    useEffect(() => {
      setFailedPrimary(false);
      setFailedFallback(false);
    }, [primarySrc, spec.kind, iconKey]);

    if (spec.kind === 'lucide') {
      const LucideComp = LUCIDE_ICON_MAP[spec.lucideName];
      return (
        <LucideComp
          aria-hidden="true"
          strokeWidth={2.1}
          style={{ color: spec.colorHex }}
          className={`shrink-0 select-none pointer-events-none ${className}`}
        />
      );
    }

    const useFallback = failedPrimary && spec.kind !== '3d-local';
    const currentSrc = useFallback ? spec.fallbackSrc : spec.src;

    if (failedFallback || (failedPrimary && spec.kind === '3d-local')) {
      return (
        <span
          aria-hidden="true"
          className={`inline-block rounded-full bg-gradient-to-br from-[#38bdf8] to-[#1d4ed8] ${className}`}
        />
      );
    }

    return (
      <img
        src={currentSrc}
        alt=""
        aria-hidden="true"
        width={128}
        height={128}
        draggable={false}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => {
          if (!failedPrimary && spec.kind !== '3d-local') {
            setFailedPrimary(true);
          } else {
            setFailedFallback(true);
          }
        }}
        className={`icon-3d-img object-contain select-none pointer-events-none transform-gpu ${className}`}
      />
    );
  }
);

DynamicSiteIcon.displayName = 'DynamicSiteIcon';

/* ============================================================================
   MAIN HEADER & ACTION MENU ICONS (Dynamic Pack + Borderless 3D Fallback)
   ============================================================================ */

export const Icon3DHome: React.FC<IconProps> = ({ className = 'w-8 h-8' }) => (
  <DynamicSiteIcon iconKey="home" className={className} />
);

export const Icon3DAnnounce: React.FC<IconProps> = ({ className = 'w-8 h-8' }) => (
  <DynamicSiteIcon iconKey="anunciar" className={className} />
);

export const Icon3DFavorites: React.FC<IconProps & { active?: boolean }> = ({
  className = 'w-8 h-8',
  active = false,
}) => (
  <DynamicSiteIcon
    iconKey="favoritos"
    className={`${className} ${active ? 'brightness-110 saturate-125' : ''}`}
  />
);

export const Icon3DUser: React.FC<IconProps> = ({ className = 'w-8 h-8' }) => (
  <DynamicSiteIcon iconKey="usuario" className={className} />
);

export const Icon3DAdminShield: React.FC<IconProps> = ({ className = 'w-8 h-8' }) => (
  <DynamicSiteIcon iconKey="admin" className={className} />
);

export const Icon3DMegaphone: React.FC<IconProps> = ({ className = 'w-8 h-8' }) => (
  <DynamicSiteIcon iconKey="megafone" className={className} />
);

/**
 * Custom glossy 3D metallic Cinema / Video Studio icon for "Animar Foto em Vídeo".
 */
export const Icon3DVideoStudio: React.FC<IconProps> = memo(({ className = 'w-8 h-8' }) => {
  const uid = useId().replace(/:/g, '');
  const bodyId = `vidBody-${uid}`;
  const topId = `vidTop-${uid}`;
  const playId = `vidPlay-${uid}`;

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={`icon-3d-img select-none pointer-events-none transform-gpu ${className}`}
    >
      <defs>
        <linearGradient id={bodyId} x1="8" y1="20" x2="56" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="52%" stopColor="#2563EB" />
          <stop offset="100%" stopColor="#1E3A8A" />
        </linearGradient>
        <linearGradient id={topId} x1="8" y1="8" x2="56" y2="24" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FDE047" />
          <stop offset="55%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#D97706" />
        </linearGradient>
        <linearGradient id={playId} x1="25" y1="30" x2="43" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#BAE6FD" />
        </linearGradient>
      </defs>
      {/* Ground shadow */}
      <ellipse cx="32" cy="58" rx="20" ry="3.5" fill="rgba(2,6,23,0.55)" />
      {/* Clapperboard main body */}
      <rect
        x="9"
        y="22"
        width="46"
        height="32"
        rx="9"
        fill={`url(#${bodyId})`}
        stroke="#93C5FD"
        strokeWidth="1.8"
      />
      {/* Glossy top sheen */}
      <path d="M16 24H48C51 24 53 26 53 29V31H11V29C11 26 13 24 16 24Z" fill="rgba(255,255,255,0.22)" />
      {/* Tilted golden clapper bar */}
      <g transform="rotate(-8 12 22)">
        <rect
          x="9"
          y="10"
          width="46"
          height="11"
          rx="4"
          fill={`url(#${topId})`}
          stroke="#FEF08A"
          strokeWidth="1.4"
        />
        <path d="M18 10L24 21H18L12 10H18Z" fill="#0F172A" fillOpacity="0.45" />
        <path d="M31 10L37 21H31L25 10H31Z" fill="#0F172A" fillOpacity="0.45" />
        <path d="M44 10L50 21H44L38 10H44Z" fill="#0F172A" fillOpacity="0.45" />
      </g>
      {/* Recessed play circle */}
      <circle cx="32" cy="39" r="11" fill="#0B162F" fillOpacity="0.52" stroke="#7DD3FC" strokeWidth="1.4" />
      <path d="M29 33.8L39 39L29 44.2V33.8Z" fill={`url(#${playId})`} />
    </svg>
  );
});

Icon3DVideoStudio.displayName = 'Icon3DVideoStudio';

/**
 * Custom glossy 3D metallic Map Pin icon for regional stock map navigation.
 */
export const Icon3DMap: React.FC<IconProps> = memo(({ className = 'w-8 h-8' }) => {
  const uid = useId().replace(/:/g, '');
  const pinId = `mapPin-${uid}`;
  const baseId = `mapBase-${uid}`;

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={`icon-3d-img select-none pointer-events-none transform-gpu ${className}`}
    >
      <defs>
        <linearGradient id={pinId} x1="16" y1="6" x2="48" y2="52" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FB7185" />
          <stop offset="50%" stopColor="#EF4444" />
          <stop offset="100%" stopColor="#991B1B" />
        </linearGradient>
        <linearGradient id={baseId} x1="12" y1="46" x2="52" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="100%" stopColor="#1D4ED8" />
        </linearGradient>
      </defs>
      <ellipse cx="32" cy="53" rx="20" ry="6" fill={`url(#${baseId})`} stroke="#93C5FD" strokeWidth="1.5" />
      <ellipse cx="32" cy="53" rx="11" ry="3" fill="#08142C" fillOpacity="0.5" />
      <path
        d="M32 6C21.5 6 13 14.5 13 25C13 38.5 32 52 32 52C32 52 51 38.5 51 25C51 14.5 42.5 6 32 6Z"
        fill={`url(#${pinId})`}
        stroke="#FECACA"
        strokeWidth="1.6"
      />
      <circle cx="32" cy="24" r="8" fill="#FFF1F2" stroke="#F87171" strokeWidth="1.5" />
      <circle cx="32" cy="24" r="3.5" fill="#DC2626" />
    </svg>
  );
});

Icon3DMap.displayName = 'Icon3DMap';

/* ============================================================================
   8 CATEGORY MENU ICONS (Dynamic Pack + 3D Fallback)
   ============================================================================ */

export const Icon3DCaminhoes: React.FC<IconProps> = ({ className = 'w-15 h-11' }) => (
  <DynamicSiteIcon iconKey="caminhoes" className={className} />
);

export const Icon3DImplementos: React.FC<IconProps> = ({ className = 'w-15 h-11' }) => (
  <DynamicSiteIcon iconKey="implementos" className={className} />
);

export const Icon3DPecas: React.FC<IconProps> = ({ className = 'w-15 h-11' }) => (
  <DynamicSiteIcon iconKey="pecas" className={className} />
);

export const Icon3DServicos: React.FC<IconProps> = ({ className = 'w-14 h-11' }) => (
  <DynamicSiteIcon iconKey="servicos" className={className} />
);

export const Icon3DAcessorios: React.FC<IconProps> = ({ className = 'w-14 h-11' }) => (
  <DynamicSiteIcon iconKey="acessorios" className={className} />
);

export const Icon3DMaquinas: React.FC<IconProps> = ({ className = 'w-16 h-11' }) => (
  <DynamicSiteIcon iconKey="maquinas" className={className} />
);

export const Icon3DOnibus: React.FC<IconProps> = ({ className = 'w-16 h-11' }) => (
  <DynamicSiteIcon iconKey="onibus" className={className} />
);

export const Icon3DUtilitarios: React.FC<IconProps> = ({ className = 'w-16 h-11' }) => (
  <DynamicSiteIcon iconKey="utilitarios" className={className} />
);

/* ============================================================================
   ADMIN & PANEL MENU ICONS (Dynamic Pack + 3D Fallback)
   ============================================================================ */

export const Icon3DClock: React.FC<IconProps> = ({ className = 'w-12 h-12' }) => (
  <DynamicSiteIcon iconKey="moderacao" className={className} />
);

export const Icon3DStore: React.FC<IconProps> = ({ className = 'w-12 h-12' }) => (
  <DynamicSiteIcon iconKey="revendas" className={className} />
);

export const Icon3DUsers: React.FC<IconProps> = ({ className = 'w-12 h-12' }) => (
  <DynamicSiteIcon iconKey="usuarios" className={className} />
);

export const Icon3DCreditCard: React.FC<IconProps> = ({ className = 'w-12 h-12' }) => (
  <DynamicSiteIcon iconKey="planos" className={className} />
);

export const Icon3DChart: React.FC<IconProps> = ({ className = 'w-12 h-12' }) => (
  <DynamicSiteIcon iconKey="metricas" className={className} />
);

export const Icon3DSparklesAI: React.FC<IconProps> = ({ className = 'w-12 h-12' }) => (
  <DynamicSiteIcon iconKey="ia" className={className} />
);

export const Icon3DAppearance: React.FC<IconProps> = ({ className = 'w-12 h-12' }) => (
  <DynamicSiteIcon iconKey="aparencia" className={className} />
);

export const Icon3DTerminal: React.FC<IconProps> = ({ className = 'w-12 h-12' }) => (
  <DynamicSiteIcon iconKey="dev" className={className} />
);

export const Icon3DLock: React.FC<IconProps> = ({ className = 'w-12 h-12' }) => (
  <DynamicSiteIcon iconKey="seguranca" className={className} />
);

export const Icon3DChat: React.FC<IconProps> = ({ className = 'w-12 h-12' }) => (
  <DynamicSiteIcon iconKey="chat" className={className} />
);

/* ============================================================================
   HOME TRUST STRIP — STUDIO METALLIC 3D BADGE ICONS
   ============================================================================ */

export const Icon3DTrustShield: React.FC<IconProps> = memo(({ className = 'w-10 h-10' }) => (
  <svg viewBox="0 0 48 48" fill="none" aria-hidden="true" className={`icon-3d-img ${className}`}>
    <defs>
      <linearGradient id="tsShield" x1="8" y1="4" x2="40" y2="44" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#7DD3FC" />
        <stop offset="48%" stopColor="#2563EB" />
        <stop offset="100%" stopColor="#1E3A8A" />
      </linearGradient>
      <linearGradient id="tsCheck" x1="16" y1="18" x2="33" y2="31" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FEF08A" />
        <stop offset="100%" stopColor="#FACC15" />
      </linearGradient>
    </defs>
    <path
      d="M24 4L8 10.5V22.5C8 33 14.8 41.8 24 44.5C33.2 41.8 40 33 40 22.5V10.5L24 4Z"
      fill="url(#tsShield)"
      stroke="#BAE6FD"
      strokeWidth="1.6"
    />
    <path
      d="M24 8.5L12 13.4V22.2C12 30.2 17.2 37 24 39.4C30.8 37 36 30.2 36 22.2V13.4L24 8.5Z"
      fill="#08142C"
      fillOpacity="0.34"
    />
    <path
      d="M17.5 24.5L22 29L31.5 19"
      stroke="url(#tsCheck)"
      strokeWidth="3.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
));

Icon3DTrustShield.displayName = 'Icon3DTrustShield';

export const Icon3DTrustHandshake: React.FC<IconProps> = memo(({ className = 'w-11 h-10' }) => (
  <svg viewBox="0 0 52 48" fill="none" aria-hidden="true" className={`icon-3d-img ${className}`}>
    <defs>
      <linearGradient id="tsHandLeft" x1="6" y1="14" x2="32" y2="38" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#3B82F6" />
        <stop offset="100%" stopColor="#1D4ED8" />
      </linearGradient>
      <linearGradient id="tsHandRight" x1="20" y1="12" x2="46" y2="38" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#7DD3FC" />
        <stop offset="100%" stopColor="#0284C7" />
      </linearGradient>
    </defs>
    <path
      d="M8 24L17 15C19.5 12.5 23.5 12.5 26 15L31.5 20.5C33.5 22.5 33.5 25.8 31.5 27.8L24 35.3C21.5 37.8 17.5 37.8 15 35.3L8 28.3V24Z"
      fill="url(#tsHandLeft)"
      stroke="#93C5FD"
      strokeWidth="1.6"
    />
    <path
      d="M44 24L35 15C32.5 12.5 28.5 12.5 26 15L20.5 20.5C18.5 22.5 18.5 25.8 20.5 27.8L28 35.3C30.5 37.8 34.5 37.8 37 35.3L44 28.3V24Z"
      fill="url(#tsHandRight)"
      fillOpacity="0.92"
      stroke="#E0F2FE"
      strokeWidth="1.6"
    />
    <path d="M21 25L25.5 29.5L32.5 22.5" stroke="#FEF08A" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
));

Icon3DTrustHandshake.displayName = 'Icon3DTrustHandshake';

export const Icon3DTrustSupport: React.FC<IconProps> = memo(({ className = 'w-10 h-10' }) => (
  <svg viewBox="0 0 48 48" fill="none" aria-hidden="true" className={`icon-3d-img ${className}`}>
    <defs>
      <linearGradient id="tsHeadset" x1="8" y1="8" x2="40" y2="40" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#7DD3FC" />
        <stop offset="100%" stopColor="#1D4ED8" />
      </linearGradient>
    </defs>
    <path
      d="M11 25V22.5C11 15.04 16.82 9 24 9C31.18 9 37 15.04 37 22.5V25"
      stroke="url(#tsHeadset)"
      strokeWidth="3.6"
      strokeLinecap="round"
    />
    <rect x="7.5" y="22" width="7" height="12.5" rx="3.5" fill="url(#tsHeadset)" stroke="#BAE6FD" strokeWidth="1.4" />
    <rect x="33.5" y="22" width="7" height="12.5" rx="3.5" fill="url(#tsHeadset)" stroke="#BAE6FD" strokeWidth="1.4" />
    <path d="M36 33.5C36 37.8 31.6 40 26.5 40H23" stroke="#93C5FD" strokeWidth="2.6" strokeLinecap="round" />
    <circle cx="22" cy="40" r="2.6" fill="#FACC15" />
  </svg>
));

Icon3DTrustSupport.displayName = 'Icon3DTrustSupport';

export const Icon3DTrustBrazil: React.FC<IconProps> = memo(({ className = 'w-10 h-10' }) => (
  <svg viewBox="0 0 48 48" fill="none" aria-hidden="true" className={`icon-3d-img ${className}`}>
    <defs>
      <linearGradient id="tsBrGrad" x1="8" y1="6" x2="40" y2="43" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#4ADE80" />
        <stop offset="55%" stopColor="#0EA5E9" />
        <stop offset="100%" stopColor="#1D4ED8" />
      </linearGradient>
    </defs>
    <path
      d="M19 6.5L30.5 9L39.5 16L41.5 25L35 33.5L28 43L21.5 39L17.5 31L9.5 24L12 14.5L19 6.5Z"
      fill="url(#tsBrGrad)"
      stroke="#BAE6FD"
      strokeWidth="1.6"
      strokeLinejoin="round"
    />
    <circle cx="26" cy="22" r="4" fill="#FACC15" stroke="#08142C" strokeWidth="1.5" />
    <circle cx="26" cy="22" r="7.5" stroke="#FEF08A" strokeOpacity="0.45" strokeWidth="1.4" />
  </svg>
));

Icon3DTrustBrazil.displayName = 'Icon3DTrustBrazil';
