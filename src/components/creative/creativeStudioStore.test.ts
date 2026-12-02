import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialCreativeStudioState,
  creativeStudioReducer,
} from './creativeStudioStore';
import type { TruckItem } from '../../types';

const TRUCK_A: TruckItem = {
  id: 'trk-a',
  user_id: 'seller-1',
  titulo: 'Scania R450 Highline 6x2',
  marca: 'Scania',
  modelo: 'R450 Highline',
  ano_fabricacao: 2021,
  ano_modelo: 2022,
  preco: 580000,
  preco_fipe: 615000,
  quilometragem: 240000,
  cidade: 'Chapecó',
  estado: 'SC',
  perfil: 'caminhoes',
  tracao: '6x2',
  carroceria: 'Cavalo Mecânico',
  descricao: 'Pronto para trabalhar.',
  whatsapp: '49999362681',
  status: 'aprovado',
  status_publicacao: 'aprovado',
  status_negociacao: 'disponivel',
  vendido: false,
  reservado: false,
  destaque: true,
  verificado: true,
  abaixo_fipe: true,
  views: 100,
  visualizacoes: 100,
  cliques_whatsapp: 10,
  created_at: '2026-06-01T00:00:00Z',
  updated_at: '2026-06-01T00:00:00Z',
  imagens: [
    { id: 'a1', image_url: 'https://example.com/a1.jpg', principal: true, ordem: 1 },
    { id: 'a2', image_url: 'https://example.com/a2.jpg', principal: false, ordem: 2 },
  ],
};

const TRUCK_B: TruckItem = {
  ...TRUCK_A,
  id: 'trk-b',
  titulo: 'Volvo FH 540 6x4',
  marca: 'Volvo',
  modelo: 'FH 540',
  ano_fabricacao: 2023,
  ano_modelo: 2023,
  preco: 760000,
  imagens: [{ id: 'b1', image_url: 'https://example.com/b1.jpg', principal: true, ordem: 1 }],
};

test('creativeStudioReducer initializes with Minimalist Premium defaults and cycles all 4 themes cleanly', () => {
  let state = createInitialCreativeStudioState({
    initialTruck: TRUCK_A,
    selectedTruckId: TRUCK_A.id,
    brandName: 'Sul Pesados',
    fallbackPhone: '49999362681',
    baseUrl: 'https://caminhoesavenda.com',
  });

  assert.equal(state.config?.theme, 'showroom-obsidian');
  assert.equal(state.studioMode, 'individual');
  assert.equal(state.inspectorTab, 'visual');

  state = creativeStudioReducer(state, { type: 'CYCLE_THEME', delta: 1 });
  assert.equal(state.config?.theme, 'galeria-branca');

  state = creativeStudioReducer(state, { type: 'CYCLE_THEME', delta: 1 });
  assert.equal(state.config?.theme, 'assinatura-grafite');

  state = creativeStudioReducer(state, { type: 'CYCLE_THEME', delta: 1 });
  assert.equal(state.config?.theme, 'estudio-livre');

  state = creativeStudioReducer(state, { type: 'CYCLE_THEME', delta: 1 });
  assert.equal(state.config?.theme, 'showroom-obsidian');
});

test('creativeStudioReducer preserves chosen Minimalist theme, format, and logo when switching trucks while resetting captions and playback', () => {
  let state = createInitialCreativeStudioState({
    initialTruck: TRUCK_A,
    selectedTruckId: TRUCK_A.id,
    brandName: 'Sul Pesados',
    baseUrl: 'https://caminhoesavenda.com',
  });

  state = creativeStudioReducer(state, { type: 'SELECT_THEME', themeId: 'galeria-branca' });
  state = creativeStudioReducer(state, { type: 'SELECT_FORMAT', formatId: 'insta-portrait' });
  state = creativeStudioReducer(state, { type: 'SET_BRAND_LOGO', dataUrl: 'data:image/png;base64,AAA' });
  state = creativeStudioReducer(state, {
    type: 'SET_CUSTOM_CAPTION',
    channel: 'whatsapp',
    text: 'Legenda personalizada',
  });
  state = creativeStudioReducer(state, { type: 'SET_PLAYING_REELS', playing: true });

  state = creativeStudioReducer(state, {
    type: 'SYNC_TRUCK_CONFIG',
    truck: TRUCK_B,
    brandName: 'Sul Pesados',
    baseUrl: 'https://caminhoesavenda.com',
  });

  assert.equal(state.config?.theme, 'galeria-branca');
  assert.equal(state.config?.format, 'insta-portrait');
  assert.equal(state.config?.brandLogoDataUrl, 'data:image/png;base64,AAA');
  assert.match(state.config?.headline || '', /Volvo FH 540/);
  assert.deepEqual(state.customCaptions, {});
  assert.equal(state.isPlayingReels, false);
  assert.equal(state.reelsPreviewProgress, 0);
});

test('creativeStudioReducer atomically coordinates Reels tab, non-9:16 format switch, element clamping, and AI pack application', () => {
  let state = createInitialCreativeStudioState({
    initialTruck: TRUCK_A,
    selectedTruckId: TRUCK_A.id,
    brandName: 'Sul Pesados',
    baseUrl: 'https://caminhoesavenda.com',
  });

  // Switching to Reels tab forces status-reels format + reels preview
  state = creativeStudioReducer(state, { type: 'SELECT_FORMAT', formatId: 'insta-square' });
  state = creativeStudioReducer(state, { type: 'SET_INSPECTOR_TAB', tab: 'reels' });
  assert.equal(state.previewMode, 'reels');
  assert.equal(state.config?.format, 'status-reels');

  // Switching away from 9:16 stops Reels playback and returns to static mode
  state = creativeStudioReducer(state, { type: 'SET_PLAYING_REELS', playing: true });
  state = creativeStudioReducer(state, { type: 'SELECT_FORMAT', formatId: 'whatsapp-wide' });
  assert.equal(state.isPlayingReels, false);
  assert.equal(state.previewMode, 'static');

  // Element transform bounds are safely clamped
  state = creativeStudioReducer(state, {
    type: 'UPDATE_ELEMENT_TRANSFORM',
    elementId: 'priceBlock',
    patch: { dx: 5, dy: -4, scale: 9 },
  });
  assert.deepEqual(state.config?.elementTransforms?.priceBlock, {
    dx: 0.85,
    dy: -0.85,
    scale: 2.4,
  });

  // AI pack updates headline, scenes, and captions atomically
  state = creativeStudioReducer(state, { type: 'AI_START' });
  assert.equal(state.isGeneratingAi, true);
  state = creativeStudioReducer(state, {
    type: 'AI_APPLY_PACK',
    pack: {
      headline: 'Scania R450 Impecável',
      reelsScenes: ['Frente', 'Cabine'],
      captions: { whatsapp: 'Novo texto WA' },
      model: 'motor-local',
    },
  });
  assert.equal(state.isGeneratingAi, false);
  assert.equal(state.config?.headline, 'Scania R450 Impecável');
  assert.deepEqual(state.config?.reelsScenes, ['Frente', 'Cabine']);
  assert.equal(state.customCaptions.whatsapp, 'Novo texto WA');
});
