import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/**
 * Resolve a build-proof persistent root directory outside `.next` and `.next/standalone`.
 * Rebuilding or replacing `.next` will never delete runtime database snapshots, sync state, or OAuth tokens.
 */
export function getPersistentRoot() {
  const custom = process.env.CLIENTPULSE_DATA_DIR?.trim();
  const root = custom ? path.resolve(custom) : path.join(os.homedir(), '.clientpulse');
  if (!fs.existsSync(root)) {
    try {
      fs.mkdirSync(root, { recursive: true });
    } catch {}
  }
  return root;
}

export function getPersistentDataDir() {
  const dir = path.join(getPersistentRoot(), 'data');
  if (!fs.existsSync(dir)) {
    try {
      fs.mkdirSync(dir, { recursive: true });
    } catch {}
  }
  return dir;
}

export function getPersistentAuthDir(folderName) {
  const dir = path.join(getPersistentRoot(), folderName);
  if (!fs.existsSync(dir)) {
    try {
      fs.mkdirSync(dir, { recursive: true });
    } catch {}
  }
  return dir;
}

export function getLegacyCandidateRoots() {
  const cwd = process.cwd();
  const roots = [cwd];
  const normalized = cwd.replace(/\\/g, '/');
  if (normalized.endsWith('/.next/standalone')) {
    roots.push(path.resolve(cwd, '..', '..'));
  }
  roots.push(path.resolve(cwd, '.next', 'standalone'));
  return Array.from(new Set(roots));
}

/**
 * If a persistent file does not yet exist in the external store, copy the newest valid legacy copy there.
 */
export function migrateNewestFileIfNeeded(targetPath, relativePaths = []) {
  try {
    if (fs.existsSync(targetPath)) {
      const stat = fs.statSync(targetPath);
      if (stat.size > 0) return targetPath;
    }

    const candidates = [];
    for (const root of getLegacyCandidateRoots()) {
      for (const rel of relativePaths) {
        const candidate = path.resolve(root, rel);
        if (candidate === targetPath) continue;
        if (fs.existsSync(candidate)) {
          try {
            const st = fs.statSync(candidate);
            if (st.isFile() && st.size > 0) {
              candidates.push({ path: candidate, mtimeMs: st.mtimeMs });
            }
          } catch {}
        }
      }
    }

    if (candidates.length > 0) {
      candidates.sort((a, b) => b.mtimeMs - a.mtimeMs);
      const newest = candidates[0].path;
      const dir = path.dirname(targetPath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.copyFileSync(newest, targetPath);
      console.log(`[Storage] Migrated persistent file from ${newest} -> ${targetPath}`);
    }
  } catch (err) {
    console.warn(`[Storage] Migration notice for ${targetPath}:`, err.message);
  }
  return targetPath;
}

/**
 * Atomically write a file with Windows EPERM/EBUSY fallback and optional `.bak` safety backup.
 */
export function writeFileDurable(targetPath, content, { keepBackup = false } = {}) {
  const dir = path.dirname(targetPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const tmpPath = `${targetPath}.tmp`;
  fs.writeFileSync(tmpPath, content, 'utf8');

  if (keepBackup && fs.existsSync(targetPath)) {
    try {
      const st = fs.statSync(targetPath);
      if (st.size > 0) {
        fs.copyFileSync(targetPath, `${targetPath}.bak`);
      }
    } catch {}
  }

  try {
    fs.renameSync(tmpPath, targetPath);
  } catch {
    // Fallback for Windows file locks on atomic rename
    fs.copyFileSync(tmpPath, targetPath);
    try {
      fs.unlinkSync(tmpPath);
    } catch {}
  }
}

export function readJsonWithBackup(targetPath) {
  const tryParse = (p) => {
    if (!fs.existsSync(p)) return null;
    try {
      return JSON.parse(fs.readFileSync(p, 'utf8'));
    } catch {
      return null;
    }
  };

  return tryParse(targetPath) || tryParse(`${targetPath}.bak`);
}
