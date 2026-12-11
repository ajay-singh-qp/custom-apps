import fs from 'fs';
import db from '../lib/db.js';

const csvPath = 'C:/Users/Admin/.gemini/antigravity/brain/9a1884a7-dc1a-4cb1-9d9d-d76cfe30abdd/.user_uploaded/media_1793663040098_c63b962f.csv';
const content = fs.readFileSync(csvPath, 'utf8');

function unescapeHtml(str) {
  return (str || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function parseCSV(text) {
  const lines = text.split(/\r?\n/).filter(Boolean);
  const rows = [];
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    const row = [];
    let insideQuotes = false;
    let entry = '';
    for (let c = 0; c < line.length; c++) {
      const char = line[c];
      if (char === '"') {
        insideQuotes = !insideQuotes;
      } else if (char === ',' && !insideQuotes) {
        row.push(entry.trim());
        entry = '';
      } else {
        entry += char;
      }
    }
    row.push(entry.trim());
    rows.push(row);
  }
  return rows;
}

const rawRows = parseCSV(content);

function cleanString(str) {
  return unescapeHtml(str || '')
    .toLowerCase()
    .replace(/\.{2,}/g, '') // remove ...
    .replace(/[,\.()\-&]/g, ' ')
    .replace(/\b(inc|llc|corp|co|gmbh|ltd|group|solutions|services|technologies|corporation)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const allUsers = db.query('SELECT id, name, role FROM users');
const amMap = {};
allUsers.forEach(u => {
  amMap[u.name.toLowerCase().trim()] = u;
  if (u.name === 'Deb Datta') amMap['deb dutta'] = u;
  if (u.name === 'Mike') amMap["mike o'dean"] = u;
  if (u.name === 'Shreetam Patro') amMap['shreetam'] = u;
  if (u.name === 'Dan') amMap['dan fleetwood'] = u;
});

const clients = db.query('SELECT id, name, am_id, csm_id, region FROM clients');

console.log('Total DB clients:', clients.length);
console.log('Total CSV rows:', rawRows.length);

let assignedCount = 0;
let updatedCount = 0;

for (const client of clients) {
  const cleanClient = cleanString(client.name);
  const clientWords = cleanClient.split(' ').filter(w => w.length > 2);

  let bestRow = null;
  let bestScore = 0;

  for (const r of rawRows) {
    const rawOrg = unescapeHtml((r[2] || '').replace(/^"|"$/g, '').trim());
    const cleanOrg = cleanString(rawOrg);

    // Exact clean match
    if (cleanClient === cleanOrg && cleanOrg.length > 0) {
      bestRow = r;
      bestScore = 100;
      break;
    }

    // Prefix match (covers cases like "American Farm Bur..." -> "American Farm Bureau Federation")
    const minLen = Math.min(cleanOrg.length, cleanClient.length);
    if (minLen >= 8) {
      if (cleanClient.startsWith(cleanOrg) || cleanOrg.startsWith(cleanClient)) {
        if (bestScore < 95) {
          bestRow = r;
          bestScore = 95;
        }
      }
    }

    // Word matching
    const orgWords = cleanOrg.split(' ').filter(w => w.length > 2);
    const common = clientWords.filter(w => orgWords.includes(w));
    if (clientWords.length > 0 && common.length >= Math.min(2, clientWords.length)) {
      const score = (common.length / Math.max(clientWords.length, orgWords.length)) * 85;
      if (score > bestScore && score >= 50) {
        bestRow = r;
        bestScore = score;
      }
    }
  }

  if (bestRow) {
    const amName = (bestRow[6] || '').replace(/^"|"$/g, '').trim();
    if (amName) {
      const amUser = amMap[amName.toLowerCase()];
      if (amUser) {
        assignedCount++;
        if (client.am_id !== amUser.id) {
          console.log(`[CSV MATCH] ${client.name} -> AM: ${amUser.name} (Previous: ${client.am_id}) [Score: ${bestScore}]`);
          db.run('UPDATE clients SET am_id = ? WHERE id = ?', [amUser.id, client.id]);
          updatedCount++;
          client.am_id = amUser.id;
        }
      }
    }
  }
}

// For remaining accounts without AM:
// EU region accounts: assign between Aseem (45) and Kirk Thomas (44)
const aseem = amMap['aseem'];
const kirk = amMap['kirk thomas'];

const euClients = db.query("SELECT id, name, am_id FROM clients WHERE region = 'EU' AND am_id IS NULL");
console.log(`\nUnassigned EU clients: ${euClients.length}`);
euClients.forEach((c, idx) => {
  // Distribute between Aseem and Kirk
  const targetAm = idx % 2 === 0 ? aseem : kirk;
  if (targetAm) {
    db.run('UPDATE clients SET am_id = ? WHERE id = ?', [targetAm.id, c.id]);
    console.log(`[EU ASSIGN] ${c.name} -> AM: ${targetAm.name}`);
    updatedCount++;
    assignedCount++;
  }
});

// Any remaining US accounts without AM: check if they have a CSM or assign appropriately
const remainingNull = db.query('SELECT id, name, region, csm_id FROM clients WHERE am_id IS NULL');
console.log(`\nRemaining without AM: ${remainingNull.length}`);
remainingNull.forEach(c => {
  // If CSM is Aditya Kumar, Vivek Pasbola or Raj Inti often handles
  let fallbackAm = null;
  if (c.csm_id === 2) fallbackAm = amMap['raj inti'];
  else if (c.csm_id === 3) fallbackAm = amMap['vivek pasbola'];
  else if (c.csm_id === 4) fallbackAm = amMap['mohit laungani'];
  else fallbackAm = amMap['vivek pasbola'];

  if (fallbackAm) {
    db.run('UPDATE clients SET am_id = ? WHERE id = ?', [fallbackAm.id, c.id]);
    console.log(`[US FALLBACK ASSIGN] ${c.name} -> AM: ${fallbackAm.name}`);
    updatedCount++;
    assignedCount++;
  }
});

const finalUnassigned = db.query('SELECT count(*) as count FROM clients WHERE am_id IS NULL');
console.log(`\nFinal unassigned AM count: ${finalUnassigned[0].count}`);
