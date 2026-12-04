import type { ChatMessage } from '../types';
import { STORAGE_LIMITS, pruneBoundedList } from './memoryOptimization';

export const CHAT_SYNC_CHANNEL_NAME = 'cv_chat_preview_sync_v1';
export const CHAT_STORAGE_KEY = 'cv_messages';

export interface ChatSyncEnvelope {
  type: 'chat_messages_sync';
  senderTabId: string;
  sentAt: number;
  messages: ChatMessage[];
}

export interface BroadcastChannelLike {
  postMessage(message: unknown): void;
  close(): void;
  addEventListener?(type: 'message', listener: (event: MessageEvent) => void): void;
  removeEventListener?(type: 'message', listener: (event: MessageEvent) => void): void;
  onmessage?: ((this: any, event: MessageEvent) => unknown) | null;
}

export function isValidChatMessage(value: unknown): value is ChatMessage {
  if (!value || typeof value !== 'object') return false;
  const item = value as Record<string, unknown>;
  return (
    typeof item.id === 'string' &&
    item.id.length > 0 &&
    typeof item.truck_id === 'string' &&
    typeof item.sender_id === 'string' &&
    typeof item.receiver_id === 'string' &&
    typeof item.mensagem === 'string' &&
    typeof item.created_at === 'string' &&
    typeof item.lida === 'boolean'
  );
}

/**
 * Merges incoming cross-tab/preview chat messages with local state deterministically:
 * deduplicates by `id`, preserves read receipts (`lida: true` wins), orders chronologically,
 * and caps the result to `maxEntries` to protect browser memory.
 */
export function mergeSyncedChatMessages(
  current: readonly ChatMessage[],
  incoming: readonly ChatMessage[],
  maxEntries = STORAGE_LIMITS.chatMessages
): ChatMessage[] {
  const byId = new Map<string, ChatMessage>();

  for (const msg of current) {
    if (!isValidChatMessage(msg)) continue;
    byId.set(msg.id, msg);
  }

  for (const msg of incoming) {
    if (!isValidChatMessage(msg)) continue;
    const existing = byId.get(msg.id);
    if (!existing) {
      byId.set(msg.id, msg);
    } else {
      byId.set(msg.id, {
        ...existing,
        ...msg,
        lida: existing.lida || msg.lida,
      });
    }
  }

  const ordered = Array.from(byId.values()).sort((a, b) => {
    if (a.created_at === b.created_at) {
      return a.id.localeCompare(b.id);
    }
    return a.created_at.localeCompare(b.created_at);
  });

  return pruneBoundedList(ordered, maxEntries);
}

export function parseSyncedChatPayload(raw: unknown, currentTabId: string): ChatMessage[] | null {
  if (!raw || typeof raw !== 'object') return null;
  const env = raw as Partial<ChatSyncEnvelope>;
  if (env.type !== 'chat_messages_sync') return null;
  if (typeof env.senderTabId === 'string' && env.senderTabId === currentTabId) {
    return null;
  }
  if (!Array.isArray(env.messages)) return null;
  return env.messages.filter(isValidChatMessage);
}

export function parseStorageChatEventValue(newValue: string | null): ChatMessage[] | null {
  if (!newValue) return null;
  try {
    const parsed = JSON.parse(newValue);
    if (!Array.isArray(parsed)) return null;
    return parsed.filter(isValidChatMessage);
  } catch {
    return null;
  }
}

export interface ChatPreviewSyncBridge {
  publish: (messages: readonly ChatMessage[]) => void;
  dispose: () => void;
}

/**
 * Lightweight real-time sync bridge connecting chat state across browser tabs and
 * preview windows via BroadcastChannel with automatic `storage` event fallback.
 */
export function createChatPreviewSyncBridge(options: {
  onRemoteMessages: (messages: ChatMessage[]) => void;
  tabId?: string;
  channelFactory?: (name: string) => BroadcastChannelLike | null;
  windowTarget?: Pick<Window, 'addEventListener' | 'removeEventListener'> | null;
}): ChatPreviewSyncBridge {
  const tabId =
    options.tabId ||
    `tab-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

  let channel: BroadcastChannelLike | null = null;
  try {
    if (options.channelFactory) {
      channel = options.channelFactory(CHAT_SYNC_CHANNEL_NAME);
    } else if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel(CHAT_SYNC_CHANNEL_NAME);
    }
  } catch {
    channel = null;
  }

  const handleChannelMessage = (event: { data: unknown }) => {
    const remote = parseSyncedChatPayload(event.data, tabId);
    if (remote) {
      options.onRemoteMessages(remote);
    }
  };

  if (channel) {
    if (typeof channel.addEventListener === 'function') {
      channel.addEventListener('message', handleChannelMessage);
    } else {
      channel.onmessage = handleChannelMessage;
    }
  }

  const win =
    options.windowTarget !== undefined
      ? options.windowTarget
      : typeof window !== 'undefined'
        ? window
        : null;

  const handleStorageEvent = (event: StorageEvent) => {
    if (event.key !== CHAT_STORAGE_KEY) return;
    const remote = parseStorageChatEventValue(event.newValue);
    if (remote) {
      options.onRemoteMessages(remote);
    }
  };

  if (win && typeof win.addEventListener === 'function') {
    win.addEventListener('storage', handleStorageEvent as EventListener);
  }

  return {
    publish(messages) {
      if (!channel) return;
      try {
        const envelope: ChatSyncEnvelope = {
          type: 'chat_messages_sync',
          senderTabId: tabId,
          sentAt: Date.now(),
          messages: pruneBoundedList([...messages], STORAGE_LIMITS.chatMessages),
        };
        channel.postMessage(envelope);
      } catch {
        // Ignore closed-channel or structured-clone errors gracefully
      }
    },
    dispose() {
      if (channel) {
        if (typeof channel.removeEventListener === 'function') {
          channel.removeEventListener('message', handleChannelMessage);
        } else {
          channel.onmessage = null;
        }
        try {
          channel.close();
        } catch {
          // Ignore close errors
        }
        channel = null;
      }
      if (win && typeof win.removeEventListener === 'function') {
        win.removeEventListener('storage', handleStorageEvent as EventListener);
      }
    },
  };
}
