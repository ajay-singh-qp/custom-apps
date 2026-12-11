'use client';
import { useState, useEffect, useContext, useMemo } from 'react';
import { useTheme } from '@/hooks/useTheme';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/api/client';
import { formatDate } from '@/utils/formatters';
import { 
  Award, 
  CheckCircle2, 
  Clock, 
  ExternalLink, 
  Plus, 
  Search, 
  ShieldCheck, 
  Filter, 
  UserCheck, 
  BookOpen, 
  Trash2, 
  Edit3, 
  Copy, 
  Check, 
  AlertCircle,
  X,
  Users,
  LayoutGrid,
  List,
  Sparkles,
  ChevronDown,
  ChevronRight,
  Globe
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { useSystemOptions } from '@/hooks/useSystemOptions';
import { useAlertModal } from '@/context/AlertModalContext';

const DEFAULT_CERT_CATEGORIES = [
  'Product Certification',
  'Methodology & Frameworks',
  'Industry Standards (CCSM)',
  'CRM & System Integrations',
  'Strategic Leadership & QBRs',
  'Domain & Research Analytics',
  'Security & Compliance'
];

export function CSMSkillsManager() {
  const { isDark } = useTheme();
  const { showConfirm, showAlert } = useAlertModal();
  const { user } = useAuth();
  const { labels: availableCategories } = useSystemOptions('certification_category', DEFAULT_CERT_CATEGORIES);

  const [certifications, setCertifications] = useState([]);
  const [skillsCatalog, setSkillsCatalog] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All'); // 'All', 'Verified', 'Pending'
  const [viewMode, setViewMode] = useState('by_certification'); // 'by_certification' | 'by_csm' | 'table'
  const [copiedId, setCopiedId] = useState(null);
  const [expandedCertIds, setExpandedCertIds] = useState(new Set());

  // Modals
  const [showAddCertModal, setShowAddCertModal] = useState(false);
  const [showAddSkillModal, setShowAddSkillModal] = useState(false);
  const [editingCert, setEditingCert] = useState(null);

  // Form states
  const [certForm, setCertForm] = useState({
    user_id: '',
    skill_id: '',
    skill_name: '',
    category: 'Product Certification',
    credential_url: '',
    issue_date: new Date().toISOString().split('T')[0],
    expiry_date: '',
    notes: '',
    is_verified: false
  });

  const [skillForm, setSkillForm] = useState({
    name: '',
    category: 'Product Certification',
    issuing_org: 'QuestionPro',
    description: ''
  });

  const isManagerOrAdmin = useMemo(() => {
    return ['Admin', 'Manager', 'Team Lead', 'Leadership'].includes(user?.role);
  }, [user]);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [certsRes, skillsRes, usersRes] = await Promise.all([
        api.get('/certifications').catch(() => []),
        api.get('/skills').catch(() => []),
        api.get('/admin/users').catch(() => [])
      ]);
      setCertifications(Array.isArray(certsRes) ? certsRes : []);
      setSkillsCatalog(Array.isArray(skillsRes) ? skillsRes : []);
      
      const csms = (Array.isArray(usersRes) ? usersRes : []).filter(u => ['CSM', 'Team Lead', 'Account Manager'].includes(u.role));
      setUsers(csms);
    } catch (err) {
      console.error('Failed to load skills data:', err);
      setCertifications([]);
      setSkillsCatalog([]);
      setUsers([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // Filtered certifications for flat table view
  const filteredCerts = useMemo(() => {
    return certifications.filter(c => {
      const q = search.toLowerCase();
      const matchesSearch = 
        (c.user_name || '').toLowerCase().includes(q) ||
        (c.skill_name || '').toLowerCase().includes(q) ||
        (c.catalog_issuing_org || '').toLowerCase().includes(q) ||
        (c.category || '').toLowerCase().includes(q);

      const matchesCat = selectedCategory === 'All' || c.category === selectedCategory;
      const matchesStatus = 
        statusFilter === 'All' || 
        (statusFilter === 'Verified' && Boolean(c.is_verified)) || 
        (statusFilter === 'Pending' && !c.is_verified);

      return matchesSearch && matchesCat && matchesStatus;
    });
  }, [certifications, search, selectedCategory, statusFilter]);

  // Categories list
  const categories = useMemo(() => {
    const set = new Set([...availableCategories, ...certifications.map(c => c.category).filter(Boolean)]);
    return ['All', ...Array.from(set)];
  }, [availableCategories, certifications]);

  // Synchronize viewMode for TL/Manager vs regular CSM
  useEffect(() => {
    if (user) {
      if (['Admin', 'Manager', 'Team Lead', 'Leadership'].includes(user.role)) {
        if (viewMode === 'my_completed' || viewMode === 'my_todo') {
          setViewMode('by_certification');
        }
      } else {
        if (viewMode === 'by_certification' || viewMode === 'by_csm' || viewMode === 'table') {
          setViewMode('my_completed');
        }
      }
    }
  }, [user, isManagerOrAdmin]);

  // Regular CSM: What I Did (My completed/submitted certs)
  const myCertifications = useMemo(() => {
    return certifications.filter(c => c.user_id === user?.id);
  }, [certifications, user]);

  const filteredMyCertifications = useMemo(() => {
    return myCertifications.filter(c => {
      const q = search.toLowerCase();
      const matchesSearch = 
        (c.skill_name || '').toLowerCase().includes(q) ||
        (c.catalog_issuing_org || '').toLowerCase().includes(q) ||
        (c.category || '').toLowerCase().includes(q) ||
        (c.notes || '').toLowerCase().includes(q);

      const matchesCat = selectedCategory === 'All' || c.category === selectedCategory;
      const matchesStatus = 
        statusFilter === 'All' || 
        (statusFilter === 'Verified' && Boolean(c.is_verified)) || 
        (statusFilter === 'Pending' && !c.is_verified);

      return matchesSearch && matchesCat && matchesStatus;
    });
  }, [myCertifications, search, selectedCategory, statusFilter]);

  // Regular CSM: What I Have to Do (Curated standards & requirements)
  const myToDoSkills = useMemo(() => {
    const verifiedSkillIds = new Set(myCertifications.filter(c => Boolean(c.is_verified)).map(c => c.skill_id).filter(Boolean));
    const verifiedSkillNames = new Set(myCertifications.filter(c => Boolean(c.is_verified)).map(c => (c.skill_name || '').toLowerCase().trim()));
    const pendingSkillIds = new Set(myCertifications.filter(c => !c.is_verified).map(c => c.skill_id).filter(Boolean));
    const pendingSkillNames = new Set(myCertifications.filter(c => !c.is_verified).map(c => (c.skill_name || '').toLowerCase().trim()));

    return skillsCatalog.map(skill => {
      const isCompleted = verifiedSkillIds.has(skill.id) || verifiedSkillNames.has((skill.name || '').toLowerCase().trim());
      const isPending = !isCompleted && (pendingSkillIds.has(skill.id) || pendingSkillNames.has((skill.name || '').toLowerCase().trim()));
      const certRecord = myCertifications.find(c => c.skill_id === skill.id || (c.skill_name || '').toLowerCase().trim() === (skill.name || '').toLowerCase().trim());

      return {
        ...skill,
        isCompleted,
        isPending,
        certRecord
      };
    }).filter(skill => {
      const q = search.toLowerCase();
      const matchesSearch = 
        skill.name.toLowerCase().includes(q) ||
        (skill.issuing_org || '').toLowerCase().includes(q) ||
        (skill.description || '').toLowerCase().includes(q) ||
        (skill.category || '').toLowerCase().includes(q);

      const matchesCat = selectedCategory === 'All' || skill.category === selectedCategory;
      const matchesStatus = 
        statusFilter === 'All' || 
        (statusFilter === 'Verified' && skill.isCompleted) || 
        (statusFilter === 'Pending' && skill.isPending);

      return matchesSearch && matchesCat && matchesStatus;
    });
  }, [skillsCatalog, myCertifications, search, selectedCategory, statusFilter]);

  // KPI Metrics (Governance for TL/Managers, Personal Growth for CSMs)
  const stats = useMemo(() => {
    if (isManagerOrAdmin) {
      const verified = certifications.filter(c => Boolean(c.is_verified)).length;
      const pending = certifications.filter(c => !c.is_verified).length;
      const uniqueCsms = new Set(certifications.map(c => c.user_id)).size;
      return {
        verified,
        pending,
        uniqueCsms,
        totalCatalog: skillsCatalog.length
      };
    } else {
      const myVerified = myCertifications.filter(c => Boolean(c.is_verified)).length;
      const myPending = myCertifications.filter(c => !c.is_verified).length;
      const completedSkillIds = new Set(myCertifications.filter(c => Boolean(c.is_verified)).map(c => c.skill_id).filter(Boolean));
      const remainingToDo = Math.max(0, skillsCatalog.length - completedSkillIds.size);
      const progressPercent = skillsCatalog.length > 0 ? Math.round((completedSkillIds.size / skillsCatalog.length) * 100) : 0;
      return {
        myVerified,
        myPending,
        remainingToDo,
        progressPercent,
        totalCatalog: skillsCatalog.length
      };
    }
  }, [certifications, skillsCatalog, isManagerOrAdmin, myCertifications]);

  // Toggle Verification Checkmark
  const handleToggleVerify = async (certId, currentStatus) => {
    if (!isManagerOrAdmin) return;
    try {
      const nextStatus = currentStatus === 1 ? 0 : 1;
      await api.patch(`/certifications/${certId}/verify`, { is_verified: nextStatus });
      setCertifications(prev => prev.map(c => c.id === certId ? { ...c, is_verified: nextStatus } : c));
    } catch (err) {
      showAlert({ title: 'Error', message: 'Failed to update verification checkmark', variant: 'error' });
    }
  };

  // Submit or Edit Certification
  const handleSaveCert = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        ...certForm,
        user_id: certForm.user_id ? parseInt(certForm.user_id, 10) : user?.id,
        skill_id: certForm.skill_id ? parseInt(certForm.skill_id, 10) : null,
        is_verified: certForm.is_verified ? 1 : 0
      };

      if (editingCert) {
        await api.put(`/certifications/${editingCert.id}`, payload);
      } else {
        await api.post('/certifications', payload);
      }

      setShowAddCertModal(false);
      setEditingCert(null);
      resetCertForm();
      fetchData();
      showAlert({
        title: 'Certification Saved',
        message: editingCert ? 'Certification details updated successfully.' : 'New CSM certification record successfully added.',
        variant: 'success'
      });
    } catch (err) {
      showAlert({ title: 'Submission Failed', message: err.message || 'Failed to save certification', variant: 'error' });
    }
  };

  // Delete Certification
  const handleDeleteCert = async (certId) => {
    const confirmed = await showConfirm({ 
      title: 'Remove Certification', 
      message: 'Are you sure you want to remove this certification record? This will revoke the checkmark.', 
      confirmText: 'Remove', 
      variant: 'error' 
    });
    if (!confirmed) return;
    try {
      await api.delete(`/certifications/${certId}`);
      setCertifications(prev => prev.filter(c => c.id !== certId));
      showAlert({ title: 'Removed', message: 'Certification record removed.', variant: 'success' });
    } catch (err) {
      showAlert({ title: 'Error', message: err.message || 'Failed to delete certification', variant: 'error' });
    }
  };

  // Delete Unrelated Certification Standard / Group
  const handleDeleteSkill = async (certItem) => {
    const isCatalogSkill = Number.isInteger(certItem.id);
    const linkedCerts = [...(certItem.verifiedCsms || []), ...(certItem.pendingCsms || [])];
    const confirmed = await showConfirm({
      title: 'Delete Certification',
      message: isCatalogSkill
        ? `Delete "${certItem.name}" from the certifications catalog?${linkedCerts.length > 0 ? ` This will also remove ${linkedCerts.length} linked CSM record(s).` : ''}`
        : `Remove all ${linkedCerts.length} record(s) for unrelated certification "${certItem.name}"?`,
      confirmText: 'Delete Certification',
      variant: 'error',
    });
    if (!confirmed) return;

    try {
      if (isCatalogSkill) {
        await api.delete(`/skills/${certItem.id}`);
        setSkillsCatalog((prev) => prev.filter((s) => Number(s.id) !== Number(certItem.id)));
        const normName = String(certItem.name || '').trim().toLowerCase();
        setCertifications((prev) =>
          prev.filter(
            (c) =>
              Number(c.skill_id) !== Number(certItem.id) &&
              String(c.skill_name || '').trim().toLowerCase() !== normName
          )
        );
      } else {
        await Promise.all(linkedCerts.map((c) => api.delete(`/certifications/${c.id}`)));
        const removedIds = new Set(linkedCerts.map((c) => Number(c.id)));
        setCertifications((prev) => prev.filter((c) => !removedIds.has(Number(c.id))));
      }
      showAlert({ title: 'Deleted', message: `"${certItem.name}" has been deleted.`, variant: 'success' });
    } catch (err) {
      showAlert({ title: 'Error', message: err.message || 'Failed to delete certification', variant: 'error' });
    }
  };

  // Add Skill to Catalog
  const handleCreateSkill = async (e) => {
    e.preventDefault();
    try {
      await api.post('/skills', skillForm);
      setShowAddSkillModal(false);
      setSkillForm({ name: '', category: 'Product Certification', issuing_org: 'QuestionPro', description: '' });
      fetchData();
      showAlert({ title: 'Skill Added', message: `Standard "${skillForm.name}" added to catalog.`, variant: 'success' });
    } catch (err) {
      showAlert({ title: 'Error', message: err.message || 'Failed to create skill standard', variant: 'error' });
    }
  };

  const resetCertForm = (prefillSkill = null, prefillUser = null) => {
    setCertForm({
      user_id: prefillUser ? String(prefillUser.id) : (user?.id ? String(user.id) : ''),
      skill_id: prefillSkill?.id ? String(prefillSkill.id) : '',
      skill_name: prefillSkill?.name || '',
      category: prefillSkill?.category || 'Product Certification',
      credential_url: '',
      issue_date: new Date().toISOString().split('T')[0],
      expiry_date: '',
      notes: '',
      is_verified: isManagerOrAdmin
    });
  };

  const copyToClipboard = (id, text) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const toggleExpandCert = (certKey) => {
    setExpandedCertIds(prev => {
      const next = new Set(prev);
      if (next.has(certKey)) next.delete(certKey);
      else next.add(certKey);
      return next;
    });
  };

  // ==========================================
  // VIEW MODE 1: BY CERTIFICATION STANDARD
  // (Group CSMs under each Certification Name)
  // ==========================================
  const certificationMatrix = useMemo(() => {
    const certMap = new Map();

    // Seed from catalog standards
    for (const s of (Array.isArray(skillsCatalog) ? skillsCatalog : [])) {
      const key = (s.name || '').trim().toLowerCase();
      certMap.set(key, {
        key,
        id: s.id,
        name: s.name,
        category: s.category || 'Product Certification',
        issuing_org: s.issuing_org || 'QuestionPro',
        description: s.description || '',
        completedCsms: [],
        pendingCsms: []
      });
    }

    // Populate from certification records
    for (const c of (Array.isArray(certifications) ? certifications : [])) {
      const key = (c.skill_name || '').trim().toLowerCase();
      if (!certMap.has(key)) {
        certMap.set(key, {
          key,
          id: c.skill_id || `adhoc-${key}`,
          name: c.skill_name,
          category: c.category || 'Product Certification',
          issuing_org: c.catalog_issuing_org || 'QuestionPro',
          description: '',
          completedCsms: [],
          pendingCsms: []
        });
      }
      const item = certMap.get(key);
      if (Boolean(c.is_verified)) {
        item.completedCsms.push(c);
      } else {
        item.pendingCsms.push(c);
      }
    }

    const list = Array.from(certMap.values());
    const csmUsers = users.filter(u => u.role === 'CSM' || u.role === 'Team Lead');

    return list
      .map(item => {
        // Find which CSMs have NOT completed this certification
        const completedUserIds = new Set(item.completedCsms.map(c => c.user_id));
        const uncompletedCsms = csmUsers.filter(u => !completedUserIds.has(u.id));
        const totalEligible = csmUsers.length || 1;
        const completionRate = Math.round((item.completedCsms.length / totalEligible) * 100);

        return {
          ...item,
          uncompletedCsms,
          completionRate,
          totalEligible
        };
      })
      .filter(item => {
        const q = search.toLowerCase();
        const matchesSearch = 
          item.name.toLowerCase().includes(q) ||
          item.issuing_org.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q) ||
          item.completedCsms.some(c => (c.user_name || '').toLowerCase().includes(q));

        const matchesCat = selectedCategory === 'All' || item.category === selectedCategory;
        const matchesStatus = 
          statusFilter === 'All' || 
          (statusFilter === 'Verified' && item.completedCsms.length > 0) || 
          (statusFilter === 'Pending' && item.pendingCsms.length > 0);

        return matchesSearch && matchesCat && matchesStatus;
      });
  }, [skillsCatalog, certifications, users, search, selectedCategory, statusFilter]);

  // ==========================================
  // VIEW MODE 2: BY CSM MEMBER
  // (Group Certifications under each CSM)
  // ==========================================
  const csmMemberMatrix = useMemo(() => {
    const csmUsers = users.filter(u => u.role === 'CSM' || u.role === 'Team Lead');

    return csmUsers
      .map(csm => {
        const csmCerts = certifications.filter(c => c.user_id === csm.id);
        const verifiedCerts = csmCerts.filter(c => Boolean(c.is_verified));
        const pendingCerts = csmCerts.filter(c => !c.is_verified);

        return {
          ...csm,
          allCerts: csmCerts,
          verifiedCerts,
          pendingCerts,
          totalCerts: csmCerts.length
        };
      })
      .filter(csm => {
        const q = search.toLowerCase();
        const matchesSearch = 
          csm.name.toLowerCase().includes(q) ||
          (csm.region || '').toLowerCase().includes(q) ||
          (csm.email || '').toLowerCase().includes(q) ||
          csm.allCerts.some(c => (c.skill_name || '').toLowerCase().includes(q));

        const matchesStatus = 
          statusFilter === 'All' ||
          (statusFilter === 'Verified' && csm.verifiedCerts.length > 0) ||
          (statusFilter === 'Pending' && csm.pendingCerts.length > 0);

        return matchesSearch && matchesStatus;
      });
  }, [users, certifications, search, statusFilter]);

  return (
    <div className={`p-6 max-w-7xl mx-auto space-y-6 ${isDark ? 'text-surface-100' : 'text-surface-800'}`}>
      
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b pb-5 border-surface-200 dark:border-surface-800">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="p-2.5 rounded-2xl bg-primary-500/10 text-primary-500 font-bold">
              <Award className="w-6 h-6" />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-black tracking-tight">
                  {isManagerOrAdmin ? 'CSM Skills & Certifications' : 'My Skills & Certifications'}
                </h1>
                <span className={`text-xs px-2.5 py-0.5 rounded-full font-semibold ${
                  isDark ? 'bg-primary-900/40 text-primary-300 border border-primary-700/50' : 'bg-primary-50 text-primary-700 border border-primary-200'
                }`}>
                  {isManagerOrAdmin ? 'Team Credential Governance' : 'CSM Professional Growth'}
                </span>
              </div>
              <p className={`text-xs mt-1 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                {isManagerOrAdmin
                  ? 'Track team credentials, audit verified completion checkmarks, and govern professional customer success standards.'
                  : 'Track your completed credentials, view verified checkmarks, and discover required standards to complete.'}
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {isManagerOrAdmin && (
            <Button
              variant="outline"
              size="sm"
              icon={BookOpen}
              onClick={() => setShowAddSkillModal(true)}
              className={isDark ? 'border-surface-700 hover:bg-surface-800' : 'border-surface-300 hover:bg-surface-100'}
            >
              Add Skill Standard
            </Button>
          )}

          <Button
            variant="primary"
            size="sm"
            icon={Plus}
            onClick={() => {
              resetCertForm();
              setEditingCert(null);
              setShowAddCertModal(true);
            }}
            className="shadow-lg shadow-primary-500/20 hover:shadow-primary-500/40"
          >
            Submit Certification
          </Button>
        </div>
      </div>

      {/* KPI Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {isManagerOrAdmin ? (
          <>
            <div className={`p-4 rounded-2xl border flex items-center gap-4 ${isDark ? 'bg-surface-900/50 border-surface-800' : 'bg-white border-surface-200 shadow-sm'}`}>
              <div className="p-3 rounded-xl bg-emerald-500/10 text-emerald-500">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div>
                <p className={`text-xs font-medium uppercase tracking-wider ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>Verified Certs</p>
                <p className="text-2xl font-bold text-emerald-500">{stats.verified}</p>
              </div>
            </div>

            <div className={`p-4 rounded-2xl border flex items-center gap-4 ${isDark ? 'bg-surface-900/50 border-surface-800' : 'bg-white border-surface-200 shadow-sm'}`}>
              <div className="p-3 rounded-xl bg-amber-500/10 text-amber-500">
                <Clock className="w-6 h-6" />
              </div>
              <div>
                <p className={`text-xs font-medium uppercase tracking-wider ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>Pending Review</p>
                <p className="text-2xl font-bold text-amber-500">{stats.pending}</p>
              </div>
            </div>

            <div className={`p-4 rounded-2xl border flex items-center gap-4 ${isDark ? 'bg-surface-900/50 border-surface-800' : 'bg-white border-surface-200 shadow-sm'}`}>
              <div className="p-3 rounded-xl bg-primary-500/10 text-primary-500">
                <UserCheck className="w-6 h-6" />
              </div>
              <div>
                <p className={`text-xs font-medium uppercase tracking-wider ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>Certified CSMs</p>
                <p className="text-2xl font-bold text-primary-500">{stats.uniqueCsms}</p>
              </div>
            </div>

            <div className={`p-4 rounded-2xl border flex items-center gap-4 ${isDark ? 'bg-surface-900/50 border-surface-800' : 'bg-white border-surface-200 shadow-sm'}`}>
              <div className="p-3 rounded-xl bg-purple-500/10 text-purple-500">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <div>
                <p className={`text-xs font-medium uppercase tracking-wider ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>Catalog Standards</p>
                <p className="text-2xl font-bold text-purple-500">{stats.totalCatalog}</p>
              </div>
            </div>
          </>
        ) : (
          <>
            <div className={`p-4 rounded-2xl border flex items-center gap-4 ${isDark ? 'bg-surface-900/50 border-surface-800' : 'bg-white border-surface-200 shadow-sm'}`}>
              <div className="p-3 rounded-xl bg-emerald-500/10 text-emerald-500">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div>
                <p className={`text-xs font-medium uppercase tracking-wider ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>What I Completed</p>
                <p className="text-2xl font-bold text-emerald-500">{stats.myVerified}</p>
              </div>
            </div>

            <div className={`p-4 rounded-2xl border flex items-center gap-4 ${isDark ? 'bg-surface-900/50 border-surface-800' : 'bg-white border-surface-200 shadow-sm'}`}>
              <div className="p-3 rounded-xl bg-amber-500/10 text-amber-500">
                <Clock className="w-6 h-6" />
              </div>
              <div>
                <p className={`text-xs font-medium uppercase tracking-wider ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>Pending Review</p>
                <p className="text-2xl font-bold text-amber-500">{stats.myPending}</p>
              </div>
            </div>

            <div className={`p-4 rounded-2xl border flex items-center gap-4 ${isDark ? 'bg-surface-900/50 border-surface-800' : 'bg-white border-surface-200 shadow-sm'}`}>
              <div className="p-3 rounded-xl bg-primary-500/10 text-primary-500">
                <BookOpen className="w-6 h-6" />
              </div>
              <div>
                <p className={`text-xs font-medium uppercase tracking-wider ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>Remaining To Do</p>
                <p className="text-2xl font-bold text-primary-500">{stats.remainingToDo}</p>
              </div>
            </div>

            <div className={`p-4 rounded-2xl border flex items-center gap-4 ${isDark ? 'bg-surface-900/50 border-surface-800' : 'bg-white border-surface-200 shadow-sm'}`}>
              <div className="p-3 rounded-xl bg-purple-500/10 text-purple-500">
                <Award className="w-6 h-6" />
              </div>
              <div className="flex-1">
                <div className="flex justify-between items-center mb-1">
                  <p className={`text-xs font-medium uppercase tracking-wider ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>Progress</p>
                  <span className="text-xs font-bold text-purple-400">{stats.progressPercent}%</span>
                </div>
                <div className="w-full h-2 rounded-full bg-surface-700 overflow-hidden">
                  <div 
                    className="h-full bg-purple-500 rounded-full transition-all duration-500" 
                    style={{ width: `${stats.progressPercent}%` }}
                  />
                </div>
              </div>
            </div>
          </>
        )}
      </div>

      {/* View Switcher & Search Bar */}
      <div className={`p-4 rounded-2xl border flex flex-col md:flex-row items-center justify-between gap-4 ${isDark ? 'bg-surface-900/40 border-surface-800' : 'bg-white border-surface-200 shadow-sm'}`}>
        
        {/* Left: View Switcher */}
        {isManagerOrAdmin ? (
          <div className={`flex rounded-xl p-1 border w-full md:w-auto ${isDark ? 'bg-surface-800 border-surface-700' : 'bg-surface-100 border-surface-200'}`}>
            <button
              onClick={() => setViewMode('by_certification')}
              className={`flex items-center gap-2 px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                viewMode === 'by_certification'
                  ? 'bg-primary-600 text-white shadow-sm'
                  : isDark ? 'text-surface-400 hover:text-white' : 'text-surface-600 hover:text-surface-900'
              }`}
            >
              <Award className="w-3.5 h-3.5" />
              By Certification (CSMs Completed)
            </button>

            <button
              onClick={() => setViewMode('by_csm')}
              className={`flex items-center gap-2 px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                viewMode === 'by_csm'
                  ? 'bg-primary-600 text-white shadow-sm'
                  : isDark ? 'text-surface-400 hover:text-white' : 'text-surface-600 hover:text-surface-900'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              By CSM Member
            </button>

            <button
              onClick={() => setViewMode('table')}
              className={`flex items-center gap-2 px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                viewMode === 'table'
                  ? 'bg-primary-600 text-white shadow-sm'
                  : isDark ? 'text-surface-400 hover:text-white' : 'text-surface-600 hover:text-surface-900'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              All Records
            </button>
          </div>
        ) : (
          <div className={`flex rounded-xl p-1 border w-full md:w-auto ${isDark ? 'bg-surface-800 border-surface-700' : 'bg-surface-100 border-surface-200'}`}>
            <button
              onClick={() => setViewMode('my_completed')}
              className={`flex items-center gap-2 px-3.5 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                viewMode === 'my_completed'
                  ? 'bg-primary-600 text-white shadow-sm'
                  : isDark ? 'text-surface-400 hover:text-white' : 'text-surface-600 hover:text-surface-900'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              What I Did ({myCertifications.length})
            </button>

            <button
              onClick={() => setViewMode('my_todo')}
              className={`flex items-center gap-2 px-3.5 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                viewMode === 'my_todo'
                  ? 'bg-primary-600 text-white shadow-sm'
                  : isDark ? 'text-surface-400 hover:text-white' : 'text-surface-600 hover:text-surface-900'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5 text-primary-400" />
              What I Have to Do ({stats.remainingToDo || 0})
            </button>
          </div>
        )}

        {/* Right: Search & Filters */}
        <div className="flex items-center gap-3 w-full md:w-auto flex-wrap">
          <div className="relative w-full md:w-64">
            <Search className={`w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 ${isDark ? 'text-surface-500' : 'text-surface-400'}`} />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search cert, CSM, org..."
              className={`w-full pl-9 pr-3 py-1.5 text-xs rounded-xl border focus:outline-none focus:ring-2 focus:ring-primary-500 ${
                isDark 
                  ? 'bg-surface-800/60 border-surface-700 text-surface-100 placeholder-surface-500' 
                  : 'bg-surface-50 border-surface-300 text-surface-900 placeholder-surface-400'
              }`}
            />
          </div>

          {/* Status Tabs */}
          <div className={`flex rounded-xl p-1 border ${isDark ? 'bg-surface-800 border-surface-700' : 'bg-surface-100 border-surface-200'}`}>
            {['All', 'Verified', 'Pending'].map((st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                  statusFilter === st
                    ? isDark ? 'bg-primary-600 text-white' : 'bg-white text-primary-700 shadow-sm'
                    : isDark ? 'text-surface-400 hover:text-surface-200' : 'text-surface-600 hover:text-surface-900'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          {/* Category Dropdown */}
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className={`px-3 py-1.5 text-xs font-medium rounded-xl border focus:outline-none focus:ring-2 focus:ring-primary-500 ${
              isDark 
                ? 'bg-surface-800 border-surface-700 text-surface-200' 
                : 'bg-white border-surface-300 text-surface-700'
            }`}
          >
            {categories.map((cat) => (
              <option key={cat} value={cat}>Category: {cat}</option>
            ))}
          </select>
        </div>
      </div>

      {/* ========================================================= */}
      {/* VIEW 1: BY CERTIFICATION (CSMs under Certification Name) */}
      {/* ========================================================= */}
      {viewMode === 'by_certification' && (
        <div className="space-y-4">
          {loading ? (
            <div className="p-12 text-center text-sm opacity-60">Loading certification matrix...</div>
          ) : certificationMatrix.length === 0 ? (
            <div className={`p-12 text-center rounded-2xl border ${isDark ? 'bg-surface-900/40 border-surface-800' : 'bg-white border-surface-200'}`}>
              <Award className="w-10 h-10 mx-auto mb-2 opacity-30 text-primary-500" />
              <p className="font-bold">No certifications match your search</p>
              <p className="text-xs text-surface-500 mt-1">Try clearing filters or add a new skill standard.</p>
            </div>
          ) : (
            certificationMatrix.map((certItem) => {
              const isExpanded = expandedCertIds.has(certItem.key);
              const completedCount = certItem.completedCsms.length;
              const pendingCount = certItem.pendingCsms.length;

              return (
                <div
                  key={certItem.key}
                  className={`rounded-2xl border transition-all duration-300 overflow-hidden ${
                    isDark ? 'bg-surface-900/40 border-surface-800 shadow-lg' : 'bg-white border-surface-200 shadow-sm'
                  }`}
                >
                  {/* Certification Header */}
                  <div
                    onClick={() => toggleExpandCert(certItem.key)}
                    className={`p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 cursor-pointer transition-colors ${
                      isDark ? 'hover:bg-surface-800/40' : 'hover:bg-surface-50/70'
                    }`}
                  >
                    <div className="flex items-start gap-3.5">
                      <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-primary-500/20 to-indigo-500/20 text-primary-400 flex items-center justify-center font-bold flex-shrink-0 mt-0.5 border border-primary-500/30">
                        <Award className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="font-black text-lg">{certItem.name}</h3>
                          <Badge variant="primary" className="text-xs px-2 py-0.5">
                            {certItem.issuing_org}
                          </Badge>
                          <span className={`text-[11px] px-2 py-0.5 rounded-full font-medium ${
                            isDark ? 'bg-surface-800 text-surface-300 border border-surface-700' : 'bg-surface-100 text-surface-600 border border-surface-200'
                          }`}>
                            {certItem.category}
                          </span>
                        </div>
                        {certItem.description && (
                          <p className={`text-xs mt-1 max-w-2xl line-clamp-1 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                            {certItem.description}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-4 flex-wrap">
                      {/* Metric & Progress Pill */}
                      <div className="flex items-center gap-3">
                        <div className="text-right">
                          <div className="flex items-center gap-1.5 justify-end">
                            <span className="text-sm font-black text-emerald-500">
                              {completedCount} CSM{completedCount === 1 ? '' : 's'} Completed
                            </span>
                            {pendingCount > 0 && (
                              <span className="text-xs font-bold text-amber-500">
                                ({pendingCount} Pending)
                              </span>
                            )}
                          </div>
                          <span className={`text-[11px] ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                            {certItem.completionRate}% Team Coverage
                          </span>
                        </div>
                        
                        <div className="w-16 h-2 rounded-full bg-surface-700/30 overflow-hidden">
                          <div 
                            className="h-full bg-gradient-to-r from-emerald-500 to-teal-400 rounded-full"
                            style={{ width: `${certItem.completionRate}%` }}
                          />
                        </div>
                      </div>

                      {/* Quick Record Credential & Delete Standard Buttons */}
                      {isManagerOrAdmin && (
                        <>
                          <Button
                            variant="outline"
                            size="sm"
                            icon={Plus}
                            onClick={(e) => {
                              e.stopPropagation();
                              resetCertForm(certItem);
                              setShowAddCertModal(true);
                            }}
                            className="text-xs"
                          >
                            Record for CSM
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            icon={Trash2}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteSkill(certItem);
                            }}
                            className="text-xs text-rose-500 hover:text-rose-400 hover:bg-rose-500/10"
                            title="Delete unrelated certification"
                          >
                            Delete
                          </Button>
                        </>
                      )}

                      <div className={`p-1.5 rounded-lg ${isDark ? 'hover:bg-surface-700' : 'hover:bg-surface-200'}`}>
                        {isExpanded ? <ChevronDown className="w-5 h-5 text-surface-400" /> : <ChevronRight className="w-5 h-5 text-surface-400" />}
                      </div>
                    </div>
                  </div>

                  {/* Certified CSMs List (Always visible or expandable) */}
                  <div className={`border-t px-6 py-4 space-y-3 ${
                    isDark ? 'bg-surface-950/40 border-surface-800' : 'bg-surface-50/50 border-surface-200'
                  }`}>
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-primary-400 flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                        CSMs Holding This Certification ({completedCount})
                      </h4>
                      {isExpanded && certItem.uncompletedCsms.length > 0 && (
                        <span className={`text-[11px] ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                          {certItem.uncompletedCsms.length} CSMs have not completed this yet
                        </span>
                      )}
                    </div>

                    {completedCount === 0 && pendingCount === 0 ? (
                      <div className={`p-4 rounded-xl border text-center text-xs ${
                        isDark ? 'bg-surface-900/60 border-surface-800 text-surface-400' : 'bg-white border-surface-200 text-surface-500'
                      }`}>
                        No CSM has completed this certification yet. Click <strong>"Record for CSM"</strong> to submit verification.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                        {/* Completed CSMs */}
                        {certItem.completedCsms.map((cert) => (
                          <div
                            key={cert.id}
                            className={`p-3.5 rounded-xl border flex items-start justify-between gap-3 transition-all ${
                              isDark ? 'bg-surface-900 border-surface-800 hover:border-emerald-500/40' : 'bg-white border-surface-200 hover:border-emerald-400 shadow-sm'
                            }`}
                          >
                            <div className="flex items-start gap-2.5 min-w-0">
                              <div className="w-8 h-8 rounded-full bg-emerald-500/15 text-emerald-400 font-bold flex items-center justify-center text-xs flex-shrink-0 mt-0.5 border border-emerald-500/30">
                                {cert.user_name ? cert.user_name.charAt(0).toUpperCase() : 'U'}
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-bold text-sm truncate">{cert.user_name}</span>
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" title="Verified Credential" />
                                </div>
                                <div className={`text-[11px] mt-0.5 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                                  {cert.issue_date ? `Earned: ${cert.issue_date}` : 'Verified'}
                                </div>
                                {cert.credential_url && (
                                  <div className="mt-1 flex items-center gap-1 text-[11px]">
                                    <a
                                      href={cert.credential_url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="text-primary-400 hover:underline inline-flex items-center gap-1 truncate"
                                      title={cert.credential_url}
                                    >
                                      <ExternalLink className="w-3 h-3 flex-shrink-0" />
                                      <span className="truncate">View Credential</span>
                                    </a>
                                  </div>
                                )}
                              </div>
                            </div>

                            {/* Checkmark Status & Actions */}
                            <div className="flex items-center gap-1">
                              {isManagerOrAdmin && (
                                <>
                                  <button
                                    onClick={() => handleToggleVerify(cert.id, cert.is_verified)}
                                    title="Verified Checkmark (Click to revoke)"
                                    className="p-1 rounded-lg text-emerald-400 hover:bg-emerald-500/10 transition-colors"
                                  >
                                    <Check className="w-4 h-4 font-bold" />
                                  </button>
                                  <button
                                    onClick={() => handleDeleteCert(cert.id)}
                                    title="Delete certification"
                                    className="p-1 rounded-lg text-rose-400 hover:bg-rose-500/10 transition-colors"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        ))}

                        {/* Pending CSMs */}
                        {certItem.pendingCsms.map((cert) => (
                          <div
                            key={cert.id}
                            className={`p-3.5 rounded-xl border flex items-start justify-between gap-3 transition-all ${
                              isDark ? 'bg-surface-900 border-amber-500/30 hover:border-amber-500/60' : 'bg-amber-50/50 border-amber-200 hover:border-amber-400 shadow-sm'
                            }`}
                          >
                            <div className="flex items-start gap-2.5 min-w-0">
                              <div className="w-8 h-8 rounded-full bg-amber-500/15 text-amber-500 font-bold flex items-center justify-center text-xs flex-shrink-0 mt-0.5 border border-amber-500/30">
                                {cert.user_name ? cert.user_name.charAt(0).toUpperCase() : 'U'}
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-bold text-sm truncate">{cert.user_name}</span>
                                  <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-400">
                                    PENDING
                                  </span>
                                </div>
                                <div className={`text-[11px] mt-0.5 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                                  Awaiting Review
                                </div>
                                {cert.credential_url && (
                                  <div className="mt-1 flex items-center gap-1 text-[11px]">
                                    <a
                                      href={cert.credential_url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="text-primary-400 hover:underline inline-flex items-center gap-1 truncate"
                                    >
                                      <ExternalLink className="w-3 h-3 flex-shrink-0" />
                                      <span className="truncate">Verify Link</span>
                                    </a>
                                  </div>
                                )}
                              </div>
                            </div>

                            {isManagerOrAdmin && (
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  onClick={() => handleToggleVerify(cert.id, 0)}
                                  className="px-2.5 py-1 text-xs font-bold rounded-lg bg-emerald-600 text-white hover:bg-emerald-500 transition-colors flex items-center gap-1"
                                  title="Approve and mark verified"
                                >
                                  <Check className="w-3 h-3" />
                                  Approve
                                </button>
                                <button
                                  onClick={() => handleDeleteCert(cert.id)}
                                  className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/10 transition-colors"
                                  title="Delete unrelated certification record"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Skill Gap Section (Collapsible) */}
                    {isExpanded && isManagerOrAdmin && certItem.uncompletedCsms.length > 0 && (
                      <div className="pt-3 border-t border-surface-800/40">
                        <h5 className={`text-[11px] font-bold uppercase tracking-wider mb-2 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                          Eligible CSMs Pending Certification ({certItem.uncompletedCsms.length})
                        </h5>
                        <div className="flex flex-wrap gap-2">
                          {certItem.uncompletedCsms.map((csm) => (
                            <button
                              key={csm.id}
                              onClick={() => {
                                resetCertForm(certItem, csm);
                                setShowAddCertModal(true);
                              }}
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-lg border transition-all cursor-pointer ${
                                isDark 
                                  ? 'bg-surface-900 border-surface-700 hover:border-primary-500 text-surface-300 hover:text-white' 
                                  : 'bg-white border-surface-300 hover:border-primary-500 text-surface-700'
                              }`}
                              title={`Click to record certification for ${csm.name}`}
                            >
                              <Plus className="w-3 h-3 text-primary-400" />
                              <span>{csm.name}</span>
                              {csm.region && (
                                <span className="text-[10px] opacity-60">({csm.region})</span>
                              )}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* ========================================================= */}
      {/* VIEW 2: BY CSM MEMBER (Certifications under each CSM)     */}
      {/* ========================================================= */}
      {viewMode === 'by_csm' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {csmMemberMatrix.map((csm) => (
            <div
              key={csm.id}
              className={`p-5 rounded-2xl border flex flex-col justify-between transition-all duration-300 hover:shadow-xl ${
                isDark ? 'bg-surface-900/40 border-surface-800 hover:border-primary-500/30' : 'bg-white border-surface-200 hover:border-primary-200 shadow-sm'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-3 mb-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-primary-600/30 to-indigo-600/30 text-primary-300 font-black flex items-center justify-center text-sm border border-white/10">
                      {csm.name.split(' ').map(n => n[0]).join('')}
                    </div>
                    <div>
                      <h3 className="font-bold text-base">{csm.name}</h3>
                      <div className={`text-xs mt-0.5 flex items-center gap-1.5 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                        <Globe className="w-3 h-3" />
                        <span>{csm.region || 'No Region'}</span>
                        <span>•</span>
                        <span>{csm.role}</span>
                      </div>
                    </div>
                  </div>

                  <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${
                    csm.verifiedCerts.length > 0 
                      ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30' 
                      : 'bg-surface-800 text-surface-400'
                  }`}>
                    {csm.verifiedCerts.length} Verified
                  </span>
                </div>

                {/* Certifications badges */}
                <div className="space-y-2 mb-4">
                  <span className={`text-[11px] font-bold uppercase tracking-wider block ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                    Certifications &amp; Credentials:
                  </span>
                  {csm.allCerts.length === 0 ? (
                    <p className={`text-xs italic ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>
                      No certifications registered yet.
                    </p>
                  ) : (
                    <div className="flex flex-col gap-1.5">
                      {csm.allCerts.map((cert) => (
                        <div
                          key={cert.id}
                          className={`p-2 rounded-lg border text-xs flex items-center justify-between gap-2 ${
                            Boolean(cert.is_verified)
                              ? isDark ? 'bg-surface-900 border-surface-800' : 'bg-surface-50 border-surface-200'
                              : isDark ? 'bg-amber-500/10 border-amber-500/30' : 'bg-amber-50 border-amber-200'
                          }`}
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            {Boolean(cert.is_verified) ? (
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
                            ) : (
                              <Clock className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
                            )}
                            <span className="font-semibold truncate">{cert.skill_name}</span>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            {cert.credential_url && (
                              <a
                                href={cert.credential_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-primary-400 hover:text-primary-300"
                                title="Open credential"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                            )}
                            {isManagerOrAdmin && (
                              <button
                                onClick={() => handleDeleteCert(cert.id)}
                                className="p-1 rounded text-rose-400 hover:bg-rose-500/10 transition-colors"
                                title="Delete certification record"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {isManagerOrAdmin && (
                <Button
                  variant="outline"
                  size="sm"
                  icon={Plus}
                  onClick={() => {
                    resetCertForm(null, csm);
                    setShowAddCertModal(true);
                  }}
                  className="w-full justify-center text-xs mt-2"
                >
                  Add Credential for {csm.name.split(' ')[0]}
                </Button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* ========================================================= */}
      {/* VIEW 3: FLAT ALL RECORDS TABLE                            */}
      {/* ========================================================= */}
      {viewMode === 'table' && (
        <div className={`rounded-2xl border overflow-hidden ${isDark ? 'bg-surface-900/40 border-surface-800' : 'bg-white border-surface-200 shadow-sm'}`}>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className={`border-b text-xs uppercase font-bold tracking-wider ${isDark ? 'bg-surface-800/50 border-surface-800 text-surface-400' : 'bg-surface-50 border-surface-200 text-surface-600'}`}>
                <tr>
                  <th className="py-3.5 px-4">CSM / Member</th>
                  <th className="py-3.5 px-4">Certification & Skill</th>
                  <th className="py-3.5 px-4">Issuing Org</th>
                  <th className="py-3.5 px-4">Credential Link</th>
                  <th className="py-3.5 px-4">Issue Date</th>
                  <th className="py-3.5 px-4 text-center">Status / Checkmark</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className={`divide-y ${isDark ? 'divide-surface-800' : 'divide-surface-200'}`}>
                {loading ? (
                  <tr>
                    <td colSpan="7" className="py-12 text-center text-surface-500">
                      Loading certification matrix...
                    </td>
                  </tr>
                ) : filteredCerts.length === 0 ? (
                  <tr>
                    <td colSpan="7" className="py-12 text-center text-surface-500">
                      No certifications found matching your filters.
                    </td>
                  </tr>
                ) : (
                  filteredCerts.map((cert) => (
                    <tr 
                      key={cert.id} 
                      className={`transition-colors ${isDark ? 'hover:bg-surface-800/40' : 'hover:bg-surface-50/80'}`}
                    >
                      <td className="py-4 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full bg-primary-500/20 text-primary-500 font-bold flex items-center justify-center text-xs">
                            {cert.user_name ? cert.user_name.charAt(0).toUpperCase() : 'U'}
                          </div>
                          <div>
                            <p className="font-semibold">{cert.user_name || 'CSM Member'}</p>
                            <p className={`text-xs ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>{cert.user_role || 'CSM'}</p>
                          </div>
                        </div>
                      </td>

                      <td className="py-4 px-4">
                        <div className="font-medium text-surface-900 dark:text-surface-100">{cert.skill_name}</div>
                        <span className={`inline-block text-[11px] px-2 py-0.5 rounded-full mt-1 ${
                          isDark ? 'bg-surface-800 text-surface-300' : 'bg-surface-100 text-surface-600'
                        }`}>
                          {cert.category}
                        </span>
                      </td>

                      <td className="py-4 px-4 whitespace-nowrap">
                        <span className="font-medium">{cert.catalog_issuing_org || 'QuestionPro'}</span>
                      </td>

                      <td className="py-4 px-4">
                        {cert.credential_url ? (
                          <div className="flex items-center gap-2 max-w-xs">
                            <a
                              href={cert.credential_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-primary-500 hover:text-primary-400 font-medium inline-flex items-center gap-1.5 truncate text-xs hover:underline"
                              title={cert.credential_url}
                            >
                              <ExternalLink className="w-3.5 h-3.5 flex-shrink-0" />
                              <span className="truncate">{cert.credential_url.replace(/^https?:\/\//, '')}</span>
                            </a>
                            <button
                              onClick={() => copyToClipboard(cert.id, cert.credential_url)}
                              className={`p-1 rounded transition-colors ${isDark ? 'hover:bg-surface-700 text-surface-400' : 'hover:bg-surface-200 text-surface-500'}`}
                              title="Copy link"
                            >
                              {copiedId === cert.id ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                            </button>
                          </div>
                        ) : (
                          <span className={`text-xs italic ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>
                            No link submitted
                          </span>
                        )}
                      </td>

                      <td className="py-4 px-4 whitespace-nowrap text-xs">
                        <div>Issued: {cert.issue_date ? formatDate(cert.issue_date) : 'N/A'}</div>
                        {cert.expiry_date && (
                          <div className={isDark ? 'text-surface-400' : 'text-surface-500'}>
                            Expires: {formatDate(cert.expiry_date)}
                          </div>
                        )}
                      </td>

                      <td className="py-4 px-4 whitespace-nowrap text-center">
                        {isManagerOrAdmin ? (
                          <button
                            onClick={() => handleToggleVerify(cert.id, cert.is_verified)}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer transition-all shadow-sm ${
                              Boolean(cert.is_verified)
                                ? 'bg-emerald-500/15 text-emerald-500 hover:bg-emerald-500/25 border border-emerald-500/30'
                                : 'bg-amber-500/15 text-amber-500 hover:bg-amber-500/25 border border-amber-500/30'
                            }`}
                          >
                            {Boolean(cert.is_verified) ? (
                              <>
                                <CheckCircle2 className="w-4 h-4" />
                                Verified Checkmark
                              </>
                            ) : (
                              <>
                                <Clock className="w-4 h-4" />
                                Click to Verify
                              </>
                            )}
                          </button>
                        ) : (
                          <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold ${
                            Boolean(cert.is_verified) ? 'bg-emerald-500/15 text-emerald-500' : 'bg-amber-500/15 text-amber-500'
                          }`}>
                            {Boolean(cert.is_verified) ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Clock className="w-3.5 h-3.5" />}
                            {Boolean(cert.is_verified) ? 'Verified' : 'Pending'}
                          </span>
                        )}
                      </td>

                      <td className="py-4 px-4 whitespace-nowrap text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={() => {
                              setEditingCert(cert);
                              setCertForm({
                                user_id: String(cert.user_id),
                                skill_id: cert.skill_id ? String(cert.skill_id) : '',
                                skill_name: cert.skill_name || '',
                                category: cert.category || 'Product Certification',
                                credential_url: cert.credential_url || '',
                                issue_date: cert.issue_date || '',
                                expiry_date: cert.expiry_date || '',
                                notes: cert.notes || '',
                                is_verified: Boolean(cert.is_verified)
                              });
                              setShowAddCertModal(true);
                            }}
                            className={`p-1.5 rounded-lg transition-colors ${isDark ? 'hover:bg-surface-700 text-surface-400' : 'hover:bg-surface-100 text-surface-600'}`}
                            title="Edit"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>

                          {(isManagerOrAdmin || cert.user_id === user?.id) && (
                            <button
                              onClick={() => handleDeleteCert(cert.id)}
                              className={`p-1.5 rounded-lg transition-colors ${isDark ? 'hover:bg-rose-500/20 text-rose-400' : 'hover:bg-rose-50 text-rose-600'}`}
                              title="Delete"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* VIEW: WHAT I DID (My Completed / Submitted Certifications)*/}
      {/* ========================================================= */}
      {!isManagerOrAdmin && viewMode === 'my_completed' && (
        <div className="space-y-4">
          {loading ? (
            <div className="p-12 text-center text-sm opacity-60">Loading your completed credentials...</div>
          ) : filteredMyCertifications.length === 0 ? (
            <div className={`p-12 text-center rounded-2xl border ${isDark ? 'bg-surface-900/40 border-surface-800' : 'bg-white border-surface-200'}`}>
              <Award className="w-12 h-12 mx-auto mb-3 opacity-30 text-primary-500" />
              <h3 className="text-base font-bold">No completed credentials found</h3>
              <p className={`text-xs mt-1 max-w-md mx-auto ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                {search || selectedCategory !== 'All' || statusFilter !== 'All'
                  ? 'No certifications match your active search or category filters.'
                  : 'You have not submitted any completed certifications yet. Explore "What I Have to Do" to review required standards and claim your credentials.'}
              </p>
              <div className="mt-4 flex items-center justify-center gap-2">
                {search || selectedCategory !== 'All' || statusFilter !== 'All' ? (
                  <Button size="sm" variant="outline" onClick={() => { setSearch(''); setSelectedCategory('All'); setStatusFilter('All'); }}>
                    Clear Filters
                  </Button>
                ) : (
                  <Button size="sm" variant="primary" icon={BookOpen} onClick={() => setViewMode('my_todo')}>
                    View What I Have to Do
                  </Button>
                )}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredMyCertifications.map((cert) => {
                const isVerified = Boolean(cert.is_verified);
                return (
                  <div
                    key={cert.id}
                    className={`p-5 rounded-2xl border flex flex-col justify-between transition-all duration-200 shadow-sm ${
                      isDark 
                        ? 'bg-surface-900/40 border-surface-800 hover:border-surface-700' 
                        : 'bg-white border-surface-200 hover:border-surface-300'
                    }`}
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                          <div className={`p-2.5 rounded-xl ${
                            isVerified ? 'bg-emerald-500/10 text-emerald-500' : 'bg-amber-500/10 text-amber-500'
                          }`}>
                            <Award className="w-5 h-5" />
                          </div>
                          <div>
                            <h4 className="font-bold text-base leading-snug">{cert.skill_name}</h4>
                            <p className={`text-xs ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                              {cert.catalog_issuing_org || 'QuestionPro'} • {cert.category}
                            </p>
                          </div>
                        </div>

                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold shrink-0 ${
                          isVerified 
                            ? 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20' 
                            : 'bg-amber-500/10 text-amber-500 border border-amber-500/20'
                        }`}>
                          {isVerified ? (
                            <>
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Verified
                            </>
                          ) : (
                            <>
                              <Clock className="w-3.5 h-3.5" />
                              Pending Review
                            </>
                          )}
                        </span>
                      </div>

                      {isVerified ? (
                        <div className={`p-2.5 rounded-xl text-xs flex items-center gap-2 ${
                          isDark ? 'bg-emerald-950/20 text-emerald-300 border border-emerald-800/30' : 'bg-emerald-50 text-emerald-800 border border-emerald-100'
                        }`}>
                          <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
                          <span>
                            Verified checkmark awarded by <strong>{cert.verified_by_name || 'Team Lead'}</strong>
                            {cert.verified_at && ` on ${cert.verified_at.slice(0, 10)}`}
                          </span>
                        </div>
                      ) : (
                        <div className={`p-2.5 rounded-xl text-xs flex items-center gap-2 ${
                          isDark ? 'bg-amber-950/20 text-amber-300 border border-amber-800/30' : 'bg-amber-50 text-amber-800 border border-amber-100'
                        }`}>
                          <Clock className="w-4 h-4 text-amber-500 shrink-0" />
                          <span>Submitted for Team Lead / Manager review. Checkmark will display once verified.</span>
                        </div>
                      )}

                      <div className="grid grid-cols-2 gap-2 text-xs pt-1">
                        <div>
                          <span className="block text-[10px] uppercase font-bold text-surface-500">Earned Date</span>
                          <span className="font-medium">{cert.issue_date || 'N/A'}</span>
                        </div>
                        <div>
                          <span className="block text-[10px] uppercase font-bold text-surface-500">Validity</span>
                          <span className="font-medium">{cert.expiry_date || 'Lifetime / No Expiry'}</span>
                        </div>
                      </div>

                      {cert.notes && (
                        <p className={`text-xs italic pt-1 ${isDark ? 'text-surface-400' : 'text-surface-600'}`}>
                          "{cert.notes}"
                        </p>
                      )}
                    </div>

                    <div className="flex items-center justify-between pt-4 mt-4 border-t border-surface-200 dark:border-surface-800">
                      {cert.credential_url ? (
                        <a
                          href={cert.credential_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary-500 hover:text-primary-400"
                        >
                          <span>View Credential Proof</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      ) : (
                        <span className="text-xs text-surface-500">No verification link provided</span>
                      )}

                      <div className="flex items-center gap-1.5">
                        <Button
                          size="sm"
                          variant="ghost"
                          icon={Edit3}
                          onClick={() => {
                            setEditingCert(cert);
                            setCertForm({
                              user_id: String(cert.user_id),
                              skill_id: cert.skill_id ? String(cert.skill_id) : '',
                              skill_name: cert.skill_name || '',
                              category: cert.category || 'Product Certification',
                              credential_url: cert.credential_url || '',
                              issue_date: cert.issue_date || '',
                              expiry_date: cert.expiry_date || '',
                              notes: cert.notes || '',
                              is_verified: Boolean(cert.is_verified)
                            });
                            setShowAddCertModal(true);
                          }}
                          title="Edit certification"
                        />
                        <Button
                          size="sm"
                          variant="ghost"
                          icon={Trash2}
                          onClick={() => handleDeleteCert(cert.id)}
                          className="text-rose-500 hover:text-rose-600 hover:bg-rose-500/10"
                          title="Delete record"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ========================================================= */}
      {/* VIEW: WHAT I HAVE TO DO (Curated Standards & Requirements)*/}
      {/* ========================================================= */}
      {!isManagerOrAdmin && viewMode === 'my_todo' && (
        <div className="space-y-4">
          {loading ? (
            <div className="p-12 text-center text-sm opacity-60">Loading available skill standards...</div>
          ) : myToDoSkills.length === 0 ? (
            <div className={`p-12 text-center rounded-2xl border ${isDark ? 'bg-surface-900/40 border-surface-800' : 'bg-white border-surface-200'}`}>
              <CheckCircle2 className="w-12 h-12 mx-auto mb-3 text-emerald-500" />
              <h3 className="text-base font-bold">You're All Caught Up!</h3>
              <p className={`text-xs mt-1 max-w-md mx-auto ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                You have completed all available skill and certification standards in this category.
              </p>
              <Button size="sm" variant="primary" icon={Award} onClick={() => setViewMode('my_completed')} className="mt-4">
                View What I Did
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {myToDoSkills.map((skill) => {
                return (
                  <div
                    key={skill.id}
                    className={`p-5 rounded-2xl border flex flex-col justify-between transition-all duration-200 shadow-sm ${
                      skill.isCompleted 
                        ? (isDark ? 'bg-emerald-950/10 border-emerald-800/40' : 'bg-emerald-50/50 border-emerald-200')
                        : skill.isPending 
                        ? (isDark ? 'bg-amber-950/10 border-amber-800/40' : 'bg-amber-50/50 border-amber-200')
                        : (isDark ? 'bg-surface-900/40 border-surface-800 hover:border-surface-700' : 'bg-white border-surface-200 hover:border-surface-300')
                    }`}
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2 mb-1">
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              isDark ? 'bg-surface-800 text-surface-300' : 'bg-surface-100 text-surface-700'
                            }`}>
                              {skill.issuing_org || 'QuestionPro'}
                            </span>
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              isDark ? 'bg-primary-950/50 text-primary-300' : 'bg-primary-50 text-primary-700'
                            }`}>
                              {skill.category}
                            </span>
                          </div>
                          <h4 className="font-bold text-base leading-snug">{skill.name}</h4>
                        </div>

                        {skill.isCompleted ? (
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-500 bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-1 rounded-full shrink-0">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Completed
                          </span>
                        ) : skill.isPending ? (
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-500 bg-amber-500/10 border border-amber-500/20 px-2.5 py-1 rounded-full shrink-0">
                            <Clock className="w-3.5 h-3.5" />
                            Pending Review
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-primary-500 bg-primary-500/10 border border-primary-500/20 px-2.5 py-1 rounded-full shrink-0">
                            <Sparkles className="w-3.5 h-3.5" />
                            To Do
                          </span>
                        )}
                      </div>

                      <p className={`text-xs leading-relaxed line-clamp-3 ${isDark ? 'text-surface-300' : 'text-surface-600'}`}>
                        {skill.description || 'Professional customer success certification standard required for domain mastery.'}
                      </p>
                    </div>

                    <div className="pt-4 mt-4 border-t border-surface-200 dark:border-surface-800 flex items-center justify-between">
                      <span className="text-[11px] text-surface-400">
                        {skill.isCompleted 
                          ? `Earned on ${skill.certRecord?.issue_date || 'Recent'}` 
                          : skill.isPending 
                          ? 'Awaiting TL/Manager checkmark' 
                          : 'Required standard for role growth'}
                      </span>

                      {skill.isCompleted ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          icon={Check}
                          className="text-emerald-500 hover:bg-emerald-500/10"
                          onClick={() => setViewMode('my_completed')}
                        >
                          View in What I Did
                        </Button>
                      ) : skill.isPending ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          icon={Clock}
                          className="text-amber-500 hover:bg-amber-500/10"
                          onClick={() => setViewMode('my_completed')}
                        >
                          Under Review
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant="primary"
                          icon={Plus}
                          onClick={() => {
                            resetCertForm(skill);
                            setShowAddCertModal(true);
                          }}
                        >
                          Submit Proof
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Modal: Submit / Edit Certification */}
      {showAddCertModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className={`w-full max-w-lg rounded-2xl border p-6 space-y-5 shadow-2xl ${isDark ? 'bg-surface-900 border-surface-800' : 'bg-white border-surface-200'}`}>
            <div className="flex items-center justify-between border-b pb-4 border-surface-200 dark:border-surface-800">
              <h3 className="text-lg font-bold">
                {editingCert ? 'Edit Certification Record' : 'Submit CSM Certification'}
              </h3>
              <button 
                onClick={() => setShowAddCertModal(false)}
                className={`p-1 rounded-lg ${isDark ? 'hover:bg-surface-800 text-surface-400' : 'hover:bg-surface-100 text-surface-500'}`}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveCert} className="space-y-4">
              {/* CSM Member Selection */}
              {isManagerOrAdmin && (
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider mb-1 text-surface-500">CSM Member</label>
                  <select
                    value={certForm.user_id}
                    onChange={(e) => setCertForm({ ...certForm, user_id: e.target.value })}
                    className={`w-full px-3 py-2 text-sm rounded-xl border focus:outline-none focus:ring-2 focus:ring-primary-500 ${isDark ? 'bg-surface-800 border-surface-700 text-white' : 'bg-surface-50 border-surface-300'}`}
                    required
                  >
                    <option value="">Select CSM...</option>
                    {users.map(u => (
                      <option key={u.id} value={u.id}>{u.name} ({u.role} - {u.region || 'Global'})</option>
                    ))}
                  </select>
                </div>
              )}

              {/* Standard Catalog Selection */}
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider mb-1 text-surface-500">Skill / Certification Standard</label>
                <select
                  value={certForm.skill_id}
                  onChange={(e) => {
                    const sId = e.target.value;
                    const selected = skillsCatalog.find(s => String(s.id) === sId);
                    setCertForm({
                      ...certForm,
                      skill_id: sId,
                      skill_name: selected ? selected.name : certForm.skill_name,
                      category: selected ? selected.category : certForm.category
                    });
                  }}
                  className={`w-full px-3 py-2 text-sm rounded-xl border focus:outline-none focus:ring-2 focus:ring-primary-500 ${isDark ? 'bg-surface-800 border-surface-700 text-white' : 'bg-surface-50 border-surface-300'}`}
                >
                  <option value="">Choose from Catalog (or enter custom below)</option>
                  {skillsCatalog.map(s => (
                    <option key={s.id} value={s.id}>{s.name} ({s.issuing_org})</option>
                  ))}
                </select>
              </div>

              {/* Custom Skill Name */}
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider mb-1 text-surface-500">Certification Name</label>
                <input
                  type="text"
                  value={certForm.skill_name}
                  onChange={(e) => setCertForm({ ...certForm, skill_name: e.target.value })}
                  placeholder="e.g. QuestionPro CX Professional"
                  className={`w-full px-3 py-2 text-sm rounded-xl border focus:outline-none focus:ring-2 focus:ring-primary-500 ${isDark ? 'bg-surface-800 border-surface-700 text-white' : 'bg-surface-50 border-surface-300'}`}
                  required
                />
              </div>

              {/* Credential Link */}
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider mb-1 text-surface-500">Certification Verification Link</label>
                <input
                  type="url"
                  value={certForm.credential_url}
                  onChange={(e) => setCertForm({ ...certForm, credential_url: e.target.value })}
                  placeholder="https://university.questionpro.com/cert/12345"
                  className={`w-full px-3 py-2 text-sm rounded-xl border focus:outline-none focus:ring-2 focus:ring-primary-500 ${isDark ? 'bg-surface-800 border-surface-700 text-white' : 'bg-surface-50 border-surface-300'}`}
                  required
                />
                <span className={`text-[11px] mt-1 block ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                  Paste public badge, Credly, or certification verification URL.
                </span>
              </div>

              {/* Dates */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider mb-1 text-surface-500">Issue Date</label>
                  <input
                    type="date"
                    value={certForm.issue_date}
                    onChange={(e) => setCertForm({ ...certForm, issue_date: e.target.value })}
                    className={`w-full px-3 py-2 text-sm rounded-xl border focus:outline-none focus:ring-2 focus:ring-primary-500 ${isDark ? 'bg-surface-800 border-surface-700 text-white' : 'bg-surface-50 border-surface-300'}`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider mb-1 text-surface-500">Expiry Date (Optional)</label>
                  <input
                    type="date"
                    value={certForm.expiry_date}
                    onChange={(e) => setCertForm({ ...certForm, expiry_date: e.target.value })}
                    className={`w-full px-3 py-2 text-sm rounded-xl border focus:outline-none focus:ring-2 focus:ring-primary-500 ${isDark ? 'bg-surface-800 border-surface-700 text-white' : 'bg-surface-50 border-surface-300'}`}
                  />
                </div>
              </div>

              {/* Admin Checkmark */}
              {isManagerOrAdmin && (
                <div className="flex items-center gap-2 pt-2">
                  <input
                    type="checkbox"
                    id="cert_verify_chk"
                    checked={certForm.is_verified}
                    onChange={(e) => setCertForm({ ...certForm, is_verified: e.target.checked })}
                    className="w-4 h-4 rounded text-primary-600 focus:ring-primary-500"
                  />
                  <label htmlFor="cert_verify_chk" className="text-sm font-medium cursor-pointer">
                    Approve and mark as Verified Checkmark immediately
                  </label>
                </div>
              )}

              <div className="flex justify-end gap-3 pt-4 border-t border-surface-200 dark:border-surface-800">
                <Button variant="outline" type="button" onClick={() => setShowAddCertModal(false)}>
                  Cancel
                </Button>
                <Button variant="primary" type="submit">
                  {editingCert ? 'Save Changes' : 'Submit Credential'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Add Skill Standard */}
      {showAddSkillModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className={`w-full max-w-md rounded-2xl border p-6 space-y-5 shadow-2xl ${isDark ? 'bg-surface-900 border-surface-800' : 'bg-white border-surface-200'}`}>
            <div className="flex items-center justify-between border-b pb-4 border-surface-200 dark:border-surface-800">
              <h3 className="text-lg font-bold">Add Certification / Skill Standard</h3>
              <button 
                onClick={() => setShowAddSkillModal(false)}
                className={`p-1 rounded-lg ${isDark ? 'hover:bg-surface-800 text-surface-400' : 'hover:bg-surface-100 text-surface-500'}`}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateSkill} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider mb-1 text-surface-500">Skill / Certification Name</label>
                <input
                  type="text"
                  value={skillForm.name}
                  onChange={(e) => setSkillForm({ ...skillForm, name: e.target.value })}
                  placeholder="e.g. Advanced NPS Strategy"
                  className={`w-full px-3 py-2 text-sm rounded-xl border focus:outline-none focus:ring-2 focus:ring-primary-500 ${isDark ? 'bg-surface-800 border-surface-700 text-white' : 'bg-surface-50 border-surface-300'}`}
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider mb-1 text-surface-500">Category</label>
                <select
                  value={skillForm.category}
                  onChange={(e) => setSkillForm({ ...skillForm, category: e.target.value })}
                  className={`w-full px-3 py-2 text-sm rounded-xl border focus:outline-none focus:ring-2 focus:ring-primary-500 ${isDark ? 'bg-surface-800 border-surface-700 text-white' : 'bg-surface-50 border-surface-300'}`}
                >
                  {availableCategories.map(cat => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider mb-1 text-surface-500">Issuing Organization</label>
                <input
                  type="text"
                  value={skillForm.issuing_org}
                  onChange={(e) => setSkillForm({ ...skillForm, issuing_org: e.target.value })}
                  placeholder="e.g. QuestionPro, HubSpot, Gainsight"
                  className={`w-full px-3 py-2 text-sm rounded-xl border focus:outline-none focus:ring-2 focus:ring-primary-500 ${isDark ? 'bg-surface-800 border-surface-700 text-white' : 'bg-surface-50 border-surface-300'}`}
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider mb-1 text-surface-500">Description</label>
                <textarea
                  value={skillForm.description}
                  onChange={(e) => setSkillForm({ ...skillForm, description: e.target.value })}
                  rows={3}
                  placeholder="Core competencies and criteria..."
                  className={`w-full px-3 py-2 text-sm rounded-xl border focus:outline-none focus:ring-2 focus:ring-primary-500 ${isDark ? 'bg-surface-800 border-surface-700 text-white' : 'bg-surface-50 border-surface-300'}`}
                />
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-surface-200 dark:border-surface-800">
                <Button variant="outline" type="button" onClick={() => setShowAddSkillModal(false)}>
                  Cancel
                </Button>
                <Button variant="primary" type="submit">
                  Create Standard
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default CSMSkillsManager;
