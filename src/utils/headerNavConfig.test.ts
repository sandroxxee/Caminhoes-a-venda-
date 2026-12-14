import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatBadgeCount,
  getCompactCtaLabel,
  getUserInitials,
  resolveDesktopHeaderItems,
  resolveMobileDrawerItems,
} from './headerNavConfig';

test('formatBadgeCount caps numbers over 99 and hides zero/negative values', () => {
  assert.equal(formatBadgeCount(0), null);
  assert.equal(formatBadgeCount(-2), null);
  assert.equal(formatBadgeCount(undefined), null);
  assert.equal(formatBadgeCount(7), '7');
  assert.equal(formatBadgeCount(99), '99');
  assert.equal(formatBadgeCount(145), '99+');
});

test('getUserInitials returns crisp uppercase initials', () => {
  assert.equal(getUserInitials('Administrador Caminhões'), 'AC');
  assert.equal(getUserInitials('Sandro'), 'SA');
  assert.equal(getUserInitials('  '), 'US');
});

test('getCompactCtaLabel returns single-line concise CTA text', () => {
  assert.equal(getCompactCtaLabel(true, true), 'Anunciar');
  assert.equal(getCompactCtaLabel(false, false), 'Criar Conta');
  assert.equal(getCompactCtaLabel(false, true, 'Ver Estoque'), 'Ver Estoque');
});

test('resolveDesktopHeaderItems returns 5 concise items including Frete for visitors', () => {
  const items = resolveDesktopHeaderItems({
    activeRoute: '/caminhoes',
    isAuthenticated: false,
    canAccessAdmin: false,
    canUseFavorites: false,
    canPublishListings: false,
    unreadMessagesCount: 0,
    unreadNotificationsCount: 0,
    favoritesCount: 0,
    unreadPriceAlertsCount: 0,
  });

  assert.deepEqual(
    items.map((item) => item.id),
    ['home', 'catalog', 'partners', 'freight', 'login']
  );
  assert.equal(items.find((i) => i.id === 'catalog')?.active, true);
  assert.equal(items.every((i) => i.iconOnly === false), true);
});

test('resolveDesktopHeaderItems uses pure icon-only buttons for messages, notifications, and favorites when logged in', () => {
  const items = resolveDesktopHeaderItems({
    activeRoute: '/admin/divulgacao',
    isAuthenticated: true,
    canAccessAdmin: true,
    canUseFavorites: true,
    canPublishListings: true,
    unreadMessagesCount: 3,
    unreadNotificationsCount: 2,
    favoritesCount: 5,
    unreadPriceAlertsCount: 1,
  });

  assert.deepEqual(
    items.map((item) => item.id),
    ['home', 'recent', 'freight', 'messages', 'notifications', 'favorites', 'admin']
  );
  assert.equal(items.find((i) => i.id === 'messages')?.iconOnly, true);
  assert.equal(items.find((i) => i.id === 'notifications')?.iconOnly, true);
  assert.equal(items.find((i) => i.id === 'favorites')?.iconOnly, true);
  assert.equal(items.find((i) => i.id === 'admin')?.active, true);
  assert.equal(items.find((i) => i.id === 'admin')?.gold, true);
  assert.equal(items.find((i) => i.id === 'messages')?.badgeCount, 3);
});

test('resolveMobileDrawerItems keeps all items cleanly labeled with role-appropriate actions', () => {
  const buyerItems = resolveMobileDrawerItems({
    activeRoute: '/painel?aba=notificacoes',
    isAuthenticated: true,
    canAccessAdmin: false,
    canUseFavorites: true,
    canPublishListings: false,
    unreadMessagesCount: 1,
    unreadNotificationsCount: 4,
    favoritesCount: 2,
    unreadPriceAlertsCount: 0,
  });

  assert.equal(buyerItems.some((i) => i.id === 'mobile-panel'), true);
  assert.equal(buyerItems.some((i) => i.id === 'mobile-freight'), true);
  assert.equal(buyerItems.find((i) => i.id === 'mobile-notifications')?.active, true);
  assert.equal(buyerItems.some((i) => i.id === 'mobile-login'), false);
});
