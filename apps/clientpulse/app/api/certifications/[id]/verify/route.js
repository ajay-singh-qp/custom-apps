import db from '@/lib/db';
import { requireRole } from '@/lib/auth';

export async function PATCH(request, { params }) {
  const { user, errorResponse } = requireRole(request, ['Admin', 'Manager', 'Team Lead', 'Leadership']);
  if (errorResponse) return errorResponse;

  const resolvedParams = await params;
  const certId = parseInt(resolvedParams.id, 10);
  const cert = await db.get('SELECT * FROM user_certifications WHERE id = ?', [certId]);
  if (!cert) {
    return Response.json({ detail: 'Certification not found' }, { status: 404 });
  }

  // Toggle or explicit set
  let newStatus = Boolean(cert.is_verified) ? false : true;
  try {
    const body = await request.json();
    if (body && typeof body.is_verified === 'boolean') {
      newStatus = body.is_verified;
    } else if (body && (body.is_verified === 1 || body.is_verified === 0)) {
      newStatus = body.is_verified === 1;
    }
  } catch {
    // If empty payload, simply toggle
  }

  const verifiedById = newStatus ? user.id : null;
  const verifiedAt = newStatus ? new Date().toISOString() : null;

  await db.run(
    `UPDATE user_certifications 
     SET is_verified = ?, verified_by_id = ?, verified_at = ?, updated_at = ?
     WHERE id = ?`,
    [newStatus, verifiedById, verifiedAt, new Date().toISOString(), certId]
  );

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
