import fs from 'node:fs';
import path from 'node:path';

/**
 * Automatically prepare `.next/standalone` assets after `next build` without touching
 * external persistent runtime data stored in `~/.clientpulse`.
 */
const root = process.cwd();
const standaloneDir = path.join(root, '.next', 'standalone');

if (!fs.existsSync(standaloneDir)) {
  process.exit(0);
}

function copyDir(src, dest) {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dest, { recursive: true });
  fs.cpSync(src, dest, { recursive: true, force: true });
}

function copyFile(src, dest) {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
}

copyDir(path.join(root, '.next', 'static'), path.join(standaloneDir, '.next', 'static'));
copyDir(path.join(root, 'public'), path.join(standaloneDir, 'public'));
copyFile(path.join(root, '.env'), path.join(standaloneDir, '.env'));
copyFile(path.join(root, 'data', 'seed_data.json'), path.join(standaloneDir, 'data', 'seed_data.json'));

console.log('[postbuild] Copied standalone static assets, public/, .env, and seed_data.json.');
