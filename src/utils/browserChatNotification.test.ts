import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getBrowserNotificationPermission,
  getChatNotificationPreferences,
  setChatNotificationPreferences,
  isConversationTabActive,
  dispatchBrowserChatNotification,
  playChatNotificationChime,
  triggerTestChatNotification,
} from './browserChatNotification';

test('getBrowserNotificationPermission returns unsupported in node test environment', () => {
  const perm = getBrowserNotificationPermission();
  assert.equal(perm, 'unsupported');
});

test('getChatNotificationPreferences returns default preferences', () => {
  const prefs = getChatNotificationPreferences();
  assert.equal(prefs.enabled, true);
  assert.equal(prefs.soundEnabled, true);
});

test('setChatNotificationPreferences updates and returns preferences', () => {
  const updated = setChatNotificationPreferences({ soundEnabled: false });
  assert.equal(updated.soundEnabled, false);
  assert.equal(updated.enabled, true);

  // Restore defaults
  const restored = setChatNotificationPreferences({ soundEnabled: true, enabled: true });
  assert.equal(restored.soundEnabled, true);
  assert.equal(restored.enabled, true);
});

test('isConversationTabActive returns false when document is undefined or hidden', () => {
  assert.equal(isConversationTabActive('truck-1', 'truck-1'), false);
  assert.equal(isConversationTabActive('truck-1', 'truck-2'), false);
  assert.equal(isConversationTabActive(null, null), false);
});

test('dispatchBrowserChatNotification returns false when Notification API is unsupported in Node', async () => {
  const res = await dispatchBrowserChatNotification({
    senderName: 'João Vendedor',
    messageText: 'Olá! Caminhão disponível?',
    messageId: 'msg-test-1',
    truckId: 'truck-100',
    truckTitle: 'Volvo FH 540',
  });
  assert.equal(res, false);
});

test('playChatNotificationChime executes safely without throwing when AudioContext is unavailable', () => {
  assert.doesNotThrow(() => {
    playChatNotificationChime(0.2);
  });
});

test('triggerTestChatNotification safely handles unsupported environment', async () => {
  const result = await triggerTestChatNotification();
  assert.equal(result.success, false);
  assert.equal(result.status, 'unsupported');
});
