# Ask AI Sidebar (Chrome & Brave Extension)

Select text on **any webpage or PDF** to pop up **`Ask ChatGPT` / `Ask Gemini` / `Ask Claude` / `Ask Kimi`** right above your selection, open the live AI web tab inside your browser Side Panel, and automatically send your question — **no API key required**.

---

## Screenshots

> Drop your screenshots into `docs/screenshots/` (or replace the image paths below) to showcase each workflow.

### 1. Floating `Ask <Agent>` Selection Popup on Webpages
<!-- Replace placeholder below with your webpage popup screenshot, e.g.: ![Floating Ask AI Popup](docs/screenshots/webpage-popup.png) -->
```markdown
![Floating Ask AI Popup](docs/screenshots/webpage-popup.png)
```
*Space reserved for webpage text-selection popup screenshot.*

---

### 2. PDF Text Selection Popup + Live Side Panel
<!-- Replace placeholder below with your PDF + Sidebar screenshot, e.g.: ![PDF Selection and Side Panel](docs/screenshots/pdf-sidebar.png) -->
```markdown
![PDF Selection and Side Panel](docs/screenshots/pdf-sidebar.png)
```
*Space reserved for PDF text-selection + open AI sidebar screenshot.*

---

### 3. Extension Popup & Persistent AI Agent Selector
<!-- Replace placeholder below with your Popup UI screenshot, e.g.: ![Popup AI Agent Selector](docs/screenshots/popup-selector.png) -->
```markdown
![Popup AI Agent Selector](docs/screenshots/popup-selector.png)
```
*Space reserved for extension popup UI screenshot.*

---

## Key Features

- **No API Keys Needed:** Embeds the live official web interface of your chosen AI inside the Chrome/Brave Side Panel using your existing browser login session.
- **Persistent AI Agent Switcher & Dynamic Logos:** Pick your preferred AI once in the extension popup (**ChatGPT**, **Gemini**, **Claude**, **Kimi**, **Perplexity**, or **Grok**) — it stays selected across tabs and restarts until you change it, and automatically updates the browser toolbar icon, popup logo, side panel icon, PDF toolbar icon, and floating pill logo.
- **Floating `Ask <Agent>` Popup on Both Webpages & PDFs:**
  - **Enhanced PDF viewer (ON by default):** Opens web and local `file:///` PDFs with a selectable text layer so highlighting text shows the exact same floating **`Ask <Agent>`** pill above your selection (plus a **Native** toolbar button to switch any single PDF back to the browser's built-in viewer).
  - **Built-in Browser PDF Viewer Mode (Toggle OFF anytime):** Uncheck **Enhanced PDF viewer** in the popup to use Chrome/Brave's built-in PDF viewer everywhere (where **Right-click -> `Ask <Agent>`** still opens the sidebar and sends your selection).
- **Continuous Chat While Sidebar Is Open:** Highlighting more text and clicking **`Ask <Agent>`** while the sidebar is active pastes and sends into the **same active chat session** until you explicitly click **+ New Chat** (or start a new chat in the AI interface).
- **Automatic Per-Tab / Per-PDF Lifecycle:**
  - Closing the sidebar (`×`) or closing the PDF/tab closes that tab's sidebar and clears its session.
  - Opening or switching to a different PDF/tab starts a **brand-new chat session** isolated to that document.
  - Navigating the same tab to a different PDF/page closes the previous sidebar and resets the session.

---

## Supported AI Agents

| Agent | Web Interface Loaded | Conversation Continuity |
| :--- | :--- | :--- |
| **ChatGPT** | `https://chatgpt.com/` | Preserves `/c/...` thread per tab |
| **Gemini** | `https://gemini.google.com/app` | Preserves `/app/...` thread per tab |
| **Claude** | `https://claude.ai/new` | Preserves `/chat/...` thread per tab |
| **Kimi** | `https://www.kimi.ai/` | Preserves `/chat/...` thread per tab |
| **Perplexity** | `https://www.perplexity.ai/` | Preserves `/search/...` thread per tab |
| **Grok** | `https://grok.com/` | Preserves `/c/...` or `/chat/...` thread per tab |

---

## Installation (Chrome & Brave)

1. Open `brave://extensions` (Brave) or `chrome://extensions` (Chrome).
2. Turn ON **Developer mode** in the top-right corner.
3. Click **Load unpacked** and select this folder (`Ask-Extension`).
4. **Important for local `file:///` PDFs:** Click **Details** on **Ask AI Sidebar** and turn ON **Allow access to file URLs**, then refresh your open PDF tab (`F5`). *(If this toggle is off, the popup displays an **Enable local PDF access** reminder with a 1-click **Details** shortcut.)*
5. Sign into your preferred AI site (`chatgpt.com`, `gemini.google.com`, `claude.ai`, `kimi.ai`, `perplexity.ai`, or `grok.com`) in a normal browser tab first.

### Brave Shields / Cookie Troubleshooting
If an AI site gets stuck on a login screen inside the Side Panel iframe in **Brave**:
1. Open that AI site (e.g. `https://chatgpt.com`) in a normal tab.
2. Click the **Brave Shields** (lion) icon in the address bar -> **Advanced Controls** -> set cookies to **Allow all cookies** (or toggle Shields down for that AI domain).
3. Click **Reload** (`↻`) in the Side Panel header.

---

## Project Structure

- `manifest.json` — Manifest V3 configuration (permissions, content scripts, DNR rules, commands)
- `background.js` — Service worker managing per-tab side panels, context menu updates, PDF mode routing, and session lifecycles
- `shared/providers.js` — Single registry of AI agents (`chatgpt`, `gemini`, `claude`, `kimi`, `perplexity`, `grok`), URLs, and DOM selectors
- `shared/session-manager.js` — Per-tab/per-document session isolation state machine
- `shared/url-utils.js` — PDF detection, viewer URL mapping, document key normalization, and prompt formatting
- `content/selection-popup.js` — Shadow DOM floating `Ask <Agent>` selection pill for webpages and the PDF viewer
- `content/ai-injector.js` — Side-panel-only prompt injector & auto-submitter for all supported AI agents
- `pdf-viewer/` — Optional bundled PDF.js viewer enabling the floating `Ask <Agent>` selection popup on local & web PDFs
- `sidepanel/` — Side Panel container hosting the live AI web iframe and `+ New Chat` / reload / open-in-tab controls
- `popup/` — Extension popup UI with persistent AI agent selector, toggles (including **Enhanced PDF viewer**), and prompt prefix chips
- `dnr/rules.json` — `declarativeNetRequest` rules removing `sub_frame` framing headers for supported AI origins
- `tests/` — Node unit & lifecycle tests (`node --test tests/*.test.mjs`)

---

## Running Tests & Packaging for Release

```powershell
npm test
npm run pack
```

- `npm test` runs all unit, lifecycle, integrity, and security tests (`node --test tests/*.test.mjs`).
- `npm run pack` builds a clean store-ready archive in `dist/ask-ai-sidebar-v1.2.0.zip` containing only runtime extension files.
