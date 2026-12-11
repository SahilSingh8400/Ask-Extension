import test from 'node:test';
import assert from 'node:assert/strict';

import { MSG } from '../shared/constants.js';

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
    menuUpdates: [],
    actionIcons: [],
    actionTitles: [],
  };

  const sessionStore = {};
  const syncStore = {};
  const tabsState = new Map();
  const menuItems = new Map();
  const duplicateErrors = [];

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
    action: {
      setIcon(opts, cb) {
        calls.actionIcons.push(opts);
        cb?.();
      },
      setTitle(opts) {
        calls.actionTitles.push(opts);
      },
    },
    contextMenus: {
      removeAll(cb) {
        setTimeout(() => {
          menuItems.clear();
          chromeMock.runtime.lastError = null;
          cb?.();
        }, 5);
      },
      create(opts, cb) {
        setTimeout(() => {
          if (menuItems.has(opts.id)) {
            const err = { message: `Cannot create item with duplicate id ${opts.id}` };
            duplicateErrors.push(err.message);
            chromeMock.runtime.lastError = err;
          } else {
            menuItems.set(opts.id, opts);
            chromeMock.runtime.lastError = null;
          }
          cb?.();
        }, 5);
      },
      update(id, props, cb) {
        setTimeout(() => {
          if (!menuItems.has(id)) {
            chromeMock.runtime.lastError = { message: `Cannot find menu item with id ${id}` };
          } else {
            menuItems.set(id, { ...menuItems.get(id), ...props });
            calls.menuUpdates.push({ id, props });
            chromeMock.runtime.lastError = null;
          }
          cb?.();
        }, 5);
      },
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
      async query() {
        return Array.from(tabsState.values());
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

  return { chromeMock, listeners, calls, tabsState, syncStore, duplicateErrors };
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

test('background.js opens sidePanel synchronously, supports PDF toggle + multi-AI, and resets on new PDF', async () => {
  const { chromeMock, listeners, calls, tabsState, duplicateErrors } = createChromeMock({
    fileSchemeAllowed: true,
  });
  globalThis.chrome = chromeMock;

  await import(`../background.js?test=${Date.now()}`);
  tabsState.set(77, { id: 77, active: false, url: 'file:///C:/already-open.pdf' });
  for (const fn of listeners.onInstalled) fn();
  for (const fn of listeners.onStartup) fn();
  await tick(80);
  assert.deepEqual(duplicateErrors, [], 'serialized context menu setup must never create duplicate ids');
  assert.ok(
    calls.tabsUpdate.some(
      (u) =>
        u.tabId === 77 &&
        u.props.url ===
          'chrome-extension://testext123/pdf-viewer/viewer.html?file=file%3A%2F%2F%2FC%3A%2Falready-open.pdf'
    ),
    'already-open local PDF tabs should switch to Enhanced PDF viewer on install/reload'
  );

  const tabId = 42;
  const pdf1Raw = 'file:///C:/doc1.pdf';
  const pdf1Viewer =
    'chrome-extension://testext123/pdf-viewer/viewer.html?file=file%3A%2F%2F%2FC%3A%2Fdoc1.pdf';

  // Navigating to a PDF redirects into pdf-viewer when interceptPdf=true
  for (const fn of listeners.onBeforeNavigate) {
    fn({ frameId: 0, tabId, url: pdf1Raw });
  }
  await tick();
  assert.ok(calls.tabsUpdate.some((u) => u.tabId === tabId && u.props.url === pdf1Viewer));
  tabsState.set(tabId, { id: tabId, active: true, url: pdf1Viewer, title: 'doc1.pdf' });

  // 1. User clicks Ask inside PDF viewer
  for (const fn of listeners.onMessage) {
    fn(
      { type: MSG.ASK_AI, text: 'Define HTTP?', pageUrl: pdf1Viewer, pageTitle: 'doc1.pdf' },
      { tab: { id: tabId, url: pdf1Viewer, title: 'doc1.pdf' } },
      () => {}
    );
  }
  assert.equal(calls.openPanel.length, 1, 'sidePanel.open must run synchronously');
  assert.deepEqual(calls.openPanel[0], { tabId });
  await tick();

  const port = createFakePort(`sidepanel:${tabId}`);
  for (const fn of listeners.onConnect) fn(port);
  await tick();

  assert.equal(port.sent[0].type, MSG.INIT_SESSION);
  assert.equal(port.sent[0].providerId, 'chatgpt');
  assert.equal(port.sent[0].activeChatUrl, 'https://chatgpt.com/');
  assert.equal(port.sent[0].pendingPrompt.text, 'Define HTTP?');

  port.triggerMessage({ type: MSG.AI_URL_CHANGED, url: 'https://chatgpt.com/c/conv-abc' });
  await tick();

  // 2. Second Ask on same PDF reuses open ChatGPT chat
  for (const fn of listeners.onMessage) {
    fn(
      { type: MSG.ASK_AI, text: 'Define TCP.', pageUrl: pdf1Viewer },
      { tab: { id: tabId, url: pdf1Viewer } },
      () => {}
    );
  }
  await tick();
  assert.equal(port.sent[1].type, MSG.INJECT_PROMPT);
  assert.equal(port.sent[1].payload.text, 'Define TCP.');

  // 3. Switch provider to Gemini and toggle interceptPdf OFF on active PDF tab -> switches to native PDF
  let updateResp = null;
  for (const fn of listeners.onMessage) {
    fn(
      {
        type: MSG.UPDATE_SETTINGS,
        patch: { provider: 'gemini', interceptPdf: false },
        activeTabId: tabId,
      },
      {},
      (resp) => {
        updateResp = resp;
      }
    );
  }
  await tick(50);
  assert.equal(updateResp.settings.provider, 'gemini');
  assert.equal(updateResp.settings.interceptPdf, false);
  assert.ok(calls.menuUpdates.some((m) => m.props.title.includes('Ask Gemini')));
  assert.ok(
    calls.actionIcons.some((a) => a.path?.[32] === 'icons/gemini/icon32.png'),
    'switching AI provider must update the toolbar action icon'
  );
  assert.ok(
    calls.actionTitles.some((a) => a.title === 'Ask Gemini Sidebar'),
    'switching AI provider must update the toolbar action title'
  );
  assert.ok(
    calls.tabsUpdate.some((u) => u.tabId === tabId && u.props.url === `${pdf1Raw}#ask-ai-native`)
  );
  assert.equal(port.sent[2].type, MSG.INIT_SESSION);
  assert.equal(port.sent[2].providerId, 'gemini');
  assert.equal(port.sent[2].activeChatUrl, 'https://gemini.google.com/app');

  // 4. Navigating tab to a different PDF disables sidebar & clears old session
  const pdf2 = 'file:///C:/doc2.pdf';
  for (const fn of listeners.onUpdated) {
    fn(tabId, { url: pdf2 }, { id: tabId, url: pdf2 });
  }
  await tick();
  assert.ok(calls.setOptions.some((o) => o.tabId === tabId && o.enabled === false));
});
