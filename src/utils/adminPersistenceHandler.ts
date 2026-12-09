import type express from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { PartnerStore, PlanItem, UserProfile, UserRole } from '../types';
import { INITIAL_PARTNERS, INITIAL_PLANOS, INITIAL_USERS } from '../data/mockData';
import type { ActiveSessionRegistry } from './authSessions';

export interface AdminUserOverride {
  role?: UserRole;
  ativo?: boolean;
  updated_at: string;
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

export interface AdminStateStore {
  userOverrides: Record<string, AdminUserOverride>;
  partnerVerifiedOverrides: Record<string, AdminPartnerVerifiedOverride>;
  planOverrides: Record<string, AdminPlanOverride>;
  vipUserIds: string[];
}

const VALID_ROLES = new Set<UserRole>(['comprador', 'vendedor', 'revenda', 'admin']);

export function createEmptyAdminStateStore(): AdminStateStore {
  return {
    userOverrides: {},
    partnerVerifiedOverrides: {},
    planOverrides: {},
    vipUserIds: [],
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
        partnerVerifiedOverrides:
          parsed?.partnerVerifiedOverrides && typeof parsed.partnerVerifiedOverrides === 'object'
            ? parsed.partnerVerifiedOverrides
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

  applyUserOverrideSync(profile: UserProfile): UserProfile {
    const ov = this.state.userOverrides[profile.id];
    if (!ov) return profile;
    return {
      ...profile,
      ...(ov.role ? { role: ov.role } : {}),
      ...(typeof ov.ativo === 'boolean' ? { ativo: ov.ativo } : {}),
      updated_at: ov.updated_at || profile.updated_at,
    };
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
    return basePartners.map((p) => {
      const ov = this.state.partnerVerifiedOverrides[p.id];
      return ov ? { ...p, verificado: ov.verificado } : p;
    });
  }

  async setPartnerVerified(partnerId: string, verificado: boolean): Promise<AdminPartnerVerifiedOverride> {
    await this.ensureLoaded();
    const entry: AdminPartnerVerifiedOverride = {
      verificado,
      updated_at: new Date().toISOString(),
    };
    this.state.partnerVerifiedOverrides[partnerId] = entry;
    await this.save();
    return entry;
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
  verifyAuth: (req: express.Request) => { uid: string; role: UserRole } | null;
  activeServerSessions: ActiveSessionRegistry;
  listServerProfiles: () => UserProfile[];
  applyProfileMutationInMemory: (
    userId: string,
    patch: { role?: UserRole; ativo?: boolean }
  ) => UserProfile | null;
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
      const updated = await deps.store.setPlanOverride(planId, validation.patch, INITIAL_PLANOS);
      if (!updated) {
        return res.status(404).json({ ok: false, error: 'Plano não encontrado.' });
      }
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
      const vipUserIds = await deps.store.setUserVipStatus(userId, vip);
      return res.json({ ok: true, userId, vip, vipUserIds });
    } catch (err: any) {
      return res.status(500).json({
        ok: false,
        error: err?.message || 'Erro ao atualizar status VIP no servidor.',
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
      const saved = await deps.store.setPartnerVerified(partnerId, rawVerificado);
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
