import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';

export async function PUT(request, { params }) {
  const { user, errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const resolvedParams = await params;
  const certId = parseInt(resolvedParams.id, 10);
  const existing = await db.get('SELECT * FROM user_certifications WHERE id = ?', [certId]);
  if (!existing) {
    return Response.json({ detail: 'Certification not found' }, { status: 404 });
  }

  const isManagerOrAdmin = ['Admin', 'Manager', 'Team Lead', 'Leadership'].includes(user.role);
  if (!isManagerOrAdmin && existing.user_id !== user.id) {
    return Response.json({ detail: 'Access denied' }, { status: 403 });
  }

  const payload = await request.json();
  const updates = [];
  const values = [];

  const allowed = ['credential_url', 'issue_date', 'expiry_date', 'notes', 'skill_name', 'category'];
  for (const field of allowed) {
    if (field in payload) {
      updates.push(`${field} = ?`);
      values.push(payload[field]);
    }
  }

  updates.push('updated_at = ?');
  values.push(new Date().toISOString());

  values.push(certId);
  await db.run(`UPDATE user_certifications SET ${updates.join(', ')} WHERE id = ?`, values);
  await db.flushPersistence?.();

  const updated = await db.get(
    `SELECT uc.*, u.name as user_name, u.email as user_email, u.role as user_role, v.name as verified_by_name
     FROM user_certifications uc
     JOIN users u ON uc.user_id = u.id
     LEFT JOIN users v ON uc.verified_by_id = v.id
     WHERE uc.id = ?`,
    [certId]
  );
  return Response.json(updated);
}

export async function DELETE(request, { params }) {
  const { user, errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const resolvedParams = await params;
  const certId = parseInt(resolvedParams.id, 10);
  const existing = await db.get('SELECT * FROM user_certifications WHERE id = ?', [certId]);
  if (!existing) {
    return Response.json({ detail: 'Certification not found' }, { status: 404 });
  }

  const isManagerOrAdmin = ['Admin', 'Manager', 'Team Lead', 'Leadership'].includes(user.role);
  if (!isManagerOrAdmin && existing.user_id !== user.id) {
    return Response.json({ detail: 'Access denied' }, { status: 403 });
  }

  await db.run('DELETE FROM user_certifications WHERE id = ?', [certId]);
  await db.flushPersistence?.();
  return new Response(null, { status: 204 });
}
