import { DEFAULT_PROVIDER_ID, MSG, PDF_VIEWER_PATH } from '../shared/constants.js';
import { getProvider, PROVIDER_LIST } from '../shared/providers.js';

const fileAccessCard = document.getElementById('file-access-card');
const btnExtSettings = document.getElementById('btn-ext-settings');
const headerLogo = document.getElementById('header-logo');
const headerTitle = document.getElementById('header-title');
const providerGrid = document.getElementById('provider-grid');
const activePill = document.getElementById('active-pill');
const popupDesc = document.getElementById('popup-desc');
const optEnabled = document.getElementById('opt-enabled');
const optPdf = document.getElementById('opt-pdf');
const optAutoSend = document.getElementById('opt-autosend');
const optPrefix = document.getElementById('opt-prefix');
const btnOpenSidebar = document.getElementById('btn-open-sidebar');
const btnOpenPdf = document.getElementById('btn-open-pdf');
const btnOpenLogin = document.getElementById('btn-open-login');
const chips = document.querySelectorAll('.chip');

let activeTabId = null;
let selectedProviderId = DEFAULT_PROVIDER_ID;

function renderProviderCards() {
  const fragment = document.createDocumentFragment();
  for (const provider of PROVIDER_LIST) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'provider-card';
    card.dataset.providerId = provider.id;
    card.setAttribute('role', 'radio');
    card.setAttribute('aria-checked', 'false');
    card.style.setProperty('--card-accent', provider.accent);

    const avatar = document.createElement('span');
    avatar.className = 'provider-avatar';
    const img = document.createElement('img');
    img.className = 'provider-logo';
    img.src = `../icons/${provider.id}/icon32.png`;
    img.alt = `${provider.name} logo`;
    avatar.appendChild(img);

    const info = document.createElement('span');
    info.className = 'provider-info';

    const name = document.createElement('span');
    name.className = 'provider-name';
    name.textContent = provider.name;

    const tag = document.createElement('span');
    tag.className = 'provider-tag';
    tag.textContent = provider.tagline;

    info.append(name, tag);

    const check = document.createElement('span');
    check.className = 'provider-check';
    check.textContent = '✓';

    card.append(avatar, info, check);
    card.addEventListener('click', () => {
      if (selectedProviderId === provider.id) return;
      applySelectedProvider(provider.id);
      updateSetting({ provider: provider.id });
    });

    fragment.appendChild(card);
  }
  providerGrid.replaceChildren(fragment);
}

function applySelectedProvider(providerId) {
  const provider = getProvider(providerId);
  selectedProviderId = provider.id;

  document.documentElement.style.setProperty('--accent', provider.accent);
  headerLogo.src = `../icons/${provider.id}/icon48.png`;
  headerLogo.alt = `${provider.name} logo`;
  headerTitle.textContent = `Ask ${provider.name}`;
  activePill.textContent = provider.name;
  activePill.style.background = `color-mix(in srgb, ${provider.accent} 18%, transparent)`;
  popupDesc.textContent = `Show floating "Ask ${provider.name}" button on text select`;
  btnOpenSidebar.textContent = `Open ${provider.name} Sidebar`;
  btnOpenSidebar.style.color = provider.id === 'grok' ? '#09090b' : '#ffffff';
  btnOpenLogin.textContent = `Open ${provider.name} Tab`;

  for (const card of providerGrid.querySelectorAll('.provider-card')) {
    const isSelected = card.dataset.providerId === provider.id;
    card.classList.toggle('selected', isSelected);
    card.setAttribute('aria-checked', String(isSelected));
  }
}

function syncPrefixChips(prefixValue) {
  const normalized = (prefixValue || '').trim();
  for (const chip of chips) {
    const chipVal = (chip.dataset.prefix || '').trim();
    chip.classList.toggle('active', chipVal === normalized);
  }
}

function updateSetting(patch) {
  chrome.runtime.sendMessage({
    type: MSG.UPDATE_SETTINGS,
    patch,
    activeTabId,
  });
}

async function init() {
  renderProviderCards();

  const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
  activeTabId = activeTab?.id ?? null;

  chrome.runtime.sendMessage({ type: MSG.GET_STATUS, tabId: activeTabId }, (res) => {
    void chrome.runtime.lastError;
    if (!res) {
      applySelectedProvider(DEFAULT_PROVIDER_ID);
      syncPrefixChips('');
      return;
    }

    const { settings, fileSchemeAllowed } = res;
    applySelectedProvider(settings.provider || DEFAULT_PROVIDER_ID);
    optEnabled.checked = settings.enabled !== false;
    optPdf.checked = settings.interceptPdf !== false;
    optAutoSend.checked = settings.autoSend !== false;
    optPrefix.value = settings.promptPrefix || '';
    syncPrefixChips(optPrefix.value);
    fileAccessCard.classList.toggle('hidden', Boolean(fileSchemeAllowed));
  });
}

optEnabled.addEventListener('change', () => updateSetting({ enabled: optEnabled.checked }));
optPdf.addEventListener('change', () => updateSetting({ interceptPdf: optPdf.checked }));
optAutoSend.addEventListener('change', () => updateSetting({ autoSend: optAutoSend.checked }));

let prefixTimer = null;
optPrefix.addEventListener('input', () => {
  syncPrefixChips(optPrefix.value);
  clearTimeout(prefixTimer);
  prefixTimer = setTimeout(() => {
    updateSetting({ promptPrefix: optPrefix.value });
  }, 180);
});

for (const chip of chips) {
  chip.addEventListener('click', () => {
    const val = chip.dataset.prefix || '';
    optPrefix.value = val;
    syncPrefixChips(val);
    updateSetting({ promptPrefix: val });
  });
}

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

btnOpenPdf.addEventListener('click', () => {
  chrome.tabs.create({ url: chrome.runtime.getURL(PDF_VIEWER_PATH) });
  window.close();
});

btnOpenLogin.addEventListener('click', () => {
  const provider = getProvider(selectedProviderId);
  chrome.tabs.create({ url: provider.homeUrl });
});

void init();
