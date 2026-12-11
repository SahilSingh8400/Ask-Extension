import {
  CONTEXT_MENU_ID,
  DEFAULT_SETTINGS,
  MSG,
  NATIVE_PDF_BYPASS_HASH,
  SIDEPANEL_PATH,
} from './shared/constants.js';
import { getProvider, getProviderIconPaths } from './shared/providers.js';
import { TabSessionManager } from './shared/session-manager.js';
import {
  buildPdfViewerUrl,
  extractPdfSourceUrl,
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
let menuQueue = Promise.resolve();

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
      void applyActionBranding(cachedSettings.provider);
      void enqueueContextMenuSync(cachedSettings.provider);
    } catch (err) {
      console.warn('[AskAI] Initialization warning:', err);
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

function getProviderMeta(providerId = cachedSettings.provider) {
  const p = getProvider(providerId);
  return {
    id: p.id,
    name: p.name,
    accent: p.accent,
    homeUrl: p.homeUrl,
    tagline: p.tagline,
    iconPaths: getProviderIconPaths(p.id),
    iconSvg: p.iconSvg,
  };
}

function applyActionBranding(providerId = cachedSettings.provider) {
  const p = getProvider(providerId);
  const paths = getProviderIconPaths(p.id);
  try {
    chrome.action?.setIcon?.({ path: paths }, () => {
      void chrome.runtime.lastError;
    });
    chrome.action?.setTitle?.({ title: `Ask ${p.name} Sidebar` });
  } catch {}
}

function enqueueContextMenuSync(providerId = cachedSettings.provider) {
  const title = `Ask ${getProvider(providerId).name}: "%s"`;
  menuQueue = menuQueue
    .then(
      () =>
        new Promise((resolve) => {
          chrome.contextMenus.update(CONTEXT_MENU_ID, { title }, () => {
            if (!chrome.runtime.lastError) {
              resolve();
              return;
            }
            chrome.contextMenus.removeAll(() => {
              void chrome.runtime.lastError;
              chrome.contextMenus.create(
                {
                  id: CONTEXT_MENU_ID,
                  title,
                  contexts: ['selection'],
                },
                () => {
                  void chrome.runtime.lastError;
                  resolve();
                }
              );
            });
          });
        })
    )
    .catch(() => {});
  return menuQueue;
}

async function configureGlobalSidePanelDisabled() {
  try {
    await chrome.sidePanel.setOptions({ enabled: false });
    await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false });
  } catch (err) {
    console.warn('[AskAI] Global sidePanel config warning:', err);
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
    console.warn('[AskAI] chrome.sidePanel.open failed:', err);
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

  const provider = getProvider(cachedSettings.provider);
  const docKey = normalizeDocumentKey(rawUrl, EXTENSION_ORIGIN);
  const existingPort = sidePanelPorts.get(tabId) || null;
  const payload = {
    text: promptText,
    autoSend: cachedSettings.autoSend !== false,
    pageTitle,
    pageUrl: rawUrl || '',
    createdAt: Date.now(),
  };

  const { session, reuseConnectedSession } = sessionManager.requestAsk(
    tabId,
    docKey,
    provider.id,
    payload,
    Boolean(existingPort)
  );

  if (existingPort) {
    try {
      existingPort.postMessage({
        type: reuseConnectedSession ? MSG.INJECT_PROMPT : MSG.INIT_SESSION,
        forceReload: !reuseConnectedSession,
        providerId: session.providerId,
        activeChatUrl: session.activeChatUrl || provider.homeUrl,
        pendingPrompt: reuseConnectedSession ? null : payload,
        payload: reuseConnectedSession ? payload : null,
      });
    } catch {
      sidePanelPorts.delete(tabId);
      const current = sessionManager.getSession(tabId);
      if (current) {
        current.pendingPrompt = payload;
        void sessionManager.persist();
      }
    }
  }
}

function notifyPortsOfProviderChange(newProviderId) {
  const provider = getProvider(newProviderId);
  for (const [tabId, port] of sidePanelPorts.entries()) {
    const updated = sessionManager.switchProvider(tabId, provider.id);
    if (!updated) continue;
    try {
      port.postMessage({
        type: MSG.INIT_SESSION,
        forceReload: true,
        providerId: updated.providerId,
        activeChatUrl: updated.activeChatUrl,
        pendingPrompt: null,
      });
    } catch {
      sidePanelPorts.delete(tabId);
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

function redirectTabToPdfViewer(tabId, pdfUrl) {
  const viewerUrl = buildPdfViewerUrl(EXTENSION_ORIGIN, pdfUrl);
  const recent = recentPdfRedirects.get(tabId);
  if (recent && recent.url === viewerUrl && Date.now() - recent.at < 2000) {
    return;
  }
  recentPdfRedirects.set(tabId, { url: viewerUrl, at: Date.now() });
  chrome.tabs.update(tabId, { url: viewerUrl }).catch(() => {});
}

async function maybeRedirectToPdfViewer(tabId, url) {
  if (!cachedSettings.interceptPdf) return;
  if (isTabBypassedForNativePdf(tabId)) return;
  if (!isPdfUrl(url, EXTENSION_ORIGIN)) return;
  if (url.startsWith('file://')) {
    const allowed = cachedFileSchemeAllowed || (await refreshFileSchemeAccess());
    if (!allowed) return;
  }

  redirectTabToPdfViewer(tabId, url);
}

async function enhanceAlreadyOpenPdfTabs() {
  if (!cachedSettings.interceptPdf || typeof chrome.tabs?.query !== 'function') return;
  try {
    const tabs = await chrome.tabs.query({});
    for (const tab of tabs) {
      if (typeof tab?.id === 'number' && tab.url) {
        await maybeRedirectToPdfViewer(tab.id, tab.url);
      }
    }
  } catch {}
}

function openPdfInNativeViewer(tabId, targetUrl) {
  if (!isSupportedDocumentUrl(targetUrl)) return;
  bypassPdfTabs.set(tabId, Date.now() + 15000);
  const cleanUrl = targetUrl.replace(NATIVE_PDF_BYPASS_HASH, '');
  const nativeUrl = cleanUrl.includes('#')
    ? cleanUrl
    : `${cleanUrl}${NATIVE_PDF_BYPASS_HASH}`;
  chrome.tabs.update(tabId, { url: nativeUrl }).catch(() => {});
}

async function syncActiveTabPdfMode(tabId, interceptEnabled) {
  if (typeof tabId !== 'number') return;
  const tab = await chrome.tabs.get(tabId).catch(() => null);
  const url = tab?.url || '';
  if (!url) return;

  if (interceptEnabled) {
    const cleanUrl = url.endsWith(NATIVE_PDF_BYPASS_HASH)
      ? url.slice(0, -NATIVE_PDF_BYPASS_HASH.length)
      : url;
    bypassPdfTabs.delete(tabId);
    if (isPdfUrl(cleanUrl, EXTENSION_ORIGIN)) {
      if (!cleanUrl.startsWith('file://') || (await refreshFileSchemeAccess())) {
        redirectTabToPdfViewer(tabId, cleanUrl);
      }
    }
  } else {
    const sourcePdf = extractPdfSourceUrl(url, EXTENSION_ORIGIN);
    if (sourcePdf && sourcePdf !== 'pdf:local-picker') {
      openPdfInNativeViewer(tabId, sourcePdf);
    }
  }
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
  if (changes.provider) {
    applyActionBranding(changes.provider.newValue);
    void enqueueContextMenuSync(changes.provider.newValue);
    notifyPortsOfProviderChange(changes.provider.newValue);
  }
});

chrome.runtime.onInstalled.addListener(() => {
  void ensureInitialized().then(() => {
    applyActionBranding(cachedSettings.provider);
    void enqueueContextMenuSync(cachedSettings.provider);
    void enhanceAlreadyOpenPdfTabs();
  });
  void configureGlobalSidePanelDisabled();
});

chrome.runtime.onStartup.addListener(() => {
  void ensureInitialized().then(() => {
    applyActionBranding(cachedSettings.provider);
    void enqueueContextMenuSync(cachedSettings.provider);
  });
  void configureGlobalSidePanelDisabled();
});

// Context menu fallback (works everywhere including Chrome/Brave's built-in PDF viewer)
chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== CONTEXT_MENU_ID) return;
  if (!tab || typeof tab.id !== 'number') return;
  if (!info.selectionText || !info.selectionText.trim()) return;

  openSidePanelSynchronously(tab.id);
  void processAskRequest(tab.id, tab.url || info.pageUrl || '', info.selectionText, tab.title || '');
});

// Keyboard shortcut fallback (Alt+G / Command+Shift+Y)
chrome.commands.onCommand.addListener((command, tab) => {
  if (command !== 'ask-ai-selection') return;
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
    const { providerId, activeChatUrl, pendingPrompt } = sessionManager.onPanelConnected(
      tabId,
      cachedSettings.provider
    );
    try {
      port.postMessage({
        type: MSG.INIT_SESSION,
        providerId,
        activeChatUrl,
        pendingPrompt,
      });
    } catch {
      // Port closed immediately
    }
  })();

  port.onMessage.addListener((msg) => {
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === MSG.AI_URL_CHANGED && typeof msg.url === 'string') {
      sessionManager.updateChatUrl(tabId, msg.url);
    } else if (msg.type === MSG.NEW_CHAT_REQUESTED) {
      sessionManager.requestNewChat(tabId, msg.providerId || cachedSettings.provider);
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

  if (message.type === MSG.ASK_AI) {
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
      openPdfInNativeViewer(tabId, targetUrl);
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
        providerInfo: getProviderMeta(cachedSettings.provider),
        fileSchemeAllowed: fileAccess,
      });
    });
    return true;
  }

  if (message.type === MSG.UPDATE_SETTINGS) {
    ensureInitialized().then(async () => {
      const prevProvider = cachedSettings.provider;
      const prevInterceptPdf = cachedSettings.interceptPdf;
      const next = { ...cachedSettings, ...(message.patch || {}) };
      next.provider = getProvider(next.provider).id;
      cachedSettings = next;

      await chrome.storage.sync.set(next);
      if (next.provider !== prevProvider) {
        applyActionBranding(next.provider);
        void enqueueContextMenuSync(next.provider);
        notifyPortsOfProviderChange(next.provider);
      }
      if (next.interceptPdf !== prevInterceptPdf && typeof message.activeTabId === 'number') {
        void syncActiveTabPdfMode(message.activeTabId, Boolean(next.interceptPdf));
      }
      sendResponse({
        ok: true,
        settings: cachedSettings,
        providerInfo: getProviderMeta(cachedSettings.provider),
      });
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
        providerInfo: getProviderMeta(cachedSettings.provider),
        fileSchemeAllowed: fileAccess,
        isSupportedPage: isSupportedDocumentUrl(tab?.url || '', EXTENSION_ORIGIN),
        hasActiveSession: typeof tabId === 'number' ? Boolean(sessionManager.getSession(tabId)) : false,
      });
    });
    return true;
  }

  return false;
});

// Intercept .pdf URLs when Enhanced PDF viewer is enabled
chrome.webNavigation.onBeforeNavigate.addListener((details) => {
  if (details.frameId !== 0) return;
  void ensureInitialized().then(() => maybeRedirectToPdfViewer(details.tabId, details.url));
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

    redirectTabToPdfViewer(details.tabId, details.url);
  },
  { urls: ['http://*/*', 'https://*/*'], types: ['main_frame'] },
  ['responseHeaders']
);

// Close sidebar & reset session when navigating to a different PDF or webpage in the same tab
chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (!changeInfo.url) return;

  if (cachedSettings.interceptPdf && isPdfUrl(changeInfo.url, EXTENSION_ORIGIN)) {
    void ensureInitialized().then(() => maybeRedirectToPdfViewer(tabId, changeInfo.url));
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
  if (sidePanelPorts.has(tabId)) {
    sidePanelPorts.delete(tabId);
  }
  void ensureInitialized().then(() => {
    sessionManager.removeTab(tabId);
  });
});
