import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';

export async function POST(request) {
  const { user, errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  // Serialize alert generation requests to prevent race-condition duplicates
  const prevLock = global.__clientpulse_alert_gen_lock__ || Promise.resolve();
  let releaseLock;
  const nextLock = new Promise(resolve => { releaseLock = resolve; });
  global.__clientpulse_alert_gen_lock__ = prevLock.then(() => nextLock, () => nextLock);
  await prevLock.catch(() => {});

  try {
    const now = new Date();
    const nowIso = now.toISOString();
    let generatedCount = 0;

    // 0a. Archive stale renewal alerts for already-renewed / upgraded / cancelled / churned / inactive accounts
    await db.run(
      `UPDATE alerts
       SET is_archived = true, updated_at = ?
       WHERE alert_type IN ('Renewal', 'Renewal Overdue')
         AND is_archived = false
         AND client_id IN (
           SELECT id FROM clients
           WHERE status IN ('Churned', 'Inactive')
              OR renewal_status IN ('Renewed', 'Upgraded', 'Cancelled', 'Churned')
              OR renewal_date IS NULL
         )`,
      [nowIso]
    );

    // 0b. Clean up any duplicate active alerts (keeping the newest record per key)
    const activeRows = await db.query(
      'SELECT id, client_id, alert_type, title FROM alerts WHERE is_archived = false ORDER BY id DESC'
    );
    const seenKeys = new Set();
    const duplicateIds = [];
    for (const row of activeRows) {
      const isRenewal = row.alert_type === 'Renewal' || row.alert_type === 'Renewal Overdue';
      const key = isRenewal
        ? `renewal:${row.client_id}`
        : `${row.client_id}:${row.alert_type}:${(row.title || '').trim().toLowerCase()}`;
      if (seenKeys.has(key)) {
        duplicateIds.push(row.id);
      } else {
        seenKeys.add(key);
      }
    }
    if (duplicateIds.length > 0) {
      for (let i = 0; i < duplicateIds.length; i += 100) {
        const chunk = duplicateIds.slice(i, i + 100);
        const ph = chunk.map(() => '?').join(', ');
        await db.run(`DELETE FROM alerts WHERE id IN (${ph})`, chunk);
      }
    }

    // 1. CSM / AM: Generate individual alerts ONLY for unrenewed active accounts within [-30d, +60d]
    if (user.role === 'CSM' || user.role === 'Account Manager') {
      const myClients = await db.query(
        `SELECT id, name, renewal_date, renewal_status 
         FROM clients 
         WHERE (csm_id = ? OR am_id = ?) 
           AND status NOT IN ('Churned', 'Inactive')
           AND (renewal_status IS NULL OR renewal_status NOT IN ('Renewed', 'Upgraded', 'Cancelled', 'Churned'))
           AND renewal_date IS NOT NULL`,
        [user.id, user.id]
      );

      // Clean up any old consolidated summary alerts that might have been inserted previously
      await db.run(
        `DELETE FROM alerts WHERE alert_type = 'Renewal' AND (title LIKE 'ClientPulse · %' OR title LIKE 'Upcoming Renewals:%')`
      );

      const upcomingRenewals = [];
      const outOfWindowIds = [];
      for (const client of myClients) {
        const renewalDate = new Date(client.renewal_date);
        const diffDays = Math.ceil((renewalDate - now) / (1000 * 60 * 60 * 24));
        if (diffDays >= -30 && diffDays <= 60) {
          upcomingRenewals.push({ ...client, diffDays });
        } else {
          outOfWindowIds.push(client.id);
        }
      }

      if (outOfWindowIds.length > 0) {
        const ph = outOfWindowIds.map(() => '?').join(', ');
        await db.run(
          `UPDATE alerts SET is_archived = true, updated_at = ?
           WHERE alert_type IN ('Renewal', 'Renewal Overdue') AND is_archived = false AND client_id IN (${ph})`,
          [nowIso, ...outOfWindowIds]
        );
      }

      for (const client of upcomingRenewals) {
        const renewalDate = new Date(client.renewal_date);
        const formattedDate = renewalDate.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });
        let alertTitle = '';
        let alertMsg = '';
        let severity = 'Medium';
        let alertType = 'Renewal';

        if (client.diffDays < 0) {
          alertTitle = `Overdue Renewal: ${client.name} (${Math.abs(client.diffDays)}d overdue)`;
          alertMsg = `Contract renewal is overdue by ${Math.abs(client.diffDays)} days (${formattedDate}). Contact account stakeholder immediately to secure renewal terms.`;
          severity = 'Critical';
          alertType = 'Renewal Overdue';
        } else if (client.diffDays === 0) {
          alertTitle = `Renewal Due Today: ${client.name}`;
          alertMsg = `Account renewal is due today (${formattedDate}). Confirm final signature and execution.`;
          severity = 'Critical';
          alertType = 'Renewal';
        } else if (client.diffDays <= 7) {
          alertTitle = `Upcoming Renewal: ${client.name} (${client.diffDays}d)`;
          alertMsg = `Account renewal due in ${client.diffDays} day${client.diffDays === 1 ? '' : 's'} (${formattedDate}). Finalize terms and renewal agreement.`;
          severity = 'High';
          alertType = 'Renewal';
        } else {
          alertTitle = `Upcoming Renewal: ${client.name} (${client.diffDays}d)`;
          alertMsg = `Account renewal due in ${client.diffDays} days (${formattedDate}). Review commercial terms, contract value, and renewal timeline.`;
          severity = client.diffDays <= 30 ? 'Medium' : 'Low';
          alertType = 'Renewal';
        }

        const existing = await db.get(
          `SELECT id FROM alerts WHERE client_id = ? AND alert_type IN ('Renewal', 'Renewal Overdue') AND is_archived = false LIMIT 1`,
          [client.id]
        );

        if (!existing) {
          await db.run(
            `INSERT INTO alerts (client_id, alert_type, title, message, severity, is_read, is_archived, is_snoozed, created_at)
             VALUES (?, ?, ?, ?, ?, false, false, false, ?)`,
            [client.id, alertType, alertTitle, alertMsg, severity, nowIso]
          );
          generatedCount++;
        } else {
          await db.run(
            `UPDATE alerts SET alert_type = ?, title = ?, message = ?, severity = ?, updated_at = ? WHERE id = ?`,
            [alertType, alertTitle, alertMsg, severity, nowIso, existing.id]
          );
        }
      }

      // 1b. CSM / AM: Risk, Open Bug, Usage Blackout (90+d), and Comm Blackout (60+d) alerts for assigned active accounts
      const activeAssigned = await db.query(
        `SELECT id, name, COALESCE(manual_health_score, calculated_health_score, client_health_score) as health_score, COALESCE(manual_risk_override, risk_level) as churn_risk, last_activity_date, manual_risk_reason
         FROM clients
         WHERE (csm_id = ? OR am_id = ?)
           AND (status IS NULL OR status NOT IN ('Churned', 'Inactive'))
           AND (renewal_status IS NULL OR renewal_status NOT IN ('Churned', 'Cancelled'))`,
        [user.id, user.id]
      );

      const upsertCategoryAlert = async (clientId, alertType, title, message, severity) => {
        const existing = await db.get(
          `SELECT id FROM alerts WHERE client_id = ? AND alert_type = ? AND is_archived = false LIMIT 1`,
          [clientId, alertType]
        );
        if (!existing) {
          await db.run(
            `INSERT INTO alerts (client_id, alert_type, title, message, severity, is_read, is_archived, is_snoozed, created_at)
             VALUES (?, ?, ?, ?, ?, false, false, false, ?)`,
            [clientId, alertType, title, message, severity, nowIso]
          );
          generatedCount++;
        }
      };

      for (const c of activeAssigned) {
        // Risk Alert
        const isHighRisk = ['Critical', 'High'].includes(c.churn_risk) || (c.health_score != null && c.health_score < 45);
        if (isHighRisk) {
          await upsertCategoryAlert(
            c.id,
            'Risk',
            `Churn Risk Alert: ${c.name} (Health ${c.health_score ?? 0}/100)`,
            c.manual_risk_reason || `${c.name} is flagged as ${c.churn_risk || 'High'} Risk (Health ${c.health_score ?? 0}/100). Review engagement and adoption blockers.`,
            c.churn_risk === 'Critical' || (c.health_score ?? 100) < 30 ? 'Critical' : 'High'
          );
        }

        // Open Bug Alert
        const openBug = await db.get(
          `SELECT title FROM tickets
           WHERE client_id = ?
             AND LOWER(COALESCE(ticket_type, '')) IN ('bug', 'annoyance')
             AND (status IS NULL OR status NOT IN ('Resolved', 'Closed'))
           ORDER BY created_at DESC LIMIT 1`,
          [c.id]
        );
        if (openBug) {
          await upsertCategoryAlert(
            c.id,
            'Bug',
            `Open Bug: ${c.name} — ${String(openBug.title || 'Technical Issue').slice(0, 75)}`,
            `Unresolved product bug/annoyance ticket open on ${c.name}. Coordinate with Support/Engineering for resolution.`,
            'High'
          );
        }

        // Usage Blackout (90+ days without survey activity)
        const projRows = await db.query(
          `SELECT last_response_date, start_date FROM projects WHERE client_id = ?`,
          [c.id]
        );
        let latestProjMs = 0;
        for (const pr of projRows || []) {
          const dt = pr.last_response_date || pr.start_date;
          if (dt) {
            const ms = new Date(dt).getTime();
            if (!isNaN(ms) && ms > latestProjMs) latestProjMs = ms;
          }
        }
        const projDays = latestProjMs > 0 ? Math.floor((now.getTime() - latestProjMs) / (1000 * 60 * 60 * 24)) : 999;
        if (projDays >= 90) {
          await upsertCategoryAlert(
            c.id,
            'NonUsage',
            `Usage Blackout: ${c.name} (${projDays >= 900 ? 'No recent surveys' : `${projDays}d inactive`})`,
            `No active survey usage recorded for ${c.name} in ${projDays >= 900 ? '90+ days' : `${projDays} days`}. Reach out to schedule an activation session.`,
            'Medium'
          );
        }

        // Comm Blackout (60+ days without Activity Log touchpoint)
        const latestComm = await db.get(
          `SELECT date FROM communications WHERE client_id = ? AND date IS NOT NULL ORDER BY date DESC LIMIT 1`,
          [c.id]
        );
        const commDays = latestComm?.date ? Math.floor((now - new Date(latestComm.date)) / (1000 * 60 * 60 * 24)) : 999;
        if (commDays >= 60) {
          await upsertCategoryAlert(
            c.id,
            'CommBlackout',
            `Comm Blackout: ${c.name} (${commDays >= 900 ? 'No logs' : `${commDays}d since contact`})`,
            `No customer communication logged in Activity Logs for ${c.name} in ${commDays >= 900 ? '60+ days' : `${commDays} days`}.`,
            'Medium'
          );
        }
      }
    }

    // 2. Manager and TL: ONLY get Escalation notifications from real active escalations, nothing else
    if (user.role === 'Manager' || user.role === 'Team Lead' || user.role === 'Admin') {
      const openEscalations = await db.query(`
        SELECT e.id, e.client_id, e.title, e.reason, e.status, e.severity, e.current_level, c.name as client_name
        FROM escalations e
        JOIN clients c ON e.client_id = c.id
        WHERE e.status IN ('Pending TL Review', 'Escalated to Management', 'In Progress')
      `);

      for (const esc of openEscalations) {
        const isMgmt = esc.status === 'Escalated to Management' || esc.current_level === 'Management';
        const alertType = isMgmt ? 'Management Escalation' : 'Escalation';
        const severity = isMgmt ? 'Critical' : (esc.severity || 'High');

        const existing = await db.get(
          `SELECT id FROM alerts WHERE client_id = ? AND alert_type = ? AND is_archived = false`,
          [esc.client_id, alertType]
        );

        if (!existing) {
          await db.run(
            `INSERT INTO alerts (client_id, alert_type, title, message, severity, is_read, is_archived, is_snoozed, created_at)
             VALUES (?, ?, ?, ?, ?, false, false, false, ?)`,
            [
              esc.client_id,
              alertType,
              isMgmt ? `Executive Escalation: ${esc.title} — ${esc.client_name}` : `Pending TL Review: ${esc.title} — ${esc.client_name}`,
              esc.reason || 'Escalation requires timely leadership action and resolution plan.',
              severity,
              nowIso
            ]
          );
          generatedCount++;
        }
      }

      // Manager & TL: Expansion Alerts on high-value won & pipeline growth opportunities
      const expansionDeals = await db.query(`
        SELECT d.id, d.client_id, d.name, d.amount, d.deal_type, d.outcome, c.name as client_name, u.name as csm_name
        FROM deals d
        JOIN clients c ON d.client_id = c.id
        LEFT JOIN users u ON c.csm_id = u.id
        WHERE d.amount >= 2000 AND d.outcome IN ('Won', 'In Pipeline', 'Pitched')
        LIMIT 10
      `);

      for (const deal of (expansionDeals || [])) {
        const isWon = deal.outcome === 'Won';
        const alertType = isWon ? 'Expansion Won' : 'Expansion';
        const alertTitle = isWon 
          ? `Expansion Won: ${deal.client_name} (+$${Number(deal.amount).toLocaleString()})`
          : `Expansion Opportunity: ${deal.name} — ${deal.client_name} ($${Number(deal.amount).toLocaleString()})`;
        const alertMsg = isWon
          ? `${deal.deal_type || 'Add-on'} contract closed for ${deal.client_name}. Added $${Number(deal.amount).toLocaleString()} ARR. CSM: ${deal.csm_name || 'Assigned CSM'}.`
          : `Active growth deal in pipeline (${deal.name}) valued at $${Number(deal.amount).toLocaleString()}. CSM: ${deal.csm_name || 'Assigned CSM'}.`;
        const severity = isWon ? 'Critical' : 'High';

        const existing = await db.get(
          `SELECT id FROM alerts WHERE client_id = ? AND alert_type = ? AND title = ? AND is_archived = false`,
          [deal.client_id, alertType, alertTitle]
        );

        if (!existing) {
          await db.run(
            `INSERT INTO alerts (client_id, alert_type, title, message, severity, is_read, is_archived, is_snoozed, created_at)
             VALUES (?, ?, ?, ?, ?, false, false, false, ?)`,
            [deal.client_id, alertType, alertTitle, alertMsg, severity, nowIso]
          );
          generatedCount++;
        }
      }
    }

    return Response.json({
      status: 'success',
      message: 'Role-based alerts processed successfully without notification bomb',
      generated: generatedCount
    });
  } catch (err) {
    console.error('Error generating alerts:', err);
    return Response.json({ status: 'success', generated: 0 });
  } finally {
    if (releaseLock) releaseLock();
  }
}
