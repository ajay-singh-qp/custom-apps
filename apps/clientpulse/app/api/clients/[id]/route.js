import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { calculateHealthScore, isNewClientAccount } from '@/lib/healthScore';
import { enrichClientInsights, inferProductUseCase, synthesizeHealthHistory } from '@/lib/clientInsights';
import { getActiveFormulas } from '@/lib/formulaStore';

export async function GET(request, { params }) {
  const { user, errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  await getActiveFormulas();

  const resolvedParams = await params;
  const clientId = parseInt(resolvedParams.id, 10);
  if (isNaN(clientId)) {
    return Response.json({ detail: 'Invalid client ID' }, { status: 400 });
  }

  const client = await db.get(`
    SELECT c.*, u.name as csm_name, u.email as csm_email, a.name as am_name, a.email as am_email 
    FROM clients c 
    LEFT JOIN users u ON c.csm_id = u.id 
    LEFT JOIN users a ON c.am_id = a.id 
    WHERE c.id = ?
  `, [clientId]);
  if (!client) {
    return Response.json({ detail: 'Client not found or access denied' }, { status: 404 });
  }

  // RBAC check
  if (user.role === 'CSM' && client.csm_id && client.csm_id !== user.id) {
    return Response.json({ detail: 'Client not found or access denied' }, { status: 404 });
  }
  if (user.role === 'Account Manager' && client.am_id && client.am_id !== user.id) {
    return Response.json({ detail: 'Client not found or access denied' }, { status: 404 });
  }

  // Fetch all associated child collections
  const projects = await db.query('SELECT * FROM projects WHERE client_id = ? ORDER BY created_at DESC', [clientId]);
  const communications = await db.query('SELECT * FROM communications WHERE client_id = ? ORDER BY date DESC', [clientId]);
  const tickets = await db.query('SELECT * FROM tickets WHERE client_id = ? ORDER BY created_at DESC', [clientId]);
  const notes = await db.query('SELECT * FROM notes WHERE client_id = ? ORDER BY created_at DESC', [clientId]);
  const timelineEvents = await db.query('SELECT * FROM timeline_events WHERE client_id = ? ORDER BY event_date DESC', [clientId]);
  const checkpoints = await db.query('SELECT * FROM checkpoints WHERE client_id = ? ORDER BY order_index ASC, date ASC', [clientId]);
  const checklists = await db.query('SELECT * FROM client_checklists WHERE client_id = ? ORDER BY order_index ASC, id ASC', [clientId]);
  const deals = await db.query('SELECT * FROM deals WHERE client_id = ? ORDER BY created_at DESC', [clientId]);
  const usersRaw = await db.query('SELECT * FROM client_users WHERE client_id = ? ORDER BY name ASC', [clientId]);
  const users = [...usersRaw].sort((a, b) => {
    const scoreUser = (u) => {
      let s = 0;
      if (u.email && String(u.email).trim()) s += 100;
      if (u.name && !/^User \d+$/i.test(u.name.trim()) && !/questionpro services/i.test(u.name.trim())) s += 30;
      if (u.status === 'Active') s += 10;
      if (u.last_contact_date) s += 5;
      return s;
    };
    const diff = scoreUser(b) - scoreUser(a);
    if (diff !== 0) return diff;
    return String(a.name || '').localeCompare(String(b.name || ''));
  });
  const alerts = await db.query('SELECT * FROM alerts WHERE client_id = ? ORDER BY created_at DESC', [clientId]);
  const healthHistories = await db.query('SELECT * FROM health_history WHERE client_id = ? ORDER BY date ASC', [clientId]);

  const nowDate = new Date();
  const isNewClient = isNewClientAccount(client, { projects, communications });

  // Dynamically align QBR status & date from completed checkpoints ONLY for new clients
  if (isNewClient) {
    const completedQbrs = checkpoints.filter(cp => 
      cp.include_in_score !== false &&
      (cp.type === 'QBR' || (cp.name || '').toLowerCase().includes('qbr')) &&
      (cp.status === 'Completed' || cp.deck_shared) &&
      (!cp.date || new Date(cp.date) <= nowDate)
    );
    if (completedQbrs.length > 0) {
      let latestQbrDate = null;
      for (const q of completedQbrs) {
        if (q.date && (!latestQbrDate || new Date(q.date) > new Date(latestQbrDate))) {
          latestQbrDate = q.date;
        }
      }
      if (latestQbrDate) {
        client.last_qbr_date = latestQbrDate;
        client.qbr_status = 'Done';
      }
    }
  }

  const clientForHealth = {
    ...client,
    product_use_case: inferProductUseCase(client, projects)
  };
  const rels = {
    projects,
    communications,
    tickets,
    checkpoints,
    checklists,
    deals,
    timeline_events: timelineEvents,
    users
  };

  const health = calculateHealthScore(clientForHealth, rels);
  const enriched = enrichClientInsights(clientForHealth, rels, health);
  const resolvedHistories = synthesizeHealthHistory(clientForHealth, health, healthHistories);

  return Response.json({
    ...client,
    ...enriched,
    health_score: health['Health Score'],
    health_classification: health['Health Classification'],
    usage_cadence: health['Usage Cadence'],
    product_adoption: health['Product Adoption'],
    customer_engagement: health['Customer Engagement'],
    support_experience: health['Support Experience'],
    value_realization: health['Value Realization'],
    commercial_renewal_health: health['Commercial & Renewal Health'],
    usage_health: health['Usage Health'],
    communication_health: health['Communication Health'],
    churn_risk: health['Risk Level'],
    churn_risk_factors: health['Risk Signals'],
    risk_signals: health['Risk Signals'],
    risk_override: health['Risk Override'],
    confidence: health.Confidence,
    data_completeness: health['Data Completeness'],
    last_meaningful_activity: health['Last Meaningful Activity'],
    next_expected_activity: health['Next Expected Activity'],
    positive_signals: health['Positive Signals'],
    negative_signals: health['Negative Signals'],
    missing_information: health['Missing Information'],
    recommended_actions: health['Recommended Actions'],
    csm_actions: health.csm_actions || [],
    am_actions: health.am_actions || [],
    zero_usage_this_month: health['Zero Usage This Month'] || false,
    is_new_client: health['Is New Client'] || false,
    checklist_score_included: health['Checklist Score Included'] || false,
    is_spark_score: Boolean(health.is_spark_score),
    moved_license_label: health.moved_license_label || null,
    projects,
    communications,
    tickets,
    notes,
    timeline_events: timelineEvents,
    checkpoints,
    checklists,
    deals,
    users,
    alerts,
    health_histories: resolvedHistories
  });
}

export async function PUT(request, { params }) {
  const { user, errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const resolvedParams = await params;
  const clientId = parseInt(resolvedParams.id, 10);
  const client = await db.get(`
    SELECT c.*, u.name as csm_name, u.email as csm_email, a.name as am_name, a.email as am_email 
    FROM clients c 
    LEFT JOIN users u ON c.csm_id = u.id 
    LEFT JOIN users a ON c.am_id = a.id 
    WHERE c.id = ?
  `, [clientId]);
  if (!client) {
    return Response.json({ detail: 'Client not found' }, { status: 404 });
  }

  const payload = await request.json();
  if (payload.license_type && (payload.license_type.toLowerCase().includes('sub account') || payload.license_type.toLowerCase().includes('team edition'))) {
    payload.license_type = 'Team Edition';
  }

  // Org ID protection: once external_id is established, only Admin can change it
  const existingOrgId = client.external_id ? String(client.external_id).trim() : '';
  if ('external_id' in payload && existingOrgId) {
    const requestedOrgId = payload.external_id ? String(payload.external_id).trim() : '';
    if (requestedOrgId !== existingOrgId && user.role !== 'Admin') {
      delete payload.external_id;
    }
  }

  // License change tracking: record previous_license_type & Upgrade/Downgrade expansion revenue
  if ('license_type' in payload && payload.license_type && client.license_type && payload.license_type !== client.license_type) {
    payload.previous_license_type = client.license_type;
    if (payload.license_change_type === 'Upgrade') {
      const upgRev = parseFloat(payload.license_upgrade_revenue || 0) || 0;
      if (upgRev > 0) {
        payload.license_upgrade_revenue = upgRev;
      }
      if (!('renewal_status' in payload) && !['Renewed', 'Cancelled', 'Churned'].includes(client.renewal_status)) {
        payload.renewal_status = 'Upgraded';
      }
    }
  }

  const allowedFields = [
    'name', 'industry', 'description', 'main_contact_name', 'main_contact_email',
    'main_contact_phone', 'secondary_contact_name', 'secondary_contact_email',
    'contract_value', 'contract_start', 'renewal_date', 'renewal_status', 'license_type',
    'previous_license_type', 'license_change_type', 'license_upgrade_revenue',
    'licensed_users', 'active_users', 'status', 'overview', 'next_action', 'next_action_due',
    'manual_health_score', 'manual_risk_override', 'manual_risk_reason', 'logo_color',
    'logo_url', 'interested_features', 'csm_id', 'am_id', 'region', 'account_executive',
    'billing_period', 'product_use_case', 'account_type', 'portfolio', 'audience_markup',
    'quick_sample', 'onboarding_meeting_link', 'onboarding_description', 'last_qbr_date',
    'next_qbr_date', 'qbr_status', 'is_manually_locked', 'external_id', 'usage_cadence'
  ];

  const updates = [];
  const values = [];

  for (const field of allowedFields) {
    if (field in payload) {
      updates.push(`${field} = ?`);
      let val = payload[field];
      if (field === 'is_manually_locked') {
        val = Boolean(val);
      } else if (typeof val === 'boolean') {
        val = val ? 1 : 0;
      }
      values.push(val);

      // Audit log if changed
      if (String(client[field]) !== String(payload[field])) {
        try {
          await db.run(
            `INSERT INTO admin_logs (user_id, action_type, entity_type, entity_id, previous_value, new_value, timestamp)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [
              user.id,
              'Edit Client',
              'Client',
              clientId,
              `${field}: ${client[field]}`,
              `${field}: ${payload[field]}`,
              new Date().toISOString()
            ]
          );
        } catch (auditErr) {
          console.warn('Audit log write error:', auditErr.message);
        }
      }
    }
  }

  if (payload.status === 'Active' && ['Churned', 'Inactive'].includes(client.status)) {
    if (!('overview' in payload)) {
      updates.push('overview = ?');
      values.push(null);
    }
    if (!('ai_summary' in payload)) {
      updates.push('ai_summary = ?');
      values.push(null);
    }
    updates.push('explicit_cancellation_intent = ?');
    values.push(false);
  }

  updates.push('updated_at = ?');
  values.push(new Date().toISOString());

  updates.push('last_manual_edit_at = ?');
  values.push(new Date().toISOString());

  values.push(clientId);

  await db.run(`UPDATE clients SET ${updates.join(', ')} WHERE id = ?`, values);
  await db.flushPersistence?.();

  const updatedClient = await db.get('SELECT * FROM clients WHERE id = ?', [clientId]);
  const projects = await db.query('SELECT * FROM projects WHERE client_id = ?', [clientId]);
  const communications = await db.query('SELECT * FROM communications WHERE client_id = ?', [clientId]);
  const tickets = await db.query('SELECT * FROM tickets WHERE client_id = ?', [clientId]);
  const checkpoints = await db.query('SELECT * FROM checkpoints WHERE client_id = ? ORDER BY order_index ASC, date ASC', [clientId]);
  const checklists = await db.query('SELECT * FROM client_checklists WHERE client_id = ? ORDER BY order_index ASC, id ASC', [clientId]);
  const deals = await db.query('SELECT * FROM deals WHERE client_id = ?', [clientId]);
  const timelineEvents = await db.query('SELECT * FROM timeline_events WHERE client_id = ?', [clientId]);
  const users = await db.query('SELECT * FROM client_users WHERE client_id = ?', [clientId]);

  const nowDate = new Date();
  const isNewClient = isNewClientAccount(updatedClient, { projects, communications });

  // Dynamically align QBR status & date from completed checkpoints ONLY for new clients
  if (isNewClient) {
    const completedQbrs = checkpoints.filter(cp => 
      cp.include_in_score !== false &&
      (cp.type === 'QBR' || (cp.name || '').toLowerCase().includes('qbr')) &&
      (cp.status === 'Completed' || cp.deck_shared) &&
      (!cp.date || new Date(cp.date) <= nowDate)
    );
    if (completedQbrs.length > 0) {
      let latestQbrDate = null;
      for (const q of completedQbrs) {
        if (q.date && (!latestQbrDate || new Date(q.date) > new Date(latestQbrDate))) {
          latestQbrDate = q.date;
        }
      }
      if (latestQbrDate) {
        updatedClient.last_qbr_date = latestQbrDate;
        updatedClient.qbr_status = 'Done';
      }
    }
  }

  const clientForHealth = {
    ...updatedClient,
    product_use_case: inferProductUseCase(updatedClient, projects)
  };
  const rels = {
    projects,
    communications,
    tickets,
    checkpoints,
    checklists,
    deals,
    timeline_events: timelineEvents,
    users
  };

  const health = calculateHealthScore(clientForHealth, rels);
  const enriched = enrichClientInsights(clientForHealth, rels, health);

  return Response.json({
    ...updatedClient,
    ...enriched,
    health_score: health['Health Score'],
    usage_health: health['Usage Health'],
    communication_health: health['Communication Health'],
    churn_risk: health['Risk Level'],
    churn_risk_factors: health['Risk Signals'],
    risk_signals: health['Risk Signals'],
    zero_usage_this_month: health['Zero Usage This Month'] || false,
    is_new_client: health['Is New Client'] || false,
    checklist_score_included: health['Checklist Score Included'] || false
  });
}

export const PATCH = PUT;

export async function DELETE(request, { params }) {
  const { user, errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  if (!['Admin', 'Manager'].includes(user.role)) {
    return Response.json({ detail: 'Only Admins and Managers can delete clients permanently.' }, { status: 403 });
  }

  const resolvedParams = await params;
  const clientId = parseInt(resolvedParams.id, 10);
  const client = await db.get(`
    SELECT c.*, u.name as csm_name, u.email as csm_email, a.name as am_name, a.email as am_email 
    FROM clients c 
    LEFT JOIN users u ON c.csm_id = u.id 
    LEFT JOIN users a ON c.am_id = a.id 
    WHERE c.id = ?
  `, [clientId]);
  if (!client) {
    return Response.json({ detail: 'Client not found' }, { status: 404 });
  }

  await db.transaction(async () => {
    // Delete escalation comments and history for this client's escalations
    await db.run(
      `DELETE FROM escalation_comments WHERE escalation_id IN (SELECT id FROM escalations WHERE client_id = ?)`,
      [clientId]
    );
    await db.run(
      `DELETE FROM escalation_history WHERE escalation_id IN (SELECT id FROM escalations WHERE client_id = ?)`,
      [clientId]
    );
    await db.run('DELETE FROM escalations WHERE client_id = ?', [clientId]);

    // Delete client update deliveries
    await db.run('DELETE FROM client_update_deliveries WHERE client_id = ?', [clientId]);

    // Delete child resources
    await db.run('DELETE FROM projects WHERE client_id = ?', [clientId]);
    await db.run('DELETE FROM communications WHERE client_id = ?', [clientId]);
    await db.run('DELETE FROM tickets WHERE client_id = ?', [clientId]);
    await db.run('DELETE FROM notes WHERE client_id = ?', [clientId]);
    await db.run('DELETE FROM timeline_events WHERE client_id = ?', [clientId]);
    await db.run('DELETE FROM checkpoints WHERE client_id = ?', [clientId]);
    await db.run('DELETE FROM deals WHERE client_id = ?', [clientId]);
    await db.run('DELETE FROM client_users WHERE client_id = ?', [clientId]);
    await db.run('DELETE FROM alerts WHERE client_id = ?', [clientId]);
    await db.run('DELETE FROM health_history WHERE client_id = ?', [clientId]);

    // Delete client record
    await db.run('DELETE FROM clients WHERE id = ?', [clientId]);

    // Audit log
    await db.run(
      `INSERT INTO admin_logs (user_id, action_type, entity_type, entity_id, previous_value, new_value, timestamp)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        user.id,
        'Delete Client',
        'Client',
        clientId,
        client.name,
        null,
        new Date().toISOString()
      ]
    );
  });

  return new Response(null, { status: 204 });
}
