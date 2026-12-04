import type { CategoriaVeiculo } from '../types';
import {
  ALL_CAMBIO_OPTIONS,
  ALL_CARROCERIA_OPTIONS,
  ALL_COMBUSTIVEL_OPTIONS,
  ALL_TRACAO_OPTIONS,
  VALID_VEHICLE_CATEGORIES,
} from '../data/vehicleCatalog';

export interface ParsedListingFields {
  perfil?: CategoriaVeiculo;
  marca?: string;
  modelo?: string;
  anoFabricacao?: number;
  anoModelo?: number;
  preco?: number;
  quilometragem?: number;
  cidade?: string;
  estado?: string;
  carroceria?: string;
  tracao?: string;
  cambio?: string;
  combustivel?: string;
  whatsapp?: string;
  descricaoLimpa?: string;
}

export interface ListingParseResult {
  fields: ParsedListingFields;
  filledFieldKeys: Array<keyof ParsedListingFields>;
  filledLabels: string[];
}

export const ALL_BRAZIL_UFS: ReadonlyArray<{ uf: string; name: string }> = [
  { uf: 'AC', name: 'Acre' },
  { uf: 'AL', name: 'Alagoas' },
  { uf: 'AP', name: 'Amapá' },
  { uf: 'AM', name: 'Amazonas' },
  { uf: 'BA', name: 'Bahia' },
  { uf: 'CE', name: 'Ceará' },
  { uf: 'DF', name: 'Distrito Federal' },
  { uf: 'ES', name: 'Espírito Santo' },
  { uf: 'GO', name: 'Goiás' },
  { uf: 'MA', name: 'Maranhão' },
  { uf: 'MT', name: 'Mato Grosso' },
  { uf: 'MS', name: 'Mato Grosso do Sul' },
  { uf: 'MG', name: 'Minas Gerais' },
  { uf: 'PA', name: 'Pará' },
  { uf: 'PB', name: 'Paraíba' },
  { uf: 'PR', name: 'Paraná' },
  { uf: 'PE', name: 'Pernambuco' },
  { uf: 'PI', name: 'Piauí' },
  { uf: 'RJ', name: 'Rio de Janeiro' },
  { uf: 'RN', name: 'Rio Grande do Norte' },
  { uf: 'RS', name: 'Rio Grande do Sul' },
  { uf: 'RO', name: 'Rondônia' },
  { uf: 'RR', name: 'Roraima' },
  { uf: 'SC', name: 'Santa Catarina' },
  { uf: 'SP', name: 'São Paulo' },
  { uf: 'SE', name: 'Sergipe' },
  { uf: 'TO', name: 'Tocantins' },
];

export const VALID_UF_SET = new Set(ALL_BRAZIL_UFS.map((item) => item.uf));

export const CARROCERIA_OPTIONS: readonly string[] = ALL_CARROCERIA_OPTIONS;

export const TRACAO_OPTIONS: readonly string[] = ALL_TRACAO_OPTIONS;

export const CAMBIO_OPTIONS: readonly string[] = ALL_CAMBIO_OPTIONS;

export const COMBUSTIVEL_OPTIONS: readonly string[] = ALL_COMBUSTIVEL_OPTIONS;

export const FIELD_LABELS_PT: Record<keyof ParsedListingFields, string> = {
  perfil: 'Categoria',
  marca: 'Marca',
  modelo: 'Modelo',
  anoFabricacao: 'Ano Fab.',
  anoModelo: 'Ano Mod.',
  preco: 'Preço',
  quilometragem: 'KM',
  cidade: 'Cidade',
  estado: 'UF',
  carroceria: 'Carroceria',
  tracao: 'Tração',
  cambio: 'Câmbio',
  combustivel: 'Combustível',
  whatsapp: 'WhatsApp',
  descricaoLimpa: 'Descrição',
};

interface BrandPattern {
  canonical: string;
  regex: RegExp;
  defaultPerfil?: CategoriaVeiculo;
}

const BRAND_PATTERNS: BrandPattern[] = [
  { canonical: 'Mercedes-Benz', regex: /\b(?:mercedes[\s-]*benz|mercedes|m[\s./-]*benz|mb)\b/i, defaultPerfil: 'caminhoes' },
  { canonical: 'Scania', regex: /\bscania\b/i, defaultPerfil: 'caminhoes' },
  { canonical: 'Volvo', regex: /\bvolvo\b/i, defaultPerfil: 'caminhoes' },
  { canonical: 'Volkswagen', regex: /\b(?:volkswagen|vw|volks)\b/i, defaultPerfil: 'caminhoes' },
  { canonical: 'Iveco', regex: /\biveco\b/i, defaultPerfil: 'caminhoes' },
  { canonical: 'DAF', regex: /\bdaf\b/i, defaultPerfil: 'caminhoes' },
  { canonical: 'Ford', regex: /\bford\b/i, defaultPerfil: 'caminhoes' },
  { canonical: 'MAN', regex: /\bman\s+(?:tgx|tgs|tgm|tgl)\b|\bman\b/i, defaultPerfil: 'caminhoes' },
  { canonical: 'Sinotruk', regex: /\bsinotruk\b/i, defaultPerfil: 'caminhoes' },
  { canonical: 'Hyundai', regex: /\bhyundai\b/i, defaultPerfil: 'caminhoes' },
  { canonical: 'JAC', regex: /\bjac\s*(?:motors|i?ev|hd)?\b/i, defaultPerfil: 'caminhoes' },
  { canonical: 'Foton', regex: /\bfoton\b/i, defaultPerfil: 'caminhoes' },
  { canonical: 'Agrale', regex: /\bagrale\b/i, defaultPerfil: 'caminhoes' },
  { canonical: 'Randon', regex: /\brandon\b/i, defaultPerfil: 'carretas' },
  { canonical: 'Facchini', regex: /\bfacchini\b/i, defaultPerfil: 'carretas' },
  { canonical: 'Guerra', regex: /\bguerra\b/i, defaultPerfil: 'carretas' },
  { canonical: 'Librelato', regex: /\blibrelato\b/i, defaultPerfil: 'carretas' },
  { canonical: 'Noma', regex: /\bnoma\b/i, defaultPerfil: 'carretas' },
  { canonical: 'Rodofort', regex: /\brodofort\b/i, defaultPerfil: 'carretas' },
  { canonical: 'Krone', regex: /\bkrone\b/i, defaultPerfil: 'carretas' },
  { canonical: 'Schiffer', regex: /\bschiffer\b/i, defaultPerfil: 'carretas' },
  { canonical: 'Caterpillar', regex: /\b(?:caterpillar|cat)\b/i, defaultPerfil: 'maquinas' },
  { canonical: 'Komatsu', regex: /\bkomatsu\b/i, defaultPerfil: 'maquinas' },
  { canonical: 'Case', regex: /\bcase\b/i, defaultPerfil: 'maquinas' },
  { canonical: 'JCB', regex: /\bjcb\b/i, defaultPerfil: 'maquinas' },
  { canonical: 'John Deere', regex: /\bjohn\s+deere\b/i, defaultPerfil: 'maquinas' },
  { canonical: 'New Holland', regex: /\bnew\s+holland\b/i, defaultPerfil: 'maquinas' },
  { canonical: 'XCMG', regex: /\bxcmg\b/i, defaultPerfil: 'maquinas' },
  { canonical: 'Sany', regex: /\bsany\b/i, defaultPerfil: 'maquinas' },
  { canonical: 'Bobcat', regex: /\bbobcat\b/i, defaultPerfil: 'maquinas' },
  { canonical: 'Marcopolo', regex: /\b(?:marcopolo|volare)\b/i, defaultPerfil: 'onibus' },
  { canonical: 'Comil', regex: /\bcomil\b/i, defaultPerfil: 'onibus' },
  { canonical: 'Caio', regex: /\bcaio\b/i, defaultPerfil: 'onibus' },
  { canonical: 'Mascarello', regex: /\bmascarello\b/i, defaultPerfil: 'onibus' },
  { canonical: 'Irizar', regex: /\birizar\b/i, defaultPerfil: 'onibus' },
  { canonical: 'Renault', regex: /\brenault\b/i, defaultPerfil: 'utilitarios' },
  { canonical: 'Fiat', regex: /\bfiat\b/i, defaultPerfil: 'utilitarios' },
  { canonical: 'Kia', regex: /\bkia\b/i, defaultPerfil: 'utilitarios' },
  { canonical: 'Massey Ferguson', regex: /\bmassey\s+ferguson\b/i, defaultPerfil: 'agricola' },
  { canonical: 'Valtra', regex: /\bvaltra\b/i, defaultPerfil: 'agricola' },
  { canonical: 'Case IH', regex: /\bcase\s+ih\b/i, defaultPerfil: 'agricola' },
  { canonical: 'Jacto', regex: /\bjacto\b/i, defaultPerfil: 'agricola' },
  { canonical: 'Stara', regex: /\bstara\b/i, defaultPerfil: 'agricola' },
];

// Well-known Brazilian heavy-transport hubs -> automatic UF inference if UF is omitted
const KNOWN_CITIES_UF: ReadonlyArray<{ city: string; normalized: string; uf: string }> = [
  { city: 'São Paulo', normalized: 'sao paulo', uf: 'SP' },
  { city: 'Campinas', normalized: 'campinas', uf: 'SP' },
  { city: 'Guarulhos', normalized: 'guarulhos', uf: 'SP' },
  { city: 'Ribeirão Preto', normalized: 'ribeirao preto', uf: 'SP' },
  { city: 'Sorocaba', normalized: 'sorocaba', uf: 'SP' },
  { city: 'Jundiaí', normalized: 'jundiai', uf: 'SP' },
  { city: 'São Bernardo do Campo', normalized: 'sao bernardo do campo', uf: 'SP' },
  { city: 'São José do Rio Preto', normalized: 'sao jose do rio preto', uf: 'SP' },
  { city: 'Santos', normalized: 'santos', uf: 'SP' },
  { city: 'Piracicaba', normalized: 'piracicaba', uf: 'SP' },
  { city: 'Curitiba', normalized: 'curitiba', uf: 'PR' },
  { city: 'São José dos Pinhais', normalized: 'sao jose dos pinhais', uf: 'PR' },
  { city: 'Londrina', normalized: 'londrina', uf: 'PR' },
  { city: 'Maringá', normalized: 'maringa', uf: 'PR' },
  { city: 'Cascavel', normalized: 'cascavel', uf: 'PR' },
  { city: 'Ponta Grossa', normalized: 'ponta grossa', uf: 'PR' },
  { city: 'Foz do Iguaçu', normalized: 'foz do iguacu', uf: 'PR' },
  { city: 'Joinville', normalized: 'joinville', uf: 'SC' },
  { city: 'Itajaí', normalized: 'itajai', uf: 'SC' },
  { city: 'Chapecó', normalized: 'chapeco', uf: 'SC' },
  { city: 'Blumenau', normalized: 'blumenau', uf: 'SC' },
  { city: 'Florianópolis', normalized: 'florianopolis', uf: 'SC' },
  { city: 'Criciúma', normalized: 'criciuma', uf: 'SC' },
  { city: 'Porto Alegre', normalized: 'porto alegre', uf: 'RS' },
  { city: 'Caxias do Sul', normalized: 'caxias do sul', uf: 'RS' },
  { city: 'Passo Fundo', normalized: 'passo fundo', uf: 'RS' },
  { city: 'Canoas', normalized: 'canoas', uf: 'RS' },
  { city: 'Pelotas', normalized: 'pelotas', uf: 'RS' },
  { city: 'Belo Horizonte', normalized: 'belo horizonte', uf: 'MG' },
  { city: 'Contagem', normalized: 'contagem', uf: 'MG' },
  { city: 'Betim', normalized: 'betim', uf: 'MG' },
  { city: 'Uberlândia', normalized: 'uberlandia', uf: 'MG' },
  { city: 'Uberaba', normalized: 'uberaba', uf: 'MG' },
  { city: 'Juiz de Fora', normalized: 'juiz de fora', uf: 'MG' },
  { city: 'Goiânia', normalized: 'goiania', uf: 'GO' },
  { city: 'Aparecida de Goiânia', normalized: 'aparecida de goiania', uf: 'GO' },
  { city: 'Anápolis', normalized: 'anapolis', uf: 'GO' },
  { city: 'Rio Verde', normalized: 'rio verde', uf: 'GO' },
  { city: 'Cuiabá', normalized: 'cuiaba', uf: 'MT' },
  { city: 'Rondonópolis', normalized: 'rondonopolis', uf: 'MT' },
  { city: 'Sinop', normalized: 'sinop', uf: 'MT' },
  { city: 'Sorriso', normalized: 'sorriso', uf: 'MT' },
  { city: 'Campo Grande', normalized: 'campo grande', uf: 'MS' },
  { city: 'Dourados', normalized: 'dourados', uf: 'MS' },
  { city: 'Rio de Janeiro', normalized: 'rio de janeiro', uf: 'RJ' },
  { city: 'Duque de Caxias', normalized: 'duque de caxias', uf: 'RJ' },
  { city: 'Vitória', normalized: 'vitoria', uf: 'ES' },
  { city: 'Serra', normalized: 'serra', uf: 'ES' },
  { city: 'Salvador', normalized: 'salvador', uf: 'BA' },
  { city: 'Feira de Santana', normalized: 'feira de santana', uf: 'BA' },
  { city: 'Luís Eduardo Magalhães', normalized: 'luis eduardo magalhaes', uf: 'BA' },
  { city: 'Recife', normalized: 'recife', uf: 'PE' },
  { city: 'Fortaleza', normalized: 'fortaleza', uf: 'CE' },
  { city: 'Brasília', normalized: 'brasilia', uf: 'DF' },
  { city: 'Belém', normalized: 'belem', uf: 'PA' },
  { city: 'Manaus', normalized: 'manaus', uf: 'AM' },
  { city: 'Palmas', normalized: 'palmas', uf: 'TO' },
];

function stripAccents(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function normalizeTwoDigitYear(twoDigit: number): number {
  const currentTwoDigit = new Date().getFullYear() % 100;
  return twoDigit <= currentTwoDigit + 2 ? 2000 + twoDigit : 1900 + twoDigit;
}

function parseBrazilianNumber(raw: string): number | null {
  const trimmed = raw.trim().replace(/\s+/g, '').replace(/[.,]+$/, '');
  if (!trimmed) return null;
  // Format with decimal comma e.g. 580.000,00 or 330000,50
  if (trimmed.includes(',')) {
    const cleaned = trimmed.replace(/\./g, '').replace(',', '.');
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : null;
  }
  // Thousands dots e.g. 580.000 or 1.250.000
  if (/^\d{1,3}(\.\d{3})+$/.test(trimmed)) {
    const n = Number(trimmed.replace(/\./g, ''));
    return Number.isFinite(n) ? n : null;
  }
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : null;
}

function extractPerfil(text: string, brandDefault?: CategoriaVeiculo): CategoriaVeiculo | undefined {
  const lower = stripAccents(text).toLowerCase();

  if (
    /\b(escavadeira|retroescavadeira|pa\s*carregadeira|carregadeira|motoniveladora|patrol|rolo\s*compactador|trator\s*de\s*esteira|empilhadeira|minicarregadeira|guindaste)\b/.test(
      lower
    )
  ) {
    return 'maquinas';
  }
  if (
    /\b(peca\s*avulsa|sucata|motor\s*completo\s*avulso|cambio\s*avulso|diferencial\s*avulso|eixo\s*avulso|kit\s*embreagem|turbina|bico\s*injetor|modulo\s*ecu)\b/.test(
      lower
    )
  ) {
    return 'pecas';
  }
  if (
    /\b(carreta|semi[\s-]*reboque|semirreboque|bitrem|rodotrem|vanderleia|ls\s*3\s*eixos|4\s*eixos\s*carreta)\b/.test(
      lower
    ) &&
    !/\b(engatado|conjunto\s*completo|cavalo\s*mecanico)\b/.test(lower)
  ) {
    return 'carretas';
  }
  if (
    /\b(implemento|bau\s*avulso|carroceria\s*avulsa|cacamba\s*avulsa|munck\s*avulso|plataforma\s*guincho\s*avulsa)\b/.test(
      lower
    )
  ) {
    return 'implementos';
  }
  if (
    /\b(onibus|micro[\s-]*onibus|rodoviario|double\s*decker|paradiso|viaggio|torino|volare)\b/.test(
      lower
    )
  ) {
    return 'onibus';
  }
  if (
    /\b(colheitadeira|pulverizador|plantadeira|trator\s*agricola|uniport|massey\s*ferguson|valtra)\b/.test(
      lower
    )
  ) {
    return 'agricola';
  }
  if (
    /\b(sprinter|ducato|master\s*furgao|transit|bongo|van\s*furgao|van\s*passageiros|utilitario)\b/.test(
      lower
    )
  ) {
    return 'utilitarios';
  }
  if (
    /\b(caminhao|cavalo\s*mecanico|trucado|bitruck|toco|3\/4|vuc|actros|atego|axor|accelo|constellation|delivery|meteor|fh\s*\d|fm\s*\d|vm\s*\d|r\s*\d{3}|s\s*\d{3}|g\s*\d{3}|p\s*\d{3}|hi[\s-]*way|s[\s-]*way|tector|stralis|cargo|xf\s*\d|cf\s*\d)\b/.test(
      lower
    )
  ) {
    return 'caminhoes';
  }
  return brandDefault;
}

function extractBrandAndModel(text: string): { marca?: string; modelo?: string; brandDefault?: CategoriaVeiculo } {
  let matchedBrand: BrandPattern | null = null;
  let brandMatchIndex = -1;
  let brandMatchLength = 0;

  for (const bp of BRAND_PATTERNS) {
    const m = bp.regex.exec(text);
    if (m) {
      if (brandMatchIndex === -1 || m.index < brandMatchIndex) {
        matchedBrand = bp;
        brandMatchIndex = m.index;
        brandMatchLength = m[0].length;
      }
    }
  }

  // Model keyword fallback even if brand is omitted (e.g., "Actros 2651", "FH 540", "Constellation 24.280")
  if (!matchedBrand) {
    const impliedBrands: Array<{ brand: string; regex: RegExp; defaultPerfil: CategoriaVeiculo }> = [
      { brand: 'Mercedes-Benz', regex: /\b(actros|axor|atego|accelo|atron|l[\s-]*1620|1620|1935|1938|2544|2651)\b/i, defaultPerfil: 'caminhoes' },
      { brand: 'Volvo', regex: /\b(fh\s*\d{3}|fm\s*\d{3}|fmx\s*\d{3}|vm\s*\d{3}|nh\s*\d{2,3})\b/i, defaultPerfil: 'caminhoes' },
      { brand: 'Scania', regex: /\b((?:r|s|g|p|ntg)\s*-?\s*(?:113|114|124|310|320|360|380|400|410|420|440|450|460|480|500|540|560|620|660)|highline|streamline)\b/i, defaultPerfil: 'caminhoes' },
      { brand: 'Volkswagen', regex: /\b(constellation|delivery|meteor|worker|titan|24[\s.-]*280|24[\s.-]*250|25[\s.-]*420|29[\s.-]*520)\b/i, defaultPerfil: 'caminhoes' },
      { brand: 'Iveco', regex: /\b(hi[\s-]*way|s[\s-]*way|stralis|tector|daily|eurocargo|trakker)\b/i, defaultPerfil: 'caminhoes' },
      { brand: 'DAF', regex: /\b(xf\s*\d{3}|cf\s*\d{3})\b/i, defaultPerfil: 'caminhoes' },
      { brand: 'Ford', regex: /\b(cargo\s*\d{4}|f[\s-]*4000|f[\s-]*350)\b/i, defaultPerfil: 'caminhoes' },
    ];
    for (const ib of impliedBrands) {
      const m = ib.regex.exec(text);
      if (m) {
        matchedBrand = { canonical: ib.brand, regex: ib.regex, defaultPerfil: ib.defaultPerfil };
        brandMatchIndex = m.index;
        brandMatchLength = 0; // keep model token intact
        break;
      }
    }
  }

  if (!matchedBrand) {
    return {};
  }

  // Extract model tokens right after brand match until stop delimiters / year / price / traction
  const afterBrand = text.slice(brandMatchIndex + brandMatchLength);
  const cleanedAfter = afterBrand.replace(/^[\s:/-]+/, '');

  const stopPattern =
    /(?:[,;\n|•]|\b(?:ano|mod(?:elo)?|fab(?:ricacao)?|valor|preco|preço|r\$|km|quilometragem|tracao|tração|cambio|câmbio|diesel|automatico|automático|automatizado|manual|unico|único|dono|revisado|whatsapp|zap|fone|tel|telefone|contato|em\s+[A-ZÀ-Ú]|cidade|4x2|6x2|6x4|8x2|8x4|4x4|toco|trucado|tracado|traçado|bitruck|cavalo|bau|baú|sider|graneleiro|cacamba|caçamba|prancha|tanque|com\s+\d)\b|\b(?:19|20)\d{2}\b|\b\d{2}\/\d{2}\b)/i;

  const stopMatch = stopPattern.exec(cleanedAfter);
  const rawCandidate = (stopMatch ? cleanedAfter.slice(0, stopMatch.index) : cleanedAfter.slice(0, 42))
    .replace(/[-–—/]+$/, '')
    .replace(/\s+/g, ' ')
    .trim();

  // Keep up to 4 meaningful tokens for the model name
  const tokens = rawCandidate
    .split(' ')
    .filter((tok) => tok.length > 0 && !/^(de|da|do|para|com|venda|vendo|oferta)$/i.test(tok))
    .slice(0, 4);

  const modelo = tokens.join(' ').trim();
  return {
    marca: matchedBrand.canonical,
    modelo: modelo.length >= 2 ? modelo : undefined,
    brandDefault: matchedBrand.defaultPerfil,
  };
}

function extractYears(text: string): { anoFabricacao?: number; anoModelo?: number } {
  const maxValidYear = new Date().getFullYear() + 2;

  // Pattern 1: 2020/2021 or 2020/21
  const fullSlash = /\b(19[89]\d|20[0-3]\d)\s*[/\-]\s*((?:19|20)?\d{2})\b/.exec(text);
  if (fullSlash) {
    const fab = Number(fullSlash[1]);
    const rawMod = Number(fullSlash[2]);
    const mod = fullSlash[2].length === 2 ? normalizeTwoDigitYear(rawMod) : rawMod;
    if (fab >= 1980 && fab <= maxValidYear && mod >= fab && mod <= fab + 2) {
      return { anoFabricacao: fab, anoModelo: mod };
    }
  }

  // Pattern 2: explicit "ano 20/21" or "20/21"
  const shortSlash = /\b(?:ano\s*)?([0-3]\d)\s*\/\s*([0-3]\d)\b/i.exec(text);
  if (shortSlash) {
    const fab = normalizeTwoDigitYear(Number(shortSlash[1]));
    const mod = normalizeTwoDigitYear(Number(shortSlash[2]));
    if (fab >= 1990 && fab <= maxValidYear && mod >= fab && mod <= fab + 1) {
      return { anoFabricacao: fab, anoModelo: mod };
    }
  }

  // Pattern 3: explicit "ano 2022" or "mod 2023"
  const explicitYear = /\b(?:ano|fab(?:rica[cç][aã]o)?|mod(?:elo)?)\s*[:.]?\s*(19[89]\d|20[0-3]\d)\b/i.exec(
    text
  );
  if (explicitYear) {
    const yr = Number(explicitYear[1]);
    if (yr >= 1980 && yr <= maxValidYear) {
      return { anoFabricacao: yr, anoModelo: yr };
    }
  }

  // Pattern 4: standalone plausible year 2005..current+1 not preceded by R$ or followed by km
  const standaloneRegex = /\b(20[0-2]\d)\b/g;
  let match: RegExpExecArray | null;
  while ((match = standaloneRegex.exec(text)) !== null) {
    const yr = Number(match[1]);
    if (yr < 1995 || yr > maxValidYear) continue;
    const before = text.slice(Math.max(0, match.index - 8), match.index);
    const after = text.slice(match.index + 4, match.index + 12);
    if (/r\$\s*$/i.test(before) || /^\s*(?:km|mil|\.\d{3})/i.test(after)) continue;
    return { anoFabricacao: yr, anoModelo: yr };
  }

  return {};
}

function extractPrice(text: string): number | undefined {
  // Pattern 1: "R$ 580.000,00" or "R$ 580 mil" or "R$ 420k"
  const currencyMatch =
    /r\$\s*([\d.,]+)\s*(mil|k)?\b/i.exec(text) ||
    /\b(?:valor|pre[cç]o|por|pedida|venda)\s*[:\-]?\s*(?:r\$\s*)?([\d.,]+)\s*(mil|k)?\b/i.exec(text);

  if (currencyMatch) {
    const base = parseBrazilianNumber(currencyMatch[1]);
    const suffix = (currencyMatch[2] || '').toLowerCase();
    if (base !== null && base > 0) {
      const val = suffix === 'mil' || suffix === 'k' ? Math.round(base * 1000) : Math.round(base);
      if (val >= 5000 && val <= 15000000) {
        return val;
      }
    }
  }

  // Pattern 2: "540 mil" without "km" after it
  const milRegex = /\b(\d{2,4}(?:[.,]\d{1,2})?)\s*mil\b(?!\s*(?:km|quil[oô]metros?))/gi;
  let m: RegExpExecArray | null;
  while ((m = milRegex.exec(text)) !== null) {
    const base = parseBrazilianNumber(m[1]);
    if (base !== null && base >= 15 && base <= 5000) {
      return Math.round(base * 1000);
    }
  }

  return undefined;
}

function extractKm(text: string): number | undefined {
  const lower = stripAccents(text).toLowerCase();
  if (/\b(?:0\s*km|zero\s*km|sem\s*uso)\b/.test(lower)) {
    return 0;
  }

  // "280 mil km", "185k km", "280.000 km", "310000km"
  const beforeKm = /\b([\d.,]+)\s*(mil|k)?\s*(?:km|quil[oô]metros?)\b/i.exec(text);
  if (beforeKm) {
    const base = parseBrazilianNumber(beforeKm[1]);
    const suffix = (beforeKm[2] || '').toLowerCase();
    if (base !== null && base >= 0) {
      const val = suffix === 'mil' || suffix === 'k' ? Math.round(base * 1000) : Math.round(base);
      if (val >= 0 && val <= 5000000) {
        return val;
      }
    }
  }

  // "km: 280.000" or "quilometragem 190 mil"
  const afterKm = /\b(?:km|quilometragem)\s*[:\-]?\s*([\d.,]+)\s*(mil|k)?\b/i.exec(text);
  if (afterKm) {
    const base = parseBrazilianNumber(afterKm[1]);
    const suffix = (afterKm[2] || '').toLowerCase();
    if (base !== null && base >= 0) {
      const val = suffix === 'mil' || suffix === 'k' ? Math.round(base * 1000) : Math.round(base);
      if (val >= 0 && val <= 5000000) {
        return val;
      }
    }
  }

  return undefined;
}

function extractTracao(text: string): string | undefined {
  const explicit = /\b(8x4|8x2|6x4|6x2|4x4|4x2)\b/i.exec(text);
  if (explicit) {
    return explicit[1].toLowerCase();
  }
  const lower = stripAccents(text).toLowerCase();
  if (/\bbitruck\b/.test(lower)) return '8x2';
  if (/\btracado\b/.test(lower)) return '6x4';
  if (/\b(?:trucado|truck)\b/.test(lower)) return '6x2';
  if (/\btoco\b/.test(lower)) return '4x2';
  return undefined;
}

function extractCambio(text: string): string | undefined {
  const lower = stripAccents(text).toLowerCase();
  if (/\b(?:automatizado|i[\s-]*shift|opticruise|powershift|v[\s-]*tronic|as[\s-]*tronic|traxon)\b/.test(lower)) {
    return 'Automatizado';
  }
  if (/\b(?:automatico|automatica)\b/.test(lower)) {
    return 'Automático';
  }
  if (/\b(?:manual|mecanico|cambio\s*zf\s*manual)\b/.test(lower)) {
    return 'Manual';
  }
  return undefined;
}

function extractCarroceria(text: string): string | undefined {
  const lower = stripAccents(text).toLowerCase();
  if (/\b(?:bau\s*frigorifico|frigorifico|camara\s*fria|refrigerado|thermo\s*king)\b/.test(lower)) {
    return 'Baú Frigorífico';
  }
  if (/\bsider\b/.test(lower)) return 'Sider';
  if (/\bbau\b/.test(lower)) return 'Baú';
  if (/\brodotrem\b/.test(lower)) return 'Rodotrem';
  if (/\bbitrem\b/.test(lower)) return 'Bitrem';
  if (/\bgraneleir[oa]\b/.test(lower)) return 'Graneleiro';
  if (/\b(?:cacamba|basculante)\b/.test(lower)) return 'Caçamba Basculante';
  if (/\bprancha\b/.test(lower)) return 'Prancha';
  if (/\btanque\b/.test(lower)) return 'Tanque';
  if (/\b(?:munck|guincho|plataforma)\b/.test(lower)) return 'Guincho / Munck';
  if (/\bboiadeir[oa]\b/.test(lower)) return 'Boiadeiro';
  if (/\bflorestal\b/.test(lower)) return 'Florestal';
  if (/\b(?:carreta\s*3\s*eixos|vanderleia|semi[\s-]*reboque)\b/.test(lower)) return 'Carreta 3 Eixos';
  if (/\b(?:no\s*chassi|chassi)\b/.test(lower)) return 'Chassi';
  if (/\b(?:carroceria\s*madeira|grade\s*baixa)\b/.test(lower)) return 'Carroceria Madeira';
  if (/\bcavalo\s*mecanico\b/.test(lower)) return 'Cavalo Mecânico';
  return undefined;
}

function extractCombustivel(text: string): string | undefined {
  const lower = stripAccents(text).toLowerCase();
  if (/\bdiesel\s*s[\s-]*10\b/.test(lower)) return 'Diesel S10';
  if (/\b(?:eletrico|100%\s*eletrico)\b/.test(lower)) return 'Elétrico';
  if (/\b(?:gnv|biometano|gas\s*natural)\b/.test(lower)) return 'GNV / Biometano';
  if (/\bflex\b/.test(lower)) return 'Flex';
  if (/\bdiesel\b/.test(lower)) return 'Diesel';
  return undefined;
}

function extractCityAndState(text: string): { cidade?: string; estado?: string } {
  // Pattern 1: "Cidade/UF" or "Cidade - UF" or "Cidade, UF"
  const cityUfRegex =
    /(?:^|[\s,•|·(]|em\s+|cidade\s*[:\-]?\s*)([A-ZÀ-Úa-zà-ú][A-Za-zÀ-ú]+(?:\s+(?:de|da|do|dos|das|e|[A-ZÀ-Úa-zà-ú][A-Za-zÀ-ú]+)){0,3})\s*(?:\/|\s-\s|,\s*)\s*([A-Z]{2})\b/g;

  const stopCityWords = new Set([
    'ano',
    'mod',
    'modelo',
    'diesel',
    'valor',
    'preco',
    'preço',
    'cambio',
    'câmbio',
    'tracao',
    'tração',
    'motor',
    'venda',
    'vendo',
    'whatsapp',
    'zap',
    'contato',
    'caminhao',
    'caminhão',
    'cavalo',
    'carreta',
    'scania',
    'volvo',
    'iveco',
    'mercedes',
    'ford',
    'volkswagen',
    'daf',
    'randon',
  ]);

  let m: RegExpExecArray | null;
  while ((m = cityUfRegex.exec(text)) !== null) {
    const rawCity = m[1].trim();
    const uf = m[2].toUpperCase();
    if (!VALID_UF_SET.has(uf)) continue;
    const words = rawCity.split(/\s+/);
    // Strip leading prepositions like "em Curitiba"
    const cleanedWords = words.filter(
      (w, idx) => !(idx === 0 && /^(?:em|na|no|de|local|cidade)$/i.test(w))
    );
    const candidateCity = cleanedWords.join(' ').trim();
    if (
      candidateCity.length >= 3 &&
      !stopCityWords.has(stripAccents(candidateCity).toLowerCase()) &&
      !stopCityWords.has(stripAccents(cleanedWords[0] || '').toLowerCase())
    ) {
      return { cidade: candidateCity, estado: uf };
    }
  }

  // Pattern 2: Known Brazilian transport hubs (even without separator like "Goiânia GO" or "Itajaí SC" or just "Curitiba")
  const normText = stripAccents(text).toLowerCase();
  for (const hub of KNOWN_CITIES_UF) {
    const re = new RegExp(`\\b${hub.normalized.replace(/\s+/g, '\\s+')}\\b`, 'i');
    if (re.test(normText)) {
      return { cidade: hub.city, estado: hub.uf };
    }
  }

  // Pattern 3: Standalone UF mentioned with "UF:" or "Estado:"
  const ufOnly = /\b(?:uf|estado)\s*[:\-]?\s*([A-Z]{2})\b/i.exec(text);
  if (ufOnly && VALID_UF_SET.has(ufOnly[1].toUpperCase())) {
    return { estado: ufOnly[1].toUpperCase() };
  }

  return {};
}

function extractWhatsapp(text: string): string | undefined {
  // wa.me/55...
  const waMe = /wa\.me\/(\d{10,13})/i.exec(text);
  if (waMe) {
    const digits = waMe[1];
    return digits.startsWith('55') ? digits : `55${digits}`;
  }

  // Brazilian mobile/landline with optional +55 and DDD: (41) 99988-7766, 19 9 8877-6655, 5541999887766
  const phoneRegex =
    /(?:\+?55\s*)?(?:\(?\d{2}\)?[\s.-]*)(?:9[\s.-]*)?\d{4}[\s.-]*\d{4}\b/g;

  let m: RegExpExecArray | null;
  while ((m = phoneRegex.exec(text)) !== null) {
    const digits = m[0].replace(/\D/g, '');
    if (digits.length === 10 || digits.length === 11) {
      return `55${digits}`;
    }
    if ((digits.length === 12 || digits.length === 13) && digits.startsWith('55')) {
      return digits;
    }
  }
  return undefined;
}

/**
 * Deterministic, instant Brazilian heavy-vehicle listing parser.
 * Extracts structured fields from pasted WhatsApp, OLX, Instagram, or free-text descriptions.
 */
export function parseListingDescription(rawText: string): ListingParseResult {
  const text = (rawText || '').trim();
  if (!text) {
    return { fields: {}, filledFieldKeys: [], filledLabels: [] };
  }

  const { marca, modelo, brandDefault } = extractBrandAndModel(text);
  const perfil = extractPerfil(text, brandDefault);
  const { anoFabricacao, anoModelo } = extractYears(text);
  const preco = extractPrice(text);
  const quilometragem = extractKm(text);
  const tracao = extractTracao(text);
  const cambio = extractCambio(text);
  const carroceria = extractCarroceria(text);
  const combustivel = extractCombustivel(text);
  const { cidade, estado } = extractCityAndState(text);
  const whatsapp = extractWhatsapp(text);

  const fields: ParsedListingFields = {};
  if (perfil) fields.perfil = perfil;
  if (marca) fields.marca = marca;
  if (modelo) fields.modelo = modelo;
  if (anoFabricacao !== undefined) fields.anoFabricacao = anoFabricacao;
  if (anoModelo !== undefined) fields.anoModelo = anoModelo;
  if (preco !== undefined) fields.preco = preco;
  if (quilometragem !== undefined) fields.quilometragem = quilometragem;
  if (cidade) fields.cidade = cidade;
  if (estado) fields.estado = estado;
  if (carroceria) fields.carroceria = carroceria;
  if (tracao) fields.tracao = tracao;
  if (cambio) fields.cambio = cambio;
  if (combustivel) fields.combustivel = combustivel;
  if (whatsapp) fields.whatsapp = whatsapp;

  return buildParseResult(fields);
}

export function sanitizeExtractedListingFields(raw: Record<string, unknown>): ParsedListingFields {
  const fields: ParsedListingFields = {};
  const validPerfis: readonly CategoriaVeiculo[] = VALID_VEHICLE_CATEGORIES;

  if (typeof raw.perfil === 'string' && validPerfis.includes(raw.perfil as CategoriaVeiculo)) {
    fields.perfil = raw.perfil as CategoriaVeiculo;
  }
  if (typeof raw.marca === 'string' && raw.marca.trim().length >= 2) {
    fields.marca = raw.marca.trim().slice(0, 60);
  }
  if (typeof raw.modelo === 'string' && raw.modelo.trim().length >= 1) {
    fields.modelo = raw.modelo.trim().slice(0, 80);
  }

  const maxYear = new Date().getFullYear() + 2;
  const fab = Number(raw.anoFabricacao);
  if (Number.isFinite(fab) && fab >= 1970 && fab <= maxYear) {
    fields.anoFabricacao = Math.round(fab);
  }
  const mod = Number(raw.anoModelo);
  if (Number.isFinite(mod) && mod >= 1970 && mod <= maxYear) {
    fields.anoModelo = Math.round(mod);
  }
  if (fields.anoFabricacao && !fields.anoModelo) {
    fields.anoModelo = fields.anoFabricacao;
  }

  const preco = Number(raw.preco);
  if (Number.isFinite(preco) && preco >= 1000 && preco <= 20000000) {
    fields.preco = Math.round(preco);
  }

  const km = Number(raw.quilometragem);
  if (Number.isFinite(km) && km >= 0 && km <= 5000000 && raw.quilometragem !== null && raw.quilometragem !== '') {
    fields.quilometragem = Math.round(km);
  }

  if (typeof raw.cidade === 'string' && raw.cidade.trim().length >= 2) {
    fields.cidade = raw.cidade.trim().slice(0, 60);
  }
  if (typeof raw.estado === 'string') {
    const uf = raw.estado.trim().toUpperCase();
    if (VALID_UF_SET.has(uf)) {
      fields.estado = uf;
    }
  }
  if (typeof raw.carroceria === 'string' && raw.carroceria.trim().length >= 2) {
    fields.carroceria = raw.carroceria.trim().slice(0, 50);
  }
  if (typeof raw.tracao === 'string' && raw.tracao.trim().length >= 2) {
    fields.tracao = raw.tracao.trim().slice(0, 20);
  }
  if (typeof raw.cambio === 'string' && raw.cambio.trim().length >= 2) {
    fields.cambio = raw.cambio.trim().slice(0, 30);
  }
  if (typeof raw.combustivel === 'string' && raw.combustivel.trim().length >= 2) {
    fields.combustivel = raw.combustivel.trim().slice(0, 30);
  }
  if (typeof raw.whatsapp === 'string') {
    const digits = raw.whatsapp.replace(/\D/g, '');
    if (digits.length === 10 || digits.length === 11) {
      fields.whatsapp = `55${digits}`;
    } else if ((digits.length === 12 || digits.length === 13) && digits.startsWith('55')) {
      fields.whatsapp = digits;
    }
  }
  if (typeof raw.descricaoLimpa === 'string' && raw.descricaoLimpa.trim().length >= 10) {
    fields.descricaoLimpa = raw.descricaoLimpa.trim().slice(0, 2000);
  }

  return fields;
}

export function mergeParsedListingFields(
  primary: ParsedListingFields,
  fallback: ParsedListingFields
): ListingParseResult {
  const merged: ParsedListingFields = { ...fallback };
  (Object.keys(primary) as Array<keyof ParsedListingFields>).forEach((key) => {
    const value = primary[key];
    if (value !== undefined && value !== '') {
      (merged as Record<string, unknown>)[key] = value;
    }
  });
  return buildParseResult(merged);
}

function buildParseResult(fields: ParsedListingFields): ListingParseResult {
  const keys = (Object.keys(fields) as Array<keyof ParsedListingFields>).filter(
    (key) => key !== 'descricaoLimpa' && fields[key] !== undefined && fields[key] !== ''
  );
  const labels = keys.map((key) => FIELD_LABELS_PT[key]);
  return {
    fields,
    filledFieldKeys: keys,
    filledLabels: labels,
  };
}
