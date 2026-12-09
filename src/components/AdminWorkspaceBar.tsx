import React, { memo } from 'react';
import { LayoutDashboard, Briefcase, Megaphone, Settings2, CheckSquare, LayoutGrid } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  ADMIN_GROUPS,
  getAdminRoutesByGroup,
  resolveAdminNavigationContext,
  type AdminGroupId,
} from '../utils/adminNavigation';
import { MOBILE_ADMIN_SHEET_EVENT } from '../utils/mobileNavigation';

const GROUP_ICONS: Record<AdminGroupId, React.ComponentType<{ className?: string }>> = {
  operacao: CheckSquare,
  comercial: Briefcase,
  marketing: Megaphone,
  sistema: Settings2,
};

export const AdminWorkspaceBar: React.FC = memo(() => {
  const { activeRoute, trucks, navigate, prefetch } = useApp();
  const pendingCount = trucks.filter((t) => t.status_publicacao === 'pendente').length;
  const ctx = resolveAdminNavigationContext(activeRoute);

  const primaryRouteForGroup = (groupId: AdminGroupId): string => {
    const routes = getAdminRoutesByGroup(groupId);
    return routes[0]?.path || '/admin';
  };

  return (
    <div
      data-testid="admin-workspace-bar"
      className="no-print bg-white/95 dark:bg-[#081229]/95 border-b border-slate-200 dark:border-blue-500/25 shadow-xs"
    >
      <div className="site-container py-2 space-y-2">
        {/* Top Row: Domain Group Switcher — icon-only on mobile (<768px) */}
        <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-0.5">
          <button
            type="button"
            data-testid="admin-mobile-modules-btn"
            aria-label="Módulos do painel admin"
            title="Módulos"
            onClick={() => window.dispatchEvent(new CustomEvent(MOBILE_ADMIN_SHEET_EVENT))}
            className="md:hidden inline-flex items-center justify-center w-9 h-9 rounded-lg text-xs font-extrabold whitespace-nowrap shrink-0 cursor-pointer bg-[#1877f2] text-white shadow-xs"
          >
            <LayoutGrid className="w-4 h-4" />
            <span className="sr-only">Módulos</span>
          </button>

          <button
            type="button"
            aria-label="Visão Geral do Painel Admin"
            title="Visão Geral"
            onClick={() => navigate('/admin')}
            onPointerEnter={() => prefetch('/admin')}
            className="inline-flex items-center justify-center md:gap-1.5 w-9 md:w-auto h-9 md:h-auto px-0 md:px-3 md:py-1.5 rounded-lg text-xs font-extrabold whitespace-nowrap shrink-0 cursor-pointer bg-slate-100 hover:bg-blue-50 text-slate-800 hover:text-[#1877f2] dark:bg-[#0d1c40] dark:hover:bg-[#132856] dark:text-slate-100 dark:hover:text-[#38bdf8] border border-slate-200 dark:border-blue-500/30 transition-colors"
          >
            <LayoutDashboard className="w-4 h-4 md:w-3.5 md:h-3.5" />
            <span className="sr-only md:not-sr-only">Visão Geral</span>
          </button>

          {ADMIN_GROUPS.map((group) => {
            const Icon = GROUP_ICONS[group.id];
            const isActive = ctx.activeGroup === group.id;
            const targetPath = primaryRouteForGroup(group.id);
            return (
              <button
                key={group.id}
                type="button"
                aria-label={group.label}
                title={group.label}
                onClick={() => navigate(targetPath)}
                onPointerEnter={() => prefetch(targetPath)}
                className={`relative inline-flex items-center justify-center md:gap-1.5 min-w-[36px] md:min-w-0 h-9 md:h-auto px-2 md:px-3 md:py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  isActive
                    ? 'bg-[#1877f2] text-white shadow-xs'
                    : 'bg-transparent hover:bg-slate-100 dark:hover:bg-[#0d1c40] text-slate-700 dark:text-slate-300'
                }`}
              >
                <Icon className="w-4 h-4 md:w-3.5 md:h-3.5 shrink-0" />
                <span className="sr-only md:not-sr-only">{group.label}</span>
                {group.id === 'operacao' && pendingCount > 0 && (
                  <span
                    className={`ml-1 md:ml-0 px-1.5 py-0.5 rounded-full text-[10px] font-black tabular-nums ${
                      isActive ? 'bg-amber-400 text-slate-950' : 'bg-amber-500 text-slate-950'
                    }`}
                  >
                    {pendingCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Bottom Row: 1-Click Sibling Sub-pages inside the active workflow group */}
        <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pt-0.5 border-t border-slate-100 dark:border-blue-900/50">
          {ctx.groupRoutes.map((route) => {
            const isCurrent = ctx.currentPath === route.path;
            return (
              <button
                key={route.path}
                type="button"
                data-testid={`admin-subnav-${route.path.replace('/admin/', '')}`}
                onClick={() => navigate(route.path)}
                onPointerEnter={() => prefetch(route.path)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  isCurrent
                    ? 'bg-blue-50 text-[#1877f2] border border-blue-200 dark:bg-blue-500/20 dark:text-[#38bdf8] dark:border-blue-400/40'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-300 dark:hover:text-white dark:hover:bg-white/5 border border-transparent'
                }`}
              >
                <span>{route.shortLabel}</span>
                {route.path === '/admin/pendentes' && pendingCount > 0 && (
                  <span className="px-1.5 rounded-full bg-amber-500 text-slate-950 text-[10px] font-black tabular-nums">
                    {pendingCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
});

AdminWorkspaceBar.displayName = 'AdminWorkspaceBar';
