import type {
  AudienceSegment,
  BroadcastCampaign,
  BroadcastChannel,
  GlobalBannerConfig,
  TruckItem,
  UserProfile,
} from '../types';
import { normalizeBrPhone, type BroadcastRecipient } from './massBroadcast';

export const MAX_DISPATCH_BATCH = 50;

const ALLOWED_CHANNELS = new Set<BroadcastChannel>([
  'whatsapp',
  'email',
  'redes_sociais',
  'portal',
  'telegram',
  'linkedin',
  'twitter_x',
  'sms',
  'vitrine_qr',
  'portais_externos',
  'cartao_og',
  'trafego_pago',
]);

const ALLOWED_SEGMENTS = new Set<AudienceSegment>([
  'todos',
  'supabase',
  'compradores',
  'vendedores',
  'revendas',
  'personalizada',
]);

const ALLOWED_BANNER_THEMES = new Set<GlobalBannerConfig['tema']>(['azul', 'verde', 'dourado']);

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function isValidEmailAddress(email: unknown): email is string {
  if (typeof email !== 'string') return false;
  const trimmed = email.trim();
  if (trimmed.length < 5 || trimmed.length > 254) return false;
  return EMAIL_REGEX.test(trimmed);
}

/**
 * Validates an optional outbound webhook URL to prevent SSRF:
 * - Only HTTPS allowed
 * - Blocks localhost, loopback, IPv6 local, RFC1918 private networks, and cloud metadata IPs
 */
export function validateWebhookHttpsUrl(
  rawUrl: unknown
): { ok: true; url: string; host: string } | { ok: false; error: string } {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    return { ok: false, error: 'URL de webhook vazia.' };
  }
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { ok: false, error: 'URL de webhook inválida.' };
  }
  if (parsed.protocol !== 'https:') {
    return { ok: false, error: 'Webhook deve usar HTTPS.' };
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host === '[::1]' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    /^127\./.test(host) ||
    /^10\./.test(host) ||
    /^169\.254\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
    /^fc|^fd|^fe80/i.test(host.replace(/^\[|\]$/g, ''))
  ) {
    return { ok: false, error: 'Endereço interno ou privado não permitido no webhook.' };
  }
  return { ok: true, url: parsed.toString(), host };
}

export interface ValidatedEmailDispatch {
  subject: string;
  html: string;
  text: string;
  recipients: Array<{ email: string; nome: string }>;
}

export function validateEmailDispatchPayload(
  body: unknown
): { ok: true; value: ValidatedEmailDispatch } | { ok: false; error: string } {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Payload de e-mail inválido.' };
  }
  const obj = body as Record<string, unknown>;
  const subject = typeof obj.subject === 'string' ? obj.subject.trim().slice(0, 180) : '';
  const html = typeof obj.html === 'string' ? obj.html.trim().slice(0, 120_000) : '';
  const text = typeof obj.text === 'string' ? obj.text.trim().slice(0, 20_000) : '';

  if (!subject) {
    return { ok: false, error: 'Informe o assunto do e-mail.' };
  }
  if (!html && !text) {
    return { ok: false, error: 'Conteúdo do e-mail não pode estar vazio.' };
  }

  const rawRecipients = Array.isArray(obj.recipients) ? obj.recipients : [];
  const seen = new Set<string>();
  const recipients: Array<{ email: string; nome: string }> = [];

  for (const item of rawRecipients) {
    if (recipients.length >= MAX_DISPATCH_BATCH) break;
    if (typeof item === 'string') {
      if (isValidEmailAddress(item)) {
        const lower = item.trim().toLowerCase();
        if (!seen.has(lower)) {
          seen.add(lower);
          recipients.push({ email: lower, nome: lower.split('@')[0] });
        }
      }
      continue;
    }
    if (item && typeof item === 'object') {
      const rec = item as Record<string, unknown>;
      if (isValidEmailAddress(rec.email)) {
        const lower = rec.email.trim().toLowerCase();
        if (!seen.has(lower)) {
          seen.add(lower);
          const nome =
            typeof rec.nome === 'string' && rec.nome.trim()
              ? rec.nome.trim().slice(0, 100)
              : lower.split('@')[0];
          recipients.push({ email: lower, nome });
        }
      }
    }
  }

  if (recipients.length === 0) {
    return { ok: false, error: 'Nenhum e-mail válido informado para disparo.' };
  }

  return {
    ok: true,
    value: {
      subject,
      html,
      text: text || subject,
      recipients,
    },
  };
}

export interface ValidatedWhatsAppDispatch {
  message: string;
  campaignName: string;
  recipients: Array<{ phone: string; nome: string }>;
}

export function validateWhatsAppDispatchPayload(
  body: unknown
): { ok: true; value: ValidatedWhatsAppDispatch } | { ok: false; error: string } {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Payload de WhatsApp inválido.' };
  }
  const obj = body as Record<string, unknown>;
  const message = typeof obj.message === 'string' ? obj.message.trim().slice(0, 4096) : '';
  const campaignName =
    typeof obj.campaignName === 'string' && obj.campaignName.trim()
      ? obj.campaignName.trim().slice(0, 140)
      : 'Campanha WhatsApp';

  if (!message) {
    return { ok: false, error: 'A mensagem do WhatsApp não pode estar vazia.' };
  }

  const rawRecipients = Array.isArray(obj.recipients) ? obj.recipients : [];
  const seen = new Set<string>();
  const recipients: Array<{ phone: string; nome: string }> = [];

  for (const item of rawRecipients) {
    if (recipients.length >= MAX_DISPATCH_BATCH) break;
    const rawPhone =
      typeof item === 'string'
        ? item
        : item && typeof item === 'object'
          ? String((item as Record<string, unknown>).whatsapp ?? (item as Record<string, unknown>).phone ?? '')
          : '';
    const phone = normalizeBrPhone(rawPhone);
    if (phone.length < 10 || phone.length > 15 || seen.has(phone)) continue;
    seen.add(phone);
    const nome =
      item && typeof item === 'object' && typeof (item as Record<string, unknown>).nome === 'string'
        ? String((item as Record<string, unknown>).nome).trim().slice(0, 100) || phone
        : phone;
    recipients.push({ phone, nome });
  }

  if (recipients.length === 0) {
    return { ok: false, error: 'Nenhum número de WhatsApp válido informado para disparo.' };
  }

  return {
    ok: true,
    value: {
      message,
      campaignName,
      recipients,
    },
  };
}

export function validateCampaignInput(
  body: unknown
): { ok: true; value: BroadcastCampaign } | { ok: false; error: string } {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Dados da campanha inválidos.' };
  }
  const obj = body as Record<string, unknown>;
  const nome = typeof obj.nome === 'string' ? obj.nome.trim().slice(0, 160) : '';
  const canal = obj.canal as BroadcastChannel;
  const segmento = obj.segmento as AudienceSegment;
  const mensagem = typeof obj.mensagem === 'string' ? obj.mensagem.trim().slice(0, 8000) : '';

  if (!nome) return { ok: false, error: 'Informe o nome da campanha.' };
  if (!ALLOWED_CHANNELS.has(canal)) return { ok: false, error: 'Canal de divulgação inválido.' };
  if (!ALLOWED_SEGMENTS.has(segmento)) return { ok: false, error: 'Segmento de audiência inválido.' };

  const destinatariosCount = Number(obj.destinatarios_count ?? 0);
  const veiculosCount = Number(obj.veiculos_count ?? 0);
  const veiculoIds = Array.isArray(obj.veiculo_ids)
    ? obj.veiculo_ids
        .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
        .map((id) => id.trim().slice(0, 120))
        .slice(0, 250)
    : [];

  const status =
    obj.status === 'ativa' || obj.status === 'agendada' || obj.status === 'enviada'
      ? obj.status
      : 'enviada';

  const id =
    typeof obj.id === 'string' && /^[a-zA-Z0-9_-]{3,80}$/.test(obj.id.trim())
      ? obj.id.trim()
      : `camp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

  const createdAt =
    typeof obj.created_at === 'string' && !Number.isNaN(Date.parse(obj.created_at))
      ? obj.created_at
      : new Date().toISOString();

  const ownerUserId =
    typeof obj.owner_user_id === 'string' && obj.owner_user_id.trim().length > 0
      ? obj.owner_user_id.trim().slice(0, 120)
      : undefined;

  return {
    ok: true,
    value: {
      id,
      ...(ownerUserId ? { owner_user_id: ownerUserId } : {}),
      nome,
      canal,
      segmento,
      destinatarios_count: Number.isFinite(destinatariosCount)
        ? Math.max(0, Math.min(1_000_000, Math.round(destinatariosCount)))
        : 0,
      veiculos_count: Number.isFinite(veiculosCount)
        ? Math.max(0, Math.min(10_000, Math.round(veiculosCount)))
        : veiculoIds.length,
      veiculo_ids: veiculoIds,
      mensagem: mensagem || nome,
      status,
      created_at: createdAt,
    },
  };
}

export function validateGlobalBannerInput(
  body: unknown
): { ok: true; value: GlobalBannerConfig } | { ok: false; error: string } {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Configuração do banner inválida.' };
  }
  const obj = body as Record<string, unknown>;
  const titulo = typeof obj.titulo === 'string' ? obj.titulo.trim().slice(0, 220) : '';
  if (!titulo) {
    return { ok: false, error: 'Informe a mensagem da faixa global.' };
  }
  const ctaTexto =
    typeof obj.ctaTexto === 'string' && obj.ctaTexto.trim()
      ? obj.ctaTexto.trim().slice(0, 48)
      : 'Ver Ofertas';
  const rawRoute = typeof obj.ctaRota === 'string' ? obj.ctaRota.trim() : '/caminhoes';
  const ctaRota =
    rawRoute.startsWith('/') && !rawRoute.startsWith('//') && /^\/[a-zA-Z0-9/_=?&-]*$/.test(rawRoute)
      ? rawRoute
      : '/caminhoes';
  const tema = ALLOWED_BANNER_THEMES.has(obj.tema as GlobalBannerConfig['tema'])
    ? (obj.tema as GlobalBannerConfig['tema'])
    : 'azul';

  return {
    ok: true,
    value: {
      ativo: Boolean(obj.ativo),
      titulo,
      ctaTexto,
      ctaRota,
      tema,
      updated_at: new Date().toISOString(),
    },
  };
}

export interface ValidatedBulkTruckUpdate {
  ids: string[];
  updates: {
    destaque?: boolean;
    verificado?: boolean;
  };
}

export function validateBulkTruckUpdateInput(
  body: unknown
): { ok: true; value: ValidatedBulkTruckUpdate } | { ok: false; error: string } {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Payload de atualização em lote inválido.' };
  }
  const obj = body as Record<string, unknown>;
  const rawIds = Array.isArray(obj.ids) ? obj.ids : [];
  const ids = Array.from(
    new Set(
      rawIds
        .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
        .map((id) => id.trim().slice(0, 120))
    )
  ).slice(0, 200);

  if (ids.length === 0) {
    return { ok: false, error: 'Nenhum anúncio selecionado para atualização em lote.' };
  }

  const rawUpdates = obj.updates && typeof obj.updates === 'object' ? (obj.updates as Record<string, unknown>) : {};
  const updates: ValidatedBulkTruckUpdate['updates'] = {};
  if (typeof rawUpdates.destaque === 'boolean') updates.destaque = rawUpdates.destaque;
  if (typeof rawUpdates.verificado === 'boolean') updates.verificado = rawUpdates.verificado;

  if (updates.destaque === undefined && updates.verificado === undefined) {
    return { ok: false, error: 'Nenhum campo permitido (destaque/verificado) informado.' };
  }

  return { ok: true, value: { ids, updates } };
}

/**
 * Extracts real, deduplicated audience recipients from Supabase profiles and live listings.
 */
export function extractRecipientsFromSupabaseData(
  profiles: readonly UserProfile[],
  listings: readonly TruckItem[]
): BroadcastRecipient[] {
  const results: BroadcastRecipient[] = [];
  const seen = new Set<string>();

  const pushUnique = (rec: BroadcastRecipient) => {
    const phoneKey = normalizeBrPhone(rec.whatsapp);
    const emailKey = rec.email.trim().toLowerCase();
    if (!phoneKey && !emailKey) return;
    const dedupeKey = phoneKey || emailKey;
    if (seen.has(dedupeKey)) return;
    seen.add(dedupeKey);
    results.push(rec);
  };

  for (const p of profiles) {
    if (!p.ativo) continue;
    pushUnique({
      id: `sb-prof-${p.id}`,
      nome: p.empresa_nome ? `${p.nome} (${p.empresa_nome})` : p.nome,
      email: p.email || '',
      whatsapp: p.whatsapp || p.telefone || '',
      origem: `Supabase · ${p.role.toUpperCase()}`,
    });
  }

  for (const t of listings) {
    const phone = (t.whatsapp || t.telefone || '').trim();
    if (!phone) continue;
    const cityLabel = [t.cidade, t.estado].filter(Boolean).join('/');
    const vehicleLabel = [t.marca, t.modelo].filter(Boolean).join(' ').trim() || t.titulo;
    pushUnique({
      id: `sb-seller-${t.id}`,
      nome: `Anunciante · ${vehicleLabel}`.slice(0, 80),
      email: '',
      whatsapp: phone,
      origem: cityLabel ? `Supabase · Anunciante (${cityLabel})` : 'Supabase · Anunciante',
    });
  }

  return results;
}

/**
 * Builds a safe mailto: URI with BCC recipients so users without SMTP/Resend configured
 * can still open their default email client with all recipients & text pre-filled in 1 click.
 */
export function buildBccMailtoLink(
  emails: readonly string[],
  subject: string,
  plainBody: string
): string {
  const valid = Array.from(
    new Set(
      emails
        .filter((e) => isValidEmailAddress(e))
        .map((e) => e.trim().toLowerCase())
    )
  ).slice(0, 40);

  const params = new URLSearchParams();
  if (valid.length > 0) params.set('bcc', valid.join(','));
  params.set('subject', subject.trim().slice(0, 180));
  params.set('body', plainBody.trim().slice(0, 1800));
  return `mailto:?${params.toString().replace(/\+/g, '%20')}`;
}
