import {
  CHATGPT_HOME_URL,
  CONTEXT_MENU_ID,
  DEFAULT_SETTINGS,
  MSG,
  NATIVE_PDF_BYPASS_HASH,
  SIDEPANEL_PATH,
} from './shared/constants.js';
import { TabSessionManager } from './shared/session-manager.js';
import {
  buildPdfViewerUrl,
  formatPromptText,
  isPdfContentType,
  isPdfUrl,
  isSupportedDocumentUrl,
  normalizeDocumentKey,
} from './shared/url-utils.js';

const EXTENSION_ORIGIN = chrome.runtime.getURL('').replace(/\/$/, '');

const sessionManager = new TabSessionManager(chrome.storage.session);
const sidePanelPorts = new Map(); // tabId -> chrome.runtime.Port
const bypassPdfTabs = new Map(); // tabId -> expiryTimestamp
const pendingDisconnectTimers = new Map(); // tabId -> timeoutId
const recentPdfRedirects = new Map(); // tabId -> { url, at }

let cachedSettings = { ...DEFAULT_SETTINGS };
let cachedFileSchemeAllowed = false;
let initPromise = null;

function ensureInitialized() {
  if (initPromise) return initPromise;
  initPromise = (async () => {
    try {
      const [stored] = await Promise.all([
        chrome.storage.sync.get(DEFAULT_SETTINGS),
        sessionManager.hydrate(),
        refreshFileSchemeAccess(),
      ]);
      cachedSettings = { ...DEFAULT_SETTINGS, ...stored };
    } catch (err) {
      console.warn('[AskChatGPT] Initialization warning:', err);
    }
  })();
  return initPromise;
}

function refreshFileSchemeAccess() {
  return new Promise((resolve) => {
    try {
      chrome.extension.isAllowedFileSchemeAccess((allowed) => {
        cachedFileSchemeAllowed = Boolean(allowed);
        resolve(cachedFileSchemeAllowed);
      });
    } catch {
      cachedFileSchemeAllowed = false;
      resolve(false);
    }
  });
}

function setupContextMenu() {
  chrome.contextMenus.removeAll(() => {
    void chrome.runtime.lastError;
    chrome.contextMenus.create({
      id: CONTEXT_MENU_ID,
      title: 'Ask ChatGPT: "%s"',
      contexts: ['selection'],
    });
  });
}

async function configureGlobalSidePanelDisabled() {
  try {
    await chrome.sidePanel.setOptions({ enabled: false });
    await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false });
  } catch (err) {
    console.warn('[AskChatGPT] Global sidePanel config warning:', err);
  }
}

/**
 * Opens the per-tab side panel SYNCHRONOUSLY inside the user-gesture call stack.
 * Do NOT await anything before calling this function.
 */
function openSidePanelSynchronously(tabId) {
  chrome.sidePanel.setOptions({
    tabId,
    path: `${SIDEPANEL_PATH}?tabId=${tabId}`,
    enabled: true,
  });
  chrome.sidePanel.open({ tabId }).catch((err) => {
    console.warn('[AskChatGPT] chrome.sidePanel.open failed:', err);
  });
}

function disableSidePanelForTab(tabId) {
  chrome.sidePanel
    .setOptions({
      tabId,
      enabled: false,
    })
    .catch(() => {});
}

async function processAskRequest(tabId, rawUrl, selectedText, pageTitle = '') {
  await ensureInitialized();

  const promptText = formatPromptText(selectedText, cachedSettings.promptPrefix);
  if (!promptText) return;

  const docKey = normalizeDocumentKey(rawUrl, EXTENSION_ORIGIN);
  const existingPort = sidePanelPorts.get(tabId) || null;
  const payload = {
    text: promptText,
    autoSend: cachedSettings.autoSend !== false,
    pageTitle,
    pageUrl: rawUrl || '',
    createdAt: Date.now(),
  };

  const { reuseConnectedSession } = sessionManager.requestAsk(
    tabId,
    docKey,
    payload,
    Boolean(existingPort)
  );

  if (existingPort) {
    try {
      existingPort.postMessage({
        type: reuseConnectedSession ? MSG.INJECT_PROMPT : MSG.INIT_SESSION,
        forceReload: !reuseConnectedSession,
        activeChatUrl: sessionManager.getSession(tabId)?.activeChatUrl || CHATGPT_HOME_URL,
        pendingPrompt: reuseConnectedSession ? null : payload,
        payload: reuseConnectedSession ? payload : null,
      });
    } catch {
      sidePanelPorts.delete(tabId);
      const session = sessionManager.getSession(tabId);
      if (session) {
        session.pendingPrompt = payload;
        void sessionManager.persist();
      }
    }
  }
}

function isTabBypassedForNativePdf(tabId) {
  const expiry = bypassPdfTabs.get(tabId);
  if (!expiry) return false;
  if (Date.now() > expiry) {
    bypassPdfTabs.delete(tabId);
    return false;
  }
  return true;
}

function maybeRedirectToPdfViewer(tabId, url) {
  if (!cachedSettings.interceptPdf) return;
  if (isTabBypassedForNativePdf(tabId)) return;
  if (!isPdfUrl(url, EXTENSION_ORIGIN)) return;
  if (url.startsWith('file://') && !cachedFileSchemeAllowed) return;

  const viewerUrl = buildPdfViewerUrl(EXTENSION_ORIGIN, url);
  const recent = recentPdfRedirects.get(tabId);
  if (recent && recent.url === viewerUrl && Date.now() - recent.at < 2000) {
    return;
  }
  recentPdfRedirects.set(tabId, { url: viewerUrl, at: Date.now() });
  chrome.tabs.update(tabId, { url: viewerUrl }).catch(() => {});
}

// Kick off hydration immediately on SW startup
void ensureInitialized();

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== 'sync') return;
  for (const [key, change] of Object.entries(changes)) {
    if (key in DEFAULT_SETTINGS) {
      cachedSettings[key] = change.newValue;
    }
  }
});

chrome.runtime.onInstalled.addListener(() => {
  setupContextMenu();
  void configureGlobalSidePanelDisabled();
  void ensureInitialized();
});

chrome.runtime.onStartup.addListener(() => {
  setupContextMenu();
  void configureGlobalSidePanelDisabled();
  void ensureInitialized();
});

// Context menu fallback (works everywhere including Chrome's native PDF viewer)
chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== CONTEXT_MENU_ID) return;
  if (!tab || typeof tab.id !== 'number') return;
  if (!info.selectionText || !info.selectionText.trim()) return;

  openSidePanelSynchronously(tab.id);
  void processAskRequest(tab.id, tab.url || info.pageUrl || '', info.selectionText, tab.title || '');
});

// Keyboard shortcut fallback (Alt+G / Command+Shift+Y)
chrome.commands.onCommand.addListener((command, tab) => {
  if (command !== 'ask-chatgpt-selection') return;
  if (!tab || typeof tab.id !== 'number') return;

  openSidePanelSynchronously(tab.id);

  chrome.tabs.sendMessage(tab.id, { type: MSG.GET_SELECTION_FOR_COMMAND }, (resp) => {
    void chrome.runtime.lastError;
    if (resp && resp.text) {
      void processAskRequest(tab.id, tab.url || '', resp.text, tab.title || '');
    }
  });
});

// Side panel port connection per tab
chrome.runtime.onConnect.addListener((port) => {
  if (!port.name || !port.name.startsWith('sidepanel:')) return;
  const tabId = Number(port.name.slice('sidepanel:'.length));
  if (!Number.isInteger(tabId)) return;

  const pendingTimer = pendingDisconnectTimers.get(tabId);
  if (pendingTimer) {
    clearTimeout(pendingTimer);
    pendingDisconnectTimers.delete(tabId);
  }

  sidePanelPorts.set(tabId, port);

  (async () => {
    await ensureInitialized();
    if (sidePanelPorts.get(tabId) !== port) return;
    const { activeChatUrl, pendingPrompt } = sessionManager.onPanelConnected(tabId);
    try {
      port.postMessage({
        type: MSG.INIT_SESSION,
        activeChatUrl,
        pendingPrompt,
      });
    } catch {
      // Port closed immediately
    }
  })();

  port.onMessage.addListener((msg) => {
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === MSG.CHATGPT_URL_CHANGED && typeof msg.url === 'string') {
      sessionManager.updateChatUrl(tabId, msg.url);
    } else if (msg.type === MSG.NEW_CHAT_REQUESTED) {
      sessionManager.requestNewChat(tabId);
    }
  });

  port.onDisconnect.addListener(() => {
    if (sidePanelPorts.get(tabId) === port) {
      sidePanelPorts.delete(tabId);
    }

    // Distinguish explicit close (X button on active tab) vs temporary tab switch
    const timer = setTimeout(async () => {
      pendingDisconnectTimers.delete(tabId);
      await ensureInitialized();
      if (sidePanelPorts.has(tabId)) return;

      let tabStillActiveOnWindow = true;
      try {
        const tab = await chrome.tabs.get(tabId);
        tabStillActiveOnWindow = Boolean(tab?.active);
      } catch {
        // Tab no longer exists
        tabStillActiveOnWindow = true;
      }

      const { shouldDisablePanel } = sessionManager.handlePanelDisconnected(
        tabId,
        tabStillActiveOnWindow
      );
      if (shouldDisablePanel) {
        disableSidePanelForTab(tabId);
      }
    }, 150);

    pendingDisconnectTimers.set(tabId, timer);
  });
});

// Messages from content scripts, PDF viewer, and popup
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || typeof message !== 'object') return false;

  if (message.type === MSG.ASK_CHATGPT) {
    const tabId = sender.tab?.id ?? message.tabId;
    if (typeof tabId !== 'number') {
      sendResponse({ ok: false, error: 'Missing tabId' });
      return false;
    }

    // MUST stay synchronous so Chromium preserves the user gesture token
    if (!message.skipOpen) {
      openSidePanelSynchronously(tabId);
    }
    const sourceUrl = sender.tab?.url || message.pageUrl || '';
    const sourceTitle = sender.tab?.title || message.pageTitle || '';
    void processAskRequest(tabId, sourceUrl, message.text, sourceTitle);

    sendResponse({ ok: true });
    return false;
  }

  if (message.type === MSG.OPEN_PANEL_EMPTY) {
    const tabId = message.tabId ?? sender.tab?.id;
    if (typeof tabId === 'number') {
      openSidePanelSynchronously(tabId);
      sendResponse({ ok: true });
    } else {
      sendResponse({ ok: false });
    }
    return false;
  }

  if (message.type === MSG.OPEN_NATIVE_PDF) {
    const tabId = sender.tab?.id ?? message.tabId;
    const targetUrl = message.url;
    if (typeof tabId === 'number' && typeof targetUrl === 'string') {
      bypassPdfTabs.set(tabId, Date.now() + 15000);
      const nativeUrl = targetUrl.includes('#')
        ? targetUrl
        : `${targetUrl}${NATIVE_PDF_BYPASS_HASH}`;
      chrome.tabs.update(tabId, { url: nativeUrl }).catch(() => {});
      sendResponse({ ok: true });
      return false;
    }
    sendResponse({ ok: false });
    return false;
  }

  if (message.type === MSG.GET_SETTINGS) {
    ensureInitialized().then(async () => {
      const fileAccess = await refreshFileSchemeAccess();
      sendResponse({
        settings: cachedSettings,
        fileSchemeAllowed: fileAccess,
      });
    });
    return true;
  }

  if (message.type === MSG.UPDATE_SETTINGS) {
    const next = { ...cachedSettings, ...(message.patch || {}) };
    cachedSettings = next;
    chrome.storage.sync.set(next).then(() => {
      sendResponse({ ok: true, settings: cachedSettings });
    });
    return true;
  }

  if (message.type === MSG.GET_STATUS) {
    ensureInitialized().then(async () => {
      const fileAccess = await refreshFileSchemeAccess();
      const tabId = message.tabId;
      const tab = typeof tabId === 'number' ? await chrome.tabs.get(tabId).catch(() => null) : null;
      sendResponse({
        settings: cachedSettings,
        fileSchemeAllowed: fileAccess,
        isSupportedPage: isSupportedDocumentUrl(tab?.url || '', EXTENSION_ORIGIN),
        hasActiveSession: typeof tabId === 'number' ? Boolean(sessionManager.getSession(tabId)) : false,
      });
    });
    return true;
  }

  return false;
});

// Intercept PDF URLs (.pdf) so text selection shows the floating Ask ChatGPT popup
chrome.webNavigation.onBeforeNavigate.addListener((details) => {
  if (details.frameId !== 0) return;
  void ensureInitialized().then(() => {
    maybeRedirectToPdfViewer(details.tabId, details.url);
  });
});

// Catch inline PDFs whose URLs lack a .pdf extension (e.g. /pdf/2401.00001)
chrome.webRequest.onHeadersReceived.addListener(
  (details) => {
    if (details.tabId < 0 || details.type !== 'main_frame') return;
    if (!cachedSettings.interceptPdf) return;
    if (details.statusCode < 200 || details.statusCode >= 300) return;
    if (isTabBypassedForNativePdf(details.tabId)) return;
    if (!isPdfContentType(details.responseHeaders)) return;
    if (details.url.startsWith(EXTENSION_ORIGIN)) return;

    const viewerUrl = buildPdfViewerUrl(EXTENSION_ORIGIN, details.url);
    const recent = recentPdfRedirects.get(details.tabId);
    if (recent && recent.url === viewerUrl && Date.now() - recent.at < 2000) {
      return;
    }
    recentPdfRedirects.set(details.tabId, { url: viewerUrl, at: Date.now() });
    chrome.tabs.update(details.tabId, { url: viewerUrl }).catch(() => {});
  },
  { urls: ['http://*/*', 'https://*/*'], types: ['main_frame'] },
  ['responseHeaders']
);

// Close sidebar & reset session when navigating to a different PDF or webpage in the same tab
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (!changeInfo.url) return;

  if (cachedSettings.interceptPdf && isPdfUrl(changeInfo.url, EXTENSION_ORIGIN)) {
    void ensureInitialized().then(() => {
      maybeRedirectToPdfViewer(tabId, changeInfo.url);
    });
  }

  const newDocKey = normalizeDocumentKey(changeInfo.url, EXTENSION_ORIGIN);
  void ensureInitialized().then(() => {
    const changed = sessionManager.handleDocumentChanged(tabId, newDocKey);
    if (changed) {
      disableSidePanelForTab(tabId);
      const port = sidePanelPorts.get(tabId);
      if (port) {
        try {
          port.disconnect();
        } catch {}
        sidePanelPorts.delete(tabId);
      }
    }
  });
});

// Clean up session when tab/PDF is closed
chrome.tabs.onRemoved.addListener((tabId) => {
  bypassPdfTabs.delete(tabId);
  recentPdfRedirects.delete(tabId);
  const timer = pendingDisconnectTimers.get(tabId);
  if (timer) {
    clearTimeout(timer);
    pendingDisconnectTimers.delete(tabId);
  }
  const port = sidePanelPorts.get(tabId);
  if (port) {
    sidePanelPorts.delete(tabId);
  }
  void ensureInitialized().then(() => {
    sessionManager.removeTab(tabId);
  });
});
