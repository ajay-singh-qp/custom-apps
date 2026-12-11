import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { calculateHealthScore, isNewClientAccount } from '@/lib/healthScore';
import { enrichClientInsights, inferProductUseCase } from '@/lib/clientInsights';
import { getActiveFormulas } from '@/lib/formulaStore';

export async function GET(request) {
  const { user, errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  await getActiveFormulas();

  const { searchParams } = new URL(request.url);
  const status = searchParams.get('status');
  const search = searchParams.get('search');
  const csm_id = searchParams.get('csm_id');
  const region = searchParams.get('region');

  const isUnfiltered = !status && !search && !csm_id && !region;
  const cacheStore = (globalThis.__cp_clients_resp_cache__ ||= new Map());
  const cacheKey = `${db.getCacheGeneration?.() || 0}:${user.role}:${user.id}:${user.region || ''}`;
  if (isUnfiltered && cacheStore.has(cacheKey)) {
    return new Response(cacheStore.get(cacheKey), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  let sql = 'SELECT * FROM clients WHERE 1=1';
  const params = [];

  // Role-based access control
  if (user.role === 'CSM' || user.role === 'Account Manager') {
    sql += ' AND (csm_id = ? OR am_id = ? OR (csm_id IS NULL AND am_id IS NULL))';
    params.push(user.id, user.id);
  } else if (user.role === 'Team Lead') {
    const teamMembers = await db.query('SELECT id FROM users WHERE manager_id = ?', [user.id]);
    const teamIds = [user.id, ...teamMembers.map((m) => m.id)];
    const placeholders = teamIds.map(() => '?').join(',');
    sql += ` AND (csm_id IN (${placeholders}) OR am_id IN (${placeholders}) OR csm_id IS NULL OR am_id IS NULL)`;
    params.push(...teamIds, ...teamIds);
  } else if (user.role === 'Manager') {
    if (region) {
      sql += ' AND region = ?';
      params.push(region);
    }
    if (csm_id) {
      sql += ' AND csm_id = ?';
      params.push(parseInt(csm_id, 10));
    }
  }

  if (status) {
    sql += ' AND status = ?';
    params.push(status);
  }

  if (search) {
    sql += ' AND (name LIKE ? OR industry LIKE ?)';
    params.push(`%${search}%`, `%${search}%`);
  }

  sql += ' ORDER BY name ASC';

  const clients = await db.query(sql, params);

  // Batch load relations to calculate health scores quickly
  const clientIds = clients.map((c) => c.id);
  let projectsMap = {};
  let commsMap = {};
  let ticketsMap = {};
  let timelineMap = {};
  let usersMap = {};
  let checkpointsMap = {};
  let checklistsMap = {};
  let dealsMap = {};

  if (clientIds.length > 0) {
    const idSet = new Set(clientIds);
    const useFullScan = clientIds.length > 40;
    const pHolders = useFullScan ? '' : clientIds.map(() => '?').join(',');
    const qArgs = useFullScan ? [] : clientIds;

    const [
      allProjects,
      allComms,
      allTickets,
      allEvents,
      allUsers,
      allCheckpoints,
      allDeals,
      allChecklists
    ] = await Promise.all([
      db.query(useFullScan ? 'SELECT * FROM projects' : `SELECT * FROM projects WHERE client_id IN (${pHolders})`, qArgs),
      db.query(useFullScan ? 'SELECT * FROM communications' : `SELECT * FROM communications WHERE client_id IN (${pHolders})`, qArgs),
      db.query(useFullScan ? 'SELECT * FROM tickets' : `SELECT * FROM tickets WHERE client_id IN (${pHolders})`, qArgs),
      db.query(useFullScan ? 'SELECT * FROM timeline_events' : `SELECT * FROM timeline_events WHERE client_id IN (${pHolders})`, qArgs),
      db.query(useFullScan ? 'SELECT * FROM client_users' : `SELECT * FROM client_users WHERE client_id IN (${pHolders})`, qArgs),
      db.query(useFullScan ? 'SELECT * FROM checkpoints ORDER BY order_index ASC, date ASC' : `SELECT * FROM checkpoints WHERE client_id IN (${pHolders}) ORDER BY order_index ASC, date ASC`, qArgs),
      db.query(useFullScan ? 'SELECT * FROM deals' : `SELECT * FROM deals WHERE client_id IN (${pHolders})`, qArgs),
      db.query(useFullScan ? 'SELECT * FROM client_checklists ORDER BY order_index ASC, id ASC' : `SELECT * FROM client_checklists WHERE client_id IN (${pHolders}) ORDER BY order_index ASC, id ASC`, qArgs),
    ]);

    const groupRows = (rows, target) => {
      for (const r of rows) {
        if (!useFullScan || idSet.has(r.client_id)) {
          if (!target[r.client_id]) target[r.client_id] = [];
          target[r.client_id].push(r);
        }
      }
    };
    groupRows(allProjects, projectsMap);
    groupRows(allComms, commsMap);
    groupRows(allTickets, ticketsMap);
    groupRows(allEvents, timelineMap);
    groupRows(allUsers, usersMap);
    groupRows(allCheckpoints, checkpointsMap);
    groupRows(allDeals, dealsMap);
    groupRows(allChecklists, checklistsMap);
  }

  const nowDate = new Date();
  const results = clients.map((client) => {
    const clientCheckpoints = checkpointsMap[client.id] || [];
    const clientChecklists = checklistsMap[client.id] || [];
    const clientProjects = projectsMap[client.id] || [];
    const clientComms = commsMap[client.id] || [];
    const isNewClient = isNewClientAccount(client, { projects: clientProjects, communications: clientComms });

    // Dynamically align QBR status & date from completed checkpoints ONLY for new clients
    if (isNewClient) {
      const completedQbrs = clientCheckpoints.filter(cp => 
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
      product_use_case: inferProductUseCase(client, clientProjects)
    };
    const rels = {
      projects: clientProjects,
      communications: clientComms,
      tickets: ticketsMap[client.id] || [],
      timeline_events: timelineMap[client.id] || [],
      users: usersMap[client.id] || [],
      checkpoints: clientCheckpoints,
      checklists: clientChecklists,
      deals: dealsMap[client.id] || []
    };

    const health = calculateHealthScore(clientForHealth, rels);
    const enriched = enrichClientInsights(clientForHealth, rels, health);

    return {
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
      deals: dealsMap[client.id] || [],
      checkpoints: clientCheckpoints,
      checklists: clientChecklists,
      projects: clientProjects
    };
  });

  const jsonStr = JSON.stringify(results);
  if (isUnfiltered) {
    if (cacheStore.size > 15) cacheStore.clear();
    cacheStore.set(cacheKey, jsonStr);
  }
  return new Response(jsonStr, {
    status: 200,
    headers: { 'Content-Type': 'application/json' }
  });
}

export async function POST(request) {
  const { user, errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const payload = await request.json();
  if (!payload.name) {
    return Response.json({ detail: 'Client name is required' }, { status: 400 });
  }

  const existing = await db.get('SELECT * FROM clients WHERE LOWER(name) = LOWER(?)', [payload.name.trim()]);
  if (existing) {
    if (['Admin', 'Manager'].includes(user.role)) {
      return Response.json({ detail: 'This client already exists in the database.' }, { status: 400 });
    }
    if (user.role === 'CSM' && existing.csm_id && existing.csm_id !== user.id) {
      const assigned = await db.get('SELECT name FROM users WHERE id = ?', [existing.csm_id]);
      const name = assigned ? assigned.name : 'Unknown';
      return Response.json({ detail: `This client is already assigned to ${name}.` }, { status: 400 });
    }
  }

  let csmId = payload.csm_id || null;
  let amId = payload.am_id || null;
  const nowStr = new Date().toISOString();

  let licenseType = payload.license_type || null;
  if (licenseType && (licenseType.toLowerCase().includes('sub account') || licenseType.toLowerCase().includes('team edition'))) {
    licenseType = 'Team Edition';
  }

  if (user.role === 'CSM') {
    csmId = user.id;
  } else if (user.role === 'Account Manager') {
    amId = user.id;
  }

  const result = await db.run(
    `INSERT INTO clients (
      name, industry, description, main_contact_name, main_contact_email, main_contact_phone,
      secondary_contact_name, secondary_contact_email, contract_value, contract_start, renewal_date,
      renewal_status, license_type, usage_cadence, licensed_users, active_users, status, overview, next_action,
      next_action_due, manual_health_score, manual_risk_override, manual_risk_reason, logo_color,
      logo_url, interested_features, csm_id, am_id, region, account_executive, billing_period,
      product_use_case, account_type, portfolio, audience_markup, quick_sample, external_id,
      created_at, updated_at, csm_assigned_at
    ) VALUES (
      ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
    )`,
    [
      payload.name.trim(),
      payload.industry || null,
      payload.description || null,
      payload.main_contact_name || null,
      payload.main_contact_email || null,
      payload.main_contact_phone || null,
      payload.secondary_contact_name || null,
      payload.secondary_contact_email || null,
      payload.contract_value || 0,
      payload.contract_start || null,
      payload.renewal_date || null,
      payload.renewal_status || 'Active',
      licenseType,
      payload.usage_cadence || 'Quarterly',
      payload.licensed_users || 0,
      payload.active_users || 0,
      payload.status || 'Active',
      payload.overview || null,
      payload.next_action || null,
      payload.next_action_due || null,
      payload.manual_health_score || null,
      payload.manual_risk_override || null,
      payload.manual_risk_reason || null,
      payload.logo_color || '#6366f1',
      payload.logo_url || null,
      payload.interested_features || null,
      csmId,
      amId,
      payload.region || user.region || null,
      payload.account_executive || null,
      payload.billing_period || null,
      payload.product_use_case || null,
      payload.account_type || null,
      payload.portfolio || null,
      payload.audience_markup || null,
      payload.quick_sample || null,
      payload.external_id ? String(payload.external_id).trim() : null,
      nowStr,
      nowStr,
      csmId ? nowStr : null
    ]
  );

  const newClient = await db.get('SELECT * FROM clients WHERE id = ?', [result.lastInsertRowid]);
  const health = calculateHealthScore(newClient);

  return Response.json(
    {
      ...newClient,
      health_score: health['Health Score'],
      usage_health: health['Usage Health'],
      communication_health: health['Communication Health'],
      churn_risk: health['Risk Level'],
      churn_risk_factors: health['Risk Signals'],
      risk_signals: health['Risk Signals'],
      zero_usage_this_month: false
    },
    { status: 201 }
  );
}
