async function runWorkflowTests() {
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

  console.log('--- Starting ClientPulse Next.js End-to-End Workflow Tests ---\n');

  // Login as Admin
  const loginRes = await fetch(`${BASE_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'admin@clientpulse.com', password: 'admin123' })
  });
  const { access_token: token } = await loginRes.json();
  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`
  };

  let testClientId = null;
  let testTicketId = null;
  let testCheckpointId = null;
  let testEscalationId = null;

  // 1. Create client
  await test('Create Client with custom parameters', async () => {
    const res = await fetch(`${BASE_URL}/api/clients`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        name: 'Automated Test Corp ' + Date.now(),
        industry: 'FinTech',
        contract_value: 125000,
        main_contact_name: 'Alex Rivera',
        main_contact_email: 'alex@testcorp.com',
        status: 'Active'
      })
    });
    if (res.status !== 201) throw new Error(`Status ${res.status}`);
    const client = await res.json();
    testClientId = client.id;
    if (!testClientId || client.health_score === undefined) {
      throw new Error('Failed to return created client with health score');
    }
  });

  // 2. Toggle check-in
  await test('Toggle Monthly Check-in', async () => {
    const res = await fetch(`${BASE_URL}/api/clients/${testClientId}/toggle-checkin`, {
      method: 'POST',
      headers
    });
    if (res.status !== 200) throw new Error(`Status ${res.status}`);
    const client = await res.json();
    if (!client.monthly_checkin_done) throw new Error('Checkin was not toggled to done');
  });

  // 3. Create Checkpoint
  await test('Create and Update Checkpoint', async () => {
    const res = await fetch(`${BASE_URL}/api/clients/${testClientId}/checkpoints`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        type: 'Onboarding',
        name: 'Technical Setup & Kickoff',
        status: 'Scheduled',
        date: new Date().toISOString().split('T')[0],
        description: 'Initial kickoff meeting with finTech core team'
      })
    });
    if (res.status !== 201) throw new Error(`Status ${res.status}`);
    const cp = await res.json();
    testCheckpointId = cp.id;

    // Update checkpoint
    const patchRes = await fetch(`${BASE_URL}/api/clients/${testClientId}/checkpoints/${testCheckpointId}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ status: 'Completed', deck_shared: true })
    });
    if (patchRes.status !== 200) throw new Error(`Patch status ${patchRes.status}`);
    const updated = await patchRes.json();
    if (updated.status !== 'Completed') throw new Error('Status not updated to Completed');
  });

  // 4. Create and Update Ticket
  await test('Create and Update Support Ticket', async () => {
    const res = await fetch(`${BASE_URL}/api/clients/${testClientId}/tickets`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        title: 'API Authentication Latency',
        description: 'Intermittent 500ms delay during OAuth handshake',
        priority: 'High',
        ticket_type: 'Bug',
        status: 'Open'
      })
    });
    if (res.status !== 201) throw new Error(`Status ${res.status}`);
    const ticket = await res.json();
    testTicketId = ticket.id;

    // Update ticket
    const putRes = await fetch(`${BASE_URL}/api/tickets/${testTicketId}`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({ status: 'Resolved' })
    });
    if (putRes.status !== 200) throw new Error(`PUT status ${putRes.status}`);
  });

  // 5. Create Communication Log
  await test('Log Client Communication', async () => {
    const res = await fetch(`${BASE_URL}/api/clients/${testClientId}/communications`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        type: 'Meeting',
        summary: 'Met with Alex Rivera to review Q4 implementation roadmap.',
        follow_up_required: false
      })
    });
    if (res.status !== 201) throw new Error(`Status ${res.status}`);
  });

  // 6. Create Deal
  await test('Create Expansion Deal', async () => {
    const res = await fetch(`${BASE_URL}/api/clients/${testClientId}/deals`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        name: 'Enterprise Add-On Module',
        amount: 35000,
        deal_type: 'Add-On',
        outcome: 'Open'
      })
    });
    if (res.status !== 201) throw new Error(`Status ${res.status}`);
  });

  // 7. Full Escalation Lifecycle
  await test('End-to-End Escalation Lifecycle', async () => {
    // A. Create Escalation
    const createRes = await fetch(`${BASE_URL}/api/escalations`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        client_id: testClientId,
        title: 'Escalation for a CSM',
        reason: 'Complex API migration blocker reported by client',
        severity: 'High',
        initial_comment: 'Client requesting urgent architect review'
      })
    });
    if (createRes.status !== 201) throw new Error(`Create status ${createRes.status}`);
    const esc = await createRes.json();
    testEscalationId = esc.id;

    // B. Add Comment
    const commentRes = await fetch(`${BASE_URL}/api/escalations/${testEscalationId}/comments`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        message: 'Architect assigned to troubleshoot the OAuth handshake issue.'
      })
    });
    if (commentRes.status !== 201) throw new Error(`Comment status ${commentRes.status}`);

    // C. Escalate to Management
    const escMgrRes = await fetch(`${BASE_URL}/api/escalations/${testEscalationId}/escalate-to-management`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        management_notes: 'Requires VP engineering signoff for custom rate limit increase'
      })
    });
    if (escMgrRes.status !== 200) throw new Error(`Escalate to management status ${escMgrRes.status}`);

    // D. Resolve Escalation
    const resolveRes = await fetch(`${BASE_URL}/api/escalations/${testEscalationId}/status`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({
        status: 'Resolved',
        resolution_notes: 'Custom rate limits adjusted and verified with client.'
      })
    });
    if (resolveRes.status !== 200) throw new Error(`Resolve status ${resolveRes.status}`);

    // E. Verify Audit History
    const historyRes = await fetch(`${BASE_URL}/api/escalations/${testEscalationId}/history`, {
      headers
    });
    const history = await historyRes.json();
    if (!Array.isArray(history) || history.length === 0) {
      throw new Error('Escalation history audit trail missing');
    }
  });

  // 8. Clean up test client
  await test('Delete Test Client (Admins only)', async () => {
    const res = await fetch(`${BASE_URL}/api/clients/${testClientId}`, {
      method: 'DELETE',
      headers
    });
    if (res.status !== 204) throw new Error(`Delete status ${res.status}`);
  });

  console.log(`\n--- Workflow Test Results: ${passed} Passed, ${failed} Failed ---`);
  if (failed > 0) process.exit(1);
}

runWorkflowTests();
