import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
const distDir = path.join(rootDir, 'dist');
const releaseDir = path.join(rootDir, 'release');

// 1. Run production build
execFileSync(process.execPath, [path.join(rootDir, 'scripts', 'build.mjs')], {
  stdio: 'inherit',
});

// 2. Read version from manifest.json
const manifest = JSON.parse(
  fs.readFileSync(path.join(distDir, 'manifest.json'), 'utf8')
);
const version = manifest.version || '1.0.0';
const zipName = `vimda-filter-plus-v${version}.zip`;
const zipPath = path.join(releaseDir, zipName);

fs.mkdirSync(releaseDir, { recursive: true });
if (fs.existsSync(zipPath)) {
  fs.unlinkSync(zipPath);
}

// 3. Create clean zip containing the contents of dist/ at root (ready for Chrome Load Unpacked & Web Store)
if (process.platform === 'win32') {
  execFileSync(
    'powershell',
    [
      '-NoProfile',
      '-Command',
      `Compress-Archive -Path '${path.join(distDir, '*')}' -DestinationPath '${zipPath}' -Force`,
    ],
    { stdio: 'inherit' }
  );
} else {
  execFileSync('zip', ['-r', '-q', zipPath, '.'], {
    cwd: distDir,
    stdio: 'inherit',
  });
}

const sizeKB = (fs.statSync(zipPath).size / 1024).toFixed(1);
console.log(`\nPacked release archive: release/${zipName} (${sizeKB} KB)`);
