(() => {
  if (window.__askAiSelectionPopupLoaded) return;
  window.__askAiSelectionPopupLoaded = true;

  const EXTENSION_ORIGIN =
    typeof chrome !== 'undefined' && chrome.runtime?.getURL
      ? chrome.runtime.getURL('').replace(/\/$/, '')
      : '';

  // Never show the floating popup inside our own Side Panel iframe
  try {
    const ancestors = window.location.ancestorOrigins;
    if (
      window.self !== window.top &&
      ancestors &&
      ancestors.length > 0 &&
      EXTENSION_ORIGIN &&
      ancestors[0] === EXTENSION_ORIGIN
    ) {
      return;
    }
  } catch {
    // Ignore cross-origin ancestor checks if unavailable
  }

  let isEnabled = true;
  let activeProvider = { id: 'chatgpt', name: 'ChatGPT', accent: '#10a37f', iconSvg: null };
  let hostEl = null;
  let shadowRoot = null;
  let pillBtn = null;
  let labelSpan = null;
  let iconSvg = null;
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

  function renderProviderIconSvg() {
    if (!iconSvg) return;
    const SVG_NS = 'http://www.w3.org/2000/svg';
    const spec = activeProvider?.iconSvg;
    iconSvg.replaceChildren();

    if (!spec || !Array.isArray(spec.paths)) {
      iconSvg.setAttribute('viewBox', '0 0 24 24');
      const fallback = document.createElementNS(SVG_NS, 'circle');
      fallback.setAttribute('cx', '12');
      fallback.setAttribute('cy', '12');
      fallback.setAttribute('r', '8');
      fallback.setAttribute('fill', activeProvider?.accent || '#10a37f');
      iconSvg.appendChild(fallback);
      return;
    }

    iconSvg.setAttribute('viewBox', spec.viewBox || '0 0 24 24');
    if (Array.isArray(spec.gradients) && spec.gradients.length > 0) {
      const defs = document.createElementNS(SVG_NS, 'defs');
      for (const g of spec.gradients) {
        const lg = document.createElementNS(SVG_NS, 'linearGradient');
        lg.setAttribute('gradientUnits', 'userSpaceOnUse');
        lg.setAttribute('id', g.id);
        lg.setAttribute('x1', g.x1);
        lg.setAttribute('x2', g.x2);
        lg.setAttribute('y1', g.y1);
        lg.setAttribute('y2', g.y2);
        for (const s of g.stops || []) {
          const stop = document.createElementNS(SVG_NS, 'stop');
          if (s.offset) stop.setAttribute('offset', s.offset);
          stop.setAttribute('stop-color', s.color);
          if (s.opacity) stop.setAttribute('stop-opacity', s.opacity);
          lg.appendChild(stop);
        }
        defs.appendChild(lg);
      }
      iconSvg.appendChild(defs);
    }

    for (const p of spec.paths) {
      const pathEl = document.createElementNS(SVG_NS, 'path');
      pathEl.setAttribute('d', p.d);
      if (p.fill) pathEl.setAttribute('fill', p.fill);
      if (p.fillRule) pathEl.setAttribute('fill-rule', p.fillRule);
      iconSvg.appendChild(pathEl);
    }
  }

  function applyProviderToPill() {
    if (!pillBtn || !labelSpan || !iconSvg) return;
    if (!pillBtn.classList.contains('sent')) {
      labelSpan.textContent = `Ask ${activeProvider.name}`;
    }
    pillBtn.setAttribute('aria-label', `Ask ${activeProvider.name} about selected text`);
    iconSvg.style.color = activeProvider.accent || '#10a37f';
    pillBtn.style.setProperty('--ask-accent', activeProvider.accent || '#10a37f');
    renderProviderIconSvg();
  }

  function refreshSettingsFromBackground() {
    try {
      chrome.runtime?.sendMessage?.({ type: 'GET_SETTINGS' }, (res) => {
        void chrome.runtime?.lastError;
        if (!res) return;
        if (res.settings && typeof res.settings.enabled === 'boolean') {
          isEnabled = res.settings.enabled;
          if (!isEnabled) hidePopup();
        }
        if (res.providerInfo) {
          activeProvider = res.providerInfo;
          applyProviderToPill();
        }
      });
    } catch {}
  }

  refreshSettingsFromBackground();

  try {
    chrome.storage?.onChanged?.addListener((changes, areaName) => {
      if (areaName !== 'sync') return;
      if (changes.enabled) {
        isEnabled = Boolean(changes.enabled.newValue);
        if (!isEnabled) hidePopup();
      }
      if (changes.provider) {
        refreshSettingsFromBackground();
      }
    });
  } catch {}

  function ensurePopupElements() {
    if (hostEl && document.documentElement.contains(hostEl)) return;

    hostEl = document.createElement('div');
    hostEl.id = 'ask-ai-floating-host';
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
        --ask-accent: #10a37f;
        position: fixed;
        top: 0;
        left: 0;
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 6px 12px;
        border-radius: 8px;
        border: 1px solid rgba(255, 255, 255, 0.16);
        background: rgba(34, 35, 39, 0.96);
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
        transition: background-color 120ms ease, border-color 120ms ease, transform 90ms ease;
        white-space: nowrap;
        margin: 0;
        outline: none;
      }
      .ask-pill:hover {
        background: rgba(48, 50, 56, 0.98);
        border-color: var(--ask-accent);
      }
      .ask-pill:active {
        transform: scale(0.97);
      }
      .ask-pill.sent {
        border-color: var(--ask-accent);
        background: rgba(24, 48, 44, 0.96);
      }
      .ask-icon {
        width: 14px;
        height: 14px;
        flex-shrink: 0;
        color: var(--ask-accent);
      }
    `;

    pillBtn = document.createElement('button');
    pillBtn.type = 'button';
    pillBtn.className = 'ask-pill';

    iconSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    iconSvg.setAttribute('viewBox', '0 0 24 24');
    iconSvg.classList.add('ask-icon');

    labelSpan = document.createElement('span');
    pillBtn.append(iconSvg, labelSpan);
    applyProviderToPill();

    // Prevent mousedown from clearing selection before click fires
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
        pillBtn.classList.remove('sent');
        applyProviderToPill();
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
      const msg = {
        type: 'ASK_AI',
        text,
        skipOpen: openedDirectly,
        pageTitle: document.title || '',
        pageUrl: window.location.href || '',
      };
      if (extensionTabId !== null) {
        msg.tabId = extensionTabId;
      }
      chrome.runtime.sendMessage(msg);
    } catch (err) {
      console.warn('[AskAI] Failed to send selection:', err);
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
    applyProviderToPill();
    hostEl.style.display = 'block';
    pillBtn.style.visibility = 'hidden';

    const btnRect = pillBtn.getBoundingClientRect();
    const btnWidth = btnRect.width || 124;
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
  } catch {}
})();
