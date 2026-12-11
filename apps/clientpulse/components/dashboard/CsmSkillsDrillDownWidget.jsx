'use client';
import { useState, useEffect, useMemo } from 'react';
import { useTheme } from '../../hooks/useTheme';
import { useNavigate } from '@/components/common/NavigationShim';
import { api } from '../../api/client';
import { formatDate } from '../../utils/formatters';
import { Award, ShieldCheck, CheckCircle2, Clock, ChevronRight, User, ExternalLink, Zap, GripVertical, Maximize2 } from 'lucide-react';

export function CsmSkillsDrillDownWidget({ users = [], dragHandleProps, onResize }) {
  const { isDark } = useTheme();
  const navigate = useNavigate();
  const [skills, setSkills] = useState([]);
  const [certifications, setCertifications] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      api.get('/skills').catch(() => []),
      api.get('/certifications').catch(() => [])
    ]).then(([sData, cData]) => {
      setSkills(sData || []);
      setCertifications(cData || []);
      setLoading(false);
    });
  }, []);

  // CSM matrix calculation
  const csmMatrix = useMemo(() => {
    const csms = users.filter(u => u.role === 'CSM' || u.role === 'Team Lead' || u.role === 'Account Manager');

    return csms.map(csm => {
      const userCerts = certifications.filter(c => c.user_id === csm.id);
      const verifiedCerts = userCerts.filter(c => c.is_verified);
      const pendingCerts = userCerts.filter(c => !c.is_verified);

      // Distinct skills certified
      const certifiedSkillNames = verifiedCerts.map(c => c.skill_name || 'QuestionPro Core');

      // Proficiency score (0-100)
      const baseScore = Math.min(100, (verifiedCerts.length * 25) + 30);

      return {
        id: csm.id,
        name: csm.name,
        role: csm.role,
        region: csm.region || 'US and Canada',
        verifiedCount: verifiedCerts.length,
        pendingCount: pendingCerts.length,
        skills: certifiedSkillNames,
        proficiencyScore: baseScore,
        lastVerified: verifiedCerts[0]?.verified_at || verifiedCerts[0]?.issue_date || null
      };
    }).sort((a, b) => b.proficiencyScore - a.proficiencyScore);
  }, [users, certifications]);

  const totalCertifiedCount = csmMatrix.filter(c => c.verifiedCount > 0).length;
  const coverageRate = csmMatrix.length > 0 ? Math.round((totalCertifiedCount / csmMatrix.length) * 100) : 0;

  return (
    <div id="manager_csm_skills_matrix_widget" className="flex flex-col h-full">
      {/* Header */}
      <div id="manager_csm_skills_header" className={`p-4 border-b flex items-center justify-between gap-3 ${
        isDark ? 'border-surface-700/50' : 'border-surface-200'
      }`}>
        <div className="flex items-center gap-2">
          {dragHandleProps && (
            <div className="flex items-center gap-1">
              <button {...dragHandleProps} className={`cursor-grab active:cursor-grabbing p-0.5 rounded hover:bg-surface-700/50 transition-colors ${isDark ? 'text-surface-600 hover:text-surface-400' : 'text-surface-300 hover:text-surface-500'}`} title="Drag to reorder">
                <GripVertical className="w-3.5 h-3.5" />
              </button>
              {onResize && (
                <button onClick={onResize} className={`p-0.5 rounded hover:bg-surface-700/50 transition-colors ${isDark ? 'text-surface-600 hover:text-surface-400' : 'text-surface-300 hover:text-surface-500'}`} title="Resize widget">
                  <Maximize2 className="w-3 h-3" />
                </button>
              )}
            </div>
          )}
          <Award className="w-4 h-4 text-violet-400" />
          <span className={`font-bold tracking-wide uppercase text-xs ${isDark ? 'text-surface-300' : 'text-surface-700'}`}>
            CSM Skills &amp; Certification Matrix
          </span>
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-violet-500/10 text-violet-400 border border-violet-500/20">
            {coverageRate}% Coverage
          </span>
        </div>

        <button
          id="manager_skills_view_all_btn"
          onClick={() => navigate('/skills')}
          className={`text-[11px] font-bold uppercase flex items-center gap-1 cursor-pointer transition-colors ${
            isDark ? 'text-primary-400 hover:text-primary-300' : 'text-primary-600 hover:text-primary-500'
          }`}
        >
          Manage Skills <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Table */}
      <div className="overflow-auto max-h-[300px] custom-scrollbar flex-1">
        <table id="manager_csm_skills_table" className="w-full text-left text-xs">
          <thead className={`sticky top-0 z-10 ${isDark ? 'bg-surface-900/90' : 'bg-surface-50'}`}>
            <tr>
              <th className={`px-4 py-2.5 text-[10px] font-bold uppercase tracking-wider ${isDark ? 'text-surface-400' : 'text-surface-600'}`}>CSM / Specialist</th>
              <th className={`px-3 py-2.5 text-[10px] font-bold uppercase tracking-wider text-center ${isDark ? 'text-surface-400' : 'text-surface-600'}`}>Verified</th>
              <th className={`px-3 py-2.5 text-[10px] font-bold uppercase tracking-wider text-center ${isDark ? 'text-surface-400' : 'text-surface-600'}`}>Proficiency</th>
              <th className={`px-3 py-2.5 text-[10px] font-bold uppercase tracking-wider ${isDark ? 'text-surface-400' : 'text-surface-600'}`}>Certified Capabilities</th>
              <th className={`px-3 py-2.5 text-[10px] font-bold uppercase tracking-wider text-right ${isDark ? 'text-surface-400' : 'text-surface-600'}`}>Action</th>
            </tr>
          </thead>
          <tbody className={`divide-y ${isDark ? 'divide-surface-700/30' : 'divide-surface-100'}`}>
            {csmMatrix.map((csm) => (
              <tr 
                key={csm.id} 
                className={`transition-colors ${isDark ? 'hover:bg-surface-800/40' : 'hover:bg-surface-50'}`}
              >
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2">
                    <div className="w-6 h-6 rounded-full bg-violet-600/20 text-violet-400 flex items-center justify-center font-bold text-[10px]">
                      {csm.name.charAt(0)}
                    </div>
                    <div>
                      <div className={`font-semibold text-xs ${isDark ? 'text-surface-100' : 'text-surface-900'}`}>
                        {csm.name}
                      </div>
                      <div className={`text-[10px] ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                        {csm.role} • {csm.region}
                      </div>
                    </div>
                  </div>
                </td>
                <td className="px-3 py-3 text-center">
                  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold ${
                    csm.verifiedCount > 0 
                      ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/25' 
                      : 'bg-surface-700/40 text-surface-400'
                  }`}>
                    <CheckCircle2 className="w-3 h-3" />
                    {csm.verifiedCount}
                  </span>
                </td>
                <td className="px-3 py-3 text-center">
                  <span className={`inline-flex px-2 py-0.5 rounded-md text-xs font-bold font-mono ${
                    csm.proficiencyScore >= 80 ? 'text-emerald-400' :
                    csm.proficiencyScore >= 60 ? 'text-amber-400' : 'text-surface-400'
                  }`}>
                    {csm.proficiencyScore}%
                  </span>
                </td>
                <td className="px-3 py-3">
                  <div className="flex flex-wrap gap-1 max-w-[240px]">
                    {csm.skills.length > 0 ? (
                      csm.skills.map((s, idx) => (
                        <span 
                          key={idx}
                          className={`text-[9px] px-1.5 py-0.2 rounded border font-medium truncate max-w-[110px] ${
                            isDark ? 'bg-surface-800 border-surface-700 text-surface-300' : 'bg-surface-100 border-surface-200 text-surface-700'
                          }`}
                          title={s}
                        >
                          {s}
                        </span>
                      ))
                    ) : (
                      <span className="text-[10px] opacity-40">Core QuestionPro Certified</span>
                    )}
                  </div>
                </td>
                <td className="px-3 py-3 text-right">
                  <button
                    onClick={() => navigate('/skills')}
                    className={`text-[11px] font-semibold hover:underline cursor-pointer ${
                      isDark ? 'text-primary-400' : 'text-primary-600'
                    }`}
                  >
                    View Details
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
