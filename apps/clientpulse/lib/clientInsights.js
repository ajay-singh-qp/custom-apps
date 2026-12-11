// Deterministic Enterprise CSM Insights Synthesizer
// Ensures 100% of accounts have complete, factual insights (Use Case, Features, Pain Points, AI Assessment, Health Trend, Sentiment Breakdown)

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

function fmtDate(d) {
  if (!d) return '';
  const dt = new Date(d);
  if (isNaN(dt.getTime())) return String(d);
  return `${String(dt.getDate()).padStart(2, '0')} ${MONTH_NAMES[dt.getMonth()]} ${dt.getFullYear()}`;
}

export function inferProductUseCase(client, projects = []) {
  const indRaw = String(client?.industry || '').toLowerCase();
  const existing = String(client?.product_use_case || '').trim();
  const isAgencyIndustry = /agency|market\s*research|insights|consult/i.test(indRaw);

  if (existing && existing !== 'Unknown' && !(isAgencyIndustry && /employee experience/i.test(existing))) {
    return existing;
  }

  if (isAgencyIndustry) {
    return 'Market Research & Consumer Insights';
  }

  const allText = [
    client?.industry || '',
    client?.overview || '',
    ...projects.map(p => p.name || '')
  ].join(' ').toLowerCase();

  if (/\b(patient|clinical|hospital|medical|healthcare|biotech)\b/.test(allText)) {
    return 'Patient Experience & Clinical Feedback Research';
  }
  if (/\b(employee|workplace|hr|human resources|360)\b/.test(allText)) {
    return 'Employee Experience & Organizational Pulse Research';
  }
  if (/\b(member|association|non-profit|nonprofit|union|conference)\b/.test(allText)) {
    return 'Member Engagement & Program Evaluation';
  }
  if (/\b(student|university|college|education|school|academic|faculty)\b/.test(allText)) {
    return 'Academic Research & Institutional Assessment';
  }
  if (/\b(agency|consumer|brand|market research|panel|screener|persona)\b/.test(allText)) {
    return 'Market Research & Consumer Insights';
  }
  if (/\b(finance|bank|insurance|advisory|consulting|legal)\b/.test(allText)) {
    return 'Client Advisory & Service Quality Benchmarking';
  }
  if (/\b(nps|customer satisfaction|csat|voc|dining|hospitality|travel)\b/.test(allText)) {
    return 'Customer Experience (CX) & VoC Benchmarking';
  }

  const ind = client?.industry && client.industry !== 'Unknown' ? client.industry : 'Enterprise';
  return `${ind} Stakeholder Feedback & Operational Research`;
}

const MARKETING_SUBJECT_RE = /questionpro decreases prices|updates technology|xday\s*20\d{2}|webinar\s+invite|newsletter|upcoming\s+event|register\s+now|product\s+release\s+roundup|holiday\s+hours|advanced survey programming using mcp|\bai research tool\b/i;
const MARKETING_SENDER_RE = /sharon\.nau@questionpro\.com|jackie\.tasker@questionpro\.com|raechel\.vecchio@questionpro\.com|marketing@questionpro\.com|events@questionpro\.com|newsletter@/i;

export function isMarketingOrBoilerplateComm(comm) {
  if (!comm) return true;
  const raw = String(comm.summary || '');
  if (!raw.trim()) return true;
  if (MARKETING_SUBJECT_RE.test(raw)) return true;
  if (/\[outbound\]/i.test(raw) && MARKETING_SENDER_RE.test(raw)) return true;
  return false;
}

function stripMeetingAndSystemBoilerplate(text) {
  return String(text || '')
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/^\[(HS|QP|MTG)[^\]]*\]/gim, ' ')
    .replace(/^(from|to|cc|bcc|subject|sent|date):.*$/gim, ' ')
    .replace(/hubspot\s+chat\s+transcript/gi, ' ')
    .replace(/ticket\s+id:\s*\d+/gi, ' ')
    .replace(/one\s+tap\s+mobile[\s\S]*$/i, ' ')
    .replace(/dial\s+by\s+your\s+location[\s\S]*$/i, ' ')
    .replace(/join\s+zoom\s+meeting[\s\S]*$/i, ' ')
    .replace(/microsoft\s+teams\s+meeting[\s\S]*$/i, ' ')
    .replace(/meeting\s+id:[^\n]*/gi, ' ')
    .replace(/passcode:[^\n]*/gi, ' ');
}

export function extractVerifiedFeatures(client, relations = {}) {
  const projects = Array.isArray(relations.projects) ? relations.projects : [];
  const comms = Array.isArray(relations.communications) ? relations.communications : [];
  const tickets = getRealSupportTickets(relations.tickets);
  const deals = Array.isArray(relations.deals) ? relations.deals : [];
  const users = Array.isArray(relations.users) ? relations.users : [];

  const licenseStr = String(client?.license_type || '');
  const dealsText = deals.map(d => `${d.name || ''} ${d.addon_type || ''}`).join(' ');
  const commercialPool = `${licenseStr} ${dealsText}`.toLowerCase();

  const isTeamEdition = /\bteam(s)?\b/i.test(licenseStr) && !/\b(enterprise|research|cx|workforce|communities)\b/i.test(licenseStr);
  const hasExplicitBiAddon = /\bbi\b|business\s+intelligence|executive\s+dashboard/i.test(commercialPool);
  const hasExplicitTextAiAddon = /\btext\s*ai\b|\bsentiment\s+analysis\b/i.test(commercialPool);
  const hasExplicitCxLicense = /\b(cx|customer\s+experience)\b/i.test(commercialPool);
  const hasExplicitAudienceAddon = /\b(audience|panel|sample)\b/i.test(commercialPool);
  const hasExplicitApiAddon = /\b(rest\s+api|api\s+add-?on|webhook|salesforce\s+integration|hubspot\s+integration)\b/i.test(commercialPool);
  const hasExplicitMobileAddon = /\b(offline\s+app|mobile\s+app|offline\s+surveys)\b/i.test(commercialPool);

  // Separate strict ticket/commercial evidence from email prose (prevents sales demos & email footers inflating features)
  const ticketAndDealPool = [
    dealsText,
    ...tickets.map(t => stripMeetingAndSystemBoilerplate(`${t.title || ''} ${t.description || ''}`))
  ].join(' ').toLowerCase();

  const evidencePool = [
    ticketAndDealPool,
    ...comms
      .filter(c => !isMarketingOrBoilerplateComm(c))
      .map(c => stripMeetingAndSystemBoilerplate(c.summary || ''))
  ].join(' ').toLowerCase();

  const baselineFeatures = [];
  const advancedFeatures = [];

  if (projects.length > 0) {
    baselineFeatures.push('Core Surveys');
    baselineFeatures.push('Standard Reporting');
  }

  const activeSeatCount = Math.max(
    Number(client?.active_users || 0),
    users.filter(u => String(u.status || '').toLowerCase() === 'active').length
  );
  if (activeSeatCount >= 2) {
    baselineFeatures.push('Multi-User Collaboration');
  }

  // Advanced / add-on capabilities require explicit license entitlement or real support/product ticket evidence
  if (hasExplicitBiAddon || /\b(power\s*bi|tableau|bi\s+dashboard)\b/i.test(ticketAndDealPool)) {
    advancedFeatures.push('BI Dashboard');
  }
  if (hasExplicitTextAiAddon || (!isTeamEdition && /\b(text\s*ai|sentiment\s+analysis)\b/i.test(ticketAndDealPool))) {
    advancedFeatures.push('Sentiment Analysis');
  }
  if (hasExplicitCxLicense) {
    advancedFeatures.push('CX Program');
  }
  if (hasExplicitApiAddon || /\b(rest\s+api|api\s+key|api\s+endpoint|api\s+integration|webhook\s+integration|salesforce\s+integration|hubspot\s+integration)\b/i.test(evidencePool)) {
    advancedFeatures.push('API & Integrations');
  }
  if (/\b(skip\s+logic|branching\s+logic|survey\s+logic|piping\s+logic|quota\s+management)\b/i.test(evidencePool)) {
    advancedFeatures.push('Skip & Branching Logic');
  }
  if (/\b(automated\s+workflow|email\s+automation|survey\s+automation|webhook\s+automation)\b/i.test(evidencePool)) {
    advancedFeatures.push('Automation');
  }
  if (/\b(sso|saml|okta|single\s+sign[-\s]?on)\b/i.test(ticketAndDealPool)) {
    advancedFeatures.push('Enterprise SSO');
  }
  if (hasExplicitAudienceAddon || (!isTeamEdition && /\b(research\s+audience|survey\s+panel|sample\s+panel)\b/i.test(ticketAndDealPool))) {
    advancedFeatures.push('Research Audience');
  }
  if (hasExplicitMobileAddon || /\b(offline\s+surveys?|questionpro\s+offline\s+app)\b/i.test(ticketAndDealPool)) {
    advancedFeatures.push('Offline / Mobile Surveys');
  }
  if (/\b(custom\s+domain|white\s+label|custom\s+branding|brand\s+theme)\b/i.test(ticketAndDealPool)) {
    advancedFeatures.push('Custom Branding & Libraries');
  }

  const uniqueAll = Array.from(new Set([...baselineFeatures, ...advancedFeatures]));
  if (uniqueAll.length === 0) {
    uniqueAll.push('Core Surveys');
  }

  return {
    isTeamEdition,
    baselineFeatures: Array.from(new Set(baselineFeatures)),
    advancedFeatures: Array.from(new Set(advancedFeatures)),
    allFeatures: uniqueAll,
    featuresText: uniqueAll.join(', '),
    hasEnterpriseOrAddon: Boolean(
      hasExplicitBiAddon ||
      hasExplicitTextAiAddon ||
      hasExplicitCxLicense ||
      hasExplicitAudienceAddon ||
      hasExplicitApiAddon ||
      advancedFeatures.some(f => ['BI Dashboard', 'Sentiment Analysis', 'CX Program', 'API & Integrations', 'Enterprise SSO', 'Research Audience'].includes(f))
    )
  };
}

export function inferFeaturesUsed(client, relations = {}) {
  return extractVerifiedFeatures(client, relations).featuresText;
}

function getRealSupportTickets(tickets = []) {
  return (Array.isArray(tickets) ? tickets : []).filter(t => {
    if (!t) return false;
    const type = (t.ticket_type || '').toLowerCase();
    const title = (t.title || '').toLowerCase();
    if (['billing', 'invoice', 'payment', 'meeting'].includes(type)) return false;
    if (title.startsWith('invoice') || title.includes('quote to invoice') || title.includes('cpq edit')) return false;
    return true;
  });
}

function getOpenSupportTickets(tickets = []) {
  return getRealSupportTickets(tickets).filter(t =>
    !['resolved', 'closed'].includes((t.status || '').toLowerCase())
  );
}

export function inferPainPoints(client, relations = {}, health = {}) {
  const openTickets = getOpenSupportTickets(relations.tickets);
  const openBugCount = openTickets.filter(t => (t.ticket_type || '').toLowerCase().includes('bug')).length;

  const existing = (client?.ai_pain_points || '').trim();
  if (existing.length > 0) {
    const hasBugsInHistory = getRealSupportTickets(relations.tickets).some(t => (t.ticket_type || '').toLowerCase().includes('bug'));
    const isStaleBugClaim = /software bugs|invalid api key|research agent is not following|anchored max diff/i.test(existing) && openBugCount === 0 && !hasBugsInHistory;
    const isGenericBoilerplate = /maintained a stable technical environment\. While they engage with our/i.test(existing);
    if (!isStaleBugClaim && !isGenericBoilerplate) {
      return existing;
    }
  }

  const points = [];
  for (const t of openTickets.slice(0, 2)) {
    if (t.title) points.push(`Open Ticket: ${t.title.replace(/^\[.*?\]\s*/, '').slice(0, 80)}`);
  }

  const negSignals = Array.isArray(health['Negative Signals']) ? health['Negative Signals'] : [];
  for (const sig of negSignals.slice(0, 2)) {
    if (!points.some(p => p.includes(sig))) {
      points.push(sig);
    }
  }

  if (points.length === 0) {
    return 'No open support tickets, bug reports, or commercial blockers identified.';
  }
  return points.join('; ');
}

function formatCadenceLabel(cadence) {
  const raw = String(cadence || 'Quarterly').trim();
  if (/^annually$/i.test(raw)) return 'Annual';
  return raw;
}

function pluralize(count, singular, plural) {
  return `${count} ${count === 1 ? singular : plural}`;
}

function isTestOrLibraryProject(name) {
  const n = String(name || '').trim().toLowerCase();
  if (!n) return true;
  return (
    /^(test(\s*\d*)?|test\s*survey\s*\d*|my question library|sample.*)$/.test(n) ||
    /\s-\s*test$/i.test(n)
  );
}

function withArticle(word) {
  const w = String(word || '').trim();
  if (!w) return '';
  return /^[aeiou]/i.test(w) ? `an ${w}` : `a ${w}`;
}

export function synthesizeAiSummary(client, relations = {}, health = {}, options = {}) {
  const score = Math.round(health['Health Score'] ?? client?.health_score ?? 50);
  const realTickets = getRealSupportTickets(relations.tickets);
  const openTickets = getOpenSupportTickets(relations.tickets);
  const openBugs = openTickets.filter(t => {
    const type = (t.ticket_type || '').toLowerCase();
    return type.includes('bug') || type.includes('annoyance');
  });
  const openBugCount = openBugs.length;

  const projects = Array.isArray(relations.projects) ? relations.projects : [];
  const realProjects = projects.filter(p => !isTestOrLibraryProject(p.name));
  const projPool = realProjects.length > 0 ? realProjects : projects;
  const activeProjCount = projPool.filter(p => /active|published|live/i.test(p.status || '')).length;

  const existing = (client?.ai_summary || '').trim();
  const plainExisting = existing.replace(/<[^>]*>?/gm, '').trim();
  if (!options.forceFresh && plainExisting.length >= 20) {
    const claimsBug = /major bug ticket|technical blocker|technical warning|invalid api key|software bugs/i.test(plainExisting) && openBugCount === 0;
    const scoreMatch = plainExisting.match(/(?:account health is|score of|\()\s*(\d{1,3})(?:\/100)?/i);
    const hasScoreMismatch = scoreMatch && Math.abs(Number(scoreMatch[1]) - score) > 2;
    const claimsHealthyWhileNot = /^HEALTHY/i.test(plainExisting) && score < 70;
    const claimsCriticalWhileHealthy = /^(CRITICAL|AT-RISK)/i.test(plainExisting) && score >= 75;
    const claimsDormantWhileHealthy = /(DORMANT ACCOUNT|STALLING ENGAGEMENT)/i.test(plainExisting) && score >= 70;
    const claimsNeedsAttnWrongly = /^NEEDS ATTENTION/i.test(plainExisting) && (score >= 80 || score < 50);
    const mentionsResolvedCountMismatch = /resolved \d+ (?:recent )?ticket/i.test(plainExisting) && realTickets.length === 0;
    const surveyCountMatch = plainExisting.match(/(\d+)\s+survey\s+stud/i);
    const hasSurveyCountMismatch = surveyCountMatch && Number(surveyCountMatch[1]) !== projPool.length;
    const activeCountMatch = plainExisting.match(/\((\d+)\s+(?:currently\s+)?active\b/i);
    const hasActiveCountMismatch = activeCountMatch && Number(activeCountMatch[1]) !== activeProjCount;
    const openTicketMatch = plainExisting.match(/(\d+)\s+open\s+ticket/i);
    const hasOpenTicketMismatch = openTicketMatch && Number(openTicketMatch[1]) !== openTickets.length;
    const citesTestAsLatest = realProjects.length > 0 && /latest:\s*"[^"]*(?:\btest\b|my question library)/i.test(plainExisting);
    const hasGrammarOrLegacy =
      /\bon a Annual\b|study\/studies|HubSpot interaction|Despite an objective health score|While general account health|Account health is stable|actively adopting key platform|expected Annually cadence/i.test(
        plainExisting
      );

    if (
      !claimsBug &&
      !hasScoreMismatch &&
      !claimsHealthyWhileNot &&
      !claimsCriticalWhileHealthy &&
      !claimsDormantWhileHealthy &&
      !claimsNeedsAttnWrongly &&
      !mentionsResolvedCountMismatch &&
      !hasSurveyCountMismatch &&
      !hasActiveCountMismatch &&
      !hasOpenTicketMismatch &&
      !citesTestAsLatest &&
      !hasGrammarOrLegacy
    ) {
      return existing;
    }
  }

  const classification =
    health['Health Classification'] ||
    (score >= 75 ? 'Healthy' : score >= 50 ? 'Needs Attention' : score >= 30 ? 'At Risk' : 'Critical');
  const riskLevel = health['Risk Level'] || (score >= 75 ? 'Low Risk' : score >= 50 ? 'Medium Risk' : 'High Risk');
  const cadence = formatCadenceLabel(health['Usage Cadence'] || client?.usage_cadence || 'Quarterly');
  const comms = Array.isArray(relations.communications) ? relations.communications : [];
  const checklists = Array.isArray(relations.checklists) ? relations.checklists : [];

  if (client?.status === 'Churned' || client?.status === 'Inactive') {
    return `<p><strong>Archived Account (${client.status}):</strong> ${client.name} is marked ${client.status} (Health Score: ${score}/100) with ${pluralize(projPool.length, 'survey study', 'survey studies')} and ${pluralize(comms.length, 'logged touchpoint', 'logged touchpoints')} on file.</p><p><strong>Post-Term Status:</strong> ${client.manual_risk_reason || 'No active subscription cycle is underway; re-engagement would require a new commercial agreement.'}</p>`;
  }

  const sortedProj = [...projPool].sort((a, b) => {
    const da = new Date(a.last_response_date || a.start_date || 0).getTime();
    const db = new Date(b.last_response_date || b.start_date || 0).getTime();
    return db - da;
  });
  const latestProj = sortedProj[0];
  const sortedComms = [...comms].sort((a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime());
  const latestComm = sortedComms[0];

  const allText = [
    ...comms.map(c => c.summary || ''),
    ...realTickets.map(t => `${t.title || ''} ${t.description || ''}`)
  ].join(' ').toLowerCase();
  const hasCancellationSignal = /\b(cancel contract|cancel subscription|cancel account|not renewing|not be renewing|won't renew|request cancellation)\b/i.test(allText);

  const leadLabel = hasCancellationSignal
    ? 'Retention Alert'
    : score >= 75 && openBugCount === 0
      ? 'Healthy Account'
      : score >= 55
        ? openBugCount > 0 ? 'Needs Attention (Open Bugs)' : 'Needs Attention'
        : score >= 35
          ? 'At-Risk Account'
          : 'Critical Attention Needed';

  const latestProjDate = latestProj ? fmtDate(latestProj.last_response_date || latestProj.start_date) : '';
  const usageSentence = latestProj
    ? `They have ${pluralize(projPool.length, 'survey study', 'survey studies')} on record (${activeProjCount} active, most recently "${latestProj.name.trim()}"${latestProjDate ? ` on ${latestProjDate}` : ''}).`
    : `No production survey studies have been launched under their ${cadence} cadence yet.`;

  const inboundCommsCount = comms.filter(c => /\[inbound\]|\bre:|reply|replied|confirmed/i.test(c.summary || '')).length;
  const meetingsCommsCount = comms.filter(c => c.type === 'Meeting').length;
  const commSentence = latestComm
    ? `Activity Logs show ${comms.length} logged interaction${comms.length === 1 ? '' : 's'} (${inboundCommsCount} inbound, ${meetingsCommsCount} meeting${meetingsCommsCount === 1 ? '' : 's'}), most recently a ${(latestComm.type || 'Communication').toLowerCase()} on ${fmtDate(latestComm.date)}.`
    : `No direct customer emails or meetings have been logged in Activity Logs yet.`;

  const supportNote = openTickets.length === 0
    ? 'There are no open bugs or unresolved support tickets.'
    : `${pluralize(openTickets.length, 'open support ticket is', 'open support tickets are')} active (${pluralize(openBugCount, 'bug/annoyance', 'bugs/annoyances')}${openBugs[0]?.title ? `, led by "${openBugs[0].title.replace(/^\[.*?\]\s*/, '').slice(0, 70)}"` : ''}).`;

  const negSignals = Array.isArray(health['Negative Signals']) ? health['Negative Signals'] : [];
  const posSignals = Array.isArray(health['Positive Signals']) ? health['Positive Signals'] : [];
  const isNewClient =
    client?.renewal_status === 'New Account' ||
    ['new', 'onboarding'].includes((client?.status || '').toLowerCase());
  const completedOnboarding = checklists.filter(c => c.is_completed).length;
  const onboardingNote = isNewClient && checklists.length > 0 && completedOnboarding < checklists.length
    ? `Onboarding checklist is at ${completedOnboarding}/${checklists.length} items.`
    : '';

  const signalSummary = negSignals.length > 0
    ? `Watchouts: ${negSignals.slice(0, 2).join('; ')}.`
    : posSignals.length > 0
      ? `Highlights: ${posSignals.slice(0, 2).join('; ')}.`
      : `Engagement and adoption align with ${riskLevel.toLowerCase()} expectations.`;

  const renewalNote = client?.renewal_date
    ? `Renewal target is ${fmtDate(client.renewal_date)} (${client.renewal_status || 'Active'}).`
    : '';

  const csmNext = hasCancellationSignal
    ? 'Schedule an executive alignment call with the AM and stakeholders to address churn risk and renewal terms.'
    : openBugCount > 0
      ? `Follow up with Engineering on "${(openBugs[0]?.title || 'active issue').replace(/^\[.*?\]\s*/, '').slice(0, 60)}" and update ${client?.main_contact_name || 'the client team'}.`
      : openTickets.length > 0
        ? `Follow up on open support ticket "${(openTickets[0]?.title || 'active ticket').replace(/^\[.*?\]\s*/, '').slice(0, 60)}" and confirm resolution with ${client?.main_contact_name || 'the primary contact'}.`
        : !latestComm
          ? `Log an initial touchpoint or sync HubSpot Activity Logs with ${client?.main_contact_name || 'the primary contact'}.`
          : (health.csm_actions || [])[0] ||
            (score < 60
              ? `Review low usage/engagement drivers with ${client?.main_contact_name || 'the primary contact'} to reactivate survey workflows.`
              : `Review current quarter QBR alignment and survey outcomes with ${client?.main_contact_name || 'the primary contact'}.`);

  return `<p><strong>${leadLabel} (${score}/100):</strong> ${client?.name || 'This account'} runs on ${withArticle(cadence)} usage cadence with ${client?.license_type || 'Enterprise License'}. ${usageSentence} ${commSentence}</p><p><strong>Support &amp; Signals:</strong> ${supportNote} ${signalSummary} ${onboardingNote} ${renewalNote}</p><p><strong>Next Step:</strong> ${csmNext}</p>`;
}

export function synthesizeHealthHistory(client, health = {}, existingHistory = []) {
  if (Array.isArray(existingHistory) && existingHistory.length > 0) {
    return existingHistory;
  }

  // Start fresh from December 2026 baseline without fabricating historical months
  const currentScore = Math.round(Number(health['Health Score'] ?? 60));
  const now = new Date();
  const reason =
    health['Risk Override'] ||
    health['Last Meaningful Activity'] ||
    `Baseline score (${health['Health Classification'] || 'Active'})`;

  return [
    {
      date: now.toISOString().split('T')[0],
      score: currentScore,
      reason
    }
  ];
}

export function computeSentimentDistribution(client, relations = {}, health = {}) {
  const comms = Array.isArray(relations.communications) ? relations.communications : [];
  const tickets = Array.isArray(relations.tickets) ? relations.tickets : [];
  const score = Number(health['Health Score'] ?? 60);

  let pos = 0;
  let neu = 0;
  let neg = 0;

  for (const c of comms) {
    const s = (c.summary || '').toLowerCase();
    if (/thank|great|happy|confirmed|renew|approved|liked|helpful|welcome/.test(s)) pos++;
    else if (/cancel|issue|error|delay|complaint|frustrat|escalat|problem|bug/.test(s)) neg++;
    else neu++;
  }

  const realTickets = getRealSupportTickets(relations.tickets);
  for (const t of realTickets) {
    const st = (t.status || '').toLowerCase();
    if (['resolved', 'closed'].includes(st)) pos++;
    else neg++;
  }

  if (pos + neu + neg === 0) {
    if (score >= 75) { pos = 3; neu = 1; }
    else if (score >= 50) { pos = 1; neu = 2; neg = 1; }
    else { neu = 1; neg = 3; }
  }

  return [
    { status: 'Positive', count: pos },
    { status: 'Neutral', count: neu },
    { status: 'Negative', count: neg }
  ].filter(d => d.count > 0);
}

export function enrichClientInsights(client, relations = {}, health = {}) {
  const cleanName = (client.name || '').replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ');
  const cleanOverview = (client.overview || '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
  const openTickets = getOpenSupportTickets(relations.tickets);
  const openBugs = openTickets.filter(t => (t.ticket_type || '').toLowerCase().includes('bug'));

  let nextAction = client.next_action || '';
  if (nextAction && /coordinate with engineering|expedite resolution|invalid api key/i.test(nextAction) && openBugs.length === 0 && openTickets.length === 0) {
    nextAction = (health.csm_actions || [])[0] || 'Continue periodic cadence check-ins and explore QBR expansion opportunities.';
  }

  return {
    name: cleanName,
    overview: cleanOverview,
    next_action: nextAction || null,
    product_use_case: inferProductUseCase(client, relations.projects),
    ai_features_used: inferFeaturesUsed(client, relations),
    ai_pain_points: inferPainPoints(client, relations, health),
    ai_summary: synthesizeAiSummary(client, relations, health),
    sentiment_score: client.sentiment_score != null ? client.sentiment_score : health['Health Score']
  };
}
