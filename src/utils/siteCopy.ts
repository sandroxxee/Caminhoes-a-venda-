import type { AccessMode } from '../types';

export interface HomeAuthCopy {
  heroSubtitle: string;
  featuredTitle: string;
  featuredActionLabel: string;
  ctaTitle: string;
  ctaDescription: string;
  primaryButtonLabel: string;
  primaryButtonRoute: string;
  primaryButtonVariant: 'primary' | 'success';
  secondaryButtonLabel: string;
  secondaryButtonRoute: string;
}

export interface PlanosAuthCopy {
  heading: string;
  subtitle: string;
  freePlanCtaLabel: string;
  freePlanRoute: string | null;
  paidPlanCtaLabel: string;
  activePlanCtaLabel: string;
}

export interface FooterAuthCopy {
  accountLinkLabel: string;
  accountLinkRoute: string;
  actionButtonLabel: string;
  actionButtonRoute: string;
}

export function getFirstName(fullName?: string | null): string {
  const cleaned = (fullName || '').trim();
  if (!cleaned) return '';
  return cleaned.split(/\s+/)[0] || '';
}

export function resolveHomeAuthCopy(input: {
  isAuthenticated: boolean;
  mode: AccessMode;
  userName?: string | null;
  defaultHeroSubtitle: string;
}): HomeAuthCopy {
  if (!input.isAuthenticated) {
    return {
      heroSubtitle: input.defaultHeroSubtitle,
      featuredTitle: 'Anúncios em Destaque',
      featuredActionLabel: 'Ver Catálogo',
      ctaTitle: 'Quer anunciar seu caminhão?',
      ctaDescription: 'Crie sua conta grátis e publique veículos para compradores de todo o Brasil.',
      primaryButtonLabel: 'Criar Conta',
      primaryButtonRoute: '/cadastro',
      primaryButtonVariant: 'primary',
      secondaryButtonLabel: 'Entrar',
      secondaryButtonRoute: '/login',
    };
  }

  const firstName = getFirstName(input.userName);
  const greetingPrefix = firstName ? `Olá, ${firstName}. ` : '';

  if (input.mode === 'admin') {
    return {
      heroSubtitle: `${greetingPrefix}Acompanhe o catálogo e acesse a gestão da plataforma.`,
      featuredTitle: 'Destaques do Catálogo',
      featuredActionLabel: 'Abrir Catálogo',
      ctaTitle: 'Gestão da Plataforma',
      ctaDescription: 'Modere anúncios, gerencie revendas parceiras ou publique um novo veículo.',
      primaryButtonLabel: 'Painel Admin',
      primaryButtonRoute: '/admin',
      primaryButtonVariant: 'primary',
      secondaryButtonLabel: 'Publicar Anúncio',
      secondaryButtonRoute: '/anunciar',
    };
  }

  return {
    heroSubtitle: `${greetingPrefix}Acompanhe ofertas, favoritos, mensagens e seus anúncios.`,
    featuredTitle: 'Destaques do Catálogo',
    featuredActionLabel: 'Abrir Catálogo',
    ctaTitle: 'Sua Conta',
    ctaDescription: 'Publique veículos ou acompanhe anúncios, favoritos e mensagens no seu painel.',
    primaryButtonLabel: 'Publicar Anúncio',
    primaryButtonRoute: '/anunciar',
    primaryButtonVariant: 'success',
    secondaryButtonLabel: 'Meu Painel',
    secondaryButtonRoute: '/painel',
  };
}

export function resolvePlanosAuthCopy(input: {
  isAuthenticated: boolean;
  canPublishListings: boolean;
  canAccessAdmin: boolean;
}): PlanosAuthCopy {
  if (!input.isAuthenticated) {
    return {
      heading: 'Planos para Anunciantes',
      subtitle: 'Compare as opções para anúncios individuais e pátios de revendas.',
      freePlanCtaLabel: 'Criar Conta Grátis',
      freePlanRoute: '/cadastro',
      paidPlanCtaLabel: 'Assinar via PIX',
      activePlanCtaLabel: 'Plano Selecionado',
    };
  }

  if (input.canAccessAdmin) {
    return {
      heading: 'Planos da Plataforma',
      subtitle: 'Visualize os pacotes ativos exibidos para contas e lojas.',
      freePlanCtaLabel: 'Publicar Anúncio',
      freePlanRoute: '/anunciar',
      paidPlanCtaLabel: 'Testar PIX',
      activePlanCtaLabel: 'Plano Ativo (Renovar)',
    };
  }

  return {
    heading: 'Meu Plano e Upgrade',
    subtitle: 'Amplie o alcance dos seus veículos ou publique gratuitamente na sua conta.',
    freePlanCtaLabel: 'Publicar Anúncio',
    freePlanRoute: '/anunciar',
    paidPlanCtaLabel: 'Fazer Upgrade via PIX',
    activePlanCtaLabel: 'Plano Ativo (Renovar)',
  };
}

export function resolveFooterAuthCopy(input: {
  isAuthenticated: boolean;
  canAccessAdmin: boolean;
  canPublishListings: boolean;
}): FooterAuthCopy {
  if (!input.isAuthenticated) {
    return {
      accountLinkLabel: 'Entrar',
      accountLinkRoute: '/login',
      actionButtonLabel: 'Planos',
      actionButtonRoute: '/planos',
    };
  }

  if (input.canAccessAdmin) {
    return {
      accountLinkLabel: 'Painel Admin',
      accountLinkRoute: '/admin',
      actionButtonLabel: 'Painel Admin',
      actionButtonRoute: '/admin',
    };
  }

  return {
    accountLinkLabel: 'Meu Painel',
    accountLinkRoute: '/painel',
    actionButtonLabel: 'Meu Plano',
    actionButtonRoute: '/planos',
  };
}
