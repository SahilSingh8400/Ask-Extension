import { CHATGPT_HOME_URL, MSG, PDF_VIEWER_PATH } from '../shared/constants.js';

const fileAccessCard = document.getElementById('file-access-card');
const btnExtSettings = document.getElementById('btn-ext-settings');
const optEnabled = document.getElementById('opt-enabled');
const optAutoSend = document.getElementById('opt-autosend');
const optPdf = document.getElementById('opt-pdf');
const optPrefix = document.getElementById('opt-prefix');
const btnOpenSidebar = document.getElementById('btn-open-sidebar');
const btnOpenPdfViewer = document.getElementById('btn-open-pdf-viewer');
const btnOpenChatGpt = document.getElementById('btn-open-chatgpt');

let activeTabId = null;

function updateSetting(patch) {
  chrome.runtime.sendMessage({ type: MSG.UPDATE_SETTINGS, patch });
}

async function init() {
  const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
  activeTabId = activeTab?.id ?? null;

  chrome.runtime.sendMessage({ type: MSG.GET_STATUS, tabId: activeTabId }, (res) => {
    void chrome.runtime.lastError;
    if (!res) return;

    const { settings, fileSchemeAllowed } = res;
    optEnabled.checked = settings.enabled !== false;
    optAutoSend.checked = settings.autoSend !== false;
    optPdf.checked = settings.interceptPdf !== false;
    optPrefix.value = settings.promptPrefix || '';

    fileAccessCard.classList.toggle('hidden', Boolean(fileSchemeAllowed));
  });
}

optEnabled.addEventListener('change', () => updateSetting({ enabled: optEnabled.checked }));
optAutoSend.addEventListener('change', () => updateSetting({ autoSend: optAutoSend.checked }));
optPdf.addEventListener('change', () => updateSetting({ interceptPdf: optPdf.checked }));

let prefixTimer = null;
optPrefix.addEventListener('input', () => {
  clearTimeout(prefixTimer);
  prefixTimer = setTimeout(() => {
    updateSetting({ promptPrefix: optPrefix.value });
  }, 200);
});

btnExtSettings.addEventListener('click', () => {
  chrome.tabs.create({ url: `chrome://extensions/?id=${chrome.runtime.id}` });
});

btnOpenSidebar.addEventListener('click', () => {
  if (activeTabId === null) return;
  chrome.sidePanel.setOptions({
    tabId: activeTabId,
    path: `sidepanel/sidepanel.html?tabId=${activeTabId}`,
    enabled: true,
  });
  chrome.sidePanel
    .open({ tabId: activeTabId })
    .catch(() => {
      chrome.runtime.sendMessage({ type: MSG.OPEN_PANEL_EMPTY, tabId: activeTabId });
    })
    .finally(() => window.close());
});

btnOpenPdfViewer.addEventListener('click', () => {
  chrome.tabs.create({ url: chrome.runtime.getURL(PDF_VIEWER_PATH) });
  window.close();
});

btnOpenChatGpt.addEventListener('click', () => {
  chrome.tabs.create({ url: CHATGPT_HOME_URL });
  window.close();
});

void init();
