import db from '@/lib/db';
import { requireRole } from '@/lib/auth';

function parseCSVLine(line) {
  const result = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  result.push(current.trim());
  return result;
}

export async function POST(request) {
  const { user, errorResponse } = requireRole(request, ['Admin', 'Manager', 'Team Lead', 'Leadership']);
  if (errorResponse) return errorResponse;

  const url = new URL(request.url);
  const duplicateAction = url.searchParams.get('duplicate_action') || 'skip';

  const csvText = await request.text();
  if (!csvText || !csvText.trim()) {
    return Response.json({ detail: 'Empty CSV content' }, { status: 400 });
  }

  const lines = csvText.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  if (lines.length < 2) {
    return Response.json({ detail: 'CSV must contain a header and at least one data row' }, { status: 400 });
  }

  // Parse header
  const header = parseCSVLine(lines[0]).map(h => h.toLowerCase());
  const nameIdx = header.findIndex(h => h.includes('name') || h.includes('client'));
  const emailIdx = header.findIndex(h => h.includes('email'));
  const acvIdx = header.findIndex(h => h.includes('acv') || h.includes('value') || h.includes('contract'));
  const expiryIdx = header.findIndex(h => h.includes('expiry') || h.includes('renewal') || h.includes('end'));
  const regionIdx = header.findIndex(h => h.includes('region'));
  const csmIdx = header.findIndex(h => h.includes('csm'));

  let insertedCount = 0;
  let updatedCount = 0;
  let skippedCount = 0;
  const nowStr = new Date().toISOString();

  await db.transaction(async () => {
    for (let i = 1; i < lines.length; i++) {
      const parts = parseCSVLine(lines[i]);
      if (parts.length === 0 || !parts.some(Boolean)) continue;

      const name = nameIdx >= 0 ? parts[nameIdx] : parts[0];
      if (!name) continue;

      const email = emailIdx >= 0 ? parts[emailIdx] : (parts[1] || null);
      const acvRaw = acvIdx >= 0 ? parts[acvIdx] : (parts[2] || '0');
      const contractValue = parseFloat(String(acvRaw).replace(/[^0-9.-]/g, '')) || 0;
      const renewalDate = expiryIdx >= 0 ? parts[expiryIdx] : (parts[3] || null);
      const region = regionIdx >= 0 ? parts[regionIdx] : (parts[4] || null);
      const csmIdRaw = csmIdx >= 0 ? parts[csmIdx] : (parts[5] || null);
      const csmId = csmIdRaw ? parseInt(csmIdRaw, 10) || null : null;

      // Check duplicate
      const existing = await db.get(
        'SELECT id FROM clients WHERE LOWER(name) = ? OR (main_contact_email IS NOT NULL AND LOWER(main_contact_email) = ?)',
        [name.toLowerCase(), (email || '').toLowerCase()]
      );

      if (existing) {
        if (duplicateAction === 'skip') {
          skippedCount++;
          continue;
        } else if (duplicateAction === 'overwrite') {
          await db.run(
            `UPDATE clients 
             SET contract_value = ?, renewal_date = ?, region = COALESCE(?, region), csm_id = COALESCE(?, csm_id), updated_at = ?
             WHERE id = ?`,
            [contractValue, renewalDate, region, csmId, nowStr, existing.id]
          );
          updatedCount++;
        }
      } else {
        await db.run(
          `INSERT INTO clients (
            name, main_contact_email, contract_value, renewal_date, region, csm_id,
            status, renewal_status, churn_risk, manual_health_score, csm_assigned_at, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, 'Active', 'Active', 'LOW', 85, ?, ?, ?)`,
          [name, email || null, contractValue, renewalDate || null, region || null, csmId, csmId ? nowStr : null, nowStr, nowStr]
        );
        insertedCount++;
      }
    }
  });

  return Response.json({
    success: true,
    message: `Processed CSV. Inserted: ${insertedCount}, Updated: ${updatedCount}, Skipped: ${skippedCount}`,
    inserted: insertedCount,
    updated: updatedCount,
    skipped: skippedCount
  });
}
