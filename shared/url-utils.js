import {
  CHATGPT_HOME_URL,
  NATIVE_PDF_BYPASS_HASH,
  PDF_VIEWER_PATH,
} from './constants.js';

/**
 * Checks whether a URL is a regular webpage, local file, or extension PDF viewer.
 */
export function isSupportedDocumentUrl(url, extensionOrigin = '') {
  if (!url || typeof url !== 'string') return false;
  if (extensionOrigin && url.startsWith(`${extensionOrigin}/${PDF_VIEWER_PATH}`)) {
    return true;
  }
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' || parsed.protocol === 'file:';
  } catch {
    return false;
  }
}

/**
 * Determines whether a URL points directly to a PDF file (by extension)
 * and is not already inside our PDF viewer or explicitly bypassed.
 */
export function isPdfUrl(url, extensionOrigin = '') {
  if (!url || typeof url !== 'string') return false;
  if (extensionOrigin && url.startsWith(`${extensionOrigin}/${PDF_VIEWER_PATH}`)) {
    return false;
  }
  try {
    const parsed = new URL(url);
    if (parsed.hash === NATIVE_PDF_BYPASS_HASH) {
      return false;
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:' && parsed.protocol !== 'file:') {
      return false;
    }
    return parsed.pathname.toLowerCase().endsWith('.pdf');
  } catch {
    return false;
  }
}

/**
 * Inspects HTTP response headers to identify inline PDF responses without .pdf URL extensions.
 */
export function isPdfContentType(headers = []) {
  if (!Array.isArray(headers)) return false;
  let contentType = '';
  let contentDisposition = '';

  for (const h of headers) {
    if (!h || !h.name) continue;
    const lower = h.name.toLowerCase();
    if (lower === 'content-type' && h.value) {
      contentType = h.value.toLowerCase();
    } else if (lower === 'content-disposition' && h.value) {
      contentDisposition = h.value.toLowerCase();
    }
  }

  if (!contentType) return false;
  const isPdfMime =
    contentType.includes('application/pdf') ||
    contentType.includes('application/x-pdf');
  if (!isPdfMime) return false;

  // Never intercept explicit file downloads (Content-Disposition: attachment).
  if (contentDisposition.includes('attachment')) {
    return false;
  }

  return true;
}

/**
 * Builds the extension PDF.js viewer URL wrapping a target PDF URL.
 */
export function buildPdfViewerUrl(extensionOrigin, targetPdfUrl) {
  const cleanOrigin = extensionOrigin.replace(/\/$/, '');
  return `${cleanOrigin}/${PDF_VIEWER_PATH}?file=${encodeURIComponent(targetPdfUrl)}`;
}

/**
 * Extracts the underlying PDF source URL from our PDF viewer URL, if applicable.
 */
export function extractPdfSourceUrl(url, extensionOrigin = '') {
  if (!url || typeof url !== 'string') return null;
  try {
    const parsed = new URL(url);
    const matchesViewer =
      (extensionOrigin && url.startsWith(`${extensionOrigin}/${PDF_VIEWER_PATH}`)) ||
      (parsed.protocol === 'chrome-extension:' && parsed.pathname === `/${PDF_VIEWER_PATH}`);

    if (!matchesViewer) return null;
    const rawFile = parsed.searchParams.get('file');
    if (!rawFile) return 'pdf:local-picker';
    return stripHash(rawFile);
  } catch {
    return null;
  }
}

export function stripHash(url) {
  if (!url || typeof url !== 'string') return '';
  try {
    const parsed = new URL(url);
    parsed.hash = '';
    return parsed.toString();
  } catch {
    const idx = url.indexOf('#');
    return idx >= 0 ? url.slice(0, idx) : url;
  }
}

/**
 * Produces a canonical document identity key for session lifecycle tracking.
 * Switching between the native PDF URL and our PDF viewer URL keeps the same key,
 * and jumping to #page= or #section anchors keeps the same key.
 */
export function normalizeDocumentKey(url, extensionOrigin = '') {
  if (!url || typeof url !== 'string') return '';
  const pdfSrc = extractPdfSourceUrl(url, extensionOrigin);
  if (pdfSrc) {
    return pdfSrc.startsWith('pdf:') ? pdfSrc : `pdf:${pdfSrc}`;
  }
  if (isPdfUrl(url, extensionOrigin)) {
    return `pdf:${stripHash(url)}`;
  }
  return stripHash(url);
}

/**
 * Normalizes selected text and prepends an optional user-configured prefix.
 */
export function formatPromptText(selectedText, promptPrefix = '') {
  if (!selectedText || typeof selectedText !== 'string') return '';
  const cleaned = selectedText
    .replace(/\r\n?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (!cleaned) return '';

  const prefix = typeof promptPrefix === 'string' ? promptPrefix.trim() : '';
  return prefix ? `${prefix}\n\n${cleaned}` : cleaned;
}

export function isChatGptUrl(url) {
  if (!url || typeof url !== 'string') return false;
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === 'https:' &&
      (parsed.hostname === 'chatgpt.com' || parsed.hostname === 'chat.openai.com')
    );
  } catch {
    return false;
  }
}

/**
 * Returns the canonical URL to resume a ChatGPT session, or CHATGPT_HOME_URL for a fresh chat.
 */
export function normalizeChatGptSessionUrl(url) {
  if (!isChatGptUrl(url)) return CHATGPT_HOME_URL;
  try {
    const parsed = new URL(url);
    if (/^\/(?:g\/[^/]+\/)?c\/[a-zA-Z0-9-]+/.test(parsed.pathname)) {
      return `${parsed.origin}${parsed.pathname}`;
    }
    return CHATGPT_HOME_URL;
  } catch {
    return CHATGPT_HOME_URL;
  }
}
