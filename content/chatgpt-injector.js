(() => {
  if (window.__askChatGptInjectorLoaded) return;
  window.__askChatGptInjectorLoaded = true;

  const EXTENSION_ORIGIN = chrome.runtime.getURL('').replace(/\/$/, '');

  // Only activate inside our own sidepanel.html iframe — never on regular ChatGPT tabs
  let insideOurPanel = false;
  try {
    const ancestors = window.location.ancestorOrigins;
    insideOurPanel =
      window.self !== window.top &&
      Boolean(ancestors && ancestors.length > 0 && ancestors[0] === EXTENSION_ORIGIN);
  } catch {
    insideOurPanel = false;
  }
  if (!insideOurPanel) return;

  const processedRequestIds = new Set();
  let lastReportedUrl = window.location.href;
  let lastReportedState = ''; // 'ready' | 'login' | ''
  let activePromptQueue = [];
  let isProcessingQueue = false;

  function postToParent(type, extra = {}) {
    try {
      window.parent.postMessage(
        {
          source: 'ASK_CHATGPT_INJECTOR',
          type,
          url: window.location.href,
          ...extra,
        },
        EXTENSION_ORIGIN
      );
    } catch (err) {
      console.warn('[AskChatGPT] postMessage to sidepanel failed:', err);
    }
  }

  function findComposer() {
    const candidates = [
      '#prompt-textarea',
      'div.ProseMirror[contenteditable="true"]',
      'form div[contenteditable="true"]',
      'form textarea',
      '[contenteditable="true"][role="textbox"]',
    ];
    for (const sel of candidates) {
      const el = document.querySelector(sel);
      if (el && isElementVisible(el)) return el;
    }
    return null;
  }

  function findSendButton() {
    const selectors = [
      'button[data-testid="send-button"]',
      'button[aria-label="Send prompt"]',
      'button[aria-label*="Send message" i]',
      'form button[type="submit"]',
    ];
    for (const sel of selectors) {
      const btn = document.querySelector(sel);
      if (btn && isElementVisible(btn)) return btn;
    }
    return null;
  }

  function findStopButton() {
    const selectors = [
      'button[data-testid="stop-button"]',
      'button[aria-label*="Stop streaming" i]',
      'button[aria-label*="Stop generating" i]',
    ];
    for (const sel of selectors) {
      const btn = document.querySelector(sel);
      if (btn && isElementVisible(btn)) return btn;
    }
    return null;
  }

  function isLoginScreenVisible() {
    const path = window.location.pathname || '';
    if (path.startsWith('/auth/')) return true;
    const loginBtn = document.querySelector(
      'button[data-testid="login-button"], a[href*="/auth/login"]'
    );
    return Boolean(loginBtn && isElementVisible(loginBtn) && !findComposer());
  }

  function isElementVisible(el) {
    if (!el) return false;
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  function isButtonEnabled(btn) {
    if (!btn) return false;
    if (btn.disabled) return false;
    if (btn.getAttribute('aria-disabled') === 'true') return false;
    return true;
  }

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  async function waitForComposer(timeoutMs = 15000) {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      const composer = findComposer();
      if (composer) return composer;
      await sleep(150);
    }
    return null;
  }

  function setComposerText(composer, text) {
    composer.focus();

    if (composer.tagName === 'TEXTAREA' || composer.tagName === 'INPUT') {
      const proto =
        composer.tagName === 'TEXTAREA'
          ? window.HTMLTextAreaElement.prototype
          : window.HTMLInputElement.prototype;
      const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
      if (descriptor && descriptor.set) {
        descriptor.set.call(composer, text);
      } else {
        composer.value = text;
      }
      composer.dispatchEvent(new Event('input', { bubbles: true }));
      composer.dispatchEvent(new Event('change', { bubbles: true }));
      return;
    }

    // ProseMirror / contenteditable composer
    const selection = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(composer);
    selection?.removeAllRanges();
    selection?.addRange(range);

    let inserted = false;
    try {
      document.execCommand('selectAll', false, null);
      inserted = document.execCommand('insertText', false, text);
    } catch {
      inserted = false;
    }

    const current = (composer.innerText || composer.textContent || '').trim();
    if (!inserted || !current) {
      const lines = text.split('\n');
      const nodes = lines.map((line) => {
        const p = document.createElement('p');
        if (line) {
          p.textContent = line;
        } else {
          p.appendChild(document.createElement('br'));
        }
        return p;
      });
      composer.replaceChildren(...nodes);
      composer.dispatchEvent(
        new InputEvent('input', {
          bubbles: true,
          cancelable: true,
          inputType: 'insertText',
          data: text,
        })
      );
    }
  }

  async function waitForSendAndSubmit(composer) {
    const start = Date.now();
    const maxWaitMs = 45000;
    let sawNoStopSince = null;

    while (Date.now() - start < maxWaitMs) {
      const stopBtn = findStopButton();
      if (stopBtn) {
        sawNoStopSince = null;
        await sleep(200);
        continue;
      }

      if (sawNoStopSince === null) {
        sawNoStopSince = Date.now();
      }

      const sendBtn = findSendButton();
      if (sendBtn && isButtonEnabled(sendBtn)) {
        sendBtn.click();
        return true;
      }

      // Fallback Enter key submission only if composer still has content and no send button rendered
      if (Date.now() - sawNoStopSince > 1200) {
        const currentText = (composer.value ?? composer.innerText ?? '').trim();
        if (currentText) {
          composer.focus();
          composer.dispatchEvent(
            new KeyboardEvent('keydown', {
              key: 'Enter',
              code: 'Enter',
              keyCode: 13,
              which: 13,
              bubbles: true,
              cancelable: true,
            })
          );
          await sleep(180);
          const remaining = (composer.value ?? composer.innerText ?? '').trim();
          if (!remaining) return true;
        }
      }

      await sleep(100);
    }
    return false;
  }

  async function processQueue() {
    if (isProcessingQueue) return;
    isProcessingQueue = true;

    try {
      while (activePromptQueue.length > 0) {
        const item = activePromptQueue.shift();
        const { text, autoSend = true, requestId } = item;

        if (requestId && processedRequestIds.has(requestId)) {
          continue;
        }

        const composer = await waitForComposer(15000);
        if (!composer) {
          postToParent('PROMPT_FAILED', {
            reason: isLoginScreenVisible() ? 'needs_login' : 'composer_not_found',
          });
          continue;
        }

        // Wait for any active reply stream to finish before overwriting or sending
        while (findStopButton()) {
          postToParent('PROMPT_WAITING');
          await sleep(250);
        }

        setComposerText(composer, text);
        if (requestId) processedRequestIds.add(requestId);

        await sleep(80);

        if (autoSend) {
          const sent = await waitForSendAndSubmit(composer);
          postToParent(sent ? 'PROMPT_SENT' : 'PROMPT_PASTED');
        } else {
          postToParent('PROMPT_PASTED');
        }
      }
    } finally {
      isProcessingQueue = false;
    }
  }

  function checkPageState() {
    if (window.location.href !== lastReportedUrl) {
      lastReportedUrl = window.location.href;
      postToParent('CHATGPT_URL_CHANGED');
    }

    const composer = findComposer();
    if (composer) {
      if (lastReportedState !== 'ready') {
        lastReportedState = 'ready';
        postToParent('CHATGPT_READY');
      }
      return;
    }

    if (isLoginScreenVisible() && lastReportedState !== 'login') {
      lastReportedState = 'login';
      postToParent('CHATGPT_NEEDS_LOGIN');
    }
  }

  window.addEventListener('message', (event) => {
    if (event.origin !== EXTENSION_ORIGIN) return;
    if (event.source !== window.parent) return;

    const data = event.data;
    if (!data || data.source !== 'ASK_CHATGPT_SIDEPANEL') return;

    if (data.type === 'INJECT_PROMPT' && typeof data.text === 'string') {
      activePromptQueue.push({
        text: data.text,
        autoSend: data.autoSend !== false,
        requestId: data.requestId || '',
      });
      void processQueue();
    } else if (data.type === 'PING_STATUS') {
      lastReportedState = '';
      checkPageState();
    }
  });

  const observer = new MutationObserver(() => {
    checkPageState();
  });

  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
  });

  setInterval(checkPageState, 450);
  checkPageState();
})();
