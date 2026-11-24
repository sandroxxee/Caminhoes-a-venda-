import express from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import os from 'os';
import crypto from 'crypto';
import fs from 'fs/promises';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';
import {
  validateAnimateVideoRequest,
  classifyGeminiVideoError,
  buildDualMotionCinemaPrompt,
} from './src/utils/videoAnimation';
import {
  loadGeminiAccountsFromEnv,
  VideoAccountPool,
  PoolStrategy,
  FailoverAttemptRecord,
} from './src/utils/videoAccountPool';
import { clampFinalizeDurationSec } from './src/utils/videoContainerFixer';
import {
  validateFacebookExportOptions,
  buildFacebookFfmpegArgs,
  parseFacebookProbeOutput,
  buildFacebookExportFilename,
} from './src/utils/facebookVideoExport';
import { validateSocialCopyAiRequest } from './src/utils/smartShare';
import { validatePromoKitAiRequest } from './src/utils/promoKit';
import {
  validatePaidAdsCampaignRequest,
  normalizePaidAdsAiResponse,
} from './src/utils/paidAdsIntelligence';
import { sanitizeExtractedListingFields } from './src/utils/listingDescriptionParser';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  DEFAULT_PROFILE_TABLE_CANDIDATES,
  DEFAULT_LISTING_TABLE_CANDIDATES,
  DEFAULT_IMAGE_TABLE_CANDIDATES,
  isValidSqlIdentifier,
  validateSupabaseUrl,
  mapSupabaseRowToUserProfile,
  mapSupabaseRowToTruckItem,
  validatePullProfileRequest,
} from './src/utils/supabaseProfileMapper';
import {
  validateRegistrationPayload,
  validateProfileUpdatePayload,
} from './src/utils/accessControl';
import {
  validateFacebookAdUrl,
  extractFacebookHtmlMetadata,
  splitBatchFacebookPosts,
  parseFacebookListingText,
  validateScreenshotDataUrl,
  MAX_FACEBOOK_BATCH_ADS,
  type ExtractedFacebookAd,
} from './src/utils/facebookAdExtractor';
import type { CategoriaVeiculo, TruckItem, UserProfile, UserRole } from './src/types';
import {
  buildRobotsTxt,
  buildSitemapXml,
  injectTruckOpenGraphIntoHtml,
} from './src/utils/seoServerMeta';
import { injectRouteSeoIntoHtml } from './src/utils/dynamicSeo';
import { estimateHeavyVehicleFipe } from './src/utils/fipeLookup';
import { evaluateProductionReadiness } from './src/utils/runtimeMode';
import { INITIAL_TRUCKS } from './src/data/mockData';

const execFileAsync = promisify(execFile);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function createAiClientForKey(apiKey: string) {
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getAiClient() {
  const apiKey = process.env.GEMINI_API_KEY || '';
  if (!apiKey) return null;
  return createAiClientForKey(apiKey);
}

const videoAccountPool = new VideoAccountPool(
  loadGeminiAccountsFromEnv(process.env),
  'round-robin'
);

interface ServerSupabaseConfig {
  configured: boolean;
  error?: string;
  host?: string;
  keyMode?: 'service_role' | 'anon';
  client?: SupabaseClient;
  defaultProfilesTable?: string;
  defaultListingsTable?: string;
  defaultImagesTable?: string;
}

function getServerSupabaseConfig(): ServerSupabaseConfig {
  const rawUrl = process.env.SUPABASE_URL || '';
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const anonKey = (process.env.SUPABASE_ANON_KEY || '').trim();
  const key = serviceKey || anonKey;

  const defaultProfilesTable = isValidSqlIdentifier(process.env.SUPABASE_PROFILES_TABLE)
    ? process.env.SUPABASE_PROFILES_TABLE!.trim()
    : undefined;
  const defaultListingsTable = isValidSqlIdentifier(process.env.SUPABASE_LISTINGS_TABLE)
    ? process.env.SUPABASE_LISTINGS_TABLE!.trim()
    : undefined;
  const defaultImagesTable = isValidSqlIdentifier(process.env.SUPABASE_IMAGES_TABLE)
    ? process.env.SUPABASE_IMAGES_TABLE!.trim()
    : undefined;

  if (!rawUrl.trim() || !key) {
    return {
      configured: false,
      error:
        'Configure SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY (ou SUPABASE_ANON_KEY) em Settings > Secrets para conectar ao seu projeto Supabase.',
      defaultProfilesTable,
      defaultListingsTable,
      defaultImagesTable,
    };
  }

  const urlCheck = validateSupabaseUrl(rawUrl);
  if (!urlCheck.ok) {
    return {
      configured: false,
      error: urlCheck.error,
      defaultProfilesTable,
      defaultListingsTable,
      defaultImagesTable,
    };
  }

  const client = createClient(urlCheck.url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  return {
    configured: true,
    host: urlCheck.host,
    keyMode: serviceKey ? 'service_role' : 'anon',
    client,
    defaultProfilesTable,
    defaultListingsTable,
    defaultImagesTable,
  };
}

function isMissingTableOrColumnError(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false;
  const code = String(err.code || '').toUpperCase();
  const msg = String(err.message || '').toLowerCase();
  return (
    code === '42P01' ||
    code === '42703' ||
    code === 'PGRST205' ||
    code === 'PGRST204' ||
    msg.includes('could not find the table') ||
    msg.includes('does not exist') ||
    msg.includes('schema cache')
  );
}

async function resolveSupabaseTable(
  client: SupabaseClient,
  explicitTable: string | undefined,
  envDefault: string | undefined,
  candidates: readonly string[]
): Promise<{ table: string; count: number | null } | null> {
  const ordered: string[] = [];
  for (const name of [explicitTable, envDefault, ...candidates]) {
    if (name && isValidSqlIdentifier(name) && !ordered.includes(name)) {
      ordered.push(name);
    }
  }

  for (const table of ordered) {
    const { count, error } = await client
      .from(table)
      .select('*', { head: true, count: 'exact' })
      .limit(1);

    if (!error) {
      return { table, count: typeof count === 'number' ? count : null };
    }
    if (!isMissingTableOrColumnError(error)) {
      throw new Error(`Erro ao consultar tabela "${table}" no Supabase: ${error.message}`);
    }
  }

  return null;
}

const LISTING_OWNER_FK_COLUMNS = [
  'user_id',
  'profile_id',
  'vendedor_id',
  'owner_id',
  'usuario_id',
  'author_id',
] as const;

const IMAGE_LISTING_FK_COLUMNS = [
  'anuncio_id',
  'truck_id',
  'caminhao_id',
  'veiculo_id',
  'listing_id',
] as const;

// ---------------------------------------------------------------------------
// Secure Server-Side Auth & Session Utilities (scrypt + HMAC-SHA256)
// ---------------------------------------------------------------------------
const SESSION_SIGNING_SECRET =
  (process.env.SESSION_SECRET || '').trim() || crypto.randomBytes(32).toString('hex');
const SESSION_TTL_MS = 1000 * 60 * 60 * 24; // 24 hours

interface StoredServerAccount {
  profile: UserProfile;
  passwordHash: string;
}

const serverAccountsByEmail = new Map<string, StoredServerAccount>();
const serverAccountsById = new Map<string, StoredServerAccount>();

function hashPasswordScrypt(plain: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plain, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

function verifyPasswordScrypt(plain: string, storedHash: string): boolean {
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, expectedHex] = parts;
  const derived = crypto.scryptSync(plain, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

interface SessionPayload {
  uid: string;
  email: string;
  role: UserRole;
  exp: number;
}

function issueSessionToken(user: UserProfile): string {
  const payload: SessionPayload = {
    uid: user.id,
    email: user.email,
    role: user.role,
    exp: Date.now() + SESSION_TTL_MS,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', SESSION_SIGNING_SECRET)
    .update(encodedPayload)
    .digest('base64url');
  return `${encodedPayload}.${signature}`;
}

function verifySessionToken(authHeader: string | undefined): SessionPayload | null {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return null;
  const encodedPayload = token.slice(0, dotIdx);
  const providedSig = token.slice(dotIdx + 1);
  if (!encodedPayload || !providedSig) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SIGNING_SECRET)
    .update(encodedPayload)
    .digest('base64url');

  const bufA = Buffer.from(providedSig, 'utf8');
  const bufB = Buffer.from(expectedSig, 'utf8');
  if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed || typeof parsed.uid !== 'string' || typeof parsed.exp !== 'number') return null;
    if (Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

async function persistProfileToSupabase(
  profile: UserProfile
): Promise<{ synced: boolean; message: string }> {
  const cfg = getServerSupabaseConfig();
  if (!cfg.configured || !cfg.client) {
    return {
      synced: false,
      message:
        'Conta salva com segurança no servidor local. Configure SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY em Settings > Secrets para sincronizar no Supabase.',
    };
  }

  try {
    const resolved = await resolveSupabaseTable(
      cfg.client,
      undefined,
      cfg.defaultProfilesTable,
      DEFAULT_PROFILE_TABLE_CANDIDATES
    );
    const targetTable = resolved?.table || cfg.defaultProfilesTable || 'profiles';

    const rowPayload = {
      id: profile.id,
      email: profile.email,
      nome: profile.nome,
      telefone: profile.telefone,
      whatsapp: profile.whatsapp || null,
      facebook_url: profile.facebook_url || null,
      instagram_url: profile.instagram_url || null,
      empresa_nome: profile.empresa_nome || null,
      empresa_url: profile.empresa_url || null,
      cidade: profile.cidade || null,
      estado: profile.estado || null,
      role: profile.role,
      ativo: profile.ativo,
      updated_at: profile.updated_at,
    };

    const { error } = await cfg.client
      .from(targetTable)
      .upsert(rowPayload, { onConflict: 'email' });

    if (error) {
      return {
        synced: false,
        message: `Perfil salvo no app, mas o Supabase recusou a escrita (${error.message}). Execute o script SQL + RLS no Supabase.`,
      };
    }

    return {
      synced: true,
      message: `Perfil sincronizado com segurança no Supabase (tabela ${targetTable}).`,
    };
  } catch (err: any) {
    return {
      synced: false,
      message: `Perfil salvo no app; sincronização Supabase pendente (${err?.message || 'erro de rede'}).`,
    };
  }
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: '30mb' }));

  // Generate vehicle description with Gemini
  app.post('/api/gemini/description', async (req, res) => {
    try {
      const { promptText } = req.body;
      const ai = getAiClient();
      if (!ai) {
        return res.json({
          text: 'Veículo em excelente estado de conservação, revisado em concessionária, documentação 100% em dia, pneus em ótimo estado, único dono e pronto para trabalhar.',
        });
      }

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Escreva uma descrição comercial profissional, atraente e detalhada para um anúncio de veículo pesado no Brasil com base nestas informações: ${promptText}. Destaque pontos fortes como revisões, estado dos pneus, documentação e conforto.`,
      });

      return res.json({ text: response.text || 'Veículo em excelente estado.' });
    } catch (error: any) {
      console.error('Erro ao gerar descrição com Gemini:', error);
      return res.status(500).json({
        error: error?.message || 'Erro ao gerar descrição com Gemini.',
        text: 'Veículo revisado, documentação em dia e pronto para uso.',
      });
    }
  });

  // Extract structured listing form fields from a pasted description using Gemini
  app.post('/api/gemini/extract-listing', async (req, res) => {
    try {
      const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
      if (description.length < 8) {
        return res.status(400).json({
          error: 'Informe uma descrição com pelo menos 8 caracteres para extrair os dados.',
        });
      }
      if (description.length > 6000) {
        return res.status(400).json({
          error: 'A descrição excede o limite máximo de 6.000 caracteres.',
        });
      }

      const ai = getAiClient();
      if (!ai) {
        return res.status(503).json({
          error: 'Chave Gemini não configurada no servidor.',
          code: 'GEMINI_KEY_MISSING',
        });
      }

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Extraia os dados estruturados do anúncio brasileiro de veículo pesado abaixo. Preencha apenas os campos claramente presentes ou fortemente implícitos no texto; omita ou deixe vazio o que não constar.\n\nDESCRIÇÃO:\n${description}`,
        config: {
          systemInstruction:
            'Você é um especialista em classificação de anúncios de caminhões, carretas, implementos, máquinas pesadas e peças no Brasil. Normalize marcas (ex: MB -> Mercedes-Benz, VW -> Volkswagen), câmbios (I-Shift/Opticruise/PowerShift -> Automatizado), preços e quilometragem como números inteiros em reais/km, UF com 2 letras maiúsculas e WhatsApp somente dígitos com DDI 55 quando houver telefone.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              perfil: {
                type: Type.STRING,
                description: 'Um de: caminhoes, carretas, implementos, maquinas, pecas',
              },
              marca: { type: Type.STRING },
              modelo: { type: Type.STRING },
              anoFabricacao: { type: Type.INTEGER },
              anoModelo: { type: Type.INTEGER },
              preco: { type: Type.INTEGER },
              quilometragem: { type: Type.INTEGER },
              cidade: { type: Type.STRING },
              estado: { type: Type.STRING, description: 'Sigla UF brasileira com 2 letras' },
              carroceria: { type: Type.STRING },
              tracao: { type: Type.STRING, description: 'Ex: 4x2, 6x2, 6x4, 8x2, 8x4, 4x4' },
              cambio: { type: Type.STRING, description: 'Automático, Automatizado ou Manual' },
              combustivel: { type: Type.STRING, description: 'Ex: Diesel S10, Diesel, Elétrico' },
              whatsapp: { type: Type.STRING, description: 'Apenas dígitos com DDI 55' },
            },
          },
        },
      });

      const rawJson = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawJson);
      const fields = sanitizeExtractedListingFields(
        parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {}
      );

      return res.json({
        ok: true,
        source: 'gemini',
        model: 'gemini-4-hydrogen',
        fields,
      });
    } catch (error: any) {
      console.error('Erro ao extrair dados do anúncio com Gemini:', error);
      return res.status(500).json({
        error: error?.message || 'Não foi possível extrair os dados com IA no momento.',
      });
    }
  });

  // Helper: fetch public Facebook URL with strict allowlist on every redirect hop & byte cap
  async function fetchFacebookPublicHtml(initialUrl: string): Promise<{
    html: string;
    finalUrl: string;
    status: number;
  }> {
    const MAX_HOPS = 3;
    const MAX_BYTES = 1_500_000;
    let currentUrl = initialUrl;

    for (let hop = 0; hop <= MAX_HOPS; hop++) {
      const check = validateFacebookAdUrl(currentUrl);
      if (!check.ok || !check.normalizedUrl) {
        throw new Error(check.error || 'Destino bloqueado pela política de domínios do Facebook.');
      }

      const response = await fetch(check.normalizedUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: AbortSignal.timeout(8000),
        headers: {
          'User-Agent':
            'Mozilla/5.0 (compatible; CaminhaoCatalogBot/1.0; +https://facebook.com)',
          Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'pt-BR,pt;q=0.9,en;q=0.5',
        },
      });

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get('location');
        if (!location) {
          throw new Error('O link do Facebook retornou um redirecionamento inválido.');
        }
        const resolved = new URL(location, check.normalizedUrl).toString();
        const redirectCheck = validateFacebookAdUrl(resolved);
        if (!redirectCheck.ok || !redirectCheck.normalizedUrl) {
          throw new Error('Redirecionamento bloqueado por apontar para fora dos domínios oficiais do Facebook.');
        }
        currentUrl = redirectCheck.normalizedUrl;
        continue;
      }

      const reader = response.body?.getReader();
      if (!reader) {
        return { html: '', finalUrl: check.normalizedUrl, status: response.status };
      }

      const chunks: Uint8Array[] = [];
      let totalBytes = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          totalBytes += value.byteLength;
          if (totalBytes > MAX_BYTES) {
            const excess = totalBytes - MAX_BYTES;
            chunks.push(value.subarray(0, Math.max(0, value.byteLength - excess)));
            try {
              await reader.cancel();
            } catch {
              // ignore cancel error
            }
            break;
          }
          chunks.push(value);
        }
      }

      const combined = Buffer.concat(chunks.map((c) => Buffer.from(c)));
      return {
        html: combined.toString('utf8'),
        finalUrl: check.normalizedUrl,
        status: response.status,
      };
    }

    throw new Error('Muitos redirecionamentos ao abrir o link do Facebook.');
  }

  // Helper: structured Gemini extraction for Facebook post text or screenshot
  const FACEBOOK_EXTRACTION_SCHEMA = {
    type: Type.OBJECT,
    properties: {
      perfil: {
        type: Type.STRING,
        description: 'Um de: caminhoes, carretas, implementos, maquinas, pecas',
      },
      marca: { type: Type.STRING },
      modelo: { type: Type.STRING },
      anoFabricacao: { type: Type.INTEGER },
      anoModelo: { type: Type.INTEGER },
      preco: { type: Type.INTEGER },
      quilometragem: { type: Type.INTEGER },
      cidade: { type: Type.STRING },
      estado: { type: Type.STRING, description: 'Sigla UF brasileira com 2 letras' },
      carroceria: { type: Type.STRING },
      tracao: { type: Type.STRING, description: 'Ex: 4x2, 6x2, 6x4, 8x2, 8x4, 4x4' },
      cambio: { type: Type.STRING, description: 'Automático, Automatizado ou Manual' },
      combustivel: { type: Type.STRING, description: 'Ex: Diesel S10, Diesel, Elétrico' },
      whatsapp: { type: Type.STRING, description: 'Apenas dígitos com DDI 55' },
      descricaoLimpa: {
        type: Type.STRING,
        description: 'Descrição comercial limpa do veículo sem menus ou textos de interface do Facebook',
      },
    },
  };

  async function extractSingleFacebookAdWithGemini(
    ai: GoogleGenAI,
    options: { text?: string; image?: { mimeType: string; base64Data: string } }
  ): Promise<Record<string, unknown>> {
    const parts: Array<Record<string, unknown>> = [];
    if (options.image) {
      parts.push({
        inlineData: {
          mimeType: options.image.mimeType,
          data: options.image.base64Data,
        },
      });
    }

    const prompt = options.image
      ? `Leia este print de anúncio do Facebook (Marketplace, Grupo ou Página) de caminhão/carreta/máquina pesada no Brasil e extraia todos os campos estruturados visíveis. Ignore menus do Facebook (Curtir, Comentar, Enviar mensagem).${
          options.text ? `\n\nObservações extras do usuário:\n${options.text}` : ''
        }`
      : `Extraia os dados estruturados deste anúncio copiado do Facebook (Marketplace, Grupo ou Página) de veículo pesado no Brasil. Ignore textos de interface do Facebook e preencha apenas o que constar no anúncio.\n\nANÚNCIO DO FACEBOOK:\n${options.text || ''}`;

    parts.push({ text: prompt });

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: [{ role: 'user', parts: parts as any }],
      config: {
        systemInstruction:
          'Você é um especialista brasileiro em anúncios de caminhões, carretas, implementos, máquinas pesadas e peças extraídos do Facebook Marketplace e grupos de caminhoneiros. Normalize marcas (MB -> Mercedes-Benz, VW -> Volkswagen), câmbios (I-Shift/Opticruise/PowerShift -> Automatizado), preços e quilometragem como inteiros, UF com 2 letras maiúsculas, WhatsApp somente dígitos com DDI 55 e escreva descricaoLimpa organizada e pronta para publicação.',
        responseMimeType: 'application/json',
        responseSchema: FACEBOOK_EXTRACTION_SCHEMA,
      },
    });

    const rawJson = (response.text ?? '{}').trim();
    const parsed = JSON.parse(rawJson);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
  }

  // Extract Facebook Ads (by public URL, pasted text/batch, or screenshot via Gemini Vision)
  app.post('/api/facebook/extract', async (req, res) => {
    try {
      const mode = req.body?.mode;
      const useAi = Boolean(req.body?.useAi);

      if (mode !== 'url' && mode !== 'text' && mode !== 'screenshot') {
        return res.status(400).json({
          error: 'Modo de extração inválido. Use "url", "text" ou "screenshot".',
        });
      }

      if (mode === 'url') {
        const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
        const validated = validateFacebookAdUrl(rawUrl);
        if (!validated.ok || !validated.normalizedUrl) {
          return res.status(400).json({
            error: validated.error || 'Link do Facebook inválido.',
          });
        }

        let fetched: { html: string; finalUrl: string; status: number };
        try {
          fetched = await fetchFacebookPublicHtml(validated.normalizedUrl);
        } catch (fetchErr: any) {
          return res.json({
            ok: true,
            mode: 'url',
            ads: [],
            loginWall: true,
            sourceUrl: validated.normalizedUrl,
            sourceKind: validated.kind,
            warning:
              fetchErr?.message ||
              'O Facebook restringiu a leitura automática deste link. Use a aba "Colar Texto / Lote" ou "Print do Anúncio (IA)" para extrair imediatamente.',
          });
        }

        const meta = extractFacebookHtmlMetadata(fetched.html, fetched.finalUrl);
        const hasUsefulMetadata =
          !meta.loginWall && (meta.title.length >= 6 || meta.description.length >= 16);

        if (!hasUsefulMetadata) {
          return res.json({
            ok: true,
            mode: 'url',
            ads: [],
            loginWall: true,
            sourceUrl: validated.normalizedUrl,
            sourceKind: validated.kind,
            warning:
              'O Facebook exigiu login para exibir os detalhes deste anúncio privado/Marketplace. Copie o texto do post ou envie um print na aba ao lado para extrair todos os dados.',
          });
        }

        const combinedRaw = [meta.title, meta.description].filter(Boolean).join('\n');
        let aiFields: Record<string, unknown> | undefined;
        let aiDescription: string | undefined;
        let aiUsed = false;

        if (useAi) {
          const ai = getAiClient();
          if (ai) {
            try {
              const extracted = await extractSingleFacebookAdWithGemini(ai, { text: combinedRaw });
              aiFields = extracted;
              if (typeof extracted.descricaoLimpa === 'string') {
                aiDescription = extracted.descricaoLimpa;
              }
              aiUsed = true;
            } catch (aiErr) {
              console.warn('Fallback para extração determinística de URL Facebook:', aiErr);
            }
          }
        }

        const ad = parseFacebookListingText(combinedRaw, {
          sourceMode: 'url',
          sourceUrl: validated.normalizedUrl,
          sourceKind: validated.kind,
          titleHint: meta.title,
          priceHint: meta.priceHint,
          locationHint: meta.locationHint,
          images: meta.images,
          aiFields,
          aiDescription,
        });

        return res.json({
          ok: true,
          mode: 'url',
          ads: [ad],
          loginWall: false,
          sourceUrl: validated.normalizedUrl,
          sourceKind: validated.kind,
          aiUsed,
        });
      }

      if (mode === 'text') {
        const rawText = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
        if (rawText.length < 10) {
          return res.status(400).json({
            error: 'Cole o texto de pelo menos um anúncio do Facebook (mínimo 10 caracteres).',
          });
        }
        if (rawText.length > 30_000) {
          return res.status(400).json({
            error: 'O texto colado excede o limite de 30.000 caracteres por lote.',
          });
        }

        const chunks = splitBatchFacebookPosts(rawText, MAX_FACEBOOK_BATCH_ADS);
        if (chunks.length === 0) {
          return res.status(400).json({
            error: 'Não encontramos conteúdo suficiente no texto colado.',
          });
        }

        let ai: GoogleGenAI | null = null;
        if (useAi) {
          ai = getAiClient();
          if (!ai) {
            return res.status(503).json({
              error: 'Chave Gemini não configurada no servidor. Use a extração instantânea sem IA.',
            });
          }
        }

        const ads: ExtractedFacebookAd[] = [];
        let aiUsed = false;

        for (let i = 0; i < chunks.length; i++) {
          const chunk = chunks[i];
          let aiFields: Record<string, unknown> | undefined;
          let aiDescription: string | undefined;

          if (ai && i < 5) {
            try {
              const extracted = await extractSingleFacebookAdWithGemini(ai, { text: chunk });
              aiFields = extracted;
              if (typeof extracted.descricaoLimpa === 'string') {
                aiDescription = extracted.descricaoLimpa;
              }
              aiUsed = true;
            } catch (aiErr) {
              console.warn(`Fallback determinístico no anúncio ${i + 1}:`, aiErr);
            }
          }

          ads.push(
            parseFacebookListingText(chunk, {
              id: `fb-text-${Date.now()}-${i + 1}`,
              sourceMode: 'text',
              aiFields,
              aiDescription,
            })
          );
        }

        return res.json({
          ok: true,
          mode: 'text',
          ads,
          aiUsed,
          warning:
            useAi && chunks.length > 5
              ? 'Os 5 primeiros anúncios foram refinados com IA e os demais extraídos instantaneamente.'
              : undefined,
        });
      }

      // mode === 'screenshot'
      const imageDataUrl = typeof req.body?.imageDataUrl === 'string' ? req.body.imageDataUrl : '';
      const extraNotes =
        typeof req.body?.extraNotes === 'string' ? req.body.extraNotes.trim().slice(0, 1000) : '';

      const validatedImg = validateScreenshotDataUrl(imageDataUrl);
      if (!validatedImg.ok || !validatedImg.mimeType || !validatedImg.base64Data) {
        return res.status(400).json({
          error: validatedImg.error || 'Print do anúncio inválido.',
        });
      }

      const ai = getAiClient();
      if (!ai) {
        return res.status(503).json({
          error:
            'A leitura de print por IA exige a chave Gemini configurada no servidor. Use a aba "Colar Texto / Lote" para extração instantânea.',
        });
      }

      const aiExtracted = await extractSingleFacebookAdWithGemini(ai, {
        text: extraNotes,
        image: {
          mimeType: validatedImg.mimeType,
          base64Data: validatedImg.base64Data,
        },
      });

      const aiDescription =
        typeof aiExtracted.descricaoLimpa === 'string' ? aiExtracted.descricaoLimpa : '';

      const ad = parseFacebookListingText(aiDescription || extraNotes, {
        id: `fb-print-${Date.now()}`,
        sourceMode: 'screenshot',
        aiFields: aiExtracted,
        aiDescription,
      });

      return res.json({
        ok: true,
        mode: 'screenshot',
        ads: [ad],
        aiUsed: true,
      });
    } catch (error: any) {
      console.error('Erro ao extrair anúncio do Facebook:', error);
      return res.status(500).json({
        error: error?.message || 'Não foi possível extrair o anúncio do Facebook no momento.',
      });
    }
  });

  // Executive AI Assistant
  app.post('/api/gemini/assistant', async (req, res) => {
    try {
      const { question } = req.body;
      const ai = getAiClient();
      if (!ai) {
        return res.json({
          text: 'Como administrador do Caminhões à Venda, recomendo verificar a moderação pendente diariamente, destacar anúncios com laudo aprovado e manter o contato rápido pelo WhatsApp.',
        });
      }

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Você é o Assistente IA Executivo da plataforma brasileira Caminhões à Venda. Responda à pergunta do administrador ou usuário de forma objetiva, profissional e útil: ${question}`,
      });

      return res.json({ text: response.text || 'Operação normalizada.' });
    } catch (error: any) {
      console.error('Erro no assistente Gemini:', error);
      return res.status(500).json({
        error: error?.message || 'Erro ao consultar assistente Gemini.',
        text: 'Desculpe, ocorreu um erro ao consultar a inteligência artificial.',
      });
    }
  });

  // Multimodal Smart Social Share Copy Generator (analyzes vehicle photo + specs)
  app.post('/api/gemini/social-copy', async (req, res) => {
    const validated = validateSocialCopyAiRequest(req.body);
    if (!validated.ok) {
      return res.status(400).json({ error: validated.error });
    }

    const ai = getAiClient();
    if (!ai) {
      return res.status(400).json({
        error:
          'Chave GEMINI_API_KEY não configurada no servidor. Configure em Settings > Secrets para ativar a análise de foto com IA.',
      });
    }

    const d = validated.data;
    const channelInstruction =
      d.channel === 'whatsapp'
        ? 'WhatsApp (use negrito com *asteriscos*, leitura rápida em celular, link clicável e chamada direta)'
        : d.channel === 'facebook'
          ? 'Facebook Feed/Marketplace (abertura forte, lista escaneável com pontos técnicos, chamada para mensagem/WhatsApp e link)'
          : 'Instagram Feed/Reels (gancho curto na 1ª linha, texto envolvente sem link clicável no meio e CTA para Direct/WhatsApp)';

    const toneInstruction =
      d.tone === 'oferta'
        ? 'tom de oferta comercial urgente destacando oportunidade'
        : d.tone === 'curto-foto'
          ? 'texto ultracurto de 2 a 4 linhas ideal para acompanhar foto no Status/Stories'
          : d.tone === 'premium'
            ? 'tom consultivo de concessionária destacando procedência e revisão'
            : 'tom direto e técnico para compradores de caminhões e frotistas';

    const promptText = [
      'Você é um especialista brasileiro em vendas digitais de caminhões e veículos pesados.',
      `Crie um pacote de compartilhamento para ${channelInstruction}, usando ${toneInstruction}.`,
      d.imageDataUrl
        ? 'Analise visualmente a foto anexada do veículo (cor, estado da cabine, carroceria, iluminação e apresentação geral) e cite apenas detalhes reais visíveis ou informados abaixo, sem inventar especificações não informadas.'
        : 'Baseie-se apenas nas especificações reais informadas abaixo, sem inventar dados.',
      `Veículo: ${d.titulo}`,
      d.ano ? `Ano: ${d.ano}` : '',
      d.preco ? `Preço: ${d.preco}` : '',
      d.quilometragem ? `Quilometragem: ${d.quilometragem}` : '',
      d.cidadeEstado ? `Localização: ${d.cidadeEstado}` : '',
      d.specs ? `Especificações: ${d.specs}` : '',
      d.customHighlight ? `Diferencial informado pelo vendedor: ${d.customHighlight}` : '',
      d.contactPhone ? `Contato/WhatsApp: ${d.contactPhone}` : '',
      d.listingUrl ? `Link do anúncio: ${d.listingUrl}` : '',
      'Responda estritamente em português do Brasil seguindo o schema JSON.',
    ]
      .filter(Boolean)
      .join('\n');

    const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
    let usedPhotoVision = false;

    if (d.imageDataUrl) {
      const match = d.imageDataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,(.+)$/i);
      if (match) {
        const mime = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
        parts.push({
          inlineData: {
            mimeType: mime,
            data: match[2].replace(/\s+/g, ''),
          },
        });
        usedPhotoVision = true;
      }
    }
    parts.push({ text: promptText });

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: { parts },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              hook: {
                type: Type.STRING,
                description: 'Frase de abertura curta e chamativa para o anúncio.',
              },
              photoQuickCaption: {
                type: Type.STRING,
                description:
                  'Descrição rápida de 1 a 2 frases curtas pronta para acompanhar a foto no WhatsApp ou Stories.',
              },
              caption: {
                type: Type.STRING,
                description: 'Legenda completa otimizada para o canal escolhido.',
              },
              hashtags: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Lista de 4 a 8 hashtags brasileiras relevantes para o veículo.',
              },
            },
            required: ['hook', 'photoQuickCaption', 'caption', 'hashtags'],
          },
        },
      });

      const rawText = (response.text || '').trim();
      const parsed = JSON.parse(rawText);

      return res.json({
        hook: String(parsed.hook || ''),
        photoQuickCaption: String(parsed.photoQuickCaption || ''),
        caption: String(parsed.caption || ''),
        hashtags: Array.isArray(parsed.hashtags)
          ? parsed.hashtags.map((h: unknown) => String(h).trim()).filter(Boolean).slice(0, 10)
          : [],
        model: 'gemini-4-hydrogen',
        usedPhotoVision,
      });
    } catch (error: any) {
      const status = Number(error?.status || error?.statusCode || 500);
      console.error('Erro ao gerar legenda social com Gemini:', error);
      return res.status(status >= 400 && status < 600 ? status : 500).json({
        error:
          status === 403 || status === 400
            ? 'Chave da API Gemini sem permissão ou inválida. Verifique Settings > Secrets.'
            : status === 429
              ? 'Limite temporário da API Gemini atingido. Aguarde alguns instantes e tente novamente.'
              : 'Não foi possível gerar a legenda com a IA Gemini agora.',
      });
    }
  });

  // Multi-channel AI Promo Kit (generates Facebook, Instagram & WhatsApp captions in one call)
  app.post('/api/gemini/promo-kit', async (req, res) => {
    const validated = validatePromoKitAiRequest(req.body);
    if (!validated.ok) {
      return res.status(400).json({ error: validated.error });
    }

    const ai = getAiClient();
    if (!ai) {
      return res.status(400).json({
        error:
          'Chave GEMINI_API_KEY não configurada no servidor. Configure em Settings > Secrets para gerar legendas com IA.',
      });
    }

    const d = validated.data;
    const toneDesc =
      d.tone === 'oferta'
        ? 'tom comercial de oportunidade e urgência para fechamento rápido'
        : d.tone === 'premium'
          ? 'tom consultivo de concessionária destacando procedência, revisão e confiabilidade'
          : 'tom direto e técnico voltado a caminhoneiros, transportadoras e frotistas';

    const promptText = [
      'Você é um especialista brasileiro em marketing digital e vendas de caminhões e veículos pesados.',
      `Crie um Pacote de Divulgação completo para acompanhar um vídeo de anúncio (${d.videoFormatLabel || 'MP4 otimizado para redes sociais'}), usando ${toneDesc}.`,
      d.imageDataUrl
        ? 'Analise visualmente a foto do veículo anexada (cor, cabine, carroceria, estado visual) e mencione apenas atributos reais visíveis ou informados abaixo, sem inventar dados.'
        : 'Use estritamente os dados informados abaixo, sem inventar especificações.',
      'Regras por rede social:',
      '1) Facebook: abertura forte, lista escaneável com marcadores (•), chamada para assistir ao vídeo e chamar no WhatsApp/link, mais 4 a 6 hashtags.',
      '2) Instagram: gancho curto na 1ª linha (antes do "ver mais"), texto envolvente para Reels/Feed sem links clicáveis no meio, CTA para Direct/WhatsApp e 6 a 10 hashtags brasileiras.',
      '3) WhatsApp: formatação nativa com *negrito*, texto objetivo em blocos curtos para celular, menção ao vídeo anexado, contato e link, SEM bloco de hashtags.',
      '',
      `Veículo / Título: ${d.title}`,
      d.priceText ? `Preço: ${d.priceText}` : '',
      d.subtitle ? `Detalhes (ano/km/cidade): ${d.subtitle}` : '',
      d.badge ? `Etiqueta: ${d.badge}` : '',
      d.highlight ? `Diferencial do vendedor: ${d.highlight}` : '',
      d.whatsapp ? `WhatsApp: ${d.whatsapp}` : '',
      d.listingUrl ? `Link do anúncio: ${d.listingUrl}` : '',
      'Responda estritamente em português do Brasil seguindo o schema JSON.',
    ]
      .filter(Boolean)
      .join('\n');

    const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
    let usedPhotoVision = false;

    if (d.imageDataUrl) {
      const match = d.imageDataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,(.+)$/i);
      if (match) {
        const mime = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
        parts.push({
          inlineData: {
            mimeType: mime,
            data: match[2].replace(/\s+/g, ''),
          },
        });
        usedPhotoVision = true;
      }
    }
    parts.push({ text: promptText });

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: { parts },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              facebook: {
                type: Type.OBJECT,
                properties: {
                  headline: { type: Type.STRING },
                  body: { type: Type.STRING },
                  hashtags: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
                required: ['headline', 'body', 'hashtags'],
              },
              instagram: {
                type: Type.OBJECT,
                properties: {
                  headline: { type: Type.STRING },
                  body: { type: Type.STRING },
                  hashtags: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
                required: ['headline', 'body', 'hashtags'],
              },
              whatsapp: {
                type: Type.OBJECT,
                properties: {
                  headline: { type: Type.STRING },
                  body: { type: Type.STRING },
                },
                required: ['headline', 'body'],
              },
            },
            required: ['facebook', 'instagram', 'whatsapp'],
          },
        },
      });

      const rawText = (response.text || '').trim();
      const parsed = JSON.parse(rawText);

      const normalizeChannel = (
        channel: 'facebook' | 'instagram' | 'whatsapp',
        node: any,
        includeTags: boolean
      ) => {
        const headline = String(node?.headline || d.title).trim();
        const body = String(node?.body || '').trim();
        const hashtags = includeTags && Array.isArray(node?.hashtags)
          ? node.hashtags
              .map((h: unknown) => {
                const s = String(h).trim();
                return s ? (s.startsWith('#') ? s : `#${s}`) : '';
              })
              .filter(Boolean)
              .slice(0, 10)
          : [];
        const readyToPaste =
          includeTags && hashtags.length > 0 && !body.includes('#')
            ? `${body}\n\n${hashtags.join(' ')}`.trim()
            : body;
        return { channel, headline, body, hashtags, readyToPaste };
      };

      return res.json({
        facebook: normalizeChannel('facebook', parsed.facebook, true),
        instagram: normalizeChannel('instagram', parsed.instagram, true),
        whatsapp: normalizeChannel('whatsapp', parsed.whatsapp, false),
        source: 'ia',
        model: 'gemini-4-hydrogen',
        usedPhotoVision,
      });
    } catch (error: any) {
      const status = Number(error?.status || error?.statusCode || 500);
      console.error('Erro ao gerar Pacote de Divulgação com Gemini:', error);
      return res.status(status >= 400 && status < 600 ? status : 500).json({
        error:
          status === 403 || status === 400
            ? 'Chave da API Gemini sem permissão ou inválida. Verifique Settings > Secrets.'
            : status === 429
              ? 'Limite temporário da API Gemini atingido. Aguarde alguns instantes e tente novamente.'
              : 'Não foi possível gerar as legendas do pacote com a IA Gemini agora.',
      });
    }
  });

  // Paid Ads Intelligence Engine (Meta Ads FB/IG, YouTube In-Stream/Shorts, Google Search, TikTok)
  app.post('/api/gemini/paid-ads', async (req, res) => {
    const validated = validatePaidAdsCampaignRequest(req.body);
    if (!validated.ok) {
      return res.status(400).json({ error: validated.error });
    }

    const ai = getAiClient();
    if (!ai) {
      return res.status(400).json({
        error:
          'Chave GEMINI_API_KEY não configurada no servidor. Configure em Settings > Secrets para gerar campanhas de tráfego pago com IA.',
      });
    }

    const d = validated.data;
    const objectiveDesc =
      d.objective === 'leads_whatsapp'
        ? 'Gerar conversas e orçamentos qualificados direto no WhatsApp'
        : d.objective === 'video_views_youtube'
          ? 'Maximizar retenção de vídeo e cliques no YouTube In-Stream / Shorts'
          : d.objective === 'remarketing_fipe'
            ? 'Impactar novamente visitantes do portal destacando economia na Tabela FIPE'
            : 'Gerar tráfego qualificado de compradores e transportadoras para o catálogo';

    const angleDesc =
      d.angle === 'abaixo_fipe'
        ? 'Foco em oportunidade real abaixo da Tabela FIPE e transparência de valor'
        : d.angle === 'frota_revenda'
          ? 'Foco em frotistas, transportadoras, procedência verificada e estoque pronto'
          : d.angle === 'urgencia_feirao'
            ? 'Foco em feirão comercial, disponibilidade imediata e fechamento rápido'
            : 'Foco institucional no maior portal especializado em veículos pesados do Brasil';

    const vehiclesSummary =
      d.scope === 'portal'
        ? 'Campanha institucional do portal Caminhões à Venda (compra, venda, FIPE e contato direto sem intermediários para caminhões, carretas e máquinas pesadas).'
        : d.vehicles
            .map((v, idx) => {
              const precoFmt = v.preco > 0 ? `R$ ${v.preco.toLocaleString('pt-BR')}` : 'Sob consulta';
              const fipeFmt = v.precoFipe ? ` (FIPE R$ ${v.precoFipe.toLocaleString('pt-BR')})` : '';
              return `${idx + 1}. ${v.titulo} (${v.ano}) | ${precoFmt}${fipeFmt} | ${v.quilometragem.toLocaleString('pt-BR')} km | ${v.cidadeEstado}${v.tracao ? ` | ${v.tracao}` : ''}${v.cambio ? ` | ${v.cambio}` : ''}`;
            })
            .join('\n');

    const promptText = [
      'Você é um Gestor de Tráfego Pago Sênior e Copywriter Brasileiro especializado em caminhões, carretas, implementos e veículos pesados.',
      'Gere uma campanha completa de anúncios patrocinados pronta para rodar no Meta Ads (Facebook/Instagram), YouTube Ads (In-Stream Pulável e Shorts), Google Ads (Pesquisa) e TikTok Ads.',
      d.primaryImageDataUrl
        ? 'Analise visualmente a foto do veículo anexada para enriquecer o roteiro visual e os ganchos sem inventar dados técnicos não informados.'
        : 'Baseie-se exclusivamente nos dados reais abaixo, sem inventar características inexistentes.',
      '',
      `Escopo da Campanha: ${d.scope === 'portal' ? 'Divulgação Nacional do Portal' : `Estoque Selecionado (${d.vehicles.length} veículo(s))`}`,
      `Objetivo Principal: ${objectiveDesc}`,
      `Ângulo Criativo: ${angleDesc}`,
      `Orçamento Diário: R$ ${d.dailyBudgetBrl.toLocaleString('pt-BR')}/dia`,
      `Regiões-Alvo: ${d.targetStates.length > 0 ? d.targetStates.join(', ') : 'Todo o Brasil'}`,
      `Portal / URL Base: ${d.portalUrl}`,
      d.whatsapp ? `WhatsApp de Atendimento: ${d.whatsapp}` : '',
      'Dados dos Veículos / Oferta:',
      vehiclesSummary,
      '',
      'REGRAS OBRIGATÓRIAS POR PLATAFORMA:',
      '- Meta Ads: headline até 40 caracteres, linkDescription até 30 caracteres, 2 variações de primaryText altamente persuasivas (A direta comercial, B prova + oportunidade FIPE), interesses reais de transporte/caminhoneiros.',
      '- YouTube Ads: hook0to5s impactante nos primeiros 5 segundos antes do botão Pular Anúncio, body5to20s com ficha técnica/valor/procedência, cta20to30s claro apontando para o botão/link.',
      '- Google Ads: 5 headlines com NO MÁXIMO 30 caracteres cada; 3 descriptions com NO MÁXIMO 90 caracteres cada; keywordsExact com correspondência exata; negativeKeywords evitando miniaturas/jogos/vagas.',
      '- TikTok Ads: gancho visual curto para vídeo vertical, legenda objetiva e hashtags brasileiras.',
      'Responda estritamente em português do Brasil no JSON estruturado solicitado.',
    ]
      .filter(Boolean)
      .join('\n');

    const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
    let usedPhotoVision = false;

    if (d.primaryImageDataUrl) {
      const match = d.primaryImageDataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,(.+)$/i);
      if (match) {
        const mime = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
        parts.push({
          inlineData: {
            mimeType: mime,
            data: match[2].replace(/\s+/g, ''),
          },
        });
        usedPhotoVision = true;
      }
    }
    parts.push({ text: promptText });

    try {
      const invokePaidAdsModel = async () =>
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: { parts },
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                strategySummary: {
                  type: Type.OBJECT,
                  properties: {
                    recommendedObjective: { type: Type.STRING },
                    targetAudienceSummary: { type: Type.STRING },
                    abTestHookTip: { type: Type.STRING },
                    conversionSetupTip: { type: Type.STRING },
                  },
                  required: [
                    'recommendedObjective',
                    'targetAudienceSummary',
                    'abTestHookTip',
                    'conversionSetupTip',
                  ],
                },
                metaAds: {
                  type: Type.OBJECT,
                  properties: {
                    primaryText: { type: Type.STRING },
                    primaryTextAlt: { type: Type.STRING },
                    headline: { type: Type.STRING },
                    linkDescription: { type: Type.STRING },
                    ctaButton: { type: Type.STRING },
                    interests: { type: Type.ARRAY, items: { type: Type.STRING } },
                    placements: { type: Type.ARRAY, items: { type: Type.STRING } },
                  },
                  required: [
                    'primaryText',
                    'primaryTextAlt',
                    'headline',
                    'linkDescription',
                    'ctaButton',
                    'interests',
                    'placements',
                  ],
                },
                youtubeAds: {
                  type: Type.OBJECT,
                  properties: {
                    hook0to5s: { type: Type.STRING },
                    body5to20s: { type: Type.STRING },
                    cta20to30s: { type: Type.STRING },
                    videoTitle: { type: Type.STRING },
                    shortsTitle: { type: Type.STRING },
                    companionBannerText: { type: Type.STRING },
                    targetingChannelsAndKeywords: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                  },
                  required: [
                    'hook0to5s',
                    'body5to20s',
                    'cta20to30s',
                    'videoTitle',
                    'shortsTitle',
                    'companionBannerText',
                    'targetingChannelsAndKeywords',
                  ],
                },
                googleAds: {
                  type: Type.OBJECT,
                  properties: {
                    headlines: { type: Type.ARRAY, items: { type: Type.STRING } },
                    descriptions: { type: Type.ARRAY, items: { type: Type.STRING } },
                    keywordsExact: { type: Type.ARRAY, items: { type: Type.STRING } },
                    negativeKeywords: { type: Type.ARRAY, items: { type: Type.STRING } },
                    sitelinks: { type: Type.ARRAY, items: { type: Type.STRING } },
                  },
                  required: [
                    'headlines',
                    'descriptions',
                    'keywordsExact',
                    'negativeKeywords',
                    'sitelinks',
                  ],
                },
                tiktokAds: {
                  type: Type.OBJECT,
                  properties: {
                    sparkHook: { type: Type.STRING },
                    caption: { type: Type.STRING },
                    hashtags: { type: Type.ARRAY, items: { type: Type.STRING } },
                  },
                  required: ['sparkHook', 'caption', 'hashtags'],
                },
              },
              required: ['strategySummary', 'metaAds', 'youtubeAds', 'googleAds', 'tiktokAds'],
            },
          },
        });

      let response;
      try {
        response = await invokePaidAdsModel();
      } catch (firstErr: any) {
        const firstStatus = Number(firstErr?.status || firstErr?.statusCode || 500);
        if (firstStatus === 503 || firstStatus === 500) {
          await new Promise((resolve) => setTimeout(resolve, 600));
          response = await invokePaidAdsModel();
        } else {
          throw firstErr;
        }
      }

      const rawText = (response.text || '').trim();
      const parsed = JSON.parse(rawText) as Record<string, unknown>;
      const normalized = normalizePaidAdsAiResponse(parsed);

      return res.json({
        ...normalized,
        model: 'gemini-4-hydrogen',
        usedPhotoVision,
      });
    } catch (error: any) {
      const status = Number(error?.status || error?.statusCode || 500);
      console.error('Erro ao gerar campanha de tráfego pago com Gemini:', error);
      return res.status(status >= 400 && status < 600 ? status : 500).json({
        error:
          status === 403 || status === 400
            ? 'Chave da API Gemini sem permissão ou inválida. Verifique Settings > Secrets.'
            : status === 429
              ? 'Limite temporário da API Gemini atingido. Aguarde alguns instantes e tente novamente.'
              : status === 503
                ? 'O serviço da API Gemini está temporariamente indisponível (503). Aguarde alguns instantes e tente novamente.'
                : 'Não foi possível gerar a campanha de anúncios pagos com a IA Gemini agora.',
      });
    }
  });

  // Image Generation using Gemini Image Model (gemini-3.1-flash-lite-image)
  app.post('/api/gemini/generate-image', async (req, res) => {
    try {
      const { prompt, aspectRatio = '16:9', model = 'gemini-3.1-flash-lite-image' } = req.body;
      if (!prompt) {
        return res.status(400).json({ error: 'O comando de descrição (prompt) é obrigatório.' });
      }

      const ai = getAiClient();
      if (!ai) {
        return res.status(400).json({
          error: 'Chave GEMINI_API_KEY não configurada. Configure sua chave no painel Settings > Secrets.',
        });
      }

      const selectedModel =
        model === 'gemini-nano-banana-2.1' || model === 'gemini-3-pro-image'
          ? model
          : 'gemini-3.1-flash-lite-image';

      const response = await ai.models.generateContent({
        model: selectedModel,
        contents: {
          parts: [
            {
              text: prompt,
            },
          ],
        },
        config: {
          imageConfig: {
            aspectRatio: aspectRatio || '16:9',
          },
        },
      });

      let imageUrl = '';
      let textResponse = '';

      for (const part of response.candidates?.[0]?.content?.parts ?? []) {
        if (part.inlineData?.data) {
          const base64EncodeString: string = part.inlineData.data;
          const mime = part.inlineData.mimeType ?? 'image/png';
          imageUrl = `data:${mime};base64,${base64EncodeString}`;
        } else if (part.text) {
          textResponse += part.text;
        }
      }

      if (!imageUrl) {
        return res.status(500).json({
          error: 'O modelo não retornou uma imagem gerada. Verifique se sua chave possui suporte ao modelo de imagem.',
          text: textResponse,
        });
      }

      return res.json({
        imageUrl,
        text: textResponse,
        model: selectedModel,
      });
    } catch (error: any) {
      console.error('Erro ao gerar imagem com Gemini:', error);
      return res.status(500).json({
        error:
          error?.message ||
          'Erro ao gerar imagem com o modelo Gemini. Verifique sua chave de API em Settings > Secrets.',
      });
    }
  });

  // Multi-account pool status (strictly sanitized metadata; never returns API keys)
  app.get('/api/gemini/video-accounts', (_req, res) => {
    return res.json(videoAccountPool.getPublicSnapshot());
  });

  app.post('/api/gemini/video-accounts/strategy', (req, res) => {
    const requested = req.body?.strategy;
    if (requested !== 'round-robin' && requested !== 'failover') {
      return res.status(400).json({
        error: 'Estratégia inválida. Escolha "round-robin" ou "failover".',
      });
    }
    videoAccountPool.setStrategy(requested);
    return res.json(videoAccountPool.getPublicSnapshot());
  });

  app.post('/api/gemini/video-accounts/reset-cooldowns', (_req, res) => {
    videoAccountPool.resetCooldowns();
    return res.json(videoAccountPool.getPublicSnapshot());
  });

  // Image-to-Video Animation using Gemini Interactions API (gemini-omni-1.2-flash)
  // with automatic multi-account rotation and instant failover on quota/auth/server errors
  app.post('/api/gemini/animate-video', async (req, res) => {
    const validation = validateAnimateVideoRequest(req.body || {});
    if (!validation.ok) {
      return res.status(400).json({
        error: validation.error,
        pool: videoAccountPool.getPublicSnapshot(),
      });
    }

    const rawStrategy = req.body?.strategy;
    const strategyOverride: PoolStrategy | undefined =
      rawStrategy === 'round-robin' || rawStrategy === 'failover' ? rawStrategy : undefined;
    const preferredAccountId =
      typeof req.body?.preferredAccountId === 'string' && req.body.preferredAccountId !== 'auto'
        ? req.body.preferredAccountId.trim()
        : undefined;

    const candidates = videoAccountPool.getCandidateOrder({
      preferredAccountId,
      strategyOverride,
    });

    if (candidates.length === 0) {
      return res.status(400).json({
        error: classifyGeminiVideoError(400, 'Chave GEMINI_API_KEY não configurada'),
        pool: videoAccountPool.getPublicSnapshot(),
      });
    }

    const { mimeType, base64Data, extraImages, prompt, aspectRatio, duration, resolution } =
      validation.value;
    const cinemaPrompt = buildDualMotionCinemaPrompt({
      basePrompt: prompt,
      extraPhotosCount: extraImages.length,
    });
    const failoverTrail: FailoverAttemptRecord[] = [];
    let lastStatus = 500;
    let lastErrorMessage = '';

    for (const account of candidates) {
      try {
        const ai = createAiClientForKey(account.apiKey);
        const inputParts: Array<
          | { type: 'image'; mime_type: string; data: string }
          | { type: 'text'; text: string }
        > = [
          {
            type: 'image',
            mime_type: mimeType,
            data: base64Data,
          },
          ...extraImages.map((img) => ({
            type: 'image' as const,
            mime_type: img.mimeType,
            data: img.base64Data,
          })),
          {
            type: 'text',
            text: cinemaPrompt,
          },
        ];

        const interaction = await ai.interactions.create(
          {
            model: 'gemini-omni-1.2-flash',
            input: inputParts,
            background: false,
            store: false,
            stream: false,
            response_format: {
              type: 'video',
              aspect_ratio: aspectRatio,
              duration,
              resolution,
            },
          },
          { timeout: 300000 }
        );

        const videoPart = interaction.output_video;
        if (videoPart?.data || videoPart?.uri) {
          const videoMime = videoPart.mime_type || 'video/mp4';
          const videoUrl = videoPart.data
            ? `data:${videoMime};base64,${videoPart.data}`
            : videoPart.uri!;

          videoAccountPool.recordSuccess(
            account.id,
            `Vídeo ${resolution.toUpperCase()} ${aspectRatio} (${duration}) gerado`
          );
          failoverTrail.push({
            accountId: account.id,
            accountLabel: account.label,
            outcome: 'sucesso',
          });

          return res.json({
            videoUrl,
            mimeType: videoMime,
            aspectRatio,
            duration,
            resolution,
            model: 'gemini-omni-1.2-flash',
            usedAccountId: account.id,
            usedAccountLabel: account.label,
            attemptsCount: failoverTrail.length,
            failoverTrail,
            pool: videoAccountPool.getPublicSnapshot(),
          });
        }

        lastStatus = 500;
        lastErrorMessage =
          'O modelo gemini-omni-1.2-flash concluiu a requisição mas não retornou dados de vídeo.';
        const failure = videoAccountPool.recordFailure(account.id, 500, lastErrorMessage);
        failoverTrail.push({
          accountId: account.id,
          accountLabel: account.label,
          outcome: 'falha',
          statusCode: 500,
          reason: failure.summary,
        });
        if (!failure.retryNextAccount) break;
      } catch (error: any) {
        const status = Number(error?.status || error?.statusCode || 500);
        lastStatus = status >= 400 && status < 600 ? status : 500;
        lastErrorMessage = error?.message || '';
        const failure = videoAccountPool.recordFailure(account.id, lastStatus, lastErrorMessage);
        failoverTrail.push({
          accountId: account.id,
          accountLabel: account.label,
          outcome: 'falha',
          statusCode: lastStatus,
          reason: failure.summary,
        });
        console.error(`Falha ao gerar vídeo na conta ${account.id} (status ${lastStatus}).`);
        if (!failure.retryNextAccount) break;
      }
    }

    const baseMessage = classifyGeminiVideoError(lastStatus, lastErrorMessage);
    const multiAccountNote =
      failoverTrail.length > 1
        ? ` (${failoverTrail.length} contas testadas automaticamente sem sucesso.)`
        : '';

    return res.status(lastStatus).json({
      error: `${baseMessage}${multiAccountNote}`,
      attemptsCount: failoverTrail.length,
      failoverTrail,
      pool: videoAccountPool.getPublicSnapshot(),
    });
  });

  // Zero-API local MP4 (H.264 yuv420p + AAC + faststart) finalizer.
  // Guarantees exact container duration and universal compatibility with Facebook,
  // Instagram Reels, WhatsApp Status, iOS, and Android.
  app.post(
    '/api/video/finalize-mp4',
    express.raw({ type: ['video/*', 'application/octet-stream'], limit: '80mb' }),
    async (req, res) => {
      const body = req.body;
      if (!Buffer.isBuffer(body) || body.length < 256) {
        return res.status(400).json({ error: 'Arquivo de vídeo inválido ou vazio.' });
      }

      const durationSec = clampFinalizeDurationSec(req.query.duration);
      const token = crypto.randomUUID();
      const inputPath = path.join(os.tmpdir(), `cav-in-${token}.webm`);
      const outputPath = path.join(os.tmpdir(), `cav-out-${token}.mp4`);

      try {
        await fs.writeFile(inputPath, body);

        await execFileAsync(
          'ffmpeg',
          [
            '-y',
            '-hide_banner',
            '-loglevel',
            'error',
            '-i',
            inputPath,
            '-t',
            String(durationSec),
            '-vf',
            'scale=trunc(iw/2)*2:trunc(ih/2)*2',
            '-c:v',
            'libx264',
            '-preset',
            'fast',
            '-crf',
            '18',
            '-maxrate',
            '10000k',
            '-bufsize',
            '20000k',
            '-pix_fmt',
            'yuv420p',
            '-profile:v',
            'high',
            '-level',
            '4.2',
            '-colorspace',
            'bt709',
            '-color_primaries',
            'bt709',
            '-color_trc',
            'bt709',
            '-vsync',
            'cfr',
            '-r',
            '30',
            '-g',
            '60',
            '-keyint_min',
            '60',
            '-sc_threshold',
            '0',
            '-c:a',
            'aac',
            '-b:a',
            '128k',
            '-ar',
            '44100',
            '-ac',
            '2',
            '-movflags',
            '+faststart',
            outputPath,
          ],
          { timeout: 60_000, maxBuffer: 4 * 1024 * 1024 }
        );

        const mp4Buffer = await fs.readFile(outputPath);
        res.setHeader('Content-Type', 'video/mp4');
        res.setHeader('Content-Length', String(mp4Buffer.length));
        res.setHeader('Cache-Control', 'no-store');
        return res.status(200).send(mp4Buffer);
      } catch (err) {
        console.error('Erro ao finalizar MP4 local com ffmpeg:', err);
        return res.status(500).json({
          error: 'Não foi possível finalizar o vídeo em MP4 no momento.',
        });
      } finally {
        await fs.unlink(inputPath).catch(() => {});
        await fs.unlink(outputPath).catch(() => {});
      }
    }
  );

  // Dedicated Facebook Video Optimizer:
  // Automatically resizes any source video to 4:5 (1080x1350) or 1:1 (1080x1080),
  // applies Facebook-ideal H.264 bitrate (5.5/5.0 Mbps VBV), 30fps CFR, Closed GOP 2s,
  // BT.709 color tags, and embeds essential MP4 metadata (mp42, +faststart, title, comment,
  // creation_time, rotate=0) verified via ffprobe.
  app.post(
    '/api/video/export-facebook',
    express.raw({ type: ['video/*', 'application/octet-stream'], limit: '80mb' }),
    async (req, res) => {
      const body = req.body;
      if (!Buffer.isBuffer(body) || body.length < 256) {
        return res.status(400).json({ error: 'Arquivo de vídeo inválido ou vazio.' });
      }

      const validated = validateFacebookExportOptions({
        format: req.query.format,
        cropMode: req.query.cropMode,
        title: req.query.title,
        comment: req.query.comment,
        duration: req.query.duration,
      });

      if (!validated.ok) {
        return res.status(400).json({ error: validated.error });
      }

      const token = crypto.randomUUID();
      const inputPath = path.join(os.tmpdir(), `cav-fb-in-${token}.bin`);
      const outputPath = path.join(os.tmpdir(), `cav-fb-out-${token}.mp4`);

      try {
        await fs.writeFile(inputPath, body);

        const ffmpegArgs = buildFacebookFfmpegArgs({
          inputPath,
          outputPath,
          options: validated.value,
        });

        await execFileAsync('ffmpeg', ffmpegArgs, {
          timeout: 90_000,
          maxBuffer: 4 * 1024 * 1024,
        });

        let probeSummary = null;
        try {
          const { stdout } = await execFileAsync(
            'ffprobe',
            [
              '-v',
              'quiet',
              '-print_format',
              'json',
              '-show_format',
              '-show_streams',
              outputPath,
            ],
            { timeout: 15_000, maxBuffer: 2 * 1024 * 1024 }
          );
          probeSummary = parseFacebookProbeOutput(stdout);
        } catch {
          // Optional probe telemetry — do not fail export if ffprobe output is unavailable
        }

        const mp4Buffer = await fs.readFile(outputPath);
        const filename = buildFacebookExportFilename(validated.value.title, validated.value.format);

        res.setHeader('Content-Type', 'video/mp4');
        res.setHeader('Content-Length', String(mp4Buffer.length));
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('X-Facebook-Export-Filename', filename);
        res.setHeader(
          'X-Facebook-Export-Dims',
          probeSummary
            ? `${probeSummary.width}x${probeSummary.height}`
            : `${validated.value.profile.width}x${validated.value.profile.height}`
        );
        res.setHeader(
          'X-Facebook-Export-Bitrate-Kbps',
          String(probeSummary?.bitrateKbps || validated.value.profile.targetBitrateKbps)
        );
        res.setHeader('X-Facebook-Export-Fps', String(probeSummary?.fps || 30));
        res.setHeader(
          'X-Facebook-Export-Duration',
          String(probeSummary?.durationSec || validated.value.maxDurationSec || 0)
        );
        res.setHeader('X-Facebook-Export-Codec', probeSummary?.codec || 'h264');
        res.setHeader('X-Facebook-Export-Brand', probeSummary?.majorBrand || 'mp42');
        res.setHeader(
          'X-Facebook-Export-DAR',
          probeSummary?.displayAspectRatio || validated.value.format
        );
        res.setHeader('X-Facebook-Export-Audio', probeSummary?.hasAudio ? 'aac' : 'none');

        return res.status(200).send(mp4Buffer);
      } catch (err) {
        console.error('Erro ao exportar vídeo otimizado para Facebook:', err);
        return res.status(500).json({
          error:
            'Não foi possível processar o vídeo para o Facebook. Verifique se o arquivo é um vídeo válido (MP4, WebM ou MOV).',
        });
      } finally {
        await fs.unlink(inputPath).catch(() => {});
        await fs.unlink(outputPath).catch(() => {});
      }
    }
  );

  // Supabase Integration: Connection Status (never exposes secret keys)
  app.get('/api/supabase/status', async (_req, res) => {
    const cfg = getServerSupabaseConfig();
    if (!cfg.configured || !cfg.client) {
      return res.json({
        configured: false,
        error: cfg.error,
        detectedTables: {
          profiles: cfg.defaultProfilesTable || null,
          listings: cfg.defaultListingsTable || null,
          images: cfg.defaultImagesTable || null,
        },
      });
    }

    try {
      const [profilesFound, listingsFound, imagesFound] = await Promise.all([
        resolveSupabaseTable(
          cfg.client,
          undefined,
          cfg.defaultProfilesTable,
          DEFAULT_PROFILE_TABLE_CANDIDATES
        ),
        resolveSupabaseTable(
          cfg.client,
          undefined,
          cfg.defaultListingsTable,
          DEFAULT_LISTING_TABLE_CANDIDATES
        ),
        resolveSupabaseTable(
          cfg.client,
          undefined,
          cfg.defaultImagesTable,
          DEFAULT_IMAGE_TABLE_CANDIDATES
        ),
      ]);

      return res.json({
        configured: true,
        host: cfg.host,
        keyMode: cfg.keyMode,
        detectedTables: {
          profiles: profilesFound?.table || null,
          profilesCount: profilesFound?.count ?? null,
          listings: listingsFound?.table || null,
          listingsCount: listingsFound?.count ?? null,
          images: imagesFound?.table || null,
        },
      });
    } catch (err: any) {
      return res.status(502).json({
        configured: true,
        host: cfg.host,
        keyMode: cfg.keyMode,
        error: err?.message || 'Falha ao verificar tabelas no projeto Supabase.',
      });
    }
  });

  // Supabase Integration: List available profiles for selection
  app.get('/api/supabase/profiles', async (req, res) => {
    const cfg = getServerSupabaseConfig();
    if (!cfg.configured || !cfg.client) {
      return res.status(503).json({ error: cfg.error });
    }

    const profilesTableParam =
      typeof req.query.profilesTable === 'string' && req.query.profilesTable !== 'auto'
        ? req.query.profilesTable.trim()
        : undefined;
    if (profilesTableParam && !isValidSqlIdentifier(profilesTableParam)) {
      return res.status(400).json({ error: 'Nome de tabela de perfis inválido.' });
    }

    const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '';
    const rawLimit = Number(req.query.limit ?? 25);
    const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(50, Math.round(rawLimit))) : 25;

    try {
      const resolved = await resolveSupabaseTable(
        cfg.client,
        profilesTableParam,
        cfg.defaultProfilesTable,
        DEFAULT_PROFILE_TABLE_CANDIDATES
      );

      if (!resolved) {
        return res.status(404).json({
          error:
            'Nenhuma tabela de perfis encontrada (profiles, perfis, usuarios ou users). Informe o nome exato da tabela nas opções avançadas.',
        });
      }

      const { data, error } = await cfg.client.from(resolved.table).select('*').limit(limit);
      if (error) {
        return res.status(502).json({ error: `Erro ao listar perfis: ${error.message}` });
      }

      let mapped = (Array.isArray(data) ? data : []).map((row, idx) =>
        mapSupabaseRowToUserProfile(row as Record<string, unknown>, idx)
      );

      if (q) {
        const needle = q.toLowerCase();
        mapped = mapped.filter(
          (p) =>
            p.nome.toLowerCase().includes(needle) ||
            p.email.toLowerCase().includes(needle) ||
            p.id.toLowerCase().includes(needle)
        );
      }

      return res.json({
        profilesTable: resolved.table,
        profiles: mapped,
      });
    } catch (err: any) {
      return res.status(500).json({
        error: err?.message || 'Não foi possível consultar os perfis no Supabase.',
      });
    }
  });

  // Supabase Integration: Pull a specific profile + all its listings (and related images) for testing
  app.post('/api/supabase/pull-profile', async (req, res) => {
    const cfg = getServerSupabaseConfig();
    if (!cfg.configured || !cfg.client) {
      return res.status(503).json({ error: cfg.error });
    }

    const validated = validatePullProfileRequest(req.body);
    if (!validated.ok) {
      return res.status(400).json({ error: validated.error });
    }

    const { profileId, email, profilesTable, listingsTable, imagesTable, limit } = validated.value;

    try {
      const resolvedProfiles = await resolveSupabaseTable(
        cfg.client,
        profilesTable,
        cfg.defaultProfilesTable,
        DEFAULT_PROFILE_TABLE_CANDIDATES
      );

      if (!resolvedProfiles) {
        return res.status(404).json({
          error:
            'Tabela de perfis não encontrada no Supabase. Informe o nome da tabela (ex.: profiles ou perfis).',
        });
      }

      // 1. Fetch target profile (by profileId, by email, or first available profile)
      let rawProfileRow: Record<string, unknown> | null = null;
      if (profileId) {
        for (const idCol of ['id', 'user_id', 'uid'] as const) {
          const { data, error } = await cfg.client
            .from(resolvedProfiles.table)
            .select('*')
            .eq(idCol, profileId)
            .limit(1);
          if (!error && Array.isArray(data) && data.length > 0) {
            rawProfileRow = data[0] as Record<string, unknown>;
            break;
          }
          if (error && !isMissingTableOrColumnError(error)) {
            throw new Error(error.message);
          }
        }
      } else if (email) {
        const { data, error } = await cfg.client
          .from(resolvedProfiles.table)
          .select('*')
          .ilike('email', email)
          .limit(1);
        if (error && !isMissingTableOrColumnError(error)) {
          throw new Error(error.message);
        }
        if (Array.isArray(data) && data.length > 0) {
          rawProfileRow = data[0] as Record<string, unknown>;
        }
      } else {
        const { data, error } = await cfg.client
          .from(resolvedProfiles.table)
          .select('*')
          .limit(1);
        if (error) throw new Error(error.message);
        if (Array.isArray(data) && data.length > 0) {
          rawProfileRow = data[0] as Record<string, unknown>;
        }
      }

      if (!rawProfileRow) {
        return res.status(404).json({
          error:
            'Perfil não encontrado no Supabase com esse filtro. Verifique o e-mail/ID ou liste os perfis disponíveis.',
        });
      }

      const mappedProfile = mapSupabaseRowToUserProfile(rawProfileRow, 0);

      // 2. Fetch listings owned by this profile
      const resolvedListings = await resolveSupabaseTable(
        cfg.client,
        listingsTable,
        cfg.defaultListingsTable,
        DEFAULT_LISTING_TABLE_CANDIDATES
      );

      let rawListingRows: Record<string, unknown>[] = [];
      let matchedFkColumn: string | null = null;

      if (resolvedListings) {
        for (const fkCol of LISTING_OWNER_FK_COLUMNS) {
          const { data, error } = await cfg.client
            .from(resolvedListings.table)
            .select('*')
            .eq(fkCol, mappedProfile.id)
            .limit(limit);

          if (!error) {
            matchedFkColumn = fkCol;
            rawListingRows = Array.isArray(data) ? (data as Record<string, unknown>[]) : [];
            break;
          }
          if (!isMissingTableOrColumnError(error)) {
            throw new Error(error.message);
          }
        }
      }

      // 3. Optionally fetch separate images table rows for these listings
      const resolvedImages = await resolveSupabaseTable(
        cfg.client,
        imagesTable,
        cfg.defaultImagesTable,
        DEFAULT_IMAGE_TABLE_CANDIDATES
      );

      const imagesByListingId = new Map<string, Record<string, unknown>[]>();
      if (resolvedImages && rawListingRows.length > 0) {
        const listingIds = rawListingRows
          .map((r) => String(r.id ?? r.anuncio_id ?? r.truck_id ?? '').trim())
          .filter(Boolean);

        if (listingIds.length > 0) {
          for (const fkCol of IMAGE_LISTING_FK_COLUMNS) {
            const { data, error } = await cfg.client
              .from(resolvedImages.table)
              .select('*')
              .in(fkCol, listingIds)
              .limit(500);

            if (!error && Array.isArray(data)) {
              for (const imgRow of data as Record<string, unknown>[]) {
                const key = String(imgRow[fkCol] ?? '').trim();
                if (!key) continue;
                const bucket = imagesByListingId.get(key) || [];
                bucket.push(imgRow);
                imagesByListingId.set(key, bucket);
              }
              break;
            }
            if (error && !isMissingTableOrColumnError(error)) {
              break;
            }
          }
        }
      }

      const mappedTrucks = rawListingRows.map((row, idx) => {
        const rawId = String(row.id ?? row.anuncio_id ?? row.truck_id ?? '').trim();
        const extraImgs = rawId ? imagesByListingId.get(rawId) : undefined;
        return mapSupabaseRowToTruckItem(row, mappedProfile, idx, extraImgs);
      });

      return res.json({
        profile: mappedProfile,
        trucks: mappedTrucks,
        meta: {
          host: cfg.host,
          profilesTable: resolvedProfiles.table,
          listingsTable: resolvedListings?.table || null,
          imagesTable: resolvedImages?.table || null,
          matchedFkColumn,
          totalListings: mappedTrucks.length,
        },
      });
    } catch (err: any) {
      console.error('Erro ao puxar perfil e anúncios do Supabase:', err);
      return res.status(500).json({
        error: err?.message || 'Erro interno ao consultar o Supabase.',
      });
    }
  });

  // Supabase Integration: Serve production-ready SQL schema + RLS script for 1-click setup
  app.get('/api/supabase/schema-sql', async (_req, res) => {
    try {
      const schemaPath = path.join(__dirname, 'supabase', 'schema_profiles_rls.sql');
      const sql = await fs.readFile(schemaPath, 'utf8');
      return res.json({ sql });
    } catch {
      return res.status(404).json({ error: 'Script SQL de configuração do Supabase não encontrado.' });
    }
  });

  // Auth: Register new user account with social links & company info (never allows admin self-registration)
  app.post('/api/auth/register', async (req, res) => {
    const validated = validateRegistrationPayload(req.body || {});
    if (!validated.ok) {
      const status = validated.error.toLowerCase().includes('administrador') ? 403 : 400;
      return res.status(status).json({ error: validated.error });
    }

    const data = validated.value;
    if (serverAccountsByEmail.has(data.email)) {
      return res.status(409).json({
        error: 'Já existe uma conta cadastrada com este e-mail. Faça login para continuar.',
      });
    }

    const nowIso = new Date().toISOString();
    const newId: string = crypto.randomUUID();

    // If Supabase service_role is configured, also register user in Supabase Auth safely
    let finalId: string = newId;
    const cfg = getServerSupabaseConfig();
    if (cfg.configured && cfg.client && cfg.keyMode === 'service_role') {
      try {
        const { data: authCreated } = await cfg.client.auth.admin.createUser({
          email: data.email,
          password: data.senha,
          email_confirm: true,
          user_metadata: {
            nome: data.nome,
            role: data.role,
            empresa_nome: data.empresa_nome || null,
          },
        });
        if (authCreated?.user?.id) {
          finalId = authCreated.user.id;
        }
      } catch {
        // Fallback to UUID if Supabase Auth already has email or is disabled
      }
    }

    const profile: UserProfile = {
      id: finalId,
      email: data.email,
      nome: data.nome,
      telefone: data.telefone,
      whatsapp: data.whatsapp,
      facebook_url: data.facebook_url,
      instagram_url: data.instagram_url,
      empresa_nome: data.empresa_nome,
      empresa_url: data.empresa_url,
      cidade: data.cidade,
      estado: data.estado,
      role: data.role,
      ativo: true,
      created_at: nowIso,
      updated_at: nowIso,
      ultimo_acesso: 'Agora',
    };

    const syncResult = await persistProfileToSupabase(profile);
    profile.supabase_synced = syncResult.synced;

    const record: StoredServerAccount = {
      profile,
      passwordHash: hashPasswordScrypt(data.senha),
    };
    serverAccountsByEmail.set(profile.email, record);
    serverAccountsById.set(profile.id, record);

    const token = issueSessionToken(profile);
    return res.status(201).json({
      user: profile,
      token,
      supabaseSynced: syncResult.synced,
      supabaseMessage: syncResult.message,
    });
  });

  // Auth: Login with server-side scrypt verification (or Supabase Auth if configured)
  app.post('/api/auth/login', async (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const senha = typeof req.body?.senha === 'string' ? req.body.senha : '';

    if (!email || !senha) {
      return res.status(400).json({ error: 'Informe e-mail e senha para entrar.' });
    }

    // 1. Verify against server-registered accounts first
    const localAcc = serverAccountsByEmail.get(email);
    if (localAcc) {
      if (!verifyPasswordScrypt(senha, localAcc.passwordHash)) {
        return res.status(401).json({ error: 'E-mail ou senha incorretos.' });
      }
      if (!localAcc.profile.ativo) {
        return res.status(403).json({ error: 'Esta conta está temporariamente desativada.' });
      }
      const updated: UserProfile = {
        ...localAcc.profile,
        ultimo_acesso: 'Agora',
      };
      localAcc.profile = updated;
      return res.json({
        user: updated,
        token: issueSessionToken(updated),
      });
    }

    // 2. If Supabase is configured, try authenticating via Supabase Auth
    const cfg = getServerSupabaseConfig();
    if (cfg.configured && cfg.client) {
      try {
        const { data: sbAuth, error: sbErr } = await cfg.client.auth.signInWithPassword({
          email,
          password: senha,
        });
        if (!sbErr && sbAuth?.user) {
          const resolved = await resolveSupabaseTable(
            cfg.client,
            undefined,
            cfg.defaultProfilesTable,
            DEFAULT_PROFILE_TABLE_CANDIDATES
          );
          let mapped: UserProfile | null = null;
          if (resolved) {
            const { data: rows } = await cfg.client
              .from(resolved.table)
              .select('*')
              .eq('id', sbAuth.user.id)
              .limit(1);
            if (Array.isArray(rows) && rows.length > 0) {
              mapped = mapSupabaseRowToUserProfile(rows[0] as Record<string, unknown>, 0);
            }
          }
          if (!mapped) {
            const nowIso = new Date().toISOString();
            mapped = {
              id: sbAuth.user.id,
              email,
              nome: String(sbAuth.user.user_metadata?.nome || email.split('@')[0]),
              telefone: String(sbAuth.user.user_metadata?.telefone || ''),
              role: 'vendedor',
              ativo: true,
              supabase_synced: true,
              created_at: nowIso,
              updated_at: nowIso,
              ultimo_acesso: 'Agora',
            };
          }
          return res.json({
            user: mapped,
            token: issueSessionToken(mapped),
          });
        }
      } catch {
        // Fall through to generic 401
      }
    }

    return res.status(401).json({
      error: 'Credenciais inválidas. Verifique seu e-mail e senha ou crie uma conta.',
    });
  });

  // Profile: Authenticated user updates own profile & social links (owner-only, blocks role escalation)
  app.put('/api/profile/me', async (req, res) => {
    const auth = verifySessionToken(req.headers.authorization);
    if (!auth) {
      return res.status(401).json({ error: 'Sessão expirada ou não autenticada. Faça login novamente.' });
    }

    const validated = validateProfileUpdatePayload(req.body || {}, auth.role);
    if (!validated.ok) {
      const status = validated.error.toLowerCase().includes('administrador') ? 403 : 400;
      return res.status(status).json({ error: validated.error });
    }

    const nowIso = new Date().toISOString();
    const existing = serverAccountsById.get(auth.uid);
    const baseProfile: UserProfile = existing?.profile || {
      id: auth.uid,
      email: auth.email,
      nome: validated.value.nome || auth.email.split('@')[0],
      telefone: validated.value.telefone || '',
      role: auth.role,
      ativo: true,
      created_at: nowIso,
      updated_at: nowIso,
    };

    const nextProfile: UserProfile = {
      ...baseProfile,
      ...validated.value,
      id: auth.uid,
      email: auth.email,
      updated_at: nowIso,
    };

    const syncResult = await persistProfileToSupabase(nextProfile);
    nextProfile.supabase_synced = syncResult.synced;

    if (existing) {
      existing.profile = nextProfile;
    }

    return res.json({
      user: nextProfile,
      token: issueSessionToken(nextProfile),
      supabaseSynced: syncResult.synced,
      supabaseMessage: syncResult.message,
    });
  });

  // -------------------------------------------------------------------------
  // SEO Técnico Server-Side (/robots.txt, /sitemap.xml)
  // -------------------------------------------------------------------------
  async function loadPublicCatalogForServer(): Promise<TruckItem[]> {
    const cfg = getServerSupabaseConfig();
    if (cfg.configured && cfg.client) {
      try {
        const resolvedListings = await resolveSupabaseTable(
          cfg.client,
          undefined,
          cfg.defaultListingsTable,
          DEFAULT_LISTING_TABLE_CANDIDATES
        );
        if (resolvedListings) {
          const { data, error } = await cfg.client
            .from(resolvedListings.table)
            .select('*')
            .limit(250);
          if (!error && Array.isArray(data) && data.length > 0) {
            return (data as Record<string, unknown>[]).map((row, idx) =>
              mapSupabaseRowToTruckItem(row, null, idx)
            );
          }
        }
      } catch {
        // Fallback smoothly to demo catalog in dev
      }
    }
    return INITIAL_TRUCKS;
  }

  function resolveRequestOrigin(req: express.Request): string {
    const configuredUrl = (process.env.APP_URL || '').trim();
    if (configuredUrl) return configuredUrl.replace(/\/+$/, '');
    const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'http').split(',')[0].trim();
    const host = String(req.headers['x-forwarded-host'] || req.get('host') || `localhost:${PORT}`);
    return `${proto}://${host}`;
  }

  app.get('/robots.txt', (req, res) => {
    res.type('text/plain; charset=utf-8').send(buildRobotsTxt(resolveRequestOrigin(req)));
  });

  app.get('/sitemap.xml', async (req, res) => {
    try {
      const catalog = await loadPublicCatalogForServer();
      const xml = buildSitemapXml(resolveRequestOrigin(req), catalog);
      res.type('application/xml; charset=utf-8').send(xml);
    } catch {
      res.type('application/xml; charset=utf-8').send(buildSitemapXml(resolveRequestOrigin(req), INITIAL_TRUCKS));
    }
  });

  // -------------------------------------------------------------------------
  // Diagnóstico de Prontidão (Desenvolvimento AI Studio -> Produção Go-Live)
  // -------------------------------------------------------------------------
  app.get('/api/system/readiness', (_req, res) => {
    const report = evaluateProductionReadiness({
      NODE_ENV: process.env.NODE_ENV,
      GEMINI_API_KEY: process.env.GEMINI_API_KEY,
      SUPABASE_URL: process.env.SUPABASE_URL,
      SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
      SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY,
      SESSION_SECRET: process.env.SESSION_SECRET,
      APP_URL: process.env.APP_URL,
      PIX_WEBHOOK_SECRET: process.env.PIX_WEBHOOK_SECRET,
    });
    return res.json(report);
  });

  // -------------------------------------------------------------------------
  // Consulta / Estimativa Tabela FIPE Caminhões & Pesados (com Cache TTL)
  // -------------------------------------------------------------------------
  const fipeCache = new Map<string, { expiresAt: number; payload: ReturnType<typeof estimateHeavyVehicleFipe> }>();

  app.get('/api/fipe/estimate', async (req, res) => {
    const marca = String(req.query.marca || '').trim();
    const modelo = String(req.query.modelo || '').trim();
    const ano = Number(req.query.ano) || undefined;
    const perfil = String(req.query.perfil || 'caminhoes') as CategoriaVeiculo;

    const cacheKey = `${perfil}:${marca.toLowerCase()}:${modelo.toLowerCase()}:${ano || ''}`;
    const cached = fipeCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return res.json(cached.payload);
    }

    const fallback = estimateHeavyVehicleFipe({
      marca,
      modelo,
      ano,
      perfil,
      referenceYear: 2026,
    });

    // Try live Parallelum FIPE Heavy Trucks brands API quickly (2s timeout) if marca is provided
    if (marca && perfil === 'caminhoes') {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 2000);
        const brandsResp = await fetch('https://parallelum.com.br/fipe/api/v1/caminhoes/marcas', {
          signal: controller.signal,
        });
        clearTimeout(timer);

        if (brandsResp.ok) {
          const brands = (await brandsResp.json()) as Array<{ codigo: string; nome: string }>;
          const brandNeedle = marca.toLowerCase().split(/\s+/)[0];
          const matchedBrand = brands.find((b) =>
            b.nome.toLowerCase().includes(brandNeedle)
          );
          if (matchedBrand && modelo) {
            const c2 = new AbortController();
            const t2 = setTimeout(() => c2.abort(), 2000);
            const modelsResp = await fetch(
              `https://parallelum.com.br/fipe/api/v1/caminhoes/marcas/${encodeURIComponent(matchedBrand.codigo)}/modelos`,
              { signal: c2.signal }
            );
            clearTimeout(t2);
            if (modelsResp.ok) {
              const modelsJson = (await modelsResp.json()) as {
                modelos?: Array<{ codigo: number; nome: string }>;
              };
              const modelNeedle = modelo.toLowerCase().replace(/[^a-z0-9]/g, '');
              const matchedModel = (modelsJson.modelos || []).find((m) =>
                m.nome.toLowerCase().replace(/[^a-z0-9]/g, '').includes(modelNeedle.slice(0, 5))
              );
              if (matchedModel && ano) {
                const c3 = new AbortController();
                const t3 = setTimeout(() => c3.abort(), 2000);
                const yearsResp = await fetch(
                  `https://parallelum.com.br/fipe/api/v1/caminhoes/marcas/${encodeURIComponent(matchedBrand.codigo)}/modelos/${matchedModel.codigo}/anos`,
                  { signal: c3.signal }
                );
                clearTimeout(t3);
                if (yearsResp.ok) {
                  const years = (await yearsResp.json()) as Array<{ codigo: string; nome: string }>;
                  const matchedYear = years.find((y) => y.codigo.startsWith(String(ano)));
                  if (matchedYear) {
                    const c4 = new AbortController();
                    const t4 = setTimeout(() => c4.abort(), 2000);
                    const valResp = await fetch(
                      `https://parallelum.com.br/fipe/api/v1/caminhoes/marcas/${encodeURIComponent(matchedBrand.codigo)}/modelos/${matchedModel.codigo}/anos/${encodeURIComponent(matchedYear.codigo)}`,
                      { signal: c4.signal }
                    );
                    clearTimeout(t4);
                    if (valResp.ok) {
                      const fipeData = (await valResp.json()) as {
                        Valor?: string;
                        Modelo?: string;
                        MesReferencia?: string;
                      };
                      const parsedDigits = String(fipeData.Valor || '')
                        .replace(/[^\d,]/g, '')
                        .replace(',', '.');
                      const parsedNumeric = Math.round(Number(parsedDigits) || 0);
                      if (parsedNumeric > 1000) {
                        const liveResult = {
                          precoFipe: parsedNumeric,
                          source: 'brasilapi' as const,
                          referenciaLabel: `Tabela FIPE (${fipeData.MesReferencia || 'Oficial'})`,
                          matchedModel: fipeData.Modelo || matchedModel.nome,
                          confidence: 'alta' as const,
                        };
                        fipeCache.set(cacheKey, { expiresAt: Date.now() + 1000 * 60 * 30, payload: liveResult });
                        return res.json(liveResult);
                      }
                    }
                  }
                }
              }
            }
          }
        }
      } catch {
        // Silent graceful fallback to calibrated heavy-vehicle FIPE reference
      }
    }

    fipeCache.set(cacheKey, { expiresAt: Date.now() + 1000 * 60 * 10, payload: fallback });
    return res.json(fallback);
  });

  // -------------------------------------------------------------------------
  // Catálogo Híbrido & Sincronização de Anúncios com Supabase (Dev -> Go-Live)
  // -------------------------------------------------------------------------
  app.get('/api/listings', async (_req, res) => {
    const cfg = getServerSupabaseConfig();
    if (!cfg.configured || !cfg.client) {
      return res.json({
        source: 'development-local',
        supabaseConfigured: false,
        listings: INITIAL_TRUCKS,
      });
    }
    try {
      const listings = await loadPublicCatalogForServer();
      return res.json({
        source: 'supabase',
        supabaseConfigured: true,
        listings,
      });
    } catch (err: any) {
      return res.status(500).json({
        error: err?.message || 'Falha ao consultar anúncios no Supabase.',
      });
    }
  });

  app.post('/api/listings/sync', async (req, res) => {
    const cfg = getServerSupabaseConfig();
    if (!cfg.configured || !cfg.client) {
      return res.json({
        synced: false,
        mode: 'development',
        message: 'Em desenvolvimento: anúncio salvo localmente. Conecte o Supabase para sincronizar no banco oficial.',
      });
    }

    const truck = req.body?.truck as Partial<TruckItem> | undefined;
    if (!truck || !truck.id || !truck.titulo) {
      return res.status(400).json({ error: 'Dados do anúncio inválidos para sincronização.' });
    }

    try {
      const resolved = await resolveSupabaseTable(
        cfg.client,
        undefined,
        cfg.defaultListingsTable,
        DEFAULT_LISTING_TABLE_CANDIDATES
      );
      if (!resolved) {
        return res.json({
          synced: false,
          mode: 'schema-pending',
          message: 'Tabela public.anuncios não encontrada no Supabase. Execute o script SQL no Admin Técnico.',
        });
      }

      const { error } = await cfg.client.from(resolved.table).upsert(
        {
          id: truck.id,
          user_id: truck.user_id,
          revenda_id: truck.revenda_id || null,
          titulo: truck.titulo,
          perfil: truck.perfil || 'caminhoes',
          marca: truck.marca || '',
          modelo: truck.modelo || '',
          ano_fabricacao: truck.ano_fabricacao || 2023,
          ano_modelo: truck.ano_modelo || truck.ano_fabricacao || 2023,
          preco: truck.preco || 0,
          preco_fipe: truck.preco_fipe || null,
          quilometragem: truck.quilometragem || 0,
          combustivel: truck.combustivel || 'Diesel S10',
          cambio: truck.cambio || 'Automático',
          tracao: truck.tracao || '6x2',
          carroceria: truck.carroceria || null,
          cor: truck.cor || null,
          cidade: truck.cidade || '',
          estado: truck.estado || 'SP',
          descricao: truck.descricao || '',
          whatsapp: truck.whatsapp || '',
          status_publicacao: truck.status_publicacao || 'pendente',
          status_negociacao: truck.status_negociacao || 'disponivel',
          vendido: Boolean(truck.vendido),
          reservado: Boolean(truck.reservado),
          destaque: Boolean(truck.destaque),
          verificado: Boolean(truck.verificado),
          abaixo_fipe: Boolean(truck.abaixo_fipe),
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'id' }
      );

      if (error) {
        return res.status(502).json({ synced: false, error: error.message });
      }

      return res.json({
        synced: true,
        table: resolved.table,
        message: 'Anúncio sincronizado com o banco Supabase!',
      });
    } catch (err: any) {
      return res.status(500).json({ synced: false, error: err?.message || 'Erro ao sincronizar anúncio.' });
    }
  });

  // Cache static images and 3D WebP icons so browsing doesn't re-download media
  app.use((req, res, next) => {
    if (
      req.path.startsWith('/assets/') ||
      req.path.startsWith('/src/assets/images/') ||
      req.path.endsWith('.webp')
    ) {
      res.setHeader(
        'Cache-Control',
        process.env.NODE_ENV === 'production'
          ? 'public, max-age=2592000, immutable'
          : 'public, max-age=3600'
      );
    }
    next();
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(
      '/src/assets/images',
      express.static(path.join(__dirname, 'src/assets/images'), {
        maxAge: '30d',
        immutable: true,
      })
    );
    app.use(
      '/assets',
      express.static(path.join(distPath, 'assets'), {
        maxAge: '30d',
        immutable: true,
      })
    );
    app.use(
      express.static(distPath, {
        maxAge: '1d',
        etag: true,
      })
    );
    app.get('*', async (req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      try {
        const origin = resolveRequestOrigin(req);
        const rawHtml = await fs.readFile(indexFile, 'utf8');
        if (req.path.startsWith('/caminhoes/')) {
          const truckId = decodeURIComponent(req.path.split('/')[2] || '').trim();
          const catalog = await loadPublicCatalogForServer();
          const matched = truckId ? catalog.find((t) => t.id === truckId) : undefined;
          if (matched) {
            return res
              .type('text/html; charset=utf-8')
              .send(injectTruckOpenGraphIntoHtml(rawHtml, matched, origin));
          }
          return res
            .type('text/html; charset=utf-8')
            .send(injectRouteSeoIntoHtml(rawHtml, req.originalUrl || req.path, { origin, trucks: catalog }));
        }
        return res
          .type('text/html; charset=utf-8')
          .send(injectRouteSeoIntoHtml(rawHtml, req.originalUrl || req.path, { origin }));
      } catch {
        return res.sendFile(indexFile);
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
