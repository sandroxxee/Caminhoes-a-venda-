import crypto from 'node:crypto';

/**
 * Criptografia simétrica autenticada AES-256-GCM para tokens de autenticação
 * da Meta, Google e Mercado Livre armazenados no backend.
 * Garante confidencialidade e integridade: tokens nunca ficam em texto puro em disco.
 */
export function deriveKeyFromSecret(secret: string): Buffer {
  const normalized = (secret || 'caminhoes-em-oferta-meta-secure-salt-2026').trim();
  return crypto.createHash('sha256').update(normalized, 'utf8').digest();
}

export function encryptSecretToken(plainText: string, secretKey: string): string {
  if (!plainText || typeof plainText !== 'string') return '';
  const trimmed = plainText.trim();
  if (!trimmed) return '';

  const key = deriveKeyFromSecret(secretKey);
  const iv = crypto.randomBytes(12); // Padrão GCM recomendado de 12 bytes
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);

  let encrypted = cipher.update(trimmed, 'utf8', 'base64');
  encrypted += cipher.final('base64');
  const authTag = cipher.getAuthTag().toString('base64');

  return `enc:v1:${iv.toString('base64')}:${authTag}:${encrypted}`;
}

export function decryptSecretToken(cipherPayload: string, secretKey: string): string {
  if (!cipherPayload || typeof cipherPayload !== 'string') return '';
  const trimmed = cipherPayload.trim();
  if (!trimmed) return '';

  // Compatibilidade com tokens legados não criptografados durante transição
  if (!trimmed.startsWith('enc:v1:')) {
    return trimmed;
  }

  try {
    const parts = trimmed.split(':');
    if (parts.length !== 5) {
      return '';
    }

    const [, , ivB64, authTagB64, dataB64] = parts;
    const key = deriveKeyFromSecret(secretKey);
    const iv = Buffer.from(ivB64, 'base64');
    const authTag = Buffer.from(authTagB64, 'base64');

    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(authTag);

    let decrypted = decipher.update(dataB64, 'base64', 'utf8');
    decrypted += decipher.final('utf8');

    return decrypted;
  } catch {
    return '';
  }
}
