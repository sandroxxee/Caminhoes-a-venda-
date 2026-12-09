import type { jsPDF as JsPDFType } from 'jspdf';
import { drawPdfIcon, registerDatasheetFonts, type RgbColor } from './pdfDatasheetTheme';
import { sanitizePdfText } from './truckDatasheet';
import { formatCurrencyBRL } from './bankValuation';
import {
  buildInspectionPdfFilename,
  computeInspectionMetrics,
  CONDITION_LABELS,
  IMPLEMENT_CATEGORY_LABELS,
  IMPLEMENT_RELEVANT_FIELDS,
  MANDATORY_INSPECTION_DISCLAIMER,
  PHOTO_CATEGORY_LABELS,
  type ChecklistItemRecord,
  type CommercialInspectionReport,
  type InspectionCondition,
} from './commercialInspection';

const NAVY_DARK: RgbColor = [4, 15, 38];
const NAVY_MID: RgbColor = [12, 32, 74];
const BRAND_BLUE: RgbColor = [24, 119, 242];
const GOLD: RgbColor = [250, 204, 21];
const SLATE_INK: RgbColor = [15, 23, 42];
const SLATE_MUTED: RgbColor = [71, 85, 105];
const BORDER_LIGHT: RgbColor = [203, 213, 225];
const ROW_ALT: RgbColor = [248, 250, 252];
const WHITE: RgbColor = [255, 255, 255];

interface LoadedPhotoAsset {
  id: string;
  dataUrl: string;
  format: 'JPEG' | 'PNG' | 'WEBP';
  ratio: number;
  categoria: string;
  legenda: string;
}

function getConditionColors(status: InspectionCondition): {
  bg: RgbColor;
  text: RgbColor;
  border: RgbColor;
} {
  switch (status) {
    case 'bom':
      return { bg: [220, 252, 231], text: [21, 128, 61], border: [134, 239, 172] };
    case 'regular':
      return { bg: [254, 243, 199], text: [180, 83, 9], border: [252, 211, 77] };
    case 'ruim':
      return { bg: [254, 226, 226], text: [185, 28, 28], border: [252, 165, 165] };
    case 'nao_aplicavel':
      return { bg: [241, 245, 249], text: [100, 116, 139], border: [203, 213, 225] };
    default:
      return { bg: [226, 232, 240], text: [51, 65, 85], border: [148, 163, 184] };
  }
}

function formatBrDate(isoOrDate?: string): string {
  const clean = (isoOrDate || '').trim();
  const match = clean.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return clean || 'Não informado';
  return `${match[3]}/${match[2]}/${match[1]}`;
}

async function resolvePhotoAssetForPdf(
  url: string,
  id: string,
  categoria: string,
  legenda: string
): Promise<LoadedPhotoAsset | null> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return null;
  }
  const cleanUrl = (url || '').trim();
  if (!cleanUrl) return null;

  try {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(() => reject(new Error('timeout')), 5500);
      img.onload = () => {
        window.clearTimeout(timer);
        resolve();
      };
      img.onerror = () => {
        window.clearTimeout(timer);
        reject(new Error('load error'));
      };
      img.src = cleanUrl;
    });

    const natW = img.naturalWidth || 800;
    const natH = img.naturalHeight || 600;
    const maxDim = 960;
    const scale = Math.min(1, maxDim / Math.max(natW, natH));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(natW * scale));
    canvas.height = Math.max(1, Math.round(natH * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
    canvas.width = 0;
    canvas.height = 0;

    return {
      id,
      dataUrl,
      format: 'JPEG',
      ratio: natW / Math.max(1, natH),
      categoria,
      legenda,
    };
  } catch {
    return null;
  }
}

export interface BuiltCommercialInspectionPdf {
  doc: JsPDFType;
  filename: string;
  pageCount: number;
  isSiteFontEmbedded: boolean;
}

/**
 * Generates a photo-first A4 Portrait "Dossiê Visual do Veículo" PDF without
 * bureaucratic document fields (no RENAVAM, chassi, or CRLV) and with a clear
 * commercial non-official-inspection disclaimer.
 */
export async function buildCommercialInspectionPdfDoc(
  report: CommercialInspectionReport
): Promise<BuiltCommercialInspectionPdf> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
  const { displayFont, bodyFont, isSiteFontEmbedded } = await registerDatasheetFonts(doc, 'site');

  const pageW = 210;
  const pageH = 297;
  const margin = 12;
  const contentW = pageW - margin * 2; // 186mm
  const footerReserve = 15;
  const maxBodyY = pageH - footerReserve;
  const safe = (v?: string | null) => sanitizePdfText(v || '');

  const metrics = computeInspectionMetrics(report);
  const id = report.identificacao;
  const selectedPhotos = report.fotografias.filter((p) => p.incluirNoLaudo).slice(0, 12);

  const loadedPhotos: LoadedPhotoAsset[] = [];
  for (const photo of selectedPhotos) {
    const asset = await resolvePhotoAssetForPdf(
      photo.url,
      photo.id,
      PHOTO_CATEGORY_LABELS[photo.categoria] || photo.categoria,
      photo.legenda || ''
    );
    if (asset) loadedPhotos.push(asset);
  }

  const drawRunningHeader = (sectionTitle: string) => {
    doc.setFillColor(...NAVY_DARK);
    doc.rect(0, 0, pageW, 17, 'F');
    doc.setFillColor(...GOLD);
    doc.rect(0, 17, pageW, 1.2, 'F');

    drawPdfIcon(doc, 'camera', margin, 4.2, 8.5, GOLD);
    doc.setFont(displayFont, 'bold');
    doc.setFontSize(10);
    doc.setTextColor(...WHITE);
    doc.text('CAMINHÕES À VENDA · DOSSIÊ VISUAL DO VEÍCULO', margin + 11, 8.4);

    doc.setFont(bodyFont, 'normal');
    doc.setFontSize(7.4);
    doc.setTextColor(203, 213, 225);
    doc.text(safe(sectionTitle), margin + 11, 13.6);

    doc.setFont(displayFont, 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...GOLD);
    doc.text(`${safe(report.codigoDocumento)} · v${report.versaoAtual}`, pageW - margin, 10.8, {
      align: 'right',
    });
  };

  const drawSectionBar = (y: number, title: string, icon: Parameters<typeof drawPdfIcon>[1]): number => {
    doc.setFillColor(...NAVY_MID);
    doc.roundedRect(margin, y, contentW, 7.6, 1.8, 1.8, 'F');
    drawPdfIcon(doc, icon, margin + 2.6, y + 1.5, 4.6, GOLD);
    doc.setFont(displayFont, 'bold');
    doc.setFontSize(9.2);
    doc.setTextColor(...WHITE);
    doc.text(safe(title), margin + 9.2, y + 5.2);
    return y + 9.8;
  };

  const ensureSpace = (currentY: number, neededH: number, headerTitle: string): number => {
    if (currentY + neededH <= maxBodyY) return currentY;
    doc.addPage();
    drawRunningHeader(headerTitle);
    return 23;
  };

  const drawChecklistTable = (
    items: ChecklistItemRecord[],
    startY: number,
    pageTitle: string
  ): number => {
    let y = startY;
    doc.setFillColor(226, 232, 240);
    doc.rect(margin, y, contentW, 6.4, 'F');
    doc.setFont(bodyFont, 'bold');
    doc.setFontSize(7.6);
    doc.setTextColor(...SLATE_INK);
    doc.text('Item Avaliado', margin + 2.5, y + 4.4);
    doc.text('Condição', margin + 62, y + 4.4);
    doc.text('Observação Visual', margin + 95, y + 4.4);
    y += 6.8;

    items.forEach((item, index) => {
      const obsText = safe(item.observacao) || 'Sem observação adicional.';
      doc.setFont(bodyFont, 'normal');
      doc.setFontSize(7.5);
      const obsLines = doc.splitTextToSize(obsText, contentW - 97).slice(0, 3);
      const rowH = Math.max(7.6, obsLines.length * 3.6 + 3.2);

      y = ensureSpace(y, rowH + 2, pageTitle);

      if (index % 2 === 1) {
        doc.setFillColor(...ROW_ALT);
        doc.rect(margin, y, contentW, rowH, 'F');
      }
      doc.setDrawColor(...BORDER_LIGHT);
      doc.setLineWidth(0.2);
      doc.line(margin, y + rowH, margin + contentW, y + rowH);

      doc.setFont(bodyFont, 'bold');
      doc.setFontSize(7.8);
      doc.setTextColor(...SLATE_INK);
      const labelLines = doc.splitTextToSize(safe(item.label), 56).slice(0, 2);
      doc.text(labelLines, margin + 2.5, y + 4.6);

      const badge = getConditionColors(item.status);
      doc.setFillColor(...badge.bg);
      doc.setDrawColor(...badge.border);
      doc.setLineWidth(0.25);
      doc.roundedRect(margin + 61, y + 1.4, 30, 4.9, 1.2, 1.2, 'FD');
      doc.setFont(bodyFont, 'bold');
      doc.setFontSize(6.9);
      doc.setTextColor(...badge.text);
      doc.text(safe(CONDITION_LABELS[item.status] || 'Não verificado'), margin + 76, y + 4.6, {
        align: 'center',
      });

      doc.setFont(bodyFont, 'normal');
      doc.setFontSize(7.4);
      doc.setTextColor(...SLATE_MUTED);
      doc.text(obsLines, margin + 95, y + 4.5);

      y += rowH;
    });

    return y + 4;
  };

  // ============================================================================
  // PÁGINA 1 — CAPA, AVISO COMERCIAL, FOTO PRINCIPAL E DADOS BÁSICOS
  // ============================================================================
  doc.setFillColor(...NAVY_DARK);
  doc.rect(0, 0, pageW, 32, 'F');
  doc.setFillColor(...GOLD);
  doc.rect(0, 32, pageW, 1.8, 'F');

  drawPdfIcon(doc, 'truckFront', margin, 6.8, 15, GOLD);
  doc.setFont(displayFont, 'bold');
  doc.setFontSize(15.5);
  doc.setTextColor(...WHITE);
  doc.text('CAMINHÕES À VENDA', margin + 18, 13.5);
  doc.setFont(displayFont, 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...GOLD);
  doc.text('DOSSIÊ VISUAL DO VEÍCULO', margin + 18, 20.8);
  doc.setFont(bodyFont, 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(203, 213, 225);
  doc.text(
    'Apresentação fotográfica e conferência visual — não é vistoria oficial nem laudo cautelar',
    margin + 18,
    26.8
  );

  // Code & version box top-right
  doc.setFillColor(...NAVY_MID);
  doc.setDrawColor(...GOLD);
  doc.setLineWidth(0.4);
  doc.roundedRect(pageW - margin - 52, 6.5, 52, 19, 2.2, 2.2, 'FD');
  doc.setFont(bodyFont, 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(203, 213, 225);
  doc.text('CÓDIGO DO DOSSIÊ', pageW - margin - 26, 11.4, { align: 'center' });
  doc.setFont(displayFont, 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...GOLD);
  doc.text(safe(report.codigoDocumento), pageW - margin - 26, 16.8, { align: 'center' });
  doc.setFont(bodyFont, 'normal');
  doc.setFontSize(7);
  doc.setTextColor(...WHITE);
  doc.text(
    `Versão v${report.versaoAtual} · ${formatBrDate(id.dataInspecao)}`,
    pageW - margin - 26,
    22.2,
    { align: 'center' }
  );

  let y = 38.5;

  // Compact upfront non-official-inspection notice strip
  const topNoticeText =
    'INFORMATIVO: Este Dossiê Visual baseia-se nas fotografias do anúncio e na conferência visual comercial. Não é vistoria veicular oficial, laudo cautelar, perícia mecânica nem consulta documental (por isso não solicita RENAVAM, chassi ou documentos do proprietário).';
  doc.setFont(bodyFont, 'normal');
  doc.setFontSize(7.2);
  const topNoticeLines = doc.splitTextToSize(safe(topNoticeText), contentW - 8);
  const topNoticeH = topNoticeLines.length * 3.5 + 5.5;
  doc.setFillColor(254, 252, 232);
  doc.setDrawColor(234, 179, 8);
  doc.setLineWidth(0.35);
  doc.roundedRect(margin, y, contentW, topNoticeH, 2, 2, 'FD');
  doc.setTextColor(120, 53, 15);
  doc.text(topNoticeLines, margin + 4, y + 4.6);
  y += topNoticeH + 4;

  // Vehicle headline card
  const anoDisplay = [id.anoFabricacao, id.anoModelo].filter(Boolean).join('/') || 'Não informado';
  const vehicleTitle = `${id.marca || 'Marca não informada'} ${id.modelo || ''}${id.versao ? ` ${id.versao}` : ''}`.trim();
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(...BORDER_LIGHT);
  doc.setLineWidth(0.35);
  doc.roundedRect(margin, y, contentW, 19, 2.5, 2.5, 'FD');
  doc.setFont(displayFont, 'bold');
  doc.setFontSize(13.5);
  doc.setTextColor(...NAVY_DARK);
  doc.text(
    doc.splitTextToSize(safe(vehicleTitle), contentW - 56)[0] || safe(vehicleTitle),
    margin + 4,
    y + 8.2
  );
  doc.setFont(bodyFont, 'normal');
  doc.setFontSize(8.3);
  doc.setTextColor(...SLATE_MUTED);
  doc.text(
    safe(
      `Ano: ${anoDisplay} · Tração: ${id.tracao || 'N/I'} · KM indicado: ${id.quilometragemIndicada ? `${id.quilometragemIndicada} km` : 'N/I'} · Placa: ${id.placa || 'Não informada'}`
    ),
    margin + 4,
    y + 14.8
  );

  if (id.precoAnunciado && id.precoAnunciado > 0) {
    doc.setFillColor(...BRAND_BLUE);
    doc.roundedRect(pageW - margin - 48, y + 3.8, 44, 11.4, 2, 2, 'F');
    doc.setFont(bodyFont, 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(219, 234, 254);
    doc.text('VALOR ANUNCIADO', pageW - margin - 26, y + 7.8, { align: 'center' });
    doc.setFont(displayFont, 'bold');
    doc.setFontSize(9.6);
    doc.setTextColor(...WHITE);
    doc.text(formatCurrencyBRL(id.precoAnunciado), pageW - margin - 26, y + 13, { align: 'center' });
  }
  y += 23;

  // Main Hero Photo + Visual Summary side-by-side
  const heroPhoto = loadedPhotos[0] || null;
  if (heroPhoto) {
    const photoW = 112;
    const photoH = 66;
    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(...BORDER_LIGHT);
    doc.roundedRect(margin, y, photoW, photoH, 2.5, 2.5, 'FD');
    doc.addImage(heroPhoto.dataUrl, heroPhoto.format, margin + 1, y + 1, photoW - 2, photoH - 2);

    const kpiX = margin + photoW + 5;
    const kpiW = contentW - photoW - 5;
    doc.setFillColor(...NAVY_DARK);
    doc.roundedRect(kpiX, y, kpiW, photoH, 2.5, 2.5, 'F');
    doc.setFont(displayFont, 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...GOLD);
    doc.text('RESUMO VISUAL', kpiX + 5, y + 8.5);

    const kpiRows: Array<{ label: string; value: string; color: RgbColor }> = [
      { label: 'Fotos no dossiê', value: String(selectedPhotos.length), color: [56, 189, 248] },
      { label: 'Itens em condição BOA', value: String(metrics.bom), color: [74, 222, 128] },
      { label: 'Itens REGULARES', value: String(metrics.regular), color: [251, 191, 36] },
      { label: 'Pontos de atenção', value: String(metrics.ruim), color: [248, 113, 113] },
      { label: 'Não avaliados', value: String(metrics.naoVerificado), color: [148, 163, 184] },
    ];

    let ky = y + 17;
    for (const row of kpiRows) {
      doc.setFont(bodyFont, 'normal');
      doc.setFontSize(7.6);
      doc.setTextColor(226, 232, 240);
      doc.text(row.label, kpiX + 5, ky);
      doc.setFont(displayFont, 'bold');
      doc.setFontSize(10.5);
      doc.setTextColor(...row.color);
      doc.text(row.value, kpiX + kpiW - 5, ky, { align: 'right' });
      ky += 9.2;
    }
    y += photoH + 3;

    if (heroPhoto.legenda.trim()) {
      doc.setFont(bodyFont, 'italic');
      doc.setFontSize(7.4);
      doc.setTextColor(...SLATE_MUTED);
      const capLines = doc.splitTextToSize(
        `Foto principal (${safe(heroPhoto.categoria)}): ${safe(heroPhoto.legenda)}`,
        contentW
      ).slice(0, 2);
      doc.text(capLines, margin, y + 3);
      y += capLines.length * 3.5 + 3.5;
    } else {
      y += 3;
    }
  } else {
    const boxW = (contentW - 9) / 4;
    const boxes = [
      { label: 'FOTOS', val: String(selectedPhotos.length), bg: [219, 234, 254] as RgbColor, tx: [29, 78, 216] as RgbColor },
      { label: 'BOM', val: String(metrics.bom), bg: [220, 252, 231] as RgbColor, tx: [21, 128, 61] as RgbColor },
      { label: 'REGULAR', val: String(metrics.regular), bg: [254, 243, 199] as RgbColor, tx: [180, 83, 9] as RgbColor },
      { label: 'ATENÇÃO', val: String(metrics.ruim), bg: [254, 226, 226] as RgbColor, tx: [185, 28, 28] as RgbColor },
    ];
    boxes.forEach((b, i) => {
      const bx = margin + i * (boxW + 3);
      doc.setFillColor(...b.bg);
      doc.roundedRect(bx, y, boxW, 15.5, 2, 2, 'F');
      doc.setFont(displayFont, 'bold');
      doc.setFontSize(13);
      doc.setTextColor(...b.tx);
      doc.text(b.val, bx + boxW / 2, y + 8.2, { align: 'center' });
      doc.setFont(bodyFont, 'bold');
      doc.setFontSize(6.6);
      doc.text(b.label, bx + boxW / 2, y + 13.2, { align: 'center' });
    });
    y += 20;
  }

  // Basic commercial vehicle identification (no RENAVAM, chassi, or owner documents)
  y = drawSectionBar(y, '1. DADOS BÁSICOS DO VEÍCULO', 'truck');
  const identPairs: Array<[string, string]> = [
    ['Marca / Modelo', `${id.marca || 'N/I'} ${id.modelo || ''} ${id.versao || ''}`.trim()],
    ['Ano Fab. / Modelo', anoDisplay],
    ['Placa (Opcional)', id.placa || 'Não informada'],
    [
      'Quilometragem Indicada',
      id.quilometragemIndicada ? `${id.quilometragemIndicada} km (hodômetro)` : 'Não informada',
    ],
    ['Motor / Potência', [id.motor, id.potencia].filter(Boolean).join(' · ') || 'Não informado'],
    ['Câmbio / Tração', [id.cambio, id.tracao].filter(Boolean).join(' · ') || 'Não informado'],
    ['Carroceria / Implemento', id.carroceria || IMPLEMENT_CATEGORY_LABELS[report.implemento.categoria]],
    ['Local e Data', `${id.localInspecao || 'Não informado'} · ${formatBrDate(id.dataInspecao)}`],
  ];

  const colW = (contentW - 4) / 2;
  for (let i = 0; i < identPairs.length; i += 2) {
    const left = identPairs[i];
    const right = identPairs[i + 1];
    doc.setFillColor(...(i % 4 === 0 ? ROW_ALT : WHITE));
    doc.setDrawColor(...BORDER_LIGHT);
    doc.setLineWidth(0.2);
    doc.rect(margin, y, colW, 9, 'FD');
    doc.setFont(bodyFont, 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(...SLATE_MUTED);
    doc.text(safe(left[0]).toUpperCase(), margin + 2.5, y + 3.3);
    doc.setFont(bodyFont, 'bold');
    doc.setFontSize(8.1);
    doc.setTextColor(...SLATE_INK);
    doc.text(doc.splitTextToSize(safe(left[1]), colW - 5)[0] || '', margin + 2.5, y + 7.4);

    if (right) {
      const rx = margin + colW + 4;
      doc.setFillColor(...(i % 4 === 0 ? ROW_ALT : WHITE));
      doc.rect(rx, y, colW, 9, 'FD');
      doc.setFont(bodyFont, 'bold');
      doc.setFontSize(6.8);
      doc.setTextColor(...SLATE_MUTED);
      doc.text(safe(right[0]).toUpperCase(), rx + 2.5, y + 3.3);
      doc.setFont(bodyFont, 'bold');
      doc.setFontSize(8.1);
      doc.setTextColor(...SLATE_INK);
      doc.text(doc.splitTextToSize(safe(right[1]), colW - 5)[0] || '', rx + 2.5, y + 7.4);
    }
    y += 9.5;
  }

  y += 3.5;
  y = ensureSpace(y, 26, 'Revenda e Responsável');
  y = drawSectionBar(y, 'REVENDA E RESPONSÁVEL', 'user');

  const metaPairs: Array<[string, string]> = [
    ['Revenda / Anunciante', id.revendaResponsavel || 'Não informada'],
    ['Telefone / WhatsApp', id.revendaTelefone || 'Não informado'],
    ['Responsável pelo Dossiê', id.responsavelPreenchimento || 'Não informado'],
    ['Data do Registro', formatBrDate(id.dataInspecao)],
  ];

  for (let i = 0; i < metaPairs.length; i += 2) {
    const left = metaPairs[i];
    const right = metaPairs[i + 1];
    doc.setFillColor(...ROW_ALT);
    doc.setDrawColor(...BORDER_LIGHT);
    doc.rect(margin, y, colW, 8.8, 'FD');
    doc.setFont(bodyFont, 'bold');
    doc.setFontSize(6.7);
    doc.setTextColor(...SLATE_MUTED);
    doc.text(safe(left[0]).toUpperCase(), margin + 2.5, y + 3.2);
    doc.setFont(bodyFont, 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...SLATE_INK);
    doc.text(doc.splitTextToSize(safe(left[1]), colW - 5)[0] || '', margin + 2.5, y + 7.2);

    if (right) {
      const rx = margin + colW + 4;
      doc.setFillColor(...ROW_ALT);
      doc.rect(rx, y, colW, 8.8, 'FD');
      doc.setFont(bodyFont, 'bold');
      doc.setFontSize(6.7);
      doc.setTextColor(...SLATE_MUTED);
      doc.text(safe(right[0]).toUpperCase(), rx + 2.5, y + 3.2);
      doc.setFont(bodyFont, 'bold');
      doc.setFontSize(8);
      doc.setTextColor(...SLATE_INK);
      doc.text(doc.splitTextToSize(safe(right[1]), colW - 5)[0] || '', rx + 2.5, y + 7.2);
    }
    y += 9.3;
  }

  // ============================================================================
  // PÁGINA 2 — GALERIA FOTOGRÁFICA E LEITURA VISUAL (PRINCIPAL FOCO DO DOSSIÊ)
  // ============================================================================
  doc.addPage();
  drawRunningHeader('Galeria Fotográfica e Observações Visuais');
  y = 23;
  y = drawSectionBar(
    y,
    `2. GALERIA FOTOGRÁFICA E ANÁLISE VISUAL (${selectedPhotos.length} FOTOS)`,
    'camera'
  );

  const galleryPhotos = loadedPhotos.length > 1 ? loadedPhotos.slice(1) : loadedPhotos;
  if (galleryPhotos.length > 0) {
    const cardW = (contentW - 6) / 2;
    const cardImgH = 48;

    for (let i = 0; i < galleryPhotos.length; i += 2) {
      const pair = [galleryPhotos[i], galleryPhotos[i + 1]].filter(Boolean) as LoadedPhotoAsset[];
      const maxCaptionLines = Math.max(
        ...pair.map((asset) => {
          doc.setFont(bodyFont, 'normal');
          doc.setFontSize(7.3);
          const note = safe(asset.legenda) || 'Registro fotográfico do anúncio.';
          return Math.min(3, doc.splitTextToSize(note, cardW - 5).length);
        })
      );
      const cardTotalH = cardImgH + 9 + maxCaptionLines * 3.5;

      y = ensureSpace(y, cardTotalH + 4, 'Galeria Fotográfica e Observações Visuais');
      pair.forEach((asset, colIdx) => {
        const px = margin + colIdx * (cardW + 6);
        doc.setFillColor(248, 250, 252);
        doc.setDrawColor(...BORDER_LIGHT);
        doc.setLineWidth(0.3);
        doc.roundedRect(px, y, cardW, cardTotalH, 2, 2, 'FD');
        doc.addImage(asset.dataUrl, asset.format, px + 1.2, y + 1.2, cardW - 2.4, cardImgH - 2.4);

        doc.setFont(displayFont, 'bold');
        doc.setFontSize(7.3);
        doc.setTextColor(...NAVY_DARK);
        doc.text(safe(asset.categoria).toUpperCase(), px + 2.5, y + cardImgH + 4.4);

        doc.setFont(bodyFont, 'normal');
        doc.setFontSize(7.2);
        doc.setTextColor(...SLATE_MUTED);
        const noteText = safe(asset.legenda) || 'Registro fotográfico do anúncio.';
        const noteLines = doc.splitTextToSize(noteText, cardW - 5).slice(0, 3);
        doc.text(noteLines, px + 2.5, y + cardImgH + 8.2);
      });
      y += cardTotalH + 4;
    }
  } else {
    // Fallback list of selected photo notes when running in headless environment (e.g. Node unit tests)
    doc.setFont(bodyFont, 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...SLATE_MUTED);
    doc.text(
      `Fotografias selecionadas para este dossiê: ${selectedPhotos.length} foto(s) vinculada(s) ao anúncio.`,
      margin + 2,
      y + 4
    );
    y += 9;
    selectedPhotos.forEach((p, idx) => {
      y = ensureSpace(y, 7, 'Galeria Fotográfica');
      const line = `${idx + 1}. ${PHOTO_CATEGORY_LABELS[p.categoria] || p.categoria}: ${safe(p.legenda) || 'Registro visual incluído.'}`;
      doc.text(doc.splitTextToSize(line, contentW - 4)[0] || '', margin + 3, y + 3.5);
      y += 5.5;
    });
    y += 3;
  }

  // ============================================================================
  // CONFERÊNCIA VISUAL (CABINE/EXTERIOR, MECÂNICA VISUAL, PNEUS E IMPLEMENTO)
  // ============================================================================
  const evaluatedCabin = report.cabineEstrutura.filter((i) => i.status !== 'nao_verificado');
  const evaluatedMech = report.inspecaoMecanica.filter((i) => i.status !== 'nao_verificado');
  const hasAnyEvaluated = evaluatedCabin.length > 0 || evaluatedMech.length > 0;

  y = ensureSpace(y, 38, 'Conferência Visual do Veículo');
  y = drawSectionBar(y, '3. CONFERÊNCIA VISUAL (BASEADA NAS FOTOS E OBSERVAÇÃO)', 'shieldCheck');

  if (!hasAnyEvaluated) {
    doc.setFont(bodyFont, 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(...SLATE_MUTED);
    doc.text(
      'Nenhum item individual de checklist marcado manualmente nesta emissão — consulte as notas das fotografias e a conclusão comercial abaixo.',
      margin + 2,
      y + 3.5
    );
    y += 10;
  } else {
    if (evaluatedCabin.length > 0) {
      y = drawChecklistTable(evaluatedCabin, y, 'Conferência Visual — Cabine e Exterior');
    }
    if (evaluatedMech.length > 0) {
      y = ensureSpace(y, 26, 'Conferência Visual — Mecânica Aparente');
      doc.setFont(displayFont, 'bold');
      doc.setFontSize(8.2);
      doc.setTextColor(...NAVY_MID);
      doc.text('CONJUNTO MECÂNICO (OBSERVAÇÃO VISUAL / INFORMADA)', margin, y + 2);
      y += 4.5;
      y = drawChecklistTable(evaluatedMech, y, 'Conferência Visual — Mecânica Aparente');
    }
  }

  // Pneus section (only full table if user filled tires)
  const axleLabel =
    report.pneusEixos.configuracao === 'outros' && report.pneusEixos.configuracaoCustom.trim()
      ? report.pneusEixos.configuracaoCustom
      : report.pneusEixos.configuracao.toUpperCase();

  const evaluatedTires = report.pneusEixos.pneus.filter(
    (t) =>
      t.condicao !== 'nao_verificado' ||
      Boolean(t.marca.trim()) ||
      Boolean(t.sulcoMm.trim()) ||
      Boolean(t.observacoes.trim())
  );

  if (evaluatedTires.length > 0 || report.pneusEixos.observacoesGerais.trim()) {
    y = ensureSpace(y, 30, 'Pneus e Rodas');
    y = drawSectionBar(y, `4. PNEUS E RODAS (${axleLabel})`, 'axle');

    if (evaluatedTires.length > 0) {
      doc.setFillColor(226, 232, 240);
      doc.rect(margin, y, contentW, 6.2, 'F');
      doc.setFont(bodyFont, 'bold');
      doc.setFontSize(7.2);
      doc.setTextColor(...SLATE_INK);
      doc.text('Posição', margin + 2, y + 4.2);
      doc.text('Marca / Medida', margin + 56, y + 4.2);
      doc.text('Sulco', margin + 108, y + 4.2);
      doc.text('Condição Visual', margin + 132, y + 4.2);
      y += 6.6;

      evaluatedTires.forEach((tire, index) => {
        y = ensureSpace(y, 8, 'Pneus e Rodas');
        if (index % 2 === 1) {
          doc.setFillColor(...ROW_ALT);
          doc.rect(margin, y, contentW, 7, 'F');
        }
        doc.setDrawColor(...BORDER_LIGHT);
        doc.setLineWidth(0.2);
        doc.line(margin, y + 7, margin + contentW, y + 7);
        doc.setFont(bodyFont, 'bold');
        doc.setFontSize(7.2);
        doc.setTextColor(...SLATE_INK);
        doc.text(doc.splitTextToSize(safe(tire.posicao), 52)[0] || '', margin + 2, y + 4.5);
        doc.setFont(bodyFont, 'normal');
        doc.setTextColor(...SLATE_MUTED);
        doc.text(
          doc.splitTextToSize(safe([tire.marca, tire.medida].filter(Boolean).join(' / ') || 'N/I'), 48)[0] || '',
          margin + 56,
          y + 4.5
        );
        doc.text(tire.sulcoMm ? `${safe(tire.sulcoMm)} mm` : 'N/I', margin + 108, y + 4.5);
        doc.text(safe(CONDITION_LABELS[tire.condicao] || 'Não verificado'), margin + 132, y + 4.5);
        y += 7;
      });
    }

    if (report.pneusEixos.observacoesGerais.trim()) {
      y = ensureSpace(y, 12, 'Pneus e Rodas');
      const lines = doc.splitTextToSize(
        `Observação de pneus: ${safe(report.pneusEixos.observacoesGerais)}`,
        contentW - 4
      );
      doc.setFont(bodyFont, 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(...SLATE_MUTED);
      doc.text(lines, margin + 2, y + 4);
      y += lines.length * 3.6 + 4;
    } else {
      y += 3;
    }
  }

  // Implemento section (only when configured)
  if (report.implemento.categoria !== 'nenhum') {
    const impl = report.implemento;
    y = ensureSpace(y, 34, 'Implemento');
    y = drawSectionBar(
      y,
      `IMPLEMENTO (${IMPLEMENT_CATEGORY_LABELS[impl.categoria].toUpperCase()})`,
      'box'
    );
    const implLine = [
      impl.fabricante ? `Fabricante: ${impl.fabricante}` : '',
      impl.ano ? `Ano: ${impl.ano}` : '',
      impl.capacidadeVolumetrica ? `Capacidade: ${impl.capacidadeVolumetrica}` : '',
      `Estrutura: ${CONDITION_LABELS[impl.estadoEstrutural]}`,
    ]
      .filter(Boolean)
      .join(' · ');
    doc.setFont(bodyFont, 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(...SLATE_INK);
    doc.text(doc.splitTextToSize(safe(implLine), contentW - 4), margin + 2, y + 3.8);
    y += 7;

    const relevantKeys = IMPLEMENT_RELEVANT_FIELDS[impl.categoria] || [];
    const implChecks = relevantKeys
      .map((k) => ({ key: k, status: impl[k] as InspectionCondition }))
      .filter((c) => c.status !== 'nao_verificado');
    if (implChecks.length > 0) {
      const txt = implChecks.map((c) => `${c.key}: ${CONDITION_LABELS[c.status]}`).join(' · ');
      doc.setFont(bodyFont, 'normal');
      doc.setFontSize(7.4);
      doc.setTextColor(...SLATE_MUTED);
      const lines = doc.splitTextToSize(safe(txt), contentW - 4);
      doc.text(lines, margin + 2, y + 3);
      y += lines.length * 3.6 + 3;
    }
    if (impl.observacoes.trim()) {
      const obsLines = doc.splitTextToSize(`Obs.: ${safe(impl.observacoes)}`, contentW - 4);
      doc.setFont(bodyFont, 'normal');
      doc.setFontSize(7.4);
      doc.setTextColor(...SLATE_MUTED);
      doc.text(obsLines, margin + 2, y + 3);
      y += obsLines.length * 3.6 + 4;
    }
  }

  // ============================================================================
  // CONCLUSÃO COMERCIAL, ASSINATURAS E AVISO DE NÃO-VISTORIA OFICIAL
  // ============================================================================
  y = ensureSpace(y, 64, 'Conclusão Comercial e Aviso');
  y = drawSectionBar(y, 'CONCLUSÃO COMERCIAL BASEADA NAS FOTOS', 'clipboardCheck');

  const drawTextBlock = (title: string, body: string, accent: RgbColor = NAVY_MID) => {
    const cleanBody = safe(body) || 'Não informado pelo responsável.';
    doc.setFont(bodyFont, 'normal');
    doc.setFontSize(8.1);
    const lines = doc.splitTextToSize(cleanBody, contentW - 8);
    const boxH = Math.max(13, lines.length * 3.9 + 9);
    y = ensureSpace(y, boxH + 3, 'Conclusão Comercial');

    doc.setFillColor(...ROW_ALT);
    doc.setDrawColor(...BORDER_LIGHT);
    doc.setLineWidth(0.28);
    doc.roundedRect(margin, y, contentW, boxH, 2, 2, 'FD');
    doc.setFillColor(...accent);
    doc.rect(margin, y, 2.2, boxH, 'F');

    doc.setFont(displayFont, 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...accent);
    doc.text(safe(title), margin + 5, y + 5);

    doc.setFont(bodyFont, 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...SLATE_INK);
    doc.text(lines, margin + 5, y + 9.6);

    y += boxH + 3.2;
  };

  if (report.conclusao.pontosPositivos.trim()) {
    drawTextBlock('DESTAQUES VISUAIS OBSERVADOS', report.conclusao.pontosPositivos, [21, 128, 61]);
  }
  const attentionText = [
    report.conclusao.problemasIdentificados.trim(),
    report.conclusao.itensReparo.trim(),
  ]
    .filter(Boolean)
    .join('\n');
  if (attentionText) {
    drawTextBlock('PONTOS DE ATENÇÃO', attentionText, [180, 83, 9]);
  }

  drawTextBlock(
    'CONCLUSÃO COMERCIAL',
    report.conclusao.conclusaoComercial ||
      'Veículo apresentado para negociação comercial com base nas fotos do anúncio e conferência visual registrada nesta data. Recomenda-se visita presencial.',
    BRAND_BLUE
  );

  // Signatures block
  y = ensureSpace(y, 56, 'Assinaturas e Aviso Comercial');
  const sigW = (contentW - 6) / 2;
  const sigH = 20;
  doc.setFillColor(...WHITE);
  doc.setDrawColor(...BORDER_LIGHT);
  doc.roundedRect(margin, y, sigW, sigH, 2, 2, 'FD');
  doc.line(margin + 8, y + 10, margin + sigW - 8, y + 10);
  doc.setFont(bodyFont, 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...SLATE_INK);
  doc.text('Responsável pelo Dossiê', margin + sigW / 2, y + 14.3, { align: 'center' });
  doc.setFont(bodyFont, 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(...SLATE_MUTED);
  doc.text(
    safe(id.responsavelPreenchimento || 'Assinatura do responsável'),
    margin + sigW / 2,
    y + 18.2,
    { align: 'center' }
  );

  const rxSig = margin + sigW + 6;
  doc.setFillColor(...WHITE);
  doc.roundedRect(rxSig, y, sigW, sigH, 2, 2, 'FD');
  doc.line(rxSig + 8, y + 10, rxSig + sigW - 8, y + 10);
  doc.setFont(bodyFont, 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...SLATE_INK);
  doc.text('Revenda / Anunciante', rxSig + sigW / 2, y + 14.3, { align: 'center' });
  doc.setFont(bodyFont, 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(...SLATE_MUTED);
  doc.text(
    safe(id.revendaResponsavel || 'Assinatura da revenda/anunciante'),
    rxSig + sigW / 2,
    y + 18.2,
    { align: 'center' }
  );
  y += sigH + 4.5;

  // Mandatory Legal Disclaimer Box
  const discLines = doc.splitTextToSize(safe(MANDATORY_INSPECTION_DISCLAIMER), contentW - 8);
  const discH = discLines.length * 3.7 + 12;
  y = ensureSpace(y, discH + 2, 'Aviso de Limitação');
  doc.setFillColor(254, 252, 232);
  doc.setDrawColor(234, 179, 8);
  doc.setLineWidth(0.45);
  doc.roundedRect(margin, y, contentW, discH, 2.2, 2.2, 'FD');
  doc.setFont(displayFont, 'bold');
  doc.setFontSize(8);
  doc.setTextColor(133, 77, 14);
  doc.text('AVISO IMPORTANTE — NÃO É VISTORIA VEICULAR OFICIAL', margin + 4, y + 5.2);
  doc.setFont(bodyFont, 'normal');
  doc.setFontSize(7.3);
  doc.setTextColor(113, 63, 18);
  doc.text(discLines, margin + 4, y + 9.8);

  // ============================================================================
  // PAGE FOOTERS (ALL PAGES)
  // ============================================================================
  const totalPages = doc.getNumberOfPages();
  const emissionDateStr = formatBrDate(new Date().toISOString());
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(...BORDER_LIGHT);
    doc.setLineWidth(0.25);
    doc.line(margin, pageH - 11.5, pageW - margin, pageH - 11.5);
    doc.setFont(bodyFont, 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...SLATE_MUTED);
    doc.text(
      safe(
        `Código: ${report.codigoDocumento} · v${report.versaoAtual} · Emissão: ${emissionDateStr} · Dossiê Visual (não é vistoria oficial)`
      ),
      margin,
      pageH - 7
    );
    doc.setFont(bodyFont, 'bold');
    doc.text(`Página ${p} de ${totalPages}`, pageW - margin, pageH - 7, { align: 'right' });
  }

  return {
    doc,
    filename: buildInspectionPdfFilename(report, 'completo'),
    pageCount: totalPages,
    isSiteFontEmbedded,
  };
}

/**
 * Generates a compact 1-page A4 executive summary PDF tailored for fast WhatsApp sharing.
 */
export async function buildCommercialInspectionSummaryPdfDoc(
  report: CommercialInspectionReport
): Promise<BuiltCommercialInspectionPdf> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
  const { displayFont, bodyFont, isSiteFontEmbedded } = await registerDatasheetFonts(doc, 'site');

  const pageW = 210;
  const pageH = 297;
  const margin = 12;
  const contentW = pageW - margin * 2;
  const safe = (v?: string | null) => sanitizePdfText(v || '');
  const metrics = computeInspectionMetrics(report);
  const id = report.identificacao;

  // Masthead
  doc.setFillColor(...NAVY_DARK);
  doc.rect(0, 0, pageW, 27, 'F');
  doc.setFillColor(...GOLD);
  doc.rect(0, 27, pageW, 1.5, 'F');

  drawPdfIcon(doc, 'camera', margin, 5.8, 12.5, GOLD);
  doc.setFont(displayFont, 'bold');
  doc.setFontSize(13.5);
  doc.setTextColor(...WHITE);
  doc.text('RESUMO VISUAL DO VEÍCULO (WHATSAPP)', margin + 15.5, 12);
  doc.setFont(bodyFont, 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(203, 213, 225);
  doc.text(
    safe(
      `Caminhões à Venda · Código ${report.codigoDocumento} · v${report.versaoAtual} · ${formatBrDate(id.dataInspecao)}`
    ),
    margin + 15.5,
    19.5
  );

  let y = 34;

  // Vehicle title + basic info
  const title = `${id.marca || 'Veículo'} ${id.modelo || ''} ${id.versao || ''}`.trim();
  const ano = [id.anoFabricacao, id.anoModelo].filter(Boolean).join('/') || 'N/I';
  doc.setFont(displayFont, 'bold');
  doc.setFontSize(14.5);
  doc.setTextColor(...NAVY_DARK);
  doc.text(safe(title), margin, y + 4);
  doc.setFont(bodyFont, 'normal');
  doc.setFontSize(8.3);
  doc.setTextColor(...SLATE_MUTED);
  doc.text(
    safe(
      `Ano ${ano} · Placa: ${id.placa || 'N/I'} · KM indicado: ${id.quilometragemIndicada || 'N/I'} · Tração: ${id.tracao || 'N/I'} · Local: ${id.localInspecao || 'N/I'}`
    ),
    margin,
    y + 10
  );
  y += 15.5;

  // Optional main photo
  const mainPhotoRecord = report.fotografias.find((p) => p.incluirNoLaudo) || report.fotografias[0];
  const hero = mainPhotoRecord
    ? await resolvePhotoAssetForPdf(
        mainPhotoRecord.url,
        mainPhotoRecord.id,
        PHOTO_CATEGORY_LABELS[mainPhotoRecord.categoria],
        mainPhotoRecord.legenda
      )
    : null;

  if (hero) {
    doc.addImage(hero.dataUrl, hero.format, margin, y, 92, 54);
    const rx = margin + 97;
    const rw = contentW - 97;
    doc.setFillColor(...NAVY_MID);
    doc.roundedRect(rx, y, rw, 54, 2.5, 2.5, 'F');
    doc.setFont(displayFont, 'bold');
    doc.setFontSize(9.2);
    doc.setTextColor(...GOLD);
    doc.text('DOSSIÊ VISUAL', rx + 5, y + 9);

    const rows = [
      `Fotos incluídas: ${metrics.selectedPhotos}`,
      `Itens em condição BOA: ${metrics.bom}`,
      `Itens regulares: ${metrics.regular}`,
      `Pontos de atenção: ${metrics.ruim}`,
      `Revenda: ${id.revendaResponsavel || 'N/I'}`,
      `Contato: ${id.revendaTelefone || 'N/I'}`,
    ];
    doc.setFont(bodyFont, 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(...WHITE);
    rows.forEach((line, idx) => {
      doc.text(doc.splitTextToSize(safe(line), rw - 10)[0] || '', rx + 5, y + 17 + idx * 6.2);
    });
    y += 59;
  } else {
    doc.setFillColor(...ROW_ALT);
    doc.setDrawColor(...BORDER_LIGHT);
    doc.roundedRect(margin, y, contentW, 15, 2, 2, 'FD');
    doc.setFont(bodyFont, 'bold');
    doc.setFontSize(8.4);
    doc.setTextColor(...NAVY_DARK);
    doc.text(
      `Dossiê Visual: ${metrics.selectedPhotos} foto(s) · ${metrics.bom} Bom · ${metrics.regular} Regular · ${metrics.ruim} Atenção`,
      margin + 4,
      y + 9.5
    );
    y += 20;
  }

  const writeSummaryCard = (heading: string, text: string, color: RgbColor) => {
    const clean = safe(text) || 'Não registrado.';
    const lines = doc.splitTextToSize(clean, contentW - 8).slice(0, 5);
    const h = Math.max(15, lines.length * 4 + 8.8);
    doc.setFillColor(...ROW_ALT);
    doc.setDrawColor(...BORDER_LIGHT);
    doc.roundedRect(margin, y, contentW, h, 2, 2, 'FD');
    doc.setFillColor(...color);
    doc.rect(margin, y, 2.2, h, 'F');
    doc.setFont(displayFont, 'bold');
    doc.setFontSize(8.1);
    doc.setTextColor(...color);
    doc.text(heading, margin + 5, y + 5.1);
    doc.setFont(bodyFont, 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...SLATE_INK);
    doc.text(lines, margin + 5, y + 9.8);
    y += h + 3.5;
  };

  writeSummaryCard('DESTAQUES VISUAIS', report.conclusao.pontosPositivos, [21, 128, 61]);
  writeSummaryCard(
    'PONTOS DE ATENÇÃO',
    [report.conclusao.problemasIdentificados, report.conclusao.itensReparo].filter(Boolean).join(' · '),
    [180, 83, 9]
  );
  writeSummaryCard('CONCLUSÃO COMERCIAL', report.conclusao.conclusaoComercial, BRAND_BLUE);

  // Disclaimer anchored near bottom
  const discLines = doc.splitTextToSize(safe(MANDATORY_INSPECTION_DISCLAIMER), contentW - 8);
  const discH = discLines.length * 3.5 + 10.5;
  const discY = Math.max(y + 2, pageH - discH - 14);
  doc.setFillColor(254, 252, 232);
  doc.setDrawColor(234, 179, 8);
  doc.roundedRect(margin, discY, contentW, discH, 2, 2, 'FD');
  doc.setFont(displayFont, 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(133, 77, 14);
  doc.text('AVISO IMPORTANTE — NÃO É VISTORIA VEICULAR OFICIAL', margin + 4, discY + 4.8);
  doc.setFont(bodyFont, 'normal');
  doc.setFontSize(7);
  doc.setTextColor(113, 63, 18);
  doc.text(discLines, margin + 4, discY + 9);

  doc.setFont(bodyFont, 'normal');
  doc.setFontSize(7);
  doc.setTextColor(...SLATE_MUTED);
  doc.text(
    safe(
      `Responsável: ${id.responsavelPreenchimento || 'N/I'} · Código ${report.codigoDocumento} (v${report.versaoAtual})`
    ),
    margin,
    pageH - 7
  );

  return {
    doc,
    filename: buildInspectionPdfFilename(report, 'resumo'),
    pageCount: doc.getNumberOfPages(),
    isSiteFontEmbedded,
  };
}

export async function generateCommercialInspectionPdf(
  report: CommercialInspectionReport
): Promise<string> {
  const built = await buildCommercialInspectionPdfDoc(report);
  built.doc.save(built.filename);
  return built.filename;
}

export async function generateCommercialInspectionSummaryPdf(
  report: CommercialInspectionReport
): Promise<string> {
  const built = await buildCommercialInspectionSummaryPdfDoc(report);
  built.doc.save(built.filename);
  return built.filename;
}
