'use client';
import { useState, useEffect } from 'react';
import { useTheme } from '../../hooks/useTheme';
import { useToast } from '../../context/ToastContext';
import { ShieldAlert, Clock, AlertTriangle, Save, Bell, CheckCircle2, Sliders, Zap } from 'lucide-react';
import { Button } from '../ui/Button';
import { api } from '../../api/client';

export function AdminEscalationSettings() {
  const { isDark } = useTheme();
  const { showToast } = useToast();

  const [l1Sla, setL1Sla] = useState(24);
  const [l2Sla, setL2Sla] = useState(48);
  const [l3Sla, setL3Sla] = useState(72);
  const [autoEscalateHealthScore, setAutoEscalateHealthScore] = useState(40);
  const [maxBugsThreshold, setMaxBugsThreshold] = useState(2);
  const [notifyDesktop, setNotifyDesktop] = useState(true);
  const [notifyLeadershipDigest, setNotifyLeadershipDigest] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    // Load saved settings if any
    try {
      const saved = localStorage.getItem('escalation_sla_settings');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.l1Sla) setL1Sla(parsed.l1Sla);
        if (parsed.l2Sla) setL2Sla(parsed.l2Sla);
        if (parsed.l3Sla) setL3Sla(parsed.l3Sla);
        if (parsed.autoEscalateHealthScore) setAutoEscalateHealthScore(parsed.autoEscalateHealthScore);
        if (parsed.maxBugsThreshold) setMaxBugsThreshold(parsed.maxBugsThreshold);
      }
    } catch {}
  }, []);

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      const settings = {
        l1Sla,
        l2Sla,
        l3Sla,
        autoEscalateHealthScore,
        maxBugsThreshold,
        notifyDesktop,
        notifyLeadershipDigest,
        updated_at: new Date().toISOString()
      };

      localStorage.setItem('escalation_sla_settings', JSON.stringify(settings));

      // Attempt to save to system options
      try {
        await api.post('/admin/options', {
          category: 'Escalation Policies',
          name: 'Global Escalation SLAs',
          code: 'ESCALATION_SLA_CONFIG',
          description: JSON.stringify(settings)
        });
      } catch {}

      showToast?.({
        title: 'Escalation Settings Saved',
        message: 'Platform SLA thresholds and auto-escalation triggers updated successfully.',
        variant: 'success'
      });
    } catch (err) {
      console.error('Failed to save escalation settings:', err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div id="admin_escalation_settings_container" className="space-y-6 max-w-4xl">
      {/* Header */}
      <div id="admin_escalation_header">
        <h2 id="admin_escalation_title" className={`text-xl font-bold tracking-tight ${isDark ? 'text-white' : 'text-surface-900'}`}>
          Escalation Policies &amp; SLA Settings
        </h2>
        <p id="admin_escalation_subtitle" className={`text-xs mt-1 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
          Configure tier-based service level agreements, auto-escalation thresholds, and leadership dispatch channels.
        </p>
      </div>

      <form id="admin_escalation_settings_form" onSubmit={handleSaveSettings} className="space-y-6">
        {/* Tiered SLA Grid */}
        <div className={`p-5 rounded-2xl border space-y-4 ${
          isDark ? 'bg-surface-900/60 border-surface-800' : 'bg-white border-surface-200 shadow-sm'
        }`}>
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-primary-400" />
            <h3 className={`text-sm font-bold uppercase tracking-wider ${isDark ? 'text-surface-200' : 'text-surface-800'}`}>
              Tiered Resolution SLAs (Hours)
            </h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className={`p-4 rounded-xl border ${
              isDark ? 'bg-surface-800/40 border-surface-700/60' : 'bg-surface-50 border-surface-200'
            }`}>
              <span className="text-[10px] font-bold uppercase tracking-wider text-primary-400 block mb-1">
                Level 1: CSM Triage
              </span>
              <div className="flex items-center gap-2 mt-2">
                <input
                  id="admin_escalation_l1_sla_input"
                  type="number"
                  min="1"
                  max="168"
                  value={l1Sla}
                  onChange={(e) => setL1Sla(Number(e.target.value))}
                  className={`text-lg font-mono font-bold w-20 px-2 py-1 rounded-lg border outline-none ${
                    isDark ? 'bg-surface-900 border-surface-700 text-white' : 'bg-white border-surface-300 text-surface-900'
                  }`}
                />
                <span className="text-xs font-semibold text-surface-400">Hours</span>
              </div>
              <p className="text-[11px] text-surface-500 mt-2">
                Max allowable response time before alerting Team Lead.
              </p>
            </div>

            <div className={`p-4 rounded-xl border ${
              isDark ? 'bg-surface-800/40 border-surface-700/60' : 'bg-surface-50 border-surface-200'
            }`}>
              <span className="text-[10px] font-bold uppercase tracking-wider text-amber-400 block mb-1">
                Level 2: Team Lead Review
              </span>
              <div className="flex items-center gap-2 mt-2">
                <input
                  id="admin_escalation_l2_sla_input"
                  type="number"
                  min="1"
                  max="168"
                  value={l2Sla}
                  onChange={(e) => setL2Sla(Number(e.target.value))}
                  className={`text-lg font-mono font-bold w-20 px-2 py-1 rounded-lg border outline-none ${
                    isDark ? 'bg-surface-900 border-surface-700 text-white' : 'bg-white border-surface-300 text-surface-900'
                  }`}
                />
                <span className="text-xs font-semibold text-surface-400">Hours</span>
              </div>
              <p className="text-[11px] text-surface-500 mt-2">
                Resolution target before elevating to Director / Management.
              </p>
            </div>

            <div className={`p-4 rounded-xl border ${
              isDark ? 'bg-surface-800/40 border-surface-700/60' : 'bg-surface-50 border-surface-200'
            }`}>
              <span className="text-[10px] font-bold uppercase tracking-wider text-rose-400 block mb-1">
                Level 3: Executive SLA
              </span>
              <div className="flex items-center gap-2 mt-2">
                <input
                  id="admin_escalation_l3_sla_input"
                  type="number"
                  min="1"
                  max="168"
                  value={l3Sla}
                  onChange={(e) => setL3Sla(Number(e.target.value))}
                  className={`text-lg font-mono font-bold w-20 px-2 py-1 rounded-lg border outline-none ${
                    isDark ? 'bg-surface-900 border-surface-700 text-white' : 'bg-white border-surface-300 text-surface-900'
                  }`}
                />
                <span className="text-xs font-semibold text-surface-400">Hours</span>
              </div>
              <p className="text-[11px] text-surface-500 mt-2">
                Hard SLA for executive intervention &amp; customer rescue.
              </p>
            </div>
          </div>
        </div>

        {/* Auto-Trigger Triggers */}
        <div className={`p-5 rounded-2xl border space-y-4 ${
          isDark ? 'bg-surface-900/60 border-surface-800' : 'bg-white border-surface-200 shadow-sm'
        }`}>
          <div className="flex items-center gap-2">
            <Zap className="w-4 h-4 text-amber-400" />
            <h3 className={`text-sm font-bold uppercase tracking-wider ${isDark ? 'text-surface-200' : 'text-surface-800'}`}>
              Automated Escalation Triggers
            </h3>
          </div>

          <div className="space-y-4">
            <div className="flex items-center justify-between gap-4 p-3 rounded-xl border border-surface-700/30">
              <div>
                <div className={`font-semibold text-xs ${isDark ? 'text-white' : 'text-surface-900'}`}>
                  Customer Health Score (CHS) Critical Drop
                </div>
                <div className={`text-[11px] ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                  Automatically generate an escalation when CHS drops below threshold.
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-mono font-bold text-rose-400">&lt;</span>
                <input
                  id="admin_escalate_chs_trigger_input"
                  type="number"
                  min="10"
                  max="70"
                  value={autoEscalateHealthScore}
                  onChange={(e) => setAutoEscalateHealthScore(Number(e.target.value))}
                  className={`text-sm font-mono font-bold w-16 px-2 py-1 rounded-lg border outline-none text-center ${
                    isDark ? 'bg-surface-800 border-surface-700 text-white' : 'bg-white border-surface-300 text-surface-900'
                  }`}
                />
                <span className="text-xs font-semibold text-surface-400">%</span>
              </div>
            </div>

            <div className="flex items-center justify-between gap-4 p-3 rounded-xl border border-surface-700/30">
              <div>
                <div className={`font-semibold text-xs ${isDark ? 'text-white' : 'text-surface-900'}`}>
                  Unresolved Critical Bug Defects
                </div>
                <div className={`text-[11px] ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                  Auto-elevate to Management when critical bug count exceeds limit.
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-mono font-bold text-amber-400">&gt;</span>
                <input
                  id="admin_escalate_bugs_trigger_input"
                  type="number"
                  min="1"
                  max="10"
                  value={maxBugsThreshold}
                  onChange={(e) => setMaxBugsThreshold(Number(e.target.value))}
                  className={`text-sm font-mono font-bold w-16 px-2 py-1 rounded-lg border outline-none text-center ${
                    isDark ? 'bg-surface-800 border-surface-700 text-white' : 'bg-white border-surface-300 text-surface-900'
                  }`}
                />
                <span className="text-xs font-semibold text-surface-400">Tickets</span>
              </div>
            </div>
          </div>
        </div>

        {/* Save Button */}
        <div className="flex justify-end pt-2">
          <Button
            id="admin_escalation_save_btn"
            type="submit"
            variant="primary"
            icon={Save}
            loading={saving}
            className="text-xs font-semibold px-5"
          >
            Save Escalation Policies
          </Button>
        </div>
      </form>
    </div>
  );
}
