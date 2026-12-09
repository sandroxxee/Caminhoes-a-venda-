import type { jsPDF as JsPDFType } from 'jspdf';
import { releaseCanvasMemory } from './memoryOptimization';
import { drawPdfIcon, registerDatasheetFonts, type RgbColor } from './pdfDatasheetTheme';
import { sanitizePdfText } from './truckDatasheet';
import {
  IntermediationAuthData,
  buildIntermediationAuthFilename,
  formatIsoDateToBrParts,
  formatMoneyInputDisplay,
  normalizeIntermediationAuthForPdf,
} from './intermediationAuth';

const NAVY_DARK: RgbColor = [5, 18, 48];
const NAVY_MID: RgbColor = [10, 31, 78];
const GOLD_BRIGHT: RgbColor = [250, 204, 21];
const FIELD_BG: RgbColor = [241, 245, 249];
const FIELD_BORDER: RgbColor = [100, 116, 139];
const INK_DARK: RgbColor = [15, 23, 42];
const WHITE: RgbColor = [255, 255, 255];

/**
 * Renders the high-resolution (200 DPI) top header banner matching the "Caminhões em Oferta"
 * Authorization Form artwork: deep navy + electric blue spotlight + stylized truck cab on left
 * + blue Brazil map with 4 golden location pins on right + sweeping golden bottom wave.
 */
function renderHeaderPlateDataUrl(): string | null {
  if (typeof document === 'undefined') return null;
  try {
    const W = 1654; // 210 mm @ 200 DPI
    const H = 315; // ~40 mm @ 200 DPI
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      releaseCanvasMemory(canvas);
      return null;
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    // White background beneath the sweeping bottom wave
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);

    // Golden outer wave strip underneath navy banner
    const goldWaveGrad = ctx.createLinearGradient(0, 0, W, H);
    goldWaveGrad.addColorStop(0, '#facc15');
    goldWaveGrad.addColorStop(0.5, '#fde047');
    goldWaveGrad.addColorStop(1, '#eab308');
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(W, 0);
    ctx.lineTo(W, H * 0.84);
    ctx.bezierCurveTo(W * 0.72, H * 1.03, W * 0.34, H * 0.94, 0, H * 0.98);
    ctx.closePath();
    ctx.fillStyle = goldWaveGrad;
    ctx.fill();

    // Main deep navy curved header shape
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(W, 0);
    ctx.lineTo(W, H * 0.68);
    ctx.bezierCurveTo(W * 0.74, H * 0.98, W * 0.36, H * 0.92, 0, H * 0.94);
    ctx.closePath();
    ctx.clip();

    const navyGrad = ctx.createLinearGradient(0, 0, W, H);
    navyGrad.addColorStop(0, '#071535');
    navyGrad.addColorStop(0.45, '#041236');
    navyGrad.addColorStop(1, '#020b22');
    ctx.fillStyle = navyGrad;
    ctx.fillRect(0, 0, W, H);

    // Warm sunset highway glow behind left semi-truck + cobalt glow behind center/Brazil map
    const warmGlow = ctx.createRadialGradient(W * 0.14, H * 0.48, 10, W * 0.16, H * 0.5, W * 0.24);
    warmGlow.addColorStop(0, 'rgba(251, 191, 36, 0.45)');
    warmGlow.addColorStop(0.45, 'rgba(37, 99, 235, 0.32)');
    warmGlow.addColorStop(1, 'rgba(4, 18, 54, 0)');
    ctx.fillStyle = warmGlow;
    ctx.fillRect(0, 0, W * 0.45, H);

    const blueGlow = ctx.createRadialGradient(W * 0.54, H * 0.42, 10, W * 0.54, H * 0.45, W * 0.36);
    blueGlow.addColorStop(0, 'rgba(37, 99, 235, 0.52)');
    blueGlow.addColorStop(1, 'rgba(4, 18, 54, 0)');
    ctx.fillStyle = blueGlow;
    ctx.fillRect(W * 0.2, 0, W * 0.7, H);

    // Subtle highway perspective lines on left
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.35)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, H * 0.8);
    ctx.lineTo(W * 0.32, H * 0.88);
    ctx.stroke();

    // Stylized Heavy Semi-Truck on the Left (crisp modern vector illustration)
    ctx.save();
    ctx.translate(48, 22);
    // Trailer cargo box
    const trailerGrad = ctx.createLinearGradient(0, 20, 180, 200);
    trailerGrad.addColorStop(0, '#e2e8f0');
    trailerGrad.addColorStop(0.6, '#94a3b8');
    trailerGrad.addColorStop(1, '#475569');
    ctx.fillStyle = trailerGrad;
    ctx.beginPath();
    ctx.moveTo(0, 56);
    ctx.lineTo(186, 12);
    ctx.lineTo(186, 196);
    ctx.lineTo(0, 196);
    ctx.closePath();
    ctx.fill();

    // Cab front body
    const cabGrad = ctx.createLinearGradient(180, 10, 390, 230);
    cabGrad.addColorStop(0, '#f8fafc');
    cabGrad.addColorStop(0.5, '#cbd5e1');
    cabGrad.addColorStop(1, '#64748b');
    ctx.fillStyle = cabGrad;
    ctx.beginPath();
    ctx.moveTo(192, 22);
    ctx.quadraticCurveTo(265, 2, 354, 20);
    ctx.lineTo(378, 122);
    ctx.lineTo(382, 214);
    ctx.lineTo(222, 228);
    ctx.lineTo(184, 198);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Panoramic dark windshield
    const glassGrad = ctx.createLinearGradient(225, 36, 355, 118);
    glassGrad.addColorStop(0, '#0f172a');
    glassGrad.addColorStop(0.6, '#1e3a8a');
    glassGrad.addColorStop(1, '#020617');
    ctx.fillStyle = glassGrad;
    ctx.beginPath();
    ctx.moveTo(226, 46);
    ctx.quadraticCurveTo(290, 32, 352, 46);
    ctx.lineTo(364, 108);
    ctx.lineTo(216, 106);
    ctx.closePath();
    ctx.fill();

    // Heavy front radiator grille
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.roundRect?.(232, 122, 134, 62, 10);
    if (!ctx.roundRect) ctx.rect(232, 122, 134, 62);
    ctx.fill();

    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 3;
    for (let i = 0; i < 4; i++) {
      const gy = 134 + i * 13;
      ctx.beginPath();
      ctx.moveTo(244, gy);
      ctx.lineTo(354, gy);
      ctx.stroke();
    }

    // Glowing headlights
    ctx.fillStyle = '#fef08a';
    ctx.shadowColor = '#fde047';
    ctx.shadowBlur = 16;
    ctx.fillRect(222, 186, 32, 14);
    ctx.fillRect(342, 184, 30, 14);
    ctx.shadowBlur = 0;

    // Front wheel
    ctx.fillStyle = '#090d16';
    ctx.beginPath();
    ctx.ellipse(202, 212, 22, 34, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.ellipse(202, 212, 10, 18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Stylized Blue Brazil Map Silhouette + 4 Golden Location Pins on the Right
    ctx.save();
    ctx.translate(1242, 16);
    ctx.beginPath();
    ctx.moveTo(98, 12);
    ctx.lineTo(156, 20);
    ctx.lineTo(192, 48);
    ctx.lineTo(256, 62);
    ctx.lineTo(318, 86);
    ctx.lineTo(336, 126);
    ctx.lineTo(308, 174);
    ctx.lineTo(252, 214);
    ctx.lineTo(214, 256);
    ctx.lineTo(180, 272);
    ctx.lineTo(154, 232);
    ctx.lineTo(144, 186);
    ctx.lineTo(96, 162);
    ctx.lineTo(42, 142);
    ctx.lineTo(14, 108);
    ctx.lineTo(34, 62);
    ctx.lineTo(74, 42);
    ctx.closePath();

    const mapGrad = ctx.createLinearGradient(20, 10, 320, 260);
    mapGrad.addColorStop(0, '#0c2d6b');
    mapGrad.addColorStop(1, '#1d4ed8');
    ctx.fillStyle = mapGrad;
    ctx.fill();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 4;
    ctx.stroke();

    // 4 Golden Location Pins across Brazil
    const pins = [
      { x: 96, y: 84 },
      { x: 170, y: 112 },
      { x: 236, y: 74 },
      { x: 294, y: 102 },
      { x: 232, y: 178 },
    ];
    for (const pin of pins) {
      ctx.save();
      ctx.translate(pin.x, pin.y);
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = '#040b1a';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, -14, 13, Math.PI * 0.82, Math.PI * 0.18, false);
      ctx.lineTo(0, 10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#040b1a';
      ctx.beginPath();
      ctx.arc(0, -14, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    ctx.restore(); // end navy clip

    const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
    releaseCanvasMemory(canvas);
    return dataUrl;
  } catch {
    return null;
  }
}

/**
 * Renders the bottom diagonal navy + sweeping gold wave footer banner (200 DPI).
 */
function renderFooterPlateDataUrl(): string | null {
  if (typeof document === 'undefined') return null;
  try {
    const W = 1654;
    const H = 200; // ~25.4 mm @ 200 DPI
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      releaseCanvasMemory(canvas);
      return null;
    }

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);

    // Sweeping gold upper ribbon
    const goldGrad = ctx.createLinearGradient(0, 0, W, H);
    goldGrad.addColorStop(0, '#facc15');
    goldGrad.addColorStop(0.55, '#fde047');
    goldGrad.addColorStop(1, '#eab308');
    ctx.beginPath();
    ctx.moveTo(0, 32);
    ctx.quadraticCurveTo(W * 0.55, 22, W, 6);
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.fillStyle = goldGrad;
    ctx.fill();

    // Main deep navy angled bar
    const navyGrad = ctx.createLinearGradient(0, 20, W, H);
    navyGrad.addColorStop(0, '#02091b');
    navyGrad.addColorStop(0.55, '#071b47');
    navyGrad.addColorStop(1, '#030c22');
    ctx.beginPath();
    ctx.moveTo(0, 62);
    ctx.quadraticCurveTo(W * 0.56, 36, W, 24);
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.fillStyle = navyGrad;
    ctx.fill();

    // Subtle bottom gold accent swoop on right
    ctx.beginPath();
    ctx.moveTo(W * 0.44, H);
    ctx.quadraticCurveTo(W * 0.72, H * 0.78, W, H * 0.72);
    ctx.lineTo(W, H);
    ctx.closePath();
    ctx.fillStyle = 'rgba(250, 204, 21, 0.25)';
    ctx.fill();

    // White outline truck cab icon on right-center + vertical gold divider
    ctx.save();
    ctx.translate(1055, 58);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4.2;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(14, 48);
    ctx.quadraticCurveTo(22, 12, 82, 6);
    ctx.lineTo(132, 14);
    ctx.lineTo(138, 86);
    ctx.lineTo(94, 106);
    ctx.lineTo(16, 114);
    ctx.closePath();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(86, 8);
    ctx.lineTo(94, 105);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(26, 46);
    ctx.lineTo(32, 24);
    ctx.lineTo(80, 20);
    ctx.lineTo(84, 44);
    ctx.closePath();
    ctx.stroke();

    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(32, 62 + i * 12);
      ctx.lineTo(78, 58 + i * 12);
      ctx.stroke();
    }
    ctx.restore();

    // Vertical gold separator bar
    ctx.fillStyle = '#facc15';
    ctx.fillRect(1238, 66, 6, 102);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
    releaseCanvasMemory(canvas);
    return dataUrl;
  } catch {
    return null;
  }
}

export interface BuiltIntermediationAuthPdf {
  doc: JsPDFType;
  filename: string;
  pageCount: number;
  isSiteFontEmbedded: boolean;
}

/**
 * Generates the A4 Portrait "Autorização de Divulgação e Intermediação de Veículo" PDF
 * matching the official Caminhões em Oferta Azul & Ouro visual identity.
 * Supports both pre-filled digital data and clean blank printable fields, with zero internal ad IDs.
 */
export async function buildIntermediationAuthPdfDoc(
  rawData: IntermediationAuthData
): Promise<BuiltIntermediationAuthPdf> {
  const { jsPDF } = await import('jspdf');
  const data = normalizeIntermediationAuthForPdf(rawData);
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
  const { displayFont, bodyFont, isSiteFontEmbedded } = await registerDatasheetFonts(doc, 'site');

  const pageW = 210;
  const pageH = 297;
  const margin = 8;
  const contentW = pageW - margin * 2; // 194 mm
  const safe = (v?: string | null) => sanitizePdfText(v);

  // Clean white page base
  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, pageW, pageH, 'F');

  // ============================================================================
  // 1. TOP HEADER BANNER (200 DPI Canvas plate or clean vector fallback)
  // ============================================================================
  const headerH = 36.5;
  const headerPlate = renderHeaderPlateDataUrl();
  if (headerPlate) {
    doc.addImage(headerPlate, 'JPEG', 0, 0, pageW, headerH);
  } else {
    doc.setFillColor(...NAVY_DARK);
    doc.rect(0, 0, pageW, headerH - 2, 'F');
    doc.setFillColor(...GOLD_BRIGHT);
    doc.rect(0, headerH - 2, pageW, 2, 'F');
    drawPdfIcon(doc, 'truckFront', 12, 7, 21, WHITE);
    drawPdfIcon(doc, 'mapPin', pageW - 28, 8, 14, GOLD_BRIGHT);
  }

  // Masthead typography overlay (selectable embedded Outfit fonts)
  doc.setFont(displayFont, 'bold');
  doc.setFontSize(21.5);
  doc.setTextColor(...WHITE);
  doc.text('CAMINHÕES', 105, 13.0, { align: 'center' });

  doc.setFont(displayFont, 'bold');
  doc.setFontSize(22.5);
  doc.setTextColor(...GOLD_BRIGHT);
  doc.text('EM OFERTA', 105, 23.6, { align: 'center' });

  doc.setFont(displayFont, 'bold');
  doc.setFontSize(7.6);
  doc.setTextColor(226, 232, 240);
  doc.text('COMPRAR  -  VENDER  -  INTERMEDIAR', 105, 29.8, { align: 'center' });

  // ============================================================================
  // 2. TITLE CAPSULE WITH HANDSHAKE CIRCLE BADGE
  // ============================================================================
  let y = 38.2;
  const pillH = 19.6;
  const badgeR = 11.0;
  const badgeCx = margin + badgeR + 0.5;
  const badgeCy = y + pillH / 2;

  // Main navy rounded banner with gold outline
  doc.setFillColor(...NAVY_DARK);
  doc.setDrawColor(...GOLD_BRIGHT);
  doc.setLineWidth(0.75);
  doc.roundedRect(margin + 6, y, contentW - 6, pillH, 4.5, 4.5, 'FD');

  // Handshake circular emblem overlapping left side
  doc.setFillColor(...NAVY_MID);
  doc.setDrawColor(...GOLD_BRIGHT);
  doc.setLineWidth(0.9);
  doc.circle(badgeCx, badgeCy, badgeR, 'FD');
  drawPdfIcon(doc, 'handshake', badgeCx - 6.4, badgeCy - 6.2, 12.8, WHITE);

  // Vertical gold divider inside title banner
  doc.setDrawColor(...GOLD_BRIGHT);
  doc.setLineWidth(0.75);
  doc.line(badgeCx + badgeR + 4.5, y + 3.2, badgeCx + badgeR + 4.5, y + pillH - 3.2);

  // Stacked white & gold main title
  const titleCenterX = badgeCx + badgeR + 4.5 + (pageW - margin - (badgeCx + badgeR + 4.5)) / 2;
  doc.setFont(displayFont, 'bold');
  doc.setFontSize(15.2);
  doc.setTextColor(...WHITE);
  doc.text('AUTORIZAÇÃO DE DIVULGAÇÃO', titleCenterX, y + 8.4, { align: 'center' });

  doc.setFont(displayFont, 'bold');
  doc.setFontSize(15.5);
  doc.setTextColor(...GOLD_BRIGHT);
  doc.text('E INTERMEDIAÇÃO DE VEÍCULO', titleCenterX, y + 15.8, { align: 'center' });

  // ============================================================================
  // 3. INTRODUCTORY CLAUSE
  // ============================================================================
  y += pillH + 4.6;
  const empresaDisplay = safe(data.empresaIntermediadora) || 'Caminhões em Oferta';
  const introText = `Pelo presente instrumento, o proprietário do veículo abaixo qualificado autoriza a ${empresaDisplay} a divulgar e intermediar a venda do referido veículo, nos termos e condições estabelecidos neste documento.`;
  doc.setFont(bodyFont, 'normal');
  doc.setFontSize(8.6);
  doc.setTextColor(...INK_DARK);
  const introLines = doc.splitTextToSize(introText, contentW);
  doc.text(introLines, margin, y);
  y += introLines.length * 3.9 + 2.2;

  // Helpers for section bars, labeled form boxes, and checkboxes
  const drawFormSectionBar = (
    title: string,
    icon: Parameters<typeof drawPdfIcon>[1],
    barY: number
  ): number => {
    const barH = 7.0;
    doc.setFillColor(...NAVY_MID);
    doc.roundedRect(margin, barY, contentW, barH, 1.8, 1.8, 'F');
    drawPdfIcon(doc, icon, margin + 2.6, barY + 1.25, 4.5, GOLD_BRIGHT);
    doc.setFont(displayFont, 'bold');
    doc.setFontSize(9.2);
    doc.setTextColor(...WHITE);
    doc.text(title, margin + 9.4, barY + 4.9);
    return barY + barH + 2.1;
  };

  const drawLabeledBox = (
    label: string,
    value: string,
    x: number,
    rowY: number,
    totalW: number,
    labelW: number,
    prefix?: string
  ) => {
    const boxH = 5.9;
    doc.setFont(bodyFont, 'bold');
    doc.setFontSize(8.0);
    doc.setTextColor(...INK_DARK);
    doc.text(label, x, rowY + 4.1);

    const bx = x + labelW;
    const bw = Math.max(12, totalW - labelW);
    doc.setFillColor(...FIELD_BG);
    doc.setDrawColor(...FIELD_BORDER);
    doc.setLineWidth(0.28);
    doc.roundedRect(bx, rowY, bw, boxH, 1.3, 1.3, 'FD');

    let textStartX = bx + 2.2;
    if (prefix) {
      doc.setFont(bodyFont, 'bold');
      doc.setFontSize(8.0);
      doc.setTextColor(...INK_DARK);
      doc.text(prefix, bx + 2.2, rowY + 4.1);
      textStartX = bx + 2.2 + doc.getTextWidth(prefix) + 1.4;
    }

    const cleanVal = safe(value);
    if (cleanVal) {
      doc.setFont(bodyFont, 'normal');
      doc.setFontSize(8.1);
      doc.setTextColor(...INK_DARK);
      const maxValW = Math.max(8, bx + bw - textStartX - 2);
      const fitted = doc.splitTextToSize(cleanVal, maxValW)[0] || cleanVal;
      doc.text(fitted, textStartX, rowY + 4.1);
    }
  };

  const drawCheckbox = (x: number, boxY: number, checked: boolean, label: string): number => {
    const sz = 4.4;
    doc.setFillColor(...FIELD_BG);
    doc.setDrawColor(...FIELD_BORDER);
    doc.setLineWidth(0.32);
    doc.roundedRect(x, boxY, sz, sz, 0.9, 0.9, 'FD');
    if (checked) {
      drawPdfIcon(doc, 'check', x + 0.65, boxY + 0.65, sz - 1.3, NAVY_DARK);
    }
    doc.setFont(bodyFont, 'bold');
    doc.setFontSize(8.0);
    doc.setTextColor(...INK_DARK);
    doc.text(label, x + sz + 1.8, boxY + 3.4);
    return x + sz + 1.8 + doc.getTextWidth(label) + 4.5;
  };

  const rowStep = 7.3;

  // ============================================================================
  // 4. DADOS DO PROPRIETÁRIO
  // ============================================================================
  y = drawFormSectionBar('DADOS DO PROPRIETÁRIO', 'user', y);

  drawLabeledBox('Nome Completo:', data.proprietarioNome, margin, y, 118, 25.5);
  drawLabeledBox('CPF/CNPJ:', data.proprietarioCpfCnpj, margin + 121, y, contentW - 121, 18.5);
  y += rowStep;

  drawLabeledBox('RG / CNH:', data.proprietarioRgCnh, margin, y, 96, 18.5);
  drawLabeledBox('Telefone:', data.proprietarioTelefone, margin + 99, y, contentW - 99, 17);
  y += rowStep;

  drawLabeledBox('Endereço:', data.proprietarioEndereco, margin, y, contentW, 18.5);
  y += rowStep + 1.7;

  // ============================================================================
  // 5. DADOS DO VEÍCULO
  // ============================================================================
  y = drawFormSectionBar('DADOS DO VEÍCULO', 'truck', y);

  const col3W = (contentW - 6) / 3;
  drawLabeledBox('Marca:', data.marca, margin, y, col3W, 13.5);
  drawLabeledBox('Modelo:', data.modelo, margin + col3W + 3, y, col3W, 15.5);
  drawLabeledBox('Ano:', data.ano, margin + (col3W + 3) * 2, y, col3W, 10.5);
  y += rowStep;

  drawLabeledBox('Placa:', data.placa, margin, y, col3W, 13.5);
  drawLabeledBox('Chassi:', data.chassi, margin + col3W + 3, y, col3W, 15.5);
  drawLabeledBox('RENAVAM:', data.renavam, margin + (col3W + 3) * 2, y, col3W, 19.5);
  y += rowStep;

  drawLabeledBox('Eixos:', data.eixos, margin, y, col3W, 13.5);
  drawLabeledBox('Implemento:', data.implemento, margin + col3W + 3, y, col3W, 21.5);
  drawLabeledBox('Configuração:', data.configuracao, margin + (col3W + 3) * 2, y, col3W, 23.5);
  y += rowStep;

  drawLabeledBox('Acessórios:', data.acessorios, margin, y, contentW, 20.5);
  y += rowStep + 1.7;

  // ============================================================================
  // 6. VALORES
  // ============================================================================
  y = drawFormSectionBar('VALORES', 'creditCard', y);

  const valCol1 = 62;
  const valCol2 = 69;
  const valCol3 = contentW - valCol1 - valCol2 - 4;
  drawLabeledBox(
    'Valor Anunciado:',
    formatMoneyInputDisplay(data.valorAnunciado),
    margin,
    y,
    valCol1,
    27,
    'R$'
  );
  drawLabeledBox(
    'Valor Mínimo Autorizado:',
    formatMoneyInputDisplay(data.valorMinimoAutorizado),
    margin + valCol1 + 2,
    y,
    valCol2,
    38.5,
    'R$'
  );
  const isComissaoNumeric = /^\s*[\d.,]+\s*$/.test(data.comissaoTexto || '');
  drawLabeledBox(
    'Comissão:',
    data.comissaoTexto,
    margin + valCol1 + valCol2 + 4,
    y,
    valCol3,
    18.5,
    isComissaoNumeric || !data.comissaoTexto.trim() ? 'R$' : undefined
  );
  y += rowStep + 1.7;

  // ============================================================================
  // 7. CONDIÇÕES DA AUTORIZAÇÃO
  // ============================================================================
  y = drawFormSectionBar('CONDIÇÕES DA AUTORIZAÇÃO', 'star', y);

  let cx = margin;
  cx = drawCheckbox(cx, y + 0.7, data.exclusividade === 'exclusiva', 'Exclusiva');
  cx = drawCheckbox(cx + 3, y + 0.7, data.exclusividade === 'nao_exclusiva', 'Não Exclusiva');

  // Vertical separator before Prazo
  doc.setDrawColor(...NAVY_MID);
  doc.setLineWidth(0.45);
  doc.line(cx + 2, y + 0.2, cx + 2, y + 5.6);

  const prazoLabelX = cx + 6;
  doc.setFont(bodyFont, 'bold');
  doc.setFontSize(8.0);
  doc.setTextColor(...INK_DARK);
  doc.text('Prazo de Autorização:', prazoLabelX, y + 4.1);

  const prazoBoxX = prazoLabelX + 35;
  const prazoBoxW = Math.max(38, pageW - margin - prazoBoxX);
  doc.setFillColor(...FIELD_BG);
  doc.setDrawColor(...FIELD_BORDER);
  doc.setLineWidth(0.28);
  doc.roundedRect(prazoBoxX, y, prazoBoxW, 5.9, 1.3, 1.3, 'FD');

  const prazoParts = formatIsoDateToBrParts(data.prazoAutorizacao);
  doc.setFont(bodyFont, prazoParts ? 'bold' : 'normal');
  doc.setFontSize(8.1);
  doc.setTextColor(...INK_DARK);
  doc.text(
    prazoParts ? `${prazoParts.dd}  /  ${prazoParts.mm}  /  ${prazoParts.yyyy}` : '____  /  ____  /  ________',
    prazoBoxX + prazoBoxW / 2,
    y + 4.1,
    { align: 'center' }
  );

  y += rowStep;

  // Canais de divulgação row
  doc.setFont(bodyFont, 'bold');
  doc.setFontSize(8.0);
  doc.setTextColor(...INK_DARK);
  doc.text('Canais de Divulgação:', margin, y + 4.1);

  let chX = margin + 35.5;
  chX = drawCheckbox(chX, y + 0.7, data.canais.site, 'Site');
  chX = drawCheckbox(chX, y + 0.7, data.canais.redesSociais, 'Redes Sociais');
  chX = drawCheckbox(chX, y + 0.7, data.canais.whatsapp, 'WhatsApp');
  chX = drawCheckbox(chX, y + 0.7, data.canais.outros, 'Outros:');

  const otherBoxX = chX - 2.5;
  const otherBoxW = Math.max(24, pageW - margin - otherBoxX);
  doc.setFillColor(...FIELD_BG);
  doc.setDrawColor(...FIELD_BORDER);
  doc.setLineWidth(0.28);
  doc.roundedRect(otherBoxX, y, otherBoxW, 5.9, 1.3, 1.3, 'FD');
  if (data.canais.outrosTexto.trim()) {
    doc.setFont(bodyFont, 'normal');
    doc.setFontSize(7.9);
    doc.setTextColor(...INK_DARK);
    const otherTxt = doc.splitTextToSize(safe(data.canais.outrosTexto), otherBoxW - 3.5)[0] || '';
    doc.text(otherTxt, otherBoxX + 1.8, y + 4.1);
  }

  y += rowStep + 1.7;

  // ============================================================================
  // 8. DECLARAÇÕES
  // ============================================================================
  y = drawFormSectionBar('DECLARAÇÕES', 'info', y);

  const decl1 = `O proprietário declara ser o legítimo dono do veículo, autorizando sua divulgação e intermediação, ciente de que a ${empresaDisplay} atuará como intermediadora, sem assumir a posse do bem.`;
  const decl2 = data.pendenciasConhecidas.trim()
    ? `Declara ainda ciência de eventuais pendências, multas, débitos ou restrições informadas: ${safe(data.pendenciasConhecidas)}.`
    : 'Declara ainda estar ciente de eventuais pendências, multas, débitos ou restrições que possam existir sobre o veículo.';

  doc.setFont(bodyFont, 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(...INK_DARK);
  const d1Lines = doc.splitTextToSize(decl1, contentW);
  doc.text(d1Lines, margin, y + 3.0);
  y += d1Lines.length * 3.8 + 1.5;

  const d2Lines = doc.splitTextToSize(decl2, contentW).slice(0, 2);
  doc.text(d2Lines, margin, y + 2.6);
  y += d2Lines.length * 3.8 + 2.8;

  // ============================================================================
  // 9. ASSINATURAS & LOCAL/DATA
  // ============================================================================
  y = drawFormSectionBar('ASSINATURAS', 'fileText', y);

  const sigGap = 4.5;
  const sigW = (contentW - sigGap) / 2;
  const sigH = 19.0;

  // Left box: Proprietário
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(...FIELD_BORDER);
  doc.setLineWidth(0.32);
  doc.roundedRect(margin, y, sigW, sigH, 2.2, 2.2, 'FD');

  doc.setDrawColor(71, 85, 105);
  doc.setLineWidth(0.3);
  doc.line(margin + 9, y + 8.3, margin + sigW - 9, y + 8.3);

  doc.setFont(bodyFont, 'bold');
  doc.setFontSize(7.6);
  doc.setTextColor(...INK_DARK);
  doc.text('Assinatura do Proprietário', margin + sigW / 2, y + 12.3, { align: 'center' });

  doc.setFont(bodyFont, 'bold');
  doc.setFontSize(7.5);
  doc.text('Nome:', margin + 10, y + 16.8);
  if (data.proprietarioNome.trim()) {
    doc.setFont(bodyFont, 'normal');
    const ownerSig = doc.splitTextToSize(safe(data.proprietarioNome), sigW - 30)[0] || '';
    doc.text(ownerSig, margin + 21, y + 16.8);
  }
  doc.line(margin + 20.5, y + 17.4, margin + sigW - 10, y + 17.4);

  // Right box: Empresa / Intermediadora
  const rightSigX = margin + sigW + sigGap;
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(...FIELD_BORDER);
  doc.setLineWidth(0.32);
  doc.roundedRect(rightSigX, y, sigW, sigH, 2.2, 2.2, 'FD');

  doc.setDrawColor(71, 85, 105);
  doc.setLineWidth(0.3);
  doc.line(rightSigX + 9, y + 8.3, rightSigX + sigW - 9, y + 8.3);

  doc.setFont(bodyFont, 'bold');
  doc.setFontSize(7.6);
  doc.setTextColor(...INK_DARK);
  doc.text('Assinatura da Empresa / Intermediadora', rightSigX + sigW / 2, y + 12.3, {
    align: 'center',
  });
  doc.setFont(displayFont, 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...NAVY_DARK);
  doc.text(
    doc.splitTextToSize(empresaDisplay, sigW - 14)[0] || empresaDisplay,
    rightSigX + sigW / 2,
    y + 16.8,
    { align: 'center' }
  );

  y += sigH + 5.8;

  // Local + Data row
  doc.setFont(bodyFont, 'bold');
  doc.setFontSize(8.4);
  doc.setTextColor(...INK_DARK);
  doc.text('Local:', margin, y);
  if (data.localAssinatura.trim()) {
    doc.setFont(bodyFont, 'normal');
    doc.text(safe(data.localAssinatura), margin + 12.5, y - 0.3);
  }
  doc.setDrawColor(71, 85, 105);
  doc.setLineWidth(0.3);
  doc.line(margin + 11.5, y + 0.8, margin + 68, y + 0.8);

  const dateX = margin + 78;
  doc.setFont(bodyFont, 'bold');
  doc.text('Data:', dateX, y);
  const dateParts = formatIsoDateToBrParts(data.dataAssinatura);
  if (dateParts) {
    doc.setFont(bodyFont, 'normal');
    doc.text(`${dateParts.dd}   /   ${dateParts.mm}   /   ${dateParts.yyyy}`, dateX + 13, y);
  } else {
    doc.line(dateX + 11, y + 0.8, dateX + 21, y + 0.8);
    doc.text('/', dateX + 22.5, y);
    doc.line(dateX + 25, y + 0.8, dateX + 35, y + 0.8);
    doc.text('/', dateX + 36.5, y);
    doc.line(dateX + 39, y + 0.8, dateX + 53, y + 0.8);
  }

  // ============================================================================
  // 10. BOTTOM WAVE FOOTER BANNER
  // ============================================================================
  const footerH = 25.4;
  const footerY = pageH - footerH;
  const footerPlate = renderFooterPlateDataUrl();
  if (footerPlate) {
    doc.addImage(footerPlate, 'JPEG', 0, footerY, pageW, footerH);
  } else {
    doc.setFillColor(...GOLD_BRIGHT);
    doc.rect(0, footerY, pageW, 2.2, 'F');
    doc.setFillColor(...NAVY_DARK);
    doc.rect(0, footerY + 2.2, pageW, footerH - 2.2, 'F');
    drawPdfIcon(doc, 'truckFront', 134, footerY + 6, 15, WHITE);
  }

  // Footer headline left: "SEU VEÍCULO EM BOAS MÃOS!"
  doc.setFont(displayFont, 'bold');
  doc.setFontSize(14.8);
  doc.setTextColor(...WHITE);
  const fPrefix = 'SEU VEÍCULO EM ';
  doc.text(fPrefix, 14, footerY + 17.6);
  const fPrefixW = doc.getTextWidth(fPrefix);
  doc.setTextColor(...GOLD_BRIGHT);
  doc.text('BOAS MÃOS!', 14 + fPrefixW, footerY + 17.6);

  // Footer brand right: CAMINHÕES / EM OFERTA
  doc.setFont(displayFont, 'bold');
  doc.setFontSize(13.2);
  doc.setTextColor(...WHITE);
  doc.text('CAMINHÕES', 162, footerY + 13.8);
  doc.setTextColor(...GOLD_BRIGHT);
  doc.text('EM OFERTA', 162, footerY + 20.6);

  return {
    doc,
    filename: buildIntermediationAuthFilename(data),
    pageCount: doc.getNumberOfPages(),
    isSiteFontEmbedded,
  };
}

export async function generateIntermediationAuthPdf(
  data: IntermediationAuthData
): Promise<string> {
  const built = await buildIntermediationAuthPdfDoc(data);
  built.doc.save(built.filename);
  return built.filename;
}
