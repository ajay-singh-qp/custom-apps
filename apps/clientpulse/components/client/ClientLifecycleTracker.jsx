'use client';
import { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  CheckCircle2, 
  Circle, 
  Clock, 
  Video, 
  ExternalLink, 
  Edit3, 
  ChevronDown, 
  ChevronUp, 
  Sparkles, 
  PartyPopper, 
  Save, 
  X,
  Target,
  ArrowRight,
  ShieldCheck,
  Calendar
} from 'lucide-react';
import { api } from '@/api/client';
import { Button } from '@/components/ui/Button';

const LIFECYCLE_STAGES = [
  { id: 'Onboarding', label: 'Onboarding', desc: 'Kickoff, provisioning & initial training' },
  { id: 'Adoption', label: 'Adoption', desc: 'Active surveys & stakeholder engagement' },
  { id: 'Value Realization', label: 'Value Realization', desc: 'Positive health score & QBR delivery' },
  { id: 'Renewal', label: 'Renewal', desc: 'Contract extension & commercial alignment' },
  { id: 'Expansion', label: 'Expansion', desc: 'Account upsell & customer advocacy' }
];

const DEFAULT_ONBOARDING_ITEMS = [
  { name: 'Kickoff Call & Alignment', type: 'Onboarding', description: 'Align on business goals, success criteria, and key stakeholders.' },
  { name: 'Platform Setup & Data Sync', type: 'Onboarding', description: 'Configure organization portal, SSO integration, and CRM/MCP sync.' },
  { name: 'Team Training & Survey Build', type: 'Training', description: 'Hands-on session covering survey building, question logic, and branding.' },
  { name: 'First Survey / Project Live', type: 'Milestone', description: 'First survey launched to respondents with distribution tracking active.' },
  { name: '30-Day Value Review & Handoff', type: 'Review', description: 'Review initial response metrics and transition to regular CSM cadence.' }
];

export function ClientLifecycleTracker({ client, isDark, onUpdate }) {
  const [isExpanded, setIsExpanded] = useState(client.status === 'Onboarding' || !client.status);
  const [isUpdatingStage, setIsUpdatingStage] = useState(false);
  const [editingMeetingLink, setEditingMeetingLink] = useState(false);
  const [meetingLinkValue, setMeetingLinkValue] = useState(client.onboarding_meeting_link || '');
  const [editingDescription, setEditingDescription] = useState(false);
  const [descriptionValue, setDescriptionValue] = useState(client.onboarding_description || '');
  const [isSavingDetails, setIsSavingDetails] = useState(false);

  // Normalize current stage
  const currentStageId = useMemo(() => {
    if (client.status === 'Churned') return 'Churned';
    if (client.status === 'Onboarding') return 'Onboarding';
    if (client.renewal_status === 'In Process' || client.renewal_status === 'Upcoming' || client.status === 'Renewal') return 'Renewal';
    if (client.status === 'Upgraded' || client.status === 'Expansion') return 'Expansion';
    if (client.health_score >= 80 && (client.last_qbr_date || client.qbr_status === 'Done')) return 'Value Realization';
    return client.status === 'Active' ? 'Adoption' : (client.status || 'Onboarding');
  }, [client]);

  const currentStageIndex = useMemo(() => {
    if (currentStageId === 'Churned') return -1;
    const idx = LIFECYCLE_STAGES.findIndex(s => s.id === currentStageId);
    return idx >= 0 ? idx : 0;
  }, [currentStageId]);

  // Onboarding checkpoints from client or defaults
  const onboardingCheckpoints = useMemo(() => {
    const rawCheckpoints = Array.isArray(client?.checkpoints) ? client.checkpoints : [];
    const existing = rawCheckpoints.filter(c => 
      c.type === 'Onboarding' || 
      c.type === 'Training' || 
      DEFAULT_ONBOARDING_ITEMS.some(d => d.name.toLowerCase() === (c.name || '').toLowerCase())
    );

    // Merge defaults if client has fewer than 3 onboarding checkpoints
    const merged = [...existing];
    for (const def of DEFAULT_ONBOARDING_ITEMS) {
      if (!merged.some(m => (m.name || '').toLowerCase().includes(def.name.toLowerCase()))) {
        merged.push({
          id: `virtual-${def.name}`,
          isVirtual: true,
          name: def.name,
          type: def.type,
          description: def.description,
          status: 'Scheduled',
          date: client.contract_start || null
        });
      }
    }
    return merged;
  }, [client]);

  const completedCount = onboardingCheckpoints.filter(c => c.status === 'Completed').length;
  const totalCount = onboardingCheckpoints.length;
  const progressPercent = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  // Handle stage change
  const handleSelectStage = async (newStageId) => {
    if (newStageId === currentStageId || isUpdatingStage) return;
    setIsUpdatingStage(true);
    try {
      const payload = { status: newStageId };
      if (newStageId === 'Renewal') {
        payload.renewal_status = 'In Process';
      } else if (newStageId === 'Expansion') {
        payload.status = 'Active';
      } else if (newStageId === 'Adoption') {
        payload.status = 'Active';
      }
      await api.patch(`/clients/${client.id}`, payload);
      if (onUpdate) onUpdate();
    } catch (err) {
      console.error('Failed to update lifecycle stage:', err);
      alert(err.message || 'Failed to update stage');
    } finally {
      setIsUpdatingStage(false);
    }
  };

  // Toggle milestone completion
  const handleToggleCheckpoint = async (cp) => {
    const isCompleted = cp.status === 'Completed';
    const newStatus = isCompleted ? 'Scheduled' : 'Completed';
    try {
      if (cp.isVirtual) {
        // Create new checkpoint in DB
        await api.post(`/clients/${client.id}/checkpoints`, {
          name: cp.name,
          type: cp.type || 'Onboarding',
          status: newStatus,
          date: new Date().toISOString().split('T')[0],
          description: cp.description || ''
        });
      } else {
        // Update existing checkpoint
        await api.patch(`/clients/${client.id}/checkpoints/${cp.id}`, {
          status: newStatus
        });
      }
      if (onUpdate) onUpdate();
    } catch (err) {
      console.error('Failed to toggle milestone:', err);
      alert(err.message || 'Failed to update milestone');
    }
  };

  // Save Meeting Link & Description
  const handleSaveDetails = async () => {
    setIsSavingDetails(true);
    try {
      await api.patch(`/clients/${client.id}`, {
        onboarding_meeting_link: meetingLinkValue.trim(),
        onboarding_description: descriptionValue.trim()
      });
      setEditingMeetingLink(false);
      setEditingDescription(false);
      if (onUpdate) onUpdate();
    } catch (err) {
      console.error('Failed to save onboarding details:', err);
      alert(err.message || 'Failed to save details');
    } finally {
      setIsSavingDetails(false);
    }
  };

  // Advance from Onboarding to Adoption
  const handleGraduateToAdoption = async () => {
    await handleSelectStage('Adoption');
  };

  return (
    <div className={`rounded-2xl border p-5 transition-all shadow-sm ${isDark ? 'bg-surface-900 border-surface-800' : 'bg-white border-surface-200'}`}>
      
      {/* Header bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-surface-200 dark:border-surface-800">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-1.5 rounded-lg bg-primary-500/10 text-primary-500">
              <Target className="w-4 h-4" />
            </span>
            <h3 className="text-sm font-bold uppercase tracking-wider">Client Lifecycle & Journey</h3>
            <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
              currentStageId === 'Churned' 
                ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                : currentStageId === 'Onboarding'
                ? 'bg-violet-500/20 text-violet-400 border border-violet-500/30'
                : 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
            }`}>
              Current Stage: {currentStageId}
            </span>
          </div>
          <p className={`text-xs mt-1 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
            Click any milestone stage below to advance or update account progress.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {client.onboarding_meeting_link && (
            <a
              href={client.onboarding_meeting_link.startsWith('http') ? client.onboarding_meeting_link : `https://${client.onboarding_meeting_link}`}
              target="_blank"
              rel="noopener noreferrer"
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all ${
                isDark 
                  ? 'bg-primary-900/40 text-primary-300 hover:bg-primary-800/50 border border-primary-700/50' 
                  : 'bg-primary-50 text-primary-700 hover:bg-primary-100 border border-primary-200 shadow-sm'
              }`}
            >
              <Video className="w-3.5 h-3.5" />
              <span>Join Kickoff</span>
              <ExternalLink className="w-3 h-3 ml-0.5 opacity-70" />
            </a>
          )}

          <button
            onClick={() => setIsExpanded(!isExpanded)}
            className={`p-1.5 rounded-xl border text-xs font-medium flex items-center gap-1 transition-colors cursor-pointer ${
              isDark ? 'border-surface-700 hover:bg-surface-800 text-surface-300' : 'border-surface-300 hover:bg-surface-100 text-surface-600'
            }`}
          >
            <span>{isExpanded ? 'Collapse Onboarding' : 'Onboarding Checklist'}</span>
            {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Interactive Lifecycle Stage Stepper */}
      <div className="pt-5 pb-3">
        <div className="relative flex items-center justify-between">
          
          {/* Background Connecting Line */}
          <div className={`absolute left-0 right-0 top-1/2 -translate-y-1/2 h-1 rounded-full z-0 ${isDark ? 'bg-surface-800' : 'bg-surface-200'}`} />
          
          {/* Active Progress Line */}
          {currentStageIndex >= 0 && (
            <div 
              className="absolute left-0 top-1/2 -translate-y-1/2 h-1 rounded-full bg-gradient-to-r from-primary-500 to-emerald-500 transition-all duration-500 z-0"
              style={{ width: `${(currentStageIndex / (LIFECYCLE_STAGES.length - 1)) * 100}%` }}
            />
          )}

          {/* Stepper Nodes */}
          {LIFECYCLE_STAGES.map((stage, idx) => {
            const isCompleted = currentStageIndex > idx;
            const isCurrent = currentStageIndex === idx;
            const isUpcoming = currentStageIndex < idx;

            return (
              <button
                key={stage.id}
                onClick={() => handleSelectStage(stage.id)}
                disabled={isUpdatingStage}
                className="relative z-10 flex flex-col items-center group cursor-pointer focus:outline-none"
              >
                {/* Node Circle */}
                <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs transition-all duration-300 ${
                  isCurrent 
                    ? 'ring-4 ring-primary-500/30 bg-primary-600 text-white scale-110 shadow-lg' 
                    : isCompleted 
                    ? 'bg-emerald-500 text-white hover:scale-105' 
                    : isDark 
                    ? 'bg-surface-800 text-surface-400 border-2 border-surface-700 hover:border-surface-500' 
                    : 'bg-surface-100 text-surface-500 border-2 border-surface-300 hover:border-surface-400'
                }`}>
                  {isCompleted ? (
                    <CheckCircle2 className="w-4 h-4" />
                  ) : (
                    <span>{idx + 1}</span>
                  )}
                </div>

                {/* Stage Label */}
                <span className={`text-xs font-semibold mt-2 transition-colors ${
                  isCurrent 
                    ? 'text-primary-500 font-bold' 
                    : isCompleted 
                    ? (isDark ? 'text-surface-200' : 'text-surface-800') 
                    : (isDark ? 'text-surface-500' : 'text-surface-400')
                }`}>
                  {stage.label}
                </span>

                {/* Subtitle tooltip on hover */}
                <span className="hidden md:block text-[10px] text-surface-500 max-w-[120px] text-center truncate">
                  {stage.desc}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Expandable Onboarding Workstation */}
      <AnimatePresence>
        {isExpanded && (
          <motion.div 
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden mt-4 pt-4 border-t border-surface-200 dark:border-surface-800 space-y-4"
          >
            {/* Progress Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-surface-700 dark:text-surface-300">
                    Onboarding Readiness Checklist
                  </h4>
                  <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                    progressPercent === 100 
                      ? 'bg-emerald-500/15 text-emerald-500' 
                      : 'bg-primary-500/15 text-primary-500'
                  }`}>
                    {progressPercent}% Complete ({completedCount}/{totalCount})
                  </span>
                </div>
                <p className={`text-xs mt-0.5 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                  Check off milestones as onboarding progresses. Completing all milestones unlocks transition to Steady-State Adoption.
                </p>
              </div>

              {progressPercent === 100 && currentStageId === 'Onboarding' && (
                <Button
                  variant="primary"
                  size="sm"
                  icon={PartyPopper}
                  onClick={handleGraduateToAdoption}
                  className="bg-emerald-600 hover:bg-emerald-500 text-white shadow-md animate-pulse"
                >
                  Graduate to Adoption Stage
                </Button>
              )}
            </div>

            {/* Progress Bar */}
            <div className={`w-full h-2 rounded-full overflow-hidden ${isDark ? 'bg-surface-800' : 'bg-surface-100'}`}>
              <div 
                className="h-full bg-gradient-to-r from-violet-500 to-emerald-500 rounded-full transition-all duration-500"
                style={{ width: `${progressPercent}%` }}
              />
            </div>

            {/* Two-Column Workstation: Milestones Checklist & Onboarding Context */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
              
              {/* Column 1: Interactive Checklist */}
              <div className="space-y-2">
                <h5 className={`text-xs font-bold uppercase tracking-wider mb-2 ${isDark ? 'text-surface-400' : 'text-surface-600'}`}>
                  Required Milestones
                </h5>
                <div className="space-y-1.5">
                  {onboardingCheckpoints.map((cp, idx) => {
                    const isDone = cp.status === 'Completed';
                    return (
                      <div
                        key={cp.id || idx}
                        onClick={() => handleToggleCheckpoint(cp)}
                        className={`p-3 rounded-xl border flex items-start gap-3 cursor-pointer transition-all ${
                          isDone 
                            ? isDark ? 'bg-emerald-500/10 border-emerald-500/30' : 'bg-emerald-50/70 border-emerald-200'
                            : isDark ? 'bg-surface-800/40 border-surface-700/60 hover:bg-surface-800/80' : 'bg-surface-50 border-surface-200 hover:bg-white'
                        }`}
                      >
                        <button
                          type="button"
                          className="mt-0.5 focus:outline-none flex-shrink-0"
                        >
                          {isDone ? (
                            <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                          ) : (
                            <Circle className={`w-5 h-5 ${isDark ? 'text-surface-500' : 'text-surface-400'}`} />
                          )}
                        </button>

                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <span className={`text-xs font-bold ${
                              isDone ? 'line-through text-surface-400 dark:text-surface-500' : 'text-surface-900 dark:text-surface-100'
                            }`}>
                              {cp.name}
                            </span>
                            <span className={`text-[10px] uppercase font-bold px-1.5 py-0.5 rounded ${
                              isDone 
                                ? 'bg-emerald-500/20 text-emerald-400' 
                                : isDark ? 'bg-surface-700 text-surface-400' : 'bg-surface-200 text-surface-600'
                            }`}>
                              {isDone ? 'Done ✓' : 'Pending'}
                            </span>
                          </div>
                          {cp.description && (
                            <p className={`text-[11px] mt-0.5 line-clamp-2 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                              {cp.description}
                            </p>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Column 2: Meeting Link & Onboarding Description */}
              <div className="space-y-3">
                <h5 className={`text-xs font-bold uppercase tracking-wider mb-2 ${isDark ? 'text-surface-400' : 'text-surface-600'}`}>
                  Kickoff Coordinates & Plan
                </h5>

                {/* Meeting Link Box */}
                <div className={`p-3 rounded-xl border ${isDark ? 'bg-surface-800/40 border-surface-700/60' : 'bg-surface-50 border-surface-200'}`}>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-bold flex items-center gap-1.5">
                      <Video className="w-3.5 h-3.5 text-primary-500" />
                      Kickoff Meeting Link
                    </span>
                    <button
                      onClick={() => setEditingMeetingLink(!editingMeetingLink)}
                      className={`text-[11px] font-semibold text-primary-500 hover:underline cursor-pointer`}
                    >
                      {editingMeetingLink ? 'Cancel' : 'Edit Link'}
                    </button>
                  </div>

                  {editingMeetingLink ? (
                    <div className="space-y-2 mt-2">
                      <input
                        type="url"
                        value={meetingLinkValue}
                        onChange={(e) => setMeetingLinkValue(e.target.value)}
                        placeholder="https://meet.google.com/xyz-abc"
                        className={`w-full px-3 py-1.5 text-xs rounded-lg border focus:outline-none focus:ring-2 focus:ring-primary-500 ${isDark ? 'bg-surface-800 border-surface-700' : 'bg-white border-surface-300'}`}
                      />
                      <Button size="xs" variant="primary" loading={isSavingDetails} onClick={handleSaveDetails}>
                        Save Link
                      </Button>
                    </div>
                  ) : meetingLinkValue ? (
                    <div className="flex items-center justify-between gap-2 mt-1">
                      <a
                        href={meetingLinkValue.startsWith('http') ? meetingLinkValue : `https://${meetingLinkValue}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs text-primary-500 hover:underline truncate max-w-[240px] inline-flex items-center gap-1 font-medium"
                      >
                        <ExternalLink className="w-3 h-3 flex-shrink-0" />
                        <span className="truncate">{meetingLinkValue}</span>
                      </a>
                      <a
                        href={meetingLinkValue.startsWith('http') ? meetingLinkValue : `https://${meetingLinkValue}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`text-[11px] font-bold px-2 py-1 rounded-md ${isDark ? 'bg-primary-900/40 text-primary-300 hover:bg-primary-800' : 'bg-primary-100 text-primary-700 hover:bg-primary-200'}`}
                      >
                        Join Now
                      </a>
                    </div>
                  ) : (
                    <p className={`text-xs italic ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>
                      No meeting link added. Click "Edit Link" to paste Zoom/Meet/Teams URL.
                    </p>
                  )}
                </div>

                {/* Onboarding Scope / Description */}
                <div className={`p-3 rounded-xl border flex-1 ${isDark ? 'bg-surface-800/40 border-surface-700/60' : 'bg-surface-50 border-surface-200'}`}>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-bold flex items-center gap-1.5">
                      <Target className="w-3.5 h-3.5 text-violet-500" />
                      Onboarding Plan & Scope
                    </span>
                    <button
                      onClick={() => setEditingDescription(!editingDescription)}
                      className={`text-[11px] font-semibold text-primary-500 hover:underline cursor-pointer`}
                    >
                      {editingDescription ? 'Cancel' : 'Edit Scope'}
                    </button>
                  </div>

                  {editingDescription ? (
                    <div className="space-y-2 mt-2">
                      <textarea
                        value={descriptionValue}
                        onChange={(e) => setDescriptionValue(e.target.value)}
                        rows={3}
                        placeholder="Detail kickoff goals, target rollout timeline, and key integration contacts..."
                        className={`w-full px-3 py-1.5 text-xs rounded-lg border focus:outline-none focus:ring-2 focus:ring-primary-500 ${isDark ? 'bg-surface-800 border-surface-700' : 'bg-white border-surface-300'}`}
                      />
                      <Button size="xs" variant="primary" loading={isSavingDetails} onClick={handleSaveDetails}>
                        Save Scope
                      </Button>
                    </div>
                  ) : descriptionValue ? (
                    <p className={`text-xs whitespace-pre-wrap ${isDark ? 'text-surface-300' : 'text-surface-700'}`}>
                      {descriptionValue}
                    </p>
                  ) : (
                    <p className={`text-xs italic ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>
                      No onboarding scope defined. Click "Edit Scope" to log rollout timeline and expectations.
                    </p>
                  )}
                </div>

              </div>
            </div>

          </motion.div>
        )}
      </AnimatePresence>

    </div>
  );
}
