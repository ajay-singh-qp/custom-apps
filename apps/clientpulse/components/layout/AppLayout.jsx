'use client';
import { useState } from 'react';
import { useTheme } from '../../hooks/useTheme';
import { LeftSidebar } from './LeftSidebar';
import { RightSidebar } from './RightSidebar';
import { useContext } from 'react';
import { AppContext } from '../../context/AppContext';
import { motion, AnimatePresence } from 'motion/react';

export function AppLayout({ children }) {
  const { isDark } = useTheme();
  const { selectedClientId } = useContext(AppContext);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  return (
    <div className="h-screen flex overflow-hidden" data-component="AppLayout">
      {/* Mobile sidebar overlay */}
      <AnimatePresence>
        {mobileSidebarOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-40 bg-black/50 md:hidden"
            onClick={() => setMobileSidebarOpen(false)}
          />
        )}
      </AnimatePresence>

      {/* Left Sidebar */}
      <motion.div
        animate={{ width: sidebarCollapsed ? 0 : 280 }}
        transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
        className={`
          hidden md:block flex-shrink-0 h-full overflow-hidden
          ${isDark ? 'border-r border-white/5' : 'border-r border-surface-200'}
        `}
      >
        <LeftSidebar
          collapsed={sidebarCollapsed}
          onToggle={() => setSidebarCollapsed(!sidebarCollapsed)}
          onMobileClose={() => setMobileSidebarOpen(false)}
        />
      </motion.div>

      {/* Mobile sidebar */}
      <AnimatePresence>
        {mobileSidebarOpen && (
          <motion.div
            initial={{ x: -280 }}
            animate={{ x: 0 }}
            exit={{ x: -280 }}
            transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
            className="fixed inset-y-0 left-0 z-50 w-[280px] md:hidden"
          >
            <LeftSidebar
              collapsed={false}
              onToggle={() => setMobileSidebarOpen(false)}
              onMobileClose={() => setMobileSidebarOpen(false)}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Center Content */}
      <main className="flex-1 min-w-0 overflow-y-auto" data-component="AppLayout.Main">
        {/* Mobile header */}
        <div className={`md:hidden flex items-center gap-3 px-4 py-3 border-b ${isDark ? 'border-white/5' : 'border-surface-200'}`}>
          <button
            onClick={() => setMobileSidebarOpen(true)}
            className={`p-2 rounded-lg ${isDark ? 'hover:bg-surface-800' : 'hover:bg-surface-100'}`}
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>
          <span className="font-semibold gradient-text">ClientPulse</span>
        </div>
        <div className="h-full">
          {children}
        </div>
      </main>

      {/* Right Sidebar */}
      <AnimatePresence>
        {selectedClientId && (
          <motion.div
            initial={{ width: 0, opacity: 0 }}
            animate={{ width: 320, opacity: 1 }}
            exit={{ width: 0, opacity: 0 }}
            transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
            className={`
              hidden lg:block flex-shrink-0 overflow-hidden
              ${isDark ? 'border-l border-white/5' : 'border-l border-surface-200'}
            `}
          >
            <RightSidebar />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
