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
  drawSiteBrandLogo,
  drawSiteHorizonRule,
  getDatasheetPdfPalette,
  registerDatasheetFonts,
} from './pdfDatasheetTheme';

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
  fontSize = 9.5
): number {
  const barH = Math.max(7.2, fontSize * 0.78);
  doc.setFillColor(...NAVY);
  doc.rect(margin, y, contentW, barH, 'F');
  doc.setFillColor(...GOLD);
  doc.rect(margin, y, 2.2, barH, 'F');
  doc.setFont(fontFamily, 'bold');
  doc.setFontSize(fontSize);
  doc.setTextColor(255, 255, 255);
  doc.text(title, margin + 5, y + barH * 0.68);
  return y + barH + 2.3;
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
    doc.setFontSize(7.4);
    doc.setTextColor(...textColor);
    doc.text(footerLeft, margin, pageH - 7.5);
    doc.text(`Página ${p} de ${totalPages}`, pageW - margin, pageH - 7.5, { align: 'right' });
  }
}

/**
 * Generates a formal A4 Bank Valuation Letter PDF accepted by Brazilian banks & consortiums.
 */
export async function generateBankValuationPdf(letter: BankValuationLetter): Promise<void> {
  const doc = await createA4Pdf();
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

  const ensureSpace = (currentY: number, needed: number): number => {
    if (currentY + needed > pageH - 18) {
      doc.addPage();
      return 16;
    }
    return currentY;
  };

  // 1. Institutional Letterhead
  doc.setFillColor(...NAVY);
  doc.rect(0, 0, pageW, 34, 'F');
  doc.setFillColor(...GOLD);
  doc.rect(0, 34, pageW, 1.4, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.text('CARTA DE AVALIAÇÃO VEICULAR', margin, 12.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(203, 213, 225);
  doc.text(letter.avaliadoraNome, margin, 18.2);
  doc.text(`CNPJ: ${letter.avaliadoraCnpj}  |  Tel: ${letter.avaliadoraTelefone}  |  ${letter.avaliadoraEmail}`, margin, 23);
  const addrLines = doc.splitTextToSize(letter.avaliadoraEndereco, contentW - 56);
  doc.text(addrLines[0] || '', margin, 27.8);

  // Protocol Box on top-right
  doc.setFillColor(18, 38, 82);
  doc.roundedRect(pageW - margin - 52, 6, 52, 22, 2, 2, 'F');
  doc.setDrawColor(...GOLD);
  doc.setLineWidth(0.35);
  doc.roundedRect(pageW - margin - 52, 6, 52, 22, 2, 2, 'S');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(250, 204, 21);
  doc.text('PROTOCOLO / LAUDO Nº', pageW - margin - 26, 11.2, { align: 'center' });
  doc.setFontSize(9.5);
  doc.setTextColor(255, 255, 255);
  doc.text(letter.protocolo, pageW - margin - 26, 16.5, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(226, 232, 240);
  doc.text(`Emissão: ${formatDateBR(letter.dataEmissao)}`, pageW - margin - 26, 21.5, { align: 'center' });
  doc.text(`Validade: até ${validadeData}`, pageW - margin - 26, 25.5, { align: 'center' });

  let y = 41;

  // 2. Bank & Proponent Addressing Block
  doc.setFillColor(...SURFACE_LIGHT);
  doc.setDrawColor(...BORDER_GRAY);
  doc.setLineWidth(0.3);
  doc.roundedRect(margin, y, contentW, 25, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...NAVY);
  doc.text('DESTINATÁRIO (INSTITUIÇÃO FINANCEIRA):', margin + 3.5, y + 5.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...SLATE_900);
  doc.text(`${letter.bancoDestinatario}`, margin + 70, y + 5.5);

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...NAVY);
  doc.text('A/C / SETOR:', margin + 3.5, y + 10.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...SLATE_900);
  doc.text(letter.agenciaGerente || 'Gerência de Crédito Veicular', margin + 27, y + 10.5);

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...NAVY);
  doc.text('FINALIDADE:', margin + 3.5, y + 15.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...SLATE_900);
  doc.text(letter.finalidade, margin + 27, y + 15.5);

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...NAVY);
  doc.text('PROPONENTE / PROPRIETÁRIO:', margin + 3.5, y + 21);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...SLATE_900);
  doc.text(
    `${letter.proponenteNome}  •  CPF/CNPJ: ${letter.proponenteDocumento}  •  ${letter.proponenteCidadeUf}`,
    margin + 54,
    y + 21
  );

  y += 30;

  // 3. Vehicle Identification Section
  y = drawSectionHeader(doc, '1. IDENTIFICAÇÃO COMPLETA DO VEÍCULO AVALIADO', y, margin, contentW);

  const photoDataUrl = letter.incluirFoto ? await loadImageAsJpegDataUrl(letter.fotoUrl) : null;
  const specsWidth = photoDataUrl ? contentW - 58 : contentW;

  const vehicleRows: [string, string, string, string][] = [
    ['Marca / Modelo', `${letter.marca} ${letter.modelo}`, 'Ano Fab. / Mod.', `${letter.anoFabricacao} / ${letter.anoModelo}`],
    ['Categoria', letter.categoria, 'Carroceria', letter.carroceria || 'N/I'],
    ['Placa', letter.placa.toUpperCase() || 'N/I', 'RENAVAM', letter.renavam || 'N/I'],
    ['Chassi (VIN)', letter.chassi.toUpperCase() || 'N/I', 'Cor', letter.cor || 'N/I'],
    ['Combustível', letter.combustivel || 'Diesel', 'Quilometragem', `${letter.quilometragem.toLocaleString('pt-BR')} km`],
    ['Tração', letter.tracao || 'N/I', 'Câmbio', letter.cambio || 'N/I'],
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

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.6);
    doc.setTextColor(...SLATE_600);
    doc.text(`${k1}:`, margin + 2, ry + 4.4);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...SLATE_900);
    doc.text(doc.splitTextToSize(v1, halfW - 26)[0] || '', margin + 24, ry + 4.4);

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...SLATE_600);
    doc.text(`${k2}:`, margin + halfW + 2, ry + 4.4);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...SLATE_900);
    doc.text(doc.splitTextToSize(v2, halfW - 25)[0] || '', margin + halfW + 23, ry + 4.4);
  });

  if (photoDataUrl) {
    const imgX = margin + specsWidth + 3;
    const imgW = 55;
    const imgH = vehicleRows.length * rowH;
    doc.setDrawColor(...BORDER_GRAY);
    doc.rect(imgX, tableTopY, imgW, imgH, 'S');
    doc.addImage(photoDataUrl, 'JPEG', imgX + 0.8, tableTopY + 0.8, imgW - 1.6, imgH - 5.2);
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(6.8);
    doc.setTextColor(...SLATE_600);
    doc.text('Registro fotográfico do bem avaliado', imgX + imgW / 2, tableTopY + imgH - 1.4, {
      align: 'center',
    });
  }

  y = tableTopY + vehicleRows.length * rowH + 6;

  // 4. Technical Inspection Checklist
  y = ensureSpace(y, 52);
  y = drawSectionHeader(doc, '2. VISTORIA TÉCNICA E ESTADO DE CONSERVAÇÃO', y, margin, contentW);

  const inspectionItems: [string, string][] = [
    ['Estado Geral de Conservação', letter.estadoGeral.toUpperCase()],
    ['Conjunto Mecânico (Motor / Câmbio)', letter.motorCambio],
    ['Cabine, Pintura e Tapeçaria', letter.cabinePintura],
    ['Chassi, Longarinas e Estrutura', letter.chassiEstrutura],
    ['Estado Médio dos Pneus', letter.pneusEstado],
    ['Situação Documental (CRLV-e)', letter.documentacaoStatus],
    ['Sinistros / Histórico de Leilão', letter.historicoSinistro],
  ];

  inspectionItems.forEach(([label, desc], i) => {
    const wrapped = doc.splitTextToSize(desc || 'Regular', contentW - 58);
    const h = Math.max(6.2, wrapped.length * 4 + 2.2);
    y = ensureSpace(y, h);
    if (i % 2 === 0) {
      doc.setFillColor(...SURFACE_LIGHT);
      doc.rect(margin, y, contentW, h, 'F');
    }
    doc.setDrawColor(...BORDER_GRAY);
    doc.setLineWidth(0.2);
    doc.rect(margin, y, contentW, h, 'S');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(...NAVY);
    doc.text(label, margin + 2.5, y + 4.2);

    doc.setFont(i === 0 ? 'bold' : 'normal');
    doc.setTextColor(...SLATE_900);
    doc.text(wrapped, margin + 56, y + 4.2);
    y += h;
  });

  y += 6;

  // 5. Economic Valuation Highlight Box (Bank Standard)
  y = ensureSpace(y, 44);
  y = drawSectionHeader(doc, '3. PARECER ECONÔMICO E VALOR DE AVALIAÇÃO', y, margin, contentW);

  doc.setFillColor(240, 249, 255);
  doc.setDrawColor(...BLUE);
  doc.setLineWidth(0.45);
  doc.roundedRect(margin, y, contentW, 29, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...NAVY);
  doc.text('VALOR DE MERCADO AVALIADO:', margin + 4, y + 6.5);

  doc.setFontSize(14);
  doc.setTextColor(...GREEN_DARK);
  doc.text(formatCurrencyBRL(metrics.valorMercado), margin + 55, y + 7.2);

  doc.setFont('helvetica', 'italic');
  doc.setFontSize(8.2);
  doc.setTextColor(...SLATE_900);
  const extensoLines = doc.splitTextToSize(`(${metrics.valorPorExtenso})`, contentW - 8);
  doc.text(extensoLines, margin + 4, y + 12.8);

  doc.setDrawColor(...BORDER_GRAY);
  doc.setLineWidth(0.25);
  doc.line(margin + 4, y + 17.8, margin + contentW - 4, y + 17.8);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(...SLATE_600);
  doc.text(
    `Ref. Tabela FIPE (${letter.codigoFipe || 'N/I'}): ${letter.valorFipe > 0 ? formatCurrencyBRL(letter.valorFipe) : 'Não informada'}  •  ${metrics.classificacaoFipe}`,
    margin + 4,
    y + 22.3
  );
  doc.text(
    `Valor de Liquidação Forçada / Garantia (${letter.percentualLiquidacao}%): ${formatCurrencyBRL(metrics.valorLiquidacao)} (${metrics.valorLiquidacaoPorExtenso})`,
    margin + 4,
    y + 26.8
  );

  y += 34;

  // 6. Formal Declaration & Technical Notes
  y = ensureSpace(y, 52);
  y = drawSectionHeader(doc, '4. DECLARAÇÃO TÉCNICA E ASSINATURAS', y, margin, contentW);

  const declarationText =
    `O avaliador identificado (${letter.avaliadoraNome}) declara, sob sua responsabilidade, que os valores de referência acima foram estimados com base em pesquisa de mercado regional, tabela FIPE vigente e informações/vistoria realizadas pelo signatário, com validade de referência de ${letter.validadeDias} dias, sujeitos aos critérios e vistoria própria da instituição destinatária. O portal Caminhões à Venda atua apenas na divulgação de anúncios e disponibilização da minuta, sem responsabilidade técnica, documental ou financeira.` +
    (letter.observacoesTecnicas.trim() ? ` Observações: ${letter.observacoesTecnicas.trim()}` : '');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(...SLATE_900);
  const declLines = doc.splitTextToSize(declarationText, contentW);
  doc.text(declLines, margin, y + 2);
  y += declLines.length * 4.1 + 7;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.4);
  doc.text(`${letter.localEmissao}, ${formatDateBR(letter.dataEmissao)}.`, margin, y);
  y += 14;

  y = ensureSpace(y, 26);

  // Dual Signature Lines
  const sigW = (contentW - 14) / 2;
  doc.setDrawColor(...SLATE_900);
  doc.setLineWidth(0.35);
  doc.line(margin, y, margin + sigW, y);
  doc.line(margin + sigW + 14, y, margin + contentW, y);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...NAVY);
  doc.text(letter.responsavelNome, margin + sigW / 2, y + 4.5, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...SLATE_600);
  doc.text(letter.responsavelCargo, margin + sigW / 2, y + 8.5, { align: 'center' });
  doc.text(`${letter.responsavelRegistro}  •  Carimbo CNPJ`, margin + sigW / 2, y + 12.2, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...NAVY);
  doc.text(letter.proponenteNome, margin + sigW + 14 + sigW / 2, y + 4.5, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...SLATE_600);
  doc.text('Ciente — Proprietário / Proponente', margin + sigW + 14 + sigW / 2, y + 8.5, { align: 'center' });
  doc.text(`CPF/CNPJ: ${letter.proponenteDocumento}`, margin + sigW + 14 + sigW / 2, y + 12.2, { align: 'center' });

  addPageFooters(
    doc,
    `Documento emitido por ${letter.avaliadoraNome}  •  Protocolo ${letter.protocolo}  •  Válido até ${validadeData}`
  );

  doc.save(`carta-avaliacao-${safeFileSlug(letter.protocolo)}-${safeFileSlug(letter.marca + '-' + letter.modelo)}.pdf`);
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
  const barH = Math.max(7.6, fontSize * 0.8);

  // Clean rounded site-themed bar with cyan/blue accent left pill and vector icon
  doc.setFillColor(...palette.sectionBarBg);
  doc.roundedRect(margin, y, contentW, barH, 1.8, 1.8, 'F');

  doc.setFillColor(...palette.skyCyan);
  doc.roundedRect(margin, y, 2.2, barH, 0.8, 0.8, 'F');

  // Vector icon inside bar
  drawPdfIcon(doc, icon, margin + 4.5, y + (barH - 3.6) / 2, 3.6, palette.gold);

  doc.setFont(displayFont, 'bold');
  doc.setFontSize(fontSize);
  doc.setTextColor(...palette.sectionBarText);
  doc.text(title, margin + 10, y + barH * 0.67);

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

  // Right status & reference badge box
  doc.setFillColor(...palette.mastheadCardBg);
  doc.roundedRect(badgeBoxX, 4.2, badgeBoxW, 18.2, 2.2, 2.2, 'F');
  doc.setDrawColor(...palette.brandBlueDeep);
  doc.setLineWidth(0.35);
  doc.roundedRect(badgeBoxX, 4.2, badgeBoxW, 18.2, 2.2, 2.2, 'S');

  doc.setFillColor(...model.statusColor);
  doc.roundedRect(badgeBoxX + 3.2, 5.8, badgeBoxW - 6.4, 4.9, 1.3, 1.3, 'F');
  doc.setFont(displayFont, 'bold');
  doc.setFontSize(6.9);
  doc.setTextColor(255, 255, 255);
  doc.text(safe(model.statusLabel), badgeBoxX + badgeBoxW / 2, 9.2, { align: 'center' });

  doc.setFont(displayFont, 'bold');
  doc.setFontSize(7.4);
  doc.setTextColor(...palette.gold);
  doc.text(
    `REF. #${safe(truck.id).toUpperCase().slice(0, 15)}`,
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

      // Rounded icon pill
      const ix = cx + 2.1;
      const iy = cy + (cardH - iconBoxSize) / 2;
      doc.setFillColor(...palette.iconPillBg);
      doc.roundedRect(ix, iy, iconBoxSize, iconBoxSize, 1.4, 1.4, 'F');
      drawPdfIcon(doc, item.icon, ix + 1.6, iy + 1.6, 3.6, palette.iconStroke);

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
    doc.roundedRect(margin, y, contentW, noteBoxH, 2.0, 2.0, 'F');
    doc.setFillColor(...palette.amber);
    doc.roundedRect(margin + 0.4, y + 0.4, 2.0, noteBoxH - 0.8, 0.8, 0.8, 'F');
    doc.setDrawColor(...palette.noteBorder);
    doc.setLineWidth(0.32);
    doc.roundedRect(margin, y, contentW, noteBoxH, 2.0, 2.0, 'S');

    doc.setFont(displayFont, 'bold');
    doc.setFontSize(Math.min(8.2, pt(7.4)));
    doc.setTextColor(...palette.noteTitle);
    doc.text(heading('Condições e Observações do Anunciante:'), margin + 5, y + 4.6);

    doc.setFont(bodyFont, 'normal');
    doc.setFontSize(noteFontSize);
    doc.setTextColor(...palette.textPrimary);
    doc.text(noteLines, margin + 5, y + 8.6);
    y += noteBoxH + 3.2;
  }

  // ============================================================================
  // 6. DIRECT ADVERTISER CONTACT CARD (STRICTLY ZERO LISTING LINKS)
  // ============================================================================
  const contactCardH = waQrDataUrl ? 28.5 : 24.5;
  y = ensureSpace(y, contactCardH + 2.5);

  doc.setFillColor(...palette.contactBg);
  doc.roundedRect(margin, y, contentW, contactCardH, 2.4, 2.4, 'F');

  // Crisp inset left accent bar + clean outer border on top
  doc.setFillColor(...palette.brandBlueDeep);
  doc.roundedRect(margin + 0.4, y + 0.4, 2.4, contactCardH - 0.8, 1.0, 1.0, 'F');
  doc.setDrawColor(...palette.contactBorder);
  doc.setLineWidth(0.42);
  doc.roundedRect(margin, y, contentW, contactCardH, 2.4, 2.4, 'S');

  const qrPanelW = waQrDataUrl ? 28 : 0;
  const textAreaW = contentW - qrPanelW - 14;
  const cx = margin + 6.4;

  // Title row with vector phone icon
  drawPdfIcon(doc, 'phone', cx, y + 3.2, 3.6, palette.brandBlue);
  doc.setFont(displayFont, 'bold');
  doc.setFontSize(Math.min(10, pt(9.0)));
  doc.setTextColor(...palette.textPrimary);
  doc.text(heading('Contato Direto com o Anunciante'), cx + 5.0, y + 6.1);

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

/**
 * Generates a multi-vehicle A4 PDF Catalog for bulk sharing with buyers, dealerships, or banks.
 */
export async function generateCatalogListingsPdf(
  trucks: TruckItem[],
  siteSettings: { phone: string; email: string },
  catalogTitle = 'Catálogo Atualizado de Anúncios'
): Promise<void> {
  const doc = await createA4Pdf();
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentW = pageW - margin * 2;
  const totalValue = trucks.reduce((sum, t) => sum + t.preco, 0);

  // Header
  doc.setFillColor(...NAVY);
  doc.rect(0, 0, pageW, 30, 'F');
  doc.setFillColor(...GOLD);
  doc.rect(0, 30, pageW, 1.4, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('CAMINHÕES À VENDA — CATÁLOGO DE ANÚNCIOS', margin, 12.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(203, 213, 225);
  doc.text(`${catalogTitle}  •  ${trucks.length} anúncio(s)  •  Soma anunciada: ${formatCurrencyBRL(totalValue)}`, margin, 19);
  doc.text(`Portal de divulgação: ${siteSettings.phone}  |  ${siteSettings.email}  |  Emitido em ${formatDateBR(new Date().toISOString())}`, margin, 24.5);

  let y = 37;

  for (let i = 0; i < trucks.length; i++) {
    const t = trucks[i];
    const cardH = 38;
    if (y + cardH > pageH - 18) {
      doc.addPage();
      y = 16;
    }

    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(...BORDER_GRAY);
    doc.setLineWidth(0.3);
    doc.roundedRect(margin, y, contentW, cardH, 2, 2, 'FD');

    const thumb = await loadImageAsJpegDataUrl(t.imagens?.[0]?.image_url);
    const imgW = 48;
    const imgH = cardH - 4;
    if (thumb) {
      doc.addImage(thumb, 'JPEG', margin + 2, y + 2, imgW, imgH);
    } else {
      doc.setFillColor(...SURFACE_LIGHT);
      doc.rect(margin + 2, y + 2, imgW, imgH, 'F');
    }

    const textX = margin + imgW + 6;
    const textW = contentW - imgW - 9;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(...NAVY);
    doc.text(`${i + 1}. ${doc.splitTextToSize(t.titulo, textW - 38)[0] || t.titulo}`, textX, y + 7.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(...GREEN_DARK);
    doc.text(formatCurrencyBRL(t.preco), margin + contentW - 3, y + 7.5, { align: 'right' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(...SLATE_600);
    const metaLine = `${t.ano_fabricacao}/${t.ano_modelo}  •  ${t.quilometragem.toLocaleString('pt-BR')} km  •  ${t.carroceria || t.perfil}  •  ${t.tracao || 'N/I'}  •  ${t.cidade}/${t.estado}`;
    doc.text(doc.splitTextToSize(metaLine, textW)[0] || metaLine, textX, y + 13.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(...SLATE_900);
    const shortDesc = doc.splitTextToSize(t.descricao || '', textW).slice(0, 2);
    doc.text(shortDesc, textX, y + 19.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.6);
    doc.setTextColor(...BLUE);
    doc.text(
      `WhatsApp do anunciante: ${t.whatsapp || siteSettings.phone}   |   ID: ${t.id}${t.verificado ? '   |   Cadastro conferido' : ''}${t.abaixo_fipe ? '   |   Abaixo da FIPE' : ''}`,
      textX,
      y + cardH - 4
    );

    y += cardH + 4.5;
  }

  addPageFooters(
    doc,
    `Anúncios publicados por terceiros  •  ${trucks.length} anúncio(s)  •  Disponibilidade sujeita à confirmação com o anunciante`
  );

  doc.save(`catalogo-anuncios-${trucks.length}-veiculos.pdf`);
}

/**
 * Generates a formal A4 Brazilian "Recibo de Compra e Venda de Veículo" PDF
 * prefilled with the selected truck listing data, legal declaration, payment terms,
 * and signature blocks for Seller, Buyer, and 2 Witnesses.
 */
export async function generateSalesReceiptPdf(
  receipt: SalesReceiptData,
  siteSettings?: { phone: string; email: string }
): Promise<string> {
  const doc = await createA4Pdf();
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentW = pageW - margin * 2;

  const ensureSpace = (currentY: number, needed: number): number => {
    if (currentY + needed > pageH - 18) {
      doc.addPage();
      return 16;
    }
    return currentY;
  };

  const blankOr = (value: string, fallback = '__________________________________') =>
    value && value.trim() ? value.trim() : fallback;

  // 1. Formal Institutional Header
  doc.setFillColor(...NAVY);
  doc.rect(0, 0, pageW, 30, 'F');
  doc.setFillColor(...GOLD);
  doc.rect(0, 30, pageW, 1.4, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.text('RECIBO DE COMPRA E VENDA DE VEÍCULO', margin, 12.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(203, 213, 225);
  doc.text(
    'Instrumento Particular de Quitação e Transferência de Posse  •  Minuta Auxiliar entre as Partes',
    margin,
    18.5
  );
  doc.text(
    `Referência do Anúncio: ${receipt.tituloAnuncio} (ID: ${receipt.truckId})`,
    margin,
    24
  );

  // Receipt Number & Date Badge
  doc.setFillColor(18, 38, 82);
  doc.roundedRect(pageW - margin - 52, 5.5, 52, 19.5, 2, 2, 'F');
  doc.setDrawColor(...GOLD);
  doc.setLineWidth(0.35);
  doc.roundedRect(pageW - margin - 52, 5.5, 52, 19.5, 2, 2, 'S');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(250, 204, 21);
  doc.text('RECIBO Nº', pageW - margin - 26, 10.5, { align: 'center' });
  doc.setFontSize(9.2);
  doc.setTextColor(255, 255, 255);
  doc.text(receipt.numeroRecibo, pageW - margin - 26, 16, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(226, 232, 240);
  doc.text(`Data: ${formatDateBR(receipt.dataNegociacao)}`, pageW - margin - 26, 21.5, {
    align: 'center',
  });

  let y = 37;

  // 2. Value Highlight Summary Box
  const valorFmt = formatCurrencyBRL(receipt.valorNegociado);
  const valorExtenso = numeroParaExtensoBRL(receipt.valorNegociado);

  doc.setFillColor(240, 253, 244);
  doc.setDrawColor(134, 239, 172);
  doc.setLineWidth(0.4);
  doc.roundedRect(margin, y, contentW, 20, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(...GREEN_DARK);
  doc.text(`VALOR NEGOCIADO (${receipt.tipoQuitacao.toUpperCase()})`, margin + 4, y + 6);

  doc.setFontSize(14);
  doc.setTextColor(20, 83, 45);
  doc.text(valorFmt, margin + 4, y + 13.5);

  doc.setFont('helvetica', 'italic');
  doc.setFontSize(8);
  doc.setTextColor(...SLATE_600);
  const extensoLines = doc.splitTextToSize(`(${valorExtenso})`, contentW - 72);
  doc.text(extensoLines[0] || `(${valorExtenso})`, margin + 4, y + 18);

  // Payment method tag on right inside value box
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...SLATE_600);
  doc.text('FORMA DE PAGAMENTO', margin + contentW - 4, y + 7, { align: 'right' });
  doc.setFontSize(9);
  doc.setTextColor(...NAVY);
  doc.text(receipt.formaPagamento, margin + contentW - 4, y + 13, { align: 'right' });

  y += 25;

  // 3. Partes Envolvidas (Vendedor & Comprador side-by-side)
  y = drawSectionHeader(doc, '1. QUALIFICAÇÃO DAS PARTES (VENDEDOR E COMPRADOR)', y, margin, contentW);

  const colGap = 4;
  const colW = (contentW - colGap) / 2;
  const partyBoxH = 34;

  const drawPartyCard = (
    x: number,
    cardTitle: string,
    nome: string,
    docNum: string,
    telefone: string,
    endereco: string
  ) => {
    doc.setFillColor(...SURFACE_LIGHT);
    doc.setDrawColor(...BORDER_GRAY);
    doc.setLineWidth(0.3);
    doc.roundedRect(x, y, colW, partyBoxH, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(...NAVY);
    doc.text(cardTitle, x + 3.5, y + 5.5);

    doc.setDrawColor(...BORDER_GRAY);
    doc.line(x + 3.5, y + 7.2, x + colW - 3.5, y + 7.2);

    const rows: [string, string][] = [
      ['Nome / Razão:', blankOr(nome, '_____________________________')],
      ['CPF / CNPJ:', blankOr(formatBrazilianDocument(docNum), '_____________________________')],
      ['Telefone:', blankOr(telefone, '_____________________________')],
      ['Cidade / End.:', blankOr(endereco, '_____________________________')],
    ];

    let ry = y + 12.2;
    for (const [label, val] of rows) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.4);
      doc.setTextColor(...SLATE_600);
      doc.text(label, x + 3.5, ry);

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...SLATE_900);
      const clipped = doc.splitTextToSize(val, colW - 27)[0] || val;
      doc.text(clipped, x + 24.5, ry);
      ry += 5.8;
    }
  };

  drawPartyCard(
    margin,
    'VENDEDOR (OUTORGANTE)',
    receipt.vendedorNome,
    receipt.vendedorDocumento,
    receipt.vendedorTelefone,
    receipt.vendedorEndereco
  );
  drawPartyCard(
    margin + colW + colGap,
    'COMPRADOR (OUTORGADO)',
    receipt.compradorNome,
    receipt.compradorDocumento,
    receipt.compradorTelefone,
    receipt.compradorEndereco
  );

  y += partyBoxH + 6;

  // 4. Identificação Completa do Veículo (Auto-preenchida do anúncio)
  y = drawSectionHeader(doc, '2. IDENTIFICAÇÃO DO VEÍCULO NEGOCIADO', y, margin, contentW);

  const vehicleRows: [string, string, string, string][] = [
    [
      'Marca / Modelo:',
      `${receipt.marca} ${receipt.modelo}`.trim() || receipt.tituloAnuncio,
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
      receipt.carroceria || 'Não informada',
      'Tração / Câmbio:',
      `${receipt.tracao || 'N/I'} • ${receipt.cambio || 'N/I'}`,
    ],
    [
      'Cor Predominante:',
      receipt.cor || 'Não informada',
      'Combustível:',
      receipt.combustivel || 'Diesel',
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

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.6);
    doc.setTextColor(...SLATE_600);
    doc.text(k1, margin + 2.8, ry + 4.6);
    doc.text(k2, midX + 2.8, ry + 4.6);

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...SLATE_900);
    doc.text(doc.splitTextToSize(v1, contentW / 2 - 34)[0] || v1, margin + 30, ry + 4.6);
    doc.text(doc.splitTextToSize(v2, contentW / 2 - 34)[0] || v2, midX + 30, ry + 4.6);
  }

  y += tableH + 6;

  // 5. Declaração de Recebimento e Quitação
  y = ensureSpace(y, 44);
  y = drawSectionHeader(doc, '3. DECLARAÇÃO DE RECEBIMENTO, QUITAÇÃO E RESPONSABILIDADE', y, margin, contentW);

  const declarationText = buildReceiptDeclarationParagraph(receipt);
  const declLines = doc.splitTextToSize(declarationText, contentW - 6);
  const declBoxH = Math.max(22, declLines.length * 4.4 + 6);

  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(...BORDER_GRAY);
  doc.setLineWidth(0.3);
  doc.roundedRect(margin, y, contentW, declBoxH, 2, 2, 'FD');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.4);
  doc.setTextColor(...SLATE_900);
  doc.text(declLines, margin + 3.5, y + 5.5);

  y += declBoxH + 5;

  // 6. Cláusulas e Observações Complementares
  if (receipt.observacoes.trim()) {
    const obsLines = doc.splitTextToSize(receipt.observacoes.trim(), contentW - 6);
    const obsBoxH = Math.max(14, obsLines.length * 4.2 + 8);
    y = ensureSpace(y, obsBoxH + 6);

    doc.setFillColor(...SURFACE_LIGHT);
    doc.setDrawColor(...BORDER_GRAY);
    doc.roundedRect(margin, y, contentW, obsBoxH, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.6);
    doc.setTextColor(...NAVY);
    doc.text('CLÁUSULAS E OBSERVAÇÕES COMPLEMENTARES:', margin + 3.5, y + 5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...SLATE_600);
    doc.text(obsLines, margin + 3.5, y + 9.8);

    y += obsBoxH + 7;
  }

  // 7. Local, Data & Signature Blocks
  y = ensureSpace(y, 56);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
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

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...NAVY);
    doc.text(roleLabel, x + sigW / 2, topY + 4.4, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...SLATE_600);
    const displayName = name.trim() || 'Nome legível';
    const displayDoc = formatBrazilianDocument(docId) ? `CPF/CNPJ: ${formatBrazilianDocument(docId)}` : 'CPF/CNPJ: ________________________';
    doc.text(doc.splitTextToSize(displayName, sigW)[0] || displayName, x + sigW / 2, topY + 8.5, { align: 'center' });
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
    `Recibo ${receipt.numeroRecibo}  •  Modelo Caminhões à Venda${siteSettings?.phone ? `  •  ${siteSettings.phone}` : ''}  •  Documento sem vínculo de intermediação financeira`
  );

  const filename = buildSalesReceiptFilename(receipt);
  doc.save(filename);
  return filename;
}

/**
 * Generates a formal multi-page A4 Brazilian "Contrato Particular de Compra e Venda de Veículo Pesado"
 * with qualification of parties, technical vehicle identification, financial breakdown,
 * 7 formal legal clauses (Código Civil, CTB ATPV-e, ANTT/RNTRC, liens, warranty, penalties, forum),
 * and signature blocks for Seller, Buyer, and 2 Witnesses.
 */
export async function generateSalesContractPdf(
  contract: SalesContractData,
  siteSettings?: { phone: string; email: string }
): Promise<string> {
  const doc = await createA4Pdf();
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentW = pageW - margin * 2;
  const breakdown = computeContractPaymentBreakdown(
    contract.valorTotal,
    contract.valorEntrada,
    contract.numeroParcelas
  );

  const ensureSpace = (currentY: number, needed: number): number => {
    if (currentY + needed > pageH - 18) {
      doc.addPage();
      return 16;
    }
    return currentY;
  };

  const blankOr = (value: string, fallback = '__________________________________') =>
    value && value.trim() ? value.trim() : fallback;

  // 1. Executive Institutional Letterhead
  doc.setFillColor(...NAVY);
  doc.rect(0, 0, pageW, 31, 'F');
  doc.setFillColor(...GOLD);
  doc.rect(0, 31, pageW, 1.5, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12.2);
  doc.text('CONTRATO PARTICULAR DE COMPRA E VENDA', margin, 11.5);
  doc.setFontSize(10.5);
  doc.setTextColor(250, 204, 21);
  doc.text('VEÍCULO PESADO / TRANSPORTE RODOVIÁRIO DE CARGAS', margin, 17.2);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(203, 213, 225);
  doc.text(
    `Instrumento Particular regido pelos arts. 481 a 502 do Código Civil e CTB  •  Anúncio ID: ${contract.truckId}`,
    margin,
    24.5
  );

  // Contract number badge on right
  doc.setFillColor(18, 38, 82);
  doc.roundedRect(pageW - margin - 52, 5.5, 52, 20, 2, 2, 'F');
  doc.setDrawColor(...GOLD);
  doc.setLineWidth(0.35);
  doc.roundedRect(pageW - margin - 52, 5.5, 52, 20, 2, 2, 'S');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(250, 204, 21);
  doc.text('CONTRATO Nº', pageW - margin - 26, 10.5, { align: 'center' });
  doc.setFontSize(9.2);
  doc.setTextColor(255, 255, 255);
  doc.text(contract.numeroContrato, pageW - margin - 26, 16, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(226, 232, 240);
  doc.text(`Emissão: ${formatDateBR(contract.dataContrato)}`, pageW - margin - 26, 21.5, {
    align: 'center',
  });

  let y = 38;

  // 2. Qualificação das Partes
  y = drawSectionHeader(doc, 'QUALIFICAÇÃO DAS PARTES CONTRATANTES', y, margin, contentW);

  const colGap = 4;
  const colW = (contentW - colGap) / 2;
  const partyBoxH = 38;

  const drawPartyBox = (
    x: number,
    heading: string,
    nome: string,
    docId: string,
    rgIe: string,
    tel: string,
    end: string
  ) => {
    doc.setFillColor(...SURFACE_LIGHT);
    doc.setDrawColor(...BORDER_GRAY);
    doc.setLineWidth(0.3);
    doc.roundedRect(x, y, colW, partyBoxH, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...NAVY);
    doc.text(heading, x + 3.5, y + 5.2);
    doc.setDrawColor(...BORDER_GRAY);
    doc.line(x + 3.5, y + 6.8, x + colW - 3.5, y + 6.8);

    const fields: [string, string][] = [
      ['Nome / Razão:', blankOr(nome, '_____________________________')],
      ['CPF / CNPJ:', blankOr(formatBrazilianDocument(docId), '_____________________________')],
      ['RG / Insc. Est.:', blankOr(rgIe, '_____________________________')],
      ['Telefone:', blankOr(tel, '_____________________________')],
      ['Endereço:', blankOr(end, '_____________________________')],
    ];

    let fy = y + 11.4;
    for (const [lbl, val] of fields) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.2);
      doc.setTextColor(...SLATE_600);
      doc.text(lbl, x + 3.5, fy);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...SLATE_900);
      doc.text(doc.splitTextToSize(val, colW - 27)[0] || val, x + 24.5, fy);
      fy += 5.4;
    }
  };

  drawPartyBox(
    margin,
    'VENDEDOR (OUTORGANTE)',
    contract.vendedorNome,
    contract.vendedorDocumento,
    contract.vendedorRgIe,
    contract.vendedorTelefone,
    contract.vendedorEndereco
  );
  drawPartyBox(
    margin + colW + colGap,
    'COMPRADOR (OUTORGADO)',
    contract.compradorNome,
    contract.compradorDocumento,
    contract.compradorRgIe,
    contract.compradorTelefone,
    contract.compradorEndereco
  );

  y += partyBoxH + 5.5;

  // 3. Quadro Resumo Técnico do Veículo Pesado
  y = drawSectionHeader(doc, 'QUADRO TÉCNICO DO VEÍCULO PESADO OBJETO DO CONTRATO', y, margin, contentW);

  const specRows: [string, string, string, string][] = [
    [
      'Marca / Modelo:',
      `${contract.marca} ${contract.modelo}`.trim() || contract.tituloAnuncio,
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
      contract.carroceria || 'Não informada',
      'Tração / Câmbio:',
      `${contract.tracao || 'N/I'} • ${contract.cambio || 'N/I'}`,
    ],
    [
      'Motor / Potência:',
      blankOr(contract.motorPotencia, 'Conforme especificação de fábrica'),
      'Cor / Combust.:',
      `${contract.cor || 'N/I'} • ${contract.combustivel || 'Diesel'}`,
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

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.4);
    doc.setTextColor(...SLATE_600);
    doc.text(k1, margin + 2.6, ry + 4.3);
    doc.text(k2, midX + 2.6, ry + 4.3);

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...SLATE_900);
    doc.text(doc.splitTextToSize(v1, contentW / 2 - 33)[0] || v1, margin + 29, ry + 4.3);
    doc.text(doc.splitTextToSize(v2, contentW / 2 - 33)[0] || v2, midX + 29, ry + 4.3);
  }

  y += specTableH + 5;

  // 4. Quadro Resumo Financeiro
  doc.setFillColor(240, 253, 244);
  doc.setDrawColor(134, 239, 172);
  doc.setLineWidth(0.35);
  doc.roundedRect(margin, y, contentW, 18.5, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  doc.setTextColor(...GREEN_DARK);
  doc.text('VALOR TOTAL DO CONTRATO', margin + 3.5, y + 5.2);

  doc.setFontSize(12.5);
  doc.setTextColor(20, 83, 45);
  doc.text(formatCurrencyBRL(breakdown.valorTotal), margin + 3.5, y + 11.8);

  doc.setFont('helvetica', 'italic');
  doc.setFontSize(7.4);
  doc.setTextColor(...SLATE_600);
  const extLine = doc.splitTextToSize(`(${breakdown.valorTotalExtenso})`, contentW - 86)[0] || '';
  doc.text(extLine, margin + 3.5, y + 16.2);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  doc.setTextColor(...SLATE_600);
  doc.text(contract.modalidadePagamento.toUpperCase(), margin + contentW - 3.5, y + 5.5, {
    align: 'right',
  });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...NAVY);
  const condLine =
    breakdown.saldoRestante > 0
      ? `Entrada: ${formatCurrencyBRL(breakdown.valorEntrada)}  |  ${breakdown.numeroParcelas}x ${formatCurrencyBRL(breakdown.valorParcela)}`
      : `Pagamento Integral (${formatCurrencyBRL(breakdown.valorTotal)})`;
  doc.text(condLine, margin + contentW - 3.5, y + 12, { align: 'right' });

  y += 23.5;

  // 5. Formal Clauses (Cláusula 1ª a Cláusula 7ª) with smooth pagination
  const clauses = buildFormalContractClauses(contract);

  for (const clause of clauses) {
    const firstParaLines = doc.splitTextToSize(clause.paragraphs[0] || '', contentW - 4);
    const minBlockNeeded = 10 + Math.min(firstParaLines.length, 4) * 4.1;
    y = ensureSpace(y, minBlockNeeded);

    // Clause Header Bar
    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(...BORDER_GRAY);
    doc.setLineWidth(0.25);
    doc.rect(margin, y, contentW, 6.4, 'FD');
    doc.setFillColor(...NAVY);
    doc.rect(margin, y, 2, 6.4, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(...NAVY);
    doc.text(`${clause.number} — ${clause.title}`, margin + 4.2, y + 4.4);
    y += 9.2;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.3);
    doc.setTextColor(...SLATE_900);

    for (const para of clause.paragraphs) {
      const lines = doc.splitTextToSize(para, contentW - 2);
      const paraH = lines.length * 4.15;
      y = ensureSpace(y, paraH + 2.5);
      doc.text(lines, margin + 1, y);
      y += paraH + 2.4;
    }

    y += 1.8;
  }

  // 6. Fechamento, Local, Data e Assinaturas
  y = ensureSpace(y, 68);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.3);
  doc.setTextColor(...SLATE_900);
  const closingLines = doc.splitTextToSize(
    'E, por estarem assim justas e contratadas, as partes assinam o presente Contrato Particular de Compra e Venda de Veículo Pesado em 2 (duas) vias de igual teor e forma, na presença das 2 (duas) testemunhas abaixo identificadas.',
    contentW
  );
  doc.text(closingLines, margin, y);
  y += closingLines.length * 4.2 + 5;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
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

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(...NAVY);
    doc.text(role, x + sigW / 2, topY + 4.3, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.4);
    doc.setTextColor(...SLATE_600);
    const displayName = name.trim() || 'Nome legível / Representante Legal';
    const displayDoc = formatBrazilianDocument(docId)
      ? `CPF/CNPJ: ${formatBrazilianDocument(docId)}`
      : 'CPF/CNPJ: ________________________';
    doc.text(doc.splitTextToSize(displayName, sigW)[0] || displayName, x + sigW / 2, topY + 8.3, {
      align: 'center',
    });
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
    `Contrato ${contract.numeroContrato}  •  Minuta auxiliar entre comprador e vendedor (a plataforma não é parte do negócio)`
  );

  const filename = buildSalesContractFilename(contract);
  doc.save(filename);
  return filename;
}


