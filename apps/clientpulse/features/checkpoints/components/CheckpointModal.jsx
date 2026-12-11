'use client';
import React from 'react';
import { motion } from 'framer-motion';
import { X } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { useTheme } from '../../../context/ThemeContext';
import { CHECKPOINT_TYPES } from '../utils/constants';

export function CheckpointModal({ isOpen, onClose, formData, setFormData, onSave, isEditing, isNewClient = false, error }) {
  const { isDark } = useTheme();

  if (!isOpen) return null;

  return (
    <div id="checkpoint-modal-overlay" className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
      <motion.div 
        id="checkpoint-modal-content"
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className={`w-full max-w-lg rounded-xl shadow-xl overflow-hidden flex flex-col max-h-[90vh] ${
          isDark ? 'bg-surface-900 border border-surface-800' : 'bg-white border border-surface-200'
        }`}
      >
        <div id="checkpoint-modal-header" className={`flex items-center justify-between px-6 py-4 border-b ${isDark ? 'border-surface-800' : 'border-surface-200'}`}>
          <h3 className={`text-lg font-semibold ${isDark ? 'text-white' : 'text-surface-900'}`}>
            {isEditing ? 'Edit Checkpoint' : 'Add Checkpoint'}
          </h3>
          <button id="checkpoint-modal-close" onClick={onClose} className={isDark ? 'text-surface-400 hover:text-white' : 'text-surface-500 hover:text-surface-900'}>
            <X className="w-5 h-5" />
          </button>
        </div>

        <div id="checkpoint-modal-body" className="flex-1 overflow-y-auto p-6 space-y-4">
          {error && (
            <div className="p-3 rounded-lg bg-red-100 text-red-700 text-sm">
              {error}
            </div>
          )}
          <div className="grid grid-cols-2 gap-4">
            <div className="cp-form-group">
              <label className={`block text-sm font-medium mb-1.5 ${isDark ? 'text-surface-300' : 'text-surface-700'}`}>Type</label>
              <select
                id="checkpoint-type-select"
                value={formData.type}
                onChange={(e) => setFormData({...formData, type: e.target.value})}
                className={`w-full p-2.5 rounded-lg border ${isDark ? 'bg-surface-950 border-surface-800 text-white' : 'bg-white border-surface-300'}`}
              >
                {CHECKPOINT_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </div>
            <div className="cp-form-group">
              <label className={`block text-sm font-medium mb-1.5 ${isDark ? 'text-surface-300' : 'text-surface-700'}`}>Status</label>
              <select
                id="checkpoint-status-select"
                value={formData.status}
                onChange={(e) => setFormData({...formData, status: e.target.value})}
                className={`w-full p-2.5 rounded-lg border ${isDark ? 'bg-surface-950 border-surface-800 text-white' : 'bg-white border-surface-300'}`}
              >
                <option value="Pending">Pending</option>
                <option value="Scheduled">Scheduled</option>
                <option value="Completed">Completed</option>
                <option value="Skipped">Skipped</option>
              </select>
            </div>
          </div>

          {formData.type === 'QBR' && (
            <div className={`cp-form-group flex items-center gap-3 p-3 mt-2 rounded-lg border ${isDark ? 'border-surface-800 bg-surface-900/50' : 'border-surface-200 bg-surface-50/50'}`}>
              <input 
                type="checkbox" 
                id="deck_shared"
                checked={formData.deck_shared}
                onChange={(e) => setFormData({...formData, deck_shared: e.target.checked})}
                className="w-4 h-4 text-primary-600 rounded bg-surface-100 border-surface-300 focus:ring-primary-500 cursor-pointer"
              />
              <label htmlFor="deck_shared" className={`text-sm cursor-pointer select-none ${isDark ? 'text-surface-300' : 'text-surface-700'}`}>
                Client declined meeting; shared Deck instead
              </label>
            </div>
          )}

          <div className="cp-form-group">
            <label className={`block text-sm font-medium mb-1.5 ${isDark ? 'text-surface-300' : 'text-surface-700'}`}>Name</label>
            <input
              id="checkpoint-name-input"
              type="text"
              required
              value={formData.name}
              onChange={(e) => setFormData({...formData, name: e.target.value})}
              placeholder="e.g. QBR 1 or Intro Call"
              className={`w-full p-2.5 rounded-lg border ${isDark ? 'bg-surface-950 border-surface-800 text-white' : 'bg-white border-surface-300'}`}
            />
          </div>

          <div className="cp-form-group">
            <label className={`block text-sm font-medium mb-1.5 ${isDark ? 'text-surface-300' : 'text-surface-700'}`}>Date</label>
            <input
              id="checkpoint-date-input"
              type="date"
              value={formData.date}
              onChange={(e) => setFormData({...formData, date: e.target.value})}
              className={`w-full p-2.5 rounded-lg border ${isDark ? 'bg-surface-950 border-surface-800 text-white' : 'bg-white border-surface-300'}`}
            />
          </div>

          <div className="cp-form-group">
            <label className={`block text-sm font-medium mb-1.5 ${isDark ? 'text-surface-300' : 'text-surface-700'}`}>Meeting Link</label>
            <input
              id="checkpoint-meeting-link-input"
              type="url"
              value={formData.meeting_link}
              onChange={(e) => setFormData({...formData, meeting_link: e.target.value})}
              placeholder="https://..."
              className={`w-full p-2.5 rounded-lg border ${isDark ? 'bg-surface-950 border-surface-800 text-white' : 'bg-white border-surface-300'}`}
            />
          </div>

          <div className="cp-form-group">
            <label className={`block text-sm font-medium mb-1.5 ${isDark ? 'text-surface-300' : 'text-surface-700'}`}>Description & Notes</label>
            <textarea
              id="checkpoint-description-input"
              rows={4}
              value={formData.description}
              onChange={(e) => setFormData({...formData, description: e.target.value})}
              placeholder="Agenda, summary, or AI notes..."
              className={`w-full p-2.5 rounded-lg border ${isDark ? 'bg-surface-950 border-surface-800 text-white' : 'bg-white border-surface-300'}`}
            />
          </div>

          <label
            className={`flex items-start gap-2.5 p-3 rounded-lg border ${
              isNewClient
                ? isDark ? 'border-surface-800 bg-surface-900/50 cursor-pointer' : 'border-surface-200 bg-surface-50/50 cursor-pointer'
                : isDark ? 'border-surface-800 bg-surface-900/30 opacity-65 cursor-not-allowed' : 'border-surface-200 bg-surface-50 opacity-65 cursor-not-allowed'
            }`}
          >
            <input
              type="checkbox"
              id="checkpoint-include-in-score"
              disabled={!isNewClient}
              checked={isNewClient ? formData.include_in_score !== false : false}
              onChange={(e) => setFormData({ ...formData, include_in_score: e.target.checked })}
              className="mt-0.5 w-4 h-4 text-primary-600 rounded accent-primary-500 cursor-pointer disabled:cursor-not-allowed"
            />
            <div className="text-xs">
              <div className={`font-semibold ${isDark ? 'text-surface-200' : 'text-surface-800'}`}>
                Include in Health Score
              </div>
              <div className={isDark ? 'text-surface-400' : 'text-surface-500'}>
                {isNewClient
                  ? 'Counts toward balanced onboarding & engagement health score for this new account.'
                  : 'Score boost disabled for established accounts so historical health remains balanced.'}
              </div>
            </div>
          </label>
        </div>

        <div id="checkpoint-modal-footer" className={`p-6 border-t flex justify-end gap-3 ${isDark ? 'border-surface-800 bg-surface-900' : 'border-surface-200 bg-surface-50'}`}>
          <Button id="checkpoint-modal-cancel" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button id="checkpoint-modal-save" variant="primary" onClick={onSave}>Save Checkpoint</Button>
        </div>
      </motion.div>
    </div>
  );
}
