import fs from 'node:fs';
import path from 'node:path';
import { getPersistentDataDir, migrateNewestFileIfNeeded, writeFileDurable } from './storagePaths.js';

const VERSION_FILE = migrateNewestFileIfNeeded(
  path.join(getPersistentDataDir(), 'system_version.json'),
  ['data/system_version.json']
);

const DEFAULT_VERSION = {
  version: '2.4.0-enterprise',
  channel: 'production',
  buildId: 'BUILD-20261103-0745',
  releasedAt: new Date().toISOString(),
  architecture: 'Pure Next.js 15 App Router (Zero-Downtime Engine)',
  databaseEngine: 'PostgreSQL 16 (Connection Pool & ACID Concurrency Protected)',
  zeroDowntimeSupported: true,
  lastPatchStatus: 'Operational'
};

export function getSystemVersion() {
  try {
    if (fs.existsSync(VERSION_FILE)) {
      const data = JSON.parse(fs.readFileSync(VERSION_FILE, 'utf8'));
      return { ...DEFAULT_VERSION, ...data };
    }
  } catch (err) {
    console.warn('[SystemVersion] Read notice:', err.message);
  }
  return DEFAULT_VERSION;
}

export function updateSystemVersion(updates = {}) {
  try {
    const current = getSystemVersion();
    const updated = {
      ...current,
      ...updates,
      buildId: `BUILD-${new Date().toISOString().replace(/[-:T.]/g, '').slice(0, 14)}`,
      releasedAt: new Date().toISOString()
    };
    writeFileDurable(VERSION_FILE, JSON.stringify(updated, null, 2));
    return updated;
  } catch (err) {
    console.error('[SystemVersion] Write error:', err.message);
    return getSystemVersion();
  }
}
