import React, { useEffect, useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import {
  Shield,
  ArrowRight,
  Home,
  Eye,
  EyeOff,
  CheckCircle2,
  Circle,
  Sparkles,
} from 'lucide-react';
import { computePlatformMetrics } from '../utils/adminMetrics';
import {
  fetchAdminAuditLogsApi,
  fetchAdminReportsApi,
  fetchListingMetricsSummaryApi,
  type ListingMetricsSummaryApiData,
} from '../services/adminPersistenceService';
import {
  ADMIN_GROUPS,
  computeResaleReadinessChecklist,
  getAdminRoutesByGroup,
} from '../utils/adminNavigation';
import { AdminNewListingAlertsCard } from '../components/AdminNewListingAlertsCard';
import {
  Icon3DClock,
  Icon3DCaminhoes,
  Icon3DStore,
  Icon3DUsers,
  Icon3DCreditCard,
  Icon3DChart,
  Icon3DSparklesAI,
  Icon3DAppearance,
  Icon3DTerminal,
  Icon3DLock,
  Icon3DMegaphone,
  Icon3DPdfs,
  Icon3DAvaliacao,
  Icon3DProposta,
  Icon3DPublicidade,
  Icon3DSeo,
  Icon3DGuiaVideo,
} from '../components/Icons3D';

const HIDE_TECH_STORAGE_KEY = 'cv_admin_hide_technical_v1';

export const AdminDashboard: React.FC = () => {
  const {
    trucks,
    partners,
    users,
    planos,
    vipUserIds,
    siteSettings,
    auditLogs,
    campaigns,
    valuationLetters,
    adSenseConfig,
    showToast,
    navigate,
    prefetch,
  } = useApp();

  const [hideTechnical, setHideTechnical] = useState<boolean>(() => {
    try {
      return typeof window !== 'undefined' && window.localStorage.getItem(HIDE_TECH_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });

  const toggleHideTechnical = () => {
    setHideTechnical((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(HIDE_TECH_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // ignore storage quota
      }
      return next;
    });
  };

  const [serverMetrics, setServerMetrics] = useState<ListingMetricsSummaryApiData | null>(null);
  const [serverAuditCount, setServerAuditCount] = useState<number | null>(null);
  const [openReportsCount, setOpenReportsCount] = useState<number>(0);

  useEffect(() => {
    let active = true;
    void fetchListingMetricsSummaryApi('30d').then((res) => {
      if (active && res.ok && res.summary) {
        setServerMetrics(res.summary);
      }
    });
    void fetchAdminAuditLogsApi({ limit: 200 }).then((res) => {
      if (active && res.ok && Array.isArray(res.logs)) {
        setServerAuditCount(res.logs.length);
      }
    });
    void fetchAdminReportsApi('aberta').then((res) => {
      if (active && res.ok && typeof res.openCount === 'number') {
        setOpenReportsCount(res.openCount);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const metrics = computePlatformMetrics(trucks, partners);
  const activeAdSlots = adSenseConfig.slots.filter((s) => s.ativo).length;

  const readiness = useMemo(
    () =>
      computeResaleReadinessChecklist({
        siteSettings,
        planos,
        partners,
        trucks,
      }),
    [siteSettings, planos, partners, trucks]
  );

  const metaByPath: Record<
    string,
    { desc: string; icon: React.ComponentType<{ className?: string }>; badge?: string }
  > = {
    '/admin/inteligencia': {
      desc: `${metrics.pendingCount} pendente(s) • ${openReportsCount} denúncia(s) • qualidade, preços, confiança e 7d`,
      icon: Icon3DSparklesAI,
      badge: 'Central Única',
    },
    '/admin/pendentes': {
      desc: `${metrics.pendingCount} anúncio(s) aguardando aprovação`,
      icon: Icon3DClock,
      badge: metrics.pendingCount > 0 ? `${metrics.pendingCount} pendente(s)` : undefined,
    },
    '/admin/anuncios': {
      desc: `${metrics.totalListings} cadastrados • gerenciar destaques e status`,
      icon: Icon3DCaminhoes,
    },
    '/admin/denuncias': {
      desc: `${openReportsCount} denúncia(s) aberta(s) • pausa automática e anti-golpe`,
      icon: Icon3DLock,
      badge: openReportsCount > 0 ? `${openReportsCount} aberta(s)` : undefined,
    },
    '/admin/planos': {
      desc: `${planos.filter((p) => p.ativo).length} planos ativos • editar preços, cotas e ${vipUserIds.length} VIP(s)`,
      icon: Icon3DCreditCard,
    },
    '/admin/proposta-revendas': {
      desc: 'Gerador html2canvas + jsPDF com logo da loja e tabela de planos',
      icon: Icon3DProposta,
    },
    '/admin/revendas': {
      desc: `${metrics.activePartnersCount} parceiros ativos com cadastro conferido`,
      icon: Icon3DStore,
    },
    '/admin/usuarios': {
      desc: `${users.length} contas • permissões, cargos, VIP e bloqueios`,
      icon: Icon3DUsers,
    },
    '/admin/publicidade': {
      desc: `${activeAdSlots}/${adSenseConfig.slots.length} slots AdSense (${adSenseConfig.habilitado ? 'ativo' : 'pausado'}) • campanhas`,
      icon: Icon3DPublicidade,
    },
    '/admin/divulgacao': {
      desc: `${campaigns.length} campanhas • 23 canais, Tráfego Pago, XML DMS, Telegram e WhatsApp`,
      icon: Icon3DMegaphone,
    },
    '/admin/pdfs': {
      desc: '11 geradores reunidos: Ficha, Dossiê IA, Catálogo, Carta, Autorização, Recibo, Contrato e WhatsApp',
      icon: Icon3DPdfs,
    },
    '/admin/carta-avaliacao': {
      desc: `${valuationLetters.length} minutas de avaliação • PDF bancário`,
      icon: Icon3DAvaliacao,
    },
    '/admin/aparencia': {
      desc: 'Marca White-Label, capa, contatos, ícones e kit exportável',
      icon: Icon3DAppearance,
    },
    '/admin/seo': {
      desc: 'Meta tags OpenGraph, templates de caminhões no Google e sitemap.xml dinâmico',
      icon: Icon3DSeo,
      badge: 'Google SEO',
    },
    '/admin/metricas': {
      desc: serverMetrics
        ? `30d servidor: ${serverMetrics.totalDetailViews} views • ${serverMetrics.totalWhatsappClicks} cliques WhatsApp • ${serverMetrics.partnerLeadsCount} leads LGPD`
        : `${metrics.totalViews.toLocaleString('pt-BR')} views • ${metrics.totalWhatsappClicks} cliques WhatsApp`,
      icon: Icon3DChart,
    },
    '/admin/assistente': {
      desc: 'Chat executivo e estúdio de apoio comercial',
      icon: Icon3DSparklesAI,
    },
    '/admin/seguranca': {
      desc:
        serverAuditCount !== null
          ? `${serverAuditCount} evento(s) auditado(s) no servidor`
          : `${auditLogs.length} registros locais`,
      icon: Icon3DLock,
    },
    '/admin/desenvolvedor': {
      desc: 'Rotas Express, checklist Go-Live, Supabase e Gemini API',
      icon: Icon3DTerminal,
    },
    '/admin/guia-video': {
      desc: 'Pipeline local Canvas/FFmpeg (MP4, Facebook e Montador Comercial Google Flow)',
      icon: Icon3DGuiaVideo,
    },
  };

  return (
    <div className="site-container py-8 space-y-8">
      {/* Admin Header */}
      <div className="bg-gradient-to-r from-[#0f172a] via-[#1e3a8a] to-[#0f172a] dark:from-[#0a1633] dark:via-[#0f2454] dark:to-[#0a1633] text-white p-6 sm:p-8 rounded-3xl shadow-xl flex flex-col lg:flex-row justify-between items-start lg:items-center gap-6 border border-blue-500/35">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="bg-red-600 text-white text-xs font-black px-3 py-1 rounded-full uppercase tracking-wider flex items-center gap-1.5 w-fit">
              <Shield className="w-3.5 h-3.5" /> Console Administrativo
            </span>
            <button
              type="button"
              data-testid="admin-toggle-technical-btn"
              onClick={toggleHideTechnical}
              className="bg-white/10 hover:bg-white/20 border border-white/20 text-xs font-bold px-3 py-1 rounded-full inline-flex items-center gap-1.5 cursor-pointer transition"
            >
              {hideTechnical ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
              <span>
                {hideTechnical ? 'Modo Entrega (Técnico oculto)' : 'Ocultar Menus Técnicos'}
              </span>
            </button>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-white text-crisp">
            Painel de Controle Geral
          </h1>
          <p className="text-sm text-slate-100 font-medium max-w-2xl">
            Fluxo simplificado por etapa: operação diária, planos e revenda do portal, marketing/documentos e sistema.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            data-testid="admin-header-inteligencia-btn"
            onClick={() => navigate('/admin/inteligencia')}
            onPointerEnter={() => prefetch('/admin/inteligencia')}
            className="btn-modern-pill bg-emerald-500 hover:bg-emerald-600 text-white px-4 py-2.5 rounded-xl text-xs sm:text-sm font-black flex items-center gap-2 cursor-pointer shadow-lg"
          >
            Central de Inteligência <ArrowRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            data-testid="admin-header-central-pdfs-btn"
            onClick={() => navigate('/admin/pdfs')}
            onPointerEnter={() => prefetch('/admin/pdfs')}
            className="btn-modern-pill bg-[#1877f2] hover:bg-[#1465d1] text-white px-4 py-2.5 rounded-xl text-xs sm:text-sm font-black flex items-center gap-2 cursor-pointer shadow-lg"
          >
            Central de PDFs <ArrowRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            data-testid="admin-header-planos-btn"
            onClick={() => navigate('/admin/planos')}
            onPointerEnter={() => prefetch('/admin/planos')}
            className="btn-modern-pill bg-amber-400 hover:bg-amber-300 text-slate-950 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-black flex items-center gap-2 cursor-pointer shadow-lg"
          >
            Planos &amp; VIP <ArrowRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            data-testid="admin-header-proposta-revendas-btn"
            onClick={() => navigate('/admin/proposta-revendas')}
            className="btn-modern-pill bg-emerald-500 hover:bg-emerald-600 text-white px-4 py-2.5 rounded-xl text-xs sm:text-sm font-black flex items-center gap-2 cursor-pointer shadow-lg"
          >
            Proposta PDF Revendas <ArrowRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="btn-modern-pill bg-white/15 hover:bg-white/25 text-white px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-2 cursor-pointer"
          >
            <Home className="w-4 h-4" /> Ver Site
          </button>
        </div>
      </div>

      {/* Quick KPI stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-5">
        <div className="bg-white dark:bg-[#0b162f] p-5 rounded-3xl border border-slate-200 dark:border-blue-500/25 shadow-sm space-y-1.5">
          <span className="text-[13px] text-slate-600 dark:text-slate-200 font-bold">
            Pendentes Moderação
          </span>
          <div className="text-3xl font-black text-amber-600 dark:text-[#facc15] tabular-nums">
            {metrics.pendingCount}
          </div>
          <button
            type="button"
            onClick={() => navigate('/admin/pendentes')}
            onPointerEnter={() => prefetch('/admin/pendentes')}
            className="btn-modern-link text-xs font-bold text-[#1877f2] hover:text-blue-800 dark:text-[#38bdf8] dark:hover:text-white gap-1 pt-0.5 cursor-pointer"
          >
            Revisar fila agora <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="bg-white dark:bg-[#0b162f] p-5 rounded-3xl border border-slate-200 dark:border-blue-500/25 shadow-sm space-y-1.5">
          <span className="text-[13px] text-slate-600 dark:text-slate-200 font-bold">
            Anúncios Publicados
          </span>
          <div className="text-3xl font-black text-emerald-600 dark:text-[#4ade80] tabular-nums">
            {metrics.publishedCount}
          </div>
          <button
            type="button"
            onClick={() => navigate('/admin/anuncios')}
            onPointerEnter={() => prefetch('/admin/anuncios')}
            className="btn-modern-link text-xs font-bold text-[#1877f2] dark:text-[#38bdf8] gap-1 pt-0.5 cursor-pointer"
          >
            Gerenciar catálogo <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="bg-white dark:bg-[#0b162f] p-5 rounded-3xl border border-slate-200 dark:border-blue-500/25 shadow-sm space-y-1.5">
          <span className="text-[13px] text-slate-600 dark:text-slate-200 font-bold">
            Veículos Vendidos
          </span>
          <div className="text-3xl font-black text-blue-600 dark:text-[#60a5fa] tabular-nums">
            {metrics.soldCount}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-300 font-medium">
            Marcados pelos anunciantes
          </div>
        </div>

        <div className="bg-white dark:bg-[#0b162f] p-5 rounded-3xl border border-slate-200 dark:border-blue-500/25 shadow-sm space-y-1.5">
          <span className="text-[13px] text-slate-600 dark:text-slate-200 font-bold">
            Revendas &amp; VIPs
          </span>
          <div className="text-3xl font-black text-purple-600 dark:text-[#c084fc] tabular-nums">
            {metrics.activePartnersCount}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-300 font-medium">
            {vipUserIds.length} conta(s) VIP sem anúncios
          </div>
        </div>
      </div>

      {/* Notificações de Novos Anúncios: Conferência, Artes, Descrição, Facebook e Aviso ao Criador */}
      <AdminNewListingAlertsCard
        onNavigate={(route) => navigate(route)}
        onNotifyToast={(msg, type) => showToast(msg, type)}
      />

      {/* Checklist de Entrega / Prontidão para Revenda */}
      <div
        data-testid="admin-resale-readiness-card"
        className="bg-white dark:bg-[#0b162f] p-6 rounded-3xl border border-slate-200 dark:border-blue-500/25 shadow-sm space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
                Checklist Rápido para Revenda / Entrega do Portal
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Configure em 4 passos antes de entregar o site ao comprador ou iniciar operação própria.
              </p>
            </div>
          </div>
          <span className="px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-black tabular-nums">
            {readiness.completedCount}/{readiness.totalCount} concluídos
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          {readiness.items.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => navigate(item.route)}
              onPointerEnter={() => prefetch(item.route)}
              className="text-left p-4 rounded-2xl border border-slate-200 dark:border-blue-500/20 bg-slate-50/70 dark:bg-[#060f24] hover:border-[#1877f2] transition cursor-pointer flex flex-col justify-between gap-2.5"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  {item.done ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  ) : (
                    <Circle className="w-4 h-4 text-amber-500 shrink-0" />
                  )}
                  <span className="text-xs font-black text-slate-900 dark:text-white">
                    {item.label}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
                  {item.detail}
                </p>
              </div>
              <span className="text-[11px] font-extrabold text-[#1877f2] dark:text-[#38bdf8] inline-flex items-center gap-1">
                {item.actionLabel} <ArrowRight className="w-3 h-3" />
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Grouped Admin Workflows */}
      <div className="space-y-8">
        {ADMIN_GROUPS.map((group) => {
          const routes = getAdminRoutesByGroup(group.id, { hideTechnical });
          if (routes.length === 0) return null;
          return (
            <section key={group.id} className="space-y-3.5">
              <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
                <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white text-crisp">
                  {group.label}
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300 font-medium">
                  {group.subtitle}
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-4">
                {routes.map((route) => {
                  const meta = metaByPath[route.path] || {
                    desc: route.description,
                    icon: Icon3DTerminal,
                  };
                  const Icon = meta.icon;
                  return (
                    <button
                      key={route.path}
                      type="button"
                      data-testid={`admin-card-${route.path.replace('/admin/', '')}`}
                      onClick={() => navigate(route.path)}
                      onPointerEnter={() => prefetch(route.path)}
                      onFocus={() => prefetch(route.path)}
                      className="btn-modern-cat text-left bg-white dark:bg-[#0b162f] hover:bg-slate-50 dark:hover:bg-[#102044] p-5 rounded-3xl border border-slate-200 dark:border-blue-500/20 shadow-sm cursor-pointer flex items-center justify-between gap-3 group"
                    >
                      <div className="flex items-center gap-3.5 relative z-10 min-w-0">
                        <div className="icon-3d-stage w-14 h-14 shrink-0">
                          <Icon className="w-13 h-13 lg:w-14 lg:h-14" />
                        </div>
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <h3 className="text-[15px] font-extrabold text-slate-900 dark:text-white text-crisp group-hover:text-[#1877f2] dark:group-hover:text-[#fde047] transition-colors duration-150">
                              {route.label}
                            </h3>
                            {meta.badge && (
                              <span className="px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black">
                                {meta.badge}
                              </span>
                            )}
                          </div>
                          <p className="text-[12px] text-slate-600 dark:text-slate-300 font-medium leading-snug">
                            {meta.desc}
                          </p>
                        </div>
                      </div>
                      <ArrowRight className="w-5 h-5 text-slate-400 dark:text-slate-300 group-hover:text-[#1877f2] dark:group-hover:text-[#fde047] group-hover:translate-x-1 transition-transform duration-200 shrink-0 relative z-10" />
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>

      {/* Spotlight B2B Card preserved at bottom */}
      <div className="bg-gradient-to-r from-emerald-950 via-[#0b1f3a] to-[#0f172a] text-white p-6 rounded-3xl border-2 border-emerald-500/50 shadow-xl flex flex-col lg:flex-row items-start lg:items-center justify-between gap-5">
        <div className="flex items-start sm:items-center gap-4">
          <div className="icon-3d-stage w-14 h-14 shrink-0">
            <Icon3DProposta className="w-14 h-14" />
          </div>
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-md bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-[11px] font-black uppercase tracking-wider">
              MÓDULO B2B • HTML2CANVAS + JSPDF
            </div>
            <h2 className="text-lg sm:text-xl font-black text-white">
              Gerador de Proposta Comercial &amp; Planos em PDF para Revendas
            </h2>
            <p className="text-xs sm:text-sm text-slate-200 max-w-3xl">
              Personalize nome e logo da revenda, compare os planos atualizados e baixe o PDF comercial A4 pronto para enviar no WhatsApp.
            </p>
          </div>
        </div>
        <button
          type="button"
          data-testid="admin-spotlight-proposta-revendas-btn"
          onClick={() => navigate('/admin/proposta-revendas')}
          className="px-6 py-3.5 rounded-2xl bg-emerald-500 hover:bg-emerald-600 text-white text-sm font-black inline-flex items-center gap-2 shrink-0 cursor-pointer shadow-lg"
        >
          Abrir Gerador de Proposta PDF <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
