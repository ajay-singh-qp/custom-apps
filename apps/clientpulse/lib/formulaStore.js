import db, { clearCache } from './db.js';
import { DEFAULT_FORMULAS, getDefaultFormulaMap } from './formulaEngine.js';

if (!global.__clientpulse_formula_cache__) {
  global.__clientpulse_formula_cache__ = {
    list: null,
    map: getDefaultFormulaMap(),
    loaded: false
  };
}

export function getActiveFormulasSync() {
  return global.__clientpulse_formula_cache__.map || getDefaultFormulaMap();
}

export function invalidateFormulaCache() {
  global.__clientpulse_formula_cache__.list = null;
  global.__clientpulse_formula_cache__.loaded = false;
  clearCache();
}

export async function getActiveFormulas() {
  const cache = global.__clientpulse_formula_cache__;
  if (cache.loaded && Array.isArray(cache.list)) {
    return cache.list;
  }

  try {
    // Ensure all default formula keys exist in formula_configs
    const existingRows = await db.query('SELECT * FROM formula_configs');
    const existingKeys = new Set((existingRows || []).map((r) => r.key));

    for (const def of DEFAULT_FORMULAS) {
      if (!existingKeys.has(def.key)) {
        await db.run(
          `INSERT INTO formula_configs (key, name, category, scope, description, expression, default_expression, unit, is_active, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, TRUE, ?)
           ON CONFLICT (key) DO NOTHING`,
          [
            def.key,
            def.name,
            def.category,
            def.scope,
            def.description,
            def.expression,
            def.default_expression,
            def.unit,
            new Date().toISOString()
          ]
        );
      }
    }

    const rows = await db.query('SELECT * FROM formula_configs');
    const byKey = new Map((rows || []).map((r) => [r.key, r]));

    // Preserve catalog ordering and metadata
    const ordered = DEFAULT_FORMULAS.map((def) => {
      const row = byKey.get(def.key);
      return {
        key: def.key,
        name: row?.name || def.name,
        category: row?.category || def.category,
        scope: row?.scope || def.scope,
        unit: row?.unit || def.unit,
        description: row?.description || def.description,
        expression: row?.expression || def.expression,
        default_expression: def.default_expression,
        is_custom: Boolean(row && row.expression !== def.default_expression),
        updated_by: row?.updated_by || null,
        updated_at: row?.updated_at || null
      };
    });

    const nextMap = {};
    for (const item of ordered) {
      nextMap[item.key] = item.expression;
    }

    cache.list = ordered;
    cache.map = nextMap;
    cache.loaded = true;
    return ordered;
  } catch (err) {
    console.warn('[FormulaStore] Fallback to default formulas:', err.message);
    return DEFAULT_FORMULAS.map((d) => ({ ...d, is_custom: false }));
  }
}
