'use client';
import { useState, useEffect, useRef } from 'react';
import { api } from '../../api/client';
import { useTheme } from '../../hooks/useTheme';
import { Modal } from '../ui/Modal';
import { Input } from '../ui/Input';
import { Select } from '../ui/Select';
import { RichTextEditor } from '../ui/RichTextEditor';
import { Button } from '../ui/Button';
import { CLIENT_STATUS_OPTIONS, INDUSTRY_OPTIONS } from '../../utils/constants';
import { useAuth } from '../../context/AuthContext';
import { useAlertModal } from '@/context/AlertModalContext';

export function ClientForm({ isOpen, onClose, client, onSaved, onDeleted }) {
  const { user } = useAuth();
  const { isDark } = useTheme();
  const { showConfirm, showAlert } = useAlertModal();
  const isEdit = !!client?.id;
  const errorRef = useRef(null);
  const [ams, setAms] = useState([]);
  const [csms, setCsms] = useState([]);

  const [form, setForm] = useState({
    name: client?.name || '',
    industry: client?.industry || '',
    region: client?.region || '',
    status: client?.status || 'Active',
    description: client?.description || '',
    overview: client?.overview || '',
    contract_value: client?.contract_value || '',
    contract_start: client?.contract_start?.split('T')[0] || '',
    renewal_date: client?.renewal_date?.split('T')[0] || '',
    main_contact_name: client?.main_contact_name || '',
    main_contact_email: client?.main_contact_email || '',
    secondary_contact_name: client?.secondary_contact_name || '',
    secondary_contact_email: client?.secondary_contact_email || '',
    license_type: client?.license_type || '',
    usage_cadence: client?.usage_cadence || 'Quarterly',
    licensed_users: client?.licensed_users || '',
    active_users: client?.active_users || '',
    next_action: client?.next_action || '',
    next_action_due: client?.next_action_due?.split('T')[0] || '',
    logo_url: client?.logo_url || '',
    interested_features: client?.interested_features || '',
    external_id: client?.external_id || '',
    license_change_type: client?.license_change_type || '',
    license_upgrade_revenue: client?.license_upgrade_revenue || '',
    am_id: client?.am_id ? String(client?.am_id) : '',
    csm_id: client?.csm_id ? String(client?.csm_id) : '',
    is_manually_locked: client?.is_manually_locked || false,
    account_executive: client?.account_executive || '',
    billing_period: client?.billing_period || '',
    product_use_case: client?.product_use_case || '',
    account_type: client?.account_type || '',
    portfolio: client?.portfolio || '',
    manual_health_score: client?.manual_health_score || '',
    manual_risk_override: client?.manual_risk_override || '',
    manual_risk_reason: client?.manual_risk_reason || '',
  });

  useEffect(() => {
    if (isOpen) {
      api.get('/admin/users').then(users => {
        const amList = users.filter(u => u.role === 'Account Manager');
        if (client?.am_id && !amList.some(u => String(u.id) === String(client.am_id))) {
          const assignedAm = users.find(u => String(u.id) === String(client.am_id));
          if (assignedAm) amList.push(assignedAm);
        }
        setAms(amList);

        const csmList = users.filter(u => ['CSM', 'Team Lead', 'Customer Success Manager'].includes(u.role));
        if (client?.csm_id && !csmList.some(u => String(u.id) === String(client.csm_id))) {
          const assignedCsm = users.find(u => String(u.id) === String(client.csm_id));
          if (assignedCsm) csmList.push(assignedCsm);
        }
        setCsms(csmList);
      }).catch(err => console.error(err));
    }
  }, [isOpen, client?.am_id, client?.csm_id]);

  useEffect(() => {
    if (client && isOpen) {
      setForm({
        name: client.name || '',
        industry: client.industry || '',
        region: client.region || '',
        status: client.status || 'Active',
        description: client.description || '',
        overview: client.overview || '',
        contract_value: client.contract_value || '',
        contract_start: client.contract_start?.split('T')[0] || '',
        renewal_date: client.renewal_date?.split('T')[0] || '',
        main_contact_name: client.main_contact_name || '',
        main_contact_email: client.main_contact_email || '',
        secondary_contact_name: client.secondary_contact_name || '',
        secondary_contact_email: client.secondary_contact_email || '',
        license_type: client.license_type || '',
        usage_cadence: client.usage_cadence || 'Quarterly',
        licensed_users: client.licensed_users || '',
        active_users: client.active_users || '',
        next_action: client.next_action || '',
        next_action_due: client.next_action_due?.split('T')[0] || '',
        manual_health_score: client.manual_health_score || '',
        manual_risk_override: client.manual_risk_override || '',
        manual_risk_reason: client.manual_risk_reason || '',
        logo_url: client.logo_url || '',
        interested_features: client.interested_features || '',
        external_id: client.external_id || '',
        am_id: client.am_id ? String(client.am_id) : '',
        csm_id: client.csm_id ? String(client.csm_id) : '',
        is_manually_locked: client.is_manually_locked || false,
        account_executive: client.account_executive || '',
        billing_period: client.billing_period || '',
        product_use_case: client.product_use_case || '',
        account_type: client.account_type || '',
        portfolio: client.portfolio || '',
      });
    }
  }, [client, isOpen]);

  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState({});

  const handleChange = (field, value) => {
    setForm(prev => ({ ...prev, [field]: value }));
    setErrors(prev => ({ ...prev, [field]: null }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) {
      setErrors({ name: 'Name is required' });
      return;
    }
    if (form.contract_start && form.renewal_date && new Date(form.renewal_date) < new Date(form.contract_start)) {
      setErrors({ renewal_date: 'License Expiry Date cannot be earlier than License Start Date.' });
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: form.name,
        industry: form.industry || null,
        region: form.region || null,
        status: form.status,
        description: form.description || null,
        overview: form.overview || null,
        contract_value: form.contract_value ? Number(form.contract_value) : null,
        active_users: form.active_users ? Number(form.active_users) : 0,
        licensed_users: form.licensed_users ? Number(form.licensed_users) : null,
        manual_health_score: form.manual_health_score ? Number(form.manual_health_score) : null,
        manual_risk_override: form.manual_risk_override || null,
        manual_risk_reason: form.manual_risk_reason || null,
        account_executive: form.account_executive || null,
        billing_period: form.billing_period || null,
        product_use_case: form.product_use_case || null,
        account_type: form.account_type || null,
        portfolio: form.portfolio || null,
        contract_start: form.contract_start || null,
        renewal_date: form.renewal_date || null,
        license_type: form.license_type || null,
        usage_cadence: form.usage_cadence || 'Quarterly',
        next_action_due: form.next_action_due || null,
        next_action: form.next_action || null,
        main_contact_name: form.main_contact_name ? form.main_contact_name.trim() : null,
        main_contact_email: form.main_contact_email ? form.main_contact_email.trim() : null,
        secondary_contact_name: form.secondary_contact_name ? form.secondary_contact_name.trim() : null,
        secondary_contact_email: form.secondary_contact_email ? form.secondary_contact_email.trim() : null,
        logo_url: form.logo_url || null,
        interested_features: form.interested_features || null,
        external_id: form.external_id ? String(form.external_id).trim() : null,
        ...(isEdit && client?.license_type && form.license_type && form.license_type !== client.license_type
          ? {
              license_change_type: form.license_change_type || null,
              license_upgrade_revenue:
                form.license_change_type === 'Upgrade' ? Number(form.license_upgrade_revenue || 0) : 0,
            }
          : {}),
        am_id: form.am_id ? Number(form.am_id) : null,
      csm_id: form.csm_id ? Number(form.csm_id) : null,
        is_manually_locked: form.is_manually_locked,
      };

      let savedClient = null;
      if (isEdit) {
        savedClient = await api.put(`/clients/${client.id}`, payload);
      } else {
        savedClient = await api.post('/clients', payload);
      }
      onSaved?.(savedClient);
    } catch (err) {
      setErrors({ _general: err.message });
    } finally {
      setSaving(false);
    }
  };

  useEffect(() => {
    if (errors._general || errors.name) {
      errorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [errors]);

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={isEdit ? 'Edit Client' : 'New Client'} size="lg">
      <form id="cf-main-form" onSubmit={handleSubmit} className="space-y-6 cf-client-form-container" ref={errorRef}>
        {errors._general && (
          <div id="cf-error-banner" className="p-3 rounded-lg bg-danger/10 border border-danger/20 text-danger text-sm">
            {errors._general}
          </div>
        )}

        {/* Section: Basic Info */}
        <div id="cf-section-basic" className="space-y-4">
          <h4 id="cf-title-basic" className={`text-sm font-bold uppercase tracking-wider ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>Basic Information</h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Input
              id="cf-input-name"
              label="Client Name *"
              value={form.name}
              onChange={e => handleChange('name', e.target.value)}
              error={errors.name}
              placeholder="Acme Corp"
              className="cf-input-field"
            />
            <div className="flex flex-col gap-2 cf-industry-wrapper">
              <Select
                id="cf-select-industry"
                label="Industry"
                value={form.industry === 'Other' || (!INDUSTRY_OPTIONS.includes(form.industry) && form.industry) ? 'Other' : form.industry}
                onChange={e => handleChange('industry', e.target.value)}
                options={[...new Set([...INDUSTRY_OPTIONS, 'Other'])].map(opt => ({ value: opt, label: opt }))}
                className="cf-select-field"
              />
              {(form.industry === 'Other' || (!INDUSTRY_OPTIONS.includes(form.industry) && form.industry)) && (
                <Input
                  id="cf-input-industry-custom"
                  placeholder="Type custom industry..."
                  value={form.industry === 'Other' ? '' : form.industry}
                  onChange={e => handleChange('industry', e.target.value)}
                  className="cf-input-field"
                />
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Input
              id="cf-input-logo"
              label="Client Logo URL"
              value={form.logo_url}
              onChange={e => handleChange('logo_url', e.target.value)}
              placeholder="https://example.com/logo.png"
              className="cf-input-field"
            />
            <div>
              <Input
                id="cf-input-external-id"
                label="QuestionPro Org ID"
                value={form.external_id}
                onChange={e => handleChange('external_id', e.target.value)}
                placeholder="e.g. 6117255"
                disabled={isEdit && Boolean(client?.external_id) && user?.role !== 'Admin'}
                className="cf-input-field"
              />
              {isEdit && Boolean(client?.external_id) && user?.role !== 'Admin' && (
                <p className="text-[11px] text-surface-400 mt-1">
                  Org ID is locked after initial match. Contact an Admin to change it.
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Section: Internal Team & Region */}
        <div id="cf-section-team" className="space-y-4">
          <h4 id="cf-title-team" className={`text-sm font-bold uppercase tracking-wider ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>Team & Region</h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Select
              id="cf-select-am"
              label="Account Manager"
              value={form.am_id}
              onChange={e => handleChange('am_id', e.target.value)}
              options={[{ value: '', label: 'Select AM...' }, ...ams.map(am => ({ value: am.id.toString(), label: am.name }))]}
              className="cf-select-field"
            />
            <Select
              id="cf-select-csm"
              label="Customer Success Manager"
              value={form.csm_id}
              onChange={e => handleChange('csm_id', e.target.value)}
              options={[{ value: '', label: 'Select CSM...' }, ...csms.map(csm => ({ value: csm.id.toString(), label: csm.name }))]}
              className="cf-select-field"
            />
            <Select
              id="cf-select-region"
              label="Region"
              value={form.region}
              onChange={e => handleChange('region', e.target.value)}
              options={[
                { value: '', label: 'Select Region...' },
                { value: 'US', label: 'US' },
                { value: 'Canada', label: 'Canada' },
                { value: 'EU Region', label: 'EU Region' },
                { value: 'AMEA', label: 'AMEA' }
              ]}
              className="cf-select-field"
            />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Input
              id="cf-input-ae"
              label="Account Executive"
              value={form.account_executive}
              onChange={e => handleChange('account_executive', e.target.value)}
              className="cf-input-field"
            />
            <div id="cf-manual-lock-wrapper" className={`p-4 rounded-xl border ${isDark ? 'border-surface-800 bg-surface-800/40' : 'border-surface-200 bg-surface-50'} flex items-center gap-3`}>
              <input
                type="checkbox"
                id="cf-checkbox-locked"
                checked={form.is_manually_locked}
                onChange={e => handleChange('is_manually_locked', e.target.checked)}
                className="cf-checkbox w-4 h-4 text-primary-500 rounded border-surface-300 focus:ring-primary-500"
              />
              <label id="cf-label-locked" htmlFor="cf-checkbox-locked" className={`text-sm ${isDark ? 'text-surface-200' : 'text-surface-700'}`}>
                <span className="font-semibold block">Lock Data Sync</span>
                <span className="text-xs opacity-70">Prevent automatic background syncing.</span>
              </label>
            </div>
          </div>
        </div>

        {/* Section: Contract & Usage */}
        <div id="cf-section-contract" className="space-y-4">
          <h4 id="cf-title-contract" className={`text-sm font-bold uppercase tracking-wider ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>Contract & Usage</h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Select
              id="cf-select-status"
              label="Status"
              value={form.status}
              onChange={e => handleChange('status', e.target.value)}
              options={CLIENT_STATUS_OPTIONS}
              className="cf-select-field"
            />
            <Input
              id="cf-input-contract-value"
              label="Contract Value"
              type="number"
              value={form.contract_value}
              onChange={e => handleChange('contract_value', e.target.value)}
              placeholder="50000"
              className="cf-input-field"
            />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Input
              id="cf-input-contract-start"
              label="License Start Date"
              type="date"
              value={form.contract_start}
              onChange={e => handleChange('contract_start', e.target.value)}
              className="cf-input-field"
            />
            <Input
              id="cf-input-renewal-date"
              label="License Expiry Date"
              type="date"
              value={form.renewal_date}
              onChange={e => handleChange('renewal_date', e.target.value)}
              className="cf-input-field"
            />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Select
              id="cf-select-license-type"
              label="License Type"
              value={form.license_type?.includes('Team Edition') ? 'Team Edition' : form.license_type}
              onChange={e => handleChange('license_type', e.target.value)}
              options={[
                { value: '', label: 'Select License...' },
                { value: 'Team Edition', label: 'Team Edition' },
                { value: 'Research Edition', label: 'Research Edition' },
                { value: 'Advanced', label: 'Advanced' },
                { value: 'Communities', label: 'Communities' },
                { value: 'BI', label: 'QuestionPro BI' },
                { value: 'TextAI', label: 'BI · TextAI' },
                { value: 'CX', label: 'CX' },
                { value: 'EX', label: 'EX' },
                { value: 'UX', label: 'UX' },
                ...(form.license_type &&
                  !form.license_type.includes('Team Edition') &&
                  !['Team Edition', 'Research Edition', 'Advanced', 'Communities', 'BI', 'TextAI', 'CX', 'EX', 'UX'].includes(form.license_type)
                    ? [{ value: form.license_type, label: form.license_type }]
                    : [])
              ]}
              className="cf-select-field"
            />
            <Select
              id="cf-select-usage-cadence"
              label="Expected Survey Cadence"
              value={form.usage_cadence || 'Quarterly'}
              onChange={e => handleChange('usage_cadence', e.target.value)}
              options={[
                { value: 'Monthly', label: 'Monthly (Continuous pulses / feedback)' },
                { value: 'Quarterly', label: 'Quarterly (Quarterly CSAT / QBR review)' },
                { value: 'Half-yearly', label: 'Half-yearly (Bi-annual cycles)' },
                { value: 'Annually', label: 'Annually (Annual relationship / NPS)' },
                { value: 'Ad hoc', label: 'Ad hoc (Occasional / Project-based)' }
              ]}
              className="cf-select-field"
            />
          </div>
          {isEdit && client?.license_type && form.license_type && form.license_type !== client.license_type && (
            <div id="cf-license-change-prompt" className={`p-3.5 rounded-xl border ${isDark ? 'bg-primary-950/30 border-primary-700/50' : 'bg-primary-50 border-primary-200'} space-y-3`}>
              <p className={`text-xs font-semibold ${isDark ? 'text-primary-300' : 'text-primary-800'}`}>
                License changed from <span className="underline">{client.license_type}</span> to <span className="underline">{form.license_type}</span>. Is this an Upgrade or Downgrade?
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <Select
                  id="cf-select-license-change-type"
                  label="License Change Type"
                  value={form.license_change_type || ''}
                  onChange={e => {
                    const nextType = e.target.value;
                    handleChange('license_change_type', nextType);
                    if (nextType === 'Upgrade' && !form.license_upgrade_revenue) {
                      const diff = Math.max(0, Number(form.contract_value || 0) - Number(client.contract_value || 0));
                      if (diff > 0) handleChange('license_upgrade_revenue', String(diff));
                    }
                  }}
                  options={[
                    { value: '', label: 'Select Upgrade / Downgrade...' },
                    { value: 'Upgrade', label: 'Upgrade (Counts toward Expansion Revenue)' },
                    { value: 'Downgrade', label: 'Downgrade' },
                    { value: 'Same Tier', label: 'Same Tier / Rename' }
                  ]}
                  className="cf-select-field"
                />
                {form.license_change_type === 'Upgrade' && (
                  <Input
                    id="cf-input-license-upgrade-revenue"
                    label="Upgrade Expansion Revenue ($)"
                    type="number"
                    min="0"
                    value={form.license_upgrade_revenue}
                    onChange={e => handleChange('license_upgrade_revenue', e.target.value)}
                    placeholder="e.g. 2500"
                    className="cf-input-field"
                  />
                )}
              </div>
            </div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Input
              id="cf-input-licensed-users"
              label="Licensed Users"
              type="number"
              value={form.licensed_users}
              onChange={e => handleChange('licensed_users', e.target.value)}
              className="cf-input-field"
            />
            <Input
              id="cf-input-active-users"
              label="Active Users"
              type="number"
              value={form.active_users}
              onChange={e => handleChange('active_users', e.target.value)}
              className="cf-input-field"
            />
          </div>
        </div>

        {/* Section: Contacts */}
        <div id="cf-section-contacts" className="space-y-4">
          <h4 id="cf-title-contacts" className={`text-sm font-bold uppercase tracking-wider ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>Contacts</h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Input
              id="cf-input-contact-name"
              label="Primary Contact"
              value={form.main_contact_name}
              onChange={e => handleChange('main_contact_name', e.target.value)}
              placeholder="John Smith"
              className="cf-input-field"
            />
            <Input
              id="cf-input-contact-email"
              label="Contact Email(s)"
              type="text"
              value={form.main_contact_email}
              onChange={e => handleChange('main_contact_email', e.target.value)}
              placeholder="john@acme.com, team@acme.com"
              className="cf-input-field"
            />
            <Input
              id="cf-input-secondary-contact-name"
              label="Secondary Contact"
              value={form.secondary_contact_name || ''}
              onChange={e => handleChange('secondary_contact_name', e.target.value)}
              placeholder="Jane Doe"
              className="cf-input-field"
            />
            <Input
              id="cf-input-secondary-contact-email"
              label="Secondary Email(s)"
              type="text"
              value={form.secondary_contact_email || ''}
              onChange={e => handleChange('secondary_contact_email', e.target.value)}
              placeholder="jane@acme.com"
              className="cf-input-field"
            />
          </div>
        </div>

        {/* Section: Details & Descriptions */}
        <div id="cf-section-details" className="space-y-4">
          <h4 id="cf-title-details" className={`text-sm font-bold uppercase tracking-wider ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>Details & Analytics</h4>
          
          <div id="cf-wrapper-description" className="cf-rich-text-wrapper">
            <RichTextEditor
              label="About Company"
              value={form.description}
              onChange={v => handleChange('description', v)}
              placeholder="What does this company do?"
              rows={3}
            />
          </div>

          <div id="cf-wrapper-overview" className="cf-rich-text-wrapper">
            <RichTextEditor
              label="Account Overview"
              value={form.overview}
              onChange={v => handleChange('overview', v)}
              placeholder="Brief overview of our relationship..."
              rows={3}
            />
          </div>

          <Input
            id="cf-input-interests"
            label="Key Features / Interests"
            value={form.interested_features}
            onChange={e => handleChange('interested_features', e.target.value)}
            placeholder="e.g. Analytics dashboard, API access"
            className="cf-input-field"
          />
          <Input
            id="cf-input-use-case"
            label="Product Use Case"
            value={form.product_use_case}
            onChange={e => handleChange('product_use_case', e.target.value)}
            className="cf-input-field"
          />
        </div>

        {/* Section: Action & Risk Management */}
        <div id="cf-section-risk" className="space-y-4">
          <h4 id="cf-title-risk" className={`text-sm font-bold uppercase tracking-wider ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>Action & Risk Management</h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Input
              id="cf-input-next-action"
              label="Next Action"
              value={form.next_action}
              onChange={e => handleChange('next_action', e.target.value)}
              placeholder="Schedule QBR"
              className="cf-input-field"
            />
            <Input
              id="cf-input-next-action-date"
              label="Next Action Date"
              type="date"
              value={form.next_action_due}
              onChange={e => handleChange('next_action_due', e.target.value)}
              className="cf-input-field"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Input
              id="cf-input-health-score"
              label="Manual Health Score (0-100)"
              type="number"
              min="0"
              max="100"
              value={form.manual_health_score || ''}
              onChange={e => handleChange('manual_health_score', e.target.value)}
              className="cf-input-field"
            />
            <Select
              id="cf-select-risk"
              label="Manual Risk Override"
              value={form.manual_risk_override || ''}
              onChange={e => handleChange('manual_risk_override', e.target.value)}
              options={[
                { value: '', label: 'None (Auto)' },
                { value: 'Low', label: 'Low' },
                { value: 'Medium', label: 'Medium' },
                { value: 'High', label: 'High' },
                { value: 'Critical', label: 'Critical' }
              ]}
              className="cf-select-field"
            />
          </div>
          
          <Input
            id="cf-input-risk-reason"
            label="Manual Risk Reason"
            value={form.manual_risk_reason || ''}
            onChange={e => handleChange('manual_risk_reason', e.target.value)}
            className="cf-input-field"
          />
        </div>

        {/* Action Buttons */}
        <div id="cf-actions-wrapper" className="flex justify-between items-center pt-2 form_actions_container border-t border-surface-200 dark:border-surface-800 mt-6 pt-4">
          {isEdit && (user?.role === 'Admin' || user?.role === 'Manager') ? (
            <Button 
              id="cf-btn-delete"
              variant="danger" 
              type="button" 
              className="delete_client_btn" 
              onClick={async () => {
                const confirmed = await showConfirm({ title: 'Delete Client', message: 'Are you sure you want to delete this client? This cannot be undone.', confirmText: 'Delete', variant: 'error' });
    if (confirmed) {
                  try {
                    await api.delete(`/clients/${client.id}`);
                    onClose();
                    if (onDeleted) onDeleted();
                    else onSaved?.();
                  } catch (err) {
                    setErrors({ _general: err.message });
                  }
                }
              }}
            >
              Delete Client
            </Button>
          ) : <div id="cf-empty-spacer" />}
          
          <div id="cf-save-actions" className="flex gap-3 form_buttons_group">
            <Button id="cf-btn-cancel" variant="ghost" type="button" onClick={onClose} className="cancel_btn">
              Cancel
            </Button>
            <Button id="cf-btn-submit" type="submit" loading={saving} className="save_client_btn">
              {isEdit ? 'Save Changes' : 'Create Client'}
            </Button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
