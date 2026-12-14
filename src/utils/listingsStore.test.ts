import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSupabaseListingRow,
  mergeCatalogWithLocalListings,
  validateCreateListingPayload,
  validateUpdateListingPayload,
  type LocalListingsStoreData,
} from './listingsStore';

describe('listingsStore validators & merger', () => {
  it('validates listing creation, enforces server ownership, and strips privileged fields for sellers', () => {
    const sellerResult = validateCreateListingPayload(
      {
        titulo: 'Scania R450 Highline 6x2',
        marca: 'Scania',
        modelo: 'R450',
        ano_fabricacao: 2022,
        ano_modelo: 2023,
        preco: 680000,
        preco_fipe: 710000,
        quilometragem: 190000,
        cidade: 'Curitiba',
        estado: 'pr',
        user_id: 'someone-else',
        destaque: true,
        verificado: true,
        imagens: [
          'https://images.unsplash.com/photo-1601584115197-04ecc0da31d7',
          'javascript:alert(1)',
        ],
      },
      { uid: 'seller-1', role: 'vendedor' }
    );

    assert.equal(sellerResult.ok, true);
    if (!sellerResult.ok) return;
    assert.equal(sellerResult.truck.user_id, 'seller-1');
    assert.equal(sellerResult.truck.status_publicacao, 'pendente');
    assert.equal(sellerResult.truck.destaque, false);
    assert.equal(sellerResult.truck.verificado, false);
    assert.equal(sellerResult.truck.abaixo_fipe, true);
    assert.equal(sellerResult.truck.estado, 'PR');
    assert.equal(sellerResult.truck.imagens.length, 1);

    const invalidPrice = validateCreateListingPayload(
      { titulo: 'Volvo FH 540', preco: 0 },
      { uid: 'admin-1', role: 'admin' }
    );
    assert.equal(invalidPrice.ok, false);
  });

  it('prevents non-admins from escalating moderation/promotion flags on update while allowing admins', () => {
    const created = validateCreateListingPayload(
      {
        titulo: 'Mercedes-Benz Actros 2651 6x4',
        marca: 'Mercedes-Benz',
        modelo: 'Actros 2651',
        preco: 590000,
        cidade: 'Joinville',
        estado: 'SC',
      },
      { uid: 'seller-2', role: 'vendedor' }
    );
    assert.equal(created.ok, true);
    if (!created.ok) return;

    const sellerEdit = validateUpdateListingPayload(
      {
        preco: 575000,
        destaque: true,
        verificado: true,
        status_publicacao: 'aprovado',
        status_negociacao: 'reservado',
      },
      created.truck,
      { uid: 'seller-2', role: 'vendedor' }
    );
    assert.equal(sellerEdit.ok, true);
    if (!sellerEdit.ok) return;
    assert.equal(sellerEdit.updated.preco, 575000);
    assert.equal(sellerEdit.updated.reservado, true);
    assert.equal(sellerEdit.updated.destaque, false);
    assert.equal(sellerEdit.updated.verificado, false);
    assert.equal(sellerEdit.updated.status_publicacao, 'pendente');

    const adminEdit = validateUpdateListingPayload(
      {
        destaque: true,
        verificado: true,
        status_publicacao: 'aprovado',
      },
      sellerEdit.updated,
      { uid: 'admin-1', role: 'admin' }
    );
    assert.equal(adminEdit.ok, true);
    if (!adminEdit.ok) return;
    assert.equal(adminEdit.updated.destaque, true);
    assert.equal(adminEdit.updated.verificado, true);
    assert.equal(adminEdit.updated.status_publicacao, 'aprovado');
  });

  it('merges local created, edited, and deleted listings cleanly and builds Supabase rows', () => {
    const base1 = validateCreateListingPayload(
      { id: 'base-1', titulo: 'Caminhao Base 1', preco: 200000 },
      { uid: 'admin-1', role: 'admin' }
    );
    const base2 = validateCreateListingPayload(
      { id: 'base-2', titulo: 'Caminhao Base 2', preco: 300000 },
      { uid: 'admin-1', role: 'admin' }
    );
    const createdLocal = validateCreateListingPayload(
      { id: 'local-new', titulo: 'DAF XF 530 2024', preco: 790000 },
      { uid: 'admin-1', role: 'admin' }
    );
    assert.ok(base1.ok && base2.ok && createdLocal.ok);
    if (!base1.ok || !base2.ok || !createdLocal.ok) return;

    const store: LocalListingsStoreData = {
      upserted: {
        'local-new': createdLocal.truck,
        'base-1': { ...base1.truck, preco: 195000 },
      },
      deletedIds: ['base-2'],
      updatedAt: new Date().toISOString(),
    };

    const merged = mergeCatalogWithLocalListings([base1.truck, base2.truck], store);
    assert.equal(merged.length, 2);
    assert.equal(merged[0].id, 'local-new');
    assert.equal(merged[1].id, 'base-1');
    assert.equal(merged[1].preco, 195000);

    const row = buildSupabaseListingRow(createdLocal.truck);
    assert.equal(row.id, 'local-new');
    assert.equal(row.preco, 790000);
    assert.equal(row.status_publicacao, 'aprovado');
  });

  it('enforces revenda isolation and category-aware traction/fuel defaults', () => {
    const sellerSpoof = validateCreateListingPayload(
      {
        titulo: 'Motor OM457 Completo Revisado',
        perfil: 'pecas',
        preco: 48000,
        revenda_id: 'rev-1',
      },
      { uid: 'seller-99', role: 'vendedor' }
    );
    assert.equal(sellerSpoof.ok, true);
    if (!sellerSpoof.ok) return;
    assert.equal(sellerSpoof.truck.revenda_id, undefined);
    assert.equal(sellerSpoof.truck.tracao, undefined);
    assert.equal(sellerSpoof.truck.combustivel, undefined);
    assert.equal(sellerSpoof.truck.cambio, undefined);

    const revendaSpoof = validateCreateListingPayload(
      {
        titulo: 'Scania R540 2024 Semirreboque',
        perfil: 'caminhoes',
        preco: 840000,
        revenda_id: 'rev-2',
      },
      { uid: 'user-revenda-1', role: 'revenda' }
    );
    assert.equal(revendaSpoof.ok, true);
    if (!revendaSpoof.ok) return;
    assert.equal(revendaSpoof.truck.revenda_id, 'rev-1');
    assert.equal(revendaSpoof.truck.tracao, '6x2');
  });

  it('requires actionable rejection reason on admin moderation and supports owner resubmit_for_review', () => {
    const created = validateCreateListingPayload(
      { titulo: 'Mercedes-Benz Actros 2651 2022', preco: 690000 },
      { uid: 'seller-7', role: 'vendedor' }
    );
    assert.equal(created.ok, true);
    if (!created.ok) return;

    // Empty or too-short reason must be rejected by server validation
    const shortReject = validateUpdateListingPayload(
      { status_publicacao: 'reprovado', motivo_reprovacao: 'nao' },
      created.truck,
      { uid: 'admin-9', role: 'admin' }
    );
    assert.equal(shortReject.ok, false);

    // Valid reason persists motivo_reprovacao and server-derived moderated_by / moderated_at
    const validReject = validateUpdateListingPayload(
      {
        status_publicacao: 'reprovado',
        motivo_reprovacao: 'Envie fotos nítidas da cabine e confirme o ano do modelo.',
      },
      created.truck,
      { uid: 'admin-9', role: 'admin' }
    );
    assert.equal(validReject.ok, true);
    if (!validReject.ok) return;
    assert.equal(validReject.updated.status_publicacao, 'reprovado');
    assert.equal(validReject.updated.moderated_by, 'admin-9');
    assert.ok(validReject.updated.moderated_at);
    assert.equal(
      validReject.updated.motivo_reprovacao,
      'Envie fotos nítidas da cabine e confirme o ano do modelo.'
    );

    // Owner cannot self-approve, but can resubmit_for_review back to pendente
    const ownerResubmit = validateUpdateListingPayload(
      {
        titulo: 'Mercedes-Benz Actros 2651 2022/2023 Revisado',
        status_publicacao: 'aprovado',
        resubmit_for_review: true,
      },
      validReject.updated,
      { uid: 'seller-7', role: 'vendedor' }
    );
    assert.equal(ownerResubmit.ok, true);
    if (!ownerResubmit.ok) return;
    assert.equal(ownerResubmit.updated.status_publicacao, 'pendente');
    assert.equal(ownerResubmit.updated.motivo_reprovacao, undefined);
  });
});
