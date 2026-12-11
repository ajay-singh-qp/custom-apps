import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { isNewClientAccount } from '@/lib/healthScore';
import { computeConsistentClientHealth } from '@/lib/clientHealthSync';
import { getActiveFormulas, getActiveFormulasSync } from '@/lib/formulaStore';
import { evaluateFormula } from '@/lib/formulaEngine';

export async function GET(request) {
  const { user, errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  await getActiveFormulas();
  const cacheStore = (globalThis.__cp_analytics_resp_cache__ ||= new Map());
  const cacheKey = `${db.getCacheGeneration?.() || 0}:${user.role}:${user.id}:${user.region || ''}`;
  if (cacheStore.has(cacheKey)) {
    return new Response(cacheStore.get(cacheKey), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  const formulaMap = getActiveFormulasSync();
  const healthyMinScore = Math.max(1, Math.min(100, Math.round(evaluateFormula(formulaMap.healthy_min_score, {}, 60))));

  let sql = 'SELECT * FROM clients WHERE 1=1';
  const params = [];

  if (user.role === 'CSM') {
    sql += ' AND csm_id = ?';
    params.push(user.id);
  } else if (user.role === 'Account Manager') {
    sql += ' AND am_id = ?';
    params.push(user.id);
  } else if (user.role === 'Team Lead') {
    const teamMembers = await db.query('SELECT id FROM users WHERE manager_id = ?', [user.id]);
    const teamIds = [user.id, ...teamMembers.map((m) => m.id)];
    const placeholders = teamIds.map(() => '?').join(',');
    sql += ` AND (csm_id IN (${placeholders}) OR am_id IN (${placeholders}))`;
    params.push(...teamIds, ...teamIds);
  }

  const clients = await db.query(sql, params);
  const totalClients = clients.length;

  let healthyCount = 0;
  let atRiskCount = 0;
  let scoreSum = 0;
  let inactiveCount = 0;
  let upcomingRenewals = 0;

  let totalContractValueManaged = 0.0;
  let valueRenewed = 0.0;
  let valueLost = 0.0;
  let valueToBeRenewed = 0.0;
  let startingContractValue = 0.0;

  // QuestionPro NRR Formula Components: Last Year ACV + Expansion + New ACV - Contraction - Churn
  let lastYearAcv = 0.0;
  let expansionAcv = 0.0;
  let newAcv = 0.0;
  let contractionAcv = 0.0;
  let churnAcv = 0.0;

  let activeAccounts = 0;
  let startingCohortCount = 0;
  let retainedCohortCount = 0;
  let newCustomersCount = 0;
  const startingAccounts = totalClients;

  const now = new Date();
  const ninetyDaysFromNow = new Date(now.getTime() + 90 * 24 * 60 * 60 * 1000);

  const healthBuckets = {
    'Excellent (80-100)': 0,
    'Good (60-79)': 0,
    'Fair (40-59)': 0,
    'Poor (0-39)': 0
  };

  // Pre-fetch related data for quick score calculation
  const clientIds = clients.map((c) => c.id);
  const projectsMap = {};
  const commsMap = {};
  const ticketsMap = {};
  const timelineMap = {};
  const usersMap = {};
  const checkpointsMap = {};
  const checklistsMap = {};
  const dealsMap = {};

  if (clientIds.length > 0) {
    const idSet = new Set(clientIds);
    const useFullScan = clientIds.length > 40;
    const placeholders = useFullScan ? '' : clientIds.map(() => '?').join(',');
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
      db.query(useFullScan ? 'SELECT * FROM projects' : `SELECT * FROM projects WHERE client_id IN (${placeholders})`, qArgs),
      db.query(useFullScan ? 'SELECT * FROM communications' : `SELECT * FROM communications WHERE client_id IN (${placeholders})`, qArgs),
      db.query(useFullScan ? 'SELECT * FROM tickets' : `SELECT * FROM tickets WHERE client_id IN (${placeholders})`, qArgs),
      db.query(useFullScan ? 'SELECT * FROM timeline_events' : `SELECT * FROM timeline_events WHERE client_id IN (${placeholders})`, qArgs),
      db.query(useFullScan ? 'SELECT * FROM client_users' : `SELECT * FROM client_users WHERE client_id IN (${placeholders})`, qArgs),
      db.query(useFullScan ? 'SELECT * FROM checkpoints ORDER BY order_index ASC, date ASC' : `SELECT * FROM checkpoints WHERE client_id IN (${placeholders}) ORDER BY order_index ASC, date ASC`, qArgs),
      db.query(useFullScan ? 'SELECT * FROM deals' : `SELECT * FROM deals WHERE client_id IN (${placeholders})`, qArgs),
      db.query(useFullScan ? 'SELECT * FROM client_checklists ORDER BY order_index ASC, id ASC' : `SELECT * FROM client_checklists WHERE client_id IN (${placeholders}) ORDER BY order_index ASC, id ASC`, qArgs),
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

  for (const c of clients) {
    const clientCheckpoints = checkpointsMap[c.id] || [];
    const clientChecklists = checklistsMap[c.id] || [];
    const clientProjects = projectsMap[c.id] || [];
    const clientComms = commsMap[c.id] || [];
    const isNewClient = isNewClientAccount(c, { projects: clientProjects, communications: clientComms });

    if (isNewClient) {
      const completedQbrs = clientCheckpoints.filter(cp => 
        cp.include_in_score !== false &&
        (cp.type === 'QBR' || (cp.name || '').toLowerCase().includes('qbr')) &&
        (cp.status === 'Completed' || cp.deck_shared) &&
        (!cp.date || new Date(cp.date) <= now)
      );
      if (completedQbrs.length > 0) {
        let latestQbrDate = null;
        for (const q of completedQbrs) {
          if (q.date && (!latestQbrDate || new Date(q.date) > new Date(latestQbrDate))) {
            latestQbrDate = q.date;
          }
        }
        if (latestQbrDate) {
          c.last_qbr_date = latestQbrDate;
          c.qbr_status = 'Done';
        }
      }
    }

    const health = computeConsistentClientHealth(c, {
      projects: clientProjects,
      communications: clientComms,
      tickets: ticketsMap[c.id] || [],
      timeline_events: timelineMap[c.id] || [],
      users: usersMap[c.id] || [],
      checkpoints: clientCheckpoints,
      checklists: clientChecklists,
      deals: dealsMap[c.id] || []
    }, formulaMap);

    const score = health['Health Score'];
    const riskLevel = health['Risk Level'];
    const riskFactors = health['Risk Signals'];

    scoreSum += score;
    if (score >= healthyMinScore) healthyCount++;
    if (['HIGH', 'CRITICAL', 'High', 'Critical'].includes(riskLevel)) atRiskCount++;

    if (riskFactors.some((f) => f.includes('No communication') || f.includes('blackout') || f.includes('Non-Usage'))) {
      inactiveCount++;
    }

    if (c.renewal_date) {
      const renDate = new Date(c.renewal_date);
      if (renDate >= now && renDate <= ninetyDaysFromNow) {
        upcomingRenewals++;
      }
    }

    const cv = parseFloat(c.contract_value || 0.0);
    const addons = parseFloat(c.addon_revenue || 0.0);
    const projectsRev = parseFloat(c.project_revenue || 0.0);
    startingContractValue += cv;

    const NEW_ACV_CUTOFF_MS = new Date('2026-12-10T00:00:00.000Z').getTime();
    const isChurned = c.status === 'Churned' || c.renewal_status === 'Cancelled' || c.renewal_status === 'Churned';
    const isNew =
      (c.created_at && new Date(c.created_at).getTime() >= NEW_ACV_CUTOFF_MS) ||
      (c.csm_assigned_at && new Date(c.csm_assigned_at).getTime() >= NEW_ACV_CUTOFF_MS);

    if (isChurned) {
      valueLost += cv;
      churnAcv += cv;
      startingCohortCount++;
    } else if (isNew) {
      newAcv += cv;
      totalContractValueManaged += cv;
      newCustomersCount++;
      valueToBeRenewed += cv;
    } else {
      totalContractValueManaged += cv;
      lastYearAcv += cv;
      const clientDeals = dealsMap[c.id] || [];
      const wonDealsAmt = clientDeals
        .filter((d) => d.outcome === 'Won')
        .reduce((sum, d) => sum + parseFloat(d.amount || 0), 0);
      const upgradeRev = parseFloat(c.license_upgrade_revenue || 0.0);
      const clientExpVal = evaluateFormula(
        formulaMap.client_expansion_revenue,
        {
          won_deals_acv: wonDealsAmt,
          addon_revenue: addons,
          project_revenue: projectsRev,
          license_upgrade_revenue: upgradeRev,
          contract_value: cv
        },
        (wonDealsAmt > 0 ? wonDealsAmt : (addons + projectsRev)) + upgradeRev
      ) + (formulaMap.client_expansion_revenue?.includes('license_upgrade_revenue') ? 0 : upgradeRev);
      expansionAcv += clientExpVal;
      startingCohortCount++;
      retainedCohortCount++;
      if (c.renewal_date && new Date(c.renewal_date).getFullYear() > now.getFullYear()) {
        valueRenewed += cv;
      } else {
        valueToBeRenewed += cv;
      }
    }

    if (score >= 80) healthBuckets['Excellent (80-100)']++;
    else if (score >= 60) healthBuckets['Good (60-79)']++;
    else if (score >= 40) healthBuckets['Fair (40-59)']++;
    else healthBuckets['Poor (0-39)']++;
  }

  const portfolioVars = {
    starting_acv: lastYearAcv,
    expansion_acv: expansionAcv,
    new_acv: newAcv,
    contraction_acv: contractionAcv,
    churn_acv: churnAcv,
    starting_cohort_customers: startingCohortCount,
    retained_cohort_customers: retainedCohortCount
  };

  // 1. Existing Customer Cohort Ending ACV
  const cohortEndingAcv = Math.round(
    evaluateFormula(
      formulaMap.cohort_ending_acv,
      portfolioVars,
      lastYearAcv + expansionAcv - contractionAcv - churnAcv
    ) * 100
  ) / 100;
  portfolioVars.cohort_ending_acv = cohortEndingAcv;

  // 2. Total Company Ending ACV
  const totalEndingAcv = Math.round(
    evaluateFormula(
      formulaMap.total_ending_acv,
      portfolioVars,
      lastYearAcv + expansionAcv + newAcv - contractionAcv - churnAcv
    ) * 100
  ) / 100;

  // 3. Cohort NRR (%)
  const cohortNrr = evaluateFormula(
    formulaMap.cohort_nrr,
    portfolioVars,
    lastYearAcv > 0 ? Math.round((cohortEndingAcv / lastYearAcv) * 1000) / 10 : 100.0
  );

  // 4. Gross Revenue Retention (GRR) (%)
  const grr = evaluateFormula(
    formulaMap.grr,
    portfolioVars,
    lastYearAcv > 0 ? Math.round(((lastYearAcv - contractionAcv - churnAcv) / lastYearAcv) * 1000) / 10 : 100.0
  );

  // 5. Logo Retention (%)
  const logoRetention = evaluateFormula(
    formulaMap.logo_retention,
    portfolioVars,
    startingCohortCount > 0 ? Math.round((retainedCohortCount / startingCohortCount) * 1000) / 10 : 100.0
  );

  const avgHealth = totalClients ? Math.round((scoreSum / totalClients) * 10) / 10 : 0.0;

  // Communication trend for the last 6 months
  const communicationTrend = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const yearMonth = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const countRes = await db.get(
      "SELECT count(*) as count FROM communications WHERE strftime('%Y-%m', date) = ?",
      [yearMonth]
    );
    const count = countRes?.count != null ? Number(countRes.count) : 0;
    communicationTrend.push({ month: yearMonth, count });
  }

  // Project status distribution
  const projectStatuses = await db.query(
    'SELECT status, count(*) as count FROM projects GROUP BY status'
  );

  const healthDistribution = Object.entries(healthBuckets).map(([label, count]) => ({
    label,
    count
  }));

  const payload = {
    total_clients: totalClients,
    healthy_count: healthyCount,
    at_risk_count: atRiskCount,
    avg_health_score: avgHealth,
    upcoming_renewals: upcomingRenewals,
    inactive_count: inactiveCount,
    total_contract_value_managed: startingContractValue,
    value_renewed: valueRenewed,
    value_lost: valueLost,
    value_to_be_renewed: valueToBeRenewed,
    // Detailed NRR & Total ACV Breakdown
    starting_acv: Math.round(lastYearAcv),
    last_year_acv: Math.round(lastYearAcv),
    expansion_acv: Math.round(expansionAcv),
    new_acv: Math.round(newAcv),
    contraction_acv: Math.round(contractionAcv),
    churn_acv: Math.round(churnAcv),
    cohort_ending_acv: Math.round(cohortEndingAcv),
    total_ending_acv: Math.round(totalEndingAcv),
    ending_acv: Math.round(totalEndingAcv),
    cohort_nrr: cohortNrr,
    net_retention_rate: cohortNrr,
    grr: grr,
    gross_revenue_retention: grr,
    logo_retention: logoRetention,
    nrr_by_accounts: logoRetention,
    starting_cohort_customers: startingCohortCount,
    retained_cohort_customers: retainedCohortCount,
    new_customers_count: newCustomersCount,
    communication_trend: communicationTrend,
    project_status_distribution: projectStatuses,
    health_distribution: healthDistribution
  };
  const jsonStr = JSON.stringify(payload);
  if (cacheStore.size > 15) cacheStore.clear();
  cacheStore.set(cacheKey, jsonStr);
  return new Response(jsonStr, {
    status: 200,
    headers: { 'Content-Type': 'application/json' }
  });
}
