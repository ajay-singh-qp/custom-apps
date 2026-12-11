'use client';
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { 
  Sliders, 
  Plus, 
  Trash2, 
  Edit3, 
  CheckCircle2, 
  XCircle, 
  Tag, 
  ShieldAlert, 
  Award, 
  FolderPlus,
  RefreshCw,
  Search
} from 'lucide-react';
import { useTheme } from '@/hooks/useTheme';
import { api } from '@/api/client';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { useAlertModal } from '@/context/AlertModalContext';

const PRESET_CATEGORIES = [
  { id: 'escalation_type', label: 'Escalation Types', icon: ShieldAlert, desc: 'Types of escalations available when logging or routing client risks' },
  { id: 'certification_category', label: 'Certification Categories', icon: Award, desc: 'Categories for CSM skills, certifications, and competencies' },
];

const COLOR_OPTIONS = [
  { id: 'blue', label: 'Blue', bg: 'bg-blue-500/20 text-blue-400 border-blue-500/30' },
  { id: 'emerald', label: 'Green', bg: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30' },
  { id: 'orange', label: 'Orange', bg: 'bg-orange-500/20 text-orange-400 border-orange-500/30' },
  { id: 'rose', label: 'Red / Rose', bg: 'bg-rose-500/20 text-rose-400 border-rose-500/30' },
  { id: 'purple', label: 'Purple', bg: 'bg-purple-500/20 text-purple-400 border-purple-500/30' },
  { id: 'amber', label: 'Amber', bg: 'bg-amber-500/20 text-amber-400 border-amber-500/30' },
  { id: 'teal', label: 'Teal', bg: 'bg-teal-500/20 text-teal-400 border-teal-500/30' },
  { id: 'indigo', label: 'Indigo', bg: 'bg-indigo-500/20 text-indigo-400 border-indigo-500/30' },
];

export function AdminTaxonomyManager() {
  const { isDark } = useTheme();
  const { showAlert, showConfirm } = useAlertModal();
  
  const [selectedCategory, setSelectedCategory] = useState('escalation_type');
  const [options, setOptions] = useState([]);
  const [allCategoryIds, setAllCategoryIds] = useState(() => PRESET_CATEGORIES.map(c => c.id));
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [search, setSearch] = useState('');
  const activeReqRef = useRef(0);
  
  // Modals
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingOption, setEditingOption] = useState(null);
  
  // Add Form State
  const [formData, setFormData] = useState({
    category: 'escalation_type',
    custom_category: '',
    label: '',
    value: '',
    description: '',
    color: 'blue',
    order_index: 0,
  });

  const fetchCategoryOptions = useCallback(async (cat) => {
    const reqId = ++activeReqRef.current;
    setLoading(true);
    setLoadError('');
    setOptions([]);
    try {
      const [catData, allData] = await Promise.all([
        api.get(`/admin/options?category=${encodeURIComponent(cat)}&active_only=false`),
        api.get('/admin/options?active_only=false').catch(() => null),
      ]);
      if (reqId !== activeReqRef.current) return;
      setOptions(Array.isArray(catData) ? catData : []);
      if (Array.isArray(allData)) {
        const merged = new Set(PRESET_CATEGORIES.map(c => c.id));
        for (const item of allData) {
          if (item?.category) merged.add(item.category);
        }
        setAllCategoryIds([...merged]);
      }
    } catch (err) {
      if (reqId !== activeReqRef.current) return;
      console.error('Failed to load system options:', err);
      setOptions([]);
      setLoadError(err?.message || 'Failed to load category options.');
    } finally {
      if (reqId === activeReqRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    fetchCategoryOptions(selectedCategory);
  }, [selectedCategory, fetchCategoryOptions]);

  const handleOpenAdd = () => {
    setFormData({
      category: selectedCategory,
      custom_category: '',
      label: '',
      value: '',
      description: '',
      color: 'blue',
      order_index: (options.length + 1) * 10,
    });
    setShowAddModal(true);
  };

  const handleSaveOption = async (e) => {
    e.preventDefault();
    const finalCategory = formData.category === '__custom__' ? formData.custom_category.trim() : formData.category;
    if (!finalCategory) {
      showAlert({ title: 'Validation Error', message: 'Category name is required', variant: 'warning' });
      return;
    }
    if (!formData.label.trim()) {
      showAlert({ title: 'Validation Error', message: 'Display Label is required', variant: 'warning' });
      return;
    }

    try {
      await api.post('/admin/options', {
        category: finalCategory,
        label: formData.label.trim(),
        value: formData.value.trim() || formData.label.trim(),
        description: formData.description.trim(),
        color: formData.color,
        order_index: parseInt(formData.order_index, 10) || 0,
      });

      setShowAddModal(false);
      showAlert({ title: 'Option Added', message: `Option "${formData.label.trim()}" successfully added!`, variant: 'success' });
      
      if (finalCategory !== selectedCategory) {
        setSelectedCategory(finalCategory);
      } else {
        fetchCategoryOptions(selectedCategory);
      }
    } catch (err) {
      showAlert({ title: 'Creation Failed', message: err.response?.data?.detail || err.message || 'Could not create option', variant: 'error' });
    }
  };

  const handleUpdateOption = async (e) => {
    e.preventDefault();
    if (!editingOption) return;

    try {
      await api.put(`/admin/options/${editingOption.id}`, {
        label: editingOption.label.trim(),
        value: editingOption.value.trim(),
        description: editingOption.description.trim(),
        color: editingOption.color,
        is_active: editingOption.is_active ? 1 : 0,
        order_index: parseInt(editingOption.order_index, 10) || 0,
      });

      setEditingOption(null);
      showAlert({ title: 'Updated', message: `Option "${editingOption.label}" updated successfully.`, variant: 'success' });
      fetchCategoryOptions(selectedCategory);
    } catch (err) {
      showAlert({ title: 'Update Failed', message: err.response?.data?.detail || err.message || 'Could not update option', variant: 'error' });
    }
  };

  const handleToggleActive = async (opt) => {
    const nextState = opt.is_active ? 0 : 1;
    try {
      await api.put(`/admin/options/${opt.id}`, {
        is_active: nextState,
      });
      // Optimistic update
      setOptions(prev => prev.map(o => o.id === opt.id ? { ...o, is_active: nextState } : o));
    } catch (err) {
      showAlert({ title: 'Error', message: 'Failed to toggle status', variant: 'error' });
      fetchCategoryOptions(selectedCategory);
    }
  };

  const handleDeleteOption = async (opt) => {
    const confirmed = await showConfirm({
      title: 'Delete Option',
      message: `Are you sure you want to permanently delete "${opt.label}"? Existing items referencing this label will remain unchanged.`,
      confirmText: 'Delete',
      variant: 'error',
    });

    if (!confirmed) return;

    try {
      await api.delete(`/admin/options/${opt.id}`);
      setOptions(prev => prev.filter(o => o.id !== opt.id));
      showAlert({ title: 'Deleted', message: `"${opt.label}" has been removed.`, variant: 'success' });
    } catch (err) {
      showAlert({ title: 'Delete Failed', message: err.response?.data?.detail || err.message || 'Could not delete option', variant: 'error' });
    }
  };

  const filteredOptions = options.filter(opt => {
    const q = search.toLowerCase();
    return (
      (opt.label || '').toLowerCase().includes(q) ||
      (opt.description || '').toLowerCase().includes(q) ||
      (opt.value || '').toLowerCase().includes(q)
    );
  });

  const activeCategoryObj = PRESET_CATEGORIES.find(c => c.id === selectedCategory) || {
    id: selectedCategory,
    label: selectedCategory.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase()),
    icon: Tag,
    desc: `Custom taxonomy options for ${selectedCategory}`
  };

  const IconComp = activeCategoryObj.icon;

  return (
    <div className="space-y-6">
      {/* Category Tabs & Filter Header */}
      <div className={`p-6 rounded-2xl border transition-all duration-300 ${
        isDark ? 'bg-surface-800/40 backdrop-blur-md border-white/5' : 'bg-white border-surface-200 shadow-sm'
      }`}>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-6 border-b border-surface-200 dark:border-white/5">
          <div className="flex items-center gap-3">
            <div className={`p-3 rounded-2xl ${isDark ? 'bg-primary-500/20 text-primary-400' : 'bg-primary-50 text-primary-600'}`}>
              <Sliders className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-xl font-bold tracking-tight">Taxonomy & System Options</h2>
              <p className={`text-xs mt-0.5 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                Full admin control over dropdown options, escalation categories, certification standards, and system tags.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              size="sm"
              icon={RefreshCw}
              onClick={() => fetchCategoryOptions(selectedCategory)}
              className="text-xs"
            >
              Refresh
            </Button>
            <Button
              variant="primary"
              size="sm"
              icon={Plus}
              onClick={handleOpenAdd}
              className="shadow-lg shadow-primary-500/20 hover:shadow-primary-500/40"
            >
              Add New Option
            </Button>
          </div>
        </div>

        {/* Categories Bar */}
        <div className="flex flex-wrap items-center gap-2 pt-6">
          <span className={`text-xs font-semibold uppercase tracking-wider mr-2 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
            Category:
          </span>
          {allCategoryIds.map(catId => {
            const preset = PRESET_CATEGORIES.find(p => p.id === catId);
            const cat = preset || {
              id: catId,
              label: catId.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase()),
              icon: Tag,
            };
            const isSelected = selectedCategory === cat.id;
            const CatIcon = cat.icon;
            return (
              <button
                key={cat.id}
                onClick={() => setSelectedCategory(cat.id)}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all duration-200 ${
                  isSelected
                    ? 'bg-primary-600 text-white shadow-lg shadow-primary-500/25 ring-2 ring-primary-500/30'
                    : isDark
                      ? 'bg-surface-800 text-surface-300 hover:bg-surface-700/80 border border-white/5'
                      : 'bg-surface-100 text-surface-700 hover:bg-surface-200 border border-surface-200'
                }`}
              >
                <CatIcon className="w-3.5 h-3.5" />
                {cat.label}
              </button>
            );
          })}
        </div>
        {loadError && (
          <div className="mt-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
            {loadError}
          </div>
        )}
      </div>

      {/* Options Listing Table */}
      <div className={`rounded-2xl border transition-all duration-300 overflow-hidden ${
        isDark ? 'bg-surface-800/30 backdrop-blur-md border-white/5 shadow-lg' : 'bg-white border-surface-200 shadow-sm'
      }`}>
        {/* Table Header / Filter Bar */}
        <div className={`px-6 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4 border-b ${
          isDark ? 'bg-surface-800/60 border-white/5' : 'bg-surface-50 border-surface-200'
        }`}>
          <div className="flex items-center gap-3">
            <IconComp className="w-5 h-5 text-primary-400" />
            <div>
              <h3 className="font-bold text-base flex items-center gap-2">
                {activeCategoryObj.label}
                <Badge variant="primary" className="text-xs px-2 py-0.5">
                  {options.length} Total ({options.filter(o => o.is_active).length} Active)
                </Badge>
              </h3>
              <p className={`text-xs mt-0.5 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                {activeCategoryObj.desc}
              </p>
            </div>
          </div>

          <div className="relative w-full md:w-64">
            <Search className={`w-4 h-4 absolute left-3 top-2.5 ${isDark ? 'text-surface-400' : 'text-surface-500'}`} />
            <input
              type="text"
              placeholder="Search options..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className={`w-full pl-9 pr-3 py-1.5 text-xs rounded-xl border focus:outline-none focus:ring-2 focus:ring-primary-500 ${
                isDark ? 'bg-surface-900 border-surface-700 text-white' : 'bg-white border-surface-300 text-surface-900'
              }`}
            />
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          {loading ? (
            <div className="p-12 text-center text-sm opacity-60">Loading options...</div>
          ) : filteredOptions.length === 0 ? (
            <div className="p-12 text-center">
              <Tag className={`w-10 h-10 mx-auto mb-2 opacity-30 ${isDark ? 'text-surface-400' : 'text-surface-500'}`} />
              <p className="text-sm font-semibold">No options found</p>
              <p className={`text-xs mt-1 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                {search ? 'Try clearing your search query.' : 'Click "Add New Option" to create the first option for this category.'}
              </p>
            </div>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className={`text-xs uppercase tracking-wider font-semibold ${
                isDark ? 'bg-surface-900/80 text-surface-400 border-b border-surface-700/50' : 'bg-surface-100/70 text-surface-500 border-b border-surface-200'
              }`}>
                <tr>
                  <th className="px-6 py-3 font-medium w-16">Order</th>
                  <th className="px-6 py-3 font-medium">Display Label</th>
                  <th className="px-6 py-3 font-medium">Description</th>
                  <th className="px-6 py-3 font-medium">Color Badge</th>
                  <th className="px-6 py-3 font-medium text-center">Status</th>
                  <th className="px-6 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-200 dark:divide-surface-700/50">
                {filteredOptions.map((opt) => {
                  const colorConfig = COLOR_OPTIONS.find(c => c.id === opt.color) || COLOR_OPTIONS[0];
                  return (
                    <tr 
                      key={opt.id} 
                      className={`transition-colors ${
                        !opt.is_active ? 'opacity-50' : ''
                      } ${isDark ? 'hover:bg-surface-700/30' : 'hover:bg-surface-50'}`}
                    >
                      <td className={`px-6 py-3 font-mono text-xs ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                        #{opt.order_index}
                      </td>
                      <td className="px-6 py-3 font-semibold">
                        <div className="flex items-center gap-2">
                          <span>{opt.label}</span>
                        </div>
                        {opt.value !== opt.label && (
                          <div className={`text-[11px] font-mono mt-0.5 ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>
                            key: {opt.value}
                          </div>
                        )}
                      </td>
                      <td className={`px-6 py-3 text-xs max-w-xs truncate ${isDark ? 'text-surface-300' : 'text-surface-600'}`}>
                        {opt.description || '—'}
                      </td>
                      <td className="px-6 py-3">
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${colorConfig.bg}`}>
                          {colorConfig.label}
                        </span>
                      </td>
                      <td className="px-6 py-3 text-center">
                        <button
                          onClick={() => handleToggleActive(opt)}
                          title={opt.is_active ? 'Click to deactivate' : 'Click to activate'}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${
                            opt.is_active
                              ? isDark ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/30' : 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
                              : isDark ? 'bg-surface-700 text-surface-400 hover:bg-surface-600' : 'bg-surface-200 text-surface-600 hover:bg-surface-300'
                          }`}
                        >
                          {opt.is_active ? (
                            <>
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                              Active
                            </>
                          ) : (
                            <>
                              <XCircle className="w-3.5 h-3.5 opacity-60" />
                              Inactive
                            </>
                          )}
                        </button>
                      </td>
                      <td className="px-6 py-3 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={() => setEditingOption({ ...opt })}
                            className={`p-1.5 rounded-lg transition-colors ${
                              isDark ? 'hover:bg-surface-700 text-surface-300' : 'hover:bg-surface-200 text-surface-700'
                            }`}
                            title="Edit Option"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDeleteOption(opt)}
                            className={`p-1.5 rounded-lg transition-colors text-danger ${
                              isDark ? 'hover:bg-danger/20' : 'hover:bg-danger/10'
                            }`}
                            title="Delete Option"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Modal: Add New Option */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className={`w-full max-w-lg rounded-2xl border p-6 space-y-5 shadow-2xl ${
            isDark ? 'bg-surface-900 border-surface-800 text-surface-100' : 'bg-white border-surface-200 text-surface-900'
          }`}>
            <div className="flex items-center justify-between border-b pb-4 border-surface-200 dark:border-surface-800">
              <div className="flex items-center gap-2.5">
                <div className={`p-2 rounded-xl ${isDark ? 'bg-primary-500/20 text-primary-400' : 'bg-primary-50 text-primary-600'}`}>
                  <Plus className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold">Add System Option</h3>
                  <p className={`text-xs ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                    Create a new selection choice for dropdowns and workflows.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowAddModal(false)}
                className={`p-1 rounded-lg ${isDark ? 'hover:bg-surface-800 text-surface-400' : 'hover:bg-surface-100 text-surface-500'}`}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveOption} className="space-y-4">
              {/* Category */}
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider mb-1 text-surface-500">
                  Target Category <span className="text-rose-500">*</span>
                </label>
                <select
                  value={formData.category}
                  onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                  className={`w-full px-3 py-2 text-sm rounded-xl border focus:outline-none focus:ring-2 focus:ring-primary-500 ${
                    isDark ? 'bg-surface-800 border-surface-700 text-white' : 'bg-surface-50 border-surface-300'
                  }`}
                >
                  <option value="escalation_type">Escalation Types (escalation_type)</option>
                  <option value="certification_category">Certification Categories (certification_category)</option>
                  <option value="__custom__">+ Enter Custom Category...</option>
                </select>
              </div>

              {formData.category === '__custom__' && (
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider mb-1 text-surface-500">
                    Custom Category Slug <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. churn_risk_factor"
                    value={formData.custom_category}
                    onChange={(e) => setFormData({ ...formData, custom_category: e.target.value })}
                    className={`w-full px-3 py-2 text-sm rounded-xl border focus:outline-none focus:ring-2 focus:ring-primary-500 ${
                      isDark ? 'bg-surface-800 border-surface-700 text-white' : 'bg-surface-50 border-surface-300'
                    }`}
                    required
                  />
                </div>
              )}

              {/* Label */}
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider mb-1 text-surface-500">
                  Display Label <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. Executive Sponsor Intervention"
                  value={formData.label}
                  onChange={(e) => {
                    const lbl = e.target.value;
                    setFormData({
                      ...formData,
                      label: lbl,
                      value: formData.value === formData.label ? lbl : formData.value
                    });
                  }}
                  className={`w-full px-3 py-2 text-sm rounded-xl border focus:outline-none focus:ring-2 focus:ring-primary-500 ${
                    isDark ? 'bg-surface-800 border-surface-700 text-white' : 'bg-surface-50 border-surface-300'
                  }`}
                  required
                />
              </div>

              {/* Description */}
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider mb-1 text-surface-500">
                  Description / Context
                </label>
                <textarea
                  rows={2}
                  placeholder="Briefly describe when this option should be selected..."
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  className={`w-full px-3 py-2 text-sm rounded-xl border focus:outline-none focus:ring-2 focus:ring-primary-500 ${
                    isDark ? 'bg-surface-800 border-surface-700 text-white' : 'bg-surface-50 border-surface-300'
                  }`}
                />
              </div>

              {/* Color Theme & Order */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider mb-1 text-surface-500">
                    Badge Color
                  </label>
                  <select
                    value={formData.color}
                    onChange={(e) => setFormData({ ...formData, color: e.target.value })}
                    className={`w-full px-3 py-2 text-sm rounded-xl border focus:outline-none focus:ring-2 focus:ring-primary-500 ${
                      isDark ? 'bg-surface-800 border-surface-700 text-white' : 'bg-surface-50 border-surface-300'
                    }`}
                  >
                    {COLOR_OPTIONS.map(c => (
                      <option key={c.id} value={c.id}>{c.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider mb-1 text-surface-500">
                    Display Order Index
                  </label>
                  <input
                    type="number"
                    value={formData.order_index}
                    onChange={(e) => setFormData({ ...formData, order_index: e.target.value })}
                    className={`w-full px-3 py-2 text-sm rounded-xl border focus:outline-none focus:ring-2 focus:ring-primary-500 ${
                      isDark ? 'bg-surface-800 border-surface-700 text-white' : 'bg-surface-50 border-surface-300'
                    }`}
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-surface-200 dark:border-surface-800">
                <Button variant="outline" type="button" onClick={() => setShowAddModal(false)}>
                  Cancel
                </Button>
                <Button variant="primary" type="submit">
                  Save Option
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Edit Option */}
      {editingOption && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className={`w-full max-w-lg rounded-2xl border p-6 space-y-5 shadow-2xl ${
            isDark ? 'bg-surface-900 border-surface-800 text-surface-100' : 'bg-white border-surface-200 text-surface-900'
          }`}>
            <div className="flex items-center justify-between border-b pb-4 border-surface-200 dark:border-surface-800">
              <div className="flex items-center gap-2.5">
                <div className={`p-2 rounded-xl ${isDark ? 'bg-primary-500/20 text-primary-400' : 'bg-primary-50 text-primary-600'}`}>
                  <Edit3 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold">Edit System Option</h3>
                  <p className={`text-xs ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                    Update label, description, badge color, or active status.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setEditingOption(null)}
                className={`p-1 rounded-lg ${isDark ? 'hover:bg-surface-800 text-surface-400' : 'hover:bg-surface-100 text-surface-500'}`}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleUpdateOption} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider mb-1 text-surface-500">
                  Display Label <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={editingOption.label}
                  onChange={(e) => setEditingOption({ ...editingOption, label: e.target.value })}
                  className={`w-full px-3 py-2 text-sm rounded-xl border focus:outline-none focus:ring-2 focus:ring-primary-500 ${
                    isDark ? 'bg-surface-800 border-surface-700 text-white' : 'bg-surface-50 border-surface-300'
                  }`}
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider mb-1 text-surface-500">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={editingOption.description || ''}
                  onChange={(e) => setEditingOption({ ...editingOption, description: e.target.value })}
                  className={`w-full px-3 py-2 text-sm rounded-xl border focus:outline-none focus:ring-2 focus:ring-primary-500 ${
                    isDark ? 'bg-surface-800 border-surface-700 text-white' : 'bg-surface-50 border-surface-300'
                  }`}
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider mb-1 text-surface-500">
                    Badge Color
                  </label>
                  <select
                    value={editingOption.color || 'blue'}
                    onChange={(e) => setEditingOption({ ...editingOption, color: e.target.value })}
                    className={`w-full px-3 py-2 text-sm rounded-xl border focus:outline-none focus:ring-2 focus:ring-primary-500 ${
                      isDark ? 'bg-surface-800 border-surface-700 text-white' : 'bg-surface-50 border-surface-300'
                    }`}
                  >
                    {COLOR_OPTIONS.map(c => (
                      <option key={c.id} value={c.id}>{c.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider mb-1 text-surface-500">
                    Order Index
                  </label>
                  <input
                    type="number"
                    value={editingOption.order_index}
                    onChange={(e) => setEditingOption({ ...editingOption, order_index: e.target.value })}
                    className={`w-full px-3 py-2 text-sm rounded-xl border focus:outline-none focus:ring-2 focus:ring-primary-500 ${
                      isDark ? 'bg-surface-800 border-surface-700 text-white' : 'bg-surface-50 border-surface-300'
                    }`}
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2">
                <input
                  type="checkbox"
                  id="opt_active_chk"
                  checked={Boolean(editingOption.is_active)}
                  onChange={(e) => setEditingOption({ ...editingOption, is_active: e.target.checked ? 1 : 0 })}
                  className="w-4 h-4 rounded text-primary-600 focus:ring-primary-500"
                />
                <label htmlFor="opt_active_chk" className="text-sm font-medium cursor-pointer">
                  Option is Active (visible in dropdown menus)
                </label>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-surface-200 dark:border-surface-800">
                <Button variant="outline" type="button" onClick={() => setEditingOption(null)}>
                  Cancel
                </Button>
                <Button variant="primary" type="submit">
                  Save Changes
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default AdminTaxonomyManager;
