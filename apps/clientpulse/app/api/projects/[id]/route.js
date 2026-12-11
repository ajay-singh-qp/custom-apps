import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { recordDeletedSyncKeys, buildProjectSuppressionKeys } from '@/lib/syncSuppression';

export async function PUT(request, { params }) {
  const { errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const resolvedParams = await params;
  const projectId = parseInt(resolvedParams.id, 10);
  const project = await db.get('SELECT * FROM projects WHERE id = ?', [projectId]);
  if (!project) {
    return Response.json({ detail: 'Project not found' }, { status: 404 });
  }

  const payload = await request.json();
  const allowedFields = ['name', 'description', 'owner', 'status', 'start_date', 'target_date', 'progress', 'responses_count', 'last_response_date'];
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

  values.push(projectId);
  await db.run(`UPDATE projects SET ${updates.join(', ')} WHERE id = ?`, values);

  const updatedProject = await db.get('SELECT * FROM projects WHERE id = ?', [projectId]);
  return Response.json(updatedProject);
}

export async function DELETE(request, { params }) {
  const { errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const resolvedParams = await params;
  const projectId = parseInt(resolvedParams.id, 10);
  const project = await db.get('SELECT client_id, name FROM projects WHERE id = ?', [projectId]);
  if (project) {
    await recordDeletedSyncKeys(project.client_id, 'project', buildProjectSuppressionKeys(project));
  }
  await db.run('DELETE FROM projects WHERE id = ?', [projectId]);
  return new Response(null, { status: 204 });
}
