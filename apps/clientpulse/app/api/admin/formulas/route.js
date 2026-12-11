import db from '@/lib/db';
import { requireAuth, requireRole } from '@/lib/auth';
import {
  DEFAULT_FORMULAS,
  FORMULA_VARIABLE_CATALOG,
  validateFormula,
  evaluateFormula
} from '@/lib/formulaEngine';
import { getActiveFormulas, getActiveFormulasSync, invalidateFormulaCache } from '@/lib/formulaStore';
import { calculateHealthScore } from '@/lib/healthScore';
import { inferProductUseCase } from '@/lib/clientInsights';

async function computeLiveClientVariables(clientId) {
  const client = await db.get('SELECT * FROM clients WHERE id = ?', [clientId]);
  if (!client) return null;

  const [projects, communications, tickets, checkpoints, checklists, deals, timeline_events, users] = await Promise.all([
    db.query('SELECT * FROM projects WHERE client_id = ?', [clientId]),
    db.query('SELECT * FROM communications WHERE client_id = ?', [clientId]),
    db.query('SELECT * FROM tickets WHERE client_id = ?', [clientId]),
    db.query('SELECT * FROM checkpoints WHERE client_id = ?', [clientId]),
    db.query('SELECT * FROM client_checklists WHERE client_id = ?', [clientId]),
    db.query('SELECT * FROM deals WHERE client_id = ?', [clientId]),
    db.query('SELECT * FROM timeline_events WHERE client_id = ?', [clientId]),
    db.query('SELECT * FROM client_users WHERE client_id = ?', [clientId])
  ]);

  const clientForHealth = {
    ...client,
    product_use_case: inferProductUseCase(client, projects)
  };

  const health = calculateHealthScore(clientForHealth, {
    projects,
    communications,
    tickets,
    checkpoints,
    checklists,
    deals,
    timeline_events,
    users
  });

  return {
    clientName: client.name,
    currentScore: health['Health Score'],
    variables: health['Formula Variables'] || {}
  };
}

function groupByClient(rows = []) {
  const map = {};
  for (const r of rows) {
    if (!map[r.client_id]) map[r.client_id] = [];
    map[r.client_id].push(r);
  }
  return map;
}

async function computeOverallClientPreview(key, activeExpr, draftExpr, isDraftValid, formulaMap, previewFormulaMap = null) {
  const effectivePreviewMap = previewFormulaMap || formulaMap;
  const activeClients = await db.query(
    "SELECT * FROM clients WHERE status != 'Churned' AND status != 'Inactive' ORDER BY id ASC"
  );
  if (!activeClients.length) {
    return {
      contextLabel: 'Overall Portfolio (0 Active Clients)',
      variables: {},
      currentResult: 0,
      previewResult: isDraftValid ? 0 : null,
      distribution: null
    };
  }

  const [projects, communications, tickets, checkpoints, checklists, deals, timelineEvents, clientUsers] = await Promise.all([
    db.query('SELECT * FROM projects'),
    db.query('SELECT * FROM communications'),
    db.query('SELECT * FROM tickets'),
    db.query('SELECT * FROM checkpoints'),
    db.query('SELECT * FROM client_checklists'),
    db.query('SELECT * FROM deals'),
    db.query('SELECT * FROM timeline_events'),
    db.query('SELECT * FROM client_users')
  ]);

  const projMap = groupByClient(projects);
  const commMap = groupByClient(communications);
  const tickMap = groupByClient(tickets);
  const cpMap = groupByClient(checkpoints);
  const clMap = groupByClient(checklists);
  const dealMap = groupByClient(deals);
  const tlMap = groupByClient(timelineEvents);
  const userMap = groupByClient(clientUsers);

  const healthyMin = Math.max(1, Math.min(100, Math.round(evaluateFormula(formulaMap.healthy_min_score || '60', {}, 60))));
  const atRiskMin = Math.max(0, Math.min(healthyMin - 1, Math.round(evaluateFormula(formulaMap.at_risk_min_score || '40', {}, 40))));
  const prevHealthyMin = Math.max(1, Math.min(100, Math.round(evaluateFormula(effectivePreviewMap.healthy_min_score || '60', {}, 60))));
  const prevAtRiskMin = Math.max(0, Math.min(prevHealthyMin - 1, Math.round(evaluateFormula(effectivePreviewMap.at_risk_min_score || '40', {}, 40))));

  const varSums = {};
  let currentTotal = 0;
  let previewTotal = 0;
  let currentHealthy = 0, currentAtRisk = 0, currentCritical = 0;
  let previewHealthy = 0, previewAtRisk = 0, previewCritical = 0;

  for (const c of activeClients) {
    const cProj = projMap[c.id] || [];
    const clientForHealth = { ...c, product_use_case: inferProductUseCase(c, cProj) };
    const rels = {
      projects: cProj,
      communications: commMap[c.id] || [],
      tickets: tickMap[c.id] || [],
      checkpoints: cpMap[c.id] || [],
      checklists: clMap[c.id] || [],
      deals: dealMap[c.id] || [],
      timeline_events: tlMap[c.id] || [],
      users: userMap[c.id] || []
    };
    const health = calculateHealthScore(clientForHealth, rels, formulaMap);

    const vars = health['Formula Variables'] || {};
    for (const [vk, vv] of Object.entries(vars)) {
      const n = Number(vv);
      if (Number.isFinite(n)) varSums[vk] = (varSums[vk] || 0) + n;
    }

    const curValRaw = key === 'health_score'
      ? Number(health['Health Score'] || 0)
      : evaluateFormula(activeExpr, vars, 0);
    const curVal = key === 'health_score'
      ? Math.max(0, Math.min(100, Math.round(curValRaw)))
      : curValRaw;
    currentTotal += curVal;

    if (curVal >= healthyMin) currentHealthy++;
    else if (curVal >= atRiskMin) currentAtRisk++;
    else currentCritical++;

    if (isDraftValid) {
      let prevValRaw;
      if (key === 'health_score') {
        const prevHealth = draftExpr === activeExpr && effectivePreviewMap === formulaMap
          ? health
          : calculateHealthScore(clientForHealth, rels, { ...effectivePreviewMap, health_score: draftExpr });
        prevValRaw = Math.max(0, Math.min(100, Math.round(Number(prevHealth['Health Score'] || 0))));
      } else {
        prevValRaw = evaluateFormula(draftExpr, vars, 0);
      }
      previewTotal += prevValRaw;
      if (prevValRaw >= prevHealthyMin) previewHealthy++;
      else if (prevValRaw >= prevAtRiskMin) previewAtRisk++;
      else previewCritical++;
    }
  }

  const count = activeClients.length;
  const isSumFormula = key === 'client_expansion_revenue';
  const aggregatedVars = {};
  for (const [vk, sum] of Object.entries(varSums)) {
    const useSum = isSumFormula && ['contract_value', 'won_deals_acv', 'addon_revenue', 'project_revenue', 'active_users', 'licensed_users', 'active_projects_count'].includes(vk);
    aggregatedVars[vk] = useSum ? Math.round(sum) : Math.round((sum / count) * 10) / 10;
  }

  const currentResult = isSumFormula
    ? Math.round(currentTotal)
    : Math.round((currentTotal / count) * 10) / 10;
  const previewResult = isDraftValid
    ? (isSumFormula ? Math.round(previewTotal) : Math.round((previewTotal / count) * 10) / 10)
    : null;

  return {
    contextLabel: `Overall Portfolio (${count} Active Clients${isSumFormula ? ' Total' : ' Avg'})`,
    variables: aggregatedVars,
    currentResult,
    previewResult,
    distribution: key === 'health_score' ? {
      totalClients: count,
      currentHealthy,
      currentAtRisk,
      currentCritical,
      previewHealthy,
      previewAtRisk,
      previewCritical
    } : null
  };
}

async function computeLivePortfolioVariables() {
  const allClients = await db.query('SELECT * FROM clients');
  const allDeals = await db.query('SELECT * FROM deals');
  const dealsByClient = {};
  for (const d of allDeals) {
    if (!dealsByClient[d.client_id]) dealsByClient[d.client_id] = [];
    dealsByClient[d.client_id].push(d);
  }

  const formulaMap = getActiveFormulasSync();
  const currentYear = new Date().getFullYear();

  let startingAcv = 0;
  let expansionAcv = 0;
  let newAcv = 0;
  const contractionAcv = 0;
  let churnAcv = 0;
  let startingCohortCount = 0;
  let retainedCohortCount = 0;
  let totalLicensedUsers = 0;
  let totalActiveUsers = 0;
  let activeClientsCount = 0;
  let churnedClientsCount = 0;

  const NEW_ACV_CUTOFF_MS = new Date('2026-12-10T00:00:00.000Z').getTime();
  for (const c of allClients) {
    const cv = parseFloat(c.contract_value || 0);
    const isChurned = c.status === 'Churned' || c.renewal_status === 'Cancelled' || c.renewal_status === 'Churned';
    const isNew =
      (c.created_at && new Date(c.created_at).getTime() >= NEW_ACV_CUTOFF_MS) ||
      (c.csm_assigned_at && new Date(c.csm_assigned_at).getTime() >= NEW_ACV_CUTOFF_MS);

    if (c.status !== 'Churned' && c.status !== 'Inactive') {
      activeClientsCount++;
      totalLicensedUsers += Number(c.licensed_users || 0);
      totalActiveUsers += Number(c.active_users || 0);
    } else {
      churnedClientsCount++;
    }

    if (isChurned) {
      churnAcv += cv;
      startingCohortCount++;
    } else if (isNew) {
      newAcv += cv;
    } else {
      startingAcv += cv;
      startingCohortCount++;
      retainedCohortCount++;
      const cDeals = dealsByClient[c.id] || [];
      const wonDealsAcv = cDeals
        .filter((d) => d.outcome === 'Won')
        .reduce((s, d) => s + parseFloat(d.amount || 0), 0);
      const upgradeRev = parseFloat(c.license_upgrade_revenue || 0);
      expansionAcv += evaluateFormula(formulaMap.client_expansion_revenue, {
        won_deals_acv: wonDealsAcv,
        addon_revenue: parseFloat(c.addon_revenue || 0),
        project_revenue: parseFloat(c.project_revenue || 0),
        license_upgrade_revenue: upgradeRev,
        contract_value: cv
      }, (wonDealsAcv > 0 ? wonDealsAcv : (parseFloat(c.addon_revenue || 0) + parseFloat(c.project_revenue || 0))) + upgradeRev) + upgradeRev;
    }
  }

  const baseVars = {
    starting_acv: Math.round(startingAcv),
    expansion_acv: Math.round(expansionAcv),
    new_acv: Math.round(newAcv),
    contraction_acv: Math.round(contractionAcv),
    churn_acv: Math.round(churnAcv),
    starting_cohort_customers: startingCohortCount,
    retained_cohort_customers: retainedCohortCount,
    total_active_users: totalActiveUsers,
    total_licensed_users: totalLicensedUsers,
    active_clients_count: activeClientsCount,
    churned_clients_count: churnedClientsCount
  };

  baseVars.cohort_ending_acv = Math.round(
    evaluateFormula(formulaMap.cohort_ending_acv, baseVars, startingAcv + expansionAcv - contractionAcv - churnAcv)
  );

  return baseVars;
}

export async function GET(request) {
  const { user, errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const formulas = await getActiveFormulas();
  const canEdit = ['Admin', 'Manager'].includes(user.role);

  let sampleClients = [];
  if (canEdit || user.role === 'Team Lead') {
    sampleClients = await db.query(
      "SELECT id, name, license_type, region FROM clients WHERE status != 'Churned' AND status != 'Inactive' ORDER BY name ASC"
    );
  }

  return Response.json({
    formulas,
    variableCatalog: FORMULA_VARIABLE_CATALOG,
    canEdit,
    sampleClients
  });
}

export async function PUT(request) {
  const { user, errorResponse } = requireRole(request, ['Admin', 'Manager']);
  if (errorResponse) return errorResponse;

  try {
    const payload = await request.json();
    const { key, expression } = payload || {};
    if (!key || typeof expression !== 'string') {
      return Response.json({ detail: 'Formula key and expression string are required' }, { status: 400 });
    }

    const def = DEFAULT_FORMULAS.find((f) => f.key === key);
    if (!def) {
      return Response.json({ detail: `Unknown formula key: ${key}` }, { status: 404 });
    }

    const validation = validateFormula(expression, def.scope);
    if (!validation.valid) {
      return Response.json({ detail: validation.error }, { status: 400 });
    }

    await getActiveFormulas();
    const prevRow = await db.get('SELECT expression FROM formula_configs WHERE key = ?', [key]);
    const previousExpr = prevRow?.expression || def.expression;
    const trimmed = expression.trim();
    const nowIso = new Date().toISOString();

    await db.run(
      `UPDATE formula_configs
       SET expression = ?, updated_by = ?, updated_at = ?
       WHERE key = ?`,
      [trimmed, user.name || user.email || 'Admin', nowIso, key]
    );

    // Record change in admin_logs
    try {
      await db.run(
        `INSERT INTO admin_logs (user_id, action_type, entity_type, entity_id, previous_value, new_value, timestamp)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          `${user.name || user.email} (${user.role})`,
          'Formula Updated',
          'Formula',
          def.name,
          previousExpr,
          trimmed,
          nowIso
        ]
      );
    } catch {}

    invalidateFormulaCache();
    const formulas = await getActiveFormulas();

    return Response.json({
      success: true,
      message: `Updated formula for ${def.name}`,
      formulas
    });
  } catch (err) {
    return Response.json({ detail: err.message || 'Failed to update formula' }, { status: 500 });
  }
}

export async function POST(request) {
  const { user, errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  try {
    const payload = await request.json();
    const action = payload?.action;

    if (action === 'preview') {
      const { key, expression, clientId } = payload;
      const def = DEFAULT_FORMULAS.find((f) => f.key === key);
      if (!def) {
        return Response.json({ detail: 'Unknown formula key' }, { status: 404 });
      }

      await getActiveFormulas();
      const validation = validateFormula(expression, def.scope);
      const activeMap = getActiveFormulasSync();
      const currentExpr = activeMap[key] || def.default_expression;

      if (def.scope === 'client' && (!clientId || clientId === 'overall')) {
        const overall = await computeOverallClientPreview(
          key,
          currentExpr,
          expression,
          validation.valid,
          activeMap
        );
        return Response.json({
          valid: validation.valid,
          error: validation.error || null,
          referencedVars: validation.referencedVars || [],
          ...overall
        });
      }

      if (def.scope === 'threshold') {
        const baseOverall = await computeOverallClientPreview(
          'health_score',
          activeMap.health_score || DEFAULT_FORMULAS[0].expression,
          activeMap.health_score || DEFAULT_FORMULAS[0].expression,
          true,
          activeMap,
          {
            ...activeMap,
            [key]: validation.valid ? String(expression) : currentExpr
          }
        );
        const curThresh = evaluateFormula(currentExpr, {}, 0);
        const prevThresh = validation.valid ? evaluateFormula(expression, {}, 0) : null;
        return Response.json({
          valid: validation.valid,
          error: validation.error || null,
          referencedVars: validation.referencedVars || [],
          contextLabel: `Overall Portfolio (${baseOverall.distribution?.totalClients || 0} Active Clients)`,
          variables: {},
          currentResult: curThresh,
          previewResult: prevThresh,
          distribution: baseOverall.distribution
        });
      }

      let vars = {};
      let contextLabel = 'Global Portfolio';

      if (def.scope === 'client') {
        const clientData = await computeLiveClientVariables(Number(clientId));
        if (clientData) {
          vars = clientData.variables;
          contextLabel = clientData.clientName;
        }
      } else if (def.scope === 'portfolio') {
        vars = await computeLivePortfolioVariables();
        contextLabel = 'Global Portfolio (All Clients)';
      }

      const currentResult = evaluateFormula(currentExpr, vars, 0);
      const previewResult = validation.valid ? evaluateFormula(expression, vars, 0) : null;

      return Response.json({
        valid: validation.valid,
        error: validation.error || null,
        referencedVars: validation.referencedVars || [],
        contextLabel,
        variables: vars,
        currentResult: key === 'health_score' ? Math.max(0, Math.min(100, Math.round(currentResult))) : currentResult,
        previewResult: previewResult !== null
          ? (key === 'health_score' ? Math.max(0, Math.min(100, Math.round(previewResult))) : previewResult)
          : null
      });
    }

    if (action === 'reset') {
      if (!['Admin', 'Manager'].includes(user.role)) {
        return Response.json({ detail: 'Only Admin or Manager can reset formulas' }, { status: 403 });
      }
      await getActiveFormulas();
      const nowIso = new Date().toISOString();
      const actor = `${user.name || user.email} (${user.role})`;

      if (payload.key === 'all') {
        for (const def of DEFAULT_FORMULAS) {
          await db.run(
            'UPDATE formula_configs SET expression = ?, updated_by = ?, updated_at = ? WHERE key = ?',
            [def.default_expression, actor, nowIso, def.key]
          );
        }
        await db.run(
          `INSERT INTO admin_logs (user_id, action_type, entity_type, entity_id, previous_value, new_value, timestamp)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [actor, 'Formula Reset', 'Formula', 'All Formulas', 'Custom', 'Default Equations', nowIso]
        ).catch(() => {});
      } else {
        const def = DEFAULT_FORMULAS.find((f) => f.key === payload.key);
        if (!def) {
          return Response.json({ detail: 'Unknown formula key' }, { status: 404 });
        }
        const prevRow = await db.get('SELECT expression FROM formula_configs WHERE key = ?', [def.key]);
        await db.run(
          'UPDATE formula_configs SET expression = ?, updated_by = ?, updated_at = ? WHERE key = ?',
          [def.default_expression, actor, nowIso, def.key]
        );
        await db.run(
          `INSERT INTO admin_logs (user_id, action_type, entity_type, entity_id, previous_value, new_value, timestamp)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [actor, 'Formula Reset', 'Formula', def.name, prevRow?.expression || '', def.default_expression, nowIso]
        ).catch(() => {});
      }

      invalidateFormulaCache();
      const formulas = await getActiveFormulas();
      return Response.json({ success: true, formulas });
    }

    return Response.json({ detail: 'Unsupported action' }, { status: 400 });
  } catch (err) {
    return Response.json({ detail: err.message || 'Formula request failed' }, { status: 500 });
  }
}
