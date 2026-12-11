import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET || 'clientpulse_super_secret_jwt_key_for_internal_use';
const token = jwt.sign({ sub: 'admin@clientpulse.com', role: 'Admin', name: 'admin' }, JWT_SECRET, { expiresIn: '1d' });

const headers = {
  'Authorization': `Bearer ${token}`,
  'Content-Type': 'application/json'
};

async function testEndpoint(name, url, options = {}) {
  try {
    const res = await fetch(`http://localhost:3000${url}`, {
      headers,
      ...options
    });
    const status = res.status;
    let data;
    try {
      data = await res.json();
    } catch {
      data = await res.text();
    }
    if (status >= 200 && status < 300) {
      console.log(`[PASS] ${name} -> Status ${status}`);
      return { success: true, data };
    } else {
      console.error(`[FAIL] ${name} -> Status ${status}`, data);
      return { success: false, data, status };
    }
  } catch (err) {
    console.error(`[ERROR] ${name} -> Network error:`, err.message);
    return { success: false, error: err.message };
  }
}

async function runSmartTesterAudit() {
  console.log('=== SMART TESTER AUDIT: ClientPulse CustomApp ===\n');

  // 1. Alerts endpoint (Image 3 fix verification)
  const alertsTest = await testEndpoint('GET /api/alerts', '/api/alerts');
  if (alertsTest.success) {
    console.log(`       Received ${alertsTest.data?.length || 0} alerts (0 were 500)`);
  }

  // 2. Client 26 Profile
  const clientTest = await testEndpoint('GET /api/clients/26', '/api/clients/26');
  if (clientTest.success) {
    console.log(`       Client: ${clientTest.data?.name}, Health Score: ${clientTest.data?.health_score}`);
  }

  // 3. AI Research Copilot for Client 26 (Image 3 fix verification)
  const researchTest = await testEndpoint('POST /api/clients/26/research', '/api/clients/26/research', {
    method: 'POST',
    body: JSON.stringify({ query: 'What this client do?' })
  });
  if (researchTest.success) {
    console.log(`       Copilot Answer: ${researchTest.data?.answer?.slice(0, 100)}...`);
  }

  // 4. Analytics for Client 26 (Image 4 fix verification)
  const analyticsTest = await testEndpoint('GET /api/analytics/clients/26', '/api/analytics/clients/26');
  if (analyticsTest.success) {
    console.log(`       Total Comms: ${analyticsTest.data?.total_communications}`);
    console.log(`       Total Projects: ${analyticsTest.data?.total_projects}`);
    console.log(`       Total Tickets: ${analyticsTest.data?.total_tickets}`);
    console.log(`       Next Expected Activity: ${analyticsTest.data?.next_expected_activity}`);
    console.log(`       Communication Trend Months: ${analyticsTest.data?.communication_trend?.length}`);
  }

  // 5. Contacts / Client Users for Client 26 (Image 2 fix verification)
  const usersTest = await testEndpoint('GET /api/clients/26/users', '/api/clients/26/users');
  if (usersTest.success) {
    console.log(`       Contacts count: ${usersTest.data?.length}`);
  }

  // 6. Escalations for Client 26
  const escTest = await testEndpoint('GET /api/escalations/client/26', '/api/escalations/client/26');
  if (escTest.success) {
    console.log(`       Escalations count: ${escTest.data?.length}`);
  }

  // 7. General Analytics (NRR / ACV breakdown)
  const nrrTest = await testEndpoint('GET /api/analytics', '/api/analytics');
  if (nrrTest.success) {
    console.log(`       Cohort NRR: ${nrrTest.data?.cohort_nrr}%`);
    console.log(`       Starting ACV: $${nrrTest.data?.starting_acv}`);
    console.log(`       Expansion: $${nrrTest.data?.expansion_acv}`);
    console.log(`       New ACV (Excluded from NRR): $${nrrTest.data?.new_acv}`);
    console.log(`       Total Ending ACV: $${nrrTest.data?.total_ending_acv}`);
    console.log(`       Communication Trend (6M): ${nrrTest.data?.communication_trend?.map(t => `${t.month}:${t.count}`).join(', ')}`);
  }

  console.log('\n=== AUDIT COMPLETE ===');
}

runSmartTesterAudit();
