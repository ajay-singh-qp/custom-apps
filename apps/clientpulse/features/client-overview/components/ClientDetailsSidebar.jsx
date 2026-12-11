'use client';
import { formatDate, getPastExpiryInfo } from '@/utils/formatters';
import React from 'react';
import { motion } from 'motion/react';
import { FileText, Building2, User, DollarSign, Calendar, ShieldCheck, MapPin, Edit3, AlertTriangle } from 'lucide-react';

export function ClientDetailsSidebar({ client, amName, csmName, isDark, glassCardClass, onEditProfile }) {
  const { isPastExpiry, daysPast, formattedDate: pastExpiryLabel } = getPastExpiryInfo(client);
  return (
    <motion.div 
      id="co-client-details-card"
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1], delay: 0.05 }}
      className={`client-details-sidebar p-6 flex flex-col rounded-2xl h-full border ${glassCardClass}`}
    >
      <div className="flex justify-between items-center mb-5 pb-3 border-b border-surface-200/60 dark:border-surface-800">
        <h3 id="co-client-details-title" className={`text-xs font-bold uppercase tracking-wider flex items-center gap-2 ${isDark ? 'text-surface-300' : 'text-surface-700'}`}>
          <FileText className="w-4 h-4 text-primary-400" />
          Client Details
        </h3>
        {onEditProfile && (
          <button 
            id="co-client-details-edit-btn"
            onClick={onEditProfile}
            className={`text-xs px-3 py-1 rounded-lg font-semibold transition-all border flex items-center gap-1.5 cursor-pointer shadow-sm ${
              isDark 
                ? 'bg-surface-800 border-surface-700 text-surface-200 hover:bg-surface-700 hover:text-white hover:border-primary-500/50' 
                : 'bg-white border-surface-200 text-surface-700 hover:bg-surface-50 hover:text-primary-600 hover:border-primary-300'
            }`}
            title="Edit Client Profile Fields"
          >
            <Edit3 className="w-3.5 h-3.5 text-primary-400" />
            <span>Edit Profile</span>
          </button>
        )}
      </div>

      <div id="co-client-details-list" className={`flex flex-col gap-2 text-sm ${isDark ? 'text-surface-200' : 'text-surface-800'} flex-1 overflow-auto custom-scrollbar`}>
        <div 
          onClick={onEditProfile}
          className={`flex items-center justify-between p-2 rounded-xl transition-all cursor-pointer border border-transparent hover:border-surface-700/40 ${isDark ? 'hover:bg-surface-800/40' : 'hover:bg-surface-50'} text-xs`}
          title="Click to edit"
        >
          <span className={`font-medium ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>Account Manager</span>
          <span className="font-semibold">{amName || 'Unassigned'}</span>
        </div>
        
        <div 
          onClick={onEditProfile}
          className={`flex items-center justify-between p-2 rounded-xl transition-all cursor-pointer border border-transparent hover:border-surface-700/40 ${isDark ? 'hover:bg-surface-800/40' : 'hover:bg-surface-50'} text-xs`}
          title="Click to edit"
        >
          <span className={`font-medium ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>Customer Success Manager</span>
          <span className="font-semibold">{csmName || 'Unassigned'}</span>
        </div>

        {client.contract_value > 0 && (
          <div 
            onClick={onEditProfile}
            className={`flex items-center justify-between p-2 rounded-xl transition-all cursor-pointer border border-transparent hover:border-surface-700/40 ${isDark ? 'hover:bg-surface-800/40' : 'hover:bg-surface-50'} text-xs`}
            title="Click to edit"
          >
            <span className={`font-medium ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>Account Value</span>
            <span className="font-bold text-emerald-500">${client.contract_value.toLocaleString()}</span>
          </div>
        )}
        
        {client.contract_start && (
          <div 
            onClick={onEditProfile}
            className={`flex items-center justify-between p-2 rounded-xl transition-all cursor-pointer border border-transparent hover:border-surface-700/40 ${isDark ? 'hover:bg-surface-800/40' : 'hover:bg-surface-50'} text-xs`}
            title="Click to edit"
          >
            <span className={`font-medium ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>License Start Date</span>
            <span className="font-semibold font-mono text-[11px]">{formatDate(client.contract_start)}</span>
          </div>
        )}

        {client.renewal_date && (
          <div className="space-y-1.5">
            <div 
              onClick={onEditProfile}
              className={`flex items-center justify-between p-2 rounded-xl transition-all cursor-pointer border ${
                isPastExpiry
                  ? 'border-rose-500/40 bg-rose-500/10 hover:border-rose-500/70'
                  : `border-transparent hover:border-surface-700/40 ${isDark ? 'hover:bg-surface-800/40' : 'hover:bg-surface-50'}`
              } text-xs`}
              title="Click to edit"
            >
              <span className={`font-medium flex items-center gap-1.5 ${isPastExpiry ? 'text-rose-400' : (isDark ? 'text-surface-400' : 'text-surface-500')}`}>
                {isPastExpiry && <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />}
                License Expiry
              </span>
              <span className={`font-semibold font-mono text-[11px] ${isPastExpiry ? 'text-rose-400' : ''}`}>
                {formatDate(client.renewal_date)}
                {isPastExpiry ? ` (${daysPast}d past)` : ''}
              </span>
            </div>
            {isPastExpiry && (
              <div
                onClick={onEditProfile}
                className={`p-2.5 rounded-xl border text-[11px] leading-relaxed cursor-pointer transition-colors ${
                  isDark
                    ? 'bg-rose-500/10 border-rose-500/30 text-rose-200 hover:bg-rose-500/15'
                    : 'bg-rose-50 border-rose-200 text-rose-700 hover:bg-rose-100/70'
                }`}
              >
                <span className="font-bold">Past expiry warning:</span> {pastExpiryLabel} is in the past — either this account has churned, or the renewed expiry date is missing.
              </div>
            )}
          </div>
        )}

        {client.license_type && (
          <div 
            onClick={onEditProfile}
            className={`flex items-center justify-between p-2 rounded-xl transition-all cursor-pointer border border-transparent hover:border-surface-700/40 ${isDark ? 'hover:bg-surface-800/40' : 'hover:bg-surface-50'} text-xs`}
            title="Click to edit"
          >
            <span className={`font-medium ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>License Type</span>
            <span className="font-semibold px-2 py-0.5 rounded text-[11px] bg-amber-500/10 text-amber-400 border border-amber-500/20">
              {client.license_type?.includes('Team Edition') ? 'Team Edition' : client.license_type}
            </span>
          </div>
        )}

        <div 
          onClick={onEditProfile}
          className={`flex items-center justify-between p-2 rounded-xl transition-all cursor-pointer border border-transparent hover:border-surface-700/40 ${isDark ? 'hover:bg-surface-800/40' : 'hover:bg-surface-50'} text-xs`}
          title="Click to edit"
        >
          <span className={`font-medium ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>Expected Cadence</span>
          <span className="font-semibold px-2 py-0.5 rounded text-[11px] bg-primary-500/10 text-primary-400 border border-primary-500/20">
            {client.usage_cadence || 'Quarterly'}
          </span>
        </div>

        {client.industry && client.industry !== 'Unknown' && (
          <div 
            onClick={onEditProfile}
            className={`flex items-center justify-between p-2 rounded-xl transition-all cursor-pointer border border-transparent hover:border-surface-700/40 ${isDark ? 'hover:bg-surface-800/40' : 'hover:bg-surface-50'} text-xs`}
            title="Click to edit"
          >
            <span className={`font-medium ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>Industry</span>
            <span className="font-semibold">{client.industry}</span>
          </div>
        )}

        {client.region && (
          <div 
            onClick={onEditProfile}
            className={`flex items-center justify-between p-2 rounded-xl transition-all cursor-pointer border border-transparent hover:border-surface-700/40 ${isDark ? 'hover:bg-surface-800/40' : 'hover:bg-surface-50'} text-xs`}
            title="Click to edit"
          >
            <span className={`font-medium ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>Region</span>
            <span className="font-semibold">{client.region}</span>
          </div>
        )}
      </div>
    </motion.div>
  );
}
