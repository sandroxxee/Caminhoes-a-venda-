import type { jsPDF as JsPDFType } from 'jspdf';
import { BankValuationLetter, TruckItem } from '../types';
import {
  addDaysIso,
  computeValuationMetrics,
  formatCurrencyBRL,
  formatDateBR,
  numeroParaExtensoBRL,
} from './bankValuation';
import { releaseCanvasMemory } from './memoryOptimization';
import {
  SalesReceiptData,
  buildReceiptDeclarationParagraph,
  buildSalesReceiptFilename,
  formatBrazilianDocument,
} from './salesReceipt';
import {
  SalesContractData,
  buildFormalContractClauses,
  buildSalesContractFilename,
  computeContractPaymentBreakdown,
} from './salesContract';
import {
  DATASHEET_FONT_SCALES,
  DatasheetIconName,
  TruckDatasheetOptions,
  applyTitleCase,
  buildTruckDatasheetModel,
  formatDatasheetPriceSummary,
  generateTruckQrCodeDataUrl,
  sanitizePdfText,
} from './truckDatasheet';
import {
  DatasheetPdfPalette,
  RgbColor,
  computePhotoShowcaseLayout,
  drawPdfIcon,
  drawPdfIconBadge,
  drawSiteBrandLogo,
  drawSiteHorizonRule,
  getDatasheetPdfPalette,
  registerDatasheetFonts,
} from './pdfDatasheetTheme';
import {
  OFERTA_COLORS,
  OFERTA_CONTENT_W,
  OFERTA_LAYOUT,
  OFERTA_MARGIN,
  computeOfertaPhotoSlots,
  drawOfertaVectorBackdropFallback,
  loadEnhancedOfertaPhotoDataUrl,
  loadOfficialBrandLogoDataUrl,
  renderOfertaA4BackdropDataUrl,
} from './pdfOfertaTheme';
import {
  drawContinuationRunningHeader,
  drawExecutiveTable,
  measurePdfTextBlock,
  sanitizePdfField,
} from './pdfLayoutEngine';

async function createA4Pdf(): Promise<JsPDFType> {
  const { jsPDF } = await import('jspdf');
  return new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
}

const NAVY: [number, number, number] = [10, 22, 51];
const BLUE: [number, number, number] = [24, 119, 242];
const GOLD: [number, number, number] = [202, 138, 4];
const SLATE_900: [number, number, number] = [15, 23, 42];
const SLATE_600: [number, number, number] = [71, 85, 105];
const BORDER_GRAY: [number, number, number] = [203, 213, 225];
const SURFACE_LIGHT: [number, number, number] = [248, 250, 252];
const GREEN_DARK: [number, number, number] = [21, 128, 61];

async function loadImageAsJpegDataUrl(url?: string): Promise<string | null> {
  if (!url) return null;
  if (url.startsWith('data:image/jpeg') || url.startsWith('data:image/jpg')) {
    return url;
  }

  return new Promise((resolve) => {
    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        try {
          const maxW = 1000;
          const scale = Math.min(1, maxW / Math.max(1, img.naturalWidth));
          const w = Math.max(1, Math.round(img.naturalWidth * scale));
          const h = Math.max(1, Math.round(img.naturalHeight * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            releaseCanvasMemory(canvas);
            resolve(null);
            return;
          }
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.84);
          releaseCanvasMemory(canvas);
          resolve(dataUrl);
        } catch {
          resolve(null);
        }
      };
      img.onerror = () => resolve(null);
      img.src = url;
    } catch {
      resolve(null);
    }
  });
}

/**
 * Loads an image and renders it onto a fixed aspect-ratio JPEG canvas with
 * smart non-destructive framing:
 * - Natural matches (within 1.38x aspect ratio): crisp cover-crop centered slightly
 *   toward the chassis/wheels (48%) so roofs and tires stay visible.
 * - Extreme aspect mismatches (e.g., vertical 9:16 smartphone photos in landscape slots):
 *   soft blurred dark backdrop + 100% uncropped centered photo so no part of the truck is cut off.
 */
async function loadImageFittedAsJpegDataUrl(
  url: string | undefined,
  targetAspectRatio: number,
  maxWidth = 1100,
  quality = 0.84,
  timeoutMs = 6000
): Promise<string | null> {
  if (!url) return null;

  // Headless / Node passthrough for pre-encoded JPEG data URLs (used in automated PDF visual checks)
  if (typeof Image === 'undefined' || typeof document === 'undefined') {
    if (url.startsWith('data:image/jpeg') || url.startsWith('data:image/jpg')) {
      return url;
    }
    return null;
  }

  return new Promise((resolve) => {
    let settled = false;
    const finish = (value: string | null) => {
      if (settled) return;
      settled = true;
      if (timer) window.clearTimeout(timer);
      resolve(value);
    };

    const timer =
      typeof window !== 'undefined'
        ? window.setTimeout(() => finish(null), timeoutMs)
        : null;

    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        try {
          const srcW = Math.max(1, img.naturalWidth);
          const srcH = Math.max(1, img.naturalHeight);
          const srcAspect = srcW / srcH;

          const outW = Math.min(maxWidth, Math.max(540, srcW));
          const outH = Math.max(1, Math.round(outW / Math.max(0.4, targetAspectRatio)));

          const canvas = document.createElement('canvas');
          canvas.width = outW;
          canvas.height = outH;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            releaseCanvasMemory(canvas);
            finish(null);
            return;
          }

          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';

          const aspectMismatch = Math.max(
            srcAspect / targetAspectRatio,
            targetAspectRatio / srcAspect
          );

          if (aspectMismatch > 1.38) {
            // Non-destructive contain with blurred showroom backdrop (preserves full truck)
            ctx.fillStyle = '#09132b';
            ctx.fillRect(0, 0, outW, outH);

            ctx.save();
            try {
              ctx.filter = 'blur(16px) brightness(0.48)';
            } catch {
              // ignore if canvas filter unsupported
            }
            const bgScale = Math.max(outW / srcW, outH / srcH) * 1.08;
            const bgW = srcW * bgScale;
            const bgH = srcH * bgScale;
            ctx.drawImage(img, (outW - bgW) / 2, (outH - bgH) / 2, bgW, bgH);
            ctx.restore();

            ctx.fillStyle = 'rgba(4, 10, 24, 0.24)';
            ctx.fillRect(0, 0, outW, outH);

            const containScale = Math.min(outW / srcW, outH / srcH);
            const drawW = Math.round(srcW * containScale);
            const drawH = Math.round(srcH * containScale);
            const drawX = Math.round((outW - drawW) / 2);
            const drawY = Math.round((outH - drawH) / 2);
            ctx.drawImage(img, drawX, drawY, drawW, drawH);
          } else {
            let cropX = 0;
            let cropY = 0;
            let cropW = srcW;
            let cropH = srcH;

            if (srcAspect > targetAspectRatio) {
              cropW = srcH * targetAspectRatio;
              cropX = (srcW - cropW) / 2;
            } else if (srcAspect < targetAspectRatio) {
              cropH = srcW / targetAspectRatio;
              cropY = (srcH - cropH) * 0.48;
            }

            ctx.fillStyle = '#f8fafc';
            ctx.fillRect(0, 0, outW, outH);
            ctx.drawImage(img, cropX, cropY, cropW, cropH, 0, 0, outW, outH);
          }

          const dataUrl = canvas.toDataURL('image/jpeg', quality);
          releaseCanvasMemory(canvas);
          finish(dataUrl);
        } catch {
          finish(null);
        }
      };
      img.onerror = () => finish(null);
      img.src = url;
    } catch {
      finish(null);
    }
  });
}

function safeFileSlug(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase()
    .slice(0, 50);
}

function drawSectionHeader(
  doc: JsPDFType,
  title: string,
  y: number,
  margin: number,
  contentW: number,
  fontFamily = 'helvetica',
  fontSize = 9.2,
  icon?: DatasheetIconName
): number {
  const barH = Math.max(7.6, fontSize * 0.84);
  doc.setFillColor(...NAVY);
  doc.roundedRect(margin, y, contentW, barH, 1.8, 1.8, 'F');

  let textX = margin + 4.2;
  if (icon) {
    const badgeSize = Math.min(5.2, barH - 2.2);
    drawPdfIconBadge(
      doc,
      icon,
      margin + 2.2,
      y + (barH - badgeSize) / 2,
      badgeSize,
      [18, 38, 82],
      [56, 189, 248],
      1.1
    );
    textX = margin + 2.2 + badgeSize + 2.6;
  }

  doc.setFont(fontFamily, 'bold');
  doc.setFontSize(fontSize);
  doc.setTextColor(255, 255, 255);
  doc.text(title, textX, y + barH * 0.67);
  return y + barH + 2.6;
}

function addPageFooters(
  doc: JsPDFType,
  footerLeft: string,
  fontFamily = 'helvetica',
  colors?: { line: RgbColor; text: RgbColor }
) {
  const totalPages = doc.getNumberOfPages();
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 14;

  const lineColor = colors?.line ?? BORDER_GRAY;
  const textColor = colors?.text ?? SLATE_600;

  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(...lineColor);
    doc.setLineWidth(0.3);
    doc.line(margin, pageH - 12, pageW - margin, pageH - 12);
    doc.setFont(fontFamily, 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(...textColor);
    const leftSafe = sanitizePdfText(footerLeft);
    const leftClipped =
      (doc.splitTextToSize(leftSafe, pageW - margin * 2 - 28) as string[])[0] || leftSafe;
    doc.text(leftClipped, margin, pageH - 7.5);
    doc.text(`Página ${p} de ${totalPages}`, pageW - margin, pageH - 7.5, { align: 'right' });
  }
}

/**
 * Builds a formal A4 Bank Valuation Letter PDF accepted by Brazilian banks & consortiums.
 */
export async function buildBankValuationPdfDoc(
  letter: BankValuationLetter
): Promise<{ doc: JsPDFType; filename: string; pageCount: number; isSiteFontEmbedded: boolean }> {
  const doc = await createA4Pdf();
  const { displayFont, bodyFont, isSiteFontEmbedded } = await registerDatasheetFonts(doc, 'site');
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentW = pageW - margin * 2;
  const metrics = computeValuationMetrics(
    letter.valorMercado,
    letter.valorFipe,
    letter.percentualLiquidacao
  );
  const validadeData = formatDateBR(addDaysIso(letter.dataEmissao, letter.validadeDias));
  const safeProtocol = sanitizePdfField(letter.protocolo, 'LAV-S/N');
  const safeAvaliadora = sanitizePdfField(letter.avaliadoraNome, 'Avaliadora Credenciada');
  const safeVehicleTitle = sanitizePdfField(`${letter.marca} ${letter.modelo}`, 'Veículo Pesado');

  const ensureSpace = (currentY: number, needed: number): number => {
    if (currentY + needed > pageH - 18) {
      doc.addPage();
      return drawContinuationRunningHeader(doc, {
        documentLabel: 'CARTA DE AVALIAÇÃO VEICULAR',
        documentCode: `PROTOCOLO ${safeProtocol}`,
        subtitle: `${safeVehicleTitle} · ${safeAvaliadora}`,
        displayFont,
        bodyFont,
        marginMm: margin,
      });
    }
    return currentY;
  };

  // 1. Institutional Letterhead with Brand Emblem & Horizon Rule
  doc.setFillColor(...NAVY);
  doc.rect(0, 0, pageW, 33, 'F');
  drawSiteHorizonRule(doc, 0, 33, pageW, 1.15);

  const logoSize = 13;
  drawSiteBrandLogo(doc, margin, 9.5, logoSize);
  const textX = margin + logoSize + 4;
  const headerTextMaxW = pageW - margin - 56 - textX;

  doc.setFont(displayFont, 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(56, 189, 248);
  doc.text('CAMINHÕES À VENDA  ·  LAUDO COMERCIAL PARA INSTITUIÇÕES FINANCEIRAS', textX, 8.2);

  doc.setTextColor(255, 255, 255);
  doc.setFont(displayFont, 'bold');
  doc.setFontSize(13.2);
  doc.text('CARTA DE AVALIAÇÃO VEICULAR', textX, 14.2);

  doc.setFont(bodyFont, 'normal');
  doc.setFontSize(8.0);
  doc.setTextColor(226, 232, 240);
  doc.text(
    (doc.splitTextToSize(safeAvaliadora, headerTextMaxW) as string[])[0] || safeAvaliadora,
    textX,
    19.6
  );
  doc.setTextColor(148, 163, 184);
  doc.setFontSize(7.2);
  const metaLine = sanitizePdfField(
    `CNPJ: ${letter.avaliadoraCnpj}  ·  ${letter.avaliadoraTelefone}  ·  ${letter.avaliadoraEmail}`
  );
  doc.text(
    (doc.splitTextToSize(metaLine, headerTextMaxW) as string[])[0] || metaLine,
    textX,
    24.4
  );
  const addrSafe = sanitizePdfField(letter.avaliadoraEndereco);
  const addrLines = doc.splitTextToSize(addrSafe, headerTextMaxW) as string[];
  doc.text(addrLines[0] || '', textX, 28.8);

  // Protocol Box on top-right
  doc.setFillColor(18, 38, 82);
  doc.roundedRect(pageW - margin - 52, 6, 52, 22, 2, 2, 'F');
  doc.setDrawColor(...GOLD);
  doc.setLineWidth(0.35);
  doc.roundedRect(pageW - margin - 52, 6, 52, 22, 2, 2, 'S');
  doc.setFont(displayFont, 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(250, 204, 21);
  doc.text('PROTOCOLO / LAUDO Nº', pageW - margin - 26, 11.2, { align: 'center' });
  doc.setFontSize(9.2);
  doc.setTextColor(255, 255, 255);
  doc.text(safeProtocol, pageW - margin - 26, 16.5, { align: 'center' });
  doc.setFont(bodyFont, 'normal');
  doc.setFontSize(7.0);
  doc.setTextColor(226, 232, 240);
  doc.text(`Emissão: ${formatDateBR(letter.dataEmissao)}`, pageW - margin - 26, 21.5, { align: 'center' });
  doc.text(`Validade: até ${validadeData}`, pageW - margin - 26, 25.5, { align: 'center' });

  let y = 39.5;

  // 2. Bank & Proponent Addressing Block (dynamically sized to prevent text overflow)
  const addressingRows: Array<{ label: string; value: string; labelOffsetMm: number }> = [
    {
      label: 'DESTINATÁRIO (INSTITUIÇÃO):',
      value: sanitizePdfField(letter.bancoDestinatario, 'Instituição Financeira / Consórcio'),
      labelOffsetMm: 50,
    },
    {
      label: 'A/C / SETOR:',
      value: sanitizePdfField(letter.agenciaGerente, 'Gerência de Crédito Veicular'),
      labelOffsetMm: 26,
    },
    {
      label: 'FINALIDADE:',
      value: sanitizePdfField(letter.finalidade, 'Avaliação Comercial de Veículo Pesado'),
      labelOffsetMm: 26,
    },
    {
      label: 'PROPONENTE:',
      value: sanitizePdfField(
        `${letter.proponenteNome}  ·  CPF/CNPJ: ${letter.proponenteDocumento}  ·  ${letter.proponenteCidadeUf}`
      ),
      labelOffsetMm: 26,
    },
  ];

  const measuredAddressing = addressingRows.map((row) => {
    const measured = measurePdfTextBlock(doc, row.value, contentW - row.labelOffsetMm - 6, {
      fontFamily: bodyFont,
      fontStyle: 'normal',
      fontSize: 7.9,
      lineHeightMm: 3.9,
      maxLines: 2,
    });
    return {
      ...row,
      lines: measured.lines.length > 0 ? measured.lines : ['—'],
      rowH: Math.max(4.8, measured.heightMm + 1.0),
    };
  });

  const addressingBoxH = measuredAddressing.reduce((acc, r) => acc + r.rowH, 5.5);

  doc.setFillColor(...SURFACE_LIGHT);
  doc.setDrawColor(...BORDER_GRAY);
  doc.setLineWidth(0.3);
  doc.roundedRect(margin, y, contentW, addressingBoxH, 2, 2, 'FD');

  let ay = y + 5.2;
  for (const row of measuredAddressing) {
    doc.setFont(bodyFont, 'bold');
    doc.setFontSize(7.6);
    doc.setTextColor(...NAVY);
    doc.text(row.label, margin + 3.5, ay);

    doc.setFont(bodyFont, 'normal');
    doc.setFontSize(7.9);
    doc.setTextColor(...SLATE_900);
    doc.text(row.lines, margin + 3.5 + row.labelOffsetMm, ay);
    ay += row.rowH;
  }

  y += addressingBoxH + 5;

  // 3. Vehicle Identification Section
  y = drawSectionHeader(
    doc,
    '1. IDENTIFICAÇÃO COMPLETA DO VEÍCULO AVALIADO',
    y,
    margin,
    contentW,
    displayFont,
    9.0,
    'truck'
  );

  const photoDataUrl = letter.incluirFoto ? await loadImageAsJpegDataUrl(letter.fotoUrl) : null;
  const specsWidth = photoDataUrl ? contentW - 58 : contentW;

  const vehicleRows: [string, string, string, string][] = [
    ['Marca / Modelo', safeVehicleTitle, 'Ano Fab. / Mod.', `${letter.anoFabricacao} / ${letter.anoModelo}`],
    ['Categoria', sanitizePdfField(letter.categoria, 'N/I'), 'Carroceria', sanitizePdfField(letter.carroceria, 'N/I')],
    ['Placa', sanitizePdfField(letter.placa.toUpperCase(), 'N/I'), 'RENAVAM', sanitizePdfField(letter.renavam, 'N/I')],
    ['Chassi (VIN)', sanitizePdfField(letter.chassi.toUpperCase(), 'N/I'), 'Cor', sanitizePdfField(letter.cor, 'N/I')],
    ['Combustível', sanitizePdfField(letter.combustivel, 'Diesel'), 'Quilometragem', `${letter.quilometragem.toLocaleString('pt-BR')} km`],
    ['Tração', sanitizePdfField(letter.tracao, 'N/I'), 'Câmbio', sanitizePdfField(letter.cambio, 'N/I')],
  ];

  const rowH = 6.6;
  const halfW = specsWidth / 2;
  const tableTopY = y;

  vehicleRows.forEach(([k1, v1, k2, v2], i) => {
    const ry = tableTopY + i * rowH;
    if (i % 2 === 0) {
      doc.setFillColor(...SURFACE_LIGHT);
      doc.rect(margin, ry, specsWidth, rowH, 'F');
    }
    doc.setDrawColor(...BORDER_GRAY);
    doc.setLineWidth(0.2);
    doc.rect(margin, ry, halfW, rowH, 'S');
    doc.rect(margin + halfW, ry, halfW, rowH, 'S');

    doc.setFont(bodyFont, 'bold');
    doc.setFontSize(7.4);
    doc.setTextColor(...SLATE_600);
    doc.text(`${k1}:`, margin + 2, ry + 4.4);
    doc.setFont(bodyFont, 'bold');
    doc.setTextColor(...SLATE_900);
    doc.text((doc.splitTextToSize(v1, halfW - 26) as string[])[0] || '', margin + 24, ry + 4.4);

    doc.setFont(bodyFont, 'bold');
    doc.setTextColor(...SLATE_600);
    doc.text(`${k2}:`, margin + halfW + 2, ry + 4.4);
    doc.setFont(bodyFont, 'bold');
    doc.setTextColor(...SLATE_900);
    doc.text((doc.splitTextToSize(v2, halfW - 25) as string[])[0] || '', margin + halfW + 23, ry + 4.4);
  });

  if (photoDataUrl) {
    const imgX = margin + specsWidth + 3;
    const imgW = 55;
    const imgH = vehicleRows.length * rowH;
    doc.setDrawColor(...BORDER_GRAY);
    doc.rect(imgX, tableTopY, imgW, imgH, 'S');
    doc.addImage(photoDataUrl, 'JPEG', imgX + 0.8, tableTopY + 0.8, imgW - 1.6, imgH - 5.2);
    doc.setFont(bodyFont, 'normal');
    doc.setFontSize(6.6);
    doc.setTextColor(...SLATE_600);
    doc.text('Registro fotográfico do bem avaliado', imgX + imgW / 2, tableTopY + imgH - 1.4, {
      align: 'center',
    });
  }

  y = tableTopY + vehicleRows.length * rowH + 6;

  // 4. Technical Inspection Checklist (clean executive table with smart pagination & repeated headers)
  const inspectionTable = drawExecutiveTable(doc, {
    startY: y,
    marginMm: margin,
    contentWidthMm: contentW,
    displayFont,
    bodyFont,
    title: '2. VISTORIA TÉCNICA E ESTADO DE CONSERVAÇÃO',
    showColumnHeaders: true,
    columns: [
      { label: 'ITEM AVALIADO', widthFraction: 0.34, align: 'left' },
      { label: 'PARECER TÉCNICO / CONDIÇÃO CONSTATADA', widthFraction: 0.66, align: 'left' },
    ],
    rows: [
      [
        { text: 'Estado Geral de Conservação', bold: true, color: NAVY },
        { text: sanitizePdfField(letter.estadoGeral.toUpperCase(), 'REGULAR'), bold: true, color: SLATE_900 },
      ],
      [
        { text: 'Conjunto Mecânico (Motor / Câmbio)', bold: true, color: NAVY },
        sanitizePdfField(letter.motorCambio, 'Regular'),
      ],
      [
        { text: 'Cabine, Pintura e Tapeçaria', bold: true, color: NAVY },
        sanitizePdfField(letter.cabinePintura, 'Regular'),
      ],
      [
        { text: 'Chassi, Longarinas e Estrutura', bold: true, color: NAVY },
        sanitizePdfField(letter.chassiEstrutura, 'Regular'),
      ],
      [
        { text: 'Estado Médio dos Pneus', bold: true, color: NAVY },
        sanitizePdfField(letter.pneusEstado, 'Regular'),
      ],
      [
        { text: 'Situação Documental (CRLV-e)', bold: true, color: NAVY },
        sanitizePdfField(letter.documentacaoStatus, 'Regular'),
      ],
      [
        { text: 'Sinistros / Histórico de Leilão', bold: true, color: NAVY },
        sanitizePdfField(letter.historicoSinistro, 'Sem apontamentos informados'),
      ],
    ],
    fontSize: 7.6,
    lineHeightMm: 3.7,
    paddingXMm: 2.5,
    paddingYMm: 1.9,
    verticalGrid: false,
    footerReserveMm: 22,
    continuationHeader: {
      documentLabel: 'CARTA DE AVALIAÇÃO VEICULAR — LAUDO BANCÁRIO',
      documentCode: `Protocolo: ${safeProtocol}`,
      subtitle: `${safeVehicleTitle} · ${sanitizePdfField(letter.bancoDestinatario, 'Instituição Financeira')}`,
      displayFont,
      bodyFont,
      marginMm: margin,
    },
  });

  y = inspectionTable.y + 6;

  // 5. Economic Valuation Highlight Box (Bank Standard — dynamically sized for long values in words)
  const extensoBlock = measurePdfTextBlock(doc, `(${metrics.valorPorExtenso})`, contentW - 8, {
    fontFamily: bodyFont,
    fontStyle: 'normal',
    fontSize: 8.0,
    lineHeightMm: 3.9,
    maxLines: 3,
  });
  const fipeText = `Ref. Tabela FIPE (${sanitizePdfField(letter.codigoFipe, 'N/I')}): ${
    letter.valorFipe > 0 ? formatCurrencyBRL(letter.valorFipe) : 'Não informada'
  }  ·  ${metrics.classificacaoFipe}`;
  const fipeBlock = measurePdfTextBlock(doc, fipeText, contentW - 8, {
    fontFamily: bodyFont,
    fontStyle: 'bold',
    fontSize: 7.5,
    lineHeightMm: 3.8,
    maxLines: 2,
  });
  const liqText = `Valor de Liquidação Forçada / Garantia (${letter.percentualLiquidacao}%): ${formatCurrencyBRL(
    metrics.valorLiquidacao
  )} (${metrics.valorLiquidacaoPorExtenso})`;
  const liqBlock = measurePdfTextBlock(doc, liqText, contentW - 8, {
    fontFamily: bodyFont,
    fontStyle: 'bold',
    fontSize: 7.5,
    lineHeightMm: 3.8,
    maxLines: 2,
  });

  const econBoxH = 12.5 + Math.max(4.5, extensoBlock.heightMm) + 4.5 + fipeBlock.heightMm + 1.5 + liqBlock.heightMm + 3.5;

  y = ensureSpace(y, econBoxH + 16);
  y = drawSectionHeader(
    doc,
    '3. PARECER ECONÔMICO E VALOR DE AVALIAÇÃO',
    y,
    margin,
    contentW,
    displayFont,
    9.0,
    'award'
  );

  doc.setFillColor(240, 249, 255);
  doc.setDrawColor(...BLUE);
  doc.setLineWidth(0.45);
  doc.roundedRect(margin, y, contentW, econBoxH, 2, 2, 'FD');

  doc.setFont(displayFont, 'bold');
  doc.setFontSize(8.0);
  doc.setTextColor(...NAVY);
  doc.text('VALOR DE MERCADO AVALIADO:', margin + 4, y + 6.6);

  doc.setFont(displayFont, 'bold');
  doc.setFontSize(13.8);
  doc.setTextColor(...GREEN_DARK);
  doc.text(formatCurrencyBRL(metrics.valorMercado), margin + 56, y + 7.2);

  let ey = y + 12.2;
  doc.setFont(bodyFont, 'normal');
  doc.setFontSize(8.0);
  doc.setTextColor(...SLATE_900);
  doc.text(extensoBlock.lines, margin + 4, ey);
  ey += Math.max(4.5, extensoBlock.heightMm) + 1.4;

  doc.setDrawColor(...BORDER_GRAY);
  doc.setLineWidth(0.25);
  doc.line(margin + 4, ey, margin + contentW - 4, ey);
  ey += 4.2;

  doc.setFont(bodyFont, 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...SLATE_600);
  doc.text(fipeBlock.lines, margin + 4, ey);
  ey += fipeBlock.heightMm + 1.5;
  doc.text(liqBlock.lines, margin + 4, ey);

  y += econBoxH + 5.5;

  // 6. Formal Declaration & Technical Notes
  const obsClean = sanitizePdfField(letter.observacoesTecnicas);
  const declarationText =
    `O avaliador identificado (${safeAvaliadora}) declara, sob sua responsabilidade, que os valores de referência acima foram estimados com base em pesquisa de mercado regional, tabela FIPE vigente e informações/vistoria realizadas pelo signatário, com validade de referência de ${letter.validadeDias} dias, sujeitos aos critérios e vistoria própria da instituição destinatária. O portal Caminhões à Venda atua apenas na divulgação de anúncios e disponibilização da minuta, sem responsabilidade técnica, documental ou financeira.` +
    (obsClean ? ` Observações técnicas: ${obsClean}` : '');

  const declBlock = measurePdfTextBlock(doc, declarationText, contentW, {
    fontFamily: bodyFont,
    fontStyle: 'normal',
    fontSize: 8.0,
    lineHeightMm: 4.05,
  });

  y = ensureSpace(y, 20 + declBlock.heightMm + 28);
  y = drawSectionHeader(
    doc,
    '4. DECLARAÇÃO TÉCNICA E ASSINATURAS',
    y,
    margin,
    contentW,
    displayFont,
    9.0,
    'fileText'
  );

  doc.setFont(bodyFont, 'normal');
  doc.setFontSize(8.0);
  doc.setTextColor(...SLATE_900);
  doc.text(declBlock.lines, margin, y + 2);
  y += declBlock.heightMm + 6.5;

  doc.setFont(bodyFont, 'bold');
  doc.setFontSize(8.3);
  doc.text(
    `${sanitizePdfField(letter.localEmissao, 'Brasil')}, ${formatDateBR(letter.dataEmissao)}.`,
    margin,
    y
  );
  y += 14;

  y = ensureSpace(y, 24);

  // Dual Signature Lines
  const sigW = (contentW - 14) / 2;
  doc.setDrawColor(...SLATE_900);
  doc.setLineWidth(0.35);
  doc.line(margin, y, margin + sigW, y);
  doc.line(margin + sigW + 14, y, margin + contentW, y);

  const safeRespNome = sanitizePdfField(letter.responsavelNome, 'Responsável Técnico');
  const safeRespCargo = sanitizePdfField(letter.responsavelCargo, 'Avaliador Comercial');
  const safeRespReg = sanitizePdfField(letter.responsavelRegistro, 'Registro / CREA / CNPJ');
  const safePropNome = sanitizePdfField(letter.proponenteNome, 'Proprietário / Proponente');
  const safePropDoc = sanitizePdfField(letter.proponenteDocumento, '______________________');

  doc.setFont(bodyFont, 'bold');
  doc.setFontSize(8.0);
  doc.setTextColor(...NAVY);
  doc.text((doc.splitTextToSize(safeRespNome, sigW) as string[])[0] || safeRespNome, margin + sigW / 2, y + 4.5, { align: 'center' });
  doc.setFont(bodyFont, 'normal');
  doc.setFontSize(7.4);
  doc.setTextColor(...SLATE_600);
  doc.text((doc.splitTextToSize(safeRespCargo, sigW) as string[])[0] || safeRespCargo, margin + sigW / 2, y + 8.5, { align: 'center' });
  doc.text(
    (doc.splitTextToSize(`${safeRespReg}  ·  Carimbo CNPJ`, sigW) as string[])[0] || safeRespReg,
    margin + sigW / 2,
    y + 12.2,
    { align: 'center' }
  );

  doc.setFont(bodyFont, 'bold');
  doc.setFontSize(8.0);
  doc.setTextColor(...NAVY);
  doc.text((doc.splitTextToSize(safePropNome, sigW) as string[])[0] || safePropNome, margin + sigW + 14 + sigW / 2, y + 4.5, { align: 'center' });
  doc.setFont(bodyFont, 'normal');
  doc.setFontSize(7.4);
  doc.setTextColor(...SLATE_600);
  doc.text('Ciente — Proprietário / Proponente', margin + sigW + 14 + sigW / 2, y + 8.5, { align: 'center' });
  doc.text(`CPF/CNPJ: ${safePropDoc}`, margin + sigW + 14 + sigW / 2, y + 12.2, { align: 'center' });

  addPageFooters(
    doc,
    `Emitido por ${safeAvaliadora}  ·  Protocolo ${safeProtocol}  ·  Válido até ${validadeData}`,
    bodyFont
  );

  const filename = `carta-avaliacao-${safeFileSlug(safeProtocol)}-${safeFileSlug(
    letter.marca + '-' + letter.modelo
  )}.pdf`;

  return {
    doc,
    filename,
    pageCount: doc.getNumberOfPages(),
    isSiteFontEmbedded,
  };
}

/**
 * Generates and downloads a formal A4 Bank Valuation Letter PDF accepted by Brazilian banks & consortiums.
 */
export async function generateBankValuationPdf(letter: BankValuationLetter): Promise<string> {
  const { doc, filename } = await buildBankValuationPdfDoc(letter);
  doc.save(filename);
  return filename;
}

function drawDatasheetSectionBar(
  doc: JsPDFType,
  title: string,
  icon: DatasheetIconName,
  y: number,
  margin: number,
  contentW: number,
  displayFont: string,
  fontSize: number,
  palette: DatasheetPdfPalette
): number {
  const barH = Math.max(7.8, fontSize * 0.82);

  // Clean rounded dark bar with framed vector icon badge (no thick left stripe)
  doc.setFillColor(...palette.sectionBarBg);
  doc.roundedRect(margin, y, contentW, barH, 1.9, 1.9, 'F');

  const iconTile = Math.min(5.4, barH - 2.2);
  drawPdfIconBadge(
    doc,
    icon,
    margin + 2.2,
    y + (barH - iconTile) / 2,
    iconTile,
    palette.mastheadCardBg,
    palette.skyCyan,
    1.15
  );

  doc.setFont(displayFont, 'bold');
  doc.setFontSize(fontSize);
  doc.setTextColor(...palette.sectionBarText);
  doc.text(title, margin + 2.2 + iconTile + 2.8, y + barH * 0.67);

  return y + barH + 3.2;
}

export interface BuiltTruckListingPdf {
  doc: JsPDFType;
  filename: string;
  pageCount: number;
  isSiteFontEmbedded: boolean;
}

/**
 * Builds the full Caminhões à Venda branded A4 technical datasheet PDF document:
 * - Strictly ZERO listing links or ad URLs anywhere in the PDF
 * - Embeds official site fonts (Outfit + Plus Jakarta Sans) when fontFamily === 'site'
 * - Renders native vector site logo & Lucide-style icons
 * - Uses balanced automotive Bento photo framing so truck photos never distort or crop off roofs/wheels
 * - Matches both site light (crisp editorial) and dark (deep navy) themes
 */
export async function buildTruckListingPdfDoc(
  truck: TruckItem,
  siteSettings: { phone: string; email: string },
  options: TruckDatasheetOptions = {}
): Promise<BuiltTruckListingPdf> {
  const doc = await createA4Pdf();
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentW = pageW - margin * 2;
  const footerGuardY = pageH - 16.5;

  const model = buildTruckDatasheetModel(truck, siteSettings, options);
  const priceSummary = formatDatasheetPriceSummary(truck);
  const includePrice = options.includePrice !== false;
  const includeWhatsappQr = options.includeWhatsappQr === true && Boolean(model.whatsappContactUrl);
  const palette = getDatasheetPdfPalette(model.typography.themeMode);

  const resolvedFonts = await registerDatasheetFonts(doc, model.typography.fontFamily);
  const displayFont = resolvedFonts.displayFont;
  const bodyFont = resolvedFonts.bodyFont;

  const scale = DATASHEET_FONT_SCALES[model.typography.fontScale].multiplier;
  const pt = (base: number) => Math.round(base * scale * 10) / 10;
  const lineStep = (fontSizePt: number, factor = 0.47) =>
    Math.max(3.7, Math.round(fontSizePt * factor * 10) / 10);
  const safe = (text?: string | null) => sanitizePdfText(text);
  const heading = (text: string) => safe(applyTitleCase(text, model.typography.titleCase));

  // ============================================================================
  // NEW UNIVERSAL VISUAL ANNOUNCEMENT ("VITRINE" — LIGHT SKY + DEEP NAVY)
  // Neutral poster layout that adapts cleanly to any truck, tractor, trailer,
  // implement, or heavy machinery configuration.
  // ============================================================================
  if (model.layoutStyle === 'vitrine' || model.layoutStyle === 'oportunidade3d') {
    const vitrineFilename = model.filename.replace(
      /^ficha-tecnica-/,
      model.layoutStyle === 'oportunidade3d' ? 'oportunidade-3d-' : 'anuncio-visual-'
    );

    if (typeof document !== 'undefined') {
      const [{ renderUniversalAdCanvas, renderOportunidade3DAdCanvas }, { releaseCanvasMemory }] =
        await Promise.all([import('./universalAdPoster'), import('./memoryOptimization')]);
      const renderFn =
        model.layoutStyle === 'oportunidade3d'
          ? renderOportunidade3DAdCanvas
          : renderUniversalAdCanvas;
      const { canvas } = await renderFn(
        truck,
        siteSettings,
        options,
        'a4_portrait',
        'hd',
        1654 / 1240
      );
      try {
        const dataUrl = canvas.toDataURL('image/jpeg', 0.94);
        doc.addImage(dataUrl, 'JPEG', 0, 0, pageW, pageH);
      } finally {
        releaseCanvasMemory(canvas);
      }
      return {
        doc,
        filename: vitrineFilename,
        pageCount: doc.getNumberOfPages(),
        isSiteFontEmbedded: resolvedFonts.isSiteFontEmbedded,
      };
    }

    // Headless Node.js vector fallback (unit tests & SSR safety)
    doc.setFillColor(238, 245, 253);
    doc.rect(0, 0, pageW, pageH, 'F');

    // Deep Navy Header
    doc.setFillColor(7, 25, 66);
    doc.rect(0, 0, pageW, 33, 'F');
    doc.setFont(displayFont, 'bold');
    doc.setFontSize(17);
    doc.setTextColor(255, 255, 255);
    doc.text('CAMINHÕES', 14, 14);
    doc.setTextColor(250, 204, 21);
    doc.text('À VENDA', 14, 22);
    doc.setFont(bodyFont, 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(226, 232, 240);
    doc.text('www.caminhoesavenda.com', 14, 28);
    doc.setFont(displayFont, 'bold');
    doc.setFontSize(10);
    doc.setTextColor(255, 255, 255);
    doc.text('O maior marketplace de caminhões do Brasil', pageW - 14, 18, { align: 'right' });

    // Centered Brand Crest + Clean Model-Only Title + Single Year
    const { buildSmartVehicleTitleParts } = await import('./truckBrandEmblems');
    const smartTitle = buildSmartVehicleTitleParts({
      marca: truck.marca,
      modelo: truck.modelo,
      titulo: model.vehicleTitle,
      tracao: truck.tracao,
      ano_fabricacao: truck.ano_fabricacao,
      ano_modelo: truck.ano_modelo,
    });
    const titleY = 44;
    doc.setDrawColor(11, 41, 102);
    doc.setLineWidth(0.7);
    doc.circle(21, titleY - 1.5, 5.5, 'S');
    doc.setFont(displayFont, 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(11, 41, 102);
    doc.text(safe(model.brandMonogram), 21, titleY - 0.3, { align: 'center' });

    doc.setFont(displayFont, 'bold');
    doc.setFontSize(15);
    doc.setTextColor(11, 31, 75);
    const titleLine = smartTitle.yearLabel
      ? `${safe(smartTitle.modelTitle)}  |  ${safe(smartTitle.yearLabel)}`
      : safe(smartTitle.modelTitle);
    doc.text(doc.splitTextToSize(titleLine, contentW - 16)[0] || titleLine, 30, titleY);

    // Photo Showcase placeholder box in headless mode
    doc.setFillColor(219, 234, 254);
    doc.setDrawColor(255, 255, 255);
    doc.setLineWidth(0.6);
    doc.roundedRect(14, 52, contentW, 88, 3, 3, 'FD');

    // Floating White FICHA TÉCNICA Card (3×3 Universal Specs)
    const cardTopY = 152;
    doc.setFillColor(11, 45, 117);
    doc.roundedRect(14, cardTopY - 8, 56, 10, 2, 2, 'F');
    doc.setFont(displayFont, 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(255, 255, 255);
    doc.text('FICHA TÉCNICA', 20, cardTopY - 1.6);

    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.35);
    doc.roundedRect(14, cardTopY, contentW, 64, 3, 3, 'FD');

    const colW = contentW / 3;
    const rowH = 64 / 3;
    model.universalSpecItems.slice(0, 9).forEach((spec, idx) => {
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      const sx = 14 + col * colW + 4;
      const sy = cardTopY + row * rowH;

      doc.setFont(bodyFont, 'normal');
      doc.setFontSize(7.6);
      doc.setTextColor(51, 65, 85);
      doc.text(safe(spec.label), sx, sy + 7.5);

      doc.setFont(displayFont, 'bold');
      doc.setFontSize(9.6);
      doc.setTextColor(11, 31, 75);
      const valTxt = doc.splitTextToSize(safe(spec.value), colW - 8)[0] || safe(spec.value);
      doc.text(valTxt, sx, sy + 14.5);
    });

    // Dual CTA Band: Price + WhatsApp
    const ctaY = 224;
    const ctaH = 26;
    const halfW = (contentW - 6) / 2;

    doc.setFillColor(9, 34, 88);
    doc.roundedRect(14, ctaY, halfW, ctaH, 3, 3, 'F');
    doc.setFont(displayFont, 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(226, 232, 240);
    doc.text('VALOR DO INVESTIMENTO', 14 + halfW / 2, ctaY + 8, { align: 'center' });
    doc.setFontSize(17.5);
    doc.setTextColor(250, 204, 21);
    doc.text(
      includePrice ? safe(priceSummary.priceText) : 'Consulte condições',
      14 + halfW / 2,
      ctaY + 19.5,
      { align: 'center' }
    );

    const waX = 14 + halfW + 6;
    doc.setFillColor(22, 163, 74);
    doc.roundedRect(waX, ctaY, halfW, ctaH, 3, 3, 'F');
    doc.setFont(displayFont, 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(240, 253, 244);
    doc.text('FALE COM A GENTE', waX + halfW / 2, ctaY + 8, { align: 'center' });
    doc.setFontSize(14.5);
    doc.setTextColor(255, 255, 255);
    doc.text(safe(model.sellerDisplayPhone), waX + halfW / 2, ctaY + 17.5, { align: 'center' });
    doc.setFont(bodyFont, 'normal');
    doc.setFontSize(7.2);
    doc.text('WhatsApp · Atendimento Rápido', waX + halfW / 2, ctaY + 23, { align: 'center' });

    // Trust Bar + Signature Yellow/Navy Split Footer
    doc.setFillColor(7, 25, 66);
    doc.rect(0, 258, pageW, 14, 'F');
    doc.setFont(bodyFont, 'bold');
    doc.setFontSize(8.4);
    doc.setTextColor(248, 250, 252);
    doc.text(
      'Compra Segura   |   Negociação Facilitada   |   Atendimento em Todo o Brasil',
      pageW / 2,
      266.5,
      { align: 'center' }
    );

    doc.setFillColor(250, 204, 21);
    doc.rect(0, 272, pageW * 0.7, 25, 'F');
    doc.setFillColor(7, 25, 66);
    doc.rect(pageW * 0.7, 272, pageW * 0.3, 25, 'F');
    doc.setFont(displayFont, 'bold');
    doc.setFontSize(12.5);
    doc.setTextColor(11, 31, 75);
    doc.text('www.caminhoesavenda.com', pageW * 0.35, 286.5, { align: 'center' });
    doc.setFontSize(9.2);
    doc.setTextColor(255, 255, 255);
    doc.text('Seu próximo caminhão', pageW * 0.85, 283, { align: 'center' });
    doc.setTextColor(250, 204, 21);
    doc.text('está aqui!', pageW * 0.85, 289.5, { align: 'center' });

    return {
      doc,
      filename: vitrineFilename,
      pageCount: doc.getNumberOfPages(),
      isSiteFontEmbedded: resolvedFonts.isSiteFontEmbedded,
    };
  }

  // ============================================================================
  // "CAMINHÕES EM OFERTA" HD POSTER VERSION (AZUL & OURO)
  // Uses 200-DPI Canvas lighting/curves + HD sharpened photos + selectable vector text
  // ============================================================================
  if (model.layoutStyle === 'oferta') {
    const hasNotes = Boolean(options.customNotes && options.customNotes.trim());
    const allCandidateUrls = [
      ...(model.primaryPhoto ? [model.primaryPhoto] : []),
      ...model.galleryPhotos,
    ].slice(0, 5);

    const plannedSlots = computeOfertaPhotoSlots(allCandidateUrls.length);
    const backdropDataUrl = renderOfertaA4BackdropDataUrl(hasNotes);

    const [brandLogoDataUrl, waQrDataUrl, enhancedPhotosRaw] = await Promise.all([
      loadOfficialBrandLogoDataUrl(),
      includeWhatsappQr && model.whatsappContactUrl
        ? generateTruckQrCodeDataUrl(model.whatsappContactUrl, 300)
        : Promise.resolve(null),
      Promise.all(
        allCandidateUrls.map((url, idx) => {
          const slot = plannedSlots[idx];
          const aspect = slot ? slot.aspectRatio : 1.5;
          return loadEnhancedOfertaPhotoDataUrl(url, aspect, idx === 0);
        })
      ),
    ]);

    const loadedPhotos = enhancedPhotosRaw.filter((img): img is string => Boolean(img));

    // 1. Full-bleed 200-DPI refined navy backdrop (or vector fallback in Node.js tests)
    if (backdropDataUrl) {
      doc.addImage(backdropDataUrl, 'JPEG', 0, 0, pageW, pageH);
    } else {
      drawOfertaVectorBackdropFallback(doc, hasNotes);
    }

    // 2. Band 1 — Real Official 3D Brand Logo + Clean Modern Masthead
    if (brandLogoDataUrl) {
      doc.addImage(brandLogoDataUrl, 'PNG', OFERTA_MARGIN - 1, 3.2, 24.5, 24.5);
    }

    const rawCustomHeader = (options.customHeaderTitle || '').trim();
    const isDefaultHeader =
      !rawCustomHeader ||
      rawCustomHeader.toLowerCase() === 'ficha técnica do veículo' ||
      rawCustomHeader.toLowerCase() === 'caminhões em oferta' ||
      rawCustomHeader.toLowerCase() === 'caminhões à venda';

    const brandTextX = OFERTA_MARGIN + 26.5;
    if (isDefaultHeader) {
      doc.setFont(displayFont, 'bold');
      doc.setFontSize(18.5);
      doc.setTextColor(...OFERTA_COLORS.white);
      doc.text('Caminhões', brandTextX, 13.0);

      doc.setFont(displayFont, 'bold');
      doc.setFontSize(18.5);
      doc.setTextColor(...OFERTA_COLORS.goldBright);
      doc.text('à Venda', brandTextX, 20.4);

      doc.setFont(bodyFont, 'normal');
      doc.setFontSize(8.4);
      doc.setTextColor(203, 213, 225);
      doc.text('Compra  ·  Venda  ·  Troca', brandTextX, 26.2);
    } else {
      const cleanHeader = safe(rawCustomHeader);
      const headerWords = cleanHeader.split(/\s+/).filter(Boolean);
      const mid = Math.ceil(headerWords.length / 2);
      const line1 = headerWords.slice(0, mid).join(' ');
      const line2 = headerWords.slice(mid).join(' ');
      const customSize = cleanHeader.length > 22 ? 14.5 : 17.5;
      doc.setFont(displayFont, 'bold');
      doc.setFontSize(customSize);
      doc.setTextColor(...OFERTA_COLORS.white);
      doc.text(doc.splitTextToSize(line1, 88)[0] || line1, brandTextX, line2 ? 13.5 : 18.5);
      if (line2) {
        doc.setTextColor(...OFERTA_COLORS.goldBright);
        doc.text(doc.splitTextToSize(line2, 88)[0] || line2, brandTextX, 21.5);
      }
      doc.setFont(bodyFont, 'normal');
      doc.setFontSize(8.0);
      doc.setTextColor(203, 213, 225);
      doc.text('Compra  ·  Venda  ·  Troca', brandTextX, 26.8);
    }

    // Right-side clean editorial tagline (no cartoonish yellow shield!)
    doc.setFont(displayFont, 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(226, 232, 240);
    doc.text('As melhores ofertas', pageW - OFERTA_MARGIN, 14.5, { align: 'right' });
    doc.setFontSize(11.2);
    doc.setTextColor(...OFERTA_COLORS.goldBright);
    doc.text('do Brasil!', pageW - OFERTA_MARGIN, 21.2, { align: 'right' });

    // 3. Band 2 — Clean Vehicle Title (Left) + Luminous Sapphire Price Card (Right)
    const cleanVehicleTitle = safe(model.vehicleTitle);
    const titleMaxW = OFERTA_LAYOUT.priceRibbonX - OFERTA_MARGIN - 5;
    let vehicleTitleSize = Math.min(15.5, pt(14.6));
    doc.setFont(displayFont, 'bold');
    doc.setFontSize(vehicleTitleSize);
    let wrappedTitle: string[] = doc.splitTextToSize(cleanVehicleTitle, titleMaxW);
    if (wrappedTitle.length > 2) {
      vehicleTitleSize = Math.min(12.5, pt(11.8));
      doc.setFontSize(vehicleTitleSize);
      wrappedTitle = doc.splitTextToSize(cleanVehicleTitle, titleMaxW).slice(0, 2);
    }
    doc.setTextColor(...OFERTA_COLORS.white);
    const titleBaseY =
      wrappedTitle.length === 1
        ? OFERTA_LAYOUT.titleBandTopY + 7.2
        : OFERTA_LAYOUT.titleBandTopY + 5.6;
    doc.text(wrappedTitle, OFERTA_MARGIN, titleBaseY);

    const yearMeta =
      truck.ano_fabricacao && truck.ano_modelo && truck.ano_fabricacao !== truck.ano_modelo
        ? `Ano ${truck.ano_fabricacao}/${truck.ano_modelo}`
        : `Ano ${truck.ano_modelo || truck.ano_fabricacao || 'Consultar'}`;
    doc.setFont(bodyFont, 'bold');
    doc.setFontSize(8.8);
    doc.setTextColor(...OFERTA_COLORS.goldBright);
    doc.text(
      `${yearMeta}  ·  ${safe(model.sellerDisplayLocation)}`,
      OFERTA_MARGIN,
      OFERTA_LAYOUT.titleBandTopY + 16.4
    );

    // Price inside right sapphire glass showcase card
    const priceCardW = pageW - OFERTA_MARGIN - OFERTA_LAYOUT.priceRibbonX;
    const priceCenterX = OFERTA_LAYOUT.priceRibbonX + priceCardW / 2;
    doc.setFont(displayFont, 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(203, 213, 225);
    doc.text(
      includePrice ? 'VALOR DO INVESTIMENTO' : 'CONDIÇÃO COMERCIAL',
      priceCenterX,
      OFERTA_LAYOUT.titleBandTopY + 4.8,
      { align: 'center' }
    );

    const priceDisplay = includePrice ? safe(priceSummary.priceText) : 'Consulte valor';
    const priceFontSize = priceDisplay.length > 14 ? 14.5 : 17.5;
    doc.setFont(displayFont, 'bold');
    doc.setFontSize(priceFontSize);
    doc.setTextColor(...OFERTA_COLORS.goldBright);
    doc.text(priceDisplay, priceCenterX, OFERTA_LAYOUT.titleBandTopY + 11.8, { align: 'center' });

    const verifiedLabel =
      includePrice && priceSummary.savingsText
        ? safe(priceSummary.savingsText)
        : 'Procedência verificada';
    doc.setFont(bodyFont, 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(52, 211, 153);
    doc.text(
      doc.splitTextToSize(verifiedLabel, priceCardW - 6)[0] || verifiedLabel,
      priceCenterX,
      OFERTA_LAYOUT.titleBandTopY + 16.5,
      { align: 'center' }
    );

    // 4. Band 3 — Photo Showcase Bento Grid
    if (loadedPhotos.length > 0) {
      const finalSlots = computeOfertaPhotoSlots(loadedPhotos.length);
      finalSlots.forEach((slot, idx) => {
        const photoData = loadedPhotos[idx];
        if (!photoData) return;
        doc.addImage(photoData, 'JPEG', slot.x, slot.y, slot.w, slot.h);

        if (slot.role === 'hero') {
          const pillLabel =
            model.statusLabel === 'VENDIDO'
              ? 'VENDIDO'
              : model.statusLabel === 'RESERVADO'
                ? 'RESERVADO'
                : 'PRONTO PARA RODAR';
          doc.setFont(displayFont, 'bold');
          doc.setFontSize(7.4);
          const pillW = Math.min(slot.w - 8, doc.getTextWidth(pillLabel) + 11);
          const pillH = 6.0;
          const pillX = slot.x + 2.8;
          const pillY = slot.y + 2.8;

          doc.setFillColor(...OFERTA_COLORS.goldBright);
          doc.roundedRect(pillX, pillY, pillW, pillH, 1.8, 1.8, 'F');
          drawPdfIcon(doc, 'check', pillX + 2.2, pillY + 1.3, 3.4, OFERTA_COLORS.inkDark);
          doc.setTextColor(...OFERTA_COLORS.inkDark);
          doc.text(pillLabel, pillX + 6.6, pillY + 4.1);
        }
      });
    }

    // 5. Band 4 — Clean Technical Specs Heading (zero yellow bar)
    doc.setFont(displayFont, 'bold');
    doc.setFontSize(Math.min(11.4, pt(10.8)));
    doc.setTextColor(...OFERTA_COLORS.white);
    doc.text('Especificações Técnicas', OFERTA_MARGIN, OFERTA_LAYOUT.specHeaderY + 5.2);

    // 6. Band 5 — 3 x 4 Clean Frosted-Glass Spec Cards (ZERO yellow borders, ZERO underlines)
    const specColW = (OFERTA_CONTENT_W - OFERTA_LAYOUT.specColGap * 2) / 3;
    const specList = model.ofertaSpecItems.slice(0, 12);
    specList.forEach((item, idx) => {
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      const cx = OFERTA_MARGIN + col * (specColW + OFERTA_LAYOUT.specColGap);
      const cy =
        OFERTA_LAYOUT.specGridTopY + row * (OFERTA_LAYOUT.specCardH + OFERTA_LAYOUT.specRowGap);

      drawPdfIcon(doc, item.icon, cx + 3.9, cy + 3.6, 5.8, [226, 232, 240]);

      const tx = cx + 13.4;
      const tw = specColW - 15.8;

      doc.setFont(bodyFont, 'normal');
      doc.setFontSize(Math.min(6.7, pt(6.4)));
      doc.setTextColor(148, 163, 184);
      doc.text(safe(item.label), tx, cy + 5.1);

      doc.setFont(bodyFont, 'bold');
      doc.setFontSize(Math.min(8.8, pt(8.3)));
      doc.setTextColor(...OFERTA_COLORS.white);
      const valText = doc.splitTextToSize(safe(item.value), tw)[0] || safe(item.value);
      doc.text(valText, tx, cy + 10.2);
    });

    // 7. Band 6 — Clean Dark-Glass Advertiser Description Card
    doc.setFont(displayFont, 'bold');
    doc.setFontSize(Math.min(10.5, pt(9.8)));
    doc.setTextColor(56, 189, 248);
    doc.text('Descrição do Anunciante', OFERTA_MARGIN, OFERTA_LAYOUT.descHeaderY + 4.4);

    const combinedDesc = hasNotes
      ? `${safe(model.vehicleDescription)}\nObs.: ${safe(options.customNotes)}`
      : safe(model.vehicleDescription);
    const descBoxH = hasNotes ? OFERTA_LAYOUT.descBoxH - 1.5 : OFERTA_LAYOUT.descBoxH;
    const descSize = Math.min(8.8, pt(8.2));
    const descStep = lineStep(descSize, 0.45);
    const maxDescLines = Math.max(3, Math.floor((descBoxH - 4.5) / descStep));

    doc.setFont(bodyFont, 'normal');
    doc.setFontSize(descSize);
    doc.setTextColor(226, 232, 240);
    const descWrapped: string[] = doc.splitTextToSize(combinedDesc, OFERTA_CONTENT_W - 8);
    const descDisplayLines = descWrapped.slice(0, maxDescLines);
    if (descWrapped.length > maxDescLines && descDisplayLines.length > 0) {
      const last = descDisplayLines[descDisplayLines.length - 1];
      descDisplayLines[descDisplayLines.length - 1] =
        `${last.replace(/[.,;:\s]+$/, '').slice(0, -3)}...`;
    }
    doc.text(descDisplayLines, OFERTA_MARGIN + 4, OFERTA_LAYOUT.descBoxTopY + 5.4);

    // 8. Band 7 — Signature Vibrant Green WhatsApp Pill CTA
    const waCenterY = OFERTA_LAYOUT.waBandTopY + OFERTA_LAYOUT.waBandH / 2;
    const hasQr = Boolean(waQrDataUrl);
    const waTextX = OFERTA_MARGIN + 27.5;
    const waMaxW = hasQr ? OFERTA_CONTENT_W - 55 : OFERTA_CONTENT_W - 36;

    doc.setFont(displayFont, 'bold');
    doc.setFontSize(hasQr ? 16.5 : 18.5);
    doc.setTextColor(...OFERTA_COLORS.white);
    doc.text(safe(model.sellerDisplayPhone), waTextX, waCenterY - 1.2);

    doc.setFont(bodyFont, 'bold');
    doc.setFontSize(8.8);
    doc.setTextColor(240, 253, 244);
    const waCtaSub =
      model.sellerDisplayName && model.sellerDisplayName !== 'Anunciante Independente'
        ? `Chame no WhatsApp · ${safe(model.sellerDisplayName)} · Consulte disponibilidade`
        : 'Chame no WhatsApp e agende sua visita';
    doc.text(doc.splitTextToSize(waCtaSub, waMaxW)[0] || waCtaSub, waTextX, waCenterY + 5.8);

    if (waQrDataUrl) {
      const qrBoxSize = 21.5;
      const qrX = pageW - OFERTA_MARGIN - qrBoxSize - 2.6;
      const qrY = OFERTA_LAYOUT.waBandTopY + (OFERTA_LAYOUT.waBandH - qrBoxSize) / 2;
      doc.setFillColor(255, 255, 255);
      doc.roundedRect(qrX, qrY, qrBoxSize, qrBoxSize, 2.2, 2.2, 'F');
      doc.addImage(waQrDataUrl, 'PNG', qrX + 1.2, qrY + 1.2, qrBoxSize - 2.4, qrBoxSize - 2.4);
    }

    // 9. Band 8 — Clean Trust Footer Strip (ZERO underlines)
    const fy = OFERTA_LAYOUT.footerRowY;
    const trustCols: Array<{ icon: 'shieldCheck' | 'handshake' | 'mapPin'; label: string; x: number }> = [
      { icon: 'shieldCheck', label: 'Negociação Segura', x: OFERTA_MARGIN },
      { icon: 'handshake', label: 'Contato Direto', x: OFERTA_MARGIN + 56 },
      { icon: 'mapPin', label: safe(model.sellerDisplayLocation), x: OFERTA_MARGIN + 106 },
    ];
    trustCols.forEach((col) => {
      drawPdfIcon(doc, col.icon, col.x, fy - 3.6, 5.2, [226, 232, 240]);
      doc.setFont(bodyFont, 'bold');
      doc.setFontSize(8.2);
      doc.setTextColor(203, 213, 225);
      doc.text(doc.splitTextToSize(col.label, 52)[0] || col.label, col.x + 6.8, fy);
    });

    return {
      doc,
      filename: model.filename,
      pageCount: doc.getNumberOfPages(),
      isSiteFontEmbedded: resolvedFonts.isSiteFontEmbedded,
    };
  }

  const paintPageBackground = () => {
    if (palette.mode === 'escuro') {
      doc.setFillColor(...palette.pageBg);
      doc.rect(0, 0, pageW, pageH, 'F');
    }
  };

  paintPageBackground();

  const ensureSpace = (currentY: number, needed: number): number => {
    if (currentY + needed > footerGuardY) {
      doc.addPage();
      paintPageBackground();
      return 15;
    }
    return currentY;
  };

  // Adaptive photo showcase height so even fichas with commercial notes + WhatsApp QR fit cleanly on 1 A4 page
  const hasNotes = Boolean(options.customNotes && options.customNotes.trim());
  const photoMaxH = hasNotes ? (includeWhatsappQr ? 61 : 65) : includeWhatsappQr ? 68 : 72;

  // Precompute exact photographic showcase geometry BEFORE fetching/cropping images
  const allCandidateUrls = [
    ...(model.primaryPhoto ? [model.primaryPhoto] : []),
    ...model.galleryPhotos,
  ].slice(0, 5);

  const previewLayout = computePhotoShowcaseLayout(
    allCandidateUrls.length,
    margin,
    0,
    contentW,
    photoMaxH
  );

  // Preload photos fitted to their exact slot aspect ratios + optional WhatsApp-only QR
  const [waQrDataUrl, fittedPhotosRaw] = await Promise.all([
    includeWhatsappQr && model.whatsappContactUrl
      ? generateTruckQrCodeDataUrl(model.whatsappContactUrl, 280)
      : Promise.resolve(null),
    Promise.all(
      allCandidateUrls.map((url, idx) => {
        const slot = previewLayout.slots[idx];
        const targetAspect = slot ? slot.aspectRatio : 1.5;
        const maxW = idx === 0 ? 1150 : 640;
        const quality = idx === 0 ? 0.86 : 0.82;
        return loadImageFittedAsJpegDataUrl(url, targetAspect, maxW, quality);
      })
    ),
  ]);

  const loadedPhotos = fittedPhotosRaw.filter((img): img is string => Boolean(img));

  // ============================================================================
  // 1. SITE-BRANDED INSTITUTIONAL MASTHEAD (Exact Caminhões à Venda Identity)
  // ============================================================================
  const headerH = 26.5;
  doc.setFillColor(...palette.mastheadBg);
  doc.rect(0, 0, pageW, headerH, 'F');
  drawSiteHorizonRule(doc, 0, headerH, pageW, 1.15);

  // Vector site truck emblem (exact /public/icon.svg)
  const logoSize = 13.5;
  const logoY = 6.5;
  drawSiteBrandLogo(doc, margin, logoY, logoSize);

  const badgeBoxW = 50;
  const badgeBoxX = pageW - margin - badgeBoxW;
  const headerTextX = margin + logoSize + 4.2;
  const headerTextMaxW = badgeBoxX - headerTextX - 4.5;

  // Top brand eyebrow
  doc.setFont(displayFont, 'bold');
  doc.setFontSize(6.7);
  doc.setTextColor(...palette.skyCyan);
  doc.text('CAMINHÕES À VENDA  -  PORTAL DE VEÍCULOS PESADOS', headerTextX, 7.6);

  // Main customizable header title
  doc.setFont(displayFont, 'bold');
  doc.setFontSize(Math.min(14.6, pt(13)));
  doc.setTextColor(255, 255, 255);
  const headerTitleLine =
    doc.splitTextToSize(safe(model.headerTitle), headerTextMaxW)[0] || 'Ficha Técnica do Veículo';
  doc.text(headerTitleLine, headerTextX, 13.8);

  // Advertiser & Phone line with crisp vector icons
  const subRowY = 18.4;
  drawPdfIcon(doc, 'user', headerTextX, subRowY - 2.3, 2.7, palette.gold);
  doc.setFont(bodyFont, 'normal');
  doc.setFontSize(Math.min(8.5, pt(7.8)));
  doc.setTextColor(226, 232, 240);
  const sellerHeaderLine = `${safe(model.sellerDisplayName)}  |  ${safe(model.sellerDisplayPhone)}`;
  doc.text(
    doc.splitTextToSize(sellerHeaderLine, headerTextMaxW - 4)[0] || sellerHeaderLine,
    headerTextX + 3.8,
    subRowY
  );

  // Location micro-line
  drawPdfIcon(doc, 'mapPin', headerTextX, 22.8 - 2.2, 2.5, palette.skyCyan);
  doc.setFont(bodyFont, 'normal');
  doc.setFontSize(7.1);
  doc.setTextColor(148, 163, 184);
  doc.text(
    `${safe(model.sellerDisplayLocation)}  -  Ficha informativa para conferência do interessado`,
    headerTextX + 3.8,
    22.8
  );

  // Right status & year card (zero internal listing IDs)
  doc.setFillColor(...palette.mastheadCardBg);
  doc.roundedRect(badgeBoxX, 4.2, badgeBoxW, 18.2, 2.2, 2.2, 'F');
  doc.setDrawColor(...palette.brandBlueDeep);
  doc.setLineWidth(0.32);
  doc.roundedRect(badgeBoxX, 4.2, badgeBoxW, 18.2, 2.2, 2.2, 'S');

  doc.setFillColor(...model.statusColor);
  doc.roundedRect(badgeBoxX + 3.2, 5.8, badgeBoxW - 6.4, 4.9, 1.3, 1.3, 'F');
  doc.setFont(displayFont, 'bold');
  doc.setFontSize(6.9);
  doc.setTextColor(255, 255, 255);
  doc.text(safe(model.statusLabel), badgeBoxX + badgeBoxW / 2, 9.2, { align: 'center' });

  doc.setFont(displayFont, 'bold');
  doc.setFontSize(7.6);
  doc.setTextColor(...palette.gold);
  doc.text(
    `Ano ${truck.ano_fabricacao}/${truck.ano_modelo}`,
    badgeBoxX + badgeBoxW / 2,
    15.2,
    { align: 'center' }
  );
  doc.setFont(bodyFont, 'normal');
  doc.setFontSize(6.8);
  doc.setTextColor(203, 213, 225);
  doc.text(
    `Emissão: ${formatDateBR(new Date().toISOString())}`,
    badgeBoxX + badgeBoxW / 2,
    19.8,
    { align: 'center' }
  );

  let y = headerH + 6.2;

  // ============================================================================
  // 2. HERO TITLE, ICON PILL BADGES & PRICE / FIPE CARD
  // ============================================================================
  const priceBoxW = 59;
  const titleMaxW = contentW - priceBoxW - 5;
  const titleFontSize = Math.min(16.5, pt(14.5));
  const titleStep = lineStep(titleFontSize, 0.43);

  doc.setFont(displayFont, 'bold');
  doc.setFontSize(titleFontSize);
  doc.setTextColor(...palette.textPrimary);
  const titleLines = doc.splitTextToSize(safe(model.vehicleTitle), titleMaxW).slice(0, 2);
  doc.text(titleLines, margin, y + 4.4);

  // Draw semantic icon pill badges matching DetailTitlePriceCard on the site
  let badgeX = margin;
  const badgeY = y + titleLines.length * titleStep + 2.4;
  const badgeH = 5.4;
  const badgeMaxX = margin + titleMaxW;

  for (const b of model.badgeItems) {
    const label = safe(b.label);
    doc.setFont(bodyFont, 'bold');
    doc.setFontSize(6.8);
    const pillW = Math.min(badgeMaxX - badgeX, doc.getTextWidth(label) + 7.2);
    if (pillW < 14 || badgeX + pillW > badgeMaxX + 0.5) break;

    let pillFill: RgbColor = palette.cardMutedBg;
    let pillBorder: RgbColor = palette.cardBorder;
    let pillText: RgbColor = palette.textSecondary;
    let iconColor: RgbColor = palette.brandBlue;

    if (b.tone === 'blue') {
      pillFill = palette.mode === 'escuro' ? [18, 43, 94] : [239, 246, 255];
      pillBorder = palette.brandBlue;
      pillText = palette.mode === 'escuro' ? [147, 197, 253] : [29, 78, 216];
      iconColor = palette.mode === 'escuro' ? palette.skyCyan : palette.brandBlue;
    } else if (b.tone === 'emerald') {
      pillFill = palette.emeraldBg;
      pillBorder = palette.emeraldBorder;
      pillText = palette.emerald;
      iconColor = palette.emerald;
    } else if (b.tone === 'amber') {
      pillFill = palette.mode === 'escuro' ? [56, 39, 9] : [254, 243, 199];
      pillBorder = palette.amber;
      pillText = palette.mode === 'escuro' ? palette.gold : [180, 83, 9];
      iconColor = palette.mode === 'escuro' ? palette.gold : palette.amber;
    }

    doc.setFillColor(...pillFill);
    doc.setDrawColor(...pillBorder);
    doc.setLineWidth(0.25);
    doc.roundedRect(badgeX, badgeY, pillW, badgeH, 1.4, 1.4, 'FD');

    drawPdfIcon(doc, b.icon, badgeX + 1.8, badgeY + 1.2, 2.9, iconColor);

    doc.setFont(bodyFont, 'bold');
    doc.setFontSize(6.7);
    doc.setTextColor(...pillText);
    doc.text(label, badgeX + 5.4, badgeY + 3.7);

    badgeX += pillW + 2;
  }

  // Right Price / FIPE Box
  const priceBoxX = pageW - margin - priceBoxW;
  const priceBoxH = priceSummary.savingsText && includePrice ? 22 : 18.8;
  if (includePrice) {
    doc.setFillColor(...palette.emeraldBg);
    doc.setDrawColor(...palette.emeraldBorder);
    doc.setLineWidth(0.45);
    doc.roundedRect(priceBoxX, y - 0.8, priceBoxW, priceBoxH, 2.4, 2.4, 'FD');

    doc.setFont(bodyFont, 'bold');
    doc.setFontSize(6.6);
    doc.setTextColor(...palette.textMuted);
    doc.text('VALOR INFORMADO', priceBoxX + priceBoxW / 2, y + 3.4, { align: 'center' });

    doc.setFont(displayFont, 'bold');
    doc.setFontSize(Math.min(14.4, pt(13.2)));
    doc.setTextColor(...palette.emerald);
    doc.text(safe(priceSummary.priceText), priceBoxX + priceBoxW / 2, y + 10.3, {
      align: 'center',
    });

    if (priceSummary.fipeText) {
      doc.setFont(bodyFont, 'normal');
      doc.setFontSize(6.9);
      doc.setTextColor(...palette.textMuted);
      doc.text(safe(priceSummary.fipeText), priceBoxX + priceBoxW / 2, y + 14.6, {
        align: 'center',
      });
    }
    if (priceSummary.savingsText) {
      doc.setFont(bodyFont, 'bold');
      doc.setFontSize(6.7);
      doc.setTextColor(...palette.emerald);
      doc.text(
        doc.splitTextToSize(safe(priceSummary.savingsText), priceBoxW - 4)[0] || '',
        priceBoxX + priceBoxW / 2,
        y + 18.4,
        { align: 'center' }
      );
    }
  } else {
    doc.setFillColor(...palette.cardMutedBg);
    doc.setDrawColor(...palette.brandBlue);
    doc.setLineWidth(0.4);
    doc.roundedRect(priceBoxX, y - 0.8, priceBoxW, 18.8, 2.4, 2.4, 'FD');

    doc.setFont(bodyFont, 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(...palette.textMuted);
    doc.text('CONDIÇÃO COMERCIAL', priceBoxX + priceBoxW / 2, y + 4.2, { align: 'center' });
    doc.setFont(displayFont, 'bold');
    doc.setFontSize(Math.min(11.8, pt(10.8)));
    doc.setTextColor(...palette.textPrimary);
    doc.text('CONSULTAR VALOR', priceBoxX + priceBoxW / 2, y + 11, { align: 'center' });
    doc.setFont(bodyFont, 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...palette.brandBlue);
    doc.text('Negociação direta com o anunciante', priceBoxX + priceBoxW / 2, y + 15.2, {
      align: 'center',
    });
  }

  y += Math.max(priceBoxH + 3.2, titleLines.length * titleStep + badgeH + 5.8);

  // ============================================================================
  // 3. SMART PHOTO SHOWCASE BENTO GRID (Natural Aspect Ratios — Zero Stretching)
  // ============================================================================
  if (loadedPhotos.length > 0) {
    const finalPhotoLayout = computePhotoShowcaseLayout(
      loadedPhotos.length,
      margin,
      y,
      contentW,
      photoMaxH
    );

    finalPhotoLayout.slots.forEach((slot, idx) => {
      const photoData = loadedPhotos[idx];
      if (!photoData) return;

      doc.setFillColor(...palette.photoFrameBg);
      doc.setDrawColor(...palette.cardBorder);
      doc.setLineWidth(0.35);
      doc.roundedRect(slot.x, slot.y, slot.w, slot.h, 2.2, 2.2, 'FD');

      const pad = 0.7;
      doc.addImage(photoData, 'JPEG', slot.x + pad, slot.y + pad, slot.w - pad * 2, slot.h - pad * 2);

      // Crisp inner frame overlay so corners stay clean
      doc.setDrawColor(...palette.cardBorder);
      doc.setLineWidth(0.3);
      doc.roundedRect(slot.x, slot.y, slot.w, slot.h, 2.2, 2.2, 'S');

      // Subtle photo count tag on Hero frame
      if (slot.role === 'hero') {
        const photoTag =
          loadedPhotos.length > 1
            ? `Foto principal - ${loadedPhotos.length} fotos`
            : 'Registro fotográfico';
        doc.setFont(bodyFont, 'bold');
        doc.setFontSize(6.8);
        const tagW = Math.min(slot.w - 6, Math.max(36, doc.getTextWidth(photoTag) + 10));
        const tagX = slot.x + slot.w - tagW - 2.4;
        const tagY = slot.y + slot.h - 7.1;

        doc.setFillColor(4, 10, 24);
        doc.roundedRect(tagX, tagY, tagW, 5.1, 1.3, 1.3, 'F');
        drawPdfIcon(doc, 'camera', tagX + 2.1, tagY + 1.1, 2.9, palette.skyCyan);
        doc.setTextColor(255, 255, 255);
        doc.text(photoTag, tagX + 6, tagY + 3.5);
      }
    });

    // When only 1 photo is present, render 4 Quick-Highlight Icon Cards in the side panel
    if (finalPhotoLayout.highlightPanel) {
      const hp = finalPhotoLayout.highlightPanel;
      const itemGap = 2.4;
      const itemH = (hp.h - itemGap * 3) / 4;

      model.quickHighlights.forEach((item, idx) => {
        const iy = hp.y + idx * (itemH + itemGap);
        doc.setFillColor(...palette.cardMutedBg);
        doc.setDrawColor(...palette.cardBorder);
        doc.setLineWidth(0.3);
        doc.roundedRect(hp.x, iy, hp.w, itemH, 2.0, 2.0, 'FD');

        // Icon badge
        const iconBox = 8.4;
        doc.setFillColor(...palette.iconPillBg);
        doc.roundedRect(hp.x + 2.6, iy + (itemH - iconBox) / 2, iconBox, iconBox, 1.6, 1.6, 'F');
        drawPdfIcon(
          doc,
          item.icon,
          hp.x + 2.6 + (iconBox - 4.2) / 2,
          iy + (itemH - 4.2) / 2,
          4.2,
          palette.iconStroke
        );

        const tx = hp.x + 13;
        const tw = hp.w - 15;
        doc.setFont(bodyFont, 'bold');
        doc.setFontSize(6.5);
        doc.setTextColor(...palette.textMuted);
        doc.text(safe(item.label).toUpperCase(), tx, iy + 6.4);

        doc.setFont(displayFont, 'bold');
        doc.setFontSize(Math.min(9.6, pt(8.8)));
        doc.setTextColor(...palette.textPrimary);
        const valText = doc.splitTextToSize(safe(item.value), tw)[0] || safe(item.value);
        doc.text(valText, tx, iy + 11.8);
      });
    }

    y += finalPhotoLayout.totalHeight + 4.8;
  }

  // ============================================================================
  // 4. TECHNICAL SPECIFICATIONS — 3×4 SITE-THEMED ICON CARD GRID
  // ============================================================================
  const sectionFontSize = Math.min(10.5, pt(9.4));
  y = ensureSpace(y, 62);
  y = drawDatasheetSectionBar(
    doc,
    heading('1. Especificações Técnicas do Veículo'),
    'truck',
    y,
    margin,
    contentW,
    displayFont,
    sectionFontSize,
    palette
  );

  const cols = 3;
  const colGap = 2.6;
  const rowGap = 2.0;
  const cardW = (contentW - colGap * (cols - 1)) / cols;
  const cardH = 11.2;
  const iconBoxSize = 6.8;

  const totalRows = Math.ceil(model.specItems.length / cols);
  for (let r = 0; r < totalRows; r++) {
    y = ensureSpace(y, cardH + rowGap);
    for (let c = 0; c < cols; c++) {
      const idx = r * cols + c;
      const item = model.specItems[idx];
      if (!item) continue;

      const cx = margin + c * (cardW + colGap);
      const cy = y;

      doc.setFillColor(...palette.cardMutedBg);
      doc.setDrawColor(...palette.cardBorder);
      doc.setLineWidth(0.26);
      doc.roundedRect(cx, cy, cardW, cardH, 1.8, 1.8, 'FD');

      // Crisp rounded vector icon tile
      const ix = cx + 2.1;
      const iy = cy + (cardH - iconBoxSize) / 2;
      drawPdfIconBadge(doc, item.icon, ix, iy, iconBoxSize, palette.iconPillBg, palette.iconStroke, 1.5);

      // Label + Value
      const tx = ix + iconBoxSize + 2.2;
      const tw = cardW - (tx - cx) - 2;

      doc.setFont(bodyFont, 'bold');
      doc.setFontSize(Math.min(6.7, pt(6.1)));
      doc.setTextColor(...palette.textMuted);
      doc.text(safe(item.label).toUpperCase(), tx, cy + 4.4);

      const valSize = Math.min(8.7, pt(8));
      doc.setFont(bodyFont, 'bold');
      doc.setFontSize(valSize);
      doc.setTextColor(...palette.textPrimary);
      const valLine = doc.splitTextToSize(safe(item.value), tw)[0] || safe(item.value);
      doc.text(valLine, tx, cy + 8.7);
    }
    y += cardH + rowGap;
  }

  y += 2.2;

  // ============================================================================
  // 5. VEHICLE DESCRIPTION (Full Multi-Page Flow — Zero Silent Truncation)
  // ============================================================================
  const cleanDesc = safe(model.vehicleDescription);
  const descFontSize = Math.min(9.8, pt(8.6));
  const descLineH = lineStep(descFontSize, 0.48);

  doc.setFont(bodyFont, 'normal');
  doc.setFontSize(descFontSize);
  const allDescLines: string[] = doc.splitTextToSize(cleanDesc, contentW - 8);

  y = ensureSpace(y, 24);
  y = drawDatasheetSectionBar(
    doc,
    heading('2. Descrição e Informações do Anunciante'),
    'fileText',
    y,
    margin,
    contentW,
    displayFont,
    sectionFontSize,
    palette
  );

  let lineCursor = 0;
  while (lineCursor < allDescLines.length) {
    const remainingH = footerGuardY - y - 4.5;
    const maxLinesHere = Math.max(1, Math.floor((remainingH - 5.5) / descLineH));
    const chunk = allDescLines.slice(lineCursor, lineCursor + maxLinesHere);
    const boxH = Math.max(12.5, chunk.length * descLineH + 5.8);

    doc.setFillColor(...palette.cardBg);
    doc.setDrawColor(...palette.cardBorder);
    doc.setLineWidth(0.28);
    doc.roundedRect(margin, y, contentW, boxH, 2.0, 2.0, 'FD');

    doc.setFont(bodyFont, 'normal');
    doc.setFontSize(descFontSize);
    doc.setTextColor(...palette.textSecondary);
    doc.text(chunk, margin + 4, y + 5.2);

    y += boxH + 4;
    lineCursor += chunk.length;

    if (lineCursor < allDescLines.length) {
      doc.addPage();
      paintPageBackground();
      y = 15;
    }
  }

  // Optional Commercial Notes Callout
  if (hasNotes) {
    const cleanNotes = safe(options.customNotes);
    const noteFontSize = Math.min(9.0, pt(8.1));
    const noteLineH = lineStep(noteFontSize, 0.45);
    doc.setFont(bodyFont, 'normal');
    doc.setFontSize(noteFontSize);
    const noteLines = doc.splitTextToSize(cleanNotes, contentW - 10).slice(0, 5);
    const noteBoxH = Math.max(11.5, noteLines.length * noteLineH + 6.8);
    y = ensureSpace(y, noteBoxH + 3.5);

    doc.setFillColor(...palette.noteBg);
    doc.setDrawColor(...palette.noteBorder);
    doc.setLineWidth(0.32);
    doc.roundedRect(margin, y, contentW, noteBoxH, 2.0, 2.0, 'FD');

    drawPdfIcon(doc, 'fileText', margin + 3.6, y + 2.3, 3.0, palette.amber);
    doc.setFont(displayFont, 'bold');
    doc.setFontSize(Math.min(8.2, pt(7.4)));
    doc.setTextColor(...palette.noteTitle);
    doc.text(heading('Condições e Observações do Anunciante:'), margin + 7.8, y + 4.6);

    doc.setFont(bodyFont, 'normal');
    doc.setFontSize(noteFontSize);
    doc.setTextColor(...palette.textPrimary);
    doc.text(noteLines, margin + 4.2, y + 8.6);
    y += noteBoxH + 3.2;
  }

  // ============================================================================
  // 6. DIRECT ADVERTISER CONTACT CARD (STRICTLY ZERO LISTING LINKS OR IDs)
  // ============================================================================
  const contactCardH = waQrDataUrl ? 28.5 : 24.5;
  y = ensureSpace(y, contactCardH + 2.5);

  doc.setFillColor(...palette.contactBg);
  doc.setDrawColor(...palette.contactBorder);
  doc.setLineWidth(0.38);
  doc.roundedRect(margin, y, contentW, contactCardH, 2.4, 2.4, 'FD');

  const qrPanelW = waQrDataUrl ? 28 : 0;
  const textAreaW = contentW - qrPanelW - 12;
  const cx = margin + 4.6;

  // Title row with framed vector phone icon
  drawPdfIconBadge(doc, 'phone', cx, y + 2.4, 5.2, palette.iconPillBg, palette.brandBlue, 1.2);
  doc.setFont(displayFont, 'bold');
  doc.setFontSize(Math.min(10, pt(9.0)));
  doc.setTextColor(...palette.textPrimary);
  doc.text(heading('Contato Direto com o Anunciante'), cx + 6.8, y + 6.1);

  // Advertiser row
  drawPdfIcon(doc, 'user', cx + 0.3, y + 9.0, 2.9, palette.textMuted);
  doc.setFont(bodyFont, 'bold');
  doc.setFontSize(Math.min(9.2, pt(8.4)));
  doc.setTextColor(...palette.textPrimary);
  const sellerLine = `Responsável: ${safe(model.sellerDisplayName)}`;
  doc.text(doc.splitTextToSize(sellerLine, textAreaW)[0] || sellerLine, cx + 4.6, y + 11.4);

  // WhatsApp / Phone row
  drawPdfIcon(doc, 'phone', cx + 0.3, y + 14.0, 2.9, palette.emerald);
  doc.setFont(displayFont, 'bold');
  doc.setFontSize(Math.min(9.6, pt(8.8)));
  doc.setTextColor(...palette.emerald);
  doc.text(`WhatsApp / Telefone: ${safe(model.sellerDisplayPhone)}`, cx + 4.6, y + 16.4);

  // Location & disclaimer row
  drawPdfIcon(doc, 'mapPin', cx + 0.3, y + 18.8, 2.9, palette.brandBlue);
  doc.setFont(bodyFont, 'normal');
  doc.setFontSize(Math.min(8.0, pt(7.4)));
  doc.setTextColor(...palette.textMuted);
  const locText = `${safe(model.sellerDisplayLocation)}  -  Consulte disponibilidade e agende verificação presencial diretamente com o anunciante.`;
  const locLines = doc.splitTextToSize(locText, textAreaW).slice(0, 2);
  doc.text(locLines, cx + 4.6, y + 21.0);

  // Optional WhatsApp-only QR Code (encodes ONLY wa.me phone, NEVER any listing link)
  if (waQrDataUrl) {
    const qrBoxSize = 23.8;
    const qrBoxX = margin + contentW - qrBoxSize - 3.2;
    const qrBoxY = y + (contactCardH - qrBoxSize) / 2;

    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(...palette.cardBorder);
    doc.setLineWidth(0.3);
    doc.roundedRect(qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 1.6, 1.6, 'FD');

    const qrImgSize = 18.8;
    doc.addImage(
      waQrDataUrl,
      'PNG',
      qrBoxX + (qrBoxSize - qrImgSize) / 2,
      qrBoxY + 1.0,
      qrImgSize,
      qrImgSize
    );

    doc.setFont(displayFont, 'bold');
    doc.setFontSize(5.7);
    doc.setTextColor(4, 10, 24);
    doc.text('WHATSAPP DIRETO', qrBoxX + qrBoxSize / 2, qrBoxY + qrBoxSize - 1.1, {
      align: 'center',
    });
  }

  addPageFooters(
    doc,
    'Caminhões à Venda  -  Dados fornecidos pelo anunciante  -  Valores e disponibilidade sujeitos à confirmação',
    bodyFont,
    {
      line: palette.cardBorder,
      text: palette.textMuted,
    }
  );

  return {
    doc,
    filename: model.filename,
    pageCount: doc.getNumberOfPages(),
    isSiteFontEmbedded: resolvedFonts.isSiteFontEmbedded,
  };
}

/**
 * Generates and downloads an optimized, site-themed A4 technical PDF datasheet
 * ("Ficha Técnica") for a vehicle listing — strictly without any listing links.
 */
export async function generateTruckListingPdf(
  truck: TruckItem,
  siteSettings: { phone: string; email: string },
  options: TruckDatasheetOptions = {}
): Promise<string> {
  const { doc, filename } = await buildTruckListingPdfDoc(truck, siteSettings, options);
  doc.save(filename);
  return filename;
}

const VITRINE_HEADER_REF_IMAGE = '/assets/aistudio/Cat_logo_de_Caminh_es___Venda_bacddc5b.webp';
const VITRINE_HEADER_REF_FALLBACK_IMAGE = '/assets/aistudio/Cat_logo_de_Caminh_es___Venda_bacddc5b.png';
const VITRINE_NAVY: [number, number, number] = [7, 31, 68];
const VITRINE_GOLD: [number, number, number] = [248, 204, 21];
const VITRINE_GOLD_BORDER: [number, number, number] = [234, 189, 22];

interface VitrineHeaderAsset {
  dataUrl: string;
  aspectRatio: number;
  navyRgb: [number, number, number];
}

/**
 * Loads the reference header banner (WebP with PNG fallback),
 * crops strictly the top masthead band (y: 0..24.41% of reference A4), and cleanly paints out
 * the static right-hand badge box using the sampled navy background so jsPDF can render the
 * dynamic vehicle count and "VITRINE DE ESTOQUE" badge with crisp vector typography.
 */
async function loadVitrineHeaderBannerAsset(timeoutMs = 6000): Promise<VitrineHeaderAsset | null> {
  if (typeof Image === 'undefined' || typeof document === 'undefined') {
    return null;
  }

  return new Promise((resolve) => {
    let settled = false;
    const finish = (value: VitrineHeaderAsset | null) => {
      if (settled) return;
      settled = true;
      if (timer) window.clearTimeout(timer);
      resolve(value);
    };

    const timer =
      typeof window !== 'undefined' ? window.setTimeout(() => finish(null), timeoutMs) : null;

    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      let triedFallback = false;
      img.onerror = () => {
        if (!triedFallback) {
          triedFallback = true;
          img.src = VITRINE_HEADER_REF_FALLBACK_IMAGE;
          return;
        }
        finish(null);
      };
      img.onload = () => {
        try {
          const srcW = Math.max(1, img.naturalWidth);
          const srcH = Math.max(1, img.naturalHeight);
          // Exact top masthead height including the bottom gold stripe (364 / 1491 ≈ 0.2441)
          const cropH = Math.max(1, Math.round(srcH * 0.2441));

          const targetW = 1580;
          const scale = targetW / srcW;
          const targetH = Math.max(1, Math.round(cropH * scale));

          const canvas = document.createElement('canvas');
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            releaseCanvasMemory(canvas);
            finish(null);
            return;
          }

          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(img, 0, 0, srcW, cropH, 0, 0, targetW, targetH);

          // Sample the exact navy backdrop between the vertical white divider (0.622) and old right box (0.665)
          let navyRgb: [number, number, number] = [...VITRINE_NAVY];
          try {
            const sx = Math.min(targetW - 1, Math.round(targetW * 0.645));
            const sy = Math.min(targetH - 1, Math.round(targetH * 0.08));
            const pixel = ctx.getImageData(sx, sy, 1, 1).data;
            if (pixel[3] > 200 && pixel[0] < 40 && pixel[1] < 70 && pixel[2] > 30) {
              navyRgb = [pixel[0], pixel[1], pixel[2]];
            }
          } catch {
            // Keep default VITRINE_NAVY if getImageData is unavailable
          }

          // Mask out the static right-hand badge ("32 VEÍCULOS / CATÁLOGO DE OFERTAS")
          // White vertical divider is at x ≈ 0.6218; yellow URL pill starts at y ≈ 0.1556/0.2441 ≈ 0.6374
          const maskX = Math.floor(targetW * 0.646);
          const maskY = 0;
          const maskW = targetW - maskX;
          const maskH = Math.floor(targetH * 0.618);
          ctx.fillStyle = `rgb(${navyRgb[0]}, ${navyRgb[1]}, ${navyRgb[2]})`;
          ctx.fillRect(maskX, maskY, maskW, maskH);

          const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
          releaseCanvasMemory(canvas);
          finish({
            dataUrl,
            aspectRatio: targetW / targetH,
            navyRgb,
          });
        } catch {
          finish(null);
        }
      };
      img.onerror = () => finish(null);
      img.src = VITRINE_HEADER_REF_IMAGE;
    } catch {
      finish(null);
    }
  });
}

function drawVitrineVectorHeaderFallback(
  doc: JsPDFType,
  pageW: number,
  headerH: number,
  displayFont: string,
  bodyFont: string
): void {
  const goldStripH = 2.4;
  const navyH = headerH - goldStripH;

  doc.setFillColor(...VITRINE_NAVY);
  doc.rect(0, 0, pageW, navyH, 'F');
  doc.setFillColor(...VITRINE_GOLD);
  doc.rect(0, navyH, pageW, goldStripH, 'F');

  // Left emblem fallback
  drawSiteBrandLogo(doc, 10, 8, 28);

  // Center-left title lockup matching reference layout
  doc.setFont(displayFont, 'bold');
  doc.setFontSize(22);
  doc.setTextColor(255, 255, 255);
  doc.text('CAMINHÕES', 45, 16.5);

  doc.setFont(displayFont, 'bold');
  doc.setFontSize(30);
  doc.setTextColor(...VITRINE_GOLD);
  doc.text('À VENDA', 45, 29);

  doc.setFont(bodyFont, 'bold');
  doc.setFontSize(8.3);
  doc.setTextColor(255, 255, 255);
  doc.text('O SEU PRÓXIMO NEGÓCIO COMEÇA AQUI', 45, 36.2);

  // Vertical white divider
  doc.setDrawColor(255, 255, 255);
  doc.setLineWidth(0.75);
  doc.line(130.6, 5.5, 130.6, 39.5);

  // Full-width yellow URL pill
  doc.setFillColor(...VITRINE_GOLD);
  doc.roundedRect(6, 46.2, pageW - 12, 13.2, 3.2, 3.2, 'F');
  doc.setFont(displayFont, 'bold');
  doc.setFontSize(20.5);
  doc.setTextColor(...VITRINE_NAVY);
  doc.text('WWW.CAMINHOESAVENDA.COM', pageW / 2, 55.6, { align: 'center' });

  // Category tagline
  doc.setFont(displayFont, 'bold');
  doc.setFontSize(10.5);
  const categories = ['Caminhões', 'Carretas', 'Implementos', 'Máquinas'];
  const sep = '   •   ';
  const fullLine = categories.join(sep);
  const totalW = doc.getTextWidth(fullLine);
  let cx = (pageW - totalW) / 2;
  categories.forEach((cat, idx) => {
    doc.setTextColor(255, 255, 255);
    doc.text(cat, cx, 66.2);
    cx += doc.getTextWidth(cat);
    if (idx < categories.length - 1) {
      doc.setTextColor(...VITRINE_GOLD);
      doc.text(sep, cx, 66.2);
      cx += doc.getTextWidth(sep);
    }
  });
}

function drawVitrineRightBadge(
  doc: JsPDFType,
  truckCount: number,
  navyRgb: [number, number, number],
  displayFont: string
): void {
  const boxX = 139.2;
  const boxY = 4.6;
  const boxW = 64.5;
  const boxH = 37.2;

  doc.setFillColor(navyRgb[0], navyRgb[1], navyRgb[2]);
  doc.setDrawColor(...VITRINE_GOLD_BORDER);
  doc.setLineWidth(0.85);
  doc.roundedRect(boxX, boxY, boxW, boxH, 3.4, 3.4, 'FD');

  const centerX = boxX + boxW / 2;

  doc.setFont(displayFont, 'bold');
  doc.setFontSize(18.5);
  doc.setTextColor(...VITRINE_GOLD);
  doc.text(
    `${truckCount} ${truckCount === 1 ? 'VEÍCULO' : 'VEÍCULOS'}`,
    centerX,
    boxY + 11.8,
    { align: 'center' }
  );

  doc.setDrawColor(...VITRINE_GOLD_BORDER);
  doc.setLineWidth(0.55);
  doc.line(boxX + 4.8, boxY + 16.4, boxX + boxW - 4.8, boxY + 16.4);

  doc.setFont(displayFont, 'bold');
  doc.setFontSize(14.5);
  doc.setTextColor(255, 255, 255);
  doc.text('VITRINE DE', centerX, boxY + 25.2, { align: 'center' });
  doc.text('ESTOQUE', centerX, boxY + 32.4, { align: 'center' });
}

function drawVitrineRunningHeader(
  doc: JsPDFType,
  pageW: number,
  displayFont: string,
  bodyFont: string
): void {
  doc.setFillColor(...VITRINE_NAVY);
  doc.rect(0, 0, pageW, 16.5, 'F');
  doc.setFillColor(...VITRINE_GOLD);
  doc.rect(0, 16.5, pageW, 1.5, 'F');

  doc.setFont(displayFont, 'bold');
  doc.setFontSize(11);
  doc.setTextColor(255, 255, 255);
  doc.text('CAMINHÕES', 9, 10.6);
  const wCam = doc.getTextWidth('CAMINHÕES ');

  doc.setTextColor(...VITRINE_GOLD);
  doc.text('À VENDA', 9 + wCam, 10.6);
  const wVenda = doc.getTextWidth('À VENDA  ·  ');

  doc.setFont(bodyFont, 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(226, 232, 240);
  doc.text('·  VITRINE DE ESTOQUE', 9 + wCam + wVenda - 3.5, 10.5);

  const pillW = 63;
  const pillX = pageW - 9 - pillW;
  doc.setFillColor(...VITRINE_GOLD);
  doc.roundedRect(pillX, 4.3, pillW, 7.8, 2, 2, 'F');
  doc.setFont(displayFont, 'bold');
  doc.setFontSize(8.4);
  doc.setTextColor(...VITRINE_NAVY);
  doc.text('WWW.CAMINHOESAVENDA.COM', pillX + pillW / 2, 9.5, { align: 'center' });
}

function drawVitrinePageFooters(
  doc: JsPDFType,
  displayFont: string,
  bodyFont: string
): void {
  const pageCount = doc.getNumberOfPages();
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const bannerX = 8;
  const bannerW = pageW - 16;
  const bannerH = 21.5;
  const bannerY = pageH - 27.2;

  for (let p = 1; p <= pageCount; p++) {
    doc.setPage(p);

    // Rounded dark-navy bottom banner matching the reference design
    doc.setFillColor(...VITRINE_NAVY);
    doc.roundedRect(bannerX, bannerY, bannerW, bannerH, 3.6, 3.6, 'F');

    // Line 1: Acesse WWW.CAMINHOESAVENDA.COM
    doc.setFont(displayFont, 'bold');
    doc.setFontSize(12.2);
    const prefix = 'Acesse ';
    const domain = 'WWW.CAMINHOESAVENDA.COM';
    const prefixW = doc.getTextWidth(prefix);
    doc.setFontSize(12.8);
    const domainW = doc.getTextWidth(domain);
    const line1StartX = (pageW - (prefixW + domainW)) / 2;

    doc.setFontSize(12.2);
    doc.setTextColor(255, 255, 255);
    doc.text(prefix, line1StartX, bannerY + 8.6);

    doc.setFontSize(12.8);
    doc.setTextColor(...VITRINE_GOLD);
    doc.text(domain, line1StartX + prefixW, bannerY + 8.6);

    // Line 2: Seller availability CTA requested by user
    doc.setFont(displayFont, 'bold');
    doc.setFontSize(10.8);
    doc.setTextColor(255, 255, 255);
    doc.text('Chame o vendedor e verifique disponibilidade', pageW / 2, bannerY + 16.4, {
      align: 'center',
    });

    // Subtle page counter inside bottom-right of banner
    doc.setFont(bodyFont, 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(148, 163, 184);
    doc.text(`Pág. ${p}/${pageCount}`, bannerX + bannerW - 4, bannerY + bannerH - 2.6, {
      align: 'right',
    });

    // Full-width bottom gold accent strip
    doc.setFillColor(...VITRINE_GOLD);
    doc.rect(0, pageH - 3.6, pageW, 3.6, 'F');
  }
}

/**
 * Builds a multi-vehicle A4 PDF ("Vitrine de Estoque") styled after the brand masthead
 * reference, without using "Catálogo de Ofertas", and highlighting the seller availability CTA.
 */
export async function buildCatalogListingsPdfDoc(
  trucks: TruckItem[],
  siteSettings: { phone: string; email: string },
  catalogTitle = 'Vitrine de Veículos Disponíveis'
): Promise<{ doc: JsPDFType; filename: string }> {
  const doc = await createA4Pdf();
  const { displayFont, bodyFont } = await registerDatasheetFonts(doc, 'site');
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 9;
  const contentW = pageW - margin * 2;

  // Load reference header artwork (falls back gracefully to crisp vector layout in headless mode)
  const headerAsset = await loadVitrineHeaderBannerAsset();
  const headerH = headerAsset ? pageW / headerAsset.aspectRatio : 72.4;

  if (headerAsset) {
    doc.addImage(headerAsset.dataUrl, 'JPEG', 0, 0, pageW, headerH);
    drawVitrineRightBadge(doc, trucks.length, headerAsset.navyRgb, displayFont);
  } else {
    drawVitrineVectorHeaderFallback(doc, pageW, headerH, displayFont, bodyFont);
    drawVitrineRightBadge(doc, trucks.length, VITRINE_NAVY, displayFont);
  }

  // Section divider pill ("VEÍCULOS DISPONÍVEIS") flanked by thin gold rules
  const pillW = 104;
  const pillH = 8.8;
  const pillX = (pageW - pillW) / 2;
  const pillY = headerH + 3.6;

  doc.setDrawColor(...VITRINE_GOLD);
  doc.setLineWidth(0.75);
  doc.line(margin, pillY + pillH / 2, pillX - 3.5, pillY + pillH / 2);
  doc.line(pillX + pillW + 3.5, pillY + pillH / 2, pageW - margin, pillY + pillH / 2);

  doc.setFillColor(...VITRINE_NAVY);
  doc.roundedRect(pillX, pillY, pillW, pillH, 2.8, 2.8, 'F');

  // Ensure forbidden phrase never appears even if passed by legacy callers
  const normalizedTitle = sanitizePdfText(catalogTitle || '')
    .replace(/cat[áa]logo\s+de\s+ofertas/gi, 'Vitrine de Estoque')
    .trim();
  const sectionPillLabel =
    normalizedTitle &&
    normalizedTitle.length <= 34 &&
    !/vitrine/i.test(normalizedTitle) &&
    !/cat[áa]logo/i.test(normalizedTitle)
      ? normalizedTitle.toUpperCase()
      : 'VEÍCULOS DISPONÍVEIS';

  doc.setFont(displayFont, 'bold');
  doc.setFontSize(12.2);
  doc.setTextColor(255, 255, 255);
  doc.text(sectionPillLabel, pageW / 2, pillY + 6.3, { align: 'center' });

  const bottomLimitY = pageH - 29.8;
  const cardH = 40.5;
  const cardGap = 3.6;
  let y = pillY + pillH + 4.2;

  for (let i = 0; i < trucks.length; i++) {
    const t = trucks[i];
    if (y + cardH > bottomLimitY) {
      doc.addPage();
      drawVitrineRunningHeader(doc, pageW, displayFont, bodyFont);
      y = 22.8;
    }

    // Rounded white vehicle card
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(...BORDER_GRAY);
    doc.setLineWidth(0.36);
    doc.roundedRect(margin, y, contentW, cardH, 3, 3, 'FD');

    // Left vehicle photo
    const imgW = 56;
    const imgH = cardH - 5.2;
    const imgX = margin + 2.6;
    const imgY = y + 2.6;
    const thumb = await loadImageFittedAsJpegDataUrl(
      t.imagens?.[0]?.image_url,
      imgW / imgH,
      720,
      0.86
    );

    if (thumb) {
      doc.addImage(thumb, 'JPEG', imgX, imgY, imgW, imgH);
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.28);
      doc.rect(imgX, imgY, imgW, imgH, 'S');
    } else {
      doc.setFillColor(...SURFACE_LIGHT);
      doc.roundedRect(imgX, imgY, imgW, imgH, 1.8, 1.8, 'F');
      drawPdfIcon(doc, 'truck', imgX + (imgW - 11) / 2, imgY + (imgH - 11) / 2, 11, SLATE_600);
    }

    const textX = imgX + imgW + 4.8;
    const rightEdgeX = margin + contentW - 3.6;
    const textW = rightEdgeX - textX;

    // Row 1: Vehicle Title + Price
    const priceText = formatCurrencyBRL(t.preco);
    doc.setFont(displayFont, 'bold');
    doc.setFontSize(12.2);
    doc.setTextColor(...GREEN_DARK);
    const priceW = doc.getTextWidth(priceText) + 4;
    doc.text(priceText, rightEdgeX, y + 8.2, { align: 'right' });

    const baseTitle = sanitizePdfText(t.titulo || `${t.marca} ${t.modelo}`);
    const hasYear =
      Boolean(t.ano_modelo) &&
      (baseTitle.includes(String(t.ano_modelo)) || baseTitle.includes(String(t.ano_fabricacao)));
    const displayTitle = hasYear ? baseTitle : `${baseTitle} • Ano ${t.ano_modelo}`;

    doc.setFont(displayFont, 'bold');
    doc.setFontSize(10.6);
    doc.setTextColor(...VITRINE_NAVY);
    const titleClipped = doc.splitTextToSize(displayTitle, Math.max(30, textW - priceW))[0] || displayTitle;
    doc.text(titleClipped, textX, y + 8.2);

    // Row 2: Year/Mod · KM · City/UF
    const metaY = y + 15.2;
    let mx = textX;
    const drawInlineMeta = (icon: DatasheetIconName, label: string, maxW: number) => {
      drawPdfIcon(doc, icon, mx, metaY - 2.6, 3.0, BLUE);
      doc.setFont(bodyFont, 'bold');
      doc.setFontSize(8.2);
      doc.setTextColor(...SLATE_900);
      const clipped = doc.splitTextToSize(sanitizePdfText(label), maxW)[0] || label;
      doc.text(clipped, mx + 4.0, metaY);
      mx += 4.0 + doc.getTextWidth(clipped) + 5.8;
    };

    drawInlineMeta('calendar', `${t.ano_fabricacao}/${t.ano_modelo}`, 26);
    const kmLabel =
      typeof t.quilometragem === 'number' && t.quilometragem > 0
        ? `${t.quilometragem.toLocaleString('pt-BR')} km`
        : 'KM a consultar';
    drawInlineMeta('gauge', kmLabel, 30);
    drawInlineMeta('mapPin', `${t.cidade}/${t.estado}`, Math.max(24, rightEdgeX - mx - 4));

    // Row 3: Trust badges & optional spec micro-info
    const badgeY = y + 22.8;
    let bx = textX;
    if (t.verificado) {
      drawPdfIcon(doc, 'shieldCheck', bx, badgeY - 2.6, 3.1, GREEN_DARK);
      doc.setFont(bodyFont, 'bold');
      doc.setFontSize(8.0);
      doc.setTextColor(...BLUE);
      const vLabel = 'Cadastro conferido';
      doc.text(vLabel, bx + 4.0, badgeY);
      bx += 4.0 + doc.getTextWidth(vLabel) + 6.5;
    }
    if (t.abaixo_fipe && bx + 30 < rightEdgeX) {
      drawPdfIcon(doc, 'trendingDown', bx, badgeY - 2.6, 3.1, GREEN_DARK);
      doc.setFont(bodyFont, 'bold');
      doc.setFontSize(8.0);
      doc.setTextColor(...GREEN_DARK);
      const fLabel = 'Abaixo da FIPE';
      doc.text(fLabel, bx + 4.0, badgeY);
      bx += 4.0 + doc.getTextWidth(fLabel) + 6.5;
    }

    const specParts = [t.carroceria || t.perfil, t.tracao, t.cambio]
      .filter((part): part is string => Boolean(part && part.trim()))
      .map((part) => sanitizePdfText(part));
    if (specParts.length > 0 && rightEdgeX - bx > 28) {
      doc.setFont(bodyFont, 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(...SLATE_600);
      const specText = specParts.join(' · ');
      const clippedSpec = doc.splitTextToSize(specText, rightEdgeX - bx)[0] || '';
      if (clippedSpec) {
        doc.text(clippedSpec, bx, badgeY);
      }
    }

    // Row 4: Seller availability CTA bar inside each vehicle card (zero listing IDs)
    const ctaY = y + cardH - 10.6;
    const ctaH = 7.8;
    doc.setFillColor(236, 253, 245);
    doc.setDrawColor(134, 239, 172);
    doc.setLineWidth(0.28);
    doc.roundedRect(textX, ctaY, textW, ctaH, 1.8, 1.8, 'FD');

    const contactNumber = sanitizePdfText(t.whatsapp || siteSettings.phone || '').trim();
    drawPdfIcon(doc, 'phone', textX + 2.4, ctaY + 2.3, 3.1, GREEN_DARK);

    doc.setFont(bodyFont, 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(22, 101, 52);
    doc.text('Chame o vendedor e verifique disponibilidade', textX + 6.6, ctaY + 5.1);

    if (contactNumber) {
      doc.setFont(displayFont, 'bold');
      doc.setFontSize(7.8);
      doc.setTextColor(...GREEN_DARK);
      doc.text(contactNumber, textX + textW - 2.6, ctaY + 5.1, { align: 'right' });
    }

    y += cardH + cardGap;
  }

  drawVitrinePageFooters(doc, displayFont, bodyFont);

  return {
    doc,
    filename: `vitrine-veiculos-${trucks.length}-anuncios.pdf`,
  };
}

/**
 * Generates and downloads a multi-vehicle A4 PDF ("Vitrine de Estoque") for bulk sharing.
 */
export async function generateCatalogListingsPdf(
  trucks: TruckItem[],
  siteSettings: { phone: string; email: string },
  catalogTitle = 'Vitrine de Veículos Disponíveis'
): Promise<string> {
  const { doc, filename } = await buildCatalogListingsPdfDoc(trucks, siteSettings, catalogTitle);
  doc.save(filename);
  return filename;
}

/**
 * Generates a formal A4 Brazilian "Recibo de Compra e Venda de Veículo" PDF
 * prefilled with the selected truck listing data, legal declaration, payment terms,
 * and signature blocks for Seller, Buyer, and 2 Witnesses.
 */
/**
 * Builds a formal A4 Brazilian "Recibo de Compra e Venda de Veículo" PDF document
 * with embedded site fonts, sanitized text, dynamic wrapped boxes, and continuation headers.
 */
export async function buildSalesReceiptPdfDoc(
  receipt: SalesReceiptData,
  siteSettings?: { phone: string; email: string }
): Promise<{ doc: JsPDFType; filename: string; pageCount: number; isSiteFontEmbedded: boolean }> {
  const doc = await createA4Pdf();
  const { displayFont, bodyFont, isSiteFontEmbedded } = await registerDatasheetFonts(doc, 'site');
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentW = pageW - margin * 2;
  const safeReceiptNumber = sanitizePdfField(receipt.numeroRecibo, 'RCV-S/N');
  const safeVehicleHeading = sanitizePdfField(
    `${receipt.marca} ${receipt.modelo}`.trim() || receipt.tituloAnuncio,
    'Veículo Pesado'
  );

  const ensureSpace = (currentY: number, needed: number): number => {
    if (currentY + needed > pageH - 18) {
      doc.addPage();
      return drawContinuationRunningHeader(doc, {
        documentLabel: 'RECIBO DE COMPRA E VENDA DE VEÍCULO',
        documentCode: `RECIBO Nº ${safeReceiptNumber}`,
        subtitle: safeVehicleHeading,
        displayFont,
        bodyFont,
        marginMm: margin,
      });
    }
    return currentY;
  };

  const blankOr = (value: string, fallback = '__________________________________') =>
    sanitizePdfField(value, fallback);

  // 1. Formal Institutional Header with Brand Emblem & Zero Listing IDs
  doc.setFillColor(...NAVY);
  doc.rect(0, 0, pageW, 30, 'F');
  drawSiteHorizonRule(doc, 0, 30, pageW, 1.15);

  const logoSize = 13;
  drawSiteBrandLogo(doc, margin, 8.2, logoSize);
  const headTextX = margin + logoSize + 4;
  const headMaxW = pageW - margin - 56 - headTextX;

  doc.setFont(displayFont, 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(56, 189, 248);
  doc.text('CAMINHÕES À VENDA  ·  COMPROVANTE PARTICULAR DE QUITAÇÃO', headTextX, 8.2);

  doc.setTextColor(255, 255, 255);
  doc.setFont(displayFont, 'bold');
  doc.setFontSize(12.6);
  doc.text('RECIBO DE COMPRA E VENDA DE VEÍCULO', headTextX, 14.4);

  doc.setFont(bodyFont, 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(203, 213, 225);
  doc.text(
    'Instrumento Particular de Quitação e Transferência de Posse',
    headTextX,
    19.8
  );
  const vehicleTitleLine = sanitizePdfField(`Veículo: ${receipt.tituloAnuncio || safeVehicleHeading}`);
  doc.text(
    (doc.splitTextToSize(vehicleTitleLine, headMaxW) as string[])[0] || vehicleTitleLine,
    headTextX,
    24.6
  );

  // Receipt Number & Date Badge
  doc.setFillColor(12, 26, 58);
  doc.setDrawColor(29, 78, 216);
  doc.setLineWidth(0.32);
  doc.roundedRect(pageW - margin - 52, 5.5, 52, 19.5, 2.2, 2.2, 'FD');
  doc.setFont(displayFont, 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(250, 204, 21);
  doc.text('RECIBO Nº', pageW - margin - 26, 10.5, { align: 'center' });
  doc.setFontSize(9.2);
  doc.setTextColor(255, 255, 255);
  doc.text(safeReceiptNumber, pageW - margin - 26, 16, { align: 'center' });
  doc.setFont(bodyFont, 'normal');
  doc.setFontSize(7.0);
  doc.setTextColor(226, 232, 240);
  doc.text(`Data: ${formatDateBR(receipt.dataNegociacao)}`, pageW - margin - 26, 21.5, {
    align: 'center',
  });

  let y = 36.5;

  // 2. Value Highlight Summary Box (dynamically expands for full BRL value-in-words)
  const valorFmt = formatCurrencyBRL(receipt.valorNegociado);
  const valorExtenso = numeroParaExtensoBRL(receipt.valorNegociado);
  const extensoBlock = measurePdfTextBlock(doc, `(${valorExtenso})`, contentW - 68, {
    fontFamily: bodyFont,
    fontStyle: 'normal',
    fontSize: 7.7,
    lineHeightMm: 3.8,
    maxLines: 3,
  });
  const paymentMethodBlock = measurePdfTextBlock(
    doc,
    sanitizePdfField(receipt.formaPagamento, 'PIX'),
    56,
    {
      fontFamily: displayFont,
      fontStyle: 'bold',
      fontSize: 8.6,
      lineHeightMm: 4.0,
      maxLines: 2,
    }
  );
  const valueBoxH = Math.max(21, 15 + extensoBlock.heightMm + 3.2);

  doc.setFillColor(240, 253, 244);
  doc.setDrawColor(134, 239, 172);
  doc.setLineWidth(0.4);
  doc.roundedRect(margin, y, contentW, valueBoxH, 2, 2, 'FD');

  doc.setFont(displayFont, 'bold');
  doc.setFontSize(7.6);
  doc.setTextColor(...GREEN_DARK);
  doc.text(
    sanitizePdfField(`VALOR NEGOCIADO (${receipt.tipoQuitacao.toUpperCase()})`),
    margin + 4,
    y + 6
  );

  doc.setFont(displayFont, 'bold');
  doc.setFontSize(13.8);
  doc.setTextColor(20, 83, 45);
  doc.text(valorFmt, margin + 4, y + 13.2);

  doc.setFont(bodyFont, 'normal');
  doc.setFontSize(7.7);
  doc.setTextColor(...SLATE_600);
  doc.text(extensoBlock.lines, margin + 4, y + 17.8);

  // Payment method tag on right inside value box
  doc.setFont(displayFont, 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(...SLATE_600);
  doc.text('FORMA DE PAGAMENTO', margin + contentW - 4, y + 7, { align: 'right' });
  doc.setFont(displayFont, 'bold');
  doc.setFontSize(8.6);
  doc.setTextColor(...NAVY);
  doc.text(paymentMethodBlock.lines, margin + contentW - 4, y + 12.6, { align: 'right' });

  y += valueBoxH + 5;

  // 3. Partes Envolvidas (Vendedor & Comprador side-by-side with dynamic row wrapping)
  y = drawSectionHeader(
    doc,
    '1. QUALIFICAÇÃO DAS PARTES (VENDEDOR E COMPRADOR)',
    y,
    margin,
    contentW,
    displayFont,
    9.0,
    'user'
  );

  const colGap = 4;
  const colW = (contentW - colGap) / 2;

  const measurePartyCard = (
    nome: string,
    docNum: string,
    telefone: string,
    endereco: string
  ) => {
    const rows: [string, string][] = [
      ['Nome / Razão:', blankOr(nome, '_____________________________')],
      ['CPF / CNPJ:', blankOr(formatBrazilianDocument(docNum), '_____________________________')],
      ['Telefone:', blankOr(telefone, '_____________________________')],
      ['Cidade / End.:', blankOr(endereco, '_____________________________')],
    ];
    const measured = rows.map(([label, val]) => {
      const m = measurePdfTextBlock(doc, val, colW - 27, {
        fontFamily: bodyFont,
        fontStyle: 'normal',
        fontSize: 7.4,
        lineHeightMm: 3.6,
        maxLines: 2,
      });
      return {
        label,
        lines: m.lines.length > 0 ? m.lines : ['—'],
        h: Math.max(5.3, m.heightMm + 1.5),
      };
    });
    const totalH = 10.5 + measured.reduce((sum, r) => sum + r.h, 0) + 2.5;
    return { rows: measured, totalH };
  };

  const sellerMeasured = measurePartyCard(
    receipt.vendedorNome,
    receipt.vendedorDocumento,
    receipt.vendedorTelefone,
    receipt.vendedorEndereco
  );
  const buyerMeasured = measurePartyCard(
    receipt.compradorNome,
    receipt.compradorDocumento,
    receipt.compradorTelefone,
    receipt.compradorEndereco
  );
  const partyBoxH = Math.max(34, sellerMeasured.totalH, buyerMeasured.totalH);

  const drawPartyCard = (
    x: number,
    cardTitle: string,
    measured: ReturnType<typeof measurePartyCard>
  ) => {
    doc.setFillColor(...SURFACE_LIGHT);
    doc.setDrawColor(...BORDER_GRAY);
    doc.setLineWidth(0.3);
    doc.roundedRect(x, y, colW, partyBoxH, 2, 2, 'FD');

    doc.setFont(displayFont, 'bold');
    doc.setFontSize(8.0);
    doc.setTextColor(...NAVY);
    doc.text(cardTitle, x + 3.5, y + 5.5);

    doc.setDrawColor(...BORDER_GRAY);
    doc.line(x + 3.5, y + 7.2, x + colW - 3.5, y + 7.2);

    let ry = y + 11.8;
    for (const row of measured.rows) {
      doc.setFont(bodyFont, 'bold');
      doc.setFontSize(7.3);
      doc.setTextColor(...SLATE_600);
      doc.text(row.label, x + 3.5, ry);

      doc.setFont(bodyFont, 'normal');
      doc.setFontSize(7.4);
      doc.setTextColor(...SLATE_900);
      doc.text(row.lines, x + 24.5, ry);
      ry += row.h;
    }
  };

  drawPartyCard(margin, 'VENDEDOR (OUTORGANTE)', sellerMeasured);
  drawPartyCard(margin + colW + colGap, 'COMPRADOR (OUTORGADO)', buyerMeasured);

  y += partyBoxH + 5.5;

  // 4. Identificação Completa do Veículo (Auto-preenchida do anúncio)
  y = ensureSpace(y, 44);
  y = drawSectionHeader(
    doc,
    '2. IDENTIFICAÇÃO DO VEÍCULO NEGOCIADO',
    y,
    margin,
    contentW,
    displayFont,
    9.0,
    'truck'
  );

  const vehicleRows: [string, string, string, string][] = [
    [
      'Marca / Modelo:',
      safeVehicleHeading,
      'Ano Fab. / Mod.:',
      `${receipt.anoFabricacao}/${receipt.anoModelo}`,
    ],
    [
      'Placa:',
      blankOr(receipt.placa.toUpperCase(), '________________'),
      'Quilometragem:',
      receipt.quilometragem > 0
        ? `${receipt.quilometragem.toLocaleString('pt-BR')} km`
        : 'Zero km / Novo',
    ],
    [
      'RENAVAM:',
      blankOr(receipt.renavam, '______________________'),
      'Chassi:',
      blankOr(receipt.chassi.toUpperCase(), '______________________'),
    ],
    [
      'Carroceria / Tipo:',
      sanitizePdfField(receipt.carroceria, 'Não informada'),
      'Tração / Câmbio:',
      sanitizePdfField(`${receipt.tracao || 'N/I'} · ${receipt.cambio || 'N/I'}`),
    ],
    [
      'Cor Predominante:',
      sanitizePdfField(receipt.cor, 'Não informada'),
      'Combustível:',
      sanitizePdfField(receipt.combustivel, 'Diesel'),
    ],
  ];

  const rowH = 6.8;
  const tableH = vehicleRows.length * rowH;
  doc.setDrawColor(...BORDER_GRAY);
  doc.setLineWidth(0.3);
  doc.roundedRect(margin, y, contentW, tableH, 1.5, 1.5, 'S');

  for (let i = 0; i < vehicleRows.length; i++) {
    const [k1, v1, k2, v2] = vehicleRows[i];
    const ry = y + i * rowH;
    if (i % 2 === 0) {
      doc.setFillColor(...SURFACE_LIGHT);
      doc.rect(margin + 0.2, ry + 0.2, contentW - 0.4, rowH - 0.2, 'F');
    }
    if (i > 0) {
      doc.setDrawColor(...BORDER_GRAY);
      doc.line(margin, ry, margin + contentW, ry);
    }

    const midX = margin + contentW / 2;
    doc.setDrawColor(...BORDER_GRAY);
    doc.line(midX, ry, midX, ry + rowH);

    doc.setFont(bodyFont, 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(...SLATE_600);
    doc.text(k1, margin + 2.8, ry + 4.6);
    doc.text(k2, midX + 2.8, ry + 4.6);

    doc.setFont(bodyFont, 'normal');
    doc.setTextColor(...SLATE_900);
    doc.text((doc.splitTextToSize(v1, contentW / 2 - 34) as string[])[0] || v1, margin + 30, ry + 4.6);
    doc.text((doc.splitTextToSize(v2, contentW / 2 - 34) as string[])[0] || v2, midX + 30, ry + 4.6);
  }

  y += tableH + 6;

  // 5. Declaração de Recebimento e Quitação
  const declarationText = sanitizePdfField(buildReceiptDeclarationParagraph(receipt));
  const declBlock = measurePdfTextBlock(doc, declarationText, contentW - 7, {
    fontFamily: bodyFont,
    fontStyle: 'normal',
    fontSize: 8.2,
    lineHeightMm: 4.3,
  });
  const declBoxH = Math.max(22, declBlock.heightMm + 7.5);

  y = ensureSpace(y, declBoxH + 14);
  y = drawSectionHeader(
    doc,
    '3. DECLARAÇÃO DE RECEBIMENTO, QUITAÇÃO E RESPONSABILIDADE',
    y,
    margin,
    contentW,
    displayFont,
    9.0,
    'fileText'
  );

  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(...BORDER_GRAY);
  doc.setLineWidth(0.3);
  doc.roundedRect(margin, y, contentW, declBoxH, 2, 2, 'FD');

  doc.setFont(bodyFont, 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(...SLATE_900);
  doc.text(declBlock.lines, margin + 3.5, y + 5.5);

  y += declBoxH + 5;

  // 6. Cláusulas e Observações Complementares
  const obsClean = sanitizePdfField(receipt.observacoes);
  if (obsClean) {
    const obsBlock = measurePdfTextBlock(doc, obsClean, contentW - 7, {
      fontFamily: bodyFont,
      fontStyle: 'normal',
      fontSize: 7.9,
      lineHeightMm: 4.1,
    });
    const obsBoxH = Math.max(14, obsBlock.heightMm + 9.5);
    y = ensureSpace(y, obsBoxH + 6);

    doc.setFillColor(...SURFACE_LIGHT);
    doc.setDrawColor(...BORDER_GRAY);
    doc.roundedRect(margin, y, contentW, obsBoxH, 2, 2, 'FD');

    doc.setFont(displayFont, 'bold');
    doc.setFontSize(7.4);
    doc.setTextColor(...NAVY);
    doc.text('CLÁUSULAS E OBSERVAÇÕES COMPLEMENTARES:', margin + 3.5, y + 5.2);

    doc.setFont(bodyFont, 'normal');
    doc.setFontSize(7.9);
    doc.setTextColor(...SLATE_600);
    doc.text(obsBlock.lines, margin + 3.5, y + 9.8);

    y += obsBoxH + 6.5;
  }

  // 7. Local, Data & Signature Blocks
  y = ensureSpace(y, 56);

  doc.setFont(bodyFont, 'bold');
  doc.setFontSize(8.6);
  doc.setTextColor(...SLATE_900);
  const localDataLine = `${blankOr(receipt.localNegociacao, '______________________')}, ${formatDateBR(receipt.dataNegociacao)}.`;
  doc.text(localDataLine, pageW / 2, y + 2, { align: 'center' });

  y += 16;

  // Seller & Buyer Signatures
  const sigW = (contentW - 14) / 2;
  const drawSignatureLine = (x: number, topY: number, roleLabel: string, name: string, docId: string) => {
    doc.setDrawColor(...SLATE_900);
    doc.setLineWidth(0.35);
    doc.line(x, topY, x + sigW, topY);

    doc.setFont(displayFont, 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(...NAVY);
    doc.text(roleLabel, x + sigW / 2, topY + 4.4, { align: 'center' });

    doc.setFont(bodyFont, 'normal');
    doc.setFontSize(7.4);
    doc.setTextColor(...SLATE_600);
    const displayName = sanitizePdfField(name, 'Nome legível');
    const displayDoc = formatBrazilianDocument(docId)
      ? `CPF/CNPJ: ${formatBrazilianDocument(docId)}`
      : 'CPF/CNPJ: ________________________';
    doc.text(
      (doc.splitTextToSize(displayName, sigW) as string[])[0] || displayName,
      x + sigW / 2,
      topY + 8.5,
      { align: 'center' }
    );
    doc.text(displayDoc, x + sigW / 2, topY + 12.2, { align: 'center' });
  };

  drawSignatureLine(margin, y, 'ASSINATURA DO VENDEDOR (OUTORGANTE)', receipt.vendedorNome, receipt.vendedorDocumento);
  drawSignatureLine(
    margin + sigW + 14,
    y,
    'ASSINATURA DO COMPRADOR (OUTORGADO)',
    receipt.compradorNome,
    receipt.compradorDocumento
  );

  y += 26;
  y = ensureSpace(y, 18);

  // 2 Witnesses Signatures
  drawSignatureLine(margin, y, 'TESTEMUNHA 1', '', '');
  drawSignatureLine(margin + sigW + 14, y, 'TESTEMUNHA 2', '', '');

  addPageFooters(
    doc,
    `Recibo ${safeReceiptNumber}  ·  Minuta Caminhões à Venda${siteSettings?.phone ? `  ·  ${sanitizePdfField(siteSettings.phone)}` : ''}  ·  Sem vínculo de intermediação financeira`,
    bodyFont
  );

  const filename = buildSalesReceiptFilename(receipt);
  return {
    doc,
    filename,
    pageCount: doc.getNumberOfPages(),
    isSiteFontEmbedded,
  };
}

/**
 * Generates and downloads a formal A4 Brazilian "Recibo de Compra e Venda de Veículo" PDF.
 */
export async function generateSalesReceiptPdf(
  receipt: SalesReceiptData,
  siteSettings?: { phone: string; email: string }
): Promise<string> {
  const { doc, filename } = await buildSalesReceiptPdfDoc(receipt, siteSettings);
  doc.save(filename);
  return filename;
}

/**
 * Generates a formal multi-page A4 Brazilian "Contrato Particular de Compra e Venda de Veículo Pesado"
 * with qualification of parties, technical vehicle identification, financial breakdown,
 * 7 formal legal clauses (Código Civil, CTB ATPV-e, ANTT/RNTRC, liens, warranty, penalties, forum),
 * and signature blocks for Seller, Buyer, and 2 Witnesses.
 */
/**
 * Builds a formal multi-page A4 Brazilian "Contrato Particular de Compra e Venda de Veículo Pesado"
 * with embedded site fonts, dynamic wrapped cards, continuation headers, sanitized clauses, and signatures.
 */
export async function buildSalesContractPdfDoc(
  contract: SalesContractData,
  siteSettings?: { phone: string; email: string }
): Promise<{ doc: JsPDFType; filename: string; pageCount: number; isSiteFontEmbedded: boolean }> {
  const doc = await createA4Pdf();
  const { displayFont, bodyFont, isSiteFontEmbedded } = await registerDatasheetFonts(doc, 'site');
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentW = pageW - margin * 2;
  const breakdown = computeContractPaymentBreakdown(
    contract.valorTotal,
    contract.valorEntrada,
    contract.numeroParcelas
  );
  const safeContractNum = sanitizePdfField(contract.numeroContrato, 'CCV-S/N');
  const safeVehicleTitle = sanitizePdfField(
    `${contract.marca} ${contract.modelo}`.trim() || contract.tituloAnuncio,
    'Veículo Pesado'
  );

  const ensureSpace = (currentY: number, needed: number): number => {
    if (currentY + needed > pageH - 18) {
      doc.addPage();
      return drawContinuationRunningHeader(doc, {
        documentLabel: 'CONTRATO PARTICULAR DE COMPRA E VENDA',
        documentCode: `CONTRATO Nº ${safeContractNum}`,
        subtitle: `${safeVehicleTitle} · ${formatCurrencyBRL(breakdown.valorTotal)}`,
        displayFont,
        bodyFont,
        marginMm: margin,
      });
    }
    return currentY;
  };

  const blankOr = (value: string, fallback = '__________________________________') =>
    sanitizePdfField(value, fallback);

  // 1. Executive Institutional Letterhead with Brand Emblem & Zero Listing IDs
  doc.setFillColor(...NAVY);
  doc.rect(0, 0, pageW, 31, 'F');
  drawSiteHorizonRule(doc, 0, 31, pageW, 1.15);

  const logoSize = 13;
  drawSiteBrandLogo(doc, margin, 8.8, logoSize);
  const headTextX = margin + logoSize + 4;
  const headMaxW = pageW - margin - 56 - headTextX;

  doc.setTextColor(255, 255, 255);
  doc.setFont(displayFont, 'bold');
  doc.setFontSize(11.8);
  doc.text('CONTRATO PARTICULAR DE COMPRA E VENDA', headTextX, 11.4);
  doc.setFontSize(9.4);
  doc.setTextColor(250, 204, 21);
  doc.text('VEÍCULO PESADO · TRANSPORTE RODOVIÁRIO DE CARGAS', headTextX, 17.0);

  doc.setFont(bodyFont, 'normal');
  doc.setFontSize(7.4);
  doc.setTextColor(203, 213, 225);
  const legalSub = sanitizePdfField(
    `Arts. 481 a 502 do Código Civil e CTB  ·  ${contract.tituloAnuncio || safeVehicleTitle}`
  );
  doc.text(
    (doc.splitTextToSize(legalSub, headMaxW) as string[])[0] || legalSub,
    headTextX,
    24.2
  );

  // Contract number badge on right
  doc.setFillColor(12, 26, 58);
  doc.setDrawColor(29, 78, 216);
  doc.setLineWidth(0.32);
  doc.roundedRect(pageW - margin - 52, 5.5, 52, 20, 2.2, 2.2, 'FD');
  doc.setFont(displayFont, 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(250, 204, 21);
  doc.text('CONTRATO Nº', pageW - margin - 26, 10.5, { align: 'center' });
  doc.setFontSize(9.2);
  doc.setTextColor(255, 255, 255);
  doc.text(safeContractNum, pageW - margin - 26, 16, { align: 'center' });
  doc.setFont(bodyFont, 'normal');
  doc.setFontSize(7.0);
  doc.setTextColor(226, 232, 240);
  doc.text(`Emissão: ${formatDateBR(contract.dataContrato)}`, pageW - margin - 26, 21.5, {
    align: 'center',
  });

  let y = 37.5;

  // 2. Qualificação das Partes (dynamic row height so long names/addresses wrap cleanly)
  y = drawSectionHeader(
    doc,
    'QUALIFICAÇÃO DAS PARTES CONTRATANTES',
    y,
    margin,
    contentW,
    displayFont,
    9.0,
    'user'
  );

  const colGap = 4;
  const colW = (contentW - colGap) / 2;

  const measureContractParty = (
    nome: string,
    docId: string,
    rgIe: string,
    tel: string,
    end: string
  ) => {
    const fields: [string, string][] = [
      ['Nome / Razão:', blankOr(nome, '_____________________________')],
      ['CPF / CNPJ:', blankOr(formatBrazilianDocument(docId), '_____________________________')],
      ['RG / Insc. Est.:', blankOr(rgIe, '_____________________________')],
      ['Telefone:', blankOr(tel, '_____________________________')],
      ['Endereço:', blankOr(end, '_____________________________')],
    ];
    const measured = fields.map(([lbl, val]) => {
      const m = measurePdfTextBlock(doc, val, colW - 27, {
        fontFamily: bodyFont,
        fontStyle: 'normal',
        fontSize: 7.2,
        lineHeightMm: 3.45,
        maxLines: 2,
      });
      return {
        label: lbl,
        lines: m.lines.length > 0 ? m.lines : ['—'],
        h: Math.max(5.0, m.heightMm + 1.4),
      };
    });
    const totalH = 10 + measured.reduce((sum, f) => sum + f.h, 0) + 2.2;
    return { rows: measured, totalH };
  };

  const sellerBox = measureContractParty(
    contract.vendedorNome,
    contract.vendedorDocumento,
    contract.vendedorRgIe,
    contract.vendedorTelefone,
    contract.vendedorEndereco
  );
  const buyerBox = measureContractParty(
    contract.compradorNome,
    contract.compradorDocumento,
    contract.compradorRgIe,
    contract.compradorTelefone,
    contract.compradorEndereco
  );
  const partyBoxH = Math.max(38, sellerBox.totalH, buyerBox.totalH);

  const drawPartyBox = (
    x: number,
    heading: string,
    measured: ReturnType<typeof measureContractParty>
  ) => {
    doc.setFillColor(...SURFACE_LIGHT);
    doc.setDrawColor(...BORDER_GRAY);
    doc.setLineWidth(0.3);
    doc.roundedRect(x, y, colW, partyBoxH, 2, 2, 'FD');

    doc.setFont(displayFont, 'bold');
    doc.setFontSize(7.9);
    doc.setTextColor(...NAVY);
    doc.text(heading, x + 3.5, y + 5.2);
    doc.setDrawColor(...BORDER_GRAY);
    doc.line(x + 3.5, y + 6.8, x + colW - 3.5, y + 6.8);

    let fy = y + 11.2;
    for (const row of measured.rows) {
      doc.setFont(bodyFont, 'bold');
      doc.setFontSize(7.1);
      doc.setTextColor(...SLATE_600);
      doc.text(row.label, x + 3.5, fy);
      doc.setFont(bodyFont, 'normal');
      doc.setFontSize(7.2);
      doc.setTextColor(...SLATE_900);
      doc.text(row.lines, x + 24.5, fy);
      fy += row.h;
    }
  };

  drawPartyBox(margin, 'VENDEDOR (OUTORGANTE)', sellerBox);
  drawPartyBox(margin + colW + colGap, 'COMPRADOR (OUTORGADO)', buyerBox);

  y += partyBoxH + 5.5;

  // 3. Quadro Resumo Técnico do Veículo Pesado
  y = ensureSpace(y, 44);
  y = drawSectionHeader(
    doc,
    'QUADRO TÉCNICO DO VEÍCULO PESADO OBJETO DO CONTRATO',
    y,
    margin,
    contentW,
    displayFont,
    9.0,
    'truck'
  );

  const specRows: [string, string, string, string][] = [
    [
      'Marca / Modelo:',
      safeVehicleTitle,
      'Ano Fab. / Mod.:',
      `${contract.anoFabricacao}/${contract.anoModelo}`,
    ],
    [
      'Placa:',
      blankOr(contract.placa.toUpperCase(), '________________'),
      'RENAVAM:',
      blankOr(contract.renavam, '______________________'),
    ],
    [
      'Chassi:',
      blankOr(contract.chassi.toUpperCase(), '______________________'),
      'Quilometragem:',
      contract.quilometragem > 0
        ? `${contract.quilometragem.toLocaleString('pt-BR')} km`
        : 'Zero km / Novo',
    ],
    [
      'Carroceria / Tipo:',
      sanitizePdfField(contract.carroceria, 'Não informada'),
      'Tração / Câmbio:',
      sanitizePdfField(`${contract.tracao || 'N/I'} · ${contract.cambio || 'N/I'}`),
    ],
    [
      'Motor / Potência:',
      blankOr(contract.motorPotencia, 'Conforme especificação de fábrica'),
      'Cor / Combust.:',
      sanitizePdfField(`${contract.cor || 'N/I'} · ${contract.combustivel || 'Diesel'}`),
    ],
  ];

  const rH = 6.4;
  const specTableH = specRows.length * rH;
  doc.setDrawColor(...BORDER_GRAY);
  doc.setLineWidth(0.3);
  doc.roundedRect(margin, y, contentW, specTableH, 1.5, 1.5, 'S');

  for (let i = 0; i < specRows.length; i++) {
    const [k1, v1, k2, v2] = specRows[i];
    const ry = y + i * rH;
    if (i % 2 === 0) {
      doc.setFillColor(...SURFACE_LIGHT);
      doc.rect(margin + 0.2, ry + 0.2, contentW - 0.4, rH - 0.2, 'F');
    }
    if (i > 0) {
      doc.setDrawColor(...BORDER_GRAY);
      doc.line(margin, ry, margin + contentW, ry);
    }
    const midX = margin + contentW / 2;
    doc.setDrawColor(...BORDER_GRAY);
    doc.line(midX, ry, midX, ry + rH);

    doc.setFont(bodyFont, 'bold');
    doc.setFontSize(7.3);
    doc.setTextColor(...SLATE_600);
    doc.text(k1, margin + 2.6, ry + 4.3);
    doc.text(k2, midX + 2.6, ry + 4.3);

    doc.setFont(bodyFont, 'normal');
    doc.setTextColor(...SLATE_900);
    doc.text((doc.splitTextToSize(v1, contentW / 2 - 33) as string[])[0] || v1, margin + 29, ry + 4.3);
    doc.text((doc.splitTextToSize(v2, contentW / 2 - 33) as string[])[0] || v2, midX + 29, ry + 4.3);
  }

  y += specTableH + 5;

  // 4. Quadro Resumo Financeiro (dynamic height for full BRL value-in-words)
  const extBlock = measurePdfTextBlock(doc, `(${breakdown.valorTotalExtenso})`, contentW - 82, {
    fontFamily: bodyFont,
    fontStyle: 'normal',
    fontSize: 7.3,
    lineHeightMm: 3.5,
    maxLines: 3,
  });
  const finBoxH = Math.max(19.5, 13.8 + extBlock.heightMm + 3);
  y = ensureSpace(y, finBoxH + 5);

  doc.setFillColor(240, 253, 244);
  doc.setDrawColor(134, 239, 172);
  doc.setLineWidth(0.35);
  doc.roundedRect(margin, y, contentW, finBoxH, 2, 2, 'FD');

  doc.setFont(displayFont, 'bold');
  doc.setFontSize(7.3);
  doc.setTextColor(...GREEN_DARK);
  doc.text('VALOR TOTAL DO CONTRATO', margin + 3.5, y + 5.2);

  doc.setFont(displayFont, 'bold');
  doc.setFontSize(12.5);
  doc.setTextColor(20, 83, 45);
  doc.text(formatCurrencyBRL(breakdown.valorTotal), margin + 3.5, y + 11.6);

  doc.setFont(bodyFont, 'normal');
  doc.setFontSize(7.3);
  doc.setTextColor(...SLATE_600);
  doc.text(extBlock.lines, margin + 3.5, y + 15.8);

  doc.setFont(displayFont, 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(...SLATE_600);
  doc.text(
    sanitizePdfField(contract.modalidadePagamento.toUpperCase()),
    margin + contentW - 3.5,
    y + 5.5,
    { align: 'right' }
  );
  doc.setFont(bodyFont, 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(...NAVY);
  const condLine =
    breakdown.saldoRestante > 0
      ? `Entrada: ${formatCurrencyBRL(breakdown.valorEntrada)}  |  ${breakdown.numeroParcelas}x ${formatCurrencyBRL(breakdown.valorParcela)}`
      : `Pagamento Integral (${formatCurrencyBRL(breakdown.valorTotal)})`;
  doc.text(condLine, margin + contentW - 3.5, y + 11.8, { align: 'right' });

  y += finBoxH + 5;

  // 5. Formal Clauses (Cláusula 1ª a Cláusula 7ª) with smooth pagination & continuation headers
  const clauses = buildFormalContractClauses(contract);

  for (const clause of clauses) {
    const firstParaSafe = sanitizePdfField(clause.paragraphs[0] || '');
    doc.setFont(bodyFont, 'normal');
    doc.setFontSize(8.2);
    const firstParaLines = doc.splitTextToSize(firstParaSafe, contentW - 2) as string[];
    const minBlockNeeded = 10 + Math.min(firstParaLines.length, 4) * 4.1;
    y = ensureSpace(y, minBlockNeeded);

    // Clause Header Bar
    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(...BORDER_GRAY);
    doc.setLineWidth(0.25);
    doc.rect(margin, y, contentW, 6.4, 'FD');
    doc.setFillColor(...NAVY);
    doc.rect(margin, y, 2, 6.4, 'F');

    doc.setFont(displayFont, 'bold');
    doc.setFontSize(8.1);
    doc.setTextColor(...NAVY);
    doc.text(sanitizePdfField(`${clause.number} - ${clause.title}`), margin + 4.2, y + 4.4);
    y += 9.2;

    doc.setFont(bodyFont, 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(...SLATE_900);

    for (const para of clause.paragraphs) {
      const safePara = sanitizePdfField(para);
      if (!safePara) continue;
      const lines = doc.splitTextToSize(safePara, contentW - 2) as string[];
      const paraH = lines.length * 4.15;
      y = ensureSpace(y, paraH + 2.5);
      doc.setFont(bodyFont, 'normal');
      doc.setFontSize(8.2);
      doc.setTextColor(...SLATE_900);
      doc.text(lines, margin + 1, y);
      y += paraH + 2.4;
    }

    y += 1.8;
  }

  // 6. Fechamento, Local, Data e Assinaturas
  y = ensureSpace(y, 68);

  doc.setFont(bodyFont, 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(...SLATE_900);
  const closingLines = doc.splitTextToSize(
    'E, por estarem assim justas e contratadas, as partes assinam o presente Contrato Particular de Compra e Venda de Veículo Pesado em 2 (duas) vias de igual teor e forma, na presença das 2 (duas) testemunhas abaixo identificadas.',
    contentW
  ) as string[];
  doc.text(closingLines, margin, y);
  y += closingLines.length * 4.2 + 5;

  doc.setFont(bodyFont, 'bold');
  doc.setFontSize(8.6);
  doc.text(
    `${blankOr(contract.localContrato, '______________________')}, ${formatDateBR(contract.dataContrato)}.`,
    pageW / 2,
    y,
    { align: 'center' }
  );

  y += 16;

  const sigW = (contentW - 14) / 2;
  const drawContractSig = (x: number, topY: number, role: string, name: string, docId: string) => {
    doc.setDrawColor(...SLATE_900);
    doc.setLineWidth(0.35);
    doc.line(x, topY, x + sigW, topY);

    doc.setFont(displayFont, 'bold');
    doc.setFontSize(7.7);
    doc.setTextColor(...NAVY);
    doc.text(role, x + sigW / 2, topY + 4.3, { align: 'center' });

    doc.setFont(bodyFont, 'normal');
    doc.setFontSize(7.3);
    doc.setTextColor(...SLATE_600);
    const displayName = sanitizePdfField(name, 'Nome legível / Representante Legal');
    const displayDoc = formatBrazilianDocument(docId)
      ? `CPF/CNPJ: ${formatBrazilianDocument(docId)}`
      : 'CPF/CNPJ: ________________________';
    doc.text(
      (doc.splitTextToSize(displayName, sigW) as string[])[0] || displayName,
      x + sigW / 2,
      topY + 8.3,
      { align: 'center' }
    );
    doc.text(displayDoc, x + sigW / 2, topY + 12, { align: 'center' });
  };

  drawContractSig(margin, y, 'VENDEDOR (OUTORGANTE)', contract.vendedorNome, contract.vendedorDocumento);
  drawContractSig(
    margin + sigW + 14,
    y,
    'COMPRADOR (OUTORGADO)',
    contract.compradorNome,
    contract.compradorDocumento
  );

  y += 25;
  y = ensureSpace(y, 18);

  drawContractSig(margin, y, 'TESTEMUNHA 1', '', '');
  drawContractSig(margin + sigW + 14, y, 'TESTEMUNHA 2', '', '');

  addPageFooters(
    doc,
    `Contrato ${safeContractNum}${siteSettings?.phone ? `  ·  ${sanitizePdfField(siteSettings.phone)}` : ''}  ·  Minuta auxiliar entre comprador e vendedor (a plataforma não é parte do negócio)`,
    bodyFont
  );

  const filename = buildSalesContractFilename(contract);
  return {
    doc,
    filename,
    pageCount: doc.getNumberOfPages(),
    isSiteFontEmbedded,
  };
}

/**
 * Generates and downloads a formal multi-page A4 Brazilian "Contrato Particular de Compra e Venda de Veículo Pesado".
 */
export async function generateSalesContractPdf(
  contract: SalesContractData,
  siteSettings?: { phone: string; email: string }
): Promise<string> {
  const { doc, filename } = await buildSalesContractPdfDoc(contract, siteSettings);
  doc.save(filename);
  return filename;
}


