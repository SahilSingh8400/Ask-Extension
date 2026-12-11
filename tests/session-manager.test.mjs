import test from 'node:test';
import assert from 'node:assert/strict';

import { TabSessionManager } from '../shared/session-manager.js';
import { CHATGPT_HOME_URL } from '../shared/constants.js';

function createMemoryStorage() {
  const store = {};
  return {
    async get(key) {
      return { [key]: store[key] };
    },
    async set(obj) {
      Object.assign(store, obj);
    },
  };
}

test('first selection opens fresh session; subsequent selection on active sidebar reuses chat', async () => {
  const manager = new TabSessionManager(createMemoryStorage());
  await manager.hydrate();

  const first = manager.requestAsk(10, 'pdf:file:///AKTU-2025.pdf', { text: 'Define HTTP?' }, false);
  assert.equal(first.reuseConnectedSession, false);
  assert.equal(first.session.activeChatUrl, CHATGPT_HOME_URL);
  assert.equal(first.session.pendingPrompt.text, 'Define HTTP?');

  const init = manager.onPanelConnected(10);
  assert.equal(init.activeChatUrl, CHATGPT_HOME_URL);
  assert.equal(init.pendingPrompt.text, 'Define HTTP?');

  manager.updateChatUrl(10, 'https://chatgpt.com/c/conv-111');

  // User selects another question in the SAME PDF while sidebar is open
  const second = manager.requestAsk(
    10,
    'pdf:file:///AKTU-2025.pdf',
    { text: 'Define client-server computing.' },
    true
  );
  assert.equal(second.reuseConnectedSession, true);
  assert.equal(second.session.activeChatUrl, 'https://chatgpt.com/c/conv-111');
  assert.equal(second.session.pendingPrompt, null);
});

test('explicit New Chat resets activeChatUrl to home', async () => {
  const manager = new TabSessionManager();
  manager.requestAsk(12, 'https://example.com', { text: 'Q1' }, false);
  manager.onPanelConnected(12);
  manager.updateChatUrl(12, 'https://chatgpt.com/c/conv-222');

  manager.requestNewChat(12);
  assert.equal(manager.getSession(12).activeChatUrl, CHATGPT_HOME_URL);
});

test('different PDFs in different tabs get independent ChatGPT sessions', () => {
  const manager = new TabSessionManager();

  manager.requestAsk(1, 'pdf:file:///AKTU-2025.pdf', { text: 'Q from 2025' }, false);
  manager.onPanelConnected(1);
  manager.updateChatUrl(1, 'https://chatgpt.com/c/session-2025');

  const pdf2 = manager.requestAsk(2, 'pdf:file:///AKTU-2024.pdf', { text: 'Q from 2024' }, false);
  assert.equal(pdf2.reuseConnectedSession, false);
  assert.equal(pdf2.session.activeChatUrl, CHATGPT_HOME_URL);

  assert.equal(manager.getSession(1).activeChatUrl, 'https://chatgpt.com/c/session-2025');
});

test('closing sidebar explicitly disables panel and resets session; tab switch preserves session', () => {
  const manager = new TabSessionManager();
  manager.requestAsk(5, 'pdf:file:///unit1.pdf', { text: 'Q1' }, false);
  manager.onPanelConnected(5);
  manager.updateChatUrl(5, 'https://chatgpt.com/c/unit1-chat');

  // Temporary switch to another tab -> preserves session
  const switchRes = manager.handlePanelDisconnected(5, false);
  assert.equal(switchRes.shouldDisablePanel, false);
  assert.equal(manager.getSession(5).activeChatUrl, 'https://chatgpt.com/c/unit1-chat');

  // Returning to tab -> resumes existing chat URL
  const resume = manager.onPanelConnected(5);
  assert.equal(resume.activeChatUrl, 'https://chatgpt.com/c/unit1-chat');

  // Explicit close (X button while tab is still active) -> disables panel & clears session
  const closeRes = manager.handlePanelDisconnected(5, true);
  assert.equal(closeRes.shouldDisablePanel, true);
  assert.equal(manager.getSession(5), null);
});

test('navigating same tab to another PDF closes/resets old session; closing PDF tab removes session', () => {
  const manager = new TabSessionManager();
  manager.requestAsk(8, 'pdf:file:///paperA.pdf', { text: 'A' }, false);
  manager.onPanelConnected(8);

  // Hash/page scroll in same PDF keeps session
  assert.equal(manager.handleDocumentChanged(8, 'pdf:file:///paperA.pdf'), false);
  assert.ok(manager.getSession(8));

  // Navigating to paperB closes/resets session
  assert.equal(manager.handleDocumentChanged(8, 'pdf:file:///paperB.pdf'), true);
  assert.equal(manager.getSession(8), null);

  // Removing tab cleans up session
  manager.requestAsk(9, 'pdf:file:///paperC.pdf', { text: 'C' }, false);
  assert.equal(manager.removeTab(9), true);
  assert.equal(manager.getSession(9), null);
});
