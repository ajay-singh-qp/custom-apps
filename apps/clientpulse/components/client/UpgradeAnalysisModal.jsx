'use client';
import { useState, useEffect } from 'react';
import { api } from '../../api/client';
import { useTheme } from '../../hooks/useTheme';
import { Brain, X, Loader2 } from 'lucide-react';

export function UpgradeAnalysisModal({ isOpen, onClose, client }) {
  const { isDark } = useTheme();
  const [analysis, setAnalysis] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (isOpen && !analysis && !loading) {
      generateAnalysis();
    }
  }, [isOpen]);

  const generateAnalysis = async () => {
    setLoading(true);
    setAnalysis('');
    try {
      const data = await api.post(`/clients/${client.id}/upgrade-analysis`);
      setAnalysis(data.draft || 'Unable to generate analysis.');
    } catch (err) {
      setAnalysis(err.message || 'Error connecting to the analysis service.');
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
      <div className={`w-full max-w-2xl rounded-xl shadow-xl overflow-hidden flex flex-col max-h-[85vh] ${isDark ? 'bg-surface-900 border border-surface-800' : 'bg-white border border-surface-200'}`}>
        
        {/* Header */}
        <div className={`flex items-center justify-between p-4 border-b ${isDark ? 'border-surface-800' : 'border-surface-200'}`}>
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-teal-500/20 flex items-center justify-center">
              <Brain className="w-4 h-4 text-teal-500" />
            </div>
            <div>
              <h2 className={`text-lg font-bold ${isDark ? 'text-surface-100' : 'text-surface-900'}`}>
                Upgrade Success Analysis
              </h2>
              <p className={`text-xs ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                AI analysis of why {client.name} upgraded
              </p>
            </div>
          </div>
          <button onClick={onClose} className={`p-2 rounded-lg transition-colors ${isDark ? 'hover:bg-surface-800 text-surface-400' : 'hover:bg-surface-100 text-surface-500'}`}>
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-12 space-y-4">
              <Loader2 className="w-8 h-8 animate-spin text-teal-500" />
              <p className={`text-sm ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                Analyzing communications and notes...
              </p>
            </div>
          ) : (
            <div className={`text-sm leading-relaxed whitespace-pre-wrap ${isDark ? 'text-surface-300' : 'text-surface-700'}`}>
              {analysis}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className={`p-4 border-t flex justify-end gap-3 ${isDark ? 'border-surface-800 bg-surface-900' : 'border-surface-200 bg-surface-50'}`}>
          <button
            onClick={onClose}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${isDark ? 'bg-surface-800 hover:bg-surface-700 text-surface-100' : 'bg-surface-200 hover:bg-surface-300 text-surface-900'}`}
          >
            Close
          </button>
          <button
            onClick={generateAnalysis}
            disabled={loading}
            className="px-4 py-2 rounded-lg text-sm font-medium bg-teal-600 hover:bg-teal-700 text-white transition-colors disabled:opacity-50"
          >
            Regenerate
          </button>
        </div>

      </div>
    </div>
  );
}
