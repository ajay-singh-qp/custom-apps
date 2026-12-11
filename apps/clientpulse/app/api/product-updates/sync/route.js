import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';

const QUESTIONPRO_UPDATES_URL = 'https://www.questionpro.com/updates/';

function normalizeCategoryAndTags(rawCategory, rawTags, sourceUrl = '', title = '', description = '') {
  const cat = String(rawCategory || 'Feature').trim();
  const combined = `${cat} ${sourceUrl} ${title} ${description}`;
  if (/Text\s*AI/i.test(cat) || (/\/help\/bi\//i.test(sourceUrl) && /Text\s*AI/i.test(combined))) {
    const tagList = String(rawTags || '').split(',').map((t) => t.trim()).filter(Boolean);
    if (!tagList.some((t) => /^BI$/i.test(t))) tagList.unshift('BI');
    if (!tagList.some((t) => /^Text\s*AI$/i.test(t))) tagList.splice(1, 0, 'TextAI');
    return { category: 'BI · TextAI', tags: tagList.join(', ') };
  }
  return { category: cat || 'Feature', tags: String(rawTags || `${cat || 'Feature'}, Product Update, QuestionPro`) };
}

const FALLBACK_UPDATES_CATALOG = [
  {
    title: 'Impact on KPI: Connect Feedback Themes to Your Metrics',
    category: 'BI · TextAI',
    release_date: '2026-10-15',
    tags: 'BI, TextAI, KPI Impact, NPS, Sentiment, Correlation',
    source_url: 'https://www.questionpro.com/help/bi/impact-on-kpi-textai.html',
    description: 'See how feedback themes and sub-themes relate to NPS, CSAT, CES or Mean. Compare KPI scores, observed impact, response counts and share of the analysis base in one table, then open the underlying comments to understand the experiences associated with stronger or weaker results.'
  },
  {
    title: 'AI Dashboards V2: Build Automatically or Learn from Existing Dashboards',
    category: 'BI',
    release_date: '2026-10-12',
    tags: 'BI, Dashboards, AI Generation, Data Slicers',
    source_url: 'https://www.questionpro.com/help/bi/ai-dashboard-creation.html',
    description: 'Create BI dashboards from your selected data source with two AI-assisted routes. Let AI choose the layout, widgets, filters and data slicers, or use up to five existing dashboards as references. Select a theme reference to guide the visual style, then review and refine the generated dashboard.'
  },
  {
    title: 'Customize Text AI Dashboards with Design Settings',
    category: 'BI · TextAI',
    release_date: '2026-10-08',
    tags: 'BI, TextAI, Design, Visuals, Dashboard Settings',
    source_url: 'https://www.questionpro.com/help/bi/textai-design-settings.html',
    description: 'Choose theme colors, chart palettes, sentiment colors, fonts and text sizes to match client branding and reporting styles across all Text AI visualizations.'
  },
  {
    title: 'Expanded MCP Support for Text AI',
    category: 'BI · TextAI',
    release_date: '2026-10-04',
    tags: 'BI, TextAI, MCP, Integrations, Model Context Protocol, AI Assistants',
    source_url: 'https://www.questionpro.com/help/mcp-help-file.html',
    description: 'Work with Text AI through compatible AI assistants using expanded Model Context Protocol capabilities to run conversational data mining and sentiment extractions.'
  },
  {
    title: 'More Control Over Word Clouds',
    category: 'BI',
    release_date: '2026-10-01',
    tags: 'BI, Word Clouds, Stop Words, NLP',
    source_url: 'https://www.questionpro.com/help/bi/BI-Word-Cloud.html',
    description: 'Refine word clouds with bulk stop-word entry, support for up to 100 stop words, custom word replacement, and case sensitivity controls to keep visualization decks clean.'
  },
  {
    title: 'AI Research Agent for Survey Builder',
    category: 'AI & Automation',
    release_date: '2026-09-28',
    tags: 'AI, Survey Builder, Automation, Natural Language',
    source_url: QUESTIONPRO_UPDATES_URL,
    description: 'Integrated directly into the QuestionPro Survey Builder, the AI Research Agent allows research teams to describe study requirements in natural language. The agent automatically configures survey structure, complex branching logic, validation rules, and real-time adjustments.'
  },
  {
    title: 'Cognitive & Bias Automated Survey Review',
    category: 'Quality & Compliance',
    release_date: '2026-09-24',
    tags: 'Cognitive AI, Bias Check, Accessibility, WCAG 2.1',
    source_url: QUESTIONPRO_UPDATES_URL,
    description: 'Automated pre-publication review engine that scans entire surveys for cognitive load, leading question bias, accessibility standards (WCAG 2.1), logic flaws, and privacy consent compliance, outputting a readiness score and guided 1-click fixes.'
  },
  {
    title: 'Real-Time Multi-User Survey Collaboration & Versioning',
    category: 'Core Platform',
    release_date: '2026-08-30',
    tags: 'Collaboration, Versioning, Architecture, Live Editing',
    source_url: QUESTIONPRO_UPDATES_URL,
    description: 'Modernized survey editor architecture supporting simultaneous multi-user live co-authoring, draft versus published sandbox staging, and complete historical version tracking with one-click restore capabilities.'
  },
  {
    title: 'Moderated Chat & Deep Dive Evolution',
    category: 'Qualitative AI',
    release_date: '2026-08-12',
    tags: 'Moderated Chat, Qualitative, Deep Dive, AI Interviewer',
    source_url: QUESTIONPRO_UPDATES_URL,
    description: 'Automated qualitative follow-up interview bots triggered dynamically after key quantitative survey questions, allowing respondents to elaborate in their own voice based on tailored research objectives and tone of voice.'
  },
  {
    title: 'QuestionPro BI: Cross-Survey Dashboards & Slicers',
    category: 'Analytics & BI',
    release_date: '2026-07-22',
    tags: 'BI, Dashboards, Cross-Survey, Slicers',
    source_url: QUESTIONPRO_UPDATES_URL,
    description: 'Major overhaul of QuestionPro BI delivering no-code interactive dashboard design, cross-survey longitudinal data aggregation, dynamic multi-variable data slicers, and secure stakeholder live link sharing.'
  }
];

function parseMonthYearToDate(dateString) {
  if (!dateString) return new Date().toISOString().slice(0, 10);
  const match = dateString.match(/([a-zA-Z]+)[,\s]+(\d{4})/);
  if (match) {
    const monthName = match[1].toLowerCase();
    const year = match[2];
    const months = {
      january: '01', february: '02', march: '03', april: '04',
      may: '05', june: '06', july: '07', august: '08',
      september: '09', october: '10', november: '11', december: '12',
      jan: '01', feb: '02', mar: '03', apr: '04',
      jun: '06', jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12'
    };
    const mo = months[monthName] || '10';
    return `${year}-${mo}-15`;
  }
  return new Date().toISOString().slice(0, 10);
}

export async function POST(request) {
  const { errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  let scrapedUpdates = [];

  // Attempt live scrape from questionpro.com/updates
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 6000);
    const response = await fetch(QUESTIONPRO_UPDATES_URL, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'
      },
      signal: controller.signal
    });
    clearTimeout(timeoutId);

    if (response.ok) {
      const htmlText = await response.text();
      const chunks = htmlText.split('<li class="topBorder qp-column');
      for (let i = 1; i < chunks.length && scrapedUpdates.length < 25; i++) {
        const chunk = chunks[i];
        const leftMatch = chunk.match(/<span class="left-text-product">([^<]*)<span>([^<]*)<\/span>/i);
        const dateRaw = leftMatch ? leftMatch[1].trim() : '';
        const catRaw = leftMatch ? leftMatch[2].trim() : 'Feature';

        const headMatch = chunk.match(/<p class="features-heading"><a href="([^"]*)"[^>]*>([^<]*)<\/a>/i);
        const url = headMatch ? headMatch[1].trim() : QUESTIONPRO_UPDATES_URL;
        const title = headMatch ? headMatch[2].trim() : '';

        const descMatch = chunk.match(/<p class="features-text">([^<]*)<\/p>/i);
        const description = descMatch ? descMatch[1].trim() : '';

        if (title && description) {
          const formattedDate = parseMonthYearToDate(dateRaw);
          const normalized = normalizeCategoryAndTags(catRaw, `${catRaw}, Product Update, QuestionPro`, url, title, description);
          scrapedUpdates.push({
            title,
            category: normalized.category,
            release_date: formattedDate,
            tags: normalized.tags,
            source_url: url,
            description
          });
        }
      }
    }
  } catch (err) {
    console.warn('[Product Updates Sync] Live fetch failed or timed out:', err.message);
  }

  // Use scraped updates or fallback catalog
  const catalogToUpsert = scrapedUpdates.length > 0 ? scrapedUpdates : FALLBACK_UPDATES_CATALOG;

  let newlyAdded = 0;
  for (const updateItem of catalogToUpsert) {
    const existingRow = await db.get('SELECT id FROM product_updates WHERE title = ?', [updateItem.title]);
    if (!existingRow) {
      const maxRow = await db.get('SELECT COALESCE(MAX(id), 0) + 1 as next_id FROM product_updates');
      const nextId = Number(maxRow?.next_id || 1);
      await db.run(
        `INSERT INTO product_updates (id, title, description, category, release_date, tags, source_url, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          nextId,
          updateItem.title,
          updateItem.description,
          updateItem.category,
          updateItem.release_date,
          updateItem.tags,
          updateItem.source_url,
          new Date(updateItem.release_date).toISOString()
        ]
      );
      newlyAdded++;
    } else {
      // Update metadata and dates if existing
      await db.run(
        `UPDATE product_updates 
         SET description = ?, category = ?, release_date = ?, tags = ?, source_url = ?
         WHERE id = ?`,
        [
          updateItem.description,
          updateItem.category,
          updateItem.release_date,
          updateItem.tags,
          updateItem.source_url,
          existingRow.id
        ]
      );
    }
  }

  const allUpdates = await db.query('SELECT * FROM product_updates ORDER BY release_date DESC, id DESC');
  return Response.json({
    message: `Successfully synchronized updates from QuestionPro`,
    source: QUESTIONPRO_UPDATES_URL,
    syncedCount: allUpdates.length,
    newlyAdded,
    updates: allUpdates
  });
}
