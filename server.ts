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
            '-maxrate',
            '8000k',
            '-bufsize',
            '16000k',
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
