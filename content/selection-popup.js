(() => {
  if (window.__askChatGptSelectionPopupLoaded) return;
  window.__askChatGptSelectionPopupLoaded = true;

  const EXTENSION_ORIGIN =
    typeof chrome !== 'undefined' && chrome.runtime?.getURL
      ? chrome.runtime.getURL('').replace(/\/$/, '')
      : '';

  // Never show the floating popup inside our own ChatGPT side panel iframe
  try {
    const ancestors = window.location.ancestorOrigins;
    if (
      window.self !== window.top &&
      ancestors &&
      ancestors.length > 0 &&
      EXTENSION_ORIGIN &&
      ancestors[0] === EXTENSION_ORIGIN &&
      (window.location.hostname === 'chatgpt.com' ||
        window.location.hostname === 'chat.openai.com')
    ) {
      return;
    }
  } catch {
    // Ignore cross-origin ancestor checks if unavailable
  }

  let isEnabled = true;
  let hostEl = null;
  let shadowRoot = null;
  let pillBtn = null;
  let currentText = '';
  let lastPointer = { x: 0, y: 0, valid: false };
  let showTimer = null;
  let hideFeedbackTimer = null;
  let extensionTabId = null;

  if (window.location.protocol === 'chrome-extension:' && chrome.tabs?.getCurrent) {
    try {
      chrome.tabs.getCurrent((tab) => {
        void chrome.runtime?.lastError;
        if (tab && typeof tab.id === 'number') {
          extensionTabId = tab.id;
        }
      });
    } catch {}
  }

  try {
    chrome.storage?.sync?.get({ enabled: true }, (res) => {
      void chrome.runtime?.lastError;
      if (res && typeof res.enabled === 'boolean') {
        isEnabled = res.enabled;
        if (!isEnabled) hidePopup();
      }
    });
    chrome.storage?.onChanged?.addListener((changes, areaName) => {
      if (areaName === 'sync' && changes.enabled) {
        isEnabled = Boolean(changes.enabled.newValue);
        if (!isEnabled) hidePopup();
      }
    });
  } catch {
    // Fallback if storage is unavailable
  }

  function ensurePopupElements() {
    if (hostEl && document.documentElement.contains(hostEl)) return;

    hostEl = document.createElement('div');
    hostEl.id = 'ask-chatgpt-floating-host';
    hostEl.style.cssText = [
      'all: initial',
      'position: fixed',
      'top: 0',
      'left: 0',
      'width: 0',
      'height: 0',
      'z-index: 2147483647',
      'pointer-events: none',
      'display: none',
    ].join(';');

    shadowRoot = hostEl.attachShadow({ mode: 'closed' });

    const style = document.createElement('style');
    style.textContent = `
      .ask-pill {
        position: fixed;
        top: 0;
        left: 0;
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 6px 12px;
        border-radius: 8px;
        border: 1px solid rgba(255, 255, 255, 0.16);
        background: rgba(38, 38, 42, 0.96);
        backdrop-filter: blur(10px);
        -webkit-backdrop-filter: blur(10px);
        color: #f4f4f5;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;
        font-size: 13px;
        font-weight: 500;
        line-height: 1.25;
        letter-spacing: 0.01em;
        cursor: pointer;
        user-select: none;
        -webkit-user-select: none;
        pointer-events: auto;
        box-shadow: 0 6px 20px rgba(0, 0, 0, 0.36), 0 1px 3px rgba(0, 0, 0, 0.28);
        transition: background-color 120ms ease, border-color 120ms ease, transform 90ms ease, opacity 120ms ease;
        white-space: nowrap;
        margin: 0;
        outline: none;
      }
      .ask-pill:hover {
        background: rgba(52, 52, 58, 0.98);
        border-color: rgba(16, 163, 127, 0.65);
      }
      .ask-pill:active {
        transform: scale(0.97);
      }
      .ask-pill.sent {
        border-color: rgba(16, 163, 127, 0.9);
        background: rgba(20, 62, 52, 0.96);
      }
      .ask-icon {
        width: 14px;
        height: 14px;
        flex-shrink: 0;
        color: #10a37f;
      }
    `;

    pillBtn = document.createElement('button');
    pillBtn.type = 'button';
    pillBtn.className = 'ask-pill';
    pillBtn.setAttribute('aria-label', 'Ask ChatGPT about selected text');

    const iconSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    iconSvg.setAttribute('viewBox', '0 0 24 24');
    iconSvg.setAttribute('fill', 'none');
    iconSvg.setAttribute('stroke', 'currentColor');
    iconSvg.setAttribute('stroke-width', '2');
    iconSvg.setAttribute('stroke-linecap', 'round');
    iconSvg.setAttribute('stroke-linejoin', 'round');
    iconSvg.classList.add('ask-icon');

    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute(
      'd',
      'M12 3a9 9 0 0 0-9 9c0 1.9.58 3.66 1.58 5.12L3 21l3.99-1.45A8.96 8.96 0 0 0 12 21a9 9 0 0 0 0-18Z'
    );
    const spark = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    spark.setAttribute('d', 'M12 8v8M8 12h8');
    iconSvg.append(path, spark);

    const labelSpan = document.createElement('span');
    labelSpan.textContent = 'Ask ChatGPT';

    pillBtn.append(iconSvg, labelSpan);

    // Prevent mousedown from collapsing the active text selection before click fires
    pillBtn.addEventListener('mousedown', (e) => {
      e.preventDefault();
      e.stopPropagation();
    });
    pillBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
    });

    pillBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();

      const liveText = getSelectedText() || currentText;
      if (!liveText) {
        hidePopup();
        return;
      }

      sendAskToBackground(liveText);

      pillBtn.classList.add('sent');
      labelSpan.textContent = 'Sent';
      clearTimeout(hideFeedbackTimer);
      hideFeedbackTimer = setTimeout(() => {
        labelSpan.textContent = 'Ask ChatGPT';
        pillBtn.classList.remove('sent');
        hidePopup();
      }, 260);
    });

    shadowRoot.append(style, pillBtn);
    document.documentElement.appendChild(hostEl);
  }

  function sendAskToBackground(text) {
    let openedDirectly = false;
    if (extensionTabId !== null && chrome.sidePanel?.open) {
      try {
        chrome.sidePanel.setOptions({
          tabId: extensionTabId,
          path: `sidepanel/sidepanel.html?tabId=${extensionTabId}`,
          enabled: true,
        });
        chrome.sidePanel.open({ tabId: extensionTabId }).catch(() => {});
        openedDirectly = true;
      } catch {}
    }

    try {
      chrome.runtime.sendMessage({
        type: 'ASK_CHATGPT',
        text,
        tabId: extensionTabId,
        skipOpen: openedDirectly,
        pageTitle: document.title || '',
        pageUrl: window.location.href || '',
      });
    } catch (err) {
      console.warn('[AskChatGPT] Failed to send selection:', err);
    }
  }

  function isEditableTarget(node) {
    if (!node) return false;
    const el = node.nodeType === Node.TEXT_NODE ? node.parentElement : node;
    if (!el || typeof el.closest !== 'function') return false;
    return Boolean(el.closest('input, textarea, [contenteditable="true"], [contenteditable=""]'));
  }

  function getSelectedText() {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed) return '';
    return sel.toString().trim();
  }

  function getSelectionAnchorRect(sel) {
    if (!sel || sel.rangeCount === 0) return null;
    const range = sel.getRangeAt(0);
    const rects = range.getClientRects();
    let firstValid = null;
    let lastValid = null;

    for (let i = 0; i < rects.length; i++) {
      const r = rects[i];
      if (r.width > 0 || r.height > 0) {
        if (!firstValid) firstValid = r;
        lastValid = r;
      }
    }

    if (firstValid && lastValid) {
      return {
        left: firstValid.left,
        top: firstValid.top,
        bottom: lastValid.bottom,
        right: lastValid.right,
      };
    }

    const bounding = range.getBoundingClientRect();
    if (bounding && (bounding.width > 0 || bounding.height > 0)) {
      return bounding;
    }

    if (lastPointer.valid) {
      return {
        left: lastPointer.x,
        top: lastPointer.y - 18,
        bottom: lastPointer.y + 4,
        right: lastPointer.x + 20,
      };
    }
    return null;
  }

  function positionPopup(anchorRect) {
    ensurePopupElements();
    hostEl.style.display = 'block';
    pillBtn.style.visibility = 'hidden';

    const btnRect = pillBtn.getBoundingClientRect();
    const btnWidth = btnRect.width || 118;
    const btnHeight = btnRect.height || 30;
    const margin = 8;

    let top = anchorRect.top - btnHeight - margin;
    if (top < margin) {
      top = anchorRect.bottom + margin;
    }
    top = Math.max(margin, Math.min(top, window.innerHeight - btnHeight - margin));

    let left = anchorRect.left;
    left = Math.max(margin, Math.min(left, window.innerWidth - btnWidth - margin));

    pillBtn.style.left = `${Math.round(left)}px`;
    pillBtn.style.top = `${Math.round(top)}px`;
    pillBtn.style.visibility = 'visible';
  }

  function hidePopup() {
    clearTimeout(showTimer);
    currentText = '';
    if (hostEl) {
      hostEl.style.display = 'none';
    }
  }

  function evaluateSelection() {
    if (!isEnabled) {
      hidePopup();
      return;
    }

    const sel = window.getSelection();
    if (!sel || sel.isCollapsed) {
      hidePopup();
      return;
    }

    if (isEditableTarget(sel.anchorNode) || isEditableTarget(sel.focusNode)) {
      hidePopup();
      return;
    }

    const text = sel.toString().trim();
    if (!text) {
      hidePopup();
      return;
    }

    const anchorRect = getSelectionAnchorRect(sel);
    if (!anchorRect) {
      hidePopup();
      return;
    }

    currentText = text;
    positionPopup(anchorRect);
  }

  function scheduleEvaluation(delay = 30) {
    clearTimeout(showTimer);
    showTimer = setTimeout(evaluateSelection, delay);
  }

  document.addEventListener(
    'mouseup',
    (e) => {
      if (e.button !== 0) return;
      if (hostEl && (e.target === hostEl || hostEl.contains(e.target))) return;
      lastPointer = { x: e.clientX, y: e.clientY, valid: true };
      scheduleEvaluation(25);
    },
    true
  );

  document.addEventListener(
    'keyup',
    (e) => {
      if (e.key === 'Escape') {
        hidePopup();
        return;
      }
      if (e.shiftKey || e.key === 'Shift') {
        scheduleEvaluation(40);
      }
    },
    true
  );

  document.addEventListener(
    'mousedown',
    (e) => {
      if (hostEl && (e.target === hostEl || hostEl.contains(e.target))) return;
      if (hostEl && hostEl.style.display !== 'none') {
        setTimeout(() => {
          if (!getSelectedText()) hidePopup();
        }, 10);
      }
    },
    true
  );

  document.addEventListener('selectionchange', () => {
    if (!getSelectedText()) {
      hidePopup();
    }
  });

  window.addEventListener(
    'scroll',
    () => {
      if (hostEl && hostEl.style.display !== 'none') {
        scheduleEvaluation(30);
      }
    },
    { passive: true, capture: true }
  );

  try {
    chrome.runtime?.onMessage?.addListener((message, _sender, sendResponse) => {
      if (message?.type === 'GET_SELECTION_FOR_COMMAND') {
        const text = getSelectedText();
        if (text) {
          sendResponse({ text });
          return false;
        }
      }
      return false;
    });
  } catch {
    // Ignore if messaging API unavailable
  }
})();
