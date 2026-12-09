import fs from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';
import type { Plugin } from 'vite';

export interface ModuleSizeEntry {
  id: string;
  label: string;
  packageName: string | null;
  renderedBytes: number;
}

export interface PackageSizeEntry {
  packageName: string;
  renderedBytes: number;
  moduleCount: number;
}

export interface AnalyzedChunkEntry {
  fileName: string;
  name: string;
  kind: 'entry' | 'initial-dep' | 'async';
  isInitialCritical: boolean;
  rawBytes: number;
  gzipBytes: number;
  imports: string[];
  dynamicImports: string[];
  packages: PackageSizeEntry[];
  topModules: ModuleSizeEntry[];
}

export interface HeavyAssetEntry {
  fileName: string;
  ext: string;
  rawBytes: number;
}

export interface TbtOptimizationHint {
  severity: 'high' | 'medium' | 'info';
  target: string;
  scope: 'initial' | 'async';
  rawBytes: number;
  gzipBytes: number;
  reason: string;
  suggestion: string;
}

export interface BundleAnalysisReport {
  generatedAt: string;
  totals: {
    initialJsRawBytes: number;
    initialJsGzipBytes: number;
    asyncJsRawBytes: number;
    asyncJsGzipBytes: number;
    cssRawBytes: number;
    cssGzipBytes: number;
    heavyAssetsRawBytes: number;
    chunkCount: number;
    initialChunkCount: number;
    asyncChunkCount: number;
  };
  chunks: AnalyzedChunkEntry[];
  heavyAssets: HeavyAssetEntry[];
  initialPackages: PackageSizeEntry[];
  recommendations: TbtOptimizationHint[];
}

export interface ChunkVisualizerOptions {
  /** Output directory relative to project root (defaults to Vite build.outDir) */
  htmlFileName?: string;
  jsonFileName?: string;
  /** Threshold in bytes to flag an initial-path chunk for TBT impact */
  initialChunkWarnBytes?: number;
  /** Threshold in bytes to flag a lazy/async chunk */
  asyncChunkWarnBytes?: number;
  /** Always print summary in terminal during build */
  printSummary?: boolean;
}

const KNOWN_HEAVY_PACKAGES: ReadonlyArray<{
  pkg: string;
  reason: string;
  suggestion: string;
}> = [
  {
    pkg: '@supabase/supabase-js',
    reason: 'Cliente Supabase completo no caminho crítico inicial aumenta parse/compile na thread principal.',
    suggestion: 'Inicializar cliente Supabase sob demanda via import() ou post-paint quando não houver sessão ativa.',
  },
  {
    pkg: 'jspdf',
    reason: 'Biblioteca pesada de geração de PDF (~390+ kB).',
    suggestion: 'Manter estritamente com import("jspdf") dinâmico apenas nos handlers de exportação.',
  },
  {
    pkg: 'html2canvas',
    reason: 'Motor de captura DOM (~195+ kB) usado apenas na geração de artes/PDF visual.',
    suggestion: 'Substituir import estático por await import("html2canvas") dentro da função de download.',
  },
  {
    pkg: 'qrcode',
    reason: 'Gerador de QR Code.',
    suggestion: 'Carregar via import("qrcode") sob demanda nos modais/páginas que exibem QR Code.',
  },
  {
    pkg: '@huggingface/transformers',
    reason: 'Runtime de IA local + modelos ONNX muito pesados.',
    suggestion: 'Garantir import() dinâmico isolado no serviço de profundidade/IA.',
  },
  {
    pkg: 'canvg',
    reason: 'Parser SVG/Canvas puxado pelo jsPDF.',
    suggestion: 'Isolado automaticamente quando jspdf é carregado via import() dinâmico.',
  },
  {
    pkg: 'dompurify',
    reason: 'Sanitizador HTML puxado por exportadores PDF/HTML.',
    suggestion: 'Isolar junto aos módulos assíncronos de PDF/HTML.',
  },
  {
    pkg: 'motion',
    reason: 'Biblioteca de animações.',
    suggestion: 'Usar transições CSS na dobra inicial ou importar motion apenas em seções interativas.',
  },
];

export function extractPackageNameFromModuleId(moduleId: string): string | null {
  const normalized = moduleId.replace(/\\/g, '/').replace(/^\0/, '');
  const idx = normalized.lastIndexOf('node_modules/');
  if (idx === -1) return null;
  const sub = normalized.slice(idx + 'node_modules/'.length);
  const parts = sub.split('/').filter(Boolean);
  if (parts.length === 0) return null;
  if (parts[0].startsWith('@') && parts.length >= 2) {
    return `${parts[0]}/${parts[1]}`;
  }
  return parts[0];
}

export function formatShortModuleLabel(moduleId: string, rootDir = process.cwd()): string {
  const cleanRoot = rootDir.replace(/\\/g, '/').replace(/\/+$/, '');
  const normalized = moduleId.replace(/\\/g, '/').replace(/^\0/, '');
  if (normalized.startsWith(cleanRoot + '/')) {
    return normalized.slice(cleanRoot.length + 1);
  }
  const nmIdx = normalized.lastIndexOf('node_modules/');
  if (nmIdx !== -1) {
    return normalized.slice(nmIdx);
  }
  return normalized;
}

export interface RawBundleInputItem {
  fileName: string;
  type: 'chunk' | 'asset';
  name?: string;
  code?: string;
  source?: string | Uint8Array;
  isEntry?: boolean;
  isDynamicEntry?: boolean;
  imports?: string[];
  dynamicImports?: string[];
  modules?: Record<string, { renderedLength?: number }>;
}

/**
 * Pure analyzer that builds a deterministic chunk + package + TBT recommendation report
 * from Rollup/Rolldown `generateBundle` output objects.
 */
export function analyzeRollupBundle(
  bundle: Record<string, RawBundleInputItem>,
  options: {
    rootDir?: string;
    initialChunkWarnBytes?: number;
    asyncChunkWarnBytes?: number;
  } = {}
): BundleAnalysisReport {
  const rootDir = options.rootDir || process.cwd();
  const initialChunkWarnBytes = options.initialChunkWarnBytes ?? 140 * 1024;
  const asyncChunkWarnBytes = options.asyncChunkWarnBytes ?? 240 * 1024;

  const chunkMap = new Map<string, RawBundleInputItem>();
  const heavyAssets: HeavyAssetEntry[] = [];
  let cssRawBytes = 0;
  let cssGzipBytes = 0;

  for (const [fileName, item] of Object.entries(bundle)) {
    if (item.type === 'chunk') {
      chunkMap.set(fileName, item);
      continue;
    }

    const ext = path.extname(fileName).toLowerCase();
    const rawBuf =
      typeof item.source === 'string'
        ? Buffer.from(item.source, 'utf8')
        : item.source
          ? Buffer.from(item.source)
          : Buffer.alloc(0);

    if (ext === '.css') {
      cssRawBytes += rawBuf.byteLength;
      cssGzipBytes += zlib.gzipSync(rawBuf, { level: 6 }).byteLength;
    } else if (rawBuf.byteLength >= 40 * 1024) {
      heavyAssets.push({
        fileName,
        ext: ext || 'bin',
        rawBytes: rawBuf.byteLength,
      });
    }
  }

  // BFS from entry chunks across static `imports` to find exact initial critical path
  const initialCriticalSet = new Set<string>();
  const queue: string[] = [];
  for (const [fileName, chunk] of chunkMap.entries()) {
    if (chunk.isEntry) {
      initialCriticalSet.add(fileName);
      queue.push(fileName);
    }
  }

  while (queue.length > 0) {
    const current = queue.shift()!;
    const chunk = chunkMap.get(current);
    if (!chunk?.imports) continue;
    for (const dep of chunk.imports) {
      if (chunkMap.has(dep) && !initialCriticalSet.has(dep)) {
        initialCriticalSet.add(dep);
        queue.push(dep);
      }
    }
  }

  const chunks: AnalyzedChunkEntry[] = [];
  const initialPkgTotals = new Map<string, { bytes: number; count: number }>();

  let initialJsRawBytes = 0;
  let initialJsGzipBytes = 0;
  let asyncJsRawBytes = 0;
  let asyncJsGzipBytes = 0;

  for (const [fileName, chunk] of chunkMap.entries()) {
    const codeBuf = Buffer.from(chunk.code || '', 'utf8');
    const rawBytes = codeBuf.byteLength;
    const gzipBytes = zlib.gzipSync(codeBuf, { level: 6 }).byteLength;
    const isInitialCritical = initialCriticalSet.has(fileName);
    const kind: AnalyzedChunkEntry['kind'] = chunk.isEntry
      ? 'entry'
      : isInitialCritical
        ? 'initial-dep'
        : 'async';

    if (isInitialCritical) {
      initialJsRawBytes += rawBytes;
      initialJsGzipBytes += gzipBytes;
    } else {
      asyncJsRawBytes += rawBytes;
      asyncJsGzipBytes += gzipBytes;
    }

    const pkgAcc = new Map<string, { bytes: number; count: number }>();
    const moduleEntries: ModuleSizeEntry[] = [];

    for (const [modId, modInfo] of Object.entries(chunk.modules || {})) {
      const renderedBytes = Math.max(0, Number(modInfo?.renderedLength) || 0);
      if (renderedBytes === 0) continue;
      const packageName = extractPackageNameFromModuleId(modId);
      const label = formatShortModuleLabel(modId, rootDir);
      moduleEntries.push({
        id: modId,
        label,
        packageName,
        renderedBytes,
      });

      const bucketKey = packageName || 'app:src';
      const cur = pkgAcc.get(bucketKey) || { bytes: 0, count: 0 };
      cur.bytes += renderedBytes;
      cur.count += 1;
      pkgAcc.set(bucketKey, cur);

      if (isInitialCritical && packageName) {
        const initCur = initialPkgTotals.get(packageName) || { bytes: 0, count: 0 };
        initCur.bytes += renderedBytes;
        initCur.count += 1;
        initialPkgTotals.set(packageName, initCur);
      }
    }

    moduleEntries.sort((a, b) => b.renderedBytes - a.renderedBytes);
    const packages: PackageSizeEntry[] = Array.from(pkgAcc.entries())
      .map(([packageName, v]) => ({
        packageName,
        renderedBytes: v.bytes,
        moduleCount: v.count,
      }))
      .sort((a, b) => b.renderedBytes - a.renderedBytes);

    chunks.push({
      fileName,
      name: chunk.name || path.basename(fileName, '.js'),
      kind,
      isInitialCritical,
      rawBytes,
      gzipBytes,
      imports: chunk.imports || [],
      dynamicImports: chunk.dynamicImports || [],
      packages,
      topModules: moduleEntries.slice(0, 8),
    });
  }

  chunks.sort((a, b) => b.rawBytes - a.rawBytes);
  heavyAssets.sort((a, b) => b.rawBytes - a.rawBytes);

  const initialPackages: PackageSizeEntry[] = Array.from(initialPkgTotals.entries())
    .map(([packageName, v]) => ({
      packageName,
      renderedBytes: v.bytes,
      moduleCount: v.count,
    }))
    .sort((a, b) => b.renderedBytes - a.renderedBytes);

  const recommendations: TbtOptimizationHint[] = [];

  for (const chunk of chunks) {
    const heavyMeta = chunk.packages
      .map((p) => ({
        pkg: p,
        known: KNOWN_HEAVY_PACKAGES.find((k) => k.pkg === p.packageName),
      }))
      .find((entry) => Boolean(entry.known));

    if (chunk.isInitialCritical && chunk.rawBytes >= initialChunkWarnBytes) {
      recommendations.push({
        severity: 'high',
        target: chunk.fileName,
        scope: 'initial',
        rawBytes: chunk.rawBytes,
        gzipBytes: chunk.gzipBytes,
        reason: heavyMeta?.known
          ? `Chunk no carregamento inicial contém "${heavyMeta.pkg.packageName}" (${formatKb(chunk.rawBytes)} bruto / ${formatKb(chunk.gzipBytes)} gzip), impactando diretamente o TBT.`
          : `Chunk carregado na inicialização (${formatKb(chunk.rawBytes)} bruto / ${formatKb(chunk.gzipBytes)} gzip) excede o limite recomendado de ${formatKb(initialChunkWarnBytes)}.`,
        suggestion: heavyMeta?.known
          ? heavyMeta.known.suggestion
          : 'Mover componentes/serviços secundários (modais, diagnóstico, formulários de nicho) para React.lazy() ou import() dinâmico.',
      });
    } else if (!chunk.isInitialCritical && chunk.rawBytes >= asyncChunkWarnBytes) {
      recommendations.push({
        severity: 'medium',
        target: chunk.fileName,
        scope: 'async',
        rawBytes: chunk.rawBytes,
        gzipBytes: chunk.gzipBytes,
        reason: heavyMeta?.known
          ? `Chunk assíncrono contém dependência pesada "${heavyMeta.pkg.packageName}" (${formatKb(chunk.rawBytes)}).`
          : `Chunk assíncrono grande (${formatKb(chunk.rawBytes)} bruto).`,
        suggestion: heavyMeta?.known
          ? heavyMeta.known.suggestion
          : 'Subdividir exportadores pesados (PDF/Canvas/QR) com await import() apenas no clique da ação.',
      });
    }
  }

  // Flag known heavy packages found anywhere inside initial-critical chunks even if chunk < threshold
  for (const pkg of initialPackages) {
    const known = KNOWN_HEAVY_PACKAGES.find((k) => k.pkg === pkg.packageName);
    if (!known) continue;
    const alreadyFlagged = recommendations.some(
      (r) => r.scope === 'initial' && r.reason.includes(pkg.packageName)
    );
    if (!alreadyFlagged && pkg.renderedBytes >= 20 * 1024) {
      recommendations.push({
        severity: 'high',
        target: pkg.packageName,
        scope: 'initial',
        rawBytes: pkg.renderedBytes,
        gzipBytes: Math.round(pkg.renderedBytes * 0.35),
        reason: `Dependência "${pkg.packageName}" (${formatKb(pkg.renderedBytes)} renderizados) está no caminho crítico inicial.`,
        suggestion: known.suggestion,
      });
    }
  }

  return {
    generatedAt: new Date().toISOString(),
    totals: {
      initialJsRawBytes,
      initialJsGzipBytes,
      asyncJsRawBytes,
      asyncJsGzipBytes,
      cssRawBytes,
      cssGzipBytes,
      heavyAssetsRawBytes: heavyAssets.reduce((acc, a) => acc + a.rawBytes, 0),
      chunkCount: chunks.length,
      initialChunkCount: chunks.filter((c) => c.isInitialCritical).length,
      asyncChunkCount: chunks.filter((c) => !c.isInitialCritical).length,
    },
    chunks,
    heavyAssets,
    initialPackages,
    recommendations,
  };
}

export function formatKb(bytes: number): string {
  return `${(bytes / 1024).toFixed(1)} kB`;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function renderBundleVisualizerHtml(report: BundleAnalysisReport): string {
  const maxChunkBytes = Math.max(1, ...report.chunks.map((c) => c.rawBytes));
  const reportJsonSafe = JSON.stringify(report).replace(/</g, '\\u003c');

  const chunkRowsHtml = report.chunks
    .map((chunk) => {
      const pct = Math.max(2, Math.round((chunk.rawBytes / maxChunkBytes) * 100));
      const badgeClass =
        chunk.kind === 'entry'
          ? 'badge-entry'
          : chunk.isInitialCritical
            ? 'badge-initial'
            : 'badge-async';
      const badgeLabel =
        chunk.kind === 'entry'
          ? 'ENTRY (TBT)'
          : chunk.isInitialCritical
            ? 'INICIAL (TBT)'
            : 'ASSÍNCRONO (LAZY)';

      const pkgBadges = chunk.packages
        .slice(0, 5)
        .map(
          (p) =>
            `<span class="pkg-chip">${escapeHtml(p.packageName)}: ${formatKb(p.renderedBytes)}</span>`
        )
        .join('');

      const topModsList = chunk.topModules
        .slice(0, 5)
        .map(
          (m) =>
            `<li><code>${escapeHtml(m.label)}</code> <span>${formatKb(m.renderedBytes)}</span></li>`
        )
        .join('');

      return `
        <article class="chunk-card" data-scope="${chunk.isInitialCritical ? 'initial' : 'async'}">
          <div class="chunk-head">
            <div>
              <span class="badge ${badgeClass}">${badgeLabel}</span>
              <strong class="chunk-name">${escapeHtml(chunk.fileName)}</strong>
            </div>
            <div class="chunk-sizes">
              <span>${formatKb(chunk.rawBytes)} bruto</span>
              <strong>${formatKb(chunk.gzipBytes)} gzip</strong>
            </div>
          </div>
          <div class="bar-track"><div class="bar-fill ${chunk.isInitialCritical ? 'bar-initial' : 'bar-async'}" style="width:${pct}%"></div></div>
          <div class="pkg-row">${pkgBadges || '<span class="pkg-chip">Sem módulos detalhados</span>'}</div>
          ${topModsList ? `<details><summary>Ver principais módulos (${chunk.topModules.length})</summary><ul class="mod-list">${topModsList}</ul></details>` : ''}
        </article>`;
    })
    .join('\n');

  const recsHtml =
    report.recommendations.length > 0
      ? report.recommendations
          .map(
            (rec) => `
        <div class="rec-card rec-${rec.severity}">
          <div class="rec-head">
            <span class="badge ${rec.scope === 'initial' ? 'badge-entry' : 'badge-async'}">${rec.scope === 'initial' ? 'IMPACTO DIRETO NO TBT' : 'CHUNK ASSÍNCRONO'}</span>
            <strong>${escapeHtml(rec.target)}</strong>
            <span class="rec-size">${formatKb(rec.rawBytes)} (${formatKb(rec.gzipBytes)} gzip)</span>
          </div>
          <p class="rec-reason">${escapeHtml(rec.reason)}</p>
          <p class="rec-action"><strong>Ação recomendada:</strong> ${escapeHtml(rec.suggestion)}</p>
        </div>`
          )
          .join('\n')
      : '<p class="empty-ok">Nenhum gargalo crítico detectado acima dos limites configurados.</p>';

  return `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Visualizer de Chunks &amp; TBT — Caminhões à Venda</title>
  <style>
    :root { color-scheme: dark; --bg: #040a18; --card: #0b162f; --border: #1e3a6e; --text: #f8fafc; --muted: #94a3b8; --blue: #38bdf8; --amber: #facc15; --emerald: #4ade80; --rose: #fb7185; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: var(--bg); color: var(--text); line-height: 1.5; padding: 24px; }
    .container { max-width: 1180px; margin: 0 auto; display: grid; gap: 20px; }
    header { background: var(--card); border: 1px solid var(--border); border-radius: 16px; padding: 20px 24px; display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 12px; }
    h1 { margin: 0; font-size: 20px; }
    .sub { color: var(--muted); font-size: 13px; margin-top: 4px; }
    .kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 12px; }
    .kpi { background: var(--card); border: 1px solid var(--border); border-radius: 14px; padding: 16px; }
    .kpi-label { font-size: 11px; text-transform: uppercase; letter-spacing: .06em; color: var(--muted); font-weight: 700; }
    .kpi-val { font-size: 22px; font-weight: 800; margin-top: 6px; }
    .kpi-sub { font-size: 12px; color: var(--blue); margin-top: 2px; }
    .tabs { display: flex; flex-wrap: wrap; gap: 8px; }
    .tab-btn { background: var(--card); color: var(--text); border: 1px solid var(--border); padding: 8px 14px; border-radius: 10px; font-weight: 700; font-size: 12px; cursor: pointer; }
    .tab-btn.active { background: #1d4ed8; border-color: var(--blue); }
    .section-title { font-size: 15px; font-weight: 800; margin: 4px 0 10px; color: var(--blue); }
    .chunk-card, .rec-card { background: var(--card); border: 1px solid var(--border); border-radius: 14px; padding: 14px 16px; margin-bottom: 10px; }
    .rec-high { border-color: rgba(251, 113, 133, 0.55); }
    .rec-medium { border-color: rgba(250, 204, 21, 0.45); }
    .chunk-head, .rec-head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 8px; }
    .chunk-name { font-family: ui-monospace, monospace; font-size: 13px; }
    .chunk-sizes { display: flex; gap: 12px; font-size: 12px; color: var(--muted); }
    .chunk-sizes strong { color: var(--text); }
    .badge { display: inline-block; font-size: 10px; font-weight: 800; padding: 2px 8px; border-radius: 999px; margin-right: 8px; }
    .badge-entry { background: rgba(251, 113, 133, 0.2); color: var(--rose); border: 1px solid rgba(251, 113, 133, 0.4); }
    .badge-initial { background: rgba(250, 204, 21, 0.16); color: var(--amber); border: 1px solid rgba(250, 204, 21, 0.35); }
    .badge-async { background: rgba(74, 222, 128, 0.14); color: var(--emerald); border: 1px solid rgba(74, 222, 128, 0.3); }
    .bar-track { height: 7px; background: #060f24; border-radius: 999px; overflow: hidden; margin: 10px 0; }
    .bar-fill { height: 100%; border-radius: 999px; }
    .bar-initial { background: linear-gradient(90deg, #f59e0b, #fb7185); }
    .bar-async { background: linear-gradient(90deg, #1d4ed8, #38bdf8); }
    .pkg-row { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px; }
    .pkg-chip { background: #060f24; border: 1px solid #1e293b; border-radius: 8px; padding: 2px 8px; font-size: 11px; color: #cbd5e1; }
    details { margin-top: 10px; font-size: 12px; color: var(--muted); }
    summary { cursor: pointer; font-weight: 600; color: var(--blue); }
    .mod-list { margin: 8px 0 0; padding-left: 16px; display: grid; gap: 4px; }
    .mod-list li { display: flex; justify-content: space-between; gap: 12px; font-size: 11px; }
    .mod-list code { color: #e2e8f0; word-break: break-all; }
    .rec-reason, .rec-action { margin: 6px 0 0; font-size: 12.5px; color: #cbd5e1; }
    .rec-size { font-size: 12px; color: var(--amber); font-weight: 700; }
    .hidden { display: none; }
  </style>
</head>
<body>
  <div class="container">
    <header>
      <div>
        <h1>Visualizer de Chunks &amp; Dependências (Foco em TBT)</h1>
        <div class="sub">Gerado em ${escapeHtml(report.generatedAt)} • Vite / Rolldown Bundle Report</div>
      </div>
      <div class="tabs">
        <button class="tab-btn active" data-filter="all">Todos (${report.totals.chunkCount})</button>
        <button class="tab-btn" data-filter="initial">Críticos na Inicialização (${report.totals.initialChunkCount})</button>
        <button class="tab-btn" data-filter="async">Assíncronos / Lazy (${report.totals.asyncChunkCount})</button>
      </div>
    </header>

    <section class="kpis">
      <div class="kpi">
        <div class="kpi-label">JS Inicial (Caminho Crítico TBT)</div>
        <div class="kpi-val" style="color:var(--amber)">${formatKb(report.totals.initialJsGzipBytes)} gzip</div>
        <div class="kpi-sub">${formatKb(report.totals.initialJsRawBytes)} bruto em ${report.totals.initialChunkCount} chunks</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">JS Assíncrono (Sob Demanda)</div>
        <div class="kpi-val" style="color:var(--emerald)">${formatKb(report.totals.asyncJsGzipBytes)} gzip</div>
        <div class="kpi-sub">${formatKb(report.totals.asyncJsRawBytes)} bruto em ${report.totals.asyncChunkCount} chunks</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">CSS Total</div>
        <div class="kpi-val">${formatKb(report.totals.cssGzipBytes)} gzip</div>
        <div class="kpi-sub">${formatKb(report.totals.cssRawBytes)} bruto</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">Alertas de Otimização TBT</div>
        <div class="kpi-val" style="color:var(--rose)">${report.recommendations.length}</div>
        <div class="kpi-sub">Dependências pesadas detectadas</div>
      </div>
    </section>

    <section>
      <div class="section-title">Recomendações para Reduzir TBT</div>
      ${recsHtml}
    </section>

    <section>
      <div class="section-title">Mapa de Chunks por Tamanho</div>
      <div id="chunks-list">${chunkRowsHtml}</div>
    </section>
  </div>
  <script id="bundle-stats-data" type="application/json">${reportJsonSafe}</script>
  <script>
    const buttons = document.querySelectorAll('.tab-btn');
    const cards = document.querySelectorAll('.chunk-card');
    buttons.forEach(btn => {
      btn.addEventListener('click', () => {
        buttons.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        const filter = btn.getAttribute('data-filter');
        cards.forEach(card => {
          const scope = card.getAttribute('data-scope');
          card.classList.toggle('hidden', filter !== 'all' && scope !== filter);
        });
      });
    });
  </script>
</body>
</html>`;
}

export function chunkVisualizerPlugin(options: ChunkVisualizerOptions = {}): Plugin {
  const htmlFileName = options.htmlFileName ?? 'bundle-visualizer.html';
  const jsonFileName = options.jsonFileName ?? 'bundle-stats.json';
  const printSummary = options.printSummary ?? true;
  let outDir = 'dist';
  let rootDir = process.cwd();
  let latestReport: BundleAnalysisReport | null = null;

  return {
    name: 'cv-chunk-visualizer',
    apply: 'build',
    configResolved(config) {
      outDir = config.build.outDir || 'dist';
      rootDir = config.root || process.cwd();
    },
    generateBundle(_, bundle) {
      const normalizedBundle: Record<string, RawBundleInputItem> = {};
      for (const [fileName, item] of Object.entries(bundle)) {
        if (item.type === 'chunk') {
          normalizedBundle[fileName] = {
            fileName,
            type: 'chunk',
            name: item.name,
            code: item.code,
            isEntry: item.isEntry,
            isDynamicEntry: item.isDynamicEntry,
            imports: item.imports,
            dynamicImports: item.dynamicImports,
            modules: item.modules,
          };
        } else {
          normalizedBundle[fileName] = {
            fileName,
            type: 'asset',
            name: item.name,
            source: item.source,
          };
        }
      }

      latestReport = analyzeRollupBundle(normalizedBundle, {
        rootDir,
        initialChunkWarnBytes: options.initialChunkWarnBytes,
        asyncChunkWarnBytes: options.asyncChunkWarnBytes,
      });
    },
    async closeBundle() {
      if (!latestReport) return;
      const distDir = path.resolve(rootDir, outDir);
      await fs.mkdir(distDir, { recursive: true });

      const htmlPath = path.join(distDir, htmlFileName);
      const jsonPath = path.join(distDir, jsonFileName);

      await Promise.all([
        fs.writeFile(htmlPath, renderBundleVisualizerHtml(latestReport), 'utf8'),
        fs.writeFile(jsonPath, JSON.stringify(latestReport, null, 2), 'utf8'),
      ]);

      const shouldPrint = printSummary || process.env.VITE_BUNDLE_ANALYZE === 'true';
      if (!shouldPrint) return;

      const { totals } = latestReport;
      console.info(
        `\n[bundle-visualizer] JS Inicial (TBT): ${formatKb(totals.initialJsRawBytes)} (${formatKb(totals.initialJsGzipBytes)} gzip, ${totals.initialChunkCount} chunks) | JS Assíncrono: ${formatKb(totals.asyncJsRawBytes)} (${formatKb(totals.asyncJsGzipBytes)} gzip, ${totals.asyncChunkCount} chunks)`
      );

      const topInitial = latestReport.chunks
        .filter((c) => c.isInitialCritical)
        .slice(0, 6);
      if (topInitial.length > 0) {
        console.info('[bundle-visualizer] Maiores chunks no carregamento inicial (TBT):');
        for (const chunk of topInitial) {
          const topPkg = chunk.packages
            .slice(0, 3)
            .map((p) => `${p.packageName}:${formatKb(p.renderedBytes)}`)
            .join(', ');
          console.info(
            `  - ${chunk.fileName}: ${formatKb(chunk.rawBytes)} (${formatKb(chunk.gzipBytes)} gzip) [${topPkg}]`
          );
        }
      }

      const topAsync = latestReport.chunks
        .filter((c) => !c.isInitialCritical)
        .slice(0, 5);
      if (topAsync.length > 0) {
        console.info('[bundle-visualizer] Maiores chunks assíncronos (sob demanda):');
        for (const chunk of topAsync) {
          console.info(
            `  - ${chunk.fileName}: ${formatKb(chunk.rawBytes)} (${formatKb(chunk.gzipBytes)} gzip)`
          );
        }
      }

      if (latestReport.recommendations.length > 0) {
        console.info('[bundle-visualizer] Gargalos TBT / dependências pesadas detectadas:');
        for (const rec of latestReport.recommendations.slice(0, 6)) {
          console.info(`  * [${rec.scope.toUpperCase()}] ${rec.target} — ${rec.reason}`);
        }
      }

      console.info(
        `[bundle-visualizer] Relatório visual salvo em ${outDir}/${htmlFileName} e ${outDir}/${jsonFileName}\n`
      );
    },
  };
}
