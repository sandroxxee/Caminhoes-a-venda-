import React, { memo } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Home,
  LayoutDashboard,
  LayoutGrid,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { resolveWorkspaceBarActions } from '../utils/workspaceChrome';

interface NavigationBackBarProps {
  categoriesExpanded?: boolean;
  onToggleCategories?: () => void;
}

export const NavigationBackBar: React.FC<NavigationBackBarProps> = memo(
  ({ categoriesExpanded = false, onToggleCategories }) => {
    const {
      activeRoute,
      currentUser,
      permissions,
      navigate,
      goBack,
      goForward,
      canGoBack,
      canGoForward,
      backDestination,
      forwardDestination,
      routeBreadcrumbs,
      prefetch,
    } = useApp();

    const currentPath = (activeRoute || '/').split('?')[0];
    if (currentPath === '/') {
      return null;
    }

    const backLabel = backDestination?.label || 'Início';
    const actions = resolveWorkspaceBarActions({
      pathname: activeRoute,
      isAuthenticated: Boolean(currentUser),
      canAccessAdmin: Boolean(permissions?.canAccessAdmin),
    });

    return (
      <div
        data-testid="navigation-back-bar"
        className="no-print bg-slate-50/95 dark:bg-[#050d22]/95 border-b border-slate-200/85 dark:border-blue-950/75 transition-colors duration-150"
      >
        <div className="site-container py-1 flex items-center justify-between gap-2 sm:gap-3 min-h-[42px] sm:min-h-[38px]">
          {/* Left: Back & Forward controls + Breadcrumb trail */}
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                data-testid="nav-back-btn"
                onClick={() => goBack()}
                onPointerEnter={() => {
                  if (backDestination?.route) prefetch(backDestination.route);
                }}
                disabled={!canGoBack}
                aria-label={`Voltar para ${backLabel}`}
                title={`Voltar para ${backLabel} (Alt + ←)`}
                className="inline-flex items-center justify-center md:gap-1.5 w-9 md:w-auto h-9 md:h-7 px-0 md:px-2.5 rounded-lg bg-white hover:bg-blue-50 text-slate-800 hover:text-[#1d4ed8] border border-slate-200/90 dark:bg-[#0b1836] dark:hover:bg-[#132856] dark:text-white dark:hover:text-[#38bdf8] dark:border-blue-500/30 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors disabled:opacity-40"
              >
                <ArrowLeft className="w-4 h-4 md:w-3.5 md:h-3.5 shrink-0" />
                <span className="sr-only md:not-sr-only">Voltar</span>
                <span
                  className="hidden md:inline text-slate-400 dark:text-slate-500 font-normal"
                  aria-hidden="true"
                >
                  ·
                </span>
                <span className="hidden md:inline text-slate-600 dark:text-slate-300 font-medium max-w-[130px] truncate">
                  {backLabel}
                </span>
              </button>

              {canGoForward && forwardDestination && (
                <button
                  type="button"
                  data-testid="nav-forward-btn"
                  onClick={goForward}
                  onPointerEnter={() => prefetch(forwardDestination.route)}
                  aria-label={`Avançar para ${forwardDestination.label}`}
                  title={`Avançar para ${forwardDestination.label} (Alt + →)`}
                  className="inline-flex items-center justify-center w-9 h-9 sm:w-7 sm:h-7 rounded-lg bg-white hover:bg-blue-50 text-slate-700 hover:text-[#1d4ed8] border border-slate-200/90 dark:bg-[#0b1836] dark:hover:bg-[#132856] dark:text-slate-200 dark:hover:text-[#38bdf8] dark:border-blue-500/30 cursor-pointer shrink-0 transition-colors"
                >
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <span
              className="hidden sm:block h-3.5 w-px bg-slate-200 dark:bg-blue-900/70 shrink-0"
              aria-hidden="true"
            />

            <nav
              aria-label="Trilha de navegação"
              className="hidden sm:flex items-center gap-1 text-xs min-w-0 overflow-x-auto scrollbar-none"
            >
              {routeBreadcrumbs.map((crumb, idx) => {
                const isLast = idx === routeBreadcrumbs.length - 1;
                return (
                  <React.Fragment key={`${crumb.path}-${idx}`}>
                    {idx > 0 && (
                      <ChevronRight
                        className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0"
                        aria-hidden="true"
                      />
                    )}
                    {isLast ? (
                      <span
                        aria-current="page"
                        className="font-bold text-slate-900 dark:text-white truncate max-w-[160px] lg:max-w-[260px]"
                      >
                        {crumb.label}
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => navigate(crumb.path)}
                        onPointerEnter={() => prefetch(crumb.path)}
                        className="font-medium text-slate-600 hover:text-[#1d4ed8] dark:text-slate-300 dark:hover:text-[#38bdf8] hover:underline whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                      >
                        {crumb.label}
                      </button>
                    )}
                  </React.Fragment>
                );
              })}
            </nav>
          </div>

          {/* Right: Optional catalog category toggle + recentering Main Menu button */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {actions.canToggleCategories && onToggleCategories && (
              <button
                type="button"
                data-testid="nav-toggle-categories-btn"
                onClick={onToggleCategories}
                aria-expanded={categoriesExpanded}
                aria-label={categoriesExpanded ? 'Ocultar categorias' : 'Mostrar categorias'}
                title={categoriesExpanded ? 'Ocultar categorias' : 'Mostrar categorias'}
                className="inline-flex items-center justify-center md:gap-1.5 w-9 md:w-auto h-9 md:h-7 px-0 md:px-2.5 rounded-lg bg-white hover:bg-blue-50 text-slate-700 hover:text-[#1d4ed8] border border-slate-200/90 dark:bg-[#0b1836] dark:hover:bg-[#132856] dark:text-slate-200 dark:hover:text-[#38bdf8] dark:border-blue-500/30 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors"
              >
                <LayoutGrid className="w-4 h-4 md:w-3.5 md:h-3.5 shrink-0" />
                <span className="sr-only md:not-sr-only">Categorias</span>
                {categoriesExpanded ? (
                  <ChevronUp className="hidden md:inline-block w-3.5 h-3.5 shrink-0" />
                ) : (
                  <ChevronDown className="hidden md:inline-block w-3.5 h-3.5 shrink-0" />
                )}
              </button>
            )}

            {actions.siteShortcut && (
              <button
                type="button"
                data-testid="nav-home-shortcut-btn"
                onClick={() => navigate(actions.siteShortcut!.route)}
                onPointerEnter={() => prefetch(actions.siteShortcut!.route)}
                aria-label={actions.siteShortcut.ariaLabel}
                title={actions.siteShortcut.ariaLabel}
                className="hidden sm:inline-flex items-center gap-1 h-7 px-2 rounded-lg text-xs font-semibold text-slate-600 hover:text-[#1d4ed8] hover:bg-slate-200/50 dark:text-slate-300 dark:hover:text-[#38bdf8] dark:hover:bg-white/5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                <Home className="w-3.5 h-3.5 shrink-0" />
                <span>{actions.siteShortcut.label}</span>
              </button>
            )}

            <button
              type="button"
              data-testid="nav-main-menu-btn"
              onClick={() => navigate(actions.primary.route)}
              onPointerEnter={() => prefetch(actions.primary.route)}
              aria-label={actions.primary.ariaLabel}
              title={actions.primary.ariaLabel}
              className={
                actions.primary.isPrimaryHub
                  ? 'inline-flex items-center justify-center md:gap-1.5 w-9 md:w-auto h-9 md:h-7 px-0 md:px-3 rounded-lg bg-[#1d4ed8] hover:bg-[#1e40af] text-white dark:bg-[#1877f2] dark:hover:bg-[#1465d1] text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 transition-colors'
                  : 'inline-flex items-center justify-center md:gap-1.5 w-9 md:w-auto h-9 md:h-7 px-0 md:px-2.5 rounded-lg bg-white hover:bg-blue-50 text-slate-800 hover:text-[#1d4ed8] border border-slate-200/90 dark:bg-[#0b1836] dark:hover:bg-[#132856] dark:text-slate-100 dark:hover:text-[#38bdf8] dark:border-blue-500/30 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors'
              }
            >
              {actions.primary.isPrimaryHub ? (
                <LayoutDashboard className="w-4 h-4 md:w-3.5 md:h-3.5 shrink-0" />
              ) : (
                <Home className="w-4 h-4 md:w-3.5 md:h-3.5 shrink-0" />
              )}
              <span className="sr-only md:not-sr-only">{actions.primary.label}</span>
              {actions.primary.contextHint && (
                <span className="hidden md:inline text-white/80 font-medium">
                  · {actions.primary.contextHint}
                </span>
              )}
            </button>
          </div>
        </div>
      </div>
    );
  }
);

NavigationBackBar.displayName = 'NavigationBackBar';
