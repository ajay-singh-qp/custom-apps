import db from './db.js';
import { calculateHealthScore, isNewClientAccount } from './healthScore.js';
import { inferProductUseCase } from './clientInsights.js';
import { getActiveFormulas, getActiveFormulasSync } from './formulaStore.js';

/**
 * Align QBR completion date/status from eligible checkpoints for genuinely new accounts.
 * Shared across list, detail, analytics, sync, and check-in/QBR endpoints to eliminate score drift.
 */
export function alignNewClientQbr(client, checkpoints = [], relations = {}, now = new Date()) {
  if (!client) return client;
  const aligned = {
    ...client,
    product_use_case: client.product_use_case || inferProductUseCase(client, relations?.projects || [])
  };

  if (isNewClientAccount(aligned, relations)) {
    const completedQbrs = (checkpoints || []).filter(cp =>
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
        aligned.last_qbr_date = latestQbrDate;
        aligned.qbr_status = 'Done';
      }
    }
  }

  return aligned;
}

/**
 * Compute health score consistently with the dashboard and client detail views.
 */
export function computeConsistentClientHealth(client, relations = {}, formulaMap = null) {
  const effectiveFormulaMap = formulaMap || getActiveFormulasSync();
  const clientForHealth = alignNewClientQbr(client, relations.checkpoints || [], relations);
  return calculateHealthScore(clientForHealth, relations, effectiveFormulaMap);
}

/**
 * Load full client relations, compute unified health score, and persist summary columns on clients.
 */
export async function recomputeAndPersistClientHealth(clientId) {
  await getActiveFormulas();
  const formulaMap = getActiveFormulasSync();

  const updatedClient = await db.get('SELECT * FROM clients WHERE id = ?', [clientId]);
  if (!updatedClient) return null;

  const [projects, communications, tickets, checkpoints, checklists, deals, timelineEvents, users] = await Promise.all([
    db.query('SELECT * FROM projects WHERE client_id = ?', [clientId]),
    db.query('SELECT * FROM communications WHERE client_id = ?', [clientId]),
    db.query('SELECT * FROM tickets WHERE client_id = ?', [clientId]),
    db.query('SELECT * FROM checkpoints WHERE client_id = ?', [clientId]),
    db.query('SELECT * FROM client_checklists WHERE client_id = ?', [clientId]),
    db.query('SELECT * FROM deals WHERE client_id = ?', [clientId]),
    db.query('SELECT * FROM timeline_events WHERE client_id = ?', [clientId]),
    db.query('SELECT * FROM client_users WHERE client_id = ?', [clientId])
  ]);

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

  const health = computeConsistentClientHealth(updatedClient, rels, formulaMap);

  await db.run(
    `UPDATE clients SET
      risk_level = ?,
      trend = ?,
      confidence = ?,
      positive_signals = ?,
      risk_signals = ?
     WHERE id = ?`,
    [
      health['Risk Level'],
      health['Trend'] || 'Stable',
      health['Confidence'] || 'MEDIUM',
      JSON.stringify(health['Positive Signals'] || []),
      JSON.stringify(health['Risk Signals'] || []),
      clientId
    ]
  );

  return { updatedClient, health, rels };
}
