import type { TruckItem, UserProfile, UserRole } from '../types';
import { sanitizeSlug } from './truckDatasheet';

export const SHORT_LEGAL_DISCLAIMER =
  'Este documento é apenas uma ferramenta de registro fotográfico para fins de divulgação e não constitui uma vistoria veicular oficial ou laudo de inspeção cautelar.';

export const MANDATORY_INSPECTION_DISCLAIMER =
  'Aviso legal: Este documento é apenas uma ferramenta de registro fotográfico para fins de divulgação e não constitui uma vistoria veicular oficial ou laudo de inspeção cautelar. Também não substitui perícia mecânica nem consulta documental (não verifica RENAVAM, chassi, gravames, débitos, sinistros ou histórico de leilão). Recomenda-se ao comprador realizar conferência presencial, inspeção mecânica independente e consulta nos órgãos oficiais antes de concluir a negociação.';

export type FieldProvenance =
  | 'importado_anuncio'
  | 'manual'
  | 'sugerido_ia'
  | 'confirmado_responsavel';

export type InspectionCondition =
  | 'bom'
  | 'regular'
  | 'ruim'
  | 'nao_verificado'
  | 'nao_aplicavel';

export type DocumentVerificationStatus =
  | 'apresentado'
  | 'conferido_visualmente'
  | 'consultado_fonte_externa'
  | 'nao_consultado'
  | 'nao_aplicavel';

export type AxleConfigType = '4x2' | '6x2' | '6x4' | '8x2' | '8x4' | 'outros';

export type TireConditionType = 'bom' | 'regular' | 'ruim' | 'nao_verificado';
export type TireOriginType = 'novo' | 'usado' | 'recapado' | 'nao_informado';

export type ImplementCategoryType =
  | 'nenhum'
  | 'basculante'
  | 'graneleira'
  | 'sider'
  | 'bau'
  | 'tanque'
  | 'prancha'
  | 'plataforma'
  | 'outros';

export type InspectionPhotoCategory =
  | 'frente'
  | 'traseira'
  | 'lateral_esquerda'
  | 'lateral_direita'
  | 'cabine'
  | 'painel'
  | 'motor'
  | 'chassi'
  | 'pneus'
  | 'implemento'
  | 'mecanica';

export type AiSuggestionDecision = 'pendente' | 'aceita' | 'editada' | 'rejeitada';

export interface ImportedListingSnapshot {
  anuncioId: string;
  titulo: string;
  marca: string;
  modelo: string;
  versao: string;
  anoFabricacao: string;
  anoModelo: string;
  placa: string;
  quilometragem: number | null;
  potencia: string;
  motor: string;
  cambio: string;
  tracao: string;
  configuracaoEixos: string;
  pbt: string;
  cmt: string;
  carroceria: string;
  tipoImplemento: string;
  capacidade: string;
  descricaoComercial: string;
  precoAnunciado: number | null;
  cidadeEstado: string;
  proprietarioNome: string;
  revendaNome: string;
  revendaTelefone: string;
  revendaCidadeEstado: string;
  importedAtIso: string;
}

export interface InspectionIdentification {
  marca: string;
  modelo: string;
  versao: string;
  anoFabricacao: string;
  anoModelo: string;
  placa: string;
  renavam: string;
  chassi: string;
  quilometragemIndicada: string;
  numeroMotor: string;
  potencia: string;
  motor: string;
  cambio: string;
  tracao: string;
  pbt: string;
  cmt: string;
  carroceria: string;
  capacidade: string;
  precoAnunciado: number | null;
  proprietarioIdentificacao: string;
  revendaResponsavel: string;
  revendaTelefone: string;
  dataInspecao: string; // YYYY-MM-DD
  localInspecao: string;
  responsavelPreenchimento: string;
  fieldOrigins: Record<string, FieldProvenance>;
}

export interface ChecklistItemRecord {
  id: string;
  label: string;
  status: InspectionCondition;
  observacao: string;
  observacaoOriginal?: string;
  origin: FieldProvenance;
  photoIds: string[];
}

export interface TireInspectionRecord {
  id: string;
  posicao: string;
  marca: string;
  medida: string;
  sulcoMm: string;
  condicao: TireConditionType;
  tipoVida: TireOriginType;
  estadoRoda: string;
  necessitaSubstituicao: 'sim' | 'nao' | 'nao_verificado';
  observacoes: string;
}

export interface TiresAndAxlesSection {
  configuracao: AxleConfigType;
  configuracaoCustom: string;
  pneus: TireInspectionRecord[];
  observacoesGerais: string;
}

export interface ImplementInspectionSection {
  categoria: ImplementCategoryType;
  fabricante: string;
  modelo: string;
  ano: string;
  quantidadeEixos: string;
  tara: string;
  lotacao: string;
  capacidadeVolumetrica: string;
  estadoEstrutural: InspectionCondition;
  sistemaHidraulico: InspectionCondition;
  sistemaFreios: InspectionCondition;
  suspensao: InspectionCondition;
  assoalho: InspectionCondition;
  laterais: InspectionCondition;
  portas: InspectionCondition;
  acoplamento: InspectionCondition;
  observacoes: string;
}

export interface DocumentationCheckItem {
  id: string;
  label: string;
  status: DocumentVerificationStatus;
  fonteConsulta: string;
  dataConsulta: string;
  protocolo: string;
  observacao: string;
}

export interface InspectionPhotoRecord {
  id: string;
  url: string;
  categoria: InspectionPhotoCategory;
  legenda: string;
  origem: 'anuncio' | 'complementar';
  incluirNoLaudo: boolean;
}

export interface InspectionConclusionSection {
  pontosPositivos: string;
  problemasIdentificados: string;
  itensReparo: string;
  itensNaoVerificadosResumo: string;
  observacoesGerais: string;
  conclusaoComercial: string;
  conclusaoOrigin: FieldProvenance;
}

export interface InspectionAiSuggestion {
  id: string;
  targetSection:
    | 'mecanica'
    | 'cabine'
    | 'implemento'
    | 'resumo'
    | 'conclusao'
    | 'pontos_positivos'
    | 'problemas'
    | 'reparos'
    | 'observacoes_gerais';
  targetItemId?: string;
  label: string;
  originalText: string;
  suggestedText: string;
  rationale?: string;
  decision: AiSuggestionDecision;
  editedText?: string;
  decidedAtIso?: string;
}

export interface InspectionPhotoAiObservation {
  photoId: string;
  categoria?: InspectionPhotoCategory;
  visualNote: string;
}

export interface InspectionAiChecklistUpdate {
  section: 'mecanica' | 'cabine';
  itemId: string;
  label: string;
  suggestedStatus: InspectionCondition;
  observation: string;
}

export interface InspectionAiReviewPacket {
  generatedAtIso: string;
  model: string;
  analyzedPhotoCount?: number;
  missingFields: string[];
  contradictions: string[];
  followUpQuestions: string[];
  summaryText: string;
  pontosPositivosSugeridos?: string;
  pontosAtencaoSugeridos?: string;
  conclusaoSugerida?: string;
  photoObservations?: InspectionPhotoAiObservation[];
  checklistUpdates?: InspectionAiChecklistUpdate[];
  suggestions: InspectionAiSuggestion[];
}

export interface InspectionVersionSnapshot {
  versao: number;
  codigoDocumento: string;
  emitidoEmIso: string;
  emitidoPorUserId: string;
  emitidoPorNome: string;
  resumoContagem: {
    bom: number;
    regular: number;
    ruim: number;
    naoVerificado: number;
    naoAplicavel: number;
  };
  pdfFilename: string;
  summaryPdfFilename?: string;
}

export interface InspectionAuditEntry {
  atIso: string;
  actorUserId: string;
  actorRole: UserRole;
  action: 'criado' | 'atualizado' | 'ia_consultada' | 'sugestao_revisada' | 'versao_emitida';
  detail: string;
}

export interface CommercialInspectionReport {
  id: string;
  codigoDocumento: string;
  anuncioId: string;
  userId: string;
  revendaId: string | null;
  status: 'rascunho' | 'emitido' | 'arquivado';
  versaoAtual: number;
  dadosImportados: ImportedListingSnapshot;
  identificacao: InspectionIdentification;
  inspecaoMecanica: ChecklistItemRecord[];
  cabineEstrutura: ChecklistItemRecord[];
  pneusEixos: TiresAndAxlesSection;
  implemento: ImplementInspectionSection;
  documentacao: DocumentationCheckItem[];
  fotografias: InspectionPhotoRecord[];
  observacoesOriginais: Record<string, string>;
  aiReview: InspectionAiReviewPacket | null;
  conclusao: InspectionConclusionSection;
  historicoVersoes: InspectionVersionSnapshot[];
  auditLog: InspectionAuditEntry[];
  pdfMetadata?: {
    lastFilename: string;
    lastGeneratedAtIso: string;
    lastSummaryFilename?: string;
  };
  planoOrigem: 'gratuito' | 'pro' | 'admin';
  lgpdRetencaoAteIso: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface InspectionPlanPolicy {
  tier: 'gratuito' | 'pro' | 'admin';
  tierLabel: string;
  monthlyLimit: number | null; // null = unlimited
  customBrandingAllowed: boolean;
  fullAiAssistantAllowed: boolean;
  note: string;
}

export const MECHANICAL_CHECKLIST_TEMPLATE: ReadonlyArray<{ id: string; label: string }> = [
  { id: 'motor', label: 'Motor' },
  { id: 'cambio', label: 'Câmbio' },
  { id: 'embreagem', label: 'Embreagem' },
  { id: 'diferencial', label: 'Diferencial' },
  { id: 'cardan_cruzetas', label: 'Cardan e cruzetas' },
  { id: 'arrefecimento', label: 'Sistema de arrefecimento' },
  { id: 'direcao', label: 'Direção' },
  { id: 'freios', label: 'Freios' },
  { id: 'pneumatico', label: 'Sistema pneumático' },
  { id: 'suspensao_dianteira', label: 'Suspensão dianteira' },
  { id: 'suspensao_traseira', label: 'Suspensão traseira' },
  { id: 'eletrico', label: 'Sistema elétrico' },
  { id: 'painel_instrumentos', label: 'Painel e instrumentos' },
];

export const CABIN_STRUCTURE_TEMPLATE: ReadonlyArray<{ id: string; label: string }> = [
  { id: 'conservacao_cabine', label: 'Conservação da cabine' },
  { id: 'bancos', label: 'Bancos' },
  { id: 'painel_cabine', label: 'Painel' },
  { id: 'vidros', label: 'Vidros' },
  { id: 'retrovisores', label: 'Retrovisores' },
  { id: 'portas', label: 'Portas' },
  { id: 'ar_condicionado', label: 'Ar-condicionado' },
  { id: 'iluminacao', label: 'Iluminação' },
  { id: 'pintura', label: 'Pintura' },
  { id: 'longarinas', label: 'Longarinas' },
  { id: 'estrutura_aparente', label: 'Estrutura aparente' },
  { id: 'sinais_reparos', label: 'Sinais aparentes de reparos' },
];

export const DOCUMENTATION_CHECKLIST_TEMPLATE: ReadonlyArray<{ id: string; label: string }> = [
  { id: 'crlv_e', label: 'CRLV-e apresentado' },
  { id: 'placa_conferida', label: 'Placa conferida' },
  { id: 'chassi_conferido', label: 'Chassi conferido visualmente' },
  { id: 'renavam_informado', label: 'RENAVAM informado' },
  { id: 'atpv_e', label: 'ATPV-e' },
  { id: 'gravame', label: 'Gravame' },
  { id: 'debitos', label: 'Débitos (IPVA / multas / licenciamento)' },
  { id: 'restricoes', label: 'Restrições administrativas ou judiciais' },
  { id: 'rntrc', label: 'RNTRC (quando aplicável)' },
  { id: 'cronotacografo', label: 'Cronotacógrafo (quando aplicável)' },
];

export const PHOTO_CATEGORY_LABELS: Record<InspectionPhotoCategory, string> = {
  frente: 'Frente',
  traseira: 'Traseira',
  lateral_esquerda: 'Lateral esquerda',
  lateral_direita: 'Lateral direita',
  cabine: 'Cabine',
  painel: 'Painel',
  motor: 'Motor',
  chassi: 'Chassi',
  pneus: 'Pneus',
  implemento: 'Implemento',
  mecanica: 'Mecânica',
};

export const CONDITION_LABELS: Record<InspectionCondition, string> = {
  bom: 'Bom',
  regular: 'Regular',
  ruim: 'Ruim',
  nao_verificado: 'Não verificado',
  nao_aplicavel: 'Não aplicável',
};

export const DOC_STATUS_LABELS: Record<DocumentVerificationStatus, string> = {
  apresentado: 'Apresentado',
  conferido_visualmente: 'Conferido visualmente',
  consultado_fonte_externa: 'Consultado em fonte externa',
  nao_consultado: 'Não consultado',
  nao_aplicavel: 'Não aplicável',
};

export const PROVENANCE_LABELS: Record<FieldProvenance, string> = {
  importado_anuncio: 'Importado do anúncio',
  manual: 'Preenchido manualmente',
  sugerido_ia: 'Sugerido pela IA',
  confirmado_responsavel: 'Revisado e confirmado',
};

export const IMPLEMENT_CATEGORY_LABELS: Record<ImplementCategoryType, string> = {
  nenhum: 'Sem implemento / Cavalo mecânico',
  basculante: 'Basculante / Caçamba',
  graneleira: 'Graneleira / Carga Seca',
  sider: 'Sider',
  bau: 'Baú (Seco / Frigorífico)',
  tanque: 'Tanque',
  prancha: 'Prancha / Carrega Tudo',
  plataforma: 'Plataforma / Guincho',
  outros: 'Outros implementos',
};

export const IMPLEMENT_RELEVANT_FIELDS: Record<
  ImplementCategoryType,
  Array<
    | 'capacidadeVolumetrica'
    | 'sistemaHidraulico'
    | 'sistemaFreios'
    | 'suspensao'
    | 'assoalho'
    | 'laterais'
    | 'portas'
    | 'acoplamento'
  >
> = {
  nenhum: [],
  basculante: [
    'capacidadeVolumetrica',
    'sistemaHidraulico',
    'sistemaFreios',
    'suspensao',
    'assoalho',
    'laterais',
    'portas',
    'acoplamento',
  ],
  graneleira: [
    'capacidadeVolumetrica',
    'sistemaFreios',
    'suspensao',
    'assoalho',
    'laterais',
    'portas',
    'acoplamento',
  ],
  sider: [
    'capacidadeVolumetrica',
    'sistemaFreios',
    'suspensao',
    'assoalho',
    'laterais',
    'portas',
    'acoplamento',
  ],
  bau: [
    'capacidadeVolumetrica',
    'sistemaFreios',
    'suspensao',
    'assoalho',
    'laterais',
    'portas',
    'acoplamento',
  ],
  tanque: [
    'capacidadeVolumetrica',
    'sistemaHidraulico',
    'sistemaFreios',
    'suspensao',
    'acoplamento',
  ],
  prancha: ['sistemaHidraulico', 'sistemaFreios', 'suspensao', 'assoalho', 'acoplamento'],
  plataforma: ['sistemaHidraulico', 'assoalho', 'acoplamento'],
  outros: [
    'capacidadeVolumetrica',
    'sistemaHidraulico',
    'sistemaFreios',
    'suspensao',
    'assoalho',
    'laterais',
    'portas',
    'acoplamento',
  ],
};

export function inferAxleConfigFromTracao(tracao?: string): AxleConfigType {
  const clean = (tracao || '').trim().toLowerCase();
  if (clean.includes('8x4')) return '8x4';
  if (clean.includes('8x2') || clean.includes('bitruck')) return '8x2';
  if (clean.includes('6x4')) return '6x4';
  if (clean.includes('6x2') || clean.includes('truck')) return '6x2';
  if (clean.includes('4x2') || clean.includes('toco') || clean.includes('3/4')) return '4x2';
  return '6x2';
}

export function inferImplementCategoryFromTruck(truck: TruckItem): ImplementCategoryType {
  const haystack = `${truck.carroceria || ''} ${truck.titulo || ''} ${truck.perfil || ''}`.toLowerCase();
  if (haystack.includes('cavalo')) return 'nenhum';
  if (haystack.includes('bascul') || haystack.includes('caçamba') || haystack.includes('cacamba')) {
    return 'basculante';
  }
  if (haystack.includes('granel') || haystack.includes('carga seca')) return 'graneleira';
  if (haystack.includes('sider')) return 'sider';
  if (haystack.includes('baú') || haystack.includes('bau') || haystack.includes('frigor')) {
    return 'bau';
  }
  if (haystack.includes('tanque') || haystack.includes('pipa') || haystack.includes('combust')) {
    return 'tanque';
  }
  if (haystack.includes('prancha') || haystack.includes('carrega tudo')) return 'prancha';
  if (haystack.includes('plataforma') || haystack.includes('guincho') || haystack.includes('munck')) {
    return 'plataforma';
  }
  if (truck.carroceria && truck.carroceria.trim()) return 'outros';
  return 'nenhum';
}

export function getTirePositionsForAxleConfig(config: AxleConfigType): string[] {
  switch (config) {
    case '4x2':
      return [
        'Dianteiro Esquerdo (1º eixo)',
        'Dianteiro Direito (1º eixo)',
        'Tração Esquerdo Externo (2º eixo)',
        'Tração Esquerdo Interno (2º eixo)',
        'Tração Direito Interno (2º eixo)',
        'Tração Direito Externo (2º eixo)',
      ];
    case '6x2':
      return [
        'Dianteiro Esquerdo (1º eixo)',
        'Dianteiro Direito (1º eixo)',
        'Tração Esquerdo Externo (2º eixo)',
        'Tração Esquerdo Interno (2º eixo)',
        'Tração Direito Interno (2º eixo)',
        'Tração Direito Externo (2º eixo)',
        'Truck Esquerdo Externo (3º eixo)',
        'Truck Esquerdo Interno (3º eixo)',
        'Truck Direito Interno (3º eixo)',
        'Truck Direito Externo (3º eixo)',
      ];
    case '6x4':
      return [
        'Dianteiro Esquerdo (1º eixo)',
        'Dianteiro Direito (1º eixo)',
        '1ª Tração Esquerdo Externo (2º eixo)',
        '1ª Tração Esquerdo Interno (2º eixo)',
        '1ª Tração Direito Interno (2º eixo)',
        '1ª Tração Direito Externo (2º eixo)',
        '2ª Tração Esquerdo Externo (3º eixo)',
        '2ª Tração Esquerdo Interno (3º eixo)',
        '2ª Tração Direito Interno (3º eixo)',
        '2ª Tração Direito Externo (3º eixo)',
      ];
    case '8x2':
      return [
        '1º Direcional Esquerdo',
        '1º Direcional Direito',
        '2º Direcional Esquerdo',
        '2º Direcional Direito',
        'Tração Esquerdo (3º eixo - par)',
        'Tração Direito (3º eixo - par)',
        'Truck Esquerdo (4º eixo - par)',
        'Truck Direito (4º eixo - par)',
      ];
    case '8x4':
      return [
        '1º Direcional Esquerdo',
        '1º Direcional Direito',
        '2º Direcional Esquerdo',
        '2º Direcional Direito',
        '1ª Tração Esquerdo (3º eixo - par)',
        '1ª Tração Direito (3º eixo - par)',
        '2ª Tração Esquerdo (4º eixo - par)',
        '2ª Tração Direito (4º eixo - par)',
      ];
    default:
      return [
        '1º Eixo Esquerdo',
        '1º Eixo Direito',
        '2º Eixo Esquerdo',
        '2º Eixo Direito',
      ];
  }
}

export function createTiresForAxleConfig(config: AxleConfigType): TireInspectionRecord[] {
  return getTirePositionsForAxleConfig(config).map((posicao, index) => ({
    id: `tire-${config}-${index + 1}`,
    posicao,
    marca: '',
    medida: '',
    sulcoMm: '',
    condicao: 'nao_verificado',
    tipoVida: 'nao_informado',
    estadoRoda: '',
    necessitaSubstituicao: 'nao_verificado',
    observacoes: '',
  }));
}

export function buildInspectionDocumentCode(anuncioId: string, now = new Date()): string {
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const cleanSuffix = anuncioId.replace(/[^a-zA-Z0-9]/g, '').slice(-4).toUpperCase() || '0001';
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `LIC-${yyyy}${mm}${dd}-${cleanSuffix}-${rand}`;
}

export function extractPotentialPowerFromMotor(motor?: string): string {
  const m = (motor || '').match(/\b(\d{2,3}\s*(?:cv|hp|kW))\b/i);
  return m ? m[1].trim() : '';
}

export function extractPotentialPlateFromText(text?: string): string {
  const clean = (text || '').toUpperCase();
  const match = clean.match(/\b([A-Z]{3}-?[0-9][A-Z0-9][0-9]{2})\b/);
  return match ? match[1].replace('-', '') : '';
}

export function importTruckIntoInspectionDraft(
  truck: TruckItem,
  options?: {
    actorUser?: UserProfile | null;
    sellerProfile?: UserProfile | null;
    isVipPro?: boolean;
  }
): CommercialInspectionReport {
  const now = new Date();
  const nowIso = now.toISOString();
  const todayDate = nowIso.slice(0, 10);
  const retentionDate = new Date(now);
  retentionDate.setFullYear(retentionDate.getFullYear() + 2);

  const actor = options?.actorUser || null;
  const seller = options?.sellerProfile || null;
  const cidadeEstado = [truck.cidade, truck.estado].filter(Boolean).join(' - ');
  const revendaNome = seller?.empresa_nome?.trim() || actor?.empresa_nome?.trim() || '';
  const proprietarioNome = seller?.nome?.trim() || actor?.nome?.trim() || '';
  const revendaTelefone =
    seller?.whatsapp || seller?.telefone || truck.whatsapp || truck.telefone || '';
  const potencia = extractPotentialPowerFromMotor(truck.motor);
  const axleConfig = inferAxleConfigFromTracao(truck.tracao);
  const implementCat = inferImplementCategoryFromTruck(truck);
  const kmValue =
    typeof truck.quilometragem === 'number' && Number.isFinite(truck.quilometragem) && truck.quilometragem > 0
      ? truck.quilometragem
      : null;
  const precoValue =
    typeof truck.preco === 'number' && Number.isFinite(truck.preco) && truck.preco > 0
      ? truck.preco
      : null;

  const importedSnapshot: ImportedListingSnapshot = {
    anuncioId: truck.id,
    titulo: truck.titulo || '',
    marca: truck.marca || '',
    modelo: truck.modelo || '',
    versao: '',
    anoFabricacao: truck.ano_fabricacao ? String(truck.ano_fabricacao) : '',
    anoModelo: truck.ano_modelo ? String(truck.ano_modelo) : '',
    placa: '',
    quilometragem: kmValue,
    potencia,
    motor: truck.motor || '',
    cambio: truck.cambio || '',
    tracao: truck.tracao || '',
    configuracaoEixos: truck.tracao || '',
    pbt: '',
    cmt: '',
    carroceria: truck.carroceria || '',
    tipoImplemento: implementCat !== 'nenhum' ? IMPLEMENT_CATEGORY_LABELS[implementCat] : '',
    capacidade: '',
    descricaoComercial: truck.descricao || '',
    precoAnunciado: precoValue,
    cidadeEstado,
    proprietarioNome,
    revendaNome,
    revendaTelefone,
    revendaCidadeEstado:
      seller?.cidade && seller?.estado ? `${seller.cidade} - ${seller.estado}` : cidadeEstado,
    importedAtIso: nowIso,
  };

  const fieldOrigins: Record<string, FieldProvenance> = {};
  const markIfPresent = (field: string, value: string | number | null | undefined) => {
    const hasVal =
      typeof value === 'number' ? Number.isFinite(value) && value > 0 : Boolean(String(value || '').trim());
    fieldOrigins[field] = hasVal ? 'importado_anuncio' : 'manual';
  };

  markIfPresent('marca', importedSnapshot.marca);
  markIfPresent('modelo', importedSnapshot.modelo);
  markIfPresent('versao', importedSnapshot.versao);
  markIfPresent('anoFabricacao', importedSnapshot.anoFabricacao);
  markIfPresent('anoModelo', importedSnapshot.anoModelo);
  markIfPresent('placa', importedSnapshot.placa);
  markIfPresent('renavam', '');
  markIfPresent('chassi', '');
  markIfPresent('quilometragemIndicada', kmValue);
  markIfPresent('numeroMotor', '');
  markIfPresent('potencia', potencia);
  markIfPresent('motor', importedSnapshot.motor);
  markIfPresent('cambio', importedSnapshot.cambio);
  markIfPresent('tracao', importedSnapshot.tracao);
  markIfPresent('pbt', '');
  markIfPresent('cmt', '');
  markIfPresent('carroceria', importedSnapshot.carroceria);
  markIfPresent('capacidade', '');
  markIfPresent('precoAnunciado', precoValue);
  markIfPresent('proprietarioIdentificacao', proprietarioNome);
  markIfPresent('revendaResponsavel', revendaNome);
  markIfPresent('localInspecao', cidadeEstado);

  const defaultPhotoCategories: InspectionPhotoCategory[] = [
    'frente',
    'lateral_esquerda',
    'lateral_direita',
    'traseira',
    'cabine',
    'painel',
    'motor',
    'pneus',
    'implemento',
    'chassi',
  ];

  const orderedImages = [...(truck.imagens || [])].sort((a, b) => {
    if (a.principal && !b.principal) return -1;
    if (!a.principal && b.principal) return 1;
    return (a.ordem || 0) - (b.ordem || 0);
  });

  const fotografias: InspectionPhotoRecord[] = orderedImages
    .filter((img) => Boolean(img?.image_url))
    .slice(0, 12)
    .map((img, idx) => ({
      id: `photo-listing-${img.id || idx + 1}`,
      url: img.image_url,
      categoria: defaultPhotoCategories[idx % defaultPhotoCategories.length],
      legenda: idx === 0 ? 'Foto principal importada do anúncio' : `Foto ${idx + 1} do anúncio`,
      origem: 'anuncio',
      incluirNoLaudo: idx < 6,
    }));

  const tier: 'gratuito' | 'pro' | 'admin' =
    actor?.role === 'admin'
      ? 'admin'
      : options?.isVipPro || actor?.role === 'revenda'
        ? 'pro'
        : 'gratuito';

  return {
    id: `insp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    codigoDocumento: buildInspectionDocumentCode(truck.id, now),
    anuncioId: truck.id,
    userId: actor?.id || truck.user_id || '',
    revendaId: truck.revenda_id || (actor?.role === 'revenda' ? actor.id : null),
    status: 'rascunho',
    versaoAtual: 1,
    dadosImportados: importedSnapshot,
    identificacao: {
      marca: importedSnapshot.marca,
      modelo: importedSnapshot.modelo,
      versao: '',
      anoFabricacao: importedSnapshot.anoFabricacao,
      anoModelo: importedSnapshot.anoModelo,
      placa: '',
      renavam: '',
      chassi: '',
      quilometragemIndicada: kmValue !== null ? String(kmValue) : '',
      numeroMotor: '',
      potencia,
      motor: importedSnapshot.motor,
      cambio: importedSnapshot.cambio,
      tracao: importedSnapshot.tracao,
      pbt: '',
      cmt: '',
      carroceria: importedSnapshot.carroceria,
      capacidade: '',
      precoAnunciado: precoValue,
      proprietarioIdentificacao: proprietarioNome,
      revendaResponsavel: revendaNome || proprietarioNome,
      revendaTelefone,
      dataInspecao: todayDate,
      localInspecao: cidadeEstado,
      responsavelPreenchimento: actor?.nome || proprietarioNome || '',
      fieldOrigins,
    },
    inspecaoMecanica: MECHANICAL_CHECKLIST_TEMPLATE.map((item) => ({
      id: item.id,
      label: item.label,
      status: 'nao_verificado',
      observacao: '',
      origin: 'manual',
      photoIds: [],
    })),
    cabineEstrutura: CABIN_STRUCTURE_TEMPLATE.map((item) => ({
      id: item.id,
      label: item.label,
      status: 'nao_verificado',
      observacao: '',
      origin: 'manual',
      photoIds: [],
    })),
    pneusEixos: {
      configuracao: axleConfig,
      configuracaoCustom: '',
      pneus: createTiresForAxleConfig(axleConfig),
      observacoesGerais: '',
    },
    implemento: {
      categoria: implementCat,
      fabricante: '',
      modelo: '',
      ano: '',
      quantidadeEixos: '',
      tara: '',
      lotacao: '',
      capacidadeVolumetrica: '',
      estadoEstrutural: implementCat === 'nenhum' ? 'nao_aplicavel' : 'nao_verificado',
      sistemaHidraulico: implementCat === 'nenhum' ? 'nao_aplicavel' : 'nao_verificado',
      sistemaFreios: implementCat === 'nenhum' ? 'nao_aplicavel' : 'nao_verificado',
      suspensao: implementCat === 'nenhum' ? 'nao_aplicavel' : 'nao_verificado',
      assoalho: implementCat === 'nenhum' ? 'nao_aplicavel' : 'nao_verificado',
      laterais: implementCat === 'nenhum' ? 'nao_aplicavel' : 'nao_verificado',
      portas: implementCat === 'nenhum' ? 'nao_aplicavel' : 'nao_verificado',
      acoplamento: implementCat === 'nenhum' ? 'nao_aplicavel' : 'nao_verificado',
      observacoes: '',
    },
    documentacao: DOCUMENTATION_CHECKLIST_TEMPLATE.map((item) => ({
      id: item.id,
      label: item.label,
      status: 'nao_consultado',
      fonteConsulta: '',
      dataConsulta: '',
      protocolo: '',
      observacao: '',
    })),
    fotografias,
    observacoesOriginais: {},
    aiReview: null,
    conclusao: {
      pontosPositivos: '',
      problemasIdentificados: '',
      itensReparo: '',
      itensNaoVerificadosResumo: '',
      observacoesGerais: '',
      conclusaoComercial: '',
      conclusaoOrigin: 'manual',
    },
    historicoVersoes: [],
    auditLog: [],
    planoOrigem: tier,
    lgpdRetencaoAteIso: retentionDate.toISOString(),
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
  };
}

export function detectMissingInspectionFields(report: CommercialInspectionReport): string[] {
  const missing: string[] = [];
  const id = report.identificacao;
  if (!id.marca.trim()) missing.push('Marca do veículo');
  if (!id.modelo.trim()) missing.push('Modelo do veículo');
  if (!id.anoFabricacao.trim() && !id.anoModelo.trim()) missing.push('Ano de fabricação/modelo');
  if (!id.placa.trim()) missing.push('Placa do veículo (opcional)');
  if (!id.quilometragemIndicada.trim()) missing.push('Quilometragem indicada');
  if (!id.dataInspecao.trim()) missing.push('Data da conferência');
  if (!id.localInspecao.trim()) missing.push('Local');
  if (!id.responsavelPreenchimento.trim()) missing.push('Responsável pelo preenchimento');

  const mechChecked = report.inspecaoMecanica.filter((i) => i.status !== 'nao_verificado').length;
  if (mechChecked === 0) missing.push('Checklist mecânico (nenhum item marcado)');

  const cabinChecked = report.cabineEstrutura.filter((i) => i.status !== 'nao_verificado').length;
  if (cabinChecked === 0) missing.push('Checklist de cabine e estrutura (nenhum item marcado)');

  if (!report.conclusao.conclusaoComercial.trim()) missing.push('Conclusão comercial');

  return missing;
}

export function computeInspectionMetrics(report: CommercialInspectionReport) {
  const allChecklist = [...report.inspecaoMecanica, ...report.cabineEstrutura];
  let bom = 0;
  let regular = 0;
  let ruim = 0;
  let naoVerificado = 0;
  let naoAplicavel = 0;

  for (const item of allChecklist) {
    if (item.status === 'bom') bom += 1;
    else if (item.status === 'regular') regular += 1;
    else if (item.status === 'ruim') ruim += 1;
    else if (item.status === 'nao_aplicavel') naoAplicavel += 1;
    else naoVerificado += 1;
  }

  const totalChecklist = allChecklist.length;
  const evaluatedChecklist = totalChecklist - naoVerificado;

  const idFields = [
    report.identificacao.marca,
    report.identificacao.modelo,
    report.identificacao.anoModelo || report.identificacao.anoFabricacao,
    report.identificacao.quilometragemIndicada,
    report.identificacao.dataInspecao,
    report.identificacao.localInspecao,
    report.identificacao.responsavelPreenchimento,
  ];
  const idFilled = idFields.filter((v) => Boolean(String(v || '').trim())).length;

  const docsEvaluated = 0;
  const tiresEvaluated = report.pneusEixos.pneus.filter(
    (p) => p.condicao !== 'nao_verificado' || Boolean(p.sulcoMm.trim())
  ).length;
  const selectedPhotos = report.fotografias.filter((p) => p.incluirNoLaudo).length;
  const hasConclusion = Boolean(report.conclusao.conclusaoComercial.trim());

  const weightTotal = 100;
  const score =
    (idFilled / idFields.length) * 30 +
    (totalChecklist > 0 ? (evaluatedChecklist / totalChecklist) * 45 : 0) +
    (report.pneusEixos.pneus.length > 0
      ? (tiresEvaluated / report.pneusEixos.pneus.length) * 10
      : 10) +
    (selectedPhotos > 0 ? 5 : 0) +
    (hasConclusion ? 10 : 0);

  const progressPercent = Math.min(weightTotal, Math.round(score));

  const unverifiedItems: string[] = [
    ...report.inspecaoMecanica
      .filter((i) => i.status === 'nao_verificado')
      .map((i) => `Mecânica: ${i.label}`),
    ...report.cabineEstrutura
      .filter((i) => i.status === 'nao_verificado')
      .map((i) => `Cabine/Estrutura: ${i.label}`),
  ];

  return {
    bom,
    regular,
    ruim,
    naoVerificado,
    naoAplicavel,
    evaluatedChecklist,
    totalChecklist,
    docsEvaluated,
    tiresEvaluated,
    selectedPhotos,
    progressPercent,
    unverifiedItems,
  };
}

export function sanitizeInspectionText(value: unknown, maxLen = 1200): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen);
}

export function isAllowedInspectionPhotoUrl(url: unknown): boolean {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > 4_000_000) return false;
  if (trimmed.startsWith('/')) {
    return !trimmed.startsWith('//') && !trimmed.includes('..');
  }
  if (/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=\s]+$/i.test(trimmed)) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function validateInspectionReportForEmission(
  report: CommercialInspectionReport
): { ok: true } | { ok: false; error: string } {
  if (!report.anuncioId || !report.anuncioId.trim()) {
    return { ok: false, error: 'O dossiê visual deve estar vinculado a um anúncio existente.' };
  }
  if (!report.identificacao.marca.trim() || !report.identificacao.modelo.trim()) {
    return { ok: false, error: 'Informe a marca e o modelo do veículo antes de gerar o PDF.' };
  }
  if (!report.identificacao.dataInspecao.trim()) {
    return { ok: false, error: 'Informe a data na aba de dados do veículo.' };
  }
  if (!report.identificacao.responsavelPreenchimento.trim()) {
    return {
      ok: false,
      error: 'Informe o nome do responsável pelo preenchimento.',
    };
  }
  for (const photo of report.fotografias) {
    if (!isAllowedInspectionPhotoUrl(photo.url)) {
      return {
        ok: false,
        error: 'Uma das fotografias anexadas possui formato ou URL não permitido.',
      };
    }
  }
  return { ok: true };
}

export function buildInspectionPdfFilename(
  report: CommercialInspectionReport,
  mode: 'completo' | 'resumo' = 'completo'
): string {
  const vehicleSlug =
    sanitizeSlug(
      `${report.identificacao.marca}-${report.identificacao.modelo}-${report.identificacao.placa || report.codigoDocumento}`
    ) || 'veiculo';
  const suffix = mode === 'resumo' ? 'resumo-whatsapp' : `v${report.versaoAtual}`;
  return `dossie-visual-${vehicleSlug}-${suffix}.pdf`;
}

export function buildInspectionWhatsappMessage(report: CommercialInspectionReport): string {
  const metrics = computeInspectionMetrics(report);
  const id = report.identificacao;
  const ano = [id.anoFabricacao, id.anoModelo].filter(Boolean).join('/');
  const lines = [
    `*DOSSIÊ VISUAL DO VEÍCULO — ${report.codigoDocumento} (v${report.versaoAtual})*`,
    `Veículo: ${id.marca} ${id.modelo}${id.versao ? ` ${id.versao}` : ''}${ano ? ` (${ano})` : ''}`,
    id.placa ? `Placa: ${id.placa.toUpperCase()}` : '',
    id.quilometragemIndicada ? `KM indicado: ${id.quilometragemIndicada} km` : '',
    id.localInspecao ? `Local/Data: ${id.localInspecao} · ${id.dataInspecao}` : '',
    `Fotos incluídas: ${metrics.selectedPhotos} · Conferência visual: ${metrics.bom} Bom · ${metrics.regular} Regular · ${metrics.ruim} Ruim`,
    report.conclusao.conclusaoComercial.trim()
      ? `Resumo comercial: ${report.conclusao.conclusaoComercial.trim().slice(0, 320)}`
      : '',
    'Segue o PDF do Dossiê Visual do Veículo (baseado nas fotos e conferência visual — não é vistoria veicular oficial, laudo cautelar nem consulta documental).',
  ].filter(Boolean);
  return lines.join('\n');
}

export function resolveInspectionPlanPolicy(
  userRole: UserRole,
  options?: { isVipPro?: boolean }
): InspectionPlanPolicy {
  if (userRole === 'admin') {
    return {
      tier: 'admin',
      tierLabel: 'Administrador (Ilimitado)',
      monthlyLimit: null,
      customBrandingAllowed: true,
      fullAiAssistantAllowed: true,
      note: 'Acesso integral aos laudos, histórico, auditoria e identidade institucional.',
    };
  }
  if (options?.isVipPro || userRole === 'revenda') {
    return {
      tier: 'pro',
      tierLabel: 'Revenda / Plano Pro',
      monthlyLimit: null,
      customBrandingAllowed: true,
      fullAiAssistantAllowed: true,
      note: 'Laudos comerciais completos, versionamento, identidade da revenda e assistente IA.',
    };
  }
  return {
    tier: 'gratuito',
    tierLabel: 'Conta Vendedor Gratuita',
    monthlyLimit: 5,
    customBrandingAllowed: false,
    fullAiAssistantAllowed: true,
    note: 'Inclui até 5 emissões mensais no modelo padrão. Planos Pro e emissão avulsa serão acoplados ao checkout real quando configurado.',
  };
}

export function canActorCreateInspectionForTruck(
  truck: Pick<TruckItem, 'user_id' | 'revenda_id'>,
  actor: { id: string; role: UserRole } | null
): boolean {
  if (!actor) return false;
  if (actor.role === 'admin') return true;
  if (actor.role !== 'vendedor' && actor.role !== 'revenda') return false;
  if (truck.user_id && truck.user_id === actor.id) return true;
  if (truck.revenda_id && truck.revenda_id === actor.id) return true;
  return false;
}

export function canActorAccessInspectionReport(
  report: Pick<CommercialInspectionReport, 'userId' | 'revendaId'>,
  actor: { id: string; role: UserRole } | null
): boolean {
  if (!actor) return false;
  if (actor.role === 'admin') return true;
  if (report.userId && report.userId === actor.id) return true;
  if (report.revendaId && report.revendaId === actor.id) return true;
  return false;
}

export function filterInspectionReportsForActor(
  reports: CommercialInspectionReport[],
  actor: { id: string; role: UserRole } | null
): CommercialInspectionReport[] {
  if (!actor) return [];
  if (actor.role === 'admin') return reports;
  return reports.filter((report) => canActorAccessInspectionReport(report, actor));
}
