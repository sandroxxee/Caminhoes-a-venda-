import type { TruckItem, UserAlertPreferences, UserProfile } from '../types';

function normalizeSearchToken(raw?: string): string {
  return (raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenizeWords(raw?: string): string[] {
  const norm = normalizeSearchToken(raw);
  if (!norm) return [];
  return norm.split(' ').filter((w) => w.length >= 2);
}

/**
 * Checks whether a newly published/approved listing matches a logged-in user's
 * saved searches or declared models of interest (e.g. "Scania R450", "Volvo FH 540", "Carreta Graneleira").
 */
export function matchTruckAgainstUserInterest(
  truck: Pick<
    TruckItem,
    'id' | 'user_id' | 'titulo' | 'marca' | 'modelo' | 'perfil' | 'carroceria' | 'estado' | 'cidade' | 'preco' | 'ano_fabricacao' | 'abaixo_fipe' | 'repasse'
  >,
  prefs: UserAlertPreferences
): { matched: boolean; matchedReason?: string } {
  if (!prefs || prefs.user_id === truck.user_id) {
    return { matched: false };
  }

  const haystack = normalizeSearchToken(
    [truck.titulo, truck.marca, truck.modelo, truck.carroceria, truck.perfil, truck.cidade, truck.estado].join(' ')
  );
  const haystackTokens = new Set(tokenizeWords(haystack));

  // 1. Explicit models/keywords of interest configured by the user
  const interests = Array.isArray(prefs.modelos_interesse) ? prefs.modelos_interesse : [];
  for (const rawInterest of interests) {
    const clean = normalizeSearchToken(rawInterest);
    if (clean.length < 2) continue;
    if (haystack.includes(clean)) {
      return { matched: true, matchedReason: rawInterest.trim() };
    }
    const tokens = tokenizeWords(clean);
    if (tokens.length >= 2) {
      const hits = tokens.filter((t) => haystackTokens.has(t));
      // Match if at least 2 tokens overlap or all tokens match
      if (hits.length === tokens.length || (hits.length >= 2 && hits.length / tokens.length >= 0.6)) {
        return { matched: true, matchedReason: rawInterest.trim() };
      }
    }
  }

  // 2. Saved searches synced from the user's catalog searches
  const searches = Array.isArray(prefs.saved_searches) ? prefs.saved_searches : [];
  for (const s of searches) {
    if (!s || typeof s !== 'object') continue;
    const hasAnyCriteria = Boolean(
      (s.termo && s.termo.trim() && s.termo !== 'todos') ||
      (s.marca && s.marca !== 'todos') ||
      (s.categoria && s.categoria !== 'todos') ||
      (s.estado && s.estado !== 'todos') ||
      s.maxPrice ||
      s.minYear ||
      s.abaixoFipeOnly
    );
    if (!hasAnyCriteria) continue;

    if (s.categoria && s.categoria !== 'todos' && truck.perfil !== s.categoria) continue;
    if (s.marca && s.marca !== 'todos' && normalizeSearchToken(truck.marca) !== normalizeSearchToken(s.marca)) continue;
    if (s.estado && s.estado !== 'todos' && (truck.estado || '').toUpperCase() !== s.estado.toUpperCase()) continue;
    if (s.maxPrice && Number(s.maxPrice) > 0 && truck.preco > Number(s.maxPrice)) continue;
    if (s.minYear && Number(s.minYear) > 0 && truck.ano_fabricacao < Number(s.minYear)) continue;
    if (s.abaixoFipeOnly && !truck.abaixo_fipe) continue;

    if (s.termo && s.termo.trim() && s.termo !== 'todos') {
      const qTokens = tokenizeWords(s.termo);
      if (qTokens.length > 0 && !qTokens.every((tok) => haystack.includes(tok))) {
        continue;
      }
    }

    const labelParts = [
      s.termo && s.termo !== 'todos' ? s.termo : '',
      s.marca && s.marca !== 'todos' ? s.marca : '',
      s.categoria && s.categoria !== 'todos' ? s.categoria : '',
      s.estado && s.estado !== 'todos' ? s.estado : '',
      s.abaixoFipeOnly ? 'Abaixo da FIPE' : '',
    ].filter(Boolean);

    return {
      matched: true,
      matchedReason: labelParts.length > 0 ? labelParts.join(' · ') : 'Sua busca salva',
    };
  }

  return { matched: false };
}

/**
 * Determines whether a listing qualifies for the Repasse (Below FIPE + Repasse flag) dealer email alert.
 * Uses authoritative price vs FIPE comparison, never trusting a forged boolean alone.
 */
export function isEligibleForRepasseEmailAlert(
  truck: Pick<TruckItem, 'preco' | 'preco_fipe' | 'repasse' | 'vendido' | 'status_publicacao'>
): boolean {
  if (!truck.repasse) return false;
  if (truck.vendido) return false;
  if (truck.status_publicacao === 'reprovado' || truck.status_publicacao === 'arquivado') return false;
  if (!Number.isFinite(truck.preco) || truck.preco <= 0) return false;
  if (!Number.isFinite(truck.preco_fipe) || !truck.preco_fipe || truck.preco_fipe <= 0) return false;
  return truck.preco < truck.preco_fipe;
}

/**
 * Resolves deduplicated email recipients for Repasse Below-FIPE alerts:
 * - Active registered revendas/lojistas who have NOT opted out (`receber_email_repasse !== false`)
 * - Any other active user who explicitly opted in (`receber_email_repasse === true`)
 * Excludes the listing owner.
 */
export function resolveRepasseEmailRecipients(
  users: readonly UserProfile[],
  preferencesByUserId: ReadonlyMap<string, UserAlertPreferences>,
  ownerUserId: string
): Array<{ userId: string; email: string; nome: string; role: UserProfile['role'] }> {
  const seenEmails = new Set<string>();
  const recipients: Array<{ userId: string; email: string; nome: string; role: UserProfile['role'] }> = [];

  for (const user of users) {
    if (!user || user.ativo === false) continue;
    if (user.id === ownerUserId) continue;
    const email = (user.email || '').trim().toLowerCase();
    if (!email || !email.includes('@') || email.length > 180) continue;
    if (seenEmails.has(email)) continue;

    const pref = preferencesByUserId.get(user.id);
    const isRevendaDefault = user.role === 'revenda' && (pref ? pref.receber_email_repasse !== false : true);
    const isExplicitOptIn = Boolean(pref?.receber_email_repasse === true);

    if (isRevendaDefault || isExplicitOptIn) {
      seenEmails.add(email);
      recipients.push({
        userId: user.id,
        email,
        nome: user.empresa_nome || user.nome || 'Lojista',
        role: user.role,
      });
    }
  }

  return recipients;
}

export function escapeEmailHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildRepasseEmailContent(
  truck: TruckItem,
  listingUrl: string
): { subject: string; text: string; html: string } {
  const precoFmt = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(truck.preco);
  const fipeFmt = truck.preco_fipe
    ? new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(truck.preco_fipe)
    : '';
  const discountPct =
    truck.preco_fipe && truck.preco_fipe > truck.preco
      ? Math.round(((truck.preco_fipe - truck.preco) / truck.preco_fipe) * 100)
      : 0;

  const safeUrl = /^https?:\/\//i.test(listingUrl) ? listingUrl : 'https://caminhoesavenda.com.br';
  const subject = `[REPASSE ${discountPct > 0 ? `-${discountPct}% FIPE` : 'ABAIXO DA FIPE'}] ${truck.titulo} — ${precoFmt}`;
  const text = [
    `Oportunidade de Repasse abaixo da Tabela FIPE no Caminhões à Venda!`,
    ``,
    `Veículo: ${truck.titulo}`,
    `Preço de Repasse: ${precoFmt}`,
    fipeFmt ? `Tabela FIPE: ${fipeFmt} (${discountPct}% abaixo)` : '',
    `Ano: ${truck.ano_fabricacao}/${truck.ano_modelo} | Local: ${truck.cidade}/${truck.estado}`,
    ``,
    `Ver anúncio completo: ${safeUrl}`,
    ``,
    `Você recebeu este alerta porque está cadastrado como revenda/lojista ou ativou alertas de repasse no seu painel.`,
  ]
    .filter(Boolean)
    .join('\n');

  const html = `
    <div style="font-family:Arial,Helvetica,sans-serif;max-width:600px;margin:0 auto;color:#0f172a;background:#f8fafc;padding:20px;border-radius:12px;">
      <div style="background:#0f172a;color:#ffffff;padding:16px 20px;border-radius:10px 10px 0 0;">
        <div style="font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#4ade80;">
          Alerta de Repasse Abaixo da FIPE
        </div>
        <h2 style="margin:6px 0 0;font-size:18px;line-height:1.3;">${escapeEmailHtml(truck.titulo)}</h2>
      </div>
      <div style="background:#ffffff;padding:20px;border:1px solid #e2e8f0;border-top:0;border-radius:0 0 10px 10px;">
        <p style="margin:0 0 12px;font-size:15px;">
          <strong>Preço de Repasse:</strong> <span style="color:#059669;font-weight:800;">${escapeEmailHtml(precoFmt)}</span>
          ${fipeFmt ? `<br/><strong>Tabela FIPE:</strong> ${escapeEmailHtml(fipeFmt)} (${discountPct}% abaixo)` : ''}
        </p>
        <p style="margin:0 0 16px;font-size:13px;color:#475569;">
          Ano ${escapeEmailHtml(`${truck.ano_fabricacao}/${truck.ano_modelo}`)} · ${escapeEmailHtml(`${truck.cidade}/${truck.estado}`)}
        </p>
        <a href="${escapeEmailHtml(safeUrl)}" style="display:inline-block;background:#1877f2;color:#ffffff;text-decoration:none;font-weight:700;padding:12px 20px;border-radius:8px;font-size:14px;">
          Abrir Anúncio de Repasse
        </a>
        <p style="margin:18px 0 0;font-size:11px;color:#64748b;">
          Você recebeu este e-mail porque tem perfil de revenda/lojista ou ativou alertas de repasse no painel de notificações. Você pode desativar a qualquer momento em Painel &rarr; Notificações.
        </p>
      </div>
    </div>
  `.trim();

  return { subject, text, html };
}
