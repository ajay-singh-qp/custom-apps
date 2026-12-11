import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { generateWithAi } from '@/lib/ai';

function formatNameFromEmail(email) {
  if (!email || !email.includes('@')) return email || 'Stakeholder';
  const userPart = email.split('@')[0];
  if (userPart.includes('.') || userPart.includes('_')) {
    return userPart
      .split(/[._]/)
      .map((p) => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase())
      .join(' ');
  }
  return userPart.charAt(0).toUpperCase() + userPart.slice(1);
}

function parseContactDisplay(user) {
  let name = (user.name || '').trim();
  const email = (user.email || '').trim();

  if (!name || name === 'Primary Account holder' || name.toLowerCase().includes('playwright')) {
    name = email ? formatNameFromEmail(email) : 'Primary Stakeholder';
  } else if (name.includes('@')) {
    name = formatNameFromEmail(name);
  }

  return { id: user.id, name, rawName: user.name, email };
}

function extractFirstName(fullName) {
  if (!fullName) return null;
  const cleaned = fullName.trim();
  if (cleaned.includes('@')) {
    return formatNameFromEmail(cleaned).split(' ')[0];
  }
  const firstWord = cleaned.split(' ')[0].replace(/[^a-zA-Z]/g, '');
  if (firstWord.length > 1 && !['The', 'Primary', 'Account', 'Admin'].includes(firstWord)) {
    return firstWord;
  }
  const parts = cleaned.split(' ');
  if (parts.length > 1 && parts[1].length > 1) {
    return parts[1].replace(/[^a-zA-Z]/g, '');
  }
  return null;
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

  let payload = {};
  try {
    payload = await request.json();
  } catch {
    payload = {};
  }

  const checkinType = payload.type || 'update'; // 'update' | 'regular' | 'support' | 'cadence'
  const customPrompt = payload.custom_prompt || '';

  // Contacts resolution
  const rawUsers = await db.query(
    "SELECT id, name, email, role FROM client_users WHERE client_id = ? ORDER BY id ASC",
    [clientId]
  );
  const cleanContacts = rawUsers.map(parseContactDisplay);

  let selectedContact = null;
  if (payload.contact_name) {
    selectedContact = cleanContacts.find(
      (c) => c.name === payload.contact_name || c.rawName === payload.contact_name
    );
  }
  if (!selectedContact) {
    if (client.main_contact_name && client.main_contact_name.trim().length > 0) {
      selectedContact = cleanContacts.find(
        (c) => c.name.toLowerCase() === client.main_contact_name.toLowerCase()
      ) || { name: client.main_contact_name.trim(), email: client.main_contact_email };
    } else if (cleanContacts.length > 0) {
      selectedContact = cleanContacts[0];
    }
  }

  const contactDisplayName = selectedContact ? selectedContact.name : 'Team';
  const recipientEmail = selectedContact ? selectedContact.email : client.main_contact_email;
  const firstName = extractFirstName(contactDisplayName);
  const salutation = firstName ? `Hi ${firstName},` : 'Hi there,';
  const csmName = user?.name || client.csm_name || 'Aditya Kumar';
  const license = client.license_type || 'Research Edition';
  const cadence = client.usage_cadence || 'Quarterly';

  // 1. Fetch Real Product Updates from product_updates table
  // TextAI is part of QuestionPro BI: exclude both BI and TextAI updates unless has_bi is enabled
  const allProductUpdates = await db.query(
    'SELECT * FROM product_updates ORDER BY COALESCE(release_date, created_at) DESC, id DESC'
  );
  const isBiOrTextAiUpdate = (u) => {
    if (!u) return false;
    const cat = String(u.category || '');
    const tags = String(u.tags || '');
    const title = String(u.title || '');
    const desc = String(u.description || '');
    const url = String(u.source_url || '');
    return (
      /\bBI\b/i.test(cat) ||
      /Text\s*AI/i.test(cat) ||
      /Analytics\s*&\s*BI/i.test(cat) ||
      /\bBI\b|Text\s*AI/i.test(tags) ||
      /\bBI\b|Text\s*AI/i.test(title) ||
      /Text\s*AI|QuestionPro\s+BI|\bBI\s+widget\b|\bBI\s+dashboard/i.test(desc) ||
      /\/help\/bi\//i.test(url)
    );
  };
  const recentUpdates = payload.has_bi
    ? allProductUpdates
    : allProductUpdates.filter((u) => !isBiOrTextAiUpdate(u));
  const featuredUpdate = recentUpdates[0] || {
    title: 'AI Research Agent for Survey Builder',
    description: 'Integrated directly into the QuestionPro Survey Builder, the AI Research Agent allows research teams to describe study requirements in natural language. The agent automatically configures survey structure, complex branching logic, validation rules, and real-time adjustments.',
    category: 'AI & Automation'
  };

  // 2. Fetch Recent Real Projects / Surveys
  const recentProjects = await db.query(
    'SELECT * FROM projects WHERE client_id = ? ORDER BY COALESCE(last_response_date, start_date, created_at) DESC LIMIT 3',
    [clientId]
  );
  const latestProject = recentProjects[0];

  // 3. Fetch Recent Communications, Meetings & Notes (newest first)
  const recentComms = await db.query(
    'SELECT * FROM communications WHERE client_id = ? ORDER BY date DESC LIMIT 10',
    [clientId]
  );
  const latestMeeting = recentComms.find(c => c.type === 'Meeting');
  const latestInbound = recentComms.find(c => (c.summary || '').includes('[Inbound]'));
  const meetingNotes = await db.query(
    'SELECT * FROM notes WHERE client_id = ? ORDER BY created_at DESC LIMIT 5',
    [clientId]
  ).catch(() => []);

  // 4. Fetch Genuine Customer Support Tickets (explicitly excluding meetings, billing, and invoices)
  const allTickets = await db.query(
    'SELECT * FROM tickets WHERE client_id = ? ORDER BY created_at DESC LIMIT 10',
    [clientId]
  );
  
  const genuineSupportTickets = allTickets.filter(t => {
    const title = (t.title || '').toLowerCase();
    const type = (t.ticket_type || '').toLowerCase();
    if (title.includes('[meeting]') || title.startsWith('meeting') || type === 'meeting') return false;
    if (type === 'billing' || type === 'invoice' || type === 'payment') return false;
    if (title.startsWith('invoice') || title.includes('quote to invoice') || title.includes('cpq edit')) return false;
    return true;
  });

  const resolvedTicket = genuineSupportTickets.find(t => ['Resolved', 'Closed'].includes(t.status));
  const openTicket = genuineSupportTickets.find(t => !['Resolved', 'Closed'].includes(t.status));

  function cleanSubjectTitle(title) {
    if (!title) return 'your recent request';
    return title
      .replace(/^\[(Meeting|Call|Sync|Internal|Support)\]\s*/i, '')
      .replace(/^\[.*?\]\s*/, '')
      .replace(/\s*\|\s*.*$/, '')
      .replace(/\s+by\s+.*$/i, '')
      .trim();
  }

  // Determine angle dynamically (respecting payload seed for variety on regenerate)
  const seed = payload.seed !== undefined ? Math.abs(parseInt(payload.seed, 10)) : 0;
  let subject = '';
  let bodyParagraphs = [];
  let insights = [];

  // Mode Selection: Support ticket follow-up, Project check-in, Real feature release, or Cadence check-in
  if (customPrompt && customPrompt.trim().length > 0) {
    // Custom note directed outreach
    subject = `Quick QuestionPro follow-up for ${client.name}`;
    bodyParagraphs = [
      `I hope you are having a productive week!`,
      `I am following up directly regarding our recent discussions around ${customPrompt.trim()}. We want to ensure everything is aligned with your expectations and running smoothly.`,
      latestProject ? `I also noticed your work on "${latestProject.name}". Our team is available if you need any assistance optimizing question branching or reviewing reporting layouts.` : `Our team is available whenever you are ready to review your next survey cycle.`,
      `Would you be open to a quick 15-minute sync later this week to connect on this?`
    ];
  } else if (checkinType === 'regular') {
    // =========================================================================
    // REGULAR CHECK-IN: Rotates across 4 distinct, highly relevant cadence angles
    // =========================================================================
    const regularAngle = seed % 4;

    if (regularAngle === 0 && latestProject) {
      // Angle 0: Follow-up on actual latest survey project
      subject = `QuestionPro follow-up: "${latestProject.name}" and next steps`;
      bodyParagraphs = [
        `I hope things have been going smoothly for you and the team!`,
        `I noticed your recent study, "${latestProject.name}", and wanted to check in to see how the project progressed and if the insights you collected delivered what you needed.`,
        latestMeeting 
          ? `Following up on our earlier discussion regarding your research objectives, I'd love to make sure you have all the tools needed for your upcoming initiatives.`
          : `We want to ensure you are getting maximum utility out of your ${license} plan across your upcoming research milestones.`,
        `Would you have 15 to 20 minutes for a brief call sometime this week or early next week to touch base?`
      ];
      insights.push({
        type: 'success',
        title: 'Referencing Real Project',
        detail: `Tailored around recent project "${latestProject.name}".`
      });
    } else if (regularAngle === 1 || (regularAngle === 0 && !latestProject)) {
      // Angle 1: Cadence Planning & Survey Methodology Consultation
      subject = `Planning your upcoming QuestionPro ${cadence.toLowerCase()} survey cycle`;
      bodyParagraphs = [
        `I hope your week is off to a great start!`,
        `As we look ahead to your upcoming ${cadence.toLowerCase()} survey initiatives on your QuestionPro ${license}, I wanted to proactively connect and see how we can assist in preparing your next study.`,
        `Whether you are looking to streamline your questionnaire logic, leverage pre-built industry templates, or configure advanced cross-tab reporting, I'm here to help make the process as seamless as possible.`,
        payload.has_bi 
          ? `We can also look at how QuestionPro BI can consolidate your multi-wave response data into automated executive dashboards.`
          : `Could we set up a brief 15-minute sync this week to review your roadmap?`
      ];
      insights.push({
        type: 'info',
        title: 'Cadence Planning Focus',
        detail: `Aligned with client's expected ${cadence} usage cadence.`
      });
    } else if (regularAngle === 2) {
      // Angle 2: Team Enablement, Seats & Advanced Research Methods
      subject = `Maximizing your QuestionPro ${license} workflows for ${client.name}`;
      bodyParagraphs = [
        `I hope you are having a productive week!`,
        `I'm checking in to ensure everyone on your team has the support and resources they need inside your QuestionPro environment.`,
        `We have a variety of advanced capabilities available on your ${license}—including advanced question logic, automated data export webhooks, and shared team folders—that can help streamline your team's workflow.`,
        latestMeeting
          ? `Following up on our last conversation, I'd be glad to host a dedicated 20-minute enablement session for any new colleagues who have joined your team.`
          : `If you or any colleagues would find a brief 15-minute refresher helpful, please let me know and I'd be glad to schedule that.`
      ];
      insights.push({
        type: 'info',
        title: 'Team Enablement & Workflows',
        detail: `Focuses on user adoption and team productivity.`
      });
    } else {
      // Angle 3: Operational Health & Support Follow-up
      if (resolvedTicket) {
        const cleanTitle = cleanSubjectTitle(resolvedTicket.title);
        subject = `Checking in regarding your QuestionPro request: ${cleanTitle}`;
        bodyParagraphs = [
          `I hope you are having a great week!`,
          `I wanted to reach out following the recent resolution of your request regarding "${cleanTitle}". We wanted to confirm that everything is functioning smoothly and that your team experienced no further friction.`,
          `Ensuring a seamless day-to-day experience on your ${license} is our top priority. If any other questions or technical items arise, I am always here to assist.`,
          `Would you be open to a quick 10-minute check-in call later this week?`
        ];
        insights.push({
          type: 'info',
          title: 'Support Resolution Angle',
          detail: `Referenced resolved ticket #${resolvedTicket.id}: "${cleanTitle}".`
        });
      } else {
        subject = `QuestionPro quarterly touchpoint & satisfaction check`;
        bodyParagraphs = [
          `I hope all is well!`,
          `As your Customer Success Manager, I wanted to take a moment to see how everything has been running with QuestionPro and ensure our platform continues to exceed your expectations.`,
          `We want to make sure your team has direct access to our solutions team for any upcoming surveys or data collection goals.`,
          `Could we schedule a quick 15-minute sync over the next week to catch up?`
        ];
        insights.push({
          type: 'info',
          title: 'CSM Relationship Pulse',
          detail: `Proactive account health check-in.`
        });
      }
    }
  } else {
    // =========================================================================
    // FEATURE UPDATE CHECK-IN: Rotates through real releases from product_updates
    // =========================================================================
    const update = recentUpdates[seed % Math.max(1, recentUpdates.length)] || featuredUpdate;
    subject = `New QuestionPro capability: ${update.title}`;
    bodyParagraphs = [
      `I hope all is well on your end!`,
      `Our product team recently rolled out ${update.title} directly into the QuestionPro platform, and I wanted to make sure you and your team were aware of how it can support your studies.`,
      `${update.description}`,
      latestProject 
        ? `Given your recent work on "${latestProject.name}", this capability could help save your team significant time in authoring and analyzing your next round of research.`
        : `This addition is already live and available inside your ${license} workspace at no extra cost.`,
      payload.has_bi 
        ? `Combined with your QuestionPro BI reporting setup, this makes multi-channel research analysis significantly faster.`
        : `I'd love to walk you through a brief 15-minute live demo to show how your team can leverage this. Would you be free for a brief sync later this week?`
    ];
    insights.push({
      type: 'success',
      title: 'Live Product Update Referenced',
      detail: payload.has_bi
        ? `Incorporated actual release "${update.title}" (${update.category || 'Platform'}) with QuestionPro BI & TextAI updates enabled.`
        : `Incorporated core release "${update.title}" (${update.category || 'Platform'}) tailored for ${license} (BI & TextAI excluded).`
    });
  }

  // Attempt Enterprise AI-personalized draft grounded in Meetings, Activity Logs, Tickets, Surveys & Product Updates
  const updateForPrompt = recentUpdates[seed % Math.max(1, recentUpdates.length)] || featuredUpdate;
  const daysSinceLastComm = recentComms[0]?.date
    ? Math.floor((Date.now() - new Date(recentComms[0].date).getTime()) / 86400000)
    : null;
  const daysSinceLastSurvey = latestProject && (latestProject.last_response_date || latestProject.start_date)
    ? Math.floor((Date.now() - new Date(latestProject.last_response_date || latestProject.start_date).getTime()) / 86400000)
    : null;

  const activityContext = recentComms.slice(0, 8).map(c => {
    const dt = c.date ? String(c.date).slice(0, 10) : '';
    const txt = String(c.ai_summary || c.summary || '').replace(/\[HS[^\]]*\]\s*/gi, '').replace(/\s+/g, ' ').trim().slice(0, 220);
    return `- [${c.type} ${dt}] ${txt}`;
  }).join('\n') || 'No recent activity logs.';

  const notesContext = meetingNotes.slice(0, 3).map(n =>
    `- [Note ${String(n.created_at || '').slice(0, 10)}] ${String(n.content || '').replace(/<[^>]*>?/gm, ' ').replace(/\s+/g, ' ').trim().slice(0, 180)}`
  ).join('\n') || 'None';

  const ticketContext = [
    openTicket ? `Open ticket: "${cleanSubjectTitle(openTicket.title)}" (${openTicket.status})` : null,
    resolvedTicket ? `Recently resolved ticket: "${cleanSubjectTitle(resolvedTicket.title)}"` : null
  ].filter(Boolean).join('; ') || 'No open support friction';

  const greetingLine = firstName ? `Hi ${firstName} and team,` : 'Hi team,';
  const aiCheckinPrompt = `You are a thoughtful, human Customer Success Manager at QuestionPro writing a genuine check-in email to ${client.name} (${license}, expected ${cadence} cadence).
Write in a warm, natural, human tone — NEVER sound robotic or overly corporate. Model the natural flow of these examples:
- Start with: "I hope you are doing well."
- If there are concrete follow-ups from Meetings, Notes, Activity Logs, or open/resolved Support Tickets, reference them naturally.
- If recent survey/platform activity has been quiet (${daysSinceLastSurvey ?? 'unknown'}d since last survey, ${daysSinceLastComm ?? 'unknown'}d since last touchpoint), gently check in to see if they are facing any issues, if anything changed on their end, and offer help.
- Mention 1 relevant recent capability (such as "${updateForPrompt.title}": ${String(updateForPrompt.description || '').slice(0, 180)}) or offer a brief walkthrough/training session if helpful.
- End with a friendly, low-pressure invitation to reply or suggest a time to connect.
${customPrompt?.trim() ? `\nCSM Specific Instruction: ${customPrompt.trim()}` : ''}
Check-in Mode: ${checkinType === 'regular' ? 'Regular Relationship & Action Follow-up Check-in' : 'Product Update & Value Check-in'}

Context:
- Latest Survey/Project: ${latestProject ? `"${latestProject.name}" (${daysSinceLastSurvey ?? '?'}d ago)` : 'None'}
- Tickets: ${ticketContext}
- Recent Activity Logs & Meetings:
${activityContext}
- Meeting/Account Notes:
${notesContext}

Return ONLY valid JSON (do NOT include the salutation "Hi ..." or signature "Best regards..." inside body_paragraphs):
{"subject": "...", "body_paragraphs": ["I hope you are doing well.", "paragraph 2...", "paragraph 3...", "closing call-to-action line..."]}`;

  let usedAiDraft = false;
  try {
    const rawAi = await generateWithAi(aiCheckinPrompt, { maxTokens: 420, temperature: 0.4, timeoutMs: 9000 });
    if (rawAi) {
      const match = rawAi.match(/\{[\s\S]*\}/);
      if (match) {
        const parsed = JSON.parse(match[0]);
        if (parsed.subject && Array.isArray(parsed.body_paragraphs) && parsed.body_paragraphs.length >= 2) {
          subject = String(parsed.subject).trim();
          bodyParagraphs = parsed.body_paragraphs.map(p => String(p).trim()).filter(Boolean);
          usedAiDraft = true;
          insights.unshift({
            type: 'success',
            title: 'AI Context-Aware Draft',
            detail: `Synthesized from ${recentComms.length} Activity Log(s), ${meetingNotes.length} note(s), support tickets, and "${updateForPrompt.title}".`
          });
        }
      }
    }
  } catch {
    // fall back to deterministic template below
  }

  // Add insights for CSM
  if (latestInbound) {
    const inboundDate = latestInbound.date ? new Date(latestInbound.date) : null;
    const dateFormatted = inboundDate && !isNaN(inboundDate.getTime())
      ? inboundDate.toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric' })
      : 'recent touchpoint';
    insights.push({
      type: 'info',
      title: 'Last Customer Contact',
      detail: `Last inbound reply from ${contactDisplayName} was on ${dateFormatted}.`
    });
  }
  if (client.usage_cadence) {
    insights.push({
      type: 'info',
      title: 'Usage Cadence',
      detail: `Account expected cadence is ${client.usage_cadence}.`
    });
  }

  const activeSalutation = usedAiDraft ? greetingLine : salutation;
  const formattedHtml = [
    `<p>${activeSalutation}</p>`,
    ...bodyParagraphs.map(p => `<p>${p}</p>`),
    `<p>Best regards,<br><strong>${csmName}</strong><br>Customer Success Team | QuestionPro</p>`
  ].join('\n\n');

  const plainBody = [
    activeSalutation,
    '',
    ...bodyParagraphs,
    '',
    'Best regards,',
    `${csmName}`,
    'Customer Success Team | QuestionPro'
  ].join('\n');

  return Response.json({
    client_id: clientId,
    recipient_name: contactDisplayName,
    recipient_email: recipientEmail,
    subject,
    draft: formattedHtml,
    body: plainBody,
    insights,
    available_contacts: cleanContacts.map(c => c.name)
  });
}
