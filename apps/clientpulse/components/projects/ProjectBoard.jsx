'use client';
import { useState, useEffect } from 'react';
import { Plus, Trash2, Calendar, Edit2, MessageSquare } from 'lucide-react';
import { api } from '../../api/client';
import { useTheme } from '../../hooks/useTheme';
import { Button } from '../ui/Button';
import { ProjectForm } from './ProjectForm';
import { formatDate } from '../../utils/formatters';
import { useAlertModal } from '@/context/AlertModalContext';

export function ProjectBoard({ clientId, onUpdate }) {
  const { isDark } = useTheme();
  const { showConfirm } = useAlertModal();
  const [projects, setProjects] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editProject, setEditProject] = useState(null);

  const fetchProjects = async () => {
    try {
      const data = await api.get(`/clients/${clientId}/projects`);
      setProjects(Array.isArray(data) ? data : []);
    } catch { setProjects([]); }
    finally { setIsLoading(false); }
  };

  useEffect(() => { fetchProjects(); }, [clientId]);

  const handleDelete = async (project) => {
    const confirmed = await showConfirm({
      title: 'Delete Survey',
      message: 'Are you sure you want to delete this survey project?',
      confirmText: 'Delete',
      variant: 'error',
    });
    if (!confirmed) return;
    try {
      await api.delete(`/projects/${project.id}`);
      fetchProjects();
      onUpdate?.();
    } catch (err) {
      console.error('Failed to delete survey:', err);
    }
  };

  const [editingResponses, setEditingResponses] = useState(null); // { id, count }

  const handleUpdateResponses = async (projectId, newCount) => {
    try {
      await api.put(`/projects/${projectId}`, { responses_count: parseInt(newCount, 10) || 0 });
      setEditingResponses(null);
      fetchProjects();
      onUpdate?.();
    } catch (err) {
      console.error('Failed to update responses:', err);
    }
  };

  // Sort projects by last edit date descending to show most recently modified first
  const sortedProjects = [...(Array.isArray(projects) ? projects : [])].sort((a, b) => {
    const dateA = new Date(a.last_response_date || a.start_date || a.created_at || 0);
    const dateB = new Date(b.last_response_date || b.start_date || b.created_at || 0);
    return dateB - dateA;
  });

  return (
    <div className="p-6 project_board_container">
      <div className="flex items-center justify-between mb-4">
        <h2 className={`text-lg font-semibold ${isDark ? 'text-surface-100' : 'text-surface-900'}`}>
          Recent Surveys
        </h2>
      </div>

      <div className={`overflow-x-auto rounded-lg border surveys_table_container ${isDark ? 'border-surface-700 bg-surface-800/30' : 'border-surface-200 bg-white'}`}>
        <table className="w-full text-left text-sm">
          <thead className={`border-b ${isDark ? 'border-surface-700 bg-surface-800' : 'border-surface-200 bg-surface-50'}`}>
            <tr>
              <th className={`px-4 py-3 font-semibold ${isDark ? 'text-surface-300' : 'text-surface-600'}`}>Survey Name</th>
              <th className={`px-4 py-3 font-semibold ${isDark ? 'text-surface-300' : 'text-surface-600'}`}>Status</th>
              <th className={`px-4 py-3 font-semibold ${isDark ? 'text-surface-300' : 'text-surface-600'}`}>Created</th>
              <th className={`px-4 py-3 font-semibold ${isDark ? 'text-surface-300' : 'text-surface-600'}`}>Last Edit</th>
              <th className={`px-4 py-3 font-semibold ${isDark ? 'text-surface-300' : 'text-surface-600'} text-right`}>Responses (Last 30 Days)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-surface-200 dark:divide-surface-700">
            {isLoading ? (
              [1, 2, 3, 4].map(i => (
                <tr key={i} className="animate-pulse">
                  <td className="px-4 py-3.5"><div className="w-56 h-4 rounded bg-surface-700/30" /></td>
                  <td className="px-4 py-3.5"><div className="w-20 h-4 rounded-full bg-surface-700/30" /></td>
                  <td className="px-4 py-3.5"><div className="w-24 h-4 rounded bg-surface-700/30" /></td>
                  <td className="px-4 py-3.5"><div className="w-24 h-4 rounded bg-surface-700/30" /></td>
                  <td className="px-4 py-3.5 text-right"><div className="w-8 h-4 rounded bg-surface-700/30 ml-auto" /></td>
                </tr>
              ))
            ) : sortedProjects.length === 0 ? (
              <tr>
                <td colSpan="6" className={`px-4 py-8 text-center ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>
                  No active surveys found.
                </td>
              </tr>
            ) : (
              sortedProjects.map((project) => (
                <tr key={project.id} className={`transition-colors ${isDark ? 'hover:bg-surface-700/50' : 'hover:bg-surface-50'}`}>
                  <td className={`px-4 py-3 font-medium ${isDark ? 'text-surface-100' : 'text-surface-900'}`}>
                    {project.name ? project.name.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;/g, "'").replace(/&quot;/g, '"') : ''}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-primary/10 text-primary-500`}>
                      {project.status}
                    </span>
                  </td>
                  <td className={`px-4 py-3 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                    <div className="flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5" />
                      {project.start_date ? formatDate(project.start_date) : 'N/A'}
                    </div>
                  </td>
                  <td className={`px-4 py-3 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                    {project.last_response_date ? formatDate(project.last_response_date) : 'N/A'}
                  </td>
                  <td className={`px-4 py-3 text-right ${isDark ? 'text-surface-300' : 'text-surface-600'}`}>
                    <div className="flex items-center justify-end gap-1.5">
                      <MessageSquare className="w-3.5 h-3.5 text-surface-400" />
                      {editingResponses?.id === project.id ? (
                        <input
                          autoFocus
                          type="number"
                          className="w-16 px-2 py-1 text-right text-sm rounded bg-surface-100 dark:bg-surface-800 border-none outline-none ring-1 ring-primary-500"
                          value={editingResponses.count}
                          onChange={e => setEditingResponses({ ...editingResponses, count: e.target.value })}
                          onBlur={() => handleUpdateResponses(project.id, editingResponses.count)}
                          onKeyDown={e => e.key === 'Enter' && handleUpdateResponses(project.id, editingResponses.count)}
                        />
                      ) : (
                        <button
                          onClick={() => setEditingResponses({ id: project.id, count: project.responses_count || 0 })}
                          className={`hover:text-primary-500 transition-colors ${project.responses_count ? 'font-semibold' : 'text-surface-400'}`}
                          title="Click to edit responses count"
                        >
                          {project.responses_count || 0}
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

      <ProjectForm
        isOpen={showForm}
        onClose={() => { setShowForm(false); setEditProject(null); }}
        project={editProject}
        clientId={clientId}
        onSaved={() => { setShowForm(false); setEditProject(null); fetchProjects(); onUpdate?.(); }}
      />
    </div>
  );
}
