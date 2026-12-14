import type { PlatformNotificationItem, UserAlertPreferences } from '../types';
import { getServerAuthHeaders } from './authService';
import {
  getBrowserNotificationPermission,
  playChatNotificationChime,
} from '../utils/browserChatNotification';

export async function fetchMyServerNotificationsApi(): Promise<{
  ok: boolean;
  notifications?: PlatformNotificationItem[];
  unreadCount?: number;
  error?: string;
}> {
  try {
    const resp = await fetch('/api/notifications/my', {
      credentials: 'same-origin',
      headers: getServerAuthHeaders(),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data?.ok) {
      return { ok: false, error: data?.error || 'Não foi possível carregar notificações.' };
    }
    return {
      ok: true,
      notifications: Array.isArray(data.notifications) ? data.notifications : [],
      unreadCount: typeof data.unreadCount === 'number' ? data.unreadCount : 0,
    };
  } catch {
    return { ok: false, error: 'Erro de conexão ao buscar notificações.' };
  }
}

export async function markServerNotificationReadApi(id: string): Promise<{ ok: boolean }> {
  try {
    const resp = await fetch(`/api/notifications/${encodeURIComponent(id)}/read`, {
      method: 'PATCH',
      credentials: 'same-origin',
      headers: getServerAuthHeaders(),
    });
    const data = await resp.json().catch(() => ({}));
    return { ok: Boolean(resp.ok && data?.ok) };
  } catch {
    return { ok: false };
  }
}

export async function markAllServerNotificationsReadApi(): Promise<{ ok: boolean }> {
  try {
    const resp = await fetch('/api/notifications/read-all', {
      method: 'POST',
      credentials: 'same-origin',
      headers: getServerAuthHeaders(),
    });
    const data = await resp.json().catch(() => ({}));
    return { ok: Boolean(resp.ok && data?.ok) };
  } catch {
    return { ok: false };
  }
}

export async function fetchUserAlertPreferencesApi(): Promise<{
  ok: boolean;
  preferences?: UserAlertPreferences;
  error?: string;
}> {
  try {
    const resp = await fetch('/api/notifications/preferences', {
      credentials: 'same-origin',
      headers: getServerAuthHeaders(),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data?.ok) {
      return { ok: false, error: data?.error || 'Não foi possível carregar preferências.' };
    }
    return { ok: true, preferences: data.preferences as UserAlertPreferences };
  } catch {
    return { ok: false, error: 'Erro de conexão ao carregar preferências.' };
  }
}

export async function saveUserAlertPreferencesApi(
  patch: Partial<Omit<UserAlertPreferences, 'user_id' | 'updated_at'>>
): Promise<{
  ok: boolean;
  preferences?: UserAlertPreferences;
  error?: string;
}> {
  try {
    const resp = await fetch('/api/notifications/preferences', {
      method: 'PUT',
      credentials: 'same-origin',
      headers: { ...getServerAuthHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data?.ok) {
      return { ok: false, error: data?.error || 'Não foi possível salvar preferências.' };
    }
    return { ok: true, preferences: data.preferences as UserAlertPreferences };
  } catch {
    return { ok: false, error: 'Erro de conexão ao salvar preferências.' };
  }
}

export async function fetchAdminListingAlertsApi(): Promise<{
  ok: boolean;
  alerts?: PlatformNotificationItem[];
  unreadCount?: number;
  error?: string;
}> {
  try {
    const resp = await fetch('/api/admin/listing-alerts', {
      credentials: 'same-origin',
      headers: getServerAuthHeaders(),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data?.ok) {
      return { ok: false, error: data?.error || 'Não foi possível carregar alertas do admin.' };
    }
    return {
      ok: true,
      alerts: Array.isArray(data.alerts) ? data.alerts : [],
      unreadCount: typeof data.unreadCount === 'number' ? data.unreadCount : 0,
    };
  } catch {
    return { ok: false, error: 'Erro de conexão ao carregar alertas do admin.' };
  }
}

export async function updateAdminListingAlertApi(
  id: string,
  patch: {
    read?: boolean;
    checklist?: Partial<{
      verificar_dados: boolean;
      revisar_descricao: boolean;
      criar_artes: boolean;
      compartilhar_facebook: boolean;
    }>;
  }
): Promise<{ ok: boolean; alert?: PlatformNotificationItem; error?: string }> {
  try {
    const resp = await fetch(`/api/admin/listing-alerts/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      credentials: 'same-origin',
      headers: { ...getServerAuthHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data?.ok) {
      return { ok: false, error: data?.error || 'Não foi possível atualizar alerta.' };
    }
    return { ok: true, alert: data.alert as PlatformNotificationItem };
  } catch {
    return { ok: false, error: 'Erro de conexão ao atualizar alerta.' };
  }
}

export async function notifyListingOwnerApi(
  listingId: string,
  payload: { mensagem: string; reprovar_anuncio?: boolean }
): Promise<{ ok: boolean; message?: string; error?: string }> {
  try {
    const resp = await fetch(`/api/admin/listings/${encodeURIComponent(listingId)}/notify-owner`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { ...getServerAuthHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data?.ok) {
      return { ok: false, error: data?.error || 'Não foi possível notificar o criador do anúncio.' };
    }
    return { ok: true, message: data.message };
  } catch {
    return { ok: false, error: 'Erro de conexão ao enviar notificação ao criador.' };
  }
}

/**
 * Dispatches a native browser Push Notification (via ServiceWorker or Notification API)
 * for logged-in users when a matching model, repasse alert, correction alert, or admin alert arrives.
 */
export async function dispatchBrowserPlatformNotification(
  notif: PlatformNotificationItem,
  onNavigate?: (route: string) => void
): Promise<boolean> {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return false;
  }
  if (getBrowserNotificationPermission() !== 'granted') {
    return false;
  }

  const targetRoute = notif.action_route || '/painel?aba=notificacoes';
  const options: NotificationOptions = {
    body: notif.message.slice(0, 160),
    icon: '/favicon.ico',
    tag: `cv-platform-${notif.id}`,
    data: { url: targetRoute, notificationId: notif.id },
  };

  try {
    playChatNotificationChime(0.2);
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(notif.title, options);
        return true;
      }
    }
    const nativeNotif = new Notification(notif.title, options);
    nativeNotif.onclick = () => {
      try {
        window.focus();
      } catch {
        // ignore focus error
      }
      nativeNotif.close();
      if (onNavigate) {
        onNavigate(targetRoute);
      }
    };
    return true;
  } catch {
    return false;
  }
}
