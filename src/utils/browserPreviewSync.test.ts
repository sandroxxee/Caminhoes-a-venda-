import test from 'node:test';
import assert from 'node:assert/strict';
import type { ChatMessage } from '../types';
import {
  CHAT_STORAGE_KEY,
  createChatPreviewSyncBridge,
  mergeSyncedChatMessages,
  parseStorageChatEventValue,
  parseSyncedChatPayload,
  type BroadcastChannelLike,
} from './browserPreviewSync';

const MSG_1: ChatMessage = {
  id: 'm1',
  truck_id: 'truck-1',
  sender_id: 'buyer-1',
  receiver_id: 'seller-1',
  mensagem: 'Ainda está disponível?',
  created_at: '2026-12-04T10:00:00.000Z',
  lida: false,
};

const MSG_2: ChatMessage = {
  id: 'm2',
  truck_id: 'truck-1',
  sender_id: 'seller-1',
  receiver_id: 'buyer-1',
  mensagem: 'Sim, pode agendar visita!',
  created_at: '2026-12-04T10:01:00.000Z',
  lida: false,
};

test('mergeSyncedChatMessages deduplicates by id, upgrades read status, and orders chronologically', () => {
  const merged = mergeSyncedChatMessages(
    [MSG_2, MSG_1],
    [{ ...MSG_1, lida: true }],
    100
  );

  assert.equal(merged.length, 2);
  assert.equal(merged[0].id, 'm1');
  assert.equal(merged[0].lida, true);
  assert.equal(merged[1].id, 'm2');
});

test('parseSyncedChatPayload ignores self-originated envelopes to prevent sync loops', () => {
  const selfEnvelope = {
    type: 'chat_messages_sync',
    senderTabId: 'tab-a',
    sentAt: Date.now(),
    messages: [MSG_1],
  };

  assert.equal(parseSyncedChatPayload(selfEnvelope, 'tab-a'), null);
  const remote = parseSyncedChatPayload(selfEnvelope, 'tab-b');
  assert.ok(remote);
  assert.equal(remote.length, 1);
  assert.equal(remote[0].id, 'm1');
});

test('parseStorageChatEventValue safely filters malformed JSON and invalid entries', () => {
  assert.equal(parseStorageChatEventValue(null), null);
  assert.equal(parseStorageChatEventValue('{bad json'), null);

  const parsed = parseStorageChatEventValue(JSON.stringify([MSG_1, { invalid: true }]));
  assert.ok(parsed);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].id, 'm1');
});

test('createChatPreviewSyncBridge relays messages across tabs via BroadcastChannel and storage fallback', () => {
  const listeners: Array<(event: MessageEvent) => void> = [];
  const posted: unknown[] = [];
  let closed = false;

  const mockChannel: BroadcastChannelLike = {
    postMessage(msg) {
      posted.push(msg);
    },
    addEventListener(_type, cb) {
      listeners.push(cb);
    },
    removeEventListener(_type, cb) {
      const idx = listeners.indexOf(cb);
      if (idx >= 0) listeners.splice(idx, 1);
    },
    close() {
      closed = true;
    },
  };

  const storageHandlers: Array<(event: StorageEvent) => void> = [];
  const mockWindow = {
    addEventListener(type: string, cb: EventListenerOrEventListenerObject) {
      if (type === 'storage' && typeof cb === 'function') {
        storageHandlers.push(cb as (e: StorageEvent) => void);
      }
    },
    removeEventListener(type: string, cb: EventListenerOrEventListenerObject) {
      if (type === 'storage' && typeof cb === 'function') {
        const idx = storageHandlers.indexOf(cb as (e: StorageEvent) => void);
        if (idx >= 0) storageHandlers.splice(idx, 1);
      }
    },
  };

  const received: ChatMessage[][] = [];
  const bridge = createChatPreviewSyncBridge({
    tabId: 'tab-preview',
    channelFactory: () => mockChannel,
    windowTarget: mockWindow as unknown as Window,
    onRemoteMessages: (msgs) => received.push(msgs),
  });

  bridge.publish([MSG_1]);
  assert.equal(posted.length, 1);

  // Echo from same tab must be ignored
  listeners[0]({ data: posted[0] } as MessageEvent);
  assert.equal(received.length, 0);

  // Message from another browser tab must be delivered
  listeners[0]({
    data: {
      type: 'chat_messages_sync',
      senderTabId: 'tab-browser',
      sentAt: Date.now(),
      messages: [MSG_2],
    },
  } as MessageEvent);
  assert.equal(received.length, 1);
  assert.equal(received[0][0].id, 'm2');

  // Storage event fallback for cv_messages must also deliver
  storageHandlers[0]({
    key: CHAT_STORAGE_KEY,
    newValue: JSON.stringify([MSG_1, MSG_2]),
  } as StorageEvent);
  assert.equal(received.length, 2);
  assert.equal(received[1].length, 2);

  bridge.dispose();
  assert.equal(closed, true);
  assert.equal(listeners.length, 0);
  assert.equal(storageHandlers.length, 0);
});
