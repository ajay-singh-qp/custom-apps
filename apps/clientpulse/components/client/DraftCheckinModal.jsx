'use client';
import { useState, useEffect } from 'react';
import { api } from '../../api/client';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { useTheme } from '../../hooks/useTheme';
import { 
  Sparkles, 
  Copy, 
  Check, 
  Send, 
  AlertTriangle, 
  Info, 
  CheckCircle2, 
  Layers, 
  MessageSquare, 
  User, 
  BarChart3,
  RefreshCw
} from 'lucide-react';
import { sanitizeHtml } from '../../utils/sanitize';

export function DraftCheckinModal({ isOpen, onClose, client }) {
  const { isDark } = useTheme();
  const [checkinType, setCheckinType] = useState('update'); // 'update' | 'regular'
  const [hasBi, setHasBi] = useState(false);
  const [subject, setSubject] = useState('');
  const [draft, setDraft] = useState('');
  const [plainBody, setPlainBody] = useState('');
  const [insights, setInsights] = useState([]);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [sent, setSent] = useState(false);
  const [seed, setSeed] = useState(0);
  const [customPrompt, setCustomPrompt] = useState('');
  
  // Contacts
  const [selectedContact, setSelectedContact] = useState('');
  const [availableContacts, setAvailableContacts] = useState([]);

  // Initialize and load draft whenever modal opens or client changes
  useEffect(() => {
    if (isOpen && client?.id) {
      // Auto-detect BI (including TextAI) from client attributes
      const biRegex = /\bBI\b|Text\s*AI/i;
      const initialBi = Boolean(
        biRegex.test(client.license_type || '') ||
        biRegex.test(client.ai_features_used || '') ||
        biRegex.test(client.interested_features || '') ||
        biRegex.test(client.description || '')
      );
      setHasBi(initialBi);
      setSent(false);
      setSeed(0);
      setCustomPrompt('');
      generateDraft('update', initialBi, client.main_contact_name || '', 0, '');
    }
  }, [isOpen, client?.id]);

  const generateDraft = async (
    type = checkinType, 
    includeBi = hasBi, 
    contact = selectedContact,
    variationSeed = seed,
    notes = customPrompt
  ) => {
    if (!client?.id) return;
    setLoading(true);
    try {
      setSent(false);
      const data = await api.post(`/clients/${client.id}/draft-checkin`, {
        type,
        has_bi: includeBi,
        contact_name: contact || undefined,
        seed: variationSeed,
        custom_prompt: notes || undefined
      });

      setSubject(data.subject || '');
      setDraft(data.draft || '');
      setPlainBody(data.body || '');
      setInsights(data.insights || []);
      setAvailableContacts(data.available_contacts || []);
      if (!selectedContact && data.recipient_name) {
        setSelectedContact(data.recipient_name);
      }
    } catch (err) {
      console.error('Failed to generate draft:', err);
      setDraft(`<p class="text-red-500 font-medium">Failed to generate draft: ${err.message || 'Network error'}</p>`);
    } finally {
      setLoading(false);
    }
  };

  const handleTypeChange = (newType) => {
    setCheckinType(newType);
    generateDraft(newType, hasBi, selectedContact, seed, customPrompt);
  };

  const handleBiToggle = (e) => {
    const val = e.target.checked;
    setHasBi(val);
    generateDraft(checkinType, val, selectedContact, seed, customPrompt);
  };

  const handleContactChange = (name) => {
    setSelectedContact(name);
    generateDraft(checkinType, hasBi, name, seed, customPrompt);
  };

  const handleRegenerateLive = () => {
    const nextSeed = seed + 1;
    setSeed(nextSeed);
    generateDraft(checkinType, hasBi, selectedContact, nextSeed, customPrompt);
  };

  const handleCopy = async () => {
    try {
      const fullText = `Subject: ${subject}\n\n${plainBody || draft.replace(/<[^>]+>/g, '').trim()}`;
      await navigator.clipboard.writeText(fullText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy', err);
    }
  };

  const handleMarkAsSent = async () => {
    try {
      await api.post(`/clients/${client.id}/mark-checkin-sent`);
      setSent(true);
    } catch (err) {
      console.error('Failed to mark as sent:', err);
    }
  };

  const getInsightIcon = (type) => {
    if (type === 'danger') return <AlertTriangle className="w-4 h-4 text-red-500" />;
    if (type === 'warning') return <AlertTriangle className="w-4 h-4 text-amber-500" />;
    if (type === 'success') return <CheckCircle2 className="w-4 h-4 text-emerald-500" />;
    return <Info className="w-4 h-4 text-blue-500" />;
  };

  const getInsightColors = (type) => {
    if (isDark) {
      if (type === 'danger') return 'bg-red-500/10 border-red-500/20 text-red-400';
      if (type === 'warning') return 'bg-amber-500/10 border-amber-500/20 text-amber-400';
      if (type === 'success') return 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400';
      return 'bg-blue-500/10 border-blue-500/20 text-blue-400';
    } else {
      if (type === 'danger') return 'bg-red-50 border-red-200 text-red-700';
      if (type === 'warning') return 'bg-amber-50 border-amber-200 text-amber-700';
      if (type === 'success') return 'bg-emerald-50 border-emerald-200 text-emerald-700';
      return 'bg-blue-50 border-blue-200 text-blue-700';
    }
  };

  // Fixed Footer Action Buttons (Always pinned to bottom of modal, never hidden)
  const modalFooter = (
    <div className="flex items-center justify-between w-full">
      <Button 
        variant="ghost" 
        size="sm" 
        icon={RefreshCw} 
        onClick={handleRegenerateLive}
        disabled={loading}
        className="text-xs font-semibold hover:text-primary-500 transition-colors"
      >
        Regenerate Live
      </Button>

      <div className="flex items-center gap-2">
        <Button 
          variant="secondary" 
          size="sm" 
          onClick={onClose} 
          className="text-xs"
        >
          Cancel
        </Button>
        <Button 
          variant="secondary" 
          size="sm" 
          icon={copied ? Check : Copy} 
          onClick={handleCopy}
          disabled={loading || !draft}
          className="text-xs"
        >
          {copied ? 'Email Copied!' : 'Copy Email'}
        </Button>
        <Button 
          size="sm" 
          icon={sent ? Check : Send} 
          onClick={handleMarkAsSent} 
          disabled={sent || loading}
          className="text-xs bg-primary-600 hover:bg-primary-700 text-white shadow-sm"
        >
          {sent ? 'Logged as Sent' : 'Mark as Sent'}
        </Button>
      </div>
    </div>
  );

  return (
    <Modal 
      isOpen={isOpen} 
      onClose={onClose} 
      title="Client Check-In Email Generator" 
      maxWidth="max-w-4xl"
      noBodyScroll={true}
      footer={modalFooter}
    >
      {/* 1. Pinned Top Control Bar */}
      <div className={`px-6 py-3.5 border-b shrink-0 space-y-3 ${
        isDark ? 'bg-surface-850 border-surface-700' : 'bg-surface-50 border-surface-200'
      }`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          
          {/* Mode Switcher Tabs */}
          <div className="flex items-center gap-1.5 p-1 rounded-xl bg-surface-200/60 dark:bg-surface-900 border border-surface-300/40 dark:border-surface-750">
            <button
              type="button"
              onClick={() => handleTypeChange('update')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                checkinType === 'update'
                  ? 'bg-primary-600 text-white shadow-sm'
                  : isDark ? 'text-surface-400 hover:text-white' : 'text-surface-600 hover:text-surface-900'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              Feature Update Check-In
            </button>

            <button
              type="button"
              onClick={() => handleTypeChange('regular')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                checkinType === 'regular'
                  ? 'bg-primary-600 text-white shadow-sm'
                  : isDark ? 'text-surface-400 hover:text-white' : 'text-surface-600 hover:text-surface-900'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              Regular Check-In (Project-Specific)
            </button>
          </div>

          {/* BI Package Checkbox */}
          <label className={`flex items-center gap-2 text-xs font-semibold px-3 py-1.5 rounded-xl border cursor-pointer select-none transition-all ${
            hasBi 
              ? 'bg-primary-500/10 border-primary-500/30 text-primary-500 dark:text-primary-400' 
              : isDark ? 'bg-surface-900 border-surface-700 text-surface-400 hover:text-surface-200' : 'bg-white border-surface-200 text-surface-600 hover:text-surface-900'
          }`}>
            <input
              type="checkbox"
              checked={hasBi}
              onChange={handleBiToggle}
              className="w-4 h-4 rounded text-primary-600 focus:ring-primary-500 cursor-pointer"
            />
            <BarChart3 className="w-3.5 h-3.5 text-primary-500" />
            <span>Include QuestionPro BI (incl. TextAI) Updates</span>
          </label>
        </div>

        {/* Recipient & License Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-surface-200 dark:border-surface-750 text-xs">
          <div className="flex items-center gap-2">
            <User className={`w-3.5 h-3.5 ${isDark ? 'text-surface-400' : 'text-surface-500'}`} />
            <span className={`font-semibold ${isDark ? 'text-surface-300' : 'text-surface-600'}`}>Primary Recipient:</span>
            
            {availableContacts.length > 0 ? (
              <select
                value={selectedContact}
                onChange={(e) => handleContactChange(e.target.value)}
                className={`px-2.5 py-1 rounded-lg border text-xs font-medium outline-none cursor-pointer max-w-[280px] truncate ${
                  isDark ? 'bg-surface-800 border-surface-700 text-white' : 'bg-white border-surface-300 text-surface-900'
                }`}
              >
                {availableContacts.map((c, i) => {
                  const cName = typeof c === 'string' ? c : c?.name || '';
                  const cEmail = typeof c === 'object' && c?.email && c.email !== cName ? `(${c.email})` : '';
                  return (
                    <option key={i} value={cName}>
                      {cName} {cEmail}
                    </option>
                  );
                })}
              </select>
            ) : (
              <span className={`font-bold ${isDark ? 'text-white' : 'text-surface-900'}`}>
                {selectedContact || client?.main_contact_name || 'Primary Stakeholder'}
                {client?.main_contact_email && (
                  <span className={`ml-1 font-normal ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                    &lt;{client.main_contact_email}&gt;
                  </span>
                )}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <span className={`text-[11px] px-2.5 py-0.5 rounded-full font-medium ${
              isDark ? 'bg-surface-800 text-surface-300 border border-surface-700' : 'bg-surface-200 text-surface-700'
            }`}>
              License: {client?.license_type || 'Team Edition'}
            </span>
          </div>
        </div>
      </div>

      {/* 2. Scrollable Middle Workspace */}
      <div className="flex-1 min-h-0 overflow-y-auto px-6 py-4 custom-scrollbar">
        {loading ? (
          <div className="py-24 flex flex-col items-center justify-center space-y-4">
            <RefreshCw className="w-8 h-8 animate-spin text-primary-500" />
            <p className={`text-sm font-medium ${isDark ? 'text-surface-300' : 'text-surface-700'}`}>
              Generating tailored {checkinType === 'update' ? 'feature update' : 'regular'} check-in email...
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            
            {/* Email Draft Workspace (2 Columns) */}
            <div className="lg:col-span-2 space-y-2.5 flex flex-col">
              
              {/* Subject Line Input */}
              <div className={`p-3 rounded-xl border flex items-center gap-2 shrink-0 ${
                isDark ? 'bg-surface-900 border-surface-700' : 'bg-white border-surface-200'
              }`}>
                <span className={`text-xs font-bold uppercase tracking-wider shrink-0 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                  Subject:
                </span>
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className={`w-full text-xs font-semibold bg-transparent outline-none ${
                    isDark ? 'text-white' : 'text-surface-900'
                  }`}
                  placeholder="Email subject line..."
                />
              </div>

              {/* Customization Prompt / Meeting Notes Input */}
              <div className={`p-3.5 rounded-xl border space-y-2 shrink-0 ${
                isDark ? 'bg-surface-850/80 border-surface-700' : 'bg-surface-50 border-surface-200'
              }`}>
                <div className="flex items-center justify-between">
                  <label className={`text-xs font-bold flex items-center gap-1.5 ${isDark ? 'text-surface-200' : 'text-surface-800'}`}>
                    <Sparkles className="w-3.5 h-3.5 text-primary-500" />
                    Customization Prompt / Meeting Notes
                  </label>
                  <span className={`text-[11px] ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                    Add context to weave into the draft (Ctrl+Enter to apply)
                  </span>
                </div>
                <div className="flex gap-2">
                  <textarea
                    rows={2}
                    value={customPrompt}
                    onChange={(e) => setCustomPrompt(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                        e.preventDefault();
                        generateDraft(checkinType, hasBi, selectedContact, seed, customPrompt);
                      }
                    }}
                    placeholder="e.g. Discussed migrating annual NPS surveys to Canada office last week; client asked for custom reporting templates..."
                    className={`w-full p-2.5 rounded-lg border text-xs font-normal outline-none resize-none transition-colors ${
                      isDark 
                        ? 'bg-surface-900 border-surface-700 text-white placeholder-surface-500 focus:border-primary-500' 
                        : 'bg-white border-surface-300 text-surface-900 placeholder-surface-400 focus:border-primary-500'
                    }`}
                  />
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => generateDraft(checkinType, hasBi, selectedContact, seed, customPrompt)}
                    disabled={loading}
                    className="self-end text-xs whitespace-nowrap h-9 font-semibold"
                  >
                    Apply Notes
                  </Button>
                </div>
              </div>

              {/* Email Body Preview Container */}
              <div className={`p-5 rounded-2xl border font-sans text-xs sm:text-sm leading-relaxed ${
                isDark ? 'bg-surface-900 border-surface-700 text-surface-200' : 'bg-white border-surface-200 text-surface-800'
              }`}>
                <div 
                  className="prose prose-sm max-w-none space-y-4 [&>p]:mb-4.5 [&>p:last-child]:mb-0"
                  dangerouslySetInnerHTML={{ __html: sanitizeHtml(draft) }}
                />
              </div>
            </div>

            {/* AI Insights & Context Panel (1 Column) */}
            <div className={`flex flex-col rounded-2xl border ${
              isDark ? 'bg-surface-850/60 border-surface-700' : 'bg-surface-50 border-surface-200'
            }`}>
              <div className={`p-3.5 border-b font-semibold text-xs flex items-center justify-between shrink-0 ${
                isDark ? 'border-surface-700 text-surface-200' : 'border-surface-200 text-surface-800'
              }`}>
                <div className="flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-primary-500" />
                  <span>Outreach Intelligence</span>
                </div>
                <span className={`text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full ${
                  checkinType === 'update' ? 'bg-primary-500/20 text-primary-400' : 'bg-emerald-500/20 text-emerald-400'
                }`}>
                  {checkinType === 'update' ? 'Advancements' : 'Project Sync'}
                </span>
              </div>

              <div className="p-3.5 space-y-3">
                {insights.map((insight, idx) => (
                  <div key={idx} className={`p-3 rounded-xl border text-xs ${getInsightColors(insight.type)}`}>
                    <div className="flex items-center gap-2 font-bold mb-1">
                      {getInsightIcon(insight.type)}
                      {insight.label || insight.title}
                    </div>
                    <p className="leading-relaxed opacity-90">{insight.text || insight.detail}</p>
                  </div>
                ))}

                <div className={`p-3 rounded-xl border text-[11px] leading-relaxed ${
                  isDark ? 'bg-surface-800/40 border-surface-700 text-surface-400' : 'bg-white border-surface-200 text-surface-500'
                }`}>
                  💡 <strong>CSM Tip:</strong> Conversational, peer-to-peer outreach with low scheduling friction. Proposes a quick 20-30 min sync without repeating the organization name robotically.
                </div>
              </div>
            </div>

          </div>
        )}
      </div>
    </Modal>
  );
}
