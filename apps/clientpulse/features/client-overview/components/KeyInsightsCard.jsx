'use client';
import React from 'react';
import { motion } from 'motion/react';
import { Brain } from 'lucide-react';

export function KeyInsightsCard({ client, isDark, glassCardClass }) {
  return (
    <motion.div 
      id="co-key-insights-card"
      initial={{ opacity: 0, y: 10 }} 
      animate={{ opacity: 1, y: 0 }} 
      transition={{ delay: 0.3 }} 
      className={`co-card p-6 min-h-[300px] flex flex-col ${glassCardClass}`}
    >
      <h3 id="co-key-insights-title" className={`text-sm uppercase font-bold tracking-wider mb-4 flex items-center gap-2 ${isDark ? 'text-surface-300' : 'text-surface-700'}`}>
        <Brain className="w-4 h-4" />
        Key Insights
      </h3>
      <div id="co-key-insights-content" className="flex-1 overflow-auto custom-scrollbar space-y-4 pr-2">
        {client.interested_features && (
          <div className="co-insight-item">
            <h4 className={`text-[10px] uppercase font-bold mb-1 tracking-wider ${isDark ? 'text-primary-400' : 'text-primary-600'}`}>Interests</h4>
            <p className={`text-sm font-medium ${isDark ? 'text-surface-300' : 'text-surface-700'}`}>{client.interested_features}</p>
          </div>
        )}
        {client.ai_features_used && (
          <div className="co-insight-item">
            <h4 className={`text-[10px] uppercase font-bold mb-1 tracking-wider ${isDark ? 'text-emerald-400' : 'text-emerald-600'}`}>Top Features Used</h4>
            <p className={`text-sm font-medium ${isDark ? 'text-surface-300' : 'text-surface-700'}`}>{client.ai_features_used}</p>
          </div>
        )}
        {client.ai_pain_points && (
          <div className="co-insight-item">
            <h4 className={`text-[10px] uppercase font-bold mb-1 tracking-wider ${isDark ? 'text-rose-400' : 'text-rose-600'}`}>Pain Points</h4>
            <p className={`text-sm font-medium ${isDark ? 'text-surface-300' : 'text-surface-700'}`}>{client.ai_pain_points}</p>
          </div>
        )}
        {!client.interested_features && !client.ai_features_used && !client.ai_pain_points && (
          <p id="co-no-insights" className={`text-sm italic font-medium ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>No insights available yet.</p>
        )}
      </div>
    </motion.div>
  );
}
