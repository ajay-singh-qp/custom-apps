import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { AsyncLocalStorage } from 'node:async_hooks';
import db from './db.js';
import hubspotClient from './hubspot.js';
import { getPersistentAuthDir, migrateNewestFileIfNeeded, writeFileDurable } from './storagePaths.js';
import { recomputeAndPersistClientHealth } from './clientHealthSync.js';
import { refreshOverviewAfterSync } from './overviewGenerator.js';
import {
  getSuppressedKeySet,
  buildContactSuppressionKeys,
  buildProjectSuppressionKeys,
  buildTicketSuppressionKeys,
  buildCommSuppressionKeys
} from './syncSuppression.js';

export function mapQuestionProTicketStatus(rawStatus, fallback = 'Open') {
  if (rawStatus === null || rawStatus === undefined || rawStatus === '') return fallback;
  const num = Number(rawStatus);
  if (Number.isFinite(num) && String(rawStatus).trim() !== '') {
    // QuestionPro Admin2 / Radar numeric statuses:
    // 5 = Closed, 100 = Closed/Archived/Transcript, 102 = Rejected/Test/Duplicate Closed
    if (num === 5 || num === 100 || num === 102) return 'Closed';
    // 98 = Patched/Resolved/Closed, 99 = Resolved, 101 = Incident Bulk Resolved
    if (num === 98 || num === 99 || num === 101) return 'Resolved';
    // 2, 3, 4, 6, 96, 97 = Assigned / In Dev / Pending QA / Escalated
    if ([2, 3, 4, 6, 96, 97].includes(num)) return 'In Progress';
    // 0, 1 = Open / New
    if (num === 0 || num === 1) return 'Open';
  }
  const s = String(rawStatus).trim().toLowerCase();
  if (/^(closed|cancelled|canceled|invalid|duplicate|rejected)$/.test(s)) return 'Closed';
  if (/^(resolved|patched|fixed|done|completed)$/.test(s)) return 'Resolved';
  if (/^(in[\s_-]*progress|pending|waiting|stalled|assigned|escalated)$/.test(s)) return 'In Progress';
  if (/^(open|new)$/.test(s)) return 'Open';
  return fallback;
}

export function getPreferredDcOrder(region) {
  const reg = String(region || '').trim().toUpperCase();
  if (reg === 'EU' || reg === 'EU REGION') return ['EU', 'US', 'CA', 'AE', 'AU', 'MU'];
  if (reg === 'CANADA' || reg === 'CA') return ['CA', 'US', 'EU', 'AE', 'AU', 'MU'];
  if (reg === 'AMEA' || reg === 'APAC') return ['AE', 'AU', 'MU', 'US', 'EU', 'CA'];
  return ['US', 'CA', 'EU', 'AE', 'AU', 'MU'];
}

function buildOrgSearchCandidates(rawName) {
  const original = String(rawName || '').trim();
  if (!original) return [];
  const seen = new Set();
  const candidates = [];
  const push = (val) => {
    const clean = String(val || '').replace(/\s+/g, ' ').replace(/[,:;\-\s]+$/, '').trim();
    if (clean.length >= 3 && !seen.has(clean.toLowerCase())) {
      seen.add(clean.toLowerCase());
      candidates.push(clean);
    }
  };

  const hasEllipsis = /\.{2,}$/.test(original);
  const noEllipsis = original.replace(/\.{2,}$/, '').trim();
  if (!hasEllipsis) push(original);
  push(noEllipsis);

  // If truncated mid-word with ellipsis, also try dropping the last partial token
  if (hasEllipsis && /\s+\S+$/.test(noEllipsis)) {
    push(noEllipsis.replace(/\s+\S+$/, ''));
  }

  // Strip parenthetical annotations e.g. "(JLL)" or "(Office..."
  push(noEllipsis.replace(/\([^)]*\)?/g, '').trim());

  // Split composite names on "/" e.g. "Crump Life Insurance / Amerilife Group"
  if (noEllipsis.includes('/')) {
    for (const part of noEllipsis.split('/')) {
      push(part);
    }
  }

  // Strip legal suffixes
  push(noEllipsis.replace(/,?\s*\b(Inc|LLC|Ltd|Corp|Corporation|GmbH|Co|LP)\b\.?$/i, '').trim());
  return candidates;
}

function normalizePersonToken(val) {
  return String(val || '')
    .toLowerCase()
    .replace(/@.*$/, '')
    .replace(/[._-]+/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildManagerMatchers(name, email) {
  const full = normalizePersonToken(name);
  const emailNorm = String(email || '').trim().toLowerCase();
  const emailLocal = emailNorm.includes('@') ? normalizePersonToken(emailNorm.split('@')[0]) : '';
  const parts = (full || emailLocal).split(' ').filter(p => p.length >= 2);
  return {
    hasExpected: Boolean(full || emailLocal),
    rawName: String(name || '').trim(),
    emailNorm,
    full,
    emailLocal,
    parts,
    searchToken: emailNorm ? emailNorm.split('@')[0] : String(name || '').trim(),
  };
}

function matchesManagerRecord(mgrObj, matchers) {
  if (!mgrObj || !matchers?.hasExpected) return false;
  const empEmail = String(mgrObj.emailAddr || mgrObj.email || '').trim().toLowerCase();
  if (matchers.emailNorm && empEmail && empEmail === matchers.emailNorm) return true;
  const empNorm = normalizePersonToken(mgrObj.employeeName || mgrObj.name || empEmail);
  if (!empNorm) return false;
  if (matchers.full && empNorm === matchers.full) return true;
  if (matchers.emailLocal && empNorm === matchers.emailLocal) return true;
  if (matchers.parts.length >= 2) {
    return matchers.parts.every(p => empNorm.includes(p));
  }
  return false;
}

function scoreOrgCandidate(org, client) {
  if (!org || !org.id) return -Infinity;
  const origClean = String(client?.name || '').replace(/\.{2,}$/, '').trim().toLowerCase();
  const preferredDc = getPreferredDcOrder(client?.region)[0];
  let score = 0;
  if (org.status === 1) score += 1000;
  const oName = String(org.name || '').trim().toLowerCase();
  if (oName === origClean) score += 400;
  else if (origClean && oName.startsWith(origClean)) score += 260;
  else if (origClean && oName.includes(origClean)) score += 140;
  else if (origClean) score -= 200;
  if (String(org.dc || '').toUpperCase() === preferredDc) score += 50;
  if (org.licenseEndDate) {
    const exp = new Date(org.licenseEndDate).getTime();
    if (!isNaN(exp) && exp > Date.now()) score += 180;
  }
  return score;
}

function pickBestOrgMatch(hits, client) {
  if (!Array.isArray(hits) || hits.length === 0) return null;
  let best = null;
  let bestScore = -Infinity;
  for (const org of hits) {
    const score = scoreOrgCandidate(org, client);
    if (score > bestScore) {
      bestScore = score;
      best = org;
    }
  }
  return best;
}

const PRIMARY_MCP_AUTH_DIR = getPersistentAuthDir('.mcp_auth');
const STORAGE_DIRS = [
  PRIMARY_MCP_AUTH_DIR,
  path.resolve(process.cwd(), '.mcp_auth'),
  path.resolve(process.cwd(), 'data', '.mcp_auth')
];

function ensureDirs() {
  for (const dir of STORAGE_DIRS) {
    if (!fs.existsSync(dir)) {
      try { fs.mkdirSync(dir, { recursive: true }); } catch (e) {}
    }
  }
}

function normalizeMcpLastAccess(ts) {
  if (!ts) return null;
  const d = new Date(ts);
  if (isNaN(d.getTime())) return null;
  // QuestionPro MCP server erroneously shifts lastAccessTs by -8 hours (treating local server time as PST).
  // Correct the 8-hour offset (+8 hours = +28,800,000 ms) so real-time active users reflect accurately.
  const correctedMs = d.getTime() + (8 * 60 * 60 * 1000);
  const now = Date.now();
  const finalMs = Math.min(correctedMs, now);

  // 4 months activity threshold: Any activity older than 4 months is treated as legacy/stale
  const fourMonthsAgo = new Date();
  fourMonthsAgo.setMonth(fourMonthsAgo.getMonth() - 4);
  if (finalMs < fourMonthsAgo.getTime()) {
    return null;
  }

  return new Date(finalMs).toISOString();
}

function classifyTicketType(subject, description, channelId = null) {
  const text = `${subject || ''} ${description || ''}`.toLowerCase();
  
  const billingKeywords = [
    'invoice', 'billing', 'quote', 'subscription', 'payment', 'refund',
    'contract', 'credit card', 'purchase order', 'cancellation', 'pricing',
    'wire transfer', 'cpq', 'ar extension', 'unblock', 'due amount', 'tax exempt',
    'order form', 'renew'
  ];
  if (billingKeywords.some(k => text.includes(k))) {
    return 'Billing';
  }

  const meetingKeywords = [
    'meeting', '[meeting]', 'client call', 'zoom meeting', 'scheduled meeting',
    'quick sync', 'quick connect', 'training enablement', 'csm introduction',
    'account transition', 'qbr'
  ];
  if (meetingKeywords.some(k => text.includes(k))) {
    return 'Meeting';
  }

  const annoyanceKeywords = ['annoyance', '[annoyance', 'feature annoyance', 'usability issue', 'ux friction'];
  if (Number(channelId) === 12 || annoyanceKeywords.some(k => text.includes(k))) {
    return 'Annoyance';
  }

  const bugKeywords = ['bug', 'defect', 'broken', 'error', 'crash', 'glitch', 'exception', 'failure'];
  if (Number(channelId) === 9 || bugKeywords.some(k => text.includes(k))) {
    return 'Bug';
  }

  return 'Support';
}

function parseIsoDateOnly(val) {
  if (!val) return null;
  const s = String(val).trim();
  const isoMatch = s.match(/^(\d{4}-\d{2}-\d{2})/);
  if (isoMatch) return isoMatch[1];
  const d = new Date(s);
  if (isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}

function getInvoiceSortTs(inv) {
  const candidate = inv.licenseEndDate || inv.endDate || inv.expiryDate || inv.paidDate || inv.paymentDate || inv.invoiceDate || inv.dueDate || inv.createdAt || inv.created_at || inv.date;
  if (candidate) {
    const t = new Date(candidate).getTime();
    if (!isNaN(t)) return t;
  }
  const numId = Number(inv.id || inv.invoiceId || 0);
  return isNaN(numId) ? 0 : numId;
}

function classifyInvoiceState(inv) {
  const raw = String(inv.statusText || inv.paymentStatus || inv.status || '').trim().toLowerCase();
  const paidAmt = parseFloat(inv.paidAmount ?? 0);
  const dueAmt = parseFloat(inv.dueAmount ?? 0);
  if (['void', 'voided', 'cancelled', 'canceled', 'refunded', 'failed', '3', '5', '99'].includes(raw)) {
    return 'void';
  }
  if ((raw === '0' || !raw) && paidAmt <= 0 && dueAmt <= 0 && !inv.paidDate) {
    return 'void';
  }
  if (['paid', 'settled', 'completed', 'active', '1', '2', '4', '6'].includes(raw) || paidAmt > 0) {
    return 'paid';
  }
  return 'open';
}

export async function applyOrgRenewalAndInvoices(client, orgDetails, nowStr = new Date().toISOString(), options = {}) {
  if (!client || !orgDetails) return;
  const clientId = client.id;
  const org = orgDetails.org || null;
  const invoices = Array.isArray(orgDetails.invoices) ? orgDetails.invoices : [];
  const orgChanged = Boolean(options?.orgChanged);

  const validInvoices = invoices
    .filter(inv => inv && classifyInvoiceState(inv) !== 'void')
    .sort((a, b) => getInvoiceSortTs(b) - getInvoiceSortTs(a));

  const paidInvoices = validInvoices.filter(inv => classifyInvoiceState(inv) === 'paid');
  const getInvEnd = (inv) => parseIsoDateOnly(inv?.licenseEndDate || inv?.endDate || inv?.expiryDate || inv?.billingEnd || inv?.subscriptionEndDate || inv?.termEndDate || inv?.periodEnd);
  const getInvStart = (inv) => parseIsoDateOnly(inv?.licenseStartDate || inv?.startDate || inv?.billingStart || inv?.subscriptionStartDate || inv?.termStartDate || inv?.periodStart);
  const latestDatedPaidInv = paidInvoices.find(inv => Boolean(getInvEnd(inv))) || null;
  const latestDatedValidInv = validInvoices.find(inv => Boolean(getInvEnd(inv))) || null;
  const latestInvoice = latestDatedPaidInv || latestDatedValidInv || paidInvoices[0] || validInvoices[0] || null;

  // Remove previously imported voided/cancelled billing invoices (e.g. status=99)
  for (const inv of invoices) {
    if (!inv || classifyInvoiceState(inv) !== 'void') continue;
    const rawInvId = String(inv.id || inv.invoiceId || inv.invoiceNumber || '').trim();
    if (rawInvId) {
      await db.run("DELETE FROM tickets WHERE client_id = ? AND external_id = ? AND LOWER(ticket_type) = 'billing'", [
        clientId,
        `qp_inv_${rawInvId}`
      ]);
    }
  }

  // Persist synced invoices into billing tickets so Payments tab reflects latest invoices
  const suppressedInvTickets = await getSuppressedKeySet(clientId, 'ticket');
  for (const inv of validInvoices.slice(0, 15)) {
    const rawInvId = String(inv.id || inv.invoiceId || inv.invoiceNumber || '').trim();
    if (!rawInvId) continue;
    const extId = `qp_inv_${rawInvId}`;
    const state = classifyInvoiceState(inv);
    const paidAmt = parseFloat(inv.paidAmount ?? 0);
    const rawAmt = parseFloat(inv.amount ?? inv.totalAmount ?? inv.total ?? 0);
    const invAmount = paidAmt > 10 ? paidAmt : (paidAmt > 0 && paidAmt <= 10 ? 0 : rawAmt);
    const invStart = parseIsoDateOnly(inv.licenseStartDate || inv.startDate || inv.billingStart);
    const invEnd = parseIsoDateOnly(inv.licenseEndDate || inv.endDate || inv.expiryDate || inv.billingEnd);
    const invDate = inv.paidDate || inv.paymentDate || inv.invoiceDate || inv.createdAt || inv.created_at || nowStr;
    const titleParts = [`Invoice #${inv.invoiceNumber || rawInvId}`];
    if (!isNaN(invAmount) && invAmount > 0) titleParts.push(`($${invAmount.toLocaleString()})`);
    if (invStart && invEnd) titleParts.push(`${invStart} to ${invEnd}`);
    else if (invEnd) titleParts.push(`Expires ${invEnd}`);
    const title = titleParts.join(' · ');
    if (buildTicketSuppressionKeys({ external_id: extId, title }).some(k => suppressedInvTickets.has(k))) {
      continue;
    }
    const ticketStatus = state === 'paid' ? 'Closed' : 'Open';
    const desc = `QuestionPro Invoice ${rawInvId} | Status: ${state === 'paid' ? 'Paid' : 'Pending'}${!isNaN(invAmount) && invAmount > 0 ? ` | Amount: $${invAmount}` : ''}${invStart ? ` | Start: ${invStart}` : ''}${invEnd ? ` | Expiry: ${invEnd}` : ''}`;

    const existingInv = await db.get(
      'SELECT id FROM tickets WHERE client_id = ? AND external_id = ?',
      [clientId, extId]
    );
    if (existingInv) {
      await db.run(
        'UPDATE tickets SET title = ?, description = ?, status = ?, ticket_type = ?, updated_at = ? WHERE id = ?',
        [title, desc, ticketStatus, 'Billing', nowStr, existingInv.id]
      );
    } else {
      await db.run(
        `INSERT INTO tickets (client_id, external_id, title, description, status, priority, ticket_type, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 'Medium', 'Billing', ?, ?)`,
        [clientId, extId, title, desc, ticketStatus, invDate, nowStr]
      );
    }
  }

  if (client.is_manually_locked) return;

  const invStart = latestInvoice ? getInvStart(latestInvoice) : null;
  const invEnd = latestInvoice ? getInvEnd(latestInvoice) : null;
  const orgStart = org ? parseIsoDateOnly(org.licenseStartDate) : null;
  const orgEnd = org ? parseIsoDateOnly(org.licenseEndDate) : null;

  // Prefer whichever expiry date is furthest in the future between org metadata and latest paid invoice
  let nextExpiry = orgEnd || invEnd || null;
  if (orgEnd && invEnd) {
    nextExpiry = new Date(invEnd) > new Date(orgEnd) ? invEnd : orgEnd;
  }
  let nextStart = (nextExpiry === invEnd && invStart) ? invStart : (orgStart || invStart || null);

  const prevExpiry = parseIsoDateOnly(client.renewal_date);
  const currentRenewalStatus = (client.renewal_status || '').trim();

  // Protect manually-advanced Renewed dates unless the Org ID itself changed during re-verification
  const effectiveNextExpiry = (
    !orgChanged &&
    currentRenewalStatus === 'Renewed' &&
    prevExpiry &&
    (!nextExpiry || new Date(nextExpiry) < new Date(prevExpiry))
  ) ? prevExpiry : nextExpiry;

  // Never store a License Start Date that is strictly after License Expiry Date
  if (nextStart && effectiveNextExpiry && new Date(nextStart) > new Date(effectiveNextExpiry)) {
    const prevStart = parseIsoDateOnly(client.contract_start);
    if (invStart && new Date(invStart) <= new Date(effectiveNextExpiry)) {
      nextStart = invStart;
    } else if (prevStart && new Date(prevStart) <= new Date(effectiveNextExpiry)) {
      nextStart = prevStart;
    } else {
      nextStart = null;
    }
  }

  const hasFutureValidTerm = Boolean(
    effectiveNextExpiry && new Date(effectiveNextExpiry).getTime() >= Date.now()
  );
  // Only treat Cancelled/Churned as terminal if QuestionPro does NOT show an active org with a future term
  const isTerminalCancel = ['Cancelled', 'Churned'].includes(currentRenewalStatus) && !(org?.status === 1 && hasFutureValidTerm);
  // Avoid flipping a live Renewed/Active account to Inactive if a secondary/legacy org record had status=0
  const orgStatus = org
    ? (org.status === 1
      ? 'Active'
      : ((hasFutureValidTerm || ['Renewed', 'Upgraded'].includes(currentRenewalStatus)) && client.status === 'Active'
        ? client.status
        : 'Inactive'))
    : client.status;

  // Prefer whichever expiry date is furthest in the future between org metadata and latest paid invoice
  const updates = [];
  const params = [];
  if (orgStatus) {
    updates.push('status = ?');
    params.push(orgStatus);
    if (orgStatus === 'Active' && ['Churned', 'Inactive'].includes(client.status)) {
      updates.push('explicit_cancellation_intent = ?', 'ai_summary = ?', 'overview = ?');
      params.push(false, null, null);
    }
  }
  if (nextStart) {
    updates.push('contract_start = ?');
    params.push(nextStart);
  }
  if (effectiveNextExpiry) {
    updates.push('renewal_date = ?');
    params.push(effectiveNextExpiry);
  }

  const latestAmountInv = paidInvoices.find(inv => {
    const p = parseFloat(inv.paidAmount ?? 0);
    const a = parseFloat(inv.amount ?? inv.totalAmount ?? inv.total ?? 0);
    return Boolean(getInvEnd(inv)) && (p > 10 || a > 10);
  }) || paidInvoices.find(inv => {
    const p = parseFloat(inv.paidAmount ?? 0);
    const a = parseFloat(inv.amount ?? inv.totalAmount ?? inv.total ?? 0);
    return p > 10 || (a > 0 && p === 0 && inv.endDate);
  }) || paidInvoices[0] || validInvoices[0] || null;

  if (latestAmountInv && (!client.contract_value || Number(client.contract_value) <= 0 || orgChanged)) {
    const paidVal = parseFloat(latestAmountInv.paidAmount ?? 0);
    const rawVal = parseFloat(latestAmountInv.amount ?? latestAmountInv.totalAmount ?? latestAmountInv.total ?? 0);
    const invVal = paidVal > 10 ? paidVal : (paidVal > 0 && paidVal <= 10 ? 0 : rawVal);
    if (!isNaN(invVal) && invVal > 0) {
      updates.push('contract_value = ?');
      params.push(invVal);
    }
  }

  if (effectiveNextExpiry && !isTerminalCancel) {
    const expiryAdvanced = prevExpiry ? new Date(effectiveNextExpiry) > new Date(prevExpiry) : false;
    const daysUntilExpiry = Math.round((new Date(effectiveNextExpiry).getTime() - Date.now()) / 86400000);
    const daysSinceStart = nextStart ? Math.round((Date.now() - new Date(nextStart).getTime()) / 86400000) : 999;

    const distinctPaidEndDates = new Set(
      paidInvoices
        .map(inv => getInvEnd(inv))
        .filter(Boolean)
    );
    const hasMultiCyclePaidRenewal = distinctPaidEndDates.size >= 2 && daysUntilExpiry > 90;
    const hasPaidTermMatchingExpiry = paidInvoices.some(inv => getInvEnd(inv) === effectiveNextExpiry);

    let nextRenewalStatus = null;
    if (daysUntilExpiry < 0) {
      if (!['Upgraded'].includes(currentRenewalStatus)) {
        nextRenewalStatus = 'Overdue';
      }
    } else if (
      expiryAdvanced ||
      hasMultiCyclePaidRenewal ||
      (hasPaidTermMatchingExpiry && (currentRenewalStatus === 'Overdue' || daysUntilExpiry > 90)) ||
      (currentRenewalStatus === 'Overdue' && daysUntilExpiry > 90)
    ) {
      nextRenewalStatus = 'Renewed';
    } else if (
      (daysUntilExpiry <= 90 &&
      daysSinceStart > 120 &&
      !['Renewed', 'Upcoming', 'Likely to Renew', 'Upgraded'].includes(currentRenewalStatus)) ||
      (currentRenewalStatus === 'Overdue' && daysUntilExpiry <= 90)
    ) {
      nextRenewalStatus = 'Upcoming';
    }

    if (nextRenewalStatus && nextRenewalStatus !== currentRenewalStatus) {
      updates.push('renewal_status = ?', 'renewal_status_changed_at = ?');
      params.push(nextRenewalStatus, nowStr);
    }

    if (expiryAdvanced) {
      const dedupTitle = `Contract Renewed through ${nextExpiry}`;
      const existingEvent = await db.get(
        'SELECT id FROM timeline_events WHERE client_id = ? AND title = ?',
        [clientId, dedupTitle]
      );
      if (!existingEvent) {
        await db.run(
          `INSERT INTO timeline_events (client_id, event_date, title, description, event_type, remind_me, created_at)
           VALUES (?, ?, ?, ?, 'Renewal', false, ?)`,
          [
            clientId,
            nextStart || nowStr,
            dedupTitle,
            `Synced new contract term${nextStart ? ` (${nextStart} to ${nextExpiry})` : ` (Expiry: ${nextExpiry})`}${latestInvoice ? ` from Invoice #${latestInvoice.invoiceNumber || latestInvoice.id}` : ''}.`,
            nowStr
          ]
        );
      }
    }
  }

  if (updates.length > 0) {
    updates.push('updated_at = ?');
    params.push(nowStr, clientId);
    await db.run(`UPDATE clients SET ${updates.join(', ')} WHERE id = ?`, params);
  }
}

const mcpAuthStorage = new AsyncLocalStorage();

export function runWithMcpAuth(authCtx, fn) {
  return mcpAuthStorage.run(
    authCtx || { accessToken: null, refreshToken: null, clientId: null, clientSecret: null },
    fn
  );
}

export function runWithMcpServerCredentials(fn) {
  return mcpAuthStorage.run({ useServerCredentials: true }, fn);
}

function defaultSyncStatus() {
  return {
    is_syncing: false,
    progress: 0,
    processed: 0,
    total: 0,
    success_count: 0,
    failed_count: 0,
    current_client: null,
    message: 'Sync has not started.',
    completed: false,
    completed_at: null,
    error: null
  };
}

class MCPClient {
  constructor() {
    this.MCP_SERVER_URL = 'https://mcp.questionpro.com/admin2';
    this.OAUTH_AUTHORIZE = 'https://mcp.questionpro.com/oauth/authorize';
    this.OAUTH_TOKEN = 'https://mcp.questionpro.com/oauth/token';
    this.OAUTH_REGISTER = 'https://mcp.questionpro.com/oauth/register';

    this.clientId = null;
    this.clientSecret = null;
    this.clientsByRedirect = {};
    this.accessToken = null;
    this.refreshToken = null;

    this.syncStates = new Map();
    this.activeSyncPromises = new Map();
    this._throttleChain = Promise.resolve();
    this._lastCallAt = 0;

    this.cachedTools = [
      'get_employee_by_name', 'search_employees', 'list_account_managers',
      'list_account_executives', 'list_customer_success_managers', 'list_sales_teams',
      'list_products', 'get_org_by_id', 'search_organizations', 'get_managers_for_org',
      'get_orgs_by_manager', 'get_org_details', 'get_user_by_id', 'search_users',
      'get_managers_for_user', 'get_user_details', 'search_analytics_accounts',
      'list_radar_channels', 'list_radar_products', 'list_radar_issue_types',
      'list_radar_severities', 'list_radar_capabilities', 'list_radar_milestones',
      'create_radar_ticket', 'update_radar_ticket', 'get_purchase_order_by_id',
      'search_purchase_orders', 'get_search_data_centers', 'search_global',
      'get_survey_by_id', 'search_surveys', 'get_ticket_by_id', 'search_tickets'
    ];

    this.loadClientRegistrations();
  }

  _syncKey(userId = null) {
    return userId == null ? 'server' : `user_${userId}`;
  }

  getSyncStatus(userId = null) {
    const key = this._syncKey(userId);
    const state = this.syncStates.get(key);
    return state ? { ...state } : defaultSyncStatus();
  }

  isUserSyncing(userId = null) {
    return Boolean(this.syncStates.get(this._syncKey(userId))?.is_syncing);
  }

  cancelSync(userId = null) {
    const key = this._syncKey(userId);
    const state = this.syncStates.get(key);
    if (state && state.is_syncing) {
      state.cancelled = true;
      state.is_syncing = false;
      state.completed = true;
      state.completed_at = new Date().toISOString();
      state.message = `Sync stopped (${state.processed}/${state.total} processed).`;
      return { ...state };
    }
    return state ? { ...state } : { is_syncing: false };
  }

  loadClientRegistrations() {
    ensureDirs();
    migrateNewestFileIfNeeded(path.join(PRIMARY_MCP_AUTH_DIR, 'client.json'), ['.mcp_auth/client.json', 'data/.mcp_auth/client.json']);
    migrateNewestFileIfNeeded(
      path.join(PRIMARY_MCP_AUTH_DIR, 'clients_by_redirect.json'),
      ['.mcp_auth/clients_by_redirect.json', 'data/.mcp_auth/clients_by_redirect.json']
    );

    for (const dir of STORAGE_DIRS) {
      const regFile = path.join(dir, 'clients_by_redirect.json');
      if (fs.existsSync(regFile)) {
        try {
          const map = JSON.parse(fs.readFileSync(regFile, 'utf8'));
          if (map && typeof map === 'object') {
            this.clientsByRedirect = { ...map, ...this.clientsByRedirect };
          }
        } catch (e) {}
      }

      const clientFile = path.join(dir, 'client.json');
      if (!this.clientId && fs.existsSync(clientFile)) {
        try {
          const data = JSON.parse(fs.readFileSync(clientFile, 'utf8'));
          this.clientId = data.client_id;
          this.clientSecret = data.client_secret;
        } catch (e) {}
      }
    }
  }

  loadCredentials() {
    this.loadClientRegistrations();
    migrateNewestFileIfNeeded(path.join(PRIMARY_MCP_AUTH_DIR, 'tokens.json'), ['.mcp_auth/tokens.json', 'data/.mcp_auth/tokens.json']);
    for (const dir of STORAGE_DIRS) {
      const tokenFile = path.join(dir, 'tokens.json');
      if (!this.accessToken && fs.existsSync(tokenFile)) {
        try {
          const data = JSON.parse(fs.readFileSync(tokenFile, 'utf8'));
          this.accessToken = data.access_token;
          this.refreshToken = data.refresh_token;
        } catch (e) {}
      }
    }
  }

  _getActiveAuth() {
    const store = mcpAuthStorage.getStore();
    if (store && !store.useServerCredentials) {
      return store;
    }
    if (store && store.useServerCredentials) {
      this.loadCredentials();
      return {
        accessToken: this.accessToken,
        refreshToken: this.refreshToken,
        clientId: this.clientId,
        clientSecret: this.clientSecret,
        isServerStore: true,
      };
    }
    return { accessToken: null, refreshToken: null, clientId: null, clientSecret: null, isUnscoped: true };
  }

  saveTokens(tokens) {
    this.accessToken = tokens.access_token || this.accessToken;
    this.refreshToken = tokens.refresh_token || this.refreshToken;
    ensureDirs();
    const payload = JSON.stringify({
      access_token: this.accessToken,
      refresh_token: this.refreshToken
    }, null, 2);

    for (const dir of STORAGE_DIRS) {
      try {
        writeFileDurable(path.join(dir, 'tokens.json'), payload);
      } catch (e) {}
    }
  }

  clearTokens() {
    this.accessToken = null;
    this.refreshToken = null;
    for (const dir of STORAGE_DIRS) {
      const tokenFile = path.join(dir, 'tokens.json');
      try {
        if (fs.existsSync(tokenFile)) fs.unlinkSync(tokenFile);
      } catch (e) {}
    }
  }

  saveClientConfig(clientId, clientSecret, redirectUri = null) {
    if (!redirectUri) {
      this.clientId = clientId;
      this.clientSecret = clientSecret;
    }
    ensureDirs();

    if (redirectUri) {
      this.clientsByRedirect[redirectUri] = {
        client_id: clientId,
        client_secret: clientSecret || null
      };
      const mapPayload = JSON.stringify(this.clientsByRedirect, null, 2);
      for (const dir of STORAGE_DIRS) {
        try {
          writeFileDurable(path.join(dir, 'clients_by_redirect.json'), mapPayload);
        } catch (e) {}
      }
      return;
    }

    const payload = JSON.stringify({
      client_id: clientId,
      client_secret: clientSecret
    }, null, 2);

    for (const dir of STORAGE_DIRS) {
      try {
        writeFileDurable(path.join(dir, 'client.json'), payload);
      } catch (e) {}
    }
  }

  async ensureClientRegistered(redirectUri) {
    this.loadClientRegistrations();

    if (redirectUri && this.clientsByRedirect[redirectUri]?.client_id) {
      return {
        clientId: this.clientsByRedirect[redirectUri].client_id,
        clientSecret: this.clientsByRedirect[redirectUri].client_secret || null,
      };
    }

    // Legacy client.json was registered against localhost:3000; keep it only for localhost:3000 callbacks
    if (
      this.clientId &&
      (!redirectUri || /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/api\/mcp\/auth\/callback$/i.test(redirectUri))
    ) {
      if (redirectUri) {
        this.saveClientConfig(this.clientId, this.clientSecret, redirectUri);
      }
      return { clientId: this.clientId, clientSecret: this.clientSecret || null };
    }

    try {
      const res = await fetch(this.OAUTH_REGISTER, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client_name: 'ClientPulse CSM Dashboard',
          redirect_uris: [redirectUri],
          grant_types: ['authorization_code', 'refresh_token'],
          response_types: ['code'],
          token_endpoint_auth_method: 'none',
          scope: 'openid profile email'
        })
      });

      if (res.ok) {
        const data = await res.json();
        this.saveClientConfig(data.client_id, data.client_secret, redirectUri);
        return { clientId: data.client_id, clientSecret: data.client_secret || null };
      }
    } catch (e) {}

    return { clientId: this.clientId || 'clientpulse_app', clientSecret: this.clientSecret || null };
  }

  async getAuthUrl(redirectUri) {
    const { clientId, clientSecret } = await this.ensureClientRegistered(redirectUri);

    const pkceVerifier = crypto.randomBytes(32).toString('base64url');
    const pkceChallenge = crypto.createHash('sha256').update(pkceVerifier).digest('base64url');
    const state = crypto.randomBytes(16).toString('hex');

    const params = new URLSearchParams({
      response_type: 'code',
      client_id: clientId,
      redirect_uri: redirectUri,
      state,
      code_challenge: pkceChallenge,
      code_challenge_method: 'S256',
      scope: 'openid profile email'
    });

    return {
      url: `${this.OAUTH_AUTHORIZE}?${params.toString()}`,
      clientId,
      clientSecret,
      pkceVerifier,
      state,
    };
  }

  async handleOAuthCallback({ code, state, expectedState, redirectUri, clientId, clientSecret, pkceVerifier }) {
    if (!expectedState || state !== expectedState) {
      throw new Error('Invalid OAuth state — possible CSRF attack');
    }

    const activeClientId = clientId || (await this.ensureClientRegistered(redirectUri)).clientId;
    const payload = new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: redirectUri,
      client_id: activeClientId,
      code_verifier: pkceVerifier || ''
    });
    if (clientSecret) {
      payload.append('client_secret', clientSecret);
    }

    const res = await fetch(this.OAUTH_TOKEN, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: payload.toString()
    });

    if (res.ok) {
      const tokens = await res.json();
      return {
        access_token: tokens.access_token || null,
        refresh_token: tokens.refresh_token || null,
        client_id: activeClientId,
        client_secret: clientSecret || null,
      };
    }

    const errText = await res.text();
    console.error('QuestionPro OAuth token exchange failed:', res.status, errText);
    return null;
  }

  async refreshAccessToken() {
    const auth = this._getActiveAuth();
    this.loadClientRegistrations();
    const clientId = auth.clientId || this.clientId;
    const clientSecret = auth.clientSecret ?? this.clientSecret;
    if (!auth.refreshToken || !clientId) return false;

    try {
      const params = new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: auth.refreshToken,
        client_id: clientId
      });
      if (clientSecret) params.append('client_secret', clientSecret);

      const res = await fetch(this.OAUTH_TOKEN, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: params.toString()
      });

      if (res.ok) {
        const tokens = await res.json();
        if (auth.isServerStore) {
          this.saveTokens(tokens);
        } else {
          auth.accessToken = tokens.access_token || auth.accessToken;
          auth.refreshToken = tokens.refresh_token || auth.refreshToken;
          auth.refreshed = true;
        }
        return true;
      }
      return false;
    } catch (err) {
      return false;
    }
  }

  getStatus() {
    const auth = this._getActiveAuth();
    const hasToken = Boolean(auth.accessToken || auth.refreshToken);
    return {
      authenticated: hasToken,
      connected: hasToken,
      is_authenticated: hasToken,
      available_tools: this.cachedTools,
      server_url: this.MCP_SERVER_URL
    };
  }

  async connect() {
    const auth = this._getActiveAuth();
    if (!auth.accessToken && auth.refreshToken) {
      await this.refreshAccessToken();
    }
    if (!auth.accessToken) {
      throw new Error('Not authenticated. Complete OAuth flow first.');
    }
    return {
      status: 'connected',
      tools: this.cachedTools
    };
  }

  async disconnect() {
    const auth = this._getActiveAuth();
    if (auth.isServerStore) {
      this.accessToken = null;
    } else {
      auth.accessToken = null;
      auth.refreshToken = null;
      auth.cleared = true;
    }
    return { status: 'disconnected' };
  }

  async _acquireRateSlot(minGapMs = 90) {
    const waitTask = this._throttleChain.then(async () => {
      const elapsed = Date.now() - (this._lastCallAt || 0);
      if (elapsed < minGapMs) {
        await new Promise((resolve) => setTimeout(resolve, minGapMs - elapsed));
      }
      this._lastCallAt = Date.now();
    });
    this._throttleChain = waitTask.catch(() => {});
    return waitTask;
  }

  async callTool(toolName, args = {}, attempt = 0) {
    const auth = this._getActiveAuth();
    if (!auth.accessToken && auth.refreshToken) {
      await this.refreshAccessToken();
    }
    if (!auth.accessToken) {
      throw new Error('Not authenticated with QuestionPro MCP.');
    }

    await this._acquireRateSlot();

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);

    try {
      const res = await fetch(this.MCP_SERVER_URL, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${auth.accessToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          method: 'tools/call',
          params: {
            name: toolName,
            arguments: args
          },
          id: Date.now()
        }),
        signal: controller.signal
      });

      if (!res.ok) {
        if (res.status === 401 && auth.refreshToken) {
          clearTimeout(timer);
          const refreshed = await this.refreshAccessToken();
          if (refreshed) {
            return this.callTool(toolName, args, attempt);
          }
        }
        if (res.status === 429 && attempt < 3) {
          clearTimeout(timer);
          await new Promise((resolve) => setTimeout(resolve, 1600 * (attempt + 1)));
          return this.callTool(toolName, args, attempt + 1);
        }
        const errText = await res.text();
        if (res.status === 401) {
          if (auth.isServerStore) {
            this.clearTokens();
          } else {
            auth.accessToken = null;
            auth.refreshToken = null;
            auth.cleared = true;
          }
        }
        throw new Error(`MCP tool ${toolName} failed (${res.status}): ${errText}`);
      }

      // Parse SSE chunk stream
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const match = buffer.match(/data:\s*({[\s\S]*})/);
        if (match) {
          try {
            const json = JSON.parse(match[1]);
            reader.cancel();
            clearTimeout(timer);
            if (json.error) {
              const errMsg = json.error.message || JSON.stringify(json.error);
              if (/429|ThrottlerException|Too Many Requests/i.test(errMsg) && attempt < 3) {
                await new Promise((resolve) => setTimeout(resolve, 1600 * (attempt + 1)));
                return this.callTool(toolName, args, attempt + 1);
              }
              throw new Error(errMsg);
            }
            const content = json.result?.content;
            if (Array.isArray(content) && content.length > 0 && content[0].text) {
              try {
                const parsedContent = JSON.parse(content[0].text);
                if (
                  parsedContent &&
                  typeof parsedContent === 'object' &&
                  (parsedContent.statusCode === 429 || /ThrottlerException|Too Many Requests/i.test(parsedContent.message || ''))
                ) {
                  if (attempt < 3) {
                    await new Promise((resolve) => setTimeout(resolve, 1600 * (attempt + 1)));
                    return this.callTool(toolName, args, attempt + 1);
                  }
                  throw new Error(parsedContent.message || 'MCP 429 Too Many Requests');
                }
                return parsedContent;
              } catch (innerErr) {
                if (/429|ThrottlerException|Too Many Requests/i.test(innerErr?.message || '')) throw innerErr;
                return content[0].text;
              }
            }
            return json.result;
          } catch (e) {
            if (/429|ThrottlerException|Too Many Requests/i.test(e?.message || '') || e?.message?.startsWith?.('MCP ')) {
              throw e;
            }
            // Keep reading until JSON is complete
          }
        }
      }
      clearTimeout(timer);
      return null;
    } catch (err) {
      clearTimeout(timer);
      if (err.name === 'AbortError') {
        throw new Error(`MCP tool ${toolName} timed out after 15s`);
      }
      if (/429|ThrottlerException|Too Many Requests/i.test(err.message || '') && attempt < 3) {
        await new Promise((resolve) => setTimeout(resolve, 1600 * (attempt + 1)));
        return this.callTool(toolName, args, attempt + 1);
      }
      throw err;
    }
  }

  async verifyOrgAgainstManagers(orgId, dcOrder, csmMatchers, amMatchers) {
    if (!orgId) return { matchScore: 0, isMismatch: false, hasManagers: false };
    try {
      const res = await this.callTool('get_managers_for_org', { orgId: Number(orgId), dcName: dcOrder });
      const mgrs = res?.managers || res || {};
      const csm = mgrs.csm || null;
      const am = mgrs.am || null;
      const ae = mgrs.ae || null;
      const hasManagers = Boolean(csm || am || ae);
      const csmMatched = csmMatchers?.hasExpected ? matchesManagerRecord(csm, csmMatchers) : false;
      const amMatched = amMatchers?.hasExpected
        ? (matchesManagerRecord(am, amMatchers) || matchesManagerRecord(ae, amMatchers))
        : false;
      const matchScore = (csmMatched ? 2 : 0) + (amMatched ? 2 : 0);
      const expectedAny = Boolean(csmMatchers?.hasExpected || amMatchers?.hasExpected);
      const isMismatch = Boolean(expectedAny && hasManagers && matchScore === 0);
      return { csmMatched, amMatched, matchScore, hasManagers, isMismatch, managers: mgrs };
    } catch {
      return { matchScore: 0, isMismatch: false, hasManagers: false };
    }
  }

  async resolveOrganizationForClient(client, dcOrder, managerContext = {}) {
    if (!client?.name) return null;
    const { csmMatchers, amMatchers } = managerContext;
    const candidates = buildOrgSearchCandidates(client.name);
    const byOrgId = new Map();
    const exactEmailOrgIds = new Set();
    const addHits = (hits) => {
      if (!Array.isArray(hits)) return;
      for (const o of hits) {
        if (o && o.id && !byOrgId.has(Number(o.id))) {
          byOrgId.set(Number(o.id), o);
        }
      }
    };

    // Pass 0: Exact Primary Contact Email match first (never match random orgs sharing only a domain)
    const primaryEmail = String(client.main_contact_email || client.primary_user_email || '').trim().toLowerCase();
    if (primaryEmail && primaryEmail.includes('@')) {
      try {
        const userHits = await this.callTool('search_users', {
          name: primaryEmail,
          dcName: dcOrder,
          limit: 10
        });
        const exactUser = Array.isArray(userHits)
          ? userHits.find((u) => u?.organizationId && String(u.email || '').trim().toLowerCase() === primaryEmail)
          : null;
        if (exactUser?.organizationId) {
          const matchedOrgId = Number(exactUser.organizationId);
          exactEmailOrgIds.add(matchedOrgId);
          const orgObj = await this.callTool('get_org_by_id', { orgId: matchedOrgId, dcName: dcOrder });
          if (orgObj && orgObj.id) addHits([orgObj]);
        }
      } catch (e) {
        console.warn(`[MCP] exact primary email lookup notice for ${client.name}:`, e.message);
      }
    }

    // Pass 1: Search ACTIVE orgs by name AND search by CSM/AM manager portfolio
    for (const candidate of candidates) {
      try {
        const res = await this.callTool('search_organizations', {
          name: candidate,
          status: 1,
          dcName: dcOrder,
          limit: 30
        });
        addHits(res);
      } catch (e) {
        console.warn(`[MCP] search_organizations(active) notice for "${candidate}":`, e.message);
      }
    }

    const nameTokens = String(client.name || '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter(t => t.length >= 3);

    const lookupByManager = async (matcher, managerType) => {
      if (!matcher?.hasExpected || !matcher.searchToken) return;
      try {
        const orgs = await this.callTool('get_orgs_by_manager', {
          managerName: matcher.searchToken,
          managerType,
          dcName: dcOrder
        });
        if (Array.isArray(orgs)) {
          addHits(
            orgs.filter(o => {
              const oName = String(o?.name || '').toLowerCase();
              return nameTokens.some(tok => oName.includes(tok));
            })
          );
        }
      } catch (e) {
        console.warn(`[MCP] get_orgs_by_manager(${managerType}) notice:`, e.message);
      }
    };

    await lookupByManager(csmMatchers, 'CSM');
    await lookupByManager(amMatchers, 'AM');

    const pickVerifiedBest = async (pool) => {
      const ranked = [...pool]
        .map(org => ({ org, baseScore: scoreOrgCandidate(org, client) }))
        .filter(x => x.baseScore > 0)
        .sort((a, b) => b.baseScore - a.baseScore)
        .slice(0, 6);

      let winner = null;
      let winnerTotal = -Infinity;
      for (const item of ranked) {
        const ver = (csmMatchers?.hasExpected || amMatchers?.hasExpected)
          ? await this.verifyOrgAgainstManagers(item.org.id, item.org.dc ? [item.org.dc] : dcOrder, csmMatchers, amMatchers)
          : { matchScore: 0, isMismatch: false };
        const total =
          item.baseScore +
          ver.matchScore * 5000 +
          (exactEmailOrgIds.has(Number(item.org.id)) ? 8000 : 0) -
          (ver.isMismatch ? 2000 : 0);
        if (total > winnerTotal) {
          winnerTotal = total;
          winner = { org: item.org, verification: ver };
        }
        if (ver.matchScore >= 4 || (exactEmailOrgIds.has(Number(item.org.id)) && !ver.isMismatch)) break;
      }
      return winner;
    };

    let selected = await pickVerifiedBest(byOrgId.values());

    // Pass 2: Retry search across ALL org statuses + contact email lookup if not verified yet
    if (!selected || (selected.verification.matchScore === 0 && (csmMatchers?.hasExpected || amMatchers?.hasExpected))) {
      for (const candidate of candidates) {
        try {
          const res = await this.callTool('search_organizations', {
            name: candidate,
            dcName: dcOrder,
            limit: 50
          });
          addHits(res);
        } catch (e) {
          console.warn(`[MCP] retry search_organizations notice for "${candidate}":`, e.message);
        }
      }

      if (client.main_contact_email && client.main_contact_email.includes('@')) {
        try {
          const userHits = await this.callTool('search_users', {
            name: client.main_contact_email.trim(),
            dcName: dcOrder,
            limit: 5
          });
          const matchedUser = Array.isArray(userHits)
            ? userHits.find((u) => u?.organizationId && String(u.email || '').trim().toLowerCase() === client.main_contact_email.trim().toLowerCase())
            : null;
          if (matchedUser?.organizationId && !byOrgId.has(Number(matchedUser.organizationId))) {
            exactEmailOrgIds.add(Number(matchedUser.organizationId));
            const orgObj = await this.callTool('get_org_by_id', {
              orgId: Number(matchedUser.organizationId),
              dcName: dcOrder
            });
            if (orgObj && orgObj.id) addHits([orgObj]);
          }
        } catch (e) {
          console.warn(`[MCP] email org fallback notice for ${client.name}:`, e.message);
        }
      }

      const retrySelected = await pickVerifiedBest(byOrgId.values());
      if (retrySelected && (!selected || retrySelected.verification.matchScore > selected.verification.matchScore)) {
        selected = retrySelected;
      }
    }

    if (selected?.org) {
      const selId = Number(selected.org.id);
      const isTrusted =
        selected.verification?.matchScore > 0 ||
        exactEmailOrgIds.has(selId) ||
        scoreOrgCandidate(selected.org, client) >= 500;
      return isTrusted ? selected.org : null;
    }
    const fallback = pickBestOrgMatch(Array.from(byOrgId.values()), client);
    return fallback && scoreOrgCandidate(fallback, client) >= 500 ? fallback : null;
  }

  async upsertSyncedTicket(clientId, t, nowStr, suppressedTickets, suppressedComms) {
    if (!t || !t.id) return;
    const tid = String(t.id).replace(/^(qp_|hs_)/i, '').trim();
    const oldTid = t.oldTicketId ? String(t.oldTicketId).replace(/^(qp_|hs_)/i, '').trim() : null;
    const subject = t.subject || `QuestionPro Ticket #${tid}`;
    if (buildTicketSuppressionKeys({ external_id: tid, title: subject }).some(k => suppressedTickets.has(k))) {
      return;
    }
    if (oldTid && oldTid !== tid && buildTicketSuppressionKeys({ external_id: oldTid, title: subject }).some(k => suppressedTickets.has(k))) {
      return;
    }

    const tStatus = mapQuestionProTicketStatus(t.status);
    const created = t.timestamp || nowStr;
    const resolvedAt = ['Resolved', 'Closed'].includes(tStatus) ? (t.lastUpdatedTimestamp || nowStr) : null;

    const existingTicket = await db.get(
      `SELECT id, status, is_manually_edited, resolved_at FROM tickets
       WHERE client_id = ? AND (external_id = ? OR external_id = ?${oldTid ? ' OR external_id = ? OR external_id = ?' : ''})`,
      oldTid ? [clientId, tid, `qp_${tid}`, oldTid, `qp_${oldTid}`] : [clientId, tid, `qp_${tid}`]
    );

    const ticketType = classifyTicketType(subject, t.description, t.channelId);
    const desc = (t.description && t.description.trim() !== subject.trim())
      ? t.description.trim()
      : `Ticket ID: ${tid}`;

    if (existingTicket) {
      const nextStatus = existingTicket.is_manually_edited ? existingTicket.status : tStatus;
      const nextResolvedAt = ['Resolved', 'Closed'].includes(nextStatus)
        ? (existingTicket.resolved_at || resolvedAt || nowStr)
        : null;
      await db.run(
        'UPDATE tickets SET status = ?, ticket_type = ?, external_id = ?, resolved_at = ?, updated_at = ? WHERE id = ?',
        [nextStatus, ticketType, tid, nextResolvedAt, nowStr, existingTicket.id]
      );
    } else {
      await db.run(
        `INSERT INTO tickets (client_id, external_id, title, description, status, priority, ticket_type, resolved_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 'Medium', ?, ?, ?, ?)`,
        [clientId, tid, subject, desc, tStatus, ticketType, resolvedAt, created, nowStr]
      );
    }

    // Route meetings and feature walkthroughs to Activity Logs (communications)
    if (ticketType === 'Meeting') {
      const sLower = subject.toLowerCase();
      const isMeeting = sLower.includes('meeting') || sLower.includes('client call') || sLower.includes('zoom') || sLower.includes('sync') || sLower.includes('huddle') || sLower.includes('qbr');
      const commType = isMeeting ? 'Meeting' : 'Ticket';
      const commSummary = `${subject}${tid ? ` | ID: ${tid}` : ''}`;
      if (buildCommSuppressionKeys({ summary: commSummary }).some(k => suppressedComms.has(k))) {
        return;
      }
      const existingComm = await db.get(
        'SELECT id FROM communications WHERE client_id = ? AND (summary LIKE ? OR summary = ?)',
        [clientId, `%${tid}%`, commSummary]
      );
      if (!existingComm) {
        await db.run(
          `INSERT INTO communications (client_id, date, type, summary, follow_up_required, follow_up_completed, created_at)
           VALUES (?, ?, ?, ?, false, false, ?)`,
          [clientId, created, commType, commSummary, nowStr]
        );
      }
    }
  }

  async syncClientData(clientId) {
    let client = await db.get('SELECT * FROM clients WHERE id = ?', [clientId]);
    if (!client) throw new Error('Client not found');
    if (client.is_manually_locked) {
      console.log(`[MCP] Skipping sync for ${client.name} (${clientId}) — Lock Data Sync is enabled.`);
      return { ...client, sync_locked: true };
    }

    const nowStr = new Date().toISOString();
    const qpAuthenticated = Boolean(this.getStatus()?.is_authenticated);
    const dcOrder = getPreferredDcOrder(client.region);

    const clientWithManagers = await db.get(
      `SELECT c.*, cu.name AS csm_user_name, cu.email AS csm_user_email, au.name AS am_user_name, au.email AS am_user_email
       FROM clients c
       LEFT JOIN users cu ON c.csm_id = cu.id
       LEFT JOIN users au ON c.am_id = au.id
       WHERE c.id = ?`,
      [clientId]
    );
    const csmMatchers = buildManagerMatchers(clientWithManagers?.csm_user_name, clientWithManagers?.csm_user_email);
    const amMatchers = buildManagerMatchers(clientWithManagers?.am_user_name, clientWithManagers?.am_user_email);

    // 1. Determine numeric organization ID (orgId). Once established, keep it locked unless Admin clears/edits it.
    let orgId = null;
    let orgChanged = false;
    if (client.external_id && /^\d+$/.test(String(client.external_id).trim())) {
      orgId = parseInt(String(client.external_id).trim(), 10);
    }

    // If no verified orgId, search across active orgs + CSM/AM portfolios, then retry broadly
    if (!orgId && client.name && qpAuthenticated) {
      try {
        const matchedOrg = await this.resolveOrganizationForClient(client, dcOrder, { csmMatchers, amMatchers });
        if (matchedOrg?.id) {
          const nextOrgId = Number(matchedOrg.id);
          orgChanged = String(nextOrgId) !== String(client.external_id || '');
          orgId = nextOrgId;
          const prefixClean = client.name.replace(/\.{2,}$/, '').trim().toLowerCase();
          const shouldHealName = (
            !client.is_manually_locked &&
            /\.{2,}$/.test(client.name || '') &&
            matchedOrg.name &&
            matchedOrg.name.toLowerCase().startsWith(prefixClean)
          );
          if (shouldHealName) {
            await db.run('UPDATE clients SET external_id = ?, name = ? WHERE id = ?', [
              String(orgId),
              matchedOrg.name.trim(),
              clientId
            ]);
            client = { ...client, external_id: String(orgId), name: matchedOrg.name.trim() };
          } else {
            await db.run('UPDATE clients SET external_id = ? WHERE id = ?', [String(orgId), clientId]);
            client = { ...client, external_id: String(orgId) };
          }
        }
      } catch (e) {
        console.warn(`[MCP] resolveOrganizationForClient notice for ${client.name}:`, e.message);
      }
    }

    let qpAuthError = null;
    const seenTicketIds = new Set();

    if (orgId && qpAuthenticated) {
      // 2. Fetch Users via search_users + enrich names/emails from user details and client communications/contacts
      try {
        const users = await this.callTool('search_users', { orgId, dcName: dcOrder });
        if (Array.isArray(users)) {
          const suppressedContacts = await getSuppressedKeySet(clientId, 'contact');
          const [existingClientUsers, recentCommsForEmail, recentTicketsForEmail] = await Promise.all([
            db.query('SELECT id, name, email, external_id, status, is_manually_edited FROM client_users WHERE client_id = ?', [clientId]),
            db.query('SELECT summary FROM communications WHERE client_id = ? ORDER BY date DESC LIMIT 40', [clientId]),
            db.query('SELECT title, description FROM tickets WHERE client_id = ? ORDER BY created_at DESC LIMIT 30', [clientId]),
          ]);

          // Build local email index by full name and email local-part from existing records/comms
          const emailByNormName = new Map();
          const knownEmailList = [];
          const registerEmailCandidate = (rawName, rawEmail) => {
            const em = String(rawEmail || '').trim().toLowerCase();
            if (!em || !em.includes('@') || em.endsWith('@questionpro.com')) return;
            if (!knownEmailList.includes(em)) knownEmailList.push(em);
            const nm = String(rawName || '').replace(/\s+/g, ' ').trim().toLowerCase();
            if (nm && !nm.startsWith('user ')) {
              emailByNormName.set(nm, em);
            }
          };
          if (client.main_contact_email) registerEmailCandidate(client.main_contact_name, client.main_contact_email);
          if (client.secondary_contact_email) registerEmailCandidate(client.secondary_contact_name, client.secondary_contact_email);
          for (const cu of existingClientUsers) {
            if (cu.email) registerEmailCandidate(cu.name, cu.email);
          }
          const emailSources = [
            ...recentCommsForEmail.map(r => r.summary || ''),
            ...recentTicketsForEmail.map(r => `${r.title || ''} ${r.description || ''}`),
          ];
          for (const srcTxt of emailSources) {
            for (const m of String(srcTxt).matchAll(/([A-Z][a-zA-Z]+(?:\s+[A-Z][a-zA-Z]+){0,2})\s*<([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})>/g)) {
              registerEmailCandidate(m[1], m[2]);
            }
            for (const m of String(srcTxt).matchAll(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g)) {
              registerEmailCandidate(null, m[0]);
            }
          }

          let detailLookups = 0;
          for (const u of users) {
            let userRec = u;
            let rawEmail = u.email || u.emailAddr || u.emailAddress || u.userEmail || (/@/.test(u.username || '') ? u.username : null);
            let rawFullName = `${u.firstName || ''} ${u.lastName || ''}`.replace(/\s+/g, ' ').trim() || String(u.name || '').trim();

            if ((!rawFullName || !rawEmail) && detailLookups < 6) {
              detailLookups++;
              try {
                const detail = await this.callTool('get_user_by_id', { userId: Number(u.id), dcName: dcOrder });
                if (detail && typeof detail === 'object') {
                  userRec = { ...u, ...detail };
                  rawFullName = rawFullName || `${detail.firstName || ''} ${detail.lastName || ''}`.replace(/\s+/g, ' ').trim() || String(detail.name || '').trim();
                  rawEmail = rawEmail || detail.email || detail.emailAddr || detail.emailAddress || detail.userEmail || (/@/.test(detail.username || '') ? detail.username : null);
                }
              } catch {}
            }

            const fullName = rawFullName || `User ${u.id}`;
            const normName = fullName.toLowerCase();
            if (!rawEmail && rawFullName) {
              rawEmail = emailByNormName.get(normName) || null;
              if (!rawEmail) {
                const nameParts = normName.split(/\s+/).filter(p => p.length >= 2);
                if (nameParts.length >= 2) {
                  rawEmail = knownEmailList.find(em => {
                    const loc = em.split('@')[0];
                    return nameParts.every(part => loc.includes(part));
                  }) || null;
                }
              }
            }

            const lastAccess = normalizeMcpLastAccess(userRec.lastAccessTs);
            const SIXTY_DAYS_MS = 60 * 24 * 60 * 60 * 1000;
            const loggedInWithin60Days = lastAccess
              ? (Date.now() - new Date(lastAccess).getTime()) <= SIXTY_DAYS_MS
              : true;
            const status = userRec.active === 'Y' && loggedInWithin60Days ? 'Active' : 'Inactive';
            const extId = String(u.id);
            const cleanEmail = rawEmail ? String(rawEmail).trim() : null;
            const normEmail = cleanEmail ? cleanEmail.toLowerCase() : null;

            if (buildContactSuppressionKeys({ external_id: extId, name: fullName, email: cleanEmail }).some(k => suppressedContacts.has(k))) {
              continue;
            }

            const existingUser = existingClientUsers.find(cu => {
              if (cu.external_id && String(cu.external_id) === extId) return true;
              if (normEmail && cu.email && cu.email.trim().toLowerCase() === normEmail) return true;
              const cuNorm = (cu.name || '').replace(/\s+/g, ' ').trim().toLowerCase();
              return cuNorm && cuNorm === normName;
            });

            if (existingUser) {
              const preserveManual = Boolean(existingUser.is_manually_edited);
              const keepName = preserveManual
                ? (existingUser.name || fullName)
                : ((existingUser.name && !existingUser.name.startsWith('User ')) ? existingUser.name : fullName);
              const keepStatus = preserveManual ? (existingUser.status || status) : status;
              const keepEmail = (existingUser.email && String(existingUser.email).trim())
                ? existingUser.email.trim()
                : cleanEmail;
              await db.run(
                `UPDATE client_users 
                 SET status = ?,
                     name = ?,
                     email = ?,
                     last_contact_date = COALESCE(?, last_contact_date),
                     last_contact_channel = 'Platform',
                     external_id = COALESCE(external_id, ?),
                     updated_at = ?
                 WHERE id = ?`,
                [keepStatus, keepName, keepEmail, lastAccess, extId, nowStr, existingUser.id]
              );
              existingUser.email = keepEmail;
              existingUser.name = keepName;
            } else {
              await db.run(
                `INSERT INTO client_users (client_id, name, email, role, status, last_contact_date, last_contact_channel, created_at, updated_at, external_id)
                 VALUES (?, ?, ?, ?, ?, ?, 'Platform', ?, ?, ?)`,
                [clientId, fullName, cleanEmail, 'User', status, lastAccess, nowStr, nowStr, extId]
              );
            }
          }
        }
      } catch (userErr) {
        console.warn(`[MCP] search_users error for org ${orgId}:`, userErr.message);
        if (/\b401\b|Unauthorized|Invalid QP access token|Not authenticated/i.test(userErr.message)) {
          qpAuthError = userErr;
        }
      }

      // 3. Fetch Org Details (invoices, surveys, tickets, metadata) across client DCs
      try {
        const orgDetails = await this.callTool('get_org_details', { orgId, limit: 50, dcName: dcOrder });
        if (orgDetails && typeof orgDetails === 'object') {
          await applyOrgRenewalAndInvoices(client, orgDetails, nowStr, { orgChanged });

          // Surveys / Projects
          if (Array.isArray(orgDetails.surveys)) {
            const suppressedProjects = await getSuppressedKeySet(clientId, 'project');
            for (const s of orgDetails.surveys) {
              const sid = String(s.id);
              const name = s.name || `Survey #${sid}`;
              if (buildProjectSuppressionKeys({ name }).some(k => suppressedProjects.has(k))) {
                continue;
              }
              const sStatus = s.active === 'Y' ? 'Active(Published)' : (s.active === 'N' ? 'Draft' : 'Closed');
              const sLastEdit = s.lastEditTs || s.creationDate || nowStr;
              const sCreated = s.creationDate || nowStr;

              const existingProj = await db.get(
                'SELECT id FROM projects WHERE client_id = ? AND name = ?',
                [clientId, name]
              );

              if (existingProj) {
                await db.run(
                  'UPDATE projects SET status = ?, last_response_date = ?, updated_at = ? WHERE id = ?',
                  [sStatus, sLastEdit, nowStr, existingProj.id]
                );
              } else {
                const prog = sStatus.includes('Active') ? 100 : 0;
                await db.run(
                  `INSERT INTO projects (client_id, name, status, start_date, last_response_date, progress, responses_count, created_at, updated_at)
                   VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)`,
                  [clientId, name, sStatus, sCreated.slice(0, 10), sLastEdit, prog, sCreated, nowStr]
                );
              }
            }
          }

          // Tickets returned in orgDetails
          const suppressedTickets = await getSuppressedKeySet(clientId, 'ticket');
          const suppressedComms = await getSuppressedKeySet(clientId, 'comm');
          if (Array.isArray(orgDetails.tickets)) {
            for (const t of orgDetails.tickets) {
              if (t?.id) seenTicketIds.add(String(t.id).replace(/^(qp_|hs_)/i, '').trim());
              if (t?.oldTicketId) seenTicketIds.add(String(t.oldTicketId).replace(/^(qp_|hs_)/i, '').trim());
              await this.upsertSyncedTicket(clientId, t, nowStr, suppressedTickets, suppressedComms);
            }
          }

          // Also verify older non-closed Bugs / Support tickets on this client that weren't in the latest 50
          const staleOpenTickets = await db.query(
            `SELECT id, external_id, ticket_type, status, is_manually_edited
             FROM tickets
             WHERE client_id = ?
               AND (status IS NULL OR status NOT IN ('Closed', 'Resolved'))
               AND (ticket_type IS NULL OR LOWER(ticket_type) != 'billing')`,
            [clientId]
          );
          for (const st of staleOpenTickets) {
            if (st.is_manually_edited) continue;
            const rawExt = String(st.external_id || '').replace(/^(qp_|hs_)/i, '').trim();
            if (!/^\d+$/.test(rawExt) || seenTicketIds.has(rawExt)) continue;
            try {
              const qpTicket = await this.callTool('get_ticket_by_id', {
                ticketId: parseInt(rawExt, 10),
                dcName: dcOrder
              });
              const rec = Array.isArray(qpTicket) ? qpTicket[0] : qpTicket;
              if (rec && typeof rec === 'object' && rec.id && rec.status !== undefined) {
                await this.upsertSyncedTicket(clientId, rec, nowStr, suppressedTickets, suppressedComms);
              }
            } catch (ticketErr) {
              console.warn(`[MCP] get_ticket_by_id notice for ${rawExt}:`, ticketErr.message);
            }
          }
        }
      } catch (orgErr) {
        console.warn(`[MCP] get_org_details error for org ${orgId}:`, orgErr.message);
        if (/\b401\b|Unauthorized|Invalid QP access token|Not authenticated/i.test(orgErr.message)) {
          qpAuthError = orgErr;
        }
      }
    }

    // 4. HubSpot sync if connected (runs independently of QuestionPro MCP)
    let hsSynced = false;
    try {
      const hsStatus = await hubspotClient.getStatus();
      if (hsStatus.is_authenticated) {
        await hubspotClient.syncClientData(clientId);
        hsSynced = true;
      }
    } catch (hsErr) {
      console.warn('HubSpot sync warning:', hsErr.message);
    }

    // Refresh user counts after both QuestionPro and HubSpot contact syncs (60-day login threshold)
    const cutoff60Iso = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000).toISOString();
    const activeCount = Number(
      (await db.get(
        "SELECT COUNT(*) as count FROM client_users WHERE client_id = ? AND status = 'Active' AND (last_contact_date IS NULL OR last_contact_date >= ?)",
        [clientId, cutoff60Iso]
      ))?.count || 0
    );
    const totalCount = Number((await db.get('SELECT COUNT(*) as count FROM client_users WHERE client_id = ?', [clientId]))?.count || 0);
    await db.run('UPDATE clients SET active_users = ?, licensed_users = ?, last_synced_at = ? WHERE id = ?', [activeCount, Math.max(activeCount, totalCount), nowStr, clientId]);

    if (qpAuthError && !hsSynced) {
      throw new Error('401 QuestionPro MCP authentication expired. Please reconnect QuestionPro Data Sync to sync invoices and expiry dates.');
    }

    // Recompute unified health score and refresh stale Account Overview summary
    const syncedResult = await recomputeAndPersistClientHealth(clientId);
    const updatedClient = syncedResult?.updatedClient || await db.get('SELECT * FROM clients WHERE id = ?', [clientId]);
    const health = syncedResult?.health;
    await refreshOverviewAfterSync(clientId, syncedResult?.rels || null);

    await db.flushPersistence?.();

    return {
      ...updatedClient,
      health_score: health?.['Health Score'] ?? 0,
      usage_health: health?.['Usage Health'] ?? 0,
      communication_health: health?.['Communication Health'] ?? 0,
      churn_risk: health?.['Risk Level'] ?? updatedClient?.risk_level,
      churn_risk_factors: health?.['Risk Signals'] ?? []
    };
  }

  /**
   * Refresh live statuses across all non-closed Bug (or all non-billing) tickets in the DB.
   * Ensures historical bugs outside get_org_details' window reflect Closed/Resolved states cleanly.
   */
  async syncNonClosedTickets({ bugOnly = true } = {}) {
    if (!this.getStatus()?.is_authenticated) {
      throw new Error('Not authenticated with QuestionPro MCP.');
    }
    const nowStr = new Date().toISOString();
    const rows = await db.query(
      `SELECT t.*, c.region
       FROM tickets t
       LEFT JOIN clients c ON t.client_id = c.id
       WHERE (t.status IS NULL OR t.status NOT IN ('Closed', 'Resolved'))
         AND (t.ticket_type IS NULL OR LOWER(t.ticket_type) != 'billing')
         ${bugOnly ? "AND LOWER(COALESCE(t.ticket_type, '')) = 'bug'" : ''}`
    );

    let updated = 0;
    let unchanged = 0;
    let skipped = 0;
    const touchedClients = new Set();

    for (const row of rows) {
      if (row.is_manually_edited) {
        skipped++;
        continue;
      }
      const rawExt = String(row.external_id || '').replace(/^(qp_|hs_)/i, '').trim();
      if (!/^\d+$/.test(rawExt)) {
        skipped++;
        continue;
      }
      const dcOrder = getPreferredDcOrder(row.region);
      try {
        const res = await this.callTool('get_ticket_by_id', {
          ticketId: parseInt(rawExt, 10),
          dcName: dcOrder
        });
        const rec = Array.isArray(res) ? res[0] : res;
        if (!rec || typeof rec !== 'object' || rec.status === undefined) {
          skipped++;
          continue;
        }
        const nextStatus = mapQuestionProTicketStatus(rec.status, row.status || 'Open');
        const nextExtId = rec.id ? String(rec.id) : rawExt;
        const resolvedAt = ['Resolved', 'Closed'].includes(nextStatus)
          ? (row.resolved_at || rec.lastUpdatedTimestamp || nowStr)
          : null;

        if (nextStatus !== row.status || nextExtId !== String(row.external_id || '')) {
          await db.run(
            'UPDATE tickets SET status = ?, external_id = ?, resolved_at = ?, updated_at = ? WHERE id = ?',
            [nextStatus, nextExtId, resolvedAt, nowStr, row.id]
          );
          updated++;
          if (row.client_id) touchedClients.add(row.client_id);
        } else {
          unchanged++;
        }
      } catch (e) {
        console.warn(`[MCP] Ticket ${rawExt} refresh warning:`, e.message);
        skipped++;
      }
    }

    for (const cid of touchedClients) {
      await recomputeAndPersistClientHealth(cid);
      await refreshOverviewAfterSync(cid);
    }

    if (updated > 0 || touchedClients.size > 0) {
      await db.flushPersistence?.();
    }

    return {
      total_checked: rows.length,
      updated,
      unchanged,
      skipped,
      clients_refreshed: touchedClients.size
    };
  }

  async waitForSync(userId = null) {
    const key = this._syncKey(userId);
    const activePromise = this.activeSyncPromises.get(key);
    if (activePromise) {
      await activePromise;
    }
    return this.getSyncStatus(userId);
  }

  async syncAll(role = null, userId = null, region = null, csmId = null, { hubspotAuth = null, statusKeyUserId = undefined } = {}) {
    const ownerUserId = statusKeyUserId !== undefined ? statusKeyUserId : userId;
    const syncKey = this._syncKey(ownerUserId);
    if (this.isUserSyncing(ownerUserId)) {
      return this.getSyncStatus(ownerUserId);
    }

    const qpAuthSnapshot = this._getActiveAuth();
    let sql = "SELECT id, name, external_id, main_contact_email FROM clients WHERE (status IS NULL OR status NOT IN ('Churned', 'Inactive'))";
    const params = [];

    if (csmId) {
      sql += ' AND csm_id = ?';
      params.push(csmId);
    } else if (role === 'CSM' && userId) {
      sql += ' AND (csm_id = ? OR csm_id IS NULL)';
      params.push(userId);
    } else if (role === 'Account Manager' && userId) {
      sql += ' AND (am_id = ? OR am_id IS NULL)';
      params.push(userId);
    }

    if (region) {
      const reg = region.trim().toUpperCase();
      if (reg === 'APAC' || reg === 'AMEA') {
        sql += " AND (UPPER(region) = 'APAC' OR UPPER(region) = 'AMEA')";
      } else if (reg === 'US' || reg === 'CANADA' || reg === 'US AND CANADA') {
        sql += " AND (UPPER(region) = 'US' OR UPPER(region) = 'CANADA' OR UPPER(region) = 'US AND CANADA')";
      } else if (reg === 'EU' || reg === 'EU REGION') {
        sql += " AND (UPPER(region) = 'EU' OR UPPER(region) = 'EU REGION')";
      } else {
        sql += ' AND UPPER(region) = ?';
        params.push(reg);
      }
    }

    const clientRows = await db.query(sql, params);
    const status = {
      is_syncing: true,
      progress: 0,
      processed: 0,
      total: clientRows.length,
      success_count: 0,
      failed_count: 0,
      current_client: null,
      message: `Starting sync for ${clientRows.length} clients...`,
      completed: false,
      completed_at: null,
      error: null
    };
    this.syncStates.set(syncKey, status);

    const runWorkerPool = async () => {
      try {
        // High-speed concurrent worker pool with shared rate gate + 429 backoff
        const CONCURRENCY = Math.min(5, Math.max(1, clientRows.length));
        let cursor = 0;
        let completed = 0;

        const worker = async () => {
          while (cursor < clientRows.length && !status.cancelled) {
            const idx = cursor++;
            const row = clientRows[idx];
            status.current_client = row.name;

            try {
              await this.syncClientData(row.id);
              status.success_count++;
            } catch (e) {
              console.warn(`Sync failed for client ${row.id}:`, e.message);
              status.failed_count++;
            }

            if (status.cancelled) break;
            completed++;
            status.processed = completed;
            status.progress = Math.round((completed / clientRows.length) * 100);
            status.message = `Syncing (${completed}/${clientRows.length}) - ${row.name}...`;
          }
        };

        const workers = Array.from({ length: CONCURRENCY }, () => worker());
        await Promise.all(workers);

        await db.flushPersistence?.();

        if (!status.cancelled) {
          const now = new Date().toISOString();
          status.is_syncing = false;
          status.completed = true;
          status.completed_at = now;
          status.progress = 100;
          status.message = `QuestionPro MCP sync complete (${status.success_count}/${clientRows.length} synced).`;
        }
      } catch (err) {
        status.is_syncing = false;
        status.error = err.message;
        status.message = `Sync failed: ${err.message}`;
      }
    };

    // Run async in background under the triggering client's own MCP + HubSpot credentials
    const syncPromise = mcpAuthStorage.run(qpAuthSnapshot, () =>
      hubspotAuth ? hubspotClient.runWithContext(hubspotAuth, runWorkerPool) : runWorkerPool()
    );
    this.activeSyncPromises.set(syncKey, syncPromise);

    return { ...status };
  }
}

export const mcpClient = new MCPClient();
export default mcpClient;
