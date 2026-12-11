import { CHATGPT_HOME_URL } from './constants.js';
import { normalizeChatGptSessionUrl } from './url-utils.js';

const STORAGE_KEY = 'tabSessionsV1';

/**
 * Manages per-tab ChatGPT side panel sessions so each webpage/PDF keeps its own
 * active chat conversation while the sidebar is open, and opens a fresh chat
 * session when switching to a different PDF/document or after closing.
 */
export class TabSessionManager {
  constructor(storageAdapter = null) {
    this.sessions = new Map();
    this.storage = storageAdapter;
    this.hydrated = false;
  }

  async hydrate() {
    if (this.hydrated || !this.storage) {
      this.hydrated = true;
      return;
    }
    try {
      const data = await this.storage.get(STORAGE_KEY);
      const saved = data?.[STORAGE_KEY];
      if (saved && typeof saved === 'object') {
        for (const [key, val] of Object.entries(saved)) {
          const tabId = Number(key);
          if (Number.isInteger(tabId) && val && typeof val === 'object') {
            this.sessions.set(tabId, {
              tabId,
              docKey: val.docKey || '',
              isOpen: Boolean(val.isOpen),
              activeChatUrl: val.activeChatUrl || CHATGPT_HOME_URL,
              pendingPrompt: val.pendingPrompt || null,
            });
          }
        }
      }
    } catch (err) {
      console.warn('[AskChatGPT] Session hydrate failed:', err);
    } finally {
      this.hydrated = true;
    }
  }

  async persist() {
    if (!this.storage) return;
    const obj = {};
    for (const [tabId, session] of this.sessions.entries()) {
      obj[String(tabId)] = session;
    }
    try {
      await this.storage.set({ [STORAGE_KEY]: obj });
    } catch (err) {
      console.warn('[AskChatGPT] Session persist failed:', err);
    }
  }

  getSession(tabId) {
    return this.sessions.get(tabId) || null;
  }

  /**
   * Registers an Ask ChatGPT request for a tab.
   * Reuses the active chat session when docKey matches and the sidebar session exists;
   * creates a brand-new chat session when docKey changed or no session is active.
   */
  requestAsk(tabId, docKey, promptPayload, isPortConnected = false) {
    const existing = this.sessions.get(tabId);
    const sameDoc = existing && (!docKey || !existing.docKey || existing.docKey === docKey);

    let session;
    if (sameDoc) {
      session = {
        ...existing,
        docKey: docKey || existing.docKey,
        isOpen: true,
        pendingPrompt: isPortConnected ? null : promptPayload,
      };
    } else {
      session = {
        tabId,
        docKey: docKey || '',
        isOpen: true,
        activeChatUrl: CHATGPT_HOME_URL,
        pendingPrompt: isPortConnected ? null : promptPayload,
      };
    }

    this.sessions.set(tabId, session);
    void this.persist();
    return {
      session,
      reuseConnectedSession: Boolean(isPortConnected && sameDoc),
    };
  }

  onPanelConnected(tabId) {
    const existing = this.sessions.get(tabId);
    if (!existing) {
      const created = {
        tabId,
        docKey: '',
        isOpen: true,
        activeChatUrl: CHATGPT_HOME_URL,
        pendingPrompt: null,
      };
      this.sessions.set(tabId, created);
      void this.persist();
      return {
        activeChatUrl: CHATGPT_HOME_URL,
        pendingPrompt: null,
      };
    }

    const pendingPrompt = existing.pendingPrompt || null;
    existing.isOpen = true;
    existing.pendingPrompt = null;
    void this.persist();

    return {
      activeChatUrl: existing.activeChatUrl || CHATGPT_HOME_URL,
      pendingPrompt,
    };
  }

  updateChatUrl(tabId, rawUrl) {
    const session = this.sessions.get(tabId);
    if (!session) return;
    session.activeChatUrl = normalizeChatGptSessionUrl(rawUrl);
    void this.persist();
  }

  requestNewChat(tabId) {
    const session = this.sessions.get(tabId);
    if (session) {
      session.activeChatUrl = CHATGPT_HOME_URL;
      session.pendingPrompt = null;
      void this.persist();
    }
  }

  /**
   * Checks whether a document navigation inside an existing tab changed to a different PDF/page.
   * Returns true if an active session existed and was closed/reset due to document change.
   */
  handleDocumentChanged(tabId, newDocKey) {
    const existing = this.sessions.get(tabId);
    if (!existing) return false;
    if (!newDocKey || !existing.docKey || existing.docKey === newDocKey) {
      if (!existing.docKey && newDocKey) {
        existing.docKey = newDocKey;
        void this.persist();
      }
      return false;
    }

    this.sessions.delete(tabId);
    void this.persist();
    return true;
  }

  /**
   * Handles side panel port disconnect.
   * When the user explicitly closed the sidebar on the active tab (or tab was closed),
   * deletes the session and instructs caller to disable the per-tab panel.
   * When the user only switched to another tab, preserves activeChatUrl for resume.
   */
  handlePanelDisconnected(tabId, tabStillActiveOnWindow) {
    const existing = this.sessions.get(tabId);
    if (!existing) {
      return { shouldDisablePanel: tabStillActiveOnWindow };
    }

    if (tabStillActiveOnWindow) {
      this.sessions.delete(tabId);
      void this.persist();
      return { shouldDisablePanel: true };
    }

    existing.isOpen = false;
    void this.persist();
    return { shouldDisablePanel: false };
  }

  removeTab(tabId) {
    if (this.sessions.delete(tabId)) {
      void this.persist();
      return true;
    }
    return false;
  }
}
