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
  TruckDatasheetOptions,
  buildTruckDatasheetModel,
  formatDatasheetPriceSummary,
  generateTruckQrCodeDataUrl,
} from './truckDatasheet';

async function createA4Pdf(): Promise<JsPDFType> {
  const { jsPDF } = await import('jspdf');
  return new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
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
 * Loads an image and renders it onto a fixed aspect-ratio JPEG canvas (cover-cropped)
 * so vehicle photos fill PDF frames crisply without distortion or stretching.
 */
async function loadImageFittedAsJpegDataUrl(
  url: string | undefined,
  targetAspectRatio: number,
  maxWidth = 1200
): Promise<string | null> {
  if (!url) return null;

  return new Promise((resolve) => {
    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        try {
          const srcW = Math.max(1, img.naturalWidth);
          const srcH = Math.max(1, img.naturalHeight);
          const srcAspect = srcW / srcH;

          const outW = Math.min(maxWidth, Math.max(640, srcW));
          const outH = Math.max(1, Math.round(outW / Math.max(0.4, targetAspectRatio)));

          let cropX = 0;
          let cropY = 0;
          let cropW = srcW;
          let cropH = srcH;

          if (srcAspect > targetAspectRatio) {
            // Source is wider than target box -> crop sides evenly
            cropW = srcH * targetAspectRatio;
            cropX = (srcW - cropW) / 2;
          } else if (srcAspect < targetAspectRatio) {
            // Source is taller than target box -> crop top/bottom slightly favoring center-lower vehicle area
            cropH = srcW / targetAspectRatio;
            cropY = (srcH - cropH) * 0.45;
          }

          const canvas = document.createElement('canvas');
          canvas.width = outW;
          canvas.height = outH;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            releaseCanvasMemory(canvas);
            resolve(null);
            return;
          }

          ctx.fillStyle = '#f8fafc';
          ctx.fillRect(0, 0, outW, outH);
          ctx.drawImage(img, cropX, cropY, cropW, cropH, 0, 0, outW, outH);

          const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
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

function safeFileSlug(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase()
    .slice(0, 50);
}

function drawSectionHeader(doc: JsPDFType, title: string, y: number, margin: number, contentW: number): number {
  doc.setFillColor(...NAVY);
  doc.rect(margin, y, contentW, 7.2, 'F');
  doc.setFillColor(...GOLD);
  doc.rect(margin, y, 2.2, 7.2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(255, 255, 255);
  doc.text(title, margin + 5, y + 4.9);
  return y + 9.5;
}

function addPageFooters(doc: JsPDFType, footerLeft: string) {
  const totalPages = doc.getNumberOfPages();
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 14;

  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(...BORDER_GRAY);
    doc.setLineWidth(0.3);
    doc.line(margin, pageH - 12, pageW - margin, pageH - 12);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...SLATE_600);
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
    `Declaramos, para os devidos fins de análise de crédito, financiamento bancário, contemplação de carta de crédito/consórcio ou constituição de garantia real junto à instituição destinatária, que o veículo acima identificado foi avaliado segundo critérios técnicos de mercado regional, tabela FIPE vigente e estado aparente de conservação. Esta avaliação reflete a realidade comercial na data de emissão e tem validade de ${letter.validadeDias} (${letter.validadeDias}) dias.` +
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

/**
 * Generates an official A4 commercial & technical PDF datasheet ("Ficha Técnica")
 * for a truck listing, including primary + gallery photos, full technical details,
 * FIPE comparison, seller contact info, and a scannable QR Code linking directly
 * to the listing page on the site.
 */
export async function generateTruckListingPdf(
  truck: TruckItem,
  siteSettings: { phone: string; email: string },
  options: TruckDatasheetOptions = {}
): Promise<string> {
  const doc = await createA4Pdf();
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentW = pageW - margin * 2;

  const model = buildTruckDatasheetModel(truck, siteSettings, options);
  const priceSummary = formatDatasheetPriceSummary(truck);
  const includePrice = options.includePrice !== false;
  const includeQrCode = options.includeQrCode !== false;

  const ensureSpace = (currentY: number, needed: number): number => {
    if (currentY + needed > pageH - 18) {
      doc.addPage();
      return 16;
    }
    return currentY;
  };

  // Preload QR code + primary & gallery photos in parallel for snappy PDF export
  const heroH = model.galleryPhotos.length > 0 ? 72 : 84;
  const heroAspect = (contentW - 1.6) / (heroH - 1.6);
  const galleryCols = Math.min(4, Math.max(2, model.galleryPhotos.length));
  const galleryGap = 3;
  const galleryCellW = (contentW - galleryGap * (galleryCols - 1)) / galleryCols;
  const galleryCellH = model.galleryPhotos.length <= 2 ? 32 : 25;
  const galleryAspect = (galleryCellW - 1.2) / (galleryCellH - 1.2);

  const [qrDataUrl, heroPhotoDataUrl, galleryDataUrls] = await Promise.all([
    includeQrCode ? generateTruckQrCodeDataUrl(model.listingUrl, 360) : Promise.resolve(null),
    model.primaryPhoto
      ? loadImageFittedAsJpegDataUrl(model.primaryPhoto, heroAspect, 1280)
      : Promise.resolve(null),
    Promise.all(
      model.galleryPhotos.map((url) => loadImageFittedAsJpegDataUrl(url, galleryAspect, 640))
    ),
  ]);

  const loadedGalleryPhotos = galleryDataUrls.filter((img): img is string => Boolean(img));

  // 1. Institutional Masthead
  doc.setFillColor(...NAVY);
  doc.rect(0, 0, pageW, 29, 'F');
  doc.setFillColor(...BLUE);
  doc.rect(0, 29, pageW, 1.2, 'F');
  doc.setFillColor(...GOLD);
  doc.rect(0, 30.2, pageW, 0.5, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.text('FICHA TÉCNICA DO VEÍCULO', margin, 11.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(203, 213, 225);
  doc.text('CAMINHÕES À VENDA  •  DOCUMENTO OFICIAL DO ANÚNCIO', margin, 17.5);
  doc.text(
    `${model.sellerDisplayName}  |  WhatsApp: ${model.sellerDisplayPhone}`,
    margin,
    23.2
  );

  // Right status & ID badge
  const badgeBoxW = 54;
  const badgeBoxX = pageW - margin - badgeBoxW;
  doc.setFillColor(18, 38, 82);
  doc.roundedRect(badgeBoxX, 4.8, badgeBoxW, 20, 2, 2, 'F');
  doc.setDrawColor(...GOLD);
  doc.setLineWidth(0.35);
  doc.roundedRect(badgeBoxX, 4.8, badgeBoxW, 20, 2, 2, 'S');

  doc.setFillColor(...model.statusColor);
  doc.roundedRect(badgeBoxX + 4, 6.8, badgeBoxW - 8, 5.2, 1.2, 1.2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.9);
  doc.setTextColor(255, 255, 255);
  doc.text(model.statusLabel, badgeBoxX + badgeBoxW / 2, 10.4, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(250, 204, 21);
  doc.text(
    `CÓD. #${truck.id.toUpperCase().slice(0, 18)}`,
    badgeBoxX + badgeBoxW / 2,
    16.8,
    { align: 'center' }
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.9);
  doc.setTextColor(226, 232, 240);
  doc.text(
    `Emitido em ${formatDateBR(new Date().toISOString())}`,
    badgeBoxX + badgeBoxW / 2,
    21.8,
    { align: 'center' }
  );

  let y = 36;

  // 2. Title, Badges & Commercial Value Box
  const priceBoxW = 56;
  const titleMaxW = contentW - priceBoxW - 4;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14.5);
  doc.setTextColor(...NAVY);
  const titleLines = doc.splitTextToSize(truck.titulo, titleMaxW).slice(0, 2);
  doc.text(titleLines, margin, y + 4);

  const badgeLineY = y + titleLines.length * 5.6 + 3.5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(...BLUE);
  const badgeLine = doc.splitTextToSize(model.badges.join('  •  '), titleMaxW)[0] || '';
  doc.text(badgeLine, margin, badgeLineY);

  // Price Box (or "Consultar Valor")
  const priceBoxH = priceSummary.savingsText && includePrice ? 21 : 18;
  if (includePrice) {
    doc.setFillColor(240, 253, 244);
    doc.setDrawColor(...GREEN_DARK);
    doc.setLineWidth(0.45);
    doc.roundedRect(pageW - margin - priceBoxW, y - 1.5, priceBoxW, priceBoxH, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.9);
    doc.setTextColor(...SLATE_600);
    doc.text('VALOR DO ANÚNCIO', pageW - margin - priceBoxW / 2, y + 3, { align: 'center' });

    doc.setFontSize(12.5);
    doc.setTextColor(...GREEN_DARK);
    doc.text(priceSummary.priceText, pageW - margin - priceBoxW / 2, y + 9.8, { align: 'center' });

    if (priceSummary.fipeText) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.6);
      doc.setTextColor(...SLATE_600);
      doc.text(priceSummary.fipeText, pageW - margin - priceBoxW / 2, y + 14, { align: 'center' });
    }
    if (priceSummary.savingsText) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.4);
      doc.setTextColor(...GREEN_DARK);
      doc.text(
        doc.splitTextToSize(priceSummary.savingsText, priceBoxW - 4)[0] || '',
        pageW - margin - priceBoxW / 2,
        y + 17.6,
        { align: 'center' }
      );
    }
  } else {
    doc.setFillColor(...SURFACE_LIGHT);
    doc.setDrawColor(...BLUE);
    doc.setLineWidth(0.4);
    doc.roundedRect(pageW - margin - priceBoxW, y - 1.5, priceBoxW, 18, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(...SLATE_600);
    doc.text('CONDIÇÃO COMERCIAL', pageW - margin - priceBoxW / 2, y + 4, { align: 'center' });
    doc.setFontSize(10.5);
    doc.setTextColor(...NAVY);
    doc.text('CONSULTAR VALOR', pageW - margin - priceBoxW / 2, y + 10.6, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(...BLUE);
    doc.text('Escaneie o QR Code abaixo', pageW - margin - priceBoxW / 2, y + 14.8, {
      align: 'center',
    });
  }

  y += Math.max(priceBoxH + 3, titleLines.length * 5.6 + 9);

  // 3. Vehicle Photos Showcase (Hero + Secondary Gallery Strip)
  if (heroPhotoDataUrl) {
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(...BORDER_GRAY);
    doc.setLineWidth(0.35);
    doc.roundedRect(margin, y, contentW, heroH, 2, 2, 'FD');
    doc.addImage(heroPhotoDataUrl, 'JPEG', margin + 0.8, y + 0.8, contentW - 1.6, heroH - 1.6);

    // Subtle photo counter tag in bottom-right of hero image
    const totalShown = 1 + loadedGalleryPhotos.length;
    const photoTag =
      totalShown > 1
        ? `Foto principal · ${totalShown} fotos nesta ficha`
        : 'Registro fotográfico do anúncio';
    const tagW = Math.min(62, Math.max(40, photoTag.length * 1.45 + 6));
    doc.setFillColor(10, 22, 51);
    doc.roundedRect(margin + contentW - tagW - 2.5, y + heroH - 7.5, tagW, 5.2, 1.2, 1.2, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.6);
    doc.setTextColor(255, 255, 255);
    doc.text(photoTag, margin + contentW - tagW / 2 - 2.5, y + heroH - 4.1, { align: 'center' });

    y += heroH + 3.2;

    if (loadedGalleryPhotos.length > 0) {
      const count = loadedGalleryPhotos.length;
      const cellW = (contentW - galleryGap * (count - 1)) / count;
      const cellH = count <= 2 ? 31 : 24;

      loadedGalleryPhotos.forEach((photoData, idx) => {
        const px = margin + idx * (cellW + galleryGap);
        doc.setFillColor(255, 255, 255);
        doc.setDrawColor(...BORDER_GRAY);
        doc.setLineWidth(0.3);
        doc.roundedRect(px, y, cellW, cellH, 1.5, 1.5, 'FD');
        doc.addImage(photoData, 'JPEG', px + 0.6, y + 0.6, cellW - 1.2, cellH - 1.2);
      });

      y += cellH + 5;
    } else {
      y += 2.5;
    }
  }

  // 4. Technical Specifications Grid
  y = ensureSpace(y, 52);
  y = drawSectionHeader(doc, '1. ESPECIFICAÇÕES TÉCNICAS DO VEÍCULO', y, margin, contentW);

  const halfW = contentW / 2;
  const rowH = 6.8;
  model.specRows.forEach(([k1, v1, k2, v2], i) => {
    y = ensureSpace(y, rowH + 2);
    if (i % 2 === 0) {
      doc.setFillColor(...SURFACE_LIGHT);
      doc.rect(margin, y, contentW, rowH, 'F');
    }
    doc.setDrawColor(...BORDER_GRAY);
    doc.setLineWidth(0.2);
    doc.rect(margin, y, halfW, rowH, 'S');
    doc.rect(margin + halfW, y, halfW, rowH, 'S');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.6);
    doc.setTextColor(...SLATE_600);
    doc.text(`${k1}:`, margin + 2.4, y + 4.5);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...SLATE_900);
    doc.text(doc.splitTextToSize(v1, halfW - 31)[0] || v1, margin + 29, y + 4.5);

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...SLATE_600);
    doc.text(`${k2}:`, margin + halfW + 2.4, y + 4.5);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...SLATE_900);
    doc.text(doc.splitTextToSize(v2, halfW - 33)[0] || v2, margin + halfW + 31, y + 4.5);
    y += rowH;
  });

  y += 5.5;

  // 5. Seller Technical Description
  const cleanDesc =
    (truck.descricao || '').trim() || 'Veículo revisado e disponível para vistoria presencial.';
  const descLines = doc.splitTextToSize(cleanDesc, contentW - 6);
  const descBoxH = Math.max(14, Math.min(descLines.length, 14) * 4.2 + 5.5);

  y = ensureSpace(y, descBoxH + 14);
  y = drawSectionHeader(doc, '2. DESCRIÇÃO TÉCNICA E DIFERENCIAIS', y, margin, contentW);

  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(...BORDER_GRAY);
  doc.setLineWidth(0.25);
  doc.roundedRect(margin, y, contentW, descBoxH, 1.8, 1.8, 'FD');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.4);
  doc.setTextColor(...SLATE_900);
  doc.text(descLines.slice(0, 14), margin + 3, y + 5);
  y += descBoxH + 4.5;

  // Optional Seller Commercial Notes
  if (options.customNotes && options.customNotes.trim()) {
    const noteLines = doc.splitTextToSize(options.customNotes.trim(), contentW - 6).slice(0, 5);
    const noteBoxH = Math.max(12, noteLines.length * 4 + 7);
    y = ensureSpace(y, noteBoxH + 4);

    doc.setFillColor(254, 252, 232);
    doc.setDrawColor(234, 179, 8);
    doc.setLineWidth(0.3);
    doc.roundedRect(margin, y, contentW, noteBoxH, 1.8, 1.8, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.4);
    doc.setTextColor(133, 77, 14);
    doc.text('CONDIÇÕES E OBSERVAÇÕES DO VENDEDOR:', margin + 3, y + 4.6);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...SLATE_900);
    doc.text(noteLines, margin + 3, y + 9);
    y += noteBoxH + 4.5;
  }

  // 6. Direct Listing Access + Scannable QR Code Card
  const qrCardH = 40;
  y = ensureSpace(y, qrCardH + 4);

  doc.setFillColor(...SURFACE_LIGHT);
  doc.setDrawColor(...BLUE);
  doc.setLineWidth(0.45);
  doc.roundedRect(margin, y, contentW, qrCardH, 2.2, 2.2, 'FD');

  // Left navy accent stripe
  doc.setFillColor(...NAVY);
  doc.rect(margin, y, 2.6, qrCardH, 'F');

  const qrPanelW = qrDataUrl ? 37 : 0;
  const textAreaW = contentW - qrPanelW - 10;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.2);
  doc.setTextColor(...NAVY);
  doc.text(
    qrDataUrl
      ? 'ACESSE O ANÚNCIO ONLINE PELO QR CODE'
      : 'CONTATO DIRETO E LINK DO ANÚNCIO',
    margin + 6,
    y + 6.8
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...SLATE_600);
  const qrHelperText = qrDataUrl
    ? 'Aponte a câmera do celular para o QR Code ao lado para abrir a página oficial deste veículo no site, conferir todas as fotos em alta definição e falar direto no WhatsApp.'
    : 'Acesse o endereço abaixo no navegador para visualizar a oferta completa, fotos em alta definição e iniciar negociação direta.';
  const helperLines = doc.splitTextToSize(qrHelperText, textAreaW);
  doc.text(helperLines, margin + 6, y + 11.8);

  const infoStartY = y + 23.2;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...SLATE_900);
  doc.text(
    `Anunciante: ${doc.splitTextToSize(model.sellerDisplayName, textAreaW - 22)[0] || model.sellerDisplayName}`,
    margin + 6,
    infoStartY
  );
  doc.text(
    `WhatsApp: ${model.sellerDisplayPhone}   •   Local: ${model.sellerDisplayLocation}`,
    margin + 6,
    infoStartY + 4.8
  );

  // Clickable direct URL to listing page
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.6);
  doc.setTextColor(...BLUE);
  const clippedUrlLabel = doc.splitTextToSize(model.listingUrl, textAreaW)[0] || model.listingUrl;
  doc.textWithLink(clippedUrlLabel, margin + 6, infoStartY + 10.2, { url: model.listingUrl });

  // Embedded scannable QR Code on the right
  if (qrDataUrl) {
    const qrBoxSize = 33;
    const qrBoxX = margin + contentW - qrBoxSize - 3.5;
    const qrBoxY = y + 3.5;

    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(...BORDER_GRAY);
    doc.setLineWidth(0.3);
    doc.roundedRect(qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 1.8, 1.8, 'FD');

    const qrImgSize = 27.2;
    doc.addImage(
      qrDataUrl,
      'PNG',
      qrBoxX + (qrBoxSize - qrImgSize) / 2,
      qrBoxY + 1.4,
      qrImgSize,
      qrImgSize
    );

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.9);
    doc.setTextColor(...NAVY);
    doc.text('ESCANEIE O ANÚNCIO', qrBoxX + qrBoxSize / 2, qrBoxY + qrBoxSize - 1.3, {
      align: 'center',
    });

    // Make the QR Code clickable inside PDF readers as well
    doc.link(qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, { url: model.listingUrl });
  }

  addPageFooters(
    doc,
    `Ficha Técnica  •  ${truck.titulo}  •  ${model.displayUrl}  •  Sujeito à disponibilidade`
  );

  doc.save(model.filename);
  return model.filename;
}

/**
 * Generates a multi-vehicle A4 PDF Catalog for bulk sharing with buyers, dealerships, or banks.
 */
export async function generateCatalogListingsPdf(
  trucks: TruckItem[],
  siteSettings: { phone: string; email: string },
  catalogTitle = 'Catálogo Atualizado de Estoque'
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
  doc.text('CAMINHÕES À VENDA — CATÁLOGO DE ESTOQUE', margin, 12.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(203, 213, 225);
  doc.text(`${catalogTitle}  •  ${trucks.length} veículo(s)  •  Estoque total: ${formatCurrencyBRL(totalValue)}`, margin, 19);
  doc.text(`Atendimento: ${siteSettings.phone}  |  ${siteSettings.email}  |  Emitido em ${formatDateBR(new Date().toISOString())}`, margin, 24.5);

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
      `WhatsApp: ${t.whatsapp || siteSettings.phone}   |   ID: ${t.id}${t.verificado ? '   |   Verificado' : ''}${t.abaixo_fipe ? '   |   Abaixo da FIPE' : ''}`,
      textX,
      y + cardH - 4
    );

    y += cardH + 4.5;
  }

  addPageFooters(
    doc,
    `Catálogo Caminhões à Venda  •  ${trucks.length} anúncio(s)  •  ${siteSettings.phone}`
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
    'Instrumento Particular de Quitação e Transferência de Posse  •  Modelo Oficial',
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
    `Contrato ${contract.numeroContrato}  •  Veículo Pesado  •  Caminhões à Venda${siteSettings?.phone ? `  •  ${siteSettings.phone}` : ''}`
  );

  const filename = buildSalesContractFilename(contract);
  doc.save(filename);
  return filename;
}


