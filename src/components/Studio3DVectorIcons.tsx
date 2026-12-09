import React, { useId, memo } from 'react';
import type { Studio3DVectorKey } from '../utils/siteAppearance';

interface StudioIconProps {
  iconKey: Studio3DVectorKey;
  className?: string;
}

/**
 * High-definition transparent 3D studio vector icons for specialized portal categories
 * and administrative modules (Carretas, Agrícola, PDFs, Carta de Avaliação, Proposta Revendas,
 * Publicidade, Mapa, Estúdio de Vídeo e Notificações).
 * Styled to match the lighting, glossy gradients, and depth of the native /assets/icons3d/*.webp set.
 */
export const Studio3DVectorIcon: React.FC<StudioIconProps> = memo(
  ({ iconKey, className = 'w-12 h-12' }) => {
    const uid = useId().replace(/:/g, '');
    const cls = `icon-3d-img select-none pointer-events-none transform-gpu ${className}`;

    switch (iconKey) {
      case 'carretas':
        return (
          <svg viewBox="0 0 64 52" fill="none" aria-hidden="true" className={cls}>
            <defs>
              <linearGradient id={`carBody-${uid}`} x1="8" y1="8" x2="54" y2="34" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#F8FAFC" />
                <stop offset="55%" stopColor="#CBD5E1" />
                <stop offset="100%" stopColor="#94A3B8" />
              </linearGradient>
              <linearGradient id={`carStripe-${uid}`} x1="8" y1="20" x2="56" y2="26" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#38BDF8" />
                <stop offset="55%" stopColor="#2563EB" />
                <stop offset="100%" stopColor="#1E3A8A" />
              </linearGradient>
              <linearGradient id={`carChassis-${uid}`} x1="6" y1="33" x2="58" y2="40" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#334155" />
                <stop offset="100%" stopColor="#0F172A" />
              </linearGradient>
            </defs>
            {/* Ground shadow */}
            <ellipse cx="32" cy="46.5" rx="25" ry="3.5" fill="rgba(2,6,23,0.42)" />
            {/* Main refrigerated / box semi-trailer body */}
            <rect x="7" y="8" width="49" height="25" rx="4.5" fill={`url(#carBody-${uid})`} stroke="#E2E8F0" strokeWidth="1.4" />
            {/* Top specular sheen */}
            <rect x="9" y="9.5" width="45" height="5" rx="2.5" fill="rgba(255,255,255,0.65)" />
            {/* Vertical ribs */}
            <line x1="18" y1="10" x2="18" y2="31" stroke="#94A3B8" strokeOpacity="0.45" strokeWidth="1.2" />
            <line x1="30" y1="10" x2="30" y2="31" stroke="#94A3B8" strokeOpacity="0.45" strokeWidth="1.2" />
            <line x1="42" y1="10" x2="42" y2="31" stroke="#94A3B8" strokeOpacity="0.45" strokeWidth="1.2" />
            {/* Portal royal blue stripe */}
            <rect x="7.5" y="21.5" width="48" height="4.8" fill={`url(#carStripe-${uid})`} />
            {/* Reflective amber/red side markers */}
            <rect x="11" y="29" width="5" height="2" rx="1" fill="#FACC15" />
            <rect x="48" y="29" width="5" height="2" rx="1" fill="#EF4444" />
            {/* Chassis beam + kingpin landing gear */}
            <rect x="8" y="33" width="48" height="4.5" rx="2" fill={`url(#carChassis-${uid})`} />
            <rect x="13" y="37" width="3.2" height="7" rx="1" fill="#475569" />
            <rect x="11.5" y="42.5" width="6.2" height="2" rx="1" fill="#1E293B" />
            {/* Triple axles (3-eixo carreta) */}
            {[31, 41, 51].map((cx) => (
              <g key={cx}>
                <circle cx={cx} cy="40.5" r="5" fill="#0F172A" stroke="#475569" strokeWidth="1.2" />
                <circle cx={cx} cy="40.5" r="2.2" fill="#CBD5E1" />
                <circle cx={cx} cy="40.5" r="0.9" fill="#1E293B" />
              </g>
            ))}
          </svg>
        );

      case 'agricola':
        return (
          <svg viewBox="0 0 64 56" fill="none" aria-hidden="true" className={cls}>
            <defs>
              <linearGradient id={`agGreen-${uid}`} x1="12" y1="10" x2="52" y2="40" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#4ADE80" />
                <stop offset="48%" stopColor="#16A34A" />
                <stop offset="100%" stopColor="#14532D" />
              </linearGradient>
              <linearGradient id={`agGlass-${uid}`} x1="18" y1="11" x2="34" y2="25" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#BAE6FD" />
                <stop offset="100%" stopColor="#1E3A8A" />
              </linearGradient>
              <linearGradient id={`agRim-${uid}`} x1="12" y1="30" x2="26" y2="46" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FEF08A" />
                <stop offset="100%" stopColor="#EAB308" />
              </linearGradient>
            </defs>
            <ellipse cx="33" cy="50" rx="23" ry="3.5" fill="rgba(2,6,23,0.42)" />
            {/* Exhaust stack */}
            <path d="M40 21V11C40 9.6 41.2 8.5 42.6 8.5H44" stroke="#334155" strokeWidth="2.8" strokeLinecap="round" />
            {/* Cab roof & glass */}
            <path d="M16 11H34L36.5 23H14.5L16 11Z" fill={`url(#agGlass-${uid})`} stroke="#86EFAC" strokeWidth="1.4" />
            <rect x="14" y="8.5" width="22" height="3.8" rx="1.9" fill={`url(#agGreen-${uid})`} stroke="#BBF7D0" strokeWidth="1.1" />
            {/* Engine hood */}
            <path d="M13 23H49C51.8 23 54 25.2 54 28V36H13V23Z" fill={`url(#agGreen-${uid})`} stroke="#86EFAC" strokeWidth="1.4" />
            {/* Yellow farm stripe & grille */}
            <rect x="33" y="27.5" width="20.5" height="3" rx="1.2" fill="#FACC15" />
            <rect x="50" y="25.5" width="3.5" height="9" rx="1.2" fill="#0F172A" />
            <circle cx="52" cy="27.5" r="1.4" fill="#FEF08A" />
            {/* Big rear tractor tire */}
            <circle cx="21" cy="39" r="11" fill="#0F172A" stroke="#334155" strokeWidth="2" />
            <circle cx="21" cy="39" r="5.6" fill={`url(#agRim-${uid})`} stroke="#FEF9C3" strokeWidth="1.2" />
            <circle cx="21" cy="39" r="2.1" fill="#14532D" />
            {/* Front tractor tire */}
            <circle cx="47.5" cy="42.5" r="7" fill="#0F172A" stroke="#334155" strokeWidth="1.8" />
            <circle cx="47.5" cy="42.5" r="3.5" fill={`url(#agRim-${uid})`} stroke="#FEF9C3" strokeWidth="1" />
            <circle cx="47.5" cy="42.5" r="1.3" fill="#14532D" />
          </svg>
        );

      case 'pdfs':
        return (
          <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" className={cls}>
            <defs>
              <linearGradient id={`pdfBack-${uid}`} x1="16" y1="8" x2="54" y2="56" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#EF4444" />
                <stop offset="100%" stopColor="#991B1B" />
              </linearGradient>
              <linearGradient id={`pdfFront-${uid}`} x1="12" y1="6" x2="48" y2="54" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#38BDF8" />
                <stop offset="50%" stopColor="#2563EB" />
                <stop offset="100%" stopColor="#1E3A8A" />
              </linearGradient>
              <linearGradient id={`pdfBadge-${uid}`} x1="6" y1="30" x2="36" y2="46" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FB7185" />
                <stop offset="50%" stopColor="#EF4444" />
                <stop offset="100%" stopColor="#B91C1C" />
              </linearGradient>
            </defs>
            <ellipse cx="33" cy="58" rx="19" ry="3.5" fill="rgba(2,6,23,0.45)" />
            {/* Back red accent sheet */}
            <rect x="20" y="11" width="32" height="43" rx="6" fill={`url(#pdfBack-${uid})`} stroke="#FCA5A5" strokeWidth="1.2" />
            {/* Main royal blue 3D document sheet */}
            <path
              d="M14 11C14 8.2 16.2 6 19 6H36L48 18V49C48 51.8 45.8 54 43 54H19C16.2 54 14 51.8 14 49V11Z"
              fill={`url(#pdfFront-${uid})`}
              stroke="#93C5FD"
              strokeWidth="1.6"
            />
            {/* Folded corner */}
            <path d="M36 6V14.5C36 16.4 37.6 18 39.5 18H48L36 6Z" fill="#BAE6FD" />
            {/* Document text lines */}
            <rect x="21" y="18" width="12" height="2.8" rx="1.4" fill="rgba(255,255,255,0.85)" />
            <rect x="21" y="24" width="20" height="2.6" rx="1.3" fill="rgba(255,255,255,0.65)" />
            <rect x="21" y="45" width="18" height="2.6" rx="1.3" fill="rgba(255,255,255,0.55)" />
            {/* Floating red PDF pill badge */}
            <rect x="7" y="30" width="30" height="13" rx="4" fill={`url(#pdfBadge-${uid})`} stroke="#FECACA" strokeWidth="1.3" />
            <text
              x="22"
              y="39.3"
              textAnchor="middle"
              fill="#FFFFFF"
              fontSize="8.8"
              fontWeight="900"
              fontFamily="system-ui, -apple-system, sans-serif"
              letterSpacing="0.5"
            >
              PDF
            </text>
          </svg>
        );

      case 'avaliacao':
        return (
          <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" className={cls}>
            <defs>
              <linearGradient id={`avBoard-${uid}`} x1="12" y1="8" x2="52" y2="58" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#1E3A8A" />
                <stop offset="100%" stopColor="#0F172A" />
              </linearGradient>
              <linearGradient id={`avPaper-${uid}`} x1="16" y1="14" x2="48" y2="52" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FFFFFF" />
                <stop offset="100%" stopColor="#E2E8F0" />
              </linearGradient>
              <linearGradient id={`avGold-${uid}`} x1="22" y1="4" x2="42" y2="15" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FEF08A" />
                <stop offset="100%" stopColor="#D97706" />
              </linearGradient>
              <linearGradient id={`avGreen-${uid}`} x1="24" y1="21" x2="40" y2="37" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#4ADE80" />
                <stop offset="100%" stopColor="#15803D" />
              </linearGradient>
            </defs>
            <ellipse cx="32" cy="58.5" rx="18" ry="3.2" fill="rgba(2,6,23,0.45)" />
            {/* Clipboard frame */}
            <rect x="12" y="10" width="40" height="46" rx="7" fill={`url(#avBoard-${uid})`} stroke="#60A5FA" strokeWidth="1.5" />
            {/* Inner bright document sheet */}
            <rect x="16.5" y="15" width="31" height="36.5" rx="3.5" fill={`url(#avPaper-${uid})`} />
            {/* Golden clip at top */}
            <rect x="23" y="6" width="18" height="8" rx="3.5" fill={`url(#avGold-${uid})`} stroke="#FEF9C3" strokeWidth="1.2" />
            <circle cx="32" cy="10" r="1.8" fill="#78350F" />
            {/* Verified check seal */}
            <circle cx="32" cy="28" r="8.5" fill={`url(#avGreen-${uid})`} stroke="#BBF7D0" strokeWidth="1.4" />
            <path d="M28 28.2L30.8 31L36.5 25" stroke="#FFFFFF" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
            {/* Report lines */}
            <rect x="21" y="40.5" width="15" height="2.6" rx="1.3" fill="#64748B" />
            <rect x="21" y="45.5" width="11" height="2.4" rx="1.2" fill="#94A3B8" />
            {/* Golden certification ribbon */}
            <circle cx="44" cy="47" r="6" fill={`url(#avGold-${uid})`} stroke="#FEF08A" strokeWidth="1.3" />
            <path d="M41.5 52.5L40 58L44 55.8L48 58L46.5 52.5" fill="#EF4444" />
          </svg>
        );

      case 'proposta':
        return (
          <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" className={cls}>
            <defs>
              <linearGradient id={`prBack-${uid}`} x1="8" y1="12" x2="54" y2="50" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FACC15" />
                <stop offset="100%" stopColor="#D97706" />
              </linearGradient>
              <linearGradient id={`prFront-${uid}`} x1="8" y1="22" x2="56" y2="54" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#2563EB" />
                <stop offset="55%" stopColor="#1E3A8A" />
                <stop offset="100%" stopColor="#0F172A" />
              </linearGradient>
            </defs>
            <ellipse cx="32" cy="57" rx="22" ry="3.5" fill="rgba(2,6,23,0.45)" />
            {/* Folder back tab in golden yellow */}
            <path
              d="M9 17C9 14.2 11.2 12 14 12H25.5L30 16.5H50C52.8 16.5 55 18.7 55 21.5V48C55 50.8 52.8 53 50 53H14C11.2 53 9 50.8 9 48V17Z"
              fill={`url(#prBack-${uid})`}
              stroke="#FEF08A"
              strokeWidth="1.3"
            />
            {/* Peeking white commercial proposal sheet */}
            <rect x="16" y="18" width="32" height="16" rx="2.5" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1" />
            <rect x="20" y="21.5" width="14" height="2.4" rx="1.2" fill="#2563EB" />
            <rect x="20" y="25.5" width="22" height="2" rx="1" fill="#94A3B8" />
            {/* Executive navy front flap */}
            <path
              d="M7 27.5C7 24.7 9.2 22.5 12 22.5H52C54.8 22.5 57 24.7 57 27.5L54.2 49C53.8 51.6 51.6 53.5 49 53.5H15C12.4 53.5 10.2 51.6 9.8 49L7 27.5Z"
              fill={`url(#prFront-${uid})`}
              stroke="#60A5FA"
              strokeWidth="1.5"
            />
            {/* Glossy top strip */}
            <path d="M11 24.5H53" stroke="rgba(255,255,255,0.35)" strokeWidth="1.6" strokeLinecap="round" />
            {/* Golden growth/deal clasp emblem */}
            <circle cx="32" cy="38.5" r="7.5" fill={`url(#prBack-${uid})`} stroke="#FEF9C3" strokeWidth="1.4" />
            <path d="M28.5 41V37.5M32 41V35M35.5 41V36.5" stroke="#0F172A" strokeWidth="2.1" strokeLinecap="round" />
          </svg>
        );

      case 'publicidade':
        return (
          <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" className={cls}>
            <defs>
              <linearGradient id={`adBoard-${uid}`} x1="8" y1="10" x2="56" y2="48" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#38BDF8" />
                <stop offset="50%" stopColor="#2563EB" />
                <stop offset="100%" stopColor="#1E3A8A" />
              </linearGradient>
              <linearGradient id={`adCoin-${uid}`} x1="36" y1="28" x2="58" y2="52" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FEF08A" />
                <stop offset="55%" stopColor="#FACC15" />
                <stop offset="100%" stopColor="#D97706" />
              </linearGradient>
            </defs>
            <ellipse cx="31" cy="57" rx="20" ry="3.5" fill="rgba(2,6,23,0.45)" />
            {/* Digital ad billboard screen */}
            <rect x="8" y="10" width="44" height="31" rx="6.5" fill={`url(#adBoard-${uid})`} stroke="#93C5FD" strokeWidth="1.6" />
            <rect x="13" y="15" width="34" height="21" rx="3" fill="#0B162F" fillOpacity="0.55" />
            {/* Stand */}
            <rect x="27.5" y="41" width="5" height="9" rx="1.5" fill="#475569" />
            <rect x="20" y="49" width="20" height="4" rx="2" fill="#1E293B" stroke="#64748B" strokeWidth="1" />
            {/* AD text & highlight bars */}
            <text
              x="25"
              y="29.5"
              textAnchor="middle"
              fill="#FDE047"
              fontSize="11.5"
              fontWeight="900"
              fontFamily="system-ui, -apple-system, sans-serif"
            >
              AD
            </text>
            <rect x="35" y="20" width="8" height="2.4" rx="1.2" fill="#38BDF8" />
            <rect x="35" y="25" width="6" height="2.4" rx="1.2" fill="#93C5FD" />
            <rect x="35" y="30" width="8" height="2.4" rx="1.2" fill="#4ADE80" />
            {/* Floating golden AdSense/monetization coin */}
            <circle cx="48" cy="41" r="10" fill={`url(#adCoin-${uid})`} stroke="#FEF9C3" strokeWidth="1.6" />
            <text
              x="48"
              y="45"
              textAnchor="middle"
              fill="#78350F"
              fontSize="12"
              fontWeight="900"
              fontFamily="system-ui, -apple-system, sans-serif"
            >
              $
            </text>
          </svg>
        );

      case 'notificacoes':
        return (
          <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" className={cls}>
            <defs>
              <linearGradient id={`bellGold-${uid}`} x1="16" y1="10" x2="48" y2="48" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FEF08A" />
                <stop offset="50%" stopColor="#FACC15" />
                <stop offset="100%" stopColor="#D97706" />
              </linearGradient>
              <linearGradient id={`bellBadge-${uid}`} x1="38" y1="8" x2="54" y2="24" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#34D399" />
                <stop offset="100%" stopColor="#059669" />
              </linearGradient>
            </defs>
            <ellipse cx="32" cy="57" rx="16" ry="3.2" fill="rgba(2,6,23,0.42)" />
            {/* Clapper */}
            <circle cx="32" cy="49.5" r="5" fill="#B45309" stroke="#FDE047" strokeWidth="1.2" />
            {/* Bell dome */}
            <path
              d="M32 10C22.6 10 16 17.2 16 26.5V36.5L11.5 42.5C10.8 43.5 11.5 45 12.8 45H51.2C52.5 45 53.2 43.5 52.5 42.5L48 36.5V26.5C48 17.2 41.4 10 32 10Z"
              fill={`url(#bellGold-${uid})`}
              stroke="#FEF9C3"
              strokeWidth="1.6"
            />
            {/* Top loop */}
            <circle cx="32" cy="9" r="3" fill="#F59E0B" stroke="#FEF08A" strokeWidth="1.2" />
            {/* Glossy curve */}
            <path d="M22 25C22 19.5 25.5 15.5 30 14.5" stroke="rgba(255,255,255,0.65)" strokeWidth="2.4" strokeLinecap="round" />
            {/* Unread alert dot */}
            <circle cx="46" cy="17" r="7" fill={`url(#bellBadge-${uid})`} stroke="#D1FAE5" strokeWidth="1.6" />
          </svg>
        );

      case 'mapa':
        return (
          <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" className={cls}>
            <defs>
              <linearGradient id={`mapPin-${uid}`} x1="16" y1="6" x2="48" y2="52" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FB7185" />
                <stop offset="50%" stopColor="#EF4444" />
                <stop offset="100%" stopColor="#991B1B" />
              </linearGradient>
              <linearGradient id={`mapBase-${uid}`} x1="12" y1="46" x2="52" y2="58" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#38BDF8" />
                <stop offset="100%" stopColor="#1D4ED8" />
              </linearGradient>
            </defs>
            <ellipse cx="32" cy="53" rx="20" ry="6" fill={`url(#mapBase-${uid})`} stroke="#93C5FD" strokeWidth="1.5" />
            <ellipse cx="32" cy="53" rx="11" ry="3" fill="#08142C" fillOpacity="0.5" />
            <path
              d="M32 6C21.5 6 13 14.5 13 25C13 38.5 32 52 32 52C32 52 51 38.5 51 25C51 14.5 42.5 6 32 6Z"
              fill={`url(#mapPin-${uid})`}
              stroke="#FECACA"
              strokeWidth="1.6"
            />
            <circle cx="32" cy="24" r="8" fill="#FFF1F2" stroke="#F87171" strokeWidth="1.5" />
            <circle cx="32" cy="24" r="3.5" fill="#DC2626" />
          </svg>
        );

      case 'video':
        return (
          <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" className={cls}>
            <defs>
              <linearGradient id={`vidBody-${uid}`} x1="8" y1="20" x2="56" y2="58" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#38BDF8" />
                <stop offset="52%" stopColor="#2563EB" />
                <stop offset="100%" stopColor="#1E3A8A" />
              </linearGradient>
              <linearGradient id={`vidTop-${uid}`} x1="8" y1="8" x2="56" y2="24" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FDE047" />
                <stop offset="55%" stopColor="#F59E0B" />
                <stop offset="100%" stopColor="#D97706" />
              </linearGradient>
              <linearGradient id={`vidPlay-${uid}`} x1="25" y1="30" x2="43" y2="48" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FFFFFF" />
                <stop offset="100%" stopColor="#BAE6FD" />
              </linearGradient>
            </defs>
            <ellipse cx="32" cy="58" rx="20" ry="3.5" fill="rgba(2,6,23,0.55)" />
            <rect x="9" y="22" width="46" height="32" rx="9" fill={`url(#vidBody-${uid})`} stroke="#93C5FD" strokeWidth="1.8" />
            <path d="M16 24H48C51 24 53 26 53 29V31H11V29C11 26 13 24 16 24Z" fill="rgba(255,255,255,0.22)" />
            <g transform="rotate(-8 12 22)">
              <rect x="9" y="10" width="46" height="11" rx="4" fill={`url(#vidTop-${uid})`} stroke="#FEF08A" strokeWidth="1.4" />
              <path d="M18 10L24 21H18L12 10H18Z" fill="#0F172A" fillOpacity="0.45" />
              <path d="M31 10L37 21H31L25 10H31Z" fill="#0F172A" fillOpacity="0.45" />
              <path d="M44 10L50 21H44L38 10H44Z" fill="#0F172A" fillOpacity="0.45" />
            </g>
            <circle cx="32" cy="39" r="11" fill="#0B162F" fillOpacity="0.52" stroke="#7DD3FC" strokeWidth="1.4" />
            <path d="M29 33.8L39 39L29 44.2V33.8Z" fill={`url(#vidPlay-${uid})`} />
          </svg>
        );
    }
  }
);

Studio3DVectorIcon.displayName = 'Studio3DVectorIcon';
