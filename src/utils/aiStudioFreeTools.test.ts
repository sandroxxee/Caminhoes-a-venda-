import test from 'node:test';
import assert from 'node:assert/strict';
import {
  sanitizeSvgMarkup,
  validateAttachmentPayload,
  normalizePdfBlueprint,
  buildAiStudioPdfDoc,
  buildBlueprintFromChatText,
  buildLocalStrategistContingencyReply,
  buildLocalPdfBlueprintContingency,
  buildLocalSvgIconsContingency,
  DEFAULT_MANUAL_PDF_BLUEPRINT,
} from './aiStudioFreeTools';

test('sanitizeSvgMarkup preserves valid vector shapes and strips dangerous XSS payloads', () => {
  const malicious = `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" onload="alert(1)">
      <script>alert("xss")</script>
      <foreignObject width="64" height="64"><div>evil</div></foreignObject>
      <rect x="4" y="4" width="56" height="56" rx="14" fill="#1d4ed8" onclick="evil()" />
      <path d="M16 40h32v6H16z" fill="#ffffff" />
      <a href="javascript:alert(2)"><circle cx="24" cy="46" r="4" /></a>
    </svg>
  `;

  const clean = sanitizeSvgMarkup(malicious);
  assert.ok(clean, 'Expected valid geometric SVG to survive sanitization');
  assert.equal(/<script/i.test(clean!), false);
  assert.equal(/foreignobject/i.test(clean!), false);
  assert.equal(/onload|onclick|javascript:/i.test(clean!), false);
  assert.equal(/<rect\b/i.test(clean!), true);
  assert.equal(/<path\b/i.test(clean!), true);
});

test('sanitizeSvgMarkup rejects SVG without geometric vector shapes', () => {
  const emptySvg = '<svg viewBox="0 0 64 64"><script>evil()</script></svg>';
  assert.equal(sanitizeSvgMarkup(emptySvg), null);
});

test('validateAttachmentPayload accepts valid PDF and rejects unsupported MIME types', () => {
  const okPdf = validateAttachmentPayload({
    name: 'proposta.pdf',
    mimeType: 'application/pdf',
    dataBase64: 'data:application/pdf;base64,JVBERi0xLjQKJcOkw7zDtsOfCg==',
  });
  assert.equal(okPdf.ok, true);
  if (okPdf.ok) {
    assert.equal(okPdf.attachment?.mimeType, 'application/pdf');
    assert.equal(okPdf.attachment?.dataBase64, 'JVBERi0xLjQKJcOkw7zDtsOfCg==');
  }

  const badType = validateAttachmentPayload({
    name: 'script.html',
    mimeType: 'text/html',
    dataBase64: 'PGh0bWw+PC9odG1sPg==',
  });
  assert.equal(badType.ok, false);
});

test('buildAiStudioPdfDoc builds valid A4 and Mobile Android PDF documents locally', async () => {
  const bp = normalizePdfBlueprint(DEFAULT_MANUAL_PDF_BLUEPRINT);
  const a4Doc = await buildAiStudioPdfDoc(bp, 'a4');
  const mobileDoc = await buildAiStudioPdfDoc(bp, 'mobile');

  const a4Bytes = a4Doc.output('arraybuffer');
  const mobileBytes = mobileDoc.output('arraybuffer');

  assert.ok(a4Bytes.byteLength > 1500, 'Expected non-empty A4 PDF');
  assert.ok(mobileBytes.byteLength > 1500, 'Expected non-empty Mobile PDF');
  assert.equal(Math.round(mobileDoc.internal.pageSize.getWidth()), 108);
  assert.equal(Math.round(mobileDoc.internal.pageSize.getHeight()), 216);
});

test('buildBlueprintFromChatText converts markdown headings and bullets into structured sections', () => {
  const md = `
Introdução prática para monetizar o portal.

## 1. Planos de Revendas
Recorrência mensal previsível.
- Plano Básico: R$ 199/mês
- Plano Pro: R$ 449/mês

## 2. Patrocínio Direto
- Bancos de financiamento pesado
- Seguradoras de frota
  `;
  const bp = buildBlueprintFromChatText('Plano 90 Dias', md, 'MONETIZAÇÃO');
  assert.equal(bp.title, 'Plano 90 Dias');
  assert.equal(bp.sections.length, 2);
  assert.equal(bp.sections[0].bullets.length, 2);
  assert.equal(bp.sections[1].bullets.length, 2);
});

test('local 429 quota contingency builders return structured answers, PDF blueprints, and sanitized SVG icons', () => {
  const reply = buildLocalStrategistContingencyReply({
    question: 'Como monetizar revendas?',
    mode: 'monetizacao',
  });
  assert.ok(reply.includes('Modo de Contingência Local Ativo'));
  assert.ok(reply.includes('Plano Prático de Monetização'));

  const bp = buildLocalPdfBlueprintContingency({
    topic: 'Apresentação para revendas de caminhões',
    audience: 'Lojistas de pesados',
    format: 'mobile',
    accentColor: '#0f766e',
  });
  assert.equal(bp.badge, 'APRESENTAÇÃO MOBILE');
  assert.equal(bp.accentColor, '#0f766e');
  assert.ok(bp.sections.length >= 3);

  const icons = buildLocalSvgIconsContingency({
    concept: 'Caminhão Pesado',
    style: 'gradiente-3d',
    primaryColor: '#1d4ed8',
    secondaryColor: '#0ea5e9',
  });
  assert.equal(icons.length, 3);
  assert.ok(icons.every((ic) => ic.svg.startsWith('<svg') && ic.svg.endsWith('</svg>')));
});
