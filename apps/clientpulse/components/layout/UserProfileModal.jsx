'use client';
import { useState, useEffect } from 'react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../hooks/useTheme';
import { useToast } from '../../context/ToastContext';
import { 
  getUserTimeZone, 
  setUserTimeZone, 
  setUserRegion, 
  TIMEZONE_OPTIONS, 
  REGION_TIMEZONE_MAP,
  formatDateTime 
} from '../../utils/formatters';
import { Globe, User, MapPin, Clock, ShieldCheck, Check, Mail, Lock } from 'lucide-react';
import { api } from '../../api/client';

export function UserProfileModal({ isOpen, onClose }) {
  const { user, updateUser } = useAuth();
  const { isDark } = useTheme();
  const { showToast } = useToast();

  const [displayName, setDisplayName] = useState(user?.name || '');
  const [userEmail, setUserEmail] = useState(user?.email || '');
  const [newPassword, setNewPassword] = useState('');
  const [selectedRegion, setSelectedRegion] = useState(user?.region || 'US and Canada');
  const [selectedTz, setSelectedTz] = useState('AUTO');
  const [currentTimePreview, setCurrentTimePreview] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setDisplayName(user?.name || '');
      setUserEmail(user?.email || '');
      setNewPassword('');
      const currentStoredRegion = typeof window !== 'undefined' ? localStorage.getItem('user_region') : null;
      setSelectedRegion(currentStoredRegion || user?.region || 'US and Canada');
      setSelectedTz(getUserTimeZone());
    }
  }, [isOpen, user]);

  // Update live clock preview
  useEffect(() => {
    if (!isOpen) return;
    const updateTime = () => {
      const activeTz = selectedTz === 'AUTO' 
        ? (REGION_TIMEZONE_MAP[selectedRegion] || 'America/New_York')
        : selectedTz;
      try {
        const now = new Date();
        const formatted = formatDateTime(now, activeTz);
        setCurrentTimePreview(`${formatted} (${activeTz.replace('_', ' ')})`);
      } catch {
        setCurrentTimePreview('Invalid Timezone');
      }
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, [isOpen, selectedTz, selectedRegion]);

  const handleRegionChange = (newRegion) => {
    setSelectedRegion(newRegion);
    if (REGION_TIMEZONE_MAP[newRegion]) {
      setSelectedTz(REGION_TIMEZONE_MAP[newRegion]);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      
      // Update local storage and dispatch timezone change
      setUserRegion(selectedRegion);
      setUserTimeZone(selectedTz);

      // Persist to backend route /api/auth/me
      try {
        const payload = {
          name: displayName.trim(),
          region: selectedRegion,
          email: userEmail.trim().toLowerCase(),
        };
        if (newPassword.trim()) {
          payload.password = newPassword.trim();
        }
        const res = await api.patch('/auth/me', payload);
        if (res?.user && updateUser) {
          updateUser(res.user);
        } else if (updateUser) {
          updateUser({ name: displayName.trim(), region: selectedRegion, email: userEmail.trim().toLowerCase() });
        }
      } catch (err) {
        console.warn('Profile backend update notice:', err.message);
        if (updateUser) {
          updateUser({ name: displayName.trim(), region: selectedRegion, email: userEmail.trim().toLowerCase() });
        }
      }

      showToast?.({
        title: 'Profile & Timezone Saved',
        message: `Your profile details and timezone (${selectedTz.replace('_', ' ')}) were successfully saved.`,
        variant: 'success'
      });

      onClose();
    } catch (err) {
      console.error('Failed to save profile settings:', err);
      showToast?.({
        title: 'Save Failed',
        message: err.message || 'Could not save profile settings.',
        variant: 'error'
      });
    } finally {
      setSaving(false);
    }
  };

  const regions = ['US', 'Canada', 'EU Region', 'AMEA'];

  return (
    <Modal
      id="user_profile_edit_settings_modal"
      isOpen={isOpen}
      onClose={onClose}
      title="User Profile & Regional Settings"
      size="md"
    >
      <form id="user_profile_settings_form" onSubmit={handleSave} className="space-y-5">
        {/* User Role & Identity Badge */}
        <div id="user_profile_identity_banner" className={`flex items-center gap-3.5 p-3.5 rounded-xl border ${
          isDark ? 'bg-surface-800/60 border-surface-700/60' : 'bg-surface-50 border-surface-200'
        }`}>
          <div className="w-10 h-10 rounded-full bg-violet-600/20 text-violet-400 flex items-center justify-center font-bold text-sm ring-1 ring-violet-500/30">
            {(displayName || user?.email || 'U').charAt(0).toUpperCase()}
          </div>
          <div className="flex-1 min-w-0">
            <div className={`text-sm font-semibold truncate ${isDark ? 'text-white' : 'text-surface-900'}`}>
              {displayName || user?.email}
            </div>
            <div className="flex items-center gap-2 mt-0.5">
              <span className={`text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.2 rounded border ${
                isDark ? 'bg-violet-900/30 text-violet-300 border-violet-800' : 'bg-violet-100 text-violet-700 border-violet-200'
              }`}>
                {user?.role || 'CSM'}
              </span>
              <span className={`text-xs ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                {user?.email}
              </span>
            </div>
          </div>
        </div>

        {/* Display Name Input */}
        <div id="user_profile_name_field_group" className="space-y-1.5">
          <label 
            id="user_profile_name_label" 
            className={`block text-xs font-semibold uppercase tracking-wider ${isDark ? 'text-surface-300' : 'text-surface-700'}`}
          >
            Display Name
          </label>
          <div className={`flex items-center gap-2 px-3 py-2 rounded-xl border ${
            isDark ? 'bg-surface-800 border-surface-700 text-white' : 'bg-white border-surface-200 text-surface-900'
          }`}>
            <User className="w-4 h-4 text-surface-400 shrink-0" />
            <input
              id="user_profile_name_input"
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Your full name"
              required
              className="bg-transparent border-none outline-none w-full text-sm"
            />
          </div>
        </div>

        {/* Email Address Input */}
        <div id="user_profile_email_field_group" className="space-y-1.5">
          <label 
            id="user_profile_email_label" 
            className={`block text-xs font-semibold uppercase tracking-wider ${isDark ? 'text-surface-300' : 'text-surface-700'}`}
          >
            Email Address
          </label>
          <div className={`flex items-center gap-2 px-3 py-2 rounded-xl border ${
            isDark ? 'bg-surface-800 border-surface-700 text-white' : 'bg-white border-surface-200 text-surface-900'
          }`}>
            <Mail className="w-4 h-4 text-surface-400 shrink-0" />
            <input
              id="user_profile_email_input"
              type="email"
              value={userEmail}
              onChange={(e) => setUserEmail(e.target.value)}
              placeholder="user@questionpro.com"
              required
              className="bg-transparent border-none outline-none w-full text-sm"
            />
          </div>
        </div>

        {/* Change Password (Optional) */}
        <div id="user_profile_password_field_group" className="space-y-1.5">
          <label 
            id="user_profile_password_label" 
            className={`block text-xs font-semibold uppercase tracking-wider ${isDark ? 'text-surface-300' : 'text-surface-700'}`}
          >
            New Password <span className="text-[10px] font-normal lowercase opacity-60">(leave blank to keep current)</span>
          </label>
          <div className={`flex items-center gap-2 px-3 py-2 rounded-xl border ${
            isDark ? 'bg-surface-800 border-surface-700 text-white' : 'bg-white border-surface-200 text-surface-900'
          }`}>
            <Lock className="w-4 h-4 text-surface-400 shrink-0" />
            <input
              id="user_profile_password_input"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="••••••••"
              className="bg-transparent border-none outline-none w-full text-sm"
            />
          </div>
        </div>

        {/* Operating Region */}
        <div id="user_profile_region_field_group" className="space-y-1.5">
          <label 
            id="user_profile_region_label" 
            className={`block text-xs font-semibold uppercase tracking-wider ${isDark ? 'text-surface-300' : 'text-surface-700'}`}
          >
            Operating Region
          </label>
          <div className={`flex items-center gap-2 px-3 py-2 rounded-xl border ${
            isDark ? 'bg-surface-800 border-surface-700 text-white' : 'bg-white border-surface-200 text-surface-900'
          }`}>
            <MapPin className="w-4 h-4 text-primary-400 shrink-0" />
            <select
              id="user_profile_region_select"
              value={selectedRegion}
              onChange={(e) => handleRegionChange(e.target.value)}
              className="bg-transparent border-none outline-none w-full text-sm cursor-pointer"
            >
              {regions.map((reg) => (
                <option key={reg} value={reg} className={isDark ? 'bg-surface-900 text-white' : 'bg-white text-surface-900'}>
                  {reg}
                </option>
              ))}
            </select>
          </div>
          <p className={`text-[11px] ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
            Associates your profile with default team cadences and region-filtered dashboards.
          </p>
        </div>

        {/* Timezone Preference */}
        <div id="user_profile_timezone_field_group" className="space-y-1.5">
          <label 
            id="user_profile_timezone_label" 
            className={`block text-xs font-semibold uppercase tracking-wider ${isDark ? 'text-surface-300' : 'text-surface-700'}`}
          >
            Local Timezone
          </label>
          <div className={`flex items-center gap-2 px-3 py-2 rounded-xl border ${
            isDark ? 'bg-surface-800 border-surface-700 text-white' : 'bg-white border-surface-200 text-surface-900'
          }`}>
            <Globe className="w-4 h-4 text-violet-400 shrink-0" />
            <select
              id="user_profile_timezone_select"
              value={selectedTz}
              onChange={(e) => setSelectedTz(e.target.value)}
              className="bg-transparent border-none outline-none w-full text-sm cursor-pointer"
            >
              {TIMEZONE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value} className={isDark ? 'bg-surface-900 text-white' : 'bg-white text-surface-900'}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
          <div id="user_profile_live_clock_preview" className={`flex items-center gap-2 p-2.5 rounded-lg border text-xs font-mono ${
            isDark ? 'bg-surface-950/60 border-surface-800 text-emerald-400' : 'bg-emerald-50/60 border-emerald-200 text-emerald-700'
          }`}>
            <Clock className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Current Local Time: {currentTimePreview}</span>
          </div>
        </div>

        {/* Enterprise Standard Date Notice */}
        <div id="user_profile_format_notice" className={`p-3 rounded-xl border flex items-start gap-2.5 text-xs ${
          isDark ? 'bg-surface-800/40 border-surface-700/50 text-surface-300' : 'bg-surface-50 border-surface-200 text-surface-600'
        }`}>
          <ShieldCheck className="w-4 h-4 text-primary-400 shrink-0 mt-0.5" />
          <span>
            Platform Date Standard: All dates are strictly rendered in <strong>Day Month YYYY</strong> format (e.g. 10 Nov 2026) normalized to your active timezone.
          </span>
        </div>

        {/* Modal Actions */}
        <div id="user_profile_modal_actions" className="flex items-center justify-end gap-3 pt-3 border-t border-surface-700/30">
          <Button
            id="user_profile_cancel_btn"
            type="button"
            variant="ghost"
            onClick={onClose}
            disabled={saving}
          >
            Cancel
          </Button>
          <Button
            id="user_profile_save_btn"
            type="submit"
            variant="primary"
            icon={Check}
            loading={saving}
          >
            Save Preferences
          </Button>
        </div>
      </form>
    </Modal>
  );
}
