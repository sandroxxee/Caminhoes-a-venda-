import { mergeWithDefaultSiteSettings, type SiteSettings } from './siteAppearance';
import type { PlanItem } from '../types';

export interface WhiteLabelPortalKit {
  format: 'caminhoes-whitelabel-kit-v1';
  exportedAt: string;
  siteSettings: SiteSettings;
  plans: Array<{
    id: string;
    nome: string;
    preco: number;
    duracao_dias: number;
    limite_anuncios: number;
    destaque_automatico: boolean;
    recursos: string[];
    ativo: boolean;
  }>;
}

export function buildWhiteLabelPortalKit(
  siteSettings: SiteSettings,
  planos: readonly PlanItem[]
): WhiteLabelPortalKit {
  return {
    format: 'caminhoes-whitelabel-kit-v1',
    exportedAt: new Date().toISOString(),
    siteSettings: mergeWithDefaultSiteSettings(siteSettings),
    plans: planos.map((p) => ({
      id: p.id,
      nome: p.nome,
      preco: p.preco,
      duracao_dias: p.duracao_dias,
      limite_anuncios: p.limite_anuncios,
      destaque_automatico: Boolean(p.destaque_automatico),
      recursos: [...p.recursos],
      ativo: Boolean(p.ativo),
    })),
  };
}

export function parseWhiteLabelPortalKit(
  rawJson: string
): { ok: true; siteSettings: SiteSettings; plans: WhiteLabelPortalKit['plans'] } | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: 'Arquivo JSON inválido ou corrompido.' };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'Formato do kit White-Label inválido.' };
  }
  const obj = parsed as Record<string, unknown>;
  if (obj.format !== 'caminhoes-whitelabel-kit-v1' || !obj.siteSettings || typeof obj.siteSettings !== 'object') {
    return {
      ok: false,
      error: 'O arquivo não corresponde a um Kit White-Label exportado por este portal.',
    };
  }

  const siteSettings = mergeWithDefaultSiteSettings(obj.siteSettings as Partial<SiteSettings>);
  const rawPlans = Array.isArray(obj.plans) ? obj.plans : [];
  const plans: WhiteLabelPortalKit['plans'] = [];

  for (const item of rawPlans) {
    if (!item || typeof item !== 'object') continue;
    const p = item as Record<string, unknown>;
    const id = typeof p.id === 'string' ? p.id.trim() : '';
    const nome = typeof p.nome === 'string' ? p.nome.trim() : '';
    const preco = Number(p.preco);
    const duracao_dias = Number(p.duracao_dias);
    const limite_anuncios = Number(p.limite_anuncios);
    if (
      !id ||
      !/^[a-zA-Z0-9_-]+$/.test(id) ||
      nome.length < 2 ||
      !Number.isFinite(preco) ||
      preco < 0 ||
      !Number.isInteger(duracao_dias) ||
      duracao_dias < 1 ||
      !Number.isInteger(limite_anuncios) ||
      limite_anuncios < 1
    ) {
      continue;
    }
    const recursos = Array.isArray(p.recursos)
      ? p.recursos
          .filter((r): r is string => typeof r === 'string')
          .map((r) => r.trim().slice(0, 120))
          .filter(Boolean)
          .slice(0, 12)
      : [];
    if (recursos.length === 0) continue;
    plans.push({
      id,
      nome: nome.slice(0, 80),
      preco: Math.round(preco * 100) / 100,
      duracao_dias,
      limite_anuncios,
      destaque_automatico: Boolean(p.destaque_automatico),
      recursos,
      ativo: typeof p.ativo === 'boolean' ? p.ativo : true,
    });
  }

  return { ok: true, siteSettings, plans };
}
