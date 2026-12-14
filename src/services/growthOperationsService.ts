import { getServerAuthHeaders } from './authService';
import type {
  AutomationConfig,
  AutomationCycleSummary,
  DailyCommandCenterPayload,
} from '../utils/growthOperationsStore';
import type { DailyGoalItem } from '../utils/commercialGrowthEngine';
import type { MultichannelPlacementId } from '../utils/multichannelEngine';

export async function fetchCommandCenterApi(
  includeAiSummary = false
): Promise<(DailyCommandCenterPayload & { ok: true }) | { ok: false; error: string }> {
  try {
    const query = includeAiSummary ? '?ai=1' : '';
    const resp = await fetch(`/api/growth/command-center${query}`, {
      headers: getServerAuthHeaders(),
    });
    const data = (await resp.json().catch(() => ({}))) as any;
    if (!resp.ok || !data?.ok) {
      return { ok: false, error: data?.error || `HTTP ${resp.status}` };
    }
    return data;
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Erro ao carregar Painel de Comando.' };
  }
}

export async function updateAutomationConfigApi(
  patch: Partial<AutomationConfig>
): Promise<{ ok: boolean; automationConfig?: AutomationConfig; error?: string }> {
  try {
    const resp = await fetch('/api/growth/automation/config', {
      method: 'PUT',
      headers: {
        ...getServerAuthHeaders(),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(patch),
    });
    const data = (await resp.json().catch(() => ({}))) as any;
    if (!resp.ok || !data?.ok) {
      return { ok: false, error: data?.error || `HTTP ${resp.status}` };
    }
    return data;
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Erro ao salvar configuração de automação.' };
  }
}

export async function updateGoalTargetsApi(
  goalTargetOverrides: Partial<Record<DailyGoalItem['id'], number>>
): Promise<{ ok: boolean; error?: string }> {
  try {
    const resp = await fetch('/api/growth/goals/config', {
      method: 'PUT',
      headers: {
        ...getServerAuthHeaders(),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ goalTargetOverrides }),
    });
    const data = (await resp.json().catch(() => ({}))) as any;
    if (!resp.ok || !data?.ok) {
      return { ok: false, error: data?.error || `HTTP ${resp.status}` };
    }
    return { ok: true };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Erro ao atualizar metas diárias.' };
  }
}

export async function prepareGrowthDispatchApi(params: {
  truckId: string;
  placementId: MultichannelPlacementId;
  scheduledAt?: string;
  executionMode?: 'api_oficial' | 'manual_assistido';
}): Promise<{ ok: boolean; message?: string; error?: string }> {
  try {
    const originUrl =
      typeof window !== 'undefined' ? window.location.origin : 'https://caminhoesavenda.com';
    const resp = await fetch('/api/growth/prepare-dispatch', {
      method: 'POST',
      headers: {
        ...getServerAuthHeaders(),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ ...params, originUrl }),
    });
    const data = (await resp.json().catch(() => ({}))) as any;
    if (!resp.ok || !data?.ok) {
      return { ok: false, error: data?.error || `HTTP ${resp.status}` };
    }
    return { ok: true, message: data.message };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Erro ao preparar publicação.' };
  }
}

export async function runAutomationCycleApi(): Promise<{
  ok: boolean;
  summary?: AutomationCycleSummary;
  error?: string;
}> {
  try {
    const originUrl =
      typeof window !== 'undefined' ? window.location.origin : 'https://caminhoesavenda.com';
    const resp = await fetch('/api/growth/run-cycle', {
      method: 'POST',
      headers: {
        ...getServerAuthHeaders(),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ originUrl }),
    });
    const data = (await resp.json().catch(() => ({}))) as any;
    if (!resp.ok || !data?.ok) {
      return { ok: false, error: data?.error || `HTTP ${resp.status}` };
    }
    return { ok: true, summary: data.summary };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Erro ao executar ciclo de automação.' };
  }
}

export async function confirmOrCancelDistributionTaskApi(
  taskId: string,
  action: 'publish_assisted' | 'publish_official' | 'retry' | 'pause' | 'delete' | 'convert_to_manual',
  publishedUrl?: string
): Promise<{ ok: boolean; message?: string; error?: string }> {
  try {
    const resp = await fetch(`/api/multichannel/distributions/${encodeURIComponent(taskId)}/action`, {
      method: 'POST',
      headers: {
        ...getServerAuthHeaders(),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ action, publishedUrl }),
    });
    const data = (await resp.json().catch(() => ({}))) as any;
    if (!resp.ok || !data?.ok) {
      return { ok: false, error: data?.error || `HTTP ${resp.status}` };
    }
    return { ok: true, message: data.message };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Erro ao atualizar tarefa.' };
  }
}
