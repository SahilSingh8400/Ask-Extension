import { DEFAULT_PROVIDER_ID, MSG } from '../shared/constants.js';
import {
  getAllAllowedOrigins,
  getProvider,
  serializeProviderForInjector,
} from '../shared/providers.js';

const ALLOWED_ORIGINS = getAllAllowedOrigins();

const frame = document.getElementById('ai-frame');
const brandIcon = document.getElementById('brand-icon');
const brandTitle = document.getElementById('brand-title');
const statusBadge = document.getElementById('status-badge');
const authBanner = document.getElementById('auth-banner');
const bannerHeading = document.getElementById('banner-heading');
const bannerCopy = document.getElementById('banner-copy');
const btnNewChat = document.getElementById('btn-new-chat');
const btnReload = document.getElementById('btn-reload');
const btnOpenTab = document.getElementById('btn-open-tab');
const btnLoginTab = document.getElementById('btn-login-tab');
const btnRetrySend = document.getElementById('btn-retry-send');
const btnDismissBanner = document.getElementById('btn-dismiss-banner');

let port = null;
let tabId = null;
let activeProvider = getProvider(DEFAULT_PROVIDER_ID);
let currentFrameUrl = activeProvider.homeUrl;
let isFrameLoaded = false;
let isProviderReady = false;
let queuedPrompt = null;
let lastAttemptedPrompt = null;
let loadWatchdogTimer = null;
let isUnloading = false;

function setStatus(text, tone = 'loading') {
  statusBadge.textContent = text;
  statusBadge.className = `status-badge status-${tone}`;
}

function applyProviderBranding(providerId) {
  activeProvider = getProvider(providerId);
  brandIcon.src = `../icons/${activeProvider.id}/icon32.png`;
  brandIcon.alt = `${activeProvider.name} logo`;
  brandTitle.textContent = activeProvider.name;
  document.title = `Ask ${activeProvider.name}`;
  document.documentElement.style.setProperty('--provider-accent', activeProvider.accent);
  btnLoginTab.textContent = `Open ${activeProvider.name} Tab`;
  bannerHeading.textContent = `Sign in to ${activeProvider.name} or check cookies:`;
  bannerCopy.textContent = `Open ${activeProvider.name} in a regular browser tab to sign in. In Brave, allow cross-site cookies or lower Shields on this site if login loops inside the sidebar.`;
}

function showAuthBanner(show) {
  authBanner.classList.toggle('hidden', !show);
}

function getTargetOriginForFrame() {
  try {
    const origin = new URL(currentFrameUrl).origin;
    if (ALLOWED_ORIGINS.has(origin)) return origin;
  } catch {}
  return activeProvider.origins[0];
}

function postToFrame(payload) {
  if (!frame.contentWindow) return;
  try {
    frame.contentWindow.postMessage(
      {
        source: 'ASK_AI_SIDEPANEL',
        provider: serializeProviderForInjector(activeProvider),
        ...payload,
      },
      getTargetOriginForFrame()
    );
  } catch {}
}

function dispatchPromptToIframe(promptObj) {
  if (!promptObj || !promptObj.text) return;
  lastAttemptedPrompt = promptObj;

  if (!frame.contentWindow || !isProviderReady) {
    queuedPrompt = promptObj;
    setStatus(`Waiting for ${activeProvider.name}...`, 'loading');
    return;
  }

  queuedPrompt = null;
  setStatus(promptObj.autoSend === false ? 'Pasting...' : 'Sending...', 'sending');
  const requestId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  postToFrame({
    type: 'INJECT_PROMPT',
    text: promptObj.text,
    autoSend: promptObj.autoSend !== false,
    requestId,
  });
}

function sanitizeFrameUrl(url) {
  const candidate = url || activeProvider.homeUrl;
  try {
    const parsed = new URL(candidate);
    if (ALLOWED_ORIGINS.has(parsed.origin)) {
      return parsed.toString();
    }
  } catch {}
  return activeProvider.homeUrl;
}

function loadIframeUrl(url) {
  currentFrameUrl = sanitizeFrameUrl(url);
  isProviderReady = false;
  isFrameLoaded = false;
  setStatus(`Loading ${activeProvider.name}...`, 'loading');
  showAuthBanner(false);

  clearTimeout(loadWatchdogTimer);
  loadWatchdogTimer = setTimeout(() => {
    if (!isProviderReady) {
      setStatus('Action needed', 'warn');
      showAuthBanner(true);
    }
  }, 11000);

  frame.src = currentFrameUrl;
}

async function resolveTabId() {
  const params = new URLSearchParams(window.location.search);
  const raw = params.get('tabId');
  if (raw && /^\d+$/.test(raw)) {
    return Number(raw);
  }
  const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return activeTab?.id ?? null;
}

function connectToBackground() {
  if (tabId === null) return;
  port = chrome.runtime.connect({ name: `sidepanel:${tabId}` });

  port.onMessage.addListener((msg) => {
    if (!msg || typeof msg !== 'object') return;

    if (msg.type === MSG.INIT_SESSION) {
      if (msg.providerId) {
        applyProviderBranding(msg.providerId);
      }
      const targetUrl = msg.activeChatUrl || activeProvider.homeUrl;
      if (msg.pendingPrompt) {
        queuedPrompt = msg.pendingPrompt;
        lastAttemptedPrompt = msg.pendingPrompt;
      }

      if (msg.forceReload || !isFrameLoaded || !frame.getAttribute('src')) {
        loadIframeUrl(targetUrl);
      } else if (queuedPrompt && isProviderReady) {
        dispatchPromptToIframe(queuedPrompt);
      }
    } else if (msg.type === MSG.INJECT_PROMPT && msg.payload) {
      if (msg.providerId) {
        applyProviderBranding(msg.providerId);
      }
      dispatchPromptToIframe(msg.payload);
    }
  });

  port.onDisconnect.addListener(() => {
    port = null;
    if (!isUnloading && document.visibilityState === 'visible') {
      setTimeout(() => {
        if (!isUnloading && !port) {
          connectToBackground();
        }
      }, 300);
    }
  });
}

window.addEventListener('message', (event) => {
  if (!ALLOWED_ORIGINS.has(event.origin)) return;
  if (event.source !== frame.contentWindow) return;

  const data = event.data;
  if (!data || data.source !== 'ASK_AI_INJECTOR') return;

  if (typeof data.url === 'string' && data.url) {
    currentFrameUrl = data.url;
  }

  switch (data.type) {
    case 'AI_INJECTOR_BOOT': {
      postToFrame({ type: 'SET_PROVIDER' });
      break;
    }
    case 'AI_READY': {
      clearTimeout(loadWatchdogTimer);
      isFrameLoaded = true;
      isProviderReady = true;
      showAuthBanner(false);
      setStatus('Ready', 'ready');
      if (queuedPrompt) {
        const nextPrompt = queuedPrompt;
        queuedPrompt = null;
        dispatchPromptToIframe(nextPrompt);
      }
      break;
    }
    case 'AI_NEEDS_LOGIN': {
      clearTimeout(loadWatchdogTimer);
      isFrameLoaded = true;
      isProviderReady = false;
      setStatus('Sign in required', 'warn');
      showAuthBanner(true);
      break;
    }
    case 'AI_URL_CHANGED': {
      if (port && typeof data.url === 'string') {
        try {
          port.postMessage({ type: MSG.AI_URL_CHANGED, url: data.url });
        } catch {}
      }
      break;
    }
    case 'PROMPT_WAITING': {
      setStatus('Waiting reply...', 'sending');
      break;
    }
    case 'PROMPT_SENT': {
      setStatus('Sent', 'ready');
      lastAttemptedPrompt = null;
      setTimeout(() => {
        if (isProviderReady) setStatus('Ready', 'ready');
      }, 1500);
      break;
    }
    case 'PROMPT_PASTED': {
      setStatus('Pasted', 'ready');
      lastAttemptedPrompt = null;
      break;
    }
    case 'PROMPT_FAILED': {
      setStatus('Could not paste', 'warn');
      if (data.reason === 'needs_login') {
        showAuthBanner(true);
      }
      break;
    }
  }
});

frame.addEventListener('load', () => {
  isFrameLoaded = true;
  setTimeout(() => {
    if (frame.contentWindow) {
      postToFrame({ type: 'PING_STATUS' });
    }
  }, 350);
});

btnNewChat.addEventListener('click', () => {
  if (port) {
    try {
      port.postMessage({
        type: MSG.NEW_CHAT_REQUESTED,
        providerId: activeProvider.id,
      });
    } catch {}
  }
  loadIframeUrl(activeProvider.homeUrl);
});

btnReload.addEventListener('click', () => {
  loadIframeUrl(currentFrameUrl || activeProvider.homeUrl);
});

btnOpenTab.addEventListener('click', () => {
  chrome.tabs.create({ url: currentFrameUrl || activeProvider.homeUrl });
});

btnLoginTab.addEventListener('click', () => {
  chrome.tabs.create({ url: activeProvider.homeUrl });
});

btnRetrySend.addEventListener('click', () => {
  if (lastAttemptedPrompt) {
    dispatchPromptToIframe(lastAttemptedPrompt);
  } else {
    loadIframeUrl(currentFrameUrl || activeProvider.homeUrl);
  }
});

btnDismissBanner.addEventListener('click', () => {
  showAuthBanner(false);
});

window.addEventListener('pagehide', () => {
  isUnloading = true;
  clearTimeout(loadWatchdogTimer);
});

(async () => {
  chrome.runtime.sendMessage({ type: MSG.GET_SETTINGS }, (res) => {
    void chrome.runtime.lastError;
    if (res?.settings?.provider) {
      applyProviderBranding(res.settings.provider);
    }
  });
  tabId = await resolveTabId();
  if (tabId !== null) {
    connectToBackground();
  } else {
    loadIframeUrl(activeProvider.homeUrl);
  }
})();
