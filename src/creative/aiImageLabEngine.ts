/**
 * Pure domain types, validation, schema sanitizers, and prompt builders for the
 * separate AI Visual Lab (/painel/estudio-ia).
 *
 * Shared safely between server.ts (Gemini 4 Hydrogen multimodal endpoints) and
 * browser canvas/UI code (zero DOM or browser-only imports).
 */

export type EditorialArchetypeId =
  | 'fullbleed_editorial'
  | 'swiss_dossier'
  | 'showroom_spotlight'
  | 'auction_monolith'
  | 'kinetic_road'
  | 'minimal_gallery';

export type LabAspectRatioId = '9:16' | '4:5' | '1:1' | '16:9';

export interface EditorialArchetypeMeta {
  id: EditorialArchetypeId;
  label: string;
  shortDesc: string;
}

export const EDITORIAL_ARCHETYPES: readonly EditorialArchetypeMeta[] = [
  {
    id: 'fullbleed_editorial',
    label: 'Capa Editorial',
    shortDesc: 'Foto de ponta a ponta estilo revista automotiva',
  },
  {
    id: 'swiss_dossier',
    label: 'Dossiê Suíço',
    shortDesc: 'Composição arquitetônica limpa com bloco técnico',
  },
  {
    id: 'showroom_spotlight',
    label: 'Palco Showroom',
    shortDesc: 'Fundo escuro com luz direcional e alto contraste',
  },
  {
    id: 'auction_monolith',
    label: 'Catálogo Galeria',
    shortDesc: 'Moldura museu minimalista com leitura silenciosa',
  },
  {
    id: 'kinetic_road',
    label: 'Campanha Estrada',
    shortDesc: 'Recorte diagonal dinâmico com manchete comercial',
  },
  {
    id: 'minimal_gallery',
    label: 'Vitrine Limpa',
    shortDesc: 'Respiro generoso, sombra suave e foco no veículo',
  },
] as const;

export const LAB_ASPECT_RATIOS: ReadonlyArray<{
  id: LabAspectRatioId;
  label: string;
  width: number;
  height: number;
}> = [
  { id: '9:16', label: 'Stories 9:16', width: 1080, height: 1920 },
  { id: '4:5', label: 'Feed 4:5', width: 1080, height: 1350 },
  { id: '1:1', label: 'Quadrado 1:1', width: 1080, height: 1080 },
  { id: '16:9', label: 'Capa 16:9', width: 1920, height: 1080 },
] as const;

export interface AiArtPalette {
  bgHex: string;
  surfaceHex: string;
  textHex: string;
  mutedHex: string;
  accentHex: string;
}

export interface AiArtCrop {
  /** Normalized horizontal center of subject in [0.15, 0.85], 0.5 = center */
  focalX: number;
  /** Normalized vertical center of subject in [0.15, 0.85], 0.5 = center */
  focalY: number;
  /** Zoom multiplier in [1.0, 1.85] */
  zoom: number;
}

export interface AiPhotoGrade {
  /** -0.35 to +0.35 */
  exposure: number;
  /** -0.25 to +0.55 */
  contrast: number;
  /** -0.45 to +0.55 */
  saturation: number;
  /** -0.45 (cool steel) to +0.45 (golden hour warm) */
  warmth: number;
  /** 0 to 0.55 (midtone S-curve & micro-punch) */
  clarity: number;
  /** 0 to 0.65 */
  vignette: number;
  /** Atmospheric sky/top gradient color */
  skyTintHex: string;
  /** 0 to 0.7 */
  skyTintStrength: number;
}

export interface AiArtProposal {
  id: string;
  name: string;
  rationale: string;
  archetype: EditorialArchetypeId;
  kicker: string;
  headline: string;
  subheadline: string;
  priceLabel: string;
  ctaLine: string;
  palette: AiArtPalette;
  crop: AiArtCrop;
  grade: AiPhotoGrade;
  showPrice: boolean;
  showContact: boolean;
  showSpecs: boolean;
  externalAiPrompt: string;
}

export interface AiPhotoDiagnosis {
  summary: string;
  detectedVehicleVisual: string;
  detectedIssues: string[];
  visualStrengths: string[];
  focalBox: AiArtCrop;
  dominantHex: string;
  accentHex: string;
  recommendedSurfaceMode: 'dark' | 'light' | 'warm';
}

export interface AnalyzeVehicleImageResponse {
  diagnosis: AiPhotoDiagnosis;
  proposals: AiArtProposal[];
  model: string;
}

export interface RefineVehicleArtResponse {
  reply: string;
  updatedProposal: AiArtProposal;
  model: string;
}

export interface VehicleLabContextInput {
  titulo: string;
  marca?: string;
  modelo?: string;
  ano?: string;
  preco?: string;
  km?: string;
  cidadeEstado?: string;
  tracao?: string;
  carroceria?: string;
  descricao?: string;
  lojaNome?: string;
  whatsapp?: string;
}

export interface ValidatedDataUrlImage {
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  base64Data: string;
  approxBytes: number;
}

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_IMAGE_BASE64_CHARS = 8_000_000; // ~6 MB decoded binary cap

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export function clampNum(value: unknown, min: number, max: number, fallback: number): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Number(num.toFixed(3))));
}

export function sanitizeHexColor(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (HEX_COLOR_RE.test(trimmed)) return trimmed.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const r = trimmed[1];
    const g = trimmed[2];
    const b = trimmed[3];
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return fallback;
}

export function sanitizeShortText(raw: unknown, maxLen: number, fallback = ''): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.replace(/[\r\n\t]+/g, ' ').replace(/\s{2,}/g, ' ').trim();
  if (!cleaned) return fallback;
  return cleaned.length <= maxLen ? cleaned : cleaned.slice(0, maxLen).trim();
}

export function isValidArchetypeId(raw: unknown): raw is EditorialArchetypeId {
  return (
    typeof raw === 'string' &&
    EDITORIAL_ARCHETYPES.some((a) => a.id === raw)
  );
}

/**
 * Strictly validates an uploaded/compressed browser data URL image before sending to Gemini.
 * Blocks arbitrary remote URLs (zero SSRF surface) and restricts MIME types & payload size.
 */
export function parseValidatedImageDataUrl(
  raw: unknown
): { ok: true; value: ValidatedDataUrlImage } | { ok: false; error: string } {
  if (typeof raw !== 'string' || !raw.trim()) {
    return { ok: false, error: 'Envie ou selecione uma foto válida do veículo.' };
  }
  const trimmed = raw.trim();
  const match = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/i.exec(trimmed);
  if (!match) {
    return {
      ok: false,
      error: 'Formato de imagem inválido. Utilize JPG, PNG ou WebP.',
    };
  }
  const rawMime = match[1].toLowerCase();
  const mimeType = (rawMime === 'image/jpg' ? 'image/jpeg' : rawMime) as
    | 'image/jpeg'
    | 'image/png'
    | 'image/webp';
  if (!ALLOWED_IMAGE_MIMES.has(mimeType)) {
    return { ok: false, error: 'Tipo MIME não suportado. Utilize JPG, PNG ou WebP.' };
  }
  const base64Data = match[2].replace(/\s+/g, '');
  if (base64Data.length < 64) {
    return { ok: false, error: 'A imagem enviada está vazia ou corrompida.' };
  }
  if (base64Data.length > MAX_IMAGE_BASE64_CHARS) {
    return {
      ok: false,
      error: 'A imagem excede o limite de 6 MB. Comprima ou selecione uma foto menor.',
    };
  }
  const approxBytes = Math.floor((base64Data.length * 3) / 4);
  return {
    ok: true,
    value: { mimeType, base64Data, approxBytes },
  };
}

export function sanitizeVehicleContext(raw: unknown): VehicleLabContextInput {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    titulo: sanitizeShortText(obj.titulo, 110, 'Caminhão Pesado'),
    marca: sanitizeShortText(obj.marca, 40),
    modelo: sanitizeShortText(obj.modelo, 60),
    ano: sanitizeShortText(obj.ano, 20),
    preco: sanitizeShortText(obj.preco, 40),
    km: sanitizeShortText(obj.km, 30),
    cidadeEstado: sanitizeShortText(obj.cidadeEstado, 60),
    tracao: sanitizeShortText(obj.tracao, 20),
    carroceria: sanitizeShortText(obj.carroceria, 50),
    descricao: sanitizeShortText(obj.descricao, 420),
    lojaNome: sanitizeShortText(obj.lojaNome, 60),
    whatsapp: sanitizeShortText(obj.whatsapp, 30),
  };
}

export function buildDefaultArtProposal(
  ctx: VehicleLabContextInput,
  archetype: EditorialArchetypeId = 'fullbleed_editorial',
  id = 'default-1'
): AiArtProposal {
  const isLight = archetype === 'swiss_dossier' || archetype === 'auction_monolith' || archetype === 'minimal_gallery';
  const brandModel = [ctx.marca, ctx.modelo].filter(Boolean).join(' ').trim() || ctx.titulo;
  const specLine = [ctx.ano, ctx.carroceria, ctx.tracao, ctx.km, ctx.cidadeEstado]
    .filter(Boolean)
    .slice(0, 4)
    .join(' · ');

  return {
    id,
    name: EDITORIAL_ARCHETYPES.find((a) => a.id === archetype)?.label || 'Capa Editorial',
    rationale: 'Direção limpa priorizando o veículo inteiro, contraste equilibrado e tipografia direta.',
    archetype,
    kicker: sanitizeShortText([ctx.marca, ctx.ano].filter(Boolean).join(' · ') || 'Seleção Pesados', 42),
    headline: sanitizeShortText(brandModel, 42, ctx.titulo),
    subheadline: sanitizeShortText(specLine || 'Pronto para trabalhar', 64),
    priceLabel: sanitizeShortText(ctx.preco, 32),
    ctaLine: sanitizeShortText(ctx.whatsapp || ctx.lojaNome || 'Negociação direta', 44),
    palette: isLight
      ? {
          bgHex: '#f5f4f0',
          surfaceHex: '#ffffff',
          textHex: '#111318',
          mutedHex: '#575c66',
          accentHex: '#b8860b',
        }
      : {
          bgHex: '#0b0d12',
          surfaceHex: '#141821',
          textHex: '#f8fafc',
          mutedHex: '#a3adbf',
          accentHex: '#d4af37',
        },
    crop: {
      focalX: 0.5,
      focalY: 0.52,
      zoom: 1.08,
    },
    grade: {
      exposure: 0.04,
      contrast: 0.16,
      saturation: 0.1,
      warmth: 0.06,
      clarity: 0.2,
      vignette: 0.24,
      skyTintHex: isLight ? '#dbe5f0' : '#0b1220',
      skyTintStrength: 0.26,
    },
    showPrice: Boolean(ctx.preco),
    showContact: Boolean(ctx.whatsapp || ctx.lojaNome),
    showSpecs: true,
    externalAiPrompt: `Fotografia comercial automotiva em altíssima resolução do caminhão ${brandModel} (${ctx.carroceria || 'veículo pesado'}), preservando 100% da cabine, chassi, cor e detalhes reais da foto original, posicionado em pátio asfaltado limpo e minimalista durante a luz dourada do fim de tarde, portas fechadas, sem marcas d'água, iluminação de catálogo oficial de montadora, câmera 50mm f/2.8.`,
  };
}

export function sanitizeArtProposal(
  raw: unknown,
  ctx: VehicleLabContextInput,
  fallbackIndex = 0
): AiArtProposal {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const fallbackArchetypes: EditorialArchetypeId[] = [
    'fullbleed_editorial',
    'swiss_dossier',
    'showroom_spotlight',
    'auction_monolith',
    'kinetic_road',
    'minimal_gallery',
  ];
  const archetype = isValidArchetypeId(obj.archetype)
    ? obj.archetype
    : fallbackArchetypes[fallbackIndex % fallbackArchetypes.length];

  const base = buildDefaultArtProposal(ctx, archetype, `proposal-${fallbackIndex + 1}`);
  const rawPalette =
    obj.palette && typeof obj.palette === 'object'
      ? (obj.palette as Record<string, unknown>)
      : {};
  const rawCrop =
    obj.crop && typeof obj.crop === 'object'
      ? (obj.crop as Record<string, unknown>)
      : {};
  const rawGrade =
    obj.grade && typeof obj.grade === 'object'
      ? (obj.grade as Record<string, unknown>)
      : {};

  return {
    id: sanitizeShortText(obj.id, 36, base.id),
    name: sanitizeShortText(obj.name, 48, base.name),
    rationale: sanitizeShortText(obj.rationale, 200, base.rationale),
    archetype,
    kicker: sanitizeShortText(obj.kicker, 46, base.kicker),
    headline: sanitizeShortText(obj.headline, 48, base.headline),
    subheadline: sanitizeShortText(obj.subheadline, 72, base.subheadline),
    priceLabel: sanitizeShortText(obj.priceLabel, 34, base.priceLabel),
    ctaLine: sanitizeShortText(obj.ctaLine, 48, base.ctaLine),
    palette: {
      bgHex: sanitizeHexColor(rawPalette.bgHex, base.palette.bgHex),
      surfaceHex: sanitizeHexColor(rawPalette.surfaceHex, base.palette.surfaceHex),
      textHex: sanitizeHexColor(rawPalette.textHex, base.palette.textHex),
      mutedHex: sanitizeHexColor(rawPalette.mutedHex, base.palette.mutedHex),
      accentHex: sanitizeHexColor(rawPalette.accentHex, base.palette.accentHex),
    },
    crop: {
      focalX: clampNum(rawCrop.focalX, 0.15, 0.85, base.crop.focalX),
      focalY: clampNum(rawCrop.focalY, 0.15, 0.85, base.crop.focalY),
      zoom: clampNum(rawCrop.zoom, 1.0, 1.85, base.crop.zoom),
    },
    grade: {
      exposure: clampNum(rawGrade.exposure, -0.35, 0.35, base.grade.exposure),
      contrast: clampNum(rawGrade.contrast, -0.25, 0.55, base.grade.contrast),
      saturation: clampNum(rawGrade.saturation, -0.45, 0.55, base.grade.saturation),
      warmth: clampNum(rawGrade.warmth, -0.45, 0.45, base.grade.warmth),
      clarity: clampNum(rawGrade.clarity, 0, 0.55, base.grade.clarity),
      vignette: clampNum(rawGrade.vignette, 0, 0.65, base.grade.vignette),
      skyTintHex: sanitizeHexColor(rawGrade.skyTintHex, base.grade.skyTintHex),
      skyTintStrength: clampNum(rawGrade.skyTintStrength, 0, 0.7, base.grade.skyTintStrength),
    },
    showPrice: typeof obj.showPrice === 'boolean' ? obj.showPrice : base.showPrice,
    showContact: typeof obj.showContact === 'boolean' ? obj.showContact : base.showContact,
    showSpecs: typeof obj.showSpecs === 'boolean' ? obj.showSpecs : base.showSpecs,
    externalAiPrompt: sanitizeShortText(obj.externalAiPrompt, 680, base.externalAiPrompt),
  };
}

export function sanitizePhotoDiagnosis(
  raw: unknown,
  ctx: VehicleLabContextInput
): AiPhotoDiagnosis {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const rawFocal =
    obj.focalBox && typeof obj.focalBox === 'object'
      ? (obj.focalBox as Record<string, unknown>)
      : {};
  const rawIssues = Array.isArray(obj.detectedIssues) ? obj.detectedIssues : [];
  const rawStrengths = Array.isArray(obj.visualStrengths) ? obj.visualStrengths : [];

  const surfaceMode =
    obj.recommendedSurfaceMode === 'light' ||
    obj.recommendedSurfaceMode === 'warm' ||
    obj.recommendedSurfaceMode === 'dark'
      ? obj.recommendedSurfaceMode
      : 'dark';

  return {
    summary: sanitizeShortText(
      obj.summary,
      260,
      `Análise visual concluída para ${ctx.titulo}.`
    ),
    detectedVehicleVisual: sanitizeShortText(
      obj.detectedVehicleVisual,
      140,
      [ctx.marca, ctx.modelo, ctx.carroceria].filter(Boolean).join(' ') || ctx.titulo
    ),
    detectedIssues: rawIssues
      .map((item) => sanitizeShortText(item, 120))
      .filter(Boolean)
      .slice(0, 5),
    visualStrengths: rawStrengths
      .map((item) => sanitizeShortText(item, 120))
      .filter(Boolean)
      .slice(0, 5),
    focalBox: {
      focalX: clampNum(rawFocal.focalX, 0.15, 0.85, 0.5),
      focalY: clampNum(rawFocal.focalY, 0.15, 0.85, 0.52),
      zoom: clampNum(rawFocal.zoom, 1.0, 1.75, 1.12),
    },
    dominantHex: sanitizeHexColor(obj.dominantHex, '#1e293b'),
    accentHex: sanitizeHexColor(obj.accentHex, '#d4af37'),
    recommendedSurfaceMode: surfaceMode,
  };
}

/**
 * Ensures the 3 AI proposals always use 3 genuinely distinct archetypes so the user
 * gets 3 visibly unique creative directions for every single truck.
 */
export function ensureDistinctProposals(
  rawProposals: unknown,
  ctx: VehicleLabContextInput
): AiArtProposal[] {
  const list = Array.isArray(rawProposals) ? rawProposals : [];
  const fallbackPool: EditorialArchetypeId[] = [
    'fullbleed_editorial',
    'swiss_dossier',
    'showroom_spotlight',
    'auction_monolith',
    'kinetic_road',
    'minimal_gallery',
  ];
  const usedArchetypes = new Set<EditorialArchetypeId>();
  const result: AiArtProposal[] = [];

  for (let i = 0; i < 3; i++) {
    const sanitized = sanitizeArtProposal(list[i], ctx, i);
    let chosenArchetype = sanitized.archetype;
    if (usedArchetypes.has(chosenArchetype)) {
      chosenArchetype =
        fallbackPool.find((candidate) => !usedArchetypes.has(candidate)) || chosenArchetype;
    }
    usedArchetypes.add(chosenArchetype);
    result.push({
      ...sanitized,
      id: `ai-concept-${i + 1}`,
      archetype: chosenArchetype,
    });
  }

  return result;
}

export function buildVehicleAnalysisPrompt(ctx: VehicleLabContextInput): string {
  const details = [
    `Título: ${ctx.titulo}`,
    ctx.marca ? `Marca: ${ctx.marca}` : '',
    ctx.modelo ? `Modelo: ${ctx.modelo}` : '',
    ctx.ano ? `Ano: ${ctx.ano}` : '',
    ctx.preco ? `Preço: ${ctx.preco}` : '',
    ctx.km ? `Quilometragem: ${ctx.km}` : '',
    ctx.tracao ? `Tração: ${ctx.tracao}` : '',
    ctx.carroceria ? `Implemento/Carroceria: ${ctx.carroceria}` : '',
    ctx.cidadeEstado ? `Local: ${ctx.cidadeEstado}` : '',
    ctx.lojaNome ? `Loja/Anunciante: ${ctx.lojaNome}` : '',
    ctx.whatsapp ? `Contato: ${ctx.whatsapp}` : '',
    ctx.descricao ? `Descrição: ${ctx.descricao}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  return `Você é um Diretor de Arte Automotivo Sênior especializado em campanhas editoriais de veículos pesados (padrão Volvo Trucks Global, Scania Editorial, Porsche Design).

Analise cuidadosamente a FOTO REAL anexada deste veículo e os dados do anúncio abaixo:
${details}

Sua missão:
1. DIAGNÓSTICO HONESTO DA FOTO REAL:
   - Descreva o que você REALMENTE vê na imagem (cor da cabine, tipo de implemento/tanque/baú, ângulo, iluminação, ambiente).
   - Liste problemas reais visíveis (ex: porta aberta na lateral, marca d'água no centro, céu nublado sem contraste, chão de lama, objetos distraindo nas bordas, corte apertado).
   - Liste pontos fortes visuais reais (ex: brilho do inox, pintura conservada, ângulo 3/4 imponente).
   - Calcule o ponto focal ideal (focalX, focalY entre 0.15 e 0.85, zoom entre 1.0 e 1.65) para valorizar o veículo e, se houver defeito em uma borda (como porta aberta ou poste), deslocar o enquadramento para minimizar essa distração sem cortar o caminhão.
   - Extraia a cor dominante real da cena e uma cor de destaque harmônica (hex 6 dígitos).

2. CRIE 3 PROPOSTAS VISUAIS TOTALMENTE ÚNICAS E DISTINTAS PARA ESTE ANÚNCIO ESPECÍFICO:
   - Cada proposta DEVE usar um "archetype" diferente entre:
     "fullbleed_editorial", "swiss_dossier", "showroom_spotlight", "auction_monolith", "kinetic_road", "minimal_gallery".
   - Proibido usar textos genéricos ou clichês de panfleto ("Oportunidade imperdível!", "Venha conferir!"). Escreva kickers, manchetes e subtítulos cirúrgicos baseados no que você VIU na foto e nos dados do caminhão.
   - Calibre o tratamento de cor (grade: exposure, contrast, saturation, warmth, clarity, vignette, skyTintHex, skyTintStrength) para corrigir os defeitos reais dessa foto (ex.: se o céu está cinza e opaco, suba contrast/clarity, adicione warmth ou tom frio metálico e um skyTint atmosférico).
   - Em cada proposta, crie também um "externalAiPrompt" em português ultra-detalhado, pronto para o anunciante colar no ChatGPT ou Gemini App caso queira recriar o cenário/fundo por fora preservando 100% deste caminhão.

Responda EXCLUSIVAMENTE no JSON especificado no schema.`;
}

export function buildVehicleRefinePrompt(
  ctx: VehicleLabContextInput,
  currentProposal: AiArtProposal,
  instruction: string,
  recentHistory: Array<{ role: 'user' | 'assistant'; text: string }>
): string {
  const historyLines = recentHistory
    .slice(-6)
    .map((m) => `${m.role === 'user' ? 'Anunciante' : 'Diretor IA'}: ${sanitizeShortText(m.text, 220)}`)
    .join('\n');

  return `Você é um Diretor de Arte Automotivo Sênior ajustando ao vivo a arte editorial deste veículo (veja a foto anexada).

Dados do anúncio:
- Título: ${ctx.titulo}
- Preço: ${ctx.preco || 'sob consulta'}
- Specs: ${[ctx.ano, ctx.carroceria, ctx.tracao, ctx.km, ctx.cidadeEstado].filter(Boolean).join(' · ')}
- Contato: ${ctx.whatsapp || ctx.lojaNome || ''}

Proposta atual em tela (JSON):
${JSON.stringify(currentProposal)}

${historyLines ? `Histórico recente:\n${historyLines}\n` : ''}
Novo pedido do anunciante:
"${sanitizeShortText(instruction, 420)}"

Regras:
- Aplique exatamente o pedido do anunciante alterando archetype, crop (focalX, focalY, zoom), tratamento de cor (grade), paleta (palette), textos (kicker, headline, subheadline, priceLabel, ctaLine) e visibilidade (showPrice, showContact, showSpecs) conforme solicitado.
- Se o usuário pedir "cortar a porta aberta na direita" ou "focar mais na cabine", ajuste focalX/focalY/zoom de forma perceptível.
- Se pedir "mais quente / pôr do sol", aumente warmth (+0.20 a +0.35), contrast e skyTintHex quente (#3b2314 ou #c26d2d).
- Se pedir "fundo claro / revista / minimalista", troque para swiss_dossier, auction_monolith ou minimal_gallery com paleta clara de alto contraste.
- Se pedir "mais escuro / showroom / Volvo", troque para showroom_spotlight ou fullbleed_editorial com paleta obsidian/grafite e contraste elevado.
- Atualize também o externalAiPrompt refletindo a nova direção.
- Em "reply", responda em português natural e direto (2 a 3 frases curtas) explicando exatamente o que mudou na arte e, se algo exigir recriação de pixels por fora (ex.: fechar fisicamente uma porta aberta ou apagar marca d'água no meio da lataria), seja 100% honesto dizendo o que foi corrigido no enquadramento/cor e que o prompt atualizado está pronto para uso externo.

Responda EXCLUSIVAMENTE no JSON do schema.`;
}

export type StudioCleanPresetId =
  | 'remove_plates_logos'
  | 'neutral_yard'
  | 'showroom_pro'
  | 'golden_highway';

export type StudioImageAspectRatioId = '4:3' | '1:1' | '4:5' | '9:16' | '16:9' | '3:4';

export interface StudioCleanPresetMeta {
  id: StudioCleanPresetId;
  label: string;
  shortDesc: string;
  recommendedAspect: StudioImageAspectRatioId;
}

export const STUDIO_CLEAN_PRESETS: readonly StudioCleanPresetMeta[] = [
  {
    id: 'remove_plates_logos',
    label: 'Remover Placas & Logomarcas',
    shortDesc: 'Preserva o veículo e cenário real removendo placas, nomes de loja e adesivos.',
    recommendedAspect: '4:3',
  },
  {
    id: 'neutral_yard',
    label: 'Pátio Neutro Limpo',
    shortDesc: 'Posiciona o caminhão real em pátio neutro de concreto/asfalto sem letreiros.',
    recommendedAspect: '4:3',
  },
  {
    id: 'showroom_pro',
    label: 'Showroom Automotivo',
    shortDesc: 'Iluminação profissional de catálogo sem placas, faixas ou marcas de terceiros.',
    recommendedAspect: '1:1',
  },
  {
    id: 'golden_highway',
    label: 'Rodovia Luz Dourada',
    shortDesc: 'Fundo limpo em acostamento amplo ao entardecer preservando 100% do caminhão.',
    recommendedAspect: '16:9',
  },
] as const;

const ALLOWED_IMAGE_ASPECT_RATIOS = new Set<StudioImageAspectRatioId>([
  '4:3',
  '1:1',
  '4:5',
  '9:16',
  '16:9',
  '3:4',
]);

export function sanitizeImageAspectRatio(
  raw: unknown,
  fallback: StudioImageAspectRatioId = '4:3'
): StudioImageAspectRatioId {
  if (typeof raw === 'string') {
    const clean = raw.trim() as StudioImageAspectRatioId;
    if (ALLOWED_IMAGE_ASPECT_RATIOS.has(clean)) {
      return clean;
    }
  }
  return fallback;
}

export function buildCleanStudioPhotoPrompt(params: {
  vehicle: VehicleLabContextInput;
  presetId: StudioCleanPresetId;
  removePlates?: boolean;
  removeLogos?: boolean;
  customInstruction?: string;
}): string {
  const removePlates = params.removePlates !== false;
  const removeLogos = params.removeLogos !== false;
  const vehicleDesc = [
    params.vehicle.marca,
    params.vehicle.modelo,
    params.vehicle.ano,
    params.vehicle.carroceria,
    params.vehicle.tracao,
  ]
    .filter(Boolean)
    .join(' ')
    .trim() || params.vehicle.titulo || 'caminhão pesado';

  const cleanupDirectives: string[] = [];
  if (removePlates) {
    cleanupDirectives.push(
      'Remova completamente qualquer placa de identificação veicular (deixando o suporte de placa liso, neutro e sem caracteres ou números).'
    );
  }
  if (removeLogos) {
    cleanupDirectives.push(
      'Remova automaticamente logomarcas de terceiros, nomes de concessionárias/lojas, faixas comerciais, números de telefone adesivados nas portas, adesivos promocionais e marcas d’água no veículo ou no fundo.'
    );
  }

  let sceneDirective =
    'Mantenha o ambiente o mais fiel e limpo possível, removendo apenas distrações visuais, postes excessivos, placas e faixas comerciais.';
  if (params.presetId === 'neutral_yard') {
    sceneDirective =
      'Posicione o caminhão em um pátio externo neutro e amplo de concreto/asfalto liso, cercado apenas por vegetação natural distante e céu limpo em luz natural equilibrada, sem prédios de loja, sem letreiros e sem bandeiras.';
  } else if (params.presetId === 'showroom_pro') {
    sceneDirective =
      'Apresente o caminhão em um showroom automotivo minimalista e neutro, com piso uniforme de cimento queimado e iluminação comercial difusa de catálogo oficial, sem nenhum texto, logotipo ou banner no fundo.';
  } else if (params.presetId === 'golden_highway') {
    sceneDirective =
      'Posicione o caminhão estacionado em acostamento asfaltado amplo e limpo de rodovia brasileira durante a luz dourada suave do fim de tarde, sem tráfego, sem placas comerciais e sem postes distraindo.';
  }

  const customClean = sanitizeShortText(params.customInstruction, 320);

  return [
    `Edição fotográfica comercial realista de alta resolução para este ${vehicleDesc}.`,
    'REGRA PRINCIPAL: Preserve fielmente a cabine, cor da pintura, faróis, grade, configuração real de eixos/rodas, carroceria/implemento e proporções exatas do veículo na foto original enviada.',
    ...cleanupDirectives,
    sceneDirective,
    customClean ? `Instrução adicional do anunciante: ${customClean}.` : '',
    'Não adicione textos sobrepostos, marcas d’água, selos ou placas fictícias.',
  ]
    .filter(Boolean)
    .join(' ');
}
