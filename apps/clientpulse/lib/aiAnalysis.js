import db from './db.js';
import { computeConsistentClientHealth } from './clientHealthSync.js';
import { getActiveFormulas, getActiveFormulasSync } from './formulaStore.js';
import { inferProductUseCase, synthesizeAiSummary, extractVerifiedFeatures } from './clientInsights.js';
import { generateWithAi, formatAiHtmlParagraphs } from './ai.js';

function cleanTitle(title) {
  if (!title) return 'Unknown Issue';
  let t = title.replace(/\[.*?\]/g, '');
  t = t.replace(/\{.*?\}/g, '');
  t = t.replace(/\|.*/g, '');
  t = t.replace(/\sby\s.*/g, '');
  t = t.replace(/^[A-Z0-9/]+\s*-\s*/, '');
  return t.replace(/^[\s:-]+|[\s:-]+$/g, '').trim();
}

function getMeaningfulTitles(tickets) {
  const meaningful = [];
  const seen = new Set();
  const ignored = new Set(['chat', 'support ticket', 'inquiry', 'issue', 'bug', 'unknown issue', 'questionpro', 'question pro']);
  for (const b of tickets) {
    const t = cleanTitle(b.title);
    const tLower = t.toLowerCase();
    if (tLower && !seen.has(tLower) && !ignored.has(tLower)) {
      meaningful.push(t);
      seen.add(tLower);
    }
  }
  return meaningful;
}

/**
 * Enterprise Rule-Based and Semantic AI Health Analysis Engine
 * Evaluates tickets, communications, usage, and engagement to generate
 * actionable churn risk insights, pain points, and feature adoption.
 */
export async function runAiAnalysis(clientId) {
  const client = await db.get('SELECT * FROM clients WHERE id = ?', [clientId]);
  if (!client) {
    throw new Error('Client not found');
  }

  const projects = await db.query('SELECT * FROM projects WHERE client_id = ? ORDER BY created_at DESC', [clientId]);
  const communications = await db.query('SELECT * FROM communications WHERE client_id = ? ORDER BY date DESC', [clientId]);
  const rawTickets = await db.query('SELECT * FROM tickets WHERE client_id = ? ORDER BY created_at DESC', [clientId]);
  const tickets = rawTickets.filter(t => {
    if (!t) return false;
    const type = (t.ticket_type || '').toLowerCase();
    const title = (t.title || '').toLowerCase();
    if (['billing', 'invoice', 'payment', 'meeting'].includes(type)) return false;
    if (title.startsWith('invoice') || title.includes('quote to invoice') || title.includes('cpq edit')) return false;
    return true;
  });
  const checkpoints = await db.query('SELECT * FROM checkpoints WHERE client_id = ? ORDER BY date ASC', [clientId]);
  const checklists = await db.query('SELECT * FROM client_checklists WHERE client_id = ? ORDER BY order_index ASC, id ASC', [clientId]);
  const deals = await db.query('SELECT * FROM deals WHERE client_id = ?', [clientId]);
  const timelineEvents = await db.query('SELECT * FROM timeline_events WHERE client_id = ? ORDER BY event_date DESC', [clientId]);
  const users = await db.query('SELECT * FROM client_users WHERE client_id = ? ORDER BY name ASC', [clientId]);
  const internalMessages = await db.query('SELECT sender_name, sender_role, message, created_at FROM internal_messages WHERE client_id = ? ORDER BY created_at DESC LIMIT 15', [clientId]).catch(() => []);
  const notes = await db.query('SELECT content, created_at FROM notes WHERE client_id = ? ORDER BY created_at DESC LIMIT 10', [clientId]).catch(() => []);
  const escalations = await db.query('SELECT title, reason, status, resolution_notes, created_at FROM escalations WHERE client_id = ? ORDER BY created_at DESC LIMIT 10', [clientId]).catch(() => []);

  await getActiveFormulas();
  const formulaMap = getActiveFormulasSync();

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

  const clientForHealth = {
    ...client,
    product_use_case: inferProductUseCase(client, projects)
  };
  const health = computeConsistentClientHealth(clientForHealth, rels, formulaMap);

  const objScore = health['Health Score'] ?? 0;
  const objRisk = health['Risk Level'] || 'Unknown';

  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - 90);

  const recentComms = communications.filter(c => c.date && new Date(c.date) >= cutoff);
  const recentTickets = tickets.filter(t => t.created_at && new Date(t.created_at) >= cutoff);
  const recentProjects = projects.filter(p => {
    const respDate = p.last_response_date ? new Date(p.last_response_date) : null;
    const startDate = p.start_date ? new Date(p.start_date) : null;
    return (respDate && respDate >= cutoff) || (startDate && startDate >= cutoff);
  });

  // Verified, license-aware feature detection (excludes outbound marketing blasts & Zoom footers)
  const verifiedFeatures = extractVerifiedFeatures(client, rels);
  const extractedFeatures = verifiedFeatures.featuresText;
  const allText = [
    client.name || '',
    client.description || '',
    ...communications.map(c => c.summary || ''),
    ...tickets.map(t => `${t.title || ''} ${t.description || ''}`)
  ].join(' ').toLowerCase();

  // Detect negative ticket signals
  const negativeKeywords = ['angry', 'terrible', 'cancel', 'churn', 'upset', 'frustrated', 'blocker', 'worst', 'unhappy', 'urgent', 'escalation', 'broken', 'outage', 'bug', 'critical'];
  const openBugs = [];
  const frustratingTickets = [];
  const openTickets = [];
  const resolvedTickets = [];

  const now = new Date();
  for (const t of tickets) {
    const isOpen = !['Resolved', 'Closed'].includes(t.status);
    if (isOpen) {
      openTickets.push(t);
    } else {
      resolvedTickets.push(t);
    }

    const ticketType = (t.ticket_type || '').toLowerCase();
    if ((ticketType === 'bug' || ticketType === 'annoyance') && isOpen) {
      const daysOpen = t.created_at
        ? Math.max(0, Math.floor((now - new Date(t.created_at)) / (1000 * 60 * 60 * 24)))
        : 0;
      openBugs.push({ ticket: t, days: daysOpen });
    }

    const tTitle = (t.title || '').toLowerCase();
    for (const kw of negativeKeywords) {
      const regex = new RegExp(`\\b${kw}\\b`, 'i');
      if (regex.test(tTitle)) {
        frustratingTickets.push(t);
        break;
      }
    }
  }

  // Detect churn signals (ignore benign phrases like "cancel meeting" or "do not cancel")
  const isChurned = client.status === 'Churned' || /\bchurned\b/i.test(allText);
  const sanitizedForCancel = allText
    .replace(/\b(cancel(?:led|ing)?\s+(?:the\s+)?(?:meeting|call|session|webinar|demo|invite|invoice|qbr)|do not cancel|not cancel)\b/gi, ' ');
  const regexCancelling = /\b(cancel contract|cancel subscription|cancel account|not renewing|not be renewing|won't renew|will not renew|request cancellation|terminate contract|offboard|can\s*not pay|cannot pay|unable to pay|not using the software|not going to use|won't be using|stop using|discontinue|switching to (?:qualtrics|surveymonkey|medallia|typeform|alchemer))\b/i.test(sanitizedForCancel);

  // Sort communications newest-first and scope to active subscription term when set
  const sortedCommsAll = [...communications].sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));
  const termStartMs = client.contract_start ? new Date(client.contract_start).getTime() : null;
  const termEndMs = client.renewal_date ? new Date(client.renewal_date).getTime() : null;
  const termComms = (termStartMs || termEndMs)
    ? sortedCommsAll.filter(c => {
        if (!c.date) return false;
        const t = new Date(c.date).getTime();
        if (isNaN(t)) return false;
        if (termStartMs && !isNaN(termStartMs) && t < termStartMs) return false;
        if (termEndMs && !isNaN(termEndMs) && t > termEndMs + 86400000) return false;
        return true;
      })
    : sortedCommsAll;
  const analysisComms = termComms.length > 0 ? termComms : sortedCommsAll;

  // AI-verified cancellation intent check over ALL recent Activity Logs, CSM Messages, Notes & Tickets
  let aiCancelVerified = null;
  let aiCancelEvidence = '';
  let aiComputedSentiment = null;
  const cancelVerifyLogs = [
    ...analysisComms.slice(0, 20).map(c => `[${c.type} ${String(c.date || '').slice(0, 10)}] ${String(c.ai_summary || c.summary || '').replace(/\s+/g, ' ').slice(0, 200)}`),
    ...internalMessages.slice(0, 6).map(m => `[Internal Msg ${String(m.created_at || '').slice(0, 10)}] ${String(m.message || '').slice(0, 160)}`),
    ...notes.slice(0, 4).map(n => `[Note ${String(n.created_at || '').slice(0, 10)}] ${String(n.content || '').replace(/<[^>]*>?/gm, ' ').slice(0, 160)}`),
    ...tickets.slice(0, 6).map(t => `[Ticket ${t.status}] ${t.title || ''}`)
  ].join('\n');

  if (cancelVerifyLogs.trim()) {
    const cancelPrompt = `You are a Customer Success Churn & Sentiment Auditor.
Inspect EVERY log below for "${client.name}" (any @questionpro.com sender is QuestionPro Team; any other domain is the Client).
1. Determine if the client has expressed REAL cancellation, non-renewal, inability to pay, stopping software usage, termination, or competitor-switching intent. Ignore benign phrases like cancelling a meeting or invoice.
2. Score overall client relationship sentiment (0-100) from the logs within the current term.
Return ONLY valid JSON:
{"cancellation_intent": true|false, "sentiment_score": 0..100, "evidence": "concise 6-12 word reason"}

Logs:
${cancelVerifyLogs}`;
    const rawCancelJson = await generateWithAi(cancelPrompt, { maxTokens: 160, temperature: 0.1, timeoutMs: 8000 });
    if (rawCancelJson) {
      try {
        const jsonMatch = rawCancelJson.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]);
          if (typeof parsed.cancellation_intent === 'boolean') {
            aiCancelVerified = parsed.cancellation_intent;
            aiCancelEvidence = String(parsed.evidence || '').trim();
          }
          if (typeof parsed.sentiment_score === 'number' && !isNaN(parsed.sentiment_score)) {
            aiComputedSentiment = Math.max(0, Math.min(100, Math.round(parsed.sentiment_score)));
          }
        }
      } catch {
        // fallback to regex if JSON parse fails
      }
    }
  }

  const isCancelling = aiCancelVerified !== null
    ? aiCancelVerified
    : (Boolean(client.explicit_cancellation_intent) || regexCancelling);

  // Pain points synthesis
  const allBugs = tickets.filter(t => ['bug', 'annoyance'].includes((t.ticket_type || '').toLowerCase()));
  let extractedPains = '';
  const painDescParts = [];

  if (allBugs.length > 0) {
    const issues = allBugs.map(b => cleanTitle(b.title).toLowerCase());
    const themes = [];
    const themeKeywords = ['timeout', 'email limit', 'login', 'report', 'export', 'dashboard', 'slow', 'error', 'crash', 'gateway', 'sync'];
    for (const kw of themeKeywords) {
      if (issues.some(i => i.includes(kw))) {
        themes.push(kw.endsWith('s') ? kw : `${kw}s`);
      }
    }

    if (themes.length > 0) {
      painDescParts.push(`The client has experienced technical friction primarily related to ${themes.join(', ')}.`);
    } else {
      painDescParts.push('The client has reported software bugs and technical issues.');
    }

    const openBugTitles = getMeaningfulTitles(allBugs.filter(b => !['Resolved', 'Closed'].includes(b.status)));
    const resBugTitles = getMeaningfulTitles(allBugs.filter(b => ['Resolved', 'Closed'].includes(b.status)));

    if (openBugTitles.length > 0) {
      painDescParts.push(`Additionally, software bugs related to ${openBugTitles.slice(0, 3).join(', ')} are currently open and impacting their experience.`);
    } else if (openTickets.length > 0) {
      painDescParts.push(`Additionally, ${openTickets.length} support ticket(s) are currently open.`);
    }

    if (resBugTitles.length > 0) {
      painDescParts.push(`The team has successfully resolved previous bugs regarding: ${resBugTitles.slice(0, 3).join(', ')}.`);
    }

    extractedPains = painDescParts.join(' ');
  } else {
    if (tickets.length > 0) {
      extractedPains = `${client.name} has maintained a stable technical environment. While they engage with the team for general inquiries and support, no severe software bugs have been logged.`;
    } else {
      extractedPains = `${client.name} has maintained a stable technical environment over the last 90 days with no critical technical blockers or unresolved issues logged.`;
    }
  }

  // Communication recency
  let daysSinceLastComm = null;
  let hasRecentMeeting = false;
  if (recentComms.length > 0) {
    const sortedComms = [...recentComms].sort((a, b) => new Date(b.date) - new Date(a.date));
    daysSinceLastComm = Math.floor((now - new Date(sortedComms[0].date)) / (1000 * 60 * 60 * 24));
    hasRecentMeeting = recentComms.some(c => c.type === 'Meeting');
  }

  // Account for completed QBRs and journey milestones as direct touchpoints
  const completedCheckpoints = checkpoints.filter(cp => (cp.status === 'Completed' || cp.deck_shared) && cp.date);
  let latestCheckpointDate = null;
  for (const cp of completedCheckpoints) {
    if (!latestCheckpointDate || new Date(cp.date) > new Date(latestCheckpointDate)) {
      latestCheckpointDate = cp.date;
    }
  }

  let qbrDays = 9999;
  if (latestCheckpointDate) {
    qbrDays = Math.floor((now - new Date(latestCheckpointDate)) / (1000 * 60 * 60 * 24));
    hasRecentMeeting = true;
    if (daysSinceLastComm === null || qbrDays < daysSinceLastComm) {
      daysSinceLastComm = qbrDays;
    }
  }

  // Base context paragraph
  const baseContext = [];
  if (verifiedFeatures.allFeatures.length > 0) {
    baseContext.push(`The client is actively adopting key platform capabilities, including ${extractedFeatures}.`);
  } else {
    baseContext.push('There is steady utilization of standard core platform features.');
  }

  if (daysSinceLastComm !== null) {
    const meetingText = hasRecentMeeting ? ' (including a recent interactive meeting)' : '';
    baseContext.push(`Our last direct touchpoint was ${daysSinceLastComm} days ago${meetingText}.`);
    baseContext.push(`Overall, ${recentComms.length} communication log(s) were recorded in the last 90 days.`);
  } else {
    baseContext.push('There is no recorded direct communication logged in the last 90 days.');
  }

  if (resolvedTickets.length > 0) {
    baseContext.push(`On the operational front, the team has successfully resolved ${resolvedTickets.length} ticket(s).`);
  }

  const contextParagraph = baseContext.join(' ');

  // Synthesize coherent executive summary grounded in unified health metrics
  let sentimentScore = aiComputedSentiment !== null ? aiComputedSentiment : Math.min(100, Math.max(0, objScore));
  let nextAction = client.next_action || 'Maintain regular check-in cadence.';
  let issueStatus = 'None';

  if (isChurned || client.status === 'Churned') {
    sentimentScore = 0;
    issueStatus = 'inactive';
    nextAction = 'No active CSM action required. Account offboarded.';
  } else if (isCancelling) {
    sentimentScore = Math.min(20, objScore);
    issueStatus = 'escalated';
    nextAction = aiCancelEvidence
      ? `URGENT — Cancellation intent verified: ${aiCancelEvidence} Schedule executive save call immediately.`
      : 'Immediately schedule executive alignment call to review commercial terms and address blockers.';
  } else if (openBugs.length > 0) {
    const worst = openBugs.reduce((prev, curr) => (curr.days > prev.days ? curr : prev), openBugs[0]);
    sentimentScore = Math.min(55, objScore);
    issueStatus = 'open';
    nextAction = `Coordinate with Engineering to expedite resolution on "${cleanTitle(worst.ticket.title)}" and update the client.`;
  } else if (frustratingTickets.length > 0) {
    sentimentScore = Math.min(60, objScore);
    issueStatus = 'open';
    nextAction = `Reach out to ${client.main_contact_name || 'main stakeholder'} to review unresolved concerns.`;
  } else if (recentComms.length === 0 && recentTickets.length === 0) {
    if (recentProjects.length === 0) {
      sentimentScore = Math.min(45, objScore);
      issueStatus = 'attention_needed';
      nextAction = 'Schedule a proactive check-in to re-engage the client.';
    } else {
      sentimentScore = Math.min(70, objScore);
      issueStatus = 'None';
      nextAction = 'Send a personalized check-in to review survey performance and offer strategic recommendations.';
    }
  } else if (daysSinceLastComm !== null && daysSinceLastComm > 60) {
    sentimentScore = Math.min(65, objScore);
    issueStatus = 'attention_needed';
    nextAction = 'Send a proactive check-in email to re-establish regular touchpoint cadence.';
  } else if (objScore >= 75) {
    sentimentScore = objScore;
    issueStatus = resolvedTickets.length > 0 ? 'resolved' : 'None';
    nextAction = 'Continue monthly check-in cadence and explore expansion opportunities during the next QBR.';
  } else {
    sentimentScore = objScore;
    issueStatus = objScore < 55 ? 'attention_needed' : (resolvedTickets.length > 0 ? 'resolved' : 'None');
    nextAction = (health.csm_actions || [])[0] || 'Schedule an activation & adoption review to improve account health.';
  }

  const isChurnedAccount =
    client.status === 'Churned' ||
    client.status === 'Inactive' ||
    client.renewal_status === 'Churned' ||
    client.renewal_status === 'Cancelled';

  let finalSummary = '';
  if (isChurnedAccount) {
    nextAction = null;
    const commSnippets = communications.slice(0, 12).map(c => {
      const dt = c.date ? String(c.date).slice(0, 10) : '';
      const txt = String(c.ai_summary || c.summary || '').replace(/\[HS(?:-(?:MTG|CALL|NOTE))?-\d+\]\s*/gi, '').replace(/\s+/g, ' ').trim().slice(0, 220);
      return `[${c.type} ${dt}] ${txt}`;
    }).join('\n') || 'No activity logs recorded.';

    const csmMsgSnippets = [
      ...internalMessages.map(m => `[CSM/Team Msg - ${m.sender_name || 'Team'} ${String(m.created_at || '').slice(0, 10)}] ${String(m.message || '').slice(0, 180)}`),
      ...notes.map(n => `[Account Note ${String(n.created_at || '').slice(0, 10)}] ${String(n.content || '').replace(/<[^>]*>?/gm, ' ').slice(0, 180)}`)
    ].join('\n') || 'No internal CSM messages or notes recorded.';

    const escSnippets = escalations.map(e => `[Escalation: ${e.title} - ${e.status}] ${e.reason || ''}`).join('\n') || 'None';
    const ticketSnippets = tickets.slice(0, 8).map(t => `[${t.status}] ${t.title}`).join('; ') || 'None';
    const latestSurvey = projects[0] ? `${projects[0].name} (Last activity: ${String(projects[0].last_response_date || projects[0].start_date || '').slice(0, 10)})` : 'No surveys on record';

    const churnPrompt = `You are a Senior Customer Success Director conducting a detailed Churn Post-Mortem Analysis.
Write a structured, factual, insightful Churn Analysis using ONLY the real evidence below (no generic filler). Include 3 short paragraphs:
1. **Churn Root Cause & Commercial Summary**: License (${client.license_type || 'N/A'}), ACV ($${Number(client.contract_value || 0).toLocaleString()}), Expiry (${client.renewal_date || 'N/A'}), and primary churn reason from logs/messages/notes.
2. **Activity Logs, CSM Messages & Support Signals**: Cite concrete communication dates, CSM/team messages, escalations, and support tickets that preceded churn.
3. **Adoption Drop & Win-Back Assessment**: Cite last survey (${latestSurvey}), active users (${users.filter(u => u.status === 'Active').length}/${users.length}), and realistic win-back takeaways.

Client: ${client.name} (${client.status} / Renewal: ${client.renewal_status || 'Churned'})
Manual Risk/Churn Reason: ${client.manual_risk_reason || 'Not specified'}
Activity Logs:
${commSnippets}
CSM / Team Messages & Notes:
${csmMsgSnippets}
Escalations: ${escSnippets}
Support Tickets: ${ticketSnippets}`;

    const aiChurn = await generateWithAi(churnPrompt, { maxTokens: 520, temperature: 0.25, timeoutMs: 10000 });
    if (aiChurn) {
      finalSummary = formatAiHtmlParagraphs(aiChurn);
    } else {
      const lastComm = communications[0];
      const lastCommText = lastComm ? `${lastComm.type} on ${String(lastComm.date || '').slice(0, 10)}: "${String(lastComm.summary || '').replace(/\[HS[^\]]+\]\s*/g, '').slice(0, 140)}"` : 'none logged';
      const lastCsmMsg = internalMessages[0] ? `${internalMessages[0].sender_name}: "${String(internalMessages[0].message || '').slice(0, 140)}"` : (notes[0] ? String(notes[0].content || '').replace(/<[^>]*>?/gm, '').slice(0, 140) : 'none logged');
      finalSummary = `<p><strong>Churn Post-Mortem (${client.renewal_status || client.status}):</strong> ${client.name} (${client.license_type || 'Standard'}, $${Number(client.contract_value || 0).toLocaleString()} ACV, expiry ${String(client.renewal_date || 'N/A').slice(0, 10)}) churned. ${client.manual_risk_reason ? `Recorded reason: ${client.manual_risk_reason}.` : ''}</p><p><strong>Activity Logs &amp; CSM Context:</strong> ${communications.length} activity log(s) on file (latest: ${lastCommText}). Internal CSM/note context: ${lastCsmMsg}. Support tickets: ${tickets.length} total (${openTickets.length} open); escalations: ${escalations.length}.</p><p><strong>Adoption &amp; Win-Back Signal:</strong> ${projects.length} total project(s) (latest: ${latestSurvey}), with ${users.filter(u => u.status === 'Active').length} active user(s). Review the Activity Logs &amp; CSM thread before any win-back outreach.</p>`;
    }
  } else {
    const deterministicHtmlSummary = synthesizeAiSummary(clientForHealth, rels, health, { forceFresh: true });
    const plainForLlm = deterministicHtmlSummary.replace(/<[^>]*>?/gm, ' ').replace(/\s+/g, ' ').trim();
    const recentCommHighlights = analysisComms.slice(0, 16).map(c => {
      const dt = c.date ? String(c.date).slice(0, 10) : '';
      const raw = String(c.ai_summary || c.summary || '');
      const fromMatch = raw.match(/From:\s*([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})/i);
      const party = fromMatch
        ? (/@questionpro\.com$/i.test(fromMatch[1]) ? 'QuestionPro Team' : `Client (${fromMatch[1]})`)
        : (/\[inbound\]/i.test(raw) ? 'Client' : 'QuestionPro Team');
      const cleanedBody = raw
        .replace(/\[HS(?:-(?:MTG|CALL|NOTE))?-\d+\]\s*/gi, '')
        .replace(/\n--\s*\n[\s\S]*$/m, '')
        .replace(/\nTo stop receiving these emails,[\s\S]*$/i, '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 220);
      return `[${c.type} · ${party} · ${dt}] ${cleanedBody}`;
    }).join('\n') || 'None';

    // Attempt Gemini synthesis keeping every factual number exact and deeply analyzing client vs QuestionPro emails & sentiment
    const aiPrompt = `You are a Customer Success AI director. Keep every number exact (score ${objScore}/100, risk ${objRisk}).
Analyze the Activity Logs carefully: any sender from @questionpro.com is QuestionPro Team (Us); any other domain is the Client.
Write 2-3 clear, concrete sentences covering: (1) usage/adoption & open support tickets, (2) client communication sentiment, responsiveness, and relationship health based on the actual Client vs QuestionPro messages below, and (3) a specific next step with a clear reason.

Client: ${client.name}
Account Facts: ${plainForLlm}
Activity Logs (Client vs @questionpro.com):
${recentCommHighlights}`;
    const enhancedSummary = await generateWithAi(aiPrompt, { maxTokens: 360, temperature: 0.2, timeoutMs: 10000 });
    const formattedAiHtml = enhancedSummary ? formatAiHtmlParagraphs(enhancedSummary) : '';
    finalSummary = formattedAiHtml || deterministicHtmlSummary;
  }

  // Persist to database (sentiment on 0-100 scale, matching Usage & Communication health)
  const finalSentiment = Math.min(100, Math.max(0, Math.round(sentimentScore)));
  await db.run(
    `UPDATE clients 
     SET ai_summary = ?, 
         ai_features_used = ?, 
         ai_pain_points = ?, 
         sentiment_score = ?, 
         next_action = ?, 
         issue_status = ?,
         explicit_cancellation_intent = ?,
         updated_at = ?
     WHERE id = ?`,
    [
      finalSummary,
      extractedFeatures,
      extractedPains,
      finalSentiment,
      nextAction,
      issueStatus,
      Boolean(isCancelling),
      new Date().toISOString(),
      clientId
    ]
  );
  await db.flushPersistence?.();

  const updatedClient = await db.get('SELECT * FROM clients WHERE id = ?', [clientId]);
  return {
    ...updatedClient,
    ai_summary: finalSummary,
    ai_features_used: extractedFeatures,
    ai_pain_points: extractedPains,
    sentiment_score: finalSentiment,
    next_action: nextAction,
    health_score: health['Health Score'],
    usage_health: health['Usage Health'],
    communication_health: health['Communication Health'],
    churn_risk: health['Risk Level'],
    churn_risk_factors: health['Risk Signals'],
    zero_usage_this_month: health['Zero Usage This Month'] || false
  };
}
