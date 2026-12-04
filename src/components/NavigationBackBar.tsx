import React, { memo } from 'react';
import { ArrowLeft, ArrowRight, ChevronRight, Home } from 'lucide-react';
import { useApp } from '../context/AppContext';

export const NavigationBackBar: React.FC = memo(() => {
  const {
    activeRoute,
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
  const showHomeShortcut = routeBreadcrumbs.length > 2;

  return (
    <div
      data-testid="navigation-back-bar"
      className="no-print bg-slate-50/95 dark:bg-[#050d22]/95 border-b border-slate-200/85 dark:border-blue-950/75 transition-colors duration-150"
    >
      <div className="site-container py-2 flex items-center justify-between gap-3">
        {/* Left: Back & Forward controls + Breadcrumb trail */}
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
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
              className="btn-modern-pill inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-[36px] px-3.5 py-1.5 rounded-xl bg-white hover:bg-blue-50 text-slate-900 hover:text-[#1d4ed8] border border-slate-200/90 dark:bg-[#0b1836] dark:hover:bg-[#132856] dark:text-white dark:hover:text-[#38bdf8] dark:border-blue-500/30 text-xs sm:text-[13px] font-bold shadow-2xs cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-40"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              <span>Voltar</span>
              <span className="hidden sm:inline text-slate-400 dark:text-slate-500 font-normal" aria-hidden="true">
                ·
              </span>
              <span className="hidden sm:inline text-slate-600 dark:text-slate-300 font-semibold max-w-[140px] truncate">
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
                className="btn-modern-icon inline-flex items-center justify-center min-w-[40px] min-h-[40px] sm:min-w-[36px] sm:min-h-[36px] rounded-xl bg-white hover:bg-blue-50 text-slate-700 hover:text-[#1d4ed8] border border-slate-200/90 dark:bg-[#0b1836] dark:hover:bg-[#132856] dark:text-slate-200 dark:hover:text-[#38bdf8] dark:border-blue-500/30 cursor-pointer shrink-0"
              >
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>

          <span
            className="hidden md:block h-4 w-px bg-slate-200 dark:bg-blue-900/70 shrink-0"
            aria-hidden="true"
          />

          <nav
            aria-label="Trilha de navegação"
            className="flex items-center gap-1 text-xs min-w-0 overflow-x-auto scrollbar-none"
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
                      className="font-bold text-slate-900 dark:text-white truncate max-w-[180px] sm:max-w-[260px]"
                    >
                      {crumb.label}
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => navigate(crumb.path)}
                      onPointerEnter={() => prefetch(crumb.path)}
                      className="font-semibold text-slate-600 hover:text-[#1d4ed8] dark:text-slate-300 dark:hover:text-[#38bdf8] hover:underline whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                    >
                      {crumb.label}
                    </button>
                  )}
                </React.Fragment>
              );
            })}
          </nav>
        </div>

        {/* Right: Quick Home shortcut on deep nested routes */}
        {showHomeShortcut && (
          <button
            type="button"
            data-testid="nav-home-shortcut-btn"
            onClick={() => navigate('/')}
            onPointerEnter={() => prefetch('/')}
            aria-label="Ir para o Início"
            className="btn-modern-link inline-flex items-center gap-1.5 min-h-[36px] px-2.5 text-xs font-bold text-slate-600 hover:text-[#1d4ed8] dark:text-slate-300 dark:hover:text-[#38bdf8] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Home className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden xs:inline sm:inline">Início</span>
          </button>
        )}
      </div>
    </div>
  );
});

NavigationBackBar.displayName = 'NavigationBackBar';
