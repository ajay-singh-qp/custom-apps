import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';

export async function PUT(request, { params }) {
  const { errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const resolvedParams = await params;
  const noteId = parseInt(resolvedParams.id, 10);
  const note = await db.get('SELECT * FROM notes WHERE id = ?', [noteId]);
  if (!note) {
    return Response.json({ detail: 'Note not found' }, { status: 404 });
  }

  const payload = await request.json();
  const allowedFields = ['content', 'tags'];
  const updates = [];
  const values = [];

  for (const field of allowedFields) {
    if (field in payload) {
      updates.push(`${field} = ?`);
      values.push(payload[field]);
    }
  }

  updates.push('updated_at = ?');
  values.push(new Date().toISOString());

  values.push(noteId);
  await db.run(`UPDATE notes SET ${updates.join(', ')} WHERE id = ?`, values);

  const updatedNote = await db.get('SELECT * FROM notes WHERE id = ?', [noteId]);
  return Response.json(updatedNote);
}

export async function DELETE(request, { params }) {
  const { errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const resolvedParams = await params;
  const noteId = parseInt(resolvedParams.id, 10);
  await db.run('DELETE FROM notes WHERE id = ?', [noteId]);
  return new Response(null, { status: 204 });
}
