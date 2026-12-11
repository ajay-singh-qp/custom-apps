// QuestionPro Enterprise Customer Health Scoring Engine
// Default Formula: CHS (100 pts) = Product Adoption (40) + Customer Engagement (20) + Support Experience (15) + Value Realization (15) + Commercial & Renewal Health (10)
// Supports dynamic Admin/Manager custom equations via lib/formulaEngine.js
// Normalized by expected usage cadence: Monthly, Quarterly, Half-yearly, Annually, Ad hoc
// Critical: Strictly NO survey response counts or collection data

import { evaluateFormula, getDefaultFormulaMap } from './formulaEngine.js';
import { getActiveFormulasSync } from './formulaStore.js';
import { extractVerifiedFeatures, isMarketingOrBoilerplateComm } from './clientInsights.js';

export const CADENCE_WINDOWS_DAYS = {
  'Monthly': 45,
  'Quarterly': 105,
  'Half-yearly': 195,
  'Annually': 380,
  'Ad hoc': 180
};

/**
 * Determine whether an account is a genuinely new/onboarding client (<= 180 days tenure),
 * ensuring established/old accounts are not artificially inflated by onboarding checklist checks.
 */
export function isNewClientAccount(client, relations = {}) {
  if (!client) return false;
  const renewalStatus = (client.renewal_status || '').toLowerCase();
  const statusLower = (client.status || '').toLowerCase();

  if (['renewed', 'upgraded', 'churned', 'cancelled'].includes(renewalStatus) || statusLower === 'churned' || statusLower === 'inactive') {
    return false;
  }

  const nowMs = Date.now();
  const candidateTimes = [];
  if (client.contract_start) {
    const t = new Date(client.contract_start).getTime();
    if (!isNaN(t)) candidateTimes.push(t);
  }
  const projects = Array.isArray(relations?.projects) ? relations.projects : [];
  for (const p of projects) {
    const pd = p.start_date || (p.created_at && !String(p.created_at).includes('2026-06-12') ? p.created_at : null);
    if (pd) {
      const t = new Date(pd).getTime();
      if (!isNaN(t)) candidateTimes.push(t);
    }
  }
  const comms = Array.isArray(relations?.communications) ? relations.communications : [];
  // Only fall back to communications dates for account age when contract_start is absent
  // (avoids treating pre-sales outreach emails as multi-year tenure for newly closed customers)
  if (!client.contract_start) {
    for (const c of comms) {
      if (c.date) {
        const t = new Date(c.date).getTime();
        if (!isNaN(t)) candidateTimes.push(t);
      }
    }
  }

  const validPastTimes = candidateTimes.filter(t => t <= nowMs);
  let accountAgeDays = 0;
  if (validPastTimes.length > 0) {
    accountAgeDays = Math.floor((nowMs - Math.min(...validPastTimes)) / 86400000);
  } else if (client.created_at) {
    const ct = new Date(client.created_at).getTime();
    if (!isNaN(ct)) accountAgeDays = Math.floor((nowMs - ct) / 86400000);
  }

  if (accountAgeDays > 180) return false;

  const hasNewStatus = renewalStatus === 'new account' || statusLower === 'new' || statusLower === 'onboarding';
  return hasNewStatus || (!['upcoming'].includes(renewalStatus) && accountAgeDays <= 120);
}

export function inferUsageCadence(client, projects = []) {
  if (client?.is_manually_locked && client?.usage_cadence) {
    return client.usage_cadence;
  }

  const isNewAccount = client?.renewal_status === 'New Account' || 
    (client?.status || '').toLowerCase() === 'new' ||
    (client?.status || '').toLowerCase() === 'onboarding';

  const isAnnual = (client?.license_type || '').toLowerCase().includes('annual') ||
    (client?.description || '').toLowerCase().includes('annual') ||
    (client?.overview || '').toLowerCase().includes('annual');

  if (isNewAccount) {
    if (client?.usage_cadence && client.usage_cadence !== 'Monthly') {
      return client.usage_cadence;
    }
    return isAnnual ? 'Annually' : 'Quarterly';
  }

  if (!projects || projects.length === 0) {
    if (client?.usage_cadence && client.usage_cadence !== 'Monthly') {
      return client.usage_cadence;
    }
    return isAnnual ? 'Annually' : 'Quarterly';
  }

  // Check project titles for explicit annual keywords
  const hasAnnualKeyword = projects.some(p => {
    const n = (p.name || '').toLowerCase();
    return n.includes('annual') || n.includes('yearly') || /202[2-6].*customer satisfaction/.test(n);
  });

  // Calculate gaps between actual survey dates (start_date)
  const dates = projects
    .map(p => p.start_date || (p.created_at && !p.created_at.includes('2026-06') ? p.created_at : null))
    .filter(Boolean)
    .map(d => new Date(d).getTime())
    .sort((a, b) => a - b);

  if (dates.length <= 1) {
    if (hasAnnualKeyword) return 'Annually';
    return client?.usage_cadence || 'Ad hoc';
  }

  let intervals = [];
  for (let i = 1; i < dates.length; i++) {
    const diffDays = Math.round((dates[i] - dates[i - 1]) / (1000 * 60 * 60 * 24));
    if (diffDays > 5) {
      intervals.push(diffDays);
    }
  }

  if (intervals.length === 0) {
    return hasAnnualKeyword ? 'Annually' : (client?.usage_cadence || 'Ad hoc');
  }

  const avgInterval = intervals.reduce((a, b) => a + b, 0) / intervals.length;

  if (avgInterval <= 45 && !hasAnnualKeyword) {
    return 'Monthly';
  } else if (avgInterval <= 120) {
    return 'Quarterly';
  } else if (avgInterval <= 220) {
    return 'Half-yearly';
  } else {
    return 'Annually';
  }
}

export function calculateHealthScore(client, relations = {}, customFormulas = null) {
  // If client is Churned or Inactive
  if (client.status === 'Churned' || client.status === 'Inactive') {
    const isChurned = client.status === 'Churned';
    return {
      'Health Score': 0,
      'Health Classification': 'Critical',
      'Usage Cadence': client.usage_cadence || 'Ad hoc',
      'Product Adoption': { score: 0, max: 40 },
      'Customer Engagement': { score: 0, max: 20 },
      'Support Experience': { score: 0, max: 15 },
      'Value Realization': { score: 0, max: 15 },
      'Commercial & Renewal Health': { score: 0, max: 10 },
      'Usage Health': 0,
      'Communication Health': 0,
      'Product Health': 0,
      'Engagement Health': 0,
      'Relationship Health': 0,
      'Renewal Health': 0,
      'Resolution Health': 0,
      'Risk Level': isChurned ? 'Churned' : 'CRITICAL',
      'Risk Override': isChurned ? 'ACCOUNT CHURNED' : 'ACCOUNT INACTIVE',
      'Trend': 'Declining',
      'Confidence': 'HIGH',
      'Data Completeness': 100,
      'Last Meaningful Activity': 'Account deactivated',
      'Next Expected Activity': 'None required',
      'Positive Signals': [],
      'Negative Signals': [isChurned ? 'Client contract has churned' : 'Client is currently inactive'],
      'Risk Signals': [isChurned ? 'Client contract has churned' : 'Client is currently inactive'],
      'Missing Information': [],
      'Recommended Actions': ['No proactive action needed. Account is archived.'],
      'Open Issues': 0,
      'Zero Usage This Month': true
    };
  }

  const now = new Date();
  const projects = Array.isArray(relations?.projects) ? relations.projects : [];
  const communications = Array.isArray(relations?.communications) ? relations.communications : [];
  const rawTickets = Array.isArray(relations?.tickets) ? relations.tickets : [];
  // Genuine customer support tickets only — payment, billing, and CPQ tickets are administrative financial transactions, never counted as support tickets or in support/value scoring
  const tickets = rawTickets.filter(t => {
    if (!t) return false;
    const type = (t.ticket_type || '').toLowerCase();
    const title = (t.title || '').toLowerCase();
    if (type === 'billing' || type === 'invoice' || type === 'payment') return false;
    if (title.startsWith('invoice') || title.includes('quote to invoice') || title.includes('cpq edit')) return false;
    return true;
  });
  const checkpoints = Array.isArray(relations?.checkpoints) ? relations.checkpoints : [];
  const checklists = Array.isArray(relations?.checklists) ? relations.checklists : [];
  const deals = Array.isArray(relations?.deals) ? relations.deals : [];
  const timelineEvents = Array.isArray(relations?.timeline_events) ? relations.timeline_events : [];
  const users = Array.isArray(relations?.users) ? relations.users : [];

  const isNewClient = isNewClientAccount(client, relations);
  const scoreEligibleChecklists = checklists.filter(item => item.include_in_score !== false);
  const completedScoreChecklists = scoreEligibleChecklists.filter(item => Boolean(item.is_completed));
  const checklistCompletionRatio = isNewClient && scoreEligibleChecklists.length > 0
    ? completedScoreChecklists.length / scoreEligibleChecklists.length
    : 0;
  const scoreEligibleCheckpoints = isNewClient
    ? checkpoints.filter(cp => cp.include_in_score !== false)
    : [];

  function daysSince(d) {
    if (!d) return 9999;
    const dateObj = typeof d === 'string' ? new Date(d) : d;
    if (isNaN(dateObj.getTime())) return 9999;
    const diffTime = now.getTime() - dateObj.getTime();
    if (diffTime < 0) return 9999; // Future dates have not elapsed yet
    return Math.floor(diffTime / (1000 * 60 * 60 * 24));
  }

  const positiveSignals = [];
  const negativeSignals = [];
  const missingInformation = [];
  const recommendedActions = [];
  const csmActions = [];
  const amActions = [];

  // Dynamically align QBR status & date from eligible completed checkpoints (New Clients only)
  let effectiveLastQbrDate = client.last_qbr_date;
  let effectiveQbrStatus = client.qbr_status;
  const completedQbrsFromCheckpoints = scoreEligibleCheckpoints.filter(cp => 
    (cp.type === 'QBR' || (cp.name || '').toLowerCase().includes('qbr')) &&
    (cp.status === 'Completed' || cp.deck_shared) &&
    (!cp.date || new Date(cp.date) <= now)
  );
  if (completedQbrsFromCheckpoints.length > 0) {
    for (const q of completedQbrsFromCheckpoints) {
      if (q.date && (!effectiveLastQbrDate || new Date(q.date) > new Date(effectiveLastQbrDate))) {
        effectiveLastQbrDate = q.date;
        effectiveQbrStatus = 'Done';
      }
    }
  }

  // Determine Cadence: use explicit client.usage_cadence if valid, or infer from actual survey projects
  let cadence = client.usage_cadence;
  const isNewAccount = client?.renewal_status === 'New Account' || 
    (client?.status || '').toLowerCase() === 'new' ||
    (client?.status || '').toLowerCase() === 'onboarding';
  const isAnnual = (client?.license_type || '').toLowerCase().includes('annual') ||
    (client?.description || '').toLowerCase().includes('annual') ||
    (client?.overview || '').toLowerCase().includes('annual');

  const isCadenceLockedOrManual = Boolean(client?.is_manually_locked || client?.last_manual_edit_at);
  if (isNewAccount && (!cadence || (cadence === 'Monthly' && !isCadenceLockedOrManual))) {
    cadence = isAnnual ? 'Annually' : 'Quarterly';
  } else if (!cadence || (cadence === 'Monthly' && !isCadenceLockedOrManual && projects.length > 0)) {
    const inferred = inferUsageCadence(client, projects);
    if (inferred && inferred !== cadence) {
      cadence = inferred;
    }
  }
  if (!cadence) cadence = 'Quarterly';
  const cadenceLabel = cadence === 'Annually' ? 'Annual' : cadence;
  const cadenceWindow = CADENCE_WINDOWS_DAYS[cadence] || 105;

  // Track Data Completeness
  let knownDataPoints = 0;
  const totalDataPoints = 12;

  // ==========================================
  // 1. PRODUCT ADOPTION (40 points max)
  // ==========================================
  let productAdoptionScore = 0;

  // 1a. Survey creation & active usage against expected usage cadence (15 pts)
  const isTestOrLibrarySurvey = (name) => {
    const n = (name || '').trim().toLowerCase();
    if (!n) return true;
    return /^(test(\s*\d*)?|test\s*survey\s*\d*|my question library|sample.*)$/.test(n) || /\s-\s*test$/i.test(n);
  };

  const productionProjects = projects.filter(p => !isTestOrLibrarySurvey(p.name));
  const evalProjects = productionProjects.length > 0 ? productionProjects : projects;
  const onlyTestProjects = projects.length > 0 && productionProjects.length === 0;

  let newestActivityDays = 9999;
  let newestActivityMs = -1;
  let newestActivityName = null;
  let newestCreationDays = 9999;
  let newestCreationMs = -1;
  let newestCreationName = null;

  for (const p of evalProjects) {
    // 1. Survey activity (responses / edits)
    if (p.last_response_date) {
      const respDays = daysSince(p.last_response_date);
      const respMs = new Date(p.last_response_date).getTime() || 0;
      const isCopied = /\s-\s*copied\b/i.test(p.name || '');
      const currCopied = /\s-\s*copied\b/i.test(newestActivityName || '');
      if (
        respDays < newestActivityDays ||
        (respDays === newestActivityDays && (respMs > newestActivityMs || (respMs === newestActivityMs && currCopied && !isCopied)))
      ) {
        newestActivityDays = respDays;
        newestActivityMs = respMs;
        newestActivityName = p.name;
      }
    }
    // 2. Survey creation (start_date)
    const creationDate = p.start_date || (p.created_at && !p.created_at.includes('2026-06') ? p.created_at : null);
    if (creationDate) {
      const createDays = daysSince(creationDate);
      const createMs = new Date(creationDate).getTime() || 0;
      if (createDays < newestCreationDays || (createDays === newestCreationDays && createMs > newestCreationMs)) {
        newestCreationDays = createDays;
        newestCreationMs = createMs;
        newestCreationName = p.name;
      }
    }
  }

  // Activity days is the freshest of active response or new survey creation
  // (Notice: p.updated_at is strictly EXCLUDED - it is an internal DB sync timestamp, never survey activity)
  const effectiveUsageDays = Math.min(newestActivityDays, newestCreationDays);
  const effectiveProjectName = newestActivityDays <= newestCreationDays ? newestActivityName : newestCreationName;
  const isRecentResponse = newestActivityDays <= newestCreationDays && newestActivityDays < 9000;

  let surveyCreationScore = 0;
  if (onlyTestProjects) {
    knownDataPoints++;
    surveyCreationScore = 1;
    negativeSignals.push('Recent survey activity limited to test/library templates rather than live studies');
    csmActions.push('Help client launch a live production survey study beyond test templates');
  } else if (projects.length > 0) {
    knownDataPoints++;
    if (effectiveUsageDays <= cadenceWindow) {
      surveyCreationScore = 15;
      if (isRecentResponse) {
        positiveSignals.push(`Survey activity on-track with ${cadenceLabel} cadence (${effectiveUsageDays}d ago)`);
      } else {
        positiveSignals.push(`Survey created within ${cadenceLabel} cadence window (${effectiveUsageDays}d ago)`);
      }
    } else if (effectiveUsageDays <= Math.round(cadenceWindow * 1.5)) {
      surveyCreationScore = 9;
      negativeSignals.push(`Survey activity slightly delayed (${effectiveUsageDays}d ago vs ${cadenceLabel} cadence)`);
      csmActions.push(`Check in on next survey cycle with primary contact`);
    } else if (effectiveUsageDays <= Math.round(cadenceWindow * 2.2)) {
      surveyCreationScore = 4;
      negativeSignals.push(`Survey creation overdue (${effectiveUsageDays}d ago vs expected ${cadenceLabel} cadence)`);
      csmActions.push(`Initiate survey design consultation to restart cadence`);
    } else {
      surveyCreationScore = 0;
      negativeSignals.push(`Severe survey creation lapse (${effectiveUsageDays < 9000 ? effectiveUsageDays + 'd ago' : 'No recent survey'})`);
      csmActions.push(`Schedule urgent cadence alignment meeting with CSM`);
      amActions.push(`Align with client leadership on platform adoption objectives and upcoming renewal roadmap`);
    }
  } else {
    missingInformation.push('No historical projects or surveys found on account');
    surveyCreationScore = 3; // Neutral onboarding assumption
  }
  productAdoptionScore += surveyCreationScore;

  // 1b. Survey launch activity (10 pts)
  // Strictly do NOT use response counts; exclude test/library templates and inactive surveys beyond expected cadence
  const publishedProjects = evalProjects.filter(p => {
    if (isTestOrLibrarySurvey(p.name)) return false;
    const st = (p.status || '').toLowerCase();
    const isPublished = st.includes('active') || st.includes('published');
    if (!isPublished) return false;
    const lastDate = p.last_response_date || p.start_date;
    if (lastDate && daysSince(lastDate) > Math.max(90, cadenceWindow)) {
      return false; // Dormant / completed historical survey beyond cadence window
    }
    return true;
  });

  let surveyLaunchScore = 0;
  let daysSinceLaunch = 9999;
  if (client.survey_last_launched_date) {
    daysSinceLaunch = daysSince(client.survey_last_launched_date);
  }

  if (publishedProjects.length > 0) {
    surveyLaunchScore = 10;
    const studyWord = publishedProjects.length === 1 ? 'recent live study' : 'recent live studies';
    positiveSignals.push(`Active published surveys currently live (${publishedProjects.length} ${studyWord})`);
  } else if (daysSinceLaunch <= cadenceWindow) {
    surveyLaunchScore = 8;
    positiveSignals.push(`Survey launched within current ${cadenceLabel} cadence window`);
  } else if (daysSinceLaunch <= cadenceWindow * 2) {
    surveyLaunchScore = 4;
    negativeSignals.push(`No active published surveys currently live`);
  } else {
    surveyLaunchScore = 0;
    negativeSignals.push(`No active surveys published or launched in recent cycles`);
  }
  productAdoptionScore += surveyLaunchScore;

  // 1c. Relevant license-aware feature & seat adoption (5 pts)
  let featureScore = 2;
  const featureInfo = extractVerifiedFeatures(client, relations);
  const { baselineFeatures, advancedFeatures, allFeatures, hasEnterpriseOrAddon } = featureInfo;
  const hasBi = Boolean(
    /\bBI\b|Text\s*AI/i.test(client.license_type || '') ||
    deals.some(d => /\bBI\b|Text\s*AI/i.test(d.name || '') || /\bBI\b|Text\s*AI/i.test(d.addon_type || '')) ||
    advancedFeatures.includes('BI Dashboard')
  );
  const licenseLabel = client.license_type || 'Standard License';

  if (hasEnterpriseOrAddon || advancedFeatures.length >= 3) {
    featureScore = 5;
    positiveSignals.push(`Verified advanced/add-on adoption active on ${licenseLabel} (${allFeatures.join(', ')})`);
    knownDataPoints++;
  } else if (advancedFeatures.length >= 1 || baselineFeatures.includes('Multi-User Collaboration')) {
    featureScore = 3.5;
    positiveSignals.push(`${licenseLabel} core adoption active (${allFeatures.join(', ')})`);
    knownDataPoints++;
  } else if (projects.length > 0) {
    featureScore = 2;
    positiveSignals.push(`Baseline survey usage on ${licenseLabel} (${allFeatures.join(', ')})`);
  } else {
    featureScore = 1;
    missingInformation.push('Platform feature adoption not yet documented');
  }
  // 60-day active user login threshold check
  const activeUsersIn60d = users.length > 0
    ? users.filter(u => u.status === 'Active' && (!u.last_contact_date || daysSince(u.last_contact_date) <= 60)).length
    : Number(client.active_users || 0);
  if (activeUsersIn60d === 0 && projects.length > 0) {
    featureScore = Math.max(0.5, featureScore - 1.5);
    negativeSignals.push('Zero users logged in within the last 60 days');
  } else if (activeUsersIn60d >= 1) {
    positiveSignals.push(`${activeUsersIn60d} active user${activeUsersIn60d === 1 ? '' : 's'} logged in within 60 days`);
  }
  productAdoptionScore += featureScore;

  // 1d. Active projects / workflows (5 pts)
  let activeProjectsScore = 0;
  if (publishedProjects.length >= 2) {
    activeProjectsScore = 5;
    positiveSignals.push(`Multiple concurrent projects active (${publishedProjects.length})`);
  } else if (publishedProjects.length === 1) {
    activeProjectsScore = 4;
  } else if (projects.length > 0) {
    activeProjectsScore = 1.5;
    negativeSignals.push('All existing surveys/projects are currently closed or inactive');
  } else {
    activeProjectsScore = 0;
  }
  productAdoptionScore += activeProjectsScore;

  // 1e. Product usage trend (5 pts)
  let trendScore = 3;
  const getProjectDate = (p) => p.last_response_date || p.start_date || (p.created_at && !p.created_at.includes('2026-06') ? p.created_at : null);
  const recentProjects = projects.filter(p => {
    const d = getProjectDate(p);
    return d && daysSince(d) <= cadenceWindow;
  }).length;
  const previousCycleProjects = projects.filter(p => {
    const d = getProjectDate(p);
    const ds = d ? daysSince(d) : 9999;
    return ds > cadenceWindow && ds <= cadenceWindow * 2;
  }).length;

  if (recentProjects > previousCycleProjects && recentProjects > 0) {
    trendScore = 5;
    positiveSignals.push('Survey activity trend is increasing vs prior period');
  } else if (recentProjects === previousCycleProjects && recentProjects > 0) {
    trendScore = 3.5;
  } else if (recentProjects === 0 && previousCycleProjects > 0) {
    trendScore = 1;
    negativeSignals.push('Survey activity has halted compared to prior period');
  } else if (recentProjects === 0 && previousCycleProjects === 0) {
    trendScore = 0.5;
  }
  productAdoptionScore += trendScore;
  // Balanced onboarding credit ONLY for genuinely new clients completing score-eligible checklist checks
  if (isNewClient && checklistCompletionRatio > 0 && productAdoptionScore < 32) {
    const onboardingRampCredit = Math.round(checklistCompletionRatio * 10 * 10) / 10;
    productAdoptionScore = Math.min(35, productAdoptionScore + onboardingRampCredit);
    positiveSignals.push(`New client onboarding checklist progress (${completedScoreChecklists.length}/${scoreEligibleChecklists.length} checks included in score)`);
  }
  productAdoptionScore = Math.min(40, Math.round(productAdoptionScore * 10) / 10);

  // ==========================================
  // 2. CUSTOMER ENGAGEMENT (20 points max)
  // HubSpot communication data integration
  // ==========================================
  let customerEngagementScore = 0;

  // 2a. Actual customer email replies & two-way interactions (5 pts)
  // Any @questionpro.com sender is QuestionPro (Us); any other domain is Client
  const isClientAuthoredComm = (c) => {
    if (!c) return false;
    if (c.type === 'Chat') return true;
    const raw = String(c.summary || '');
    // Exclude automated Out-of-Office / Auto-Reply / Bounce messages from counting as real client replies
    if (/\b(automatic reply|auto[\s-]?reply|out of office|undeliverable|delivery status notification|mailer-daemon)\b/i.test(raw)) {
      return false;
    }
    const fromMatch = raw.match(/From:\s*([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})/i);
    if (fromMatch) {
      return !/@questionpro\.com$/i.test(fromMatch[1]);
    }
    const txt = raw.toLowerCase();
    return (
      txt.includes('[inbound]') ||
      txt.includes('re:') ||
      txt.includes('reply') ||
      txt.includes('replied') ||
      txt.includes('confirmed') ||
      txt.includes('response') ||
      (client.main_contact_email && txt.includes(client.main_contact_email.toLowerCase())) ||
      (client.secondary_contact_email && txt.includes(client.secondary_contact_email.toLowerCase())) ||
      (client.main_contact_name && txt.includes(client.main_contact_name.toLowerCase()))
    );
  };
  // Scope inbound replies & sentiment to the active subscription term (contract_start .. renewal_date) when available
  const termStartMs = client.contract_start ? new Date(client.contract_start).getTime() : null;
  const termEndMs = client.renewal_date ? new Date(client.renewal_date).getTime() : null;
  const isWithinSubscriptionTerm = (dt) => {
    if (!dt) return false;
    const t = new Date(dt).getTime();
    if (isNaN(t)) return false;
    if (termStartMs && !isNaN(termStartMs) && t < termStartMs) return false;
    if (termEndMs && !isNaN(termEndMs) && t > termEndMs + 86400000) return false;
    return true;
  };
  const termCommunications = (termStartMs || termEndMs)
    ? communications.filter(c => isWithinSubscriptionTerm(c.date))
    : communications;

  const inboundEmails = termCommunications.filter(c => c.type === 'Chat' || (c.type === 'Email' && isClientAuthoredComm(c)));
  let newestInboundDays = 9999;
  for (const c of inboundEmails) {
    newestInboundDays = Math.min(newestInboundDays, daysSince(c.date));
  }

  let emailRepliesScore = 0;
  if (inboundEmails.length > 0) {
    knownDataPoints++;
    if (newestInboundDays <= cadenceWindow) {
      emailRepliesScore = 5;
      positiveSignals.push(`Customer actively replying to emails (last reply ${newestInboundDays}d ago)`);
    } else if (newestInboundDays <= Math.round(cadenceWindow * 2.2)) {
      emailRepliesScore = 3.5;
      positiveSignals.push(`Customer email replies within last 2 cycles (${newestInboundDays}d ago)`);
    } else if (newestInboundDays <= 180) {
      emailRepliesScore = 2.5;
      positiveSignals.push(`Customer communication on file within last 6 months (${newestInboundDays}d ago)`);
    } else {
      emailRepliesScore = 1;
      negativeSignals.push(`No customer email replies in >${newestInboundDays} days`);
      csmActions.push(`Pivot from mass emails to phone or direct executive check-in`);
      amActions.push(`Reach out to commercial sponsor to re-open stakeholder communication`);
    }
  } else {
    emailRepliesScore = 0;
    negativeSignals.push('Zero inbound email replies on file');
    csmActions.push('Confirm primary contact email deliverability and schedule direct sync');
    amActions.push('Verify secondary stakeholders and establish contact with department lead');
  }
  customerEngagementScore += emailRepliesScore;

  // 2b. Meetings attended (5 pts)
  // For established/old clients, only real logged HubSpot meetings & historical QBR records count (not manual checkpoint box checks).
  const commMeetings = communications.filter(c => c.type === 'Meeting');
  const milestoneMeetings = isNewClient
    ? scoreEligibleCheckpoints.filter(cp => (cp.status === 'Completed' || cp.deck_shared) && cp.date && new Date(cp.date) <= now)
    : [];
  let newestMeetingDays = 9999;
  for (const m of commMeetings) {
    newestMeetingDays = Math.min(newestMeetingDays, daysSince(m.date));
  }
  for (const cp of milestoneMeetings) {
    newestMeetingDays = Math.min(newestMeetingDays, daysSince(cp.date));
  }
  if (effectiveLastQbrDate) {
    newestMeetingDays = Math.min(newestMeetingDays, daysSince(effectiveLastQbrDate));
  }

  let meetingsScore = 0;
  if (commMeetings.length > 0 || milestoneMeetings.length > 0 || effectiveLastQbrDate) {
    knownDataPoints++;
    if (newestMeetingDays <= cadenceWindow) {
      meetingsScore = 5;
      positiveSignals.push(`Recent stakeholder meeting attended (${newestMeetingDays}d ago)`);
    } else if (newestMeetingDays <= 180) {
      meetingsScore = 3;
    } else {
      meetingsScore = 1;
      negativeSignals.push(`No meetings attended in >180 days (last meeting ${newestMeetingDays}d ago)`);
    }
  } else {
    meetingsScore = 0;
    negativeSignals.push('No stakeholder meetings logged on account');
  }
  customerEngagementScore += meetingsScore;

  // 2c. QBR / Business Reviews (4 pts)
  let qbrScore = 0;
  let qbrDays = daysSince(effectiveLastQbrDate);

  // Completed QBR checkpoints count toward health ONLY for new clients
  const completedQbrs = isNewClient
    ? scoreEligibleCheckpoints.filter(cp => 
        (cp.type === 'QBR' || (cp.name || '').toLowerCase().includes('qbr')) &&
        (cp.status === 'Completed' || cp.deck_shared) &&
        (!cp.date || new Date(cp.date) <= now)
      )
    : [];
  for (const q of completedQbrs) {
    if (q.date) {
      qbrDays = Math.min(qbrDays, daysSince(q.date));
    }
  }

  // Completed QBR meetings from communications
  const qbrMeetings = communications.filter(c => 
    (c.summary || '').toLowerCase().includes('qbr') || (c.summary || '').toLowerCase().includes('business review')
  );
  for (const q of qbrMeetings) {
    if (q.date) {
      qbrDays = Math.min(qbrDays, daysSince(q.date));
    }
  }

  // Upcoming scheduled QBR
  const scheduledQbrs = isNewClient
    ? scoreEligibleCheckpoints.filter(cp =>
        (cp.type === 'QBR' || (cp.name || '').toLowerCase().includes('qbr')) &&
        cp.status === 'Scheduled' &&
        new Date(cp.date) >= now
      )
    : [];
  const hasUpcomingQbr = scheduledQbrs.length > 0 || (client.next_qbr_date && new Date(client.next_qbr_date) >= now);

  if (qbrDays <= 120) {
    qbrScore = 4;
    positiveSignals.push(`Executive QBR held within last quarter (${qbrDays}d ago)`);
    knownDataPoints++;
  } else if (hasUpcomingQbr) {
    qbrScore = 3;
    positiveSignals.push('Upcoming QBR scheduled');
    knownDataPoints++;
  } else if (qbrDays <= 240) {
    qbrScore = 2;
  } else {
    qbrScore = 0;
    negativeSignals.push('No QBR or Business Review completed in >6 months');
    csmActions.push('Send formal QBR invitation with annual survey value summary');
    amActions.push('Partner with CSM to host Executive Business Review and review contract value');
  }
  customerEngagementScore += qbrScore;

  // 2d. Responses to important requests (3 pts)
  let responsesScore = 3;
  const pendingFollowups = communications.filter(c => c.follow_up_required && !c.follow_up_completed);
  if (pendingFollowups.length > 0) {
    responsesScore = 1;
    negativeSignals.push(`${pendingFollowups.length} pending action item(s) uncompleted`);
  } else {
    knownDataPoints++;
  }
  customerEngagementScore += responsesScore;

  // 2e. Training & Enablement (3 pts)
  // Training & onboarding checklist progress raises scores ONLY for new clients; established accounts stay balanced.
  let trainingScore = 0;
  const trainingComms = communications.filter(c => {
    const txt = (c.summary || '').toLowerCase();
    return txt.includes('training') || txt.includes('enablement') || txt.includes('workshop') || txt.includes('walkthrough');
  });

  const isEstablishedClient = !isNewClient || (client.renewal_status || '').toLowerCase() === 'renewed';

  const restartTrainingRequested = Boolean(client.restart_training_requested || client.training_required);

  if (restartTrainingRequested) {
    trainingScore = 1;
    negativeSignals.push('Refresher training requested by client');
    csmActions.push('Schedule product refresher enablement session with client stakeholders');
  } else if (trainingComms.length > 0) {
    trainingScore = 3;
    positiveSignals.push(`Product enablement completed (${trainingComms.length} session on record)`);
    knownDataPoints++;
  } else if (isEstablishedClient) {
    // Established clients already completed initial onboarding training
    trainingScore = 3;
    positiveSignals.push('Platform onboarding & training established');
    knownDataPoints++;
  } else {
    // Brand new clients: scale training & onboarding score proportionally from score-eligible checklist checks
    if (checklistCompletionRatio > 0) {
      trainingScore = Math.min(3, Math.round((1 + checklistCompletionRatio * 2) * 10) / 10);
      knownDataPoints++;
    } else {
      trainingScore = 1;
      missingInformation.push('New client onboarding training pending scheduling');
      csmActions.push('Schedule initial platform onboarding & enablement session');
    }
  }
  customerEngagementScore += trainingScore;
  customerEngagementScore = Math.min(20, Math.round(customerEngagementScore * 10) / 10);

  // ==========================================
  // 3. SUPPORT EXPERIENCE (15 points max)
  // ==========================================
  let supportExperienceScore = 0;

  // 3a. No unresolved critical / high-priority tickets (5 pts)
  const openCriticalTickets = tickets.filter(t => 
    ['critical', 'high'].includes((t.priority || '').toLowerCase()) &&
    !['resolved', 'closed'].includes((t.status || '').toLowerCase())
  );
  let unresolvedCritScore = 0;
  if (openCriticalTickets.length === 0) {
    unresolvedCritScore = 5;
    positiveSignals.push('Zero unresolved critical or high-priority support tickets');
    knownDataPoints++;
  } else if (openCriticalTickets.length === 1) {
    unresolvedCritScore = 1.5;
    negativeSignals.push(`1 unresolved high-priority ticket open (#${openCriticalTickets[0].id}: ${openCriticalTickets[0].title})`);
    csmActions.push(`Coordinate immediate escalation on Ticket #${openCriticalTickets[0].id}`);
    amActions.push(`Brief client sponsor on engineering resolution SLA to protect account health`);
  } else {
    unresolvedCritScore = 0;
    negativeSignals.push(`${openCriticalTickets.length} unresolved critical support tickets open`);
    csmActions.push('Initiate daily support sync until critical blockers are resolved');
    amActions.push('Convene executive resolution sync with client stakeholder');
  }
  supportExperienceScore += unresolvedCritScore;

  // 3b. SLA compliance (4 pts)
  const allBugs = tickets.filter(t => (t.ticket_type || '').toLowerCase() === 'bug');
  let slaScore = 4;
  if (openCriticalTickets.length > 0) {
    slaScore = 1.5;
  } else if (allBugs.some(b => daysSince(b.created_at) > 30 && !['resolved', 'closed'].includes((b.status || '').toLowerCase()))) {
    slaScore = 2;
    negativeSignals.push('Support ticket aged over 30 days awaiting resolution');
  } else {
    knownDataPoints++;
  }
  supportExperienceScore += slaScore;

  // 3c. No recurring technical issues (3 pts)
  let recurringScore = 3;
  if (allBugs.length >= 4) {
    recurringScore = 0;
    negativeSignals.push(`Recurring technical bugs reported (${allBugs.length} bugs)`);
  } else if (allBugs.length >= 2) {
    recurringScore = 1.5;
  } else {
    knownDataPoints++;
  }
  supportExperienceScore += recurringScore;

  // 3d. Positive support & activity log sentiment (3 pts)
  let feedbackScore = 2.5;
  const computeCommsSentiment = (commsList) => {
    const recent = commsList.filter(c => !isMarketingOrBoilerplateComm(c)).slice(0, 12);
    if (recent.length === 0) return null;
    let score = 60;
    const posRe = /\b(thank|thanks|great|helpful|resolved|approved|happy|excited|renew|upgrade|working well|appreciate|awesome|smooth)\b/i;
    const negRe = /\b(escalat|frustrat|unhappy|cancel|churn|delay|broken|urgent|bug|issue|down|blocker|disappoint|complaint|slow|failed)\b/i;
    for (const c of recent) {
      const txt = `${c.summary || ''} ${c.ai_summary || ''}`;
      const weight = isClientAuthoredComm(c) ? 1.5 : 1;
      if (posRe.test(txt)) score += Math.round(7 * weight);
      if (negRe.test(txt)) score -= Math.round(12 * weight);
    }
    return Math.max(0, Math.min(100, Math.round(score)));
  };
  const commsSentiment = computeCommsSentiment(termCommunications);
  const rawDbSentiment = client.sentiment_score != null && client.sentiment_score !== 0 ? client.sentiment_score : null;
  const sentiment = commsSentiment != null && rawDbSentiment != null
    ? Math.round((rawDbSentiment + commsSentiment) / 2)
    : (commsSentiment ?? rawDbSentiment ?? 50);
  if (sentiment >= 70) {
    feedbackScore = 3;
    positiveSignals.push(`Positive activity log & support sentiment (${sentiment}/100)`);
    knownDataPoints++;
  } else if (sentiment <= 35) {
    feedbackScore = 0.5;
    negativeSignals.push(`Negative sentiment detected in activity logs/support (${sentiment}/100)`);
  } else {
    feedbackScore = 2;
  }
  supportExperienceScore += feedbackScore;
  supportExperienceScore = Math.min(15, Math.round(supportExperienceScore * 10) / 10);

  // ==========================================
  // 4. VALUE REALIZATION (15 points max)
  // ==========================================
  let valueRealizationScore = 0;

  // 4a. Primary use case actively supported (4 pts)
  let useCaseScore = 2;
  if (client.product_use_case && client.product_use_case !== 'Unknown') {
    useCaseScore = publishedProjects.length > 0 ? 4 : 2.5;
    positiveSignals.push(`Primary use case documented: ${client.product_use_case}`);
    knownDataPoints++;
  } else {
    missingInformation.push('Primary use case not yet formally documented in account profile');
  }
  valueRealizationScore += useCaseScore;

  // 4b. Customer achieves documented objectives (4 pts)
  // Operational/milestone check-box boosts apply ONLY to new clients so established accounts stay balanced.
  let objectivesScore = 2.5;
  const completedCheckpoints = isNewClient
    ? scoreEligibleCheckpoints.filter(c => c.status === 'Completed' || c.deck_shared)
    : [];
  const hasRealPastQbr = qbrMeetings.length > 0 || (client.last_qbr_date && daysSince(client.last_qbr_date) <= 180);

  if (isNewClient) {
    if (completedCheckpoints.length >= 1 || checklistCompletionRatio >= 0.5) {
      objectivesScore = 4;
      positiveSignals.push(`New client onboarding milestones achieved (${completedCheckpoints.length > 0 ? `${completedCheckpoints.length} checkpoint(s)` : `${completedScoreChecklists.length} checklist checks`})`);
      knownDataPoints++;
    } else if (checklistCompletionRatio > 0) {
      objectivesScore = Math.round((1.5 + checklistCompletionRatio * 2.5) * 10) / 10;
      knownDataPoints++;
    } else {
      objectivesScore = 1.5;
    }
  } else if (hasRealPastQbr) {
    objectivesScore = 4;
    positiveSignals.push('Executive QBR & business objectives reviewed');
    knownDataPoints++;
  } else {
    objectivesScore = 2.5;
  }
  valueRealizationScore += objectivesScore;

  // 4c. Regular use of reports and analytics (3 pts)
  let reportsScore = 1.5;
  const reportComms = communications.filter(c => {
    if (isMarketingOrBoilerplateComm(c)) return false;
    const s = (c.summary || '').toLowerCase();
    return /\b(report|reports|reporting|analytics|dashboard|export|exports|bi)\b/.test(s);
  });
  if (hasBi || reportComms.length >= 1 || projects.length >= 3) {
    reportsScore = 3;
    positiveSignals.push('Active reporting workflows & analytics usage');
    knownDataPoints++;
  } else {
    reportsScore = 2;
  }
  valueRealizationScore += reportsScore;

  // 4d. Customer-confirmed product value (4 pts)
  let confirmedValueScore = 2.5;
  const qbrConfirmedForValue = isNewClient ? (effectiveQbrStatus === 'Done' || client.qbr_status === 'Done') : (qbrMeetings.length > 0 || client.qbr_status === 'Done');
  if (client.renewal_status === 'Renewed' || sentiment >= 70 || qbrConfirmedForValue) {
    confirmedValueScore = 4;
    positiveSignals.push('Customer confirmed satisfaction & positive value realization');
    knownDataPoints++;
  } else if (client.renewal_status === 'Likely to Renew') {
    confirmedValueScore = 3.5;
  } else if (client.status === 'At Risk') {
    confirmedValueScore = 1;
    negativeSignals.push('Value realization at risk due to lack of active stakeholder engagement');
  }
  valueRealizationScore += confirmedValueScore;
  if (onlyTestProjects || (projects.length > 0 && effectiveUsageDays > Math.max(120, Math.round(cadenceWindow * 1.1)))) {
    valueRealizationScore = Math.min(valueRealizationScore, 4);
    negativeSignals.push(onlyTestProjects ? 'Value realization unconfirmed: Only test templates created recently' : `Value realization stalled: No live survey activity within ${cadence.toLowerCase()} cadence`);
  }
  valueRealizationScore = Math.min(15, Math.round(valueRealizationScore * 10) / 10);

  // ==========================================
  // 5. COMMERCIAL & RENEWAL HEALTH (10 points max)
  // ==========================================
  let commercialHealthScore = 0;

  // 5a. No explicit cancellation/non-renewal intent (4 pts)
  let noCancellationScore = 4;
  const renewalStatus = (client.renewal_status || '').toLowerCase();
  const cancelIntentRe = /\b(cancel contract|cancel subscription|cancel account|request cancellation|not renewing|not be renewing|won't renew|will not renew|can\s*not pay|cannot pay|unable to pay|not using the software|not going to use|won't be using|stop using|discontinue|terminate contract|offboard|switching to (?:qualtrics|surveymonkey|medallia|typeform|alchemer))\b/i;
  const cancelEvidenceComm = communications.find(c => {
    const raw = `${c.summary || ''} ${c.ai_summary || ''}`
      .replace(/\b(cancel(?:led|ing)?\s+(?:the\s+)?(?:meeting|call|session|webinar|demo|invite|invoice|qbr)|do not cancel|not cancel)\b/gi, ' ');
    return cancelIntentRe.test(raw);
  });
  const hasCancellationIntent = 
    Boolean(client.explicit_cancellation_intent) ||
    Boolean(cancelEvidenceComm) ||
    renewalStatus.includes('cancel') ||
    renewalStatus.includes('churn') ||
    client.status === 'Churned';

  const daysUntilRenewal = client.renewal_date ? Math.round((new Date(client.renewal_date).getTime() - now.getTime()) / (1000 * 60 * 60 * 24)) : 999;
  const isOverdueRenewal = client.renewal_date && daysUntilRenewal < 0 && !['renewed', 'upgraded'].includes(renewalStatus);

  if (hasCancellationIntent) {
    noCancellationScore = 0;
    const cancelDateStr = cancelEvidenceComm?.date ? formatHealthDate(cancelEvidenceComm.date) : '';
    const reasonText = cancelEvidenceComm
      ? `Non-renewal / churn signal in ${cancelEvidenceComm.type || 'Activity Log'}${cancelDateStr ? ` (${cancelDateStr})` : ''}`
      : `Explicit non-renewal/cancellation intent flagged (${client.renewal_status || client.status})`;
    negativeSignals.push(reasonText);
  } else if (isOverdueRenewal) {
    noCancellationScore = 1;
  } else {
    knownDataPoints++;
  }
  commercialHealthScore += noCancellationScore;

  // 5b. Positive renewal progress (3 pts)
  let renewalProgressScore = 1;
  if (['renewed', 'upgraded'].includes(renewalStatus)) {
    renewalProgressScore = 3;
    positiveSignals.push('Contract renewal successfully secured');
    knownDataPoints++;
  } else if (isOverdueRenewal) {
    renewalProgressScore = 0;
    negativeSignals.push('Contract renewal is past due / expired without signed extension');
  } else if (['likely to renew', 'active'].includes(renewalStatus)) {
    renewalProgressScore = 2.5;
    knownDataPoints++;
  } else if (renewalStatus.includes('upcoming')) {
    renewalProgressScore = 2;
  } else if (hasCancellationIntent) {
    renewalProgressScore = 0;
  }
  commercialHealthScore += renewalProgressScore;

  // 5c. No known budget / procurement risk (2 pts)
  let budgetScore = 2;
  const budgetRiskComms = communications.filter(c => {
    const s = (c.summary || '').toLowerCase();
    return s.includes('budget cut') || s.includes('pricing objection') || s.includes('procurement freeze') || s.includes('too expensive');
  });
  if (budgetRiskComms.length > 0) {
    budgetScore = 0;
    negativeSignals.push('Known budget or procurement objection raised by client');
  } else if (isOverdueRenewal) {
    budgetScore = 0.5;
  } else {
    knownDataPoints++;
  }
  commercialHealthScore += budgetScore;

  // 5d. Expansion opportunity or stable contract (1 pt)
  let expansionScore = 0.5;
  const hasExpansion = (client.addon_revenue > 0) || (client.project_revenue > 0) || deals.some(d => d.outcome === 'Won');
  if (hasExpansion) {
    expansionScore = 1;
    positiveSignals.push('Active commercial expansion: addon/services deal on file');
    knownDataPoints++;
  } else if (isOverdueRenewal) {
    expansionScore = 0;
  }
  commercialHealthScore += expansionScore;
  const cadenceDormantThreshold = Math.max(120, cadenceWindow);
  if (isOverdueRenewal && effectiveUsageDays > cadenceDormantThreshold) {
    commercialHealthScore = Math.min(commercialHealthScore, 1.5);
  }
  commercialHealthScore = Math.min(10, Math.round(commercialHealthScore * 10) / 10);

  // AM & CSM Commercial & Renewal Action Determination
  if (isOverdueRenewal) {
    amActions.push('Urgent: Contract renewal expired. Contact account executive and procurement immediately.');
    csmActions.push('Urgent intervention: Survey usage lapsed and renewal overdue; arrange immediate leadership check-in');
  } else if (hasCancellationIntent) {
    amActions.push('Execute commercial retention intervention: review contract terms and tier restructuring options');
    csmActions.push('Deliver quick-win platform value showcase to demonstrate immediate ROI before contract end');
  } else if (budgetRiskComms.length > 0) {
    amActions.push('Address pricing/procurement constraints with tailored payment schedule or multi-year terms');
  } else if (renewalStatus.includes('upcoming') || (client.renewal_date && daysUntilRenewal >= 0 && daysUntilRenewal <= 90)) {
    amActions.push('Initiate contract renewal discussions and review QuestionPro BI / Audience add-on options');
  } else if (hasExpansion || publishedProjects.length >= 2) {
    amActions.push('Explore commercial expansion: present QuestionPro BI executive dashboards or pre-screened Audience sample');
    csmActions.push('Introduce new feature updates from recent releases to drive wider cross-departmental adoption');
  }

  // Ensure clean fallbacks for both roles
  if (csmActions.length === 0) {
    csmActions.push(`Maintain regular ${cadence.toLowerCase()} cadence and monitor upcoming survey launches`);
  }
  if (amActions.length === 0) {
    amActions.push(`Monitor contract terms and prepare commercial renewal timeline`);
  }

  // ==========================================
  // COMPOSITE HEALTH SCORE (0-100) + FORMULA ENGINE
  // ==========================================
  const formulaMap = customFormulas || getActiveFormulasSync() || getDefaultFormulaMap();
  const wonDealsAcv = deals
    .filter(d => d.outcome === 'Won')
    .reduce((sum, d) => sum + parseFloat(d.amount || 0), 0);
  const licensedUsersCount = Number(client.licensed_users || 0);
  const activeUsersCount = Number(client.active_users || 0);
  const utilizationPct = licensedUsersCount > 0 ? Math.round((activeUsersCount / licensedUsersCount) * 100) : 0;

  const clientFormulaVars = {
    product_adoption: Math.round(productAdoptionScore * 10) / 10,
    customer_engagement: Math.round(customerEngagementScore * 10) / 10,
    support_experience: Math.round(supportExperienceScore * 10) / 10,
    value_realization: Math.round(valueRealizationScore * 10) / 10,
    commercial_renewal: Math.round(commercialHealthScore * 10) / 10,
    adoption_pct: Math.round((productAdoptionScore / 40) * 100),
    engagement_pct: Math.round((customerEngagementScore / 20) * 100),
    support_pct: Math.round((supportExperienceScore / 15) * 100),
    value_pct: Math.round((valueRealizationScore / 15) * 100),
    commercial_pct: Math.round((commercialHealthScore / 10) * 100),
    active_users: activeUsersCount,
    licensed_users: licensedUsersCount,
    utilization_pct: utilizationPct,
    active_projects_count: publishedProjects.length,
    open_critical_tickets: openCriticalTickets.length,
    total_bugs_count: allBugs.length,
    days_since_last_contact: newestInboundDays,
    days_since_last_survey: effectiveUsageDays,
    days_until_renewal: daysUntilRenewal,
    sentiment_score: Number(sentiment || 0),
    checklist_completion_pct: Math.round(checklistCompletionRatio * 100),
    is_new_client: isNewClient ? 1 : 0,
    cadence_window_days: cadenceWindow,
    contract_value: parseFloat(client.contract_value || 0),
    won_deals_acv: wonDealsAcv,
    addon_revenue: parseFloat(client.addon_revenue || 0),
    project_revenue: parseFloat(client.project_revenue || 0)
  };

  const defaultComposite = productAdoptionScore + customerEngagementScore + supportExperienceScore + valueRealizationScore + commercialHealthScore;
  const activeHealthExpr = formulaMap.health_score || getDefaultFormulaMap().health_score;
  const evaluatedComposite = evaluateFormula(activeHealthExpr, clientFormulaVars, defaultComposite);
  const rawComposite = Number.isFinite(evaluatedComposite) ? evaluatedComposite : defaultComposite;
  let finalScore = Math.round(Math.max(0, Math.min(100, rawComposite)));

  // Real-world enterprise health calibration (cadence-aware & sync-aware):
  // 1. Overdue/expired renewal paired with zero/dormant real survey usage (>max(120d, cadence)) -> strictly Critical (<40)
  // 2. Active synced accounts dormant far beyond their expected cadence (>max(1.4x cadence, 210d)) and unengaged (>max(150d, cadence)) -> Critical (<40)
  // 3. Accounts with 0 synced projects and a future/renewed contract stay in Needs Attention / At Risk rather than false "expired contract" Critical
  const isOverdueDormant = isOverdueRenewal && (projects.length === 0 || effectiveUsageDays > cadenceDormantThreshold);
  const isGenuineLongDormancy = projects.length > 0 && effectiveUsageDays > Math.max(Math.round(cadenceWindow * 1.4), 210) && newestInboundDays > Math.max(150, cadenceWindow);
  const isStaleCadenceLapse = projects.length > 0 && effectiveUsageDays > Math.max(Math.round(cadenceWindow * 1.8), 240);

  if (isOverdueDormant) {
    finalScore = Math.min(finalScore, 34); // strictly RED / Critical
    const dormantDesc = cadenceDormantThreshold > 120
      ? `0 live survey activity beyond ${cadence.toLowerCase()} cadence (${effectiveUsageDays}d)`
      : '0 live survey activity in >4 months';
    negativeSignals.unshift(`Severe account dormancy: ${dormantDesc} with expired/at-risk contract`);
  } else if (isGenuineLongDormancy || isStaleCadenceLapse) {
    finalScore = Math.min(finalScore, 38);
    negativeSignals.unshift(`Severe account dormancy: No active survey projects beyond ${cadence.toLowerCase()} cadence (${effectiveUsageDays}d ago)`);
  } else if (isOverdueRenewal) {
    finalScore = Math.min(finalScore, 48);
  }

  // Reconcile 5 pillars cleanly to match finalScore whenever a cap applied (unless manual score lock overrides)
  const isManualScoreActive = Boolean(client.is_manually_locked && client.manual_health_score != null);
  if (!isManualScoreActive && finalScore < rawComposite && rawComposite > 0) {
    const ratio = finalScore / rawComposite;
    productAdoptionScore = Math.round(productAdoptionScore * ratio * 10) / 10;
    customerEngagementScore = Math.round(customerEngagementScore * ratio * 10) / 10;
    supportExperienceScore = Math.round(supportExperienceScore * ratio * 10) / 10;
    valueRealizationScore = Math.round(valueRealizationScore * ratio * 10) / 10;
    commercialHealthScore = Math.max(0, Math.round((finalScore - (productAdoptionScore + customerEngagementScore + supportExperienceScore + valueRealizationScore)) * 10) / 10);
  }

  // Manual Lock Override (if user manually set in UI)
  if (isManualScoreActive) {
    finalScore = client.manual_health_score;
  }

  // ==========================================
  // HEALTH CLASSIFICATION (Configurable Thresholds)
  // ==========================================
  const healthyMin = Math.max(1, Math.min(100, Math.round(evaluateFormula(formulaMap.healthy_min_score || '60', clientFormulaVars, 60))));
  const atRiskMin = Math.max(0, Math.min(healthyMin - 1, Math.round(evaluateFormula(formulaMap.at_risk_min_score || '40', clientFormulaVars, 40))));

  let classification = 'Healthy';
  if (finalScore >= healthyMin) {
    classification = 'Healthy';
  } else if (finalScore >= atRiskMin) {
    classification = 'At Risk';
  } else {
    classification = 'Critical';
  }

  // Risk Level (for backward compatibility)
  let riskLevel = 'LOW';
  if (classification === 'Critical') riskLevel = 'CRITICAL';
  else if (classification === 'At Risk') riskLevel = 'HIGH';
  else riskLevel = 'LOW';

  // Detect clients that moved to UX license via Activity Logs so survey dormancy is excluded
  const movedUxRe = /\b(moved to ux|ux license|ux platform|migrated to ux|switched to ux)\b/i;
  const isMovedToUx = !['Churned', 'Inactive'].includes(client.status) && (
    communications.some(c => movedUxRe.test(`${c.summary || ''} ${c.ai_summary || ''}`)) ||
    /ux\s*(license|platform|edition)/i.test(client.license_type || '')
  );

  // ==========================================
  // RISK OVERRIDES (Explicit intent / Critical Blocker)
  // Preserve underlying score while flagging override separately
  // ==========================================
  let riskOverride = null;
  if (isMovedToUx) {
    finalScore = Math.max(80, Math.min(100, Math.round(finalScore)));
    classification = 'Moved to UX';
    riskLevel = 'LOW';
    riskOverride = 'MOVED TO UX LICENSE';
    for (let i = negativeSignals.length - 1; i >= 0; i--) {
      if (/dormancy|survey creation|no active survey|closed or inactive|value realization stalled/i.test(negativeSignals[i])) {
        negativeSignals.splice(i, 1);
      }
    }
    positiveSignals.unshift('Client moved to UX License — core survey dormancy excluded from negative scoring');
  } else if (hasCancellationIntent) {
    finalScore = Math.min(finalScore, 35);
    classification = 'Critical';
    riskOverride = 'CANCELLATION INTENT (CRITICAL)';
    riskLevel = 'CRITICAL';
  } else if (isOverdueDormant) {
    riskOverride = 'SEVERE DORMANCY & EXPIRED CONTRACT (CRITICAL)';
    riskLevel = 'CRITICAL';
  } else if (openCriticalTickets.length >= 2) {
    riskOverride = 'MULTIPLE CRITICAL TICKETS OPEN (AT RISK)';
    riskLevel = 'HIGH';
  } else if (client.is_manually_locked && client.manual_risk_override) {
    riskOverride = `MANUAL OVERRIDE: ${client.manual_risk_override.toUpperCase()}`;
    riskLevel = client.manual_risk_override.toUpperCase();
  }

  // Data Completeness & Confidence
  const completenessPct = Math.min(100, Math.round((knownDataPoints / totalDataPoints) * 100));
  const confidence = completenessPct >= 75 && newestInboundDays <= 90 ? 'HIGH' : (completenessPct >= 50 ? 'MEDIUM' : 'LOW');

  // Score Trend
  let trend = 'Stable';
  if (client.previous_health_score != null) {
    const diff = finalScore - client.previous_health_score;
    if (diff >= 5) trend = 'Improving';
    else if (diff <= -5) trend = 'Declining';
  }

  // Last Meaningful Activity
  let lastActivityStr = 'Awaiting telemetry sync';
  if (newestInboundDays < 9000 && newestInboundDays <= effectiveUsageDays) {
    lastActivityStr = `Customer email reply (${newestInboundDays}d ago)`;
  } else if (effectiveUsageDays < 9000) {
    if (isRecentResponse) {
      lastActivityStr = `Survey response activity: "${effectiveProjectName || 'Study'}" (${effectiveUsageDays}d ago)`;
    } else {
      lastActivityStr = `Survey created: "${effectiveProjectName || 'Study'}" (${effectiveUsageDays}d ago)`;
    }
  } else if (newestMeetingDays < 9000) {
    lastActivityStr = `Meeting attended (${newestMeetingDays}d ago)`;
  } else if (communications.length > 0 && communications[0]?.date) {
    const commDays = daysSince(communications[0].date);
    if (commDays < 9000) {
      lastActivityStr = `HubSpot ${communications[0].type || 'activity'} logged (${commDays}d ago)`;
    }
  } else if (client.last_checkin_date) {
    const chkDays = daysSince(client.last_checkin_date);
    if (chkDays < 9000) lastActivityStr = `CSM check-in logged (${chkDays}d ago)`;
  }

  // Format dates strictly as DD Month YYYY
  function formatHealthDate(val) {
    if (!val) return '';
    const d = new Date(val);
    if (isNaN(d.getTime())) return String(val);
    const day = String(d.getDate()).padStart(2, '0');
    const monthNames = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December'
    ];
    return `${day} ${monthNames[d.getMonth()]} ${d.getFullYear()}`;
  }

  // Next Expected Activity based on cadence
  let nextExpectedStr = `New survey within expected ${cadence} cadence`;
  if (client.next_qbr_date) {
    nextExpectedStr = `QBR scheduled for ${formatHealthDate(client.next_qbr_date)}`;
  } else if (classification === 'Critical' || classification === 'At Risk') {
    nextExpectedStr = 'Urgent CSM check-in & stakeholder cadence alignment';
  }

  // Zero Usage This Month check
  const zeroUsageThisMonth = publishedProjects.length === 0 && effectiveUsageDays > 30;

  return {
    'Health Score': finalScore,
    'Health Classification': classification,
    'Usage Cadence': cadence,
    'Product Adoption': {
      score: productAdoptionScore,
      max: 40,
      survey_creation: surveyCreationScore,
      survey_launch: surveyLaunchScore,
      feature_adoption: featureScore,
      active_projects: activeProjectsScore,
      usage_trend: trendScore
    },
    'Customer Engagement': {
      score: customerEngagementScore,
      max: 20,
      email_replies: emailRepliesScore,
      meetings: meetingsScore,
      qbr: qbrScore,
      responses: responsesScore,
      training: trainingScore,
      inbound_replies_count: inboundEmails.length,
      meetings_count: commMeetings.length + milestoneMeetings.length
    },
    'Support Experience': {
      score: supportExperienceScore,
      max: 15,
      unresolved_critical: unresolvedCritScore,
      sla_compliance: slaScore,
      recurring_issues: recurringScore,
      positive_feedback: feedbackScore,
      open_critical_tickets: openCriticalTickets.length,
      total_bugs: allBugs.length
    },
    'Value Realization': {
      score: valueRealizationScore,
      max: 15,
      primary_use_case: useCaseScore,
      documented_objectives: objectivesScore,
      reports_analytics: reportsScore,
      confirmed_value: confirmedValueScore,
      use_case_name: client.product_use_case || 'Unknown'
    },
    'Commercial & Renewal Health': {
      score: commercialHealthScore,
      max: 10,
      no_cancellation_intent: noCancellationScore,
      renewal_progress: renewalProgressScore,
      budget_procurement_risk: budgetScore,
      expansion_opportunity: expansionScore
    },
    // Compatibility fields
    'Usage Health': Math.round((productAdoptionScore / 40) * 100),
    'Communication Health': Math.round((customerEngagementScore / 20) * 100),
    'Product Health': Math.round((productAdoptionScore / 40) * 100),
    'Engagement Health': Math.round((customerEngagementScore / 20) * 100),
    'Relationship Health': Math.round((customerEngagementScore / 20) * 100),
    'Renewal Health': Math.round((commercialHealthScore / 10) * 100),
    'Resolution Health': Math.round((supportExperienceScore / 15) * 100),
    'Survey Health': Math.round((surveyLaunchScore / 10) * 100),
    'Chat Health': Math.round((emailRepliesScore / 5) * 100),
    'Invoice Health': 100,
    'Risk Level': riskLevel,
    'Risk Override': riskOverride,
    'Trend': trend,
    'Confidence': confidence,
    'Data Completeness': completenessPct,
    'Last Meaningful Activity': lastActivityStr,
    'Next Expected Activity': nextExpectedStr,
    'Positive Signals': Array.from(new Set(positiveSignals)),
    'Negative Signals': Array.from(new Set(negativeSignals)),
    'Risk Signals': Array.from(new Set(negativeSignals)),
    'Missing Information': Array.from(new Set(missingInformation)),
    'Recommended Actions': Array.from(new Set([...csmActions, ...amActions, ...recommendedActions])),
    'csm_actions': Array.from(new Set(csmActions)),
    'am_actions': Array.from(new Set(amActions)),
    'csmActions': Array.from(new Set(csmActions)),
    'amActions': Array.from(new Set(amActions)),
    'Open Issues': openCriticalTickets.length,
    'Zero Usage This Month': zeroUsageThisMonth,
    'Is New Client': isNewClient,
    'Checklist Score Included': isNewClient && scoreEligibleChecklists.length > 0,
    'is_spark_score': isMovedToUx,
    'moved_license_label': isMovedToUx ? 'Moved to UX' : null,
    'Formula Variables': clientFormulaVars
  };
}
