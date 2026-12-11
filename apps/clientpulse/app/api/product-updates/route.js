import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';

function normalizeProductUpdateRow(u) {
  if (!u) return u;
  const cat = String(u.category || '');
  const tags = String(u.tags || '');
  const url = String(u.source_url || '');
  const title = String(u.title || '');
  const isTextAi = /Text\s*AI/i.test(cat) || (/\/help\/bi\//i.test(url) && /Text\s*AI/i.test(title + ' ' + tags));
  if (isTextAi && !/\bBI\b/i.test(cat)) {
    const tagList = tags.split(',').map((t) => t.trim()).filter(Boolean);
    if (!tagList.some((t) => /^BI$/i.test(t))) tagList.unshift('BI');
    if (!tagList.some((t) => /^Text\s*AI$/i.test(t))) tagList.splice(1, 0, 'TextAI');
    return { ...u, category: 'BI · TextAI', tags: tagList.join(', ') };
  }
  return u;
}

export async function GET(request) {
  const { errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const updates = await db.query('SELECT * FROM product_updates ORDER BY COALESCE(release_date, created_at) DESC');
  return Response.json(updates.map(normalizeProductUpdateRow));
}

export async function POST(request) {
  const { errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const payload = await request.json();
  if (!payload.title || !payload.category) {
    return Response.json({ detail: 'Title and category are required' }, { status: 400 });
  }

  const normalizedCategory = /^Text\s*AI$/i.test(String(payload.category).trim())
    ? 'BI · TextAI'
    : payload.category;

  const maxRow = await db.get('SELECT COALESCE(MAX(id), 0) + 1 as next_id FROM product_updates');
  const nextId = Number(maxRow?.next_id || 1);
  const nowStr = new Date().toISOString();
  await db.run(
    'INSERT INTO product_updates (id, title, description, category, release_date, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    [nextId, payload.title.trim(), payload.description || null, normalizedCategory, nowStr.slice(0, 10), nowStr]
  );

  const newUpdate = await db.get('SELECT * FROM product_updates WHERE id = ?', [nextId]);
  return Response.json(normalizeProductUpdateRow(newUpdate), { status: 201 });
}
