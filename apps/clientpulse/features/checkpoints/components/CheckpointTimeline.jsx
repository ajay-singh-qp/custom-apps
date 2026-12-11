'use client';
import { formatDate } from '@/utils/formatters';
import React from 'react';
import { MapPin, Target, Calendar, Presentation, Edit3, Trash2, ExternalLink, Video, CheckCircle2, Clock } from 'lucide-react';
import { useTheme } from '../../../context/ThemeContext';
import { CHECKPOINT_TYPES } from '../utils/constants';
import { getDisplayStatus } from '../utils/helpers';

export function CheckpointTimeline({
  client,
  displayCheckpoints,
  showCsmAssigned,
  showContractStart,
  onEdit,
  onDelete,
  onToggle
}) {
  const { isDark } = useTheme();

  if (displayCheckpoints.length === 0 && !showCsmAssigned && !showContractStart) {
    return (
      <div id="checkpoints-empty-state" className={`flex flex-col items-center justify-center p-12 rounded-2xl border text-center ${
        isDark ? 'bg-surface-900/40 border-surface-800' : 'bg-white border-surface-200'
      }`}>
        <div className={`p-4 rounded-2xl mb-3 ${isDark ? 'bg-surface-800 text-surface-400' : 'bg-surface-100 text-surface-500'}`}>
          <MapPin className="w-8 h-8" />
        </div>
        <h4 className="font-bold text-base mb-1">No Journey Milestones Found</h4>
        <p className={`text-xs max-w-sm ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
          Track major moments, kickoff sessions, QBR reviews, and contractual check-ins along this client's journey.
        </p>
      </div>
    );
  }

  return (
    <div id="checkpoints-timeline" className="relative max-w-4xl mx-auto pl-8 sm:pl-0 mt-6 pb-6">
      
      {/* Central Road Line */}
      <div id="checkpoints-timeline-line" className={`absolute top-0 bottom-0 left-8 sm:left-1/2 w-1 -ml-[2px] rounded-full ${
        isDark ? 'bg-gradient-to-b from-primary-500 via-teal-500 to-surface-800 shadow-[0_0_15px_rgba(139,92,246,0.15)]' : 'bg-gradient-to-b from-primary-400 via-teal-400 to-surface-200'
      }`} />

      {/* CSM Assigned Point */}
      {showCsmAssigned && (
        <div id="checkpoints-csm-assigned" className="relative flex items-center mb-10 sm:w-full group justify-start sm:text-right">
          <div className={`absolute left-8 sm:left-1/2 -translate-x-1/2 z-10 flex items-center justify-center rounded-full border-4 ${
            isDark ? 'border-surface-950 bg-primary-950 text-primary-400' : 'border-surface-50 bg-white text-primary-600 shadow-sm border-primary-100'
          } w-10 h-10`}>
            <MapPin className="w-4 h-4" />
          </div>
          <div className={`hidden sm:block absolute top-1/2 -translate-y-1/2 h-[2px] w-24 ${isDark ? 'bg-surface-800' : 'bg-surface-200'} right-1/2 mr-5`} />
          <div className="relative w-full sm:w-[calc(50%-4rem)] pl-16 sm:pl-0">
            <div className={`p-4 rounded-2xl border transition-all duration-300 w-full shadow-sm ${
              isDark ? 'bg-surface-900/80 border-surface-800 hover:border-surface-700' : 'bg-white border-surface-200 hover:shadow-md'
            }`}>
              <div className="flex flex-col sm:items-end">
                <span className={`text-[11px] font-bold uppercase tracking-wider mb-1 ${isDark ? 'text-primary-400' : 'text-primary-600'}`}>System • Assignment</span>
                <h4 className={`font-bold text-base mb-1.5 ${isDark ? 'text-white' : 'text-surface-900'}`}>CSM Assigned</h4>
                <div className={`flex items-center gap-1.5 text-xs ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                  <Calendar className="w-3.5 h-3.5" />
                  {formatDate(client.csm_assigned_at)}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Contract Start Point */}
      {showContractStart && (
        <div id="checkpoints-contract-start" className="relative flex items-center mb-10 sm:w-full group justify-end sm:text-left">
          <div className={`absolute left-8 sm:left-1/2 -translate-x-1/2 z-10 flex items-center justify-center rounded-full border-4 ${
            isDark ? 'border-surface-950 bg-teal-950 text-teal-400' : 'border-surface-50 bg-white text-teal-600 shadow-sm border-teal-100'
          } w-10 h-10`}>
            <Target className="w-4 h-4" />
          </div>
          <div className={`hidden sm:block absolute top-1/2 -translate-y-1/2 h-[2px] w-24 ${isDark ? 'bg-surface-800' : 'bg-surface-200'} left-1/2 ml-5`} />
          <div className="relative w-full sm:w-[calc(50%-4rem)] pl-16 sm:pl-8 sm:pr-0">
            <div className={`p-4 rounded-2xl border transition-all duration-300 w-full shadow-sm ${
              isDark ? 'bg-surface-900/80 border-surface-800 hover:border-surface-700' : 'bg-white border-surface-200 hover:shadow-md'
            }`}>
              <div className="flex flex-col sm:items-start">
                <span className={`text-[11px] font-bold uppercase tracking-wider mb-1 ${isDark ? 'text-teal-400' : 'text-teal-600'}`}>System • Milestone</span>
                <h4 className={`font-bold text-base mb-1.5 ${isDark ? 'text-white' : 'text-surface-900'}`}>License Contract Activated</h4>
                <div className={`flex items-center gap-1.5 text-xs ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                  <Calendar className="w-3.5 h-3.5" />
                  {formatDate(client.contract_start)}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Checkpoints mapping */}
      {displayCheckpoints.map((cp, idx) => {
        const isMajor = cp.is_major_milestone;
        const typeInfo = cp.is_virtual ? { icon: cp.icon } : (CHECKPOINT_TYPES.find(t => t.value === cp.type) || CHECKPOINT_TYPES[0]);
        const Icon = typeInfo.icon || Target;
        
        const displayStatus = getDisplayStatus(cp, client);
        const sideClass = idx % 2 === 0 ? 'sm:justify-start sm:text-right' : 'sm:justify-end sm:text-left';
        
        let iconClass = '';
        if (displayStatus === 'Completed') {
          iconClass = isMajor ? 'bg-primary-600 text-white shadow-lg shadow-primary-500/30' : 'bg-teal-500 text-white shadow-md shadow-teal-500/20';
        } else if (displayStatus === 'Missed' || displayStatus === 'Churned') {
          iconClass = 'bg-rose-500 text-white shadow-md shadow-rose-500/20';
        } else {
          iconClass = isDark ? (isMajor ? 'bg-surface-800 text-primary-400 border border-primary-500/30' : 'bg-surface-800 text-teal-400 border border-teal-500/30') : (isMajor ? 'bg-white text-primary-600 border border-primary-200 shadow-sm' : 'bg-white text-teal-600 border border-teal-200 shadow-sm');
        }
        
        let textClass = displayStatus === 'Completed' ? 'text-emerald-500' : (displayStatus === 'Missed' || displayStatus === 'Churned') ? 'text-rose-500' : (isDark ? 'text-primary-400' : 'text-primary-600');
        
        return (
          <div key={cp.id} id={`checkpoint-node-${cp.id}`} className={`relative flex items-center mb-10 sm:w-full group ${sideClass}`}>
            
            {/* Center Node Icon */}
            <div className={`absolute left-8 sm:left-1/2 -translate-x-1/2 z-10 flex items-center justify-center rounded-full border-4 ${
              isDark ? 'border-surface-950' : 'border-surface-50'
            } ${isMajor ? 'w-11 h-11' : 'w-9 h-9'} ${iconClass}`}>
              <Icon className={isMajor ? 'w-4 h-4' : 'w-3.5 h-3.5'} />
            </div>

            {/* Connecting line to card */}
            <div className={`hidden sm:block absolute top-1/2 -translate-y-1/2 h-[2px] w-24 ${
              isDark ? 'bg-surface-800' : 'bg-surface-200'
            } ${idx % 2 === 0 ? 'right-1/2 mr-4' : 'left-1/2 ml-4'}`} />

            {/* Card Content */}
            <div className={`relative w-full sm:w-[calc(50%-4rem)] pl-16 sm:pl-0 ${idx % 2 === 0 ? 'sm:pr-0' : 'sm:pl-8'}`}>
              <div className={`p-4 rounded-2xl border transition-all duration-300 w-full shadow-sm ${
                isDark 
                  ? 'bg-surface-900/80 border-surface-800 hover:border-primary-500/40 hover:bg-surface-900' 
                  : 'bg-white border-surface-200 hover:border-primary-300 hover:shadow-md'
              }`}>
                
                {/* Header row */}
                <div className="flex justify-between items-start mb-2">
                  <div className="flex flex-col">
                    <span className={`text-[10px] font-bold uppercase tracking-wider mb-1 ${textClass}`}>
                      {cp.type} • {displayStatus}
                    </span>
                    <h4 className={`font-bold text-base ${isDark ? 'text-white' : 'text-surface-900'}`}>
                      {cp.name}
                    </h4>
                  </div>

                  {(!cp.is_virtual || cp.is_editable_slot) && (
                    <div className="flex items-center gap-1 opacity-80 group-hover:opacity-100 transition-opacity">
                      <button 
                        id={`checkpoint-edit-${cp.id}`} 
                        onClick={() => onEdit(cp)} 
                        className={`p-1.5 rounded-lg transition-colors cursor-pointer ${isDark ? 'hover:bg-surface-800 text-surface-400 hover:text-surface-200' : 'hover:bg-surface-100 text-surface-500 hover:text-surface-700'}`}
                        title={cp.is_editable_slot ? 'Log / Edit QBR' : 'Edit Milestone'}
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      {!cp.is_virtual && (
                        <button 
                          id={`checkpoint-delete-${cp.id}`} 
                          onClick={() => onDelete(cp.id)} 
                          className={`p-1.5 rounded-lg transition-colors cursor-pointer ${isDark ? 'hover:bg-rose-900/30 text-surface-400 hover:text-rose-400' : 'hover:bg-rose-50 text-surface-500 hover:text-rose-600'}`}
                          title="Delete Milestone"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Date */}
                {cp.date && (
                  <div className={`flex items-center gap-1.5 text-xs mb-2.5 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                    <Calendar className="w-3.5 h-3.5 text-primary-500" />
                    {cp.type === 'QBR' ? (
                      <span className="font-medium">Deadline: {formatDate(cp.date)}</span>
                    ) : (
                      <span>{formatDate(cp.date)}</span>
                    )}
                  </div>
                )}

                {/* Deck shared badge */}
                {cp.type === 'QBR' && Boolean(cp.deck_shared) && (
                  <div className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2 py-0.5 rounded-md mb-2.5 ${
                    isDark ? 'bg-purple-900/30 text-purple-400 border border-purple-800/50' : 'bg-purple-50 text-purple-700 border border-purple-200'
                  }`}>
                    <Presentation className="w-3 h-3" />
                    Deck Shared with Client
                  </div>
                )}

                {/* Description */}
                {cp.description && (
                  <p className={`text-xs whitespace-pre-wrap line-clamp-3 mb-2.5 ${isDark ? 'text-surface-300' : 'text-surface-600'}`}>
                    {cp.description}
                  </p>
                )}

                {/* Meeting Link Pill */}
                {cp.meeting_link && (
                  <div className="pt-2 border-t border-surface-200 dark:border-surface-800 flex items-center justify-between gap-2">
                    <a 
                      href={cp.meeting_link.startsWith('http') ? cp.meeting_link : `https://${cp.meeting_link}`} 
                      target="_blank" 
                      rel="noopener noreferrer" 
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${
                        isDark 
                          ? 'bg-primary-900/40 text-primary-300 hover:bg-primary-800/50 border border-primary-700/50' 
                          : 'bg-primary-50 text-primary-700 hover:bg-primary-100 border border-primary-200'
                      }`}
                    >
                      <Video className="w-3.5 h-3.5" />
                      <span>Join Call</span>
                      <ExternalLink className="w-3 h-3 opacity-70" />
                    </a>

                    <span className="text-[10px] text-surface-400 font-mono truncate max-w-[140px]">
                      {cp.meeting_link.replace(/^https?:\/\//, '')}
                    </span>
                  </div>
                )}

                {/* Milestone Direct Action Controls */}
                {!cp.is_virtual && (
                  <div className="mt-3 pt-2.5 border-t border-surface-200 dark:border-surface-800 flex items-center justify-between gap-2 flex-wrap">
                    {displayStatus === 'Completed' ? (
                      <button
                        id={`checkpoint_toggle_completed_${cp.id}`}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (onToggle) onToggle(cp, 'Scheduled');
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/25 transition-all cursor-pointer shadow-sm"
                        title="Click to reopen milestone if needed"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Completed ✓</span>
                      </button>
                    ) : (
                      <button
                        id={`checkpoint_mark_done_btn_${cp.id}`}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (onToggle) onToggle(cp, 'Completed');
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white transition-all cursor-pointer shadow-md shadow-emerald-600/25 active:scale-95"
                        title="Click to mark this checkpoint/meeting as Completed"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Mark as Completed</span>
                      </button>
                    )}

                    <div className="flex items-center gap-1.5 ml-auto">
                      <button
                        id={`checkpoint_edit_btn_${cp.id}`}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onEdit(cp);
                        }}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                          isDark ? 'bg-surface-800 border-surface-700 text-surface-300 hover:text-white hover:bg-surface-700' : 'bg-surface-100 border-surface-200 text-surface-700 hover:bg-surface-200'
                        }`}
                        title="Edit checkpoint details, date, or meeting notes"
                      >
                        <Edit3 className="w-3 h-3" />
                        <span>Edit Details</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
