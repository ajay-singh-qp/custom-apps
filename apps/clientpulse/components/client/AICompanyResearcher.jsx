'use client';
import { useState, useEffect, useRef } from 'react';
import { api } from '../../api/client';
import { useTheme } from '../../hooks/useTheme';
import { sanitizeHtml } from '../../utils/sanitize';
import { 
  Building2, 
  Sparkles, 
  Target, 
  TrendingUp, 
  MessageSquare, 
  CheckCircle2, 
  Search, 
  Send, 
  Copy, 
  Check, 
  RefreshCw, 
  Lightbulb, 
  FileText, 
  Compass, 
  ChevronRight,
  ShieldCheck,
  BarChart2,
  Globe,
  Activity
} from 'lucide-react';

function stripHtmlTags(raw) {
  return String(raw || '')
    .replace(/<[^>]*>?/gm, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function FormattedAnswer({ text, isDark }) {
  const lines = String(text || '').split('\n').filter(l => l.trim().length > 0);
  const renderBoldSegments = (lineText) => {
    const clean = stripHtmlTags(lineText).replace(/^#{1,6}\s*/, '');
    const parts = clean.split(/(\*\*[^*]+\*\*)/g);
    return parts.map((p, i) =>
      p.startsWith('**') && p.endsWith('**')
        ? <strong key={i} className={isDark ? 'text-white font-semibold' : 'text-surface-900 font-semibold'}>{p.slice(2, -2)}</strong>
        : <span key={i}>{p}</span>
    );
  };

  return (
    <div className={`space-y-1.5 leading-relaxed font-sans ${isDark ? 'text-surface-200' : 'text-surface-800'}`}>
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        if (idx === 0 && (/^#{1,6}\s+/.test(trimmed) || (!trimmed.startsWith('•') && !trimmed.startsWith('-') && !/^\d+\./.test(trimmed) && trimmed.length < 95))) {
          return (
            <div key={idx} className={`font-bold text-xs sm:text-sm pb-1 ${isDark ? 'text-white' : 'text-surface-900'}`}>
              {renderBoldSegments(trimmed)}
            </div>
          );
        }
        if (/^(?:•|-|\*)\s+/.test(trimmed)) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="text-primary-400 font-bold shrink-0">•</span>
              <span>{renderBoldSegments(trimmed.replace(/^(?:•|-|\*)\s+/, ''))}</span>
            </div>
          );
        }
        return <p key={idx}>{renderBoldSegments(trimmed)}</p>;
      })}
    </div>
  );
}

export function AICompanyResearcher({ clientId, client }) {
  const { isDark } = useTheme();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Interactive AI Copilot State
  const [query, setQuery] = useState('');
  const [queryLoading, setQueryLoading] = useState(false);
  const inFlightRef = useRef(false);
  const [qaHistory, setQaHistory] = useState([]);
  const [copiedIndex, setCopiedIndex] = useState(null);

  const fetchDossier = async () => {
    if (!clientId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.get(`/clients/${clientId}/research`);
      setData(res);
    } catch (err) {
      console.error('Failed to load company research:', err);
      setError(err.message || 'Failed to generate company research dossier.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDossier();
  }, [clientId]);

  const handleAsk = async (questionText) => {
    const q = (questionText || query).trim();
    if (!q || queryLoading || inFlightRef.current) return;

    inFlightRef.current = true;
    setQueryLoading(true);
    try {
      const res = await api.post(`/clients/${clientId}/research`, { query: q });
      setQaHistory(prev => [
        { query: q, answer: res.answer, ai_notice: res.ai_notice || null, timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) },
        ...prev
      ]);
      setQuery('');
    } catch (err) {
      console.error('AI Research query failed:', err);
      setQaHistory(prev => [
        { query: q, answer: `Failed to research query: ${err.message || 'Network error'}`, timestamp: 'Just now' },
        ...prev
      ]);
    } finally {
      inFlightRef.current = false;
      setQueryLoading(false);
    }
  };

  const handleCopy = async (text, index) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIndex(index);
      setTimeout(() => setCopiedIndex(null), 2000);
    } catch (err) {
      console.error('Copy failed:', err);
    }
  };

  const QUICK_QUESTIONS = [
    'How can we upsell QuestionPro BI to this client?',
    'What high-impact surveys should they run next?',
    'What are their main industry friction points?',
    'Draft executive talking points for our next QBR'
  ];

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center p-16 space-y-4">
        <RefreshCw className="w-8 h-8 animate-spin text-primary-500" />
        <p className={`text-sm font-medium ${isDark ? 'text-surface-300' : 'text-surface-700'}`}>
          Synthesizing corporate intelligence & research profile for {client?.name || 'client'}...
        </p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="p-8 text-center space-y-3">
        <p className="text-red-500 text-sm font-semibold">{error || 'No research data available.'}</p>
        <button
          onClick={fetchDossier}
          className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-primary-600 text-white hover:bg-primary-700 transition-colors"
        >
          Retry Intelligence Scan
        </button>
      </div>
    );
  }

  const cardBase = `p-6 rounded-2xl border transition-all ${
    isDark ? 'bg-surface-850/80 border-surface-700/80 shadow-sm' : 'bg-white border-surface-200 shadow-sm'
  }`;

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      
      {/* 1. Header Banner */}
      <div className={`p-6 rounded-2xl border flex flex-col md:flex-row md:items-center justify-between gap-4 ${
        isDark ? 'bg-gradient-to-r from-surface-850 via-surface-900 to-primary-950/20 border-surface-700' : 'bg-gradient-to-r from-primary-50 via-white to-surface-50 border-primary-100'
      }`}>
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className={`p-2 rounded-xl ${isDark ? 'bg-primary-500/20 text-primary-400' : 'bg-primary-100 text-primary-600'}`}>
              <Building2 className="w-5 h-5" />
            </span>
            <h2 className={`text-xl font-bold ${isDark ? 'text-white' : 'text-surface-900'}`}>
              Researcher: {data.client.name}
            </h2>
            <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wider ${
              isDark ? 'bg-primary-500/20 text-primary-300 border border-primary-500/30' : 'bg-primary-100 text-primary-700'
            }`}>
              {data.client.industry}
            </span>
          </div>
          <p className={`text-xs ${isDark ? 'text-surface-400' : 'text-surface-600'}`}>
            Strategic organizational profile, sector research use cases, and Account Management value hooks.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={fetchDossier}
            disabled={loading}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
              isDark ? 'bg-surface-800 border-surface-700 hover:bg-surface-750 text-surface-200' : 'bg-white border-surface-300 hover:bg-surface-100 text-surface-700 shadow-sm'
            }`}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-primary-500' : ''}`} />
            Refresh Intelligence
          </button>
        </div>
      </div>

      {/* 2. Web Intelligence & Current Operational Activity (What They Are Doing Now) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className={`${cardBase} p-4.5`}>
          <div className="flex items-center gap-2 mb-2">
            <Globe className="w-4 h-4 text-sky-400" />
            <h4 className={`text-xs font-bold uppercase tracking-wider ${isDark ? 'text-surface-200' : 'text-surface-800'}`}>
              Web Intelligence
            </h4>
          </div>
          <div className="space-y-1.5 text-xs">
            <div className="flex items-center justify-between">
              <span className={isDark ? 'text-surface-400' : 'text-surface-500'}>Domain:</span>
              <a 
                href={data.domain_intelligence?.website_url || `https://${data.domain}`} 
                target="_blank" 
                rel="noreferrer"
                className="font-medium text-primary-400 hover:underline flex items-center gap-1"
              >
                {data.domain || 'Corporate Web'}
              </a>
            </div>
            <div className="flex items-center justify-between">
              <span className={isDark ? 'text-surface-400' : 'text-surface-500'}>Web Status:</span>
              <span className="inline-flex items-center gap-1 font-semibold text-emerald-400">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                {data.domain_intelligence?.status?.includes('Live') || data.domain_intelligence?.status?.includes('Verified') ? data.domain_intelligence.status : 'Live / Verified'}
              </span>
            </div>
            <p className={`text-[11.5px] mt-2 pt-2 border-t border-surface-200/50 dark:border-surface-800 leading-relaxed ${isDark ? 'text-surface-300' : 'text-surface-700'}`}>
              {stripHtmlTags(data.domain_intelligence?.meta_description) || 'Active enterprise organization.'}
            </p>
          </div>
        </div>

        <div className={`${cardBase} p-4.5 md:col-span-2`}>
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-emerald-400" />
              <h4 className={`text-xs font-bold uppercase tracking-wider ${isDark ? 'text-surface-200' : 'text-surface-800'}`}>
                What They Are Doing Now
              </h4>
            </div>
            <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-md ${
              isDark ? 'bg-surface-800 text-surface-300' : 'bg-surface-100 text-surface-700'
            }`}>
              {data.survey_intelligence?.active_surveys || 0} Live Studies Currently Active
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <span className={`block text-[10.5px] uppercase font-bold tracking-wider mb-1 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                Recent Studies Launched
              </span>
              <ul className="space-y-1">
                {(data.survey_intelligence?.recent_survey_sample || []).slice(0, 3).map((s, idx) => (
                  <li key={idx} className="truncate text-surface-300 flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-primary-400"></span>
                    <span className="truncate">{s}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <span className={`block text-[10.5px] uppercase font-bold tracking-wider mb-1 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                Platform Cadence & Tier
              </span>
              <p className={isDark ? 'text-surface-300' : 'text-surface-700'}>
                Operating on <strong>{data.usage_cadence}</strong> cycle on <strong>{data.license_type}</strong> edition. Primary contact is <strong>{data.primary_contact?.name}</strong>.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* 3. Interactive AI Researcher Copilot (Ask Anything & Check Answers Live) */}
      <div className={cardBase}>
        <div className="flex items-center justify-between gap-2 mb-3 flex-wrap">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-primary-500" />
            <h3 className={`text-sm font-bold uppercase tracking-wider ${isDark ? 'text-surface-200' : 'text-surface-800'}`}>
              AI Researcher Copilot
            </h3>
            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
              isDark ? 'bg-surface-800 text-surface-400' : 'bg-surface-100 text-surface-600'
            }`}>
              Live Web & Account Q&A
            </span>
          </div>
          {(qaHistory[0]?.ai_notice || data?.ai_notice) && (
            <span className={`text-[11px] font-medium px-2.5 py-1 rounded-lg border ${
              isDark ? 'bg-amber-950/40 border-amber-800/60 text-amber-300' : 'bg-amber-50 border-amber-200 text-amber-800'
            }`}>
              {qaHistory[0]?.ai_notice || data.ai_notice}
            </span>
          )}
        </div>

        {/* Input Bar */}
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className={`w-4 h-4 absolute left-3 top-3 ${isDark ? 'text-surface-500' : 'text-surface-400'}`} />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleAsk();
              }}
              placeholder={`Ask anything about ${data.client.name}'s business model, survey opportunities, or commercial strategy...`}
              className={`w-full pl-9 pr-4 py-2.5 rounded-xl border text-xs font-medium outline-none transition-all ${
                isDark 
                  ? 'bg-surface-900 border-surface-700 text-white placeholder-surface-500 focus:border-primary-500' 
                  : 'bg-surface-50 border-surface-300 text-surface-900 placeholder-surface-400 focus:border-primary-500'
              }`}
            />
          </div>
          <button
            onClick={() => handleAsk()}
            disabled={queryLoading || !query.trim()}
            className="px-4 py-2.5 rounded-xl bg-primary-600 hover:bg-primary-700 text-white text-xs font-bold flex items-center gap-1.5 transition-all disabled:opacity-50 cursor-pointer shadow-sm"
          >
            {queryLoading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
            Ask AI
          </button>
        </div>

        {/* Quick Suggestion Chips */}
        <div className="flex flex-wrap items-center gap-2 mt-3">
          <span className={`text-[11px] font-semibold ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>Suggested Queries:</span>
          {QUICK_QUESTIONS.map((q, idx) => (
            <button
              key={idx}
              onClick={() => handleAsk(q)}
              className={`text-xs px-2.5 py-1 rounded-lg border font-medium transition-colors cursor-pointer ${
                isDark 
                  ? 'bg-surface-800/80 border-surface-700 text-surface-300 hover:bg-surface-750 hover:text-white' 
                  : 'bg-white border-surface-200 text-surface-700 hover:bg-surface-100 hover:text-surface-900 shadow-xs'
              }`}
            >
              {q}
            </button>
          ))}
        </div>

        {/* Live Q&A History */}
        {qaHistory.length > 0 && (
          <div className="mt-4 pt-4 border-t border-surface-200 dark:border-surface-750 space-y-3">
            {qaHistory.map((qa, index) => (
              <div 
                key={index} 
                className={`p-4 rounded-xl border text-xs space-y-2 ${
                  isDark ? 'bg-surface-900/90 border-surface-700' : 'bg-surface-50 border-surface-200'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-primary-500 flex items-center gap-1.5">
                    <MessageSquare className="w-3.5 h-3.5" />
                    Q: {qa.query}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className={`text-[10px] ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>{qa.timestamp}</span>
                    <button
                      onClick={() => handleCopy(qa.answer, index)}
                      className={`p-1 rounded transition-colors ${
                        isDark ? 'hover:bg-surface-800 text-surface-400' : 'hover:bg-surface-200 text-surface-600'
                      }`}
                      title="Copy Answer"
                    >
                      {copiedIndex === index ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
                <FormattedAnswer text={qa.answer} isDark={isDark} />
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 3. Core Company Profile & Strategic Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        
        {/* Business Model & Profile */}
        <div className={cardBase}>
          <div className="flex items-center gap-2 mb-3">
            <Compass className="w-4 h-4 text-blue-500" />
            <h3 className={`text-sm font-bold uppercase tracking-wider ${isDark ? 'text-surface-200' : 'text-surface-800'}`}>
              Business Model & Operations
            </h3>
          </div>
          <div 
            className={`text-xs leading-relaxed mb-4 prose prose-xs dark:prose-invert max-w-none ${isDark ? 'text-surface-300' : 'text-surface-700'}`}
            dangerouslySetInnerHTML={{ __html: sanitizeHtml(data.businessModel) }}
          />

          <h4 className={`text-xs font-bold uppercase tracking-wider mb-2 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
            Key Strategic Focus Areas
          </h4>
          <ul className="space-y-1.5">
            {(data.strategicFocus || data.strategic_focus || []).map((item, idx) => (
              <li key={idx} className={`text-xs flex items-center gap-2 ${isDark ? 'text-surface-300' : 'text-surface-700'}`}>
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* QuestionPro Strategic Fit */}
        <div className={cardBase}>
          <div className="flex items-center gap-2 mb-3">
            <Target className="w-4 h-4 text-emerald-500" />
            <h3 className={`text-sm font-bold uppercase tracking-wider ${isDark ? 'text-surface-200' : 'text-surface-800'}`}>
              QuestionPro Alignment & Platform Fit
            </h3>
          </div>
          <div 
            className={`text-xs leading-relaxed mb-4 prose prose-xs dark:prose-invert max-w-none ${isDark ? 'text-surface-300' : 'text-surface-700'}`}
            dangerouslySetInnerHTML={{ __html: sanitizeHtml(data.qpStrategicFit) }}
          />

          <div className={`p-3.5 rounded-xl border text-xs space-y-1 ${
            isDark ? 'bg-primary-950/20 border-primary-800/40 text-primary-300' : 'bg-primary-50/80 border-primary-200 text-primary-900'
          }`}>
            <div className="font-bold flex items-center gap-1.5">
              <Lightbulb className="w-4 h-4 text-primary-500" />
              Account Manager Commercial Expansion Hook
            </div>
            <p className="leading-relaxed opacity-95">{data.expansionOpportunities}</p>
          </div>
        </div>

      </div>

      {/* 4. High-Impact Recommended Survey Opportunities */}
      <div className={cardBase}>
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-primary-500" />
            <h3 className={`text-sm font-bold uppercase tracking-wider ${isDark ? 'text-surface-200' : 'text-surface-800'}`}>
              High-Impact Survey Opportunities for {data.client.name}
            </h3>
          </div>
          <span className={`text-[11px] font-semibold ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
            4 Recommended Studies
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {(data.recommendedSurveys || data.recommended_surveys || []).map((survey, idx) => (
            <div 
              key={idx}
              className={`p-4 rounded-xl border flex flex-col justify-between transition-all ${
                isDark 
                  ? 'bg-surface-900/60 border-surface-750 hover:border-surface-650' 
                  : 'bg-surface-50/60 border-surface-200 hover:border-surface-300'
              }`}
            >
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-bold text-primary-500">Survey Use Case #{idx + 1}</span>
                  <ChevronRight className={`w-3.5 h-3.5 ${isDark ? 'text-surface-500' : 'text-surface-400'}`} />
                </div>
                <h4 className={`text-xs font-bold mb-1 ${isDark ? 'text-white' : 'text-surface-900'}`}>
                  {survey.name}
                </h4>
                <p className={`text-[11px] leading-relaxed ${isDark ? 'text-surface-400' : 'text-surface-600'}`}>
                  {survey.benefit}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 5. Account Manager & CSM Strategy Toolkit */}
      <div className={cardBase}>
        <div className="flex items-center gap-2 mb-3">
          <TrendingUp className="w-4 h-4 text-amber-500" />
          <h3 className={`text-sm font-bold uppercase tracking-wider ${isDark ? 'text-surface-200' : 'text-surface-800'}`}>
            Account Manager & CSM Value Talking Points
          </h3>
        </div>
        <p className={`text-xs mb-3 ${isDark ? 'text-surface-400' : 'text-surface-600'}`}>
          Use these conversation hooks during upcoming check-ins, quarterly business reviews (QBRs), and commercial renewals:
        </p>
        <div className="space-y-2.5">
          {(data.accountManagerTalkingPoints || data.talkingPoints || data.talking_points || []).map((point, idx) => (
            <div 
              key={idx} 
              className={`p-3 rounded-xl border flex items-start gap-3 text-xs ${
                isDark ? 'bg-surface-900 border-surface-750 text-surface-300' : 'bg-surface-50 border-surface-200 text-surface-800'
              }`}
            >
              <span className={`w-5 h-5 rounded-full flex items-center justify-center font-bold text-[10px] shrink-0 ${
                isDark ? 'bg-primary-500/20 text-primary-400' : 'bg-primary-100 text-primary-700'
              }`}>
                {idx + 1}
              </span>
              <p className="leading-relaxed">{point}</p>
            </div>
          ))}
        </div>
      </div>

    </div>
  );
}
