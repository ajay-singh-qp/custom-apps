import db from '@/lib/db';
import { requireAuth, requireRole } from '@/lib/auth';

export async function GET(request) {
  const { errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const url = new URL(request.url);
  const category = url.searchParams.get('category');
  const activeOnly = url.searchParams.get('active_only') !== 'false';

  let sql = 'SELECT * FROM system_options WHERE 1=1';
  const params = [];

  if (category) {
    sql += ' AND category = ?';
    params.push(category);
  }
  if (activeOnly) {
    sql += ' AND is_active = 1';
  }

  sql += ' ORDER BY category ASC, order_index ASC, id ASC';
  const options = await db.query(sql, params);
  return Response.json(options);
}

export async function POST(request) {
  const { errorResponse } = requireRole(request, ['Admin', 'Manager', 'Leadership']);
  if (errorResponse) return errorResponse;

  const payload = await request.json();
  const category = (payload.category || '').trim();
  const label = (payload.label || '').trim();
  const value = (payload.value || label).trim();
  const description = (payload.description || '').trim();
  const color = (payload.color || 'blue').trim();
  const orderIndex = parseInt(payload.order_index, 10) || 0;

  if (!category || !label) {
    return Response.json({ detail: 'Category and Label are required' }, { status: 400 });
  }

  const nowStr = new Date().toISOString();
  const result = await db.run(
    `INSERT INTO system_options (category, label, value, description, color, is_active, order_index, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?)`,
    [category, label, value, description, color, orderIndex, nowStr, nowStr]
  );

  await db.flushPersistence?.();

  const newOption = await db.get('SELECT * FROM system_options WHERE id = ?', [result.lastInsertRowid]);
  return Response.json(newOption, { status: 201 });
}
