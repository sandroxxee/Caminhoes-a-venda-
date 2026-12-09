import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { UserProfile } from '../types';

export interface StoredProfileRecord {
  id: string;
  email: string;
  nome?: string;
  telefone?: string;
  whatsapp?: string;
  facebook_url?: string;
  instagram_url?: string;
  youtube_url?: string;
  tiktok_url?: string;
  linkedin_url?: string;
  empresa_nome?: string;
  empresa_url?: string;
  bio?: string;
  avatar_url?: string;
  cidade?: string;
  estado?: string;
  google_email?: string;
  google_sub?: string;
  google_avatar_url?: string;
  google_linked_at?: string;
  passwordHash?: string;
  role?: UserProfile['role'];
  ativo?: boolean;
  created_at?: string;
  updated_at: string;
}

interface ProfilesStoreState {
  profilesById: Record<string, StoredProfileRecord>;
}

const MAX_AVATAR_BYTES = 1_500_000; // 1.5 MB decoded limit
const SAFE_AVATAR_FILENAME_REGEX = /^[a-f0-9]{16,64}_[0-9]+\.(?:jpg|png|webp)$/i;

function detectImageExtensionFromMagicBytes(buf: Buffer): 'jpg' | 'png' | 'webp' | null {
  if (buf.length < 12) return null;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'jpg';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'png';
  }
  // WEBP: RIFF....WEBP
  if (
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x42 &&
    buf[11] === 0x50
  ) {
    return 'webp';
  }
  return null;
}

export function validateAvatarDataUrl(
  imageDataUrl: unknown
): { ok: true; buffer: Buffer; ext: 'jpg' | 'png' | 'webp'; mimeType: string } | { ok: false; error: string } {
  if (typeof imageDataUrl !== 'string' || !imageDataUrl.trim()) {
    return { ok: false, error: 'Envie uma imagem JPEG, PNG ou WebP para a foto de perfil.' };
  }
  const match = imageDataUrl.trim().match(/^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/i);
  if (!match) {
    return { ok: false, error: 'Formato inválido. Utilize imagem JPEG, PNG ou WebP.' };
  }
  const declaredExt = match[1].toLowerCase() === 'jpeg' ? 'jpg' : (match[1].toLowerCase() as 'jpg' | 'png' | 'webp');
  const base64Payload = match[2];
  if (base64Payload.length > Math.ceil((MAX_AVATAR_BYTES * 4) / 3) + 64) {
    return { ok: false, error: 'A foto de perfil deve ter no máximo 1,5 MB.' };
  }
  const buffer = Buffer.from(base64Payload, 'base64');
  if (buffer.length === 0 || buffer.length > MAX_AVATAR_BYTES) {
    return { ok: false, error: 'A foto de perfil deve ter entre 1 byte e 1,5 MB.' };
  }
  const detectedExt = detectImageExtensionFromMagicBytes(buffer);
  if (!detectedExt || detectedExt !== declaredExt) {
    return { ok: false, error: 'Arquivo de imagem inválido ou corrompido.' };
  }
  const mimeType =
    detectedExt === 'png' ? 'image/png' : detectedExt === 'webp' ? 'image/webp' : 'image/jpeg';
  return { ok: true, buffer, ext: detectedExt, mimeType };
}

export function isValidLocalAvatarFilename(filename: unknown): filename is string {
  return typeof filename === 'string' && SAFE_AVATAR_FILENAME_REGEX.test(filename);
}

export class UserProfileStore {
  private readonly storeFilePath: string;
  private readonly avatarsDir: string;
  private state: ProfilesStoreState = { profilesById: {} };
  private loaded = false;

  constructor(private readonly dataDir: string) {
    this.storeFilePath = path.resolve(dataDir, 'profiles-store.json');
    this.avatarsDir = path.resolve(dataDir, 'avatars');
  }

  async ensureLoaded(): Promise<ProfilesStoreState> {
    if (this.loaded) return this.state;
    try {
      const raw = await fs.readFile(this.storeFilePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<ProfilesStoreState>;
      this.state = {
        profilesById:
          parsed?.profilesById && typeof parsed.profilesById === 'object' ? parsed.profilesById : {},
      };
    } catch {
      this.state = { profilesById: {} };
    }
    this.loaded = true;
    return this.state;
  }

  private async save(): Promise<void> {
    await fs.mkdir(path.dirname(this.storeFilePath), { recursive: true });
    const tmpFile = `${this.storeFilePath}.${process.pid}.${Date.now()}.tmp`;
    await fs.writeFile(tmpFile, JSON.stringify(this.state, null, 2), 'utf8');
    await fs.rename(tmpFile, this.storeFilePath);
  }

  getByIdSync(userId: string): StoredProfileRecord | undefined {
    return this.state.profilesById[userId];
  }

  findByEmailSync(email: string): StoredProfileRecord | undefined {
    const target = email.trim().toLowerCase();
    if (!target) return undefined;
    for (const rec of Object.values(this.state.profilesById)) {
      if (rec.email.toLowerCase() === target) {
        return rec;
      }
    }
    return undefined;
  }

  findByGoogleSubSync(googleSub: string): StoredProfileRecord | undefined {
    const target = googleSub.trim();
    if (!target) return undefined;
    for (const rec of Object.values(this.state.profilesById)) {
      if (rec.google_sub && rec.google_sub === target) {
        return rec;
      }
    }
    return undefined;
  }

  findByGoogleEmailSync(googleEmail: string): StoredProfileRecord | undefined {
    const target = googleEmail.trim().toLowerCase();
    if (!target) return undefined;
    for (const rec of Object.values(this.state.profilesById)) {
      if (rec.google_email && rec.google_email.toLowerCase() === target) {
        return rec;
      }
    }
    return undefined;
  }

  mergeStoredProfile(base: UserProfile): UserProfile {
    const rec = this.state.profilesById[base.id];
    if (!rec) return base;
    return {
      ...base,
      nome: rec.nome ?? base.nome,
      telefone: rec.telefone ?? base.telefone,
      whatsapp: rec.whatsapp !== undefined ? rec.whatsapp : base.whatsapp,
      facebook_url: rec.facebook_url !== undefined ? rec.facebook_url : base.facebook_url,
      instagram_url: rec.instagram_url !== undefined ? rec.instagram_url : base.instagram_url,
      youtube_url: rec.youtube_url !== undefined ? rec.youtube_url : base.youtube_url,
      tiktok_url: rec.tiktok_url !== undefined ? rec.tiktok_url : base.tiktok_url,
      linkedin_url: rec.linkedin_url !== undefined ? rec.linkedin_url : base.linkedin_url,
      empresa_nome: rec.empresa_nome !== undefined ? rec.empresa_nome : base.empresa_nome,
      empresa_url: rec.empresa_url !== undefined ? rec.empresa_url : base.empresa_url,
      bio: rec.bio !== undefined ? rec.bio : base.bio,
      avatar_url: rec.avatar_url !== undefined ? rec.avatar_url : base.avatar_url,
      cidade: rec.cidade !== undefined ? rec.cidade : base.cidade,
      estado: rec.estado !== undefined ? rec.estado : base.estado,
      google_email: rec.google_email !== undefined ? rec.google_email : base.google_email,
      google_sub: rec.google_sub !== undefined ? rec.google_sub : base.google_sub,
      google_avatar_url:
        rec.google_avatar_url !== undefined ? rec.google_avatar_url : base.google_avatar_url,
      google_linked_at:
        rec.google_linked_at !== undefined ? rec.google_linked_at : base.google_linked_at,
      updated_at: rec.updated_at || base.updated_at,
    };
  }

  toUserProfile(rec: StoredProfileRecord): UserProfile {
    return {
      id: rec.id,
      email: rec.email,
      nome: rec.nome || rec.email.split('@')[0] || 'Usuário',
      telefone: rec.telefone || '',
      whatsapp: rec.whatsapp,
      facebook_url: rec.facebook_url,
      instagram_url: rec.instagram_url,
      youtube_url: rec.youtube_url,
      tiktok_url: rec.tiktok_url,
      linkedin_url: rec.linkedin_url,
      empresa_nome: rec.empresa_nome,
      empresa_url: rec.empresa_url,
      bio: rec.bio,
      avatar_url: rec.avatar_url,
      cidade: rec.cidade,
      estado: rec.estado,
      google_email: rec.google_email,
      google_sub: rec.google_sub,
      google_avatar_url: rec.google_avatar_url,
      google_linked_at: rec.google_linked_at,
      role: rec.role || 'vendedor',
      ativo: rec.ativo !== false,
      created_at: rec.created_at || rec.updated_at,
      updated_at: rec.updated_at,
    };
  }

  async upsertProfile(
    profile: UserProfile,
    options?: { passwordHash?: string; clearGoogle?: boolean }
  ): Promise<StoredProfileRecord> {
    await this.ensureLoaded();
    const existing = this.state.profilesById[profile.id];
    const next: StoredProfileRecord = {
      id: profile.id,
      email: profile.email.toLowerCase(),
      nome: profile.nome,
      telefone: profile.telefone,
      whatsapp: profile.whatsapp,
      facebook_url: profile.facebook_url,
      instagram_url: profile.instagram_url,
      youtube_url: profile.youtube_url,
      tiktok_url: profile.tiktok_url,
      linkedin_url: profile.linkedin_url,
      empresa_nome: profile.empresa_nome,
      empresa_url: profile.empresa_url,
      bio: profile.bio,
      avatar_url: profile.avatar_url,
      cidade: profile.cidade,
      estado: profile.estado,
      google_email: options?.clearGoogle ? undefined : profile.google_email ?? existing?.google_email,
      google_sub: options?.clearGoogle ? undefined : profile.google_sub ?? existing?.google_sub,
      google_avatar_url: options?.clearGoogle
        ? undefined
        : profile.google_avatar_url ?? existing?.google_avatar_url,
      google_linked_at: options?.clearGoogle
        ? undefined
        : profile.google_linked_at ?? existing?.google_linked_at,
      passwordHash: options?.passwordHash ?? existing?.passwordHash,
      role: profile.role,
      ativo: profile.ativo,
      created_at: profile.created_at || existing?.created_at || new Date().toISOString(),
      updated_at: profile.updated_at || new Date().toISOString(),
    };
    this.state.profilesById[profile.id] = next;
    await this.save();
    return next;
  }

  async saveLocalAvatarFile(
    userId: string,
    imageDataUrl: unknown
  ): Promise<{ ok: true; avatarUrl: string; filename: string; buffer: Buffer; mimeType: string; ext: 'jpg' | 'png' | 'webp' } | { ok: false; error: string }> {
    const validated = validateAvatarDataUrl(imageDataUrl);
    if (!validated.ok) return validated;

    await fs.mkdir(this.avatarsDir, { recursive: true });
    const safeHash = crypto.createHash('sha256').update(userId).digest('hex').slice(0, 24);
    const filename = `${safeHash}_${Date.now()}.${validated.ext}`;
    const targetPath = path.resolve(this.avatarsDir, filename);
    const relative = path.relative(this.avatarsDir, targetPath);
    if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) {
      return { ok: false, error: 'Caminho de arquivo inválido.' };
    }

    // Clean up older avatar files belonging to the same user hash to prevent disk bloat
    try {
      const entries = await fs.readdir(this.avatarsDir);
      for (const entry of entries) {
        if (entry.startsWith(`${safeHash}_`) && entry !== filename && isValidLocalAvatarFilename(entry)) {
          await fs.unlink(path.resolve(this.avatarsDir, entry)).catch(() => undefined);
        }
      }
    } catch {
      // ignore cleanup failures
    }

    await fs.writeFile(targetPath, validated.buffer);
    return {
      ok: true,
      avatarUrl: `/api/media/avatars/${filename}`,
      filename,
      buffer: validated.buffer,
      mimeType: validated.mimeType,
      ext: validated.ext,
    };
  }

  resolveAvatarFilePath(filename: unknown): string | null {
    if (!isValidLocalAvatarFilename(filename)) return null;
    const targetPath = path.resolve(this.avatarsDir, filename);
    const relative = path.relative(this.avatarsDir, targetPath);
    if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) {
      return null;
    }
    return targetPath;
  }
}
