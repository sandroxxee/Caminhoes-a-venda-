import { TruckItem } from '../types';
import { BroadcastRecipient, formatBRL, normalizeBrPhone } from './massBroadcast';
import { buildTruckListingUrl } from './smartShare';

export type ExtraShareChannelId =
  | 'telegram'
  | 'linkedin'
  | 'twitter_x'
  | 'sms'
  | 'vitrine_qr'
  | 'portais_externos';

export type ExternalPortalFormat = 'olx' | 'mercadolivre' | 'marketplace';

export interface SmsBroadcastPayload {
  text: string;
  chars: number;
  segments: number;
}

export interface TwitterXThreadPayload {
  tweets: string[];
  firstTweet: string;
  fullThread: string;
  tweetCount: number;
}

function sanitizeBaseUrl(baseUrl?: string): string {
  const cleaned = (baseUrl || 'https://caminhoesavenda.com').trim().replace(/\/+$/, '');
  return cleaned || 'https://caminhoesavenda.com';
}

function escapeXml(value: string | number | boolean | undefined): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function escapeHtml(value: string | number | undefined): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeCsvCell(value: string | number | undefined): string {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Generates a direct shareable showcase URL that filters `/caminhoes`
 * to the exact selected vehicle batch (or direct detail URL when 1 truck is chosen).
 */
export function buildShowcaseShareUrl(trucks: TruckItem[], baseUrl?: string): string {
  const root = sanitizeBaseUrl(baseUrl);
  if (trucks.length === 0) {
    return `${root}/caminhoes`;
  }
  if (trucks.length === 1) {
    return buildTruckListingUrl(trucks[0], root);
  }
  const idsParam = trucks
    .slice(0, 25)
    .map((t) => encodeURIComponent(t.id))
    .join(',');
  return `${root}/caminhoes?ids=${idsParam}`;
}

/**
 * Telegram channels & trucker groups copy (clean formatting + direct links).
 */
export function buildTelegramBroadcastText(
  trucks: TruckItem[],
  campaignTitle: string,
  sitePhone: string,
  baseUrl?: string
): string {
  const root = sanitizeBaseUrl(baseUrl);
  const title = campaignTitle.trim() || 'Seleção Especial de Veículos Pesados';

  if (trucks.length === 0) {
    return `${title}\n\nSelecione ao menos um veículo no catálogo para montar o envio no Telegram.\nAtendimento: ${sitePhone}`;
  }

  const items = trucks.map((t, idx) => {
    const km = t.quilometragem > 0 ? `${t.quilometragem.toLocaleString('pt-BR')} km` : 'Zero km';
    const tags: string[] = [];
    if (t.verificado) tags.push('Cadastro conferido');
    if (t.abaixo_fipe) tags.push('Abaixo da FIPE');
    const tagLine = tags.length > 0 ? ` · ${tags.join(' · ')}` : '';
    return [
      `${idx + 1}. ${t.titulo} (${t.ano_fabricacao}/${t.ano_modelo})`,
      `   ${km} · ${t.cidade}/${t.estado}${tagLine}`,
      `   Valor: ${formatBRL(t.preco)}`,
      `   Anúncio: ${buildTruckListingUrl(t, root)}`,
    ].join('\n');
  });

  return [
    title.toUpperCase(),
    `${trucks.length} ${trucks.length === 1 ? 'veículo anunciado' : 'veículos anunciados'} no portal Caminhões à Venda`,
    '',
    items.join('\n\n'),
    '',
    `Vitrine completa do lote: ${buildShowcaseShareUrl(trucks, root)}`,
    `Atendimento direto: ${sitePhone}`,
  ].join('\n');
}

export function buildTelegramShareUrl(shareUrl: string, text: string): string {
  // Telegram share URL has practical query length limits; cap cleanly for reliable deep-link opening
  const compactText = text.length > 1400 ? `${text.slice(0, 1397)}...` : text;
  return `https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(compactText)}`;
}

/**
 * LinkedIn B2B executive post tailored for fleet managers, logistics directors, and carriers.
 */
export function buildLinkedInB2BPost(
  trucks: TruckItem[],
  campaignTitle: string,
  sitePhone: string,
  baseUrl?: string
): string {
  const root = sanitizeBaseUrl(baseUrl);
  const title = campaignTitle.trim() || 'Renovação de Frota Pesada — Anúncios no Portal';

  if (trucks.length === 0) {
    return 'Selecione veículos no catálogo para gerar uma publicação B2B para frotistas e transportadoras no LinkedIn.';
  }

  const totalValue = trucks.reduce((acc, t) => acc + t.preco, 0);
  const rows = trucks.map((t) => {
    const km = t.quilometragem > 0 ? `${t.quilometragem.toLocaleString('pt-BR')} km` : '0 km';
    const fipeNote = t.abaixo_fipe ? ' (Abaixo da FIPE)' : '';
    return `• ${t.titulo} | ${t.ano_fabricacao}/${t.ano_modelo} | ${km} | ${t.cidade}/${t.estado} — ${formatBRL(t.preco)}${fipeNote}`;
  });

  return [
    `${title}`,
    '',
    `Reunimos uma seleção de ${trucks.length} ${trucks.length === 1 ? 'veículo pesado anunciado' : 'veículos pesados anunciados'} no portal (valor total anunciado de ${formatBRL(totalValue)}) por parceiros e anunciantes independentes para transportadoras, operadores logísticos e revendas:`,
    '',
    rows.join('\n'),
    '',
    'Negociação diretamente entre comprador e vendedor. Disponibilidade, vistoria presencial, documentação e eventuais condições de financiamento devem ser confirmadas diretamente com o anunciante.',
    '',
    `Confira a vitrine completa dos anúncios: ${buildShowcaseShareUrl(trucks, root)}`,
    `Atendimento da plataforma: ${sitePhone}`,
    '',
    '#Logistica #TransporteRodoviario #GestaoDeFrotas #CaminhoesPesados #FrotaPesada #CaminhoesAVenda',
  ].join('\n');
}

export function buildLinkedInShareUrl(shareUrl: string): string {
  return `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(shareUrl)}`;
}

/**
 * X / Twitter concise thread builder respecting the 280-character limit per post.
 */
export function buildTwitterXThread(
  trucks: TruckItem[],
  campaignTitle: string,
  baseUrl?: string
): TwitterXThreadPayload {
  const root = sanitizeBaseUrl(baseUrl);
  const title = campaignTitle.trim() || 'Feirão de Caminhões';

  if (trucks.length === 0) {
    const empty = 'Selecione veículos no catálogo para montar uma thread pronta para o X / Twitter.';
    return { tweets: [empty], firstTweet: empty, fullThread: empty, tweetCount: 0 };
  }

  const totalPosts = trucks.length + 1;
  const showcaseUrl = buildShowcaseShareUrl(trucks, root);
  const intro =
    `1/${totalPosts} ${title}: ${trucks.length} ${trucks.length === 1 ? 'oferta selecionada' : 'ofertas selecionadas'} no portal Caminhões à Venda. Confira a vitrine: ${showcaseUrl} #CaminhoesAVenda`;

  const vehicleTweets = trucks.map((t, idx) => {
    const pos = `${idx + 2}/${totalPosts}`;
    const url = buildTruckListingUrl(t, root);
    const body = `${pos} ${t.titulo} (${t.ano_fabricacao}/${t.ano_modelo}) · ${t.cidade}/${t.estado} · ${formatBRL(t.preco)} → ${url}`;
    return body.length <= 280 ? body : `${body.slice(0, 277)}...`;
  });

  const tweets = [intro.length <= 280 ? intro : `${intro.slice(0, 277)}...`, ...vehicleTweets];
  return {
    tweets,
    firstTweet: tweets[0],
    fullThread: tweets.join('\n\n---\n\n'),
    tweetCount: tweets.length,
  };
}

export function buildTwitterXShareUrl(tweetText: string): string {
  const capped = tweetText.length > 275 ? `${tweetText.slice(0, 272)}...` : tweetText;
  return `https://twitter.com/intent/tweet?text=${encodeURIComponent(capped)}`;
}

/**
 * Compact GSM-friendly SMS message for truck drivers on highways with limited mobile data.
 */
export function buildSmsBroadcastMessage(
  trucks: TruckItem[],
  sitePhone: string,
  baseUrl?: string
): SmsBroadcastPayload {
  const root = sanitizeBaseUrl(baseUrl);
  const showcaseUrl = buildShowcaseShareUrl(trucks, root);

  if (trucks.length === 0) {
    const text = `Caminhoes a Venda: confira anuncios atualizados em ${showcaseUrl} ou fale em ${sitePhone}.`;
    return {
      text,
      chars: text.length,
      segments: Math.max(1, Math.ceil(text.length / 160)),
    };
  }

  const first = trucks[0];
  const othersCount = trucks.length - 1;
  const extraLabel =
    othersCount > 0 ? ` + ${othersCount} ${othersCount === 1 ? 'oferta' : 'ofertas'}` : '';
  const text = `Caminhoes a Venda: ${first.titulo} (${first.ano_fabricacao}/${first.ano_modelo}) por ${formatBRL(first.preco)}${extraLabel}. Veja o lote: ${showcaseUrl} | Info: ${sitePhone}`;

  return {
    text,
    chars: text.length,
    segments: Math.max(1, Math.ceil(text.length / 160)),
  };
}

export function buildSmsDeepLink(phone: string, text: string): string {
  const digits = normalizeBrPhone(phone);
  const encoded = encodeURIComponent(text);
  return digits ? `sms:+${digits}?body=${encoded}` : `sms:?body=${encoded}`;
}

export function buildSmsBulkCsv(recipients: BroadcastRecipient[], message: string): string {
  const headers = ['nome', 'telefone_e164', 'origem', 'mensagem_sms'];
  const rows = recipients
    .map((r) => {
      const normalized = normalizeBrPhone(r.whatsapp);
      if (!normalized) return null;
      return [r.nome, `+${normalized}`, r.origem, message];
    })
    .filter((row): row is string[] => row !== null);

  return [headers, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
}

/**
 * Clean classifieds copy tailored for OLX, Mercado Livre, and Facebook Marketplace
 * (avoids external links inside body when portals restrict URLs).
 */
export function buildClassifiedsPasteText(
  trucks: TruckItem[],
  sitePhone: string,
  portal: ExternalPortalFormat
): string {
  if (trucks.length === 0) {
    return 'Selecione veículos no catálogo para gerar fichas prontas para OLX, Mercado Livre e Marketplace.';
  }

  const portalNote =
    portal === 'olx'
      ? 'Anúncio formatado para OLX Autos (sem links externos bloqueados).'
      : portal === 'mercadolivre'
        ? 'Descrição técnica formatada para Mercado Livre Veículos.'
        : 'Ficha rápida formatada para Facebook Marketplace.';

  const blocks = trucks.map((t, idx) => {
    const km = t.quilometragem > 0 ? `${t.quilometragem.toLocaleString('pt-BR')} km` : 'Zero km';
    const lines = [
      `=== ANÚNCIO ${idx + 1}: ${t.titulo.toUpperCase()} ===`,
      `Título sugerido: ${t.titulo} ${t.ano_fabricacao}/${t.ano_modelo} - ${t.cidade}/${t.estado}`,
      `Valor: ${formatBRL(t.preco)}`,
      '',
      'Ficha Técnica:',
      `- Marca / Modelo: ${t.marca} ${t.modelo}`,
      `- Ano Fabricação/Modelo: ${t.ano_fabricacao}/${t.ano_modelo}`,
      `- Quilometragem: ${km}`,
      t.tracao ? `- Tração: ${t.tracao}` : null,
      t.cambio ? `- Câmbio: ${t.cambio}` : null,
      t.carroceria ? `- Implemento/Carroceria: ${t.carroceria}` : null,
      `- Localização: ${t.cidade} - ${t.estado}`,
      t.verificado ? '- Cadastro conferido no portal (confirme documentação e condições diretamente com o anunciante)' : null,
      t.abaixo_fipe ? '- Valor informado abaixo da tabela FIPE' : null,
      '',
      t.descricao ? `Observações do anunciante: ${t.descricao}` : null,
      portal === 'olx' || portal === 'mercadolivre'
        ? `Consulte disponibilidade, vistoria presencial e condições diretamente: ${sitePhone}.`
        : `Interessou? Envie mensagem no chat ou chame no telefone/WhatsApp ${sitePhone}.`,
    ].filter((line): line is string => line !== null);

    return lines.join('\n');
  });

  return `${portalNote}\n\n${blocks.join('\n\n' + '-'.repeat(44) + '\n\n')}`;
}

/**
 * Structured JSON feed for partner portals, ERPs, and dealership integrators.
 */
export function buildPartnerCatalogJson(
  trucks: TruckItem[],
  campaignTitle: string,
  baseUrl?: string
): string {
  const root = sanitizeBaseUrl(baseUrl);
  const payload = {
    portal: 'Caminhões à Venda',
    campanha: campaignTitle.trim() || 'Lote de Divulgação',
    gerado_em: new Date().toISOString(),
    total_veiculos: trucks.length,
    vitrine_url: buildShowcaseShareUrl(trucks, root),
    veiculos: trucks.map((t) => ({
      id: t.id,
      titulo: t.titulo,
      marca: t.marca,
      modelo: t.modelo,
      categoria: t.perfil,
      ano_fabricacao: t.ano_fabricacao,
      ano_modelo: t.ano_modelo,
      preco_brl: t.preco,
      quilometragem: t.quilometragem,
      cidade: t.cidade,
      estado: t.estado,
      tracao: t.tracao || null,
      cambio: t.cambio || null,
      verificado: t.verificado,
      abaixo_fipe: t.abaixo_fipe,
      url: buildTruckListingUrl(t, root),
      imagem_principal: t.imagens?.[0]?.image_url || '',
    })),
  };
  return JSON.stringify(payload, null, 2);
}

/**
 * Standards-compliant XML catalog feed for classifieds integrators & vehicle portals.
 */
export function buildPartnerCatalogXml(
  trucks: TruckItem[],
  campaignTitle: string,
  baseUrl?: string
): string {
  const root = sanitizeBaseUrl(baseUrl);
  const itemsXml = trucks
    .map(
      (t) => `  <veiculo id="${escapeXml(t.id)}">
    <titulo>${escapeXml(t.titulo)}</titulo>
    <marca>${escapeXml(t.marca)}</marca>
    <modelo>${escapeXml(t.modelo)}</modelo>
    <categoria>${escapeXml(t.perfil)}</categoria>
    <ano>${escapeXml(`${t.ano_fabricacao}/${t.ano_modelo}`)}</ano>
    <preco_brl>${escapeXml(t.preco)}</preco_brl>
    <quilometragem>${escapeXml(t.quilometragem)}</quilometragem>
    <cidade>${escapeXml(t.cidade)}</cidade>
    <estado>${escapeXml(t.estado)}</estado>
    <verificado>${t.verificado ? 'true' : 'false'}</verificado>
    <abaixo_fipe>${t.abaixo_fipe ? 'true' : 'false'}</abaixo_fipe>
    <url>${escapeXml(buildTruckListingUrl(t, root))}</url>
    <imagem>${escapeXml(t.imagens?.[0]?.image_url || '')}</imagem>
  </veiculo>`
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<catalogo portal="Caminhões à Venda" campanha="${escapeXml(campaignTitle.trim() || 'Lote de Divulgação')}" total="${trucks.length}">
${itemsXml}
</catalogo>`;
}

/**
 * Standalone printable HTML showroom sheet with embedded scannable QR Code SVG.
 */
export function buildPrintableShowcaseHtml(
  trucks: TruckItem[],
  campaignTitle: string,
  sitePhone: string,
  siteEmail: string,
  showcaseUrl: string,
  qrSvgMarkup: string
): string {
  const title = campaignTitle.trim() || 'Vitrine de Ofertas — Caminhões à Venda';
  const rows = trucks
    .map(
      (t) => `
      <tr>
        <td style="padding:12px 14px;border-bottom:1px solid #e2e8f0;font-weight:700;color:#0f172a;">${escapeHtml(t.titulo)}</td>
        <td style="padding:12px 14px;border-bottom:1px solid #e2e8f0;color:#334155;">${t.ano_fabricacao}/${t.ano_modelo}</td>
        <td style="padding:12px 14px;border-bottom:1px solid #e2e8f0;color:#334155;">${t.quilometragem.toLocaleString('pt-BR')} km</td>
        <td style="padding:12px 14px;border-bottom:1px solid #e2e8f0;color:#334155;">${escapeHtml(t.cidade)}/${escapeHtml(t.estado)}</td>
        <td style="padding:12px 14px;border-bottom:1px solid #e2e8f0;font-weight:800;color:#15803d;text-align:right;white-space:nowrap;">${escapeHtml(formatBRL(t.preco))}</td>
      </tr>`
    )
    .join('\n');

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(title)}</title>
</head>
<body style="margin:0;padding:28px;background:#f8fafc;font-family:Arial,Helvetica,sans-serif;color:#0f172a;">
  <div style="max-width:860px;margin:0 auto;background:#ffffff;border:1px solid #cbd5e1;border-radius:14px;overflow:hidden;">
    <div style="background:#0a1633;color:#ffffff;padding:24px 28px;display:flex;justify-content:space-between;align-items:center;gap:20px;">
      <div>
        <div style="font-size:12px;letter-spacing:1.2px;text-transform:uppercase;color:#38bdf8;font-weight:700;">Caminhões à Venda · Vitrine de Anúncios</div>
        <h1 style="margin:6px 0 6px;font-size:24px;line-height:1.2;">${escapeHtml(title)}</h1>
        <div style="font-size:13px;color:#cbd5e1;">${trucks.length} ${trucks.length === 1 ? 'veículo selecionado' : 'veículos selecionados'} · Atendimento: ${escapeHtml(sitePhone)}</div>
      </div>
      <div style="background:#ffffff;padding:10px;border-radius:10px;width:112px;height:112px;flex-shrink:0;">
        ${qrSvgMarkup}
      </div>
    </div>
    <div style="padding:22px 28px;">
      <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;font-size:13px;">
        <thead>
          <tr style="background:#f1f5f9;text-align:left;color:#475569;font-size:12px;">
            <th style="padding:10px 14px;">Veículo</th>
            <th style="padding:10px 14px;">Ano</th>
            <th style="padding:10px 14px;">KM</th>
            <th style="padding:10px 14px;">Local</th>
            <th style="padding:10px 14px;text-align:right;">Valor</th>
          </tr>
        </thead>
        <tbody>
          ${rows}
        </tbody>
      </table>
      <div style="margin-top:20px;padding-top:14px;border-top:1px solid #e2e8f0;font-size:12px;color:#475569;display:flex;justify-content:space-between;flex-wrap:wrap;gap:10px;">
        <span>Aponte a câmera para o QR Code ou acesse: <strong>${escapeHtml(showcaseUrl)}</strong></span>
        <span>${escapeHtml(sitePhone)} · ${escapeHtml(siteEmail)}</span>
      </div>
      <div style="margin-top:10px;font-size:11px;color:#64748b;line-height:1.45;">
        Anúncios publicados por anunciantes independentes. Informações, valores e disponibilidade são fornecidos pelos anunciantes e devem ser confirmados diretamente com o responsável pela venda.
      </div>
    </div>
  </div>
</body>
</html>`;
}
