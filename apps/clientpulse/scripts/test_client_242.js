import { runAiAnalysis } from '../lib/aiAnalysis.js';
import db from '../lib/db.js';

async function run() {
  const c = await db.get('SELECT id, name FROM clients WHERE id = 242');
  console.log('Client 242:', c);
  if (c) {
    const res = await runAiAnalysis(242);
    console.log('Analysis completed successfully. Score:', res.health_score);
  }
  process.exit(0);
}

run().catch(err => {
  console.error('Error running 242:', err);
  process.exit(1);
});
