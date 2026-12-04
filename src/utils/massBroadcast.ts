import { TruckItem, UserProfile, PartnerStore, BroadcastCampaign, AudienceSegment } from '../types';
import { buildTruckCleanSlug, buildTruckListingUrl } from './smartShare';
import { inferImplementFromTruckText } from './truckSpecIcons';

export interface BroadcastRecipient {
  id: string;
  nome: string;
  email: string;
  whatsapp: string;
  origem: string;
}

export interface BroadcastFilterOptions {
  search?: string;
  categoria?: string;
  estado?: string;
  apenasDestaque?: boolean;
  incluirVendidos?: boolean;
}

export type WhatsAppTemplateId =
  | 'feirao'
  | 'ficha_individual'
  | 'disponivel_estado'
  | 'lista_rapida'
  | 'abaixo_fipe'
  | 'novidades'
  | 'catalogo';

export interface WhatsAppBroadcastFormatOptions {
  templateId?: WhatsAppTemplateId;
  showPrice?: boolean;
  showKm?: boolean;
  showCarroceria?: boolean;
  showLocation?: boolean;
  showCleanLink?: boolean;
  showDisponivelBadge?: boolean;
  customCommercialNote?: string;
}

export const WHATSAPP_TEMPLATES: Record<
  WhatsAppTemplateId,
  { label: string; header: string; footer: string }
> = {
  feirao: {
    label: 'Feirão da Semana',
    header: 'FEIRÃO DE PESADOS — ANÚNCIOS SELECIONADOS DA SEMANA',
    footer: 'Consulte diretamente o anunciante para confirmar disponibilidade, condições e negociação.',
  },
  ficha_individual: {
    label: 'Ficha Essencial (Ano + Modelo + Carroceria + Disponível)',
    header: 'VEÍCULOS DISPONÍVEIS À VENDA — CONFIRA AS FICHAS',
    footer: 'Negociação direta com o anunciante. Clique no link limpo de cada caminhão para abrir as fotos.',
  },
  disponivel_estado: {
    label: 'Disponíveis por Estado (SC / PR / RS / SP...)',
    header: 'CAMINHÕES DISPONÍVEIS À VENDA POR ESTADO',
    footer: 'Consulte disponibilidade e agende visita diretamente no estado do veículo.',
  },
  lista_rapida: {
    label: 'Lista Rápida Compacta (1 Linha por Caminhão)',
    header: 'LISTA RÁPIDA DE CAMINHÕES À VENDA',
    footer: 'Chame no WhatsApp ou acesse o link direto do caminhão.',
  },
  abaixo_fipe: {
    label: 'Oportunidades Abaixo da FIPE',
    header: 'ANÚNCIOS SELECIONADOS ABAIXO DA TABELA FIPE',
    footer: 'Anúncios publicados por terceiros. Disponibilidade sujeita à confirmação direta com o anunciante.',
  },
  novidades: {
    label: 'Novidades no Portal',
    header: 'RECÉM-ANUNCIADOS NO PORTAL CAMINHÕES À VENDA',
    footer: 'Acesse o anúncio para consultar fotos, detalhes e falar diretamente com o anunciante.',
  },
  catalogo: {
    label: 'Catálogo de Anúncios para Revendas',
    header: 'CATÁLOGO DE ANÚNCIOS ATUALIZADO PARA PARCEIROS',
    footer: 'Veículos anunciados por parceiros e terceiros. Negociação diretamente entre comprador e vendedor.',
  },
};

export function formatBRL(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0,
  }).format(value);
}

export function normalizeBrPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('55') && digits.length >= 12) {
    return digits;
  }
  if (digits.length >= 10 && digits.length <= 11) {
    return `55${digits}`;
  }
  return digits;
}

export function buildWhatsAppLink(phone: string, message: string): string {
  const normalized = normalizeBrPhone(phone);
  const encoded = encodeURIComponent(message);
  return normalized ? `https://wa.me/${normalized}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

export function filterBroadcastTrucks(
  trucks: TruckItem[],
  filters: BroadcastFilterOptions
): TruckItem[] {
  return trucks.filter((t) => {
    if (
      t.status_publicacao === 'pendente' ||
      t.status_publicacao === 'reprovado' ||
      t.status_publicacao === 'arquivado'
    ) {
      return false;
    }
    if (!filters.incluirVendidos && t.vendido) return false;
    if (filters.categoria && filters.categoria !== 'todos' && t.perfil !== filters.categoria) {
      return false;
    }
    if (filters.estado && filters.estado !== 'todos' && t.estado !== filters.estado) {
      return false;
    }
    if (filters.apenasDestaque && !t.destaque) {
      return false;
    }
    if (filters.search && filters.search.trim()) {
      const q = filters.search.toLowerCase().trim();
      const hay = `${t.titulo} ${t.marca} ${t.modelo} ${t.cidade} ${t.estado}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function parseCustomContacts(raw: string): BroadcastRecipient[] {
  if (!raw.trim()) return [];
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  return lines.map((line, index) => {
    const parts = line.split(/[;,|]/).map((p) => p.trim());
    let nome = `Contato Avulso ${index + 1}`;
    let email = '';
    let whatsapp = '';

    for (const part of parts) {
      if (part.includes('@')) {
        email = part;
      } else if (part.replace(/\D/g, '').length >= 8) {
        whatsapp = part;
      } else if (part.length > 0) {
        nome = part;
      }
    }

    return {
      id: `custom-${index + 1}`,
      nome,
      email,
      whatsapp,
      origem: 'Lista Personalizada',
    };
  });
}

export function getAudienceRecipients(
  users: UserProfile[],
  partners: PartnerStore[],
  segment: AudienceSegment,
  customRaw = '',
  externalRecipients: BroadcastRecipient[] = []
): BroadcastRecipient[] {
  const activeUsers = users.filter((u) => u.ativo);
  const activePartners = partners.filter((p) => p.ativo);
  const results: BroadcastRecipient[] = [];
  const seenKeys = new Set<string>();

  const pushUnique = (item: BroadcastRecipient) => {
    const phoneKey = normalizeBrPhone(item.whatsapp);
    const emailKey = item.email.trim().toLowerCase();
    const dedupeKey = phoneKey || emailKey || item.id;
    if (seenKeys.has(dedupeKey)) return;
    seenKeys.add(dedupeKey);
    results.push(item);
  };

  if (segment === 'personalizada') {
    parseCustomContacts(customRaw).forEach(pushUnique);
    return results;
  }

  if (segment === 'supabase') {
    externalRecipients.forEach(pushUnique);
    if (customRaw.trim()) {
      parseCustomContacts(customRaw).forEach(pushUnique);
    }
    return results;
  }

  if (segment === 'todos') {
    // Prioritize real Supabase contacts first when targeting the entire active base
    externalRecipients.forEach(pushUnique);
  }

  if (segment === 'todos' || segment === 'compradores') {
    activeUsers
      .filter((u) => segment === 'todos' || u.role === 'comprador')
      .forEach((u) =>
        pushUnique({
          id: u.id,
          nome: u.nome,
          email: u.email,
          whatsapp: u.telefone,
          origem: u.role === 'comprador' ? 'Comprador' : u.role.toUpperCase(),
        })
      );
  }

  if (segment === 'vendedores') {
    externalRecipients
      .filter((r) => /anunciante|vendedor/i.test(r.origem))
      .forEach(pushUnique);
    activeUsers
      .filter((u) => u.role === 'vendedor')
      .forEach((u) =>
        pushUnique({
          id: u.id,
          nome: u.nome,
          email: u.email,
          whatsapp: u.telefone,
          origem: 'Vendedor',
        })
      );
  }

  if (segment === 'todos' || segment === 'revendas') {
    externalRecipients
      .filter((r) => /revenda/i.test(r.origem))
      .forEach(pushUnique);
    activeUsers
      .filter((u) => u.role === 'revenda')
      .forEach((u) =>
        pushUnique({
          id: u.id,
          nome: u.nome,
          email: u.email,
          whatsapp: u.telefone,
          origem: 'Conta Revenda',
        })
      );

    activePartners.forEach((p) =>
      pushUnique({
        id: `partner-${p.id}`,
        nome: p.nome,
        email: '',
        whatsapp: p.whatsapp || p.telefone,
        origem: `Revenda (${p.estado})`,
      })
    );
  }

  if (customRaw.trim()) {
    parseCustomContacts(customRaw).forEach(pushUnique);
  }

  return results;
}

function getTruckCarroceriaLabel(t: TruckItem): string {
  return (
    t.carroceria?.trim() ||
    inferImplementFromTruckText(`${t.titulo || ''} ${t.descricao || ''}`) ||
    t.tracao ||
    'Pesado'
  );
}

export function buildWhatsAppBroadcastText(
  trucks: TruckItem[],
  headerText: string,
  footerText: string,
  sitePhone: string,
  baseUrl = 'https://caminhoesavenda.com',
  formatOptions: WhatsAppBroadcastFormatOptions = {}
): string {
  const {
    templateId = 'feirao',
    showPrice = true,
    showKm = true,
    showCarroceria = true,
    showLocation = true,
    showCleanLink = true,
    showDisponivelBadge = true,
    customCommercialNote = '',
  } = formatOptions;

  const cleanHeader = headerText.trim() || WHATSAPP_TEMPLATES[templateId]?.header || WHATSAPP_TEMPLATES.feirao.header;
  const cleanFooter = footerText.trim() || WHATSAPP_TEMPLATES[templateId]?.footer || WHATSAPP_TEMPLATES.feirao.footer;
  const commercialLine = customCommercialNote.trim();

  if (trucks.length === 0) {
    return `*${cleanHeader}*\n\nSelecione ao menos um veículo no catálogo para montar o disparo.\n\nAtendimento: ${sitePhone}`;
  }

  if (templateId === 'lista_rapida') {
    const compactRows = trucks.map((t, idx) => {
      const parts: string[] = [
        `*${idx + 1}.* ${t.titulo} (${t.ano_fabricacao}/${t.ano_modelo})`,
      ];
      if (showCarroceria) parts.push(getTruckCarroceriaLabel(t));
      if (showLocation) parts.push(`${t.cidade}/${t.estado}`);
      if (showPrice) parts.push(`*${formatBRL(t.preco)}*`);
      if (showDisponivelBadge) parts.push('Disponível à venda');
      const line1 = parts.join(' · ');
      const line2 = showCleanLink ? `   Link: ${buildTruckListingUrl(t, baseUrl)}` : '';
      return [line1, line2].filter(Boolean).join('\n');
    });

    return [
      `*${cleanHeader}*`,
      '',
      compactRows.join('\n\n'),
      commercialLine ? `\n*Condição:* ${commercialLine}` : '',
      '',
      cleanFooter,
      `Atendimento: ${sitePhone}`,
    ]
      .filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))
      .join('\n');
  }

  if (templateId === 'disponivel_estado') {
    const groupedByUF = new Map<string, TruckItem[]>();
    for (const t of trucks) {
      const uf = (t.estado || 'BR').toUpperCase();
      const list = groupedByUF.get(uf) || [];
      list.push(t);
      groupedByUF.set(uf, list);
    }

    const stateBlocks: string[] = [];
    for (const [uf, ufTrucks] of groupedByUF.entries()) {
      const items = ufTrucks.map((t) => {
        const carroceria = getTruckCarroceriaLabel(t);
        const detailTokens = [
          `Ano ${t.ano_fabricacao}/${t.ano_modelo}`,
          showCarroceria ? carroceria : '',
          showKm ? (t.quilometragem > 0 ? `${t.quilometragem.toLocaleString('pt-BR')} km` : 'Zero km') : '',
          showDisponivelBadge ? 'Disponível à venda' : '',
          showLocation ? `${t.cidade}/${t.estado}` : '',
        ].filter(Boolean);

        return [
          `• *${t.titulo}*`,
          `  ${detailTokens.join(' | ')}`,
          showPrice ? `  Valor: *${formatBRL(t.preco)}*` : '',
          showCleanLink ? `  Link: ${buildTruckListingUrl(t, baseUrl)}` : '',
        ]
          .filter(Boolean)
          .join('\n');
      });

      stateBlocks.push(`*ESTADO ${uf} (${ufTrucks.length} ${ufTrucks.length === 1 ? 'veículo' : 'veículos'})*\n${items.join('\n\n')}`);
    }

    return [
      `*${cleanHeader}*`,
      `_${trucks.length} ${trucks.length === 1 ? 'caminhão disponível à venda' : 'caminhões disponíveis à venda'}_`,
      '',
      stateBlocks.join('\n\n'),
      commercialLine ? `\n*Condição:* ${commercialLine}` : '',
      '',
      cleanFooter,
      `Atendimento da plataforma: ${sitePhone}`,
    ]
      .filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))
      .join('\n');
  }

  if (templateId === 'ficha_individual') {
    const cards = trucks.map((t, idx) => {
      const carroceria = getTruckCarroceriaLabel(t);
      const kmStr = t.quilometragem > 0 ? `${t.quilometragem.toLocaleString('pt-BR')} km` : 'Novo / Sem uso';
      return [
        `*${idx + 1}. ${t.titulo.toUpperCase()}*`,
        `• *Ano/Modelo:* ${t.ano_fabricacao}/${t.ano_modelo}`,
        showCarroceria ? `• *Carroceria:* ${carroceria}` : '',
        showDisponivelBadge ? `• *Situação:* Disponível à venda` : '',
        showKm ? `• *KM:* ${kmStr}` : '',
        showLocation ? `• *Local:* ${t.cidade}/${t.estado}` : '',
        showPrice ? `• *Valor:* *${formatBRL(t.preco)}*` : '',
        commercialLine ? `• *Observação:* ${commercialLine}` : '',
        showCleanLink ? `Link direto: ${buildTruckListingUrl(t, baseUrl)}` : '',
      ]
        .filter(Boolean)
        .join('\n');
    });

    return [
      `*${cleanHeader}*`,
      `_${trucks.length} ${trucks.length === 1 ? 'anúncio selecionado' : 'anúncios selecionados'} no portal_`,
      '',
      cards.join('\n\n'),
      '',
      cleanFooter,
      `Atendimento da plataforma: ${sitePhone}`,
    ].join('\n');
  }

  const lines = trucks.map((t, idx) => {
    const kmStr = t.quilometragem > 0 ? `${t.quilometragem.toLocaleString('pt-BR')} km` : 'Novo / Sem uso';
    const carroceria = getTruckCarroceriaLabel(t);
    const badges: string[] = [];
    if (showDisponivelBadge) badges.push('Disponível à venda');
    if (t.verificado) badges.push('Cadastro conferido');
    if (t.abaixo_fipe) badges.push('Abaixo da FIPE');
    const badgeLine = badges.length > 0 ? ` [${badges.join(' • ')}]` : '';

    const specParts = [
      `Ano: ${t.ano_fabricacao}/${t.ano_modelo}`,
      showCarroceria ? carroceria : '',
      showKm ? kmStr : '',
      showLocation ? `${t.cidade}/${t.estado}` : '',
    ].filter(Boolean);

    return [
      `*${idx + 1}. ${t.titulo}*${badgeLine}`,
      specParts.join(' | '),
      showPrice ? `Valor: *${formatBRL(t.preco)}*` : '',
      showCleanLink ? `Ver anúncio: ${buildTruckListingUrl(t, baseUrl)}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  });

  return [
    `*${cleanHeader}*`,
    `_${trucks.length} ${trucks.length === 1 ? 'anúncio selecionado' : 'anúncios selecionados'} no portal_`,
    '',
    lines.join('\n\n'),
    commercialLine ? `\n*Condição Comercial:* ${commercialLine}` : '',
    '',
    cleanFooter,
    `Atendimento da plataforma: ${sitePhone}`,
  ]
    .filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))
    .join('\n');
}

/**
 * Generates clean concatenated links in batch (without numbers or hyphens at the end),
 * e.g. https://caminhoesavenda.com/caminhoes/fordcargo1119avendasc
 */
export function buildBatchCleanLinksText(
  trucks: TruckItem[],
  baseUrl = 'https://caminhoesavenda.com',
  mode: 'urls_only' | 'with_title' = 'with_title'
): string {
  if (trucks.length === 0) return '';
  return trucks
    .map((t, idx) => {
      const url = buildTruckListingUrl(t, baseUrl);
      if (mode === 'urls_only') return url;
      const carroceria = getTruckCarroceriaLabel(t);
      return `${idx + 1}. ${t.titulo} (${t.ano_fabricacao}/${t.ano_modelo} · ${carroceria} · ${t.estado}) — ${formatBRL(t.preco)}\n${url}`;
    })
    .join(mode === 'urls_only' ? '\n' : '\n\n');
}

/**
 * Generates individual ready-to-share cards for each selected truck so the user can
 * copy or send 1 specific truck card or copy all cards at once in Mass Broadcast.
 */
export function buildIndividualTruckCards(
  trucks: TruckItem[],
  sitePhone: string,
  baseUrl = 'https://caminhoesavenda.com',
  options: WhatsAppBroadcastFormatOptions = {}
): Array<{
  truck: TruckItem;
  cleanSlug: string;
  cleanUrl: string;
  carroceria: string;
  text: string;
}> {
  const {
    showPrice = true,
    showKm = true,
    showCarroceria = true,
    showLocation = true,
    showCleanLink = true,
    showDisponivelBadge = true,
    customCommercialNote = '',
  } = options;

  return trucks.map((t) => {
    const cleanSlug = buildTruckCleanSlug(t);
    const cleanUrl = buildTruckListingUrl(t, baseUrl);
    const carroceria = getTruckCarroceriaLabel(t);
    const kmStr = t.quilometragem > 0 ? `${t.quilometragem.toLocaleString('pt-BR')} km` : 'Zero km';
    const phone = t.whatsapp || t.telefone || sitePhone;

    const lines = [
      `*${t.titulo.toUpperCase()}*`,
      showDisponivelBadge ? `*DISPONÍVEL À VENDA — ${t.estado.toUpperCase()}*` : '',
      '',
      `• *Ano/Modelo:* ${t.ano_fabricacao}/${t.ano_modelo}`,
      showCarroceria ? `• *Carroceria:* ${carroceria}` : '',
      showKm ? `• *Quilometragem:* ${kmStr}` : '',
      showLocation ? `• *Localização:* ${t.cidade}/${t.estado}` : '',
      showPrice ? `• *Valor:* *${formatBRL(t.preco)}*` : '',
      customCommercialNote.trim() ? `• *Destaque:* ${customCommercialNote.trim()}` : '',
      '',
      `WhatsApp: ${phone}`,
      showCleanLink ? `Link direto: ${cleanUrl}` : '',
    ].filter((line, idx, arr) => {
      if (line === '' && (idx === 0 || arr[idx - 1] === '')) return false;
      return line !== undefined;
    });

    return {
      truck: t,
      cleanSlug,
      cleanUrl,
      carroceria,
      text: lines.join('\n').trim(),
    };
  });
}

export function buildSocialMediaPack(
  trucks: TruckItem[],
  preset: 'instagram' | 'facebook' | 'stories',
  baseUrl = 'https://caminhoesavenda.com'
): string {
  if (trucks.length === 0) {
    return 'Selecione veículos no catálogo para gerar legendas prontas para redes sociais.';
  }

  if (preset === 'stories') {
    return trucks
      .map(
        (t, idx) =>
          `[SLIDE ${idx + 1}] ${t.titulo.toUpperCase()}\n` +
          `${t.ano_fabricacao}/${t.ano_modelo} • ${getTruckCarroceriaLabel(t)} • Disponível à venda (${t.cidade}/${t.estado})\n` +
          `POR ${formatBRL(t.preco)} — Link: ${buildTruckListingUrl(t, baseUrl)}`
      )
      .join('\n\n---\n\n');
  }

  const listBlock = trucks
    .map(
      (t, idx) =>
        `${idx + 1}) ${t.titulo} (${t.ano_fabricacao}/${t.ano_modelo} · ${getTruckCarroceriaLabel(t)}) — ${formatBRL(t.preco)} | ${t.cidade}/${t.estado}\n   Link: ${buildTruckListingUrl(t, baseUrl)}`
    )
    .join('\n');

  const hashtags =
    preset === 'instagram'
      ? '#CaminhoesAVenda #Caminhao #TransporteRodoviario #Caminhoneiro #Carretas #FrotaPesada #Scania #Volvo #MercedesBenz'
      : '#CaminhoesAVenda #ClassificadosDeCaminhoes #VeiculosPesados #CompraEVenda #Brasil';

  return [
    `SELEÇÃO ESPECIAL — ${trucks.length} ANÚNCIOS PUBLICADOS NO PORTAL`,
    '',
    listBlock,
    '',
    'Anúncios publicados por parceiros e proprietários em todo o Brasil. Consulte disponibilidade e negocie diretamente com o anunciante.',
    'Acesse o link limpo de cada caminhão ou o portal para ver detalhes fornecidos pelo anunciante.',
    '',
    hashtags,
  ].join('\n');
}

function escapeCsvCell(value: string | number | boolean | undefined): string {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildCatalogCsv(
  trucks: TruckItem[],
  baseUrl = 'https://caminhoesavenda.com'
): string {
  const headers = [
    'id',
    'titulo',
    'marca',
    'modelo',
    'categoria',
    'ano',
    'preco_brl',
    'quilometragem',
    'cidade',
    'estado',
    'destaque',
    'verificado',
    'url_anuncio',
    'url_imagem',
  ];

  const rows = trucks.map((t) => [
    t.id,
    t.titulo,
    t.marca,
    t.modelo,
    t.perfil,
    `${t.ano_fabricacao}/${t.ano_modelo}`,
    t.preco,
    t.quilometragem,
    t.cidade,
    t.estado,
    t.destaque ? 'Sim' : 'Nao',
    t.verificado ? 'Sim' : 'Nao',
    buildTruckListingUrl(t, baseUrl),
    t.imagens?.[0]?.image_url || '',
  ]);

  return [headers, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
}

export function buildRecipientsCsv(recipients: BroadcastRecipient[]): string {
  const headers = ['id', 'nome', 'email', 'whatsapp', 'origem'];
  const rows = recipients.map((r) => [r.id, r.nome, r.email, r.whatsapp, r.origem]);
  return [headers, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildEmailNewsletterHtml(
  subject: string,
  intro: string,
  trucks: TruckItem[],
  sitePhone: string,
  siteEmail: string,
  baseUrl = 'https://caminhoesavenda.com'
): string {
  const cardsHtml = trucks
    .map(
      (t) => `
      <tr>
        <td style="padding:16px;border-bottom:1px solid #e2e8f0;font-family:Arial,sans-serif;">
          <div style="font-size:16px;font-weight:700;color:#0f172a;margin-bottom:4px;">${escapeHtml(t.titulo)}</div>
          <div style="font-size:13px;color:#475569;margin-bottom:8px;">
            ${t.ano_fabricacao}/${t.ano_modelo} · ${escapeHtml(getTruckCarroceriaLabel(t))} · ${t.quilometragem.toLocaleString('pt-BR')} km · ${escapeHtml(t.cidade)}/${escapeHtml(t.estado)}
          </div>
          <div style="font-size:18px;font-weight:800;color:#15803d;margin-bottom:10px;">${escapeHtml(formatBRL(t.preco))}</div>
          <a href="${escapeHtml(buildTruckListingUrl(t, baseUrl))}" style="display:inline-block;background:#1d4ed8;color:#ffffff;text-decoration:none;padding:10px 18px;border-radius:8px;font-size:13px;font-weight:700;">Ver Oferta Completa</a>
        </td>
      </tr>`
    )
    .join('\n');

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head><meta charset="utf-8" /><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:24px;background:#f1f5f9;font-family:Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:640px;margin:0 auto;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #cbd5e1;">
    <tr>
      <td style="background:#0a1633;color:#ffffff;padding:24px;">
        <div style="font-size:20px;font-weight:800;letter-spacing:0.3px;">CAMINHÕES À VENDA</div>
        <div style="font-size:14px;color:#cbd5e1;margin-top:6px;">${escapeHtml(subject)}</div>
      </td>
    </tr>
    <tr>
      <td style="padding:20px 16px;font-size:14px;color:#334155;line-height:1.6;">
        ${escapeHtml(intro)}
      </td>
    </tr>
    ${cardsHtml}
    <tr>
      <td style="padding:18px;background:#f8fafc;font-size:12px;color:#64748b;text-align:center;">
        <div>Atendimento da plataforma: ${escapeHtml(sitePhone)} · ${escapeHtml(siteEmail)}</div>
        <div style="margin-top:6px;font-size:11px;color:#94a3b8;">Anúncios publicados por terceiros. Informações, valores e disponibilidade são fornecidos pelos anunciantes e sujeitos à confirmação direta.</div>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function computeCampaignSummary(campaigns: BroadcastCampaign[]) {
  const totalCampaigns = campaigns.length;
  const totalReach = campaigns.reduce((acc, c) => acc + c.destinatarios_count, 0);
  const totalTrucksPromoted = campaigns.reduce((acc, c) => acc + c.veiculos_count, 0);
  const sentCount = campaigns.filter((c) => c.status === 'enviada').length;
  const preparedCount = campaigns.filter((c) => c.status === 'ativa' || c.status === 'agendada').length;
  const activeCount = campaigns.filter((c) => c.status === 'enviada' || c.status === 'ativa').length;
  return {
    totalCampaigns,
    totalReach,
    totalTrucksPromoted,
    activeCount,
    sentCount,
    preparedCount,
  };
}
