'use client';
import { useState } from 'react';
import { useTheme } from '../../hooks/useTheme';
import { useNavigate } from '@/components/common/NavigationShim';
import { Search, Brain, Sparkles, Building, ArrowRight, ShieldCheck, GripVertical, Maximize2 } from 'lucide-react';
import { AICompanyResearcher } from '../client/AICompanyResearcher';
import { Modal } from '../ui/Modal';

export function ManagerAiResearcherWidget({ clients = [], dragHandleProps, onResize }) {
  const { isDark } = useTheme();
  const navigate = useNavigate();
  const [selectedClient, setSelectedClient] = useState(null);
  const [search, setSearch] = useState('');
  const [isResearcherModalOpen, setIsResearcherModalOpen] = useState(false);

  const filteredClients = clients
    .filter(c => c.status !== 'Churned' && (search ? c.name.toLowerCase().includes(search.toLowerCase()) : true))
    .slice(0, 6);

  const openResearcher = (client) => {
    setSelectedClient(client);
    setIsResearcherModalOpen(true);
  };

  return (
    <div id="manager_ai_researcher_widget" className="flex flex-col h-full">
      {/* Header */}
      <div id="manager_researcher_header" className={`p-4 border-b flex items-center justify-between ${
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
          <Brain className="w-4 h-4 text-violet-400" />
          <span className={`font-bold tracking-wide uppercase text-xs ${isDark ? 'text-surface-300' : 'text-surface-700'}`}>
            AI Company Researcher
          </span>
        </div>
        <span className="text-[10px] font-bold uppercase tracking-wider text-violet-400">
          Executive Intelligence
        </span>
      </div>

      <div className="p-4 space-y-3 flex-1 flex flex-col">
        {/* Search Input */}
        <div className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border ${
          isDark ? 'bg-surface-800 border-surface-700' : 'bg-surface-50 border-surface-200'
        }`}>
          <Search className="w-3.5 h-3.5 text-surface-400 shrink-0" />
          <input
            id="manager_researcher_search_input"
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search account for AI research..."
            className="bg-transparent border-none outline-none text-xs w-full text-surface-200"
          />
        </div>

        {/* Client quick list */}
        <div className="space-y-1.5 flex-1 overflow-auto max-h-[220px] custom-scrollbar">
          {filteredClients.map((client) => (
            <div
              key={client.id}
              onClick={() => openResearcher(client)}
              className={`p-2.5 rounded-xl border flex items-center justify-between transition-all cursor-pointer ${
                isDark 
                  ? 'bg-surface-800/40 border-surface-700/50 hover:border-violet-500/40 hover:bg-surface-800/80' 
                  : 'bg-surface-50 border-surface-200 hover:border-violet-300 hover:bg-white'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <Building className="w-3.5 h-3.5 text-violet-400 shrink-0" />
                <span className={`font-semibold text-xs truncate ${isDark ? 'text-surface-100' : 'text-surface-900'}`}>
                  {client.name}
                </span>
              </div>

              <button
                className={`text-[11px] font-bold flex items-center gap-1 ${
                  isDark ? 'text-violet-400 hover:text-violet-300' : 'text-violet-600 hover:text-violet-500'
                }`}
              >
                Research <ArrowRight className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* AI Researcher Modal */}
      {selectedClient && (
        <Modal
          id="manager_ai_researcher_modal"
          isOpen={isResearcherModalOpen}
          onClose={() => setIsResearcherModalOpen(false)}
          title={`Corporate Intelligence — ${selectedClient.name}`}
          size="xl"
        >
          <div className="max-h-[75vh] overflow-y-auto custom-scrollbar p-1">
            <AICompanyResearcher client={selectedClient} />
          </div>
        </Modal>
      )}
    </div>
  );
}
