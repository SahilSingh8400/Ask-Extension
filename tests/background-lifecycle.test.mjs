import test from 'node:test';
import assert from 'node:assert/strict';

import { CHATGPT_HOME_URL, MSG } from '../shared/constants.js';

function createChromeMock({ fileSchemeAllowed = true } = {}) {
  const listeners = {
    onInstalled: [],
    onStartup: [],
    onMessage: [],
    onConnect: [],
    onBeforeNavigate: [],
    onHeadersReceived: [],
    onUpdated: [],
    onRemoved: [],
    onStorageChanged: [],
    onMenuClicked: [],
    onCommand: [],
  };

  const calls = {
    setOptions: [],
    openPanel: [],
    tabsUpdate: [],
  };

  const sessionStore = {};
  const syncStore = {};
  const tabsState = new Map();

  const chromeMock = {
    runtime: {
      getURL(p = '') {
        return `chrome-extension://testext123/${p}`;
      },
      onInstalled: { addListener: (fn) => listeners.onInstalled.push(fn) },
      onStartup: { addListener: (fn) => listeners.onStartup.push(fn) },
      onMessage: { addListener: (fn) => listeners.onMessage.push(fn) },
      onConnect: { addListener: (fn) => listeners.onConnect.push(fn) },
      lastError: null,
    },
    extension: {
      isAllowedFileSchemeAccess(cb) {
        queueMicrotask(() => cb(fileSchemeAllowed));
      },
    },
    storage: {
      sync: {
        async get(defaults) {
          return { ...defaults, ...syncStore };
        },
        async set(obj) {
          Object.assign(syncStore, obj);
        },
      },
      session: {
        async get(key) {
          return { [key]: sessionStore[key] };
        },
        async set(obj) {
          Object.assign(sessionStore, obj);
        },
      },
      onChanged: { addListener: (fn) => listeners.onStorageChanged.push(fn) },
    },
    sidePanel: {
      async setOptions(opts) {
        calls.setOptions.push(opts);
      },
      async setPanelBehavior() {},
      async open(opts) {
        calls.openPanel.push(opts);
      },
    },
    contextMenus: {
      removeAll(cb) {
        cb?.();
      },
      create() {},
      onClicked: { addListener: (fn) => listeners.onMenuClicked.push(fn) },
    },
    commands: {
      onCommand: { addListener: (fn) => listeners.onCommand.push(fn) },
    },
    webNavigation: {
      onBeforeNavigate: { addListener: (fn) => listeners.onBeforeNavigate.push(fn) },
    },
    webRequest: {
      onHeadersReceived: { addListener: (fn) => listeners.onHeadersReceived.push(fn) },
    },
    tabs: {
      async get(tabId) {
        const t = tabsState.get(tabId);
        if (!t) throw new Error('No tab');
        return t;
      },
      async update(tabId, props) {
        calls.tabsUpdate.push({ tabId, props });
        const cur = tabsState.get(tabId) || { id: tabId, active: true };
        tabsState.set(tabId, { ...cur, ...props });
      },
      sendMessage() {},
      onUpdated: { addListener: (fn) => listeners.onUpdated.push(fn) },
      onRemoved: { addListener: (fn) => listeners.onRemoved.push(fn) },
    },
  };

  return { chromeMock, listeners, calls, tabsState };
}

function createFakePort(name) {
  const sent = [];
  const msgListeners = [];
  const disconnectListeners = [];
  return {
    name,
    sent,
    postMessage(msg) {
      sent.push(msg);
    },
    disconnect() {
      for (const fn of disconnectListeners) fn();
    },
    triggerMessage(msg) {
      for (const fn of msgListeners) fn(msg);
    },
    onMessage: { addListener: (fn) => msgListeners.push(fn) },
    onDisconnect: { addListener: (fn) => disconnectListeners.push(fn) },
  };
}

const tick = (ms = 25) => new Promise((r) => setTimeout(r, ms));

test('background.js opens sidePanel synchronously, reuses active session, and resets on new PDF', async () => {
  const { chromeMock, listeners, calls, tabsState } = createChromeMock({ fileSchemeAllowed: true });
  globalThis.chrome = chromeMock;

  await import(`../background.js?test=${Date.now()}`);
  await tick();

  const tabId = 42;
  const pdf1 = 'chrome-extension://testext123/pdf-viewer/viewer.html?file=file%3A%2F%2F%2FC%3A%2Fdoc1.pdf';
  tabsState.set(tabId, { id: tabId, active: true, url: pdf1, title: 'doc1.pdf' });

  // 1. User clicks Ask ChatGPT on PDF 1 -> sidePanel.open MUST be called synchronously in same tick
  for (const fn of listeners.onMessage) {
    fn(
      { type: MSG.ASK_CHATGPT, text: 'Define HTTP?', pageUrl: pdf1, pageTitle: 'doc1.pdf' },
      { tab: { id: tabId, url: pdf1, title: 'doc1.pdf' } },
      () => {}
    );
  }
  assert.equal(calls.openPanel.length, 1, 'sidePanel.open must run synchronously without awaiting');
  assert.deepEqual(calls.openPanel[0], { tabId });
  await tick();

  // 2. Side panel connects -> receives INIT_SESSION with fresh ChatGPT URL and queued prompt
  const port = createFakePort(`sidepanel:${tabId}`);
  for (const fn of listeners.onConnect) fn(port);
  await tick();

  assert.equal(port.sent.length, 1);
  assert.equal(port.sent[0].type, MSG.INIT_SESSION);
  assert.equal(port.sent[0].activeChatUrl, CHATGPT_HOME_URL);
  assert.equal(port.sent[0].pendingPrompt.text, 'Define HTTP?');

  // ChatGPT advances to conversation URL
  port.triggerMessage({ type: MSG.CHATGPT_URL_CHANGED, url: 'https://chatgpt.com/c/conv-abc' });
  await tick();

  // 3. User asks a second question while sidebar is still open -> injects straight into same chat
  for (const fn of listeners.onMessage) {
    fn(
      { type: MSG.ASK_CHATGPT, text: 'Define client-server computing.', pageUrl: pdf1 },
      { tab: { id: tabId, url: pdf1 } },
      () => {}
    );
  }
  await tick();
  assert.equal(port.sent.length, 2);
  assert.equal(port.sent[1].type, MSG.INJECT_PROMPT);
  assert.equal(port.sent[1].payload.text, 'Define client-server computing.');

  // 4. User navigates tab to a different PDF -> disables sidebar & clears old session
  const pdf2 = 'file:///C:/doc2.pdf';
  for (const fn of listeners.onBeforeNavigate) {
    fn({ frameId: 0, tabId, url: pdf2 });
  }
  await tick();
  assert.ok(
    calls.tabsUpdate.some(
      (u) =>
        u.tabId === tabId &&
        u.props.url === 'chrome-extension://testext123/pdf-viewer/viewer.html?file=file%3A%2F%2F%2FC%3A%2Fdoc2.pdf'
    )
  );

  for (const fn of listeners.onUpdated) {
    fn(tabId, { url: pdf2 }, { id: tabId, url: pdf2 });
  }
  await tick();
  assert.ok(
    calls.setOptions.some((o) => o.tabId === tabId && o.enabled === false),
    'navigating to a different PDF should disable the old side panel'
  );
});
