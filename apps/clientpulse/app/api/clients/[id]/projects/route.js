import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';

export async function GET(request, { params }) {
  const { errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const resolvedParams = await params;
  const clientId = parseInt(resolvedParams.id, 10);
  const projects = await db.query('SELECT * FROM projects WHERE client_id = ? ORDER BY created_at DESC', [clientId]);
  return Response.json(projects);
}

export async function POST(request, { params }) {
  const { errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const resolvedParams = await params;
  const clientId = parseInt(resolvedParams.id, 10);
  const payload = await request.json();

  if (!payload.name) {
    return Response.json({ detail: 'Project name is required' }, { status: 400 });
  }

  const nowStr = new Date().toISOString();
  const result = await db.run(
    `INSERT INTO projects (client_id, name, description, owner, status, start_date, target_date, progress, responses_count, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      clientId,
      payload.name.trim(),
      payload.description || null,
      payload.owner || null,
      payload.status || 'Planned',
      payload.start_date || null,
      payload.target_date || null,
      payload.progress || 0,
      payload.responses_count || 0,
      nowStr,
      nowStr
    ]
  );

  const newProject = await db.get('SELECT * FROM projects WHERE id = ?', [result.lastInsertRowid]);
  return Response.json(newProject, { status: 201 });
}
