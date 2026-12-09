import type {
  CategoriaVeiculo,
  StatusNegociacao,
  StatusPublicacao,
  TruckItem,
  UserProfile,
  UserRole,
} from '../types';

export const DEFAULT_PROFILE_TABLE_CANDIDATES = [
  'profiles',
  'perfis',
  'usuarios',
  'users',
  'vendedores',
  'clientes',
] as const;

export const DEFAULT_LISTING_TABLE_CANDIDATES = [
  'anuncios',
  'caminhoes',
  'trucks',
  'veiculos',
  'listings',
  'vehicles',
  'ads',
  'ofertas',
  'estoque',
  'produtos',
] as const;

export const DEFAULT_IMAGE_TABLE_CANDIDATES = [
  'anuncio_imagens',
  'caminhao_imagens',
  'truck_images',
  'veiculo_imagens',
  'vehicle_images',
  'listing_images',
  'imagens',
  'fotos',
  'photos',
] as const;

const FALLBACK_TRUCK_IMAGE = '/src/assets/images/truck_actros_white_1794670547112.jpg';

const SQL_IDENTIFIER_REGEX = /^[a-zA-Z_][a-zA-Z0-9_]{0,62}$/;

const PRIVATE_HOST_PATTERNS = [
  /^localhost$/i,
  /^127\./,
  /^0\.0\.0\.0$/,
  /^::1$/,
  /^\[::1\]$/,
  /^10\./,
  /^169\.254\./,
  /^192\.168\./,
  /^172\.(1[6-9]|2\d|3[0-1])\./,
  /\.local$/i,
  /\.internal$/i,
];

export function isValidSqlIdentifier(value: unknown): value is string {
  return typeof value === 'string' && SQL_IDENTIFIER_REGEX.test(value.trim());
}

/**
 * Extracts validated SQL table names from a PostgREST OpenAPI specification object.
 * Ignores RPC endpoints (/rpc/*) and root path (/).
 */
export function extractDiscoveredTableNamesFromOpenApi(spec: unknown): string[] {
  if (!spec || typeof spec !== 'object') return [];
  const paths = (spec as Record<string, unknown>).paths;
  if (!paths || typeof paths !== 'object') return [];

  const names: string[] = [];
  for (const rawPath of Object.keys(paths as Record<string, unknown>)) {
    if (!rawPath.startsWith('/') || rawPath === '/' || rawPath.startsWith('/rpc/')) continue;
    const candidate = rawPath.slice(1).trim();
    if (isValidSqlIdentifier(candidate) && !names.includes(candidate)) {
      names.push(candidate);
    }
  }
  return names;
}

/**
 * Validates that a configured SUPABASE_URL is a public HTTPS endpoint
 * and not a loopback, private LAN, or cloud metadata address.
 */
export function validateSupabaseUrl(
  rawUrl: unknown
): { ok: true; url: string; host: string } | { ok: false; error: string } {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    return { ok: false, error: 'SUPABASE_URL não está configurado no servidor.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { ok: false, error: 'SUPABASE_URL possui formato inválido.' };
  }

  if (parsed.protocol !== 'https:') {
    return { ok: false, error: 'SUPABASE_URL deve utilizar protocolo seguro HTTPS.' };
  }

  const host = parsed.hostname.toLowerCase();
  if (!host || PRIVATE_HOST_PATTERNS.some((re) => re.test(host))) {
    return {
      ok: false,
      error: 'SUPABASE_URL aponta para um endereço privado ou local não permitido.',
    };
  }

  return {
    ok: true,
    url: `${parsed.protocol}//${parsed.host}`,
    host,
  };
}

const STORAGE_BUCKET_REGEX = /^[a-zA-Z0-9._-]{1,64}$/;
const SAFE_MEDIA_EXT_REGEX = /\.(?:jpe?g|png|webp|gif|avif|mp4|mov|webm)$/i;

/**
 * Extracts a Supabase Storage bucket name from a full public/signed Storage URL.
 */
export function extractSupabaseStorageBucketFromUrl(
  value: unknown,
  supabaseBaseUrl?: string
): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return undefined;
    if (supabaseBaseUrl) {
      const base = new URL(supabaseBaseUrl);
      if (parsed.host.toLowerCase() !== base.host.toLowerCase()) return undefined;
    }
    const match = parsed.pathname.match(/^\/storage\/v1\/object\/(?:public|sign)\/([a-zA-Z0-9._-]{1,64})\//);
    return match ? match[1] : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Allows only safe http(s) URLs, Supabase Storage public/bucket-relative paths, or local asset paths,
 * blocking javascript:/data: injection and path traversal.
 */
export function sanitizeSafeMediaUrl(
  value: unknown,
  supabaseBaseUrl?: string,
  storageBucket?: string
): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 2048) return undefined;

  if (trimmed.startsWith('/src/assets/') || trimmed.startsWith('/assets/')) {
    return trimmed;
  }

  // Resolve relative Supabase Storage public paths when a validated base URL is available
  if (
    supabaseBaseUrl &&
    (trimmed.startsWith('/storage/v1/object/public/') ||
      trimmed.startsWith('storage/v1/object/public/'))
  ) {
    const normalizedBase = supabaseBaseUrl.replace(/\/+$/, '');
    const normalizedPath = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
    try {
      const resolved = new URL(`${normalizedBase}${normalizedPath}`);
      if (resolved.protocol === 'https:') {
        return resolved.toString();
      }
    } catch {
      return undefined;
    }
  }

  // Try standard absolute http(s) URL first
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    // Reject all other URI schemes (javascript:, data:, file:, vbscript:, etc.)
    return undefined;
  } catch {
    // Not an absolute URL; check if it's a safe bucket-relative Supabase Storage path
  }

  if (
    supabaseBaseUrl &&
    storageBucket &&
    STORAGE_BUCKET_REGEX.test(storageBucket) &&
    !trimmed.startsWith('/') &&
    !/[:\\?#<>"'\u0000-\u001f]/.test(trimmed)
  ) {
    const rawSegments = trimmed.split('/');
    const hasInvalidSegment = rawSegments.some((seg) => !seg || seg === '.' || seg === '..');
    const lastSeg = rawSegments[rawSegments.length - 1] || '';
    if (!hasInvalidSegment && SAFE_MEDIA_EXT_REGEX.test(lastSeg)) {
      const segments =
        rawSegments.length >= 2 && rawSegments[0] === storageBucket
          ? rawSegments.slice(1)
          : rawSegments;
      const normalizedBase = supabaseBaseUrl.replace(/\/+$/, '');
      const encodedPath = segments.map((s) => encodeURIComponent(s)).join('/');
      try {
        const resolved = new URL(
          `${normalizedBase}/storage/v1/object/public/${storageBucket}/${encodedPath}`
        );
        if (
          resolved.protocol === 'https:' &&
          resolved.pathname.startsWith(`/storage/v1/object/public/${storageBucket}/`)
        ) {
          return resolved.toString();
        }
      } catch {
        return undefined;
      }
    }
  }

  return undefined;
}

function pickString(row: Record<string, unknown>, keys: readonly string[], fallback = ''): string {
  for (const key of keys) {
    const val = row[key];
    if (typeof val === 'string' && val.trim()) {
      return val.trim();
    }
    if (typeof val === 'number' && Number.isFinite(val)) {
      return String(val);
    }
  }
  return fallback;
}

function pickNumber(row: Record<string, unknown>, keys: readonly string[], fallback = 0): number {
  for (const key of keys) {
    const val = row[key];
    if (typeof val === 'number' && Number.isFinite(val)) {
      return val;
    }
    if (typeof val === 'string' && val.trim()) {
      const cleaned = val
        .replace(/[R$\s]/g, '')
        .replace(/\.(?=\d{3}(?:\D|$))/g, '')
        .replace(',', '.');
      const parsed = Number(cleaned);
      if (Number.isFinite(parsed)) {
        return parsed;
      }
    }
  }
  return fallback;
}

function pickBoolean(row: Record<string, unknown>, keys: readonly string[], fallback = false): boolean {
  for (const key of keys) {
    const val = row[key];
    if (typeof val === 'boolean') return val;
    if (typeof val === 'number') return val !== 0;
    if (typeof val === 'string') {
      const norm = val.trim().toLowerCase();
      if (norm === 'true' || norm === '1' || norm === 'sim' || norm === 'ativo') return true;
      if (norm === 'false' || norm === '0' || norm === 'nao' || norm === 'não' || norm === 'inativo')
        return false;
    }
  }
  return fallback;
}

function normalizeUserRole(raw: string): UserRole {
  const v = raw.trim().toLowerCase();
  if (v === 'admin' || v === 'administrador' || v === 'superadmin') return 'admin';
  if (v === 'revenda' || v === 'dealer' || v === 'loja' || v === 'parceiro') return 'revenda';
  if (v === 'comprador' || v === 'buyer' || v === 'cliente') return 'comprador';
  return 'vendedor';
}

function normalizeCategoria(raw: string): CategoriaVeiculo {
  const v = raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (v.includes('carreta') || v.includes('semirreboque') || v.includes('bitrem') || v.includes('rodotrem')) {
    return 'carretas';
  }
  if (v.includes('implemento') || v.includes('bau') || v.includes('cacamba') || v.includes('tanque')) {
    return 'implementos';
  }
  if (v.includes('maquina') || v.includes('escavadeira') || v.includes('trator') || v.includes('pa carregadeira')) {
    return 'maquinas';
  }
  if (v.includes('peca') || v.includes('acessorio') || v.includes('pneu') || v.includes('motor')) {
    return 'pecas';
  }
  return 'caminhoes';
}

function normalizeStatusPublicacao(raw: string): StatusPublicacao {
  const v = raw.trim().toLowerCase();
  if (v === 'rascunho' || v === 'draft') return 'rascunho';
  if (v === 'pendente' || v === 'pending' || v === 'em_analise') return 'pendente';
  if (v === 'reprovado' || v === 'rejected' || v === 'recusado') return 'reprovado';
  if (v === 'arquivado' || v === 'archived' || v === 'inativo' || v === 'pausado') return 'arquivado';
  return 'aprovado';
}

function normalizeStatusNegociacao(raw: string, vendido: boolean, reservado: boolean): StatusNegociacao {
  if (vendido) return 'vendido';
  if (reservado) return 'reservado';
  const v = raw.trim().toLowerCase();
  if (v === 'vendido' || v === 'sold') return 'vendido';
  if (v === 'reservado' || v === 'reserved') return 'reservado';
  if (v === 'em_negociacao' || v === 'negotiating') return 'em_negociacao';
  return 'disponivel';
}

/**
 * Maps an arbitrary Supabase profile/user row into a clean, safe UserProfile.
 * Explicitly whitelists safe public/profile fields and drops any credential/token columns.
 */
export function mapSupabaseRowToUserProfile(row: Record<string, unknown>, index = 0): UserProfile {
  const nowIso = new Date().toISOString();
  const rawId = pickString(row, ['id', 'user_id', 'uid', 'uuid'], `sb-profile-${index + 1}`);
  const email = pickString(row, ['email', 'e_mail', 'mail'], `perfil-${index + 1}@supabase.local`);
  const nome = pickString(
    row,
    ['nome', 'full_name', 'name', 'display_name', 'razao_social', 'nome_fantasia', 'username'],
    email.split('@')[0] || `Perfil Supabase ${index + 1}`
  );
  const telefone = pickString(
    row,
    ['telefone', 'whatsapp', 'phone', 'celular', 'fone', 'contato'],
    '(11) 99999-0000'
  );
  const whatsappRaw = pickString(row, ['whatsapp', 'contato_whatsapp', 'telefone', 'phone'], '');
  const whatsappDigits = whatsappRaw.replace(/\D/g, '');
  const whatsapp =
    whatsappDigits.length >= 10
      ? whatsappDigits.length <= 11
        ? `55${whatsappDigits}`
        : whatsappDigits.slice(0, 15)
      : undefined;

  const facebookUrl = sanitizeSafeMediaUrl(row.facebook_url ?? row.facebook ?? row.fb_url);
  const instagramUrl = sanitizeSafeMediaUrl(row.instagram_url ?? row.instagram ?? row.ig_url);
  const youtubeUrl = sanitizeSafeMediaUrl(row.youtube_url ?? row.youtube ?? row.yt_url);
  const tiktokUrl = sanitizeSafeMediaUrl(row.tiktok_url ?? row.tiktok);
  const linkedinUrl = sanitizeSafeMediaUrl(row.linkedin_url ?? row.linkedin);
  const empresaUrl = sanitizeSafeMediaUrl(
    row.empresa_url ?? row.site_url ?? row.website ?? row.pagina_empresa
  );
  const empresaNome =
    pickString(row, ['empresa_nome', 'razao_social', 'nome_fantasia', 'company_name'], '') ||
    undefined;
  const bio = pickString(row, ['bio', 'sobre', 'descricao', 'description'], '').slice(0, 280) || undefined;
  const cidade = pickString(row, ['cidade', 'city', 'municipio'], '') || undefined;
  const estadoRaw = pickString(row, ['estado', 'uf', 'state'], '').slice(0, 2).toUpperCase();
  const estado = estadoRaw.length === 2 ? estadoRaw : undefined;

  const googleEmailRaw = pickString(row, ['google_email'], '').toLowerCase();
  const googleEmail = googleEmailRaw && googleEmailRaw.includes('@') ? googleEmailRaw : undefined;
  const googleLinkedAt = pickString(row, ['google_linked_at'], '') || undefined;

  const roleRaw = pickString(row, ['role', 'perfil', 'tipo', 'user_role', 'cargo'], 'vendedor');
  const avatarUrl = sanitizeSafeMediaUrl(
    row.avatar_url ?? row.avatar ?? row.foto_url ?? row.photo_url ?? row.picture
  );
  const ativo = pickBoolean(row, ['ativo', 'active', 'is_active', 'enabled'], true);
  const createdAt = pickString(row, ['created_at', 'criado_em', 'inserted_at'], nowIso);
  const updatedAt = pickString(row, ['updated_at', 'atualizado_em'], createdAt);

  return {
    id: rawId,
    email,
    nome,
    telefone,
    whatsapp,
    facebook_url: facebookUrl,
    instagram_url: instagramUrl,
    youtube_url: youtubeUrl,
    tiktok_url: tiktokUrl,
    linkedin_url: linkedinUrl,
    empresa_nome: empresaNome,
    empresa_url: empresaUrl,
    bio,
    cidade,
    estado,
    role: normalizeUserRole(roleRaw),
    avatar_url: avatarUrl,
    google_email: googleEmail,
    google_linked_at: googleLinkedAt,
    ativo,
    supabase_synced: true,
    created_at: createdAt,
    updated_at: updatedAt,
  };
}

function extractImagesFromRow(
  row: Record<string, unknown>,
  truckId: string,
  extraImages?: readonly Record<string, unknown>[],
  options?: { supabaseBaseUrl?: string; storageBucket?: string }
): TruckItem['imagens'] {
  const urls: string[] = [];

  const pushIfSafe = (candidate: unknown) => {
    const safe = sanitizeSafeMediaUrl(candidate, options?.supabaseBaseUrl, options?.storageBucket);
    if (safe && !urls.includes(safe)) {
      urls.push(safe);
    }
  };

  const pushFromCollection = (field: unknown) => {
    let items: unknown[] | null = null;
    if (Array.isArray(field)) {
      items = field;
    } else if (typeof field === 'string') {
      const trimmed = field.trim();
      if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
        try {
          const parsed = JSON.parse(trimmed);
          if (Array.isArray(parsed)) items = parsed;
        } catch {
          // ignore malformed JSON
        }
      } else if (trimmed.includes('http') && (trimmed.includes(',') || trimmed.includes('\n'))) {
        items = trimmed.split(/[,\n]+/).map((s) => s.trim());
      } else if (trimmed) {
        pushIfSafe(trimmed);
      }
    }

    if (!items) return;
    for (const item of items) {
      if (typeof item === 'string') {
        pushIfSafe(item);
      } else if (item && typeof item === 'object') {
        const obj = item as Record<string, unknown>;
        pushIfSafe(
          obj.image_url ??
            obj.url_imagem ??
            obj.foto_url ??
            obj.url ??
            obj.src ??
            obj.publicUrl ??
            obj.public_url ??
            obj.file_url ??
            obj.storage_path ??
            obj.path
        );
      }
    }
  };

  // 1. Related image rows from separate table (e.g. truck_images / anuncio_imagens)
  if (Array.isArray(extraImages)) {
    const sorted = [...extraImages].sort((a, b) => {
      const aPrimary = pickBoolean(a, ['principal', 'is_primary', 'primary', 'is_cover', 'capa'], false)
        ? 0
        : 1;
      const bPrimary = pickBoolean(b, ['principal', 'is_primary', 'primary', 'is_cover', 'capa'], false)
        ? 0
        : 1;
      if (aPrimary !== bPrimary) return aPrimary - bPrimary;
      return (
        pickNumber(a, ['ordem', 'order', 'position'], 999) -
        pickNumber(b, ['ordem', 'order', 'position'], 999)
      );
    });
    for (const imgRow of sorted) {
      pushIfSafe(
        imgRow.image_url ??
          imgRow.url_imagem ??
          imgRow.foto_url ??
          imgRow.url ??
          imgRow.src ??
          imgRow.publicUrl ??
          imgRow.public_url ??
          imgRow.file_url ??
          imgRow.storage_path ??
          imgRow.path
      );
    }
  }

  // 2. Inline array / JSON-array columns
  for (const arrayKey of [
    'imagens',
    'images',
    'fotos',
    'photos',
    'gallery',
    'imagens_urls',
    'fotos_urls',
    'images_urls',
    'image_urls',
    'media',
    'midias',
  ]) {
    if (row[arrayKey] !== undefined && row[arrayKey] !== null) {
      pushFromCollection(row[arrayKey]);
    }
  }

  // 3. Single primary image columns
  for (const singleKey of [
    'image_url',
    'imagem_url',
    'foto_url',
    'foto_principal',
    'imagem_principal',
    'cover_url',
    'capa',
    'foto_capa',
    'thumbnail',
    'photo_url',
    'foto',
    'imagem',
    'url_imagem',
  ]) {
    pushIfSafe(row[singleKey]);
  }

  if (urls.length === 0) {
    urls.push(FALLBACK_TRUCK_IMAGE);
  }

  return urls.slice(0, 12).map((url, idx) => ({
    id: `${truckId}-img-${idx + 1}`,
    image_url: url,
    principal: idx === 0,
    ordem: idx + 1,
  }));
}

/**
 * Maps an arbitrary Supabase listing row into a normalized TruckItem linked to `ownerProfile`.
 */
export function mapSupabaseRowToTruckItem(
  row: Record<string, unknown>,
  ownerProfile?: UserProfile | null,
  index = 0,
  extraImages?: readonly Record<string, unknown>[],
  options?: { supabaseBaseUrl?: string; storageBucket?: string }
): TruckItem {
  const nowIso = new Date().toISOString();
  const currentYear = new Date().getFullYear();

  const rawId = pickString(row, ['id', 'anuncio_id', 'truck_id', 'uuid'], `sb-truck-${index + 1}`);
  const id = rawId.startsWith('sb-') ? rawId : `sb-${rawId}`;

  const marca = pickString(row, ['marca', 'brand', 'fabricante', 'make'], 'Caminhão');
  const modelo = pickString(row, ['modelo', 'model', 'versao', 'version'], 'Pesado');
  const anoModelo = Math.max(
    1960,
    Math.min(currentYear + 2, Math.round(pickNumber(row, ['ano_modelo', 'ano', 'year', 'model_year'], currentYear)))
  );
  const anoFabricacao = Math.max(
    1960,
    Math.min(
      anoModelo,
      Math.round(pickNumber(row, ['ano_fabricacao', 'manufacture_year', 'ano_fab'], anoModelo))
    )
  );
  const titulo = pickString(
    row,
    ['titulo', 'title', 'nome', 'name'],
    `${marca} ${modelo} ${anoModelo}`.trim()
  );

  const preco = Math.max(0, Math.round(pickNumber(row, ['preco', 'price', 'valor', 'valor_venda'], 0)));
  const precoFipeRaw = Math.round(pickNumber(row, ['preco_fipe', 'valor_fipe', 'fipe_price', 'fipe'], 0));
  const precoFipe = precoFipeRaw > 0 ? precoFipeRaw : undefined;

  const quilometragem = Math.max(
    0,
    Math.round(pickNumber(row, ['quilometragem', 'km', 'mileage', 'odometro'], 0))
  );

  const cidade = pickString(row, ['cidade', 'city', 'municipio'], 'São Paulo');
  const estado = pickString(row, ['estado', 'uf', 'state'], 'SP').slice(0, 2).toUpperCase();
  const categoriaRaw = pickString(row, ['perfil', 'categoria', 'category', 'tipo', 'segmento'], 'caminhoes');

  const vendido = pickBoolean(row, ['vendido', 'sold', 'is_sold'], false);
  const reservado = pickBoolean(row, ['reservado', 'reserved', 'is_reserved'], false);
  const statusPubRaw = pickString(row, ['status_publicacao', 'status', 'publication_status'], 'aprovado');
  const statusNegRaw = pickString(row, ['status_negociacao', 'negotiation_status'], 'disponivel');

  const whatsapp = pickString(
    row,
    ['whatsapp', 'telefone', 'phone', 'contato_whatsapp'],
    ownerProfile?.whatsapp || ownerProfile?.telefone || '5511999990000'
  ).replace(/[^\d+()\s-]/g, '');

  const descricao = pickString(
    row,
    ['descricao', 'description', 'detalhes', 'observacoes', 'obs'],
    `${titulo} disponível no portal.`
  );

  const views = Math.max(0, Math.round(pickNumber(row, ['views', 'visualizacoes', 'view_count'], 0)));
  const cliquesWhatsapp = Math.max(
    0,
    Math.round(pickNumber(row, ['cliques_whatsapp', 'whatsapp_clicks', 'leads'], 0))
  );

  const createdAt = pickString(row, ['created_at', 'criado_em', 'inserted_at'], nowIso);
  const updatedAt = pickString(row, ['updated_at', 'atualizado_em'], createdAt);
  const videoUrl = sanitizeSafeMediaUrl(
    row.video_url ?? row.video,
    options?.supabaseBaseUrl,
    options?.storageBucket
  );

  const explicitTracao = pickString(row, ['tracao', 'eixos', 'traction', 'axle'], '');
  const inferredTracaoMatch = !explicitTracao
    ? `${titulo} ${modelo}`.match(/\b([468]x[246])\b/i)
    : null;
  const tracao = explicitTracao || (inferredTracaoMatch ? inferredTracaoMatch[1].toLowerCase() : undefined);

  return {
    id,
    user_id:
      ownerProfile?.id ||
      pickString(row, ['user_id', 'vendedor_id', 'owner_id', 'seller_id', 'profile_id'], 'sb-public-seller'),
    titulo,
    marca,
    modelo,
    ano_fabricacao: anoFabricacao,
    ano_modelo: anoModelo,
    preco,
    preco_fipe: precoFipe,
    quilometragem,
    cidade,
    estado,
    perfil: normalizeCategoria(categoriaRaw),
    carroceria: pickString(row, ['carroceria', 'body_type', 'implemento'], '') || undefined,
    tracao,
    motor: pickString(row, ['motor', 'engine', 'potencia'], '') || undefined,
    cambio: pickString(row, ['cambio', 'transmission', 'marchas'], '') || undefined,
    combustivel: pickString(row, ['combustivel', 'fuel'], 'Diesel') || 'Diesel',
    cor: pickString(row, ['cor', 'color'], '') || undefined,
    descricao,
    whatsapp: whatsapp || '5511999990000',
    telefone: pickString(row, ['telefone', 'phone'], ownerProfile?.telefone || '') || undefined,
    video_url: videoUrl,
    status: normalizeStatusPublicacao(statusPubRaw),
    status_publicacao: normalizeStatusPublicacao(statusPubRaw),
    status_negociacao: normalizeStatusNegociacao(statusNegRaw, vendido, reservado),
    vendido,
    reservado,
    destaque: pickBoolean(row, ['destaque', 'featured', 'is_featured'], false),
    verificado: pickBoolean(row, ['verificado', 'verified', 'is_verified'], true),
    abaixo_fipe:
      pickBoolean(row, ['abaixo_fipe', 'below_fipe'], false) ||
      Boolean(precoFipe && preco > 0 && preco < precoFipe),
    views,
    visualizacoes: views,
    cliques_whatsapp: cliquesWhatsapp,
    created_at: createdAt,
    updated_at: updatedAt,
    published_at: pickString(row, ['published_at', 'publicado_em'], createdAt),
    imagens: extractImagesFromRow(row, id, extraImages, options),
  };
}

export interface ValidatedPullProfileRequest {
  profileId?: string;
  email?: string;
  profilesTable?: string;
  listingsTable?: string;
  imagesTable?: string;
  limit: number;
}

export function validatePullProfileRequest(
  body: unknown
): { ok: true; value: ValidatedPullProfileRequest } | { ok: false; error: string } {
  const input = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;

  const profileId =
    typeof input.profileId === 'string' && input.profileId.trim()
      ? input.profileId.trim().slice(0, 160)
      : undefined;
  const email =
    typeof input.email === 'string' && input.email.trim()
      ? input.email.trim().toLowerCase().slice(0, 160)
      : undefined;

  const parseOptionalTable = (fieldName: string, raw: unknown): string | undefined | 'INVALID' => {
    if (raw === undefined || raw === null || raw === '' || raw === 'auto') return undefined;
    if (!isValidSqlIdentifier(raw)) return 'INVALID';
    return raw.trim();
  };

  const profilesTable = parseOptionalTable('profilesTable', input.profilesTable);
  if (profilesTable === 'INVALID') {
    return { ok: false, error: 'Nome da tabela de perfis inválido (use apenas letras, números e _).' };
  }

  const listingsTable = parseOptionalTable('listingsTable', input.listingsTable);
  if (listingsTable === 'INVALID') {
    return { ok: false, error: 'Nome da tabela de anúncios inválido (use apenas letras, números e _).' };
  }

  const imagesTable = parseOptionalTable('imagesTable', input.imagesTable);
  if (imagesTable === 'INVALID') {
    return { ok: false, error: 'Nome da tabela de imagens inválido (use apenas letras, números e _).' };
  }

  const rawLimit = Number(input.limit ?? 30);
  const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(100, Math.round(rawLimit))) : 30;

  return {
    ok: true,
    value: {
      profileId,
      email,
      profilesTable,
      listingsTable,
      imagesTable,
      limit,
    },
  };
}
