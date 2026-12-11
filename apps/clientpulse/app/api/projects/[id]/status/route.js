import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';

export async function PATCH(request, { params }) {
  const { errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const resolvedParams = await params;
  const projectId = parseInt(resolvedParams.id, 10);
  const payload = await request.json();

  if (!payload.status) {
    return Response.json({ detail: 'Status is required' }, { status: 400 });
  }

  await db.run(
    'UPDATE projects SET status = ?, updated_at = ? WHERE id = ?',
    [payload.status, new Date().toISOString(), projectId]
  );

  const updatedProject = await db.get('SELECT * FROM projects WHERE id = ?', [projectId]);
  return Response.json(updatedProject);
}
