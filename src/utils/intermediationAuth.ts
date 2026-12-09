import type { TruckItem } from '../types';
import { formatBrazilianDocument } from './salesReceipt';
import { sanitizeSlug } from './truckDatasheet';

export type ExclusividadeTipo = 'exclusiva' | 'nao_exclusiva' | 'indefinido';

export interface IntermediationChannels {
  site: boolean;
  redesSociais: boolean;
  whatsapp: boolean;
  outros: boolean;
  outrosTexto: string;
}

export interface IntermediationAuthData {
  id: string;
  empresaIntermediadora: string;
  // Dados do proprietário
  proprietarioNome: string;
  proprietarioCpfCnpj: string;
  proprietarioRgCnh: string;
  proprietarioTelefone: string;
  proprietarioEndereco: string;
  // Dados do veículo
  marca: string;
  modelo: string;
  ano: string;
  placa: string;
  chassi: string;
  renavam: string;
  eixos: string;
  implemento: string;
  configuracao: string;
  acessorios: string;
  // Valores
  valorAnunciado: number | null;
  valorMinimoAutorizado: number | null;
  comissaoTexto: string;
  // Condições da autorização
  exclusividade: ExclusividadeTipo;
  prazoAutorizacao: string; // YYYY-MM-DD or empty for blank print line
  canais: IntermediationChannels;
  // Declarações & pendências conhecidas
  pendenciasConhecidas: string;
  // Local e data
  localAssinatura: string;
  dataAssinatura: string; // YYYY-MM-DD or empty for blank print line
  savedAtIso?: string;
}

const STORAGE_KEY = 'cav_saved_intermediation_auths_v1';

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function addDaysIsoDate(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export function formatIsoDateToBrParts(isoDate?: string): { dd: string; mm: string; yyyy: string } | null {
  const clean = (isoDate || '').trim();
  const match = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  return { yyyy: match[1], mm: match[2], dd: match[3] };
}

export function formatIsoDateToBr(isoDate?: string): string {
  const parts = formatIsoDateToBrParts(isoDate);
  if (!parts) return '';
  return `${parts.dd}/${parts.mm}/${parts.yyyy}`;
}

export function formatMoneyInputDisplay(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value) || value <= 0) {
    return '';
  }
  return value.toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function inferEixosFromTracao(tracao?: string): string {
  const clean = (tracao || '').trim().toLowerCase();
  if (!clean) return '';
  if (clean.includes('4x2') || clean.includes('toco')) return '2 eixos (4x2)';
  if (clean.includes('6x2') || clean.includes('6x4') || clean.includes('truck')) return '3 eixos';
  if (clean.includes('8x2') || clean.includes('8x4') || clean.includes('bitruck')) return '4 eixos';
  return tracao || '';
}

export function createBlankIntermediationAuth(
  empresaIntermediadora = 'Caminhões em Oferta'
): IntermediationAuthData {
  return {
    id: `auth-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    empresaIntermediadora: empresaIntermediadora.trim() || 'Caminhões em Oferta',
    proprietarioNome: '',
    proprietarioCpfCnpj: '',
    proprietarioRgCnh: '',
    proprietarioTelefone: '',
    proprietarioEndereco: '',
    marca: '',
    modelo: '',
    ano: '',
    placa: '',
    chassi: '',
    renavam: '',
    eixos: '',
    implemento: '',
    configuracao: '',
    acessorios: '',
    valorAnunciado: null,
    valorMinimoAutorizado: null,
    comissaoTexto: '',
    exclusividade: 'indefinido',
    prazoAutorizacao: '',
    canais: {
      site: false,
      redesSociais: false,
      whatsapp: false,
      outros: false,
      outrosTexto: '',
    },
    pendenciasConhecidas: '',
    localAssinatura: '',
    dataAssinatura: '',
  };
}

export function createDefaultIntermediationAuthFromTruck(
  truck?: TruckItem | null,
  options?: { empresaIntermediadora?: string; ownerName?: string; ownerPhone?: string }
): IntermediationAuthData {
  const empresa = options?.empresaIntermediadora?.trim() || 'Caminhões em Oferta';
  if (!truck) {
    return {
      ...createBlankIntermediationAuth(empresa),
      exclusividade: 'nao_exclusiva',
      prazoAutorizacao: addDaysIsoDate(60),
      canais: {
        site: true,
        redesSociais: true,
        whatsapp: true,
        outros: false,
        outrosTexto: '',
      },
      dataAssinatura: todayIsoDate(),
    };
  }

  const announcedPrice = Number(truck.preco) > 0 ? Number(truck.preco) : null;
  const configParts = [truck.tracao, truck.motor, truck.cambio]
    .map((p) => (p || '').trim())
    .filter(Boolean);

  return {
    id: `auth-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    empresaIntermediadora: empresa,
    proprietarioNome: options?.ownerName?.trim() || '',
    proprietarioCpfCnpj: '',
    proprietarioRgCnh: '',
    proprietarioTelefone: options?.ownerPhone?.trim() || truck.whatsapp || truck.telefone || '',
    proprietarioEndereco:
      truck.cidade && truck.estado ? `${truck.cidade} - ${truck.estado}` : '',
    marca: truck.marca || '',
    modelo: truck.modelo || '',
    ano:
      truck.ano_fabricacao && truck.ano_modelo
        ? `${truck.ano_fabricacao}/${truck.ano_modelo}`
        : String(truck.ano_modelo || truck.ano_fabricacao || ''),
    placa: '',
    chassi: '',
    renavam: '',
    eixos: inferEixosFromTracao(truck.tracao),
    implemento: truck.carroceria || '',
    configuracao: configParts.join(' · '),
    acessorios: '',
    valorAnunciado: announcedPrice,
    valorMinimoAutorizado: announcedPrice ? Math.round(announcedPrice * 0.95) : null,
    comissaoTexto: '5% sobre o valor de venda',
    exclusividade: 'nao_exclusiva',
    prazoAutorizacao: addDaysIsoDate(60),
    canais: {
      site: true,
      redesSociais: true,
      whatsapp: true,
      outros: false,
      outrosTexto: '',
    },
    pendenciasConhecidas: '',
    localAssinatura:
      truck.cidade && truck.estado ? `${truck.cidade} - ${truck.estado}` : '',
    dataAssinatura: todayIsoDate(),
  };
}

export function validateIntermediationAuth(
  data: IntermediationAuthData
): { ok: true } | { ok: false; error: string } {
  if (!data.empresaIntermediadora.trim()) {
    return { ok: false, error: 'Informe o nome da empresa ou intermediadora autorizada.' };
  }
  if (
    data.valorAnunciado !== null &&
    data.valorAnunciado !== undefined &&
    data.valorAnunciado < 0
  ) {
    return { ok: false, error: 'O valor anunciado não pode ser negativo.' };
  }
  if (
    data.valorMinimoAutorizado !== null &&
    data.valorMinimoAutorizado !== undefined &&
    data.valorMinimoAutorizado < 0
  ) {
    return { ok: false, error: 'O valor mínimo autorizado não pode ser negativo.' };
  }
  if (
    data.valorAnunciado &&
    data.valorMinimoAutorizado &&
    data.valorMinimoAutorizado > data.valorAnunciado
  ) {
    return {
      ok: false,
      error: 'O valor mínimo autorizado não pode ser maior que o valor anunciado.',
    };
  }
  return { ok: true };
}

export function normalizeIntermediationAuthForPdf(
  data: IntermediationAuthData
): IntermediationAuthData {
  return {
    ...data,
    empresaIntermediadora: data.empresaIntermediadora.trim() || 'Caminhões em Oferta',
    proprietarioCpfCnpj: formatBrazilianDocument(data.proprietarioCpfCnpj),
    placa: data.placa.trim().toUpperCase(),
    chassi: data.chassi.trim().toUpperCase(),
    renavam: data.renavam.replace(/[^\dA-Za-z-]/g, '').trim(),
  };
}

export function buildIntermediationAuthFilename(data: IntermediationAuthData): string {
  const vehicleSlug = sanitizeSlug(`${data.marca}-${data.modelo}-${data.placa}`.trim());
  const ownerSlug = sanitizeSlug(data.proprietarioNome);
  const suffix = vehicleSlug || ownerSlug || 'modelo-a4';
  return `autorizacao-intermediacao-${suffix}.pdf`;
}

export function loadSavedIntermediationAuths(): IntermediationAuthData[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as IntermediationAuthData[]) : [];
  } catch {
    return [];
  }
}

export function saveIntermediationAuthLocally(
  data: IntermediationAuthData
): IntermediationAuthData[] {
  const normalized: IntermediationAuthData = {
    ...normalizeIntermediationAuthForPdf(data),
    savedAtIso: new Date().toISOString(),
  };
  const current = loadSavedIntermediationAuths().filter((item) => item.id !== normalized.id);
  const updated = [normalized, ...current].slice(0, 20);
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    } catch {
      // ignore storage quota errors
    }
  }
  return updated;
}

export function deleteSavedIntermediationAuth(id: string): IntermediationAuthData[] {
  const updated = loadSavedIntermediationAuths().filter((item) => item.id !== id);
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    } catch {
      // ignore
    }
  }
  return updated;
}
