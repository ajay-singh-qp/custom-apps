'use client';
import { formatDate } from '@/utils/formatters';
import React, { useState, useEffect } from 'react';
import { Button } from '../ui/Button';
import { Badge } from '../ui/Badge';
import { Modal } from '../ui/Modal';
import { Input } from '../ui/Input';
import { Select } from '../ui/Select';
import { useAlertModal } from '@/context/AlertModalContext';
import { useTheme } from '../../hooks/useTheme';
import { api } from '../../api/client';
import { Plus, Edit2, Trash2, Calendar, User, Info, Layers, Users, DollarSign } from 'lucide-react';

const ADDON_OPTIONS = [
  'BI',
  'WhiteLabel App',
  'Credits',
  'VideoAI',
  'ListenAI',
  'Response Limit',
  'Email Limit',
  'SSO',
  'Other (Please specify)'
];

export function DealsTab({ clientId, onUpdate }) {
  const { isDark } = useTheme();
  const { showConfirm, showAlert } = useAlertModal();
  
  const [deals, setDeals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  
  const [filter, setFilter] = useState('All');
  
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingDeal, setEditingDeal] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  
  const [formData, setFormData] = useState({
    deal_type: 'Project',
    project_type: 'Services',
    addon_type: 'BI',
    name: '',
    description: '',
    number_of_respondents: '',
    amount: '',
    outcome: 'Won',
    reason: '',
    owner: ''
  });

  const fetchDeals = async () => {
    try {
      setLoading(true);
      const data = await api.get(`/clients/${clientId}/deals`);
      setDeals(data || []);
    } catch (err) {
      setError(err.message || 'Failed to load projects/add-ons');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDeals();
  }, [clientId]);

  const handleOpenModal = (deal = null) => {
    if (deal) {
      setEditingDeal(deal);
      setFormData({
        deal_type: deal.deal_type || 'Project',
        project_type: deal.project_type || 'Services',
        addon_type: deal.addon_type || 'BI',
        name: deal.name || '',
        description: deal.description || '',
        number_of_respondents: deal.number_of_respondents || '',
        amount: deal.amount || '',
        outcome: deal.outcome || 'Won',
        reason: deal.reason || '',
        owner: deal.owner || '',
        start_date: deal.start_date || '',
        delivery_date: deal.delivery_date || ''
      });
    } else {
      setEditingDeal(null);
      setFormData({
        deal_type: 'Project',
        project_type: 'Services',
        addon_type: 'BI',
        name: '',
        description: '',
        number_of_respondents: '',
        amount: '',
        outcome: 'Won',
        reason: '',
        owner: '',
        start_date: '',
        delivery_date: ''
      });
    }
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setEditingDeal(null);
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      setIsSubmitting(true);
      
      // Data preparation
      const payload = { ...formData };
      payload.amount = payload.amount ? Number(payload.amount) : 0;
      
      // Only send relevant fields based on type
      if (payload.deal_type === 'Project') {
        payload.addon_type = null;
        if (payload.project_type === 'Audience') {
           if (!payload.name) payload.name = 'Audience Project';
           payload.start_date = null;
           payload.delivery_date = null;
        } else {
           payload.number_of_respondents = null;
           if (payload.project_type !== 'Services') {
               payload.start_date = null;
               payload.delivery_date = null;
           }
        }
      } else if (payload.deal_type === 'Add-On') {
        payload.project_type = null;
        payload.number_of_respondents = null;
        payload.start_date = null;
        payload.delivery_date = null;
        if (payload.addon_type !== 'Other (Please specify)') {
           payload.name = payload.addon_type;
        } else if (!payload.name) {
           payload.name = 'Custom Add-On';
        }
      } else if (payload.deal_type === 'Opportunity') {
        payload.project_type = null;
        payload.addon_type = null;
        payload.number_of_respondents = null;
        payload.start_date = null;
        payload.delivery_date = null;
        payload.amount = null; // Remove amount for opportunity
      }
      
      // Convert empty strings to null for dates
      if (!payload.start_date) payload.start_date = null;
      if (!payload.delivery_date) payload.delivery_date = null;

      if (editingDeal) {
        await api.put(`/deals/${editingDeal.id}`, payload);
      } else {
        await api.post(`/clients/${clientId}/deals`, payload);
      }
      
      await fetchDeals();
      if (onUpdate) onUpdate();
      handleCloseModal();
    } catch (err) {
      console.error('Failed to save project/add-on:', err);
      alert(err.message || 'Failed to save');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (dealId) => {
    const confirmed = await showConfirm({ title: 'Delete Item', message: 'Are you sure you want to delete this project/add-on?', confirmText: 'Delete', variant: 'error' });
    if (confirmed) {
      try {
        await api.delete(`/deals/${dealId}`);
        await fetchDeals();
        if (onUpdate) onUpdate();
      } catch (err) {
        console.error('Failed to delete project/add-on:', err);
        alert(err.message || 'Failed to delete');
      }
    }
  };

  const filteredDeals = deals.filter(deal => {
    if (filter === 'All') return true;
    return deal.outcome === filter;
  });

  const getBadgeVariant = (outcome) => {
    if (outcome === 'Won') return 'emerald';
    if (outcome === 'Lost') return 'rose';
    if (outcome === 'In Pipeline') return 'amber';
    if (outcome === 'Pitched') return 'violet';
    return 'slate';
  };

  const getBorderColor = (outcome) => {
    if (outcome === 'Won') return isDark ? 'border-emerald-500/30' : 'border-emerald-200';
    if (outcome === 'Lost') return isDark ? 'border-red-500/30' : 'border-red-200';
    if (outcome === 'In Pipeline') return isDark ? 'border-amber-500/30' : 'border-amber-200';
    if (outcome === 'Pitched') return isDark ? 'border-purple-500/30' : 'border-purple-200';
    return isDark ? 'border-blue-500/30' : 'border-blue-200';
  };

  if (loading && deals.length === 0) {
    return (
      <div id="deals-tab-loading" className="flex justify-center items-center p-8">
        <div className={`animate-spin rounded-full h-8 w-8 border-b-2 ${isDark ? 'border-white' : 'border-blue-600'}`}></div>
      </div>
    );
  }

  if (error && deals.length === 0) {
    return (
      <div id="deals-tab-error" className="p-4 text-red-500 text-center">
        {error}
      </div>
    );
  }

  return (
    <div id="deals-tab-container" className="p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <h2 id="deals-title" className="text-xl font-semibold">Projects <span className="text-sm font-normal opacity-70 ml-1">/ Add-Ons</span></h2>
        <Button id="add-deal-btn" onClick={() => handleOpenModal()} className="flex items-center gap-2">
          <Plus size={16} />
          Add Project / Add-On
        </Button>
      </div>

      {/* Filter Bar */}
      <div id="deals-filter-bar" className="flex flex-wrap gap-2">
        {['All', 'Won', 'Lost', 'In Pipeline', 'Pitched'].map(f => (
          <button
            key={f}
            id={`deals-filter-${f.toLowerCase().replace(' ', '-')}`}
            onClick={() => setFilter(f)}
            className={`px-4 py-1.5 rounded-full text-sm font-medium transition-colors ${
              filter === f 
                ? (isDark ? 'bg-white text-gray-900' : 'bg-gray-900 text-white')
                : (isDark ? 'bg-surface-800 text-gray-300 hover:bg-surface-700' : 'bg-gray-100 text-gray-600 hover:bg-gray-200')
            }`}
          >
            {f}
          </button>
        ))}
      </div>

      {/* Grid */}
      {filteredDeals.length === 0 ? (
        <div id="deals-empty-state" className={`text-center p-8 rounded-lg ${isDark ? 'bg-surface-800/50' : 'bg-gray-50'}`}>
          <p className="text-gray-500">No projects / add-ons recorded yet.</p>
        </div>
      ) : (
        <div id="deals-grid" className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredDeals.map(deal => (
            <div 
              key={deal.id}
              id={`deal-card-${deal.id}`}
              className={`group relative p-5 rounded-lg border ${getBorderColor(deal.outcome)} ${
                isDark ? 'bg-surface-800/50 border-surface-700' : 'bg-white border-surface-200'
              } transition-all hover:shadow-md`}
            >
              <div className="flex justify-between items-start mb-2">
                <div className="pr-8">
                  <div className="flex items-center gap-2 mb-1">
                    {deal.deal_type === 'Project' ? (
                      <Badge variant="outline" className="text-[10px]"><Layers size={10} className="mr-1 inline"/> {deal.project_type || 'Project'}</Badge>
                    ) : (
                      <Badge variant="outline" className="text-[10px]"><Plus size={10} className="mr-1 inline"/> Add-On</Badge>
                    )}
                  </div>
                  <h3 className={`font-bold text-base ${isDark ? 'text-white' : 'text-gray-900'}`}>
                    {deal.deal_type === 'Project' && deal.project_type === 'Services' 
                      ? (deal.name || 'Services Project') 
                      : deal.name}
                  </h3>
                </div>
                <Badge color={getBadgeVariant(deal.outcome)}>{deal.outcome}</Badge>
              </div>
              
              {deal.amount > 0 && (
                <div className={`text-sm mt-2 mb-1 flex items-center gap-1.5 font-bold ${isDark ? 'text-emerald-400' : 'text-emerald-600'}`}>
                  <DollarSign size={14} /> {new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(deal.amount)}
                </div>
              )}
              
              {deal.deal_type === 'Project' && deal.project_type === 'Audience' && deal.number_of_respondents && (
                <div className={`text-sm mt-2 mb-3 flex items-center gap-1.5 font-medium ${isDark ? 'text-primary-400' : 'text-primary-600'}`}>
                  <Users size={14} /> {deal.number_of_respondents} Respondents
                </div>
              )}
              
              {deal.description && (
                <p className={`text-sm my-3 ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>
                  {deal.description}
                </p>
              )}
              
              <div className="space-y-2 mt-4 text-sm pt-3 border-t border-surface-200 dark:border-surface-700">
                {(deal.outcome === 'Won' || deal.outcome === 'Lost') && deal.reason && (
                  <div className="flex items-start gap-2">
                    <Info size={16} className={`mt-0.5 flex-shrink-0 ${isDark ? 'text-gray-500' : 'text-gray-400'}`} />
                    <div>
                      <span className={`font-medium ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>Reason: </span>
                      <span className={isDark ? 'text-gray-300' : 'text-gray-700'}>{deal.reason}</span>
                    </div>
                  </div>
                )}
                
                {deal.owner && (
                  <div className="flex items-center gap-2">
                    <User size={16} className={isDark ? 'text-gray-500' : 'text-gray-400'} />
                    <span className={`font-medium ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>Owner: </span>
                    <span className={isDark ? 'text-gray-300' : 'text-gray-700'}>{deal.owner}</span>
                  </div>
                )}
                
                {(deal.start_date || deal.delivery_date) && (
                  <div className="flex items-center gap-4 flex-wrap">
                    {deal.start_date && (
                      <div className="flex items-center gap-1.5">
                        <Calendar size={16} className={isDark ? 'text-gray-500' : 'text-gray-400'} />
                        <span className={`font-medium ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>Start: </span>
                        <span className={isDark ? 'text-gray-300' : 'text-gray-700'}>{formatDate(deal.start_date)}</span>
                      </div>
                    )}
                    {deal.delivery_date && (
                      <div className="flex items-center gap-1.5">
                        <Calendar size={16} className={isDark ? 'text-gray-500' : 'text-gray-400'} />
                        <span className={`font-medium ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>Delivery: </span>
                        <span className={isDark ? 'text-gray-300' : 'text-gray-700'}>{formatDate(deal.delivery_date)}</span>
                      </div>
                    )}
                  </div>
                )}
                
                {deal.created_at && (
                  <div className="flex items-center gap-2">
                    <Calendar size={16} className={isDark ? 'text-gray-500' : 'text-gray-400'} />
                    <span className={isDark ? 'text-gray-400' : 'text-gray-500'}>
                      {formatDate(deal.created_at)}
                    </span>
                  </div>
                )}
              </div>

              {/* Hover Actions */}
              <div className="absolute top-4 right-4 flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                <button 
                  id={`edit-deal-${deal.id}`}
                  onClick={() => handleOpenModal(deal)}
                  className={`p-1.5 rounded-md ${isDark ? 'bg-surface-700 hover:bg-surface-600' : 'bg-gray-100 hover:bg-gray-200'}`}
                  title="Edit Project / Add-On"
                >
                  <Edit2 size={14} />
                </button>
                <button 
                  id={`delete-deal-${deal.id}`}
                  onClick={() => handleDelete(deal.id)}
                  className={`p-1.5 rounded-md text-red-500 ${isDark ? 'bg-surface-700 hover:bg-surface-600' : 'bg-gray-100 hover:bg-gray-200'}`}
                  title="Delete Project / Add-On"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add/Edit Modal */}
      <Modal 
        isOpen={isModalOpen} 
        onClose={handleCloseModal}
        title={editingDeal ? "Edit Project / Add-On" : "Add Project / Add-On"}
      >
        <form id="deal-form" onSubmit={handleSubmit} className="space-y-4 pt-4">
          
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* TYPE SELECTION */}
            <div>
              <label className="block text-sm font-medium mb-1">Type *</label>
              <Select
                name="deal_type"
                value={formData.deal_type}
                onChange={handleInputChange}
                className="w-full"
                options={[
                  { value: 'Project', label: 'Project' },
                  { value: 'Add-On', label: 'Add-On' },
                  { value: 'Opportunity', label: 'Opportunity' }
                ]}
              />
            </div>

            {/* DYNAMIC SECONDARY DROPDOWN */}
            {formData.deal_type === 'Project' ? (
              <div>
                <label className="block text-sm font-medium mb-1">Project Type *</label>
                <Select
                  name="project_type"
                  value={formData.project_type}
                  onChange={handleInputChange}
                  className="w-full"
                  options={[
                    { value: 'Services', label: 'Services' },
                    { value: 'Audience', label: 'Audience' }
                  ]}
                />
              </div>
            ) : formData.deal_type === 'Add-On' ? (
              <div>
                <label className="block text-sm font-medium mb-1">Add-On Type *</label>
                <Select
                  name="addon_type"
                  value={formData.addon_type}
                  onChange={handleInputChange}
                  className="w-full"
                  options={ADDON_OPTIONS.map(opt => ({ value: opt, label: opt }))}
                />
              </div>
            ) : null}
          </div>

          {/* DYNAMIC FIELDS based on Type -> Project Type / Addon Type */}
          {((formData.deal_type === 'Project' && formData.project_type === 'Services') || formData.deal_type === 'Opportunity') && (
            <div>
              <label className="block text-sm font-medium mb-1">{formData.deal_type === 'Opportunity' ? 'Opportunity Name *' : 'Name of the Project *'}</label>
              <Input 
                name="name"
                value={formData.name}
                onChange={handleInputChange}
                required
                className="w-full"
                placeholder="e.g. Q3 Research Setup"
              />
            </div>
          )}

          {(formData.deal_type === 'Project' && formData.project_type === 'Audience') && (
            <div>
              <label className="block text-sm font-medium mb-1">Number of Respondents *</label>
              <Input 
                name="number_of_respondents"
                type="number"
                value={formData.number_of_respondents}
                onChange={handleInputChange}
                required
                className="w-full"
                placeholder="e.g. 500"
              />
            </div>
          )}

          {(formData.deal_type === 'Add-On' && formData.addon_type === 'Other (Please specify)') && (
            <div>
              <label className="block text-sm font-medium mb-1">Specify Add-On Name *</label>
              <Input 
                name="name"
                value={formData.name}
                onChange={handleInputChange}
                required
                className="w-full"
                placeholder="e.g. Custom Integration"
              />
            </div>
          )}

          {/* Description for Projects (both Services and Audience per flowchart) */}
          {(formData.deal_type === 'Project' || formData.deal_type === 'Opportunity') && (
            <div>
              <label className="block text-sm font-medium mb-1">Description</label>
              <textarea
                name="description"
                value={formData.description}
                onChange={handleInputChange}
                rows={3}
                className={`w-full p-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                  isDark 
                    ? 'bg-surface-900 border-surface-700 text-white placeholder-gray-500' 
                    : 'bg-white border-gray-300 text-gray-900 placeholder-gray-400'
                }`}
                placeholder="Brief description..."
              />
            </div>
          )}

          {/* Date Fields for Services */}
          {(formData.deal_type === 'Project' && formData.project_type === 'Services') && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium mb-1">Start Date</label>
                <Input
                  name="start_date"
                  type="date"
                  value={formData.start_date}
                  onChange={handleInputChange}
                  className="w-full"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Delivery Date</label>
                <Input
                  name="delivery_date"
                  type="date"
                  value={formData.delivery_date}
                  onChange={handleInputChange}
                  className="w-full"
                />
              </div>
            </div>
          )}

          {/* Common Fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {(formData.deal_type === 'Project' || formData.deal_type === 'Opportunity') && (
              <div>
                <label className="block text-sm font-medium mb-1">Owner</label>
                <Input
                  name="owner"
                  value={formData.owner}
                  onChange={handleInputChange}
                  className="w-full"
                  placeholder="e.g. Jane Doe"
                />
              </div>
            )}
            
            <div>
              <label className="block text-sm font-medium mb-1">Pricing Amount ($)</label>
              <Input
                name="amount"
                type="number"
                value={formData.amount}
                onChange={handleInputChange}
                className="w-full"
                placeholder="e.g. 5000"
              />
            </div>

            <div className={formData.deal_type !== 'Project' ? "col-span-2 sm:col-span-1" : ""}>
              <label className="block text-sm font-medium mb-1">Outcome</label>
              <Select
                name="outcome"
                value={formData.outcome}
                onChange={handleInputChange}
                className="w-full"
                options={[
                  { value: 'Won', label: 'Won' },
                  { value: 'Lost', label: 'Lost' },
                  { value: 'In Pipeline', label: 'In Pipeline' },
                  { value: 'Pitched', label: 'Pitched' }
                ]}
              />
            </div>
          </div>
          
          <div>
            <label className="block text-sm font-medium mb-1">Reason</label>
            <textarea
              name="reason"
              value={formData.reason}
              onChange={handleInputChange}
              rows={2}
              className={`w-full p-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                isDark 
                  ? 'bg-surface-900 border-surface-700 text-white placeholder-gray-500' 
                  : 'bg-white border-gray-300 text-gray-900 placeholder-gray-400'
              }`}
              placeholder={`Why was it ${formData.outcome.toLowerCase()}?`}
            />
          </div>
          
          <div className="flex justify-end gap-3 pt-4 border-t mt-6">
            <Button id="deal-cancel-btn" type="button" variant="secondary" onClick={handleCloseModal}>
              Cancel
            </Button>
            <Button id="deal-submit-btn" type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Saving...' : (editingDeal ? 'Update' : 'Add')}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
