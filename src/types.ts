export type UserRole = 'comprador' | 'vendedor' | 'revenda' | 'admin';
export type AccessMode = 'visitante' | UserRole;

export interface UserProfile {
  id: string;
  email: string;
  nome: string;
  telefone: string;
  whatsapp?: string;
  facebook_url?: string;
  instagram_url?: string;
  youtube_url?: string;
  tiktok_url?: string;
  linkedin_url?: string;
  empresa_nome?: string;
  empresa_url?: string;
  bio?: string;
  cidade?: string;
  estado?: string;
  role: UserRole;
  avatar_url?: string;
  google_email?: string;
  google_sub?: string;
  google_avatar_url?: string;
  google_linked_at?: string;
  ativo: boolean;
  plano_id?: string;
  plano_status?: 'ativo' | 'inativo';
  plano_expira_em?: string;
  cadastro_conferido?: boolean;
  cadastro_conferido_em?: string;
  cadastro_perfil?: 'particular' | 'proprietario' | 'revenda' | 'transportadora' | 'intermediario';
  cadastro_documento_tipo?: 'CPF' | 'CNPJ';
  cadastro_documento_mascarado?: string;
  cadastro_tipo_veiculo?: string;
  cadastro_autorizacao_anunciar?: boolean;
  cadastro_origem_fotos?: 'fotos_proprias' | 'autorizadas_proprietario' | 'banco_revenda';
  supabase_synced?: boolean;
  created_at: string;
  updated_at: string;
  ultimo_acesso?: string;
}

export type CategoriaVeiculo =
  | 'caminhoes'
  | 'carretas'
  | 'implementos'
  | 'onibus'
  | 'utilitarios'
  | 'maquinas'
  | 'agricola'
  | 'pecas';

export type StatusPublicacao = 'rascunho' | 'pendente' | 'aprovado' | 'reprovado' | 'arquivado';
export type StatusNegociacao = 'disponivel' | 'reservado' | 'vendido' | 'em_negociacao';

export type ListingReportReason =
  | 'anuncio_duplicado'
  | 'suspeita_golpe'
  | 'veiculo_vendido'
  | 'fotos_falsas'
  | 'informacoes_incorretas'
  | 'contato_invalido'
  | 'outros';

export type ListingReportStatus = 'aberta' | 'em_analise' | 'resolvida' | 'descartada';

export interface ListingReportItem {
  id: string;
  listing_id: string;
  listing_titulo: string;
  listing_owner_id?: string;
  motivo: ListingReportReason;
  observacao?: string;
  reporter_hash: string;
  reporter_user_id?: string;
  status: ListingReportStatus;
  admin_nota?: string;
  resolved_by?: string;
  resolved_at?: string;
  created_at: string;
}

export interface TruckItem {
  id: string;
  user_id: string;
  titulo: string;
  marca: string;
  modelo: string;
  ano_fabricacao: number;
  ano_modelo: number;
  preco: number;
  preco_fipe?: number;
  quilometragem: number;
  cidade: string;
  estado: string; // UF
  perfil: CategoriaVeiculo;
  carroceria?: string;
  tracao?: string;
  motor?: string;
  cambio?: string;
  combustivel?: string;
  cor?: string;
  descricao: string;
  whatsapp: string;
  telefone?: string;
  video_url?: string;
  status: string; // legacy compatibility
  status_publicacao: StatusPublicacao;
  status_negociacao: StatusNegociacao;
  vendido: boolean;
  reservado: boolean;
  destaque: boolean;
  verificado: boolean;
  abaixo_fipe: boolean;
  repasse?: boolean;
  views: number;
  visualizacoes: number;
  cliques_whatsapp: number;
  revenda_id?: string;
  motivo_reprovacao?: string;
  motivos_reprovacao?: string[];
  moderated_by?: string;
  moderated_at?: string;
  republished_at?: string;
  republish_count?: number;
  possivel_duplicado?: boolean;
  duplicado_referencia_id?: string;
  duplicado_motivo?: string;
  pausado_denuncias?: boolean;
  denuncias_count?: number;
  alerta_preco_irreal?: boolean;
  cover_quality_level?: 'excelente' | 'boa' | 'atencao' | 'critica';
  cover_quality_score?: number;
  quality_score?: number;
  quality_band?: 'excelente' | 'boa' | 'melhorias' | 'insuficiente';
  quality_suggestions?: string[];
  suspenso?: boolean;
  suspenso_motivo?: string;
  confirmado_em?: string;
  aviso_confirmacao_enviado_em?: string;
  prioridade_reduzida?: boolean;
  created_at: string;
  updated_at: string;
  published_at?: string;
  imagens: TruckImage[];
}

export type PlatformNotificationType =
  | 'novo_anuncio_admin'
  | 'correcao_anuncio'
  | 'modelo_parecido'
  | 'repasse_oportunidade'
  | 'confirmar_disponibilidade';

export interface PlatformNotificationItem {
  id: string;
  recipient_user_id: string;
  recipient_role?: UserRole;
  type: PlatformNotificationType;
  title: string;
  message: string;
  listing_id?: string;
  listing_titulo?: string;
  action_label?: string;
  action_route?: string;
  metadata?: {
    owner_user_id?: string;
    owner_name?: string;
    preco?: number;
    preco_fipe?: number;
    abaixo_fipe?: boolean;
    repasse?: boolean;
    quality_issues?: string[];
    checklist?: {
      verificar_dados: boolean;
      revisar_descricao: boolean;
      criar_artes: boolean;
      compartilhar_facebook: boolean;
    };
    email_dispatch?: {
      status: 'sent' | 'partial' | 'prepared_no_provider' | 'failed';
      eligibleCount: number;
      sentCount: number;
      failedCount: number;
      provider: 'resend' | 'none';
    };
  };
  read: boolean;
  created_at: string;
}

export interface UserAlertPreferences {
  user_id: string;
  push_enabled: boolean;
  receber_email_repasse: boolean;
  modelos_interesse: string[];
  saved_searches?: Array<{
    termo?: string;
    categoria?: string;
    marca?: string;
    estado?: string;
    maxPrice?: number;
    minYear?: number;
    abaixoFipeOnly?: boolean;
  }>;
  updated_at: string;
}

export interface TruckImage {
  id: string;
  image_url: string;
  principal: boolean;
  ordem: number;
}

export interface PartnerStore {
  id: string;
  owner_user_id?: string;
  nome: string;
  slug: string;
  logo: string;
  banner: string;
  cidade: string;
  estado: string;
  telefone: string;
  whatsapp: string;
  ativo: boolean;
  verificado: boolean;
  nota: number;
  avaliacoes_count: number;
  tipo: 'revenda' | 'parceiro' | 'concessionaria';
  origem?: 'demo' | 'cadastrada';
  created_at: string;
}

export interface PlanItem {
  id: string;
  nome: string;
  preco: number;
  duracao_dias: number;
  limite_anuncios: number;
  destaque_automatico: boolean;
  recursos: string[];
  ativo: boolean;
}

export interface SubscriptionItem {
  id: string;
  user_id: string;
  plano_id: string;
  status: 'ativa' | 'expirada' | 'cancelada' | 'pendente';
  gateway: 'pix' | 'stripe';
  data_inicio: string;
  data_fim: string;
}

export interface ChatMessage {
  id: string;
  truck_id: string;
  sender_id: string;
  receiver_id: string;
  mensagem: string;
  created_at: string;
  lida: boolean;
}

export interface AuditLog {
  id: string;
  user_id: string;
  acao: string;
  detalhes: string;
  ip?: string;
  created_at: string;
}

export interface ServerAuditEntry {
  id: string;
  created_at: string;
  actor_id: string;
  actor_email: string;
  actor_role: UserRole | string;
  acao: string;
  recurso: string;
  detalhes: string;
  source: 'server';
}

export interface SavedSearch {
  id: string;
  user_id: string;
  termo: string;
  filtros: Record<string, any>;
  created_at: string;
}

export type BroadcastChannel =
  | 'whatsapp'
  | 'email'
  | 'redes_sociais'
  | 'portal'
  | 'telegram'
  | 'linkedin'
  | 'twitter_x'
  | 'sms'
  | 'vitrine_qr'
  | 'portais_externos'
  | 'cartao_og'
  | 'trafego_pago';
export type AudienceSegment = 'todos' | 'supabase' | 'compradores' | 'vendedores' | 'revendas' | 'personalizada';

export interface BroadcastCampaign {
  id: string;
  owner_user_id?: string;
  nome: string;
  canal: BroadcastChannel;
  segmento: AudienceSegment;
  destinatarios_count: number;
  veiculos_count: number;
  veiculo_ids: string[];
  mensagem: string;
  status: 'enviada' | 'ativa' | 'agendada';
  created_at: string;
}

export interface GlobalBannerConfig {
  ativo: boolean;
  titulo: string;
  ctaTexto: string;
  ctaRota: string;
  tema: 'azul' | 'verde' | 'dourado';
  updated_at?: string;
}

export interface BankValuationLetter {
  id: string;
  protocolo: string;
  dataEmissao: string; // YYYY-MM-DD
  validadeDias: number;
  // Empresa Avaliadora
  avaliadoraNome: string;
  avaliadoraCnpj: string;
  avaliadoraEndereco: string;
  avaliadoraTelefone: string;
  avaliadoraEmail: string;
  // Banco / Destinatário
  bancoDestinatario: string;
  agenciaGerente: string;
  finalidade: string;
  // Proponente / Proprietário
  proponenteNome: string;
  proponenteDocumento: string;
  proponenteCidadeUf: string;
  // Veículo
  truckId?: string;
  marca: string;
  modelo: string;
  categoria: string;
  anoFabricacao: number;
  anoModelo: number;
  placa: string;
  renavam: string;
  chassi: string;
  cor: string;
  combustivel: string;
  quilometragem: number;
  tracao: string;
  cambio: string;
  carroceria: string;
  // Vistoria técnica
  estadoGeral: 'Excelente' | 'Ótimo' | 'Bom' | 'Regular';
  motorCambio: string;
  cabinePintura: string;
  chassiEstrutura: string;
  pneusEstado: string;
  documentacaoStatus: string;
  historicoSinistro: string;
  // Avaliação Econômica
  codigoFipe: string;
  valorFipe: number;
  valorMercado: number;
  percentualLiquidacao: number;
  observacoesTecnicas: string;
  // Responsável Técnico
  responsavelNome: string;
  responsavelCargo: string;
  responsavelRegistro: string;
  localEmissao: string;
  incluirFoto: boolean;
  fotoUrl?: string;
  created_at: string;
}

export type AdSenseFormat = 'auto' | 'fluid' | 'horizontal' | 'rectangle';

export type AdSensePlacement =
  | 'listings_in_feed'
  | 'listings_top'
  | 'home_between_sections'
  | 'listing_detail';

export interface AdTargetingContext {
  categoria?: CategoriaVeiculo | 'todos';
  precoMinFiltro?: number;
  precoMaxFiltro?: number;
  precoReferencia?: number;
  isVipAdFree?: boolean;
}

export interface AdSenseSlotConfig {
  id: string;
  nome: string;
  slotId: string;
  placement: AdSensePlacement;
  formato: AdSenseFormat;
  layoutKey?: string;
  fullWidthResponsive: boolean;
  ativo: boolean;
  ordem: number;
  intervaloCards: number;
  maxPorPagina: number;
  rotuloPatrocinado: string;
  categoriasAlvo?: CategoriaVeiculo[];
  precoMin?: number;
  precoMax?: number;
  updated_at?: string;
}

export type DirectSponsorCategory =
  | 'seguradora'
  | 'consorcio'
  | 'financiadora'
  | 'revenda'
  | 'pecas_servicos'
  | 'outro';

export type DirectSponsorPlacement = AdSensePlacement | 'all';

export type DirectSponsorMode = 'fallback_only' | 'priority_direct';

export type DirectSponsorContentType = 'card_texto' | 'apenas_imagem';

export interface DirectSponsorBanner {
  id: string;
  nomeAnunciante: string;
  categoria: DirectSponsorCategory;
  titulo: string;
  subtitulo?: string;
  ctaTexto: string;
  destinoUrl: string;
  imagemUrl?: string;
  placement: DirectSponsorPlacement;
  modoExibicao: DirectSponsorMode;
  prioridade: number;
  temaCor: 'azul' | 'verde' | 'dourado' | 'escuro';
  ativo: boolean;
  tipoConteudo?: DirectSponsorContentType;
  categoriasAlvo?: CategoriaVeiculo[];
  precoMin?: number;
  precoMax?: number;
  dataInicio?: string;
  dataFim?: string;
  impressoes: number;
  cliques: number;
  updated_at?: string;
}

export interface AdSenseSettings {
  habilitado: boolean;
  publisherId: string;
  autoAds: boolean;
  modoPreviewAdmin: boolean;
  respeitarCookies: boolean;
  bloquearAnunciosEmDestaqueVip?: boolean;
  slots: AdSenseSlotConfig[];
  directSponsors?: DirectSponsorBanner[];
  updated_at?: string;
}
