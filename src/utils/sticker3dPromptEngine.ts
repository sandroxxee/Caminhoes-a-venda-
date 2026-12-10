export interface Sticker3DCustomizationPlan {
  stickers: {
    topLine1: string;
    topLine2: string;
    topRibbon: string;
    roundSealTop: string;
    roundSealBottom: string;
    brandLine: string;
    modelLine: string;
    modelTag: string;
    pill1: string;
    pill2: string;
    pill3: string;
    pill4: string;
    includePrice: boolean;
    priceLabel: string;
    priceCustomValue: string;
    priceSubline: string;
    priceBottomTag: string;
    ctaText: string;
    photoFilterPreset: 'natural' | 'vibrant' | 'warm_sunset' | 'high_contrast';
  };
  masterPromptPt: string;
  masterPromptEn: string;
  howToGuide: string;
  assistantSummary: string;
}

export interface Sticker3DVehicleContext {
  titulo?: string;
  marca?: string;
  modelo?: string;
  ano_fabricacao?: number | string;
  ano_modelo?: number | string;
  tracao?: string;
  preco?: number | string;
  preco_Formatado?: string;
  km?: number | string;
  cambio?: string;
  cidade?: string;
  estado?: string;
  descricao?: string;
}

function cleanUpper(text: string | undefined, fallback: string, maxLen = 44): string {
  const normalized = String(text || '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!normalized) return fallback;
  return normalized.slice(0, maxLen).toUpperCase();
}

export function buildLocalSticker3DPlan(
  vehicle: Sticker3DVehicleContext,
  instructionRaw = ''
): Sticker3DCustomizationPlan {
  const instruction = String(instructionRaw || '').trim();
  const lower = instruction.toLowerCase();

  const rawBrand = String(vehicle.marca || '').trim();
  const brandLine = cleanUpper(rawBrand || 'SCANIA', 'SCANIA', 22);

  let rawModel = String(vehicle.modelo || vehicle.titulo || 'T 113 H 360').trim();
  if (rawBrand && rawModel.toLowerCase().startsWith(rawBrand.toLowerCase())) {
    rawModel = rawModel.slice(rawBrand.length).trim();
  }
  const modelLine = cleanUpper(rawModel || 'T 113 H 360', 'T 113 H 360', 26);

  const yearFab = String(vehicle.ano_fabricacao || '1996').trim();
  const yearMod = String(vehicle.ano_modelo || yearFab || '1996').trim();
  const defaultYearPill = `ANO: ${yearFab} / ${yearMod}`;

  // Detect custom instructions from natural language prompt
  const wantsNoPrice =
    /sem\s+valor|sem\s+pre[cç]o|ocultar\s+valor|esconder\s+valor|s[oó]\s+consulta/i.test(lower);
  const wantsWithPrice =
    /com\s+valor|mostrar\s+valor|colocar\s+valor|exibir\s+valor|r\$\s*\d/i.test(lower);

  const priceMatch = instruction.match(/R\$\s*[\d.,]+/i);
  const formattedVehiclePrice =
    String(vehicle.preco_Formatado || '').trim() ||
    (typeof vehicle.preco === 'number' && vehicle.preco > 0
      ? vehicle.preco.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
      : 'R$ 178.000,00');

  const priceCustomValue = priceMatch
    ? priceMatch[0].toUpperCase().replace(/\s+/g, ' ')
    : formattedVehiclePrice;

  const includePrice = wantsNoPrice ? false : wantsWithPrice ? true : true;

  // Detect filter preset from prompt
  let photoFilterPreset: 'natural' | 'vibrant' | 'warm_sunset' | 'high_contrast' = 'vibrant';
  if (/p[oô]r\s+do\s+sol|quente|dourad|sunset/i.test(lower)) {
    photoFilterPreset = 'warm_sunset';
  } else if (/contraste|forte|nitid|hdr/i.test(lower)) {
    photoFilterPreset = 'high_contrast';
  } else if (/natural|original|sem\s+filtro/i.test(lower)) {
    photoFilterPreset = 'natural';
  }

  // Detect model tag
  let modelTag =
    /bicud/i.test(lower) || /113|112/i.test(modelLine)
      ? 'BICUDA · CLÁSSICO'
      : vehicle.tracao
        ? `${String(vehicle.tracao).toUpperCase()} · PRONTO P/ RODAR`
        : 'PROCEDÊNCIA · DESTAQUE';

  if (/abaixo\s+da\s+fipe|repasse/i.test(lower)) {
    modelTag = 'ABAIXO DA FIPE · REPASSE';
  }

  // Detect top crest lines
  let topLine1 = 'OPORTUNIDADE';
  let topLine2 = 'EM MÃOS';
  let topRibbon = 'OPORTUNIDADE DE NEGÓCIO';

  if (/raridade/i.test(lower)) {
    topLine1 = 'RARIDADE';
    topLine2 = 'EM MÃOS';
    topRibbon = 'RELÍQUIA PRONTA PARA RODAR';
  } else if (/oferta|queima|repasse/i.test(lower)) {
    topLine1 = 'OFERTA ÚNICA';
    topLine2 = 'EM MÃOS';
    topRibbon = 'CONDIÇÃO ESPECIAL · DIRETO';
  }

  // Detect 4 feature pills
  const pill1 = defaultYearPill;
  const pill2 = /revisad/i.test(lower)
    ? '100% REVISADO · TRABALHANDO'
    : 'MECÂNICA OK · TRABALHANDO';
  const pill3 = /interclima|rodoar|climatizador/i.test(lower)
    ? 'RODOAR · CLIMATIZADOR'
    : vehicle.tracao && vehicle.cambio
      ? `${String(vehicle.tracao).toUpperCase()} · CÂMBIO ${String(vehicle.cambio).toUpperCase()}`
      : 'RODOAR · CLIMATIZADOR';
  const pill4 = /pneu/i.test(lower)
    ? 'BOM DE PNEUS · PRONTO PARA RODAR'
    : 'BOM DE PNEUS · PRONTO PARA RODAR';

  const priceSubline = 'OU SOB CONSULTA · ACEITA PROPOSTA';
  const priceBottomTag = 'PRONTA ENTREGA · ENVIO IMEDIATO';
  const ctaText = 'FALE CONOSCO · ENVIAR MENSAGEM';

  const masterPromptPt = [
    `Crie um pôster comercial quadrado 1:1 (1080x1080) de alta conversão para venda de caminhão brasileiro, usando a foto real do caminhão ${brandLine} ${modelLine} (${yearFab}/${yearMod}) ocupando a tela inteira com nitidez fotográfica.`,
    `Aplique sobre a imagem adesivos 3D recortados (die-cut embossed stickers) com borda branca espessa de vinil, moldura metálica dourada chanfrada, fundo azul-marinho profundo (#0D2242) e sombra projetada realista:`,
    `1. Topo Central: Brasão 3D duplo com letras metálicas douradas chanfradas "${topLine1}" na primeira linha, letras prateadas 3D "${topLine2}" na segunda linha e faixa dourada estilo fita dobrada com "${topRibbon}".`,
    `2. Topo Direito: Selo circular 3D azul-marinho e dourado com contorno branco, ícone de caminhão expresso com raio no centro e texto curvo "• GRUPOS • / ENVIO RÁPIDO".`,
    `3. Esquerda Superior (inclinado -4 graus): Placa retangular 3D azul-marinho com borda dupla branca e dourada exibindo "${brandLine}" em prata 3D, "${modelLine}" em ouro 3D e etiqueta inferior branca com "${modelTag}".`,
    `4. Esquerda Inferior: 4 etiquetas 3D empilhadas em formato pílula com medalhão circular à esquerda: (1) branca com selo dourado "${pill1}"; (2) vermelha metálica com ícone de engrenagem "${pill2}"; (3) branca com check azul "${pill3}"; (4) branca com check azul "${pill4}".`,
    `5. Direita Inferior: Placa 3D de preço azul-marinho com moldura dourada chanfrada, aba superior dourada "VALOR:", valor em ouro 3D "${includePrice ? priceCustomValue : 'SOB CONSULTA'}", subtítulo "${priceSubline}" e etiqueta inferior branca "${priceBottomTag}".`,
    `6. Rodapé Central: Barra 3D azul-marinho com filete dourado, botão verde 3D brilhante com ícone do WhatsApp à esquerda e texto branco em relevo "${ctaText}".`,
  ].join('\n');

  const masterPromptEn = [
    `Create a high-converting 1:1 square commercial truck sales poster (1080x1080) featuring a full-bleed photorealistic Brazilian truck (${brandLine} ${modelLine}, year ${yearFab}/${yearMod}) in the center.`,
    `Overlay hyper-detailed 3D die-cut embossed vinyl stickers with thick white sticker borders, beveled metallic gold frames, deep navy blue (#0D2242) inner panels, and realistic drop shadows:`,
    `- Top Center: Two-tier 3D crest badge reading "${topLine1}" in 3D beveled gold lettering, "${topLine2}" in 3D silver lettering, and a gold swallowtail ribbon reading "${topRibbon}".`,
    `- Top Right: 3D circular die-cut seal with navy & gold rings, fast truck with lightning icon in the center, and curved text "• GRUPOS • / ENVIO RÁPIDO".`,
    `- Upper Left (tilted -4.2°): 3D navy plaque with white die-cut border and gold inner frame reading "${brandLine}" in 3D silver, "${modelLine}" in 3D gold, and a bottom white pill tag "${modelTag}".`,
    `- Bottom Left: 4 stacked 3D pill stickers with circular icon medallions on the left: (1) white pill "${pill1}", (2) glossy crimson red pill "${pill2}", (3) white pill "${pill3}", (4) white pill "${pill4}".`,
    `- Bottom Right: 3D gold-framed navy price plaque with top gold tab "VALOR:", 3D gold price "${includePrice ? priceCustomValue : 'SOB CONSULTA'}", subtext "${priceSubline}", and bottom white tag "${priceBottomTag}".`,
    `- Bottom Center: 3D navy & gold bar with a glossy green 3D WhatsApp button on the left and bold white text "${ctaText}".`,
  ].join('\n');

  const howToGuide = [
    `1. Escolha ou envie a foto do caminhão em formato horizontal ou quadrado com boa iluminação frontal/diagonal.`,
    `2. Selecione o modelo visual "Oportunidade 3D" no formato "Quadrado 1:1 (Grupos · Envio rápido)".`,
    `3. Ajuste ou peça no comando IA os textos dos 4 adesivos laterais, placa inclinada do modelo e placa de valor.`,
    `4. Clique em "Salvar PNG (1:1)" ou "Salvar JPG (1:1)" para baixar a arte final pronta para grupos de WhatsApp e redes sociais, ou copie o Prompt Mestre acima para usar em qualquer gerador de imagens.`,
  ].join('\n');

  return {
    stickers: {
      topLine1,
      topLine2,
      topRibbon,
      roundSealTop: 'GRUPOS',
      roundSealBottom: 'ENVIO RÁPIDO',
      brandLine,
      modelLine,
      modelTag,
      pill1,
      pill2,
      pill3,
      pill4,
      includePrice,
      priceLabel: 'VALOR:',
      priceCustomValue,
      priceSubline,
      priceBottomTag,
      ctaText,
      photoFilterPreset,
    },
    masterPromptPt,
    masterPromptEn,
    howToGuide,
    assistantSummary: instruction
      ? `Comando aplicado na arte 3D (${brandLine} ${modelLine}) e Prompt Mestre gerado com sucesso.`
      : `Padrão Oportunidade 3D (${brandLine} ${modelLine}) aplicado na arte e Prompt Mestre gerado.`,
  };
}
