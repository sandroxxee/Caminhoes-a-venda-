import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  AdminPersistenceStore,
  registerAdminPersistenceRoutes,
} from './adminPersistenceHandler';
import { ActiveSessionRegistry } from './authSessions';
import { INITIAL_PARTNERS, INITIAL_USERS } from '../data/mockData';
import type { UserProfile, UserRole } from '../types';

async function withTempServer(
  options: {
    authUser?: { uid: string; role: UserRole } | null;
    syncUserToSupabase?: (profile: UserProfile) => Promise<{ synced: boolean; message?: string }>;
  },
  fn: (ctx: {
    baseUrl: string;
    store: AdminPersistenceStore;
    sessions: ActiveSessionRegistry;
    dataDir: string;
  }) => Promise<void>
) {
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'cv-admin-test-'));
  const store = new AdminPersistenceStore(dataDir);
  await store.ensureLoaded();

  const sessions = new ActiveSessionRegistry();
  sessions.register('sess-target', 'user-vendedor-1', Date.now() + 60_000);
  sessions.register('sess-other', 'user-admin-1', Date.now() + 60_000);

  const memUsers = new Map<string, UserProfile>(
    INITIAL_USERS.map((u) => [u.id, { ...u }])
  );

  const app = express();
  app.use(express.json());

  const verifyAuth = () => options.authUser ?? null;
  const requireAdmin: express.RequestHandler = (_req, res, next) => {
    const auth = verifyAuth();
    if (!auth) {
      res.status(401).json({ ok: false, error: 'Não autenticado.' });
      return;
    }
    if (auth.role !== 'admin') {
      res.status(403).json({ ok: false, error: 'Acesso restrito a administradores.' });
      return;
    }
    next();
  };

  registerAdminPersistenceRoutes(app, {
    store,
    requireAdmin,
    verifyAuth,
    activeServerSessions: sessions,
    listServerProfiles: () => Array.from(memUsers.values()),
    applyProfileMutationInMemory: (userId, patch) => {
      const existing = memUsers.get(userId);
      if (!existing) return null;
      const updated: UserProfile = {
        ...existing,
        ...(patch.role ? { role: patch.role } : {}),
        ...(typeof patch.ativo === 'boolean' ? { ativo: patch.ativo } : {}),
        updated_at: new Date().toISOString(),
      };
      memUsers.set(userId, updated);
      return updated;
    },
    syncUserToSupabase: options.syncUserToSupabase,
  });

  const server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    await fn({ baseUrl, store, sessions, dataDir });
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await fs.rm(dataDir, { recursive: true, force: true });
  }
}

test('AdminPersistenceStore persists user overrides and partner verifications across reloads', async () => {
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'cv-store-reload-'));
  try {
    const store1 = new AdminPersistenceStore(dataDir);
    await store1.setUserOverride('user-vendedor-1', { role: 'revenda', ativo: false });
    const targetPartner = INITIAL_PARTNERS[0];
    await store1.setPartnerVerified(targetPartner.id, !targetPartner.verificado);

    const store2 = new AdminPersistenceStore(dataDir);
    await store2.ensureLoaded();
    const ov = store2.getUserOverrideSync('user-vendedor-1');
    assert.equal(ov?.role, 'revenda');
    assert.equal(ov?.ativo, false);

    const partners = await store2.getPartnersWithOverrides(INITIAL_PARTNERS);
    const reloadedPartner = partners.find((p) => p.id === targetPartner.id);
    assert.equal(reloadedPartner?.verificado, !targetPartner.verificado);
  } finally {
    await fs.rm(dataDir, { recursive: true, force: true });
  }
});

test('admin persistence routes enforce 401/403 while keeping /api/partners public', async () => {
  await withTempServer({ authUser: null }, async ({ baseUrl }) => {
    const pubPartners = await fetch(`${baseUrl}/api/partners`);
    assert.equal(pubPartners.status, 200);
    const pubBody = (await pubPartners.json()) as { ok: boolean; partners: unknown[] };
    assert.equal(pubBody.ok, true);
    assert.equal(pubBody.partners.length, INITIAL_PARTNERS.length);

    const unauthUsers = await fetch(`${baseUrl}/api/admin/users`);
    assert.equal(unauthUsers.status, 401);

    const unauthVerify = await fetch(`${baseUrl}/api/admin/partners/${INITIAL_PARTNERS[0].id}/verify`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ verificado: true }),
    });
    assert.equal(unauthVerify.status, 401);
  });

  await withTempServer({ authUser: { uid: 'user-vendedor-1', role: 'vendedor' } }, async ({ baseUrl }) => {
    const forbiddenUsers = await fetch(`${baseUrl}/api/admin/users`);
    assert.equal(forbiddenUsers.status, 403);

    const forbiddenPatch = await fetch(`${baseUrl}/api/admin/users/user-vendedor-1`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'admin' }),
    });
    assert.equal(forbiddenPatch.status, 403);
  });
});

test('admin user updates block self-demotion/self-lockout, revoke target sessions, and sync Supabase', async () => {
  const syncedProfiles: UserProfile[] = [];
  await withTempServer(
    {
      authUser: { uid: 'user-admin-1', role: 'admin' },
      syncUserToSupabase: async (profile) => {
        syncedProfiles.push(profile);
        return { synced: true };
      },
    },
    async ({ baseUrl, sessions }) => {
      // Self-lockout / self-demotion must fail with 400
      const selfLock = await fetch(`${baseUrl}/api/admin/users/user-admin-1`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ativo: false }),
      });
      assert.equal(selfLock.status, 400);

      const selfDemote = await fetch(`${baseUrl}/api/admin/users/user-admin-1`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: 'comprador' }),
      });
      assert.equal(selfDemote.status, 400);

      // Admin updates target user role & status -> revokes target user's sessions
      const patchResp = await fetch(`${baseUrl}/api/admin/users/user-vendedor-1`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: 'revenda', ativo: false }),
      });
      assert.equal(patchResp.status, 200);
      const patchData = (await patchResp.json()) as {
        ok: boolean;
        supabaseSynced: boolean;
        user: UserProfile;
      };
      assert.equal(patchData.ok, true);
      assert.equal(patchData.supabaseSynced, true);
      assert.equal(patchData.user.role, 'revenda');
      assert.equal(patchData.user.ativo, false);
      assert.equal(syncedProfiles.length, 1);

      // Session for target user must be revoked immediately; admin session stays active
      assert.equal(sessions.isActive('sess-target', 'user-vendedor-1'), false);
      assert.equal(sessions.isActive('sess-other', 'user-admin-1'), true);

      // Partner verification persists and reflects on public /api/partners
      const targetPartner = INITIAL_PARTNERS[0];
      const nextVerified = !targetPartner.verificado;
      const verifyResp = await fetch(
        `${baseUrl}/api/admin/partners/${encodeURIComponent(targetPartner.id)}/verify`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ verificado: nextVerified }),
        }
      );
      assert.equal(verifyResp.status, 200);

      const partnersResp = await fetch(`${baseUrl}/api/partners`);
      const partnersBody = (await partnersResp.json()) as {
        ok: boolean;
        partners: Array<{ id: string; verificado: boolean }>;
      };
      const updated = partnersBody.partners.find((p) => p.id === targetPartner.id);
      assert.equal(updated?.verificado, nextVerified);
    }
  );
});

test('admin plans and VIP routes enforce auth, validate input, and persist across reloads', async () => {
  // Unauthenticated cannot mutate plans or VIP, but GET /api/plans is public
  await withTempServer({ authUser: null }, async ({ baseUrl }) => {
    const pubPlans = await fetch(`${baseUrl}/api/plans`);
    assert.equal(pubPlans.status, 200);
    const pubData = (await pubPlans.json()) as { ok: boolean; plans: Array<{ id: string }>; vipUserIds: string[] };
    assert.equal(pubData.ok, true);
    assert.ok(pubData.plans.length >= 3);
    assert.deepEqual(pubData.vipUserIds, []);

    const unauthPlan = await fetch(`${baseUrl}/api/admin/plans/${pubData.plans[0].id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ preco: 199 }),
    });
    assert.equal(unauthPlan.status, 401);

    const unauthVip = await fetch(`${baseUrl}/api/admin/vip-users/user-vendedor-1`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ vip: true }),
    });
    assert.equal(unauthVip.status, 401);
  });

  // Non-admin gets 403
  await withTempServer({ authUser: { uid: 'user-vendedor-1', role: 'vendedor' } }, async ({ baseUrl }) => {
    const forbiddenVip = await fetch(`${baseUrl}/api/admin/vip-users/user-vendedor-1`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ vip: true }),
    });
    assert.equal(forbiddenVip.status, 403);
  });

  // Admin updates a plan and toggles VIP, and changes survive a fresh store reload
  await withTempServer({ authUser: { uid: 'user-admin-1', role: 'admin' } }, async ({ baseUrl, dataDir }) => {
    const initialResp = await fetch(`${baseUrl}/api/plans`);
    const initialData = (await initialResp.json()) as {
      ok: boolean;
      plans: Array<{ id: string; nome: string; preco: number; ativo: boolean }>;
    };
    const targetPlan = initialData.plans[1];

    // Invalid price -> 400
    const badPrice = await fetch(`${baseUrl}/api/admin/plans/${encodeURIComponent(targetPlan.id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ preco: -10 }),
    });
    assert.equal(badPrice.status, 400);

    // Unknown plan -> 404
    const notFound = await fetch(`${baseUrl}/api/admin/plans/plan-inexistente`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ preco: 100 }),
    });
    assert.equal(notFound.status, 404);

    // Valid plan update -> 200
    const okPlan = await fetch(`${baseUrl}/api/admin/plans/${encodeURIComponent(targetPlan.id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        nome: 'Plano Revenda Ouro',
        preco: 349.5,
        limite_anuncios: 40,
        recursos: ['Até 40 anúncios', 'Destaque automático'],
        ativo: true,
      }),
    });
    assert.equal(okPlan.status, 200);
    const okPlanBody = (await okPlan.json()) as {
      ok: boolean;
      plan: { id: string; nome: string; preco: number; limite_anuncios: number };
    };
    assert.equal(okPlanBody.plan.nome, 'Plano Revenda Ouro');
    assert.equal(okPlanBody.plan.preco, 349.5);
    assert.equal(okPlanBody.plan.limite_anuncios, 40);

    // Grant VIP -> 200
    const grantVip = await fetch(`${baseUrl}/api/admin/vip-users/user-vendedor-1`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ vip: true }),
    });
    assert.equal(grantVip.status, 200);
    const grantVipBody = (await grantVip.json()) as { ok: boolean; vip: boolean; vipUserIds: string[] };
    assert.equal(grantVipBody.vip, true);
    assert.ok(grantVipBody.vipUserIds.includes('user-vendedor-1'));

    // Verify disk reload persistence with a brand new store instance
    const reloadedStore = new AdminPersistenceStore(dataDir);
    await reloadedStore.ensureLoaded();
    const reloadedPlans = await reloadedStore.getPlansWithOverrides();
    const reloadedTarget = reloadedPlans.find((p) => p.id === targetPlan.id);
    assert.equal(reloadedTarget?.nome, 'Plano Revenda Ouro');
    assert.equal(reloadedTarget?.preco, 349.5);
    assert.ok((await reloadedStore.getVipUserIds()).includes('user-vendedor-1'));

    // Revoke VIP -> 200
    const revokeVip = await fetch(`${baseUrl}/api/admin/vip-users/user-vendedor-1`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ vip: false }),
    });
    assert.equal(revokeVip.status, 200);
    const revokeVipBody = (await revokeVip.json()) as { ok: boolean; vip: boolean; vipUserIds: string[] };
    assert.equal(revokeVipBody.vip, false);
    assert.equal(revokeVipBody.vipUserIds.includes('user-vendedor-1'), false);
  });
});

