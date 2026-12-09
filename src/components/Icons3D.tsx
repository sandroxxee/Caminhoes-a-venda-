import React, { useState, useEffect, memo } from 'react';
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
  FileText,
  ClipboardCheck,
  BriefcaseBusiness,
  BadgeDollarSign,
  MapPin,
  Clapperboard,
  Bell,
  BellRing,
  Wheat,
  Search,
  LogIn,
  UserPlus,
  LayoutDashboard,
  Sun,
  Moon,
  HardDrive,
  Phone,
  LogOut,
  Globe,
  Film,
  Calculator,
  Shield,
  FileCheck2,
  Image as ImageIcon,
  Share2,
  Edit3,
  BookmarkCheck,
} from 'lucide-react';
import { useIconPackSettings } from '../context/IconPackContext';
import {
  resolveIconRenderSpec,
  type SiteIconDefinition,
  type SiteIconKey,
  type SiteSettings,
} from '../utils/siteAppearance';
import { resolveCategoryIconKey, resolveRouteIconKey } from '../utils/siteIconEngine';
import { Studio3DVectorIcon } from './Studio3DVectorIcons';

export type SiteIconPreset = 'header' | 'category' | 'panel' | 'action' | 'compact';

export const ICON_SIZE_PRESETS: Record<SiteIconPreset, string> = {
  header: 'w-6 h-6 lg:w-[26px] lg:h-[26px]',
  category: 'w-10 h-10 sm:w-12 sm:h-12 lg:w-14 lg:h-14',
  panel: 'w-11 h-11 md:w-13 md:h-13 lg:w-14 lg:h-14',
  action: 'w-8 h-8 md:w-10 md:h-10',
  compact: 'w-5 h-5 md:w-6 md:h-6',
};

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
  FileText,
  ClipboardCheck,
  BriefcaseBusiness,
  BadgeDollarSign,
  MapPin,
  Clapperboard,
  Bell,
  BellRing,
  Wheat,
  Search,
  LogIn,
  UserPlus,
  LayoutDashboard,
  Sun,
  Moon,
  HardDrive,
  Phone,
  LogOut,
  Globe,
  Film,
  Calculator,
  Shield,
  FileCheck2,
  Image: ImageIcon,
  Share2,
  Edit3,
  BookmarkCheck,
};

interface DynamicSiteIconProps {
  iconKey: SiteIconKey;
  preset?: SiteIconPreset;
  className?: string;
  /** Optional override settings for live side-by-side pack preview in Admin */
  settingsOverride?: SiteSettings;
}

/**
 * Renders any portal icon using the unified active icon pack:
 * - Custom per-slot uploaded/HTTPS image
 * - Unified photorealistic 3D WebP (loose floating object, zero background frame)
 * - Legacy studio 3D vector (when '3d-oficial' pack is chosen)
 * - Built-in Lucide vector icon
 * - Installed Iconify pack SVG via safe <img> tag with automatic 3D fallback
 */
export const DynamicSiteIcon: React.FC<DynamicSiteIconProps> = memo(
  ({ iconKey, preset, className, settingsOverride }) => {
    const contextSettings = useIconPackSettings();
    const settings = settingsOverride || contextSettings;
    const spec = resolveIconRenderSpec(iconKey, settings);
    const resolvedClassName = className || (preset ? ICON_SIZE_PRESETS[preset] : 'w-8 h-8');

    const primarySrc =
      spec.kind === 'lucide' || spec.kind === '3d-studio-svg' ? '' : spec.src;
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
          strokeWidth={2.05}
          style={{ color: spec.colorHex }}
          className={`shrink-0 select-none pointer-events-none ${resolvedClassName}`}
        />
      );
    }

    if (spec.kind === '3d-studio-svg') {
      return <Studio3DVectorIcon iconKey={spec.studio3dVectorKey} className={resolvedClassName} />;
    }

    const useFallback = failedPrimary && spec.kind !== '3d-local';

    if (useFallback && 'studio3dVectorKey' in spec && spec.studio3dVectorKey) {
      return <Studio3DVectorIcon iconKey={spec.studio3dVectorKey} className={resolvedClassName} />;
    }

    const currentSrc = useFallback ? spec.fallbackSrc : spec.src;

    if (failedFallback || (failedPrimary && spec.kind === '3d-local')) {
      const FallbackLucide = LUCIDE_ICON_MAP[spec.lucideName] || Truck;
      return (
        <FallbackLucide
          aria-hidden="true"
          strokeWidth={2}
          className={`shrink-0 select-none pointer-events-none text-[#1d4ed8] dark:text-[#38bdf8] ${resolvedClassName}`}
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
        className={`icon-3d-img object-contain select-none pointer-events-none transform-gpu shrink-0 ${resolvedClassName}`}
      />
    );
  }
);

DynamicSiteIcon.displayName = 'DynamicSiteIcon';

/**
 * Smart automatic icon renderer for any vehicle category, body type, or label.
 */
export const SmartCategoryIcon: React.FC<{
  category?: string | null;
  className?: string;
  settingsOverride?: SiteSettings;
}> = memo(({ category, className = ICON_SIZE_PRESETS.category, settingsOverride }) => {
  const iconKey = resolveCategoryIconKey(category);
  return <DynamicSiteIcon iconKey={iconKey} className={className} settingsOverride={settingsOverride} />;
});
SmartCategoryIcon.displayName = 'SmartCategoryIcon';

/**
 * Smart automatic icon renderer for any portal route.
 */
export const SmartRouteIcon: React.FC<{
  route?: string | null;
  className?: string;
  settingsOverride?: SiteSettings;
}> = memo(({ route, className = ICON_SIZE_PRESETS.panel, settingsOverride }) => {
  const iconKey = resolveRouteIconKey(route);
  return <DynamicSiteIcon iconKey={iconKey} className={className} settingsOverride={settingsOverride} />;
});
SmartRouteIcon.displayName = 'SmartRouteIcon';

/* ============================================================================
   MAIN HEADER, UTILITIES & ACTION MENU ICONS
   ============================================================================ */

export const Icon3DHome: React.FC<IconProps> = ({ className = ICON_SIZE_PRESETS.header }) => (
  <DynamicSiteIcon iconKey="home" className={className} />
);

export const Icon3DAnnounce: React.FC<IconProps> = ({ className = ICON_SIZE_PRESETS.header }) => (
  <DynamicSiteIcon iconKey="anunciar" className={className} />
);

export const Icon3DFavorites: React.FC<IconProps & { active?: boolean }> = ({
  className = ICON_SIZE_PRESETS.header,
  active = false,
}) => (
  <DynamicSiteIcon
    iconKey={active ? 'favoritos' : 'detail-heart-idle'}
    className={`${className} ${active ? 'brightness-105 saturate-115' : ''}`}
  />
);

export const Icon3DUser: React.FC<IconProps> = ({ className = ICON_SIZE_PRESETS.header }) => (
  <DynamicSiteIcon iconKey="usuario" className={className} />
);

export const Icon3DAdminShield: React.FC<IconProps> = ({ className = ICON_SIZE_PRESETS.header }) => (
  <DynamicSiteIcon iconKey="admin" className={className} />
);

export const Icon3DMegaphone: React.FC<IconProps> = ({ className = ICON_SIZE_PRESETS.panel }) => (
  <DynamicSiteIcon iconKey="megafone" className={className} />
);

export const Icon3DVideoStudio: React.FC<IconProps> = ({ className = ICON_SIZE_PRESETS.panel }) => (
  <DynamicSiteIcon iconKey="video" className={className} />
);

export const Icon3DMap: React.FC<IconProps> = ({ className = ICON_SIZE_PRESETS.header }) => (
  <DynamicSiteIcon iconKey="mapa" className={className} />
);

export const Icon3DNotificacoes: React.FC<IconProps> = ({ className = ICON_SIZE_PRESETS.header }) => (
  <DynamicSiteIcon iconKey="notificacoes" className={className} />
);

export const Icon3DBusca: React.FC<IconProps> = ({ className = ICON_SIZE_PRESETS.header }) => (
  <DynamicSiteIcon iconKey="busca" className={className} />
);

export const Icon3DEntrar: React.FC<IconProps> = ({ className = ICON_SIZE_PRESETS.header }) => (
  <DynamicSiteIcon iconKey="entrar" className={className} />
);

export const Icon3DCadastro: React.FC<IconProps> = ({ className = ICON_SIZE_PRESETS.header }) => (
  <DynamicSiteIcon iconKey="cadastro" className={className} />
);

export const Icon3DPainel: React.FC<IconProps> = ({ className = ICON_SIZE_PRESETS.header }) => (
  <DynamicSiteIcon iconKey="painel" className={className} />
);

export const Icon3DUltimo: React.FC<IconProps> = ({ className = ICON_SIZE_PRESETS.header }) => (
  <DynamicSiteIcon iconKey="ultimo" className={className} />
);

export const Icon3DTemaDia: React.FC<IconProps> = ({ className = ICON_SIZE_PRESETS.header }) => (
  <DynamicSiteIcon iconKey="tema-dia" className={className} />
);

export const Icon3DTemaNoite: React.FC<IconProps> = ({ className = ICON_SIZE_PRESETS.header }) => (
  <DynamicSiteIcon iconKey="tema-noite" className={className} />
);

export const Icon3DCache: React.FC<IconProps> = ({ className = ICON_SIZE_PRESETS.header }) => (
  <DynamicSiteIcon iconKey="cache" className={className} />
);

export const Icon3DContato: React.FC<IconProps> = ({ className = ICON_SIZE_PRESETS.header }) => (
  <DynamicSiteIcon iconKey="contato" className={className} />
);

export const Icon3DSair: React.FC<IconProps> = ({ className = ICON_SIZE_PRESETS.header }) => (
  <DynamicSiteIcon iconKey="sair" className={className} />
);

/* ============================================================================
   CATEGORY MENU ICONS (Loose Borderless Realistic 3D — Desktop Enlarged)
   ============================================================================ */

export const Icon3DCaminhoes: React.FC<IconProps> = ({ className = ICON_SIZE_PRESETS.category }) => (
  <DynamicSiteIcon iconKey="caminhoes" className={className} />
);

export const Icon3DCarretas: React.FC<IconProps> = ({ className = ICON_SIZE_PRESETS.category }) => (
  <DynamicSiteIcon iconKey="carretas" className={className} />
);

export const Icon3DImplementos: React.FC<IconProps> = ({ className = ICON_SIZE_PRESETS.category }) => (
  <DynamicSiteIcon iconKey="implementos" className={className} />
);

export const Icon3DPecas: React.FC<IconProps> = ({ className = ICON_SIZE_PRESETS.category }) => (
  <DynamicSiteIcon iconKey="pecas" className={className} />
);

export const Icon3DServicos: React.FC<IconProps> = ({ className = ICON_SIZE_PRESETS.category }) => (
  <DynamicSiteIcon iconKey="servicos" className={className} />
);

export const Icon3DAcessorios: React.FC<IconProps> = ({ className = ICON_SIZE_PRESETS.category }) => (
  <DynamicSiteIcon iconKey="acessorios" className={className} />
);

export const Icon3DMaquinas: React.FC<IconProps> = ({ className = ICON_SIZE_PRESETS.category }) => (
  <DynamicSiteIcon iconKey="maquinas" className={className} />
);

export const Icon3DAgricola: React.FC<IconProps> = ({ className = ICON_SIZE_PRESETS.category }) => (
  <DynamicSiteIcon iconKey="agricola" className={className} />
);

export const Icon3DOnibus: React.FC<IconProps> = ({ className = ICON_SIZE_PRESETS.category }) => (
  <DynamicSiteIcon iconKey="onibus" className={className} />
);

export const Icon3DUtilitarios: React.FC<IconProps> = ({ className = ICON_SIZE_PRESETS.category }) => (
  <DynamicSiteIcon iconKey="utilitarios" className={className} />
);

/* ============================================================================
   ADMIN & PANEL MENU ICONS (Loose Realistic 3D — 48px–56px Desktop)
   ============================================================================ */

export const Icon3DClock: React.FC<IconProps> = ({ className = ICON_SIZE_PRESETS.panel }) => (
  <DynamicSiteIcon iconKey="moderacao" className={className} />
);

export const Icon3DStore: React.FC<IconProps> = ({ className = ICON_SIZE_PRESETS.panel }) => (
  <DynamicSiteIcon iconKey="revendas" className={className} />
);

export const Icon3DUsers: React.FC<IconProps> = ({ className = ICON_SIZE_PRESETS.panel }) => (
  <DynamicSiteIcon iconKey="usuarios" className={className} />
);

export const Icon3DCreditCard: React.FC<IconProps> = ({ className = ICON_SIZE_PRESETS.panel }) => (
  <DynamicSiteIcon iconKey="planos" className={className} />
);

export const Icon3DChart: React.FC<IconProps> = ({ className = ICON_SIZE_PRESETS.panel }) => (
  <DynamicSiteIcon iconKey="metricas" className={className} />
);

export const Icon3DSparklesAI: React.FC<IconProps> = ({ className = ICON_SIZE_PRESETS.panel }) => (
  <DynamicSiteIcon iconKey="ia" className={className} />
);

export const Icon3DAppearance: React.FC<IconProps> = ({ className = ICON_SIZE_PRESETS.panel }) => (
  <DynamicSiteIcon iconKey="aparencia" className={className} />
);

export const Icon3DTerminal: React.FC<IconProps> = ({ className = ICON_SIZE_PRESETS.panel }) => (
  <DynamicSiteIcon iconKey="dev" className={className} />
);

export const Icon3DLock: React.FC<IconProps> = ({ className = ICON_SIZE_PRESETS.panel }) => (
  <DynamicSiteIcon iconKey="seguranca" className={className} />
);

export const Icon3DChat: React.FC<IconProps> = ({ className = ICON_SIZE_PRESETS.panel }) => (
  <DynamicSiteIcon iconKey="chat" className={className} />
);

export const Icon3DPdfs: React.FC<IconProps> = ({ className = ICON_SIZE_PRESETS.panel }) => (
  <DynamicSiteIcon iconKey="pdfs" className={className} />
);

export const Icon3DAvaliacao: React.FC<IconProps> = ({ className = ICON_SIZE_PRESETS.panel }) => (
  <DynamicSiteIcon iconKey="avaliacao" className={className} />
);

export const Icon3DProposta: React.FC<IconProps> = ({ className = ICON_SIZE_PRESETS.panel }) => (
  <DynamicSiteIcon iconKey="proposta" className={className} />
);

export const Icon3DPublicidade: React.FC<IconProps> = ({ className = ICON_SIZE_PRESETS.panel }) => (
  <DynamicSiteIcon iconKey="publicidade" className={className} />
);

export const Icon3DSeo: React.FC<IconProps> = ({ className = ICON_SIZE_PRESETS.panel }) => (
  <DynamicSiteIcon iconKey="seo" className={className} />
);

export const Icon3DGuiaVideo: React.FC<IconProps> = ({ className = ICON_SIZE_PRESETS.panel }) => (
  <DynamicSiteIcon iconKey="guia-video" className={className} />
);

export const Icon3DArtes: React.FC<IconProps> = ({ className = ICON_SIZE_PRESETS.panel }) => (
  <DynamicSiteIcon iconKey="artes" className={className} />
);

/* ============================================================================
   HOME TRUST STRIP — REALISTIC 3D LOOSE OBJECTS
   ============================================================================ */

const TrustRealistaIcon: React.FC<{
  src: string;
  className: string;
  fallback: React.ReactNode;
}> = memo(({ src, className, fallback }) => {
  const [failed, setFailed] = useState(false);
  if (failed) return <>{fallback}</>;
  return (
    <img
      src={src}
      alt=""
      aria-hidden="true"
      width={128}
      height={128}
      draggable={false}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`icon-3d-img object-contain select-none pointer-events-none transform-gpu shrink-0 ${className}`}
    />
  );
});
TrustRealistaIcon.displayName = 'TrustRealistaIcon';

export const Icon3DTrustShield: React.FC<IconProps> = memo(({ className = 'w-11 h-11 md:w-12 md:h-12' }) => (
  <TrustRealistaIcon
    src="/assets/icons3d-realista/trust-shield.webp"
    className={className}
    fallback={<ShieldCheck className={className} />}
  />
));
Icon3DTrustShield.displayName = 'Icon3DTrustShield';

export const Icon3DTrustHandshake: React.FC<IconProps> = memo(({ className = 'w-11 h-11 md:w-12 md:h-12' }) => (
  <TrustRealistaIcon
    src="/assets/icons3d-realista/trust-handshake.webp"
    className={className}
    fallback={<Shield className={className} />}
  />
));
Icon3DTrustHandshake.displayName = 'Icon3DTrustHandshake';

export const Icon3DTrustSupport: React.FC<IconProps> = memo(({ className = 'w-11 h-11 md:w-12 md:h-12' }) => (
  <TrustRealistaIcon
    src="/assets/icons3d-realista/trust-support.webp"
    className={className}
    fallback={<Phone className={className} />}
  />
));
Icon3DTrustSupport.displayName = 'Icon3DTrustSupport';

export const Icon3DTrustBrazil: React.FC<IconProps> = memo(({ className = 'w-11 h-11 md:w-12 md:h-12' }) => (
  <TrustRealistaIcon
    src="/assets/icons3d-realista/trust-brazil.webp"
    className={className}
    fallback={<Globe className={className} />}
  />
));
Icon3DTrustBrazil.displayName = 'Icon3DTrustBrazil';

