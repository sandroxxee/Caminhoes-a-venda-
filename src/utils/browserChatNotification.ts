/**
 * Browser Notification & Audio Chime Engine for Internal Chat & Messaging.
 *
 * Supports HTML5 Notification API, Service Worker background notifications,
 * synthesized melodic audio alerts via Web Audio API (100% offline),
 * and permission management with local preferences storage.
 */

export interface ChatNotificationPreferences {
  enabled: boolean;
  soundEnabled: boolean;
}

const PREFS_STORAGE_KEY = 'cv_chat_notification_prefs';
const DEFAULT_PREFS: ChatNotificationPreferences = {
  enabled: true,
  soundEnabled: true,
};

export type BrowserNotificationStatus = 'granted' | 'denied' | 'default' | 'unsupported';

/**
 * Returns current browser notification permission status safely across environments.
 */
export function getBrowserNotificationPermission(): BrowserNotificationStatus {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return 'unsupported';
  }
  return Notification.permission;
}

/**
 * Prompts user for browser notification permission.
 */
export async function requestBrowserNotificationPermission(): Promise<BrowserNotificationStatus> {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return 'unsupported';
  }
  try {
    const result = await Notification.requestPermission();
    return result;
  } catch {
    return Notification.permission;
  }
}

/**
 * Loads stored chat notification preferences from localStorage.
 */
export function getChatNotificationPreferences(): ChatNotificationPreferences {
  if (typeof window === 'undefined' || !window.localStorage) {
    return DEFAULT_PREFS;
  }
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw);
    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : DEFAULT_PREFS.enabled,
      soundEnabled: typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : DEFAULT_PREFS.soundEnabled,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

/**
 * Persists chat notification preferences to localStorage.
 */
export function setChatNotificationPreferences(
  updates: Partial<ChatNotificationPreferences>
): ChatNotificationPreferences {
  const current = getChatNotificationPreferences();
  const next: ChatNotificationPreferences = {
    ...current,
    ...updates,
  };
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage write errors gracefully
    }
  }
  return next;
}

/**
 * Synthesizes a soft, professional melodic two-tone chime (D5 -> A5) using Web Audio API.
 * 100% offline, zero network requests, zero external audio asset dependencies.
 */
export function playChatNotificationChime(volume = 0.25): void {
  if (typeof window === 'undefined') return;

  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return;

  try {
    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    const now = ctx.currentTime;
    const gainNode = ctx.createGain();
    gainNode.gain.setValueAtTime(0, now);
    // Smooth attack and exponential decay to prevent clicks/pops
    gainNode.gain.linearRampToValueAtTime(volume, now + 0.015);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);
    gainNode.connect(ctx.destination);

    // Primary bell tone (D5: ~587 Hz rising to A5: ~880 Hz)
    const osc1 = ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(587.33, now);
    osc1.frequency.setValueAtTime(880.0, now + 0.08);

    // Warm harmonic overtone (subtle triangle wave)
    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(1174.66, now);
    osc2.frequency.setValueAtTime(1760.0, now + 0.08);

    const overtoneGain = ctx.createGain();
    overtoneGain.gain.setValueAtTime(0.2, now);
    overtoneGain.connect(gainNode);

    osc1.connect(gainNode);
    osc2.connect(overtoneGain);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.35);
    osc2.stop(now + 0.35);

    setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 450);
  } catch {
    // Gracefully handle browser autoplay policies or audio lock
  }
}

export interface DispatchNotificationOptions {
  senderName: string;
  messageText: string;
  messageId: string;
  truckTitle?: string;
  truckId?: string;
  onNavigate?: (route: string) => void;
}

/**
 * Checks whether the user is actively focused on the specific conversation right now.
 */
export function isConversationTabActive(activeTruckId?: string | null, targetTruckId?: string | null): boolean {
  if (typeof document === 'undefined') return false;
  const isDocumentVisible = !document.hidden && document.hasFocus();
  if (!isDocumentVisible) return false;
  if (!activeTruckId || !targetTruckId) return false;
  return activeTruckId === targetTruckId;
}

/**
 * Dispatches a native browser notification (via ServiceWorker or Notification API).
 * Returns true if dispatched successfully, false otherwise.
 */
export async function dispatchBrowserChatNotification(
  options: DispatchNotificationOptions
): Promise<boolean> {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return false;
  }

  const prefs = getChatNotificationPreferences();
  if (!prefs.enabled) return false;

  if (Notification.permission !== 'granted') {
    return false;
  }

  // Play audio chime if enabled in preferences
  if (prefs.soundEnabled) {
    playChatNotificationChime();
  }

  const targetRoute = options.truckId
    ? `/painel/mensagens?conversa=${encodeURIComponent(options.truckId)}`
    : '/painel/mensagens';

  const title = options.truckTitle
    ? `Mensagem de ${options.senderName} (${options.truckTitle})`
    : `Nova mensagem de ${options.senderName} — Caminhões à Venda`;

  const snippet =
    options.messageText.length > 120
      ? `${options.messageText.slice(0, 117)}...`
      : options.messageText;

  const notificationOptions: NotificationOptions = {
    body: snippet,
    icon: '/favicon.ico',
    tag: `cv-chat-msg-${options.messageId}`,
    data: {
      url: targetRoute,
      truckId: options.truckId,
      messageId: options.messageId,
    },
  };

  try {
    // 1. Try ServiceWorkerRegistration.showNotification (supports background/minimized)
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      const registration = await navigator.serviceWorker.getRegistration();
      if (registration && typeof registration.showNotification === 'function') {
        await registration.showNotification(title, notificationOptions);
        return true;
      }
    }

    // 2. Fallback to standard window Notification API
    const notification = new Notification(title, notificationOptions);
    notification.onclick = () => {
      try {
        window.focus();
      } catch {
        // Ignore focus error in restricted context
      }
      notification.close();
      if (options.onNavigate) {
        options.onNavigate(targetRoute);
      } else if (typeof window !== 'undefined') {
        window.location.href = targetRoute;
      }
    };

    return true;
  } catch {
    return false;
  }
}

/**
 * Triggers a test chat notification, requesting permission if needed.
 */
export async function triggerTestChatNotification(
  onNavigate?: (route: string) => void
): Promise<{ success: boolean; status: BrowserNotificationStatus }> {
  let status = getBrowserNotificationPermission();
  if (status === 'default') {
    status = await requestBrowserNotificationPermission();
  }
  if (status !== 'granted') {
    return { success: false, status };
  }
  const ok = await dispatchBrowserChatNotification({
    senderName: 'Caminhões à Venda (Demonstração)',
    truckTitle: 'Mercedes-Benz Actros 2651',
    messageText: 'Notificação do navegador configurada com sucesso para suas conversas e mensagens!',
    messageId: 'test-' + Date.now(),
    truckId: 'truck-1',
    onNavigate,
  });
  return { success: ok, status };
}
