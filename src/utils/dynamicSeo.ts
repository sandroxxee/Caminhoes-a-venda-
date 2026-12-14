import type { TruckItem } from '../types';
import { buildTruckOpenGraphMeta, OG_CARD_HEIGHT, OG_CARD_WIDTH } from './openGraphCard';
import {
  normalizePortalSeoConfig,
  renderVehicleSeoTemplate,
  type PortalSeoConfig,
  type SeoTwitterCardType,
} from './seoConfig';
import { escapeHtmlAttr, normalizeBaseUrl } from './seoServerMeta';
import { findTruckBySlugOrId } from './smartShare';

export interface RouteSeoMetadata {
  path: string;
  title: string;
  description: string;
  canonicalUrl: string;
  robots: 'index, follow' | 'noindex, nofollow';
  ogType: 'website' | 'product' | 'article';
  siteName: string;
  locale: string;
  imageUrl: string;
  imageAlt?: string;
  imageWidth: number;
  imageHeight: number;
  twitterCard: SeoTwitterCardType;
  twitterSite?: string;
  googleSiteVerification?: string;
  bingSiteVerification?: string;
  jsonLd: Record<string, unknown>;
}

export interface ResolveRouteSeoOptions {
  origin?: string;
  trucks?: readonly TruckItem[];
  siteName?: string;
  siteSettings?: {
    brandSubtitle?: string;
    heroSubtitle?: string;
    tagline?: string;
  };
  seoConfig?: Partial<PortalSeoConfig> | null;
}

const DEFAULT_SITE_NAME = 'Caminhões à Venda';
const DEFAULT_OG_IMAGE_PATH = '/assets/aistudio/Marketplace-de-Caminhoes-em-Destaque_b4007576.jpg';
const SEO_JSONLD_SCRIPT_ID = 'dynamic-seo-jsonld';
const LEGACY_OG_JSONLD_SCRIPT_ID = 'truck-og-jsonld';

const CATEGORY_SEO: Record<
  string,
  { label: string; titleBase: string; descriptionBase: string }
> = {
  '/caminhoes': {
    label: 'Caminhões',
    titleBase: 'Caminhões Novos e Seminovos à Venda',
    descriptionBase:
      'Compare cavalos mecânicos, trucks, bitrucks e tocos à venda em todo o Brasil com tabela FIPE, fotos reais e contato direto.',
  },
  '/carretas': {
    label: 'Carretas',
    titleBase: 'Carretas e Semirreboques à Venda',
    descriptionBase:
      'Encontre carretas baú, sider, graneleiras, basculantes e pranchas seminovas à venda em todo o Brasil com negociação direta.',
  },
  '/implementos': {
    label: 'Implementos Rodoviários',
    titleBase: 'Implementos Rodoviários à Venda',
    descriptionBase:
      'Encontre carrocerias, caçambas, baús refrigerados, tanques e implementos rodoviários anunciados por parceiros e anunciantes na plataforma.',
  },
  '/maquinas': {
    label: 'Máquinas Pesadas',
    titleBase: 'Máquinas Pesadas e Linha Amarela',
    descriptionBase:
      'Escavadeiras, pás carregadeiras, retroescavadeiras e guindastes anunciados no Brasil com informações fornecidas pelo anunciante e contato direto.',
  },
  '/pecas': {
    label: 'Peças e Acessórios',
    titleBase: 'Peças e Acessórios para Caminhões',
    descriptionBase:
      'Motores, diferenciais, câmbios, pneus e acessórios pesados anunciados por parceiros e anunciantes em todo o Brasil.',
  },
};

const INSTITUTIONAL_SEO: Record<string, { title: string; description: string }> = {
  sobre: {
    title: 'Sobre Nós – Portal de Anúncios de Pesados',
    description:
      'Conheça o Caminhões à Venda: portal brasileiro de classificados que aproxima compradores, transportadores e revendas anunciantes.',
  },
  termos: {
    title: 'Termos de Uso do Portal',
    description:
      'Leia as regras de publicação, responsabilidades de anunciantes e diretrizes de utilização do portal Caminhões à Venda.',
  },
  privacidade: {
    title: 'Política de Privacidade e LGPD',
    description:
      'Saiba como tratamos e protegemos seus dados pessoais em conformidade com a LGPD na plataforma Caminhões à Venda.',
  },
  contato: {
    title: 'Fale Conosco e Suporte do Portal',
    description:
      'Entre em contato com o atendimento da plataforma para suporte técnico, dúvidas sobre anúncios e parcerias.',
  },
  ajuda: {
    title: 'Central de Ajuda ao Comprador e Anunciante',
    description:
      'Tire dúvidas sobre como anunciar caminhões, consultar FIPE, destacar anúncios e negociar diretamente com o anunciante.',
  },
  seguranca: {
    title: 'Dicas de Segurança para Compra e Venda',
    description:
      'Confira recomendações essenciais para vistoriar caminhões presencialmente, conferir documentação e negociar diretamente com o anunciante.',
  },
};

function clampSeoText(text: string, maxLength: number): string {
  const normalized = String(text || '').replace(/\s+/g, ' ').trim();
  if (normalized.length <= maxLength) return normalized;
  const sliced = normalized.slice(0, maxLength - 1);
  const lastSpace = sliced.lastIndexOf(' ');
  const base = lastSpace > Math.floor(maxLength * 0.65) ? sliced.slice(0, lastSpace) : sliced;
  return `${base.trimEnd()}…`;
}

function formatRouteTitle(pageTitle: string, siteName: string): string {
  const cleanPage = pageTitle.replace(/\s+/g, ' ').trim();
  if (!cleanPage) return `${siteName} | Compra e Venda de Veículos Pesados`;
  if (cleanPage.toLowerCase().includes(siteName.toLowerCase())) {
    return clampSeoText(cleanPage, 70);
  }
  const suffix = ` | ${siteName}`;
  const maxPageLen = Math.max(24, 68 - suffix.length);
  return `${clampSeoText(cleanPage, maxPageLen)}${suffix}`;
}

function buildAbsoluteImageUrl(rawUrl: string | undefined, origin: string): string {
  const img = (rawUrl || DEFAULT_OG_IMAGE_PATH).trim();
  if (/^https?:\/\//i.test(img) || img.startsWith('data:')) return img;
  return `${origin}${img.startsWith('/') ? '' : '/'}${img}`;
}

function buildCatalogQuerySuffix(params: URLSearchParams): string[] {
  const parts: string[] = [];
  const marca = params.get('marca')?.trim();
  const uf = params.get('uf')?.trim().toUpperCase();
  const q = params.get('q')?.trim();
  const abaixoFipe = params.get('abaixoFipe') === 'true';

  if (marca) parts.push(marca);
  if (q && (!marca || q.toLowerCase() !== marca.toLowerCase())) parts.push(`"${q}"`);
  if (uf && uf.length === 2) parts.push(`em ${uf}`);
  if (abaixoFipe) parts.push('Abaixo da FIPE');
  return parts;
}

export function resolveRouteSeoMeta(
  rawRoute: string,
  options: ResolveRouteSeoOptions = {}
): RouteSeoMetadata {
  const hasCustomSeo = Boolean(options.seoConfig);
  const cfg = normalizePortalSeoConfig(options.seoConfig);
  const origin = normalizeBaseUrl(
    cfg.canonicalBaseUrl || options.origin || 'https://caminhoesavenda.com'
  );
  const siteName =
    (options.siteName || (hasCustomSeo ? cfg.siteName : DEFAULT_SITE_NAME)).trim() ||
    DEFAULT_SITE_NAME;
  const defaultImage = buildAbsoluteImageUrl(
    hasCustomSeo ? cfg.defaultOgImage : DEFAULT_OG_IMAGE_PATH,
    origin
  );
  const publicRobots: 'index, follow' | 'noindex, nofollow' = cfg.robotsIndexEnabled
    ? 'index, follow'
    : 'noindex, nofollow';
  const sharedMeta = {
    siteName,
    locale: hasCustomSeo ? cfg.ogLocale : 'pt_BR',
    imageAlt: hasCustomSeo ? cfg.ogImageAlt : undefined,
    twitterCard: hasCustomSeo ? cfg.twitterCard : ('summary_large_image' as SeoTwitterCardType),
    twitterSite: hasCustomSeo && cfg.twitterSite ? cfg.twitterSite : undefined,
    googleSiteVerification: cfg.googleSiteVerification || undefined,
    bingSiteVerification: cfg.bingSiteVerification || undefined,
  };

  const normalizedInput = String(rawRoute || '/').trim() || '/';
  const [rawPathname, rawSearch = ''] = normalizedInput.split('?');
  const pathname = (rawPathname.startsWith('/') ? rawPathname : `/${rawPathname}`).replace(/\/+$/, '') || '/';
  const searchParams = new URLSearchParams(rawSearch);

  // 1. Vehicle Detail Page (/caminhoes/:id)
  if (pathname.startsWith('/caminhoes/')) {
    const rawId = pathname.split('/')[2] || '';
    let truckId = rawId;
    try {
      truckId = decodeURIComponent(rawId);
    } catch {
      truckId = rawId;
    }
    const matchedTruck = options.trucks ? findTruckBySlugOrId(options.trucks, truckId) : undefined;
    if (matchedTruck) {
      const og = buildTruckOpenGraphMeta(matchedTruck, {
        baseUrl: origin,
        siteName,
      });
      const vehicleTitle = hasCustomSeo
        ? renderVehicleSeoTemplate(cfg.vehicleTitleTemplate, matchedTruck, cfg, 110)
        : og.title;
      const vehicleDesc = hasCustomSeo
        ? renderVehicleSeoTemplate(cfg.vehicleDescriptionTemplate, matchedTruck, cfg, 160)
        : clampSeoText(og.description, 160);
      const vehicleJsonLd =
        !hasCustomSeo || cfg.includeVehicleJsonLd
          ? og.jsonLd
          : {
              '@context': 'https://schema.org',
              '@type': 'WebPage',
              name: vehicleTitle,
              description: vehicleDesc,
              url: og.url,
            };
      return {
        path: pathname,
        title: vehicleTitle,
        description: vehicleDesc,
        canonicalUrl: og.url,
        robots: publicRobots,
        ogType: hasCustomSeo ? cfg.vehicleOgType : 'product',
        ...sharedMeta,
        imageUrl: buildAbsoluteImageUrl(og.imageUrl, origin),
        imageAlt: `${matchedTruck.titulo} — ${matchedTruck.cidade}/${matchedTruck.estado} | ${siteName}`,
        imageWidth: og.imageWidth,
        imageHeight: og.imageHeight,
        jsonLd: vehicleJsonLd,
      };
    }

    const fallbackCanonical = `${origin}${pathname}`;
    const fallbackTitle = formatRouteTitle('Detalhes do Veículo Pesado', siteName);
    const fallbackDesc = clampSeoText(
      'Confira ficha técnica, quilometragem, comparação com a tabela FIPE e contato direto com o anunciante no Caminhões à Venda.',
      160
    );
    return {
      path: pathname,
      title: fallbackTitle,
      description: fallbackDesc,
      canonicalUrl: fallbackCanonical,
      robots: 'index, follow',
      ogType: 'product',
      siteName,
      locale: 'pt_BR',
      imageUrl: defaultImage,
      imageWidth: OG_CARD_WIDTH,
      imageHeight: OG_CARD_HEIGHT,
      twitterCard: 'summary_large_image',
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'WebPage',
        name: fallbackTitle,
        description: fallbackDesc,
        url: fallbackCanonical,
      },
    };
  }

  // 2. Public Catalog & Filtered Listing Routes
  const categoryMeta = CATEGORY_SEO[pathname];
  if (categoryMeta) {
    const filterParts = buildCatalogQuerySuffix(searchParams);
    const dynamicTitle =
      filterParts.length > 0
        ? formatRouteTitle(`${categoryMeta.label} ${filterParts.join(' ')}`, siteName)
        : formatRouteTitle(categoryMeta.titleBase, siteName);

    const dynamicDescription =
      filterParts.length > 0
        ? clampSeoText(
            `Veja ofertas de ${categoryMeta.label.toLowerCase()} ${filterParts.join(' ')} à venda com preço FIPE, fotos reais e contato direto pelo WhatsApp.`,
            160
          )
        : clampSeoText(categoryMeta.descriptionBase, 160);

    const canonicalQuery = new URLSearchParams();
    for (const key of ['marca', 'uf', 'q', 'abaixoFipe']) {
      const val = searchParams.get(key)?.trim();
      if (val) canonicalQuery.set(key, val);
    }
    const qs = canonicalQuery.toString();
    const canonicalUrl = `${origin}${pathname}${qs ? `?${qs}` : ''}`;

    return {
      path: pathname,
      title: dynamicTitle,
      description: dynamicDescription,
      canonicalUrl,
      robots: publicRobots,
      ogType: 'website',
      ...sharedMeta,
      imageUrl: defaultImage,
      imageWidth: OG_CARD_WIDTH,
      imageHeight: OG_CARD_HEIGHT,
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: dynamicTitle,
        description: dynamicDescription,
        url: canonicalUrl,
        inLanguage: 'pt-BR',
      },
    };
  }

  // 3. Regional UF Map (/mapa)
  if (pathname === '/mapa') {
    const ufParam = searchParams.get('uf')?.trim().toUpperCase();
    const title = ufParam
      ? formatRouteTitle(`Caminhões Anunciados em ${ufParam} no Mapa`, siteName)
      : formatRouteTitle('Mapa Interativo de Caminhões por Estado', siteName);
    const description = ufParam
      ? clampSeoText(
          `Explore veículos pesados anunciados por parceiros e anunciantes em ${ufParam}, compare valores de referência e acesse anúncios locais.`,
          160
        )
      : clampSeoText(
          'Explore caminhões e máquinas anunciados por estado e região do Brasil com comparativo de preço médio e anúncios atualizados.',
          160
        );
    const canonicalUrl = `${origin}/mapa${ufParam ? `?uf=${encodeURIComponent(ufParam)}` : ''}`;
    return {
      path: pathname,
      title,
      description,
      canonicalUrl,
      robots: 'index, follow',
      ogType: 'website',
      siteName,
      locale: 'pt_BR',
      imageUrl: defaultImage,
      imageWidth: OG_CARD_WIDTH,
      imageHeight: OG_CARD_HEIGHT,
      twitterCard: 'summary_large_image',
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'WebPage',
        name: title,
        description,
        url: canonicalUrl,
      },
    };
  }

  // 3b. Freight & Real-Time Toll Calculator (/frete)
  if (pathname === '/frete' || pathname === '/calculadora-frete') {
    const title = formatRouteTitle('Calculadora de Frete e Pedágio em Tempo Real', siteName);
    const description = clampSeoText(
      'Calcule rotas no mapa, distância, consumo médio de diesel, pedágio em tempo real por eixo e tempo de percurso para caminhões no Brasil.',
      160
    );
    const canonicalUrl = `${origin}/frete`;
    return {
      path: '/frete',
      title,
      description,
      canonicalUrl,
      robots: 'index, follow',
      ogType: 'website',
      siteName,
      locale: 'pt_BR',
      imageUrl: defaultImage,
      imageWidth: OG_CARD_WIDTH,
      imageHeight: OG_CARD_HEIGHT,
      twitterCard: 'summary_large_image',
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'WebApplication',
        name: title,
        description,
        url: canonicalUrl,
        applicationCategory: 'BusinessApplication',
        inLanguage: 'pt-BR',
      },
    };
  }

  // 4. Partner Dealership Directory (/parcerias/revendas)
  if (pathname === '/parcerias/revendas') {
    const title = formatRouteTitle('Revendas e Concessionárias Parceiras', siteName);
    const description = clampSeoText(
      'Encontre lojas, concessionárias e revendas parceiras anunciantes de caminhões em todo o Brasil, filtre por UF e fale diretamente no WhatsApp.',
      160
    );
    const canonicalUrl = `${origin}/parcerias/revendas`;
    return {
      path: pathname,
      title,
      description,
      canonicalUrl,
      robots: 'index, follow',
      ogType: 'website',
      siteName,
      locale: 'pt_BR',
      imageUrl: defaultImage,
      imageWidth: OG_CARD_WIDTH,
      imageHeight: OG_CARD_HEIGHT,
      twitterCard: 'summary_large_image',
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: title,
        description,
        url: canonicalUrl,
      },
    };
  }

  // 5. Subscription Plans (/planos)
  if (pathname === '/planos') {
    const title = formatRouteTitle('Planos para Vendedores e Revendas', siteName);
    const description = clampSeoText(
      'Destaque sua frota e venda mais rápido com nossos planos mensais ou anuais para autônomos e revendas de caminhões.',
      160
    );
    const canonicalUrl = `${origin}/planos`;
    return {
      path: pathname,
      title,
      description,
      canonicalUrl,
      robots: 'index, follow',
      ogType: 'website',
      siteName,
      locale: 'pt_BR',
      imageUrl: defaultImage,
      imageWidth: OG_CARD_WIDTH,
      imageHeight: OG_CARD_HEIGHT,
      twitterCard: 'summary_large_image',
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'OfferCatalog',
        name: title,
        description,
        url: canonicalUrl,
      },
    };
  }

  // 6. Publish Listing (/anunciar)
  if (pathname === '/anunciar') {
    const title = formatRouteTitle('Anunciar Caminhão ou Carreta Grátis', siteName);
    const description = clampSeoText(
      'Publique seu caminhão, carreta ou máquina pesada em minutos no Caminhões à Venda com fotos, FIPE automática e contato direto.',
      160
    );
    const canonicalUrl = `${origin}/anunciar`;
    return {
      path: pathname,
      title,
      description,
      canonicalUrl,
      robots: 'index, follow',
      ogType: 'website',
      siteName,
      locale: 'pt_BR',
      imageUrl: defaultImage,
      imageWidth: OG_CARD_WIDTH,
      imageHeight: OG_CARD_HEIGHT,
      twitterCard: 'summary_large_image',
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'WebPage',
        name: title,
        description,
        url: canonicalUrl,
      },
    };
  }

  // 7. Video Showcase Studio (/animar-video)
  if (pathname === '/animar-video') {
    const title = formatRouteTitle('Estúdio de Vídeo Automotivo para Anúncios', siteName);
    const description = clampSeoText(
      'Transforme fotos do seu caminhão em vídeos verticais e cinematográficos prontos para Instagram Reels, TikTok e Facebook.',
      160
    );
    const canonicalUrl = `${origin}/animar-video`;
    return {
      path: pathname,
      title,
      description,
      canonicalUrl,
      robots: 'index, follow',
      ogType: 'website',
      siteName,
      locale: 'pt_BR',
      imageUrl: defaultImage,
      imageWidth: OG_CARD_WIDTH,
      imageHeight: OG_CARD_HEIGHT,
      twitterCard: 'summary_large_image',
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'WebApplication',
        name: title,
        applicationCategory: 'MultimediaApplication',
        operatingSystem: 'All',
        description,
        url: canonicalUrl,
      },
    };
  }

  // 8. Institutional Subpages (/institucional/*)
  if (pathname.startsWith('/institucional/')) {
    const sub = pathname.split('/')[2]?.toLowerCase() || 'sobre';
    const inst = INSTITUTIONAL_SEO[sub] || INSTITUTIONAL_SEO.sobre;
    const title = formatRouteTitle(inst.title, siteName);
    const description = clampSeoText(inst.description, 160);
    const canonicalUrl = `${origin}/institucional/${encodeURIComponent(sub)}`;
    return {
      path: pathname,
      title,
      description,
      canonicalUrl,
      robots: 'index, follow',
      ogType: 'article',
      siteName,
      locale: 'pt_BR',
      imageUrl: defaultImage,
      imageWidth: OG_CARD_WIDTH,
      imageHeight: OG_CARD_HEIGHT,
      twitterCard: 'summary_large_image',
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'WebPage',
        name: title,
        description,
        url: canonicalUrl,
      },
    };
  }

  // 9. Private / Auth / User Panel / Admin Routes (noindex, nofollow)
  const PRIVATE_ROUTE_TITLES: Record<string, { title: string; description: string }> = {
    '/login': {
      title: 'Entrar na Conta',
      description: 'Acesse sua conta no Caminhões à Venda para gerenciar favoritos, mensagens e anúncios de veículos pesados.',
    },
    '/cadastro': {
      title: 'Criar Conta Grátis',
      description: 'Cadastre-se gratuitamente como comprador, anunciante ou revenda no portal de anúncios Caminhões à Venda.',
    },
    '/painel': {
      title: 'Meu Painel de Conta',
      description: 'Gerencie seus anúncios, buscas salvas, favoritos e mensagens recebidas em um só lugar.',
    },
    '/painel/anuncios': {
      title: 'Gestão de Estoque da Revenda',
      description: 'Edite preços, fotos, status reservado e destaques do estoque da sua revenda no portal.',
    },
    '/painel/artes': {
      title: 'Estúdio de Artes, Status e Reels IA',
      description: 'Crie artes padronizadas para Status 9:16, Instagram 1:1 e 4:5, WhatsApp 16:9 e Reels animados com IA a partir das fotos reais dos seus anúncios.',
    },
    '/painel/estudio-ia': {
      title: 'Laboratório Visual IA — Análise e Versão Única',
      description: 'Analise fotos reais do caminhão com IA, crie 3 versões editoriais únicas por anúncio e refine ao vivo por conversa.',
    },
    '/painel/divulgacao': {
      title: 'Central de Divulgação do Meu Estoque',
      description: 'Organize posicionamentos multicanal, disparos pelo WhatsApp, E-mail, Redes Sociais, CSV e Tráfego Pago IA para acelerar a venda do seu estoque.',
    },
    '/painel/mensagens': {
      title: 'Central de Mensagens e Leads',
      description: 'Responda interessados em seus caminhões e acompanhe negociações comerciais em andamento.',
    },
    '/painel/favoritos': {
      title: 'Meus Caminhões Favoritos',
      description: 'Acompanhe rapidamente os caminhões, carretas e máquinas que você salvou para comparar e negociar.',
    },
    '/admin': {
      title: 'Painel Administrativo Geral',
      description: 'Visão executiva de métricas, moderação de anúncios, usuários e configurações do portal.',
    },
    '/admin/pendentes': {
      title: 'Fila de Aprovação de Anúncios',
      description: 'Modere anúncios pendentes com conferência editorial antes da publicação no portal.',
    },
    '/admin/anuncios': {
      title: 'Moderação Global de Anúncios',
      description: 'Administre todo o catálogo de veículos publicados, destaques e status de negociação.',
    },
    '/admin/usuarios': {
      title: 'Gestão de Usuários e Perfis',
      description: 'Controle contas de compradores, vendedores, revendas e permissões administrativas.',
    },
    '/admin/metricas': {
      title: 'Métricas de Desempenho do Portal',
      description: 'Acompanhe visualizações, cliques em WhatsApp e conversão por categoria de veículos.',
    },
    '/admin/aparencia': {
      title: 'Aparência e Banner Promocional',
      description: 'Personalize identidade visual, textos institucionais e avisos promocionais do portal.',
    },
    '/admin/seguranca': {
      title: 'Auditoria e Segurança',
      description: 'Monitore logs operacionais e regras de acesso do ambiente administrativo.',
    },
    '/admin/assistente': {
      title: 'Curadoria e Operação Comercial',
      description: 'Ferramentas administrativas para revisão e estruturação de anúncios comerciais.',
    },
    '/admin/desenvolvedor': {
      title: 'Central Técnica & Integrações',
      description: 'Diagnóstico de integrações, variáveis de ambiente, SEO técnico e importação de banco.',
    },
    '/admin/divulgacao': {
      title: 'Divulgação Multicanal e Cartões',
      description: 'Crie campanhas de divulgação, kits sociais e cartões Open Graph para o estoque.',
    },
    '/admin/carta-avaliacao': {
      title: 'Carta de Avaliação para Bancos',
      description: 'Gere minutas comerciais de avaliação em PDF para uso de referência pelo avaliador responsável.',
    },
    '/admin/pdfs': {
      title: 'Central de Documentos PDF',
      description: 'Todos os geradores de PDF do portal em um só lugar: fichas técnicas, catálogo, carta bancária, recibo, contrato, proposta B2B e IA.',
    },
    '/admin/guia-video': {
      title: 'Guia Técnico de Vídeo Vertical',
      description: 'Boas práticas de gravação e enquadramento para vídeos automotivos no portal.',
    },
    '/admin/planos': {
      title: 'Administração de Planos',
      description: 'Configure planos comerciais e recursos disponíveis para anunciantes e revendas.',
    },
    '/admin/revendas': {
      title: 'Gestão de Revendas Parceiras',
      description: 'Gerencie revendas parceiras e lojas cadastradas no diretório do portal.',
    },
    '/admin/seo': {
      title: 'SEO, OpenGraph & Sitemap Dinâmico',
      description: 'Configure meta tags OpenGraph, templates de anúncios para o Google, Schema.org e sitemap.xml dinâmico do portal.',
    },
  };

  const privateEntry = PRIVATE_ROUTE_TITLES[pathname];
  if (privateEntry) {
    const title = formatRouteTitle(privateEntry.title, siteName);
    const description = clampSeoText(privateEntry.description, 160);
    const canonicalUrl = `${origin}${pathname}`;
    return {
      path: pathname,
      title,
      description,
      canonicalUrl,
      robots: 'noindex, nofollow',
      ogType: 'website',
      siteName,
      locale: 'pt_BR',
      imageUrl: defaultImage,
      imageWidth: OG_CARD_WIDTH,
      imageHeight: OG_CARD_HEIGHT,
      twitterCard: 'summary_large_image',
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'WebPage',
        name: title,
        description,
        url: canonicalUrl,
      },
    };
  }

  // 10. Home / Fallback (/)
  const subtitle =
    options.siteSettings?.brandSubtitle?.trim() || 'Portal de Anúncios de Veículos Pesados';
  const homeTitle = hasCustomSeo
    ? clampSeoText(cfg.homeTitle, 70)
    : clampSeoText(`${siteName} | ${subtitle}`, 70);
  const homeDesc = hasCustomSeo
    ? clampSeoText(cfg.homeDescription, 160)
    : clampSeoText(
        options.siteSettings?.heroSubtitle?.trim() ||
          'Portal de anúncios de caminhões, carretas, implementos, máquinas pesadas e peças publicados por terceiros e parceiros em todo o Brasil.',
        160
      );
  const homeCanonical = `${origin}/`;

  return {
    path: '/',
    title: homeTitle,
    description: homeDesc,
    canonicalUrl: homeCanonical,
    robots: publicRobots,
    ogType: 'website',
    ...sharedMeta,
    imageUrl: defaultImage,
    imageWidth: OG_CARD_WIDTH,
    imageHeight: OG_CARD_HEIGHT,
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: siteName,
      alternateName: subtitle,
      url: homeCanonical,
      description: homeDesc,
      potentialAction: {
        '@type': 'SearchAction',
        target: `${origin}/caminhoes?q={search_term_string}`,
        'query-input': 'required name=search_term_string',
      },
    },
  };
}

/**
 * Dynamically injects optimized <title>, <meta name="description">, <meta name="robots">,
 * <link rel="canonical">, OpenGraph/Twitter tags, and Schema.org JSON-LD into document.head.
 */
export function applyDynamicSeoMeta(meta: RouteSeoMetadata): void {
  if (typeof document === 'undefined' || !document.head) return;

  document.title = meta.title;

  const upsertMeta = (attr: 'name' | 'property', key: string, content: string) => {
    let el = document.head.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
    if (!el) {
      el = document.createElement('meta');
      el.setAttribute(attr, key);
      document.head.appendChild(el);
    }
    el.setAttribute('content', content);
  };

  upsertMeta('name', 'description', meta.description);
  upsertMeta('name', 'robots', meta.robots);
  upsertMeta('property', 'og:type', meta.ogType);
  upsertMeta('property', 'og:locale', meta.locale);
  upsertMeta('property', 'og:site_name', meta.siteName);
  upsertMeta('property', 'og:title', meta.title);
  upsertMeta('property', 'og:description', meta.description);
  upsertMeta('property', 'og:url', meta.canonicalUrl);
  upsertMeta('property', 'og:image', meta.imageUrl);
  if (meta.imageAlt) {
    upsertMeta('property', 'og:image:alt', meta.imageAlt);
  }
  upsertMeta('property', 'og:image:width', String(meta.imageWidth));
  upsertMeta('property', 'og:image:height', String(meta.imageHeight));
  upsertMeta('name', 'twitter:card', meta.twitterCard);
  if (meta.twitterSite) {
    upsertMeta('name', 'twitter:site', meta.twitterSite);
  }
  upsertMeta('name', 'twitter:title', meta.title);
  upsertMeta('name', 'twitter:description', meta.description);
  upsertMeta('name', 'twitter:image', meta.imageUrl);
  if (meta.googleSiteVerification) {
    upsertMeta('name', 'google-site-verification', meta.googleSiteVerification);
  }
  if (meta.bingSiteVerification) {
    upsertMeta('name', 'msvalidate.01', meta.bingSiteVerification);
  }

  let canonicalEl = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!canonicalEl) {
    canonicalEl = document.createElement('link');
    canonicalEl.setAttribute('rel', 'canonical');
    document.head.appendChild(canonicalEl);
  }
  canonicalEl.setAttribute('href', meta.canonicalUrl);

  // Keep a single clean dynamic JSON-LD node in <head>
  const legacyScript = document.getElementById(LEGACY_OG_JSONLD_SCRIPT_ID);
  if (legacyScript && legacyScript.parentNode) {
    legacyScript.parentNode.removeChild(legacyScript);
  }

  let jsonLdScript = document.getElementById(SEO_JSONLD_SCRIPT_ID) as HTMLScriptElement | null;
  if (!jsonLdScript) {
    jsonLdScript = document.createElement('script');
    jsonLdScript.id = SEO_JSONLD_SCRIPT_ID;
    jsonLdScript.type = 'application/ld+json';
    document.head.appendChild(jsonLdScript);
  }
  jsonLdScript.textContent = JSON.stringify(meta.jsonLd);
}

function replaceOrInsertHeadMeta(
  html: string,
  attrName: 'name' | 'property',
  key: string,
  content: string
): string {
  const safeContent = escapeHtmlAttr(content);
  const regex = new RegExp(
    `(<meta\\s+[^>]*${attrName}=["']${key}["'][^>]*content=["'])([^"']*)(["'][^>]*>)`,
    'i'
  );
  if (regex.test(html)) {
    return html.replace(regex, `$1${safeContent}$3`);
  }
  return html.replace(
    '</head>',
    `    <meta ${attrName}="${key}" content="${safeContent}" />\n  </head>`
  );
}

function replaceOrInsertCanonical(html: string, canonicalUrl: string): string {
  const safeUrl = escapeHtmlAttr(canonicalUrl);
  const regex = /(<link\s+[^>]*rel=["']canonical["'][^>]*href=["'])([^"']*)(["'][^>]*>)/i;
  if (regex.test(html)) {
    return html.replace(regex, `$1${safeUrl}$3`);
  }
  return html.replace(
    '</head>',
    `    <link rel="canonical" href="${safeUrl}" />\n  </head>`
  );
}

function replaceOrInsertJsonLd(html: string, jsonLd: Record<string, unknown>): string {
  const safeJson = JSON.stringify(jsonLd).replace(/</g, '\\u003c');
  const scriptRegex = /<script\b[^>]*type=["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>/i;
  const replacement = `<script id="${SEO_JSONLD_SCRIPT_ID}" type="application/ld+json">\n      ${safeJson}\n    </script>`;
  if (scriptRegex.test(html)) {
    return html.replace(scriptRegex, replacement);
  }
  return html.replace('</head>', `    ${replacement}\n  </head>`);
}

/**
 * Injects full route-aware SEO meta tags, canonical URL, robots directive, and JSON-LD
 * into raw index.html for crawlers and social link previews before JS hydration.
 */
export function injectRouteSeoIntoHtml(
  html: string,
  rawRoute: string,
  options: ResolveRouteSeoOptions = {}
): string {
  const meta = resolveRouteSeoMeta(rawRoute, options);

  let next = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtmlAttr(meta.title)}</title>`);
  next = replaceOrInsertHeadMeta(next, 'name', 'description', meta.description);
  next = replaceOrInsertHeadMeta(next, 'name', 'robots', meta.robots);
  next = replaceOrInsertHeadMeta(next, 'property', 'og:type', meta.ogType);
  next = replaceOrInsertHeadMeta(next, 'property', 'og:locale', meta.locale);
  next = replaceOrInsertHeadMeta(next, 'property', 'og:site_name', meta.siteName);
  next = replaceOrInsertHeadMeta(next, 'property', 'og:title', meta.title);
  next = replaceOrInsertHeadMeta(next, 'property', 'og:description', meta.description);
  next = replaceOrInsertHeadMeta(next, 'property', 'og:url', meta.canonicalUrl);
  next = replaceOrInsertHeadMeta(next, 'property', 'og:image', meta.imageUrl);
  if (meta.imageAlt) {
    next = replaceOrInsertHeadMeta(next, 'property', 'og:image:alt', meta.imageAlt);
  }
  next = replaceOrInsertHeadMeta(next, 'name', 'twitter:card', meta.twitterCard);
  if (meta.twitterSite) {
    next = replaceOrInsertHeadMeta(next, 'name', 'twitter:site', meta.twitterSite);
  }
  next = replaceOrInsertHeadMeta(next, 'name', 'twitter:title', meta.title);
  next = replaceOrInsertHeadMeta(next, 'name', 'twitter:description', meta.description);
  next = replaceOrInsertHeadMeta(next, 'name', 'twitter:image', meta.imageUrl);
  if (meta.googleSiteVerification) {
    next = replaceOrInsertHeadMeta(next, 'name', 'google-site-verification', meta.googleSiteVerification);
  }
  if (meta.bingSiteVerification) {
    next = replaceOrInsertHeadMeta(next, 'name', 'msvalidate.01', meta.bingSiteVerification);
  }
  next = replaceOrInsertCanonical(next, meta.canonicalUrl);
  next = replaceOrInsertJsonLd(next, meta.jsonLd);

  return next;
}
