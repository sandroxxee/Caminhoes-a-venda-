import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  UserProfileStore,
  isValidLocalAvatarFilename,
  validateAvatarDataUrl,
} from './userProfileStore';
import type { UserProfile } from '../types';

const TINY_PNG_BASE64 =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

test('validateAvatarDataUrl enforces magic bytes and rejects forged MIME or SVG', () => {
  const valid = validateAvatarDataUrl(TINY_PNG_BASE64);
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.ext, 'png');
    assert.equal(valid.mimeType, 'image/png');
  }

  // Pretending plain text is PNG must fail magic byte check
  const forged = validateAvatarDataUrl('data:image/png;base64,' + Buffer.from('not-a-png').toString('base64'));
  assert.equal(forged.ok, false);

  const svgRejected = validateAvatarDataUrl(
    'data:image/svg+xml;base64,' + Buffer.from('<svg></svg>').toString('base64')
  );
  assert.equal(svgRejected.ok, false);
});

test('UserProfileStore persists profiles, saves avatars safely, and confines paths', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'cv-profile-store-'));
  try {
    const store = new UserProfileStore(tmpDir);
    await store.ensureLoaded();

    const baseUser: UserProfile = {
      id: 'user-store-1',
      email: 'revenda@teste.com.br',
      nome: 'Revenda Teste',
      telefone: '11999990000',
      role: 'vendedor',
      ativo: true,
      created_at: '2026-01-01T00:00:00.000Z',
      updated_at: '2026-01-01T00:00:00.000Z',
    };

    const avatarSaved = await store.saveLocalAvatarFile(baseUser.id, TINY_PNG_BASE64);
    assert.equal(avatarSaved.ok, true);
    if (!avatarSaved.ok) return;

    assert.equal(isValidLocalAvatarFilename(avatarSaved.filename), true);
    assert.equal(avatarSaved.avatarUrl, `/api/media/avatars/${avatarSaved.filename}`);
    assert.ok(store.resolveAvatarFilePath(avatarSaved.filename));
    assert.equal(store.resolveAvatarFilePath('../profiles-store.json'), null);

    await store.upsertProfile({
      ...baseUser,
      avatar_url: avatarSaved.avatarUrl,
      youtube_url: 'https://youtube.com/@revenda',
      google_email: 'revenda@gmail.com',
      google_sub: 'sub-999',
      google_linked_at: '2026-02-01T00:00:00.000Z',
    });

    // Reload from disk in a new store instance to verify persistence
    const reloaded = new UserProfileStore(tmpDir);
    await reloaded.ensureLoaded();
    const merged = reloaded.mergeStoredProfile(baseUser);
    assert.equal(merged.avatar_url, avatarSaved.avatarUrl);
    assert.equal(merged.youtube_url, 'https://youtube.com/@revenda');
    assert.equal(merged.google_email, 'revenda@gmail.com');
    assert.equal(reloaded.findByGoogleSubSync('sub-999')?.id, baseUser.id);

    // Clear Google link
    await reloaded.upsertProfile(merged, { clearGoogle: true });
    const afterUnlink = reloaded.mergeStoredProfile(baseUser);
    assert.equal(afterUnlink.google_email, undefined);
    assert.equal(afterUnlink.google_sub, undefined);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});
