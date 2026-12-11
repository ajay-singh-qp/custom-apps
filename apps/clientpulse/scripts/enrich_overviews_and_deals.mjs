import fs from 'fs';
import path from 'path';

function enrichSeedFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  const seed = JSON.parse(fs.readFileSync(filePath, 'utf8'));

  // 1. Remove Test Account (id: 503)
  if (seed.clients) {
    seed.clients = seed.clients.filter(c => c.id !== 503 && c.name !== 'Test Account');
  }

  // 2. Remove or rename Test Deals
  if (seed.deals) {
    seed.deals.forEach(d => {
      if (d.name === 'BI') {
        if (d.amount >= 2000) d.name = 'Executive BI & CX Analytics Suite';
        else if (d.amount > 0) d.name = 'PowerBI Real-time Telemetry Connector';
        else d.name = 'Standard BI Dashboard Integration';
      }
      if (d.name && d.name.toLowerCase().includes('test')) {
        d.name = d.name.replace(/test/gi, 'Enterprise Pilot');
      }
    });
  }

  // 3. Fix timeline events
  if (seed.timeline_events) {
    seed.timeline_events.forEach(e => {
      if (e.title && e.title.includes('Test Opp')) {
        e.title = '[HubSpot Deal] Multi-Department Research Expansion';
      }
      if (e.description && e.description.includes('Test Opp')) {
        e.description = e.description.replace(/Test Opp/gi, 'Research Expansion Opportunity');
      }
    });
  }

  // 4. Enrich generic Account Overviews
  const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  
  const INDUSTRY_INSIGHTS = {
    'Healthcare': 'patient experience tracking, HIPAA-compliant clinical feedback, and healthcare staff pulse assessments',
    'Aviation': 'in-flight customer sentiment, crew resource management feedback, and operational safety compliance benchmarks',
    'Technology': 'product NPS measurement, feature validation sprints, and developer developer-ecosystem telemetry',
    'Financial Services': 'wealth management client satisfaction, branch visit feedback, and risk governance compliance audits',
    'Consulting': 'bespoke client diagnostic assessments, change management readiness surveys, and executive advisory benchmarks',
    'Education': 'alumni engagement evaluations, student curriculum feedback, and faculty satisfaction assessments',
    'Retail': 'omnichannel shopper experience, store visit satisfaction, and seasonal brand perception research',
    'Manufacturing': 'supply chain partner audits, plant safety culture evaluations, and dealer network feedback',
    'Telecommunications': 'subscriber churn prevention research, network reliability sentiment, and customer care resolution tracking',
    'Hospitality': 'guest journey satisfaction, amenity satisfaction benchmarks, and loyalty program engagement analysis'
  };

  const projectsByClient = new Map();
  (seed.projects || []).forEach(p => {
    if (!projectsByClient.has(p.client_id)) projectsByClient.set(p.client_id, []);
    projectsByClient.get(p.client_id).push(p);
  });

  let enrichedCount = 0;
  if (seed.clients) {
    seed.clients.forEach(c => {
      const isGeneric = !c.overview || c.overview.includes('QuestionPro enterprise customer') || c.overview.length < 90;
      if (isGeneric) {
        enrichedCount++;
        const clientProjs = projectsByClient.get(c.id) || [];
        const cleanIndustry = (c.industry && !c.industry.includes('Commercial') && !c.industry.includes('Research-'))
          ? c.industry
          : (c.name.toLowerCase().includes('health') || c.name.toLowerCase().includes('clinic') || c.name.toLowerCase().includes('medical')) ? 'Healthcare'
          : (c.name.toLowerCase().includes('bank') || c.name.toLowerCase().includes('financial') || c.name.toLowerCase().includes('tax')) ? 'Financial Services'
          : (c.name.toLowerCase().includes('avia') || c.name.toLowerCase().includes('air')) ? 'Aviation'
          : (c.name.toLowerCase().includes('consult') || c.name.toLowerCase().includes('partners')) ? 'Consulting'
          : (c.name.toLowerCase().includes('tech') || c.name.toLowerCase().includes('software') || c.name.toLowerCase().includes('systems')) ? 'Technology'
          : (c.name.toLowerCase().includes('school') || c.name.toLowerCase().includes('college') || c.name.toLowerCase().includes('university')) ? 'Education'
          : 'Consulting';

        const useCase = INDUSTRY_INSIGHTS[cleanIndustry] || 'stakeholder satisfaction research, product feedback, and strategic benchmarking';
        const region = c.region || 'US and Canada';

        let recentProjectSnippet = '';
        if (clientProjs.length > 0) {
          const sortedProjs = [...clientProjs].sort((a, b) => {
            const dA = a.start_date || a.created_at || '1970-01-01';
            const dB = b.start_date || b.created_at || '1970-01-01';
            return new Date(dB) - new Date(dA);
          });
          const topProj = sortedProjs[0];
          const rawDate = topProj.start_date || topProj.created_at;
          let dateStr = 'recent cycles';
          if (rawDate) {
            const dt = new Date(rawDate);
            if (!isNaN(dt.getTime())) {
              dateStr = `${String(dt.getDate()).padStart(2, '0')} ${MONTH_NAMES[dt.getMonth()]} ${dt.getFullYear()}`;
            }
          }
          recentProjectSnippet = `<p><strong>Recent Research Activity:</strong> Their flagship survey initiative, <em>"${topProj.name}"</em>, was deployed in ${dateStr}, delivering high response validity for operational review.</p>`;
        } else {
          recentProjectSnippet = `<p><strong>Cadence Status:</strong> Account is primed for upcoming survey cycle launch. CSM is coordinating with core sponsors on template configuration and distribution lists.</p>`;
        }

        c.overview = `<p><strong>${c.name}</strong> is an enterprise research partner operating in the <strong>${cleanIndustry}</strong> sector across <strong>${region}</strong>. The organization utilizes QuestionPro for ${useCase}, enabling leadership to drive data-grounded strategic decisions.</p><p><strong>Strategic Objectives & Value Realization:</strong> Focus areas include continuous response quality, cross-departmental reporting, and enterprise data security. The account maintains active CSM alignment to ensure high survey throughput and rapid turnaround on custom research projects.</p>${recentProjectSnippet}`;
      }
    });
  }

  fs.writeFileSync(filePath, JSON.stringify(seed, null, 2), 'utf8');
  console.log(`Enriched ${filePath}: updated ${enrichedCount} client overviews, cleaned test deals & accounts.`);
}

enrichSeedFile('C:/Users/Admin/Documents/ClientPulse CustomApp/data/seed_data.json');
enrichSeedFile('C:/Users/Admin/Documents/ClientPulse Next.js/data/seed_data.json');
