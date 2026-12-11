import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';

export async function GET(request) {
  const { errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  try {
    const historyRows = await db.query(
      `SELECT client_id, score, date
       FROM health_history
       WHERE date IS NOT NULL
       ORDER BY date ASC, id ASC`
    );

    if (!historyRows || historyRows.length === 0) {
      return Response.json([]);
    }

    // Aggregate latest recorded score per client within each month (YYYY-MM)
    const monthClientLatest = new Map();
    for (const row of historyRows) {
      const dateStr = row.date instanceof Date
        ? row.date.toISOString().slice(0, 10)
        : String(row.date).slice(0, 10);
      const monthKey = dateStr.slice(0, 7);
      if (!/^\d{4}-\d{2}$/.test(monthKey)) continue;

      if (!monthClientLatest.has(monthKey)) {
        monthClientLatest.set(monthKey, new Map());
      }
      monthClientLatest.get(monthKey).set(row.client_id, Number(row.score || 0));
    }

    const sortedMonths = Array.from(monthClientLatest.keys()).sort().slice(-6);
    const months = sortedMonths.map((monthKey) => {
      const scoresMap = monthClientLatest.get(monthKey);
      let healthy = 0;
      let atRisk = 0;
      let critical = 0;
      let excellent = 0;
      let good = 0;

      for (const score of scoresMap.values()) {
        if (score >= 70) healthy++;
        else if (score >= 40) atRisk++;
        else critical++;

        if (score >= 80) excellent++;
        else if (score >= 60) good++;
      }

      return {
        month: monthKey,
        healthy,
        atRisk,
        critical,
        excellent,
        good,
        fair: atRisk,
        poor: critical
      };
    });

    return Response.json(months);
  } catch (err) {
    console.warn('[health-trend] Query notice:', err.message);
    return Response.json([]);
  }
}
