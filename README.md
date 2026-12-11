# Ask ChatGPT Sidebar (Chrome / Brave Extension)

Select any text on a webpage or PDF to open a live ChatGPT sidebar (`https://chatgpt.com`) and automatically paste & send your question — **no API key required**.

## Features

1. **Floating `Ask ChatGPT` Selection Popup (Webpages & PDFs):**
   - Select text on any webpage or PDF and click the floating **Ask ChatGPT** pill right above your selection (or right-click -> *Ask ChatGPT* / press `Alt+G`).
2. **Real Live ChatGPT Tab in the Side Panel (No API Key):**
   - Opens your actual logged-in `https://chatgpt.com` session inside the browser Side Panel.
3. **Continues the Same Chat While Sidebar Is Open:**
   - Selecting more text and clicking **Ask ChatGPT** while the sidebar is active pastes & sends into the **same active conversation** until you explicitly click **+ New Chat** (or start a new chat in ChatGPT).
4. **Per-Tab / Per-PDF Lifecycle:**
   - Closing the sidebar or closing the PDF/tab closes that tab's sidebar.
   - Opening or switching to another PDF starts a **brand-new ChatGPT session** isolated to that PDF.

## Installation (Brave / Chrome)

1. Open `brave://extensions` (or `chrome://extensions`).
2. Enable **Developer mode** (top right).
3. Click **Load unpacked** and select this folder: `c:\Users\Sahil\Desktop\Ask-Extension`.
4. **Important for local `file://` PDFs:** Click **Details** on **Ask ChatGPT Sidebar** and turn ON **Allow access to file URLs** so the floating `Ask ChatGPT` selection popup works automatically on local PDF files (`file:///.../*.pdf`).
5. Make sure you are signed into [chatgpt.com](https://chatgpt.com) in a regular browser tab.
   - *Brave tip:* If `chatgpt.com` stays on a login loop inside the sidebar iframe, open `chatgpt.com` in a normal tab, click the **Brave Shields** lion icon -> **Advanced Controls** -> set cookies to **Allow all cookies** (or lower Shields for `chatgpt.com`), or whitelist `[*.]chrome-extension://<extension-id>` under `brave://settings/cookies`.
