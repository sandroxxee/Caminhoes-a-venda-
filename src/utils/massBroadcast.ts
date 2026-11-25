import { TruckItem, UserProfile, PartnerStore, BroadcastCampaign, AudienceSegment } from '../types';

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

export type WhatsAppTemplateId = 'feirao' | 'abaixo_fipe' | 'novidades' | 'catalogo';

export const WHATSAPP_TEMPLATES: Record<
  WhatsAppTemplateId,
  { label: string; header: string; footer: string }
> = {
  feirao: {
    label: 'Feirão da Semana',
    header: 'FEIRÃO DE PESADOS — OFERTAS SELECIONADAS DA SEMANA',
    footer: 'Fale direto com nossa equipe comercial e negocie condições especiais de financiamento.',
  },
  abaixo_fipe: {
    label: 'Oportunidades Abaixo da FIPE',
    header: 'OPORTUNIDADES VERIFICADAS ABAIXO DA TABELA FIPE',
    footer: 'Estoque rotativo com laudo aprovado. Responda esta mensagem para reservar!',
  },
  novidades: {
    label: 'Novidades no Pátio',
    header: 'RECÉM-CHEGADOS NO PORTAL CAMINHÕES À VENDA',
    footer: 'Quer receber fotos extras ou vídeo do motor funcionando? Chame agora no WhatsApp.',
  },
  catalogo: {
    label: 'Catálogo Completo para Revendas',
    header: 'REPASSE & CATÁLOGO ATUALIZADO PARA PARCEIROS',
    footer: 'Condições exclusivas para lojistas, frotistas e revendas cadastradas.',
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
    if (t.status_publicacao === 'reprovado' || t.status_publicacao === 'arquivado') return false;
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
        email: `comercial@${p.slug}.com.br`,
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

export function buildWhatsAppBroadcastText(
  trucks: TruckItem[],
  headerText: string,
  footerText: string,
  sitePhone: string,
  baseUrl = 'https://caminhoesavenda.com'
): string {
  const cleanHeader = headerText.trim() || WHATSAPP_TEMPLATES.feirao.header;
  const cleanFooter = footerText.trim() || WHATSAPP_TEMPLATES.feirao.footer;

  if (trucks.length === 0) {
    return `*${cleanHeader}*\n\nSelecione ao menos um veículo no catálogo para montar o disparo.\n\nAtendimento: ${sitePhone}`;
  }

  const lines = trucks.map((t, idx) => {
    const kmStr = t.quilometragem > 0 ? `${t.quilometragem.toLocaleString('pt-BR')} km` : 'Novo / Sem uso';
    const badges: string[] = [];
    if (t.verificado) badges.push('Verificado');
    if (t.abaixo_fipe) badges.push('Abaixo da FIPE');
    const badgeLine = badges.length > 0 ? ` [${badges.join(' • ')}]` : '';
    return [
      `*${idx + 1}. ${t.titulo}*${badgeLine}`,
      `Ano: ${t.ano_fabricacao}/${t.ano_modelo} | ${kmStr} | ${t.cidade}/${t.estado}`,
      `Valor: *${formatBRL(t.preco)}*`,
      `Ver oferta: ${baseUrl}/caminhoes/${t.id}`,
    ].join('\n');
  });

  return [
    `*${cleanHeader}*`,
    `_${trucks.length} ${trucks.length === 1 ? 'oferta disponível' : 'ofertas selecionadas'} hoje_`,
    '',
    lines.join('\n\n'),
    '',
    cleanFooter,
    `Central de Atendimento: ${sitePhone}`,
  ].join('\n');
}

export function buildSocialMediaPack(
  trucks: TruckItem[],
  preset: 'instagram' | 'facebook' | 'stories'
): string {
  if (trucks.length === 0) {
    return 'Selecione veículos no catálogo para gerar legendas prontas para redes sociais.';
  }

  if (preset === 'stories') {
    return trucks
      .map(
        (t, idx) =>
          `[SLIDE ${idx + 1}] ${t.titulo.toUpperCase()}\n` +
          `${t.ano_fabricacao}/${t.ano_modelo} • ${t.cidade}/${t.estado}\n` +
          `POR ${formatBRL(t.preco)} — Chame no direct ou clique no link da bio!`
      )
      .join('\n\n---\n\n');
  }

  const listBlock = trucks
    .map(
      (t, idx) =>
        `${idx + 1}) ${t.titulo} (${t.ano_fabricacao}/${t.ano_modelo}) — ${formatBRL(t.preco)} | ${t.cidade}/${t.estado}`
    )
    .join('\n');

  const hashtags =
    preset === 'instagram'
      ? '#CaminhoesAVenda #Caminhao #TransporteRodoviario #Caminhoneiro #Carretas #FrotaPesada #Scania #Volvo #MercedesBenz'
      : '#CaminhoesAVenda #ClassificadosDeCaminhoes #VeiculosPesados #CompraEVenda #Brasil';

  return [
    `SELEÇÃO ESPECIAL — ${trucks.length} OPORTUNIDADES DISPONÍVEIS NO PORTAL`,
    '',
    listBlock,
    '',
    'Procedência verificada, negociação direta com revendas e proprietários em todo o Brasil.',
    'Acesse o link na bio ou envie uma mensagem para receber ficha técnica completa.',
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
    `${baseUrl}/caminhoes/${t.id}`,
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
            ${t.ano_fabricacao}/${t.ano_modelo} · ${t.quilometragem.toLocaleString('pt-BR')} km · ${escapeHtml(t.cidade)}/${escapeHtml(t.estado)}
          </div>
          <div style="font-size:18px;font-weight:800;color:#15803d;margin-bottom:10px;">${escapeHtml(formatBRL(t.preco))}</div>
          <a href="${baseUrl}/caminhoes/${encodeURIComponent(t.id)}" style="display:inline-block;background:#1d4ed8;color:#ffffff;text-decoration:none;padding:10px 18px;border-radius:8px;font-size:13px;font-weight:700;">Ver Oferta Completa</a>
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
        Atendimento: ${escapeHtml(sitePhone)} · ${escapeHtml(siteEmail)}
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
  const activeCount = campaigns.filter((c) => c.status === 'enviada' || c.status === 'ativa').length;
  return {
    totalCampaigns,
    totalReach,
    totalTrucksPromoted,
    activeCount,
  };
}
