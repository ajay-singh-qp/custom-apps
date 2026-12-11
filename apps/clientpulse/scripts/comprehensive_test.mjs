import jwt from 'jsonwebtoken';

const JWT_SECRET = 'clientpulse-questionpro-enterprise-secure-jwt-key-2026';
const token = jwt.sign({ sub: 'admin@clientpulse.com', role: 'Admin', name: 'admin' }, JWT_SECRET, { expiresIn: '1d' });

const headers = {
  'Authorization': `Bearer ${token}`,
  'Content-Type': 'application/json'
};

async function test(name, fn) {
  try {
    process.stdout.write(`Testing ${name}... `);
    const start = Date.now();
    await fn();
    console.log(`[PASS] (${Date.now() - start}ms)`);
  } catch (err) {
    console.log(`[FAIL]: ${err.message}`);
  }
}

async function run() {
  console.log('=== COMPREHENSIVE PRODUCTION TEST ===\n');

  // 1. Alerts
  await test('GET /api/alerts', async () => {
    const res = await fetch('http://localhost:3000/api/alerts', { headers });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!Array.isArray(data)) throw new Error('Not an array');
    console.log(`(Got ${data.length} alerts) `);
  });

  // 2. Client 26 Details
  await test('GET /api/clients/26', async () => {
    const res = await fetch('http://localhost:3000/api/clients/26', { headers });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (data.name !== 'AMFA National') throw new Error(`Unexpected name: ${data.name}`);
  });

  // 3. AI Analysis on Client 26 (This was previously throwing "f is not iterable" / 500)
  await test('POST /api/clients/26/ai-analyze', async () => {
    const res = await fetch('http://localhost:3000/api/clients/26/ai-analyze', {
      method: 'POST',
      headers
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(`HTTP ${res.status}: ${errData.detail || 'Failed'}`);
    }
    const data = await res.json();
    if (!data.ai_summary) throw new Error('Missing ai_summary');
    console.log(`(Summary: "${data.ai_summary.slice(0, 45)}...") `);
  });

  // 4. AI Copilot Research on Client 26
  await test('POST /api/clients/26/research', async () => {
    const res = await fetch('http://localhost:3000/api/clients/26/research', {
      method: 'POST',
      headers,
      body: JSON.stringify({ query: 'What this client do?' })
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!data.answer) throw new Error('Missing answer');
    console.log(`(Answer: "${data.answer.slice(0, 45)}...") `);
  });

  // 5. Product Updates Sync from QuestionPro
  await test('POST /api/product-updates/sync', async () => {
    const res = await fetch('http://localhost:3000/api/product-updates/sync', {
      method: 'POST',
      headers
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!data.updates || data.updates.length === 0) throw new Error('No updates returned');
    console.log(`(Synced ${data.syncedCount} items, newly added: ${data.newlyAdded}) `);
  });

  // 6. Product Updates List
  await test('GET /api/product-updates', async () => {
    const res = await fetch('http://localhost:3000/api/product-updates', { headers });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!Array.isArray(data) || data.length === 0) throw new Error('Empty updates list');
    console.log(`(Total updates: ${data.length}, First: "${data[0].title}") `);
  });

  // 7. Client Analytics
  await test('GET /api/analytics/clients/26', async () => {
    const res = await fetch('http://localhost:3000/api/analytics/clients/26', { headers });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (data.total_communications === undefined) throw new Error('Missing analytics data');
  });

  // 8. CSM Skills & Standards (verifies pg-mem correlated subquery fix)
  await test('GET /api/skills', async () => {
    const res = await fetch('http://localhost:3000/api/skills', { headers });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!Array.isArray(data) || data.length === 0) throw new Error('Empty skills list');
    console.log(`(Loaded ${data.length} skills, first: "${data[0].name}") `);
  });

  // 9. Clients List (verifies QBR alignment and health score)
  await test('GET /api/clients', async () => {
    const res = await fetch('http://localhost:3000/api/clients', { headers });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!Array.isArray(data) || data.length === 0) throw new Error('Empty clients list');
    const amfa = data.find(c => c.id === 26);
    if (!amfa) throw new Error('AMFA National not found in list');
    console.log(`(Client 26 Health Score: ${amfa.health_score}, Churn Risk: ${amfa.churn_risk}) `);
  });

  console.log('\n=== ALL TESTS COMPLETED ===');
  process.exit(0);
}

run();
