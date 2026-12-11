import db from './db.js';
import { generateWithAi } from './ai.js';

const GENERIC_EMAIL_DOMAINS = new Set([
  'gmail.com', 'yahoo.com', 'hotmail.com', 'outlook.com',
  'icloud.com', 'aol.com', 'protonmail.com', 'zoho.com',
  'live.com', 'msn.com', 'me.com', 'questionpro.com'
]);

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'inc', 'llc', 'ltd', 'corp', 'corporation',
  'company', 'co', 'group', 'international', 'global', 'services',
  'solutions', 'national', 'association', 'of', 'usa', 'us', 'uk'
]);

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function decodeHtmlEntities(str) {
  return String(str || '')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;|&#x27;/gi, "'")
    .replace(/&nbsp;/gi, ' ')
    .replace(/&mdash;/gi, '—')
    .replace(/&ndash;/gi, '–')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripTags(html) {
  return String(html || '').replace(/<[^>]*>?/gm, ' ').replace(/\s+/g, ' ').trim();
}

function fmtDateShort(val) {
  if (!val) return '';
  const d = new Date(val);
  if (isNaN(d.getTime())) return String(val).slice(0, 10);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${String(d.getDate()).padStart(2, '0')} ${months[d.getMonth()]} ${d.getFullYear()}`;
}

export function isGenericOverviewText(overview) {
  const plain = stripTags(decodeHtmlEntities(overview || '')).trim();
  if (!plain || plain.length < 60) return true;
  return (
    /is an enterprise research partner operating in the/i.test(plain) ||
    /focus areas include continuous response quality,\s*cross-departmental reporting,\s*and enterprise data security/i.test(plain) ||
    /captures? critical operational intelligence and stakeholder feedback/i.test(plain) ||
    /utilizes our extensive suite of tools/i.test(plain) ||
    /they have a strong footprint in/i.test(plain) ||
    /^operating in the .* sector across .* utilizes questionpro/i.test(plain) ||
    /^questionpro enterprise customer\.\s*license:/i.test(plain) ||
    /\bConversations\s*&\s*Account\s*Pulse:/i.test(plain) ||
    /\[Email\s+\d{1,2}\s+\w+\s+\d{4}\]/i.test(plain) ||
    /"Call with"/i.test(plain) ||
    /\s-\s*COPIED"/i.test(plain) ||
    /->\s*\.\.\./.test(plain)
  );
}

function significantTokens(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(t => t.length >= 2 && !STOP_WORDS.has(t));
}

function tokensOverlap(a, b) {
  const ta = significantTokens(a);
  const tb = significantTokens(b);
  if (ta.length === 0 || tb.length === 0) return false;
  return ta.some(t => tb.some(x => x === t || (t.length >= 4 && x.includes(t)) || (x.length >= 4 && t.includes(x))));
}

function extractDomainsFromText(text) {
  const matches = String(text || '').match(/[a-zA-Z0-9._%+-]+@([a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/g) || [];
  const domains = [];
  for (const m of matches) {
    const dom = m.split('@')[1]?.toLowerCase().trim();
    if (dom && !GENERIC_EMAIL_DOMAINS.has(dom)) {
      domains.push(dom);
    }
  }
  return domains;
}

function buildCandidateDomains(client, users = [], comms = []) {
  const prioritized = [];

  // 1. Direct email domains from client record & contacts
  for (const email of [client.main_contact_email, client.secondary_contact_email, ...users.map(u => u.email)]) {
    if (email && email.includes('@')) {
      const dom = email.split('@')[1].toLowerCase().trim();
      if (dom && dom.includes('.') && !GENERIC_EMAIL_DOMAINS.has(dom)) {
        prioritized.push(dom);
      }
    }
  }

  // 2. Domains mentioned inside HubSpot synced email threads (From/To)
  for (const c of comms.slice(0, 20)) {
    for (const dom of extractDomainsFromText(c.summary)) {
      prioritized.push(dom);
    }
  }

  // 3. Normalized company name candidates (.com / .org / hyphenated)
  const cleanName = (client.name || '')
    .replace(/\([^)]*\)/g, '')
    .replace(/,?\s*(LLC|Inc\.?|Corp\.?|Ltd\.?|GmbH|Co\.?|LP|LLP)$/i, '')
    .trim();
  const compactSlug = cleanName.toLowerCase().replace(/[^a-z0-9]/g, '');
  const hyphenSlug = cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

  if (compactSlug.length >= 3) {
    prioritized.push(`${compactSlug}.com`, `${compactSlug}.org`);
  }
  if (hyphenSlug && hyphenSlug !== compactSlug && hyphenSlug.length >= 4) {
    prioritized.push(`${hyphenSlug}.com`, `${hyphenSlug}.org`);
  }

  return [...new Set(prioritized.filter(Boolean))];
}

function trimAtBoundary(text, maxLen = 240) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  const sub = clean.slice(0, maxLen);
  const lastSentenceEnd = Math.max(sub.lastIndexOf('. '), sub.lastIndexOf('! '), sub.lastIndexOf('? '));
  if (lastSentenceEnd >= 75) return sub.slice(0, lastSentenceEnd + 1).trim();
  const lastSpace = sub.lastIndexOf(' ');
  const clipped = (lastSpace >= 50 ? sub.slice(0, lastSpace) : sub).replace(/[,;:\-]+$/, '').trim();
  return /[.!?]$/.test(clipped) ? clipped : `${clipped}.`;
}

function cleanWebSummary(rawDesc, companyName) {
  let desc = decodeHtmlEntities(rawDesc || '')
    .replace(/^welcome to\s+[^,.!]+[,:\s-]*/i, '')
    .replace(/^learn more about\s+[^,.]+(?:,\s*)?/i, '')
    .replace(/^(?:discover|explore|read about|about)\s+[^,.]+(?:,|\s+-)\s*/i, '')
    .replace(/\s*\|\s*.*$/, '')
    .trim();
  if (!desc) return null;
  if (/^(?:the|a|an)\b/i.test(desc)) {
    desc = `${companyName} is ${desc.charAt(0).toLowerCase()}${desc.slice(1)}`;
  } else if (/^(?:global|leading|premier|multinational|independent|nonprofit|innovative|trusted)\b/i.test(desc)) {
    desc = `${companyName} is a ${desc.charAt(0).toLowerCase()}${desc.slice(1)}`;
  } else if (/^(?:conducts|manufactures|provides|offers|delivers|builds|specializes|helps|empowers|serves)\b/i.test(desc)) {
    desc = `${companyName} ${desc.charAt(0).toLowerCase()}${desc.slice(1)}`;
  } else {
    desc = desc.charAt(0).toUpperCase() + desc.slice(1);
  }
  return trimAtBoundary(desc, 250);
}

async function fetchWebsiteMeta(domain, expectedName) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3200);
    const res = await fetch(`https://${domain}`, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0.0.0 Safari/537.36',
        'Accept': 'text/html'
      },
      redirect: 'follow',
      signal: controller.signal
    });
    clearTimeout(timer);
    if (!res.ok) return null;

    const html = (await res.text()).slice(0, 120000);
    const titleRaw = html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1];
    const metaDesc =
      html.match(/<meta[^>]*name=["']description["'][^>]*content=["']([^"']+)["']/i)?.[1] ||
      html.match(/<meta[^>]*content=["']([^"']+)["'][^>]*name=["']description["']/i)?.[1] ||
      html.match(/<meta[^>]*property=["']og:description["'][^>]*content=["']([^"']+)["']/i)?.[1] ||
      html.match(/<meta[^>]*content=["']([^"']+)["'][^>]*property=["']og:description["']/i)?.[1];

    const title = decodeHtmlEntities(titleRaw || '');
    let description = decodeHtmlEntities(metaDesc || '');

    if (!description || description.length < 40) {
      const pMatches = [...html.matchAll(/<p[^>]*>([\s\S]{40,400}?)<\/p>/gi)];
      for (const pm of pMatches) {
        const cleanP = decodeHtmlEntities(stripTags(pm[1]));
        if (cleanP.length >= 45 && !/cookie|privacy|javascript|sign in|log in/i.test(cleanP)) {
          description = cleanP;
          break;
        }
      }
    }

    if (!title && !description) return null;
    if (/domain.*for sale|parked|just a moment|cloudflare|access denied|403 forbidden/i.test(`${title} ${description}`)) {
      return null;
    }

    // Ensure site matches the company unless sourced from verified email domain
    if (expectedName && !tokensOverlap(expectedName, `${domain} ${title} ${description}`)) {
      return null;
    }

    const cleanedDesc = cleanWebSummary(description, expectedName);
    return {
      domain,
      url: `https://${domain}`,
      title: title || expectedName,
      description: cleanedDesc,
      source: 'website'
    };
  } catch {
    return null;
  }
}

async function fetchClearbitMatchedDomain(clientName) {
  const clean = (clientName || '').replace(/\([^)]*\)/g, '').replace(/,?\s*(LLC|Inc\.?|Corp\.?|Ltd\.?|GmbH)$/i, '').trim();
  if (!clean || clean.length < 3) return null;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    const res = await fetch(`https://autocomplete.clearbit.com/v1/companies/suggest?query=${encodeURIComponent(clean)}`, {
      signal: controller.signal
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const list = await res.json();
    if (!Array.isArray(list)) return null;
    const match = list.find(item => item?.domain && tokensOverlap(clean, `${item.name || ''} ${item.domain}`));
    return match?.domain || null;
  } catch {
    return null;
  }
}

async function fetchStrictWikipediaSummary(clientName) {
  const clean = (clientName || '').replace(/\([^)]*\)/g, '').replace(/,?\s*(LLC|Inc\.?|Corp\.?|Ltd\.?|GmbH)$/i, '').trim();
  if (!clean || clean.length < 4) return null;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    const searchRes = await fetch(
      `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(clean)}&format=json&srlimit=3`,
      { headers: { 'User-Agent': 'ClientPulse/1.0' }, signal: controller.signal }
    );
    clearTimeout(timer);
    if (!searchRes.ok) return null;
    const sJson = await searchRes.json();
    const hit = (sJson?.query?.search || []).find(item => tokensOverlap(clean, item.title || ''));
    if (!hit?.title) return null;

    const sumRes = await fetch(
      `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(hit.title.replace(/ /g, '_'))}`,
      { headers: { 'User-Agent': 'ClientPulse/1.0' } }
    );
    if (!sumRes.ok) return null;
    const sum = await sumRes.json();
    if (!sum?.extract || sum.type === 'disambiguation') return null;
    const firstTwo = sum.extract.split(/(?<=\.)\s+/).slice(0, 2).join(' ');
    return {
      domain: null,
      url: sum.content_urls?.desktop?.page || null,
      title: hit.title,
      description: trimAtBoundary(firstTwo, 250),
      source: 'wikipedia'
    };
  } catch {
    return null;
  }
}

export async function fetchClientWebIntel(client, users = [], comms = []) {
  const candidates = buildCandidateDomains(client, users, comms);

  for (const dom of candidates.slice(0, 4)) {
    const site = await fetchWebsiteMeta(dom, client.name);
    if (site && site.description) return site;
  }

  const cbDom = await fetchClearbitMatchedDomain(client.name);
  if (cbDom && !candidates.includes(cbDom)) {
    const cbSite = await fetchWebsiteMeta(cbDom, client.name);
    if (cbSite && cbSite.description) return cbSite;
  }

  const wiki = await fetchStrictWikipediaSummary(client.name);
  if (wiki) return wiki;

  return null;
}

function cleanTopicPhrase(rawSummary) {
  let text = decodeHtmlEntities(String(rawSummary || '').split('\n')[0])
    .replace(/\[HS(?:-(?:MTG|CALL|NOTE))?-\d+\]/gi, '')
    .replace(/\[(Inbound|Outbound)\]/gi, '')
    .replace(/From:\s*\S+\s+To:\s*\S+\s*\|\s*Subject:\s*/gi, '')
    .replace(/\|\s*ID:\s*\d+/gi, '')
    .trim();
  // Repeatedly strip Email:/Re:/Fw:/[EXT] prefixes regardless of order
  for (let i = 0; i < 4; i++) {
    const next = text
      .replace(/^(?:Email|Meeting|Call|Phone Call|Chat|Note)\s*:\s*/i, '')
      .replace(/^(?:(?:Re|Fw|Fwd|External|Convite|Invitation)\s*:\s*|\[EXT\]\s*|\[External\]\s*)/i, '')
      .trim();
    if (next === text) break;
    text = next;
  }
  text = text
    .replace(/\([^)]*@[^)]*\)/g, '')
    .replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, '')
    .replace(/\s*(?:@|-)\s*(?:seg|ter|qua|qui|sex|s[áa]b|dom|mon|tue|wed|thu|fri|sat|sun)\b.*$/i, '')
    .replace(/\s*[-–—]\s*$/, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (
    !text ||
    text.length < 4 ||
    /^(no subject|hubspot meeting|hubspot call|email|meeting|call|call with|meeting with|email with)$/i.test(text)
  ) {
    return null;
  }
  return trimAtBoundary(text, 72).replace(/\.$/, '');
}

function formatTopicList(items = []) {
  const unique = [];
  const seen = new Set();
  for (const item of items) {
    const k = String(item || '').toLowerCase();
    if (!k || seen.has(k)) continue;
    seen.add(k);
    unique.push(item);
    if (unique.length >= 3) break;
  }
  if (unique.length === 0) return '';
  if (unique.length === 1) return unique[0];
  if (unique.length === 2) return `${unique[0]} and ${unique[1]}`;
  return `${unique[0]}, ${unique[1]}, and ${unique[2]}`;
}

function summarizeConversations(comms = [], checkpoints = []) {
  const sortedComms = [...comms].sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));
  const meetings = sortedComms.filter(c => c.type === 'Meeting');
  const emails = sortedComms.filter(c => c.type === 'Email');
  const inbound = emails.filter(c => /\[inbound\]|\bre:|reply|replied|confirmed/i.test(c.summary || ''));

  const recentTopics = [];
  for (const c of sortedComms.slice(0, 10)) {
    const topic = cleanTopicPhrase(c.summary);
    if (topic) recentTopics.push(topic);
  }

  const completedQbrs = checkpoints.filter(cp =>
    (cp.type === 'QBR' || (cp.name || '').toLowerCase().includes('qbr')) &&
    (cp.status === 'Completed' || cp.deck_shared)
  );

  return {
    totalComms: comms.length,
    meetingsCount: meetings.length,
    emailsCount: emails.length,
    inboundCount: inbound.length,
    latestDate: sortedComms[0]?.date ? fmtDateShort(sortedComms[0].date) : null,
    recentTopics,
    qbrCount: completedQbrs.length
  };
}

function summarizeSurveys(projects = []) {
  const isTestOrLib = (name) => {
    const n = (name || '').trim().toLowerCase();
    return !n || /^(test(\s*\d*)?|test\s*survey\s*\d*|my question library|sample.*)$/.test(n) || /\s-\s*test$/i.test(n);
  };
  const prod = projects.filter(p => !isTestOrLib(p.name));
  const pool = prod.length > 0 ? prod : projects;
  const sorted = [...pool].sort((a, b) => {
    const da = new Date(a.last_response_date || a.start_date || a.created_at || 0).getTime();
    const dbDate = new Date(b.last_response_date || b.start_date || b.created_at || 0).getTime();
    return dbDate - da;
  });
  const activeCount = prod.filter(p => /active|published/i.test(p.status || '')).length;
  const nonCopied = sorted.filter(p => !/\s-\s*copied\b/i.test(p.name || ''));
  const titlePool = nonCopied.length > 0 ? nonCopied : sorted;
  const recentTitles = titlePool.slice(0, 3).map(p => ({
    name: p.name,
    status: p.status || 'Active',
    date: fmtDateShort(p.last_response_date || p.start_date || p.created_at)
  }));
  return {
    totalProjects: projects.length,
    productionCount: prod.length,
    onlyTestTemplates: projects.length > 0 && prod.length === 0,
    activeCount,
    recentTitles
  };
}

function formatReadableIndustry(raw) {
  const s = String(raw || '').trim();
  if (!s || /^unknown|no industry$/i.test(s)) return null;
  if (/^agency-usa$/i.test(s)) return 'Market Research Agency (US)';
  if (/^agency-/i.test(s)) return `Market Research Agency (${s.replace(/^agency-/i, '')})`;
  if (/^commercial-/i.test(s)) return `Commercial (${s.replace(/^commercial-/i, '')})`;
  if (/^research-/i.test(s)) return `Research (${s.replace(/^research-/i, '')})`;
  return s;
}

function formatDeterministicOverview(client, webIntel, surveyInfo, convInfo, tickets = [], deals = [], users = []) {
  const name = escapeHtml(client.name);
  const industry = formatReadableIndustry(client.industry);
  const region = client.region || null;
  const license = client.license_type || 'QuestionPro License';
  const acv = Number(client.contract_value || 0);
  const renewalStatus = client.renewal_status || 'Upcoming';
  const renewalDate = client.renewal_date ? fmtDateShort(client.renewal_date) : null;
  const rawCadence = client.usage_cadence || 'Quarterly';
  const cadence = /^annually$/i.test(rawCadence) ? 'Annual' : rawCadence;

  const isChurnedOrInactive =
    client.status === 'Churned' ||
    client.status === 'Inactive' ||
    client.renewal_status === 'Churned' ||
    client.renewal_status === 'Cancelled';

  // Paragraph 1: Executive company identity & commercial posture
  const commercialBits = [
    `<strong>${escapeHtml(license)}</strong>`,
    acv > 0 ? `at <strong>$${acv.toLocaleString()} ACV</strong>` : null,
    renewalDate ? `(${isChurnedOrInactive ? 'ended' : 'renewal'}: <strong>${escapeHtml(renewalStatus)}</strong> · ${escapeHtml(renewalDate)})` : `(${isChurnedOrInactive ? 'status' : 'renewal'}: <strong>${escapeHtml(renewalStatus)}</strong>)`
  ].filter(Boolean).join(' ');

  let p1 = '';
  if (webIntel?.description) {
    const cleanWebDesc = escapeHtml(webIntel.description);
    const metaLabel = [webIntel.domain, industry, region].filter(Boolean).map(escapeHtml).join(' · ');
    p1 = isChurnedOrInactive
      ? `<p><strong>Archived Account (${metaLabel || 'Churned'}):</strong> ${cleanWebDesc} ${name} previously held ${commercialBits} and is now marked <strong>${escapeHtml(client.renewal_status || client.status)}</strong>.</p>`
      : `<p><strong>Company Profile${metaLabel ? ` (${metaLabel})` : ''}:</strong> ${cleanWebDesc} Within QuestionPro, ${name} operates on ${commercialBits} on an expected <strong>${escapeHtml(cadence)}</strong> research cadence.</p>`;
  } else {
    const segmentDesc = [industry, region].filter(Boolean).map(escapeHtml).join(' · ');
    p1 = isChurnedOrInactive
      ? `<p><strong>Archived Account:</strong> <strong>${name}</strong>${segmentDesc ? ` (${segmentDesc})` : ''} previously held ${commercialBits} and is currently marked <strong>${escapeHtml(client.renewal_status || client.status)}</strong>.</p>`
      : `<p><strong>Company Profile:</strong> <strong>${name}</strong>${segmentDesc ? ` (${segmentDesc})` : ''} holds ${commercialBits} with an expected <strong>${escapeHtml(cadence)}</strong> survey cadence.</p>`;
  }

  // Paragraph 2: Product adoption, surveys & active platform users
  const activeUsers = users.filter(u => u.status === 'Active');
  const namedStakeholders = activeUsers
    .filter(u => u.name && !/^User \d+$/i.test(u.name.trim()))
    .slice(0, 3)
    .map(u => escapeHtml(u.name));

  let p2 = '';
  if (surveyInfo.totalProjects > 0) {
    const studyTopics = formatTopicList(surveyInfo.recentTitles.map(s => `"<em>${escapeHtml(s.name)}</em>"`));
    const surveyNarrative = isChurnedOrInactive
      ? `recorded <strong>${surveyInfo.productionCount} historical survey ${surveyInfo.productionCount === 1 ? 'study' : 'studies'}</strong> prior to churn (no longer active)`
      : surveyInfo.onlyTestTemplates
      ? `holds <strong>${surveyInfo.totalProjects} template/test study records</strong> without live production launches yet`
      : `has synced <strong>${surveyInfo.productionCount} survey ${surveyInfo.productionCount === 1 ? 'study' : 'studies'}</strong> (${surveyInfo.activeCount} currently active/published)`;
    const userNarrative = isChurnedOrInactive
      ? ''
      : activeUsers.length > 0
      ? ` Platform participation spans <strong>${activeUsers.length} active user${activeUsers.length === 1 ? '' : 's'}/stakeholder${activeUsers.length === 1 ? '' : 's'}</strong>${namedStakeholders.length > 0 ? `, including ${namedStakeholders.join(', ')}` : ''}.`
      : '';
    p2 = `<p><strong>${isChurnedOrInactive ? 'Historical Footprint' : 'Platform Adoption'}:</strong> ${name} ${surveyNarrative}${studyTopics ? `, including ${studyTopics}` : ''}.${userNarrative}</p>`;
  } else {
    const userNarrative = activeUsers.length > 0
      ? ` Currently <strong>${activeUsers.length} active stakeholder${activeUsers.length === 1 ? '' : 's'}</strong>${namedStakeholders.length > 0 ? ` (${namedStakeholders.join(', ')})` : ''} are associated with the account.`
      : '';
    p2 = `<p><strong>Platform Adoption:</strong> No active QuestionPro survey projects have been synced for ${name} yet.${userNarrative}</p>`;
  }

  // Paragraph 3: Relationship pulse, support & expansion focus for CSM/AM
  const pulseSentences = [];
  if (convInfo.totalComms > 0) {
    const topicsText = formatTopicList(convInfo.recentTopics.map(t => `"${escapeHtml(t)}"`));
    const engagementLead = `Engagement history reflects <strong>${convInfo.totalComms} logged interaction${convInfo.totalComms === 1 ? '' : 's'}</strong> (${convInfo.meetingsCount} meeting${convInfo.meetingsCount === 1 ? '' : 's'}, ${convInfo.inboundCount} inbound customer repl${convInfo.inboundCount === 1 ? 'y' : 'ies'})${convInfo.latestDate ? `, most recently on <strong>${escapeHtml(convInfo.latestDate)}</strong>` : ''}`;
    pulseSentences.push(`${engagementLead}${topicsText ? `, centered around ${topicsText}` : ''}.`);
  } else {
    pulseSentences.push('No HubSpot emails or stakeholder meetings have been logged yet on this account.');
  }

  if (convInfo.qbrCount > 0) {
    pulseSentences.push(`<strong>${convInfo.qbrCount} QBR${convInfo.qbrCount === 1 ? '' : 's'}</strong> completed.`);
  }

  const realSupportTickets = tickets.filter(t => {
    const ty = (t.ticket_type || '').toLowerCase();
    return ty !== 'billing' && ty !== 'meeting';
  });
  const openTickets = realSupportTickets.filter(t => !['resolved', 'closed'].includes((t.status || '').toLowerCase()));
  if (openTickets.length > 0) {
    pulseSentences.push(`Support attention is needed on <strong>${openTickets.length} open ticket${openTickets.length === 1 ? '' : 's'}</strong> (e.g., "${escapeHtml(trimAtBoundary(openTickets[0].title || 'Support Request', 60).replace(/\.$/, ''))}").`);
  } else if (realSupportTickets.length > 0) {
    pulseSentences.push(`All <strong>${realSupportTickets.length} support request${realSupportTickets.length === 1 ? '' : 's'}</strong> are resolved with zero open escalations.`);
  }

  const activeDeals = deals.filter(d => ['Won', 'In Pipeline', 'Pitched'].includes(d.outcome));
  if (activeDeals.length > 0) {
    const d0 = activeDeals[0];
    pulseSentences.push(`Commercial pipeline shows <strong>${activeDeals.length} expansion deal${activeDeals.length === 1 ? '' : 's'}</strong> (latest: ${escapeHtml(d0.name)}${d0.amount ? ` · $${Number(d0.amount).toLocaleString()}` : ''}, ${escapeHtml(d0.outcome)}).`);
  }

  const p3 = `<p><strong>Relationship &amp; Commercial Focus:</strong> ${pulseSentences.join(' ')}</p>`;
  return `${p1}${p2}${p3}`;
}

export async function generateUniqueClientOverview(clientId) {
  const client = await db.get('SELECT * FROM clients WHERE id = ?', [clientId]);
  if (!client) throw new Error('Client not found');

  const [users, projects, comms, tickets, deals, checkpoints] = await Promise.all([
    db.query('SELECT * FROM client_users WHERE client_id = ? ORDER BY name ASC', [clientId]),
    db.query('SELECT * FROM projects WHERE client_id = ? ORDER BY created_at DESC', [clientId]),
    db.query('SELECT * FROM communications WHERE client_id = ? ORDER BY date DESC', [clientId]),
    db.query('SELECT * FROM tickets WHERE client_id = ? ORDER BY created_at DESC', [clientId]),
    db.query('SELECT * FROM deals WHERE client_id = ?', [clientId]),
    db.query('SELECT * FROM checkpoints WHERE client_id = ? ORDER BY date DESC', [clientId])
  ]);

  const webIntel = await fetchClientWebIntel(client, users, comms);
  const surveyInfo = summarizeSurveys(projects);
  const convInfo = summarizeConversations(comms, checkpoints);

  // Optional LLM synthesis via Gemini; fast fallback to structured factual synthesis
  const isChurnedAccount =
    client.status === 'Churned' ||
    client.status === 'Inactive' ||
    client.renewal_status === 'Churned' ||
    client.renewal_status === 'Cancelled';

  let finalOverview = null;
  try {
    const prompt = isChurnedAccount
      ? `Write a concise 3-paragraph HTML archived Account Overview (using only <p>, <strong>, <em> tags, max 130 words) specifically for CHURNED/INACTIVE account "${client.name}" strictly in PAST TENSE. NEVER say surveys are "actively running" or imply an "ongoing partnership".
- Web profile (${webIntel?.domain || 'N/A'}): ${webIntel?.description || 'Not available'}
- Industry/Region/Plan: ${client.industry || 'N/A'}, ${client.region || 'N/A'}, ${client.license_type || 'N/A'} ($${client.contract_value || 0} ACV, Status: ${client.status}, Renewal: ${client.renewal_status || 'Churned'}, Expiry: ${client.renewal_date || 'N/A'})
- Historical Surveys (${surveyInfo.totalProjects} total prior to churn): ${surveyInfo.recentTitles.map(s => `${s.name} (${s.date})`).join('; ') || 'None'}
- Historical Conversations (${convInfo.totalComms} total, ${convInfo.meetingsCount} meetings): ${convInfo.recentTopics.join('; ') || 'None'}`
      : `Write a concise, unique 3-paragraph HTML executive Account Overview (using only <p>, <strong>, <em> tags, max 130 words) specifically for "${client.name}" using ONLY these facts (do NOT invent anything generic):
- Web profile (${webIntel?.domain || 'N/A'}): ${webIntel?.description || 'Not available'}
- Industry/Region/Plan: ${client.industry || 'N/A'}, ${client.region || 'N/A'}, ${client.license_type || 'N/A'} ($${client.contract_value || 0} ACV, ${client.usage_cadence || 'Quarterly'} cadence)
- Surveys (${surveyInfo.totalProjects} total, ${surveyInfo.activeCount} active): ${surveyInfo.recentTitles.map(s => `${s.name} (${s.status}, ${s.date})`).join('; ') || 'None'}
- Conversations (${convInfo.totalComms} total, ${convInfo.meetingsCount} meetings): ${convInfo.recentTopics.join('; ') || 'None'}`;
    const rawLlm = await generateWithAi(prompt, { maxTokens: 350, temperature: 0.2, timeoutMs: 8000 });
    const llmOut = rawLlm ? rawLlm.replace(/^```(?:html)?\s*/i, '').replace(/\s*```$/i, '').trim() : '';
    const hasChurnedActiveContradiction = isChurnedAccount && /\b(actively running|ongoing partnership|commitment to growth)\b/i.test(llmOut);
    if (llmOut && llmOut.includes('<p>') && !isGenericOverviewText(llmOut) && !hasChurnedActiveContradiction) {
      finalOverview = llmOut;
    }
  } catch {}

  if (!finalOverview) {
    finalOverview = formatDeterministicOverview(client, webIntel, surveyInfo, convInfo, tickets, deals, users);
  }

  const nowStr = new Date().toISOString();
  await db.run(
    'UPDATE clients SET overview = ?, updated_at = ? WHERE id = ?',
    [finalOverview, nowStr, clientId]
  );

  return {
    client_id: clientId,
    overview: finalOverview,
    web_intel: webIntel,
    sources: {
      internet: Boolean(webIntel?.description),
      surveys_count: surveyInfo.totalProjects,
      conversations_count: convInfo.totalComms,
      tickets_count: tickets.length
    },
    generated_at: nowStr
  };
}

function extractPreservedWebIntel(existingOverview) {
  const plain = stripTags(decodeHtmlEntities(existingOverview || '')).trim();
  if (!plain) return null;
  const profMatch = plain.match(/^Company Profile\s*(?:\(([^)]+)\))?:\s*([\s\S]*?)(?:\s+Within QuestionPro,|\s+Platform Adoption:|$)/i);
  if (!profMatch) return null;
  const metaParts = (profMatch[1] || '').split('·').map(s => s.trim()).filter(Boolean);
  const domain = metaParts.find(m => m.includes('.')) || null;
  const desc = (profMatch[2] || '').trim();
  if (!desc || /holds .* with an expected/i.test(desc) || isGenericOverviewText(desc)) {
    return domain ? { domain, description: null } : null;
  }
  return { domain, description: desc };
}

function isOverviewStaleAgainstData(client, rels) {
  const plain = stripTags(decodeHtmlEntities(client?.overview || '')).trim();
  if (!plain || isGenericOverviewText(plain)) return true;

  const tickets = Array.isArray(rels?.tickets) ? rels.tickets : [];
  const openTicketCount = tickets.filter(t => {
    const type = (t.ticket_type || '').toLowerCase();
    const title = (t.title || '').toLowerCase();
    if (type === 'billing' || type === 'invoice' || type === 'payment') return false;
    if (title.startsWith('invoice') || title.includes('quote to invoice') || title.includes('cpq edit')) return false;
    return !['Resolved', 'Closed'].includes(t.status);
  }).length;

  const openMatch = plain.match(/(\d+)\s+open\s+tickets?/i);
  if (openMatch && Number(openMatch[1]) !== openTicketCount) return true;
  if (!openMatch && openTicketCount > 0 && /all\s+(?:recent\s+)?support\s+tickets\s+(?:are\s+)?resolved/i.test(plain)) return true;

  const surveyInfo = summarizeSurveys(rels?.projects || []);
  const surveyMatch = plain.match(/synced\s+(\d+)\s+survey\s+stud/i);
  if (surveyMatch && Number(surveyMatch[1]) !== surveyInfo.productionCount) return true;

  if (client.renewal_status) {
    const renMatch = plain.match(/\(renewal:\s*([^·)]+)/i);
    if (renMatch && renMatch[1].trim().toLowerCase() !== String(client.renewal_status).trim().toLowerCase()) {
      return true;
    }
  }
  if (client.renewal_date) {
    const expectedDate = fmtDateShort(client.renewal_date);
    const renDateMatch = plain.match(/\(renewal:\s*[^·)]+·\s*([^)]+)\)/i);
    if (renDateMatch && expectedDate && renDateMatch[1].trim().toLowerCase() !== expectedDate.toLowerCase()) {
      return true;
    }
  }
  return false;
}

/**
 * Fast, offline-safe overview refresh triggered after syncs when underlying facts
 * (open tickets, renewal status/date, survey counts) diverge from stored overview text.
 */
export async function refreshOverviewAfterSync(clientId, existingRels = null) {
  const client = await db.get('SELECT * FROM clients WHERE id = ?', [clientId]);
  if (!client || client.is_manually_locked) return null;

  const rels = existingRels || {
    users: await db.query('SELECT * FROM client_users WHERE client_id = ? ORDER BY name ASC', [clientId]),
    projects: await db.query('SELECT * FROM projects WHERE client_id = ? ORDER BY created_at DESC', [clientId]),
    communications: await db.query('SELECT * FROM communications WHERE client_id = ? ORDER BY date DESC', [clientId]),
    tickets: await db.query('SELECT * FROM tickets WHERE client_id = ? ORDER BY created_at DESC', [clientId]),
    deals: await db.query('SELECT * FROM deals WHERE client_id = ?', [clientId]),
    checkpoints: await db.query('SELECT * FROM checkpoints WHERE client_id = ? ORDER BY date DESC', [clientId])
  };

  if (!isOverviewStaleAgainstData(client, rels)) {
    return null;
  }

  const webIntel = extractPreservedWebIntel(client.overview);
  const surveyInfo = summarizeSurveys(rels.projects || []);
  const convInfo = summarizeConversations(rels.communications || [], rels.checkpoints || []);
  const refreshed = formatDeterministicOverview(
    client,
    webIntel,
    surveyInfo,
    convInfo,
    rels.tickets || [],
    rels.deals || [],
    rels.users || []
  );

  await db.run('UPDATE clients SET overview = ?, updated_at = ? WHERE id = ?', [
    refreshed,
    new Date().toISOString(),
    clientId
  ]);
  return refreshed;
}
