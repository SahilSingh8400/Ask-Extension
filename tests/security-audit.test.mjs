import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');

const AUTHORED_FILES = [
  'background.js',
  'shared/constants.js',
  'shared/providers.js',
  'shared/url-utils.js',
  'shared/session-manager.js',
  'content/selection-popup.js',
  'content/ai-injector.js',
  'sidepanel/sidepanel.html',
  'sidepanel/sidepanel.js',
  'popup/popup.html',
  'popup/popup.js',
  'pdf-viewer/viewer.html',
  'pdf-viewer/viewer.js',
  'pdf-viewer/worker-wrapper.mjs',
];

test('authored extension files contain no unsafe DOM injection or dynamic eval sinks', () => {
  const unsafePattern = /\b(innerHTML|outerHTML|insertAdjacentHTML|document\.write)\b|\beval\s*\(|new\s+Function\s*\(|javascript:/;
  for (const rel of AUTHORED_FILES) {
    const content = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.equal(
      unsafePattern.test(content),
      false,
      `Unsafe pattern detected in ${rel}`
    );
  }
});

test('DNR header modification rules are strictly scoped to AI sub_frame requests', () => {
  const rules = JSON.parse(fs.readFileSync(path.join(ROOT, 'dnr/rules.json'), 'utf8'));
  assert.ok(Array.isArray(rules) && rules.length >= 1);
  for (const rule of rules) {
    assert.deepEqual(rule.condition.resourceTypes, ['sub_frame']);
    assert.ok(Array.isArray(rule.condition.requestDomains) && rule.condition.requestDomains.length > 0);
    assert.equal(rule.condition.urlFilter, undefined);
  }
});

test('sidepanel and AI injector enforce strict origin and source verification', () => {
  const injector = fs.readFileSync(path.join(ROOT, 'content/ai-injector.js'), 'utf8');
  assert.ok(injector.includes('ancestors[0] === EXTENSION_ORIGIN'));
  assert.ok(injector.includes('event.origin !== EXTENSION_ORIGIN'));
  assert.ok(injector.includes('event.source !== window.parent'));

  const sidepanel = fs.readFileSync(path.join(ROOT, 'sidepanel/sidepanel.js'), 'utf8');
  assert.ok(sidepanel.includes('ALLOWED_ORIGINS.has(event.origin)'));
  assert.ok(sidepanel.includes('event.source !== frame.contentWindow'));
  assert.ok(sidepanel.includes('sanitizeFrameUrl'));

  const viewer = fs.readFileSync(path.join(ROOT, 'pdf-viewer/viewer.js'), 'utf8');
  assert.ok(viewer.includes('isEvalSupported: false'));
  assert.ok(viewer.includes('isSafePdfUrl'));
});
