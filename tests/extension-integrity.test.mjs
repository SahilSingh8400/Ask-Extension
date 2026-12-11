import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(import.meta.dirname, '..');

test('manifest.json is valid MV3 and references existing files', () => {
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
    'pdf-viewer/vendor/pdf.min.mjs',
    'pdf-viewer/vendor/pdf.worker.min.mjs',
    'pdf-viewer/vendor/pdf_viewer.mjs',
    'pdf-viewer/vendor/pdf_viewer.css',
  ];

  for (const rel of filesToCheck) {
    const full = path.join(ROOT, rel);
    assert.equal(fs.existsSync(full), true, `Missing referenced file: ${rel}`);
  }
});

test('all extension JS files pass Node syntax check', () => {
  const jsFiles = [
    'background.js',
    'shared/constants.js',
    'shared/url-utils.js',
    'shared/session-manager.js',
    'content/selection-popup.js',
    'content/chatgpt-injector.js',
    'sidepanel/sidepanel.js',
    'pdf-viewer/viewer.js',
    'popup/popup.js',
  ];

  for (const rel of jsFiles) {
    const full = path.join(ROOT, rel);
    execFileSync(process.execPath, ['--check', full], { stdio: 'pipe' });
  }
});
