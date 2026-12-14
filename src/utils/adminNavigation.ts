import type { PartnerStore, PlanItem, TruckItem } from '../types';
import type { SiteSettings } from './siteAppearance';

export type AdminGroupId = 'operacao' | 'comercial' | 'marketing' | 'sistema';

export interface AdminRouteSpec {
  path: string;
  label: string;
  shortLabel: string;
  group: AdminGroupId;
  description: string;
  isTechnical?: boolean;
}

export interface AdminGroupMeta {
  id: AdminGroupId;
  label: string;
  subtitle: string;
}

export const ADMIN_GROUPS: readonly AdminGroupMeta[] = [
  {
    id: 'operacao',
    label: '1. Operação Diária',
    subtitle: 'Moderação de anúncios pendentes, destaques, status e exclusões',
  },
  {
    id: 'comercial',
    label: '2. Vendas, Planos & Revenda',
    subtitle: 'Preços dos planos, selos VIP, proposta B2B PDF, revendas e usuários',
  },
  {
    id: 'marketing',
    label: '3. Marketing, Docs & White-Label',
    subtitle: 'AdSense, campanhas, central de PDFs, laudos e identidade visual do site',
  },
  {
    id: 'sistema',
    label: '4. Sistema, IA & Técnico',
    subtitle: 'Métricas reais, assistente estratégico, logs de auditoria e painel dev',
  },
] as const;

export const ADMIN_ROUTE_SPECS: readonly AdminRouteSpec[] = [
  {
    path: '/admin/inteligencia',
    label: 'Central de Inteligência',
    shortLabel: 'Inteligência',
    group: 'operacao',
    description: 'Qualidade, duplicidade, confiança, preços, denúncias, renovação 7d e monitoramento',
  },
  {
    path: '/admin/pendentes',
    label: 'Moderação Pendente',
    shortLabel: 'Pendentes',
    group: 'operacao',
    description: 'Fila de conferência para aprovar ou reprovar anúncios em 1 clique',
  },
  {
    path: '/admin/anuncios',
    label: 'Todos os Anúncios',
    shortLabel: 'Anúncios',
    group: 'operacao',
    description: 'Catálogo completo, destaques, reservas, vendidos e PDFs',
  },
  {
    path: '/admin/denuncias',
    label: 'Denúncias de Anúncios',
    shortLabel: 'Denúncias',
    group: 'operacao',
    description: 'Fila de denúncias, alertas de golpe e pausa automática',
  },
  {
    path: '/admin/planos',
    label: 'Planos & Assinaturas',
    shortLabel: 'Planos & VIP',
    group: 'comercial',
    description: 'Editar preços, limites de anúncios e liberar selo VIP por conta',
  },
  {
    path: '/admin/proposta-revendas',
    label: 'Proposta Comercial PDF',
    shortLabel: 'Proposta B2B',
    group: 'comercial',
    description: 'Gerador de proposta comercial em PDF personalizada para revendas',
  },
  {
    path: '/admin/revendas',
    label: 'Revendas & Lojas',
    shortLabel: 'Revendas',
    group: 'comercial',
    description: 'Lojas parceiras, selo de cadastro conferido e estoque vinculado',
  },
  {
    path: '/admin/usuarios',
    label: 'Gestão de Usuários',
    shortLabel: 'Usuários',
    group: 'comercial',
    description: 'Contas cadastradas, cargos, bloqueio imediato e selo VIP',
  },
  {
    path: '/admin/publicidade',
    label: 'Publicidade & AdSense',
    shortLabel: 'Publicidade',
    group: 'marketing',
    description: 'Slots AdSense e campanhas com anúncios reais do portal',
  },
  {
    path: '/admin/divulgacao',
    label: 'Divulgação & Tráfego',
    shortLabel: 'Divulgação',
    group: 'marketing',
    description: 'Central 23 canais, Tráfego Pago (Meta/Google/YouTube), XML DMS, Telegram e WhatsApp',
  },
  {
    path: '/admin/pdfs',
    label: 'Central de PDFs',
    shortLabel: 'Central PDFs',
    group: 'marketing',
    description: '11 geradores: Ficha, Dossiê IA, Catálogo, Carta, Autorização, Recibo, Contrato e WhatsApp',
  },
  {
    path: '/admin/carta-avaliacao',
    label: 'Carta de Avaliação',
    shortLabel: 'Carta Banco',
    group: 'marketing',
    description: 'Minuta bancária de avaliação comercial e histórico de PDFs',
  },
  {
    path: '/admin/aparencia',
    label: 'Aparência & White-Label',
    shortLabel: 'Aparência',
    group: 'marketing',
    description: 'Capa, contatos, ícones e kit exportável para revender o portal',
  },
  {
    path: '/admin/seo',
    label: 'SEO, OpenGraph & Sitemap',
    shortLabel: 'SEO & Sitemap',
    group: 'marketing',
    description: 'Meta tags OpenGraph, templates de caminhões no Google e sitemap.xml dinâmico',
  },
  {
    path: '/admin/metricas',
    label: 'Métricas Reais',
    shortLabel: 'Métricas',
    group: 'sistema',
    description: 'Visualizações, cliques no WhatsApp e taxa de conversão',
  },
  {
    path: '/admin/assistente',
    label: 'Assistente IA Gemini',
    shortLabel: 'Assistente IA',
    group: 'sistema',
    description: 'Consultor estratégico e criação de textos/SVGs',
  },
  {
    path: '/admin/seguranca',
    label: 'Segurança & Auditoria',
    shortLabel: 'Segurança',
    group: 'sistema',
    description: 'Logs de auditoria administrativa e controle de sessão',
  },
  {
    path: '/admin/desenvolvedor',
    label: 'Painel Técnico & Supabase',
    shortLabel: 'Painel Dev',
    group: 'sistema',
    description: 'Rotas Express, checklist Go-Live, Supabase e diagnóstico Gemini',
    isTechnical: true,
  },
  {
    path: '/admin/guia-video',
    label: 'Guia de Vídeo Local',
    shortLabel: 'Guia Vídeo',
    group: 'sistema',
    description: 'Pipeline local Canvas/FFmpeg (MP4, Facebook e Montador Comercial Google Flow)',
    isTechnical: true,
  },
] as const;

export function normalizeAdminPath(pathname: string): string {
  const clean = (pathname || '/admin').split('?')[0].replace(/\/+$/, '') || '/';
  return clean;
}

export function resolveAdminNavigationContext(pathname: string): {
  currentPath: string;
  activeGroup: AdminGroupId;
  currentSpec: AdminRouteSpec | null;
  groupRoutes: AdminRouteSpec[];
} {
  const currentPath = normalizeAdminPath(pathname);
  const currentSpec = ADMIN_ROUTE_SPECS.find((item) => item.path === currentPath) || null;
  const activeGroup: AdminGroupId = currentSpec ? currentSpec.group : 'operacao';
  const groupRoutes = ADMIN_ROUTE_SPECS.filter((item) => item.group === activeGroup);
  return {
    currentPath,
    activeGroup,
    currentSpec,
    groupRoutes,
  };
}

export function getAdminRoutesByGroup(
  group: AdminGroupId,
  options?: { hideTechnical?: boolean }
): AdminRouteSpec[] {
  const hideTech = Boolean(options?.hideTechnical);
  return ADMIN_ROUTE_SPECS.filter(
    (item) => item.group === group && (!hideTech || !item.isTechnical)
  );
}

export interface ResaleReadinessItem {
  id: string;
  label: string;
  done: boolean;
  detail: string;
  actionLabel: string;
  route: string;
}

export function computeResaleReadinessChecklist(params: {
  siteSettings: SiteSettings;
  planos: readonly PlanItem[];
  partners: readonly PartnerStore[];
  trucks: readonly TruckItem[];
}): {
  items: ResaleReadinessItem[];
  completedCount: number;
  totalCount: number;
} {
  const hasContact =
    Boolean(params.siteSettings.phone?.trim()) &&
    Boolean(params.siteSettings.email?.trim()) &&
    Boolean(params.siteSettings.tagline?.trim());
  const activePlansCount = params.planos.filter((p) => p.ativo).length;
  const activePartnersCount = params.partners.filter((p) => p.ativo).length;
  const publishedTrucksCount = params.trucks.filter(
    (t) => t.status_publicacao === 'aprovado' && !t.vendido
  ).length;

  const items: ResaleReadinessItem[] = [
    {
      id: 'brand',
      label: 'Identidade White-Label & Contato',
      done: hasContact && Boolean(params.siteSettings.heroImageUrl?.trim()),
      detail: hasContact
        ? `${params.siteSettings.phone} · ${params.siteSettings.email}`
        : 'Defina telefone, e-mail, slogan e foto de capa do comprador',
      actionLabel: 'Configurar Aparência',
      route: '/admin/aparencia',
    },
    {
      id: 'plans',
      label: 'Tabela de Planos Ativa',
      done: activePlansCount >= 2,
      detail: `${activePlansCount} de ${params.planos.length} planos ativos no portal`,
      actionLabel: 'Gerenciar Planos',
      route: '/admin/planos',
    },
    {
      id: 'partners',
      label: 'Revendas & Lojas Parceiras',
      done: activePartnersCount >= 1,
      detail: `${activePartnersCount} loja(s) ativa(s) cadastrada(s)`,
      actionLabel: 'Ver Revendas',
      route: '/admin/revendas',
    },
    {
      id: 'catalog',
      label: 'Anúncios Ativos na Vitrine',
      done: publishedTrucksCount >= 1,
      detail: `${publishedTrucksCount} anúncio(s) publicado(s) no ar`,
      actionLabel: 'Moderar / Publicar',
      route: '/admin/anuncios',
    },
  ];

  return {
    items,
    completedCount: items.filter((i) => i.done).length,
    totalCount: items.length,
  };
}
