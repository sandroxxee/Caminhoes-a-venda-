import type { jsPDF as JsPDFType } from 'jspdf';
import { inteiroPorExtenso } from './bankValuation';
import { sanitizePdfText } from './truckDatasheet';
import { drawSiteBrandLogo, drawSiteHorizonRule, type RgbColor } from './pdfDatasheetTheme';

const NAVY_HEADER: RgbColor = [10, 22, 51];
const NAVY_SUBHEADER: RgbColor = [20, 38, 78];
const GOLD_TEXT: RgbColor = [250, 204, 21];
const SLATE_900: RgbColor = [15, 23, 42];
const SLATE_600: RgbColor = [71, 85, 105];
const SLATE_LIGHT: RgbColor = [203, 213, 225];
const SLATE_BORDER: RgbColor = [221, 228, 238];
const ZEBRA_SOFT: RgbColor = [246, 248, 252];
const WHITE: RgbColor = [255, 255, 255];

/**
 * Sanitizes a user-supplied string for PDF rendering and applies a fallback
 * (such as a signature/print blank line) when empty.
 */
export function sanitizePdfField(
  raw?: string | null,
  fallback = ''
): string {
  const clean = sanitizePdfText(raw);
  return clean || fallback;
}

/**
 * Converts a non-negative integer (e.g. transfer deadline in days) to formal PT-BR words.
 */
export function formatIntegerInWordsPtBr(value: number): string {
  const safe = Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0;
  return inteiroPorExtenso(safe);
}

/**
 * Formats a percentage value with clean PT-BR words (e.g. 10 -> "10% (dez por cento)",
 * 2.5 -> "2,5% (dois vírgula cinco por cento)").
 */
export function formatPercentWithWordsPtBr(percent: number): string {
  const safe = Number.isFinite(percent) ? Math.max(0, Math.round(percent * 100) / 100) : 0;
  const inteiro = Math.floor(safe);
  const decimal = Math.round((safe - inteiro) * 100);

  if (decimal === 0) {
    return `${inteiro}% (${inteiroPorExtenso(inteiro)} por cento)`;
  }

  const formattedNumber = String(safe).replace('.', ',');
  const decimalNormalized = decimal % 10 === 0 ? decimal / 10 : decimal;
  return `${formattedNumber}% (${inteiroPorExtenso(inteiro)} vírgula ${inteiroPorExtenso(
    decimalNormalized
  )} por cento)`;
}

/**
 * Clean PT-BR singular/plural helper for PDF labels (e.g., "1 dia" vs "30 dias").
 */
export function pluralizePtBr(count: number, singular: string, plural: string): string {
  return Math.abs(count) === 1 ? singular : plural;
}

/**
 * Computes wrapped text lines and required box height in millimeters so boxed
 * content never overflows or overlaps divider lines in jsPDF.
 */
export function measurePdfTextBlock(
  doc: JsPDFType,
  text: string,
  maxWidthMm: number,
  options: {
    fontFamily: string;
    fontStyle?: 'normal' | 'bold' | 'italic';
    fontSize: number;
    lineHeightMm: number;
    maxLines?: number;
  }
): { lines: string[]; heightMm: number } {
  doc.setFont(options.fontFamily, options.fontStyle ?? 'normal');
  doc.setFontSize(options.fontSize);
  const clean = sanitizePdfText(text);
  if (!clean) {
    return { lines: [], heightMm: 0 };
  }
  const split = doc.splitTextToSize(clean, Math.max(10, maxWidthMm)) as string[];
  const lines =
    typeof options.maxLines === 'number' && options.maxLines > 0
      ? split.slice(0, options.maxLines)
      : split;
  return {
    lines,
    heightMm: lines.length * options.lineHeightMm,
  };
}

export interface ContinuationHeaderOptions {
  documentLabel: string;
  documentCode: string;
  subtitle?: string;
  displayFont: string;
  bodyFont: string;
  marginMm?: number;
}

/**
 * Draws a compact, consistent institutional running header on pages 2+ of multi-page
 * formal PDFs (Carta Bancária, Recibo, Contrato, Proposta Executiva) and returns the next safe Y coordinate.
 */
export function drawContinuationRunningHeader(
  doc: JsPDFType,
  options: ContinuationHeaderOptions
): number {
  const pageW = doc.internal.pageSize.getWidth();
  const margin = options.marginMm ?? 14;
  const headerH = 15.5;

  doc.setFillColor(...NAVY_HEADER);
  doc.rect(0, 0, pageW, headerH, 'F');
  drawSiteHorizonRule(doc, 0, headerH, pageW, 0.9);

  drawSiteBrandLogo(doc, margin, 3.2, 8.8);

  const textX = margin + 11.5;
  doc.setFont(options.displayFont, 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...WHITE);
  doc.text(sanitizePdfText(options.documentLabel), textX, 7.2);

  if (options.subtitle) {
    doc.setFont(options.bodyFont, 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(...SLATE_LIGHT);
    const subLines = doc.splitTextToSize(
      sanitizePdfText(options.subtitle),
      pageW - margin * 2 - 58
    ) as string[];
    doc.text(subLines[0] || '', textX, 11.8);
  }

  doc.setFont(options.displayFont, 'bold');
  doc.setFontSize(7.4);
  doc.setTextColor(...GOLD_TEXT);
  doc.text(sanitizePdfText(options.documentCode), pageW - margin, 7.6, { align: 'right' });

  doc.setFont(options.bodyFont, 'normal');
  doc.setFontSize(6.6);
  doc.setTextColor(...SLATE_LIGHT);
  doc.text('Continuação do documento', pageW - margin, 11.8, { align: 'right' });

  return headerH + 6.5;
}

export interface EnsurePdfSpaceOptions {
  footerReserveMm?: number;
  continuationHeader?: ContinuationHeaderOptions;
  topMarginFallbackMm?: number;
}

/**
 * Smart pagination guard: checks whether `requiredHeightMm` fits before the bottom
 * footer safe zone. When it does not fit, adds a new page, renders the institutional
 * continuation header (if provided), and returns the new top Y coordinate.
 */
export function ensurePdfSpace(
  doc: JsPDFType,
  currentY: number,
  requiredHeightMm: number,
  options: EnsurePdfSpaceOptions = {}
): { y: number; pageAdded: boolean } {
  const pageH = doc.internal.pageSize.getHeight();
  const footerReserve = options.footerReserveMm ?? 20;

  if (currentY + requiredHeightMm <= pageH - footerReserve) {
    return { y: currentY, pageAdded: false };
  }

  doc.addPage();
  const nextY = options.continuationHeader
    ? drawContinuationRunningHeader(doc, options.continuationHeader)
    : options.topMarginFallbackMm ?? 18;
  return { y: nextY, pageAdded: true };
}

export interface ExecutiveTableColumn {
  label: string;
  widthFraction: number;
  align?: 'left' | 'center' | 'right';
}

export type ExecutiveTableCellInput =
  | string
  | {
      text: string;
      bold?: boolean;
      color?: RgbColor;
      align?: 'left' | 'center' | 'right';
    };

export interface ExecutiveTableOptions {
  startY: number;
  marginMm: number;
  contentWidthMm: number;
  displayFont: string;
  bodyFont: string;
  title?: string;
  columns: ExecutiveTableColumn[];
  rows: ExecutiveTableCellInput[][];
  showColumnHeaders?: boolean;
  fontSize?: number;
  lineHeightMm?: number;
  paddingXMm?: number;
  paddingYMm?: number;
  verticalGrid?: boolean;
  headerFill?: RgbColor;
  subHeaderFill?: RgbColor;
  zebraFill?: RgbColor;
  borderColor?: RgbColor;
  footerReserveMm?: number;
  continuationHeader?: ContinuationHeaderOptions;
}

interface NormalizedTableCell {
  text: string;
  bold: boolean;
  color: RgbColor;
  align: 'left' | 'center' | 'right';
}

function normalizeTableCell(
  cell: ExecutiveTableCellInput | undefined,
  colAlign: 'left' | 'center' | 'right'
): NormalizedTableCell {
  if (typeof cell === 'string' || cell == null) {
    return {
      text: sanitizePdfText(cell ?? ''),
      bold: false,
      color: SLATE_900,
      align: colAlign,
    };
  }
  return {
    text: sanitizePdfText(cell.text),
    bold: Boolean(cell.bold),
    color: cell.color ?? SLATE_900,
    align: cell.align ?? colAlign,
  };
}

/**
 * Draws a clean Swiss-executive PDF table with:
 * - Optional dark-navy title header bar
 * - Optional crisp sub-header column bar
 * - Subtle horizontal hairlines + soft alternating zebra rows
 * - Automatic per-cell text wrapping and dynamic row heights
 * - Smart pagination that never splits a row across pages and automatically
 *   repeats table headers with "(continuação)" on subsequent pages.
 */
export function drawExecutiveTable(
  doc: JsPDFType,
  options: ExecutiveTableOptions
): { y: number; pagesAdded: number } {
  const {
    marginMm,
    contentWidthMm,
    displayFont,
    bodyFont,
    columns,
    rows,
    title,
    showColumnHeaders = true,
    fontSize = 7.7,
    lineHeightMm = 3.7,
    paddingXMm = 2.6,
    paddingYMm = 2.0,
    verticalGrid = false,
    headerFill = NAVY_HEADER,
    subHeaderFill = NAVY_SUBHEADER,
    zebraFill = ZEBRA_SOFT,
    borderColor = SLATE_BORDER,
    footerReserveMm = 20,
    continuationHeader,
  } = options;

  if (columns.length === 0) {
    return { y: options.startY, pagesAdded: 0 };
  }

  const totalFraction = columns.reduce((acc, c) => acc + Math.max(0.01, c.widthFraction), 0);
  const colWidths = columns.map((c) => (Math.max(0.01, c.widthFraction) / totalFraction) * contentWidthMm);
  const colStarts: number[] = [];
  let cursorX = marginMm;
  for (const w of colWidths) {
    colStarts.push(cursorX);
    cursorX += w;
  }

  const titleH = title ? 7.2 : 0;
  const colHeaderH = showColumnHeaders ? 6.6 : 0;

  // Pre-measure all rows so pagination decisions are exact before drawing
  const measuredRows = rows.map((rawRow) => {
    const cells = columns.map((col, ci) => {
      const norm = normalizeTableCell(rawRow[ci], col.align ?? 'left');
      const maxTextW = Math.max(8, colWidths[ci] - paddingXMm * 2);
      const measured = measurePdfTextBlock(doc, norm.text, maxTextW, {
        fontFamily: bodyFont,
        fontStyle: norm.bold ? 'bold' : 'normal',
        fontSize,
        lineHeightMm,
      });
      return { ...norm, lines: measured.lines.length > 0 ? measured.lines : [''] };
    });
    const maxLines = Math.max(1, ...cells.map((c) => c.lines.length));
    const rowHeight = Math.max(6.4, maxLines * lineHeightMm + paddingYMm * 2);
    return { cells, rowHeight };
  });

  const firstRowH = measuredRows[0]?.rowHeight ?? 7;
  let pagesAdded = 0;

  // Ensure table header + at least the first row fit together (no orphan headers)
  const initialSpace = ensurePdfSpace(
    doc,
    options.startY,
    titleH + colHeaderH + firstRowH + 1,
    { footerReserveMm, continuationHeader }
  );
  let y = initialSpace.y;
  if (initialSpace.pageAdded) pagesAdded += 1;

  const drawTableHeaders = (isContinuation: boolean) => {
    if (title) {
      doc.setFillColor(...headerFill);
      doc.rect(marginMm, y, contentWidthMm, titleH, 'F');
      doc.setFont(displayFont, 'bold');
      doc.setFontSize(7.9);
      doc.setTextColor(...WHITE);
      const headerLabel = sanitizePdfText(isContinuation ? `${title} (continuação)` : title);
      doc.text(headerLabel, marginMm + contentWidthMm / 2, y + 4.9, { align: 'center' });
      y += titleH;
    }

    if (showColumnHeaders) {
      doc.setFillColor(...(title ? subHeaderFill : headerFill));
      doc.rect(marginMm, y, contentWidthMm, colHeaderH, 'F');
      doc.setFont(displayFont, 'bold');
      doc.setFontSize(7.1);
      doc.setTextColor(...WHITE);

      columns.forEach((col, ci) => {
        const align = col.align ?? 'left';
        const tx =
          align === 'center'
            ? colStarts[ci] + colWidths[ci] / 2
            : align === 'right'
              ? colStarts[ci] + colWidths[ci] - paddingXMm
              : colStarts[ci] + paddingXMm;
        doc.text(sanitizePdfText(col.label), tx, y + 4.4, { align });
      });
      y += colHeaderH;
    }
  };

  let segmentTopY = y;
  drawTableHeaders(false);

  const closeSegmentBorder = (bottomY: number) => {
    doc.setDrawColor(...borderColor);
    doc.setLineWidth(0.28);
    doc.rect(marginMm, segmentTopY, contentWidthMm, bottomY - segmentTopY, 'S');
  };

  measuredRows.forEach((row, rowIndex) => {
    const spaceCheck = ensurePdfSpace(doc, y, row.rowHeight, {
      footerReserveMm,
      continuationHeader,
    });
    if (spaceCheck.pageAdded) {
      closeSegmentBorder(y);
      pagesAdded += 1;
      y = spaceCheck.y;
      segmentTopY = y;
      drawTableHeaders(true);
    }

    // Soft alternating zebra background
    if (rowIndex % 2 === 1) {
      doc.setFillColor(...zebraFill);
      doc.rect(marginMm, y, contentWidthMm, row.rowHeight, 'F');
    } else {
      doc.setFillColor(...WHITE);
      doc.rect(marginMm, y, contentWidthMm, row.rowHeight, 'F');
    }

    // Crisp horizontal hairline divider
    doc.setDrawColor(...borderColor);
    doc.setLineWidth(0.2);
    doc.line(marginMm, y + row.rowHeight, marginMm + contentWidthMm, y + row.rowHeight);

    // Optional subtle vertical hairlines (ideal for 4-col technical spec tables)
    if (verticalGrid && columns.length > 1) {
      for (let ci = 1; ci < columns.length; ci += 1) {
        doc.line(colStarts[ci], y, colStarts[ci], y + row.rowHeight);
      }
    }

    // Draw wrapped text centered vertically inside row
    row.cells.forEach((cell, ci) => {
      doc.setFont(bodyFont, cell.bold ? 'bold' : 'normal');
      doc.setFontSize(fontSize);
      doc.setTextColor(...cell.color);

      const textBlockH = cell.lines.length * lineHeightMm;
      const startTextY = y + (row.rowHeight - textBlockH) / 2 + lineHeightMm * 0.74;
      const tx =
        cell.align === 'center'
          ? colStarts[ci] + colWidths[ci] / 2
          : cell.align === 'right'
            ? colStarts[ci] + colWidths[ci] - paddingXMm
            : colStarts[ci] + paddingXMm;

      cell.lines.forEach((line, li) => {
        doc.text(line, tx, startTextY + li * lineHeightMm, { align: cell.align });
      });
    });

    y += row.rowHeight;
  });

  closeSegmentBorder(y);
  return { y, pagesAdded };
}

/**
 * Adds clean institutional page footers ("Página X de Y") to every page of a jsPDF document.
 */
export function addExecutivePageFooters(
  doc: JsPDFType,
  options: {
    leftText: string;
    bodyFont: string;
    marginMm?: number;
  }
): void {
  const totalPages = doc.getNumberOfPages();
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = options.marginMm ?? 14;
  const safeLeft = sanitizePdfText(options.leftText);

  for (let page = 1; page <= totalPages; page += 1) {
    doc.setPage(page);
    doc.setDrawColor(...SLATE_BORDER);
    doc.setLineWidth(0.25);
    doc.line(margin, pageH - 12.5, pageW - margin, pageH - 12.5);

    doc.setFont(options.bodyFont, 'normal');
    doc.setFontSize(6.9);
    doc.setTextColor(...SLATE_600);
    const maxLeftW = pageW - margin * 2 - 30;
    const clippedLeft = (doc.splitTextToSize(safeLeft, maxLeftW) as string[])[0] || safeLeft;
    doc.text(clippedLeft, margin, pageH - 8.2);
    doc.text(`Página ${page} de ${totalPages}`, pageW - margin, pageH - 8.2, { align: 'right' });
  }
}
