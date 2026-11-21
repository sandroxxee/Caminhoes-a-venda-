import type {
  PoolPublicSnapshot,
  PoolStrategy,
  FailoverAttemptRecord,
} from '../utils/videoAccountPool';

export interface GenerateImageOptions {
  prompt: string;
  aspectRatio?: '1:1' | '16:9' | '4:3' | '3:4' | '9:16';
  model?: 'gemini-3.1-flash-lite-image' | 'gemini-nano-banana-2.1' | 'gemini-3-pro-image';
}

export interface GenerateImageResult {
  imageUrl?: string;
  text?: string;
  model?: string;
  error?: string;
}

export async function generateTruckDescription(promptText: string): Promise<string> {
  try {
    const response = await fetch('/api/gemini/description', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ promptText }),
    });
    const data = await response.json();
    return data.text || 'Veículo em excelente estado.';
  } catch (error) {
    console.error('Erro ao gerar descrição com Gemini:', error);
    return 'Veículo revisado e pronto para uso.';
  }
}

export async function askGeminiAssistant(question: string): Promise<string> {
  try {
    const response = await fetch('/api/gemini/assistant', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question }),
    });
    const data = await response.json();
    return data.text || 'Operação normalizada.';
  } catch (error) {
    console.error('Erro no assistente Gemini:', error);
    return 'Desculpe, ocorreu um erro ao consultar a inteligência artificial.';
  }
}

export interface AnimateVideoOptions {
  imageDataUrl: string;
  prompt: string;
  aspectRatio: '16:9' | '9:16';
  duration?: '5s' | '8s' | '10s';
  preferredAccountId?: string;
  strategy?: PoolStrategy;
}

export interface AnimateVideoResult {
  videoUrl?: string;
  mimeType?: string;
  aspectRatio?: '16:9' | '9:16';
  duration?: string;
  model?: string;
  usedAccountId?: string;
  usedAccountLabel?: string;
  attemptsCount?: number;
  failoverTrail?: FailoverAttemptRecord[];
  pool?: PoolPublicSnapshot;
  error?: string;
}

export async function fetchVideoAccountsPool(): Promise<PoolPublicSnapshot | null> {
  try {
    const response = await fetch('/api/gemini/video-accounts');
    if (!response.ok) return null;
    return await response.json();
  } catch {
    return null;
  }
}

export async function updateVideoPoolStrategy(
  strategy: PoolStrategy
): Promise<PoolPublicSnapshot | null> {
  try {
    const response = await fetch('/api/gemini/video-accounts/strategy', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ strategy }),
    });
    if (!response.ok) return null;
    return await response.json();
  } catch {
    return null;
  }
}

export async function resetVideoPoolCooldowns(): Promise<PoolPublicSnapshot | null> {
  try {
    const response = await fetch('/api/gemini/video-accounts/reset-cooldowns', {
      method: 'POST',
    });
    if (!response.ok) return null;
    return await response.json();
  } catch {
    return null;
  }
}

export async function animateImageToVideo(
  options: AnimateVideoOptions
): Promise<AnimateVideoResult> {
  try {
    const response = await fetch('/api/gemini/animate-video', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(options),
    });
    const data = await response.json();
    if (!response.ok) {
      return {
        error: data.error || 'Não foi possível gerar o vídeo a partir da foto.',
        attemptsCount: data.attemptsCount,
        failoverTrail: data.failoverTrail,
        pool: data.pool,
      };
    }
    return {
      videoUrl: data.videoUrl,
      mimeType: data.mimeType,
      aspectRatio: data.aspectRatio,
      duration: data.duration,
      model: data.model,
      usedAccountId: data.usedAccountId,
      usedAccountLabel: data.usedAccountLabel,
      attemptsCount: data.attemptsCount,
      failoverTrail: data.failoverTrail,
      pool: data.pool,
    };
  } catch (error: any) {
    console.error('Erro ao animar foto em vídeo com Gemini:', error);
    return {
      error: error?.message || 'Erro de conexão ao gerar vídeo com o servidor.',
    };
  }
}

export async function generateVehicleImage(options: GenerateImageOptions): Promise<GenerateImageResult> {
  try {
    const response = await fetch('/api/gemini/generate-image', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(options),
    });
    const data = await response.json();
    if (!response.ok) {
      return {
        error: data.error || 'Não foi possível gerar a imagem.',
      };
    }
    return {
      imageUrl: data.imageUrl,
      text: data.text,
      model: data.model,
    };
  } catch (error: any) {
    console.error('Erro ao gerar imagem com Gemini:', error);
    return {
      error: error?.message || 'Erro de conexão ao gerar imagem.',
    };
  }
}
