import type express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { PartnerStore, PlanItem, ServerAuditEntry, UserProfile, UserRole } from '../types';
import { INITIAL_PARTNERS, INITIAL_PLANOS, INITIAL_USERS } from '../data/mockData';
import type { ActiveSessionRegistry } from './authSessions';
import { validateVerificationQuestionnaire } from './accountVerification';

export interface AdminUserOverride {
  role?: UserRole;
  ativo?: boolean;
  updated_at: string;
}

export interface AdminUserVerificationRecord {
  cadastro_conferido: boolean;
  cadastro_conferido_em?: string;
  cadastro_perfil?: 'particular' | 'proprietario' | 'revenda' | 'transportadora' | 'intermediario';
  cadastro_documento_tipo?: 'CPF' | 'CNPJ';
  cadastro_documento_mascarado?: string;
  documento_hash?: string;
  whatsapp?: string;
  cidade?: string;
  estado?: string;
  empresa_nome?: string;
  cadastro_tipo_veiculo?: string;
  cadastro_autorizacao_anunciar?: boolean;
  cadastro_origem_fotos?: 'fotos_proprias' | 'autorizadas_proprietario' | 'banco_revenda';
  updated_at: string;
  updated_by?: string;
}

export interface AdminPartnerVerifiedOverride {
  verificado: boolean;
  updated_at: string;
}

export interface AdminPlanOverride {
  nome?: string;
  preco?: number;
  duracao_dias?: number;
  limite_anuncios?: number;
  destaque_automatico?: boolean;
  recursos?: string[];
  ativo?: boolean;
  updated_at: string;
}

export interface AdminUserPlanOverride {
  plano_id: 'plano-gratis' | 'plano-destaque' | 'plano-revenda';
  plano_status: 'ativo' | 'inativo';
  plano_expira_em?: string;
  updated_at: string;
  updated_by?: string;
}

export interface AdminStateStore {
  userOverrides: Record<string, AdminUserOverride>;
  userPlanOverrides: Record<string, AdminUserPlanOverride>;
  userVerifications: Record<string, AdminUserVerificationRecord>;
  partnerVerifiedOverrides: Record<string, AdminPartnerVerifiedOverride>;
  registeredPartners: Record<string, PartnerStore>;
  planOverrides: Record<string, AdminPlanOverride>;
  vipUserIds: string[];
  auditLogs: ServerAuditEntry[];
}

const VALID_ROLES = new Set<UserRole>(['comprador', 'vendedor', 'revenda', 'admin']);
const VALID_USER_PLAN_IDS = new Set<'plano-gratis' | 'plano-destaque' | 'plano-revenda'>([
  'plano-gratis',
  'plano-destaque',
  'plano-revenda',
]);
const MAX_SERVER_AUDIT_LOGS = 500;
const DEFAULT_PARTNER_LOGO = '/assets/brand-logo-3d-sticker.webp';
const DEFAULT_PARTNER_BANNER = '/assets/aistudio/O_maior_portal_de_caminh_es_do_Brasil_d2846ab7-640w.webp';

export function resolvePartnerStoreIdForUser(userId: string): string {
  return userId === 'user-revenda-1' ? 'rev-1' : `rev-${userId}`;
}

function slugifyPartnerName(raw: string, fallbackId: string): string {
  const base = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return base || fallbackId.toLowerCase().replace(/[^a-z0-9-]+/g, '-');
}

export function buildRegisteredPartnerStoreFromProfile(profile: UserProfile): PartnerStore {
  const storeId = resolvePartnerStoreIdForUser(profile.id);
  const nome = (profile.empresa_nome || profile.nome || 'Revenda Parceira').trim().slice(0, 100);
  const cidade = (profile.cidade || 'Curitiba').trim().slice(0, 60);
  const estado = (profile.estado || 'PR').trim().toUpperCase().slice(0, 2);
  const whatsapp = (profile.whatsapp || profile.telefone || '').trim().slice(0, 30);
  const telefone = (profile.telefone || profile.whatsapp || '').trim().slice(0, 30);
  const nowIso = new Date().toISOString();

  return {
    id: storeId,
    owner_user_id: profile.id,
    nome,
    slug: slugifyPartnerName(nome, storeId),
    logo: profile.avatar_url || DEFAULT_PARTNER_LOGO,
    banner: DEFAULT_PARTNER_BANNER,
    cidade,
    estado,
    telefone,
    whatsapp,
    ativo: profile.ativo !== false,
    verificado: false,
    nota: 0,
    avaliacoes_count: 0,
    tipo: 'revenda',
    origem: 'cadastrada',
    created_at: profile.created_at || nowIso,
  };
}

export function createEmptyAdminStateStore(): AdminStateStore {
  return {
    userOverrides: {},
    userPlanOverrides: {},
    userVerifications: {},
    partnerVerifiedOverrides: {},
    registeredPartners: {},
    planOverrides: {},
    vipUserIds: [],
    auditLogs: [],
  };
}

export class AdminPersistenceStore {
  private readonly filePath: string;
  private state: AdminStateStore = createEmptyAdminStateStore();
  private loaded = false;

  constructor(private readonly dataDir: string) {
    this.filePath = path.resolve(dataDir, 'admin-state.json');
  }

  async ensureLoaded(): Promise<AdminStateStore> {
    if (this.loaded) return this.state;
    try {
      const raw = await fs.readFile(this.filePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<AdminStateStore>;
      this.state = {
        userOverrides:
          parsed?.userOverrides && typeof parsed.userOverrides === 'object'
            ? parsed.userOverrides
            : {},
        userPlanOverrides:
          parsed?.userPlanOverrides && typeof parsed.userPlanOverrides === 'object'
            ? parsed.userPlanOverrides
            : {},
        userVerifications:
          parsed?.userVerifications && typeof parsed.userVerifications === 'object'
            ? parsed.userVerifications
            : {},
        partnerVerifiedOverrides:
          parsed?.partnerVerifiedOverrides && typeof parsed.partnerVerifiedOverrides === 'object'
            ? parsed.partnerVerifiedOverrides
            : {},
        registeredPartners:
          parsed?.registeredPartners && typeof parsed.registeredPartners === 'object'
            ? parsed.registeredPartners
            : {},
        planOverrides:
          parsed?.planOverrides && typeof parsed.planOverrides === 'object'
            ? parsed.planOverrides
            : {},
        vipUserIds: Array.isArray(parsed?.vipUserIds)
          ? Array.from(
              new Set(
                parsed.vipUserIds.filter(
                  (id): id is string => typeof id === 'string' && id.trim().length > 0
                )
              )
            )
          : [],
        auditLogs: Array.isArray(parsed?.auditLogs)
          ? parsed.auditLogs.slice(0, MAX_SERVER_AUDIT_LOGS)
          : [],
      };
    } catch {
      this.state = createEmptyAdminStateStore();
    }
    this.loaded = true;
    return this.state;
  }

  private async save(): Promise<void> {
    await fs.mkdir(path.dirname(this.filePath), { recursive: true });
    const tmpFile = `${this.filePath}.${process.pid}.${Date.now()}.tmp`;
    await fs.writeFile(tmpFile, JSON.stringify(this.state, null, 2), 'utf8');
    await fs.rename(tmpFile, this.filePath);
  }

  getUserOverrideSync(userId: string): AdminUserOverride | undefined {
    return this.state.userOverrides[userId];
  }

  getEffectiveUserPlanSync(
    userId: string,
    role: UserRole
  ): {
    plano_id: string;
    plano_status: 'ativo' | 'inativo';
    plano_expira_em?: string;
  } {
    if (role === 'admin') {
      return { plano_id: 'admin', plano_status: 'ativo' };
    }
    const planOv = this.state.userPlanOverrides[userId];
    if (planOv) {
      return {
        plano_id: planOv.plano_id,
        plano_status: planOv.plano_status,
        ...(planOv.plano_expira_em ? { plano_expira_em: planOv.plano_expira_em } : {}),
      };
    }
    if (this.state.vipUserIds.includes(userId)) {
      return {
        plano_id: role === 'revenda' ? 'plano-revenda' : 'plano-destaque',
        plano_status: 'ativo',
      };
    }
    return { plano_id: 'plano-gratis', plano_status: 'ativo' };
  }

  isUserVerifiedSync(userId: string): boolean {
    return Boolean(this.state.userVerifications[userId]?.cadastro_conferido);
  }

  getUserVerificationSync(userId: string): AdminUserVerificationRecord | undefined {
    return this.state.userVerifications[userId];
  }

  applyUserOverrideSync(profile: UserProfile): UserProfile {
    const ov = this.state.userOverrides[profile.id];
    const ver = this.state.userVerifications[profile.id];
    const effectiveRole = ov?.role || profile.role;
    const effectivePlan = this.getEffectiveUserPlanSync(profile.id, effectiveRole);
    return {
      ...profile,
      ...(ov?.role ? { role: ov.role } : {}),
      ...(typeof ov?.ativo === 'boolean' ? { ativo: ov.ativo } : {}),
      plano_id: effectivePlan.plano_id,
      plano_status: effectivePlan.plano_status,
      ...(effectivePlan.plano_expira_em ? { plano_expira_em: effectivePlan.plano_expira_em } : {}),
      cadastro_conferido: Boolean(ver?.cadastro_conferido || profile.cadastro_conferido),
      ...(ver?.cadastro_conferido_em ? { cadastro_conferido_em: ver.cadastro_conferido_em } : {}),
      ...(ver?.cadastro_perfil ? { cadastro_perfil: ver.cadastro_perfil } : {}),
      ...(ver?.cadastro_documento_tipo ? { cadastro_documento_tipo: ver.cadastro_documento_tipo } : {}),
      ...(ver?.cadastro_documento_mascarado
        ? { cadastro_documento_mascarado: ver.cadastro_documento_mascarado }
        : {}),
      ...(ver?.whatsapp && !profile.whatsapp ? { whatsapp: ver.whatsapp } : {}),
      ...(ver?.cidade && !profile.cidade ? { cidade: ver.cidade } : {}),
      ...(ver?.estado && !profile.estado ? { estado: ver.estado } : {}),
      ...(ver?.empresa_nome && !profile.empresa_nome ? { empresa_nome: ver.empresa_nome } : {}),
      ...(ver?.cadastro_tipo_veiculo ? { cadastro_tipo_veiculo: ver.cadastro_tipo_veiculo } : {}),
      ...(typeof ver?.cadastro_autorizacao_anunciar === 'boolean'
        ? { cadastro_autorizacao_anunciar: ver.cadastro_autorizacao_anunciar }
        : {}),
      ...(ver?.cadastro_origem_fotos ? { cadastro_origem_fotos: ver.cadastro_origem_fotos } : {}),
      updated_at: ov?.updated_at || ver?.updated_at || profile.updated_at,
    };
  }

  async setUserVerification(
    userId: string,
    record: Omit<AdminUserVerificationRecord, 'updated_at'>
  ): Promise<AdminUserVerificationRecord> {
    await this.ensureLoaded();
    const prev = this.state.userVerifications[userId];
    const nowIso = new Date().toISOString();
    const next: AdminUserVerificationRecord = {
      ...(prev || {}),
      ...record,
      cadastro_conferido: Boolean(record.cadastro_conferido),
      cadastro_conferido_em: record.cadastro_conferido
        ? record.cadastro_conferido_em || prev?.cadastro_conferido_em || nowIso
        : undefined,
      updated_at: nowIso,
    };
    this.state.userVerifications[userId] = next;
    await this.save();
    return next;
  }

  async setUserPlan(
    userId: string,
    input: {
      plano_id: 'plano-gratis' | 'plano-destaque' | 'plano-revenda';
      plano_status?: 'ativo' | 'inativo';
      plano_expira_em?: string;
      updated_by?: string;
    }
  ): Promise<{ planOverride: AdminUserPlanOverride; vipUserIds: string[] }> {
    await this.ensureLoaded();
    const status: 'ativo' | 'inativo' = input.plano_status === 'inativo' ? 'inativo' : 'ativo';
    const next: AdminUserPlanOverride = {
      plano_id: input.plano_id,
      plano_status: status,
      ...(input.plano_expira_em ? { plano_expira_em: input.plano_expira_em } : {}),
      updated_at: new Date().toISOString(),
      ...(input.updated_by ? { updated_by: input.updated_by } : {}),
    };
    this.state.userPlanOverrides[userId] = next;

    // Keep VIP ad-free set in sync with paid active plans
    const vipSet = new Set(this.state.vipUserIds);
    if (status === 'ativo' && (input.plano_id === 'plano-destaque' || input.plano_id === 'plano-revenda')) {
      vipSet.add(userId);
    } else {
      vipSet.delete(userId);
    }
    this.state.vipUserIds = Array.from(vipSet);
    await this.save();
    return { planOverride: next, vipUserIds: [...this.state.vipUserIds] };
  }

  async getListingLimitForUser(
    userId: string,
    role: UserRole,
    basePlans: readonly PlanItem[] = INITIAL_PLANOS
  ): Promise<{ planId: string; planName: string; listingLimit: number; isPaid: boolean }> {
    await this.ensureLoaded();
    if (role === 'admin') {
      return { planId: 'admin', planName: 'Administrador', listingLimit: 9999, isPaid: true };
    }
    const effective = this.getEffectiveUserPlanSync(userId, role);
    const activePlanId = effective.plano_status === 'ativo' ? effective.plano_id : 'plano-gratis';
    const plans = await this.getPlansWithOverrides(basePlans);
    const matched = plans.find((p) => p.id === activePlanId) || plans.find((p) => p.id === 'plano-gratis');
    const listingLimit = Math.max(1, Number(matched?.limite_anuncios ?? 1));
    return {
      planId: activePlanId,
      planName: matched?.nome || 'Anúncio Padrão',
      listingLimit,
      isPaid: activePlanId === 'plano-destaque' || activePlanId === 'plano-revenda',
    };
  }

  async shouldAutoFeatureForUser(
    userId: string,
    role: UserRole | string,
    basePlans: readonly PlanItem[] = INITIAL_PLANOS
  ): Promise<boolean> {
    await this.ensureLoaded();
    if (role === 'admin') return true;
    const effective = this.getEffectiveUserPlanSync(userId, (role as UserRole) || 'vendedor');
    if (effective.plano_status !== 'ativo') return false;
    if (effective.plano_expira_em) {
      const expMs = Date.parse(effective.plano_expira_em);
      if (Number.isFinite(expMs) && expMs < Date.now()) {
        return false;
      }
    }
    const plans = await this.getPlansWithOverrides(basePlans);
    const matched = plans.find((p) => p.id === effective.plano_id);
    return Boolean(matched && matched.ativo && matched.destaque_automatico);
  }

  async setUserOverride(
    userId: string,
    patch: { role?: UserRole; ativo?: boolean }
  ): Promise<AdminUserOverride> {
    await this.ensureLoaded();
    const prev = this.state.userOverrides[userId];
    const next: AdminUserOverride = {
      ...(prev || {}),
      ...(patch.role ? { role: patch.role } : {}),
      ...(typeof patch.ativo === 'boolean' ? { ativo: patch.ativo } : {}),
      updated_at: new Date().toISOString(),
    };
    this.state.userOverrides[userId] = next;
    await this.save();
    return next;
  }

  async getPartnersWithOverrides(basePartners: readonly PartnerStore[] = INITIAL_PARTNERS): Promise<PartnerStore[]> {
    await this.ensureLoaded();
    const byId = new Map<string, PartnerStore>();
    for (const p of basePartners) {
      const ov = this.state.partnerVerifiedOverrides[p.id];
      byId.set(p.id, {
        ...p,
        origem: p.origem || 'demo',
        ...(ov ? { verificado: ov.verificado } : {}),
      });
    }
    for (const reg of Object.values(this.state.registeredPartners)) {
      if (!reg || !reg.id) continue;
      const ov = this.state.partnerVerifiedOverrides[reg.id];
      byId.set(reg.id, {
        ...reg,
        origem: 'cadastrada',
        verificado: ov ? ov.verificado : Boolean(reg.verificado),
      });
    }
    return Array.from(byId.values());
  }

  async ensurePartnerForRevendaProfile(profile: UserProfile): Promise<{
    partner: PartnerStore;
    created: boolean;
  }> {
    await this.ensureLoaded();
    const built = buildRegisteredPartnerStoreFromProfile(profile);
    const existing = this.state.registeredPartners[built.id];
    const next: PartnerStore = existing
      ? {
          ...existing,
          owner_user_id: profile.id,
          nome: built.nome,
          cidade: built.cidade,
          estado: built.estado,
          telefone: built.telefone || existing.telefone,
          whatsapp: built.whatsapp || existing.whatsapp,
          ativo: profile.ativo !== false,
          origem: 'cadastrada',
        }
      : built;
    this.state.registeredPartners[built.id] = next;
    await this.save();
    return { partner: next, created: !existing };
  }

  async setPartnerVerified(partnerId: string, verificado: boolean): Promise<AdminPartnerVerifiedOverride> {
    await this.ensureLoaded();
    const entry: AdminPartnerVerifiedOverride = {
      verificado,
      updated_at: new Date().toISOString(),
    };
    this.state.partnerVerifiedOverrides[partnerId] = entry;
    if (this.state.registeredPartners[partnerId]) {
      this.state.registeredPartners[partnerId] = {
        ...this.state.registeredPartners[partnerId],
        verificado,
      };
    }
    await this.save();
    return entry;
  }

  async appendAuditLog(entry: {
    actor_id: string;
    actor_email?: string;
    actor_role: UserRole | string;
    acao: string;
    recurso: string;
    detalhes: string;
  }): Promise<ServerAuditEntry> {
    await this.ensureLoaded();
    const record: ServerAuditEntry = {
      id: `audit-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      created_at: new Date().toISOString(),
      actor_id: String(entry.actor_id || 'system').slice(0, 120),
      actor_email: String(entry.actor_email || '').slice(0, 160),
      actor_role: String(entry.actor_role || 'system').slice(0, 40),
      acao: String(entry.acao || 'ACAO_ADMIN').trim().slice(0, 80),
      recurso: String(entry.recurso || '').trim().slice(0, 140),
      detalhes: String(entry.detalhes || '').trim().slice(0, 400),
      source: 'server',
    };
    this.state.auditLogs.unshift(record);
    if (this.state.auditLogs.length > MAX_SERVER_AUDIT_LOGS) {
      this.state.auditLogs.length = MAX_SERVER_AUDIT_LOGS;
    }
    await this.save();
    return record;
  }

  async getAuditLogs(filters?: {
    acao?: string;
    query?: string;
    limit?: number;
  }): Promise<ServerAuditEntry[]> {
    await this.ensureLoaded();
    const acaoFilter = (filters?.acao || '').trim().toUpperCase();
    const q = (filters?.query || '').trim().toLowerCase();
    const limit = Math.max(1, Math.min(500, Number(filters?.limit) || 200));

    return this.state.auditLogs
      .filter((entry) => {
        if (acaoFilter && acaoFilter !== 'TODAS' && entry.acao.toUpperCase() !== acaoFilter) {
          return false;
        }
        if (q) {
          const hay = `${entry.acao} ${entry.recurso} ${entry.detalhes} ${entry.actor_id} ${entry.actor_email}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .slice(0, limit);
  }

  async getPlansWithOverrides(basePlans: readonly PlanItem[] = INITIAL_PLANOS): Promise<PlanItem[]> {
    await this.ensureLoaded();
    return basePlans.map((p) => {
      const ov = this.state.planOverrides[p.id];
      if (!ov) return p;
      return {
        ...p,
        ...(typeof ov.nome === 'string' && ov.nome.trim() ? { nome: ov.nome.trim() } : {}),
        ...(typeof ov.preco === 'number' && Number.isFinite(ov.preco) ? { preco: ov.preco } : {}),
        ...(typeof ov.duracao_dias === 'number' && Number.isInteger(ov.duracao_dias)
          ? { duracao_dias: ov.duracao_dias }
          : {}),
        ...(typeof ov.limite_anuncios === 'number' && Number.isInteger(ov.limite_anuncios)
          ? { limite_anuncios: ov.limite_anuncios }
          : {}),
        ...(typeof ov.destaque_automatico === 'boolean'
          ? { destaque_automatico: ov.destaque_automatico }
          : {}),
        ...(Array.isArray(ov.recursos) ? { recursos: ov.recursos } : {}),
        ...(typeof ov.ativo === 'boolean' ? { ativo: ov.ativo } : {}),
      };
    });
  }

  async setPlanOverride(
    planId: string,
    patch: Partial<Omit<PlanItem, 'id'>>,
    basePlans: readonly PlanItem[] = INITIAL_PLANOS
  ): Promise<PlanItem | null> {
    await this.ensureLoaded();
    const base = basePlans.find((p) => p.id === planId);
    if (!base) return null;

    const prev = this.state.planOverrides[planId];
    const nextOverride: AdminPlanOverride = {
      ...(prev || {}),
      ...(patch.nome !== undefined ? { nome: patch.nome } : {}),
      ...(patch.preco !== undefined ? { preco: patch.preco } : {}),
      ...(patch.duracao_dias !== undefined ? { duracao_dias: patch.duracao_dias } : {}),
      ...(patch.limite_anuncios !== undefined ? { limite_anuncios: patch.limite_anuncios } : {}),
      ...(patch.destaque_automatico !== undefined
        ? { destaque_automatico: patch.destaque_automatico }
        : {}),
      ...(patch.recursos !== undefined ? { recursos: patch.recursos } : {}),
      ...(patch.ativo !== undefined ? { ativo: patch.ativo } : {}),
      updated_at: new Date().toISOString(),
    };
    this.state.planOverrides[planId] = nextOverride;
    await this.save();

    const merged = await this.getPlansWithOverrides(basePlans);
    return merged.find((p) => p.id === planId) || null;
  }

  async getVipUserIds(): Promise<string[]> {
    await this.ensureLoaded();
    return [...this.state.vipUserIds];
  }

  async setUserVipStatus(userId: string, vip: boolean): Promise<string[]> {
    await this.ensureLoaded();
    const set = new Set(this.state.vipUserIds);
    if (vip) {
      set.add(userId);
    } else {
      set.delete(userId);
    }
    this.state.vipUserIds = Array.from(set);
    await this.save();
    return [...this.state.vipUserIds];
  }
}

export interface AdminPersistenceRoutesDeps {
  store: AdminPersistenceStore;
  requireAdmin: express.RequestHandler;
  requireAuthenticated?: express.RequestHandler;
  verifyAuth: (req: express.Request) => { uid: string; email?: string; role: UserRole } | null;
  activeServerSessions: ActiveSessionRegistry;
  listServerProfiles: () => UserProfile[];
  applyProfileMutationInMemory: (
    userId: string,
    patch: { role?: UserRole; ativo?: boolean }
  ) => UserProfile | null;
  applyProfileVerificationInMemory?: (
    userId: string,
    patch: {
      cadastro_conferido: boolean;
      cadastro_conferido_em?: string;
      cadastro_perfil?: UserProfile['cadastro_perfil'];
      cadastro_documento_tipo?: 'CPF' | 'CNPJ';
      cadastro_documento_mascarado?: string;
      whatsapp?: string;
      cidade?: string;
      estado?: string;
      empresa_nome?: string;
      cadastro_tipo_veiculo?: string;
      cadastro_autorizacao_anunciar?: boolean;
      cadastro_origem_fotos?: UserProfile['cadastro_origem_fotos'];
    }
  ) => UserProfile | null;
  onUserPlanChanged?: (userId: string, autoFeature: boolean) => Promise<void>;
  onUserVerificationChanged?: (userId: string, verified: boolean) => Promise<void>;
  syncUserToSupabase?: (profile: UserProfile) => Promise<{ synced: boolean; message?: string }>;
}

function validatePlanUpdateBody(
  raw: Record<string, unknown>
): { ok: true; patch: Partial<Omit<PlanItem, 'id'>> } | { ok: false; error: string } {
  const patch: Partial<Omit<PlanItem, 'id'>> = {};

  if (raw.nome !== undefined) {
    if (typeof raw.nome !== 'string') {
      return { ok: false, error: 'Nome do plano inválido.' };
    }
    const trimmed = raw.nome.trim();
    if (trimmed.length < 2 || trimmed.length > 80) {
      return { ok: false, error: 'O nome do plano deve ter entre 2 e 80 caracteres.' };
    }
    patch.nome = trimmed;
  }

  if (raw.preco !== undefined) {
    const preco = Number(raw.preco);
    if (!Number.isFinite(preco) || preco < 0 || preco > 1_000_000) {
      return { ok: false, error: 'Preço do plano inválido (use valor entre R$ 0 e R$ 1.000.000).' };
    }
    patch.preco = Math.round(preco * 100) / 100;
  }

  if (raw.duracao_dias !== undefined) {
    const dias = Number(raw.duracao_dias);
    if (!Number.isInteger(dias) || dias < 1 || dias > 3650) {
      return { ok: false, error: 'Duração em dias deve ser um inteiro entre 1 e 3650.' };
    }
    patch.duracao_dias = dias;
  }

  if (raw.limite_anuncios !== undefined) {
    const limite = Number(raw.limite_anuncios);
    if (!Number.isInteger(limite) || limite < 1 || limite > 10_000) {
      return { ok: false, error: 'Limite de anúncios deve ser um inteiro entre 1 e 10.000.' };
    }
    patch.limite_anuncios = limite;
  }

  if (raw.destaque_automatico !== undefined) {
    if (typeof raw.destaque_automatico !== 'boolean') {
      return { ok: false, error: 'destaque_automatico deve ser booleano.' };
    }
    patch.destaque_automatico = raw.destaque_automatico;
  }

  if (raw.ativo !== undefined) {
    if (typeof raw.ativo !== 'boolean') {
      return { ok: false, error: 'ativo deve ser booleano.' };
    }
    patch.ativo = raw.ativo;
  }

  if (raw.recursos !== undefined) {
    if (!Array.isArray(raw.recursos)) {
      return { ok: false, error: 'Lista de recursos inválida.' };
    }
    const sanitized = raw.recursos
      .filter((item): item is string => typeof item === 'string')
      .map((item) => item.trim().slice(0, 120))
      .filter((item) => item.length > 0)
      .slice(0, 12);
    if (sanitized.length === 0) {
      return { ok: false, error: 'Informe ao menos 1 recurso para o plano.' };
    }
    patch.recursos = sanitized;
  }

  if (Object.keys(patch).length === 0) {
    return { ok: false, error: 'Nenhum campo válido enviado para atualização do plano.' };
  }

  return { ok: true, patch };
}

export function registerAdminPersistenceRoutes(
  app: express.Express,
  deps: AdminPersistenceRoutesDeps
): void {
  // Public partner verification overlay so /parcerias/revendas & /admin/revendas stay synced across reloads
  app.get('/api/partners', async (_req, res) => {
    try {
      const partners = await deps.store.getPartnersWithOverrides(INITIAL_PARTNERS);
      return res.json({ ok: true, partners });
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || 'Erro ao carregar revendas.' });
    }
  });

  // Public plans + VIP user IDs (used to render /planos and ad-free VIP listing badges consistently)
  app.get('/api/plans', async (_req, res) => {
    try {
      const [plans, vipUserIds] = await Promise.all([
        deps.store.getPlansWithOverrides(INITIAL_PLANOS),
        deps.store.getVipUserIds(),
      ]);
      return res.json({ ok: true, plans, vipUserIds });
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || 'Erro ao carregar planos.' });
    }
  });

  // Admin updates plan pricing, limits, active flag & feature bullets
  app.put('/api/admin/plans/:id', deps.requireAdmin, async (req, res) => {
    const planId = typeof req.params.id === 'string' ? req.params.id.trim() : '';
    if (!planId || planId.length > 80 || !/^[a-zA-Z0-9_-]+$/.test(planId)) {
      return res.status(400).json({ ok: false, error: 'Identificador do plano inválido.' });
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
      string,
      unknown
    >;
    const validation = validatePlanUpdateBody(body);
    if (!validation.ok) {
      return res.status(400).json({ ok: false, error: validation.error });
    }

    try {
      const auth = deps.verifyAuth(req);
      const updated = await deps.store.setPlanOverride(planId, validation.patch, INITIAL_PLANOS);
      if (!updated) {
        return res.status(404).json({ ok: false, error: 'Plano não encontrado.' });
      }
      await deps.store.appendAuditLog({
        actor_id: auth?.uid || 'admin',
        actor_email: auth?.email || '',
        actor_role: auth?.role || 'admin',
        acao: 'EDICAO_PLANO',
        recurso: `plan:${planId}`,
        detalhes: `Plano "${updated.nome}" atualizado (R$ ${updated.preco}, limite ${updated.limite_anuncios}, ativo: ${updated.ativo ? 'sim' : 'não'}).`,
      });
      const plans = await deps.store.getPlansWithOverrides(INITIAL_PLANOS);
      return res.json({ ok: true, plan: updated, plans });
    } catch (err: any) {
      return res.status(500).json({
        ok: false,
        error: err?.message || 'Erro ao salvar plano no servidor.',
      });
    }
  });

  // Admin grants/revokes VIP Ad-Free badge for a user or reseller account
  app.patch('/api/admin/vip-users/:id', deps.requireAdmin, async (req, res) => {
    const userId = typeof req.params.id === 'string' ? req.params.id.trim() : '';
    if (!userId || userId.length > 100 || !/^[a-zA-Z0-9_.:-]+$/.test(userId)) {
      return res.status(400).json({ ok: false, error: 'Identificador do usuário inválido.' });
    }
    const vip = req.body?.vip;
    if (typeof vip !== 'boolean') {
      return res.status(400).json({ ok: false, error: 'Informe vip: true ou false.' });
    }

    try {
      const auth = deps.verifyAuth(req);
      const vipUserIds = await deps.store.setUserVipStatus(userId, vip);
      await deps.store.appendAuditLog({
        actor_id: auth?.uid || 'admin',
        actor_email: auth?.email || '',
        actor_role: auth?.role || 'admin',
        acao: 'ALTERACAO_VIP',
        recurso: `user:${userId}`,
        detalhes: vip ? `Selo VIP concedido à conta ${userId}.` : `Selo VIP removido da conta ${userId}.`,
      });
      return res.json({ ok: true, userId, vip, vipUserIds });
    } catch (err: any) {
      return res.status(500).json({
        ok: false,
        error: err?.message || 'Erro ao atualizar status VIP no servidor.',
      });
    }
  });

  // Admin assigns or revokes an active commercial plan for a user account
  app.patch('/api/admin/users/:id/plan', deps.requireAdmin, async (req, res) => {
    const auth = deps.verifyAuth(req);
    if (!auth) {
      return res.status(401).json({ ok: false, error: 'Sessão inválida.' });
    }

    const userId = typeof req.params.id === 'string' ? req.params.id.trim() : '';
    if (!userId || userId.length > 100 || !/^[a-zA-Z0-9_.:-]+$/.test(userId)) {
      return res.status(400).json({ ok: false, error: 'Identificador do usuário inválido.' });
    }

    const rawPlanId = typeof req.body?.plano_id === 'string' ? req.body.plano_id.trim() : '';
    if (!VALID_USER_PLAN_IDS.has(rawPlanId as 'plano-gratis' | 'plano-destaque' | 'plano-revenda')) {
      return res.status(400).json({
        ok: false,
        error: 'Plano inválido. Use plano-gratis, plano-destaque ou plano-revenda.',
      });
    }
    const rawStatus = req.body?.plano_status === 'inativo' ? 'inativo' : 'ativo';
    const rawExpires =
      typeof req.body?.plano_expira_em === 'string' && req.body.plano_expira_em.trim()
        ? req.body.plano_expira_em.trim().slice(0, 40)
        : undefined;

    try {
      const { planOverride, vipUserIds } = await deps.store.setUserPlan(userId, {
        plano_id: rawPlanId as 'plano-gratis' | 'plano-destaque' | 'plano-revenda',
        plano_status: rawStatus,
        plano_expira_em: rawExpires,
        updated_by: auth.uid,
      });

      const baseUser =
        deps.listServerProfiles().find((u) => u.id === userId) ||
        INITIAL_USERS.find((u) => u.id === userId) ||
        null;
      const effectiveUser = baseUser ? deps.store.applyUserOverrideSync(baseUser) : null;
      const autoFeature = await deps.store.shouldAutoFeatureForUser(
        userId,
        effectiveUser?.role || 'vendedor'
      );
      if (deps.onUserPlanChanged) {
        await deps.onUserPlanChanged(userId, autoFeature);
      }

      await deps.store.appendAuditLog({
        actor_id: auth.uid,
        actor_email: auth.email || '',
        actor_role: auth.role,
        acao: 'ALTERACAO_PLANO_USUARIO',
        recurso: `user:${userId}`,
        detalhes: `Plano da conta ${effectiveUser?.email || userId} definido para ${planOverride.plano_id} (${planOverride.plano_status}) · destaque automático: ${autoFeature ? 'sim' : 'não'}.`,
      });

      return res.json({
        ok: true,
        userId,
        planOverride,
        autoFeature,
        vipUserIds,
        user: effectiveUser,
      });
    } catch (err: any) {
      return res.status(500).json({
        ok: false,
        error: err?.message || 'Erro ao atualizar plano do usuário no servidor.',
      });
    }
  });

  // Authenticated user submits post-registration verification questionnaire (Cadastro Conferido)
  const authMiddleware: express.RequestHandler =
    deps.requireAuthenticated ||
    ((req, res, next) => {
      const auth = deps.verifyAuth(req);
      if (!auth) {
        return res.status(401).json({ ok: false, error: 'Autenticação necessária.' });
      }
      next();
    });

  app.post('/api/account/verify-profile', authMiddleware, async (req, res) => {
    const auth = deps.verifyAuth(req);
    if (!auth) {
      return res.status(401).json({ ok: false, error: 'Sessão inválida ou expirada.' });
    }

    const validated = validateVerificationQuestionnaire(req.body);
    if (!validated.ok) {
      return res.status(400).json({ ok: false, error: validated.error });
    }

    try {
      const docHash = crypto
        .createHash('sha256')
        .update(`cv-doc-v1::${validated.data.documento_tipo}::${validated.data.documento_digits}`)
        .digest('hex')
        .slice(0, 32);

      const saved = await deps.store.setUserVerification(auth.uid, {
        cadastro_conferido: true,
        cadastro_conferido_em: new Date().toISOString(),
        cadastro_perfil: validated.data.perfil,
        cadastro_documento_tipo: validated.data.documento_tipo,
        cadastro_documento_mascarado: validated.data.documento_mascarado,
        documento_hash: docHash,
        whatsapp: validated.data.whatsapp,
        cidade: validated.data.cidade,
        estado: validated.data.estado,
        ...(validated.data.empresa_nome ? { empresa_nome: validated.data.empresa_nome } : {}),
        ...(validated.data.tipo_veiculo ? { cadastro_tipo_veiculo: validated.data.tipo_veiculo } : {}),
        cadastro_autorizacao_anunciar: validated.data.autorizacao_anunciar,
        cadastro_origem_fotos: validated.data.origem_fotos,
        updated_by: auth.uid,
      });

      const inMem = deps.applyProfileVerificationInMemory?.(auth.uid, {
        cadastro_conferido: true,
        cadastro_conferido_em: saved.cadastro_conferido_em,
        cadastro_perfil: saved.cadastro_perfil,
        cadastro_documento_tipo: saved.cadastro_documento_tipo,
        cadastro_documento_mascarado: saved.cadastro_documento_mascarado,
        whatsapp: saved.whatsapp,
        cidade: saved.cidade,
        estado: saved.estado,
        empresa_nome: saved.empresa_nome,
        cadastro_tipo_veiculo: saved.cadastro_tipo_veiculo,
        cadastro_autorizacao_anunciar: saved.cadastro_autorizacao_anunciar,
        cadastro_origem_fotos: saved.cadastro_origem_fotos,
      });

      if (deps.onUserVerificationChanged) {
        await deps.onUserVerificationChanged(auth.uid, true);
      }

      const baseUser =
        inMem ||
        deps.listServerProfiles().find((u) => u.id === auth.uid) ||
        INITIAL_USERS.find((u) => u.id === auth.uid) ||
        null;
      const effectiveUser = baseUser ? deps.store.applyUserOverrideSync(baseUser) : null;

      await deps.store.appendAuditLog({
        actor_id: auth.uid,
        actor_email: auth.email || '',
        actor_role: auth.role,
        acao: 'CADASTRO_CONFERIDO_QUESTIONARIO',
        recurso: `user:${auth.uid}`,
        detalhes: `Conta validada via questionário (${validated.data.perfil}, ${validated.data.documento_tipo} ${validated.data.documento_mascarado}, ${validated.data.cidade}/${validated.data.estado}).`,
      });

      return res.json({
        ok: true,
        user: effectiveUser,
        verification: {
          cadastro_conferido: true,
          cadastro_conferido_em: saved.cadastro_conferido_em,
          cadastro_perfil: saved.cadastro_perfil,
          cadastro_documento_tipo: saved.cadastro_documento_tipo,
          cadastro_documento_mascarado: saved.cadastro_documento_mascarado,
        },
        message: 'Cadastro conferido com sucesso! Seus anúncios exibirão automaticamente o selo de verificação.',
      });
    } catch (err: any) {
      return res.status(500).json({
        ok: false,
        error: err?.message || 'Erro ao validar o cadastro no servidor.',
      });
    }
  });

  // Admin: inspect or revoke/confirm user verification from /admin/usuarios (not from /admin/anuncios)
  app.patch('/api/admin/users/:id/verification', deps.requireAdmin, async (req, res) => {
    const auth = deps.verifyAuth(req);
    if (!auth) {
      return res.status(401).json({ ok: false, error: 'Sessão inválida.' });
    }
    const userId = typeof req.params.id === 'string' ? req.params.id.trim() : '';
    if (!userId || userId.length > 100 || !/^[a-zA-Z0-9_.:-]+$/.test(userId)) {
      return res.status(400).json({ ok: false, error: 'Identificador do usuário inválido.' });
    }
    if (typeof req.body?.cadastro_conferido !== 'boolean') {
      return res.status(400).json({ ok: false, error: 'Informe cadastro_conferido: true ou false.' });
    }
    const verified = req.body.cadastro_conferido;

    try {
      const saved = await deps.store.setUserVerification(userId, {
        cadastro_conferido: verified,
        updated_by: auth.uid,
      });
      deps.applyProfileVerificationInMemory?.(userId, {
        cadastro_conferido: verified,
        cadastro_conferido_em: saved.cadastro_conferido_em,
      });
      if (deps.onUserVerificationChanged) {
        await deps.onUserVerificationChanged(userId, verified);
      }

      const baseUser =
        deps.listServerProfiles().find((u) => u.id === userId) ||
        INITIAL_USERS.find((u) => u.id === userId) ||
        null;
      const effectiveUser = baseUser ? deps.store.applyUserOverrideSync(baseUser) : null;

      await deps.store.appendAuditLog({
        actor_id: auth.uid,
        actor_email: auth.email || '',
        actor_role: auth.role,
        acao: 'ADMIN_CADASTRO_CONFERIDO',
        recurso: `user:${userId}`,
        detalhes: verified
          ? `Admin confirmou Cadastro Conferido para a conta ${effectiveUser?.email || userId}.`
          : `Admin revogou Cadastro Conferido da conta ${effectiveUser?.email || userId}.`,
      });

      return res.json({
        ok: true,
        userId,
        cadastro_conferido: verified,
        user: effectiveUser,
      });
    } catch (err: any) {
      return res.status(500).json({
        ok: false,
        error: err?.message || 'Erro ao atualizar verificação do usuário.',
      });
    }
  });

  // Admin toggles verification badge on a partner store
  app.patch('/api/admin/partners/:id/verify', deps.requireAdmin, async (req, res) => {
    const partnerId = typeof req.params.id === 'string' ? req.params.id.trim() : '';
    if (!partnerId || partnerId.length > 100 || !/^[a-zA-Z0-9_.:-]+$/.test(partnerId)) {
      return res.status(400).json({ ok: false, error: 'Identificador da loja inválido.' });
    }

    const rawVerificado = req.body?.verificado;
    if (typeof rawVerificado !== 'boolean') {
      return res.status(400).json({ ok: false, error: 'Informe verificado: true ou false.' });
    }

    try {
      const auth = deps.verifyAuth(req);
      const saved = await deps.store.setPartnerVerified(partnerId, rawVerificado);
      await deps.store.appendAuditLog({
        actor_id: auth?.uid || 'admin',
        actor_email: auth?.email || '',
        actor_role: auth?.role || 'admin',
        acao: 'VERIFICACAO_REVENDA',
        recurso: `partner:${partnerId}`,
        detalhes: rawVerificado
          ? `Cadastro da revenda ${partnerId} marcado como conferido.`
          : `Selo de conferência removido da revenda ${partnerId}.`,
      });
      return res.json({
        ok: true,
        id: partnerId,
        verificado: saved.verificado,
        updated_at: saved.updated_at,
      });
    } catch (err: any) {
      return res.status(500).json({
        ok: false,
        error: err?.message || 'Erro ao salvar verificação da revenda no servidor.',
      });
    }
  });

  // Admin server-side audit log feed (authoritative server events only)
  app.get('/api/admin/audit-logs', deps.requireAdmin, async (req, res) => {
    try {
      const acao = typeof req.query.acao === 'string' ? req.query.acao.trim() : '';
      const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';
      const limit = Number(req.query.limit) || 200;
      const logs = await deps.store.getAuditLogs({ acao, query, limit });
      return res.json({
        ok: true,
        logs,
        storage: 'local-server',
        storagePath: 'data/admin-state.json',
      });
    } catch (err: any) {
      return res.status(500).json({
        ok: false,
        error: err?.message || 'Erro ao carregar trilha de auditoria do servidor.',
      });
    }
  });

  // Admin lists users merged with server accounts & persisted overrides (no password hashes)
  app.get('/api/admin/users', deps.requireAdmin, async (_req, res) => {
    try {
      await deps.store.ensureLoaded();
      const byId = new Map<string, UserProfile>();
      for (const base of INITIAL_USERS) {
        byId.set(base.id, deps.store.applyUserOverrideSync(base));
      }
      for (const acc of deps.listServerProfiles()) {
        byId.set(acc.id, deps.store.applyUserOverrideSync(acc));
      }
      return res.json({
        ok: true,
        users: Array.from(byId.values()),
      });
    } catch (err: any) {
      return res.status(500).json({
        ok: false,
        error: err?.message || 'Erro ao carregar usuários do servidor.',
      });
    }
  });

  // Admin updates user role or active status with immediate session revocation & Supabase sync
  app.patch('/api/admin/users/:id', deps.requireAdmin, async (req, res) => {
    const auth = deps.verifyAuth(req);
    if (!auth) {
      return res.status(401).json({ ok: false, error: 'Sessão inválida.' });
    }

    const userId = typeof req.params.id === 'string' ? req.params.id.trim() : '';
    if (!userId || userId.length > 100 || !/^[a-zA-Z0-9_.:-]+$/.test(userId)) {
      return res.status(400).json({ ok: false, error: 'Identificador do usuário inválido.' });
    }

    const patch: { role?: UserRole; ativo?: boolean } = {};
    if (req.body?.role !== undefined) {
      if (typeof req.body.role !== 'string' || !VALID_ROLES.has(req.body.role as UserRole)) {
        return res.status(400).json({ ok: false, error: 'Cargo/perfil inválido.' });
      }
      patch.role = req.body.role as UserRole;
    }
    if (req.body?.ativo !== undefined) {
      if (typeof req.body.ativo !== 'boolean') {
        return res.status(400).json({ ok: false, error: 'Status ativo deve ser booleano.' });
      }
      patch.ativo = req.body.ativo;
    }

    if (patch.role === undefined && patch.ativo === undefined) {
      return res.status(400).json({ ok: false, error: 'Nenhuma alteração enviada.' });
    }

    if (auth.uid === userId && (patch.ativo === false || (patch.role && patch.role !== 'admin'))) {
      return res.status(400).json({
        ok: false,
        error: 'Você não pode bloquear ou remover o cargo de administrador da sua própria sessão ativa.',
      });
    }

    try {
      const override = await deps.store.setUserOverride(userId, patch);
      const updatedInMem = deps.applyProfileMutationInMemory(userId, patch);

      const fallbackBase = INITIAL_USERS.find((u) => u.id === userId);
      const effectiveUser: UserProfile | null = updatedInMem
        ? updatedInMem
        : fallbackBase
          ? deps.store.applyUserOverrideSync(fallbackBase)
          : null;

      if (patch.ativo === false || patch.role !== undefined) {
        deps.activeServerSessions.revokeUserSessions(userId);
      }

      let provisionedPartner: PartnerStore | null = null;
      if (patch.role === 'revenda' && effectiveUser) {
        const prov = await deps.store.ensurePartnerForRevendaProfile(effectiveUser);
        provisionedPartner = prov.partner;
        await deps.store.appendAuditLog({
          actor_id: auth.uid,
          actor_email: auth.email || '',
          actor_role: auth.role,
          acao: 'PROVISIONAMENTO_REVENDA',
          recurso: `partner:${prov.partner.id}`,
          detalhes: `Loja "${prov.partner.nome}" (${prov.partner.id}) ${prov.created ? 'provisionada' : 'sincronizada'} para a conta ${effectiveUser.email}.`,
        });
      }

      await deps.store.appendAuditLog({
        actor_id: auth.uid,
        actor_email: auth.email || '',
        actor_role: auth.role,
        acao: 'ALTERACAO_USUARIO',
        recurso: `user:${userId}`,
        detalhes: `Conta ${effectiveUser?.email || userId} atualizada (${[
          patch.role ? `cargo=${patch.role}` : '',
          typeof patch.ativo === 'boolean' ? `ativo=${patch.ativo ? 'sim' : 'não'}` : '',
        ]
          .filter(Boolean)
          .join(', ')}).`,
      });

      let supabaseSynced = false;
      if (effectiveUser && deps.syncUserToSupabase) {
        const syncRes = await deps.syncUserToSupabase(effectiveUser).catch(() => ({
          synced: false,
        }));
        supabaseSynced = Boolean(syncRes.synced);
      }

      return res.json({
        ok: true,
        id: userId,
        override,
        user: effectiveUser,
        partner: provisionedPartner,
        supabaseSynced,
      });
    } catch (err: any) {
      return res.status(500).json({
        ok: false,
        error: err?.message || 'Erro ao atualizar usuário no servidor.',
      });
    }
  });
}
