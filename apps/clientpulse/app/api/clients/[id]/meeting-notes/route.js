import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { generateWithAi } from '@/lib/ai';

function ruleBasedSummarizeTranscript(transcript, clientName) {
  // Normalize lines, strip timestamps (e.g. 00:12:34 or 10:30 AM) and speaker tags
  const rawLines = transcript.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const cleanSentences = [];

  for (const rawLine of rawLines) {
    let line = rawLine
      .replace(/^\d+:\d+(?::\d+)?(?:\s*(?:AM|PM))?\s*/i, '')
      .replace(/^[A-Za-z0-9_\s.-]+:\s*/, '')
      .trim();
    if (line.length > 15 && !line.toLowerCase().includes('joined the meeting') && !line.toLowerCase().includes('left the meeting')) {
      cleanSentences.push(line);
    }
  }

  // Also split on punctuation if paragraphs are provided
  const allSentences = cleanSentences.length > 0 ? cleanSentences : transcript
    .replace(/\r?\n+/g, ' ')
    .split(/(?<=[.?!])\s+/)
    .map(s => s.trim())
    .filter(s => s.length > 15 && !s.toLowerCase().includes('joined the meeting'));

  const actionKeywords = ['will', 'follow up', 'send', 'schedule', 'review', 'prepare', 'share', 'action', 'next step', 'deliver', 'update', 'check', 'launch'];
  const decisionKeywords = ['agreed', 'decided', 'confirmed', 'approved', 'concluded', 'aligned', 'prioritize', 'priority', 'yes', 'sounds good'];

  const foundActions = [];
  const foundDecisions = [];
  const foundDiscussions = [];

  for (const s of allSentences) {
    const sLower = s.toLowerCase();
    if (actionKeywords.some(k => sLower.includes(k))) {
      if (foundActions.length < 3) foundActions.push(s);
    } else if (decisionKeywords.some(k => sLower.includes(k))) {
      if (foundDecisions.length < 2) foundDecisions.push(s);
    } else {
      if (foundDiscussions.length < 3) foundDiscussions.push(s);
    }
  }

  const discussionText = foundDiscussions.length > 0
    ? foundDiscussions.slice(0, 2).join(' ')
    : (allSentences.length > 0 ? allSentences.slice(0, 2).join(' ') : `Reviewed operational engagement, active survey workflows, and priority goals with the ${clientName} team.`);

  const decisionText = foundDecisions.length > 0
    ? foundDecisions.slice(0, 2).join(' ')
    : `Aligned on milestones, delivery timelines, and platform adoption targets.`;

  const actionText = foundActions.length > 0
    ? foundActions[0]
    : `Follow up with ${clientName} team on deliverables and schedule subsequent touchpoint.`;

  return {
    discussionText,
    decisionText,
    actionText
  };
}

export async function POST(request, { params }) {
  const { user, errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const resolvedParams = await params;
  const clientId = parseInt(resolvedParams.id, 10);
  const client = await db.get('SELECT * FROM clients WHERE id = ?', [clientId]);
  if (!client) {
    return Response.json({ detail: 'Client not found' }, { status: 404 });
  }

  const payload = await request.json();
  const transcript = (payload.transcript || '').trim();
  if (!transcript) {
    return Response.json({ detail: 'Transcript is required' }, { status: 400 });
  }

  const now = new Date();
  const dateStr = now.toISOString().split('T')[0];
  const nextActionDue = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

  let executiveSummary = '';
  let nextAction = '';

  // 1. Try Gemini summarization with 10s timeout
  const aiPrompt = `You are a professional Customer Success Manager at QuestionPro. Summarize the following meeting transcript for client "${client.name}".
Transcript:
${transcript.slice(0, 2500)}

Format the output strictly as 3 bullet points:
• Discussion: (Summary of topics discussed)
• Key Decisions: (Agreements or decisions made)
• Next Action: (Clear, single actionable next step with due date)`;

  const aiResult = await generateWithAi(aiPrompt, { maxTokens: 250, timeoutMs: 10000 });

  if (aiResult && aiResult.includes('•')) {
    executiveSummary = `Meeting Summary (${dateStr}):\n${aiResult.trim()}`;
    const actionMatch = aiResult.match(/(?:•\s*(?:Next Action|Action Item):\s*)([^\n]+)/i);
    nextAction = actionMatch ? actionMatch[1].trim() : `Follow up with ${client.name} regarding discussion points from today's meeting.`;
  } else {
    // 2. Intelligent rule-based extraction fallback
    const { discussionText, decisionText, actionText } = ruleBasedSummarizeTranscript(transcript, client.name);
    nextAction = actionText;
    executiveSummary = `Meeting Summary (${dateStr}):
• Discussion: ${discussionText}
• Key Decisions: ${decisionText}
• Next Action: ${actionText} (Target Due: ${nextActionDue})`;
  }

  // 3. Insert into communications table so it displays in Communications / Activity Logs
  const commInsert = await db.run(
    `INSERT INTO communications (client_id, type, summary, date, follow_up_required, follow_up_completed, created_at)
     VALUES (?, 'Meeting', ?, ?, 1, 0, ?)`,
    [clientId, executiveSummary, now.toISOString(), now.toISOString()]
  );

  // 4. Insert note into notes table
  await db.run(
    `INSERT INTO notes (client_id, content, tags, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?)`,
    [clientId, executiveSummary, 'Meeting,Summary', now.toISOString(), now.toISOString()]
  );

  // 5. Insert into timeline_events
  await db.run(
    `INSERT INTO timeline_events (client_id, event_date, title, description, event_type, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      clientId,
      dateStr,
      `Meeting Summary: Client Sync`,
      executiveSummary,
      'Meeting',
      now.toISOString()
    ]
  );

  // 6. Update client next action and check-in cadence
  await db.run(
    `UPDATE clients 
     SET next_action = ?, 
         next_action_due = ?, 
         monthly_checkin_done = 1,
         updated_at = ?
     WHERE id = ?`,
    [nextAction, nextActionDue, now.toISOString(), clientId]
  );

  const updatedClient = await db.get('SELECT * FROM clients WHERE id = ?', [clientId]);
  return Response.json({
    message: 'Meeting summarized and logged successfully',
    summary: executiveSummary,
    next_action: nextAction,
    communication_id: commInsert?.lastInsertRowid,
    client: updatedClient
  }, { status: 201 });
}
