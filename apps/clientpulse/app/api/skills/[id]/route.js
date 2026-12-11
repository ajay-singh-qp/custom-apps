import db from '@/lib/db';
import { requireRole } from '@/lib/auth';

export async function PUT(request, { params }) {
  const { errorResponse } = requireRole(request, ['Admin', 'Manager', 'Team Lead', 'Leadership']);
  if (errorResponse) return errorResponse;

  const resolvedParams = await params;
  const skillId = parseInt(resolvedParams.id, 10);
  const existing = await db.get('SELECT * FROM csm_skills WHERE id = ?', [skillId]);
  if (!existing) {
    return Response.json({ detail: 'Skill not found' }, { status: 404 });
  }

  const payload = await request.json();
  const updates = [];
  const values = [];

  const allowedFields = ['name', 'category', 'issuing_org', 'description'];
  for (const field of allowedFields) {
    if (field in payload) {
      updates.push(`${field} = ?`);
      values.push(payload[field]);
    }
  }

  if (updates.length > 0) {
    values.push(skillId);
    await db.run(`UPDATE csm_skills SET ${updates.join(', ')} WHERE id = ?`, values);
  }

  const updated = await db.get('SELECT * FROM csm_skills WHERE id = ?', [skillId]);
  await db.flushPersistence?.();
  return Response.json(updated);
}

export async function DELETE(request, { params }) {
  const { errorResponse } = requireRole(request, ['Admin', 'Manager', 'Team Lead', 'Leadership']);
  if (errorResponse) return errorResponse;

  const resolvedParams = await params;
  const skillId = parseInt(resolvedParams.id, 10);
  const existing = await db.get('SELECT * FROM csm_skills WHERE id = ?', [skillId]);
  if (!existing) {
    return Response.json({ detail: 'Skill not found' }, { status: 404 });
  }

  await db.run('DELETE FROM user_certifications WHERE skill_id = ?', [skillId]);
  const normName = String(existing.name || '').trim().toLowerCase();
  if (normName) {
    const allCerts = await db.query('SELECT id, skill_name FROM user_certifications');
    for (const c of allCerts) {
      if (String(c.skill_name || '').trim().toLowerCase() === normName) {
        await db.run('DELETE FROM user_certifications WHERE id = ?', [c.id]);
      }
    }
  }
  await db.run('DELETE FROM csm_skills WHERE id = ?', [skillId]);
  await db.flushPersistence?.();
  return new Response(null, { status: 204 });
}
