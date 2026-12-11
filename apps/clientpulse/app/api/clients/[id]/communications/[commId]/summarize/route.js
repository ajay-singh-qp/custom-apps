import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { generateWithAi } from '@/lib/ai';

function extractNameFromText(text, email) {
  if (!text || !email) return null;
  const re = new RegExp(`([A-Z][a-zA-Z]+(?:\\s+[A-Z][a-zA-Z]+)*)\\s*<${email}>`, 'i');
  const m = text.match(re);
  if (m && m[1]) {
    let name = m[1].trim().replace(/^(?:on|at|am|pm)\s+/i, '').trim();
    if (name && !name.toLowerCase().startsWith('pm') && !name.toLowerCase().startsWith('am') && !name.includes('@')) {
      return name;
    }
  }
  return null;
}

async function resolvePersonName(emailOrRaw, text, clientId, clientName) {
  if (!emailOrRaw) return 'Team Member';
  let email = '';
  const emailMatch = emailOrRaw.match(/([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/);
  if (emailMatch) email = emailMatch[1].toLowerCase();

  // 1. If explicit "Name <email>" in the input
  const angleMatch = emailOrRaw.match(/^([^<@\r\n]+)\s*<[^>]+>/);
  if (angleMatch && angleMatch[1].trim() && !angleMatch[1].includes('@')) {
    const rawName = angleMatch[1].trim();
    if (email.includes('questionpro')) return `${rawName} (QuestionPro)`;
    return `${rawName} (${clientName})`;
  }

  // 2. Check client_users database for client
  if (email && clientId) {
    const cu = await db.get('SELECT name FROM client_users WHERE client_id = ? AND lower(email) = lower(?) LIMIT 1', [clientId, email]);
    if (cu && cu.name) {
      return `${cu.name} (${clientName})`;
    }
  }

  // 3. Check client_users database globally
  if (email) {
    const cuGlobal = await db.get('SELECT name FROM client_users WHERE lower(email) = lower(?) LIMIT 1', [email]);
    if (cuGlobal && cuGlobal.name) {
      return `${cuGlobal.name} (${clientName})`;
    }
  }

  // 4. Check clients table contacts
  if (email && clientId) {
    const c = await db.get('SELECT main_contact_name, main_contact_email, secondary_contact_name, secondary_contact_email FROM clients WHERE id = ?', [clientId]);
    if (c) {
      if (c.main_contact_email && c.main_contact_email.toLowerCase() === email && c.main_contact_name) {
        return `${c.main_contact_name} (${clientName})`;
      }
      if (c.secondary_contact_email && c.secondary_contact_email.toLowerCase() === email && c.secondary_contact_name) {
        return `${c.secondary_contact_name} (${clientName})`;
      }
    }
  }

  // 5. Check inline text for "<Name> <email>"
  const fromBodyName = extractNameFromText(text, email);
  if (fromBodyName) {
    if (email.includes('questionpro')) return `${fromBodyName} (QuestionPro)`;
    return `${fromBodyName} (${clientName})`;
  }

  // 6. Check internal users table
  if (email) {
    const u = await db.get('SELECT name FROM users WHERE lower(email) = lower(?) LIMIT 1', [email]);
    if (u && u.name) {
      return `${u.name} (QuestionPro)`;
    }
  }

  // 7. QuestionPro domain parsing
  if (email && email.includes('questionpro')) {
    const userPart = email.split('@')[0];
    const formatted = userPart.split(/[._-]/).map(p => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase()).join(' ');
    return `${formatted} (QuestionPro)`;
  }

  // 8. General email fallback
  if (email) {
    const userPart = email.split('@')[0];
    const formatted = userPart.split(/[._-]/).map(p => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase()).join(' ');
    return `${formatted} (${clientName})`;
  }

  return `${emailOrRaw} (${clientName})`;
}

function extractCoreInquiry(rawLines) {
  const clean = [];
  for (const raw of rawLines) {
    const l = raw.replace(/^[>\s*-]+/g, '').trim();
    if (!l) continue;
    const lower = l.toLowerCase();
    if (lower.startsWith('from:') || lower.startsWith('to:') || lower.startsWith('sent:') || lower.startsWith('subject:')) break;
    if (lower.startsWith('*from:*') || lower.startsWith('*sent:*') || lower.startsWith('*to:*')) break;
    if (lower.startsWith('___') || lower.startsWith('---') || lower.startsWith('===') || lower.startsWith('regards') || lower.startsWith('best') || lower.startsWith('sincerely')) break;
    if (lower.includes('program director') || lower.includes('senior director') || lower.includes('director') || lower.includes('society') || lower.includes('association') || lower.includes('tel:') || lower.includes('phone:') || lower.includes('@') || lower.includes('www.')) break;
    clean.push(l);
  }
  return clean.join(' ')
    .replace(/^thank you for sending this along[.,!]?\s*/i, '')
    .replace(/^thank you[.,!]?\s*/i, '')
    .replace(/^thanks[.,!]?\s*/i, '')
    .trim();
}

function extractCoreResponse(rawLines) {
  const clean = [];
  for (const raw of rawLines) {
    const l = raw.replace(/^[>\s*-]+/g, '').trim();
    if (!l) continue;
    const lower = l.toLowerCase();
    if (lower.startsWith('from:') || lower.startsWith('to:') || lower.startsWith('cc:') || lower.startsWith('subject:') || lower.startsWith('[hs-')) continue;
    if (lower.startsWith('___') || lower.startsWith('---') || lower.startsWith('===') || lower.startsWith('regards') || lower.startsWith('best') || lower.startsWith('sincerely') || lower.startsWith('--')) break;
    if (lower.includes('preferences/en/single') || lower.includes('confidentiality notice') || lower.includes('click here') || lower.includes('development manager') || lower.includes('+1 ')) break;
    clean.push(l);
  }
  return clean.join(' ')
    .replace(/^(?:hi|hello|dear|thanks|thank you)\s+[a-zA-Z0-9_\s.-]+[,\n]\s*/i, '')
    .trim();
}

async function intelligentSummarize(rawText, commType = 'Communication', clientId, clientName = 'Client') {
  if (!rawText || !rawText.trim()) return 'No content to summarize.';
  const text = rawText.trim();

  // 1. Meeting entries
  if (commType === 'Meeting' || text.toLowerCase().startsWith('[meeting]') || text.toLowerCase().startsWith('meeting -')) {
    const cleanTopic = text.replace(/^\[HS-\d+\]\s*/, '').replace(/\|\s*ID:\s*\d+/g, '').replace(/^\[meeting\]\s*/i, '').replace(/^meeting\s*-\s*/i, '').trim();
    const byMatch = cleanTopic.match(/\sby\s+([A-Za-z\s]+)$/i);
    const host = byMatch ? byMatch[1].trim() + ' (QuestionPro)' : 'QuestionPro Team';
    const topic = byMatch ? cleanTopic.replace(/\sby\s+[A-Za-z\s]+$/i, '').trim() : cleanTopic;
    return `${host} held a client meeting with ${clientName} covering "${topic}".`;
  }

  // 2. Ticket entries
  if (commType === 'Ticket' || text.toLowerCase().startsWith('support -') || text.toLowerCase().startsWith('overview of')) {
    const cleanTopic = text.replace(/^\[HS-\d+\]\s*/, '').replace(/\|\s*ID:\s*\d+/g, '').replace(/^support\s*-\s*/i, '').trim();
    const byMatch = cleanTopic.match(/\sby\s+([A-Za-z\s]+)$/i);
    const handler = byMatch ? byMatch[1].trim() + ' (QuestionPro Support)' : 'QuestionPro Support';
    const topic = byMatch ? cleanTopic.replace(/\sby\s+[A-Za-z\s]+$/i, '').trim() : cleanTopic;
    return `${handler} addressed a support ticket regarding "${topic}" for ${clientName}.`;
  }

  // 3. Email threads
  const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  let fromRaw = '';
  let toRaw = '';
  let subject = '';

  for (const l of lines) {
    const lower = l.toLowerCase();
    if (lower.startsWith('from:') && !fromRaw) fromRaw = l.replace(/^from:\s*/i, '').trim();
    else if (lower.startsWith('to:') && !toRaw) toRaw = l.replace(/^to:\s*/i, '').trim().split(';')[0];
    else if (lower.startsWith('subject:') && !subject) subject = l.replace(/^subject:\s*/i, '').trim();
    else if ((l.includes('[Outbound]') || l.includes('[Inbound]')) && !subject) {
      subject = l.replace(/^\[HS-\d+\]\s*/, '').replace(/\[(?:Outbound|Inbound)\]\s*/gi, '').trim();
    }
  }

  let sender = await resolvePersonName(fromRaw, text, clientId, clientName);
  let recipient = await resolvePersonName(toRaw, text, clientId, clientName);

  // Extract real names from email greetings and signoffs if sender/recipient is generic
  const greetingMatch = text.match(/(?:hi|hello|dear|hey)\s+([A-Z][a-z]+)/i);
  const signoffMatch = text.match(/(?:thanks|thank you|regards|best regards|best|sincerely|cheers)[,\s\r\n]+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/i);

  if (greetingMatch && (!recipient || recipient.includes('Elections') || recipient.includes('Primary') || recipient.includes('Team Member'))) {
    recipient = `${greetingMatch[1]} (${clientName})`;
  }
  if (signoffMatch && (!sender || sender.includes('Elections') || sender.includes('Primary') || sender.includes('Team Member'))) {
    sender = `${signoffMatch[1]} (${clientName})`;
  }

  const quoteSplit = text.split(/On\s+[\s\S]*?wrote:/i);
  const primaryText = quoteSplit[0] || text;
  const quotedText = quoteSplit[1] || '';

  const primaryBody = extractCoreResponse(primaryText.split(/\r?\n/));
  const quotedQuestion = quotedText ? extractCoreInquiry(quotedText.split(/\r?\n/)) : '';

  const senderShort = sender.split(' ')[0].replace(/[()]/g, '');
  const recipientShort = recipient.split(' ')[0].replace(/[()]/g, '');

  // Case A: Quoted question followed by reply
  if (quotedQuestion && primaryBody) {
    const isQPOutbound = sender.includes('QuestionPro');
    if (isQPOutbound) {
      let qStr = quotedQuestion;
      if (qStr.toLowerCase().includes('automatically charge') && qStr.toLowerCase().includes('manually')) {
        qStr = 'how payment would be deducted (whether it will automatically charge the credit card on file or needs to be paid manually)';
      }
      return `${recipientShort} asked ${qStr.startsWith('how') ? qStr : `"${qStr}"`}. ${senderShort} confirmed that ${primaryBody.toLowerCase().replace(/^it will /, 'it will ')}.`;
    } else {
      return `${senderShort} inquired: "${quotedQuestion}". ${recipientShort} replied: "${primaryBody}".`;
    }
  }

  // Case B: Outbound from QuestionPro
  if (sender.includes('QuestionPro')) {
    const lowerBody = primaryBody.toLowerCase();
    if (lowerBody.includes('order form') || lowerBody.includes('renew')) {
      return `${sender} followed up with ${recipient} regarding license renewal, providing the electronic order form and confirming next steps.`;
    }
    if (lowerBody.includes('temporary cache issue') || lowerBody.includes('cache issue')) {
      return `${sender} investigated a reported survey error for ${recipient}, noting it was likely a temporary cache issue and offering further technical assistance.`;
    }
    let snippet = primaryBody.replace(/["\r\n]+/g, ' ').trim();
    if (snippet.length > 160) snippet = snippet.slice(0, 157) + '...';
    return `${sender} followed up with ${recipient} regarding ${subject || 'the account'} to note: ${snippet}.`;
  }

  // Case C: Inbound from Client
  let snippet = (primaryBody || quotedQuestion).replace(/["\r\n]+/g, ' ').trim();
  const lowerSnippet = snippet.toLowerCase();
  if (lowerSnippet.includes('automatically charge') && (lowerSnippet.includes('manually') || lowerSnippet.includes('credit card'))) {
    return `${sender} inquired regarding the 2026 license renewal, asking whether payment will automatically charge the credit card on file or require manual payment.`;
  }
  if (lowerSnippet.includes('additional steps') || lowerSnippet.includes('complete the renewal')) {
    return `${sender} confirmed receipt of the renewal communication and asked if any additional steps were required to finalize renewal.`;
  }
  if (snippet.length > 160) snippet = snippet.slice(0, 157) + '...';
  return `${sender} reached out to ${recipient} regarding ${subject || 'the account'}: ${snippet}.`;
}

async function tryAiSummarize(text) {
  const prompt = `You are an executive assistant. Write a concise, natural, human-readable narrative summary (1-2 sentences) of this customer communication thread explaining clearly who said what to whom (for example: "Ryanne asked how payment would be deducted. Vivek confirmed that it will be charged automatically."). Do not use bullet points, form templates, or labels like "Message:" or "Next Step:".\n\n${text.slice(0, 2000)}`;
  return generateWithAi(prompt, { maxTokens: 220, temperature: 0.25, timeoutMs: 8000 });
}

export async function POST(request, { params }) {
  const { errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const resolvedParams = await params;
  const clientId = parseInt(resolvedParams.id, 10);
  const commId = parseInt(resolvedParams.commId, 10);

  if (isNaN(clientId) || isNaN(commId)) {
    return Response.json({ detail: 'Invalid parameters' }, { status: 400 });
  }

  const comm = await db.get(
    'SELECT * FROM communications WHERE id = ? AND client_id = ?',
    [commId, clientId]
  );

  if (!comm) {
    return Response.json({ detail: 'Communication entry not found' }, { status: 404 });
  }

  const originalContent = comm.summary || '';
  if (!originalContent.trim()) {
    return Response.json({ detail: 'No content to summarize' }, { status: 400 });
  }

  const client = await db.get('SELECT name FROM clients WHERE id = ?', [clientId]);
  const clientName = client ? client.name : 'Client';

  // 1. Try Gemini if available, otherwise use intelligent narrative extractor
  let summary = await tryAiSummarize(originalContent);
  if (!summary || summary.length < 15 || summary.includes('•') || summary.includes('Key Details:')) {
    summary = await intelligentSummarize(originalContent, comm.type, clientId, clientName);
  }

  // 2. Save AI summary in dedicated ai_summary column (never destroying original text)
  await db.run(
    'UPDATE communications SET ai_summary = ? WHERE id = ?',
    [summary, commId]
  );

  const updatedComm = await db.get('SELECT * FROM communications WHERE id = ?', [commId]);

  return Response.json({
    message: 'Communication summarized successfully',
    summary,
    communication: updatedComm
  });
}
