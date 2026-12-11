import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';

export async function GET(request) {
  const { user, errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const { searchParams } = new URL(request.url);
  const alertType = searchParams.get('type');
  const severity = searchParams.get('severity');
  const includeArchived = searchParams.get('include_archived') === 'true';

  let sql = `
    SELECT a.*, c.name as client_name
    FROM alerts a
    LEFT JOIN clients c ON a.client_id = c.id
    WHERE 1=1
  `;
  const params = [];

  if (!includeArchived) {
    const nowIso = new Date().toISOString();
    sql += ' AND a.is_archived = false AND (a.is_snoozed = false OR a.snooze_until <= ?)';
    params.push(nowIso);
  }

  // Never surface stale renewal alerts for already-renewed, upgraded, cancelled, churned, or inactive clients
  sql += ` AND NOT (
    a.alert_type IN ('Renewal', 'Renewal Overdue')
    AND (
      c.id IS NULL
      OR c.status IN ('Churned', 'Inactive')
      OR c.renewal_status IN ('Renewed', 'Upgraded', 'Cancelled', 'Churned')
    )
  )`;

  // Role-based notification and alert routing
  if (user.role === 'CSM' || user.role === 'Account Manager') {
    // CSMs only receive notifications and alerts for their own assigned clients
    sql += ' AND (c.csm_id = ? OR c.am_id = ?)';
    params.push(user.id, user.id);
  } else if (user.role === 'Team Lead') {
    // Team Leads handle Level-1 escalations & expansion alerts for their team
    sql += " AND a.alert_type IN ('Escalation', 'Management Escalation', 'Expansion', 'Expansion Won')";
    const teamMembers = await db.query('SELECT id FROM users WHERE manager_id = ?', [user.id]);
    const teamIds = [user.id, ...teamMembers.map((m) => m.id)];
    const placeholders = teamIds.map(() => '?').join(',');
    sql += ` AND (c.csm_id IN (${placeholders}) OR c.am_id IN (${placeholders}) OR a.title LIKE ? OR a.message LIKE ?)`;
    params.push(...teamIds, ...teamIds, `%@${user.name}%`, `%@${user.name}%`);
  } else if (user.role === 'Manager' || user.role === 'Leadership') {
    // Managers only receive Management-level escalations (or @mentions), not initial CSM -> TL escalations
    sql += " AND (a.alert_type IN ('Management Escalation', 'Expansion', 'Expansion Won') OR a.message LIKE ? OR a.title LIKE ?)";
    params.push(`%@${user.name}%`, `%@${user.name}%`);
  }

  if (alertType) {
    if (alertType === 'Renewal') {
      sql += " AND a.alert_type IN ('Renewal', 'Renewal Overdue')";
    } else {
      sql += ' AND a.alert_type = ?';
      params.push(alertType);
    }
  }
  if (severity) {
    sql += ' AND a.severity = ?';
    params.push(severity);
  }

  sql += " ORDER BY CASE WHEN a.alert_type IN ('Renewal', 'Renewal Overdue') THEN 0 ELSE 1 END ASC, CASE WHEN a.alert_type IN ('Renewal', 'Renewal Overdue') THEN c.renewal_date END ASC, a.created_at DESC";

  const alerts = await db.query(sql, params);

  const cleanedAlerts = alerts.map(a => {
    let cleanTitle = a.title || '';
    cleanTitle = cleanTitle
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&#39;/g, "'")
      .replace(/&quot;/g, '"');

    if (cleanTitle.includes('...') && a.client_name) {
      if (cleanTitle.includes('—')) {
        const prefix = cleanTitle.split('—')[0].trim();
        cleanTitle = `${prefix} — ${a.client_name}`;
      } else if (cleanTitle.includes(':')) {
        const prefix = cleanTitle.split(':')[0].trim();
        cleanTitle = `${prefix}: ${a.client_name}`;
      }
    }

    let cleanMessage = a.message || '';
    cleanMessage = cleanMessage
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&#39;/g, "'")
      .replace(/&quot;/g, '"');

    return {
      ...a,
      title: cleanTitle,
      message: cleanMessage
    };
  });

  const seenAlertKeys = new Set();
  const dedupedAlerts = [];
  for (const item of cleanedAlerts) {
    const isRenewalType = item.alert_type === 'Renewal' || item.alert_type === 'Renewal Overdue';
    const dedupeKey = isRenewalType
      ? `renewal:${item.client_id}`
      : `${item.client_id}:${item.alert_type}:${(item.title || '').trim().toLowerCase()}`;
    if (seenAlertKeys.has(dedupeKey)) continue;
    seenAlertKeys.add(dedupeKey);
    dedupedAlerts.push(item);
  }

  return Response.json(dedupedAlerts);
}
