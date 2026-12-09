import {
  FONT_DISPLAY_HEAVY,
  drawRoundedRectPath,
} from './canvasThemePrimitives';

/**
 * Brazilian Commercial Vehicle Brand Intelligence & Ultra-Realistic 3D Emblem Engine.
 * Covers 34+ manufacturers active in Brazil across:
 *  - Trucks & Tractors: Mercedes-Benz, Volkswagen (VWCO), Volvo, Scania, Iveco, DAF, Ford, MAN,
 *    Agrale, Hyundai, Foton, JAC, Sinotruk, Shacman, International, Kia, Renault, Fiat,
 *    Chevrolet/GMC, Mitsubishi Fuso
 *  - Trailers & Implements: Randon, Facchini, Guerra, Librelato, Noma, Rodofort, Pastre,
 *    Krone, Rossetti
 *  - Heavy Machinery: Caterpillar (CAT), JCB, Case, New Holland, John Deere
 *
 * Also provides intelligent brand inference from model codes/typos and smart model-only title
 * normalization that eliminates duplicate brand names and duplicate years.
 */

export type TruckBrandKey =
  | 'mercedes'
  | 'volkswagen'
  | 'volvo'
  | 'scania'
  | 'iveco'
  | 'daf'
  | 'ford'
  | 'man'
  | 'agrale'
  | 'hyundai'
  | 'foton'
  | 'jac'
  | 'sinotruk'
  | 'shacman'
  | 'international'
  | 'kia'
  | 'renault'
  | 'fiat'
  | 'chevrolet'
  | 'mitsubishi'
  | 'randon'
  | 'facchini'
  | 'guerra'
  | 'librelato'
  | 'noma'
  | 'rodofort'
  | 'pastre'
  | 'krone'
  | 'rossetti'
  | 'caterpillar'
  | 'jcb'
  | 'case'
  | 'newholland'
  | 'johndeere'
  | 'generic';

export type EmblemSurfaceMode = 'dark' | 'light';

interface BrandDefinition {
  key: Exclude<TruckBrandKey, 'generic'>;
  displayName: string;
  /** Explicit brand name & Brazilian typo/alias match (checked first with highest priority). */
  explicitPattern: RegExp;
  /** Model-line & chassis-code inference pattern (checked if explicit brand isn't present). */
  modelPattern?: RegExp;
  /** Pattern stripped from vehicle titles when the realistic emblem represents the brand. */
  stripTokenPattern: RegExp;
}

const BRAZILIAN_BRAND_REGISTRY: readonly BrandDefinition[] = [
  // --- CAMINHÕES & UTILITÁRIOS PESADOS ---
  {
    key: 'mercedes',
    displayName: 'Mercedes-Benz',
    explicitPattern: /\b(mercedes(?:[-\s]*benz)?|mercedez(?:[-\s]*benz)?|m\.?\s*benz|mbb|mb\b)/i,
    modelPattern:
      /\b(actros|axor|atego|accelo|arocs|atron|sprinter|ls\s*\d{4}|l\s*1620|1620|1935|1938|1944|2035|2036|2040|2044|2426|2430|2544|2546|2644|2651|1719|1419|710|915|1113|1313|1513)\b/i,
    stripTokenPattern:
      /\b(?:mercedes(?:[-\s]*benz)?|mercedez(?:[-\s]*benz)?|m\.?\s*benz|mb)\b/gi,
  },
  {
    key: 'volkswagen',
    displayName: 'Volkswagen',
    explicitPattern: /\b(volkswagen|volkswagem|volks\b|vwco\b|vw\b)/i,
    modelPattern:
      /\b(constellation|meteor|delivery|e-delivery|worker|titan|17250|17280|24250|24280|24260|19320|19330|25390|25420|28460|29520|8150|8160|9150|9160|11180|13180|31330)\b/i,
    stripTokenPattern: /\b(?:volkswagen(?:\s+caminh[oõ]es(?:\s+e\s+[oô]nibus)?)?|volkswagem|volks|vwco|vw)\b/gi,
  },
  {
    key: 'volvo',
    displayName: 'Volvo',
    explicitPattern: /\b(volvo)\b/i,
    modelPattern:
      /\b(globetrotter|fh\s*\d{2,3}|fm\s*\d{2,3}|fmx\s*\d{2,3}|vm\s*\d{2,3}|nh\s*\d{1,2}|nl\s*\d{1,2}|edc\s*\d{2,3})\b/i,
    stripTokenPattern: /\b(?:volvo(?:\s+trucks|\s+caminh[oõ]es)?)\b/gi,
  },
  {
    key: 'scania',
    displayName: 'Scania',
    explicitPattern: /\b(scania|scannia)\b/i,
    modelPattern:
      /\b(opticruise|streamline|highline|topline|super\s+\d{3}|[rpgst]\s*-?\s*(?:310|320|340|360|380|400|410|420|440|450|460|480|500|540|560|580|620|660|770)|113[h]?|124[g]?|112[h]?)\b/i,
    stripTokenPattern: /\b(?:scania|scannia)\b/gi,
  },
  {
    key: 'iveco',
    displayName: 'Iveco',
    explicitPattern: /\b(iveco|iveko)\b/i,
    modelPattern:
      /\b(s-way|sway|stralis|tector|hi-way|hiway|hi-road|hiroad|eurocargo|eurotech|vertis|daily|cursor|trakker|cavallino)\b/i,
    stripTokenPattern: /\b(?:iveco|iveko)\b/gi,
  },
  {
    key: 'daf',
    displayName: 'DAF',
    explicitPattern: /\b(daf)\b/i,
    modelPattern: /\b(xf\s*\d{2,3}|cf\s*\d{2,3}|lf\s*\d{2,3}|xg\+?|xf\s*105)\b/i,
    stripTokenPattern: /\b(?:daf(?:\s+caminh[oõ]es|\s+trucks)?)\b/gi,
  },
  {
    key: 'ford',
    displayName: 'Ford',
    explicitPattern: /\b(ford)\b/i,
    modelPattern:
      /\b(cargo|f-\s*(?:350|4000|12000|14000)|f4000|c-\s*\d{4}|1119|1317|1319|1519|1722|1723|2422|2429|815|816)\b/i,
    stripTokenPattern: /\b(?:ford(?:\s+caminh[oõ]es)?)\b/gi,
  },
  {
    key: 'man',
    displayName: 'MAN',
    explicitPattern: /\b(man\b(?:\s+latin\s+america)?)\b/i,
    modelPattern: /\b(tgx|tgs|tgm|tgl|28\.440|29\.440|29\.480|33\.440)\b/i,
    stripTokenPattern: /\b(?:man(?:\s+latin\s+america)?)\b/gi,
  },
  {
    key: 'agrale',
    displayName: 'Agrale',
    explicitPattern: /\b(agrale)\b/i,
    modelPattern: /\b(marrua|a8700|a10000|14000\s*s|8500\s*ce|9200\s*ce)\b/i,
    stripTokenPattern: /\b(?:agrale)\b/gi,
  },
  {
    key: 'hyundai',
    displayName: 'Hyundai',
    explicitPattern: /\b(hyundai|hiunday)\b/i,
    modelPattern: /\b(hd\s*78|hd\s*80|xcient|hr\s*(?:2\.5|bau|bauzinho|bau\s+seco|refrigerado|carroceria))\b/i,
    stripTokenPattern: /\b(?:hyundai|hiunday)\b/gi,
  },
  {
    key: 'foton',
    displayName: 'Foton',
    explicitPattern: /\b(foton)\b/i,
    modelPattern: /\b(aumark|auman|tunland|i-blue)\b/i,
    stripTokenPattern: /\b(?:foton)\b/gi,
  },
  {
    key: 'jac',
    displayName: 'JAC',
    explicitPattern: /\b(jac(?:\s+motors)?)\b/i,
    modelPattern: /\b(iev\s*1200t|t140|v260)\b/i,
    stripTokenPattern: /\b(?:jac(?:\s+motors)?)\b/gi,
  },
  {
    key: 'sinotruk',
    displayName: 'Sinotruk',
    explicitPattern: /\b(sinotruk|sinotruck|cnhtc)\b/i,
    modelPattern: /\b(howo|sitrak|a7\s*\d{3})\b/i,
    stripTokenPattern: /\b(?:sinotruk|sinotruck|cnhtc)\b/gi,
  },
  {
    key: 'shacman',
    displayName: 'Shacman',
    explicitPattern: /\b(shacman|shaanxi)\b/i,
    modelPattern: /\b(x3000|x5000|f3000|tt385|tt420)\b/i,
    stripTokenPattern: /\b(?:shacman|shaanxi)\b/gi,
  },
  {
    key: 'international',
    displayName: 'International',
    explicitPattern: /\b(international)\b/i,
    modelPattern: /\b(9800i|durastar|prostar|lonestar)\b/i,
    stripTokenPattern: /\b(?:international)\b/gi,
  },
  {
    key: 'kia',
    displayName: 'Kia',
    explicitPattern: /\b(kia)\b/i,
    modelPattern: /\b(bongo|k2500|k2700)\b/i,
    stripTokenPattern: /\b(?:kia(?:\s+motors)?)\b/gi,
  },
  {
    key: 'renault',
    displayName: 'Renault',
    explicitPattern: /\b(renault)\b/i,
    modelPattern: /\b(master|kerax|midlum)\b/i,
    stripTokenPattern: /\b(?:renault)\b/gi,
  },
  {
    key: 'fiat',
    displayName: 'Fiat',
    explicitPattern: /\b(fiat)\b/i,
    modelPattern: /\b(ducato|scudo|fiorino)\b/i,
    stripTokenPattern: /\b(?:fiat)\b/gi,
  },
  {
    key: 'chevrolet',
    displayName: 'Chevrolet',
    explicitPattern: /\b(chevrolet|gmc)\b/i,
    modelPattern: /\b(kodiak|d-?40|d-?60|c-?60|3500\s*hd)\b/i,
    stripTokenPattern: /\b(?:chevrolet|gmc)\b/gi,
  },
  {
    key: 'mitsubishi',
    displayName: 'Mitsubishi Fuso',
    explicitPattern: /\b(mitsubishi|fuso)\b/i,
    modelPattern: /\b(canter)\b/i,
    stripTokenPattern: /\b(?:mitsubishi(?:\s+fuso)?|fuso)\b/gi,
  },

  // --- CARRETAS & IMPLEMENTOS RODOVIÁRIOS BRASILEIROS ---
  {
    key: 'randon',
    displayName: 'Randon',
    explicitPattern: /\b(randon|randoncorp)\b/i,
    stripTokenPattern: /\b(?:randoncorp|randon)\b/gi,
  },
  {
    key: 'facchini',
    displayName: 'Facchini',
    explicitPattern: /\b(facchini|fachini)\b/i,
    stripTokenPattern: /\b(?:facchini|fachini)\b/gi,
  },
  {
    key: 'guerra',
    displayName: 'Guerra',
    explicitPattern: /\b(guerra)\b/i,
    stripTokenPattern: /\b(?:guerra)\b/gi,
  },
  {
    key: 'librelato',
    displayName: 'Librelato',
    explicitPattern: /\b(librelato)\b/i,
    stripTokenPattern: /\b(?:librelato)\b/gi,
  },
  {
    key: 'noma',
    displayName: 'Noma',
    explicitPattern: /\b(noma)\b/i,
    stripTokenPattern: /\b(?:noma)\b/gi,
  },
  {
    key: 'rodofort',
    displayName: 'Rodofort',
    explicitPattern: /\b(rodofort)\b/i,
    stripTokenPattern: /\b(?:rodofort)\b/gi,
  },
  {
    key: 'pastre',
    displayName: 'Pastre',
    explicitPattern: /\b(pastre)\b/i,
    stripTokenPattern: /\b(?:pastre)\b/gi,
  },
  {
    key: 'krone',
    displayName: 'Krone',
    explicitPattern: /\b(krone)\b/i,
    stripTokenPattern: /\b(?:krone)\b/gi,
  },
  {
    key: 'rossetti',
    displayName: 'Rossetti',
    explicitPattern: /\b(rossetti|rosetti)\b/i,
    stripTokenPattern: /\b(?:rossetti|rosetti)\b/gi,
  },

  // --- MÁQUINAS PESADAS & LINHA AMARELA ---
  {
    key: 'caterpillar',
    displayName: 'Caterpillar',
    explicitPattern: /\b(caterpillar|cat\b)\b/i,
    modelPattern: /\b(320d|320gc|924k|120k|416e|416f)\b/i,
    stripTokenPattern: /\b(?:caterpillar|cat)\b/gi,
  },
  {
    key: 'jcb',
    displayName: 'JCB',
    explicitPattern: /\b(jcb)\b/i,
    modelPattern: /\b(3cx|4cx|js220)\b/i,
    stripTokenPattern: /\b(?:jcb)\b/gi,
  },
  {
    key: 'case',
    displayName: 'Case',
    explicitPattern: /\b(case(?:\s+ce)?)\b/i,
    modelPattern: /\b(580n|580m|cx220)\b/i,
    stripTokenPattern: /\b(?:case(?:\s+ce)?)\b/gi,
  },
  {
    key: 'newholland',
    displayName: 'New Holland',
    explicitPattern: /\b(new\s*holland)\b/i,
    modelPattern: /\b(b95b|e215)\b/i,
    stripTokenPattern: /\b(?:new\s*holland)\b/gi,
  },
  {
    key: 'johndeere',
    displayName: 'John Deere',
    explicitPattern: /\b(john\s*deere)\b/i,
    stripTokenPattern: /\b(?:john\s*deere)\b/gi,
  },
];

const VW_DOTTED_CHASSIS_FALLBACK =
  /\b(?:8|9|10|11|13|14|15|17|18|19|23|24|25|26|28|29|30|31|32)[\.\s-]\d{3}\b/;

function normalizeSearchText(text: string): string {
  return (text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

/**
 * Multi-pass intelligent brand detector for Brazilian trucks, trailers, implements, and machinery.
 * Pass 1A: Explicit brand name in `brandText`
 * Pass 1B: Explicit brand name in `modelText + fullHeadline`
 * Pass 2A: Specific model families & chassis codes (e.g. "TGX 28.440" -> MAN, "VM 330" -> Volvo)
 * Pass 2B: Dotted Brazilian VW chassis code fallback (e.g. "17.250", "24.280")
 */
export function detectTruckBrandKey(
  brandText: string,
  modelText = '',
  fullHeadline = ''
): TruckBrandKey {
  const normBrand = normalizeSearchText(brandText);
  const normRest = normalizeSearchText(`${modelText || ''} ${fullHeadline || ''}`);
  const normAll = `${normBrand} ${normRest}`.trim();

  if (!normAll) return 'generic';

  // Pass 1A: Explicit match in dedicated brand field
  if (normBrand) {
    for (const def of BRAZILIAN_BRAND_REGISTRY) {
      if (def.explicitPattern.test(normBrand)) return def.key;
    }
  }

  // Pass 1B: Explicit match in model or headline
  if (normRest) {
    for (const def of BRAZILIAN_BRAND_REGISTRY) {
      if (def.explicitPattern.test(normRest)) return def.key;
    }
  }

  // Pass 2A: Intelligent inference from named Brazilian model lines & specific codes
  for (const def of BRAZILIAN_BRAND_REGISTRY) {
    if (def.modelPattern && def.modelPattern.test(normAll)) {
      return def.key;
    }
  }

  // Pass 2B: Dotted VW truck chassis pattern fallback (after MAN 28.440 / 29.440 / 33.440)
  if (VW_DOTTED_CHASSIS_FALLBACK.test(normAll)) {
    return 'volkswagen';
  }

  return 'generic';
}

export function resolveTruckBrandDisplayName(brandKey: TruckBrandKey, rawBrand = ''): string {
  const found = BRAZILIAN_BRAND_REGISTRY.find((def) => def.key === brandKey);
  if (found) return found.displayName.toUpperCase();
  return (rawBrand || 'PESADOS').trim().toUpperCase();
}

export function resolveTruckBrandProperName(brandKey: TruckBrandKey, rawBrand = ''): string {
  const found = BRAZILIAN_BRAND_REGISTRY.find((def) => def.key === brandKey);
  if (found) return found.displayName;
  return (rawBrand || '').trim();
}

/**
 * Strips leading brand word from a title so the model banner reads cleanly like "VM 330 Silo"
 * while the brand is represented by the 3D chrome vector emblem.
 */
export function stripLeadingBrandFromModelTitle(rawHeadline: string): {
  modelDisplay: string;
  detectedBrand: TruckBrandKey;
} {
  const clean = (rawHeadline || '').trim();
  const detectedBrand = detectTruckBrandKey('', '', clean);
  const def = BRAZILIAN_BRAND_REGISTRY.find((item) => item.key === detectedBrand);

  let stripped = clean;
  if (def) {
    stripped = stripped.replace(def.stripTokenPattern, ' ');
  }
  stripped = stripped
    .replace(/(?:[\s|•·–—-]+)?(?:ano\s*[:\-]?\s*)?(?:19|20)\d{2}(?:\s*[/\-]\s*(?:19|20)?\d{2})?\s*$/i, '')
    .replace(/\s+/g, ' ')
    .replace(/^[\s|•·–—\-/,:]+|[\s|•·–—\-/,:]+$/g, '')
    .trim();

  return {
    modelDisplay: stripped || clean,
    detectedBrand,
  };
}

export interface SmartVehicleTitleParts {
  brandKey: TruckBrandKey;
  brandDisplayName: string;
  isKnownBrand: boolean;
  /** Clean model-only headline without duplicate brand or duplicate year (e.g. "17.250 4x2", "Actros 2651 6x4 Teto Alto"). */
  modelTitle: string;
  /** Single deduplicated year label (e.g. "Ano 2012" or "Ano 2021/2022"). */
  yearLabel: string;
}

/**
 * Intelligent Brazilian Truck Title & Year Normalizer:
 * 1. Detects the exact manufacturer across marca / modelo / titulo (including typos & chassis codes).
 * 2. Removes redundant brand mentions from the title when the official brand emblem is shown.
 * 3. Eliminates EVERY duplicate or embedded year token (e.g. "2012", "2012/2012", "Ano 2012",
 *    "2021/2022", "(2014)", "| Ano 2014") while strictly protecting 4-digit model codes like
 *    Mercedes 1935/1938/1944/2036/2040/2044 or Ford 1119/1317/1519!
 * 4. Returns a single, crisp `yearLabel` so the year NEVER appears twice.
 */
export function buildSmartVehicleTitleParts(input: {
  marca?: string | null;
  modelo?: string | null;
  titulo?: string | null;
  tracao?: string | null;
  ano_fabricacao?: number | null;
  ano_modelo?: number | null;
}): SmartVehicleTitleParts {
  const rawMarca = (input.marca || '').trim();
  const rawModelo = (input.modelo || '').trim();
  const rawTitulo = (input.titulo || '').trim();
  const rawTracao = (input.tracao || '').trim();

  const brandKey = detectTruckBrandKey(rawMarca, rawModelo, rawTitulo);
  const isKnownBrand = brandKey !== 'generic';
  const brandDisplayName = resolveTruckBrandProperName(brandKey, rawMarca);
  const def = BRAZILIAN_BRAND_REGISTRY.find((item) => item.key === brandKey);

  // Extract explicit year pair or single year from fields (fallback to title if fields empty)
  const validYear = (n?: number | null): number | null =>
    typeof n === 'number' && Number.isFinite(n) && n >= 1960 && n <= 2035 ? Math.round(n) : null;

  let anoFab = validYear(input.ano_fabricacao);
  let anoMod = validYear(input.ano_modelo);

  if (!anoFab && !anoMod && rawTitulo) {
    const pairMatch = rawTitulo.match(/\b((?:19[789]|20[0-3])\d)\s*[/\-]\s*((?:19[789]|20[0-3])\d)\b/);
    if (pairMatch) {
      anoFab = Number(pairMatch[1]);
      anoMod = Number(pairMatch[2]);
    } else {
      const singleMatch = rawTitulo.match(/(?:\bano\s*[:\-]?\s*)?((?:19[89]|20[0-3])\d)\b/i);
      if (singleMatch) {
        anoFab = Number(singleMatch[1]);
        anoMod = Number(singleMatch[1]);
      }
    }
  }

  const yearLabel =
    anoFab && anoMod && anoFab !== anoMod
      ? `Ano ${anoFab}/${anoMod}`
      : anoMod || anoFab
        ? `Ano ${anoMod || anoFab}`
        : '';

  // Collect protected 4-digit numeric model codes so we never accidentally strip "1938" from "Mercedes 1938 S 2002"
  const protectedModelNumbers = new Set<string>();
  const modelNumbersMatch = rawModelo.match(/\b\d{4}\b/g);
  if (modelNumbersMatch) {
    modelNumbersMatch.forEach((num) => {
      // Only protect if it's NOT identical to the vehicle's actual fabrication/model year
      if (Number(num) !== anoFab && Number(num) !== anoMod) {
        protectedModelNumbers.add(num);
      }
    });
  }

  let working = rawTitulo || [rawModelo, rawTracao].filter(Boolean).join(' ') || rawMarca;

  // 1. Remove explicit "Ano YYYY/YYYY" or "Ano YYYY" or "Mod. YYYY" segments anywhere in the title
  working = working.replace(
    /(?:[|•·–—\-,]*\s*)?\b(?:ano(?:\s*\/\s*mod(?:elo)?)?|mod(?:elo)?)\s*[:\-]?\s*(?:19[6-9]\d|20[0-3]\d)(?:\s*[/\-]\s*(?:19[6-9]\d|20[0-3]\d|\d{2}))?\b/gi,
    ' '
  );

  // 2. Remove explicit year pairs like "2021/2022", "2012/2012", "2020-2021", "21/22"
  working = working.replace(
    /(?:[|•·–—\-,]*\s*)?\(?\b(?:19[6-9]\d|20[0-3]\d)\s*[/\-]\s*(?:19[6-9]\d|20[0-3]\d|\d{2})\b\)?/g,
    ' '
  );

  // 3. Remove any explicit occurrences of this truck's actual ano_fabricacao or ano_modelo
  const exactYears = Array.from(new Set([anoFab, anoMod].filter((y): y is number => Boolean(y))));
  for (const yr of exactYears) {
    const yrRe = new RegExp(`(?:[|•·–—\\-,]*\\s*)?\\(?\\b${yr}\\b\\)?`, 'g');
    working = working.replace(yrRe, ' ');
  }

  // 4. Remove any remaining standalone trailing year (1975..2035) that isn't a protected model code
  working = working.replace(
    /(?:[|•·–—\-,]*\s*)?\(?(\b(?:19[789]\d|20[0-3]\d)\b)\)?\s*$/g,
    (fullMatch, yrStr: string) => (protectedModelNumbers.has(yrStr) ? fullMatch : ' ')
  );

  // 5. Remove redundant brand token(s) when a dedicated realistic brand emblem is rendered
  if (isKnownBrand && def) {
    working = working.replace(def.stripTokenPattern, ' ');
  } else if (rawMarca) {
    // Even if generic, avoid brand duplication if it appears twice
    const esc = rawMarca.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const dupRe = new RegExp(`(\\b${esc}\\b)(?:\\s+\\1)+`, 'gi');
    working = working.replace(dupRe, '$1');
  }

  // 6. Clean up dangling punctuation, empty parentheses, and extra whitespace
  working = working
    .replace(/\(\s*\)/g, ' ')
    .replace(/\[\s*\]/g, ' ')
    .replace(/\s*[|•·–—]+\s*(?=[|•·–—]|$)/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s|•·–—\-/,:;]+|[\s|•·–—\-/,:;]+$/g, '')
    .trim();

  // Fallback if stripping removed everything (e.g. title was just "Volkswagen 2012")
  if (!working) {
    let fallbackModel = rawModelo;
    if (isKnownBrand && def && fallbackModel) {
      fallbackModel = fallbackModel.replace(def.stripTokenPattern, ' ').replace(/\s+/g, ' ').trim();
    }
    const parts = [fallbackModel, rawTracao].filter(Boolean);
    working = parts.join(' ').trim() || rawTitulo || brandDisplayName || 'Veículo Pesado';
  }

  return {
    brandKey,
    brandDisplayName: brandDisplayName || rawMarca || 'Veículo Pesado',
    isKnownBrand,
    modelTitle: working,
    yearLabel,
  };
}

/**
 * Splits a model headline into the Metallic Silver-White main model code (e.g. "VM 330")
 * and the vibrant Orange-Gold implement/highlight word (e.g. "Silo").
 */
export function splitModelMainAndHighlight(modelDisplay: string): {
  whitePart: string;
  orangePart: string;
} {
  const clean = (modelDisplay || 'Oferta Especial').trim().replace(/\s+/g, ' ');
  const words = clean.split(' ').filter(Boolean);
  if (words.length <= 1) {
    return { whitePart: clean, orangePart: '' };
  }
  if (words.length === 2) {
    return { whitePart: words[0], orangePart: words[1] };
  }
  if (/^\d/.test(words[1]) && words.length === 3) {
    return {
      whitePart: `${words[0]} ${words[1]}`,
      orangePart: words[2],
    };
  }
  return {
    whitePart: words.slice(0, -1).join(' '),
    orangePart: words[words.length - 1],
  };
}

// ============================================================================
// REALISTIC 3D METALLIC & ENAMEL STUDIO SHADING PRIMITIVES
// ============================================================================

function createChromeGradient(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number
): CanvasGradient {
  const grad = ctx.createLinearGradient(cx - r, cy - r, cx + r * 0.92, cy + r);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.16, '#f1f5f9');
  grad.addColorStop(0.32, '#94a3b8');
  grad.addColorStop(0.48, '#ffffff');
  grad.addColorStop(0.68, '#475569');
  grad.addColorStop(0.86, '#cbd5e1');
  grad.addColorStop(1, '#1e293b');
  return grad;
}

function createDarkChromeGradient(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number
): CanvasGradient {
  const grad = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
  grad.addColorStop(0, '#f8fafc');
  grad.addColorStop(0.25, '#94a3b8');
  grad.addColorStop(0.5, '#334155');
  grad.addColorStop(0.75, '#cbd5e1');
  grad.addColorStop(1, '#0f172a');
  return grad;
}

function drawGlassDomeSpecular(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  alpha = 0.36
): void {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();

  const gloss = ctx.createLinearGradient(cx, cy - r, cx, cy + r * 0.15);
  gloss.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
  gloss.addColorStop(0.6, `rgba(255, 255, 255, ${(alpha * 0.25).toFixed(3)})`);
  gloss.addColorStop(1, 'rgba(255, 255, 255, 0)');

  ctx.beginPath();
  ctx.ellipse(cx, cy - r * 0.42, r * 0.86, r * 0.56, 0, 0, Math.PI * 2);
  ctx.fillStyle = gloss;
  ctx.fill();
  ctx.restore();
}

function drawChromeOuterMedallion(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  innerFillTop = '#07142e',
  innerFillBot = '#020714',
  surface: EmblemSurfaceMode = 'dark'
): number {
  ctx.save();
  ctx.shadowColor = surface === 'light' ? 'rgba(15, 23, 42, 0.32)' : 'rgba(0, 0, 0, 0.72)';
  ctx.shadowBlur = Math.max(8, Math.round(radius * 0.3));
  ctx.shadowOffsetY = Math.max(2, Math.round(radius * 0.09));

  // Outer machined rim base
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fillStyle = surface === 'light' ? '#1e293b' : '#030816';
  ctx.fill();
  ctx.restore();

  // Outer 3D Chrome Bevel Ring
  const outerRingW = Math.max(3, radius * 0.14);
  const ringRadius = radius - outerRingW * 0.52;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, ringRadius, 0, Math.PI * 2);
  ctx.strokeStyle = createChromeGradient(ctx, cx, cy, radius);
  ctx.lineWidth = outerRingW;
  ctx.stroke();

  // Thin dark definition ring around outside edge (keeps chrome razor-sharp on light sky!)
  ctx.beginPath();
  ctx.arc(cx, cy, radius - 0.6, 0, Math.PI * 2);
  ctx.strokeStyle = surface === 'light' ? 'rgba(15, 23, 42, 0.45)' : 'rgba(255, 255, 255, 0.25)';
  ctx.lineWidth = Math.max(1, radius * 0.024);
  ctx.stroke();

  // Inner enamel recess
  const innerR = radius - outerRingW * 1.02;
  const bgGrad = ctx.createRadialGradient(
    cx - innerR * 0.28,
    cy - innerR * 0.32,
    innerR * 0.06,
    cx,
    cy,
    innerR
  );
  bgGrad.addColorStop(0, innerFillTop);
  bgGrad.addColorStop(1, innerFillBot);
  ctx.beginPath();
  ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
  ctx.fillStyle = bgGrad;
  ctx.fill();

  // Crisp inner shadow + specular rim
  ctx.beginPath();
  ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
  ctx.lineWidth = Math.max(1, radius * 0.025);
  ctx.stroke();
  ctx.restore();

  return innerR;
}

/**
 * Renders an authentic, studio-lit 3D Metallic/Enamel Truck or Implement Brand Emblem
 * at `(cx, cy)` with outer `radius`. Automatically adapts contact shadow & edge definition
 * for `'light'` (Universal Light-Sky Poster) and `'dark'` (Navy / Studio) backgrounds.
 */
export function drawTruckBrandEmblemBadge(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  brandKey: TruckBrandKey,
  rawBrandName = '',
  surface: EmblemSurfaceMode = 'dark'
): void {
  ctx.save();

  switch (brandKey) {
    // =========================================================================
    // 1. MERCEDES-BENZ — 3D Machined Chrome Three-Pointed Star in Laurel/Chrome Ring
    // =========================================================================
    case 'mercedes': {
      const innerR = drawChromeOuterMedallion(ctx, cx, cy, radius, '#13274d', '#030816', surface);
      const starR = innerR * 0.94;
      const chromeGrad = createChromeGradient(ctx, cx, cy, starR);

      ctx.save();
      // Machined inner metallic star ring
      ctx.beginPath();
      ctx.arc(cx, cy, starR, 0, Math.PI * 2);
      ctx.strokeStyle = chromeGrad;
      ctx.lineWidth = Math.max(2.6, radius * 0.09);
      ctx.stroke();

      // Subtle inner shadow beneath the star
      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
      ctx.shadowBlur = Math.max(4, radius * 0.14);
      ctx.shadowOffsetY = Math.max(1.5, radius * 0.05);

      const angles = [-Math.PI / 2, Math.PI / 6, (5 * Math.PI) / 6];
      const innerWaist = starR * 0.21;
      const tipLen = starR - radius * 0.035;

      // Base star silhouette for unified drop shadow
      ctx.beginPath();
      for (let i = 0; i < 3; i++) {
        const a = angles[i];
        const aLeft = a - Math.PI / 3;
        const tipX = cx + Math.cos(a) * tipLen;
        const tipY = cy + Math.sin(a) * tipLen;
        const leftX = cx + Math.cos(aLeft) * innerWaist;
        const leftY = cy + Math.sin(aLeft) * innerWaist;
        if (i === 0) ctx.moveTo(leftX, leftY);
        else ctx.lineTo(leftX, leftY);
        ctx.lineTo(tipX, tipY);
      }
      ctx.closePath();
      ctx.fillStyle = '#cbd5e1';
      ctx.fill();
      ctx.restore();

      // 6 precision 3D beveled chrome facets (bright specular left vs shaded gunmetal right)
      for (let i = 0; i < 3; i++) {
        const a = angles[i];
        const aLeft = a - Math.PI / 3;
        const aRight = a + Math.PI / 3;

        const tipX = cx + Math.cos(a) * tipLen;
        const tipY = cy + Math.sin(a) * tipLen;
        const leftX = cx + Math.cos(aLeft) * innerWaist;
        const leftY = cy + Math.sin(aLeft) * innerWaist;
        const rightX = cx + Math.cos(aRight) * innerWaist;
        const rightY = cy + Math.sin(aRight) * innerWaist;

        // Bright machined face
        const lightFace = ctx.createLinearGradient(cx, cy, tipX, tipY);
        lightFace.addColorStop(0, '#ffffff');
        lightFace.addColorStop(0.55, '#e2e8f0');
        lightFace.addColorStop(1, '#f8fafc');
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(tipX, tipY);
        ctx.lineTo(leftX, leftY);
        ctx.closePath();
        ctx.fillStyle = lightFace;
        ctx.fill();

        // Dark beveled face
        const darkFace = ctx.createLinearGradient(cx, cy, tipX, tipY);
        darkFace.addColorStop(0, '#475569');
        darkFace.addColorStop(0.5, '#94a3b8');
        darkFace.addColorStop(1, '#334155');
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(tipX, tipY);
        ctx.lineTo(rightX, rightY);
        ctx.closePath();
        ctx.fillStyle = darkFace;
        ctx.fill();

        // Razor-sharp central spine highlight
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(tipX, tipY);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.lineWidth = Math.max(0.8, radius * 0.02);
        ctx.stroke();
      }

      drawGlassDomeSpecular(ctx, cx, cy, innerR, 0.24);
      ctx.restore();
      break;
    }

    // =========================================================================
    // 2. VOLKSWAGEN (VWCO) — Authentic Interlocking Chrome VW on Glossy Cobalt Dome
    // =========================================================================
    case 'volkswagen': {
      const innerR = drawChromeOuterMedallion(ctx, cx, cy, radius, '#1d4ed8', '#06164a', surface);
      const r = innerR * 0.86;
      const chromeGrad = createChromeGradient(ctx, cx, cy, r);

      ctx.save();
      // Drop shadow for 3D embossed VW letters
      ctx.shadowColor = 'rgba(2, 6, 23, 0.65)';
      ctx.shadowBlur = Math.max(3, radius * 0.1);
      ctx.shadowOffsetY = Math.max(1.5, radius * 0.045);

      ctx.strokeStyle = chromeGrad;
      ctx.lineWidth = Math.max(2.8, radius * 0.115);
      ctx.lineCap = 'butt';
      ctx.lineJoin = 'miter';
      ctx.miterLimit = 3;

      // Precision inner chrome ring
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();

      // Clip strokes cleanly inside the chrome ring
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.clip();

      // Top "V" touching upper inner rim cleanly
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.42, cy - r * 0.94);
      ctx.lineTo(cx, cy - r * 0.02);
      ctx.lineTo(cx + r * 0.42, cy - r * 0.94);
      ctx.stroke();

      // Bottom "W" touching side & bottom inner rim cleanly
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.82, cy - r * 0.48);
      ctx.lineTo(cx - r * 0.34, cy + r * 0.82);
      ctx.lineTo(cx, cy + r * 0.12);
      ctx.lineTo(cx + r * 0.34, cy + r * 0.82);
      ctx.lineTo(cx + r * 0.82, cy - r * 0.48);
      ctx.stroke();

      // Signature thin cobalt separation notch between V apex and W peak
      ctx.shadowColor = 'transparent';
      ctx.strokeStyle = '#09226b';
      ctx.lineWidth = Math.max(1.8, radius * 0.055);
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.28, cy + r * 0.05);
      ctx.lineTo(cx + r * 0.28, cy + r * 0.05);
      ctx.stroke();
      ctx.restore();

      drawGlassDomeSpecular(ctx, cx, cy, innerR, 0.34);
      break;
    }

    // =========================================================================
    // 3. VOLVO — Authentic 3D Chrome Iron Mark (Ring + Diagonal Arrow + Royal Blue Bar)
    // =========================================================================
    case 'volvo': {
      ctx.save();
      ctx.shadowColor = surface === 'light' ? 'rgba(15, 23, 42, 0.35)' : 'rgba(0, 0, 0, 0.78)';
      ctx.shadowBlur = Math.max(8, Math.round(radius * 0.26));
      ctx.shadowOffsetY = Math.max(2.5, Math.round(radius * 0.09));

      const ringR = radius * 0.72;
      const ringW = Math.max(4.5, radius * 0.21);

      // Subtle inner backing disc so the Iron Mark stays crisp over light or dark skies
      ctx.beginPath();
      ctx.arc(cx, cy, ringR + ringW * 0.25, 0, Math.PI * 2);
      ctx.fillStyle = surface === 'light' ? '#0f172a' : 'rgba(2, 8, 23, 0.9)';
      ctx.fill();

      const chromeGrad = createChromeGradient(ctx, cx, cy, radius);

      // 45° Top-Right Iron Mark Arrow Shaft
      const angle = -Math.PI / 4;
      const tipDist = radius * 1.02;
      const tipX = cx + Math.cos(angle) * tipDist;
      const tipY = cy + Math.sin(angle) * tipDist;
      const shaftStartDist = ringR + ringW * 0.18;
      const shaftStartX = cx + Math.cos(angle) * shaftStartDist;
      const shaftStartY = cy + Math.sin(angle) * shaftStartDist;

      ctx.strokeStyle = chromeGrad;
      ctx.lineWidth = Math.max(3.8, radius * 0.165);
      ctx.lineCap = 'butt';
      ctx.beginPath();
      ctx.moveTo(shaftStartX, shaftStartY);
      ctx.lineTo(tipX - Math.cos(angle) * radius * 0.08, tipY - Math.sin(angle) * radius * 0.08);
      ctx.stroke();

      // Square-cut Volvo arrow head wings at top-right
      const wingLen = radius * 0.34;
      ctx.fillStyle = chromeGrad;
      ctx.beginPath();
      ctx.moveTo(tipX, tipY);
      ctx.lineTo(tipX - wingLen, tipY);
      ctx.lineTo(tipX - wingLen, tipY + radius * 0.13);
      ctx.lineTo(tipX - radius * 0.13, tipY + radius * 0.13);
      ctx.lineTo(tipX - radius * 0.13, tipY + wingLen);
      ctx.lineTo(tipX, tipY + wingLen);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.45)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Main 3D Brushed-Chrome Circle Ring
      ctx.beginPath();
      ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
      ctx.strokeStyle = chromeGrad;
      ctx.lineWidth = ringW;
      ctx.stroke();

      // Dark outer & inner ring edge definition (makes chrome pop on light sky!)
      ctx.shadowColor = 'transparent';
      ctx.beginPath();
      ctx.arc(cx, cy, ringR + ringW * 0.5, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.5)';
      ctx.lineWidth = Math.max(1.1, radius * 0.025);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy, ringR - ringW * 0.48, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.lineWidth = Math.max(1.4, radius * 0.032);
      ctx.stroke();

      // Royal Blue horizontal VOLVO bar with metallic bevel
      const barW = (ringR + ringW * 0.58) * 2;
      const barH = Math.max(13, Math.round(radius * 0.34));
      const barX = cx - barW / 2;
      const barY = cy - barH / 2;

      drawRoundedRectPath(ctx, barX, barY, barW, barH, Math.max(2, radius * 0.045));
      const blueBarGrad = ctx.createLinearGradient(barX, barY, barX, barY + barH);
      blueBarGrad.addColorStop(0, '#2563eb');
      blueBarGrad.addColorStop(0.45, '#1e3a8a');
      blueBarGrad.addColorStop(1, '#0c1c54');
      ctx.fillStyle = blueBarGrad;
      ctx.fill();

      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = Math.max(1.5, radius * 0.038);
      ctx.stroke();

      // Spaced Egyptian-serif "V O L V O" wordmark
      const fontSize = Math.max(8, Math.round(barH * 0.64));
      ctx.fillStyle = '#ffffff';
      ctx.font = `900 ${fontSize}px "Georgia", ${FONT_DISPLAY_HEAVY}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('V O L V O', cx, cy + radius * 0.015);
      ctx.restore();
      break;
    }

    // =========================================================================
    // 4. SCANIA — Authentic Chrome Medallion with Crowned Crimson & Gold Griffin
    // =========================================================================
    case 'scania': {
      const innerR = drawChromeOuterMedallion(ctx, cx, cy, radius, '#102a6b', '#040d29', surface);
      const chromeGrad = createChromeGradient(ctx, cx, cy, innerR);

      ctx.save();
      // Silver inner spoked-wheel ring (historic Scania-Vabis bicycle crank ring)
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.72)';
      ctx.lineWidth = Math.max(1.6, radius * 0.045);
      ctx.beginPath();
      ctx.arc(cx, cy, innerR * 0.84, 0, Math.PI * 2);
      ctx.stroke();

      // Subtle silver gear spokes at 45°, 135°, 225°, 315°
      for (let i = 0; i < 4; i++) {
        const a = Math.PI / 4 + (i * Math.PI) / 2;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * innerR * 0.62, cy + Math.sin(a) * innerR * 0.62);
        ctx.lineTo(cx + Math.cos(a) * innerR * 0.84, cy + Math.sin(a) * innerR * 0.84);
        ctx.stroke();
      }

      // Crimson-Red & Gold Crowned Griffin Head (centered upper half)
      const gY = cy - innerR * 0.14;
      const gR = innerR * 0.48;

      // Golden 3-point Royal Crown
      const crownGrad = ctx.createLinearGradient(cx - gR * 0.4, gY - gR, cx + gR * 0.4, gY - gR * 0.3);
      crownGrad.addColorStop(0, '#fef08a');
      crownGrad.addColorStop(0.55, '#facc15');
      crownGrad.addColorStop(1, '#d97706');
      ctx.fillStyle = crownGrad;
      ctx.beginPath();
      ctx.moveTo(cx - gR * 0.34, gY - gR * 0.38);
      ctx.lineTo(cx - gR * 0.42, gY - gR * 0.88);
      ctx.lineTo(cx - gR * 0.14, gY - gR * 0.6);
      ctx.lineTo(cx + gR * 0.04, gY - gR * 0.98);
      ctx.lineTo(cx + gR * 0.2, gY - gR * 0.58);
      ctx.lineTo(cx + gR * 0.44, gY - gR * 0.82);
      ctx.lineTo(cx + gR * 0.34, gY - gR * 0.36);
      ctx.closePath();
      ctx.fill();

      // Crimson Griffin head & hooked eagle beak
      const redGrad = ctx.createLinearGradient(cx - gR * 0.6, gY - gR * 0.4, cx + gR * 0.6, gY + gR * 0.5);
      redGrad.addColorStop(0, '#ef4444');
      redGrad.addColorStop(0.6, '#dc2626');
      redGrad.addColorStop(1, '#991b1b');
      ctx.fillStyle = redGrad;
      ctx.beginPath();
      ctx.moveTo(cx - gR * 0.56, gY + gR * 0.48);
      ctx.quadraticCurveTo(cx - gR * 0.68, gY - gR * 0.2, cx - gR * 0.18, gY - gR * 0.42);
      ctx.lineTo(cx + gR * 0.36, gY - gR * 0.38);
      ctx.quadraticCurveTo(cx + gR * 0.86, gY - gR * 0.24, cx + gR * 0.72, gY + gR * 0.08);
      ctx.quadraticCurveTo(cx + gR * 0.42, gY + gR * 0.02, cx + gR * 0.22, gY + gR * 0.14);
      ctx.quadraticCurveTo(cx + gR * 0.48, gY + gR * 0.28, cx + gR * 0.15, gY + gR * 0.48);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = Math.max(0.8, radius * 0.022);
      ctx.stroke();

      // Golden griffin eye dot
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(cx + gR * 0.12, gY - gR * 0.14, Math.max(1.3, radius * 0.042), 0, Math.PI * 2);
      ctx.fill();

      // Metallic Navy & Chrome SCANIA Ribbon across lower half
      const barW = radius * 1.64;
      const barH = Math.max(12, Math.round(radius * 0.31));
      const barX = cx - barW / 2;
      const barY = cy + radius * 0.2;
      drawRoundedRectPath(ctx, barX, barY, barW, barH, Math.max(3, radius * 0.06));
      ctx.fillStyle = '#07163b';
      ctx.fill();
      ctx.strokeStyle = chromeGrad;
      ctx.lineWidth = Math.max(1.5, radius * 0.04);
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = `900 ${Math.max(8, Math.round(barH * 0.68))}px ${FONT_DISPLAY_HEAVY}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('SCANIA', cx, barY + barH * 0.53);

      drawGlassDomeSpecular(ctx, cx, cy, innerR, 0.24);
      ctx.restore();
      break;
    }

    // =========================================================================
    // 5. FORD — Authentic Centennial Chrome-Framed Sapphire Blue Oval
    // =========================================================================
    case 'ford': {
      ctx.save();
      const ovalRx = radius * 1.06;
      const ovalRy = radius * 0.62;
      const chromeGrad = createChromeGradient(ctx, cx, cy, ovalRx);

      ctx.shadowColor = surface === 'light' ? 'rgba(15, 23, 42, 0.35)' : 'rgba(0, 0, 0, 0.72)';
      ctx.shadowBlur = Math.max(8, radius * 0.26);
      ctx.shadowOffsetY = Math.max(2.5, radius * 0.09);

      // Rich sapphire blue oval fill
      ctx.beginPath();
      ctx.ellipse(cx, cy, ovalRx, ovalRy, 0, 0, Math.PI * 2);
      const blueOval = ctx.createRadialGradient(
        cx - ovalRx * 0.2,
        cy - ovalRy * 0.35,
        ovalRy * 0.08,
        cx,
        cy,
        ovalRx
      );
      blueOval.addColorStop(0, '#3b82f6');
      blueOval.addColorStop(0.55, '#1d4ed8');
      blueOval.addColorStop(1, '#0c2368');
      ctx.fillStyle = blueOval;
      ctx.fill();

      // Thick machined chrome oval bezel
      ctx.strokeStyle = chromeGrad;
      ctx.lineWidth = Math.max(3, radius * 0.115);
      ctx.stroke();
      ctx.restore();

      // Subtle dark outer hairline for contrast on sky background
      ctx.beginPath();
      ctx.ellipse(cx, cy, ovalRx + radius * 0.055, ovalRy + radius * 0.055, 0, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.42)';
      ctx.lineWidth = 1.1;
      ctx.stroke();

      // Inner white classic pinstripe oval
      ctx.beginPath();
      ctx.ellipse(cx, cy, ovalRx * 0.87, ovalRy * 0.81, 0, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
      ctx.lineWidth = Math.max(1.2, radius * 0.032);
      ctx.stroke();

      // Upper specular glass reflection inside oval
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(cx, cy, ovalRx * 0.92, ovalRy * 0.88, 0, 0, Math.PI * 2);
      ctx.clip();
      const gloss = ctx.createLinearGradient(cx, cy - ovalRy, cx, cy);
      gloss.addColorStop(0, 'rgba(255, 255, 255, 0.38)');
      gloss.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = gloss;
      ctx.fillRect(cx - ovalRx, cy - ovalRy, ovalRx * 2, ovalRy);
      ctx.restore();

      // Iconic White Script "Ford"
      ctx.fillStyle = '#ffffff';
      ctx.font = `italic 900 ${Math.max(12, Math.round(radius * 0.62))}px "Georgia", "Times New Roman", serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Ford', cx, cy + radius * 0.02);
      break;
    }

    // =========================================================================
    // 6. IVECO — Authentic Chrome & Anthracite Shield with Crimson/White IVECO
    // =========================================================================
    case 'iveco': {
      const innerR = drawChromeOuterMedallion(ctx, cx, cy, radius, '#1e293b', '#090f1f', surface);

      ctx.save();
      // Dynamic metallic crimson top/bottom accent arcs
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = Math.max(2.4, radius * 0.075);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(cx, cy, innerR * 0.78, -Math.PI * 0.74, -Math.PI * 0.26);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, innerR * 0.78, Math.PI * 0.26, Math.PI * 0.74);
      ctx.stroke();

      // Bold geometric metallic IVECO wordmark
      const fontSz = Math.max(10, Math.round(radius * 0.4));
      ctx.fillStyle = '#ffffff';
      ctx.font = `900 ${fontSz}px ${FONT_DISPLAY_HEAVY}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('IVECO', cx, cy + radius * 0.02);

      drawGlassDomeSpecular(ctx, cx, cy, innerR, 0.26);
      ctx.restore();
      break;
    }

    // =========================================================================
    // 7. DAF — Authentic Chrome Medallion + Bold DAF + Dutch Red Signature Bar
    // =========================================================================
    case 'daf': {
      const innerR = drawChromeOuterMedallion(ctx, cx, cy, radius, '#17367a', '#061336', surface);
      ctx.save();
      ctx.fillStyle = '#ffffff';
      ctx.font = `900 ${Math.max(12, Math.round(radius * 0.52))}px ${FONT_DISPLAY_HEAVY}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('DAF', cx, cy - radius * 0.06);

      // Signature vibrant red Dutch bar with slight bevel
      const barW = innerR * 1.24;
      const barH = Math.max(3.5, radius * 0.11);
      const rg = ctx.createLinearGradient(cx - barW / 2, cy, cx + barW / 2, cy);
      rg.addColorStop(0, '#dc2626');
      rg.addColorStop(0.5, '#ef4444');
      rg.addColorStop(1, '#b91c1c');
      drawRoundedRectPath(ctx, cx - barW / 2, cy + radius * 0.22, barW, barH, barH / 2);
      ctx.fillStyle = rg;
      ctx.fill();

      drawGlassDomeSpecular(ctx, cx, cy, innerR, 0.28);
      ctx.restore();
      break;
    }

    // =========================================================================
    // 8. MAN — Authentic Chrome Arch + Bold MAN + Subtle Lion Accent
    // =========================================================================
    case 'man': {
      const innerR = drawChromeOuterMedallion(ctx, cx, cy, radius, '#14264f', '#040a1a', surface);
      const chromeGrad = createChromeGradient(ctx, cx, cy, innerR);

      ctx.save();
      // Signature MAN brushed-chrome top arch
      ctx.strokeStyle = chromeGrad;
      ctx.lineWidth = Math.max(2.6, radius * 0.085);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(cx, cy + innerR * 0.14, innerR * 0.74, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();

      // Bold geometric MAN lettering
      ctx.fillStyle = '#ffffff';
      ctx.font = `900 ${Math.max(12, Math.round(radius * 0.48))}px ${FONT_DISPLAY_HEAVY}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('MAN', cx, cy + radius * 0.04);

      // Crimson-red precision base bar
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(cx - innerR * 0.48, cy + innerR * 0.44, innerR * 0.96, Math.max(2.2, radius * 0.065));

      drawGlassDomeSpecular(ctx, cx, cy, innerR, 0.25);
      ctx.restore();
      break;
    }

    // =========================================================================
    // 9. HYUNDAI — Authentic Chrome Oval + Sculpted Slanted "H"
    // =========================================================================
    case 'hyundai': {
      ctx.save();
      const ovalRx = radius * 1.04;
      const ovalRy = radius * 0.62;
      const chromeGrad = createChromeGradient(ctx, cx, cy, ovalRx);

      ctx.shadowColor = surface === 'light' ? 'rgba(15, 23, 42, 0.34)' : 'rgba(0, 0, 0, 0.72)';
      ctx.shadowBlur = Math.max(8, radius * 0.25);
      ctx.shadowOffsetY = Math.max(2, radius * 0.08);

      ctx.beginPath();
      ctx.ellipse(cx, cy, ovalRx, ovalRy, 0, 0, Math.PI * 2);
      const hg = ctx.createRadialGradient(cx, cy - ovalRy * 0.2, ovalRy * 0.1, cx, cy, ovalRx);
      hg.addColorStop(0, '#1e3a8a');
      hg.addColorStop(1, '#081436');
      ctx.fillStyle = hg;
      ctx.fill();
      ctx.strokeStyle = chromeGrad;
      ctx.lineWidth = Math.max(3, radius * 0.11);
      ctx.stroke();
      ctx.restore();

      // Sculpted slanted Hyundai "H"
      ctx.save();
      ctx.strokeStyle = chromeGrad;
      ctx.lineWidth = Math.max(3.2, radius * 0.125);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - ovalRx * 0.48, cy + ovalRy * 0.64);
      ctx.lineTo(cx - ovalRx * 0.18, cy - ovalRy * 0.62);
      ctx.moveTo(cx + ovalRx * 0.18, cy + ovalRy * 0.62);
      ctx.lineTo(cx + ovalRx * 0.48, cy - ovalRy * 0.64);
      ctx.moveTo(cx - ovalRx * 0.34, cy + ovalRy * 0.14);
      ctx.quadraticCurveTo(cx, cy - ovalRy * 0.12, cx + ovalRx * 0.34, cy - ovalRy * 0.14);
      ctx.stroke();
      ctx.restore();
      break;
    }

    // =========================================================================
    // 10. AGRALE — Brazilian Crimson & Steel Industrial Badge
    // =========================================================================
    case 'agrale': {
      const innerR = drawChromeOuterMedallion(ctx, cx, cy, radius, '#b91c1c', '#450a0a', surface);
      ctx.save();
      // Dynamic white/silver double curve emblem above wordmark
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(2.4, radius * 0.075);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - innerR * 0.48, cy - innerR * 0.15);
      ctx.quadraticCurveTo(cx, cy - innerR * 0.62, cx + innerR * 0.48, cy - innerR * 0.15);
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = `900 ${Math.max(8, Math.round(radius * 0.31))}px ${FONT_DISPLAY_HEAVY}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('AGRALE', cx, cy + innerR * 0.22);
      drawGlassDomeSpecular(ctx, cx, cy, innerR, 0.28);
      ctx.restore();
      break;
    }

    // =========================================================================
    // 11. FOTON — Cobalt Metallic Shield with 3-Band Chrome Diamond
    // =========================================================================
    case 'foton': {
      const innerR = drawChromeOuterMedallion(ctx, cx, cy, radius, '#1d4ed8', '#081b4b', surface);
      const chromeGrad = createChromeGradient(ctx, cx, cy, innerR);
      ctx.save();
      const d = innerR * 0.56;
      ctx.strokeStyle = chromeGrad;
      ctx.lineWidth = Math.max(2.6, radius * 0.09);
      ctx.lineJoin = 'round';
      // Outer diamond triangle
      ctx.beginPath();
      ctx.moveTo(cx, cy - d);
      ctx.lineTo(cx + d * 1.05, cy + d * 0.25);
      ctx.lineTo(cx, cy + d * 0.86);
      ctx.lineTo(cx - d * 1.05, cy + d * 0.25);
      ctx.closePath();
      ctx.stroke();
      // Inner chevron bar
      ctx.beginPath();
      ctx.moveTo(cx - d * 0.58, cy + d * 0.15);
      ctx.lineTo(cx, cy - d * 0.36);
      ctx.lineTo(cx + d * 0.58, cy + d * 0.15);
      ctx.stroke();
      drawGlassDomeSpecular(ctx, cx, cy, innerR, 0.28);
      ctx.restore();
      break;
    }

    // =========================================================================
    // 12. JAC MOTORS — Brushed-Chrome Minimalist Badge
    // =========================================================================
    case 'jac': {
      const innerR = drawChromeOuterMedallion(ctx, cx, cy, radius, '#1e293b', '#020617', surface);
      const chromeGrad = createChromeGradient(ctx, cx, cy, innerR);
      ctx.save();
      ctx.strokeStyle = chromeGrad;
      ctx.lineWidth = Math.max(2.2, radius * 0.065);
      ctx.beginPath();
      ctx.ellipse(cx, cy, innerR * 0.82, innerR * 0.52, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = `900 ${Math.max(11, Math.round(radius * 0.44))}px ${FONT_DISPLAY_HEAVY}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('JAC', cx, cy + radius * 0.02);
      drawGlassDomeSpecular(ctx, cx, cy, innerR, 0.28);
      ctx.restore();
      break;
    }

    // =========================================================================
    // 13. SINOTRUK (CNHTC) — Crimson & Chrome Geometric Gear Triangle
    // =========================================================================
    case 'sinotruk': {
      const innerR = drawChromeOuterMedallion(ctx, cx, cy, radius, '#dc2626', '#7f1d1d', surface);
      const chromeGrad = createChromeGradient(ctx, cx, cy, innerR);
      ctx.save();
      const s = innerR * 0.58;
      ctx.fillStyle = chromeGrad;
      ctx.beginPath();
      ctx.moveTo(cx, cy - s * 1.05);
      ctx.lineTo(cx + s * 0.96, cy + s * 0.72);
      ctx.lineTo(cx - s * 0.96, cy + s * 0.72);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#991b1b';
      ctx.beginPath();
      ctx.arc(cx, cy + s * 0.14, s * 0.34, 0, Math.PI * 2);
      ctx.fill();
      drawGlassDomeSpecular(ctx, cx, cy, innerR, 0.28);
      ctx.restore();
      break;
    }

    // =========================================================================
    // 14. SHACMAN — Gloss Black & Chrome Winged S-Diamond
    // =========================================================================
    case 'shacman': {
      const innerR = drawChromeOuterMedallion(ctx, cx, cy, radius, '#1e293b', '#020617', surface);
      const chromeGrad = createChromeGradient(ctx, cx, cy, innerR);
      ctx.save();
      ctx.strokeStyle = chromeGrad;
      ctx.lineWidth = Math.max(2.6, radius * 0.085);
      ctx.beginPath();
      ctx.moveTo(cx - innerR * 0.65, cy - innerR * 0.22);
      ctx.lineTo(cx, cy - innerR * 0.64);
      ctx.lineTo(cx + innerR * 0.65, cy - innerR * 0.22);
      ctx.lineTo(cx + innerR * 0.42, cy + innerR * 0.52);
      ctx.lineTo(cx - innerR * 0.42, cy + innerR * 0.52);
      ctx.closePath();
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = `900 ${Math.max(12, Math.round(radius * 0.52))}px ${FONT_DISPLAY_HEAVY}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('S', cx, cy + radius * 0.03);
      drawGlassDomeSpecular(ctx, cx, cy, innerR, 0.28);
      ctx.restore();
      break;
    }

    // =========================================================================
    // 15. INTERNATIONAL — Orange-Red & Chrome Industrial Diamond
    // =========================================================================
    case 'international': {
      const innerR = drawChromeOuterMedallion(ctx, cx, cy, radius, '#ea580c', '#7c2d12', surface);
      ctx.save();
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(cx - innerR * 0.82, cy - innerR * 0.24, innerR * 1.64, innerR * 0.48);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(cx - innerR * 0.82, cy - innerR * 0.24, innerR * 1.64, innerR * 0.48);
      ctx.fillStyle = '#ffffff';
      ctx.font = `900 ${Math.max(8, Math.round(radius * 0.34))}px ${FONT_DISPLAY_HEAVY}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('INTL', cx, cy + radius * 0.01);
      drawGlassDomeSpecular(ctx, cx, cy, innerR, 0.26);
      ctx.restore();
      break;
    }

    // =========================================================================
    // 16. RENAULT — 3D Faceted Chrome Diamond Lozenge
    // =========================================================================
    case 'renault': {
      const innerR = drawChromeOuterMedallion(ctx, cx, cy, radius, '#1e293b', '#020617', surface);
      const chromeGrad = createChromeGradient(ctx, cx, cy, innerR);
      ctx.save();
      const rx = innerR * 0.52;
      const ry = innerR * 0.78;
      ctx.strokeStyle = chromeGrad;
      ctx.lineWidth = Math.max(3, radius * 0.11);
      ctx.lineJoin = 'miter';
      ctx.beginPath();
      ctx.moveTo(cx, cy - ry);
      ctx.lineTo(cx + rx, cy);
      ctx.lineTo(cx, cy + ry);
      ctx.lineTo(cx - rx, cy);
      ctx.closePath();
      ctx.stroke();
      drawGlassDomeSpecular(ctx, cx, cy, innerR, 0.26);
      ctx.restore();
      break;
    }

    // =========================================================================
    // 17. MITSUBISHI FUSO — 3 Faceted Crimson Diamonds inside Chrome Ring
    // =========================================================================
    case 'mitsubishi': {
      const innerR = drawChromeOuterMedallion(ctx, cx, cy, radius, '#f8fafc', '#cbd5e1', surface);
      ctx.save();
      const d = innerR * 0.38;
      const drawDiamond = (angle: number) => {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(angle);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(-d * 0.52, -d * 0.92);
        ctx.lineTo(0, -d * 1.84);
        ctx.lineTo(d * 0.52, -d * 0.92);
        ctx.closePath();
        ctx.fillStyle = '#dc2626';
        ctx.fill();
        ctx.strokeStyle = '#7f1d1d';
        ctx.lineWidth = 0.8;
        ctx.stroke();
        ctx.restore();
      };
      drawDiamond(0);
      drawDiamond((2 * Math.PI) / 3);
      drawDiamond((4 * Math.PI) / 3);
      drawGlassDomeSpecular(ctx, cx, cy, innerR, 0.24);
      ctx.restore();
      break;
    }

    // =========================================================================
    // 18. CHEVROLET / GMC — 3D Golden Chrome Bowtie
    // =========================================================================
    case 'chevrolet': {
      const innerR = drawChromeOuterMedallion(ctx, cx, cy, radius, '#1e293b', '#020617', surface);
      ctx.save();
      const bw = innerR * 0.84;
      const bh = innerR * 0.32;
      const g = ctx.createLinearGradient(cx - bw, cy - bh, cx + bw, cy + bh);
      g.addColorStop(0, '#fef08a');
      g.addColorStop(0.5, '#eab308');
      g.addColorStop(1, '#a16207');
      ctx.beginPath();
      ctx.moveTo(cx - bw, cy - bh * 0.6);
      ctx.lineTo(cx - bw * 0.32, cy - bh * 0.6);
      ctx.lineTo(cx - bw * 0.24, cy - bh);
      ctx.lineTo(cx + bw * 0.36, cy - bh);
      ctx.lineTo(cx + bw * 0.28, cy - bh * 0.6);
      ctx.lineTo(cx + bw, cy - bh * 0.6);
      ctx.lineTo(cx + bw * 0.82, cy + bh * 0.6);
      ctx.lineTo(cx + bw * 0.24, cy + bh * 0.6);
      ctx.lineTo(cx + bw * 0.16, cy + bh);
      ctx.lineTo(cx - bw * 0.42, cy + bh);
      ctx.lineTo(cx - bw * 0.34, cy + bh * 0.6);
      ctx.lineTo(cx - bw * 0.88, cy + bh * 0.6);
      ctx.closePath();
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = Math.max(1.5, radius * 0.045);
      ctx.stroke();
      drawGlassDomeSpecular(ctx, cx, cy, innerR, 0.25);
      ctx.restore();
      break;
    }

    // =========================================================================
    // 19. FIAT — Crimson Chrome-Rimmed Medallion
    // =========================================================================
    case 'fiat': {
      const innerR = drawChromeOuterMedallion(ctx, cx, cy, radius, '#dc2626', '#7f1d1d', surface);
      ctx.save();
      ctx.fillStyle = '#ffffff';
      ctx.font = `900 ${Math.max(11, Math.round(radius * 0.45))}px ${FONT_DISPLAY_HEAVY}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('FIAT', cx, cy + radius * 0.02);
      drawGlassDomeSpecular(ctx, cx, cy, innerR, 0.32);
      ctx.restore();
      break;
    }

    // =========================================================================
    // 20. KIA — Modern Connected Chrome Wordmark on Obsidian Disc
    // =========================================================================
    case 'kia': {
      const innerR = drawChromeOuterMedallion(ctx, cx, cy, radius, '#1e293b', '#020617', surface);
      ctx.save();
      ctx.fillStyle = '#ffffff';
      ctx.font = `italic 900 ${Math.max(12, Math.round(radius * 0.48))}px ${FONT_DISPLAY_HEAVY}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('KIA', cx, cy + radius * 0.02);
      drawGlassDomeSpecular(ctx, cx, cy, innerR, 0.28);
      ctx.restore();
      break;
    }

    // =========================================================================
    // 21. RANDON (Randoncorp) — Crimson-Red & Charcoal Dynamic Motion Crest
    // =========================================================================
    case 'randon': {
      const innerR = drawChromeOuterMedallion(ctx, cx, cy, radius, '#dc2626', '#7f1d1d', surface);
      ctx.save();
      // Dynamic white diagonal speed bars
      ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.beginPath();
      ctx.moveTo(cx - innerR * 0.48, cy - innerR * 0.32);
      ctx.lineTo(cx + innerR * 0.38, cy - innerR * 0.32);
      ctx.lineTo(cx + innerR * 0.24, cy - innerR * 0.14);
      ctx.lineTo(cx - innerR * 0.62, cy - innerR * 0.14);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.font = `italic 900 ${Math.max(8, Math.round(radius * 0.31))}px ${FONT_DISPLAY_HEAVY}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('RANDON', cx, cy + innerR * 0.22);
      drawGlassDomeSpecular(ctx, cx, cy, innerR, 0.28);
      ctx.restore();
      break;
    }

    // =========================================================================
    // 22. FACCHINI — Royal Blue, White & Crimson Accent Crest
    // =========================================================================
    case 'facchini': {
      const innerR = drawChromeOuterMedallion(ctx, cx, cy, radius, '#1d4ed8', '#0a1f5c', surface);
      ctx.save();
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(cx - innerR * 0.68, cy - innerR * 0.34, innerR * 1.36, Math.max(2.5, radius * 0.07));
      ctx.fillStyle = '#ffffff';
      ctx.font = `900 ${Math.max(8, Math.round(radius * 0.28))}px ${FONT_DISPLAY_HEAVY}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('FACCHINI', cx, cy + innerR * 0.08);
      drawGlassDomeSpecular(ctx, cx, cy, innerR, 0.28);
      ctx.restore();
      break;
    }

    // =========================================================================
    // 23. GUERRA — Deep Navy & Golden-Yellow Shield Crest
    // =========================================================================
    case 'guerra': {
      const innerR = drawChromeOuterMedallion(ctx, cx, cy, radius, '#0f2966', '#040d26', surface);
      ctx.save();
      ctx.fillStyle = '#facc15';
      ctx.fillRect(cx - innerR * 0.62, cy + innerR * 0.28, innerR * 1.24, Math.max(3, radius * 0.085));
      ctx.fillStyle = '#ffffff';
      ctx.font = `900 ${Math.max(8, Math.round(radius * 0.31))}px ${FONT_DISPLAY_HEAVY}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('GUERRA', cx, cy - innerR * 0.04);
      drawGlassDomeSpecular(ctx, cx, cy, innerR, 0.28);
      ctx.restore();
      break;
    }

    // =========================================================================
    // 24. LIBRELATO — Safety-Orange & Carbon-Black Dynamic Wing Crest
    // =========================================================================
    case 'librelato': {
      const innerR = drawChromeOuterMedallion(ctx, cx, cy, radius, '#1e293b', '#020617', surface);
      ctx.save();
      // Signature safety-orange dynamic "L" wing
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.moveTo(cx - innerR * 0.35, cy - innerR * 0.52);
      ctx.lineTo(cx - innerR * 0.06, cy - innerR * 0.52);
      ctx.lineTo(cx - innerR * 0.2, cy - innerR * 0.06);
      ctx.lineTo(cx + innerR * 0.44, cy - innerR * 0.06);
      ctx.lineTo(cx + innerR * 0.32, cy + innerR * 0.12);
      ctx.lineTo(cx - innerR * 0.52, cy + innerR * 0.12);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.font = `900 ${Math.max(7, Math.round(radius * 0.24))}px ${FONT_DISPLAY_HEAVY}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('LIBRELATO', cx, cy + innerR * 0.4);
      drawGlassDomeSpecular(ctx, cx, cy, innerR, 0.26);
      ctx.restore();
      break;
    }

    // =========================================================================
    // 25. NOMA — Cobalt-Blue & Crimson Aerodynamic Crest
    // =========================================================================
    case 'noma': {
      const innerR = drawChromeOuterMedallion(ctx, cx, cy, radius, '#1e40af', '#091a52', surface);
      ctx.save();
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.moveTo(cx - innerR * 0.6, cy + innerR * 0.36);
      ctx.lineTo(cx + innerR * 0.65, cy + innerR * 0.22);
      ctx.lineTo(cx + innerR * 0.58, cy + innerR * 0.38);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.font = `italic 900 ${Math.max(10, Math.round(radius * 0.42))}px ${FONT_DISPLAY_HEAVY}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('NOMA', cx, cy - innerR * 0.04);
      drawGlassDomeSpecular(ctx, cx, cy, innerR, 0.28);
      ctx.restore();
      break;
    }

    // =========================================================================
    // 26–29. RODOFORT, PASTRE, KRONE, ROSSETTI
    // =========================================================================
    case 'rodofort': {
      const innerR = drawChromeOuterMedallion(ctx, cx, cy, radius, '#b91c1c', '#1f2937', surface);
      ctx.save();
      ctx.fillStyle = '#ffffff';
      ctx.font = `900 ${Math.max(7, Math.round(radius * 0.25))}px ${FONT_DISPLAY_HEAVY}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('RODOFORT', cx, cy);
      drawGlassDomeSpecular(ctx, cx, cy, innerR, 0.26);
      ctx.restore();
      break;
    }

    case 'pastre': {
      const innerR = drawChromeOuterMedallion(ctx, cx, cy, radius, '#1d4ed8', '#0c2366', surface);
      ctx.save();
      ctx.fillStyle = '#ffffff';
      ctx.font = `italic 900 ${Math.max(8, Math.round(radius * 0.32))}px ${FONT_DISPLAY_HEAVY}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('PASTRE', cx, cy);
      drawGlassDomeSpecular(ctx, cx, cy, innerR, 0.28);
      ctx.restore();
      break;
    }

    case 'krone': {
      const innerR = drawChromeOuterMedallion(ctx, cx, cy, radius, '#15803d', '#052e16', surface);
      ctx.save();
      ctx.fillStyle = '#facc15';
      ctx.font = `900 ${Math.max(9, Math.round(radius * 0.35))}px ${FONT_DISPLAY_HEAVY}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('KRONE', cx, cy);
      drawGlassDomeSpecular(ctx, cx, cy, innerR, 0.26);
      ctx.restore();
      break;
    }

    case 'rossetti': {
      const innerR = drawChromeOuterMedallion(ctx, cx, cy, radius, '#0369a1', '#082f49', surface);
      ctx.save();
      ctx.fillStyle = '#ffffff';
      ctx.font = `900 ${Math.max(8, Math.round(radius * 0.27))}px ${FONT_DISPLAY_HEAVY}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('ROSSETTI', cx, cy);
      drawGlassDomeSpecular(ctx, cx, cy, innerR, 0.28);
      ctx.restore();
      break;
    }

    // =========================================================================
    // 30–34. HEAVY MACHINERY (CAT, JCB, CASE, NEW HOLLAND, JOHN DEERE)
    // =========================================================================
    case 'caterpillar': {
      const innerR = drawChromeOuterMedallion(ctx, cx, cy, radius, '#18181b', '#09090b', surface);
      ctx.save();
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.moveTo(cx, cy - innerR * 0.08);
      ctx.lineTo(cx + innerR * 0.34, cy + innerR * 0.44);
      ctx.lineTo(cx - innerR * 0.34, cy + innerR * 0.44);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.font = `900 ${Math.max(12, Math.round(radius * 0.52))}px ${FONT_DISPLAY_HEAVY}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('CAT', cx, cy - innerR * 0.14);
      drawGlassDomeSpecular(ctx, cx, cy, innerR, 0.22);
      ctx.restore();
      break;
    }

    case 'jcb': {
      const innerR = drawChromeOuterMedallion(ctx, cx, cy, radius, '#facc15', '#ca8a04', surface);
      ctx.save();
      ctx.fillStyle = '#09090b';
      ctx.font = `italic 900 ${Math.max(12, Math.round(radius * 0.52))}px ${FONT_DISPLAY_HEAVY}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('JCB', cx, cy + radius * 0.02);
      drawGlassDomeSpecular(ctx, cx, cy, innerR, 0.26);
      ctx.restore();
      break;
    }

    case 'case': {
      const innerR = drawChromeOuterMedallion(ctx, cx, cy, radius, '#dc2626', '#7f1d1d', surface);
      ctx.save();
      ctx.fillStyle = '#ffffff';
      ctx.font = `italic 900 ${Math.max(10, Math.round(radius * 0.42))}px ${FONT_DISPLAY_HEAVY}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('CASE', cx, cy + radius * 0.02);
      drawGlassDomeSpecular(ctx, cx, cy, innerR, 0.28);
      ctx.restore();
      break;
    }

    case 'newholland': {
      const innerR = drawChromeOuterMedallion(ctx, cx, cy, radius, '#1d4ed8', '#0a1f5c', surface);
      ctx.save();
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.moveTo(cx - innerR * 0.42, cy - innerR * 0.44);
      ctx.lineTo(cx + innerR * 0.42, cy - innerR * 0.44);
      ctx.lineTo(cx, cy + innerR * 0.46);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#0a1f5c';
      ctx.font = `900 ${Math.max(10, Math.round(radius * 0.36))}px ${FONT_DISPLAY_HEAVY}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('NH', cx, cy - innerR * 0.12);
      drawGlassDomeSpecular(ctx, cx, cy, innerR, 0.28);
      ctx.restore();
      break;
    }

    case 'johndeere': {
      const innerR = drawChromeOuterMedallion(ctx, cx, cy, radius, '#15803d', '#052e16', surface);
      ctx.save();
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = Math.max(2, radius * 0.07);
      ctx.beginPath();
      ctx.arc(cx, cy, innerR * 0.78, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#facc15';
      ctx.font = `900 ${Math.max(11, Math.round(radius * 0.44))}px ${FONT_DISPLAY_HEAVY}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('JD', cx, cy + radius * 0.02);
      drawGlassDomeSpecular(ctx, cx, cy, innerR, 0.26);
      ctx.restore();
      break;
    }

    // =========================================================================
    // GENERIC FALLBACK — Machined 3D Chrome Crest (never flat!)
    // =========================================================================
    default: {
      const innerR = drawChromeOuterMedallion(ctx, cx, cy, radius, '#102a66', '#040b1e', surface);
      const cleanBrand = (rawBrandName || '').trim();
      const words = cleanBrand.split(/[\s\-/]+/).filter(Boolean);
      const monogram =
        words.length >= 2
          ? `${words[0][0]}${words[1][0]}`.toUpperCase()
          : cleanBrand.length >= 2
            ? cleanBrand.slice(0, 2).toUpperCase()
            : 'CV';

      ctx.save();
      ctx.strokeStyle = createDarkChromeGradient(ctx, cx, cy, innerR);
      ctx.lineWidth = Math.max(1.4, radius * 0.04);
      ctx.beginPath();
      ctx.arc(cx, cy, innerR * 0.82, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = `900 ${Math.max(11, Math.round(radius * 0.56))}px ${FONT_DISPLAY_HEAVY}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(monogram, cx, cy + radius * 0.02);
      drawGlassDomeSpecular(ctx, cx, cy, innerR, 0.28);
      ctx.restore();
      break;
    }
  }

  ctx.restore();
}

/**
 * Renders a crisp transparent PNG data URL of any detected brand emblem for UI previews
 * (e.g. showing the recognized brand logo inside TruckDatasheetModal).
 */
export function renderBrandEmblemPreviewDataUrl(
  brandKey: TruckBrandKey,
  rawBrandName = '',
  sizePx = 96,
  surface: EmblemSurfaceMode = 'light'
): string | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  const pad = Math.round(sizePx * 0.14);
  canvas.width = sizePx;
  canvas.height = sizePx;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  drawTruckBrandEmblemBadge(
    ctx,
    sizePx / 2,
    sizePx / 2,
    (sizePx - pad * 2) / 2,
    brandKey,
    rawBrandName,
    surface
  );
  return canvas.toDataURL('image/png');
}
