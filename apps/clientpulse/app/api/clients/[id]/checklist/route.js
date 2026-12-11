import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { isNewClientAccount } from '@/lib/healthScore';

const STANDARD_CSM_CHECKLIST = [
  // Phase 1: Onboarding & Kickoff (Day 0 - 30)
  {
    phase: 'Onboarding & Kickoff',
    task_name: 'Discovery & Kickoff Alignment Call',
    description: 'Review business goals, survey use cases, and key milestones with executive champion.',
    target_days: 7,
    order_index: 1
  },
  {
    phase: 'Onboarding & Kickoff',
    task_name: 'Technical Setup & User Provisioning',
    description: 'Configure organization portal, SSO integration, user accounts, and CRM synchronization.',
    target_days: 14,
    order_index: 2
  },
  {
    phase: 'Onboarding & Kickoff',
    task_name: 'Core Team Survey Builder Training',
    description: 'Hands-on training session covering survey construction, question logic, and branding templates.',
    target_days: 21,
    order_index: 3
  },
  {
    phase: 'Onboarding & Kickoff',
    task_name: 'First Production Survey Launched Live',
    description: 'Assist team with launching their first live project and verify response collection.',
    target_days: 30,
    order_index: 4
  },
  {
    phase: 'Onboarding & Kickoff',
    task_name: '30-Day Check-in & Handoff to Steady State',
    description: 'Conduct 30-day review of survey metrics, answer team questions, and establish monthly check-in cadence.',
    target_days: 30,
    order_index: 5
  },

  // Phase 2: Adoption & Value Realization (Day 31 - 90)
  {
    phase: 'Adoption & Value Realization',
    task_name: '60-Day Utilization & Health Review',
    description: 'Analyze response rates, active user volume, and platform adoption across departments.',
    target_days: 60,
    order_index: 6
  },
  {
    phase: 'Adoption & Value Realization',
    task_name: 'Question Logic & Advanced Features Session',
    description: 'Introduce CX workflows, custom reporting dashboards, and export automation.',
    target_days: 75,
    order_index: 7
  },
  {
    phase: 'Adoption & Value Realization',
    task_name: 'Champion Sentiment & Monthly Touchpoint',
    description: 'Verify ongoing satisfaction with the primary stakeholder and address any support friction.',
    target_days: 90,
    order_index: 8
  },

  // Phase 3: Maturity & Governance (Day 91 - 180)
  {
    phase: 'Maturity & Governance',
    task_name: 'Mid-Year Strategic Review (QBR)',
    description: 'Present formal Quarterly Business Review analyzing response volume, ROI, and business outcomes.',
    target_days: 120,
    order_index: 9
  },
  {
    phase: 'Maturity & Governance',
    task_name: 'Cross-Department Expansion Discovery',
    description: 'Identify other departments or survey research use cases within the organization.',
    target_days: 150,
    order_index: 10
  },
  {
    phase: 'Maturity & Governance',
    task_name: 'Executive Sponsor Alignment Check',
    description: 'Ensure ongoing executive visibility, strategic sponsor alignment, and NPS health.',
    target_days: 180,
    order_index: 11
  },

  // Phase 4: Renewal & Growth (Day 181 - 365)
  {
    phase: 'Renewal & Growth',
    task_name: '120-Day Pre-Renewal Risk & Health Audit',
    description: 'Examine usage trends, license allocation, open support tickets, and renewal timing.',
    target_days: 245,
    order_index: 12
  },
  {
    phase: 'Renewal & Growth',
    task_name: '90-Day Renewal Proposal & Commercial Review',
    description: 'Schedule commercial discussion, present renewal agreement, and review licensing tiers.',
    target_days: 275,
    order_index: 13
  },
  {
    phase: 'Renewal & Growth',
    task_name: 'Contract Renewal Finalization & Advocacy Request',
    description: 'Execute renewal agreement, celebrate partnership continuation, and request case study or quote.',
    target_days: 365,
    order_index: 14
  }
];

export async function GET(request, { params }) {
  const { errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const resolvedParams = await params;
  const clientId = parseInt(resolvedParams.id, 10);
  if (isNaN(clientId)) {
    return Response.json({ detail: 'Invalid client ID' }, { status: 400 });
  }

  const client = await db.get('SELECT * FROM clients WHERE id = ?', [clientId]);
  if (!client) {
    return Response.json({ detail: 'Client not found' }, { status: 404 });
  }

  // Check if checklist already exists for this client
  let items = await db.query(
    'SELECT * FROM client_checklists WHERE client_id = ? ORDER BY order_index ASC, id ASC',
    [clientId]
  );

  // If no checklist items exist yet, seed the 14 standard enterprise items
  if (items.length === 0) {
    const startDate = client.contract_start ? new Date(client.contract_start) : new Date();
    const nowStr = new Date().toISOString();
    const projects = await db.query('SELECT id, start_date, created_at FROM projects WHERE client_id = ?', [clientId]);
    const communications = await db.query('SELECT id, date FROM communications WHERE client_id = ?', [clientId]);
    const isNewClient = isNewClientAccount(client, { projects, communications });

    await db.transaction(async () => {
      for (const item of STANDARD_CSM_CHECKLIST) {
        const dueDate = new Date(startDate);
        dueDate.setDate(dueDate.getDate() + item.target_days);
        const dueStr = dueDate.toISOString().split('T')[0];

        // If client already had onboarding meeting link, link it to task 1
        const meetingLink = (item.order_index === 1 && client.onboarding_meeting_link) ? client.onboarding_meeting_link : null;

        // Auto-complete kickoff if monthly checkin already confirmed
        let isComp = false;
        let compAt = null;
        if (item.order_index === 1 && client.monthly_checkin_done) {
          isComp = true;
          compAt = nowStr;
        }

        await db.run(
          `INSERT INTO client_checklists 
           (client_id, phase, task_name, description, target_days, is_completed, completed_at, due_date, meeting_link, include_in_score, order_index, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            clientId,
            item.phase,
            item.task_name,
            item.description,
            item.target_days,
            isComp,
            compAt,
            dueStr,
            meetingLink,
            isNewClient,
            item.order_index,
            nowStr,
            nowStr
          ]
        );
      }
    });

    items = await db.query(
      'SELECT * FROM client_checklists WHERE client_id = ? ORDER BY order_index ASC, id ASC',
      [clientId]
    );
  }

  return Response.json(items);
}

export async function POST(request, { params }) {
  const { errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const resolvedParams = await params;
  const clientId = parseInt(resolvedParams.id, 10);
  const payload = await request.json();

  const taskName = (payload.task_name || '').trim();
  const phase = (payload.phase || 'Onboarding & Kickoff').trim();
  const description = (payload.description || '').trim();
  const dueDate = payload.due_date ? String(payload.due_date).split('T')[0] : null;
  const meetingLink = (payload.meeting_link || '').trim();

  if (!taskName) {
    return Response.json({ detail: 'Task name is required' }, { status: 400 });
  }

  const client = await db.get('SELECT * FROM clients WHERE id = ?', [clientId]);
  const projects = client ? await db.query('SELECT id, start_date, created_at FROM projects WHERE client_id = ?', [clientId]) : [];
  const communications = client ? await db.query('SELECT id, date FROM communications WHERE client_id = ?', [clientId]) : [];
  const isNewClient = isNewClientAccount(client, { projects, communications });
  const includeInScore = 'include_in_score' in payload ? Boolean(payload.include_in_score) : isNewClient;

  const maxOrderRow = await db.get('SELECT MAX(order_index) as m FROM client_checklists WHERE client_id = ?', [clientId]);
  const maxOrder = Number(maxOrderRow?.m || 0);
  const nowStr = new Date().toISOString();

  const result = await db.run(
    `INSERT INTO client_checklists 
     (client_id, phase, task_name, description, target_days, is_completed, due_date, meeting_link, include_in_score, order_index, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, false, ?, ?, ?, ?, ?, ?)`,
    [
      clientId,
      phase,
      taskName,
      description,
      payload.target_days || 30,
      dueDate,
      meetingLink,
      includeInScore,
      maxOrder + 1,
      nowStr,
      nowStr
    ]
  );

  const newItem = await db.get('SELECT * FROM client_checklists WHERE id = ?', [result.lastInsertRowid]);
  return Response.json(newItem, { status: 201 });
}
