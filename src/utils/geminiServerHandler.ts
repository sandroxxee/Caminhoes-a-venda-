import type express from 'express';
import { GoogleGenAI, Type } from '@google/genai';
import {
  buildGeminiBackendErrorDiagnostic,
  createVideoTraceId,
  type GeminiBackendErrorDiagnostic,
} from './videoDebugLogger';
import {
  validateGeminiPoolConnectivity,
  type GeminiKeyProbeOutcome,
} from './geminiPoolConnectivity';
import type { VideoAccountPool } from './videoAccountPool';
import { SlidingWindowRateLimiter } from './authRateLimit';
import {
  buildVehicleAnalysisPrompt,
  buildVehicleRefinePrompt,
  ensureDistinctProposals,
  parseValidatedImageDataUrl,
  sanitizeArtProposal,
  sanitizePhotoDiagnosis,
  sanitizeShortText,
  sanitizeVehicleContext,
} from '../creative/aiImageLabEngine';
import type { ColorGradeId, LocalEngineId, SoundtrackId } from './localVideoEngines';
import { VIDEO_MOTION_PRESETS } from './videoAnimation';

const MAX_GEMINI_DIAGNOSTICS = 60;
const geminiDiagnosticsBuffer: GeminiBackendErrorDiagnostic[] = [];

export const freeAiUsageLimiter = new SlidingWindowRateLimiter(30, 15 * 60_000);
export const paidMediaAiUsageLimiter = new SlidingWindowRateLimiter(5, 60 * 60_000);
export const poolConnectivityCheckLimiter = new SlidingWindowRateLimiter(12, 5 * 60_000);

export function recordGeminiDiagnostic(params: {
  err: unknown;
  traceId?: string;
  route: string;
  model: string;
  httpStatus?: number;
  accountId?: string;
  elapsedMs?: number;
  fallbackMessage?: string;
}): GeminiBackendErrorDiagnostic {
  const diag = buildGeminiBackendErrorDiagnostic({
    err: params.err,
    traceId: params.traceId || createVideoTraceId('gem'),
    route: params.route,
    model: params.model,
    httpStatus: params.httpStatus,
    accountId: params.accountId,
    elapsedMs: params.elapsedMs,
    fallbackMessage: params.fallbackMessage,
  });
  geminiDiagnosticsBuffer.unshift(diag);
  if (geminiDiagnosticsBuffer.length > MAX_GEMINI_DIAGNOSTICS) {
    geminiDiagnosticsBuffer.length = MAX_GEMINI_DIAGNOSTICS;
  }
  return diag;
}

export function getGeminiDiagnosticsSnapshot(): GeminiBackendErrorDiagnostic[] {
  return [...geminiDiagnosticsBuffer];
}

export function clearGeminiDiagnosticsForTests(): void {
  geminiDiagnosticsBuffer.length = 0;
}

export function enforceRateLimitForActor(
  limiter: SlidingWindowRateLimiter,
  actorKey: string,
  res: express.Response,
  limitMessage: string
): boolean {
  const now = Date.now();
  const check = limiter.check(actorKey, now);
  if (!check.allowed) {
    res.setHeader('Retry-After', String(check.retryAfterSeconds));
    res.status(429).json({
      ok: false,
      error: limitMessage,
      retryAfterSeconds: check.retryAfterSeconds,
    });
    return false;
  }
  limiter.record(actorKey, now);
  return true;
}

function parseJsonObjectSafe(rawText: string | undefined): Record<string, unknown> | null {
  if (!rawText || typeof rawText !== 'string') return null;
  const trimmed = rawText.trim();
  const stripped = trimmed.startsWith('```')
    ? trimmed.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim()
    : trimmed;
  try {
    const parsed = JSON.parse(stripped);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export interface GeminiServerDeps {
  getAiClient: () => GoogleGenAI | null;
  createAiClientForKey: (apiKey: string) => GoogleGenAI;
  videoAccountPool: VideoAccountPool;
  getActorKey: (req: express.Request) => string;
}

export function createGeminiRouteHandlers(deps: GeminiServerDeps) {
  const handleGetDiagnostics: express.RequestHandler = (_req, res) => {
    const errors = getGeminiDiagnosticsSnapshot();
    return res.json({
      ok: true,
      total: errors.length,
      errors,
      rateLimits: {
        freeTextWindowSec: 15 * 60,
        freeTextMaxRequests: 30,
        paidMediaWindowSec: 60 * 60,
        paidMediaMaxRequests: 5,
      },
    });
  };

  const handleCheckVideoPool: express.RequestHandler = async (req, res) => {
    const actorKey = deps.getActorKey(req);
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const query = (req.query && typeof req.query === 'object' ? req.query : {}) as Record<string, unknown>;

    const scopeRaw = body.scope ?? query.scope;
    const scope: 'render' | 'all' = scopeRaw === 'render' ? 'render' : 'all';
    const targetModelRaw = body.targetModel ?? query.targetModel;
    const targetModel = typeof targetModelRaw === 'string' && targetModelRaw.trim()
      ? targetModelRaw.trim()
      : undefined;
    const forceProbe = body.forceProbe === true || query.forceProbe === 'true';

    if (
      forceProbe &&
      !enforceRateLimitForActor(
        poolConnectivityCheckLimiter,
        `pool-check:${actorKey}`,
        res,
        'Muitas verificações de conectividade seguidas. Aguarde alguns instantes antes de testar novamente.'
      )
    ) {
      return;
    }

    const report = await validateGeminiPoolConnectivity({
      accounts: deps.videoAccountPool.getAccountsForProbe(),
      pool: deps.videoAccountPool,
      scope,
      targetModel,
      syncPool: forceProbe,
      respectActiveCooldowns: true,
      probeModelWithKey: async ({ account, model }): Promise<GeminiKeyProbeOutcome> => {
        const started = Date.now();
        if (!forceProbe) {
          // Zero-cost local validation by default unless admin explicitly requests live probe
          const looksValidFormat = /^AIza[0-9A-Za-z_-]{20,}$/.test(account.apiKey.trim());
          return looksValidFormat
            ? {
                ok: true,
                statusCode: 200,
                message: 'Chave configurada no pool (verificação local sem gasto de cota).',
                latencyMs: Date.now() - started,
              }
            : {
                ok: false,
                statusCode: 401,
                message: 'Formato da chave API inválido no pool.',
                latencyMs: Date.now() - started,
              };
        }

        // Metadata probe via models.get — validates key/model without generating paid tokens
        try {
          const ai = deps.createAiClientForKey(account.apiKey);
          await ai.models.get({ model });
          return {
            ok: true,
            statusCode: 200,
            message: `Modelo ${model} acessível na conta.`,
            latencyMs: Date.now() - started,
          };
        } catch (err: any) {
          const status = Number(err?.status || err?.statusCode || 503);
          return {
            ok: false,
            statusCode: status >= 400 && status < 600 ? status : 503,
            message: err?.message || 'Falha ao consultar metadados do modelo Gemini.',
            latencyMs: Date.now() - started,
          };
        }
      },
    });

    return res.json(report);
  };

  const handleAnalyzeVehicleImage: express.RequestHandler = async (req, res) => {
    const actorKey = deps.getActorKey(req);
    if (
      !enforceRateLimitForActor(
        freeAiUsageLimiter,
        `free-ai:${actorKey}`,
        res,
        'Limite temporário de análises visuais atingido. Aguarde alguns minutos e tente novamente.'
      )
    ) {
      return;
    }

    const imgCheck = parseValidatedImageDataUrl(req.body?.imageDataUrl);
    if (!imgCheck.ok) {
      return res.status(400).json({ ok: false, error: imgCheck.error });
    }
    const vehicle = sanitizeVehicleContext(req.body?.vehicle);

    const ai = deps.getAiClient();
    if (!ai) {
      const diag = recordGeminiDiagnostic({
        err: new Error('GEMINI_API_KEY não configurada no servidor.'),
        route: '/api/gemini/analyze-vehicle-image',
        model: 'gemini-4-hydrogen',
        httpStatus: 400,
      });
      return res.status(400).json({
        ok: false,
        error:
          'Chave GEMINI_API_KEY não configurada no servidor. Configure sua chave gratuita em Settings > Secrets para ativar a análise visual.',
        requiresApiKey: true,
        diagnostic: diag,
      });
    }

    const started = Date.now();
    try {
      const prompt = buildVehicleAnalysisPrompt(vehicle);
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: [
          {
            role: 'user',
            parts: [
              {
                inlineData: {
                  mimeType: imgCheck.value.mimeType,
                  data: imgCheck.value.base64Data,
                },
              },
              { text: prompt },
            ],
          },
        ],
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              diagnosis: {
                type: Type.OBJECT,
                properties: {
                  summary: { type: Type.STRING },
                  detectedVehicleVisual: { type: Type.STRING },
                  detectedIssues: { type: Type.ARRAY, items: { type: Type.STRING } },
                  visualStrengths: { type: Type.ARRAY, items: { type: Type.STRING } },
                  dominantHex: { type: Type.STRING },
                  accentHex: { type: Type.STRING },
                  recommendedSurfaceMode: { type: Type.STRING },
                  focalBox: {
                    type: Type.OBJECT,
                    properties: {
                      focalX: { type: Type.NUMBER },
                      focalY: { type: Type.NUMBER },
                      zoom: { type: Type.NUMBER },
                    },
                  },
                },
              },
              proposals: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    name: { type: Type.STRING },
                    rationale: { type: Type.STRING },
                    archetype: { type: Type.STRING },
                    kicker: { type: Type.STRING },
                    headline: { type: Type.STRING },
                    subheadline: { type: Type.STRING },
                    priceLabel: { type: Type.STRING },
                    ctaLine: { type: Type.STRING },
                    showPrice: { type: Type.BOOLEAN },
                    showContact: { type: Type.BOOLEAN },
                    showSpecs: { type: Type.BOOLEAN },
                    externalAiPrompt: { type: Type.STRING },
                    palette: {
                      type: Type.OBJECT,
                      properties: {
                        bgHex: { type: Type.STRING },
                        surfaceHex: { type: Type.STRING },
                        textHex: { type: Type.STRING },
                        mutedHex: { type: Type.STRING },
                        accentHex: { type: Type.STRING },
                      },
                    },
                    crop: {
                      type: Type.OBJECT,
                      properties: {
                        focalX: { type: Type.NUMBER },
                        focalY: { type: Type.NUMBER },
                        zoom: { type: Type.NUMBER },
                      },
                    },
                    grade: {
                      type: Type.OBJECT,
                      properties: {
                        exposure: { type: Type.NUMBER },
                        contrast: { type: Type.NUMBER },
                        saturation: { type: Type.NUMBER },
                        warmth: { type: Type.NUMBER },
                        clarity: { type: Type.NUMBER },
                        vignette: { type: Type.NUMBER },
                        skyTintHex: { type: Type.STRING },
                        skyTintStrength: { type: Type.NUMBER },
                      },
                    },
                  },
                },
              },
            },
            required: ['diagnosis', 'proposals'],
          },
        },
      });

      const parsed = parseJsonObjectSafe(response.text);
      if (!parsed) {
        throw new Error('O modelo não retornou JSON válido para a análise visual.');
      }

      const diagnosis = sanitizePhotoDiagnosis(parsed.diagnosis, vehicle);
      const proposals = ensureDistinctProposals(parsed.proposals, vehicle);
      return res.json({
        ok: true,
        diagnosis,
        proposals,
        model: 'gemini-4-hydrogen',
      });
    } catch (err: any) {
      const status = Number(err?.status || err?.statusCode || 500);
      const httpStatus = status >= 400 && status < 600 ? status : 500;
      const diag = recordGeminiDiagnostic({
        err,
        route: '/api/gemini/analyze-vehicle-image',
        model: 'gemini-4-hydrogen',
        httpStatus,
        elapsedMs: Date.now() - started,
      });
      return res.status(httpStatus).json({
        ok: false,
        error:
          httpStatus === 429
            ? 'Limite temporário da API Gemini atingido. Aguarde alguns instantes e tente novamente.'
            : diag.responseMessage || 'Erro ao analisar imagem do veículo com Gemini.',
        diagnostic: diag,
      });
    }
  };

  const handleRefineVehicleArt: express.RequestHandler = async (req, res) => {
    const actorKey = deps.getActorKey(req);
    if (
      !enforceRateLimitForActor(
        freeAiUsageLimiter,
        `free-ai:${actorKey}`,
        res,
        'Limite temporário de ajustes no Estúdio atingido. Aguarde alguns minutos e tente novamente.'
      )
    ) {
      return;
    }

    const imgCheck = parseValidatedImageDataUrl(req.body?.imageDataUrl);
    if (!imgCheck.ok) {
      return res.status(400).json({ ok: false, error: imgCheck.error });
    }
    const instruction = sanitizeShortText(req.body?.instruction, 420);
    if (!instruction) {
      return res.status(400).json({ ok: false, error: 'Informe uma instrução para ajustar a arte.' });
    }

    const vehicle = sanitizeVehicleContext(req.body?.vehicle);
    const currentProposal = sanitizeArtProposal(req.body?.currentProposal, vehicle);
    const history = Array.isArray(req.body?.history)
      ? req.body.history
          .filter((item: unknown) => item && typeof item === 'object')
          .slice(-6)
          .map((item: any) => ({
            role: item.role === 'assistant' ? ('assistant' as const) : ('user' as const),
            text: sanitizeShortText(item.text, 220),
          }))
      : [];

    const ai = deps.getAiClient();
    if (!ai) {
      const diag = recordGeminiDiagnostic({
        err: new Error('GEMINI_API_KEY não configurada no servidor.'),
        route: '/api/gemini/refine-vehicle-art',
        model: 'gemini-4-hydrogen',
        httpStatus: 400,
      });
      return res.status(400).json({
        ok: false,
        error:
          'Chave GEMINI_API_KEY não configurada no servidor. Configure sua chave gratuita em Settings > Secrets.',
        requiresApiKey: true,
        diagnostic: diag,
      });
    }

    const started = Date.now();
    try {
      const prompt = buildVehicleRefinePrompt(vehicle, currentProposal, instruction, history);
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: [
          {
            role: 'user',
            parts: [
              {
                inlineData: {
                  mimeType: imgCheck.value.mimeType,
                  data: imgCheck.value.base64Data,
                },
              },
              { text: prompt },
            ],
          },
        ],
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              reply: { type: Type.STRING },
              updatedProposal: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  name: { type: Type.STRING },
                  rationale: { type: Type.STRING },
                  archetype: { type: Type.STRING },
                  kicker: { type: Type.STRING },
                  headline: { type: Type.STRING },
                  subheadline: { type: Type.STRING },
                  priceLabel: { type: Type.STRING },
                  ctaLine: { type: Type.STRING },
                  showPrice: { type: Type.BOOLEAN },
                  showContact: { type: Type.BOOLEAN },
                  showSpecs: { type: Type.BOOLEAN },
                  externalAiPrompt: { type: Type.STRING },
                  palette: {
                    type: Type.OBJECT,
                    properties: {
                      bgHex: { type: Type.STRING },
                      surfaceHex: { type: Type.STRING },
                      textHex: { type: Type.STRING },
                      mutedHex: { type: Type.STRING },
                      accentHex: { type: Type.STRING },
                    },
                  },
                  crop: {
                    type: Type.OBJECT,
                    properties: {
                      focalX: { type: Type.NUMBER },
                      focalY: { type: Type.NUMBER },
                      zoom: { type: Type.NUMBER },
                    },
                  },
                  grade: {
                    type: Type.OBJECT,
                    properties: {
                      exposure: { type: Type.NUMBER },
                      contrast: { type: Type.NUMBER },
                      saturation: { type: Type.NUMBER },
                      warmth: { type: Type.NUMBER },
                      clarity: { type: Type.NUMBER },
                      vignette: { type: Type.NUMBER },
                      skyTintHex: { type: Type.STRING },
                      skyTintStrength: { type: Type.NUMBER },
                    },
                  },
                },
              },
            },
            required: ['reply', 'updatedProposal'],
          },
        },
      });

      const parsed = parseJsonObjectSafe(response.text);
      if (!parsed || !parsed.updatedProposal) {
        throw new Error('O modelo não retornou uma proposta atualizada válida.');
      }

      const updatedProposal = sanitizeArtProposal(parsed.updatedProposal, vehicle);
      const reply = sanitizeShortText(parsed.reply, 320, 'Ajustes aplicados à proposta.');
      return res.json({
        ok: true,
        reply,
        updatedProposal,
        model: 'gemini-4-hydrogen',
      });
    } catch (err: any) {
      const status = Number(err?.status || err?.statusCode || 500);
      const httpStatus = status >= 400 && status < 600 ? status : 500;
      const diag = recordGeminiDiagnostic({
        err,
        route: '/api/gemini/refine-vehicle-art',
        model: 'gemini-4-hydrogen',
        httpStatus,
        elapsedMs: Date.now() - started,
      });
      return res.status(httpStatus).json({
        ok: false,
        error:
          httpStatus === 429
            ? 'Limite temporário da API Gemini atingido. Aguarde alguns instantes e tente novamente.'
            : diag.responseMessage || 'Erro ao refinar arte com Gemini.',
        diagnostic: diag,
      });
    }
  };

  const handleDirectVideo4k: express.RequestHandler = async (req, res) => {
    const actorKey = deps.getActorKey(req);
    if (
      !enforceRateLimitForActor(
        freeAiUsageLimiter,
        `free-ai:${actorKey}`,
        res,
        'Limite temporário do Diretor de Vídeo IA atingido. Aguarde alguns minutos e tente novamente.'
      )
    ) {
      return;
    }

    const traceId = sanitizeShortText(req.body?.traceId, 64) || createVideoTraceId('dir');
    const imgCheck = parseValidatedImageDataUrl(req.body?.imageDataUrl);
    if (!imgCheck.ok) {
      return res.status(400).json({ ok: false, error: imgCheck.error });
    }
    const prompt = sanitizeShortText(req.body?.prompt, 600, 'Apresentação comercial do veículo');
    const vehicleTitle = sanitizeShortText(req.body?.vehicleTitle, 110, 'Caminhão Pesado');
    const aspectRatio = req.body?.aspectRatio === '9:16' ? '9:16' : '16:9';

    const ai = deps.getAiClient();
    if (!ai) {
      const diag = recordGeminiDiagnostic({
        err: new Error('GEMINI_API_KEY não configurada no servidor.'),
        traceId,
        route: '/api/gemini/direct-video-4k',
        model: 'gemini-4-hydrogen',
        httpStatus: 400,
      });
      return res.status(400).json({
        ok: false,
        model: 'gemini-4-hydrogen',
        error: 'Chave GEMINI_API_KEY não configurada no servidor.',
        errorCategory: 'permission',
        diagnostic: diag,
      });
    }

    const allowedEngines: LocalEngineId[] = [
      'parallax-3d',
      'showroom-led',
      'highway-speed',
      'editorial-clean',
    ];
    const allowedGrades: ColorGradeId[] = ['natural', 'showroom', 'golden-hour', 'night-pro'];
    const allowedSoundtracks: SoundtrackId[] = ['none', 'commercial-beat', 'cinema-epic'];
    const allowedPresetIds = VIDEO_MOTION_PRESETS.map((p) => p.id);

    const started = Date.now();
    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: [
          {
            role: 'user',
            parts: [
              {
                inlineData: {
                  mimeType: imgCheck.value.mimeType,
                  data: imgCheck.value.base64Data,
                },
              },
              {
                text: `Escolha a melhor direção visual para renderização LOCAL (Canvas/FFmpeg, sem API paga) de um vídeo ${aspectRatio} do veículo "${vehicleTitle}". Pedido: "${prompt}". Retorne JSON com engineId (${allowedEngines.join(', ')}), presetId (${allowedPresetIds.join(', ')}), colorGradeId (${allowedGrades.join(', ')}), soundtrackId (${allowedSoundtracks.join(', ')}), overlayBadge (máx 28 chars) e directorSummary (1 frase curta em português).`,
              },
            ],
          },
        ],
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              engineId: { type: Type.STRING },
              presetId: { type: Type.STRING },
              colorGradeId: { type: Type.STRING },
              soundtrackId: { type: Type.STRING },
              overlayBadge: { type: Type.STRING },
              directorSummary: { type: Type.STRING },
            },
            required: ['engineId', 'presetId', 'colorGradeId', 'soundtrackId', 'directorSummary'],
          },
        },
      });

      const parsed = parseJsonObjectSafe(response.text) || {};
      const engineId = allowedEngines.includes(parsed.engineId as LocalEngineId)
        ? (parsed.engineId as LocalEngineId)
        : 'parallax-3d';
      const presetId = allowedPresetIds.includes(String(parsed.presetId || ''))
        ? String(parsed.presetId)
        : allowedPresetIds[0];
      const colorGradeId = allowedGrades.includes(parsed.colorGradeId as ColorGradeId)
        ? (parsed.colorGradeId as ColorGradeId)
        : 'showroom';
      const soundtrackId = allowedSoundtracks.includes(parsed.soundtrackId as SoundtrackId)
        ? (parsed.soundtrackId as SoundtrackId)
        : 'commercial-beat';
      const overlayBadge = sanitizeShortText(parsed.overlayBadge, 28, 'OFERTA VERIFICADA');
      const directorSummary = sanitizeShortText(
        parsed.directorSummary,
        180,
        'Direção local calibrada com profundidade 3D e contraste comercial.'
      );

      return res.json({
        ok: true,
        model: 'gemini-4-hydrogen',
        engineId,
        presetId,
        colorGradeId,
        soundtrackId,
        overlayBadge,
        directorSummary,
      });
    } catch (err: any) {
      const status = Number(err?.status || err?.statusCode || 500);
      const httpStatus = status >= 400 && status < 600 ? status : 500;
      const diag = recordGeminiDiagnostic({
        err,
        traceId,
        route: '/api/gemini/direct-video-4k',
        model: 'gemini-4-hydrogen',
        httpStatus,
        elapsedMs: Date.now() - started,
      });
      return res.status(httpStatus).json({
        ok: false,
        model: 'gemini-4-hydrogen',
        error: diag.responseMessage || 'Erro ao gerar direção de vídeo local com Gemini.',
        errorCategory: diag.category,
        diagnostic: diag,
      });
    }
  };

  return {
    handleGetDiagnostics,
    handleCheckVideoPool,
    handleAnalyzeVehicleImage,
    handleRefineVehicleArt,
    handleDirectVideo4k,
  };
}
