import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';

export async function GET(request) {
  const { user, errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const { searchParams } = new URL(request.url);
  const status = searchParams.get('status');
  const severity = searchParams.get('severity');

  let sql = `
    SELECT e.*, c.name as client_name, u1.name as created_by_name, u2.name as assigned_to_name
    FROM escalations e
    JOIN clients c ON e.client_id = c.id
    JOIN users u1 ON e.created_by_id = u1.id
    LEFT JOIN users u2 ON e.assigned_to_id = u2.id
    WHERE 1=1
  `;
  const params = [];

  // Filter based on user role and involvement
  if (user.role === 'CSM' || user.role === 'Account Manager') {
    sql += ` AND (
      e.created_by_id = ?
      OR e.assigned_to_id = ?
      OR c.csm_id = ?
      OR c.am_id = ?
      OR e.id IN (SELECT escalation_id FROM escalation_comments WHERE user_id = ?)
    )`;
    params.push(user.id, user.id, user.id, user.id, user.id);
  } else if (user.role === 'Team Lead') {
    const teamMembers = await db.query('SELECT id FROM users WHERE manager_id = ?', [user.id]);
    const teamIds = [user.id, ...teamMembers.map((m) => m.id)];
    const placeholders = teamIds.map(() => '?').join(',');
    sql += ` AND (
      e.created_by_id IN (${placeholders})
      OR e.assigned_to_id = ?
      OR c.csm_id IN (${placeholders})
      OR c.am_id IN (${placeholders})
      OR e.id IN (SELECT escalation_id FROM escalation_comments WHERE user_id = ?)
    )`;
    params.push(...teamIds, user.id, ...teamIds, ...teamIds, user.id);
  } else if (user.role === 'Manager' || user.role === 'Leadership') {
    // Manager only sees escalations once escalated to Management (or directly assigned/created by them)
    sql += ` AND (
      e.current_level = 'Management'
      OR e.status = 'Escalated to Management'
      OR e.escalated_to_management_at IS NOT NULL
      OR e.assigned_to_id = ?
      OR e.created_by_id = ?
    )`;
    params.push(user.id, user.id);
  }

  if (status) {
    sql += ' AND e.status = ?';
    params.push(status);
  }
  if (severity) {
    sql += ' AND e.severity = ?';
    params.push(severity);
  }

  sql += ' ORDER BY e.created_at DESC';
  const escalations = await db.query(sql, params);

  // Attach comments and client details
  const enriched = [];
  for (const esc of escalations) {
    const comments = await db.query(
      `SELECT ec.*, u.name as user_name, u.role as user_role
       FROM escalation_comments ec
       JOIN users u ON ec.user_id = u.id
       WHERE ec.escalation_id = ?
       ORDER BY ec.created_at ASC`,
      [esc.id]
    );
    enriched.push({
      ...esc,
      comments,
      comments_count: comments.length,
      client: {
        id: esc.client_id,
        name: esc.client_name
      },
      created_by: {
        id: esc.created_by_id,
        name: esc.created_by_name
      },
      assigned_to: esc.assigned_to_id
        ? { id: esc.assigned_to_id, name: esc.assigned_to_name }
        : null
    });
  }

  return Response.json(enriched);
}

export async function POST(request) {
  const { user, errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const payload = await request.json();
  if (!payload.client_id || !payload.title || !payload.reason || !payload.severity) {
    return Response.json({ detail: 'client_id, title, reason, and severity are required' }, { status: 400 });
  }

  const client = await db.get('SELECT * FROM clients WHERE id = ?', [payload.client_id]);
  if (!client) {
    return Response.json({ detail: 'Client not found' }, { status: 404 });
  }

  // Auto assign first to Team Lead in hierarchy (CSM -> Team Lead -> Management)
  let assignedToId = payload.assigned_to_id || null;
  if (!assignedToId) {
    if (user.manager_id) {
      const directLead = await db.get('SELECT id, role FROM users WHERE id = ?', [user.manager_id]);
      if (directLead && directLead.role === 'Team Lead') {
        assignedToId = directLead.id;
      }
    }
    if (!assignedToId) {
      const defaultTl = await db.get("SELECT id FROM users WHERE role = 'Team Lead' LIMIT 1");
      if (defaultTl) assignedToId = defaultTl.id;
      else if (user.manager_id) assignedToId = user.manager_id;
    }
  }

  const nowStr = new Date().toISOString();
  const result = await db.run(
    `INSERT INTO escalations (
      client_id, title, reason, severity, status, current_level, created_by_id, assigned_to_id, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      payload.client_id,
      payload.title.trim(),
      payload.reason.trim(),
      payload.severity,
      'Pending TL Review',
      'Team Lead',
      user.id,
      assignedToId,
      nowStr,
      nowStr
    ]
  );

  const escalationId = result.lastInsertRowid;

  // Create initial comment if notes provided
  if (payload.initial_comment) {
    await db.run(
      'INSERT INTO escalation_comments (escalation_id, user_id, message, created_at) VALUES (?, ?, ?, ?)',
      [escalationId, user.id, payload.initial_comment.trim(), nowStr]
    );
  }

  // Create alert for assigned team lead
  await db.run(
    `INSERT INTO alerts (client_id, alert_type, severity, title, message, is_read, is_archived, is_snoozed, created_at)
     VALUES (?, ?, ?, ?, ?, false, false, false, ?)`,
    [
      payload.client_id,
      'Escalation',
      payload.severity,
      `New Escalation: ${payload.title} for ${client.name}`,
      `Created by ${user.name}: ${payload.reason.slice(0, 100)}...`,
      nowStr
    ]
  );

  const newEsc = await db.get(
    `SELECT e.*, c.name as client_name, u1.name as created_by_name, u2.name as assigned_to_name
     FROM escalations e
     JOIN clients c ON e.client_id = c.id
     JOIN users u1 ON e.created_by_id = u1.id
     LEFT JOIN users u2 ON e.assigned_to_id = u2.id
     WHERE e.id = ?`,
    [escalationId]
  );

  await db.flushPersistence?.();

  return Response.json(
    {
      ...newEsc,
      client: { id: newEsc.client_id, name: newEsc.client_name },
      created_by: { id: newEsc.created_by_id, name: newEsc.created_by_name },
      assigned_to: newEsc.assigned_to_id ? { id: newEsc.assigned_to_id, name: newEsc.assigned_to_name } : null
    },
    { status: 201 }
  );
}
