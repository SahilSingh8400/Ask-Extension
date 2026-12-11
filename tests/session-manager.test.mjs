import test from 'node:test';
import assert from 'node:assert/strict';

import { TabSessionManager } from '../shared/session-manager.js';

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

  const first = manager.requestAsk(
    10,
    'file:///AKTU-2025.pdf',
    'chatgpt',
    { text: 'Define HTTP?' },
    false
  );
  assert.equal(first.reuseConnectedSession, false);
  assert.equal(first.session.providerId, 'chatgpt');
  assert.equal(first.session.activeChatUrl, 'https://chatgpt.com/');
  assert.equal(first.session.pendingPrompt.text, 'Define HTTP?');

  const init = manager.onPanelConnected(10, 'chatgpt');
  assert.equal(init.activeChatUrl, 'https://chatgpt.com/');
  assert.equal(init.pendingPrompt.text, 'Define HTTP?');

  manager.updateChatUrl(10, 'https://chatgpt.com/c/conv-111');

  const second = manager.requestAsk(
    10,
    'file:///AKTU-2025.pdf',
    'chatgpt',
    { text: 'Define client-server computing.' },
    true
  );
  assert.equal(second.reuseConnectedSession, true);
  assert.equal(second.session.activeChatUrl, 'https://chatgpt.com/c/conv-111');
  assert.equal(second.session.pendingPrompt, null);
});

test('switching AI provider starts a fresh session for the newly chosen provider', () => {
  const manager = new TabSessionManager();
  manager.requestAsk(10, 'https://example.com', 'chatgpt', { text: 'Q1' }, false);
  manager.onPanelConnected(10, 'chatgpt');
  manager.updateChatUrl(10, 'https://chatgpt.com/c/conv-111');

  const switched = manager.requestAsk(
    10,
    'https://example.com',
    'gemini',
    { text: 'Q2 in Gemini' },
    true
  );
  assert.equal(switched.reuseConnectedSession, false);
  assert.equal(switched.session.providerId, 'gemini');
  assert.equal(switched.session.activeChatUrl, 'https://gemini.google.com/app');

  manager.switchProvider(10, 'claude');
  assert.equal(manager.getSession(10).providerId, 'claude');
  assert.equal(manager.getSession(10).activeChatUrl, 'https://claude.ai/new');
});

test('explicit New Chat resets activeChatUrl to current provider home', () => {
  const manager = new TabSessionManager();
  manager.requestAsk(12, 'https://example.com', 'kimi', { text: 'Q1' }, false);
  manager.onPanelConnected(12, 'kimi');
  manager.updateChatUrl(12, 'https://www.kimi.ai/chat/conv-222');

  manager.requestNewChat(12);
  assert.equal(manager.getSession(12).activeChatUrl, 'https://www.kimi.ai/');
});

test('different PDFs in different tabs get independent sessions', () => {
  const manager = new TabSessionManager();

  manager.requestAsk(1, 'file:///AKTU-2025.pdf', 'chatgpt', { text: 'Q from 2025' }, false);
  manager.onPanelConnected(1, 'chatgpt');
  manager.updateChatUrl(1, 'https://chatgpt.com/c/session-2025');

  const pdf2 = manager.requestAsk(2, 'file:///AKTU-2024.pdf', 'chatgpt', { text: 'Q from 2024' }, false);
  assert.equal(pdf2.reuseConnectedSession, false);
  assert.equal(pdf2.session.activeChatUrl, 'https://chatgpt.com/');

  assert.equal(manager.getSession(1).activeChatUrl, 'https://chatgpt.com/c/session-2025');
});

test('closing sidebar explicitly disables panel and resets session; tab switch preserves session', () => {
  const manager = new TabSessionManager();
  manager.requestAsk(5, 'file:///unit1.pdf', 'claude', { text: 'Q1' }, false);
  manager.onPanelConnected(5, 'claude');
  manager.updateChatUrl(5, 'https://claude.ai/chat/unit1-chat');

  const switchRes = manager.handlePanelDisconnected(5, false);
  assert.equal(switchRes.shouldDisablePanel, false);
  assert.equal(manager.getSession(5).activeChatUrl, 'https://claude.ai/chat/unit1-chat');

  const resume = manager.onPanelConnected(5, 'claude');
  assert.equal(resume.activeChatUrl, 'https://claude.ai/chat/unit1-chat');

  const closeRes = manager.handlePanelDisconnected(5, true);
  assert.equal(closeRes.shouldDisablePanel, true);
  assert.equal(manager.getSession(5), null);
});

test('navigating same tab to another PDF closes/resets old session; closing PDF tab removes session', () => {
  const manager = new TabSessionManager();
  manager.requestAsk(8, 'file:///paperA.pdf', 'gemini', { text: 'A' }, false);
  manager.onPanelConnected(8, 'gemini');

  assert.equal(manager.handleDocumentChanged(8, 'file:///paperA.pdf'), false);
  assert.ok(manager.getSession(8));

  assert.equal(manager.handleDocumentChanged(8, 'file:///paperB.pdf'), true);
  assert.equal(manager.getSession(8), null);

  manager.requestAsk(9, 'file:///paperC.pdf', 'gemini', { text: 'C' }, false);
  assert.equal(manager.removeTab(9), true);
  assert.equal(manager.getSession(9), null);
});
