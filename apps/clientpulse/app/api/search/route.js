import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';

function normalizeText(val) {
  return String(val || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function editDistance(a, b) {
  const s1 = a || '';
  const s2 = b || '';
  const m = s1.length;
  const n = s2.length;
  if (Math.abs(m - n) > 4) return Math.abs(m - n);
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = s1[i - 1] === s2[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
    }
  }
  return dp[m][n];
}

function bigramSimilarity(a, b) {
  if (!a || !b) return 0;
  if (a.length < 2 || b.length < 2) return a === b ? 1 : 0;
  const bigrams = (str) => {
    const map = new Map();
    for (let i = 0; i < str.length - 1; i++) {
      const g = str.slice(i, i + 2);
      map.set(g, (map.get(g) || 0) + 1);
    }
    return map;
  };
  const m1 = bigrams(a);
  const m2 = bigrams(b);
  let overlap = 0;
  for (const [g, count] of m1.entries()) {
    if (m2.has(g)) overlap += Math.min(count, m2.get(g));
  }
  return (2 * overlap) / (a.length - 1 + b.length - 1);
}

function scoreFieldMatch(queryNorm, targetRaw) {
  const target = normalizeText(targetRaw);
  if (!target || !queryNorm) return 0;
  if (target === queryNorm) return 100;
  if (target.startsWith(queryNorm)) return 90;
  if (target.includes(queryNorm)) return 75;

  const qTokens = queryNorm.split(' ').filter(Boolean);
  const tTokens = target.split(' ').filter(Boolean);

  // Prefix & multi-token match
  if (qTokens.length > 0 && qTokens.every(qt => tTokens.some(tt => tt.startsWith(qt) || tt.includes(qt)))) {
    return 70;
  }

  // Typo-tolerant token & prefix match (e.g. "ontano" -> "ontario")
  let bestSim = 0;
  for (const qt of qTokens) {
    if (qt.length < 3) continue;
    for (const tt of tTokens) {
      const compareToken = tt.slice(0, Math.max(qt.length + 1, tt.length));
      const prefixSlice = tt.slice(0, qt.length);
      const dist = Math.min(editDistance(qt, tt), editDistance(qt, prefixSlice), editDistance(qt, compareToken));
      const maxLen = Math.max(qt.length, Math.min(tt.length, qt.length + 1));
      const levSim = maxLen > 0 ? 1 - dist / maxLen : 0;
      const biSim = Math.max(bigramSimilarity(qt, tt), bigramSimilarity(qt, prefixSlice));
      const sim = Math.max(levSim, biSim);
      if (sim > bestSim) bestSim = sim;
    }
  }
  const fullSim = bigramSimilarity(queryNorm, target.slice(0, queryNorm.length + 4));
  const combined = Math.max(bestSim, fullSim);
  return combined >= 0.56 ? Math.round(combined * 60) : 0;
}

export async function GET(request) {
  const { user, errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const { searchParams } = new URL(request.url);
  const rawQuery = (searchParams.get('q') || '').trim();
  if (!rawQuery) {
    return Response.json({ query: '', total: 0, results: [] });
  }

  const queryNorm = normalizeText(rawQuery);
  const pattern = `%${rawQuery}%`;
  const results = [];

  // Scope filter matching clients/route.js RBAC
  let scopeSql = 'WHERE 1=1';
  const scopeParams = [];
  if (user.role === 'CSM') {
    scopeSql += ' AND (c.csm_id = ? OR c.csm_id IS NULL)';
    scopeParams.push(user.id);
  } else if (user.role === 'Account Manager') {
    scopeSql += ' AND (c.am_id = ? OR c.am_id IS NULL)';
    scopeParams.push(user.id);
  } else if (user.role === 'Team Lead') {
    const teamMembers = await db.query('SELECT id FROM users WHERE manager_id = ?', [user.id]);
    const teamIds = [user.id, ...teamMembers.map((m) => m.id)];
    const placeholders = teamIds.map(() => '?').join(',');
    scopeSql += ` AND (c.csm_id IN (${placeholders}) OR c.am_id IN (${placeholders}) OR c.csm_id IS NULL OR c.am_id IS NULL)`;
    scopeParams.push(...teamIds, ...teamIds);
  }

  // 1. Clients (fetch scoped clients and score case-insensitively + fuzzy/typo-tolerantly)
  const scopedClients = await db.query(
    `SELECT c.id, c.name, c.industry, c.region, c.external_id, c.main_contact_name, c.main_contact_email
     FROM clients c ${scopeSql} ORDER BY c.name ASC`,
    scopeParams
  );
  const allowedClientIds = new Set(scopedClients.map(c => c.id));

  const scoredClients = [];
  for (const c of scopedClients) {
    const nameScore = scoreFieldMatch(queryNorm, c.name);
    const indScore = scoreFieldMatch(queryNorm, c.industry) * 0.7;
    const extScore = c.external_id && String(c.external_id).toLowerCase().includes(rawQuery.toLowerCase()) ? 85 : 0;
    const emailScore = scoreFieldMatch(queryNorm, c.main_contact_email) * 0.8;
    const pocScore = scoreFieldMatch(queryNorm, c.main_contact_name) * 0.8;
    const topScore = Math.max(nameScore, indScore, extScore, emailScore, pocScore);
    if (topScore >= 32) {
      scoredClients.push({ client: c, score: topScore });
    }
  }
  scoredClients.sort((a, b) => b.score - a.score || a.client.name.localeCompare(b.client.name));

  for (const { client: c } of scoredClients.slice(0, 12)) {
    const meta = [c.industry, c.region, c.external_id ? `Org #${c.external_id}` : null].filter(Boolean).join(' · ');
    results.push({
      id: c.id,
      type: 'client',
      title: c.name,
      subtitle: meta || 'Client',
      client_id: c.id,
      client_name: c.name
    });
  }

  // 2. Contacts / Users (case-insensitive ILIKE)
  const contacts = await db.query(
    `SELECT u.id, u.name, u.email, u.role, u.client_id, c.name as client_name
     FROM client_users u
     JOIN clients c ON u.client_id = c.id
     WHERE (u.name ILIKE ? OR u.email ILIKE ?)
     LIMIT 20`,
    [pattern, pattern]
  );
  for (const ct of contacts) {
    if (!allowedClientIds.has(ct.client_id)) continue;
    results.push({
      id: ct.id,
      type: 'contact',
      title: ct.name || ct.email,
      subtitle: [ct.email, ct.role].filter(Boolean).join(' · '),
      client_id: ct.client_id,
      client_name: ct.client_name
    });
    if (results.filter(r => r.type === 'contact').length >= 6) break;
  }

  // 3. Bug / Annoyance / Support Tickets
  const tickets = await db.query(
    `SELECT t.id, t.title, t.status, t.ticket_type, t.external_id, t.client_id, c.name as client_name
     FROM tickets t
     JOIN clients c ON t.client_id = c.id
     WHERE (t.title ILIKE ? OR t.external_id ILIKE ?)
     LIMIT 25`,
    [pattern, pattern]
  );
  for (const tk of tickets) {
    if (!allowedClientIds.has(tk.client_id)) continue;
    results.push({
      id: tk.id,
      type: 'ticket',
      title: tk.title,
      subtitle: `${tk.ticket_type || 'Ticket'} · ${tk.status}${tk.external_id ? ` · #${tk.external_id}` : ''}`,
      client_id: tk.client_id,
      client_name: tk.client_name
    });
    if (results.filter(r => r.type === 'ticket').length >= 8) break;
  }

  // 4. Projects / Surveys
  const projects = await db.query(
    `SELECT p.id, p.name, p.status, p.client_id, c.name as client_name
     FROM projects p
     JOIN clients c ON p.client_id = c.id
     WHERE p.name ILIKE ?
     LIMIT 20`,
    [pattern]
  );
  for (const p of projects) {
    if (!allowedClientIds.has(p.client_id)) continue;
    results.push({
      id: p.id,
      type: 'project',
      title: p.name,
      subtitle: `Status: ${p.status}`,
      client_id: p.client_id,
      client_name: p.client_name
    });
    if (results.filter(r => r.type === 'project').length >= 8) break;
  }

  // 5. Notes
  const notes = await db.query(
    `SELECT n.id, n.content, n.tags, n.client_id, c.name as client_name
     FROM notes n
     JOIN clients c ON n.client_id = c.id
     WHERE n.content ILIKE ? OR n.tags ILIKE ?
     LIMIT 15`,
    [pattern, pattern]
  );
  for (const n of notes) {
    if (!allowedClientIds.has(n.client_id)) continue;
    const preview = n.content.length > 120 ? `${n.content.slice(0, 120)}...` : n.content;
    results.push({
      id: n.id,
      type: 'note',
      title: preview,
      subtitle: n.tags ? `Tags: ${n.tags}` : 'Note',
      client_id: n.client_id,
      client_name: n.client_name
    });
    if (results.filter(r => r.type === 'note').length >= 5) break;
  }

  // 6. Communications
  const comms = await db.query(
    `SELECT cm.id, cm.summary, cm.type, cm.client_id, c.name as client_name
     FROM communications cm
     JOIN clients c ON cm.client_id = c.id
     WHERE cm.summary ILIKE ?
     LIMIT 15`,
    [pattern]
  );
  for (const cm of comms) {
    if (!allowedClientIds.has(cm.client_id)) continue;
    const preview = cm.summary.length > 120 ? `${cm.summary.slice(0, 120)}...` : cm.summary;
    results.push({
      id: cm.id,
      type: 'communication',
      title: preview,
      subtitle: cm.type,
      client_id: cm.client_id,
      client_name: cm.client_name
    });
    if (results.filter(r => r.type === 'communication').length >= 6) break;
  }

  return Response.json({
    query: rawQuery,
    total: results.length,
    results
  });
}
