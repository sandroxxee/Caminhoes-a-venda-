import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ADMIN_GROUPS,
  ADMIN_ROUTE_SPECS,
  normalizeAdminPath,
  resolveAdminNavigationContext,
  getAdminRoutesByGroup,
  computeResaleReadinessChecklist,
} from './adminNavigation';
import { DEFAULT_SITE_SETTINGS } from './siteAppearance';
import { INITIAL_PARTNERS, INITIAL_PLANOS, INITIAL_TRUCKS } from '../data/mockData';

test('ADMIN_GROUPS covers all ADMIN_ROUTE_SPECS without orphan routes', () => {
  const validGroups = new Set(ADMIN_GROUPS.map((g) => g.id));
  assert.equal(ADMIN_GROUPS.length, 4);
  for (const spec of ADMIN_ROUTE_SPECS) {
    assert.ok(validGroups.has(spec.group), `Route ${spec.path} has unknown group ${spec.group}`);
    assert.ok(spec.path.startsWith('/admin/'), `Route ${spec.path} must start with /admin/`);
  }
  const paths = new Set(ADMIN_ROUTE_SPECS.map((s) => s.path));
  assert.equal(paths.size, ADMIN_ROUTE_SPECS.length);
  assert.ok(paths.has('/admin/planos'));
  assert.ok(paths.has('/admin/proposta-revendas'));
  assert.ok(paths.has('/admin/aparencia'));
  assert.ok(paths.has('/admin/guia-video'));
});

test('resolveAdminNavigationContext normalizes trailing slashes and query strings', () => {
  assert.equal(normalizeAdminPath('/admin/planos/?tab=vip'), '/admin/planos');
  const ctx = resolveAdminNavigationContext('/admin/planos/?tab=vip');
  assert.equal(ctx.currentPath, '/admin/planos');
  assert.equal(ctx.activeGroup, 'comercial');
  assert.equal(ctx.currentSpec?.shortLabel, 'Planos & VIP');
  assert.ok(ctx.groupRoutes.some((r) => r.path === '/admin/usuarios'));
});

test('getAdminRoutesByGroup filters technical routes when hideTechnical is true', () => {
  const allSystem = getAdminRoutesByGroup('sistema', { hideTechnical: false });
  const nonTechSystem = getAdminRoutesByGroup('sistema', { hideTechnical: true });
  assert.ok(allSystem.some((r) => r.path === '/admin/desenvolvedor'));
  assert.ok(allSystem.some((r) => r.path === '/admin/guia-video'));
  assert.equal(nonTechSystem.some((r) => r.path === '/admin/desenvolvedor'), false);
  assert.equal(nonTechSystem.some((r) => r.path === '/admin/guia-video'), false);
  assert.ok(nonTechSystem.some((r) => r.path === '/admin/metricas'));
});

test('computeResaleReadinessChecklist computes completion accurately', () => {
  const ready = computeResaleReadinessChecklist({
    siteSettings: DEFAULT_SITE_SETTINGS,
    planos: INITIAL_PLANOS,
    partners: INITIAL_PARTNERS,
    trucks: INITIAL_TRUCKS,
  });
  assert.equal(ready.totalCount, 4);
  assert.equal(ready.completedCount, 4);

  const incomplete = computeResaleReadinessChecklist({
    siteSettings: { ...DEFAULT_SITE_SETTINGS, phone: '', email: '' },
    planos: INITIAL_PLANOS.map((p) => ({ ...p, ativo: false })),
    partners: [],
    trucks: [],
  });
  assert.equal(incomplete.totalCount, 4);
  assert.equal(incomplete.completedCount, 0);
});
