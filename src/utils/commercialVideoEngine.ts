export type CommercialAspectRatio = '16:9' | '9:16' | '1:1';
export type CommercialScriptId = 'institucional-lida' | 'revendas-estoque-gira';

export interface CommercialFormatSpec {
  id: CommercialAspectRatio;
  label: string;
  shortLabel: string;
  width: number;
  height: number;
  usage: string;
}

export interface CommercialSceneSpec {
  id: string;
  order: number;
  chapterLabel: string;
  headline: string;
  subheadline: string;
  narration: string;
  captionLine: string;
  accentLabel: string;
  imageUrl: string;
  imageDiskPath: string;
  durationSec: number;
  startSec: number;
  endSec: number;
  motion: 'zoom-in' | 'pan-right' | 'zoom-out' | 'pan-left';
  systemRoute: string;
  systemModuleLabel: string;
  systemHighlights: readonly string[];
}

export interface CommercialBrandConfig {
  brandName: string;
  tagline: string;
  whatsappDisplay: string;
  websiteDisplay: string;
  cityState: string;
  ctaLabel: string;
}

export interface CommercialDistributionKit {
  whatsappBroadcast: string;
  reelsTiktokCaption: string;
  reelsHashtags: readonly string[];
  metaAdsPrimaryText: string;
  metaAdsHeadline: string;
  youtubeTitle: string;
  youtubeDescription: string;
  storiesFrames: ReadonlyArray<{
    frameLabel: string;
    visualCue: string;
    onScreenText: string;
  }>;
}

export interface CommercialScriptPreset {
  id: CommercialScriptId;
  order: number;
  shortTitle: string;
  title: string;
  kickerLabel: string;
  audience: string;
  objective: string;
  heroHeadline: string;
  heroDescription: string;
  storyboardHeading: string;
  officialMp4Url: string;
  officialReelsMp4Url: string;
  posterImageUrl: string;
  downloadSlug: string;
  defaultCtaLabel: string;
  scenes: readonly CommercialSceneSpec[];
  distributionKit: CommercialDistributionKit;
}

export const DEFAULT_COMMERCIAL_SCRIPT_ID: CommercialScriptId = 'institucional-lida';

export const COMMERCIAL_FORMATS: readonly CommercialFormatSpec[] = [
  {
    id: '16:9',
    label: 'Widescreen 16:9 (YouTube, Site e TV de Pátio)',
    shortLabel: '16:9 HD',
    width: 1280,
    height: 720,
    usage: 'Apresentação comercial, YouTube, reuniões com revendas e TV de loja',
  },
  {
    id: '9:16',
    label: 'Vertical 9:16 (Reels, Status WhatsApp e Shorts)',
    shortLabel: '9:16 Reels',
    width: 720,
    height: 1280,
    usage: 'WhatsApp Status, Instagram Reels, TikTok e YouTube Shorts',
  },
  {
    id: '1:1',
    label: 'Quadrado 1:1 (Feed e Grupos de WhatsApp)',
    shortLabel: '1:1 Feed',
    width: 1080,
    height: 1080,
    usage: 'Feed Instagram, Facebook e grupos de compra e venda de caminhões',
  },
] as const;

export const OFFICIAL_COMMERCIAL_MP4_URL = '/assets/video/comercial-caminhoes-a-venda.mp4';
export const OFFICIAL_COMMERCIAL_MP4_REELS_URL = '/assets/video/comercial-caminhoes-a-venda-reels.mp4';

export const REVENDAS_COMMERCIAL_MP4_URL = '/assets/video/comercial-revendas-estoque-16x9.mp4';
export const REVENDAS_COMMERCIAL_MP4_REELS_URL = '/assets/video/comercial-revendas-estoque-reels.mp4';

export const DEFAULT_COMMERCIAL_BRAND: CommercialBrandConfig = {
  brandName: 'Caminhões à Venda',
  tagline: 'Feito por quem conhece a lida — do anúncio ao aperto de mão.',
  whatsappDisplay: '(41) 99999-0000',
  websiteDisplay: 'caminhoesavenda.com.br',
  cityState: 'Todo o Brasil',
  ctaLabel: 'Anuncie ou encontre seu próximo pesado',
};

const RAW_SCENES_INSTITUCIONAL: ReadonlyArray<Omit<CommercialSceneSpec, 'startSec' | 'endSec'>> = [
  {
    id: 'a-lida-real',
    order: 1,
    chapterLabel: '01 · A Lida Real',
    headline: 'Quem vive de caminhão conhece a lida.',
    subheadline: 'Pátio parado custa caro. Negócio pesado exige ferramenta feita pra estrada.',
    narration:
      'Quem vive de caminhão sabe: pátio parado não paga conta. E negociar pesado nunca foi igual vender carro de passeio.',
    captionLine: 'Pátio parado não paga conta. Negócio pesado exige ferramenta de estrada.',
    accentLabel: 'De quem vive o trecho e o pátio',
    imageUrl: '/src/assets/images/hero_actros_highway_1794670548233.jpg',
    imageDiskPath: 'src/assets/images/hero_actros_highway_1794670548233.jpg',
    durationSec: 8,
    motion: 'zoom-in',
    systemRoute: '/caminhoes',
    systemModuleLabel: 'Catálogo Nacional',
    systemHighlights: [
      'Busca rápida por marca, modelo, tração e estado',
      'Contato direto sem atravessador',
    ],
  },
  {
    id: 'vitrine-completa',
    order: 2,
    chapterLabel: '02 · Do Pátio pro Brasil',
    headline: 'Do cavalo mecânico ao implemento.',
    subheadline: 'Caminhões, carretas, máquinas e acessórios — vitrine organizada pra quem compra de verdade.',
    narration:
      'O Caminhões à Venda nasceu dentro dessa rotina. Do cavalo mecânico ao implemento, da carreta ao acessório de cabine, seu estoque aparece com respeito e clareza para quem quer fechar.',
    captionLine: 'Caminhões, carretas, implementos, máquinas e acessórios em uma vitrine séria.',
    accentLabel: '8 categorias · Revendas e particulares',
    imageUrl: '/src/assets/images/scania_r450_vermelho_1796827672944.jpg',
    imageDiskPath: 'src/assets/images/scania_r450_vermelho_1796827672944.jpg',
    durationSec: 8,
    motion: 'pan-right',
    systemRoute: '/anunciar',
    systemModuleLabel: 'Publicação & Vitrine',
    systemHighlights: [
      'Caminhões, carretas, implementos, linha amarela e peças',
      'Página própria para revendas e mapa por estado',
    ],
  },
  {
    id: 'visual-que-convence',
    order: 3,
    chapterLabel: '03 · Visual que Convence',
    headline: 'Foto alinhada e vídeo pronto pra rodar.',
    subheadline: 'Padronização visual, artes de oferta e vídeo comercial criados direto na plataforma.',
    narration:
      'Foto torta e anúncio solto afastam comprador bom. Aqui dentro mesmo você organiza o visual do veículo, monta artes no padrão das redes e transforma cada caminhão em vídeo pronto pro WhatsApp, Feed e Reels.',
    captionLine: 'Fotos alinhadas, artes comerciais e vídeo MP4 prontos sem depender de agência.',
    accentLabel: 'Estúdio de imagens e vídeos integrado',
    imageUrl: '/src/assets/images/showroom_tecnologico_premium_1795758806370.jpg',
    imageDiskPath: 'src/assets/images/showroom_tecnologico_premium_1795758806370.jpg',
    durationSec: 8,
    motion: 'zoom-out',
    systemRoute: '/painel/estudio-ia',
    systemModuleLabel: 'Estúdio Visual & Vídeo',
    systemHighlights: [
      'Diagnóstico da foto de capa e padronização de fundo',
      'Cartazes 1:1, 4:5, 9:16 e exportação MP4 social',
    ],
  },
  {
    id: 'marketing-em-movimento',
    order: 4,
    chapterLabel: '04 · Divulgação em Movimento',
    headline: 'Seu pátio girando no automático.',
    subheadline: 'Integrações de estoque, campanhas e divulgação organizada no WhatsApp e nas redes sociais.',
    narration:
      'Enquanto você atende no pátio ou fecha um frete, o marketing da sua revenda continua girando: integração de estoque, divulgação organizada nos canais certos e comprador chegando direto no seu contato.',
    captionLine: 'Integrações e automações levando seu estoque direto pro celular do comprador.',
    accentLabel: 'WhatsApp · Meta · Telegram · Feed XML',
    imageUrl: '/src/assets/images/volvo_fh540_prata_1796827674062.jpg',
    imageDiskPath: 'src/assets/images/volvo_fh540_prata_1796827674062.jpg',
    durationSec: 8,
    motion: 'pan-left',
    systemRoute: '/painel/divulgacao',
    systemModuleLabel: 'Central de Divulgação',
    systemHighlights: [
      'Pacotes prontos para WhatsApp, Instagram, Facebook e Telegram',
      'Importação de estoque, rastreio UTM e links diretos de campanha',
    ],
  },
  {
    id: 'da-proposta-a-assinatura',
    order: 5,
    chapterLabel: '05 · Negócio Bem Amarrado',
    headline: 'Da proposta ao aperto de mão.',
    subheadline: 'Dossiê fotográfico, frete com pedágio real, simulação, carta bancária, recibo e contrato.',
    narration:
      'E na hora de fechar, nada fica no improviso. Ficha técnica, dossiê visual, cálculo de frete com pedágio real, simulação de parcela, carta pro banco, recibo e contrato saem prontos no mesmo lugar.',
    captionLine: 'Dossiê visual, frete com pedágio real, financiamento, recibo e contrato no mesmo lugar.',
    accentLabel: 'Documentação e cálculo na ponta do lápis',
    imageUrl: '/src/assets/images/proposta_executiva_caminhao_pdf_1796808079773.jpg',
    imageDiskPath: 'src/assets/images/proposta_executiva_caminhao_pdf_1796808079773.jpg',
    durationSec: 8,
    motion: 'zoom-in',
    systemRoute: '/frete',
    systemModuleLabel: 'Frete, Laudos & Contratos',
    systemHighlights: [
      'Calculadora de frete com mapa, pedágio real e consumo de diesel',
      'Dossiê fotográfico, carta bancária, autorização, recibo e contrato PDF',
    ],
  },
  {
    id: 'fechamento-lida',
    order: 6,
    chapterLabel: '06 · Feito por Quem Conhece a Lida',
    headline: 'Anuncie, negocie e feche sem enrolação.',
    subheadline: 'Caminhões à Venda — desenvolvido por quem conhece a lida de comprar e vender pesado.',
    narration:
      'Do primeiro anúncio ao aperto de mão. Caminhões à Venda — desenvolvido por quem conhece a lida. Acesse agora e coloque sua operação pra girar.',
    captionLine: 'Do primeiro anúncio ao aperto de mão. Coloque sua operação pra girar.',
    accentLabel: 'Caminhões à Venda · Brasil',
    imageUrl: '/src/assets/images/vw_meteor_azul_1796827676033.jpg',
    imageDiskPath: 'src/assets/images/vw_meteor_azul_1796827676033.jpg',
    durationSec: 8,
    motion: 'zoom-out',
    systemRoute: '/planos',
    systemModuleLabel: 'Planos & Revendas',
    systemHighlights: [
      'Comece grátis ou ative planos profissionais para sua revenda',
      'Tudo integrado do pátio à assinatura do contrato',
    ],
  },
];

const RAW_SCENES_REVENDAS: ReadonlyArray<Omit<CommercialSceneSpec, 'startSec' | 'endSec'>> = [
  {
    id: 'patio-parado-custa',
    order: 1,
    chapterLabel: '01 · Estoque Parado Custa Caro',
    headline: 'Cada semana parado no pátio corrói sua margem.',
    subheadline: 'Anúncio perdido em grupo lotado não traz comprador decidido. Seu estoque precisa de vitrine forte.',
    narration:
      'Dono de revenda e frotista sabe na pele: cada semana que um caminhão fica parado no pátio, o capital trava e a margem encolhe.',
    captionLine: 'Caminhão parado trava caixa. Chega de depender só de grupo lotado e curioso.',
    accentLabel: 'Para revendas e renovação de frota',
    imageUrl: '/src/assets/images/roteiro2_patio_revenda_entardecer_1797213150878.jpg',
    imageDiskPath: 'src/assets/images/roteiro2_patio_revenda_entardecer_1797213150878.jpg',
    durationSec: 8,
    motion: 'zoom-in',
    systemRoute: '/revendas',
    systemModuleLabel: 'Diretório de Revendas',
    systemHighlights: [
      'Vitrine profissional dedicada ao estoque da sua loja',
      'Presença nacional filtrada por marca, tração, ano e estado',
    ],
  },
  {
    id: 'vitrine-revenda-propria',
    order: 2,
    chapterLabel: '02 · Sua Loja Aberta pro Brasil',
    headline: 'Sua revenda com endereço próprio e zero atravessador.',
    subheadline: 'Todo o seu estoque organizado em uma página limpa, com botão direto pro WhatsApp da sua equipe.',
    narration:
      'No Caminhões à Venda, sua revenda ganha página própria, catálogo organizado por modelo e tração, e o interessado chama direto no seu WhatsApp — sem comissão de intermediário.',
    captionLine: 'Página própria da revenda, estoque organizado e contato direto no seu WhatsApp.',
    accentLabel: 'Vitrine própria · Contato 100% direto',
    imageUrl: '/src/assets/images/roteiro2_vitrine_frota_brasil_1797213151226.jpg',
    imageDiskPath: 'src/assets/images/roteiro2_vitrine_frota_brasil_1797213151226.jpg',
    durationSec: 8,
    motion: 'pan-right',
    systemRoute: '/anunciar',
    systemModuleLabel: 'Cadastro & Loja da Revenda',
    systemHighlights: [
      'Publique cavalos mecânicos, trucks, carretas e implementos em minutos',
      'Cada anúncio vinculado à página pública e ao WhatsApp da sua revenda',
    ],
  },
  {
    id: 'estudio-artes-video',
    order: 3,
    chapterLabel: '03 · Estúdio Próprio Sem Agência',
    headline: 'Foto limpa, arte pronta e vídeo MP4 na hora.',
    subheadline: 'Padronize suas fotos de pátio e gere cartazes e Reels prontos para postar sem pagar designer.',
    narration:
      'Não precisa esperar agência pra divulgar bem. Dentro do próprio painel você padroniza a foto do caminhão, gera a arte com preço e ficha e exporta vídeo pronto pro Reels e pro Status.',
    captionLine: 'Fotos padronizadas, artes 1:1 e 9:16 e vídeo MP4 saindo direto do seu painel.',
    accentLabel: 'Laboratório Visual & Vídeo Integrado',
    imageUrl: '/src/assets/images/iveco_sway_cinza_1796827675120.jpg',
    imageDiskPath: 'src/assets/images/iveco_sway_cinza_1796827675120.jpg',
    durationSec: 8,
    motion: 'zoom-out',
    systemRoute: '/painel/estudio-ia',
    systemModuleLabel: 'Estúdio de Artes & Vídeo',
    systemHighlights: [
      'Recorte e padronização visual para destacar o veículo no feed',
      'Exportação em 16:9, 1:1, 4:5 e 9:16 para WhatsApp, Instagram e Facebook',
    ],
  },
  {
    id: 'campanhas-multicanal',
    order: 4,
    chapterLabel: '04 · Divulgação que Roda o País',
    headline: 'Um estoque, vários canais trazendo comprador.',
    subheadline: 'Pacotes prontos para WhatsApp, Instagram, Telegram, tráfego pago e links rastreados por origem.',
    narration:
      'Com um clique você prepara a campanha da semana: texto certo pro WhatsApp, legenda pro Instagram, anúncio pro Meta e link rastreado pra saber de onde vem cada comprador.',
    captionLine: 'Campanhas prontas para WhatsApp, Instagram, Telegram e Meta Ads com rastreio real.',
    accentLabel: 'Central de Divulgação Multicanal',
    imageUrl: '/src/assets/images/roteiro2_rodovia_comboio_pesados_1797213152282.jpg',
    imageDiskPath: 'src/assets/images/roteiro2_rodovia_comboio_pesados_1797213152282.jpg',
    durationSec: 8,
    motion: 'pan-left',
    systemRoute: '/painel/divulgacao',
    systemModuleLabel: 'Central de Divulgação',
    systemHighlights: [
      'Textos, roteiros de Stories, listas de transmissão e links UTM prontos',
      'Histórico de campanhas e atribuição clara por canal de divulgação',
    ],
  },
  {
    id: 'fechamento-tecnico',
    order: 5,
    chapterLabel: '05 · Comprador Decidido na Mesa',
    headline: 'Menos curioso. Mais chave entregue na mão.',
    subheadline: 'Ficha técnica em PDF, cálculo de frete com pedágio real, simulação e contrato prontos pra assinar.',
    narration:
      'O comprador já chega decidido: vê o dossiê completo, calcula o frete com pedágio real até a cidade dele e você fecha com carta bancária, recibo e contrato gerados na hora.',
    captionLine: 'Dossiê em PDF, frete com pedágio real, carta bancária e contrato na hora da entrega.',
    accentLabel: 'Documentação pronta para fechar',
    imageUrl: '/src/assets/images/roteiro2_negociacao_mesa_chaves_1797213154749.jpg',
    imageDiskPath: 'src/assets/images/roteiro2_negociacao_mesa_chaves_1797213154749.jpg',
    durationSec: 8,
    motion: 'zoom-in',
    systemRoute: '/painel',
    systemModuleLabel: 'Painel & Documentos',
    systemHighlights: [
      'Dossiê fotográfico e ficha técnica executiva prontos para enviar no WhatsApp',
      'Autorização de intermediação, carta de avaliação, recibo e contrato PDF',
    ],
  },
  {
    id: 'chamada-revenda',
    order: 6,
    chapterLabel: '06 · Coloque Seu Pátio pra Girar',
    headline: 'Anuncie sua frota hoje e acelere suas vendas.',
    subheadline: 'Caminhões à Venda — comece grátis ou ative o plano de revenda e transforme estoque em caixa.',
    narration:
      'Chega de caminhão criando poeira no pátio. Cadastre sua revenda no Caminhões à Venda hoje mesmo e coloque seu estoque pra girar no Brasil inteiro.',
    captionLine: 'Cadastre sua revenda hoje mesmo e coloque seu estoque pra girar no Brasil inteiro.',
    accentLabel: 'Caminhões à Venda · Para Revendas',
    imageUrl: '/src/assets/images/caminhao_destaque_premium_1795757549838.jpg',
    imageDiskPath: 'src/assets/images/caminhao_destaque_premium_1795757549838.jpg',
    durationSec: 8,
    motion: 'zoom-out',
    systemRoute: '/planos',
    systemModuleLabel: 'Planos para Revendas',
    systemHighlights: [
      'Cadastro rápido com loja própria e zero comissão por venda fechada',
      'Suporte completo do anúncio em vídeo até a entrega das chaves',
    ],
  },
];

const RAW_SCENES_BY_SCRIPT: Record<
  CommercialScriptId,
  ReadonlyArray<Omit<CommercialSceneSpec, 'startSec' | 'endSec'>>
> = {
  'institucional-lida': RAW_SCENES_INSTITUCIONAL,
  'revendas-estoque-gira': RAW_SCENES_REVENDAS,
};

export function buildCommercialTimeline(
  overrides?: ReadonlyArray<
    Partial<Pick<CommercialSceneSpec, 'id' | 'headline' | 'subheadline' | 'narration' | 'durationSec'>>
  >,
  scriptId: CommercialScriptId = DEFAULT_COMMERCIAL_SCRIPT_ID
): CommercialSceneSpec[] {
  const baseScenes = RAW_SCENES_BY_SCRIPT[scriptId] || RAW_SCENES_INSTITUCIONAL;
  const overrideMap = new Map(
    (overrides || []).filter((item) => Boolean(item.id)).map((item) => [item.id!, item])
  );

  let cursor = 0;
  return baseScenes.map((scene) => {
    const patch = overrideMap.get(scene.id);
    const duration = Math.max(
      4,
      Math.min(14, Number(patch?.durationSec ?? scene.durationSec) || scene.durationSec)
    );
    const startSec = cursor;
    const endSec = cursor + duration;
    cursor = endSec;
    return {
      ...scene,
      headline: patch?.headline?.trim() ? patch.headline.trim() : scene.headline,
      subheadline: patch?.subheadline?.trim() ? patch.subheadline.trim() : scene.subheadline,
      narration: patch?.narration?.trim() ? patch.narration.trim() : scene.narration,
      durationSec: duration,
      startSec,
      endSec,
    };
  });
}

export const DEFAULT_COMMERCIAL_SCENES: readonly CommercialSceneSpec[] = buildCommercialTimeline(
  undefined,
  'institucional-lida'
);

export const REVENDAS_COMMERCIAL_SCENES: readonly CommercialSceneSpec[] = buildCommercialTimeline(
  undefined,
  'revendas-estoque-gira'
);

export const COMMERCIAL_SCRIPTS: readonly CommercialScriptPreset[] = [
  {
    id: 'institucional-lida',
    order: 1,
    shortTitle: 'Roteiro 01 · Institucional',
    title: 'Do Pátio ao Aperto de Mão',
    kickerLabel: 'Roteiro 01 · Filme institucional · 48 segundos · 16:9 HD e 9:16 Reels',
    audience: 'Caminhoneiros, compradores, transportadoras e revendas',
    objective: 'Apresentação completa da marca e de todo o ecossistema do portal',
    heroHeadline: 'Desenvolvido por quem conhece a lida — do anúncio ao aperto de mão.',
    heroDescription:
      'Assista ao filme institucional oficial do Caminhões à Venda em MP4 pronto para divulgar, produza cenas cinematográficas no Google Flow ou personalize marca, WhatsApp e locução.',
    storyboardHeading: 'Roteiro 01 · Do pátio ao fechamento',
    officialMp4Url: OFFICIAL_COMMERCIAL_MP4_URL,
    officialReelsMp4Url: OFFICIAL_COMMERCIAL_MP4_REELS_URL,
    posterImageUrl: '/src/assets/images/hero_actros_highway_1794670548233.jpg',
    downloadSlug: 'comercial-caminhoes-a-venda',
    defaultCtaLabel: 'Anuncie ou encontre seu próximo pesado',
    scenes: DEFAULT_COMMERCIAL_SCENES,
    distributionKit: {
      whatsappBroadcast:
        '🚛 *Quem vive de caminhão sabe: pátio parado não paga conta.*\n\nConheça o *{{BRAND}}* — a plataforma feita por quem conhece a lida de comprar e vender pesados:\n✅ Caminhões, carretas, implementos, máquinas e acessórios\n✅ Fotos alinhadas, artes comerciais e vídeo pronto pro WhatsApp\n✅ Frete com pedágio real, dossiê fotográfico e contrato no mesmo lugar\n✅ Contato direto entre comprador e anunciante, sem atravessador\n\n👉 Acesse agora: https://{{SITE}}\n📲 Dúvidas no WhatsApp: {{WHATSAPP}}',
      reelsTiktokCaption:
        'Quem vive de caminhão conhece a lida: pátio parado não paga conta. 🚛🔥\n\nNo {{BRAND}} você anuncia ou encontra cavalos mecânicos, trucks, carretas, linha amarela e acessórios em uma vitrine séria — com estúdio de fotos e vídeos, calculadora de frete com pedágio real e documentação pronta do anúncio ao aperto de mão.\n\nAcesse {{SITE}} ou chame no WhatsApp {{WHATSAPP}}.',
      reelsHashtags: [
        '#CaminhoesAVenda',
        '#EstradaBrasil',
        '#CaminhoneirosDoBrasil',
        '#RevendaDeCaminhoes',
        '#TransportePesado',
        '#FrotaPesada',
      ],
      metaAdsPrimaryText:
        'Negociar caminhão nunca foi igual vender carro de passeio. No {{BRAND}}, compradores e revendas fecham negócio direto, com vitrine organizada, estúdio de fotos e vídeos, cálculo de frete com pedágio real e documentação pronta. Conheça agora em {{SITE}}.',
      metaAdsHeadline: 'Compre ou venda pesados sem atravessador',
      youtubeTitle: '{{BRAND}} — Do anúncio ao aperto de mão (Comercial Oficial)',
      youtubeDescription:
        'Conheça o {{BRAND}}: portal brasileiro dedicado à compra, venda e divulgação de caminhões, carretas, implementos rodoviários, máquinas pesadas e acessórios.\n\nAcesse: https://{{SITE}}\nWhatsApp: {{WHATSAPP}}',
      storiesFrames: [
        {
          frameLabel: 'Story 1 (0–5s)',
          visualCue: 'Cavalo mecânico ao amanhecer na estrada (Cena 01)',
          onScreenText: 'Quem vive de caminhão sabe: pátio parado não paga conta.',
        },
        {
          frameLabel: 'Story 2 (5–10s)',
          visualCue: 'Scania R450 vermelho + carretas e implementos (Cena 02)',
          onScreenText: 'Do cavalo mecânico ao implemento: vitrine séria pro Brasil inteiro.',
        },
        {
          frameLabel: 'Story 3 (10–15s)',
          visualCue: 'Showroom padronizado + Volvo FH 540 na pista (Cenas 03 e 04)',
          onScreenText: 'Foto alinhada, vídeo pronto e divulgação rodando direto pro seu WhatsApp.',
        },
        {
          frameLabel: 'Story 4 (CTA)',
          visualCue: 'VW Meteor azul ao pôr do sol (Cena 06) + figurinha de link',
          onScreenText: 'Acesse {{SITE}} ou chame no {{WHATSAPP}} e coloque sua operação pra girar.',
        },
      ],
    },
  },
  {
    id: 'revendas-estoque-gira',
    order: 2,
    shortTitle: 'Roteiro 02 · Revendas & Estoque',
    title: 'Pátio que Gira · Sem Atravessador',
    kickerLabel: 'Roteiro 02 · Campanha de captação de revendas e frotas · 48 segundos · 16:9 HD e 9:16 Reels',
    audience: 'Donos de revendas de caminhões, vendedores autônomos e transportadoras renovando frota',
    objective: 'Converter revendas e vendedores para publicar estoque, usar o estúdio visual e gerar leads diretos',
    heroHeadline: 'Cada semana parado no pátio corrói sua margem — coloque seu estoque pra girar.',
    heroDescription:
      'Segundo roteiro focado em conversão de revendas e frotistas: já vem com 6 imagens novas, MP4 oficial em 16:9 e 9:16, 6 prompts calibrados pro Google Flow e kit pronto de textos para WhatsApp, Reels e Meta Ads.',
    storyboardHeading: 'Roteiro 02 · Pátio que gira, caixa no bolso',
    officialMp4Url: REVENDAS_COMMERCIAL_MP4_URL,
    officialReelsMp4Url: REVENDAS_COMMERCIAL_MP4_REELS_URL,
    posterImageUrl: '/src/assets/images/roteiro2_patio_revenda_entardecer_1797213150878.jpg',
    downloadSlug: 'comercial-revendas-estoque-gira',
    defaultCtaLabel: 'Cadastre sua revenda e gire seu estoque',
    scenes: REVENDAS_COMMERCIAL_SCENES,
    distributionKit: {
      whatsappBroadcast:
        '📣 *Atenção dono de revenda e gestor de frota!*\n\nCada semana que um caminhão fica parado no pátio, a margem diminui. No *{{BRAND}}*, você coloca seu estoque inteiro na vitrine nacional com:\n\n1️⃣ *Página própria da sua revenda* e contato direto no seu WhatsApp (zero comissão)\n2️⃣ *Estúdio integrado* para padronizar foto, gerar arte de oferta e vídeo MP4 pro Reels/Status\n3️⃣ *Central de divulgação* com textos prontos, links rastreados e campanhas multicanal\n4️⃣ *Fechamento profissional* com ficha técnica em PDF, cálculo de frete com pedágio real, carta bancária e contrato\n\n🚀 Cadastre sua loja hoje mesmo: https://{{SITE}}\n📲 Fale com nossa equipe: {{WHATSAPP}}',
      reelsTiktokCaption:
        'Caminhão parado no pátio não gera caixa — corrói margem todo dia. 🚛💼\n\nNo {{BRAND}} sua revenda ganha página própria, estúdio de fotos e vídeos MP4 prontos sem depender de agência, divulgação multicanal e fechamento técnico com dossiê e frete real na ponta do lápis.\n\nMenos curioso, mais chave entregue na mão. Cadastre sua revenda em {{SITE}} ou chame no WhatsApp {{WHATSAPP}}.',
      reelsHashtags: [
        '#RevendaDeCaminhoes',
        '#CompraEVendaDeCaminhoes',
        '#FrotaPesada',
        '#CaminhoesSeminovos',
        '#LogisticaBrasil',
        '#CaminhoesAVenda',
      ],
      metaAdsPrimaryText:
        'Tem caminhões ou carretas parados no pátio esperando o comprador certo? No {{BRAND}}, sua revenda tem vitrine própria, estúdio de fotos e vídeos MP4 em minutos, divulgação pronta para WhatsApp e Instagram e zero comissão por venda fechada. Comece hoje em {{SITE}}.',
      metaAdsHeadline: 'Gire o estoque da sua revenda sem pagar comissão',
      youtubeTitle: '{{BRAND}} — Como fazer o pátio da sua revenda girar mais rápido',
      youtubeDescription:
        'Veja como revendas de pesados e frotistas usam o {{BRAND}} para anunciar caminhões, carretas e implementos com vitrine própria, estúdio de imagens e vídeo MP4, divulgação multicanal e documentação de fechamento.\n\nCadastre sua revenda: https://{{SITE}}\nWhatsApp comercial: {{WHATSAPP}}',
      storiesFrames: [
        {
          frameLabel: 'Story 1 (Gancho)',
          visualCue: 'Pátio de revenda ao entardecer com caminhões enfileirados (Cena 01)',
          onScreenText: 'Quanto custa deixar um cavalo mecânico 30 dias parado no seu pátio?',
        },
        {
          frameLabel: 'Story 2 (Vitrine)',
          visualCue: 'Showroom moderno de caminhões e carretas à beira da rodovia (Cena 02)',
          onScreenText: 'Sua revenda com página própria pro Brasil todo — e comprador direto no seu WhatsApp.',
        },
        {
          frameLabel: 'Story 3 (Estúdio + Alcance)',
          visualCue: 'Iveco S-Way padronizado + comboio Volvo/Scania na serra (Cenas 03 e 04)',
          onScreenText: 'Foto limpa, arte pronta, vídeo MP4 e campanha no ar em poucos minutos.',
        },
        {
          frameLabel: 'Story 4 (Entrega + CTA)',
          visualCue: 'Entrega das chaves no escritório + Scania V8 no pôr do sol (Cenas 05 e 06)',
          onScreenText: 'Menos curioso, mais venda fechada. Cadastre sua revenda em {{SITE}} ({{WHATSAPP}}).',
        },
      ],
    },
  },
];

export function isValidCommercialScriptId(value: unknown): value is CommercialScriptId {
  return value === 'institucional-lida' || value === 'revendas-estoque-gira';
}

export function getCommercialScriptPreset(
  scriptId?: string | null
): CommercialScriptPreset {
  return (
    COMMERCIAL_SCRIPTS.find((item) => item.id === scriptId) ||
    COMMERCIAL_SCRIPTS[0]
  );
}

export function applyBrandPlaceholders(
  template: string,
  brand: CommercialBrandConfig
): string {
  const safeBrand = brand.brandName.trim() || DEFAULT_COMMERCIAL_BRAND.brandName;
  const safeSite = brand.websiteDisplay.trim() || DEFAULT_COMMERCIAL_BRAND.websiteDisplay;
  const safeWhats = brand.whatsappDisplay.trim() || DEFAULT_COMMERCIAL_BRAND.whatsappDisplay;
  return template
    .replace(/\{\{BRAND\}\}/g, safeBrand)
    .replace(/\{\{SITE\}\}/g, safeSite)
    .replace(/\{\{WHATSAPP\}\}/g, safeWhats);
}

export function getCommercialTotalDurationSec(scenes: readonly CommercialSceneSpec[]): number {
  if (scenes.length === 0) return 0;
  return scenes[scenes.length - 1].endSec;
}

export function getCommercialFormatSpec(format: CommercialAspectRatio): CommercialFormatSpec {
  return COMMERCIAL_FORMATS.find((item) => item.id === format) || COMMERCIAL_FORMATS[0];
}

export function resolveCommercialSceneAtTime(
  scenes: readonly CommercialSceneSpec[],
  currentTimeSec: number
): {
  scene: CommercialSceneSpec;
  sceneIndex: number;
  localProgress: number;
  fadeAlpha: number;
} {
  const safeScenes = scenes.length > 0 ? scenes : DEFAULT_COMMERCIAL_SCENES;
  const total = getCommercialTotalDurationSec(safeScenes);
  const clamped = Math.max(0, Math.min(Math.max(0, total - 0.001), currentTimeSec));

  let sceneIndex = safeScenes.findIndex((s) => clamped >= s.startSec && clamped < s.endSec);
  if (sceneIndex === -1) sceneIndex = safeScenes.length - 1;

  const scene = safeScenes[sceneIndex];
  const elapsed = Math.max(0, clamped - scene.startSec);
  const localProgress = Math.max(0, Math.min(1, elapsed / Math.max(0.001, scene.durationSec)));

  const fadeWindowSec = 0.45;
  let fadeAlpha = 1;
  if (elapsed < fadeWindowSec) {
    fadeAlpha = elapsed / fadeWindowSec;
  } else if (scene.durationSec - elapsed < fadeWindowSec) {
    fadeAlpha = Math.max(0, (scene.durationSec - elapsed) / fadeWindowSec);
  }

  return {
    scene,
    sceneIndex,
    localProgress,
    fadeAlpha: Math.max(0.05, Math.min(1, fadeAlpha)),
  };
}

export function buildFullCommercialVoiceoverScript(
  scenes: readonly CommercialSceneSpec[],
  brand: CommercialBrandConfig
): string {
  const customName = brand.brandName.trim() || DEFAULT_COMMERCIAL_BRAND.brandName;
  return scenes
    .map((scene) =>
      scene.narration.replace(/Caminhões à Venda/g, customName)
    )
    .join(' ');
}

export function formatTimecodeMmSs(seconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length === maxLines - 1) {
        const rest = [current, ...words.slice(i + 1)].join(' ');
        let trimmed = rest;
        while (trimmed.length > 4 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
          trimmed = trimmed.slice(0, -1);
        }
        lines.push(trimmed === rest ? trimmed : `${trimmed}…`);
        return lines;
      }
    }
  }
  lines.push(current);
  return lines.slice(0, maxLines);
}

function easeOutCubic(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - clamped, 3);
}

export interface RenderCommercialFrameParams {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  currentTimeSec: number;
  scenes: readonly CommercialSceneSpec[];
  brand: CommercialBrandConfig;
  imagesBySceneId: ReadonlyMap<string, HTMLImageElement | null>;
  showCaptions?: boolean;
}

/**
 * Renders a broadcast-grade commercial frame onto a 2D Canvas for live preview
 * or MediaRecorder -> FFmpeg MP4 export across 16:9, 9:16, and 1:1 formats.
 */
export function renderCommercialFrame(params: RenderCommercialFrameParams): void {
  const {
    ctx,
    width,
    height,
    currentTimeSec,
    scenes,
    brand,
    imagesBySceneId,
    showCaptions = true,
  } = params;

  const isPortrait = height > width;
  const isSquare = width === height;
  const totalSec = Math.max(1, getCommercialTotalDurationSec(scenes));
  const globalProgress = Math.max(0, Math.min(1, currentTimeSec / totalSec));
  const { scene, sceneIndex, localProgress, fadeAlpha } = resolveCommercialSceneAtTime(
    scenes,
    currentTimeSec
  );

  // 1. Deep dark asphalt background base
  ctx.save();
  ctx.fillStyle = '#050b18';
  ctx.fillRect(0, 0, width, height);

  // 2. Background photography with smooth Ken Burns camera motion
  const img = imagesBySceneId.get(scene.id) || null;
  if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
    const imgRatio = img.naturalWidth / img.naturalHeight;
    const canvasRatio = width / height;
    let baseW = width;
    let baseH = height;
    if (imgRatio > canvasRatio) {
      baseH = height;
      baseW = height * imgRatio;
    } else {
      baseW = width;
      baseH = width / imgRatio;
    }

    let scale = 1.06;
    let offsetX = 0;
    let offsetY = 0;
    const smoothP = localProgress;

    if (scene.motion === 'zoom-in') {
      scale = 1.04 + smoothP * 0.1;
      offsetY = -smoothP * height * 0.015;
    } else if (scene.motion === 'zoom-out') {
      scale = 1.14 - smoothP * 0.09;
      offsetY = (1 - smoothP) * height * 0.012;
    } else if (scene.motion === 'pan-right') {
      scale = 1.12;
      offsetX = (smoothP - 0.5) * width * 0.06;
    } else {
      scale = 1.12;
      offsetX = (0.5 - smoothP) * width * 0.06;
    }

    const drawW = baseW * scale;
    const drawH = baseH * scale;
    const dx = (width - drawW) / 2 + offsetX;
    const dy = (height - drawH) / 2 + offsetY;

    ctx.globalAlpha = 0.88 * fadeAlpha;
    ctx.drawImage(img, dx, dy, drawW, drawH);
    ctx.globalAlpha = 1;
  } else {
    // Styled architectural road gradient fallback
    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, '#091733');
    grad.addColorStop(0.55, '#0c244f');
    grad.addColorStop(1, '#050b18');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  }

  // 3. Measured editorial contrast scrims (ensuring > 7:1 text legibility)
  const topScrim = ctx.createLinearGradient(0, 0, 0, height * 0.34);
  topScrim.addColorStop(0, 'rgba(4, 10, 24, 0.82)');
  topScrim.addColorStop(1, 'rgba(4, 10, 24, 0)');
  ctx.fillStyle = topScrim;
  ctx.fillRect(0, 0, width, height * 0.34);

  const bottomScrim = ctx.createLinearGradient(0, height * 0.32, 0, height);
  bottomScrim.addColorStop(0, 'rgba(4, 10, 24, 0)');
  bottomScrim.addColorStop(0.45, 'rgba(4, 10, 24, 0.72)');
  bottomScrim.addColorStop(1, 'rgba(4, 10, 24, 0.96)');
  ctx.fillStyle = bottomScrim;
  ctx.fillRect(0, height * 0.32, width, height * 0.68);

  // Subtle side scrim on widescreen for editorial balance
  if (!isPortrait) {
    const leftScrim = ctx.createLinearGradient(0, 0, width * 0.65, 0);
    leftScrim.addColorStop(0, 'rgba(4, 10, 24, 0.66)');
    leftScrim.addColorStop(1, 'rgba(4, 10, 24, 0)');
    ctx.fillStyle = leftScrim;
    ctx.fillRect(0, 0, width * 0.65, height);
  }

  // 4. Layout metrics scaled cleanly by aspect ratio
  const padX = isPortrait ? Math.round(width * 0.075) : Math.round(width * 0.06);
  const padTop = isPortrait ? Math.round(height * 0.055) : Math.round(height * 0.06);
  const textEntry = easeOutCubic(Math.min(1, localProgress / 0.16));
  const slideOffsetY = (1 - textEntry) * 22;

  // Top brand lockup (left) + scene chapter counter (right)
  const brandTitle = (brand.brandName || DEFAULT_COMMERCIAL_BRAND.brandName).toUpperCase();
  ctx.font = `900 ${isPortrait ? 24 : 26}px "Outfit", "Plus Jakarta Sans", sans-serif`;
  ctx.fillStyle = '#ffffff';
  ctx.textBaseline = 'top';
  ctx.fillText(brandTitle, padX, padTop);

  // Gold road accent line under brand mark
  ctx.fillStyle = '#facc15';
  ctx.fillRect(padX, padTop + (isPortrait ? 30 : 32), isPortrait ? 52 : 64, 3);

  const chapterRightText = `${String(sceneIndex + 1).padStart(2, '0')} / ${String(scenes.length).padStart(2, '0')}  ·  ${scene.accentLabel}`;
  ctx.font = `700 ${isPortrait ? 16 : 15}px "Plus Jakarta Sans", sans-serif`;
  ctx.fillStyle = 'rgba(226, 232, 240, 0.86)';
  ctx.textAlign = 'right';
  ctx.fillText(chapterRightText, width - padX, padTop + 5);
  ctx.textAlign = 'left';

  // 5. Main Editorial Copy Block
  const isClosing = sceneIndex === scenes.length - 1;
  const maxTextWidth = isPortrait ? width - padX * 2 : isSquare ? width - padX * 2 : width * 0.72;
  const headlineSize = isPortrait ? 46 : isSquare ? 52 : 54;
  const subSize = isPortrait ? 23 : isSquare ? 24 : 24;

  const baseAnchorY = isPortrait
    ? height * 0.56
    : isSquare
      ? height * 0.55
      : height * 0.48;

  ctx.save();
  ctx.globalAlpha = textEntry * fadeAlpha;
  ctx.translate(0, slideOffsetY);

  // Quiet chapter kicker (unboxed text, editorial numbering)
  ctx.font = `800 ${isPortrait ? 18 : 17}px "Plus Jakarta Sans", sans-serif`;
  ctx.fillStyle = '#facc15';
  ctx.fillText(scene.chapterLabel, padX, baseAnchorY - 36);

  // Headline
  ctx.font = `900 ${headlineSize}px "Outfit", "Plus Jakarta Sans", sans-serif`;
  ctx.fillStyle = '#ffffff';
  const headlineLines = wrapCanvasText(ctx, scene.headline, maxTextWidth, 3);
  const headlineLineH = Math.round(headlineSize * 1.12);
  headlineLines.forEach((line, i) => {
    ctx.fillText(line, padX, baseAnchorY + i * headlineLineH);
  });

  // Subheadline
  const subStartY = baseAnchorY + headlineLines.length * headlineLineH + 16;
  ctx.font = `500 ${subSize}px "Plus Jakarta Sans", sans-serif`;
  ctx.fillStyle = 'rgba(226, 232, 240, 0.92)';
  const subLines = wrapCanvasText(ctx, scene.subheadline, maxTextWidth, 3);
  const subLineH = Math.round(subSize * 1.38);
  subLines.forEach((line, i) => {
    ctx.fillText(line, padX, subStartY + i * subLineH);
  });

  // Closing contact bar on final scene OR subtle caption strip on scenes 1-5
  const afterSubY = subStartY + subLines.length * subLineH + 24;
  if (isClosing) {
    const contactLine = [
      brand.websiteDisplay.trim(),
      brand.whatsappDisplay.trim(),
      brand.cityState.trim(),
    ]
      .filter(Boolean)
      .join('  ·  ');

    // Single high-intent CTA button visual inside closing scene
    const ctaText = brand.ctaLabel.trim() || DEFAULT_COMMERCIAL_BRAND.ctaLabel;
    ctx.font = `800 ${isPortrait ? 20 : 19}px "Plus Jakarta Sans", sans-serif`;
    const ctaW = Math.min(maxTextWidth, ctx.measureText(ctaText).width + 44);
    const ctaH = 48;
    ctx.fillStyle = '#1877f2';
    ctx.beginPath();
    ctx.roundRect(padX, afterSubY, ctaW, ctaH, 10);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.textBaseline = 'middle';
    ctx.fillText(ctaText, padX + 22, afterSubY + ctaH / 2);

    ctx.textBaseline = 'top';
    ctx.font = `700 ${isPortrait ? 18 : 17}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillStyle = '#facc15';
    ctx.fillText(contactLine, padX, afterSubY + ctaH + 16);
  } else if (showCaptions) {
    // Crisp closed-caption line for silent autoplay on WhatsApp / Reels
    ctx.font = `600 ${isPortrait ? 17 : 16}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillStyle = 'rgba(148, 163, 184, 0.95)';
    const captionLines = wrapCanvasText(ctx, scene.captionLine, maxTextWidth, 2);
    captionLines.forEach((line, i) => {
      ctx.fillText(line, padX, afterSubY + i * 24);
    });
  }

  ctx.restore();

  // 6. Bottom broadcast timeline bar + chapter progress
  const barHeight = 5;
  const barY = height - 24;
  const barW = width - padX * 2;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.fillRect(padX, barY, barW, barHeight);

  const progGrad = ctx.createLinearGradient(padX, barY, padX + barW, barY);
  progGrad.addColorStop(0, '#38bdf8');
  progGrad.addColorStop(1, '#facc15');
  ctx.fillStyle = progGrad;
  ctx.fillRect(padX, barY, barW * globalProgress, barHeight);

  // Timecode bottom-right above bar
  ctx.font = `700 ${isPortrait ? 14 : 13}px monospace`;
  ctx.fillStyle = 'rgba(226, 232, 240, 0.78)';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'bottom';
  ctx.fillText(
    `${formatTimecodeMmSs(currentTimeSec)} / ${formatTimecodeMmSs(totalSec)}`,
    width - padX,
    barY - 8
  );
  ctx.textAlign = 'left';

  // Footer domain subtle signature bottom-left
  ctx.font = `700 ${isPortrait ? 14 : 13}px "Plus Jakarta Sans", sans-serif`;
  ctx.fillStyle = 'rgba(226, 232, 240, 0.72)';
  ctx.fillText(brand.websiteDisplay || DEFAULT_COMMERCIAL_BRAND.websiteDisplay, padX, barY - 8);

  ctx.restore();
}

/**
 * Generates a warm, grounded road-commercial ambient soundtrack buffer via Web Audio API
 * (D major / B minor / G major / A major chord pad with subtle bass pulse)
 * so both live preview and recorded MP4 exports have rich, royalty-free audio.
 */
export function scheduleCommercialSoundtrack(
  audioCtx: AudioContext,
  destination: AudioNode,
  durationSec: number,
  options?: { volume?: number; startOffsetSec?: number }
): { stop: () => void } {
  const masterGain = audioCtx.createGain();
  const targetVol = options?.volume ?? 0.16;
  const startAt = audioCtx.currentTime + 0.03;
  const startOffset = Math.max(0, options?.startOffsetSec ?? 0);
  const remaining = Math.max(0.5, durationSec - startOffset);

  masterGain.gain.setValueAtTime(0.0001, startAt);
  masterGain.gain.linearRampToValueAtTime(targetVol, startAt + 0.8);
  masterGain.gain.setValueAtTime(targetVol, startAt + Math.max(0.9, remaining - 1.4));
  masterGain.gain.linearRampToValueAtTime(0.0001, startAt + remaining);

  const filter = audioCtx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(920, startAt);
  filter.connect(masterGain);
  masterGain.connect(destination);

  // Warm grounded progression (D2-A2-D3-F#3 -> B1-F#2-B2-D3 -> G1-D2-G2-B2 -> A1-E2-A2-C#3)
  const chords = [
    [73.42, 146.83, 220.0, 293.66],
    [61.74, 123.47, 185.0, 293.66],
    [49.0, 146.83, 196.0, 246.94],
    [55.0, 110.0, 164.81, 220.0],
  ];

  const nodes: OscillatorNode[] = [];
  const chordDuration = 4.0;
  const totalSlots = Math.ceil(remaining / chordDuration);

  for (let slot = 0; slot < totalSlots; slot++) {
    const chordIndex = (Math.floor(startOffset / chordDuration) + slot) % chords.length;
    const slotStart = startAt + slot * chordDuration;
    const slotEnd = Math.min(startAt + remaining, slotStart + chordDuration + 0.25);
    const freqs = chords[chordIndex];

    freqs.forEach((freq, idx) => {
      const osc = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, slotStart);

      const noteVol = idx === 0 ? 0.36 : 0.18;
      g.gain.setValueAtTime(0.0001, slotStart);
      g.gain.linearRampToValueAtTime(noteVol, slotStart + 0.45);
      g.gain.setValueAtTime(noteVol * 0.85, Math.max(slotStart + 0.5, slotEnd - 0.5));
      g.gain.linearRampToValueAtTime(0.0001, slotEnd);

      osc.connect(g);
      g.connect(filter);
      osc.start(slotStart);
      osc.stop(slotEnd + 0.05);
      nodes.push(osc);
    });
  }

  return {
    stop: () => {
      try {
        masterGain.gain.cancelScheduledValues(audioCtx.currentTime);
        masterGain.gain.setTargetAtTime(0.0001, audioCtx.currentTime, 0.08);
      } catch {
        // ignore if audioCtx closed
      }
      nodes.forEach((n) => {
        try {
          n.stop(audioCtx.currentTime + 0.15);
        } catch {
          // already stopped
        }
      });
    },
  };
}
