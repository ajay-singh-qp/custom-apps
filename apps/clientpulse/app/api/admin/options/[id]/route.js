import db from '@/lib/db';
import { requireRole } from '@/lib/auth';

export async function PUT(request, { params }) {
  const { errorResponse } = requireRole(request, ['Admin', 'Manager', 'Leadership']);
  if (errorResponse) return errorResponse;

  const resolvedParams = await params;
  const id = parseInt(resolvedParams.id, 10);
  if (!id) {
    return Response.json({ detail: 'Invalid ID' }, { status: 400 });
  }

  const existing = await db.get('SELECT * FROM system_options WHERE id = ?', [id]);
  if (!existing) {
    return Response.json({ detail: 'Option not found' }, { status: 404 });
  }

  const payload = await request.json();
  const label = payload.label !== undefined ? (payload.label || '').trim() : existing.label;
  const value = payload.value !== undefined ? (payload.value || '').trim() : existing.value;
  const description = payload.description !== undefined ? (payload.description || '').trim() : existing.description;
  const color = payload.color !== undefined ? (payload.color || '').trim() : existing.color;
  const isActive = payload.is_active !== undefined ? (payload.is_active ? 1 : 0) : existing.is_active;
  const orderIndex = payload.order_index !== undefined ? (parseInt(payload.order_index, 10) || 0) : existing.order_index;

  if (!label) {
    return Response.json({ detail: 'Label cannot be empty' }, { status: 400 });
  }

  const nowStr = new Date().toISOString();
  await db.run(
    `UPDATE system_options 
     SET label = ?, value = ?, description = ?, color = ?, is_active = ?, order_index = ?, updated_at = ?
     WHERE id = ?`,
    [label, value, description, color, isActive, orderIndex, nowStr, id]
  );
  await db.flushPersistence?.();

  const updated = await db.get('SELECT * FROM system_options WHERE id = ?', [id]);
  return Response.json(updated);
}

export async function DELETE(request, { params }) {
  const { errorResponse } = requireRole(request, ['Admin', 'Manager']);
  if (errorResponse) return errorResponse;

  const resolvedParams = await params;
  const id = parseInt(resolvedParams.id, 10);
  if (!id) {
    return Response.json({ detail: 'Invalid ID' }, { status: 400 });
  }

  const existing = await db.get('SELECT * FROM system_options WHERE id = ?', [id]);
  if (!existing) {
    return Response.json({ detail: 'Option not found' }, { status: 404 });
  }

  await db.run('DELETE FROM system_options WHERE id = ?', [id]);
  await db.flushPersistence?.();
  return Response.json({ message: 'Option deleted successfully', id });
}
