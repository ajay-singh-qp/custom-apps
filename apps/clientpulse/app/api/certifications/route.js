import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';

export async function GET(request) {
  const { user, errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const url = new URL(request.url);
  const userId = url.searchParams.get('user_id');
  const skillId = url.searchParams.get('skill_id');
  const verifiedOnly = url.searchParams.get('verified');

  const isLeader = ['Admin', 'Manager', 'Team Lead', 'Leadership'].includes(user?.role);

  let sql = `
    SELECT 
      uc.*,
      u.name as user_name,
      u.email as user_email,
      u.role as user_role,
      u.region as user_region,
      s.name as catalog_skill_name,
      s.issuing_org as catalog_issuing_org,
      v.name as verified_by_name
    FROM user_certifications uc
    JOIN users u ON uc.user_id = u.id
    LEFT JOIN csm_skills s ON uc.skill_id = s.id
    LEFT JOIN users v ON uc.verified_by_id = v.id
    WHERE 1=1
  `;
  const params = [];

  // Security & Privacy: TL and Managers can see who did which certificate.
  // Regular team members (CSMs, AMs) can only see their own completed certifications.
  if (!isLeader) {
    sql += ' AND uc.user_id = ?';
    params.push(user.id);
  } else if (userId) {
    sql += ' AND uc.user_id = ?';
    params.push(parseInt(userId, 10));
  }
  if (skillId) {
    sql += ' AND uc.skill_id = ?';
    params.push(parseInt(skillId, 10));
  }
  if (verifiedOnly !== null && verifiedOnly !== undefined && verifiedOnly !== '') {
    sql += ' AND uc.is_verified = ?';
    params.push(verifiedOnly === 'true' || verifiedOnly === '1');
  }

  sql += ' ORDER BY uc.is_verified DESC, uc.issue_date DESC, uc.id DESC';

  const rows = await db.query(sql, params);
  return Response.json(rows);
}

export async function POST(request) {
  const { user, errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const payload = await request.json();
  const isManagerOrAdmin = ['Admin', 'Manager', 'Team Lead', 'Leadership'].includes(user.role);

  // If normal CSM, can only submit for themselves
  const targetUserId = isManagerOrAdmin && payload.user_id ? parseInt(payload.user_id, 10) : user.id;

  const skillId = payload.skill_id ? parseInt(payload.skill_id, 10) : null;
  let skillName = (payload.skill_name || '').trim();
  let category = (payload.category || 'Product Certification').trim();

  if (skillId) {
    const catalogSkill = await db.get('SELECT * FROM csm_skills WHERE id = ?', [skillId]);
    if (catalogSkill) {
      skillName = catalogSkill.name;
      category = catalogSkill.category;
    }
  }

  if (!skillName) {
    return Response.json({ detail: 'Certification / Skill name is required' }, { status: 400 });
  }

  const credentialUrl = (payload.credential_url || '').trim();
  const issueDate = payload.issue_date || new Date().toISOString().split('T')[0];
  const expiryDate = payload.expiry_date || null;
  const notes = (payload.notes || '').trim();

  // Only manager/admin can pre-verify
  const isVerified = Boolean(isManagerOrAdmin && (payload.is_verified === 1 || payload.is_verified === true));
  const verifiedById = isVerified ? user.id : null;
  const verifiedAt = isVerified ? new Date().toISOString() : null;

  const now = new Date().toISOString();
  const result = await db.run(
    `INSERT INTO user_certifications 
     (user_id, skill_id, skill_name, category, credential_url, is_verified, verified_by_id, verified_at, issue_date, expiry_date, notes, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      targetUserId,
      skillId,
      skillName,
      category,
      credentialUrl,
      isVerified,
      verifiedById,
      verifiedAt,
      issueDate,
      expiryDate,
      notes,
      now,
      now
    ]
  );

  const newCert = await db.get(
    `SELECT uc.*, u.name as user_name, u.email as user_email, u.role as user_role, v.name as verified_by_name
     FROM user_certifications uc
     JOIN users u ON uc.user_id = u.id
     LEFT JOIN users v ON uc.verified_by_id = v.id
     WHERE uc.id = ?`,
    [result.lastInsertRowid]
  );

  return Response.json(newCert, { status: 201 });
}
