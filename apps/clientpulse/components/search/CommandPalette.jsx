'use client';
import { useState, useEffect, useRef, useCallback, useContext } from 'react';
import { useNavigate } from '@/components/common/NavigationShim';
import { motion, AnimatePresence } from 'motion/react';
import { Search, Users, FolderKanban, FileText, MessageSquare, ArrowRight, Bug, UserCheck, Loader2 } from 'lucide-react';
import { AppContext } from '../../context/AppContext';
import { useTheme } from '../../hooks/useTheme';
import { api } from '../../api/client';

export function CommandPalette() {
  const { isDark } = useTheme();
  const navigate = useNavigate();
  const { commandPaletteOpen, setCommandPaletteOpen, setSelectedClientId } = useContext(AppContext);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState(null);
  const [searching, setSearching] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef(null);
  const debounceRef = useRef(null);

  useEffect(() => {
    if (commandPaletteOpen) {
      setQuery('');
      setResults(null);
      setSearching(false);
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [commandPaletteOpen]);

  const search = useCallback(async (q) => {
    if (!q.trim()) {
      setResults(null);
      setSearching(false);
      return;
    }
    setSearching(true);
    try {
      const data = await api.get(`/search?q=${encodeURIComponent(q)}`);
      setResults(data);
      setSelectedIndex(0);
    } catch {
      setResults({ query: q, total: 0, results: [] });
    } finally {
      setSearching(false);
    }
  }, []);

  const handleInputChange = (e) => {
    const val = e.target.value;
    setQuery(val);
    clearTimeout(debounceRef.current);
    if (!val.trim()) {
      setResults(null);
      setSearching(false);
      return;
    }
    setSearching(true);
    debounceRef.current = setTimeout(() => search(val), 180);
  };

  const allItems = [];
  if (results && results.results) {
    results.results.forEach((item, idx) => {
      const typeMap = {
        client: 'client',
        contact: 'contact',
        ticket: 'ticket',
        project: 'project',
        note: 'note',
        communication: 'comm'
      };
      const frontendType = typeMap[item.type] || item.type;
      allItems.push({ type: frontendType, data: item, id: `${frontendType}-${item.id}-${idx}` });
    });
  }

  const handleSelect = (item) => {
    setCommandPaletteOpen(false);
    if (item.type === 'client') {
      setSelectedClientId(item.data.id);
      navigate(`/client/${item.data.id}`);
    } else if (item.data.client_id) {
      setSelectedClientId(item.data.client_id);
      navigate(`/client/${item.data.client_id}`);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex(i => Math.min(i + 1, allItems.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex(i => Math.max(i - 1, 0));
    } else if (e.key === 'Enter' && allItems[selectedIndex]) {
      handleSelect(allItems[selectedIndex]);
    } else if (e.key === 'Escape') {
      setCommandPaletteOpen(false);
    }
  };

  const typeIcons = {
    client: Users,
    contact: UserCheck,
    ticket: Bug,
    project: FolderKanban,
    note: FileText,
    comm: MessageSquare,
  };

  const typeLabels = {
    client: 'Client',
    contact: 'Contact',
    ticket: 'Ticket / Bug',
    project: 'Project',
    note: 'Note',
    comm: 'Communication',
  };

  return (
    <AnimatePresence>
      {commandPaletteOpen && (
        <div className="fixed inset-0 z-[100] flex items-start justify-center pt-[15vh]">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.1 }}
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            onClick={() => setCommandPaletteOpen(false)}
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: -10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: -10 }}
            transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }}
            className={`
              relative w-full max-w-xl rounded-xl shadow-2xl overflow-hidden
              ${isDark
                ? 'bg-surface-800 border border-surface-700'
                : 'bg-white border border-surface-200'
              }
            `}
          >
            {/* Search Input */}
            <div className={`flex items-center gap-3 px-4 py-3 border-b ${isDark ? 'border-surface-700' : 'border-surface-200'}`}>
              <Search className={`w-5 h-5 ${isDark ? 'text-surface-500' : 'text-surface-400'}`} />
              <input
                ref={inputRef}
                value={query}
                onChange={handleInputChange}
                onKeyDown={handleKeyDown}
                placeholder="Search clients, Org IDs, contacts, bugs, surveys..."
                className={`
                  flex-1 bg-transparent text-sm outline-none
                  ${isDark ? 'text-surface-100 placeholder-surface-500' : 'text-surface-900 placeholder-surface-400'}
                `}
              />
              {searching && <Loader2 className="w-4 h-4 animate-spin text-primary-400" />}
              <kbd className={`text-[10px] px-1.5 py-0.5 rounded font-mono ${isDark ? 'bg-surface-700 text-surface-400' : 'bg-surface-100 text-surface-500'}`}>
                ESC
              </kbd>
            </div>

            {/* Results */}
            {allItems.length > 0 && (
              <div className="max-h-[50vh] overflow-y-auto p-2">
                {allItems.map((item, index) => {
                  const Icon = typeIcons[item.type] || Users;
                  return (
                    <button
                      key={item.id}
                      onClick={() => handleSelect(item)}
                      className={`
                        group w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-left transition-colors cursor-pointer
                        ${index === selectedIndex
                          ? isDark ? 'bg-primary-600/15 text-primary-300' : 'bg-primary-50 text-primary-700'
                          : isDark ? 'text-surface-300 hover:bg-surface-700/50' : 'text-surface-700 hover:bg-surface-50'
                        }
                      `}
                    >
                      <Icon className="w-4 h-4 flex-shrink-0 opacity-60" />
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-medium truncate">
                          {item.data.title || item.data.name || item.data.summary || item.data.content?.slice(0, 60)}
                        </div>
                        <div className={`text-xs truncate ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>
                          {typeLabels[item.type] || item.type}
                          {item.data.client_name && item.data.client_name !== item.data.title && ` · ${item.data.client_name}`}
                          {item.data.subtitle && ` · ${item.data.subtitle}`}
                        </div>
                      </div>
                      <ArrowRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100" />
                    </button>
                  );
                })}
              </div>
            )}

            {query && !searching && allItems.length === 0 && results !== null && (
              <div className={`px-4 py-8 text-center text-sm ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>
                No results found for "{query}"
              </div>
            )}

            {!query && (
              <div className={`px-4 py-6 text-center text-sm ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>
                Search clients, Org IDs, contacts, bugs, surveys, notes, and communications
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
