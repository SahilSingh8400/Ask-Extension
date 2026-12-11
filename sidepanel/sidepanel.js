import { CHATGPT_HOME_URL, MSG } from '../shared/constants.js';

const CHATGPT_ORIGIN = 'https://chatgpt.com';
const ALLOWED_CHATGPT_ORIGINS = new Set(['https://chatgpt.com', 'https://chat.openai.com']);

const frame = document.getElementById('chatgpt-frame');
const statusBadge = document.getElementById('status-badge');
const authBanner = document.getElementById('auth-banner');
const btnNewChat = document.getElementById('btn-new-chat');
const btnReload = document.getElementById('btn-reload');
const btnOpenTab = document.getElementById('btn-open-tab');
const btnLoginTab = document.getElementById('btn-login-tab');
const btnRetrySend = document.getElementById('btn-retry-send');
const btnDismissBanner = document.getElementById('btn-dismiss-banner');

let port = null;
let tabId = null;
let currentFrameUrl = CHATGPT_HOME_URL;
let isFrameLoaded = false;
let isChatGptReady = false;
let queuedPrompt = null;
let lastAttemptedPrompt = null;
let loadWatchdogTimer = null;
let isUnloading = false;

function setStatus(text, tone = 'loading') {
  statusBadge.textContent = text;
  statusBadge.className = `status-badge status-${tone}`;
}

function showAuthBanner(show) {
  authBanner.classList.toggle('hidden', !show);
}

function getTargetOriginForFrame() {
  try {
    const origin = new URL(currentFrameUrl).origin;
    if (ALLOWED_CHATGPT_ORIGINS.has(origin)) return origin;
  } catch {}
  return CHATGPT_ORIGIN;
}

function dispatchPromptToIframe(promptObj) {
  if (!promptObj || !promptObj.text) return;
  lastAttemptedPrompt = promptObj;

  if (!frame.contentWindow || !isChatGptReady) {
    queuedPrompt = promptObj;
    setStatus('Waiting for ChatGPT...', 'loading');
    return;
  }

  queuedPrompt = null;
  setStatus(promptObj.autoSend === false ? 'Pasting...' : 'Sending...', 'sending');
  const requestId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  frame.contentWindow.postMessage(
    {
      source: 'ASK_CHATGPT_SIDEPANEL',
      type: 'INJECT_PROMPT',
      text: promptObj.text,
      autoSend: promptObj.autoSend !== false,
      requestId,
    },
    getTargetOriginForFrame()
  );
}

function loadIframeUrl(url) {
  currentFrameUrl = url || CHATGPT_HOME_URL;
  isChatGptReady = false;
  isFrameLoaded = false;
  setStatus('Loading ChatGPT...', 'loading');
  showAuthBanner(false);

  clearTimeout(loadWatchdogTimer);
  loadWatchdogTimer = setTimeout(() => {
    if (!isChatGptReady) {
      setStatus('Action needed', 'warn');
      showAuthBanner(true);
    }
  }, 10000);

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
      const targetUrl = msg.activeChatUrl || CHATGPT_HOME_URL;
      if (msg.pendingPrompt) {
        queuedPrompt = msg.pendingPrompt;
        lastAttemptedPrompt = msg.pendingPrompt;
      }

      if (msg.forceReload || !isFrameLoaded || !frame.getAttribute('src')) {
        loadIframeUrl(targetUrl);
      } else if (queuedPrompt && isChatGptReady) {
        dispatchPromptToIframe(queuedPrompt);
      }
    } else if (msg.type === MSG.INJECT_PROMPT && msg.payload) {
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
  if (!ALLOWED_CHATGPT_ORIGINS.has(event.origin)) return;
  if (event.source !== frame.contentWindow) return;

  const data = event.data;
  if (!data || data.source !== 'ASK_CHATGPT_INJECTOR') return;

  if (typeof data.url === 'string' && data.url) {
    currentFrameUrl = data.url;
  }

  switch (data.type) {
    case 'CHATGPT_READY': {
      clearTimeout(loadWatchdogTimer);
      isFrameLoaded = true;
      isChatGptReady = true;
      showAuthBanner(false);
      setStatus('Ready', 'ready');
      if (queuedPrompt) {
        const nextPrompt = queuedPrompt;
        queuedPrompt = null;
        dispatchPromptToIframe(nextPrompt);
      }
      break;
    }
    case 'CHATGPT_NEEDS_LOGIN': {
      clearTimeout(loadWatchdogTimer);
      isFrameLoaded = true;
      isChatGptReady = false;
      setStatus('Sign in required', 'warn');
      showAuthBanner(true);
      break;
    }
    case 'CHATGPT_URL_CHANGED': {
      if (port && typeof data.url === 'string') {
        try {
          port.postMessage({ type: MSG.CHATGPT_URL_CHANGED, url: data.url });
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
        if (isChatGptReady) setStatus('Ready', 'ready');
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
    if (frame.contentWindow && !isChatGptReady) {
      try {
        frame.contentWindow.postMessage(
          { source: 'ASK_CHATGPT_SIDEPANEL', type: 'PING_STATUS' },
          getTargetOriginForFrame()
        );
      } catch {}
    }
  }, 400);
});

btnNewChat.addEventListener('click', () => {
  if (port) {
    try {
      port.postMessage({ type: MSG.NEW_CHAT_REQUESTED });
    } catch {}
  }
  loadIframeUrl(CHATGPT_HOME_URL);
});

btnReload.addEventListener('click', () => {
  loadIframeUrl(currentFrameUrl || CHATGPT_HOME_URL);
});

btnOpenTab.addEventListener('click', () => {
  chrome.tabs.create({ url: currentFrameUrl || CHATGPT_HOME_URL });
});

btnLoginTab.addEventListener('click', () => {
  chrome.tabs.create({ url: CHATGPT_HOME_URL });
});

btnRetrySend.addEventListener('click', () => {
  if (lastAttemptedPrompt) {
    dispatchPromptToIframe(lastAttemptedPrompt);
  } else {
    loadIframeUrl(currentFrameUrl || CHATGPT_HOME_URL);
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
  tabId = await resolveTabId();
  if (tabId !== null) {
    connectToBackground();
  } else {
    loadIframeUrl(CHATGPT_HOME_URL);
  }
})();
