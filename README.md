# Ask AI Sidebar (Chrome & Brave Extension)

Select text on **any webpage or PDF** to pop up **`Ask ChatGPT` / `Ask Gemini` / `Ask Claude` / `Ask Kimi`** right above your selection, open the live AI web tab inside your browser Side Panel, and automatically send your question — **no API key required**.

---

## Screenshots

### 1. Floating `Ask <Agent>` Selection Popup on Webpages
<img width="1442" height="632" alt="Screenshot 2026-12-12 002908" src="https://github.com/user-attachments/assets/69813549-8f1e-469e-8d83-f6a05d084137" />


---

### 2. PDF Text Selection Popup + Live Side Panel
<img width="1917" height="888" alt="Screenshot 2026-12-12 003339" src="https://github.com/user-attachments/assets/4a8a055e-33fe-4498-b2a4-5e5ef7d15fd1" />

---
### 3. Extension Popup & Persistent AI Agent Selector
<img width="760" height="902" alt="Screenshot 2026-12-12 003227" src="https://github.com/user-attachments/assets/3f49331c-cf57-4ef0-85d4-f40a25a8768e" />

---

## Installation

### Option 1: Install from Source (Load Unpacked — Chrome / Brave / Edge)

1. **Download or clone this repository:**
   ```bash
   git clone <your-repo-url>
   cd Ask-Extension
   ```
   *(Or download and extract the ZIP archive to a folder on your computer.)*

2. **Open the Extensions page in your browser:**
   - **Brave:** `brave://extensions`
   - **Google Chrome:** `chrome://extensions`
   - **Microsoft Edge:** `edge://extensions`

3. **Enable Developer Mode:**
   - Turn **ON** the **Developer mode** toggle in the top-right corner.

4. **Load the extension:**
   - Click **Load unpacked** and select the extracted `Ask-Extension` folder (the folder containing `manifest.json`).

5. **Enable Local PDF (`file:///`) Support:**
   - Click **Details** on the **Ask AI Sidebar** card.
   - Scroll down and turn **ON** **Allow access to file URLs**.
   - Refresh (`F5`) any local PDF tab you already had open so it switches to the **Enhanced PDF viewer** and shows the floating **`Ask <Agent>`** selection button.
   - *(Tip: If this permission is off, the extension popup shows an **Enable local PDF access** banner with a 1-click **Details** shortcut.)*

6. **Sign into your preferred AI assistant:**
   - Open and log into whichever AI you want to use in a regular browser tab first (no API key is required):
     - **ChatGPT:** https://chatgpt.com/
     - **Gemini:** https://gemini.google.com/app
     - **Claude:** https://claude.ai/new
     - **Kimi:** https://www.kimi.ai/
     - **Perplexity:** https://www.perplexity.ai/
     - **Grok:** https://grok.com/

7. **Pin & choose your AI agent:**
   - Pin **Ask AI Sidebar** to your browser toolbar, click the icon, and select your default AI agent. Your selection (and toolbar icon) stays saved across tabs and browser restarts until you change it.

---

### Option 2: Install from Release Archive (`.zip`)

1. Build or download `ask-ai-sidebar-v1.2.0.zip` (`npm run pack` generates it in `dist/`).
2. Extract the `.zip` into a permanent folder.
3. Follow **Steps 2–7** above using the extracted folder.

---

### Troubleshooting (Brave Browser)

If an AI site stays on a login loop inside the Side Panel in **Brave**:
1. Open that AI website (e.g. `https://chatgpt.com`) in a normal browser tab.
2. Click the **Brave Shields** (lion) icon in the address bar -> **Advanced Controls** -> set cookies to **Allow all cookies** (or toggle Shields down for that AI domain).
3. Click **Reload** (`↻`) in the Side Panel header.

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
