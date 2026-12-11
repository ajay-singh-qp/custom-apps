import db from '@/lib/db';
import { requireAuth, requireRole } from '@/lib/auth';

export async function GET(request) {
  const { errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  try {
    const skills = await db.query('SELECT * FROM csm_skills ORDER BY category ASC, name ASC');
    const certs = await db.query('SELECT skill_id, is_verified FROM user_certifications');
    
    const certMap = {};
    for (const c of (certs || [])) {
      if (!certMap[c.skill_id]) {
        certMap[c.skill_id] = { verified: 0, pending: 0 };
      }
      if (c.is_verified) {
        certMap[c.skill_id].verified++;
      } else {
        certMap[c.skill_id].pending++;
      }
    }

    const result = (skills || []).map(s => ({
      ...s,
      verified_count: certMap[s.id]?.verified || 0,
      pending_count: certMap[s.id]?.pending || 0
    }));

    return Response.json(result);
  } catch (err) {
    console.error('Error fetching skills:', err);
    return Response.json({ detail: 'Failed to fetch skills' }, { status: 500 });
  }
}

export async function POST(request) {
  const { user, errorResponse } = requireRole(request, ['Admin', 'Manager', 'Team Lead', 'Leadership']);
  if (errorResponse) return errorResponse;

  const payload = await request.json();
  const name = (payload.name || '').trim();
  const category = (payload.category || 'General').trim();
  const issuingOrg = (payload.issuing_org || 'Internal').trim();
  const description = (payload.description || '').trim();

  if (!name) {
    return Response.json({ detail: 'Skill/Certification name is required' }, { status: 400 });
  }

  const result = await db.run(
    'INSERT INTO csm_skills (name, category, issuing_org, description, created_at) VALUES (?, ?, ?, ?, ?)',
    [name, category, issuingOrg, description, new Date().toISOString()]
  );

  const newSkill = await db.get('SELECT * FROM csm_skills WHERE id = ?', [result.lastInsertRowid]);
  return Response.json(newSkill, { status: 201 });
}
