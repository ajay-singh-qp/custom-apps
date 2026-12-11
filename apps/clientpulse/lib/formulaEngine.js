/**
 * Universal Safe Formula & Equation Engine for ClientPulse
 * Supports arithmetic (+, -, *, /, %), comparisons (<, <=, >, >=, ==, !=),
 * logical ops (&&, ||, !), parentheses, and safe math functions:
 *   min, max, clamp, round, abs, floor, ceil, if(cond, trueVal, falseVal)
 * Zero eval() / Function() — deterministic recursive-descent AST evaluation.
 */

export const FORMULA_VARIABLE_CATALOG = {
  client: [
    { key: 'product_adoption', label: 'Product Adoption Pillar (0–40)', example: 35 },
    { key: 'customer_engagement', label: 'Customer Engagement Pillar (0–20)', example: 16 },
    { key: 'support_experience', label: 'Support Experience Pillar (0–15)', example: 14 },
    { key: 'value_realization', label: 'Value Realization Pillar (0–15)', example: 13 },
    { key: 'commercial_renewal', label: 'Commercial & Renewal Pillar (0–10)', example: 9 },
    { key: 'adoption_pct', label: 'Product Adoption Normalized (0–100%)', example: 88 },
    { key: 'engagement_pct', label: 'Customer Engagement Normalized (0–100%)', example: 80 },
    { key: 'support_pct', label: 'Support Experience Normalized (0–100%)', example: 93 },
    { key: 'value_pct', label: 'Value Realization Normalized (0–100%)', example: 87 },
    { key: 'commercial_pct', label: 'Commercial & Renewal Normalized (0–100%)', example: 90 },
    { key: 'active_users', label: 'Active Users Count', example: 3 },
    { key: 'licensed_users', label: 'Licensed Users Count', example: 4 },
    { key: 'utilization_pct', label: 'License Utilization (%)', example: 75 },
    { key: 'active_projects_count', label: 'Active Published Projects', example: 5 },
    { key: 'open_critical_tickets', label: 'Open Critical/High Tickets', example: 0 },
    { key: 'total_bugs_count', label: 'Total Bug Tickets', example: 0 },
    { key: 'days_since_last_contact', label: 'Days Since Last Customer Contact', example: 22 },
    { key: 'days_since_last_survey', label: 'Days Since Last Survey Activity', example: 21 },
    { key: 'days_until_renewal', label: 'Days Until Renewal (negative = overdue)', example: 90 },
    { key: 'sentiment_score', label: 'Account Sentiment Score (0–100)', example: 85 },
    { key: 'checklist_completion_pct', label: 'Checklist Completion (%)', example: 100 },
    { key: 'is_new_client', label: 'New Client Flag (1 = <=180d, 0 = established)', example: 0 },
    { key: 'cadence_window_days', label: 'Expected Cadence Window (Days)', example: 105 },
    { key: 'contract_value', label: 'Account Contract ACV ($)', example: 4000 },
    { key: 'won_deals_acv', label: 'Won Deals Total ($)', example: 3000 },
    { key: 'addon_revenue', label: 'Account Add-On Revenue Field ($)', example: 0 },
    { key: 'project_revenue', label: 'Account Project Revenue Field ($)', example: 0 }
  ],
  portfolio: [
    { key: 'starting_acv', label: 'Starting Cohort ACV ($)', example: 6000000 },
    { key: 'expansion_acv', label: 'Expansion + Won Add-On/Project ACV ($)', example: 8000 },
    { key: 'new_acv', label: 'New Customer Acquired ACV ($)', example: 250000 },
    { key: 'contraction_acv', label: 'Contraction / Downgrade ACV ($)', example: 0 },
    { key: 'churn_acv', label: 'Churned / Cancelled ACV ($)', example: 475508 },
    { key: 'cohort_ending_acv', label: 'Cohort Ending ACV ($)', example: 5532492 },
    { key: 'starting_cohort_customers', label: 'Starting Cohort Customer Count', example: 430 },
    { key: 'retained_cohort_customers', label: 'Retained Cohort Customer Count', example: 374 },
    { key: 'total_active_users', label: 'Total Active Licensed Users', example: 1850 },
    { key: 'total_licensed_users', label: 'Total Provisioned User Seats', example: 2400 },
    { key: 'active_clients_count', label: 'Active Non-Churned Clients', example: 387 },
    { key: 'churned_clients_count', label: 'Churned / Inactive Clients', example: 56 }
  ],
  threshold: []
};

export const DEFAULT_FORMULAS = [
  {
    key: 'health_score',
    name: 'Composite Health Score',
    category: 'Health Scoring',
    scope: 'client',
    unit: 'pts (0–100)',
    description: 'Combines the 5 health pillars into an account score (0–100). Reweight pillars using *_pct variables (e.g. adoption_pct * 0.35 + ...) or sum pillar points directly.',
    expression: 'clamp(round(product_adoption + customer_engagement + support_experience + value_realization + commercial_renewal), 0, 100)',
    default_expression: 'clamp(round(product_adoption + customer_engagement + support_experience + value_realization + commercial_renewal), 0, 100)'
  },
  {
    key: 'healthy_min_score',
    name: 'Healthy Account Threshold',
    category: 'Health Scoring',
    scope: 'threshold',
    unit: 'pts',
    description: 'Minimum health score required for an account to be classified as Healthy (green) on dashboards and filters. Scores below 60 are At Risk.',
    expression: '60',
    default_expression: '60'
  },
  {
    key: 'at_risk_min_score',
    name: 'At-Risk Minimum Threshold',
    category: 'Health Scoring',
    scope: 'threshold',
    unit: 'pts',
    description: 'Minimum health score for Needs Attention / At Risk (amber). Accounts scoring strictly below this threshold are flagged Critical (red).',
    expression: '40',
    default_expression: '40'
  },
  {
    key: 'cohort_ending_acv',
    name: 'Cohort Ending ACV',
    category: 'NRR & Retention',
    scope: 'portfolio',
    unit: '$',
    description: 'Ending ACV from existing cohort customers (excludes new acquisitions). Used as numerator for Cohort NRR.',
    expression: 'round(starting_acv + expansion_acv - contraction_acv - churn_acv)',
    default_expression: 'round(starting_acv + expansion_acv - contraction_acv - churn_acv)'
  },
  {
    key: 'total_ending_acv',
    name: 'Total Company Ending ACV',
    category: 'NRR & Retention',
    scope: 'portfolio',
    unit: '$',
    description: 'Total ending ACV across existing cohort plus newly acquired customer ACV.',
    expression: 'round(starting_acv + expansion_acv + new_acv - contraction_acv - churn_acv)',
    default_expression: 'round(starting_acv + expansion_acv + new_acv - contraction_acv - churn_acv)'
  },
  {
    key: 'cohort_nrr',
    name: 'Cohort Net Revenue Retention (NRR %)',
    category: 'NRR & Retention',
    scope: 'portfolio',
    unit: '%',
    description: 'Percentage of starting cohort ACV retained including expansions, minus contraction and churn.',
    expression: 'if(starting_acv > 0, round(((starting_acv + expansion_acv - contraction_acv - churn_acv) / starting_acv) * 100, 1), 100)',
    default_expression: 'if(starting_acv > 0, round(((starting_acv + expansion_acv - contraction_acv - churn_acv) / starting_acv) * 100, 1), 100)'
  },
  {
    key: 'grr',
    name: 'Gross Revenue Retention (GRR %)',
    category: 'NRR & Retention',
    scope: 'portfolio',
    unit: '%',
    description: 'Percentage of starting cohort ACV retained before any expansion/upsell (capped at 100%).',
    expression: 'if(starting_acv > 0, round(((starting_acv - contraction_acv - churn_acv) / starting_acv) * 100, 1), 100)',
    default_expression: 'if(starting_acv > 0, round(((starting_acv - contraction_acv - churn_acv) / starting_acv) * 100, 1), 100)'
  },
  {
    key: 'logo_retention',
    name: 'Logo Retention Rate (%)',
    category: 'NRR & Retention',
    scope: 'portfolio',
    unit: '%',
    description: 'Percentage of starting cohort customer logos retained without churning.',
    expression: 'if(starting_cohort_customers > 0, round((retained_cohort_customers / starting_cohort_customers) * 100, 1), 100)',
    default_expression: 'if(starting_cohort_customers > 0, round((retained_cohort_customers / starting_cohort_customers) * 100, 1), 100)'
  },
  {
    key: 'user_adoption_rate',
    name: 'User Seat Adoption Rate (%)',
    category: 'Adoption & Expansion',
    scope: 'portfolio',
    unit: '%',
    description: 'Percentage of provisioned user seats actively utilizing the platform across filtered accounts.',
    expression: 'if(total_licensed_users > 0, round((total_active_users / total_licensed_users) * 100), 0)',
    default_expression: 'if(total_licensed_users > 0, round((total_active_users / total_licensed_users) * 100), 0)'
  },
  {
    key: 'client_expansion_revenue',
    name: 'Account Expansion Value',
    category: 'Adoption & Expansion',
    scope: 'client',
    unit: '$',
    description: 'Calculates realized expansion/add-on/project revenue per retained account without double-counting closed deals and client fields.',
    expression: 'if(won_deals_acv > 0, won_deals_acv, addon_revenue + project_revenue)',
    default_expression: 'if(won_deals_acv > 0, won_deals_acv, addon_revenue + project_revenue)'
  }
];

export function getDefaultFormulaMap() {
  const map = {};
  for (const f of DEFAULT_FORMULAS) {
    map[f.key] = f.expression;
  }
  return map;
}

const ALLOWED_FUNCTIONS = new Set([
  'min', 'max', 'clamp', 'round', 'abs', 'floor', 'ceil', 'if'
]);

function tokenize(expr) {
  const tokens = [];
  let i = 0;
  const s = String(expr || '');

  while (i < s.length) {
    const ch = s[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    // Two-character operators
    const two = s.slice(i, i + 2);
    if (['<=', '>=', '==', '!=', '&&', '||'].includes(two)) {
      tokens.push({ type: 'op', value: two });
      i += 2;
      continue;
    }

    // Single-character operators and punctuation
    if (['+', '-', '*', '/', '%', '<', '>', '!', '(', ')', ','].includes(ch)) {
      if (ch === '(' || ch === ')' || ch === ',') {
        tokens.push({ type: ch, value: ch });
      } else {
        tokens.push({ type: 'op', value: ch });
      }
      i++;
      continue;
    }

    // Number literal
    if (/[0-9.]/.test(ch)) {
      let numStr = '';
      let dotCount = 0;
      while (i < s.length && /[0-9.]/.test(s[i])) {
        if (s[i] === '.') dotCount++;
        if (dotCount > 1) throw new Error(`Invalid number literal near "${numStr}."`);
        numStr += s[i++];
      }
      const val = Number(numStr);
      if (isNaN(val)) throw new Error(`Invalid number "${numStr}"`);
      tokens.push({ type: 'num', value: val });
      continue;
    }

    // Identifier (variable or function name)
    if (/[a-zA-Z_]/.test(ch)) {
      let id = '';
      while (i < s.length && /[a-zA-Z0-9_]/.test(s[i])) {
        id += s[i++];
      }
      tokens.push({ type: 'id', value: id });
      continue;
    }

    throw new Error(`Unexpected character "${ch}" in formula`);
  }

  return tokens;
}

function parseTokens(tokens) {
  let pos = 0;
  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  function parseOr() {
    let left = parseAnd();
    while (peek()?.type === 'op' && peek().value === '||') {
      const op = consume().value;
      const right = parseAnd();
      left = { type: 'binary', op, left, right };
    }
    return left;
  }

  function parseAnd() {
    let left = parseEquality();
    while (peek()?.type === 'op' && peek().value === '&&') {
      const op = consume().value;
      const right = parseEquality();
      left = { type: 'binary', op, left, right };
    }
    return left;
  }

  function parseEquality() {
    let left = parseComparison();
    while (peek()?.type === 'op' && (peek().value === '==' || peek().value === '!=')) {
      const op = consume().value;
      const right = parseComparison();
      left = { type: 'binary', op, left, right };
    }
    return left;
  }

  function parseComparison() {
    let left = parseAdditive();
    while (peek()?.type === 'op' && ['<', '<=', '>', '>='].includes(peek().value)) {
      const op = consume().value;
      const right = parseAdditive();
      left = { type: 'binary', op, left, right };
    }
    return left;
  }

  function parseAdditive() {
    let left = parseMultiplicative();
    while (peek()?.type === 'op' && (peek().value === '+' || peek().value === '-')) {
      const op = consume().value;
      const right = parseMultiplicative();
      left = { type: 'binary', op, left, right };
    }
    return left;
  }

  function parseMultiplicative() {
    let left = parseUnary();
    while (peek()?.type === 'op' && ['*', '/', '%'].includes(peek().value)) {
      const op = consume().value;
      const right = parseUnary();
      left = { type: 'binary', op, left, right };
    }
    return left;
  }

  function parseUnary() {
    if (peek()?.type === 'op' && ['+', '-', '!'].includes(peek().value)) {
      const op = consume().value;
      const arg = parseUnary();
      return { type: 'unary', op, arg };
    }
    return parsePrimary();
  }

  function parsePrimary() {
    const t = peek();
    if (!t) throw new Error('Unexpected end of expression');

    if (t.type === 'num') {
      consume();
      return { type: 'literal', value: t.value };
    }

    if (t.type === '(') {
      consume();
      const expr = parseOr();
      if (peek()?.type !== ')') throw new Error('Missing closing parenthesis ")"');
      consume();
      return expr;
    }

    if (t.type === 'id') {
      consume();
      if (peek()?.type === '(') {
        consume();
        const fnName = t.value;
        if (!ALLOWED_FUNCTIONS.has(fnName)) {
          throw new Error(`Unknown function "${fnName}". Supported: ${Array.from(ALLOWED_FUNCTIONS).join(', ')}`);
        }
        const args = [];
        if (peek()?.type !== ')') {
          args.push(parseOr());
          while (peek()?.type === ',') {
            consume();
            args.push(parseOr());
          }
        }
        if (peek()?.type !== ')') throw new Error(`Missing ")" in call to ${fnName}()`);
        consume();
        return { type: 'call', name: fnName, args };
      }
      return { type: 'var', name: t.value };
    }

    throw new Error(`Unexpected token "${t.value}"`);
  }

  const ast = parseOr();
  if (pos < tokens.length) {
    throw new Error(`Unexpected trailing token "${tokens[pos].value}"`);
  }
  return ast;
}

function collectVariables(ast, set = new Set()) {
  if (!ast) return set;
  if (ast.type === 'var') set.add(ast.name);
  else if (ast.type === 'unary') collectVariables(ast.arg, set);
  else if (ast.type === 'binary') {
    collectVariables(ast.left, set);
    collectVariables(ast.right, set);
  } else if (ast.type === 'call') {
    for (const a of ast.args) collectVariables(a, set);
  }
  return set;
}

function evalAst(ast, vars) {
  switch (ast.type) {
    case 'literal':
      return ast.value;
    case 'var': {
      const v = vars && Object.prototype.hasOwnProperty.call(vars, ast.name) ? Number(vars[ast.name]) : 0;
      return Number.isFinite(v) ? v : 0;
    }
    case 'unary': {
      const a = evalAst(ast.arg, vars);
      if (ast.op === '-') return -a;
      if (ast.op === '!') return a ? 0 : 1;
      return a;
    }
    case 'binary': {
      if (ast.op === '&&') return evalAst(ast.left, vars) ? (evalAst(ast.right, vars) ? 1 : 0) : 0;
      if (ast.op === '||') return evalAst(ast.left, vars) ? 1 : (evalAst(ast.right, vars) ? 1 : 0);
      const l = evalAst(ast.left, vars);
      const r = evalAst(ast.right, vars);
      switch (ast.op) {
        case '+': return l + r;
        case '-': return l - r;
        case '*': return l * r;
        case '/': return r === 0 ? 0 : l / r;
        case '%': return r === 0 ? 0 : l % r;
        case '<': return l < r ? 1 : 0;
        case '<=': return l <= r ? 1 : 0;
        case '>': return l > r ? 1 : 0;
        case '>=': return l >= r ? 1 : 0;
        case '==': return l === r ? 1 : 0;
        case '!=': return l !== r ? 1 : 0;
        default: return 0;
      }
    }
    case 'call': {
      if (ast.name === 'if') {
        const cond = ast.args[0] ? evalAst(ast.args[0], vars) : 0;
        if (cond) return ast.args[1] ? evalAst(ast.args[1], vars) : 0;
        return ast.args[2] ? evalAst(ast.args[2], vars) : 0;
      }
      const args = ast.args.map((a) => evalAst(a, vars));
      switch (ast.name) {
        case 'min': return args.length ? Math.min(...args) : 0;
        case 'max': return args.length ? Math.max(...args) : 0;
        case 'clamp': {
          const [v = 0, lo = 0, hi = 100] = args;
          return Math.max(lo, Math.min(hi, v));
        }
        case 'round': {
          const [v = 0, dec = 0] = args;
          const factor = Math.pow(10, Math.max(0, Math.min(6, Math.trunc(dec))));
          return Math.round(v * factor) / factor;
        }
        case 'abs': return Math.abs(args[0] ?? 0);
        case 'floor': return Math.floor(args[0] ?? 0);
        case 'ceil': return Math.ceil(args[0] ?? 0);
        default: return 0;
      }
    }
    default:
      return 0;
  }
}

export function validateFormula(expression, scope = 'client') {
  try {
    if (!expression || !String(expression).trim()) {
      return { valid: false, error: 'Formula expression cannot be empty.' };
    }
    const tokens = tokenize(expression);
    if (tokens.length === 0) {
      return { valid: false, error: 'Formula expression cannot be empty.' };
    }
    const ast = parseTokens(tokens);
    const referencedVars = Array.from(collectVariables(ast));

    const allowedList = FORMULA_VARIABLE_CATALOG[scope] || [
      ...FORMULA_VARIABLE_CATALOG.client,
      ...FORMULA_VARIABLE_CATALOG.portfolio
    ];
    const allowedSet = new Set(allowedList.map((v) => v.key));
    const unknown = referencedVars.filter((v) => !allowedSet.has(v));
    if (unknown.length > 0) {
      return {
        valid: false,
        error: `Unknown variable(s) for ${scope} scope: ${unknown.join(', ')}`
      };
    }
    return { valid: true, referencedVars };
  } catch (err) {
    return { valid: false, error: err.message || 'Invalid formula syntax' };
  }
}

export function evaluateFormula(expression, variables = {}, fallbackValue = 0) {
  try {
    const tokens = tokenize(expression);
    if (tokens.length === 0) return fallbackValue;
    const ast = parseTokens(tokens);
    const res = evalAst(ast, variables);
    return Number.isFinite(res) ? res : fallbackValue;
  } catch {
    return fallbackValue;
  }
}
