import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { mapQuestionProTicketStatus } from '@/lib/mcp';

const BILLING_KEYWORDS = [
  'invoice', 'quote to invoice', 'billing', 'subscription', 'payment',
  'refund', 'contract id', 'credit card', 'purchase order', 'cancellation',
  'pricing', 'cpq', 'ar extension'
];

const MEETING_KEYWORDS = [
  'meeting', '[meeting]', 'client call', 'overview of new',
  'features and enhancements', 'feature resources', 'quick sync',
  'quick connect', 'training enablement', 'csm introduction',
  'account transition', 'discussion & next steps'
];

function isBillingOrMeetingTicket(t) {
  if (t.ticket_type === 'Billing' || t.ticket_type === 'Meeting') return true;
  const text = `${t.title || ''} ${t.description || ''}`.toLowerCase();
  return BILLING_KEYWORDS.some(k => text.includes(k)) || MEETING_KEYWORDS.some(k => text.includes(k));
}

function classifyHubBugOrAnnoyance(t) {
  if (!t || isBillingOrMeetingTicket(t)) return null;
  const text = `${t.title || ''} ${t.description || ''}`.toLowerCase();
  const typeLower = (t.ticket_type || '').toLowerCase();
  if (typeLower === 'annoyance' || /\[annoyance\b|\bannoyances?\b|feature-annoyances/i.test(text)) {
    return 'Annoyance';
  }
  if (typeLower === 'bug' || /\[bug\b|bug\s*-\s*(?:global|client\s*specific)|\bdefect\b/i.test(text)) {
    return 'Bug';
  }
  return null;
}

function normalizeRegion(region, client = {}) {
  const raw = String(region || '').trim();
  const hint = `${client.name || ''} ${client.industry || ''}`.toLowerCase();
  const isCa = /\b(?:canada|canadian|ontario|quebec|toronto|vancouver|calgary|edmonton|montreal|ottawa|alberta)\b/i.test(hint);
  if (/^canada$/i.test(raw)) return 'Canada';
  if (/^us\s*(&|and)\s*canada$/i.test(raw)) return isCa ? 'Canada' : 'US';
  if (/^(us|usa)$/i.test(raw)) return 'US';
  if (/^(eu|eu region|europe)$/i.test(raw)) return 'EU Region';
  if (/^(amea|apac)$/i.test(raw)) return 'AMEA';
  return raw || 'US';
}

export async function GET(request) {
  const { user, errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const isCsm = user.role === 'CSM';
  const isAm = user.role === 'Account Manager';
  const isTl = user.role === 'Team Lead';

  let scope = 'global';
  let scopeLabel = 'Global View';
  let allowedOwnerIds = null;

  if (isCsm) {
    scope = 'csm';
    scopeLabel = 'My Portfolio (CSM)';
    allowedOwnerIds = [user.id];
  } else if (isAm) {
    scope = 'am';
    scopeLabel = 'My Accounts (AM)';
    allowedOwnerIds = [user.id];
  } else if (isTl) {
    scope = 'team';
    scopeLabel = 'Team View (TL)';
    const teamMembers = await db.query('SELECT id FROM users WHERE manager_id = ?', [user.id]);
    allowedOwnerIds = [user.id, ...teamMembers.map(m => m.id)];
  }

  let clientSql = `
    SELECT c.id, c.name, c.industry, c.region, c.csm_id, c.am_id,
           u.name as csm_name, a.name as am_name
    FROM clients c
    LEFT JOIN users u ON c.csm_id = u.id
    LEFT JOIN users a ON c.am_id = a.id
    WHERE 1=1
  `;
  const clientParams = [];
  if (allowedOwnerIds) {
    const ph = allowedOwnerIds.map(() => '?').join(', ');
    if (isAm) {
      clientSql += ` AND c.am_id IN (${ph})`;
      clientParams.push(...allowedOwnerIds);
    } else if (isCsm) {
      clientSql += ` AND c.csm_id IN (${ph})`;
      clientParams.push(...allowedOwnerIds);
    } else {
      clientSql += ` AND (c.csm_id IN (${ph}) OR c.am_id IN (${ph}))`;
      clientParams.push(...allowedOwnerIds, ...allowedOwnerIds);
    }
  }

  const scopedClients = await db.query(clientSql, clientParams);
  const clientMap = new Map(
    scopedClients.map(c => [
      c.id,
      {
        ...c,
        region: normalizeRegion(c.region, c),
        csm_name: c.csm_name || 'Unassigned',
        am_name: c.am_name || 'Unassigned',
      },
    ])
  );

  const clientIds = [...clientMap.keys()];
  let tickets = [];
  let opportunities = [];

  if (clientIds.length > 0) {
    const ph = clientIds.map(() => '?').join(', ');
    const [rawTickets, rawDeals] = await Promise.all([
      db.query(
        `SELECT * FROM tickets WHERE client_id IN (${ph}) ORDER BY created_at DESC`,
        clientIds
      ),
      db.query(
        `SELECT * FROM deals WHERE client_id IN (${ph}) ORDER BY created_at DESC`,
        clientIds
      ),
    ]);

    tickets = rawTickets
      .map(t => {
        const hubCategory = classifyHubBugOrAnnoyance(t);
        if (!hubCategory) return null;
        const c = clientMap.get(t.client_id);
        return {
          ...t,
          is_critical: Boolean(t.is_critical),
          ticket_type: hubCategory,
          status: mapQuestionProTicketStatus(t.status, t.status || 'Open'),
          client_name: c?.name || `Client #${t.client_id}`,
          region: c?.region || 'US',
          csm_id: c?.csm_id || null,
          csm_name: c?.csm_name || 'Unassigned',
          am_name: c?.am_name || 'Unassigned',
        };
      })
      .filter(Boolean);

    opportunities = rawDeals.map(d => {
      const c = clientMap.get(d.client_id);
      return {
        ...d,
        client_name: c?.name || `Client #${d.client_id}`,
        region: c?.region || 'US',
        csm_id: c?.csm_id || null,
        csm_name: c?.csm_name || 'Unassigned',
        am_name: c?.am_name || 'Unassigned',
      };
    });
  }

  // CSM summary breakdown for TL & Manager views
  const csmStatsMap = new Map();
  const ensureCsm = (csmId, csmName) => {
    const key = String(csmId || 'unassigned');
    if (!csmStatsMap.has(key)) {
      csmStatsMap.set(key, {
        id: csmId || 'unassigned',
        name: csmName || 'Unassigned',
        totalTickets: 0,
        openTickets: 0,
        bugsCount: 0,
        resolvedTickets: 0,
        totalOpportunities: 0,
        pipelineArr: 0,
        wonArr: 0,
      });
    }
    return csmStatsMap.get(key);
  };

  for (const t of tickets) {
    const stat = ensureCsm(t.csm_id, t.csm_name);
    stat.totalTickets++;
    if (t.status === 'Open' || t.status === 'In Progress') stat.openTickets++;
    if (t.status === 'Resolved' || t.status === 'Closed') stat.resolvedTickets++;
    if (t.ticket_type === 'Bug') stat.bugsCount++;
  }
  for (const d of opportunities) {
    const stat = ensureCsm(d.csm_id, d.csm_name);
    stat.totalOpportunities++;
    const amt = Number(d.amount || 0);
    if (d.outcome === 'Won') stat.wonArr += amt;
    else if (d.outcome !== 'Lost') stat.pipelineArr += amt;
  }

  const csmBreakdown = [...csmStatsMap.values()].sort(
    (a, b) => (b.openTickets + b.totalOpportunities) - (a.openTickets + a.totalOpportunities)
  );

  return Response.json({
    scope,
    scopeLabel,
    userRole: user.role,
    tickets,
    opportunities,
    csmBreakdown,
    ticketStats: {
      total: tickets.length,
      open: tickets.filter(t => t.status === 'Open').length,
      inProgress: tickets.filter(t => t.status === 'In Progress').length,
      resolved: tickets.filter(t => t.status === 'Resolved').length,
      closed: tickets.filter(t => t.status === 'Closed').length,
      bugs: tickets.filter(t => t.ticket_type === 'Bug').length,
      annoyances: tickets.filter(t => t.ticket_type === 'Annoyance').length,
      openBugs: tickets.filter(t => !['Resolved', 'Closed'].includes(t.status)).length,
      criticalBugs: tickets.filter(t => t.ticket_type === 'Bug' && Boolean(t.is_critical)).length,
      openCriticalBugs: tickets.filter(t => t.ticket_type === 'Bug' && Boolean(t.is_critical) && !['Resolved', 'Closed'].includes(t.status)).length,
    },
    opportunityStats: {
      total: opportunities.length,
      inPipeline: opportunities.filter(d => d.outcome === 'In Pipeline').length,
      pitched: opportunities.filter(d => d.outcome === 'Pitched').length,
      won: opportunities.filter(d => d.outcome === 'Won').length,
      lost: opportunities.filter(d => d.outcome === 'Lost').length,
      pipelineArr: opportunities.filter(d => d.outcome === 'In Pipeline' || d.outcome === 'Pitched').reduce((s, d) => s + Number(d.amount || 0), 0),
      wonArr: opportunities.filter(d => d.outcome === 'Won').reduce((s, d) => s + Number(d.amount || 0), 0),
    },
  });
}
