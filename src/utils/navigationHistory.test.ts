import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialHistory,
  evaluateEdgeSwipe,
  getBackDestination,
  getForwardDestination,
  getRouteMeta,
  normalizeRoute,
  pushHistoryRoute,
  resolveFallbackParentRoute,
  syncPopStateRoute,
} from './navigationHistory';

test('normalizeRoute trims slashes and preserves query strings', () => {
  assert.equal(normalizeRoute(''), '/');
  assert.equal(normalizeRoute('/caminhoes/'), '/caminhoes');
  assert.equal(normalizeRoute('admin/pendentes/'), '/admin/pendentes');
  assert.equal(normalizeRoute('/caminhoes?categoria=implementos'), '/caminhoes?categoria=implementos');
});

test('getRouteMeta returns accurate Portuguese labels and breadcrumbs for nested menus', () => {
  const adminSub = getRouteMeta('/admin/pendentes');
  assert.equal(adminSub.label, 'Moderação Pendente');
  assert.equal(adminSub.parentPath, '/admin');
  assert.deepEqual(
    adminSub.breadcrumbs.map((b) => b.path),
    ['/', '/admin', '/admin/pendentes']
  );

  const adminRevendas = getRouteMeta('/admin/revendas');
  assert.equal(adminRevendas.parentPath, '/admin');
  assert.deepEqual(
    adminRevendas.breadcrumbs.map((b) => b.label),
    ['Início', 'Admin', 'Revendas & Lojas']
  );

  const detail = getRouteMeta('/caminhoes/truck-42');
  assert.equal(detail.label, 'Detalhes do Veículo');
  assert.equal(detail.parentPath, '/caminhoes');
  assert.deepEqual(
    detail.breadcrumbs.map((b) => b.path),
    ['/', '/caminhoes', '/caminhoes/truck-42']
  );

  const category = getRouteMeta('/caminhoes?categoria=implementos');
  assert.equal(category.label, 'Implementos');
  assert.equal(category.parentPath, '/');
});

test('history stack tracks navigation, scroll positions, back, and forward accurately', () => {
  let state = createInitialHistory('/');
  assert.equal(getBackDestination(state), null);
  assert.equal(getForwardDestination(state), null);

  state = pushHistoryRoute(state, '/caminhoes', 240);
  assert.equal(state.index, 1);
  assert.equal(state.entries[0].scrollY, 240);

  state = pushHistoryRoute(state, '/caminhoes/truck-1', 680);
  assert.equal(state.index, 2);
  assert.equal(state.entries[1].scrollY, 680);

  const backDest = getBackDestination(state);
  assert.deepEqual(backDest, {
    route: '/caminhoes',
    label: 'Estoque',
    isHistoryBack: true,
  });

  // Pop back to /caminhoes using browser history index
  const poppedBack = syncPopStateRoute(state, '/caminhoes', 120, 1);
  state = poppedBack.state;
  assert.equal(state.index, 1);
  assert.equal(poppedBack.restoreScrollY, 680);
  assert.deepEqual(getForwardDestination(state), {
    route: '/caminhoes/truck-1',
    label: 'Detalhes do Veículo',
  });

  // Pop forward back to /caminhoes/truck-1
  const poppedFwd = syncPopStateRoute(state, '/caminhoes/truck-1', 680, 2);
  state = poppedFwd.state;
  assert.equal(state.index, 2);
  assert.equal(poppedFwd.restoreScrollY, 120);
});

test('deep link landing provides smart fallback parent destination even with single history entry', () => {
  const adminDeep = createInitialHistory('/admin/anuncios');
  assert.deepEqual(getBackDestination(adminDeep), {
    route: '/admin',
    label: 'Admin',
    isHistoryBack: false,
  });

  const panelDeep = createInitialHistory('/painel/favoritos');
  assert.equal(resolveFallbackParentRoute('/painel/favoritos'), '/painel');
  assert.deepEqual(getBackDestination(panelDeep), {
    route: '/painel',
    label: 'Meu Painel',
    isHistoryBack: false,
  });

  const estoqueDeep = createInitialHistory('/caminhoes');
  assert.deepEqual(getBackDestination(estoqueDeep), {
    route: '/',
    label: 'Início',
    isHistoryBack: false,
  });
});

test('evaluateEdgeSwipe detects left-edge back swipe and rejects vertical scrolling or mid-screen drags', () => {
  // Valid left-edge swipe right past commit threshold
  const commitBack = evaluateEdgeSwipe({
    startX: 18,
    startY: 300,
    currentX: 112,
    currentY: 315,
    viewportWidth: 390,
    canGoBack: true,
    canGoForward: false,
  });
  assert.equal(commitBack.direction, 'back');
  assert.equal(commitBack.active, true);
  assert.equal(commitBack.shouldCommit, true);
  assert.equal(commitBack.progress, 1);

  // Vertical scroll starting near edge must NOT activate horizontal navigation
  const verticalScroll = evaluateEdgeSwipe({
    startX: 20,
    startY: 200,
    currentX: 55,
    currentY: 320,
    viewportWidth: 390,
    canGoBack: true,
    canGoForward: false,
  });
  assert.equal(verticalScroll.active, false);
  assert.equal(verticalScroll.shouldCommit, false);

  // Mid-screen horizontal swipe must NOT hijack screen
  const midScreen = evaluateEdgeSwipe({
    startX: 180,
    startY: 300,
    currentX: 300,
    currentY: 305,
    viewportWidth: 390,
    canGoBack: true,
    canGoForward: false,
  });
  assert.equal(midScreen.direction, null);
  assert.equal(midScreen.active, false);

  // Right-edge swipe left triggers forward when available
  const commitForward = evaluateEdgeSwipe({
    startX: 378,
    startY: 320,
    currentX: 280,
    currentY: 330,
    viewportWidth: 390,
    canGoBack: true,
    canGoForward: true,
  });
  assert.equal(commitForward.direction, 'forward');
  assert.equal(commitForward.active, true);
  assert.equal(commitForward.shouldCommit, true);
});
