'use client';
import { useState, useEffect } from 'react';
import { api } from '../../api/client';
import { Button } from '../ui/Button';
import { useTheme } from '../../hooks/useTheme';
import { Plus, Trash2, RefreshCw, ExternalLink, Tag, Calendar, Sparkles } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Input } from '../ui/Input';
import { Select } from '../ui/Select';
import { useAlertModal } from '@/context/AlertModalContext';
import { formatDate } from '@/utils/formatters';

export function ProductUpdatesPage() {
  const { isDark } = useTheme();
  const { showConfirm, showAlert } = useAlertModal();
  const [updates, setUpdates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [form, setForm] = useState({ title: '', description: '', category: 'Feature' });

  useEffect(() => {
    loadUpdates();
  }, []);

  const loadUpdates = async () => {
    setLoading(true);
    try {
      const data = await api.get('/product-updates');
      setUpdates(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Failed to load updates', err);
      setUpdates([]);
    } finally {
      setLoading(false);
    }
  };

  const handleSyncQuestionPro = async () => {
    setSyncing(true);
    try {
      const result = await api.post('/product-updates/sync');
      await loadUpdates();
      if (showAlert) {
        showAlert({
          title: 'Product Updates Synced',
          message: `Successfully synchronized updates from QuestionPro (${result.newlyAdded || 0} newly added).`,
          variant: 'success'
        });
      }
    } catch (err) {
      console.error('Failed to sync updates:', err);
      if (showAlert) {
        showAlert({
          title: 'Sync Failed',
          message: err.message || 'Failed to sync updates from QuestionPro.',
          variant: 'error'
        });
      }
    } finally {
      setSyncing(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    try {
      await api.post('/product-updates', form);
      setIsModalOpen(false);
      setForm({ title: '', description: '', category: 'Feature' });
      loadUpdates();
    } catch (err) {
      console.error('Failed to create update', err);
    }
  };

  const handleDelete = async (updateId) => {
    const confirmed = await showConfirm({
      title: 'Delete Product Update',
      message: 'Are you sure you want to delete this product update?',
      confirmText: 'Delete',
      variant: 'error',
    });
    if (!confirmed) return;
    try {
      await api.delete(`/product-updates/${updateId}`);
      loadUpdates();
    } catch (err) {
      console.error('Failed to delete update', err);
    }
  };

  return (
    <div id="product-updates-page" className="product-updates-root p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
      {/* Header Container */}
      <div id="product-updates-header" className="product-updates-header flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 id="product-updates-title" className={`text-2xl font-bold tracking-tight ${isDark ? 'text-surface-50' : 'text-surface-900'}`}>
              Product Updates
            </h1>
            <a 
              id="product-updates-source-link"
              href="https://www.questionpro.com/updates/" 
              target="_blank" 
              rel="noopener noreferrer"
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border transition-all ${
                isDark 
                  ? 'bg-primary-950/40 border-primary-800/60 text-primary-300 hover:bg-primary-900/50 hover:text-white' 
                  : 'bg-primary-50 border-primary-200 text-primary-700 hover:bg-primary-100'
              }`}
            >
              <span>questionpro.com/updates</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
          <p id="product-updates-subtitle" className={`text-sm mt-1 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
            Official QuestionPro feature releases, enhancements, and AI tools dynamically integrated into client check-in drafts.
          </p>
        </div>

        <div id="product-updates-actions" className="flex items-center gap-2">
          <Button 
            id="product-updates-sync-btn"
            variant="outline" 
            size="sm" 
            icon={RefreshCw} 
            loading={syncing} 
            onClick={handleSyncQuestionPro}
          >
            {syncing ? 'Syncing...' : 'Sync from QuestionPro'}
          </Button>
          <Button 
            id="product-updates-add-btn"
            size="sm" 
            icon={Plus} 
            onClick={() => setIsModalOpen(true)}
          >
            Add Update
          </Button>
        </div>
      </div>

      {/* Main Updates Content Container */}
      <div id="product-updates-container" className={`rounded-2xl border shadow-sm transition-all overflow-hidden ${isDark ? 'bg-surface-900 border-surface-700/80' : 'bg-white border-surface-200'}`}>
        {loading ? (
          <div id="product-updates-loading" className="p-16 text-center text-surface-500 flex flex-col items-center justify-center space-y-3">
            <RefreshCw className="w-7 h-7 animate-spin text-primary-500" />
            <p className="text-sm font-medium">Loading product updates...</p>
          </div>
        ) : updates.length === 0 ? (
          <div id="product-updates-empty" className="p-16 text-center text-surface-500 space-y-4">
            <Sparkles className="w-10 h-10 mx-auto text-primary-400 opacity-60" />
            <p className="text-base font-semibold">No product updates cataloged yet.</p>
            <p className="text-xs max-w-sm mx-auto text-surface-400">Click &ldquo;Sync from QuestionPro&rdquo; to pull the latest releases from questionpro.com/updates.</p>
            <Button size="sm" onClick={handleSyncQuestionPro} icon={RefreshCw}>Sync Now</Button>
          </div>
        ) : (
          <div id="product-updates-list" className="divide-y divide-surface-200/60 dark:divide-surface-800">
            {updates.map(productUpdate => (
              <div 
                key={productUpdate.id} 
                id={`product-update-card-${productUpdate.id}`}
                className="product-update-card p-5 lg:p-6 flex flex-col md:flex-row md:items-start justify-between gap-4 hover:bg-surface-800/15 transition-all duration-150"
              >
                <div className="product-update-details space-y-2.5 flex-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                      productUpdate.category?.includes('BI') || productUpdate.category?.includes('TextAI') || productUpdate.category?.includes('Analytics') ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300' :
                      productUpdate.category?.includes('AI') ? 'bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300' :
                      productUpdate.category === 'Feature' ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300' :
                      productUpdate.category === 'Fix' ? 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300' :
                      'bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300'
                    }`}>
                      {productUpdate.category}
                    </span>

                    <h3 className={`text-base font-bold tracking-tight ${isDark ? 'text-surface-50' : 'text-surface-900'}`}>
                      {productUpdate.title}
                    </h3>

                    {productUpdate.release_date && (
                      <span className={`inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-0.5 rounded-md ${
                        isDark ? 'bg-surface-800/90 text-surface-300 border border-surface-700' : 'bg-surface-100 text-surface-600 border border-surface-200'
                      }`}>
                        <Calendar className="w-3.5 h-3.5 text-primary-400" />
                        {formatDate(productUpdate.release_date)}
                      </span>
                    )}
                  </div>

                  {productUpdate.description && (
                    <p className={`text-sm leading-relaxed ${isDark ? 'text-surface-300' : 'text-surface-600'}`}>
                      {productUpdate.description}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    {productUpdate.tags && (
                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                        <Tag className="w-3.5 h-3.5 opacity-50" />
                        {productUpdate.tags.split(',').map((tagItem, tagIdx) => (
                          <span 
                            key={tagIdx} 
                            className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                              isDark ? 'bg-surface-800/80 text-surface-400 border border-surface-700/60' : 'bg-surface-100 text-surface-600 border border-surface-200/80'
                            }`}
                          >
                            {tagItem.trim()}
                          </span>
                        ))}
                      </div>
                    )}

                    {productUpdate.source_url && (
                      <a 
                        href={productUpdate.source_url} 
                        target="_blank" 
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs text-primary-400 hover:text-primary-300 font-semibold transition-colors ml-auto"
                      >
                        Official Release Notes <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 self-end md:self-start pt-1">
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    icon={Trash2} 
                    onClick={() => handleDelete(productUpdate.id)} 
                    className="text-surface-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-900/20 transition-colors" 
                    title="Delete update"
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add Update Modal */}
      <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title="Add Product Update">
        <form onSubmit={handleSubmit} className="space-y-4">
          <Input 
            label="Title" 
            value={form.title} 
            onChange={e => setForm({...form, title: e.target.value})} 
            required 
            placeholder="e.g. New Advanced Analytics Dashboard"
          />
          <Select
            label="Category"
            value={form.category}
            onChange={e => setForm({...form, category: e.target.value})}
            options={[
              { value: 'AI & Automation', label: 'AI & Automation' },
              { value: 'BI', label: 'BI' },
              { value: 'BI · TextAI', label: 'BI · TextAI (Part of BI)' },
              { value: 'Feature', label: 'Feature' },
              { value: 'Core Platform', label: 'Core Platform' },
              { value: 'Analytics & BI', label: 'Analytics & BI' },
              { value: 'Customer Experience (CX)', label: 'Customer Experience (CX)' },
              { value: 'Quality & Compliance', label: 'Quality & Compliance' },
              { value: 'Improvement', label: 'Improvement' },
              { value: 'Fix', label: 'Fix' }
            ]}
          />
          <div>
            <label className={`block text-sm font-medium mb-1 ${isDark ? 'text-surface-300' : 'text-surface-700'}`}>
              Description (Optional)
            </label>
            <textarea
              value={form.description}
              onChange={e => setForm({...form, description: e.target.value})}
              className={`w-full p-2.5 border rounded-xl text-sm focus:ring-2 focus:ring-primary-500 transition-all ${
                isDark 
                  ? 'bg-surface-800 border-surface-700 text-surface-50 placeholder-surface-500' 
                  : 'bg-white border-surface-300 text-surface-900 placeholder-surface-400'
              }`}
              rows={3}
              placeholder="Brief details about what this means for clients..."
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setIsModalOpen(false)}>Cancel</Button>
            <Button type="submit">Add Update</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
