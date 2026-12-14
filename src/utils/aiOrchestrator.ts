import crypto from 'node:crypto';
import { GoogleGenAI } from '@google/genai';
import { SlidingWindowRateLimiter } from './authRateLimit';

export type AiTaskKind =
  | 'ad_copy'
  | 'photo_vision'
  | 'video_script'
  | 'performance_analysis'
  | 'daily_plan'
  | 'general_text';

export type AiProviderId =
  | 'google_gemini'
  | 'openai'
  | 'anthropic'
  | 'groq'
  | 'local_deterministic';

export interface AiProviderStatus {
  providerId: AiProviderId;
  label: string;
  configured: boolean;
  connected: boolean;
  externalDependency: string;
  capabilities: string[];
  activeModel: string;
  fallbackModel?: string;
  lastError?: string;
  lastCheckedAt?: string;
  isLocalFallback?: boolean;
}

export interface AiOrchestrationResult {
  ok: boolean;
  providerId: AiProviderId;
  model: string;
  text: string;
  cached: boolean;
  sourceLabel: 'ia_externa_autorizada' | 'motor_deterministico_local';
  attemptedProviders: AiProviderId[];
  error?: string;
}

interface CacheEntry {
  text: string;
  providerId: AiProviderId;
  model: string;
  expiresAt: number;
}

const DEFAULT_TASK_MODELS: Record<AiTaskKind, { gemini: string; openai: string; anthropic: string; groq: string }> = {
  ad_copy: {
    gemini: 'gemini-4-hydrogen',
    openai: 'gpt-4o-mini',
    anthropic: 'claude-3-5-haiku-latest',
    groq: 'llama-3.3-70b-versatile',
  },
  photo_vision: {
    gemini: 'gemini-4-hydrogen',
    openai: 'gpt-4o-mini',
    anthropic: 'claude-3-5-haiku-latest',
    groq: 'llama-3.2-11b-vision-preview',
  },
  video_script: {
    gemini: 'gemini-4-hydrogen',
    openai: 'gpt-4o-mini',
    anthropic: 'claude-3-5-haiku-latest',
    groq: 'llama-3.3-70b-versatile',
  },
  performance_analysis: {
    gemini: 'gemini-4-neon',
    openai: 'gpt-4o-mini',
    anthropic: 'claude-3-5-sonnet-latest',
    groq: 'llama-3.3-70b-versatile',
  },
  daily_plan: {
    gemini: 'gemini-4-neon',
    openai: 'gpt-4o-mini',
    anthropic: 'claude-3-5-haiku-latest',
    groq: 'llama-3.3-70b-versatile',
  },
  general_text: {
    gemini: 'gemini-4-hydrogen',
    openai: 'gpt-4o-mini',
    anthropic: 'claude-3-5-haiku-latest',
    groq: 'llama-3.3-70b-versatile',
  },
};

export interface AiOrchestratorOptions {
  env?: NodeJS.ProcessEnv;
  fetchImpl?: typeof fetch;
  cacheTtlMs?: number;
  maxCallsPerWindow?: number;
}

export class MultiProviderAiOrchestrator {
  private readonly env: NodeJS.ProcessEnv;
  private readonly fetchImpl: typeof fetch;
  private readonly cache = new Map<string, CacheEntry>();
  private readonly cacheTtlMs: number;
  private readonly limiter: SlidingWindowRateLimiter;
  private readonly lastErrors = new Map<AiProviderId, { message: string; at: string }>();

  constructor(options: AiOrchestratorOptions = {}) {
    this.env = options.env ?? process.env;
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.cacheTtlMs = options.cacheTtlMs ?? 15 * 60_000;
    this.limiter = new SlidingWindowRateLimiter(options.maxCallsPerWindow ?? 60, 15 * 60_000);
  }

  private isGeminiConfigured(): boolean {
    if (String(this.env.GEMINI_API_KEY || '').trim()) return true;
    for (let i = 1; i <= 10; i++) {
      if (String(this.env[`GEMINI_API_KEY_${i}`] || '').trim()) return true;
    }
    return false;
  }

  private getGeminiKey(): string {
    const primary = String(this.env.GEMINI_API_KEY || '').trim();
    if (primary) return primary;
    for (let i = 1; i <= 10; i++) {
      const k = String(this.env[`GEMINI_API_KEY_${i}`] || '').trim();
      if (k) return k;
    }
    return '';
  }

  getProviderStatuses(): AiProviderStatus[] {
    const nowIso = new Date().toISOString();
    const geminiConfigured = this.isGeminiConfigured();
    const openaiConfigured = Boolean(String(this.env.OPENAI_API_KEY || '').trim());
    const anthropicConfigured = Boolean(String(this.env.ANTHROPIC_API_KEY || '').trim());
    const groqConfigured = Boolean(String(this.env.GROQ_API_KEY || '').trim());

    const geminiErr = this.lastErrors.get('google_gemini');
    const openaiErr = this.lastErrors.get('openai');
    const anthropicErr = this.lastErrors.get('anthropic');
    const groqErr = this.lastErrors.get('groq');

    return [
      {
        providerId: 'google_gemini',
        label: 'Google Gemini (@google/genai)',
        configured: geminiConfigured,
        connected: geminiConfigured,
        externalDependency: geminiConfigured
          ? 'Chave GEMINI_API_KEY ativa no servidor.'
          : 'Requer variável GEMINI_API_KEY no servidor.',
        capabilities: ['ad_copy', 'photo_vision', 'video_script', 'performance_analysis', 'daily_plan', 'tts_audio', 'image_studio'],
        activeModel: DEFAULT_TASK_MODELS.ad_copy.gemini,
        fallbackModel: DEFAULT_TASK_MODELS.performance_analysis.gemini,
        lastError: geminiErr?.message,
        lastCheckedAt: geminiErr?.at || nowIso,
      },
      {
        providerId: 'openai',
        label: 'OpenAI (Opcional / Fallback)',
        configured: openaiConfigured,
        connected: openaiConfigured,
        externalDependency: openaiConfigured
          ? 'Chave OPENAI_API_KEY configurada no servidor.'
          : 'Não conectada. Configure OPENAI_API_KEY no servidor se desejar fallback externo.',
        capabilities: ['ad_copy', 'video_script', 'performance_analysis', 'daily_plan'],
        activeModel: DEFAULT_TASK_MODELS.ad_copy.openai,
        lastError: openaiErr?.message,
        lastCheckedAt: openaiErr?.at || nowIso,
      },
      {
        providerId: 'anthropic',
        label: 'Anthropic Claude (Opcional / Fallback)',
        configured: anthropicConfigured,
        connected: anthropicConfigured,
        externalDependency: anthropicConfigured
          ? 'Chave ANTHROPIC_API_KEY configurada no servidor.'
          : 'Não conectada. Configure ANTHROPIC_API_KEY no servidor se desejar fallback externo.',
        capabilities: ['ad_copy', 'performance_analysis', 'daily_plan'],
        activeModel: DEFAULT_TASK_MODELS.performance_analysis.anthropic,
        lastError: anthropicErr?.message,
        lastCheckedAt: anthropicErr?.at || nowIso,
      },
      {
        providerId: 'groq',
        label: 'Groq Llama (Opcional / Baixa Latência)',
        configured: groqConfigured,
        connected: groqConfigured,
        externalDependency: groqConfigured
          ? 'Chave GROQ_API_KEY configurada no servidor.'
          : 'Não conectada. Configure GROQ_API_KEY no servidor se desejar fallback rápido.',
        capabilities: ['ad_copy', 'video_script', 'general_text'],
        activeModel: DEFAULT_TASK_MODELS.ad_copy.groq,
        lastError: groqErr?.message,
        lastCheckedAt: groqErr?.at || nowIso,
      },
      {
        providerId: 'local_deterministic',
        label: 'Motor Determinístico Local (Sem LLM externa)',
        configured: true,
        connected: true,
        isLocalFallback: true,
        externalDependency: 'Nenhuma — roda 100% no servidor usando regras comerciais do marketplace.',
        capabilities: ['ad_copy', 'performance_analysis', 'daily_plan'],
        activeModel: 'rules-engine-v1',
        lastCheckedAt: nowIso,
      },
    ];
  }

  private getProviderExecutionOrder(preferred?: AiProviderId): AiProviderId[] {
    const order: AiProviderId[] = [];
    const addIfConfigured = (id: AiProviderId) => {
      if (order.includes(id)) return;
      if (id === 'google_gemini' && this.isGeminiConfigured()) order.push(id);
      if (id === 'openai' && String(this.env.OPENAI_API_KEY || '').trim()) order.push(id);
      if (id === 'anthropic' && String(this.env.ANTHROPIC_API_KEY || '').trim()) order.push(id);
      if (id === 'groq' && String(this.env.GROQ_API_KEY || '').trim()) order.push(id);
    };

    if (preferred && preferred !== 'local_deterministic') {
      addIfConfigured(preferred);
    }
    addIfConfigured('google_gemini');
    addIfConfigured('openai');
    addIfConfigured('anthropic');
    addIfConfigured('groq');
    order.push('local_deterministic');
    return order;
  }

  private buildCacheKey(task: AiTaskKind, prompt: string, preferredProvider?: AiProviderId): string {
    return crypto
      .createHash('sha256')
      .update(`${task}\u0000${preferredProvider || 'auto'}\u0000${prompt.trim()}`)
      .digest('hex');
  }

  private async callGemini(task: AiTaskKind, prompt: string, systemInstruction?: string): Promise<{ text: string; model: string }> {
    const apiKey = this.getGeminiKey();
    if (!apiKey) throw new Error('GEMINI_API_KEY ausente');
    const model = DEFAULT_TASK_MODELS[task]?.gemini || 'gemini-4-hydrogen';
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model,
      contents: prompt,
      config: systemInstruction ? { systemInstruction } : undefined,
    });
    const text = String(response?.text || '').trim();
    if (!text) throw new Error('Resposta vazia do Google Gemini');
    return { text, model };
  }

  private async callOpenAiCompatible(
    provider: 'openai' | 'groq',
    task: AiTaskKind,
    prompt: string,
    systemInstruction?: string
  ): Promise<{ text: string; model: string }> {
    const apiKey =
      provider === 'openai'
        ? String(this.env.OPENAI_API_KEY || '').trim()
        : String(this.env.GROQ_API_KEY || '').trim();
    if (!apiKey) throw new Error(`${provider.toUpperCase()}_API_KEY ausente`);
    const url =
      provider === 'openai'
        ? 'https://api.openai.com/v1/chat/completions'
        : 'https://api.groq.com/openai/v1/chat/completions';
    const model =
      provider === 'openai'
        ? DEFAULT_TASK_MODELS[task]?.openai || 'gpt-4o-mini'
        : DEFAULT_TASK_MODELS[task]?.groq || 'llama-3.3-70b-versatile';

    const messages: Array<{ role: 'system' | 'user'; content: string }> = [];
    if (systemInstruction) messages.push({ role: 'system', content: systemInstruction });
    messages.push({ role: 'user', content: prompt });

    const resp = await this.fetchImpl(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ model, messages, temperature: 0.4, max_tokens: 700 }),
      signal: AbortSignal.timeout(15_000),
    });
    const data = (await resp.json().catch(() => ({}))) as any;
    if (!resp.ok) {
      throw new Error(data?.error?.message || `${provider} HTTP ${resp.status}`);
    }
    const text = String(data?.choices?.[0]?.message?.content || '').trim();
    if (!text) throw new Error(`Resposta vazia de ${provider}`);
    return { text, model };
  }

  private async callAnthropic(task: AiTaskKind, prompt: string, systemInstruction?: string): Promise<{ text: string; model: string }> {
    const apiKey = String(this.env.ANTHROPIC_API_KEY || '').trim();
    if (!apiKey) throw new Error('ANTHROPIC_API_KEY ausente');
    const model = DEFAULT_TASK_MODELS[task]?.anthropic || 'claude-3-5-haiku-latest';
    const resp = await this.fetchImpl('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        max_tokens: 700,
        system: systemInstruction || undefined,
        messages: [{ role: 'user', content: prompt }],
      }),
      signal: AbortSignal.timeout(15_000),
    });
    const data = (await resp.json().catch(() => ({}))) as any;
    if (!resp.ok) {
      throw new Error(data?.error?.message || `Anthropic HTTP ${resp.status}`);
    }
    const text = String(data?.content?.[0]?.text || '').trim();
    if (!text) throw new Error('Resposta vazia da Anthropic');
    return { text, model };
  }

  async generateText(params: {
    task: AiTaskKind;
    prompt: string;
    systemInstruction?: string;
    actorKey?: string;
    preferredProvider?: AiProviderId;
    localFallbackText?: string;
    skipCache?: boolean;
  }): Promise<AiOrchestrationResult> {
    const now = Date.now();
    const cacheKey = this.buildCacheKey(params.task, params.prompt, params.preferredProvider);
    if (!params.skipCache) {
      const hit = this.cache.get(cacheKey);
      if (hit && hit.expiresAt > now) {
        return {
          ok: true,
          providerId: hit.providerId,
          model: hit.model,
          text: hit.text,
          cached: true,
          sourceLabel:
            hit.providerId === 'local_deterministic'
              ? 'motor_deterministico_local'
              : 'ia_externa_autorizada',
          attemptedProviders: [hit.providerId],
        };
      }
    }

    const actorBucket = params.actorKey || 'system';
    const allowed = this.limiter.check(actorBucket);
    const attemptedProviders: AiProviderId[] = [];
    const fallbackText =
      params.localFallbackText ||
      'Sugestão operacional gerada localmente sem uso de API externa.';

    if (!allowed.allowed) {
      return {
        ok: true,
        providerId: 'local_deterministic',
        model: 'rules-engine-v1',
        text: fallbackText,
        cached: false,
        sourceLabel: 'motor_deterministico_local',
        attemptedProviders: ['local_deterministic'],
        error: 'Limite temporário de chamadas de IA atingido; resposta gerada localmente.',
      };
    }

    this.limiter.record(actorBucket);

    const order = this.getProviderExecutionOrder(params.preferredProvider);
    let lastError = '';

    for (const provider of order) {
      attemptedProviders.push(provider);
      if (provider === 'local_deterministic') {
        return {
          ok: true,
          providerId: 'local_deterministic',
          model: 'rules-engine-v1',
          text: fallbackText,
          cached: false,
          sourceLabel: 'motor_deterministico_local',
          attemptedProviders,
          error: lastError || undefined,
        };
      }

      try {
        let out: { text: string; model: string };
        if (provider === 'google_gemini') {
          out = await this.callGemini(params.task, params.prompt, params.systemInstruction);
        } else if (provider === 'openai' || provider === 'groq') {
          out = await this.callOpenAiCompatible(provider, params.task, params.prompt, params.systemInstruction);
        } else {
          out = await this.callAnthropic(params.task, params.prompt, params.systemInstruction);
        }

        this.lastErrors.delete(provider);
        if (this.cache.size > 300) {
          const firstKey = this.cache.keys().next().value;
          if (firstKey) this.cache.delete(firstKey);
        }
        this.cache.set(cacheKey, {
          text: out.text,
          providerId: provider,
          model: out.model,
          expiresAt: now + this.cacheTtlMs,
        });

        return {
          ok: true,
          providerId: provider,
          model: out.model,
          text: out.text,
          cached: false,
          sourceLabel: 'ia_externa_autorizada',
          attemptedProviders,
        };
      } catch (err: any) {
        lastError = err?.message || `Falha no provedor ${provider}`;
        this.lastErrors.set(provider, { message: lastError, at: new Date().toISOString() });
      }
    }

    return {
      ok: true,
      providerId: 'local_deterministic',
      model: 'rules-engine-v1',
      text: fallbackText,
      cached: false,
      sourceLabel: 'motor_deterministico_local',
      attemptedProviders,
      error: lastError || undefined,
    };
  }
}
