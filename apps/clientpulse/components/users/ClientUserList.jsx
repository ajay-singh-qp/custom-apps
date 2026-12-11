'use client';
import { useState, useEffect } from 'react';
import { useTheme } from '../../hooks/useTheme';
import { api } from '../../api/client';
import { Plus, Mail, MessageSquare, Phone, Trash2, Edit2, Monitor, Video, CheckSquare, X } from 'lucide-react';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Select } from '../ui/Select';
import { Badge } from '../ui/Badge';
import { Modal } from '../ui/Modal';
import { formatDateShort, formatLastSeen, REGION_TIMEZONE_MAP } from '@/utils/formatters';
import { useAlertModal } from '@/context/AlertModalContext';
import { useToast } from '@/context/ToastContext';

export function ClientUserList({ clientId, client, onUpdate }) {
  const { isDark } = useTheme();
  const { showConfirm } = useAlertModal();
  const { showToast } = useToast();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editingUser, setEditingUser] = useState(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [showInactive, setShowInactive] = useState(false);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [bulkDeleting, setBulkDeleting] = useState(false);

  const fetchUsers = () => {
    setLoading(true);
    api.get(`/clients/${clientId}/users`)
      .then(res => {
        const list = Array.isArray(res) ? res : [];
        const sorted = [...list].sort((a, b) => {
          if (a.status === 'Active' && b.status !== 'Active') return -1;
          if (a.status !== 'Active' && b.status === 'Active') return 1;
          
          // If statuses are the same, sort by last_contact_date (most recent first)
          const dateA = a.last_contact_date ? new Date(a.last_contact_date).getTime() : 0;
          const dateB = b.last_contact_date ? new Date(b.last_contact_date).getTime() : 0;
          return dateB - dateA;
        });
        setUsers(sorted);
      })
      .catch(err => {
        console.error('Failed to fetch client users:', err);
        setUsers([]);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    setSelectionMode(false);
    setSelectedIds(new Set());
    fetchUsers();
  }, [clientId]);

  const visibleUsers = users.filter(u => showInactive || u.status === 'Active');
  const contactOnlyVisible = visibleUsers.filter(u => !u.external_id);

  const toggleSelect = (userId) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(userId)) next.delete(userId);
      else next.add(userId);
      return next;
    });
  };

  const handleBulkDelete = async () => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0 || bulkDeleting) return;
    const confirmed = await showConfirm({
      title: 'Delete Selected Contacts',
      message: `Are you sure you want to permanently remove ${ids.length} selected contact${ids.length === 1 ? '' : 's'}? This cannot be undone.`,
      confirmText: `Delete ${ids.length} Contact${ids.length === 1 ? '' : 's'}`,
      variant: 'error',
    });
    if (!confirmed) return;

    setBulkDeleting(true);
    try {
      const res = await api.post(`/clients/${clientId}/users/bulk-delete`, { ids });
      const deletedSet = new Set(res?.ids || ids);
      setUsers(prev => prev.filter(u => !deletedSet.has(u.id)));
      setSelectedIds(new Set());
      setSelectionMode(false);
      showToast?.({
        title: 'Contacts Removed',
        message: `Deleted ${res?.deleted ?? deletedSet.size} contact(s)`,
        type: 'success'
      });
      onUpdate?.();
    } catch (err) {
      showToast?.({
        title: 'Bulk Delete Failed',
        message: err?.message || 'Could not delete selected contacts.',
        type: 'error'
      });
    } finally {
      setBulkDeleting(false);
    }
  };

  const handleDelete = async (userId) => {
    const confirmed = await showConfirm({
      title: 'Remove Contact',
      message: 'Are you sure you want to remove this contact?',
      confirmText: 'Remove',
      variant: 'error',
    });
    if (!confirmed) return;
    await api.delete(`/users/${userId}`);
    fetchUsers();
    onUpdate?.();
  };

  const openForm = (user = null) => {
    setEditingUser(user);
    setIsFormOpen(true);
  };

  const getChannelIcon = (channel) => {
    switch (channel?.toLowerCase()) {
      case 'email': return <Mail className="w-3.5 h-3.5" />;
      case 'chat': return <MessageSquare className="w-3.5 h-3.5" />;
      case 'phone': return <Phone className="w-3.5 h-3.5" />;
      case 'meeting': return <Video className="w-3.5 h-3.5" />;
      case 'platform': return <Monitor className="w-3.5 h-3.5 text-green-500" />;
      default: return null;
    }
  };

  return (
    <div className="p-6 users_list_container">
      <div className="flex justify-between items-center mb-6">
        <div className="flex items-center gap-4">
          <h2 className={`text-lg font-semibold mb-0 leading-none ${isDark ? 'text-surface-50' : 'text-surface-900'}`}>
            Contacts & Users
          </h2>
          <label className={`flex items-center gap-2 text-sm cursor-pointer leading-none ${isDark ? 'text-surface-300' : 'text-surface-600'}`}>
            <input 
              type="checkbox" 
              checked={showInactive} 
              onChange={e => setShowInactive(e.target.checked)} 
              className="rounded border-surface-300 text-primary-500 focus:ring-primary-500"
            />
            Show Inactive
          </label>
        </div>
        <div className="flex items-center gap-2">
          {visibleUsers.length > 0 && (
            <Button
              id="cul-btn-toggle-select"
              size="sm"
              variant={selectionMode ? 'secondary' : 'outline'}
              icon={selectionMode ? X : CheckSquare}
              onClick={() => {
                setSelectionMode(prev => !prev);
                setSelectedIds(new Set());
              }}
            >
              {selectionMode ? 'Cancel Select' : 'Bulk Delete'}
            </Button>
          )}
          <Button size="sm" icon={Plus} onClick={() => openForm()}>Add Contact</Button>
        </div>
      </div>

      {selectionMode && visibleUsers.length > 0 && (
        <div
          id="cul-bulk-toolbar"
          className={`mb-5 p-3 rounded-xl border flex flex-wrap items-center justify-between gap-3 ${
            isDark ? 'bg-surface-800/90 border-primary-500/40' : 'bg-primary-50/70 border-primary-200'
          }`}
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className={`text-xs font-semibold px-2 ${isDark ? 'text-surface-200' : 'text-surface-800'}`}>
              {selectedIds.size} of {visibleUsers.length} selected
            </span>
            <Button
              id="cul-btn-select-all"
              size="sm"
              variant="ghost"
              onClick={() => {
                const allSelected = visibleUsers.every(u => selectedIds.has(u.id));
                setSelectedIds(allSelected ? new Set() : new Set(visibleUsers.map(u => u.id)));
              }}
            >
              {visibleUsers.every(u => selectedIds.has(u.id))
                ? 'Deselect All'
                : `Select All (${visibleUsers.length})`}
            </Button>
            {contactOnlyVisible.length > 0 && contactOnlyVisible.length < visibleUsers.length && (
              <Button
                id="cul-btn-select-contact-only"
                size="sm"
                variant="ghost"
                onClick={() => setSelectedIds(new Set(contactOnlyVisible.map(u => u.id)))}
              >
                Select Contact Only ({contactOnlyVisible.length})
              </Button>
            )}
          </div>
          <Button
            id="cul-btn-delete-selected"
            size="sm"
            variant="danger"
            icon={Trash2}
            loading={bulkDeleting}
            disabled={selectedIds.size === 0 || bulkDeleting}
            onClick={handleBulkDelete}
          >
            Delete Selected ({selectedIds.size})
          </Button>
        </div>
      )}

      {(() => {
        if (!client) return null;
        const hasName = client.main_contact_name && client.main_contact_name !== 'Primary Account holder';
        const hasEmail = !!client.main_contact_email;
        const hasPhone = !!client.main_contact_phone;
        
        if (!hasName && !hasEmail && !hasPhone) return null;

        return (
          <div className={`mb-6 p-4 rounded-xl border ${isDark ? 'bg-surface-800/80 border-surface-700' : 'bg-surface-50 border-surface-200'}`}>
            <h3 className={`text-xs font-bold uppercase tracking-wider mb-3 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>Primary Account Contact</h3>
            <div className="flex flex-wrap gap-6 items-center">
              {hasName && (
                <div className="flex items-center gap-2">
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs ${isDark ? 'bg-primary-900/50 text-primary-400' : 'bg-primary-100 text-primary-700'}`}>
                    {client.main_contact_name.charAt(0)}
                  </div>
                  <span className={`font-medium ${isDark ? 'text-surface-100' : 'text-surface-900'}`}>{client.main_contact_name}</span>
                </div>
              )}
              {hasEmail && (
                <div className="flex items-center gap-2">
                  <Mail className={`w-4 h-4 ${isDark ? 'text-surface-400' : 'text-surface-500'}`} />
                  <a href={`mailto:${client.main_contact_email}`} className={`text-sm hover:underline ${isDark ? 'text-primary-400' : 'text-primary-600'}`}>{client.main_contact_email}</a>
                </div>
              )}
              {hasPhone && (
                <div className="flex items-center gap-2">
                  <Phone className={`w-4 h-4 ${isDark ? 'text-surface-400' : 'text-surface-500'}`} />
                  <span className={`text-sm ${isDark ? 'text-surface-300' : 'text-surface-600'}`}>{client.main_contact_phone}</span>
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {loading ? (
        <div className={`text-center py-8 ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>Loading contacts...</div>
      ) : visibleUsers.length === 0 ? (
        <div className={`text-center py-12 rounded-xl border border-dashed ${isDark ? 'border-surface-700 text-surface-500' : 'border-surface-200 text-surface-400'}`}>
          No active contacts found.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 users_grid">
          {visibleUsers.map(user => {
            const isSelected = selectedIds.has(user.id);
            return (
            <div
              key={user.id}
              onClick={selectionMode ? () => toggleSelect(user.id) : undefined}
              className={`p-4 rounded-xl border relative group user_card transition-colors ${
                selectionMode ? 'cursor-pointer' : ''
              } ${
                isSelected
                  ? isDark
                    ? 'bg-primary-950/30 border-primary-500 ring-1 ring-primary-500/30'
                    : 'bg-primary-50/50 border-primary-500 ring-1 ring-primary-500/30'
                  : isDark
                    ? 'bg-surface-800/50 border-surface-700'
                    : 'bg-white border-surface-200'
              } ${user.status !== 'Active' ? 'opacity-60' : ''}`}
            >
              <div className="flex justify-between items-start mb-2 gap-2">
                <div className="min-w-0 flex-1 flex items-start gap-2.5">
                  {selectionMode && (
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => toggleSelect(user.id)}
                      onClick={(e) => e.stopPropagation()}
                      aria-label={`Select ${user.name}`}
                      className="mt-1 rounded border-surface-300 text-primary-500 focus:ring-primary-500 cursor-pointer shrink-0"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className={`font-medium flex flex-wrap items-center gap-1.5 ${isDark ? 'text-surface-100' : 'text-surface-900'}`}>
                      <span className="break-words font-semibold text-sm leading-snug" title={user.name}>{user.name}</span>
                      {user.gender === 'F' && <span className="shrink-0 text-[10px] px-1.5 py-0.5 rounded font-bold bg-pink-500/10 text-pink-500">F</span>}
                      {user.gender === 'M' && <span className="shrink-0 text-[10px] px-1.5 py-0.5 rounded font-bold bg-blue-500/10 text-blue-500">M</span>}
                      {user.external_id ? (
                        <span className="shrink-0 text-[10px] px-1.5 py-0.5 rounded font-bold bg-green-500/10 text-green-500">App User</span>
                      ) : (
                        <span className="shrink-0 text-[10px] px-1.5 py-0.5 rounded font-bold bg-surface-500/10 text-surface-500">Contact Only</span>
                      )}
                    </div>
                    <div className={`text-xs mt-0.5 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>{user.role || 'No role'}</div>
                  </div>
                </div>
                <div className="shrink-0 flex items-center gap-1.5">
                  {!selectionMode && (
                    <div className="opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openForm(user)}
                        title="Edit contact"
                        className={`p-1 rounded-md transition-colors cursor-pointer ${isDark ? 'hover:bg-surface-700 text-surface-400 hover:text-white' : 'hover:bg-surface-100 text-surface-500 hover:text-surface-900'}`}
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(user.id)}
                        title="Remove contact"
                        className={`p-1 rounded-md transition-colors cursor-pointer ${isDark ? 'hover:bg-danger/20 text-surface-400 hover:text-danger' : 'hover:bg-danger/10 text-surface-500 hover:text-danger'}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                  <Badge status={user.status} size="sm">{user.status}</Badge>
                </div>
              </div>
              
              <div className={`text-sm mt-3 ${isDark ? 'text-surface-300' : 'text-surface-600'}`}>
                {(() => {
                  let displayEmail = user.email;
                  if (!displayEmail && client) {
                    if (client.main_contact_name && user.name === client.main_contact_name) displayEmail = client.main_contact_email;
                    else if (client.secondary_contact_name && user.name === client.secondary_contact_name) displayEmail = client.secondary_contact_email;
                  }
                  return displayEmail ? (
                    <div className="truncate">{displayEmail}</div>
                  ) : (
                    <div className="italic opacity-50 truncate">No email provided</div>
                  );
                })()}
                {user.last_contact_date ? (
                  <div className="flex items-center gap-1.5 mt-2 text-xs">
                    <span className="opacity-70">{user.external_id ? 'Last Login:' : 'Last Seen:'}</span>
                    {getChannelIcon(user.last_contact_channel)}
                    <span>{formatLastSeen(user.last_contact_date, client?.region ? REGION_TIMEZONE_MAP[client.region] : undefined)}</span>
                  </div>
                ) : user.external_id ? (
                  <div className={`flex items-center gap-1.5 mt-2 text-xs ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>
                    <Monitor className="w-3.5 h-3.5 opacity-70" />
                    <span>Last Login: Not recorded</span>
                  </div>
                ) : null}
                {user.description && (
                  <p className={`text-xs mt-2 italic line-clamp-2 client-user-description ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                    {user.description}
                  </p>
                )}
              </div>
            </div>
          );
          })}
        </div>
      )}

      {isFormOpen && (
        <UserFormModal 
          user={editingUser} 
          clientId={clientId} 
          onClose={() => setIsFormOpen(false)} 
          onSaved={(savedUser) => {
            setIsFormOpen(false);
            setEditingUser(null);
            if (savedUser?.status && savedUser.status !== 'Active') {
              setShowInactive(true);
            }
            if (savedUser?.id) {
              setUsers(prev => {
                const exists = prev.some(u => u.id === savedUser.id);
                return exists ? prev.map(u => (u.id === savedUser.id ? savedUser : u)) : [savedUser, ...prev];
              });
            }
            showToast?.({
              title: editingUser ? 'Contact Updated' : 'Contact Added',
              message: `${savedUser?.name || 'Contact'} saved successfully`,
              type: 'success'
            });
            fetchUsers();
            onUpdate?.();
          }} 
        />
      )}
    </div>
  );
}

function UserFormModal({ user, clientId, onClose, onSaved }) {
  const { isDark } = useTheme();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState(user || {
    name: '',
    email: '',
    role: '',
    description: '',
    gender: 'N/A',
    status: 'Active',
    last_contact_channel: '',
    last_contact_date: ''
  });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!form.name || !form.name.trim()) {
      setError('Contact name is required.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        ...form,
        name: form.name.trim(),
        email: form.email ? form.email.trim() : null,
        role: form.role ? form.role.trim() : null,
        last_contact_date: form.last_contact_date || null,
        last_contact_channel: form.last_contact_channel || null
      };

      const savedUser = user?.id
        ? await api.put(`/users/${user.id}`, payload)
        : await api.post(`/clients/${clientId}/users`, payload);
      onSaved(savedUser);
    } catch (err) {
      setError(err?.message || 'Error saving contact');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal isOpen={true} title={user ? 'Edit Contact' : 'Add Contact'} onClose={onClose}>
      <form id="cul-contact-form" onSubmit={handleSubmit} className="p-5 space-y-4">
        {error && (
          <div id="cul-error-banner" className="p-3 rounded-lg bg-danger/10 border border-danger/20 text-danger text-sm">
            {error}
          </div>
        )}
        <Input id="cul-input-name" label="Name *" value={form.name} onChange={e => setForm({...form, name: e.target.value})} required />
        <Input id="cul-input-email" label="Email" type="text" value={form.email || ''} onChange={e => setForm({...form, email: e.target.value})} />
        <Input id="cul-input-role" label="Role/Title" value={form.role || ''} onChange={e => setForm({...form, role: e.target.value})} />
        
        <div className="col-span-2">
          <label className={`block text-sm font-medium mb-1 ${isDark ? 'text-surface-300' : 'text-surface-700'}`}>About</label>
          <textarea
            value={form.description || ''}
            onChange={e => setForm({...form, description: e.target.value})}
            placeholder="Short note about this contact..."
            rows={2}
            className={`w-full rounded-lg text-sm px-3 py-2 border outline-none resize-none contact-description-input ${
              isDark ? 'bg-surface-800 border-surface-700 text-surface-100' : 'bg-white border-surface-300 text-surface-900'
            }`}
          />
        </div>
        
        <label className={`flex items-center gap-2 text-sm cursor-pointer text-surface-600 dark:text-surface-300`}>
          <input 
            type="checkbox" 
            checked={!!form.external_id} 
            onChange={e => setForm({...form, external_id: e.target.checked ? (form.external_id || 'Manual') : null})} 
            className="rounded border-surface-300 text-primary-500 focus:ring-primary-500"
          />
          App User (Has Platform Access)
        </label>
        
        <div className="grid grid-cols-2 gap-4">
          <Select 
            label="Gender" 
            value={form.gender || 'N/A'} 
            onChange={e => setForm({...form, gender: e.target.value})}
            options={[{value: 'N/A', label: 'N/A (Not Met)'}, {value: 'M', label: 'M (Blue)'}, {value: 'F', label: 'F (Pink)'}]}
          />
          <Select 
            label="Status" 
            value={form.status} 
            onChange={e => setForm({...form, status: e.target.value})}
            options={[{value: 'Active', label: 'Active'}, {value: 'Inactive', label: 'Inactive'}]}
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <Select
            label="Last Contact Channel"
            value={form.last_contact_channel || ''}
            onChange={e => setForm({...form, last_contact_channel: e.target.value})}
            options={[
              {value: '', label: 'None'},
              {value: 'Email', label: 'Email'},
              {value: 'Chat', label: 'Chat'},
              {value: 'Phone', label: 'Phone'},
              {value: 'Meeting', label: 'Meeting'},
              {value: 'Platform', label: 'Platform (Login)'}
            ]}
          />
          <Input 
            label="Last Contact Date" 
            type="date" 
            value={form.last_contact_date ? form.last_contact_date.split('T')[0] : ''} 
            onChange={e => setForm({...form, last_contact_date: e.target.value})} 
          />
        </div>

        <div className="flex justify-end gap-3 pt-4">
          <Button id="cul-btn-cancel" variant="ghost" type="button" onClick={onClose}>Cancel</Button>
          <Button id="cul-btn-submit" type="submit" loading={saving}>Save Contact</Button>
        </div>
      </form>
    </Modal>
  );
}
