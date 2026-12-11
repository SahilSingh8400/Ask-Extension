import { MSG } from '../shared/constants.js';

const pdfjsLib = await import('./vendor/pdf.min.mjs');
globalThis.pdfjsLib = pdfjsLib;
pdfjsLib.GlobalWorkerOptions.workerSrc = './worker-wrapper.mjs';

const pdfjsViewer = await import('./vendor/pdf_viewer.mjs');

const container = document.getElementById('viewerContainer');
const viewerEl = document.getElementById('viewer');
const pdfBrandIcon = document.getElementById('pdf-brand-icon');
const docTitleEl = document.getElementById('doc-title');

function syncViewerBrandIcon() {
  try {
    chrome.runtime?.sendMessage?.({ type: MSG.GET_SETTINGS }, (res) => {
      void chrome.runtime?.lastError;
      const id = res?.providerInfo?.id || res?.settings?.provider || 'chatgpt';
      if (pdfBrandIcon) {
        pdfBrandIcon.src = `../icons/${id}/icon32.png`;
        pdfBrandIcon.alt = `${res?.providerInfo?.name || 'AI'} logo`;
      }
    });
  } catch {}
}

syncViewerBrandIcon();
try {
  chrome.storage?.onChanged?.addListener((changes, areaName) => {
    if (areaName === 'sync' && changes.provider) {
      syncViewerBrandIcon();
    }
  });
} catch {}
const pageNumInput = document.getElementById('page-num');
const pageCountEl = document.getElementById('page-count');
const zoomSelect = document.getElementById('zoom-select');
const btnPrev = document.getElementById('btn-prev');
const btnNext = document.getElementById('btn-next');
const btnZoomIn = document.getElementById('btn-zoom-in');
const btnZoomOut = document.getElementById('btn-zoom-out');
const btnRotate = document.getElementById('btn-rotate');
const btnFindToggle = document.getElementById('btn-find-toggle');
const btnOpenFile = document.getElementById('btn-open-file');
const filePicker = document.getElementById('file-picker');
const btnDownload = document.getElementById('btn-download');
const btnPrint = document.getElementById('btn-print');
const btnNative = document.getElementById('btn-native');

const findBar = document.getElementById('find-bar');
const findInput = document.getElementById('find-input');
const findResults = document.getElementById('find-results');
const btnFindPrev = document.getElementById('btn-find-prev');
const btnFindNext = document.getElementById('btn-find-next');
const btnFindClose = document.getElementById('btn-find-close');

const statusOverlay = document.getElementById('status-overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlayMsg = document.getElementById('overlay-msg');
const overlayActions = document.getElementById('overlay-actions');
const btnOverlayOpen = document.getElementById('btn-overlay-open');
const btnOverlayNative = document.getElementById('btn-overlay-native');

const eventBus = new pdfjsViewer.EventBus();
const linkService = new pdfjsViewer.PDFLinkService({ eventBus });
const findController = new pdfjsViewer.PDFFindController({
  eventBus,
  linkService,
});

const pdfViewer = new pdfjsViewer.PDFViewer({
  container,
  viewer: viewerEl,
  eventBus,
  linkService,
  findController,
});
linkService.setViewer(pdfViewer);

let currentPdfDoc = null;
let currentSourceUrl = '';
let currentFilename = 'document.pdf';
let currentBlobUrl = '';

function isSafePdfUrl(url) {
  if (!url || typeof url !== 'string') return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' || parsed.protocol === 'file:';
  } catch {
    return false;
  }
}

function parseUrlParams() {
  const params = new URLSearchParams(window.location.search);
  const rawFile = params.get('file') || '';
  const safeFile = isSafePdfUrl(rawFile) ? rawFile : '';
  let initialPage = 1;
  if (safeFile) {
    const hashMatch = safeFile.match(/#.*?page=(\d+)/i) || window.location.hash.match(/page=(\d+)/i);
    if (hashMatch) {
      initialPage = Math.max(1, Number(hashMatch[1]) || 1);
    }
  }
  return { rawFile: safeFile, initialPage };
}

function deriveFilename(url) {
  if (!url) return 'document.pdf';
  try {
    const parsed = new URL(url);
    const parts = parsed.pathname.split('/').filter(Boolean);
    const last = parts.pop();
    if (last) return decodeURIComponent(last);
  } catch {}
  return 'document.pdf';
}

function showOverlay(title, message, showButtons = false) {
  overlayTitle.textContent = title;
  overlayMsg.textContent = message;
  overlayActions.classList.toggle('hidden', !showButtons);
  statusOverlay.classList.remove('hidden');
}

function hideOverlay() {
  statusOverlay.classList.add('hidden');
}

function readLocalFileXhr(url) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('GET', url, true);
    xhr.responseType = 'arraybuffer';
    xhr.onload = () => {
      if ((xhr.status === 200 || xhr.status === 0) && xhr.response) {
        resolve(new Uint8Array(xhr.response));
      } else {
        reject(new Error(`XHR failed with status ${xhr.status}`));
      }
    };
    xhr.onerror = () => reject(new Error('XHR network error reading file URL'));
    xhr.send();
  });
}

async function fetchPdfUint8Array(url) {
  try {
    const res = await fetch(url, { credentials: 'include' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return new Uint8Array(await res.arrayBuffer());
  } catch (err) {
    if (url.startsWith('file://')) {
      return await readLocalFileXhr(url);
    }
    throw err;
  }
}

async function openPdfSource({ url = '', data = null, filename = '', initialPage = 1 }) {
  showOverlay('Loading PDF...', 'Preparing selectable text layer for Ask AI.');
  if (currentBlobUrl) {
    URL.revokeObjectURL(currentBlobUrl);
    currentBlobUrl = '';
  }

  try {
    if (currentPdfDoc) {
      await currentPdfDoc.destroy();
      currentPdfDoc = null;
    }

    currentSourceUrl = url || '';
    currentFilename = filename || deriveFilename(url);
    docTitleEl.textContent = currentFilename;
    docTitleEl.title = currentSourceUrl || currentFilename;
    document.title = `${currentFilename} — Ask AI PDF`;

    btnNative.style.display = currentSourceUrl ? '' : 'none';
    btnOverlayNative.style.display = currentSourceUrl ? '' : 'none';

    const docParams = {
      cMapUrl: './vendor/cmaps/',
      cMapPacked: true,
      standardFontDataUrl: './vendor/standard_fonts/',
      wasmUrl: './vendor/wasm/',
      isEvalSupported: false,
      verbosity: pdfjsLib.VerbosityLevel?.ERRORS ?? 0,
    };

    if (data) {
      docParams.data = data;
      const blob = new Blob([data], { type: 'application/pdf' });
      currentBlobUrl = URL.createObjectURL(blob);
    } else if (url.startsWith('file://')) {
      const bytes = await fetchPdfUint8Array(url);
      docParams.data = bytes;
    } else {
      docParams.url = url;
    }

    let loadingTask = pdfjsLib.getDocument(docParams);
    let pdfDocument;
    try {
      pdfDocument = await loadingTask.promise;
    } catch (firstErr) {
      if (!docParams.data && url) {
        const bytes = await fetchPdfUint8Array(url);
        loadingTask = pdfjsLib.getDocument({ ...docParams, url: undefined, data: bytes });
        pdfDocument = await loadingTask.promise;
      } else {
        throw firstErr;
      }
    }

    currentPdfDoc = pdfDocument;
    pdfViewer.setDocument(pdfDocument);
    linkService.setDocument(pdfDocument, null);
    findController.setDocument(pdfDocument);

    pageCountEl.textContent = `/ ${pdfDocument.numPages}`;
    pageNumInput.max = String(pdfDocument.numPages);
    pageNumInput.value = String(Math.min(initialPage, pdfDocument.numPages));

    eventBus.on(
      'pagesinit',
      () => {
        pdfViewer.currentScaleValue = 'auto';
        if (initialPage > 1 && initialPage <= pdfDocument.numPages) {
          pdfViewer.currentPageNumber = initialPage;
        }
        hideOverlay();
      },
      { once: true }
    );
  } catch (err) {
    console.error('[AskChatGPT PDF] Load error:', err);
    const isFile = (url || '').startsWith('file://');
    const helpMsg = isFile
      ? 'To open local file:// PDFs directly, enable "Allow access to file URLs" in extension Details, or pick the file manually below.'
      : `Could not render this PDF (${err?.message || 'unknown error'}). You can try the browser native viewer.`;
    showOverlay('Unable to load PDF', helpMsg, true);
  }
}

eventBus.on('pagechanging', ({ pageNumber }) => {
  pageNumInput.value = String(pageNumber);
});

eventBus.on('scalechanging', ({ presetValue, scale }) => {
  if (presetValue) {
    zoomSelect.value = presetValue;
  } else {
    const rounded = String(Math.round(scale * 100) / 100);
    const option = Array.from(zoomSelect.options).find((o) => o.value === rounded);
    if (option) zoomSelect.value = rounded;
  }
});

eventBus.on('updatefindmatchescount', ({ matchesCount }) => {
  const { current = 0, total = 0 } = matchesCount || {};
  findResults.textContent = `${current} / ${total}`;
});

btnPrev.addEventListener('click', () => pdfViewer.previousPage());
btnNext.addEventListener('click', () => pdfViewer.nextPage());

pageNumInput.addEventListener('change', () => {
  if (!currentPdfDoc) return;
  const target = Math.max(1, Math.min(currentPdfDoc.numPages, Number(pageNumInput.value) || 1));
  pdfViewer.currentPageNumber = target;
});

zoomSelect.addEventListener('change', () => {
  pdfViewer.currentScaleValue = zoomSelect.value;
});

btnZoomIn.addEventListener('click', () => pdfViewer.increaseScale());
btnZoomOut.addEventListener('click', () => pdfViewer.decreaseScale());
btnRotate.addEventListener('click', () => {
  pdfViewer.pagesRotation = (pdfViewer.pagesRotation + 90) % 360;
});

function openFindBar() {
  findBar.classList.remove('hidden');
  findInput.focus();
  findInput.select();
}

function closeFindBar() {
  findBar.classList.add('hidden');
  eventBus.dispatch('findbarclose', { source: window });
  findResults.textContent = '0 / 0';
}

function runFind(type = '', findPrevious = false) {
  const query = findInput.value;
  eventBus.dispatch('find', {
    source: window,
    type,
    query,
    caseSensitive: false,
    entireWord: false,
    highlightAll: true,
    findPrevious,
  });
}

btnFindToggle.addEventListener('click', () => {
  if (findBar.classList.contains('hidden')) openFindBar();
  else closeFindBar();
});
btnFindClose.addEventListener('click', closeFindBar);
findInput.addEventListener('input', () => runFind(''));
findInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    runFind('again', e.shiftKey);
  } else if (e.key === 'Escape') {
    closeFindBar();
  }
});
btnFindNext.addEventListener('click', () => runFind('again', false));
btnFindPrev.addEventListener('click', () => runFind('again', true));

window.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
    e.preventDefault();
    openFindBar();
  }
});

async function handlePickedFile(file) {
  if (!file) return;
  const buf = await file.arrayBuffer();
  await openPdfSource({
    data: new Uint8Array(buf),
    filename: file.name,
  });
}

btnOpenFile.addEventListener('click', () => filePicker.click());
btnOverlayOpen.addEventListener('click', () => filePicker.click());
filePicker.addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  if (file) void handlePickedFile(file);
});

document.addEventListener('dragover', (e) => e.preventDefault());
document.addEventListener('drop', (e) => {
  e.preventDefault();
  const file = e.dataTransfer?.files?.[0];
  if (file && (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf'))) {
    void handlePickedFile(file);
  }
});

btnDownload.addEventListener('click', () => {
  const href = currentBlobUrl || currentSourceUrl;
  if (!href) return;
  const a = document.createElement('a');
  a.href = href;
  a.download = currentFilename;
  a.click();
});

btnPrint.addEventListener('click', () => {
  window.print();
});

function switchToNativeViewer() {
  if (!currentSourceUrl) return;
  chrome.runtime.sendMessage({
    type: MSG.OPEN_NATIVE_PDF,
    url: currentSourceUrl,
  });
}

btnNative.addEventListener('click', switchToNativeViewer);
btnOverlayNative.addEventListener('click', switchToNativeViewer);

const { rawFile, initialPage } = parseUrlParams();
if (rawFile) {
  void openPdfSource({ url: rawFile, initialPage });
} else {
  showOverlay(
    'Open a PDF to Ask AI',
    'Select a local PDF file or drag and drop a PDF anywhere onto this window.',
    true
  );
}
