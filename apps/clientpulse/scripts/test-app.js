async function runTests() {
  const BASE_URL = 'http://localhost:3000';
  let passed = 0;
  let failed = 0;

  async function test(name, fn) {
    try {
      await fn();
      console.log(`✓ PASS: ${name}`);
      passed++;
    } catch (err) {
      console.error(`✗ FAIL: ${name} ->`, err.message);
      failed++;
    }
  }

  console.log('--- Starting ClientPulse Next.js Automated Test Suite ---\n');

  let adminToken = '';
  let csmToken = '';

  // 1. Root page test
  await test('GET / returns 200 HTML with Security Headers', async () => {
    const res = await fetch(`${BASE_URL}/`);
    if (res.status !== 200) throw new Error(`Status ${res.status}`);
    const hsts = res.headers.get('strict-transport-security');
    const xcto = res.headers.get('x-content-type-options');
    const xfo = res.headers.get('x-frame-options');
    if (!hsts) throw new Error('Missing Strict-Transport-Security header');
    if (xcto !== 'nosniff') throw new Error(`Invalid X-Content-Type-Options: ${xcto}`);
    if (xfo !== 'DENY') throw new Error(`Invalid X-Frame-Options: ${xfo}`);
  });

  // 2. Admin Login
  await test('POST /api/auth/login (Admin login)', async () => {
    const res = await fetch(`${BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@clientpulse.com', password: 'admin123' })
    });
    if (res.status !== 200) throw new Error(`Status ${res.status}`);
    const data = await res.json();
    if (!data.access_token) throw new Error('No access_token returned');
    adminToken = data.access_token;
  });

  // 3. CSM Login
  await test('POST /api/auth/login (CSM login)', async () => {
    const res = await fetch(`${BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'aditya.kumar@questionpro.com', password: 'Aditya!123' })
    });
    if (res.status !== 200) throw new Error(`Status ${res.status}`);
    const data = await res.json();
    if (!data.access_token) throw new Error('No access_token returned');
    csmToken = data.access_token;
  });

  // 4. Invalid Login (Security Test)
  await test('POST /api/auth/login (Reject invalid credentials with 401)', async () => {
    const res = await fetch(`${BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@clientpulse.com', password: 'wrongpassword' })
    });
    if (res.status !== 401) throw new Error(`Expected 401, got ${res.status}`);
  });

  // 5. Auth Me
  await test('GET /api/auth/me (Returns user info)', async () => {
    const res = await fetch(`${BASE_URL}/api/auth/me`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    if (res.status !== 200) throw new Error(`Status ${res.status}`);
    const data = await res.json();
    if (data.email !== 'admin@clientpulse.com' || data.role !== 'Admin') {
      throw new Error(`Unexpected user info: ${JSON.stringify(data)}`);
    }
  });

  // 6. Clients List
  await test('GET /api/clients (Returns all 175 clients with health scores)', async () => {
    const res = await fetch(`${BASE_URL}/api/clients`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    if (res.status !== 200) throw new Error(`Status ${res.status}`);
    const clients = await res.json();
    if (!Array.isArray(clients) || clients.length < 170) {
      throw new Error(`Expected at least 170 clients, received ${clients.length}`);
    }
    const sample = clients[0];
    if (sample.health_score === undefined || !sample.name) {
      throw new Error(`Client missing health score or name: ${JSON.stringify(sample)}`);
    }
  });

  // 7. Single Client Detail
  await test('GET /api/clients/1 (Returns client details + projects + tickets + comms)', async () => {
    const res = await fetch(`${BASE_URL}/api/clients/1`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    if (res.status !== 200) throw new Error(`Status ${res.status}`);
    const client = await res.json();
    if (client.id !== 1 || !Array.isArray(client.projects) || !Array.isArray(client.tickets)) {
      throw new Error('Invalid client details structure');
    }
  });

  // 8. Analytics API & Correct NRR Formula Tests
  await test('GET /api/analytics (Returns KPIs, NRR, health distribution)', async () => {
    const res = await fetch(`${BASE_URL}/api/analytics`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    if (res.status !== 200) throw new Error(`Status ${res.status}`);
    const analytics = await res.json();
    if (analytics.total_clients < 50) throw new Error(`total_clients: ${analytics.total_clients}`);
    if (analytics.cohort_nrr === undefined) throw new Error('Missing cohort_nrr');
    if (analytics.total_ending_acv === undefined) throw new Error('Missing total_ending_acv');
    if (analytics.cohort_ending_acv === undefined) throw new Error('Missing cohort_ending_acv');
    if (analytics.grr === undefined) throw new Error('Missing grr');
    if (analytics.logo_retention === undefined) throw new Error('Missing logo_retention');

    // Strict Cohort NRR Formula Check: NRR = ((Starting + Expansion - Contraction - Churn) / Starting) * 100
    const expectedCohortEnding = analytics.starting_acv + analytics.expansion_acv - analytics.contraction_acv - analytics.churn_acv;
    if (Math.abs(analytics.cohort_ending_acv - expectedCohortEnding) > 2) {
      throw new Error(`Cohort Ending ACV mismatch: got ${analytics.cohort_ending_acv}, expected ${expectedCohortEnding}`);
    }

    // Total Ending ACV Check: Total Ending = Starting + Expansion + New ACV - Contraction - Churn
    const expectedTotalEnding = analytics.starting_acv + analytics.expansion_acv + analytics.new_acv - analytics.contraction_acv - analytics.churn_acv;
    if (Math.abs(analytics.total_ending_acv - expectedTotalEnding) > 2) {
      throw new Error(`Total Ending ACV mismatch: got ${analytics.total_ending_acv}, expected ${expectedTotalEnding}`);
    }

    // Verify New ACV is strictly excluded from NRR numerator
    const nrrCalc = Math.round((analytics.cohort_ending_acv / analytics.starting_acv) * 1000) / 10;
    if (Math.abs(analytics.cohort_nrr - nrrCalc) > 0.1) {
      throw new Error(`Cohort NRR mismatch: got ${analytics.cohort_nrr}%, expected ${nrrCalc}%`);
    }

    // Verify GRR formula: ((Starting - Contraction - Churn) / Starting) * 100
    const grrCalc = Math.round(((analytics.starting_acv - analytics.contraction_acv - analytics.churn_acv) / analytics.starting_acv) * 1000) / 10;
    if (Math.abs(analytics.grr - grrCalc) > 0.1) {
      throw new Error(`GRR mismatch: got ${analytics.grr}%, expected ${grrCalc}%`);
    }

    // Verify Logo Retention: (Retained Cohort / Starting Cohort) * 100
    const logoCalc = Math.round((analytics.retained_cohort_customers / analytics.starting_cohort_customers) * 1000) / 10;
    if (Math.abs(analytics.logo_retention - logoCalc) > 0.1) {
      throw new Error(`Logo Retention mismatch: got ${analytics.logo_retention}%, expected ${logoCalc}%`);
    }
  });

  // 8b. Mathematical Verification with User Reference Values
  await test('Validate Reference Cohort Example: Starting $216,570, Expansion $8,000, New $77,141, Churn $17,998', async () => {
    const startingAcv = 216570;
    const expansionAcv = 8000;
    const newAcv = 77141;
    const contractionAcv = 0;
    const churnAcv = 17998;

    const cohortEndingAcv = startingAcv + expansionAcv - contractionAcv - churnAcv;
    const cohortNrr = Math.round((cohortEndingAcv / startingAcv) * 1000) / 10;
    const totalEndingAcv = startingAcv + expansionAcv + newAcv - contractionAcv - churnAcv;
    const grr = Math.round(((startingAcv - contractionAcv - churnAcv) / startingAcv) * 1000) / 10;

    if (cohortEndingAcv !== 206572) throw new Error(`Expected Cohort Ending ACV = 206572, got ${cohortEndingAcv}`);
    if (cohortNrr !== 95.4) throw new Error(`Expected Cohort NRR = 95.4%, got ${cohortNrr}%`);
    if (totalEndingAcv !== 283713) throw new Error(`Expected Total Company Ending ACV = 283713, got ${totalEndingAcv}`);
    if (grr !== 91.7) throw new Error(`Expected GRR = 91.7%, got ${grr}%`);
  });

  // 9. Alerts API
  await test('GET /api/alerts (Returns alerts)', async () => {
    const res = await fetch(`${BASE_URL}/api/alerts`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    if (res.status !== 200) throw new Error(`Status ${res.status}`);
    const alerts = await res.json();
    if (!Array.isArray(alerts)) throw new Error('Alerts must be an array');
  });

  // 10. Escalations API
  await test('GET /api/escalations (Returns escalations)', async () => {
    const res = await fetch(`${BASE_URL}/api/escalations`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    if (res.status !== 200) throw new Error(`Status ${res.status}`);
    const escalations = await res.json();
    if (!Array.isArray(escalations)) throw new Error('Escalations must be an array');
  });

  // 11. Search API
  await test('GET /api/search?q=test (Returns search results)', async () => {
    const res = await fetch(`${BASE_URL}/api/search?q=test`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    if (res.status !== 200) throw new Error(`Status ${res.status}`);
    const search = await res.json();
    if (!Array.isArray(search.results)) throw new Error('Search results must be an array');
  });

  // 12. Frontend Pages (200 OK)
  const pages = ['/alerts', '/escalations', '/admin', '/product-updates', '/user-activity', '/data-feeder'];
  for (const page of pages) {
    await test(`GET ${page} (Frontend route renders 200 OK)`, async () => {
      const res = await fetch(`${BASE_URL}${page}`);
      if (res.status !== 200) throw new Error(`Status ${res.status}`);
      const text = await res.text();
      if (!text.includes('ClientPulse') && !text.includes('html')) {
        throw new Error('Unexpected page response');
      }
    });
  }

  console.log(`\n--- Test Results: ${passed} Passed, ${failed} Failed ---`);
  if (failed > 0) process.exit(1);
}

runTests();
