export const VALID_BRAZIL_UFS = new Set([
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO',
  'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI',
  'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO',
]);

export function onlyDigits(raw: unknown): string {
  return typeof raw === 'string' ? raw.replace(/\D/g, '') : '';
}

export function isValidCpf(raw: string): boolean {
  const digits = onlyDigits(raw);
  if (digits.length !== 11) return false;
  if (/^(\d)\1{10}$/.test(digits)) return false;

  let sum = 0;
  for (let i = 0; i < 9; i++) {
    sum += Number(digits[i]) * (10 - i);
  }
  let rem = (sum * 10) % 11;
  if (rem === 10) rem = 0;
  if (rem !== Number(digits[9])) return false;

  sum = 0;
  for (let i = 0; i < 10; i++) {
    sum += Number(digits[i]) * (11 - i);
  }
  rem = (sum * 10) % 11;
  if (rem === 10) rem = 0;
  return rem === Number(digits[10]);
}

export function isValidCnpj(raw: string): boolean {
  const digits = onlyDigits(raw);
  if (digits.length !== 14) return false;
  if (/^(\d)\1{13}$/.test(digits)) return false;

  const weights1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    sum += Number(digits[i]) * weights1[i];
  }
  let rem = sum % 11;
  const d1 = rem < 2 ? 0 : 11 - rem;
  if (d1 !== Number(digits[12])) return false;

  const weights2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  sum = 0;
  for (let i = 0; i < 13; i++) {
    sum += Number(digits[i]) * weights2[i];
  }
  rem = sum % 11;
  const d2 = rem < 2 ? 0 : 11 - rem;
  return d2 === Number(digits[13]);
}

export function detectAndValidateDocument(raw: string): {
  valid: boolean;
  tipo?: 'CPF' | 'CNPJ';
  digits: string;
  masked?: string;
} {
  const digits = onlyDigits(raw);
  if (digits.length === 11 && isValidCpf(digits)) {
    return {
      valid: true,
      tipo: 'CPF',
      digits,
      masked: `***.***.***-${digits.slice(9)}`,
    };
  }
  if (digits.length === 14 && isValidCnpj(digits)) {
    return {
      valid: true,
      tipo: 'CNPJ',
      digits,
      masked: `**.***.***/****-${digits.slice(12)}`,
    };
  }
  return { valid: false, digits };
}

export function formatDocumentInput(raw: string): string {
  const digits = onlyDigits(raw).slice(0, 14);
  if (digits.length <= 11) {
    return digits
      .replace(/^(\d{3})(\d)/, '$1.$2')
      .replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3')
      .replace(/\.(\d{3})(\d)/, '.$1-$2');
  }
  return digits
    .replace(/^(\d{2})(\d)/, '$1.$2')
    .replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})(\d)/, '.$1/$2')
    .replace(/(\d{4})(\d)/, '$1-$2');
}

export type VerificationAdvertiserProfile =
  | 'particular'
  | 'proprietario'
  | 'revenda'
  | 'transportadora'
  | 'intermediario';

export type VerificationPhotoOrigin =
  | 'fotos_proprias'
  | 'autorizadas_proprietario'
  | 'banco_revenda';

export interface VerificationQuestionnaireInput {
  perfil: VerificationAdvertiserProfile;
  documento: string;
  whatsapp: string;
  cidade: string;
  estado: string;
  empresa_nome?: string;
  tipo_veiculo?: string;
  autorizacao_anunciar?: boolean;
  origem_fotos?: VerificationPhotoOrigin;
  confirma_procedencia: boolean;
}

export interface ValidatedVerificationQuestionnaire {
  perfil: VerificationAdvertiserProfile;
  documento_tipo: 'CPF' | 'CNPJ';
  documento_digits: string;
  documento_mascarado: string;
  whatsapp: string;
  cidade: string;
  estado: string;
  empresa_nome?: string;
  tipo_veiculo?: string;
  autorizacao_anunciar: boolean;
  origem_fotos: VerificationPhotoOrigin;
  confirma_procedencia: true;
}

const VALID_VERIFICATION_PROFILES = new Set<VerificationAdvertiserProfile>([
  'particular',
  'proprietario',
  'revenda',
  'transportadora',
  'intermediario',
]);

const VALID_PHOTO_ORIGINS = new Set<VerificationPhotoOrigin>([
  'fotos_proprias',
  'autorizadas_proprietario',
  'banco_revenda',
]);

export function validateVerificationQuestionnaire(
  raw: unknown
):
  | { ok: true; data: ValidatedVerificationQuestionnaire }
  | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Dados do questionário inválidos.' };
  }
  const body = raw as Record<string, unknown>;
  const rawPerfil = typeof body.perfil === 'string' ? body.perfil.trim().toLowerCase() : '';
  const perfil = VALID_VERIFICATION_PROFILES.has(rawPerfil as VerificationAdvertiserProfile)
    ? (rawPerfil as VerificationAdvertiserProfile)
    : null;
  if (!perfil) {
    return {
      ok: false,
      error: 'Selecione como você atua: Proprietário, Revenda, Transportadora ou Intermediário.',
    };
  }

  const doc = detectAndValidateDocument(typeof body.documento === 'string' ? body.documento : '');
  if (!doc.valid || !doc.tipo || !doc.masked) {
    return { ok: false, error: 'Informe um CPF (11 dígitos) ou CNPJ (14 dígitos) válido.' };
  }

  const rawWhatsapp = typeof body.whatsapp === 'string' ? body.whatsapp.trim() : '';
  const whatsappDigits = onlyDigits(rawWhatsapp);
  if (whatsappDigits.length < 10 || whatsappDigits.length > 13) {
    return { ok: false, error: 'Informe um número de WhatsApp válido com DDD.' };
  }

  const cidade =
    typeof body.cidade === 'string'
      ? body.cidade.replace(/[<>]/g, '').trim().slice(0, 60)
      : '';
  if (cidade.length < 2) {
    return { ok: false, error: 'Informe a cidade principal de atuação.' };
  }

  const estado =
    typeof body.estado === 'string' ? body.estado.trim().toUpperCase().slice(0, 2) : '';
  if (!VALID_BRAZIL_UFS.has(estado)) {
    return { ok: false, error: 'Selecione um estado (UF) válido.' };
  }

  const empresaNome =
    typeof body.empresa_nome === 'string'
      ? body.empresa_nome.replace(/[<>]/g, '').trim().slice(0, 90)
      : '';
  if ((perfil === 'revenda' || perfil === 'transportadora') && empresaNome.length < 2) {
    return { ok: false, error: 'Informe o nome da sua empresa, revenda ou transportadora.' };
  }

  const tipoVeiculo =
    typeof body.tipo_veiculo === 'string'
      ? body.tipo_veiculo.replace(/[<>]/g, '').trim().slice(0, 60)
      : undefined;

  const autorizacaoAnunciar =
    body.autorizacao_anunciar === undefined ? true : Boolean(body.autorizacao_anunciar);
  if (perfil === 'intermediario' && body.autorizacao_anunciar === false) {
    return {
      ok: false,
      error: 'Intermediários precisam confirmar autorização do proprietário para anunciar o veículo.',
    };
  }

  const rawOrigem = typeof body.origem_fotos === 'string' ? body.origem_fotos.trim() : '';
  const origemFotos: VerificationPhotoOrigin = VALID_PHOTO_ORIGINS.has(rawOrigem as VerificationPhotoOrigin)
    ? (rawOrigem as VerificationPhotoOrigin)
    : perfil === 'revenda'
      ? 'banco_revenda'
      : perfil === 'intermediario'
        ? 'autorizadas_proprietario'
        : 'fotos_proprias';

  if (body.confirma_procedencia !== true) {
    return {
      ok: false,
      error: 'Confirme a declaração de procedência e documentação regular dos veículos anunciados.',
    };
  }

  return {
    ok: true,
    data: {
      perfil,
      documento_tipo: doc.tipo,
      documento_digits: doc.digits,
      documento_mascarado: doc.masked,
      whatsapp: rawWhatsapp.replace(/[^\d+()\s-]/g, '').slice(0, 25),
      cidade,
      estado,
      ...(empresaNome ? { empresa_nome: empresaNome } : {}),
      ...(tipoVeiculo ? { tipo_veiculo: tipoVeiculo } : {}),
      autorizacao_anunciar: autorizacaoAnunciar,
      origem_fotos: origemFotos,
      confirma_procedencia: true,
    },
  };
}
