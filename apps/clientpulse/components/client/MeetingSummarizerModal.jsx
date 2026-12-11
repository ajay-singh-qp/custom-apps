'use client';
import { useState } from 'react';
import { api } from '../../api/client';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { useTheme } from '../../hooks/useTheme';
import { Sparkles, AlertCircle } from 'lucide-react';

export function MeetingSummarizerModal({ isOpen, onClose, client, onSuccess }) {
  const { isDark } = useTheme();
  const [transcript, setTranscript] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async () => {
    if (!transcript.trim()) return;
    
    setLoading(true);
    setError('');
    
    try {
      await api.post(`/clients/${client.id}/meeting-notes`, { transcript });
      setTranscript('');
      if (onSuccess) onSuccess();
      onClose();
    } catch (err) {
      setError(err.message || 'An unexpected error occurred while summarizing the meeting.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Summarize Meeting Transcript" maxWidth="max-w-2xl">
      <div className="space-y-4">
        {error && (
          <div className={`p-4 rounded-xl flex gap-3 text-sm border ${isDark ? 'bg-danger/10 text-danger border-danger/20' : 'bg-red-50 text-red-600 border-red-100'}`}>
            <AlertCircle className="w-5 h-5 flex-shrink-0" />
            <p>{error}</p>
          </div>
        )}
        
        <p className={`text-sm ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
          Paste your raw meeting transcript (Zoom, Teams, etc.) below. The AI will automatically extract a summary, log it as an internal note, and determine the next action and due date for this client.
        </p>
        
        <textarea
          value={transcript}
          onChange={(e) => setTranscript(e.target.value)}
          placeholder="Paste meeting transcript here..."
          className={`w-full h-64 p-4 rounded-xl border focus:ring-2 focus:outline-none transition-colors ${
            isDark 
              ? 'bg-surface-900 border-surface-700 text-surface-200 focus:ring-primary-500/50 focus:border-primary-500' 
              : 'bg-white border-surface-200 text-surface-900 focus:ring-primary-500/20 focus:border-primary-500'
          }`}
          disabled={loading}
        />
        
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" onClick={onClose} disabled={loading}>
            Cancel
          </Button>
          <Button 
            onClick={handleSubmit} 
            disabled={!transcript.trim() || loading}
            icon={Sparkles}
          >
            {loading ? 'Analyzing...' : 'Summarize & Log'}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
