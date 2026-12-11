import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(import.meta.dirname, '..');
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
const distDir = path.join(ROOT, 'dist');
const stagingDir = path.join(distDir, 'stage');
const outZip = path.join(distDir, `ask-ai-sidebar-v${manifest.version}.zip`);

const RUNTIME_ENTRIES = [
  'manifest.json',
  'background.js',
  'content',
  'dnr',
  'icons',
  'pdf-viewer',
  'popup',
  'shared',
  'sidepanel',
];

fs.rmSync(stagingDir, { recursive: true, force: true });
fs.mkdirSync(stagingDir, { recursive: true });
if (fs.existsSync(outZip)) fs.unlinkSync(outZip);

for (const entry of RUNTIME_ENTRIES) {
  const src = path.join(ROOT, entry);
  const dst = path.join(stagingDir, entry);
  fs.cpSync(src, dst, { recursive: true });
}

if (process.platform === 'win32') {
  execFileSync(
    'powershell.exe',
    [
      '-NoProfile',
      '-Command',
      `$ProgressPreference = 'SilentlyContinue'; Compress-Archive -Path "${stagingDir}\\*" -DestinationPath "${outZip}" -Force`,
    ],
    { stdio: 'inherit' }
  );
} else {
  execFileSync('zip', ['-rq', outZip, '.'], { cwd: stagingDir, stdio: 'inherit' });
}

fs.rmSync(stagingDir, { recursive: true, force: true });
console.log('Created distributable extension archive:', outZip);
