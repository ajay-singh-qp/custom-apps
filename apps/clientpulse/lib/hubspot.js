import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { AsyncLocalStorage } from 'node:async_hooks';
import db from './db.js';
import { getPersistentAuthDir, migrateNewestFileIfNeeded, writeFileDurable } from './storagePaths.js';
import { recomputeAndPersistClientHealth } from './clientHealthSync.js';
import { refreshOverviewAfterSync } from './overviewGenerator.js';
import {
  getSuppressedKeySet,
  buildContactSuppressionKeys,
  buildCommSuppressionKeys
} from './syncSuppression.js';

const PRIMARY_HUBSPOT_AUTH_DIR = getPersistentAuthDir('.hubspot_auth');
const STORAGE_DIRS = [
  PRIMARY_HUBSPOT_AUTH_DIR,
  path.resolve(process.cwd(), '.hubspot_auth'),
  path.resolve(process.cwd(), 'data', '.hubspot_auth'),
  path.resolve(process.cwd(), 'ClientPulse', 'backend', '.hubspot_auth')
];

function ensureDirs() {
  for (const dir of STORAGE_DIRS) {
    if (!fs.existsSync(dir)) {
      try { fs.mkdirSync(dir, { recursive: true }); } catch (e) {}
    }
  }
}

const hubspotAuthStorage = new AsyncLocalStorage();

export function runWithHubspotAuth(authCtx, fn) {
  return hubspotAuthStorage.run(authCtx || { accessToken: null, refreshToken: null }, fn);
}

export function runWithHubspotServerCredentials(fn) {
  return hubspotAuthStorage.run({ useServerCredentials: true }, fn);
}

function defaultHubspotSyncStatus() {
  return {
    is_syncing: false,
    progress: 0,
    processed: 0,
    total: 0,
    message: 'Idle',
    completed: false,
    error: null
  };
}

class HubSpotClient {
  constructor() {
    this.clientId = process.env.HUBSPOT_CLIENT_ID || null;
    this.clientSecret = process.env.HUBSPOT_CLIENT_SECRET || null;
    this.accessToken = null;
    this.refreshToken = null;
    this.syncStates = new Map();

    this.loadClientConfig();
  }

  runWithContext(authCtx, fn) {
    return runWithHubspotAuth(authCtx, fn);
  }

  _syncKey(userId = null) {
    return userId == null ? 'server' : `user_${userId}`;
  }

  getSyncStatus(userId = null) {
    const state = this.syncStates.get(this._syncKey(userId));
    return state ? { ...state } : defaultHubspotSyncStatus();
  }

  cancelSync(userId = null) {
    const key = this._syncKey(userId);
    const state = this.syncStates.get(key);
    if (state && state.is_syncing) {
      state.cancelled = true;
      state.is_syncing = false;
      state.completed = true;
      state.message = `HubSpot sync stopped (${state.processed}/${state.total} processed).`;
      return { ...state };
    }
    return state ? { ...state } : { is_syncing: false };
  }

  loadClientConfig() {
    ensureDirs();
    migrateNewestFileIfNeeded(path.join(PRIMARY_HUBSPOT_AUTH_DIR, 'client.json'), ['.hubspot_auth/client.json', 'data/.hubspot_auth/client.json']);
    for (const dir of STORAGE_DIRS) {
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
    this.loadClientConfig();
    migrateNewestFileIfNeeded(path.join(PRIMARY_HUBSPOT_AUTH_DIR, 'tokens.json'), ['.hubspot_auth/tokens.json', 'data/.hubspot_auth/tokens.json']);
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
    const store = hubspotAuthStorage.getStore();
    if (store && !store.useServerCredentials) {
      return store;
    }
    if (store && store.useServerCredentials) {
      this.loadCredentials();
      return {
        accessToken: this.accessToken,
        refreshToken: this.refreshToken,
        isServerStore: true,
      };
    }
    return { accessToken: null, refreshToken: null, isUnscoped: true };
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

  saveClientConfig(clientId, clientSecret) {
    this.clientId = clientId;
    this.clientSecret = clientSecret;
    ensureDirs();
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

  async refreshAccessToken() {
    this.loadClientConfig();
    const auth = this._getActiveAuth();
    if (!auth.refreshToken || !this.clientId || !this.clientSecret) {
      return false;
    }

    try {
      const params = new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: auth.refreshToken,
        client_id: this.clientId,
        client_secret: this.clientSecret
      });

      const res = await fetch('https://api.hubapi.com/oauth/v1/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: params.toString()
      });

      if (res.ok) {
        const data = await res.json();
        if (auth.isServerStore) {
          this.saveTokens(data);
        } else {
          auth.accessToken = data.access_token || auth.accessToken;
          auth.refreshToken = data.refresh_token || auth.refreshToken;
          auth.refreshed = true;
        }
        return true;
      } else {
        console.warn('HubSpot token refresh returned non-200:', res.status);
        return false;
      }
    } catch (err) {
      console.error('HubSpot refreshAccessToken error:', err);
      return false;
    }
  }

  async fetchWithAuth(url, options = {}) {
    const auth = this._getActiveAuth();
    if (!auth.accessToken && auth.refreshToken) {
      await this.refreshAccessToken();
    }
    if (!auth.accessToken) {
      throw new Error('Not authenticated with HubSpot.');
    }

    options.headers = options.headers || {};
    options.headers['Authorization'] = `Bearer ${auth.accessToken}`;

    let res = await fetch(url, options);
    if (res.status === 401 && auth.refreshToken) {
      const refreshed = await this.refreshAccessToken();
      if (refreshed) {
        options.headers['Authorization'] = `Bearer ${auth.accessToken}`;
        res = await fetch(url, options);
      }
    }
    return res;
  }

  async getStatus() {
    this.loadClientConfig();
    const auth = this._getActiveAuth();
    const hasCreds = Boolean(this.clientId && this.clientSecret);
    const hasTokens = Boolean(auth.accessToken || auth.refreshToken);

    return {
      connected: hasTokens,
      authenticated: hasTokens,
      is_authenticated: hasTokens,
      has_credentials: hasCreds,
      mode: 'READ-ONLY',
      tools: ['search_crm_objects', 'get_crm_objects', 'query_crm_data']
    };
  }

  getAuthUrl(redirectUri) {
    this.loadClientConfig();
    if (!this.clientId) {
      throw new Error('MISSING_CREDENTIALS');
    }

    const state = crypto.randomBytes(16).toString('hex');
    const codeVerifier = crypto.randomBytes(32).toString('base64url');
    const codeChallenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');

    const scopes = [
      'crm.objects.companies.read',
      'crm.objects.contacts.read',
      'crm.objects.deals.read',
      'crm.objects.emails.read',
      'crm.objects.calls.read',
      'crm.objects.meetings.read'
    ].join(' ');

    const params = new URLSearchParams({
      client_id: this.clientId,
      redirect_uri: redirectUri,
      scope: scopes,
      state,
      code_challenge: codeChallenge,
      code_challenge_method: 'S256'
    });

    return {
      url: `https://app.hubspot.com/oauth/authorize?${params.toString()}`,
      state,
      codeVerifier,
    };
  }

  async handleOAuthCallback({ code, state, expectedState, redirectUri, codeVerifier }) {
    this.loadClientConfig();
    if (expectedState && state !== expectedState) {
      throw new Error('Invalid HubSpot OAuth state');
    }
    if (!this.clientId || !this.clientSecret) {
      throw new Error('Missing credentials');
    }

    const params = new URLSearchParams({
      grant_type: 'authorization_code',
      code: code,
      redirect_uri: redirectUri,
      client_id: this.clientId,
      client_secret: this.clientSecret,
      ...(codeVerifier ? { code_verifier: codeVerifier } : {})
    });

    const res = await fetch('https://api.hubapi.com/oauth/v1/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params.toString()
    });

    if (res.ok) {
      const tokens = await res.json();
      return {
        access_token: tokens.access_token || null,
        refresh_token: tokens.refresh_token || null,
      };
    } else {
      const text = await res.text();
      console.error('HubSpot OAuth token exchange failed:', res.status, text);
      return null;
    }
  }

  async resolveCompanyId(companyName, domain = null) {
    if (!companyName && !domain) return null;

    try {
      // 1. Search by domain if provided
      if (domain) {
        const res = await this.fetchWithAuth('https://api.hubapi.com/crm/v3/objects/companies/search', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            filterGroups: [{
              filters: [{ propertyName: 'domain', operator: 'EQ', value: domain.trim().toLowerCase() }]
            }],
            properties: ['name', 'domain']
          })
        });
        if (res.ok) {
          const data = await res.json();
          if (data.results && data.results.length > 0) {
            return String(data.results[0].id);
          }
        }
      }

      // 2. Search by company name
      const cleanName = (companyName || '').replace(/\s*\([^)]*\)/g, '').trim();
      const res = await this.fetchWithAuth('https://api.hubapi.com/crm/v3/objects/companies/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: cleanName || companyName,
          properties: ['name', 'domain']
        })
      });

      if (res.ok) {
        const data = await res.json();
        if (data.results && data.results.length > 0) {
          return String(data.results[0].id);
        }
      }
    } catch (err) {
      console.warn('Error resolving HubSpot company ID:', err.message);
    }

    return null;
  }

  async fetchRecentCompanyObjects(companyId, objectType, properties, sortProp = 'hs_createdate', limit = 50) {
    // 1. Prefer CRM v3 search sorted descending so companies with >500 items return newest immediately
    try {
      const searchRes = await this.fetchWithAuth(`https://api.hubapi.com/crm/v3/objects/${objectType}/search`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          filterGroups: [{ filters: [{ propertyName: 'associations.company', operator: 'EQ', value: String(companyId) }] }],
          sorts: [{ propertyName: sortProp, direction: 'DESCENDING' }],
          properties,
          limit: Math.min(limit, 100)
        })
      });
      if (searchRes.ok) {
        const sData = await searchRes.json();
        if (Array.isArray(sData.results) && sData.results.length > 0) {
          return sData.results;
        }
      }
    } catch {}

    // 2. Fallback: paginate v4 associations across all pages, sort descending by BigInt ID, and batch-read latest
    const allIds = [];
    let after = null;
    let pages = 0;
    do {
      const url = `https://api.hubapi.com/crm/v4/objects/companies/${companyId}/associations/${objectType}?limit=500${after ? `&after=${encodeURIComponent(after)}` : ''}`;
      const assocRes = await this.fetchWithAuth(url);
      if (!assocRes.ok) break;
      const aData = await assocRes.json();
      for (const r of aData.results || []) {
        allIds.push(String(r.toObjectId));
      }
      after = aData?.paging?.next?.after || null;
      pages++;
    } while (after && pages < 10);

    if (allIds.length === 0) return [];
    const uniqueIds = [...new Set(allIds)].sort((a, b) => {
      try {
        const diff = BigInt(b) - BigInt(a);
        return diff > 0n ? 1 : diff < 0n ? -1 : 0;
      } catch {
        return b.localeCompare(a);
      }
    });

    const batchRes = await this.fetchWithAuth(`https://api.hubapi.com/crm/v3/objects/${objectType}/batch/read`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        inputs: uniqueIds.slice(0, limit).map(id => ({ id })),
        properties
      })
    });
    if (!batchRes.ok) return [];
    const bData = await batchRes.json();
    return Array.isArray(bData.results) ? bData.results : [];
  }

  async syncClientData(clientId) {
    const client = await db.get('SELECT * FROM clients WHERE id = ?', [clientId]);
    if (!client) throw new Error('Client not found');
    if (client.is_manually_locked) {
      console.log(`[HubSpot] Skipping sync for ${client.name} (${clientId}) — Lock Data Sync is enabled.`);
      return { client_id: clientId, sync_locked: true, skipped: true };
    }

    const FREE_DOMAINS = new Set(['gmail.com', 'yahoo.com', 'outlook.com', 'hotmail.com', 'icloud.com', 'aol.com', 'questionpro.com']);
    const extractCorpDomain = (emailStr) => {
      if (!emailStr || typeof emailStr !== 'string' || !emailStr.includes('@')) return '';
      const d = emailStr.split('@')[1].replace(/[>,;\s]+.*$/, '').trim().toLowerCase();
      return d && !FREE_DOMAINS.has(d) ? d : '';
    };

    let domain = extractCorpDomain(client.main_contact_email) || extractCorpDomain(client.secondary_contact_email);
    if (!domain) {
      const userEmails = await db.query('SELECT email FROM client_users WHERE client_id = ? AND email IS NOT NULL LIMIT 10', [clientId]);
      for (const u of userEmails) {
        domain = extractCorpDomain(u.email);
        if (domain) break;
      }
    }
    if (!domain) {
      const commRows = await db.query('SELECT summary FROM communications WHERE client_id = ? ORDER BY date DESC LIMIT 10', [clientId]);
      for (const cRow of commRows) {
        const matches = String(cRow.summary || '').match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g) || [];
        for (const m of matches) {
          domain = extractCorpDomain(m);
          if (domain) break;
        }
        if (domain) break;
      }
    }

    const companyId = await this.resolveCompanyId(client.name, domain);
    const nowStr = new Date().toISOString();
    let newDealsCount = 0;
    let newCommsCount = 0;
    let newContactsCount = 0;

    if (companyId) {
      let companyContactIds = [];
      // Fetch associated Contacts (paginated/sorted) and upsert into client_users
      try {
        const contactProps = ['firstname', 'lastname', 'email', 'jobtitle', 'phone', 'hs_object_id', 'lastmodifieddate'];
        const contactRecords = await this.fetchRecentCompanyObjects(companyId, 'contacts', contactProps, 'lastmodifieddate', 100);
        companyContactIds = contactRecords.map(c => String(c.id)).filter(Boolean);
        if (contactRecords.length > 0) {
          const suppressedContacts = await getSuppressedKeySet(clientId, 'contact');
          const existingClientUsers = await db.query(
            'SELECT id, name, email, role FROM client_users WHERE client_id = ?',
            [clientId]
          );
          let primaryCandidate = null;
          for (const contact of contactRecords) {
            const p = contact.properties || {};
            const fullName = `${p.firstname || ''} ${p.lastname || ''}`.replace(/\s+/g, ' ').trim();
            const email = p.email ? p.email.trim() : null;
            const displayName = fullName || (email ? email.split('@')[0] : null);
            if (!displayName) continue;
            if (buildContactSuppressionKeys({ name: displayName, email }).some(k => suppressedContacts.has(k))) continue;
            if (!primaryCandidate && email) primaryCandidate = { name: displayName, email };
            const normName = displayName.toLowerCase();
            const normEmail = email ? email.toLowerCase() : null;

            const existing = existingClientUsers.find(cu => {
              if (normEmail && cu.email && cu.email.trim().toLowerCase() === normEmail) return true;
              const cuNorm = (cu.name || '').replace(/\s+/g, ' ').trim().toLowerCase();
              return cuNorm && cuNorm === normName;
            });

            if (existing) {
              const nextEmail = (existing.email && String(existing.email).trim()) ? existing.email.trim() : email;
              const nextRole = (existing.role && String(existing.role).trim() && existing.role !== 'User' && existing.role !== 'Contact')
                ? existing.role
                : (p.jobtitle || existing.role || null);
              await db.run(
                `UPDATE client_users
                 SET email = ?,
                     role = ?,
                     updated_at = ?
                 WHERE id = ?`,
                [nextEmail, nextRole, nowStr, existing.id]
              );
              existing.email = nextEmail;
              existing.role = nextRole;
            } else {
              await db.run(
                `INSERT INTO client_users (client_id, name, email, role, status, last_contact_channel, created_at, updated_at)
                 VALUES (?, ?, ?, ?, 'Active', 'Email', ?, ?)`,
                [clientId, displayName, email, p.jobtitle || 'Contact', nowStr, nowStr]
              );
              existingClientUsers.push({ id: -1, name: displayName, email, role: p.jobtitle || 'Contact' });
              newContactsCount++;
            }
          }

          if (primaryCandidate && (!client.main_contact_name || !client.main_contact_email)) {
            const nextMainName = (client.main_contact_name && client.main_contact_name.trim()) ? client.main_contact_name : primaryCandidate.name;
            const nextMainEmail = (client.main_contact_email && client.main_contact_email.trim()) ? client.main_contact_email : primaryCandidate.email;
            await db.run(
              `UPDATE clients
               SET main_contact_name = ?,
                   main_contact_email = ?,
                   updated_at = ?
               WHERE id = ?`,
              [nextMainName, nextMainEmail, nowStr, clientId]
            );
          }

          if (newContactsCount > 0 || (client.active_users || 0) === 0) {
            const activeCount = Number((await db.get("SELECT COUNT(*) as count FROM client_users WHERE client_id = ? AND status = 'Active'", [clientId]))?.count || 0);
            const totalCount = Number((await db.get('SELECT COUNT(*) as count FROM client_users WHERE client_id = ?', [clientId]))?.count || 0);
            if (totalCount > 0) {
              await db.run('UPDATE clients SET active_users = ?, licensed_users = ?, updated_at = ? WHERE id = ?', [activeCount, Math.max(activeCount, totalCount), nowStr, clientId]);
            }
          }
        }
      } catch (err) {
        console.warn('Contacts sync warning for client', clientId, err.message);
      }

      // Fetch associated Deals
      try {
        const assocDeals = await this.fetchWithAuth(`https://api.hubapi.com/crm/v4/objects/companies/${companyId}/associations/deals`);
        if (assocDeals.ok) {
          const dData = await assocDeals.json();
          const dealIds = (dData.results || []).map(r => ({ id: String(r.toObjectId) }));
          if (dealIds.length > 0) {
            // Sort descending so the most recent deals are fetched first
            dealIds.sort((a, b) => {
              try {
                const diff = BigInt(b.id) - BigInt(a.id);
                return diff > 0n ? 1 : diff < 0n ? -1 : 0;
              } catch {
                return b.id.localeCompare(a.id);
              }
            });

            const batchDeals = await this.fetchWithAuth('https://api.hubapi.com/crm/v3/objects/deals/batch/read', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                inputs: dealIds.slice(0, 25),
                properties: ['dealname', 'dealstage', 'amount', 'closedate']
              })
            });

            if (batchDeals.ok) {
              const bData = await batchDeals.json();
              for (const deal of bData.results || []) {
                const p = deal.properties || {};
                const dealName = p.dealname || 'Unknown Deal';
                const dedupTitle = `[HubSpot Deal] ${dealName}`;

                const existing = await db.get('SELECT id FROM timeline_events WHERE client_id = ? AND title = ?', [clientId, dedupTitle]);
                if (!existing) {
                  await db.run(
                    `INSERT INTO timeline_events (client_id, event_date, title, description, event_type, remind_me, created_at)
                     VALUES (?, ?, ?, ?, ?, false, ?)`,
                    [
                      clientId,
                      p.closedate || nowStr,
                      dedupTitle,
                      `Stage: ${p.dealstage || 'N/A'} | Amount: $${p.amount || 0} | HubSpot ID: ${deal.id}`,
                      'Deal',
                      nowStr
                    ]
                  );
                  newDealsCount++;
                }
              }
            }
          }
        }
      } catch (err) {
        console.warn('Deals sync warning for client', clientId, err.message);
      }

      // Load existing communication summaries + deleted-sync tombstones once
      const existingCommsRows = await db.query('SELECT id, summary FROM communications WHERE client_id = ?', [clientId]);
      const existingCommTexts = existingCommsRows.map(r => r.summary || '');
      const suppressedComms = await getSuppressedKeySet(clientId, 'comm');
      const findExistingComm = (marker) => existingCommsRows.find(r => (r.summary || '').includes(marker));
      const isSuppressedComm = (marker) => buildCommSuppressionKeys({ summary: marker }).some(k => suppressedComms.has(k));
      const cleanBodyText = (raw, maxLen = 4000) => {
        let plain = String(raw || '')
          .replace(/<br\s*\/?>/gi, '\n')
          .replace(/<\/p>/gi, '\n')
          .replace(/<[^>]*>?/gm, '')
          .replace(/&nbsp;/gi, ' ')
          .replace(/&amp;/gi, '&')
          .replace(/\r\n/g, '\n');

        // Strip unsubscribe footers, LinkedIn/social signature blocks, and quoted thread tails
        plain = plain
          .replace(/\n--\s*\n[\s\S]*$/m, '')
          .replace(/\nTo stop receiving these emails,[\s\S]*$/i, '')
          .replace(/\nLet's Connect on LinkedIn![\s\S]*$/i, '')
          .replace(/\nUnsubscribe[\s\S]*$/i, '')
          .replace(/\nManage (?:your )?(?:email )?preferences[\s\S]*$/i, '')
          .replace(/\nOn\s+(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)[^\n]{10,100}wrote:\s*\n[\s\S]*$/i, '')
          .replace(/\nFrom:\s*[^\n]+\nSent:\s*[^\n]+[\s\S]*$/i, '')
          .replace(/\n_{4,}[\s\S]*$/m, '')
          .replace(/\n-{4,}\s*Original Message[\s\S]*$/i, '')
          .replace(/\b(?:CP|Tel|Phone)\s*\d{3}[-.\s]\d{3}[-.\s]\d{4}\b[^\n]*/gi, '')
          .replace(/https?:\/\/[^\s]*(?:hs-sales-sub|unsubscribe|preferences\/en\/manage)[^\s]*/gi, '')
          .replace(/\n{3,}/g, '\n\n')
          .trim();
        return plain.length > maxLen ? `${plain.slice(0, maxLen - 3)}...` : plain;
      };
      const formatEmailSummary = (dedupMarker, p, cleanedBody) => {
        const subject = (p.hs_email_subject || 'No Subject').trim();
        const direction = p.hs_email_direction === 'INCOMING_EMAIL' ? '[Inbound]' : '[Outbound]';
        const fromAddr = p.hs_email_from_email || (direction === '[Inbound]' ? (client.main_contact_email || 'Client') : 'QuestionPro Team');
        const toAddr = p.hs_email_to_email || (direction === '[Inbound]' ? 'QuestionPro Team' : (client.main_contact_email || 'Client'));
        const header = `${dedupMarker} ${direction} From: ${fromAddr} To: ${toAddr} | Subject: ${subject}`;
        return cleanedBody ? `${header}\nContent: ${cleanedBody}` : header;
      };
      const upsertSyncedComm = async (marker, commType, dateVal, summary) => {
        if (isSuppressedComm(marker)) return;
        const existingRow = findExistingComm(marker);
        if (existingRow) {
          // Incremental sync: do NOT re-pull or re-summarize already stored emails
          return;
        }
        await db.run(
          `INSERT INTO communications (client_id, date, type, summary, follow_up_required, follow_up_completed, created_at)
           VALUES (?, ?, ?, ?, false, false, ?)`,
          [clientId, dateVal, commType, summary, nowStr]
        );
        existingCommsRows.push({ id: -1, summary });
        existingCommTexts.push(summary);
        newCommsCount++;
      };

      // Fetch newest Emails (sorted newest-first by hs_timestamp across Company + Contact associations)
      try {
        const emailProps = ['hs_email_subject', 'hs_email_text', 'hs_timestamp', 'hs_createdate', 'hs_email_from_email', 'hs_email_to_email', 'hs_email_direction'];
        const companyEmails = await this.fetchRecentCompanyObjects(
          companyId,
          'emails',
          emailProps,
          'hs_timestamp',
          50
        );

        // Also pull contact-associated emails (many HubSpot emails are linked to Contacts rather than directly to Company)
        const emailById = new Map();
        for (const em of companyEmails) {
          if (em?.id) emailById.set(String(em.id), em);
        }
        if (companyContactIds.length > 0) {
          const contactEmailIds = new Set();
          for (const cid of companyContactIds.slice(0, 10)) {
            try {
              const assocRes = await this.fetchWithAuth(`https://api.hubapi.com/crm/v4/objects/contacts/${cid}/associations/emails?limit=50`);
              if (assocRes.ok) {
                const aData = await assocRes.json();
                for (const r of aData.results || []) {
                  const eid = String(r.toObjectId);
                  if (!emailById.has(eid)) contactEmailIds.add(eid);
                }
              }
            } catch {}
          }
          if (contactEmailIds.size > 0) {
            const latestContactEmailIds = Array.from(contactEmailIds)
              .sort((a, b) => (BigInt(b) > BigInt(a) ? 1 : -1))
              .slice(0, 50);
            try {
              const batchRes = await this.fetchWithAuth('https://api.hubapi.com/crm/v3/objects/emails/batch/read', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  inputs: latestContactEmailIds.map(id => ({ id })),
                  properties: emailProps
                })
              });
              if (batchRes.ok) {
                const bData = await batchRes.json();
                for (const em of bData.results || []) {
                  if (em?.id) emailById.set(String(em.id), em);
                }
              }
            } catch {}
          }
        }

        const recentEmails = Array.from(emailById.values()).sort((a, b) => {
          const ta = new Date(a?.properties?.hs_timestamp || a?.properties?.hs_createdate || 0).getTime();
          const tb = new Date(b?.properties?.hs_timestamp || b?.properties?.hs_createdate || 0).getTime();
          return tb - ta;
        });

        for (const email of recentEmails) {
          const p = email.properties || {};
          const dedupMarker = `[HS-${email.id}]`;
          if (isSuppressedComm(dedupMarker) || findExistingComm(dedupMarker)) continue;

          const cleaned = cleanBodyText(p.hs_email_text || '');
          const summary = formatEmailSummary(dedupMarker, p, cleaned);
          await upsertSyncedComm(dedupMarker, 'Email', p.hs_timestamp || p.hs_createdate || nowStr, summary);
        }
      } catch (err) {
        console.warn('Emails sync warning for client', clientId, err.message);
      }

      // Fetch newest Meetings (past & current meetings into Activity Logs)
      try {
        const recentMeetings = await this.fetchRecentCompanyObjects(
          companyId,
          'meetings',
          ['hs_meeting_title', 'hs_meeting_body', 'hs_meeting_start_time', 'hs_createdate', 'hs_meeting_outcome'],
          'hs_meeting_start_time',
          25
        );
        const nowMs = Date.now();
        for (const mtg of recentMeetings) {
          const p = mtg.properties || {};
          const mtgDateStr = p.hs_meeting_start_time || p.hs_createdate || nowStr;
          const mtgTs = new Date(mtgDateStr).getTime();
          if (!isNaN(mtgTs) && mtgTs > nowMs) continue; // Skip future scheduled placeholders
          const dedupMarker = `[HS-MTG-${mtg.id}]`;
          if (isSuppressedComm(dedupMarker)) continue;

          const title = (p.hs_meeting_title || 'HubSpot Meeting').trim();
          const body = cleanBodyText(p.hs_meeting_body || '');
          const outcome = p.hs_meeting_outcome ? ` (${p.hs_meeting_outcome})` : '';
          const summary = `${dedupMarker} ${title}${outcome}${body ? `\n\n${body}` : ''}`;

          await upsertSyncedComm(dedupMarker, 'Meeting', mtgDateStr, summary);
        }
      } catch (err) {
        console.warn('Meetings sync warning for client', clientId, err.message);
      }

      // Fetch newest Phone Calls
      try {
        const recentCalls = await this.fetchRecentCompanyObjects(
          companyId,
          'calls',
          ['hs_call_title', 'hs_call_body', 'hs_createdate', 'hs_call_direction'],
          'hs_createdate',
          25
        );
        for (const call of recentCalls) {
          const p = call.properties || {};
          const dedupMarker = `[HS-CALL-${call.id}]`;
          if (isSuppressedComm(dedupMarker)) continue;

          const title = (p.hs_call_title || 'HubSpot Call').trim();
          const body = cleanBodyText(p.hs_call_body || '');
          const summary = `${dedupMarker} ${title}${body ? `\n\n${body}` : ''}`;

          await upsertSyncedComm(dedupMarker, 'Phone Call', p.hs_createdate || nowStr, summary);
        }
      } catch (err) {
        console.warn('Calls sync warning for client', clientId, err.message);
      }

      // Fetch newest HubSpot Notes
      try {
        const recentNotes = await this.fetchRecentCompanyObjects(
          companyId,
          'notes',
          ['hs_note_body', 'hs_createdate'],
          'hs_createdate',
          20
        );
        for (const note of recentNotes) {
          const p = note.properties || {};
          const body = cleanBodyText(p.hs_note_body || '');
          if (!body) continue;
          const dedupMarker = `[HS-NOTE-${note.id}]`;
          if (isSuppressedComm(dedupMarker)) continue;

          const summary = `${dedupMarker} ${body}`;
          await upsertSyncedComm(dedupMarker, 'Internal Note', p.hs_createdate || nowStr, summary);
        }
      } catch (err) {
        console.warn('Notes sync warning for client', clientId, err.message);
      }
    }

    // Update last_synced_at
    await db.run('UPDATE clients SET last_synced_at = ? WHERE id = ?', [nowStr, clientId]);

    // Recalculate unified health score & refresh stale overview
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
      churn_risk_factors: health?.['Risk Signals'] ?? [],
      new_deals: newDealsCount,
      new_comms: newCommsCount,
      new_contacts: newContactsCount
    };
  }

  async syncAll(role = null, userId = null, region = null, { statusKeyUserId = undefined } = {}) {
    const ownerUserId = statusKeyUserId !== undefined ? statusKeyUserId : userId;
    const syncKey = this._syncKey(ownerUserId);
    const existing = this.syncStates.get(syncKey);
    if (existing?.is_syncing) return { ...existing };

    const hsAuthSnapshot = this._getActiveAuth();
    let sql = 'SELECT id, name FROM clients WHERE 1=1';
    const params = [];

    if (role === 'CSM' && userId) {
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
      message: `Starting HubSpot sync for ${clientRows.length} clients...`,
      completed: false,
      cancelled: false,
      error: null
    };
    this.syncStates.set(syncKey, status);

    // Run async in background under the triggering client's own HubSpot credentials
    hubspotAuthStorage.run(hsAuthSnapshot, async () => {
      try {
        // High-Performance Concurrent Worker Pool (8 parallel streams)
        const CONCURRENCY = Math.min(8, Math.max(1, clientRows.length));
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

        if (!status.cancelled) {
          status.is_syncing = false;
          status.completed = true;
          status.progress = 100;
          status.message = `HubSpot sync complete (${status.success_count}/${clientRows.length} synced).`;
        }
      } catch (err) {
        status.is_syncing = false;
        status.error = err.message;
        status.message = `Sync failed: ${err.message}`;
      }
    });

    return { ...status };
  }
}

export const hubspotClient = new HubSpotClient();
export default hubspotClient;
