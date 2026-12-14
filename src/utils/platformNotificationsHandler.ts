import type express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type {
  PlatformNotificationItem,
  TruckItem,
  UserAlertPreferences,
  UserProfile,
  UserRole,
} from '../types';
import { isValidListingId, sanitizeListingText } from './listingsStore';
import {
  buildRepasseEmailContent,
  isEligibleForRepasseEmailAlert,
  matchTruckAgainstUserInterest,
  resolveRepasseEmailRecipients,
} from './platformNotifications';

const MAX_STORED_NOTIFICATIONS = 1500;
const MAX_INTEREST_KEYWORDS = 20;
const MAX_SAVED_SEARCHES = 25;
export const ADMIN_BROADCAST_RECIPIENT = '*admin*';

export interface PlatformNotificationsStoreData {
  notifications: PlatformNotificationItem[];
  preferencesByUserId: Record<string, UserAlertPreferences>;
  repasseDispatchedListingIds: string[];
  modelMatchNotifiedKeys: string[];
  updatedAt: string;
}

export interface EmailSendResult {
  status: 'sent' | 'partial' | 'prepared_no_provider' | 'failed';
  eligibleCount: number;
  sentCount: number;
  failedCount: number;
  provider: 'resend' | 'none';
  errors?: string[];
}

export type EmailBatchSender = (input: {
  recipients: Array<{ email: string; nome: string }>;
  subject: string;
  text: string;
  html: string;
}) => Promise<EmailSendResult>;

export function createResendEmailBatchSender(): EmailBatchSender {
  return async ({ recipients, subject, text, html }): Promise<EmailSendResult> => {
    const apiKey = (process.env.RESEND_API_KEY || '').trim();
    const fromEmail =
      (process.env.RESEND_FROM_EMAIL || '').trim() ||
      'Caminhões à Venda <onboarding@resend.dev>';

    if (!apiKey) {
      return {
        status: 'prepared_no_provider',
        eligibleCount: recipients.length,
        sentCount: 0,
        failedCount: 0,
        provider: 'none',
      };
    }

    let sentCount = 0;
    let failedCount = 0;
    const errors: string[] = [];

    for (const recipient of recipients) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 10_000);
        const resp = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: fromEmail,
            to: [recipient.email],
            subject,
            html,
            text,
          }),
          signal: controller.signal,
        });
        clearTimeout(timer);

        if (resp.ok) {
          sentCount += 1;
        } else {
          failedCount += 1;
          if (errors.length < 5) {
            errors.push(`${recipient.email}: HTTP ${resp.status}`);
          }
        }
      } catch (err: any) {
        failedCount += 1;
        if (errors.length < 5) {
          errors.push(`${recipient.email}: ${err?.message || 'falha de rede'}`);
        }
      }
    }

    const status: EmailSendResult['status'] =
      sentCount > 0 && failedCount === 0
        ? 'sent'
        : sentCount > 0 && failedCount > 0
          ? 'partial'
          : 'failed';

    return {
      status,
      eligibleCount: recipients.length,
      sentCount,
      failedCount,
      provider: 'resend',
      ...(errors.length > 0 ? { errors } : {}),
    };
  };
}

export class PlatformNotificationsStore {
  private readonly filePath: string;
  private state: PlatformNotificationsStoreData = {
    notifications: [],
    preferencesByUserId: {},
    repasseDispatchedListingIds: [],
    modelMatchNotifiedKeys: [],
    updatedAt: '',
  };
  private loaded = false;

  constructor(private readonly dataDir: string) {
    this.filePath = path.resolve(dataDir, 'platform-notifications.json');
  }

  async ensureLoaded(): Promise<PlatformNotificationsStoreData> {
    if (this.loaded) return this.state;
    try {
      const raw = await fs.readFile(this.filePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PlatformNotificationsStoreData>;
      this.state = {
        notifications: Array.isArray(parsed?.notifications)
          ? parsed.notifications.slice(0, MAX_STORED_NOTIFICATIONS)
          : [],
        preferencesByUserId:
          parsed?.preferencesByUserId && typeof parsed.preferencesByUserId === 'object'
            ? parsed.preferencesByUserId
            : {},
        repasseDispatchedListingIds: Array.isArray(parsed?.repasseDispatchedListingIds)
          ? parsed.repasseDispatchedListingIds.slice(-1000)
          : [],
        modelMatchNotifiedKeys: Array.isArray(parsed?.modelMatchNotifiedKeys)
          ? parsed.modelMatchNotifiedKeys.slice(-5000)
          : [],
        updatedAt: typeof parsed?.updatedAt === 'string' ? parsed.updatedAt : '',
      };
    } catch {
      this.state = {
        notifications: [],
        preferencesByUserId: {},
        repasseDispatchedListingIds: [],
        modelMatchNotifiedKeys: [],
        updatedAt: '',
      };
    }
    this.loaded = true;
    return this.state;
  }

  private async save(): Promise<void> {
    await fs.mkdir(path.dirname(this.filePath), { recursive: true });
    this.state.updatedAt = new Date().toISOString();
    const tmpFile = `${this.filePath}.${process.pid}.${Date.now()}.tmp`;
    await fs.writeFile(tmpFile, JSON.stringify(this.state, null, 2), 'utf8');
    await fs.rename(tmpFile, this.filePath);
  }

  async addNotification(
    item: Omit<PlatformNotificationItem, 'id' | 'created_at' | 'read'> & { read?: boolean }
  ): Promise<PlatformNotificationItem> {
    await this.ensureLoaded();
    const created: PlatformNotificationItem = {
      ...item,
      id: `notif-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      read: Boolean(item.read),
      created_at: new Date().toISOString(),
    };
    this.state.notifications.unshift(created);
    if (this.state.notifications.length > MAX_STORED_NOTIFICATIONS) {
      this.state.notifications = this.state.notifications.slice(0, MAX_STORED_NOTIFICATIONS);
    }
    await this.save();
    return created;
  }

  async listForUser(userId: string, role: string, limit = 60): Promise<PlatformNotificationItem[]> {
    await this.ensureLoaded();
    const isAdmin = role === 'admin';
    return this.state.notifications
      .filter(
        (n) =>
          n.recipient_user_id === userId ||
          (isAdmin && n.recipient_user_id === ADMIN_BROADCAST_RECIPIENT)
      )
      .slice(0, Math.max(1, Math.min(200, limit)));
  }

  async listAdminListingAlerts(limit = 50): Promise<PlatformNotificationItem[]> {
    await this.ensureLoaded();
    return this.state.notifications
      .filter((n) => n.type === 'novo_anuncio_admin')
      .slice(0, Math.max(1, Math.min(200, limit)));
  }

  async markRead(
    notificationId: string,
    actor: { uid: string; role: string }
  ): Promise<PlatformNotificationItem | null> {
    await this.ensureLoaded();
    const target = this.state.notifications.find((n) => n.id === notificationId);
    if (!target) return null;
    const isOwner = target.recipient_user_id === actor.uid;
    const isAdminBroadcast =
      actor.role === 'admin' && target.recipient_user_id === ADMIN_BROADCAST_RECIPIENT;
    if (!isOwner && !isAdminBroadcast) return null;
    target.read = true;
    await this.save();
    return target;
  }

  async markAllReadForUser(actor: { uid: string; role: string }): Promise<number> {
    await this.ensureLoaded();
    const isAdmin = actor.role === 'admin';
    let changed = 0;
    for (const n of this.state.notifications) {
      if (
        !n.read &&
        (n.recipient_user_id === actor.uid ||
          (isAdmin && n.recipient_user_id === ADMIN_BROADCAST_RECIPIENT))
      ) {
        n.read = true;
        changed += 1;
      }
    }
    if (changed > 0) await this.save();
    return changed;
  }

  async updateAdminAlertChecklist(
    notificationId: string,
    patch: {
      read?: boolean;
      checklist?: Partial<{
        verificar_dados: boolean;
        revisar_descricao: boolean;
        criar_artes: boolean;
        compartilhar_facebook: boolean;
      }>;
    }
  ): Promise<PlatformNotificationItem | null> {
    await this.ensureLoaded();
    const target = this.state.notifications.find(
      (n) => n.id === notificationId && n.type === 'novo_anuncio_admin'
    );
    if (!target) return null;

    if (patch.checklist) {
      const prev = target.metadata?.checklist || {
        verificar_dados: false,
        revisar_descricao: false,
        criar_artes: false,
        compartilhar_facebook: false,
      };
      target.metadata = {
        ...target.metadata,
        checklist: {
          verificar_dados:
            typeof patch.checklist.verificar_dados === 'boolean'
              ? patch.checklist.verificar_dados
              : prev.verificar_dados,
          revisar_descricao:
            typeof patch.checklist.revisar_descricao === 'boolean'
              ? patch.checklist.revisar_descricao
              : prev.revisar_descricao,
          criar_artes:
            typeof patch.checklist.criar_artes === 'boolean'
              ? patch.checklist.criar_artes
              : prev.criar_artes,
          compartilhar_facebook:
            typeof patch.checklist.compartilhar_facebook === 'boolean'
              ? patch.checklist.compartilhar_facebook
              : prev.compartilhar_facebook,
        },
      };
      const c = target.metadata.checklist;
      if (c && c.verificar_dados && c.revisar_descricao && c.criar_artes && c.compartilhar_facebook) {
        target.read = true;
      }
    }

    if (typeof patch.read === 'boolean') {
      target.read = patch.read;
    }

    await this.save();
    return target;
  }

  async getUserPreferences(userId: string, userRole: UserRole): Promise<UserAlertPreferences> {
    await this.ensureLoaded();
    const existing = this.state.preferencesByUserId[userId];
    if (existing) return existing;
    return {
      user_id: userId,
      push_enabled: false,
      receber_email_repasse: userRole === 'revenda',
      modelos_interesse: [],
      saved_searches: [],
      updated_at: '',
    };
  }

  async setUserPreferences(
    userId: string,
    userRole: UserRole,
    input: Partial<Omit<UserAlertPreferences, 'user_id' | 'updated_at'>>
  ): Promise<UserAlertPreferences> {
    await this.ensureLoaded();
    const current = await this.getUserPreferences(userId, userRole);

    const sanitizedModels = Array.isArray(input.modelos_interesse)
      ? Array.from(
          new Set(
            input.modelos_interesse
              .map((m) => sanitizeListingText(m, 60))
              .filter((m) => m.length >= 2)
          )
        ).slice(0, MAX_INTEREST_KEYWORDS)
      : current.modelos_interesse;

    const sanitizedSearches = Array.isArray(input.saved_searches)
      ? input.saved_searches
          .filter((s) => s && typeof s === 'object')
          .slice(0, MAX_SAVED_SEARCHES)
          .map((s) => ({
            termo: sanitizeListingText(s.termo, 80) || undefined,
            categoria: sanitizeListingText(s.categoria, 30) || undefined,
            marca: sanitizeListingText(s.marca, 40) || undefined,
            estado: sanitizeListingText(s.estado, 4)?.toUpperCase() || undefined,
            maxPrice:
              typeof s.maxPrice === 'number' && Number.isFinite(s.maxPrice) && s.maxPrice > 0
                ? Math.round(s.maxPrice)
                : undefined,
            minYear:
              typeof s.minYear === 'number' && Number.isFinite(s.minYear) && s.minYear >= 1950
                ? Math.round(s.minYear)
                : undefined,
            abaixoFipeOnly: Boolean(s.abaixoFipeOnly),
          }))
      : current.saved_searches || [];

    const next: UserAlertPreferences = {
      user_id: userId,
      push_enabled:
        typeof input.push_enabled === 'boolean' ? input.push_enabled : current.push_enabled,
      receber_email_repasse:
        typeof input.receber_email_repasse === 'boolean'
          ? input.receber_email_repasse
          : current.receber_email_repasse,
      modelos_interesse: sanitizedModels,
      saved_searches: sanitizedSearches,
      updated_at: new Date().toISOString(),
    };

    this.state.preferencesByUserId[userId] = next;
    await this.save();
    return next;
  }

  async getAllPreferencesMap(): Promise<Map<string, UserAlertPreferences>> {
    await this.ensureLoaded();
    return new Map(Object.entries(this.state.preferencesByUserId));
  }

  async hasDispatchedRepasseForListing(listingId: string): Promise<boolean> {
    await this.ensureLoaded();
    return this.state.repasseDispatchedListingIds.includes(listingId);
  }

  async markRepasseDispatchedForListing(listingId: string): Promise<void> {
    await this.ensureLoaded();
    if (!this.state.repasseDispatchedListingIds.includes(listingId)) {
      this.state.repasseDispatchedListingIds.push(listingId);
      if (this.state.repasseDispatchedListingIds.length > 1000) {
        this.state.repasseDispatchedListingIds = this.state.repasseDispatchedListingIds.slice(-1000);
      }
      await this.save();
    }
  }

  async hasNotifiedModelMatch(listingId: string, userId: string): Promise<boolean> {
    await this.ensureLoaded();
    return this.state.modelMatchNotifiedKeys.includes(`${listingId}::${userId}`);
  }

  async markModelMatchNotified(listingId: string, userId: string): Promise<void> {
    await this.ensureLoaded();
    const key = `${listingId}::${userId}`;
    if (!this.state.modelMatchNotifiedKeys.includes(key)) {
      this.state.modelMatchNotifiedKeys.push(key);
      if (this.state.modelMatchNotifiedKeys.length > 5000) {
        this.state.modelMatchNotifiedKeys = this.state.modelMatchNotifiedKeys.slice(-5000);
      }
      await this.save();
    }
  }

  async processListingEvent(input: {
    event: 'created' | 'approved';
    truck: TruckItem;
    ownerName?: string;
    allUsers: readonly UserProfile[];
    appOrigin: string;
    sendEmailBatch: EmailBatchSender;
  }): Promise<{
    adminAlertId?: string;
    ownerCorrectionNotified: boolean;
    similarModelMatchesCount: number;
    repasseEmailResult?: EmailSendResult;
  }> {
    const { event, truck, ownerName, allUsers, appOrigin, sendEmailBatch } = input;
    const prefsMap = await this.getAllPreferencesMap();

    let adminAlertId: string | undefined;
    let ownerCorrectionNotified = false;
    let similarModelMatchesCount = 0;
    let repasseEmailResult: EmailSendResult | undefined;

    // 1. Repasse + Abaixo da FIPE email alert to registered lojistas/revendas + opted-in users
    if (
      isEligibleForRepasseEmailAlert(truck) &&
      !(await this.hasDispatchedRepasseForListing(truck.id))
    ) {
      const recipients = resolveRepasseEmailRecipients(allUsers, prefsMap, truck.user_id);
      if (recipients.length > 0) {
        const listingUrl = `${appOrigin.replace(/\/+$/, '')}/caminhoes/${encodeURIComponent(truck.id)}`;
        const emailContent = buildRepasseEmailContent(truck, listingUrl);
        repasseEmailResult = await sendEmailBatch({
          recipients: recipients.map((r) => ({ email: r.email, nome: r.nome })),
          subject: emailContent.subject,
          text: emailContent.text,
          html: emailContent.html,
        });

        await this.markRepasseDispatchedForListing(truck.id);

        const precoFmt = new Intl.NumberFormat('pt-BR', {
          style: 'currency',
          currency: 'BRL',
          maximumFractionDigits: 0,
        }).format(truck.preco);

        for (const r of recipients) {
          await this.addNotification({
            recipient_user_id: r.userId,
            recipient_role: r.role,
            type: 'repasse_oportunidade',
            title: `Oportunidade de Repasse abaixo da FIPE: ${truck.titulo}`,
            message: `${truck.marca} ${truck.modelo} (${truck.ano_fabricacao}) por ${precoFmt} em ${truck.cidade}/${truck.estado}.`,
            listing_id: truck.id,
            listing_titulo: truck.titulo,
            action_label: 'Ver Repasse',
            action_route: `/caminhoes/${truck.id}`,
            metadata: {
              preco: truck.preco,
              preco_fipe: truck.preco_fipe,
              abaixo_fipe: true,
              repasse: true,
            },
          });
        }
      }
    }

    // 2. Admin workflow notification on newly created listing (create arts, description, share on Facebook, verify data)
    if (event === 'created') {
      const flags: string[] = [];
      if (truck.repasse) flags.push('REPASSE');
      if (truck.abaixo_fipe) flags.push('ABAIXO DA FIPE');
      if (truck.possivel_duplicado) flags.push('POSSÍVEL DUPLICADO');
      if (truck.alerta_preco_irreal) flags.push('PREÇO >40% ABAIXO FIPE');
      if (truck.status_publicacao === 'reprovado') flags.push('REPROVADO AUTOMÁTICO');

      const adminNotif = await this.addNotification({
        recipient_user_id: ADMIN_BROADCAST_RECIPIENT,
        recipient_role: 'admin',
        type: 'novo_anuncio_admin',
        title: `Novo anúncio: ${truck.titulo}`,
        message: `${ownerName || 'Anunciante'} cadastrou ${truck.marca} ${truck.modelo} (${truck.cidade}/${truck.estado})${flags.length > 0 ? ` · ${flags.join(' · ')}` : ''}. Verifique os dados, crie artes/descrição e compartilhe no Facebook.`,
        listing_id: truck.id,
        listing_titulo: truck.titulo,
        action_label: 'Abrir Anúncio',
        action_route: `/caminhoes/${truck.id}`,
        metadata: {
          owner_user_id: truck.user_id,
          owner_name: ownerName,
          preco: truck.preco,
          preco_fipe: truck.preco_fipe,
          abaixo_fipe: truck.abaixo_fipe,
          repasse: Boolean(truck.repasse),
          quality_issues: Array.isArray(truck.motivos_reprovacao) ? truck.motivos_reprovacao : [],
          checklist: {
            verificar_dados: false,
            revisar_descricao: false,
            criar_artes: false,
            compartilhar_facebook: false,
          },
          ...(repasseEmailResult
            ? {
                email_dispatch: {
                  status: repasseEmailResult.status,
                  eligibleCount: repasseEmailResult.eligibleCount,
                  sentCount: repasseEmailResult.sentCount,
                  failedCount: repasseEmailResult.failedCount,
                  provider: repasseEmailResult.provider,
                },
              }
            : {}),
        },
      });
      adminAlertId = adminNotif.id;

      // Notify creator immediately if auto-rejected for missing/wrong info
      if (
        truck.status_publicacao === 'reprovado' &&
        truck.user_id &&
        (truck.motivo_reprovacao || (truck.motivos_reprovacao && truck.motivos_reprovacao.length > 0))
      ) {
        await this.addNotification({
          recipient_user_id: truck.user_id,
          type: 'correcao_anuncio',
          title: `Ajuste necessário no anúncio: ${truck.titulo}`,
          message:
            truck.motivos_reprovacao && truck.motivos_reprovacao.length > 0
              ? `Itens para corrigir: ${truck.motivos_reprovacao.join(' ')}`
              : truck.motivo_reprovacao || 'Verifique fotos e informações do veículo.',
          listing_id: truck.id,
          listing_titulo: truck.titulo,
          action_label: 'Corrigir e Reenviar',
          action_route: '/painel/anuncios',
          metadata: {
            quality_issues: truck.motivos_reprovacao || [],
          },
        });
        ownerCorrectionNotified = true;
      }
    }

    // 3. Notify logged-in / subscribed users searching for a similar model (Push + In-App)
    if (truck.status_publicacao === 'aprovado' && !truck.vendido) {
      for (const [userId, prefs] of prefsMap.entries()) {
        if (userId === truck.user_id) continue;
        const match = matchTruckAgainstUserInterest(truck, prefs);
        if (!match.matched) continue;
        if (await this.hasNotifiedModelMatch(truck.id, userId)) continue;

        const precoFmt = new Intl.NumberFormat('pt-BR', {
          style: 'currency',
          currency: 'BRL',
          maximumFractionDigits: 0,
        }).format(truck.preco);

        await this.addNotification({
          recipient_user_id: userId,
          type: 'modelo_parecido',
          title: `Novo veículo parecido com sua busca: ${truck.titulo}`,
          message: `Combina com "${match.matchedReason}" · ${precoFmt} em ${truck.cidade}/${truck.estado}.`,
          listing_id: truck.id,
          listing_titulo: truck.titulo,
          action_label: 'Ver Veículo',
          action_route: `/caminhoes/${truck.id}`,
          metadata: {
            preco: truck.preco,
            abaixo_fipe: truck.abaixo_fipe,
            repasse: Boolean(truck.repasse),
          },
        });
        await this.markModelMatchNotified(truck.id, userId);
        similarModelMatchesCount += 1;
      }
    }

    return {
      adminAlertId,
      ownerCorrectionNotified,
      similarModelMatchesCount,
      repasseEmailResult,
    };
  }
}

export interface PlatformNotificationRoutesDeps {
  store: PlatformNotificationsStore;
  verifyAuth: (req: express.Request) => { uid: string; role: string; email?: string } | null;
  requireAdmin: express.RequestHandler;
  getCatalog: () => Promise<TruckItem[]>;
  onMarkListingNeedsCorrection?: (
    listingId: string,
    motivo: string,
    actor: { uid: string; role: string; email?: string }
  ) => Promise<void>;
  appendAuditLog: (entry: {
    actor_id: string;
    actor_email: string;
    actor_role: string;
    acao: string;
    recurso: string;
    detalhes: string;
  }) => Promise<unknown>;
}

export function registerPlatformNotificationRoutes(
  app: express.Express,
  deps: PlatformNotificationRoutesDeps
): void {
  // Authenticated user's notification feed
  app.get('/api/notifications/my', async (req, res) => {
    const auth = deps.verifyAuth(req);
    if (!auth) {
      return res.status(401).json({ ok: false, error: 'Autenticação necessária.' });
    }
    try {
      const notifications = await deps.store.listForUser(auth.uid, auth.role, 80);
      const unreadCount = notifications.reduce((acc, n) => acc + (n.read ? 0 : 1), 0);
      return res.json({ ok: true, notifications, unreadCount });
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || 'Erro ao carregar notificações.' });
    }
  });

  app.patch('/api/notifications/:id/read', async (req, res) => {
    const auth = deps.verifyAuth(req);
    if (!auth) {
      return res.status(401).json({ ok: false, error: 'Autenticação necessária.' });
    }
    const id = typeof req.params.id === 'string' ? req.params.id.trim() : '';
    if (!isValidListingId(id)) {
      return res.status(400).json({ ok: false, error: 'ID de notificação inválido.' });
    }
    const updated = await deps.store.markRead(id, auth);
    if (!updated) {
      return res.status(404).json({ ok: false, error: 'Notificação não encontrada.' });
    }
    return res.json({ ok: true, notification: updated });
  });

  app.post('/api/notifications/read-all', async (req, res) => {
    const auth = deps.verifyAuth(req);
    if (!auth) {
      return res.status(401).json({ ok: false, error: 'Autenticação necessária.' });
    }
    const updatedCount = await deps.store.markAllReadForUser(auth);
    return res.json({ ok: true, updatedCount });
  });

  // User alert preferences (browser push, models of interest, repasse email opt-in, synced saved searches)
  app.get('/api/notifications/preferences', async (req, res) => {
    const auth = deps.verifyAuth(req);
    if (!auth) {
      return res.status(401).json({ ok: false, error: 'Autenticação necessária.' });
    }
    const prefs = await deps.store.getUserPreferences(auth.uid, auth.role as UserRole);
    return res.json({ ok: true, preferences: prefs });
  });

  app.put('/api/notifications/preferences', async (req, res) => {
    const auth = deps.verifyAuth(req);
    if (!auth) {
      return res.status(401).json({ ok: false, error: 'Autenticação necessária.' });
    }
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const prefs = await deps.store.setUserPreferences(auth.uid, auth.role as UserRole, {
      ...(typeof body.push_enabled === 'boolean' ? { push_enabled: body.push_enabled } : {}),
      ...(typeof body.receber_email_repasse === 'boolean'
        ? { receber_email_repasse: body.receber_email_repasse }
        : {}),
      ...(Array.isArray(body.modelos_interesse) ? { modelos_interesse: body.modelos_interesse } : {}),
      ...(Array.isArray(body.saved_searches) ? { saved_searches: body.saved_searches } : {}),
    });
    return res.json({ ok: true, preferences: prefs });
  });

  // Admin: New listing workflow alerts queue
  app.get('/api/admin/listing-alerts', deps.requireAdmin, async (_req, res) => {
    try {
      const alerts = await deps.store.listAdminListingAlerts(50);
      const unreadCount = alerts.reduce((acc, a) => acc + (a.read ? 0 : 1), 0);
      return res.json({ ok: true, alerts, unreadCount });
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || 'Erro ao carregar fila do admin.' });
    }
  });

  app.patch('/api/admin/listing-alerts/:id', deps.requireAdmin, async (req, res) => {
    const id = typeof req.params.id === 'string' ? req.params.id.trim() : '';
    if (!isValidListingId(id)) {
      return res.status(400).json({ ok: false, error: 'ID inválido.' });
    }
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const updated = await deps.store.updateAdminAlertChecklist(id, {
      ...(typeof body.read === 'boolean' ? { read: body.read } : {}),
      ...(body.checklist && typeof body.checklist === 'object' ? { checklist: body.checklist } : {}),
    });
    if (!updated) {
      return res.status(404).json({ ok: false, error: 'Alerta administrativo não encontrado.' });
    }
    return res.json({ ok: true, alert: updated });
  });

  // Admin: Notify listing creator about incorrect/missing information
  app.post('/api/admin/listings/:id/notify-owner', deps.requireAdmin, async (req, res) => {
    const auth = deps.verifyAuth(req);
    if (!auth) {
      return res.status(401).json({ ok: false, error: 'Sessão inválida.' });
    }
    const listingId = typeof req.params.id === 'string' ? req.params.id.trim() : '';
    if (!isValidListingId(listingId)) {
      return res.status(400).json({ ok: false, error: 'ID de anúncio inválido.' });
    }

    const mensagem = sanitizeListingText(req.body?.mensagem, 500);
    if (mensagem.length < 8) {
      return res.status(400).json({
        ok: false,
        error: 'Escreva uma orientação clara para o anunciante (mínimo 8 caracteres).',
      });
    }
    const reprovarAnuncio = Boolean(req.body?.reprovar_anuncio);

    try {
      const catalog = await deps.getCatalog();
      const target = catalog.find((t) => t.id === listingId);
      if (!target) {
        return res.status(404).json({ ok: false, error: 'Anúncio não encontrado.' });
      }
      if (!target.user_id) {
        return res.status(400).json({ ok: false, error: 'Este anúncio não possui criador vinculado.' });
      }

      if (reprovarAnuncio && deps.onMarkListingNeedsCorrection) {
        await deps.onMarkListingNeedsCorrection(target.id, mensagem, auth);
      }

      const notif = await deps.store.addNotification({
        recipient_user_id: target.user_id,
        type: 'correcao_anuncio',
        title: `Verificação do anúncio: ${target.titulo}`,
        message: mensagem,
        listing_id: target.id,
        listing_titulo: target.titulo,
        action_label: 'Corrigir Anúncio',
        action_route: '/painel/anuncios',
        metadata: {
          quality_issues: [mensagem],
        },
      });

      await deps.appendAuditLog({
        actor_id: auth.uid,
        actor_email: auth.email || '',
        actor_role: auth.role,
        acao: 'NOTIFICAR_CRIADOR_CORRECAO',
        recurso: `listing:${target.id}`,
        detalhes: `Criador (${target.user_id}) notificado sobre informações do anúncio "${target.titulo}"${reprovarAnuncio ? ' (anúncio marcado como reprovado para ajuste)' : ''}.`,
      });

      return res.status(201).json({
        ok: true,
        notification: notif,
        message: 'Criador do anúncio notificado com sucesso.',
      });
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || 'Erro ao notificar criador.' });
    }
  });
}
