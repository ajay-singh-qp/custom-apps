import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';

function cleanCommunicationText(text) {
  if (!text) return '';
  return text
    .replace(/^\[HS-\d+\]\s*/, '')
    .replace(/\[(?:Inbound|Outbound)\]\s*/gi, '')
    .replace(/From:\s*[^\n]+\n?/gi, '')
    .replace(/To:\s*[^\n]+\n?/gi, '')
    .replace(/Cc:\s*[^\n]+\n?/gi, '')
    .replace(/Subject:\s*[^\n]+\n?/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function ruleBasedSummarize(rawText) {
  const cleaned = cleanCommunicationText(rawText);
  if (!cleaned) return 'No content to summarize.';
  if (cleaned.length <= 160) return cleaned;

  const sentences = cleaned
    .split(/(?<=[.?!])\s+/)
    .map(s => s.trim())
    .filter(
      s =>
        s.length > 15 &&
        !s.toLowerCase().includes('unsubscribe') &&
        !s.toLowerCase().includes('privacy policy')
    );

  if (sentences.length <= 2) return sentences.join(' ');

  const priorityKeywords = ['agree', 'schedule', 'follow up', 'discuss', 'launch', 'review', 'update', 'status', 'issue', 'resolve', 'next step', 'renew'];
  const highPriority = [];
  const normalPriority = [];

  for (const sentence of sentences) {
    const sLower = sentence.toLowerCase();
    if (priorityKeywords.some(k => sLower.includes(k))) {
      highPriority.push(sentence);
    } else {
      normalPriority.push(sentence);
    }
  }

  let selected = highPriority.slice(0, 3);
  if (selected.length < 2 && normalPriority.length > 0) {
    selected = [normalPriority[0], ...selected];
  }

  const finalSummary = selected.length > 0 ? selected.join(' ') : sentences.slice(0, 2).join(' ');
  return finalSummary.length > 300 ? finalSummary.slice(0, 297) + '...' : finalSummary;
}

export async function POST(request, { params }) {
  const { errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const resolvedParams = await params;
  const commId = parseInt(resolvedParams.id, 10);
  if (isNaN(commId)) {
    return Response.json({ detail: 'Invalid communication ID' }, { status: 400 });
  }

  const comm = await db.get('SELECT * FROM communications WHERE id = ?', [commId]);
  if (!comm) {
    return Response.json({ detail: 'Communication entry not found' }, { status: 404 });
  }

  const summary = ruleBasedSummarize(comm.summary || '');
  const nowStr = new Date().toISOString();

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
