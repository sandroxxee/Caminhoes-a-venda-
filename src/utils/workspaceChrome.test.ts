import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  canToggleCategoryNavbar,
  isPublicCatalogRoute,
  isWorkspaceRoute,
  resolveWorkspaceBarActions,
  shouldShowCategoryNavbar,
} from './workspaceChrome';

describe('workspaceChrome', () => {
  it('classifies public catalog routes and workspace routes accurately', () => {
    assert.equal(isPublicCatalogRoute('/caminhoes'), true);
    assert.equal(isPublicCatalogRoute('/caminhoes?categoria=implementos'), true);
    assert.equal(isPublicCatalogRoute('/caminhoes/truck-123'), true);
    assert.equal(isPublicCatalogRoute('/parcerias/revendas'), true);
    assert.equal(isPublicCatalogRoute('/admin'), false);
    assert.equal(isPublicCatalogRoute('/painel/mensagens'), false);

    assert.equal(isWorkspaceRoute('/admin'), true);
    assert.equal(isWorkspaceRoute('/admin/anuncios'), true);
    assert.equal(isWorkspaceRoute('/painel'), true);
    assert.equal(isWorkspaceRoute('/painel/mensagens'), true);
    assert.equal(isWorkspaceRoute('/anunciar'), true);
    assert.equal(isWorkspaceRoute('/login'), true);
    assert.equal(isWorkspaceRoute('/caminhoes'), false);
  });

  it('hides the category navbar on admin, panel, and all logged-in routes by default', () => {
    assert.equal(
      shouldShowCategoryNavbar({
        pathname: '/admin',
        isAuthenticated: true,
        canAccessAdmin: true,
      }),
      false
    );

    assert.equal(
      shouldShowCategoryNavbar({
        pathname: '/admin/pendentes',
        isAuthenticated: true,
        canAccessAdmin: true,
        categoriesExpanded: true,
      }),
      false
    );

    assert.equal(
      shouldShowCategoryNavbar({
        pathname: '/painel/mensagens',
        isAuthenticated: true,
        canAccessAdmin: false,
        categoriesExpanded: true,
      }),
      false
    );

    assert.equal(
      shouldShowCategoryNavbar({
        pathname: '/caminhoes',
        isAuthenticated: true,
        canAccessAdmin: true,
      }),
      false
    );

    assert.equal(
      shouldShowCategoryNavbar({
        pathname: '/caminhoes',
        isAuthenticated: true,
        canAccessAdmin: true,
        categoriesExpanded: true,
      }),
      true
    );
  });

  it('keeps the category navbar visible only on public catalog routes for logged-out visitors', () => {
    assert.equal(
      shouldShowCategoryNavbar({
        pathname: '/caminhoes',
        isAuthenticated: false,
        canAccessAdmin: false,
      }),
      true
    );

    assert.equal(
      shouldShowCategoryNavbar({
        pathname: '/caminhoes/volvo-fh-540',
        isAuthenticated: false,
        canAccessAdmin: false,
      }),
      true
    );

    assert.equal(
      shouldShowCategoryNavbar({
        pathname: '/',
        isAuthenticated: false,
        canAccessAdmin: false,
      }),
      false
    );

    assert.equal(
      shouldShowCategoryNavbar({
        pathname: '/login',
        isAuthenticated: false,
        canAccessAdmin: false,
      }),
      false
    );

    assert.equal(
      shouldShowCategoryNavbar({
        pathname: '/institucional/sobre',
        isAuthenticated: false,
        canAccessAdmin: false,
      }),
      false
    );
  });

  it('allows optional category toggle only for authenticated users on public catalog routes', () => {
    assert.equal(canToggleCategoryNavbar({ pathname: '/caminhoes', isAuthenticated: true }), true);
    assert.equal(canToggleCategoryNavbar({ pathname: '/caminhoes', isAuthenticated: false }), false);
    assert.equal(canToggleCategoryNavbar({ pathname: '/admin', isAuthenticated: true }), false);
    assert.equal(canToggleCategoryNavbar({ pathname: '/painel/mensagens', isAuthenticated: true }), false);
  });

  it('recenters admins to /admin and non-admin logged-in users to /painel via Menu Principal', () => {
    const adminSubRoute = resolveWorkspaceBarActions({
      pathname: '/admin/pendentes',
      isAuthenticated: true,
      canAccessAdmin: true,
    });
    assert.equal(adminSubRoute.primary.route, '/admin');
    assert.equal(adminSubRoute.primary.label, 'Menu Principal');
    assert.equal(adminSubRoute.primary.contextHint, 'Admin');
    assert.equal(adminSubRoute.primary.isPrimaryHub, true);
    assert.equal(adminSubRoute.siteShortcut?.route, '/');

    const adminOnCatalog = resolveWorkspaceBarActions({
      pathname: '/caminhoes',
      isAuthenticated: true,
      canAccessAdmin: true,
    });
    assert.equal(adminOnCatalog.primary.route, '/admin');
    assert.equal(adminOnCatalog.primary.isPrimaryHub, true);
    assert.equal(adminOnCatalog.canToggleCategories, true);

    const adminAtHub = resolveWorkspaceBarActions({
      pathname: '/admin',
      isAuthenticated: true,
      canAccessAdmin: true,
    });
    assert.equal(adminAtHub.primary.route, '/');
    assert.equal(adminAtHub.primary.isPrimaryHub, false);
    assert.equal(adminAtHub.siteShortcut, null);

    const sellerSubRoute = resolveWorkspaceBarActions({
      pathname: '/painel/mensagens',
      isAuthenticated: true,
      canAccessAdmin: false,
    });
    assert.equal(sellerSubRoute.primary.route, '/painel');
    assert.equal(sellerSubRoute.primary.label, 'Menu Principal');
    assert.equal(sellerSubRoute.primary.contextHint, 'Painel');
    assert.equal(sellerSubRoute.primary.isPrimaryHub, true);
    assert.equal(sellerSubRoute.siteShortcut?.route, '/');

    const sellerAtHub = resolveWorkspaceBarActions({
      pathname: '/painel',
      isAuthenticated: true,
      canAccessAdmin: false,
    });
    assert.equal(sellerAtHub.primary.route, '/');
    assert.equal(sellerAtHub.primary.isPrimaryHub, false);

    const guest = resolveWorkspaceBarActions({
      pathname: '/caminhoes',
      isAuthenticated: false,
      canAccessAdmin: false,
    });
    assert.equal(guest.primary.route, '/');
    assert.equal(guest.primary.label, 'Menu Principal');
    assert.equal(guest.canToggleCategories, false);
  });
});
