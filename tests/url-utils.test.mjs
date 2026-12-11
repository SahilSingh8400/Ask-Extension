import test from 'node:test';
import assert from 'node:assert/strict';

import {
  buildPdfViewerUrl,
  extractPdfSourceUrl,
  formatPromptText,
  isPdfContentType,
  isPdfUrl,
  isSupportedDocumentUrl,
  normalizeChatGptSessionUrl,
  normalizeDocumentKey,
} from '../shared/url-utils.js';
import { CHATGPT_HOME_URL, NATIVE_PDF_BYPASS_HASH } from '../shared/constants.js';

const EXT_ORIGIN = 'chrome-extension://abcdefghijklmnopabcdefghijklmnop';

test('isPdfUrl identifies http/https/file PDFs and ignores bypassed or viewer URLs', () => {
  assert.equal(isPdfUrl('https://example.com/papers/AKTU-2025.pdf', EXT_ORIGIN), true);
  assert.equal(isPdfUrl('https://example.com/doc.PDF?token=123#page=2', EXT_ORIGIN), true);
  assert.equal(
    isPdfUrl('file:///C:/Users/Sahil/Desktop/AKTU-2025-2026.pdf', EXT_ORIGIN),
    true
  );

  assert.equal(
    isPdfUrl(`https://example.com/doc.pdf${NATIVE_PDF_BYPASS_HASH}`, EXT_ORIGIN),
    false
  );
  assert.equal(
    isPdfUrl(`${EXT_ORIGIN}/pdf-viewer/viewer.html?file=https%3A%2F%2Fa.com%2Fb.pdf`, EXT_ORIGIN),
    false
  );
  assert.equal(isPdfUrl('https://example.com/article.html', EXT_ORIGIN), false);
  assert.equal(isPdfUrl('chrome://extensions/', EXT_ORIGIN), false);
});

test('isPdfContentType detects inline PDFs and skips attachment downloads', () => {
  assert.equal(
    isPdfContentType([{ name: 'Content-Type', value: 'application/pdf; charset=utf-8' }]),
    true
  );
  assert.equal(
    isPdfContentType([
      { name: 'content-type', value: 'application/pdf' },
      { name: 'content-disposition', value: 'inline; filename="paper.pdf"' },
    ]),
    true
  );
  assert.equal(
    isPdfContentType([
      { name: 'content-type', value: 'application/pdf' },
      { name: 'content-disposition', value: 'attachment; filename="paper.pdf"' },
    ]),
    false
  );
  assert.equal(isPdfContentType([{ name: 'content-type', value: 'text/html' }]), false);
});

test('normalizeDocumentKey unifies native PDF URLs, viewer URLs, and page anchors', () => {
  const localPdf = 'file:///C:/Docs/AKTU-2025-2026.pdf';
  const viewerUrl = buildPdfViewerUrl(EXT_ORIGIN, localPdf);

  assert.equal(extractPdfSourceUrl(viewerUrl, EXT_ORIGIN), localPdf);
  assert.equal(
    normalizeDocumentKey(localPdf, EXT_ORIGIN),
    normalizeDocumentKey(viewerUrl, EXT_ORIGIN)
  );
  assert.equal(
    normalizeDocumentKey(`${localPdf}#page=2`, EXT_ORIGIN),
    normalizeDocumentKey(viewerUrl, EXT_ORIGIN)
  );

  const otherPdf = 'file:///C:/Docs/AKTU-2024-2025.pdf';
  assert.notEqual(
    normalizeDocumentKey(localPdf, EXT_ORIGIN),
    normalizeDocumentKey(otherPdf, EXT_ORIGIN)
  );

  assert.equal(
    normalizeDocumentKey('https://example.com/guide#section-1', EXT_ORIGIN),
    normalizeDocumentKey('https://example.com/guide#section-2', EXT_ORIGIN)
  );
});

test('formatPromptText cleans whitespace and respects optional prefix', () => {
  assert.equal(formatPromptText('  Define client-server computing.\r\n\r\n\r\nOK  '), 'Define client-server computing.\n\nOK');
  assert.equal(formatPromptText('Define HTTP?', 'Explain briefly:'), 'Explain briefly:\n\nDefine HTTP?');
  assert.equal(formatPromptText('   \n  '), '');
});

test('normalizeChatGptSessionUrl keeps conversation paths and resets root paths', () => {
  assert.equal(
    normalizeChatGptSessionUrl('https://chatgpt.com/c/674f0001-1234-5678-9abc-def012345678?model=gpt-4o'),
    'https://chatgpt.com/c/674f0001-1234-5678-9abc-def012345678'
  );
  assert.equal(
    normalizeChatGptSessionUrl('https://chatgpt.com/g/g-abc/c/xyz123'),
    'https://chatgpt.com/g/g-abc/c/xyz123'
  );
  assert.equal(normalizeChatGptSessionUrl('https://chatgpt.com/'), CHATGPT_HOME_URL);
  assert.equal(normalizeChatGptSessionUrl('https://chatgpt.com/auth/login'), CHATGPT_HOME_URL);
});

test('isSupportedDocumentUrl filters browser internal URLs', () => {
  assert.equal(isSupportedDocumentUrl('https://example.com', EXT_ORIGIN), true);
  assert.equal(isSupportedDocumentUrl('file:///C:/a.pdf', EXT_ORIGIN), true);
  assert.equal(isSupportedDocumentUrl(`${EXT_ORIGIN}/pdf-viewer/viewer.html?file=x`, EXT_ORIGIN), true);
  assert.equal(isSupportedDocumentUrl('chrome://settings', EXT_ORIGIN), false);
  assert.equal(isSupportedDocumentUrl('brave://extensions', EXT_ORIGIN), false);
});
