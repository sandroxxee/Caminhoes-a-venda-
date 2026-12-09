import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearRecentMobileSearches,
  countActiveCatalogFilters,
  loadRecentMobileSearches,
  recordRecentMobileSearch,
  resolveMobileBottomNavItems,
  shouldShowMobileBottomNav,
  type StorageSubset,
} from './mobileNavigation';

function createMemoryStorage(): StorageSubset {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, val) => {
      map.set(key, val);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

test('shouldShowMobileBottomNav hides bottom nav on vehicle detail and public doc fill routes', () => {
  assert.equal(shouldShowMobileBottomNav('/'), true);
  assert.equal(shouldShowMobileBottomNav('/caminhoes'), true);
  assert.equal(shouldShowMobileBottomNav('/caminhoes?marca=Scania'), true);
  assert.equal(shouldShowMobileBottomNav('/admin/seo'), true);
  assert.equal(shouldShowMobileBottomNav('/caminhoes/truck-123'), false);
  assert.equal(shouldShowMobileBottomNav('/preencher-documento/abc123'), false);
});

test('resolveMobileBottomNavItems adapts 5 thumb-zone items by role (visitor, seller, admin)', () => {
  const visitor = resolveMobileBottomNavItems({
    activeRoute: '/',
    isAuthenticated: false,
    canAccessAdmin: false,
    canPublishListings: false,
    favoritesCount: 0,
    pendingCount: 0,
  });
  assert.equal(visitor.length, 5);
  assert.equal(visitor[0].active, true);
  assert.equal(visitor[2].action, 'open-search');
  assert.equal(visitor[4].route, '/login');

  const seller = resolveMobileBottomNavItems({
    activeRoute: '/caminhoes',
    isAuthenticated: true,
    canAccessAdmin: false,
    canPublishListings: true,
    favoritesCount: 3,
    pendingCount: 0,
  });
  assert.equal(seller.length, 5);
  assert.equal(seller[1].active, true);
  assert.equal(seller[2].route, '/anunciar');
  assert.equal(seller[3].badgeCount, 3);

  const adminInPanel = resolveMobileBottomNavItems({
    activeRoute: '/admin/seo',
    isAuthenticated: true,
    canAccessAdmin: true,
    canPublishListings: true,
    favoritesCount: 1,
    pendingCount: 4,
  });
  assert.equal(adminInPanel.length, 5);
  assert.equal(adminInPanel[2].route, '/admin/pendentes');
  assert.equal(adminInPanel[2].badgeCount, 4);
  assert.equal(adminInPanel[3].action, 'open-admin-sheet');
  assert.equal(adminInPanel[3].active, true);
});

test('recent mobile searches deduplicate case-insensitively, cap at 6, and clear cleanly', () => {
  const storage = createMemoryStorage();
  recordRecentMobileSearch('Scania R450', storage);
  recordRecentMobileSearch('Volvo FH 540', storage);
  recordRecentMobileSearch('scania r450', storage);
  assert.deepEqual(loadRecentMobileSearches(storage), ['scania r450', 'Volvo FH 540']);

  for (let i = 1; i <= 8; i++) {
    recordRecentMobileSearch(`Modelo ${i}`, storage);
  }
  assert.equal(loadRecentMobileSearches(storage).length, 6);
  assert.equal(loadRecentMobileSearches(storage)[0], 'Modelo 8');

  clearRecentMobileSearches(storage);
  assert.deepEqual(loadRecentMobileSearches(storage), []);
});

test('countActiveCatalogFilters tallies every active filter accurately', () => {
  const emptyCount = countActiveCatalogFilters({
    searchTerm: '',
    selectedCategory: 'todos',
    selectedBrand: 'todos',
    selectedState: 'todos',
    selectedTraction: 'todos',
    selectedTransmission: 'todos',
    selectedRevendaId: 'todos',
    minPrice: '',
    maxPrice: '',
    minYear: '',
    maxYear: '',
    abaixoFipeOnly: false,
    verificadoOnly: false,
  });
  assert.equal(emptyCount, 0);

  const activeCount = countActiveCatalogFilters({
    searchTerm: 'R450',
    selectedCategory: 'cavalo_mecanico',
    selectedBrand: 'Scania',
    selectedState: 'PR',
    selectedTraction: '6x2',
    selectedTransmission: 'todos',
    selectedRevendaId: 'todos',
    minPrice: '300000',
    maxPrice: '',
    minYear: '',
    maxYear: '2024',
    abaixoFipeOnly: true,
    verificadoOnly: false,
  });
  assert.equal(activeCount, 8);
});
