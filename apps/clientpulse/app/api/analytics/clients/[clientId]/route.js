import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { computeConsistentClientHealth } from '@/lib/clientHealthSync';
import { getActiveFormulas, getActiveFormulasSync } from '@/lib/formulaStore';
import { inferProductUseCase, synthesizeHealthHistory, computeSentimentDistribution } from '@/lib/clientInsights';

export async function GET(request, { params }) {
  const { errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  await getActiveFormulas();

  const resolvedParams = await params;
  const clientId = parseInt(resolvedParams.clientId, 10);
  const client = await db.get('SELECT * FROM clients WHERE id = ?', [clientId]);
  if (!client) {
    return Response.json({ detail: 'Client not found' }, { status: 404 });
  }

  const totalCommsRes = await db.get('SELECT count(*) as count FROM communications WHERE client_id = ?', [clientId]);
  const totalComms = totalCommsRes?.count != null ? Number(totalCommsRes.count) : 0;

  const totalProjectsRes = await db.get('SELECT count(*) as count FROM projects WHERE client_id = ?', [clientId]);
  const totalProjects = totalProjectsRes?.count != null ? Number(totalProjectsRes.count) : 0;

  // Genuine customer support tickets only — payment/billing tickets are administrative transactions, never counted as support tickets
  const totalTicketsRes = await db.get(
    `SELECT count(*) as count FROM tickets 
     WHERE client_id = ? 
       AND (ticket_type IS NULL OR LOWER(ticket_type) NOT IN ('billing', 'invoice', 'payment'))
       AND LOWER(title) NOT LIKE 'invoice%'
       AND LOWER(title) NOT LIKE 'quote to invoice%'
       AND LOWER(title) NOT LIKE 'cpq edit%'`, 
    [clientId]
  );
  const totalTickets = totalTicketsRes?.count != null ? Number(totalTicketsRes.count) : 0;

  const projectStatusDistribution = await db.query(
    'SELECT status, count(*) as count FROM projects WHERE client_id = ? GROUP BY status',
    [clientId]
  );

  // Group genuine support tickets and map status codes like '1', '4' to human labels
  const rawTicketDistribution = await db.query(
    `SELECT status, count(*) as count FROM tickets 
     WHERE client_id = ? 
       AND (ticket_type IS NULL OR LOWER(ticket_type) NOT IN ('billing', 'invoice', 'payment'))
       AND LOWER(title) NOT LIKE 'invoice%'
       AND LOWER(title) NOT LIKE 'quote to invoice%'
       AND LOWER(title) NOT LIKE 'cpq edit%'
     GROUP BY status`,
    [clientId]
  );

  const STATUS_MAP = {
    '1': 'Open',
    '2': 'In Progress',
    '3': 'Pending',
    '4': 'Resolved',
    'Resolved': 'Resolved',
    'Closed': 'Closed',
    'Open': 'Open',
    'In Progress': 'In Progress',
    'Waiting on Customer': 'Waiting on Customer'
  };

  const ticketStatusDistribution = rawTicketDistribution.map(t => ({
    status: STATUS_MAP[String(t.status)] || String(t.status),
    count: Number(t.count)
  }));

  const commTypeDistribution = await db.query(
    'SELECT type, count(*) as count FROM communications WHERE client_id = ? GROUP BY type',
    [clientId]
  );

  const now = new Date();
  const communicationTrend = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const yearMonth = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const countRes = await db.get(
      "SELECT count(*) as count FROM communications WHERE client_id = ? AND strftime('%Y-%m', date) = ?",
      [clientId, yearMonth]
    );
    const count = countRes?.count != null ? Number(countRes.count) : 0;
    communicationTrend.push({ month: yearMonth, count });
  }

  const healthHistories = await db.query(
    'SELECT date, score, reason FROM health_history WHERE client_id = ? ORDER BY date ASC',
    [clientId]
  );

  const projects = await db.query('SELECT * FROM projects WHERE client_id = ?', [clientId]);
  const communications = await db.query('SELECT * FROM communications WHERE client_id = ?', [clientId]);
  const tickets = await db.query('SELECT * FROM tickets WHERE client_id = ?', [clientId]);
  const checkpoints = await db.query('SELECT * FROM checkpoints WHERE client_id = ?', [clientId]);
  const checklists = await db.query('SELECT * FROM client_checklists WHERE client_id = ?', [clientId]);
  const deals = await db.query('SELECT * FROM deals WHERE client_id = ?', [clientId]);
  const timelineEvents = await db.query('SELECT * FROM timeline_events WHERE client_id = ?', [clientId]);
  const users = await db.query('SELECT * FROM client_users WHERE client_id = ?', [clientId]);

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

  const health = computeConsistentClientHealth(clientForHealth, rels, getActiveFormulasSync());
  const resolvedHistories = synthesizeHealthHistory(clientForHealth, health, healthHistories);
  const sentimentDist = computeSentimentDistribution(clientForHealth, rels, health);

  // Build Relationship & Early Churn Intelligence
  const sixtyDaysAgoMs = Date.now() - 60 * 24 * 60 * 60 * 1000;
  const activeUsers60d = users.filter(u => {
    if (u.status !== 'Active') return false;
    if (!u.last_contact_date) return false;
    return new Date(u.last_contact_date).getTime() >= sixtyDaysAgoMs;
  }).length;
  const loginDates = users.map(u => u.last_contact_date).filter(Boolean).sort((a, b) => new Date(b) - new Date(a));

  const clientAuthoredComms = communications.filter(c => {
    const raw = String(c.ai_summary || c.summary || '');
    if (/\b(automatic reply|auto[\s-]?reply|out of office|undeliverable|delivery status notification|mailer-daemon)\b/i.test(raw)) {
      return false;
    }
    const fromMatch = raw.match(/From:\s*([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})/i);
    if (fromMatch) return !/@questionpro\.com$/i.test(fromMatch[1]);
    return /\[inbound\]/i.test(raw) || /incoming/i.test(raw);
  });
  const qpAuthoredComms = communications.length - clientAuthoredComms.length;
  const sortedComms = [...communications].sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));
  const sortedClientComms = [...clientAuthoredComms].sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));
  const lastCommDate = sortedComms[0]?.date || null;
  const lastClientReplyDate = sortedClientComms[0]?.date || null;
  const daysSinceLastComm = lastCommDate ? Math.floor((Date.now() - new Date(lastCommDate).getTime()) / 86400000) : null;

  const surveyDates = projects
    .map(p => p.last_response_date || p.start_date)
    .filter(Boolean)
    .sort((a, b) => new Date(b) - new Date(a));
  const lastSurveyDate = surveyDates[0] || null;
  const daysSinceSurvey = lastSurveyDate ? Math.floor((Date.now() - new Date(lastSurveyDate).getTime()) / 86400000) : null;
  const expectedCadence = client.expected_cadence || 'Quarterly';
  const cadenceLimitDays = expectedCadence === 'Monthly' ? 35 : expectedCadence === 'Quarterly' ? 95 : 185;
  const surveyCadenceStatus = projects.length === 0
    ? 'No Surveys'
    : (daysSinceSurvey !== null && daysSinceSurvey <= cadenceLimitDays ? 'On Track' : 'Overdue');

  const earlyChurnWarnings = [];
  if (client.explicit_cancellation_intent || String(health['Risk Override'] || '').includes('CANCELLATION')) {
    earlyChurnWarnings.push('Explicit cancellation / non-renewal intent flagged — immediate executive outreach required.');
  }
  if (users.length > 0 && activeUsers60d === 0) {
    earlyChurnWarnings.push(`0 of ${users.length} stakeholders logged in within the last 60 days.`);
  }
  if (surveyCadenceStatus === 'Overdue') {
    earlyChurnWarnings.push(`Survey activity is overdue for ${expectedCadence} cadence (last activity ${daysSinceSurvey}d ago).`);
  } else if (projects.length === 0) {
    earlyChurnWarnings.push('Zero surveys/projects detected on the platform.');
  }
  if (daysSinceLastComm === null || daysSinceLastComm > 45) {
    earlyChurnWarnings.push(daysSinceLastComm === null
      ? 'No Activity Logs recorded — relationship touchpoint missing.'
      : `Communication gap: last Activity Log touchpoint was ${daysSinceLastComm} days ago.`);
  }
  if (communications.length >= 3 && clientAuthoredComms.length === 0) {
    earlyChurnWarnings.push('All logged emails/messages are outbound from QuestionPro — no client reply detected.');
  }

  const relationshipVerdict = client.status === 'Churned'
    ? 'Account is Churned. Review Activity Logs and AI Churn Post-Mortem before win-back outreach.'
    : earlyChurnWarnings.length === 0
      ? `Healthy relationship signals: ${activeUsers60d}/${users.length || 0} active users (60d), ${surveyCadenceStatus.toLowerCase()} survey cadence, and active two-way Activity Log engagement.`
      : `${earlyChurnWarnings.length} early churn warning(s) detected across logins, survey cadence, or Activity Logs. Review signals below and run AI Verification.`;

  return Response.json({
    client_id: clientId,
    total_communications: totalComms,
    total_projects: totalProjects,
    total_tickets: totalTickets,
    communication_trend: communicationTrend,
    project_status_distribution: projectStatusDistribution,
    ticket_status_distribution: ticketStatusDistribution,
    communication_type_distribution: commTypeDistribution,
    health_history: resolvedHistories,
    risk_factors: health['Risk Signals'],
    negative_signals: health['Negative Signals'],
    positive_signals: health['Positive Signals'],
    missing_information: health['Missing Information'],
    recommended_actions: health['Recommended Actions'],
    csm_actions: health.csm_actions || [],
    am_actions: health.am_actions || [],
    health_score: health['Health Score'],
    health_classification: health['Health Classification'],
    usage_cadence: health['Usage Cadence'],
    product_adoption: health['Product Adoption'],
    customer_engagement: health['Customer Engagement'],
    support_experience: health['Support Experience'],
    value_realization: health['Value Realization'],
    commercial_renewal_health: health['Commercial & Renewal Health'],
    risk_override: health['Risk Override'],
    data_completeness: health['Data Completeness'],
    confidence: health.Confidence,
    last_meaningful_activity: health['Last Meaningful Activity'],
    next_expected_activity: health['Next Expected Activity'],
    sentiment_distribution: sentimentDist,
    relationship_insights: {
      active_users_60d: activeUsers60d,
      total_users: users.length,
      last_user_login: loginDates[0] || null,
      active_projects: projects.filter(p => ['Active', 'Published', 'Live'].includes(p.status)).length,
      total_projects: projects.length,
      last_survey_date: lastSurveyDate,
      days_since_survey: daysSinceSurvey,
      expected_cadence: expectedCadence,
      survey_cadence_status: surveyCadenceStatus,
      client_authored_comms: clientAuthoredComms.length,
      qp_authored_comms: qpAuthoredComms,
      last_comm_date: lastCommDate,
      last_client_reply_date: lastClientReplyDate,
      days_since_last_comm: daysSinceLastComm,
      explicit_cancellation_intent: Boolean(client.explicit_cancellation_intent || String(health['Risk Override'] || '').includes('CANCELLATION')),
      early_churn_warnings: earlyChurnWarnings,
      relationship_verdict: relationshipVerdict
    }
  });
}
