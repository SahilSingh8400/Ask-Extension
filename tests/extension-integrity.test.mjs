import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(import.meta.dirname, '..');

function assertValidPng(filePath, expectedSize) {
  const pngSig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const buf = fs.readFileSync(filePath);
  assert.equal(buf.subarray(0, 8).equals(pngSig), true, `${filePath} must be a PNG`);
  assert.equal(buf.readUInt32BE(16), expectedSize, `${filePath} width must be ${expectedSize}`);
  assert.equal(buf.readUInt32BE(20), expectedSize, `${filePath} height must be ${expectedSize}`);
}

test('manifest.json is valid MV3 and all referenced files + provider icon sets exist as valid PNGs', () => {
  const manifestPath = path.join(ROOT, 'manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.side_panel, undefined, 'side_panel must be omitted for strict per-tab isolation');
  assert.ok(manifest.permissions.includes('sidePanel'));
  assert.ok(manifest.permissions.includes('declarativeNetRequest'));
  assert.ok(manifest.permissions.includes('webNavigation'));
  assert.ok(manifest.permissions.includes('webRequest'));

  const filesToCheck = [
    manifest.background.service_worker,
    manifest.action.default_popup,
    ...Object.values(manifest.icons),
    ...Object.values(manifest.action.default_icon),
    ...manifest.content_scripts.flatMap((cs) => cs.js),
    'sidepanel/sidepanel.html',
    'sidepanel/sidepanel.css',
    'sidepanel/sidepanel.js',
    'dnr/rules.json',
    'pdf-viewer/viewer.html',
    'pdf-viewer/viewer.css',
    'pdf-viewer/viewer.js',
    'pdf-viewer/worker-wrapper.mjs',
    'pdf-viewer/vendor/pdf.min.mjs',
    'pdf-viewer/vendor/pdf.worker.min.mjs',
    'pdf-viewer/vendor/pdf_viewer.mjs',
    'pdf-viewer/vendor/pdf_viewer.css',
  ];

  for (const rel of filesToCheck) {
    const full = path.join(ROOT, rel);
    assert.equal(fs.existsSync(full), true, `Missing referenced file: ${rel}`);
  }

  for (const [sizeStr, rel] of Object.entries(manifest.icons)) {
    assertValidPng(path.join(ROOT, rel), Number(sizeStr));
  }

  for (const providerId of ['chatgpt', 'gemini', 'claude', 'kimi', 'perplexity', 'grok']) {
    for (const sz of [16, 32, 48, 128]) {
      assertValidPng(path.join(ROOT, 'icons', providerId, `icon${sz}.png`), sz);
    }
  }
});

test('all extension JS files pass Node syntax check', () => {
  const jsFiles = [
    'background.js',
    'shared/constants.js',
    'shared/providers.js',
    'shared/url-utils.js',
    'shared/session-manager.js',
    'content/selection-popup.js',
    'content/ai-injector.js',
    'pdf-viewer/viewer.js',
    'pdf-viewer/worker-wrapper.mjs',
    'sidepanel/sidepanel.js',
    'popup/popup.js',
    'scripts/package-extension.mjs',
  ];

  for (const rel of jsFiles) {
    const full = path.join(ROOT, rel);
    execFileSync(process.execPath, ['--check', full], { stdio: 'pipe' });
  }
});
