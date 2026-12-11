import db from './db.js';

function norm(val) {
  return String(val || '').replace(/\s+/g, ' ').trim().toLowerCase();
}

export function buildContactSuppressionKeys(contact) {
  const keys = [];
  if (contact?.external_id) keys.push(`ext:${String(contact.external_id).trim()}`);
  if (contact?.email) {
    const e = norm(contact.email);
    if (e) keys.push(`email:${e}`);
  }
  if (contact?.name) {
    const n = norm(contact.name);
    if (n) keys.push(`name:${n}`);
  }
  return [...new Set(keys)];
}

export function buildCommSuppressionKeys(comm) {
  const keys = [];
  const summary = String(comm?.summary || '');
  const hsMatch = summary.match(/\[(HS(?:-(?:MTG|CALL|NOTE))?-\d+)\]/i);
  if (hsMatch) keys.push(`tag:${hsMatch[1].toLowerCase()}`);
  const idMatch = summary.match(/\|\s*ID:\s*(\d+)/i);
  if (idMatch) keys.push(`qp:${idMatch[1]}`);
  const firstLine = norm(summary.split('\n')[0]);
  if (firstLine) keys.push(`line:${firstLine.slice(0, 160)}`);
  return [...new Set(keys)];
}

export function buildProjectSuppressionKeys(proj) {
  const keys = [];
  if (proj?.name) {
    const n = norm(proj.name);
    if (n) keys.push(`name:${n}`);
  }
  return [...new Set(keys)];
}

export function buildTicketSuppressionKeys(ticket) {
  const keys = [];
  if (ticket?.external_id) {
    const cleanExt = String(ticket.external_id).replace(/^(qp_|hs_)/i, '').trim();
    if (cleanExt) keys.push(`ext:${cleanExt}`);
  }
  if (ticket?.title) {
    const t = norm(ticket.title);
    if (t) keys.push(`title:${t}`);
  }
  return [...new Set(keys)];
}

export async function recordDeletedSyncKeys(clientId, itemType, keys = []) {
  if (!clientId || !itemType || !Array.isArray(keys) || keys.length === 0) return;
  const uniqueKeys = [...new Set(keys.map(k => String(k || '').trim()).filter(Boolean))];
  if (uniqueKeys.length === 0) return;

  try {
    const existingRows = await db.query(
      'SELECT item_key FROM deleted_sync_items WHERE client_id = ? AND item_type = ?',
      [clientId, itemType]
    );
    const existing = new Set(existingRows.map(r => r.item_key));
    const nowStr = new Date().toISOString();

    for (const key of uniqueKeys) {
      if (existing.has(key)) continue;
      await db.run(
        'INSERT INTO deleted_sync_items (client_id, item_type, item_key, created_at) VALUES (?, ?, ?, ?)',
        [clientId, itemType, key, nowStr]
      );
      existing.add(key);
    }
  } catch (err) {
    console.warn(`[syncSuppression] Failed recording tombstones (${itemType}):`, err.message);
  }
}

export async function getSuppressedKeySet(clientId, itemType) {
  try {
    const rows = await db.query(
      'SELECT item_key FROM deleted_sync_items WHERE client_id = ? AND item_type = ?',
      [clientId, itemType]
    );
    return new Set(rows.map(r => r.item_key));
  } catch {
    return new Set();
  }
}
