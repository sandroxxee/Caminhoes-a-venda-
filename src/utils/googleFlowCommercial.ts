import {
  DEFAULT_COMMERCIAL_BRAND,
  DEFAULT_COMMERCIAL_SCRIPT_ID,
  getCommercialScriptPreset,
  isValidCommercialScriptId,
  type CommercialSceneSpec,
  type CommercialScriptId,
} from './commercialVideoEngine';

export const GOOGLE_FLOW_STUDIO_URL = 'https://labs.google/fx/tools/flow';
export const FLOW_LIGHTWEIGHT_GEMINI_MODEL = 'gemini-3.5-flash-lite';

export const MAX_SCENE_CLIP_BYTES = 35 * 1024 * 1024; // 35 MB per uploaded scene clip
export const MAX_VOICEOVER_BYTES = 15 * 1024 * 1024; // 15 MB for recorded/uploaded voice track
export const MAX_TOTAL_ASSEMBLY_BYTES = 150 * 1024 * 1024; // 150 MB total assembly request
export const MAX_CLIP_DURATION_SEC = 14;
export const MIN_CLIP_DURATION_SEC = 2;

export const ALLOWED_VIDEO_EXTENSIONS = ['.mp4', '.webm', '.mov', '.m4v'] as const;
export const ALLOWED_VIDEO_MIME_PREFIXES = [
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'video/x-m4v',
] as const;

export const ALLOWED_AUDIO_EXTENSIONS = ['.webm', '.ogg', '.mp4', '.m4a', '.wav', '.mp3'] as const;
export const ALLOWED_AUDIO_MIME_PREFIXES = [
  'audio/webm',
  'audio/ogg',
  'audio/mp4',
  'audio/x-m4a',
  'audio/wav',
  'audio/x-wav',
  'audio/mpeg',
  'audio/mp3',
  'video/webm', // Some browsers tag audio-only MediaRecorder blobs as video/webm
] as const;

export type FlowMode = 'ingredients-to-video' | 'frames-to-video' | 'text-to-video';
export type FlowAssemblyFormat = '16:9' | '9:16';

export interface FlowIngredientAsset {
  id: string;
  role: 'Sujeito principal' | 'Cenário / Ambiente' | 'Detalhe de produto';
  label: string;
  imageUrl: string;
  diskPath: string;
  downloadFilename: string;
}

export interface FlowScenePack {
  sceneId: string;
  order: number;
  chapterLabel: string;
  recommendedTool: FlowMode;
  recommendedToolLabel: string;
  durationHintSec: number;
  promptEn: string;
  promptPtSummary: string;
  cameraDirection: string;
  lightingNote: string;
  audioAmbienceCue: string;
  flowStepTips: readonly string[];
  ingredients: readonly FlowIngredientAsset[];
}

export interface FlowRefinedSceneResult {
  sceneId: string;
  promptEn: string;
  promptPtSummary: string;
  cameraDirection: string;
  lightingNote: string;
  audioAmbienceCue: string;
  model: string;
  source: 'gemini-lite' | 'local-fallback';
}

export interface FlowAssemblyOptions {
  scriptId: CommercialScriptId;
  format: FlowAssemblyFormat;
  includeOverlays: boolean;
  includeSoundtrack: boolean;
  voiceVolume: number;
  soundtrackVolume: number;
  brandName: string;
  websiteDisplay: string;
  whatsappDisplay: string;
  ctaLabel: string;
}

const DEFAULT_FLOW_SCENE_PACKS: readonly FlowScenePack[] = [
  {
    sceneId: 'a-lida-real',
    order: 1,
    chapterLabel: '01 · A Lida Real',
    recommendedTool: 'ingredients-to-video',
    recommendedToolLabel: 'Ingredients to Video',
    durationHintSec: 8,
    promptEn:
      'Cinematic documentary footage of a heavy Brazilian semi-truck parked at a gravel dealership yard at golden sunrise, driver walking along the cab inspecting the chrome grille and tires with steady pride, low morning mist over a Brazilian highway in the background. Shot on 35mm anamorphic lens, slow steady dolly-in movement, warm natural dawn rim light, authentic dust particles, crisp metallic reflections, realistic film grain, no on-screen text, no logos.',
    promptPtSummary:
      'Abertura documental ao amanhecer no pátio de caminhões: o motorista/vendedor confere a frente do pesado sob luz dourada da manhã, com rodovia brasileira ao fundo e neblina baixa.',
    cameraDirection: 'Dolly-in lento em lente 35mm anamórfica acompanhando a grade dianteira e os faróis',
    lightingNote: 'Luz dourada natural de nascer do sol rasante com leve neblina na pista',
    audioAmbienceCue: 'Motor diesel em marcha lenta suave, passos no cascalho e vento aberto de estrada',
    flowStepTips: [
      'No Google Flow, abra Ingredients to Video e envie até 2 fotos de referência abaixo.',
      'Cole o prompt em inglês e escolha proporção 16:9 (ou 9:16 para Reels).',
      'Baixe o clipe MP4 gerado e encaixe no slot da Cena 01 aqui embaixo.',
    ],
    ingredients: [
      {
        id: 'ing-1-actros-highway',
        role: 'Sujeito principal',
        label: 'Cavalo mecânico na rodovia ao amanhecer',
        imageUrl: '/src/assets/images/hero_actros_highway_1794670548233.jpg',
        diskPath: 'src/assets/images/hero_actros_highway_1794670548233.jpg',
        downloadFilename: 'cena01-ingrediente-cavalo-estrada.jpg',
      },
      {
        id: 'ing-1-actros-white',
        role: 'Cenário / Ambiente',
        label: 'Perfil lateral de caminhão pesado branco',
        imageUrl: '/src/assets/images/truck_actros_white_1794670547112.jpg',
        diskPath: 'src/assets/images/truck_actros_white_1794670547112.jpg',
        downloadFilename: 'cena01-ingrediente-perfil-pesado.jpg',
      },
    ],
  },
  {
    sceneId: 'vitrine-completa',
    order: 2,
    chapterLabel: '02 · Do Pátio pro Brasil',
    recommendedTool: 'ingredients-to-video',
    recommendedToolLabel: 'Ingredients to Video',
    durationHintSec: 8,
    promptEn:
      'Smooth tracking gimbal shot moving sideways across a spotless Brazilian heavy-truck dealership yard showcasing a red Scania R450 tractor head lined up next to a road trailer, yellow heavy construction machinery, and a clean roof-mounted truck air-conditioning unit. Crisp mid-morning sunlight, blue sky with light clouds, realistic asphalt reflections, commercial automotive documentary style, 24fps cinematic motion blur, no text overlays.',
    promptPtSummary:
      'Travelling lateral suave percorrendo um pátio organizado de revenda brasileira: cavalo mecânico Scania vermelho, carreta rodoviária, linha amarela e acessórios de cabine.',
    cameraDirection: 'Travelling lateral em gimbal da esquerda para a direita revelando a fileira do pátio',
    lightingNote: 'Luz limpa de meio da manhã com céu azul aberto e contraste nítido na lataria',
    audioAmbienceCue: 'Ambiente aberto de pátio comercial com som sutil de ar comprimido ao longe',
    flowStepTips: [
      'Suba as 3 fotos-ingrediente no modo Ingredients to Video para manter a variedade de frota.',
      'Se preferir mostrar seu próprio pátio real, grave 8 segundos andando de lado com o celular na horizontal.',
    ],
    ingredients: [
      {
        id: 'ing-2-scania-red',
        role: 'Sujeito principal',
        label: 'Scania R450 vermelho em vitrine',
        imageUrl: '/src/assets/images/scania_r450_vermelho_1796827672944.jpg',
        diskPath: 'src/assets/images/scania_r450_vermelho_1796827672944.jpg',
        downloadFilename: 'cena02-ingrediente-scania-r450.jpg',
      },
      {
        id: 'ing-2-trailer-machine',
        role: 'Cenário / Ambiente',
        label: 'Carreta e máquina pesada',
        imageUrl: '/src/assets/images/trailer_and_machine_1794670548545.jpg',
        diskPath: 'src/assets/images/trailer_and_machine_1794670548545.jpg',
        downloadFilename: 'cena02-ingrediente-implemento-maquina.jpg',
      },
      {
        id: 'ing-2-acessorio-ar',
        role: 'Detalhe de produto',
        label: 'Ar-condicionado de teto de cabine',
        imageUrl: '/src/assets/images/acessorio_ar_teto_1796923827368.jpg',
        diskPath: 'src/assets/images/acessorio_ar_teto_1796923827368.jpg',
        downloadFilename: 'cena02-ingrediente-ar-teto.jpg',
      },
    ],
  },
  {
    sceneId: 'visual-que-convence',
    order: 3,
    chapterLabel: '03 · Visual que Convence',
    recommendedTool: 'frames-to-video',
    recommendedToolLabel: 'Frames to Video',
    durationHintSec: 8,
    promptEn:
      'Editorial commercial shot transitioning smoothly around a spotless refrigerated truck parked inside a modern concrete automotive studio bay, overhead softbox lights gliding cleanly across the polished white cab and chrome wheels. Subtle slow pull-out camera reveal showing crisp proportions and showroom-grade clarity, shallow depth of field, high-end automotive commercial color grading, no text, no watermark.',
    promptPtSummary:
      'Enquadramento de estúdio comercial ao redor do caminhão padronizado: luz de galpão limpo deslizando pela cabine e pelas rodas com acabamento de vitrine profissional.',
    cameraDirection: 'Orbit suave com recuo lento (pull-out) valorizando alinhamento e brilho da cabine',
    lightingNote: 'Iluminação difusa de estúdio automotivo com reflexos contínuos no para-brisa',
    audioAmbienceCue: 'Som limpo de estúdio silencioso e leve clique mecânico de câmera profissional',
    flowStepTips: [
      'Use Frames to Video no Flow colocando a imagem do showroom como quadro inicial.',
      'Ideal para destacar o padrão de foto alinhada e vídeo pronto sem depender de agência.',
    ],
    ingredients: [
      {
        id: 'ing-3-showroom',
        role: 'Cenário / Ambiente',
        label: 'Galpão estúdio automotivo limpo',
        imageUrl: '/src/assets/images/showroom_tecnologico_premium_1795758806370.jpg',
        diskPath: 'src/assets/images/showroom_tecnologico_premium_1795758806370.jpg',
        downloadFilename: 'cena03-ingrediente-showroom.jpg',
      },
      {
        id: 'ing-3-atego',
        role: 'Sujeito principal',
        label: 'Mercedes Atego refrigerado alinhado',
        imageUrl: '/src/assets/images/mercedes_atego_frigorifico_1796827675800.jpg',
        diskPath: 'src/assets/images/mercedes_atego_frigorifico_1796827675800.jpg',
        downloadFilename: 'cena03-ingrediente-atego-frigorifico.jpg',
      },
    ],
  },
  {
    sceneId: 'marketing-em-movimento',
    order: 4,
    chapterLabel: '04 · Divulgação em Movimento',
    recommendedTool: 'ingredients-to-video',
    recommendedToolLabel: 'Ingredients to Video',
    durationHintSec: 8,
    promptEn:
      'Dynamic low-angle rolling shot alongside a silver Volvo FH 540 semi-truck cruising confidently along a scenic Brazilian multi-lane highway framed by green hills under bright afternoon clouds. Smooth parallel tracking camera keeping the metallic cab razor-sharp while road markings streak softly underneath, authentic documentary commercial energy, natural colors, no overlaid graphics or text.',
    promptPtSummary:
      'Câmera em movimento paralelo acompanhando um Volvo FH 540 prata rodando firme em rodovia brasileira, traduzindo estoque girando e anúncios chegando longe.',
    cameraDirection: 'Rolling shot paralelo em ângulo baixo acompanhando a velocidade da cabine',
    lightingNote: 'Sol de tarde aberto com reflexos metálicos vivos na pintura prata',
    audioAmbienceCue: 'Passagem fluida de rodovia e ronco contínuo de seis cilindros na pista',
    flowStepTips: [
      'Use Ingredients to Video com o Volvo FH 540 prata como sujeito principal.',
      'No Scene Builder do Flow, você pode estender este plano se quiser uma abertura mais longa.',
    ],
    ingredients: [
      {
        id: 'ing-4-volvo-fh540',
        role: 'Sujeito principal',
        label: 'Volvo FH 540 prata em movimento',
        imageUrl: '/src/assets/images/volvo_fh540_prata_1796827674062.jpg',
        diskPath: 'src/assets/images/volvo_fh540_prata_1796827674062.jpg',
        downloadFilename: 'cena04-ingrediente-volvo-fh540.jpg',
      },
      {
        id: 'ing-4-iveco-sway',
        role: 'Cenário / Ambiente',
        label: 'Iveco S-Way cinza em frota',
        imageUrl: '/src/assets/images/iveco_sway_cinza_1796827675120.jpg',
        diskPath: 'src/assets/images/iveco_sway_cinza_1796827675120.jpg',
        downloadFilename: 'cena04-ingrediente-iveco-sway.jpg',
      },
    ],
  },
  {
    sceneId: 'da-proposta-a-assinatura',
    order: 5,
    chapterLabel: '05 · Negócio Bem Amarrado',
    recommendedTool: 'ingredients-to-video',
    recommendedToolLabel: 'Ingredients to Video',
    durationHintSec: 8,
    promptEn:
      'Authentic close-to-medium cinematic scene inside a bright glass-walled truck dealership office overlooking parked semi-trucks outside: two experienced Brazilian businessmen reviewing printed vehicle proposal sheets and a tablet route map on a warm wooden desk, nodding with quiet confidence before signing a contract. Natural window daylight, 50mm shallow depth of field, warm grounded documentary tone, no readable gibberish text.',
    promptPtSummary:
      'Cena humana no escritório envidraçado da revenda com caminhões ao fundo: comprador e vendedor conferem dossiê, rota e proposta sobre a mesa antes de assinar o contrato.',
    cameraDirection: 'Plano médio íntimo em 50mm com movimento lateral sutil ao redor da mesa',
    lightingNote: 'Luz natural abundante entrando pelas janelas de vidro com o pátio desfocado atrás',
    audioAmbienceCue: 'Som discreto de papel sendo virado, caneta assinando e conversa calma',
    flowStepTips: [
      'Envie a foto da proposta executiva e do escritório de revenda como referências no Flow.',
      'Evite pedir texto legível na folha — o Flow gera imagem mais limpa quando o foco é a ação humana.',
    ],
    ingredients: [
      {
        id: 'ing-5-proposta-pdf',
        role: 'Detalhe de produto',
        label: 'Mesa de negociação e dossiê de proposta',
        imageUrl: '/src/assets/images/proposta_executiva_caminhao_pdf_1796808079773.jpg',
        diskPath: 'src/assets/images/proposta_executiva_caminhao_pdf_1796808079773.jpg',
        downloadFilename: 'cena05-ingrediente-mesa-proposta.jpg',
      },
      {
        id: 'ing-5-revenda',
        role: 'Cenário / Ambiente',
        label: 'Atendimento em pátio de revenda',
        imageUrl: '/src/assets/images/proposta_revendas_referencia_1796607621100.jpg',
        diskPath: 'src/assets/images/proposta_revendas_referencia_1796607621100.jpg',
        downloadFilename: 'cena05-ingrediente-escritorio-revenda.jpg',
      },
    ],
  },
  {
    sceneId: 'fechamento-lida',
    order: 6,
    chapterLabel: '06 · Feito por Quem Conhece a Lida',
    recommendedTool: 'frames-to-video',
    recommendedToolLabel: 'Frames to Video',
    durationHintSec: 8,
    promptEn:
      'Hero closing cinematic shot at warm sunset: a deep blue Volkswagen Meteor heavy tractor truck rolling smoothly out of a dealership gate onto an open Brazilian highway after a firm handshake between buyer and seller in the foreground, headlights glowing warmly against amber twilight skies. Slow crane-up pullback revealing the wide road ahead, rich filmic contrast, uplifting grounded mood, zero on-screen text.',
    promptPtSummary:
      'Fechamento cinematográfico no pôr do sol: aperto de mão firme no pátio e o VW Meteor azul ganhando a rodovia com faróis acesos sob o céu dourado.',
    cameraDirection: 'Movimento ascendente suave (crane-up + recuo) abrindo para o horizonte da estrada',
    lightingNote: 'Golden hour quente de fim de tarde com faróis LED acesos contra o céu âmbar',
    audioAmbienceCue: 'Freio estacionário soltando, aceleração firme e estrada aberta no encerramento',
    flowStepTips: [
      'Use o VW Meteor azul como frame inicial no Google Flow (Frames to Video).',
      'Deixe espaço visual limpo no terço inferior: nosso montador FFmpeg adiciona sua marca e WhatsApp.',
    ],
    ingredients: [
      {
        id: 'ing-6-vw-meteor',
        role: 'Sujeito principal',
        label: 'VW Meteor azul de fechamento',
        imageUrl: '/src/assets/images/vw_meteor_azul_1796827676033.jpg',
        diskPath: 'src/assets/images/vw_meteor_azul_1796827676033.jpg',
        downloadFilename: 'cena06-ingrediente-vw-meteor.jpg',
      },
      {
        id: 'ing-6-scania-blue',
        role: 'Cenário / Ambiente',
        label: 'Cavalo mecânico azul na estrada',
        imageUrl: '/src/assets/images/truck_scania_blue_1794670549072.jpg',
        diskPath: 'src/assets/images/truck_scania_blue_1794670549072.jpg',
        downloadFilename: 'cena06-ingrediente-scania-azul.jpg',
      },
    ],
  },
];

const REVENDAS_FLOW_SCENE_PACKS: readonly FlowScenePack[] = [
  {
    sceneId: 'patio-parado-custa',
    order: 1,
    chapterLabel: '01 · Estoque Parado Custa Caro',
    recommendedTool: 'ingredients-to-video',
    recommendedToolLabel: 'Ingredients to Video',
    durationHintSec: 8,
    promptEn:
      'Cinematic wide-angle documentary shot gliding slowly across a large Brazilian heavy-truck dealership yard at warm late afternoon, rows of clean red, white, and silver semi-trucks parked neatly along the asphalt lot as the dealership owner walks between the cabs checking inventory on a tablet. Warm golden-hour rim light casting long dramatic shadows across the yard, authentic 35mm cinema depth, subtle dust motes in the air, no on-screen text, no logos.',
    promptPtSummary:
      'Abertura no pátio de revenda brasileira no fim da tarde: fileiras de cavalos mecânicos parados enquanto o dono percorre o pátio conferindo o estoque no tablet.',
    cameraDirection: 'Travelling lento em drone baixo / gimbal acompanhando o corredor central do pátio',
    lightingNote: 'Luz quente de fim de tarde com sombras alongadas e brilho lateral nas cabines',
    audioAmbienceCue: 'Passos firmes no pátio, trânsito distante na rodovia e som ambiente de fim de expediente',
    flowStepTips: [
      'Suba a foto do pátio ao entardecer no modo Ingredients to Video do Google Flow.',
      'Esse primeiro gancho de 8 segundos segura atenção de donos de revenda e frotistas já nos primeiros 3s.',
    ],
    ingredients: [
      {
        id: 'r2-ing-1-patio',
        role: 'Cenário / Ambiente',
        label: 'Pátio de revenda ao entardecer com dono conferindo frota',
        imageUrl: '/src/assets/images/roteiro2_patio_revenda_entardecer_1797213150878.jpg',
        diskPath: 'src/assets/images/roteiro2_patio_revenda_entardecer_1797213150878.jpg',
        downloadFilename: 'roteiro2-cena01-patio-revenda.jpg',
      },
      {
        id: 'r2-ing-1-scania',
        role: 'Sujeito principal',
        label: 'Scania R450 vermelho em pátio comercial',
        imageUrl: '/src/assets/images/scania_r450_vermelho_1796827672944.jpg',
        diskPath: 'src/assets/images/scania_r450_vermelho_1796827672944.jpg',
        downloadFilename: 'roteiro2-cena01-scania-patio.jpg',
      },
    ],
  },
  {
    sceneId: 'vitrine-revenda-propria',
    order: 2,
    chapterLabel: '02 · Sua Loja Aberta pro Brasil',
    recommendedTool: 'frames-to-video',
    recommendedToolLabel: 'Frames to Video',
    durationHintSec: 8,
    promptEn:
      'Crisp elevated architectural drone pullback revealing a spotless modern Brazilian heavy-truck and trailer dealership showroom beside a busy multi-lane highway, gleaming tractor heads, refrigerated box trucks, and road trailers aligned symmetrically in front of a glass-and-steel pavilion under bright morning blue skies. Smooth cinematic glide, vivid crisp reflections, authentic Brazilian commercial trucking atmosphere, zero text overlays.',
    promptPtSummary:
      'Plano aéreo limpo abrindo uma revenda estruturada à beira da rodovia com cavalos mecânicos, baús frigoríficos e carretas alinhados sob céu azul.',
    cameraDirection: 'Movimento aéreo suave recuando e subindo para mostrar a amplitude da vitrine',
    lightingNote: 'Sol nítido da manhã destacando o alinhamento da frota e o vidro do showroom',
    audioAmbienceCue: 'Vento suave em altura com som limpo de rodovia ativa ao lado do pátio',
    flowStepTips: [
      'Use Frames to Video com a foto aérea da vitrine como quadro inicial para manter a simetria da frota.',
      'Excelente cena para mostrar escala e profissionalismo para lojistas.',
    ],
    ingredients: [
      {
        id: 'r2-ing-2-vitrine',
        role: 'Cenário / Ambiente',
        label: 'Vitrine completa de revenda à beira da rodovia',
        imageUrl: '/src/assets/images/roteiro2_vitrine_frota_brasil_1797213151226.jpg',
        diskPath: 'src/assets/images/roteiro2_vitrine_frota_brasil_1797213151226.jpg',
        downloadFilename: 'roteiro2-cena02-vitrine-revenda.jpg',
      },
      {
        id: 'r2-ing-2-carreta',
        role: 'Detalhe de produto',
        label: 'Implementos rodoviários e linha pesada',
        imageUrl: '/src/assets/images/trailer_and_machine_1794670548545.jpg',
        diskPath: 'src/assets/images/trailer_and_machine_1794670548545.jpg',
        downloadFilename: 'roteiro2-cena02-implementos.jpg',
      },
    ],
  },
  {
    sceneId: 'estudio-artes-video',
    order: 3,
    chapterLabel: '03 · Estúdio Próprio Sem Agência',
    recommendedTool: 'frames-to-video',
    recommendedToolLabel: 'Frames to Video',
    durationHintSec: 8,
    promptEn:
      'Smooth commercial camera orbit around a pristine metallic gray Iveco S-Way heavy tractor truck parked centered on a clean minimalist concrete showcase apron surrounded by soft golden twilight sky and clean green horizon. Crisp editorial lighting gliding smoothly across the sculpted metallic cab and polished aluminum wheels, shallow cinematic depth of field, high-end automotive commercial look, no text, no watermark.',
    promptPtSummary:
      'Orbit suave de câmera comercial ao redor de um Iveco S-Way cinza metálico padronizado em piso limpo, traduzindo foto de catálogo e vídeo pronto sem agência.',
    cameraDirection: 'Orbit lateral lento em 35mm contornando a dianteira e lateral da cabine',
    lightingNote: 'Luz dourada limpa e uniforme sem poluição visual de fundo',
    audioAmbienceCue: 'Som discreto de clique fotográfico de estúdio e silêncio limpo de apresentação',
    flowStepTips: [
      'Use o Iveco S-Way como quadro inicial em Frames to Video para um movimento de câmera limpo.',
      'Também incluímos um Mercedes Atego refrigerado padronizado caso queira alternar modelos.',
    ],
    ingredients: [
      {
        id: 'r2-ing-3-iveco',
        role: 'Sujeito principal',
        label: 'Iveco S-Way cinza em piso padronizado limpo',
        imageUrl: '/src/assets/images/iveco_sway_cinza_1796827675120.jpg',
        diskPath: 'src/assets/images/iveco_sway_cinza_1796827675120.jpg',
        downloadFilename: 'roteiro2-cena03-iveco-sway.jpg',
      },
      {
        id: 'r2-ing-3-atego',
        role: 'Detalhe de produto',
        label: 'Mercedes Atego refrigerado com fundo limpo',
        imageUrl: '/src/assets/images/mercedes_atego_frigorifico_1796827675800.jpg',
        diskPath: 'src/assets/images/mercedes_atego_frigorifico_1796827675800.jpg',
        downloadFilename: 'roteiro2-cena03-atego-limpo.jpg',
      },
      {
        id: 'r2-ing-3-arte',
        role: 'Cenário / Ambiente',
        label: 'Referência de arte executiva pronta para status',
        imageUrl: '/src/assets/images/exemplo_arte_showroom_executivo_1795621734616.jpg',
        diskPath: 'src/assets/images/exemplo_arte_showroom_executivo_1795621734616.jpg',
        downloadFilename: 'roteiro2-cena03-referencia-arte.jpg',
      },
    ],
  },
  {
    sceneId: 'campanhas-multicanal',
    order: 4,
    chapterLabel: '04 · Divulgação que Roda o País',
    recommendedTool: 'ingredients-to-video',
    recommendedToolLabel: 'Ingredients to Video',
    durationHintSec: 8,
    promptEn:
      'Dynamic low-angle parallel rolling shot tracking two modern heavy semi-trucks — a deep metallic blue Scania and a silver Volvo FH — cruising side-by-side along a scenic multi-lane Brazilian mountain highway surrounded by lush Atlantic forest hills under bright afternoon sunlit clouds. Subtle motion blur streaking along the asphalt lane markers, crisp metallic cab reflections, energetic commercial documentary cinema style, no overlaid text.',
    promptPtSummary:
      'Rolling shot em ângulo baixo acompanhando um Scania azul e um Volvo FH prata rodando firmes na serra brasileira, simbolizando divulgação rodando o país inteiro.',
    cameraDirection: 'Câmera em carro-guia paralela baixa acompanhando o comboio em velocidade',
    lightingNote: 'Sol aberto de tarde com nuvens dramáticas e reflexo vivo nas cabines',
    audioAmbienceCue: 'Ronco grave de dois motores diesel na subida da serra e passagem de vento na pista',
    flowStepTips: [
      'Suba a imagem do comboio na serra no modo Ingredients to Video ou Frames to Video.',
      'Essa cena dá ritmo e energia bem no meio do comercial de 48 segundos.',
    ],
    ingredients: [
      {
        id: 'r2-ing-4-comboio',
        role: 'Sujeito principal',
        label: 'Comboio Scania azul e Volvo FH prata na serra brasileira',
        imageUrl: '/src/assets/images/roteiro2_rodovia_comboio_pesados_1797213152282.jpg',
        diskPath: 'src/assets/images/roteiro2_rodovia_comboio_pesados_1797213152282.jpg',
        downloadFilename: 'roteiro2-cena04-comboio-serra.jpg',
      },
      {
        id: 'r2-ing-4-volvo',
        role: 'Cenário / Ambiente',
        label: 'Volvo FH 540 prata em rodovia',
        imageUrl: '/src/assets/images/volvo_fh540_prata_1796827674062.jpg',
        diskPath: 'src/assets/images/volvo_fh540_prata_1796827674062.jpg',
        downloadFilename: 'roteiro2-cena04-volvo-fh540.jpg',
      },
    ],
  },
  {
    sceneId: 'fechamento-tecnico',
    order: 5,
    chapterLabel: '05 · Comprador Decidido na Mesa',
    recommendedTool: 'ingredients-to-video',
    recommendedToolLabel: 'Ingredients to Video',
    durationHintSec: 8,
    promptEn:
      'Warm authentic documentary medium shot inside a bright glass-walled Brazilian truck dealership office overlooking parked semi-trucks softly blurred outside: an experienced dealership manager and a fleet buyer sit across a solid oak table with printed technical proposal folders, smiling warmly as the seller hands over heavy truck keys into the buyer’s hand. Natural daylight streaming through tall windows, 50mm shallow depth of field, grounded real-world commercial feel, no readable text.',
    promptPtSummary:
      'Cena real dentro do escritório envidraçado da revenda com caminhões ao fundo: dossiê técnico na mesa e entrega das chaves direto na mão do comprador.',
    cameraDirection: 'Plano médio íntimo em 50mm com leve aproximação na entrega das chaves',
    lightingNote: 'Luz natural abundante entrando pelo vidro com o pátio em desfoque suave',
    audioAmbienceCue: 'Som sutil de chaves metálicas, papel de contrato e conversa tranquila de negócio fechado',
    flowStepTips: [
      'Envie a foto da entrega das chaves como referência principal no Ingredients to Video.',
      'Mantém a cena 100% humana e confiável, sem depender de texto ilegível nas folhas.',
    ],
    ingredients: [
      {
        id: 'r2-ing-5-chaves',
        role: 'Sujeito principal',
        label: 'Entrega das chaves na mesa da revenda com pátio ao fundo',
        imageUrl: '/src/assets/images/roteiro2_negociacao_mesa_chaves_1797213154749.jpg',
        diskPath: 'src/assets/images/roteiro2_negociacao_mesa_chaves_1797213154749.jpg',
        downloadFilename: 'roteiro2-cena05-entrega-chaves.jpg',
      },
      {
        id: 'r2-ing-5-dossie',
        role: 'Detalhe de produto',
        label: 'Proposta executiva e documentação técnica do veículo',
        imageUrl: '/src/assets/images/proposta_executiva_caminhao_pdf_1796808079773.jpg',
        diskPath: 'src/assets/images/proposta_executiva_caminhao_pdf_1796808079773.jpg',
        downloadFilename: 'roteiro2-cena05-dossie-tecnico.jpg',
      },
    ],
  },
  {
    sceneId: 'chamada-revenda',
    order: 6,
    chapterLabel: '06 · Coloque Seu Pátio pra Girar',
    recommendedTool: 'frames-to-video',
    recommendedToolLabel: 'Frames to Video',
    durationHintSec: 8,
    promptEn:
      'Hero closing golden-hour cinematic shot: a gleaming deep blue Brazilian Scania heavy tractor-trailer with glowing LED headlights accelerating smoothly around a scenic coastal mountain highway curve into a warm amber sunset horizon, slow dramatic crane-up pullback opening to the wide road ahead. Rich 35mm anamorphic contrast, triumphant grounded commercial atmosphere, clean lower framing for brand outro, zero on-screen text.',
    promptPtSummary:
      'Fechamento cinematográfico no pôr do sol: cavalo mecânico de destaque ganhando a rodovia com faróis acesos sob o horizonte dourado — fechando com sua marca e WhatsApp.',
    cameraDirection: 'Movimento ascendente suave (crane-up + pullback) abrindo para o horizonte dourado',
    lightingNote: 'Golden hour intensa de pôr do sol com faróis LED acesos contra o céu âmbar',
    audioAmbienceCue: 'Troca firme de marcha, motor diesel embalando na pista e resolução musical',
    flowStepTips: [
      'Escolha entre o Scania V8 no pôr do sol ou a saída do pátio na entrega ao cliente abaixo como frame inicial.',
      'Deixe o terço inferior limpo para o FFmpeg aplicar sua marca, site e WhatsApp no encerramento.',
    ],
    ingredients: [
      {
        id: 'r2-ing-6-scania-v8',
        role: 'Sujeito principal',
        label: 'Scania V8 no pôr do sol ganhando a estrada',
        imageUrl: '/src/assets/images/caminhao_destaque_premium_1795757549838.jpg',
        diskPath: 'src/assets/images/caminhao_destaque_premium_1795757549838.jpg',
        downloadFilename: 'roteiro2-cena06-scania-sunset.jpg',
      },
      {
        id: 'r2-ing-6-entrega',
        role: 'Cenário / Ambiente',
        label: 'Saída do pátio na entrega do caminhão ao comprador',
        imageUrl: '/src/assets/images/roteiro2_entrega_caminhao_estrada_1797213153828.jpg',
        diskPath: 'src/assets/images/roteiro2_entrega_caminhao_estrada_1797213153828.jpg',
        downloadFilename: 'roteiro2-cena06-saida-patio-entrega.jpg',
      },
    ],
  },
];

const FLOW_SCENE_PACKS_BY_SCRIPT: Record<CommercialScriptId, readonly FlowScenePack[]> = {
  'institucional-lida': DEFAULT_FLOW_SCENE_PACKS,
  'revendas-estoque-gira': REVENDAS_FLOW_SCENE_PACKS,
};

const ALL_FLOW_SCENE_PACKS: readonly FlowScenePack[] = [
  ...DEFAULT_FLOW_SCENE_PACKS,
  ...REVENDAS_FLOW_SCENE_PACKS,
];

export function getDefaultFlowScenePacks(
  scriptId: CommercialScriptId = DEFAULT_COMMERCIAL_SCRIPT_ID
): FlowScenePack[] {
  const source = FLOW_SCENE_PACKS_BY_SCRIPT[scriptId] || DEFAULT_FLOW_SCENE_PACKS;
  return source.map((pack) => ({
    ...pack,
    flowStepTips: [...pack.flowStepTips],
    ingredients: pack.ingredients.map((item) => ({ ...item })),
  }));
}

export function getFlowScenePackById(sceneId: string): FlowScenePack | undefined {
  return ALL_FLOW_SCENE_PACKS.find((pack) => pack.sceneId === sceneId);
}

export function getFlowScriptIdForSceneId(sceneId: string): CommercialScriptId | undefined {
  for (const [scriptId, packs] of Object.entries(FLOW_SCENE_PACKS_BY_SCRIPT) as Array<
    [CommercialScriptId, readonly FlowScenePack[]]
  >) {
    if (packs.some((p) => p.sceneId === sceneId)) {
      return scriptId;
    }
  }
  return undefined;
}

export function formatFlowPromptForAspectRatio(
  pack: Pick<FlowScenePack, 'promptEn'>,
  aspectRatio: FlowAssemblyFormat
): string {
  const clean = pack.promptEn.trim();
  const framingNote =
    aspectRatio === '9:16'
      ? 'Vertical 9:16 framing composed for mobile Reels and WhatsApp Status, main truck centered with clean lower headroom.'
      : 'Widescreen 16:9 horizontal framing composed for cinema, YouTube, and dealership display screens.';

  if (clean.includes('9:16') || clean.includes('16:9')) {
    return clean;
  }
  return `${clean} ${framingNote}`;
}

export function buildFlowProductionSummary(
  packs: readonly FlowScenePack[],
  aspectRatio: FlowAssemblyFormat,
  options?: {
    scriptTitle?: string;
    scenes?: readonly CommercialSceneSpec[];
  }
): string {
  const inferredScriptId = packs[0] ? getFlowScriptIdForSceneId(packs[0].sceneId) : undefined;
  const preset = getCommercialScriptPreset(inferredScriptId);
  const sceneSource = options?.scenes && options.scenes.length > 0 ? options.scenes : preset.scenes;
  const headingTitle = options?.scriptTitle?.trim() || `${preset.shortTitle} — ${preset.title}`;

  const header = [
    `ROTEIRO DE PRODUÇÃO GOOGLE FLOW — ${headingTitle.toUpperCase()} (${aspectRatio})`,
    `Abra o Google Flow: ${GOOGLE_FLOW_STUDIO_URL}`,
    `Dica: gere cada cena (~8s) e importe os MP4 de volta em /video-comercial para montar o vídeo final com sua voz.`,
    '',
  ];

  const blocks = packs.map((pack) => {
    const sceneMeta = sceneSource.find((s) => s.id === pack.sceneId);
    const narration = sceneMeta?.narration || '';
    return [
      `=== ${pack.chapterLabel} (${pack.recommendedToolLabel} · ${pack.durationHintSec}s) ===`,
      `Resumo PT: ${pack.promptPtSummary}`,
      `Câmera: ${pack.cameraDirection}`,
      `Luz: ${pack.lightingNote}`,
      `Som ambiente: ${pack.audioAmbienceCue}`,
      narration ? `Locução sugerida: "${narration}"` : '',
      `PROMPT GOOGLE FLOW (EN):`,
      formatFlowPromptForAspectRatio(pack, aspectRatio),
      '',
    ]
      .filter(Boolean)
      .join('\n');
  });

  return [...header, ...blocks].join('\n');
}

export function validateFlowSceneRefinementRequest(body: unknown): {
  ok: true;
  data: {
    sceneId: string;
    instruction: string;
    aspectRatio: FlowAssemblyFormat;
    brandName: string;
    currentPromptEn: string;
  };
} | { ok: false; error: string } {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Corpo da requisição inválido.' };
  }

  const record = body as Record<string, unknown>;
  const sceneId = typeof record.sceneId === 'string' ? record.sceneId.trim() : '';
  const pack = getFlowScenePackById(sceneId);
  if (!pack) {
    return { ok: false, error: 'Cena do roteiro não reconhecida.' };
  }

  const instruction = typeof record.instruction === 'string' ? record.instruction.trim() : '';
  if (instruction.length < 4 || instruction.length > 500) {
    return {
      ok: false,
      error: 'Descreva o ajuste desejado entre 4 e 500 caracteres (ex.: caminhão, cidade ou horário).',
    };
  }

  const aspectRatio: FlowAssemblyFormat = record.aspectRatio === '9:16' ? '9:16' : '16:9';
  const brandName = sanitizeAssemblyOverlayText(
    record.brandName || DEFAULT_COMMERCIAL_BRAND.brandName,
    60
  );
  const currentPromptEn =
    typeof record.currentPromptEn === 'string' && record.currentPromptEn.trim().length > 20
      ? record.currentPromptEn.trim().slice(0, 1400)
      : pack.promptEn;

  return {
    ok: true,
    data: {
      sceneId: pack.sceneId,
      instruction,
      aspectRatio,
      brandName: brandName || DEFAULT_COMMERCIAL_BRAND.brandName,
      currentPromptEn,
    },
  };
}

export function buildLocalFlowSceneRefinement(
  pack: FlowScenePack,
  instruction: string,
  aspectRatio: FlowAssemblyFormat
): FlowRefinedSceneResult {
  const cleanInstruction = instruction.replace(/\s+/g, ' ').trim();
  const lower = cleanInstruction.toLowerCase();

  let lightingNote = pack.lightingNote;
  let lightingEn = 'natural grounded cinematic daylight';
  if (lower.includes('noite') || lower.includes('noturn')) {
    lightingNote = 'Cena noturna com faróis LED acesos e iluminação de pátio quente';
    lightingEn = 'nighttime highway and yard lighting with glowing LED headlights and warm sodium lamps';
  } else if (lower.includes('chuva') || lower.includes('chuv')) {
    lightingNote = 'Asfalto molhado refletindo os faróis sob garoa leve e céu nublado';
    lightingEn = 'wet rain-slicked Brazilian highway asphalt reflecting warm truck headlights under overcast skies';
  } else if (lower.includes('pôr do sol') || lower.includes('por do sol') || lower.includes('entardecer')) {
    lightingNote = 'Luz quente de fim de tarde (golden hour) com sombras longas';
    lightingEn = 'warm golden-hour sunset lighting with long dramatic shadows across the yard';
  } else if (lower.includes('amanhecer') || lower.includes('manhã') || lower.includes('manha')) {
    lightingNote = 'Amanhecer rodoviário com luz dourada baixa e névoa leve';
    lightingEn = 'crisp early dawn light with subtle morning mist over the road';
  }

  const customSuffix = `Custom art direction requested by director: ${cleanInstruction}. Lighting: ${lightingEn}. Authentic Brazilian heavy-truck trade realism, zero on-screen text.`;

  return {
    sceneId: pack.sceneId,
    promptEn: formatFlowPromptForAspectRatio(
      { promptEn: `${pack.promptEn} ${customSuffix}` },
      aspectRatio
    ),
    promptPtSummary: `${pack.promptPtSummary} Ajuste aplicado: ${cleanInstruction}.`,
    cameraDirection: pack.cameraDirection,
    lightingNote,
    audioAmbienceCue: pack.audioAmbienceCue,
    model: 'adaptacao-local-gratuita',
    source: 'local-fallback',
  };
}

export function hasAllowedExtension(filename: string, allowed: readonly string[]): boolean {
  const lower = filename.trim().toLowerCase();
  return allowed.some((ext) => lower.endsWith(ext));
}

export function validateUploadedSceneClip(meta: {
  name: string;
  type: string;
  size: number;
}): { ok: true } | { ok: false; error: string } {
  if (!Number.isFinite(meta.size) || meta.size <= 0) {
    return { ok: false, error: 'O arquivo de vídeo está vazio.' };
  }
  if (meta.size > MAX_SCENE_CLIP_BYTES) {
    return {
      ok: false,
      error: `Cada clipe de cena deve ter no máximo ${Math.round(MAX_SCENE_CLIP_BYTES / (1024 * 1024))} MB.`,
    };
  }

  const mime = (meta.type || '').toLowerCase().split(';')[0].trim();
  const validMime = ALLOWED_VIDEO_MIME_PREFIXES.some((prefix) => mime === prefix);
  const validExt = hasAllowedExtension(meta.name || '', ALLOWED_VIDEO_EXTENSIONS);

  if (!validMime && !validExt) {
    return {
      ok: false,
      error: 'Formato não suportado. Envie clipes em MP4, WebM ou MOV gerados no Google Flow ou no celular.',
    };
  }
  return { ok: true };
}

export function validateUploadedVoiceover(meta: {
  name: string;
  type: string;
  size: number;
}): { ok: true } | { ok: false; error: string } {
  if (!Number.isFinite(meta.size) || meta.size <= 0) {
    return { ok: false, error: 'A gravação de áudio está vazia.' };
  }
  if (meta.size > MAX_VOICEOVER_BYTES) {
    return {
      ok: false,
      error: `O áudio de locução deve ter no máximo ${Math.round(MAX_VOICEOVER_BYTES / (1024 * 1024))} MB.`,
    };
  }

  const mime = (meta.type || '').toLowerCase().split(';')[0].trim();
  const validMime = ALLOWED_AUDIO_MIME_PREFIXES.some((prefix) => mime === prefix);
  const validExt = hasAllowedExtension(meta.name || '', ALLOWED_AUDIO_EXTENSIONS);

  if (!validMime && !validExt) {
    return {
      ok: false,
      error: 'Formato de áudio não suportado. Grave pelo microfone ou envie WAV, MP3, M4A, OGG ou WebM.',
    };
  }
  return { ok: true };
}

export function sanitizeAssemblyOverlayText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[<>`]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function normalizeAssemblyRequestOptions(
  raw: Record<string, unknown> | null | undefined
): FlowAssemblyOptions {
  const input = raw || {};
  const scriptId: CommercialScriptId = isValidCommercialScriptId(input.scriptId)
    ? input.scriptId
    : DEFAULT_COMMERCIAL_SCRIPT_ID;
  const preset = getCommercialScriptPreset(scriptId);
  const format: FlowAssemblyFormat = input.format === '9:16' ? '9:16' : '16:9';
  const includeOverlays =
    input.includeOverlays === false || input.includeOverlays === 'false' ? false : true;
  const includeSoundtrack =
    input.includeSoundtrack === false || input.includeSoundtrack === 'false' ? false : true;

  const rawVoiceVol = Number(input.voiceVolume);
  const voiceVolume = Number.isFinite(rawVoiceVol)
    ? Math.max(0.2, Math.min(2.0, rawVoiceVol))
    : 1.15;

  const rawMusicVol = Number(input.soundtrackVolume);
  const soundtrackVolume = Number.isFinite(rawMusicVol)
    ? Math.max(0, Math.min(1.0, rawMusicVol))
    : 0.35;

  return {
    scriptId,
    format,
    includeOverlays,
    includeSoundtrack,
    voiceVolume,
    soundtrackVolume,
    brandName:
      sanitizeAssemblyOverlayText(input.brandName, 50) || DEFAULT_COMMERCIAL_BRAND.brandName,
    websiteDisplay:
      sanitizeAssemblyOverlayText(input.websiteDisplay, 60) ||
      DEFAULT_COMMERCIAL_BRAND.websiteDisplay,
    whatsappDisplay:
      sanitizeAssemblyOverlayText(input.whatsappDisplay, 32) ||
      DEFAULT_COMMERCIAL_BRAND.whatsappDisplay,
    ctaLabel:
      sanitizeAssemblyOverlayText(input.ctaLabel, 64) || preset.defaultCtaLabel,
  };
}
