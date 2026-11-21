import express from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import os from 'os';
import crypto from 'crypto';
import fs from 'fs/promises';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import {
  validateAnimateVideoRequest,
  classifyGeminiVideoError,
} from './src/utils/videoAnimation';
import {
  loadGeminiAccountsFromEnv,
  VideoAccountPool,
  PoolStrategy,
  FailoverAttemptRecord,
} from './src/utils/videoAccountPool';
import { clampFinalizeDurationSec } from './src/utils/videoContainerFixer';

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

    const { mimeType, base64Data, prompt, aspectRatio, duration } = validation.value;
    const failoverTrail: FailoverAttemptRecord[] = [];
    let lastStatus = 500;
    let lastErrorMessage = '';

    for (const account of candidates) {
      try {
        const ai = createAiClientForKey(account.apiKey);
        const interaction = await ai.interactions.create(
          {
            model: 'gemini-omni-1.2-flash',
            input: [
              {
                type: 'image',
                mime_type: mimeType,
                data: base64Data,
              },
              {
                type: 'text',
                text: prompt,
              },
            ],
            background: false,
            store: false,
            stream: false,
            response_format: {
              type: 'video',
              aspect_ratio: aspectRatio,
              duration,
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
            `Vídeo ${aspectRatio} (${duration}) gerado`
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
            'veryfast',
            '-crf',
            '20',
            '-pix_fmt',
            'yuv420p',
            '-profile:v',
            'high',
            '-level',
            '4.2',
            '-r',
            '30',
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
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
