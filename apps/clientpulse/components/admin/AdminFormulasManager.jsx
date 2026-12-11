'use client';

import { useState, useEffect, useMemo, useRef, useContext, useCallback } from 'react';
import {
  Calculator, Edit2, RotateCcw, Check, X, Sparkles, AlertTriangle,
  Info, Play, Plus, ShieldCheck, Lock, FunctionSquare
} from 'lucide-react';
import { api } from '@/api/client';
import { useTheme } from '@/context/ThemeContext';
import { useAuth } from '@/context/AuthContext';
import { useAlertModal } from '@/context/AlertModalContext';
import { AppContext } from '@/context/AppContext';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { validateFormula } from '@/lib/formulaEngine';

const OPERATOR_TOKENS = [
  { label: '+', insert: ' + ', title: 'Add' },
  { label: '-', insert: ' - ', title: 'Subtract' },
  { label: '*', insert: ' * ', title: 'Multiply' },
  { label: '/', insert: ' / ', title: 'Divide' },
  { label: '( )', insert: '()', title: 'Parentheses' },
  { label: 'round()', insert: 'round(, 1)', title: 'Round to decimals' },
  { label: 'clamp()', insert: 'clamp(, 0, 100)', title: 'Clamp between min & max' },
  { label: 'min()', insert: 'min(, )', title: 'Minimum value' },
  { label: 'max()', insert: 'max(, )', title: 'Maximum value' },
  { label: 'if()', insert: 'if( > 0, , )', title: 'Conditional if(cond, a, b)' }
];

function formatPreviewNumber(val, unit) {
  if (val === null || val === undefined || isNaN(Number(val))) return '—';
  const num = Number(val);
  if (unit === '$') return `$${Math.round(num).toLocaleString()}`;
  if (unit === '%') return `${Math.round(num * 10) / 10}%`;
  return `${Math.round(num * 10) / 10}`;
}

export function AdminFormulasManager() {
  const { isDark } = useTheme();
  const { user } = useAuth();
  const { showConfirm, showAlert } = useAlertModal();
  const { refreshAll } = useContext(AppContext);

  const [formulas, setFormulas] = useState([]);
  const [variableCatalog, setVariableCatalog] = useState({ client: [], portfolio: [], threshold: [] });
  const [sampleClients, setSampleClients] = useState([]);
  const [canEdit, setCanEdit] = useState(false);
  const [loading, setLoading] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState('All');

  // Editor modal state
  const [editingFormula, setEditingFormula] = useState(null);
  const [draftExpr, setDraftExpr] = useState('');
  const [previewClientId, setPreviewClientId] = useState('overall');
  const [previewData, setPreviewData] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const textareaRef = useRef(null);

  const fetchFormulas = async () => {
    setLoading(true);
    try {
      const res = await api.get('/admin/formulas');
      setFormulas(res.formulas || []);
      setVariableCatalog(res.variableCatalog || { client: [], portfolio: [], threshold: [] });
      setSampleClients(res.sampleClients || []);
      setCanEdit(Boolean(res.canEdit));
    } catch (err) {
      console.error('Failed to load formulas:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchFormulas();
  }, []);

  const categories = useMemo(() => {
    const set = new Set(formulas.map((f) => f.category).filter(Boolean));
    return ['All', ...Array.from(set)];
  }, [formulas]);

  const filteredFormulas = useMemo(() => {
    if (categoryFilter === 'All') return formulas;
    return formulas.filter((f) => f.category === categoryFilter);
  }, [formulas, categoryFilter]);

  const localValidation = useMemo(() => {
    if (!editingFormula) return { valid: true };
    return validateFormula(draftExpr, editingFormula.scope);
  }, [editingFormula, draftExpr]);

  const runLivePreview = async (formulaObj, expr, clientIdVal) => {
    if (!formulaObj) return;
    setPreviewLoading(true);
    try {
      const res = await api.post('/admin/formulas', {
        action: 'preview',
        key: formulaObj.key,
        expression: expr,
        clientId: clientIdVal === 'overall' || !clientIdVal ? 'overall' : Number(clientIdVal)
      });
      setPreviewData(res);
    } catch (err) {
      setPreviewData({ valid: false, error: err.message });
    } finally {
      setPreviewLoading(false);
    }
  };

  useEffect(() => {
    if (!editingFormula) return;
    const timer = setTimeout(() => {
      runLivePreview(editingFormula, draftExpr, previewClientId);
    }, 260);
    return () => clearTimeout(timer);
  }, [editingFormula, draftExpr, previewClientId]);

  const openEditor = useCallback((formula) => {
    setEditingFormula(formula);
    setDraftExpr(formula.expression);
    setPreviewClientId('overall');
    setPreviewData(null);
  }, []);

  const closeEditor = useCallback(() => {
    setEditingFormula(null);
  }, []);

  const insertTokenAtCursor = (tokenText) => {
    const el = textareaRef.current;
    if (!el) {
      setDraftExpr((prev) => prev + tokenText);
      return;
    }
    const isFocused = document.activeElement === el;
    const start = isFocused && el.selectionStart !== null ? el.selectionStart : draftExpr.length;
    const end = isFocused && el.selectionEnd !== null ? el.selectionEnd : draftExpr.length;
    const prefix = start > 0 && !/[\s(,+*/%-]$/.test(draftExpr.slice(0, start)) && /^[a-zA-Z0-9_]/.test(tokenText)
      ? ' '
      : '';
    const insertVal = prefix + tokenText;
    const next = draftExpr.slice(0, start) + insertVal + draftExpr.slice(end);
    setDraftExpr(next);
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + insertVal.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const handleSaveFormula = async () => {
    if (!editingFormula || !localValidation.valid) return;
    setSaving(true);
    try {
      const res = await api.put('/admin/formulas', {
        key: editingFormula.key,
        expression: draftExpr.trim()
      });
      setFormulas(res.formulas || []);
      setEditingFormula(null);
      if (typeof refreshAll === 'function') {
        await refreshAll();
      }
      showAlert({
        title: 'Formula Saved',
        message: `"${editingFormula.name}" updated cleanly and applied across live scores & analytics.`,
        variant: 'success'
      });
    } catch (err) {
      showAlert({
        title: 'Save Failed',
        message: err.message || 'Could not save formula.',
        variant: 'error'
      });
    } finally {
      setSaving(false);
    }
  };

  const handleResetFormula = async (formulaKey, formulaName) => {
    const confirmed = await showConfirm({
      title: 'Reset Formula to Default?',
      message: `Restore "${formulaName}" to its original QuestionPro enterprise default equation?`,
      confirmLabel: 'Reset to Default',
      variant: 'warning'
    });
    if (!confirmed) return;

    try {
      const res = await api.post('/admin/formulas', {
        action: 'reset',
        key: formulaKey
      });
      setFormulas(res.formulas || []);
      if (editingFormula?.key === formulaKey) {
        const updated = (res.formulas || []).find((f) => f.key === formulaKey);
        if (updated) setDraftExpr(updated.expression);
      }
      if (typeof refreshAll === 'function') {
        await refreshAll();
      }
      showAlert({
        title: 'Formula Restored',
        message: `"${formulaName}" restored to default.`,
        variant: 'success'
      });
    } catch (err) {
      showAlert({ title: 'Reset Failed', message: err.message, variant: 'error' });
    }
  };

  const activeScopeVars = useMemo(() => {
    if (!editingFormula) return [];
    return variableCatalog[editingFormula.scope] || [];
  }, [editingFormula, variableCatalog]);

  return (
    <div id="admin_formulas_container" className="space-y-6">
      {/* Header Banner */}
      <div className={`p-6 rounded-2xl border flex flex-col md:flex-row md:items-center justify-between gap-4 ${
        isDark ? 'bg-surface-800/40 border-white/5 shadow-xl' : 'bg-white border-surface-200 shadow-sm'
      }`}>
        <div className="flex items-start gap-3">
          <div className="p-3 rounded-2xl bg-primary-500/15 text-primary-400 border border-primary-500/20 shrink-0">
            <Calculator className="w-6 h-6" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-bold tracking-tight">Calculation Formulas &amp; System Variables</h2>
              {!canEdit && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-500/10 text-amber-400 border border-amber-500/20">
                  <Lock className="w-3 h-3" /> View Only (Admin / Manager Edit)
                </span>
              )}
            </div>
            <p className={`text-xs mt-1 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
              Inspect live system variables and customize the equations driving Health Scores, tier thresholds, Cohort NRR, GRR, Logo Retention, and Expansion Revenue.
            </p>
          </div>
        </div>

        {canEdit && (
          <Button
            variant="outline"
            size="sm"
            icon={RotateCcw}
            onClick={() => handleResetFormula('all', 'All System Formulas')}
            className="shrink-0 text-xs"
          >
            Reset All Defaults
          </Button>
        )}
      </div>

      {/* Category Filter Pills */}
      <div className="flex flex-wrap items-center gap-2">
        {categories.map((cat) => (
          <button
            key={cat}
            onClick={() => setCategoryFilter(cat)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              categoryFilter === cat
                ? 'bg-primary-600 text-white shadow-sm'
                : isDark ? 'bg-surface-800 text-surface-400 hover:text-white' : 'bg-surface-100 text-surface-600 hover:text-surface-900'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Formulas Grid */}
      {loading ? (
        <div className="p-12 text-center text-sm opacity-60">Loading system formulas &amp; variables...</div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredFormulas.map((formula) => (
            <div
              key={formula.key}
              className={`p-5 rounded-2xl border flex flex-col justify-between gap-4 transition-all ${
                isDark
                  ? 'bg-surface-800/35 border-surface-700/60 hover:border-primary-500/30'
                  : 'bg-white border-surface-200 hover:border-primary-300 shadow-sm'
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-bold text-base">{formula.name}</h3>
                      <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border ${
                        formula.is_custom
                          ? 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                          : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                      }`}>
                        {formula.is_custom ? 'Custom Formula' : 'Default'}
                      </span>
                      <span className={`text-[10px] font-mono px-2 py-0.5 rounded-md ${
                        isDark ? 'bg-surface-900 text-surface-400' : 'bg-surface-100 text-surface-600'
                      }`}>
                        {formula.scope} • {formula.unit}
                      </span>
                    </div>
                    <p className={`text-xs mt-1 leading-relaxed ${isDark ? 'text-surface-400' : 'text-surface-600'}`}>
                      {formula.description}
                    </p>
                  </div>
                </div>

                {/* Equation Code Block */}
                <div className={`p-3 rounded-xl border font-mono text-xs break-all leading-relaxed ${
                  isDark ? 'bg-surface-950/90 border-surface-800 text-primary-300' : 'bg-surface-50 border-surface-200 text-primary-700'
                }`}>
                  <span className="text-surface-500 select-none mr-2">=</span>
                  {formula.expression}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-surface-700/20 text-xs">
                <span className={`text-[11px] ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>
                  {formula.updated_by ? `Last edited by ${formula.updated_by}` : 'System Default Equation'}
                </span>

                <div className="flex items-center gap-2">
                  {canEdit && formula.is_custom && (
                    <button
                      onClick={() => handleResetFormula(formula.key, formula.name)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                        isDark ? 'border-surface-700 text-surface-300 hover:bg-surface-800' : 'border-surface-200 text-surface-600 hover:bg-surface-100'
                      }`}
                    >
                      <RotateCcw className="w-3 h-3" />
                      Reset
                    </button>
                  )}
                  <Button
                    size="sm"
                    variant={canEdit ? 'primary' : 'outline'}
                    icon={canEdit ? Edit2 : Info}
                    onClick={() => openEditor(formula)}
                    className="text-xs"
                  >
                    {canEdit ? 'Edit Formula' : 'Inspect Variables'}
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Available Variable Reference Drawer Cards */}
      <div className={`p-5 rounded-2xl border space-y-4 ${
        isDark ? 'bg-surface-800/25 border-white/5' : 'bg-surface-50 border-surface-200'
      }`}>
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-primary-400" />
          <h3 className="text-sm font-bold uppercase tracking-wider">Global System Variable Dictionary</h3>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <p className="text-xs font-bold text-primary-400 uppercase mb-2">Account / Health Variables (client scope)</p>
            <div className="flex flex-wrap gap-1.5">
              {(variableCatalog.client || []).map((v) => (
                <span
                  key={v.key}
                  title={`${v.label} (e.g. ${v.example})`}
                  className={`px-2 py-1 rounded-lg border text-[11px] font-mono ${
                    isDark ? 'bg-surface-900 border-surface-700 text-surface-300' : 'bg-white border-surface-200 text-surface-700'
                  }`}
                >
                  {v.key}
                </span>
              ))}
            </div>
          </div>
          <div>
            <p className="text-xs font-bold text-emerald-400 uppercase mb-2">Portfolio / NRR &amp; Retention Variables (portfolio scope)</p>
            <div className="flex flex-wrap gap-1.5">
              {(variableCatalog.portfolio || []).map((v) => (
                <span
                  key={v.key}
                  title={`${v.label} (e.g. ${v.example})`}
                  className={`px-2 py-1 rounded-lg border text-[11px] font-mono ${
                    isDark ? 'bg-surface-900 border-surface-700 text-surface-300' : 'bg-white border-surface-200 text-surface-700'
                  }`}
                >
                  {v.key}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Formula Editor Modal */}
      <Modal
        isOpen={Boolean(editingFormula)}
        onClose={closeEditor}
        title={editingFormula ? `${canEdit ? 'Edit Equation' : 'Formula Inspector'}: ${editingFormula.name}` : 'Edit Equation'}
        maxWidth="max-w-4xl"
      >
        {editingFormula && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className={`text-xs ${isDark ? 'text-surface-400' : 'text-surface-600'}`}>
                {editingFormula.description}
              </p>
              <span className={`text-[10px] font-bold uppercase px-2.5 py-1 rounded-full border shrink-0 ${
                isDark ? 'bg-primary-500/10 border-primary-500/25 text-primary-300' : 'bg-primary-50 border-primary-200 text-primary-700'
              }`}>
                Applies Globally to All Clients
              </span>
            </div>

            {/* Equation Input */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-bold uppercase tracking-wider">
                  Formula Expression ({editingFormula.unit})
                </label>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => setDraftExpr(editingFormula.default_expression)}
                    className="text-xs text-primary-400 hover:underline cursor-pointer font-semibold"
                  >
                    Load Default Equation
                  </button>
                )}
              </div>

              <textarea
                ref={textareaRef}
                value={draftExpr}
                onChange={(e) => setDraftExpr(e.target.value)}
                readOnly={!canEdit}
                rows={3}
                spellCheck={false}
                className={`w-full p-3.5 rounded-xl border font-mono text-sm outline-none transition-all ${
                  !localValidation.valid
                    ? 'border-rose-500 bg-rose-500/5 text-rose-300'
                    : isDark
                      ? 'bg-surface-950 border-surface-700 text-primary-300 focus:border-primary-500'
                      : 'bg-surface-50 border-surface-300 text-primary-700 focus:border-primary-500'
                }`}
              />

              {!localValidation.valid ? (
                <div className="flex items-center gap-2 text-xs text-rose-400 font-medium">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{localValidation.error}</span>
                </div>
              ) : (
                <div className="flex items-center gap-2 text-xs text-emerald-400 font-medium">
                  <Check className="w-4 h-4 shrink-0" />
                  <span>Valid syntax • {localValidation.referencedVars?.length || 0} variable(s) referenced</span>
                </div>
              )}

              {/* Quick Operators / Functions */}
              {canEdit && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <span className="text-[10px] font-bold uppercase opacity-50 mr-1">Insert Op:</span>
                  {OPERATOR_TOKENS.map((op) => (
                    <button
                      key={op.label}
                      type="button"
                      title={op.title}
                      onClick={() => insertTokenAtCursor(op.insert)}
                      className={`px-2 py-1 rounded-lg border font-mono text-xs cursor-pointer transition-colors ${
                        isDark
                          ? 'bg-surface-900 border-surface-700 text-surface-300 hover:border-primary-500 hover:text-white'
                          : 'bg-white border-surface-200 text-surface-700 hover:border-primary-400'
                      }`}
                    >
                      {op.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Live Preview & Variables Panel */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* Variables List with Live Values */}
              <div className={`lg:col-span-7 p-4 rounded-xl border space-y-3 ${
                isDark ? 'bg-surface-900/60 border-surface-700/70' : 'bg-surface-50 border-surface-200'
              }`}>
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-xs font-bold uppercase tracking-wider">
                    Available Variables ({activeScopeVars.length})
                  </span>
                  {editingFormula.scope === 'client' && (
                    <select
                      value={previewClientId}
                      onChange={(e) => setPreviewClientId(e.target.value)}
                      className={`text-xs px-2.5 py-1 rounded-lg border outline-none max-w-[260px] ${
                        isDark ? 'bg-surface-800 border-surface-700 text-surface-200' : 'bg-white border-surface-300 text-surface-800'
                      }`}
                    >
                      <option value="overall">Overall Portfolio (All Active Clients)</option>
                      {sampleClients.map((c) => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                  )}
                </div>

                {activeScopeVars.length === 0 ? (
                  <p className="text-xs opacity-60 py-4">
                    This is a constant numeric threshold (no variables required). Enter a numeric threshold such as <code>70</code> or <code>40</code>.
                  </p>
                ) : (
                  <div className="max-h-[230px] overflow-y-auto space-y-1.5 pr-1 custom-scrollbar">
                    {activeScopeVars.map((v) => {
                      const liveVal = previewData?.variables?.[v.key];
                      return (
                        <button
                          key={v.key}
                          type="button"
                          disabled={!canEdit}
                          onClick={() => canEdit && insertTokenAtCursor(v.key)}
                          className={`w-full text-left px-3 py-2 rounded-lg border flex items-center justify-between gap-2 transition-colors ${
                            canEdit ? 'cursor-pointer' : 'cursor-default'
                          } ${
                            isDark
                              ? 'bg-surface-950/60 border-surface-800 hover:border-primary-500/50'
                              : 'bg-white border-surface-200 hover:border-primary-400'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="font-mono text-xs font-bold text-primary-400 truncate">{v.key}</div>
                            <div className="text-[11px] opacity-70 truncate">{v.label}</div>
                          </div>
                          <div className="text-right shrink-0">
                            <span className={`font-mono text-xs font-bold px-2 py-0.5 rounded ${
                              isDark ? 'bg-surface-800 text-emerald-400' : 'bg-surface-100 text-emerald-700'
                            }`}>
                              {liveVal !== undefined ? Number(liveVal).toLocaleString() : v.example}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Dry Run Result Card */}
              <div className={`lg:col-span-5 p-4 rounded-xl border flex flex-col justify-between space-y-4 ${
                isDark ? 'bg-surface-900/60 border-surface-700/70' : 'bg-surface-50 border-surface-200'
              }`}>
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider">Live Calculation Preview</span>
                    <button
                      type="button"
                      onClick={() => runLivePreview(editingFormula, draftExpr, previewClientId)}
                      className="inline-flex items-center gap-1 text-[11px] text-primary-400 hover:underline cursor-pointer font-semibold"
                    >
                      <Play className="w-3 h-3" /> Recalculate
                    </button>
                  </div>

                  <div className={`text-xs ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                    Test Target: <strong className={isDark ? 'text-white' : 'text-surface-900'}>{previewData?.contextLabel || 'Portfolio'}</strong>
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <div className={`p-3 rounded-xl border ${isDark ? 'bg-surface-950/70 border-surface-800' : 'bg-white border-surface-200'}`}>
                      <div className="text-[10px] font-bold uppercase opacity-60">Current Active</div>
                      <div className="text-xl font-black mt-1">
                        {previewLoading ? '...' : formatPreviewNumber(previewData?.currentResult, editingFormula.unit)}
                      </div>
                    </div>

                    <div className={`p-3 rounded-xl border ${
                      previewData?.valid
                        ? 'bg-primary-500/10 border-primary-500/30'
                        : 'bg-rose-500/10 border-rose-500/30'
                    }`}>
                      <div className="text-[10px] font-bold uppercase opacity-70">Draft Preview</div>
                      <div className={`text-xl font-black mt-1 ${previewData?.valid ? 'text-primary-400' : 'text-rose-400'}`}>
                        {previewLoading ? '...' : previewData?.valid ? formatPreviewNumber(previewData?.previewResult, editingFormula.unit) : 'Error'}
                      </div>
                    </div>
                  </div>

                  {previewData?.distribution && (
                    <div className={`p-2.5 rounded-xl border text-[11px] flex flex-wrap items-center justify-between gap-2 ${
                      isDark ? 'bg-surface-950/60 border-surface-800 text-surface-300' : 'bg-white border-surface-200 text-surface-700'
                    }`}>
                      <span className="text-emerald-400 font-semibold">
                        Healthy: {previewData.distribution.currentHealthy} → {previewData.distribution.previewHealthy}
                      </span>
                      <span className="text-amber-400 font-semibold">
                        At Risk: {previewData.distribution.currentAtRisk} → {previewData.distribution.previewAtRisk}
                      </span>
                      <span className="text-rose-400 font-semibold">
                        Critical: {previewData.distribution.currentCritical} → {previewData.distribution.previewCritical}
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-surface-700/30">
                  <Button type="button" variant="secondary" size="sm" onClick={closeEditor}>
                    Close
                  </Button>
                  {canEdit && (
                    <Button
                      type="button"
                      size="sm"
                      icon={Check}
                      loading={saving}
                      disabled={!localValidation.valid || saving}
                      onClick={handleSaveFormula}
                    >
                      Save Formula
                    </Button>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

export default AdminFormulasManager;
