import { DEFAULT_PROVIDER_ID } from './constants.js';
import { getProvider, normalizeProviderSessionUrl } from './providers.js';

const STORAGE_KEY = 'tabSessionsV2';

/**
 * Manages per-tab AI side panel sessions so each webpage/PDF keeps its own
 * active chat conversation while the sidebar is open, and opens a fresh chat
 * session when switching to a different PDF/document, changing AI agent, or after closing.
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
            const provider = getProvider(val.providerId);
            this.sessions.set(tabId, {
              tabId,
              providerId: provider.id,
              docKey: val.docKey || '',
              isOpen: Boolean(val.isOpen),
              activeChatUrl: val.activeChatUrl || provider.homeUrl,
              pendingPrompt: val.pendingPrompt || null,
            });
          }
        }
      }
    } catch (err) {
      console.warn('[AskAI] Session hydrate failed:', err);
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
      console.warn('[AskAI] Session persist failed:', err);
    }
  }

  getSession(tabId) {
    return this.sessions.get(tabId) || null;
  }

  /**
   * Registers an Ask AI request for a tab.
   * Reuses the active chat session when both docKey and providerId match;
   * creates a brand-new chat session when docKey or providerId changed or no session exists.
   */
  requestAsk(tabId, docKey, providerId, promptPayload, isPortConnected = false) {
    const provider = getProvider(providerId);
    const existing = this.sessions.get(tabId);
    const sameDoc = existing && (!docKey || !existing.docKey || existing.docKey === docKey);
    const sameProvider = existing && existing.providerId === provider.id;

    let session;
    if (sameDoc && sameProvider) {
      session = {
        ...existing,
        providerId: provider.id,
        docKey: docKey || existing.docKey,
        isOpen: true,
        pendingPrompt: isPortConnected ? null : promptPayload,
      };
    } else {
      session = {
        tabId,
        providerId: provider.id,
        docKey: docKey || '',
        isOpen: true,
        activeChatUrl: provider.homeUrl,
        pendingPrompt: isPortConnected ? null : promptPayload,
      };
    }

    this.sessions.set(tabId, session);
    void this.persist();
    return {
      session,
      reuseConnectedSession: Boolean(isPortConnected && sameDoc && sameProvider),
    };
  }

  onPanelConnected(tabId, fallbackProviderId = DEFAULT_PROVIDER_ID) {
    const existing = this.sessions.get(tabId);
    if (!existing) {
      const provider = getProvider(fallbackProviderId);
      const created = {
        tabId,
        providerId: provider.id,
        docKey: '',
        isOpen: true,
        activeChatUrl: provider.homeUrl,
        pendingPrompt: null,
      };
      this.sessions.set(tabId, created);
      void this.persist();
      return {
        providerId: provider.id,
        activeChatUrl: provider.homeUrl,
        pendingPrompt: null,
      };
    }

    const provider = getProvider(existing.providerId || fallbackProviderId);
    const pendingPrompt = existing.pendingPrompt || null;
    existing.isOpen = true;
    existing.pendingPrompt = null;
    void this.persist();

    return {
      providerId: provider.id,
      activeChatUrl: existing.activeChatUrl || provider.homeUrl,
      pendingPrompt,
    };
  }

  updateChatUrl(tabId, rawUrl) {
    const session = this.sessions.get(tabId);
    if (!session) return;
    session.activeChatUrl = normalizeProviderSessionUrl(session.providerId, rawUrl);
    void this.persist();
  }

  requestNewChat(tabId, providerId = null) {
    const session = this.sessions.get(tabId);
    if (!session) return null;
    const targetProvider = getProvider(providerId || session.providerId);
    session.providerId = targetProvider.id;
    session.activeChatUrl = targetProvider.homeUrl;
    session.pendingPrompt = null;
    void this.persist();
    return session;
  }

  /**
   * Switches a tab's active AI provider cleanly (e.g., when user switches agent in popup.html).
   */
  switchProvider(tabId, providerId) {
    const provider = getProvider(providerId);
    const existing = this.sessions.get(tabId);
    if (!existing) return null;
    if (existing.providerId === provider.id) return existing;

    existing.providerId = provider.id;
    existing.activeChatUrl = provider.homeUrl;
    existing.pendingPrompt = null;
    void this.persist();
    return existing;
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
   * Explicit close on active tab (or closed tab) resets session and disables panel;
   * temporary tab switch preserves activeChatUrl for resume.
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
