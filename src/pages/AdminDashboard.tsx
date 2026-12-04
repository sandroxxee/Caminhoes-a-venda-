import React from 'react';
import { useApp } from '../context/AppContext';
import { Shield, ArrowRight, Home } from 'lucide-react';
import { computePlatformMetrics } from '../utils/adminMetrics';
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
  Icon3DAdminShield,
  Icon3DVideoStudio,
} from '../components/Icons3D';

export const AdminDashboard: React.FC = () => {
  const { trucks, partners, users, auditLogs, campaigns, valuationLetters, adSenseConfig, navigate, prefetch } = useApp();
  const metrics = computePlatformMetrics(trucks, partners);
  const activeAdSlots = adSenseConfig.slots.filter((s) => s.ativo).length;

  const adminMenu = [
    {
      title: 'Moderação Pendente',
      desc: `${metrics.pendingCount} anúncios aguardando aprovação`,
      icon: Icon3DClock,
      path: '/admin/pendentes',
    },
    {
      title: 'Central de Publicidade & AdSense',
      desc: `${activeAdSlots}/${adSenseConfig.slots.length} slots AdSense (${adSenseConfig.habilitado ? 'ativo' : 'pausado'}) • campanhas e anúncios reais`,
      icon: Icon3DSparklesAI,
      path: '/admin/publicidade',
    },
    {
      title: 'Divulgação & Tráfego Pago',
      desc: `${campaigns.length} campanhas • Meta Ads (FB/IG), YouTube, Google Ads e WhatsApp`,
      icon: Icon3DMegaphone,
      path: '/admin/divulgacao',
    },
    {
      title: 'Carta de Avaliação & PDF',
      desc: `${valuationLetters.length} minutas de avaliação • gerar PDF de avaliação e PDF de anúncios`,
      icon: Icon3DAdminShield,
      path: '/admin/carta-avaliacao',
    },
    {
      title: 'Proposta Comercial Revendas (PDF)',
      desc: 'Gerador html2canvas + jsPDF com logo da loja, Estúdio IA, Feirão, Analytics e tabela de planos',
      icon: Icon3DCreditCard,
      path: '/admin/proposta-revendas',
    },
    {
      title: 'Todos os Anúncios',
      desc: `${metrics.totalListings} cadastrados • gerenciar destaques`,
      icon: Icon3DCaminhoes,
      path: '/admin/anuncios',
    },
    {
      title: 'Revendas & Lojas',
      desc: `${metrics.activePartnersCount} parceiros ativos com cadastro conferido`,
      icon: Icon3DStore,
      path: '/admin/revendas',
    },
    {
      title: 'Gestão de Usuários',
      desc: `${users.length} contas • permissões, roles e bloqueios`,
      icon: Icon3DUsers,
      path: '/admin/usuarios',
    },
    {
      title: 'Planos & Assinaturas',
      desc: 'Valores, limites e pacotes de destaque',
      icon: Icon3DCreditCard,
      path: '/admin/planos',
    },
    {
      title: 'Métricas Reais',
      desc: `${metrics.totalViews.toLocaleString('pt-BR')} views • ${metrics.totalWhatsappClicks} cliques WhatsApp`,
      icon: Icon3DChart,
      path: '/admin/metricas',
    },
    {
      title: 'Assistente IA Gemini',
      desc: 'Chat executivo e estúdio de geração de imagens',
      icon: Icon3DSparklesAI,
      path: '/admin/assistente',
    },
    {
      title: 'Editor de Aparência',
      desc: 'Telefone, e-mail, slogan e textos da home',
      icon: Icon3DAppearance,
      path: '/admin/aparencia',
    },
    {
      title: 'Painel Técnico & Supabase',
      desc: 'Puxar perfil + anúncios do Supabase para testes, rotas Express e Gemini API',
      icon: Icon3DTerminal,
      path: '/admin/desenvolvedor',
    },
    {
      title: 'Segurança & Auditoria',
      desc: `${auditLogs.length} registros de auditoria e acesso`,
      icon: Icon3DLock,
      path: '/admin/seguranca',
    },
  ];

  return (
    <div className="site-container py-8 space-y-8">
      {/* Admin Header */}
      <div className="bg-gradient-to-r from-[#0f172a] via-[#1e3a8a] to-[#0f172a] dark:from-[#0a1633] dark:via-[#0f2454] dark:to-[#0a1633] text-white p-8 rounded-3xl shadow-xl flex flex-col md:flex-row justify-between items-start md:items-center gap-6 border border-blue-500/35">
        <div className="space-y-2">
          <span className="bg-red-600 text-white text-xs font-black px-3 py-1 rounded-full uppercase tracking-wider flex items-center gap-1.5 w-fit">
            <Shield className="w-3.5 h-3.5" /> Console Administrativo
          </span>
          <h1 className="text-2xl sm:text-3xl font-black text-white text-crisp">Painel de Controle Geral</h1>
          <p className="text-sm text-slate-100 font-medium">
            Módulos operacionais completos: moderação, catálogo, usuários, métricas, aparência, auditoria e IA Gemini.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            data-testid="admin-header-proposta-revendas-btn"
            onClick={() => navigate('/admin/proposta-revendas')}
            className="btn-modern-pill bg-emerald-500 hover:bg-emerald-600 text-white px-5 py-2.5 rounded-xl text-sm font-black flex items-center gap-2 cursor-pointer shadow-lg"
          >
            Gerar Proposta Comercial Revendas (PDF) <ArrowRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => navigate('/painel')}
            onPointerEnter={() => prefetch('/painel')}
            className="btn-modern-pill bg-white/10 hover:bg-white/20 border border-white/20 text-white px-4 py-2.5 rounded-xl text-xs font-bold cursor-pointer"
          >
            Minha Conta &amp; Documentos
          </button>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="btn-modern-pill bg-white/15 hover:bg-white/25 text-white px-5 py-2.5 rounded-xl text-sm font-bold flex items-center gap-2 cursor-pointer"
          >
            <Home className="w-4 h-4" /> Ver Site Público
          </button>
        </div>
      </div>

      {/* Featured New Module Banner inside Admin */}
      <div className="bg-gradient-to-r from-emerald-950 via-[#0b1f3a] to-[#0f172a] text-white p-6 rounded-3xl border-2 border-emerald-500/50 shadow-xl flex flex-col lg:flex-row items-start lg:items-center justify-between gap-5">
        <div className="flex items-start sm:items-center gap-4">
          <div className="icon-3d-stage w-14 h-14 shrink-0">
            <Icon3DVideoStudio className="w-12 h-12" />
          </div>
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-md bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-[11px] font-black uppercase tracking-wider">
              NOVO MÓDULO B2B • HTML2CANVAS + JSPDF
            </div>
            <h2 className="text-lg sm:text-xl font-black text-white">
              Gerador de Proposta Comercial &amp; Planos em PDF para Revendas
            </h2>
            <p className="text-xs sm:text-sm text-slate-200 max-w-3xl">
              Personalize nome e logo da revenda, destaque Estúdio IA, Feirão VIP, Analytics e Laudos Bancários, compare os planos (Mensal ou Anual 20% OFF) e baixe o PDF comercial A4 pronto para enviar no WhatsApp.
            </p>
          </div>
        </div>
        <button
          type="button"
          data-testid="admin-spotlight-proposta-revendas-btn"
          onClick={() => navigate('/admin/proposta-revendas')}
          className="px-6 py-3.5 rounded-2xl bg-emerald-500 hover:bg-emerald-600 text-white text-sm font-black inline-flex items-center gap-2 shrink-0 cursor-pointer shadow-lg"
        >
          Abrir Gerador de Proposta PDF Agora <ArrowRight className="w-4 h-4" />
        </button>
      </div>

      {/* Quick KPI stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-5">
        <div className="bg-white dark:bg-[#0b162f] p-6 rounded-3xl border border-slate-200 dark:border-blue-500/25 shadow-sm space-y-2">
          <span className="text-[13px] text-slate-600 dark:text-slate-200 font-bold">Pendentes Moderação</span>
          <div className="text-3xl font-black text-amber-600 dark:text-[#facc15] tabular-nums">{metrics.pendingCount}</div>
          <button
            type="button"
            onClick={() => navigate('/admin/pendentes')}
            onPointerEnter={() => prefetch('/admin/pendentes')}
            className="btn-modern-link text-[13px] font-bold text-[#1877f2] hover:text-blue-800 dark:text-[#38bdf8] dark:hover:text-white gap-1 pt-1 cursor-pointer"
          >
            Revisar fila <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="bg-white dark:bg-[#0b162f] p-6 rounded-3xl border border-slate-200 dark:border-blue-500/25 shadow-sm space-y-2">
          <span className="text-[13px] text-slate-600 dark:text-slate-200 font-bold">Anúncios Publicados</span>
          <div className="text-3xl font-black text-emerald-600 dark:text-[#4ade80] tabular-nums">{metrics.publishedCount}</div>
          <div className="text-xs text-slate-500 dark:text-slate-300 font-medium">Ativos no ar</div>
        </div>

        <div className="bg-white dark:bg-[#0b162f] p-6 rounded-3xl border border-slate-200 dark:border-blue-500/25 shadow-sm space-y-2">
          <span className="text-[13px] text-slate-600 dark:text-slate-200 font-bold">Veículos Vendidos</span>
          <div className="text-3xl font-black text-blue-600 dark:text-[#60a5fa] tabular-nums">{metrics.soldCount}</div>
          <div className="text-xs text-slate-500 dark:text-slate-300 font-medium">Marcados pelos anunciantes</div>
        </div>

        <div className="bg-white dark:bg-[#0b162f] p-6 rounded-3xl border border-slate-200 dark:border-blue-500/25 shadow-sm space-y-2">
          <span className="text-[13px] text-slate-600 dark:text-slate-200 font-bold">Revendas Parceiras</span>
          <div className="text-3xl font-black text-purple-600 dark:text-[#c084fc] tabular-nums">{metrics.activePartnersCount}</div>
          <div className="text-xs text-slate-500 dark:text-slate-300 font-medium">Lojas cadastradas</div>
        </div>
      </div>

      {/* Admin Menu Grid with Borderless Floating 3D Sticker Icons */}
      <div className="space-y-4">
        <h2 className="text-xl font-black text-slate-900 dark:text-white text-crisp">Ferramentas Administrativas</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-5">
          {adminMenu.map((item, idx) => {
            const Icon = item.icon;
            return (
              <button
                key={idx}
                type="button"
                onClick={() => navigate(item.path)}
                onPointerEnter={() => prefetch(item.path)}
                onFocus={() => prefetch(item.path)}
                className="btn-modern-cat text-left bg-white dark:bg-[#0b162f] hover:bg-slate-50 dark:hover:bg-[#102044] p-6 rounded-3xl border border-slate-200 dark:border-blue-500/20 shadow-sm cursor-pointer flex items-center justify-between gap-3 group"
              >
                <div className="flex items-center gap-4 relative z-10">
                  <div className="icon-3d-stage w-15 h-15 shrink-0">
                    <Icon className="w-12 h-12" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-[15px] font-extrabold text-slate-900 dark:text-white text-crisp group-hover:text-[#1877f2] dark:group-hover:text-[#fde047] transition-colors duration-150">
                      {item.title}
                    </h3>
                    <p className="text-[13px] text-slate-600 dark:text-slate-300 font-medium leading-snug">{item.desc}</p>
                  </div>
                </div>
                <ArrowRight className="w-5 h-5 text-slate-400 dark:text-slate-300 group-hover:text-[#1877f2] dark:group-hover:text-[#fde047] group-hover:translate-x-1 transition-transform duration-200 shrink-0 relative z-10" />
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
