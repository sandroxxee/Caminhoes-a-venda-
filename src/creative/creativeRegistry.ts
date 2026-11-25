export type CreativeWorkspaceId =
  | 'artes-status'
  | 'reels-animado'
  | 'feirao-carrossel'
  | 'video-studio-mp4'
  | 'divulgacao-og';

export interface CreativeWorkspaceModule {
  id: CreativeWorkspaceId;
  title: string;
  route: string;
  outputKind:
    | 'PNG (9:16, 1:1, 4:5, 16:9)'
    | 'Vídeo Reels 9:16'
    | 'Grade 4 Ofertas & Lote Carrossel'
    | 'MP4 Cinema & Facebook'
    | 'Campanha & Cartão Link';
  purpose: string;
  offlineReady: boolean;
}

/**
 * Central registry documenting the separated creative creation modules in the repository
 * so art generation, Reels video, Feirão grid/carousel, MP4 video studio, and broadcast stay decoupled.
 */
export const CREATIVE_WORKSPACE_MODULES: readonly CreativeWorkspaceModule[] = [
  {
    id: 'artes-status',
    title: 'Estúdio de Artes (PNG)',
    route: '/painel/artes',
    outputKind: 'PNG (9:16, 1:1, 4:5, 16:9)',
    purpose: 'Pôsteres de alta conversão com 6 identidades, realce de foto, selo chama-atenção e 1 ou múltiplas fotos.',
    offlineReady: true,
  },
  {
    id: 'reels-animado',
    title: 'Reels Animado (Status)',
    route: '/painel/artes',
    outputKind: 'Vídeo Reels 9:16',
    purpose: 'Vídeos verticais animados com ordem de fotos por arrastar-e-soltar, reflexos e textos em movimento.',
    offlineReady: true,
  },
  {
    id: 'feirao-carrossel',
    title: 'Feirão do Dia & Carrossel',
    route: '/painel/artes',
    outputKind: 'Grade 4 Ofertas & Lote Carrossel',
    purpose: 'Grade 2×2 com até 4 caminhões juntos (9:16, 4:5, 1:1) e download sequencial de artes para WhatsApp e Instagram.',
    offlineReady: true,
  },
  {
    id: 'video-studio-mp4',
    title: 'Vídeo Cinema & Facebook',
    route: '/animar-video',
    outputKind: 'MP4 Cinema & Facebook',
    purpose: 'Motor cinematográfico com trilha sonora, color grading, kit de divulgação e exportação Facebook Reels/Feed.',
    offlineReady: true,
  },
  {
    id: 'divulgacao-og',
    title: 'Divulgação & Cartão OG',
    route: '/painel/divulgacao',
    outputKind: 'Campanha & Cartão Link',
    purpose: 'Compartilhamento rápido, disparo WhatsApp/E-mail e cartão Open Graph 1200×630 para links.',
    offlineReady: true,
  },
] as const;
