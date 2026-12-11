'use client';
import { useTheme } from '../../hooks/useTheme';
import { motion } from 'motion/react';

const colorMap = {
  primary: { bg: 'from-primary-500/20 to-primary-600/10', icon: 'text-primary-400', text: 'text-primary-400' },
  emerald: { bg: 'from-healthy/20 to-healthy/10', icon: 'text-healthy', text: 'text-healthy' },
  rose: { bg: 'from-danger/20 to-danger/10', icon: 'text-danger', text: 'text-danger' },
  amber: { bg: 'from-warning/20 to-warning/10', icon: 'text-warning', text: 'text-warning' },
  slate: { bg: 'from-surface-500/20 to-surface-500/10', icon: 'text-surface-400', text: 'text-surface-400' },
  indigo: { bg: 'from-primary-500/20 to-violet-500/10', icon: 'text-primary-400', text: 'text-primary-400' },
};

export function StatCard({ label, value, icon: Icon, color = 'primary', suffix = '', onClick }) {
  const { isDark } = useTheme();
  const colors = colorMap[color] || colorMap.primary;

  const innerContent = (
    <>
      <div className={`absolute -right-4 -top-4 w-24 h-24 rounded-full bg-gradient-to-br ${colors.bg} blur-2xl opacity-40 group-hover:opacity-70 transition-opacity`} />
      <div className={`relative z-10 w-10 h-10 rounded-xl bg-gradient-to-br ${colors.bg} flex items-center justify-center mb-4 shadow-inner`}>
        <Icon className={`w-5 h-5 ${colors.icon} group-hover:scale-110 transition-transform duration-300`} />
      </div>
      <div className={`relative z-10 text-2xl sm:text-3xl font-black tracking-tight truncate w-full ${isDark ? 'text-white' : 'text-surface-900'}`}>
        {value}<span className={`text-lg sm:text-xl font-bold ml-0.5 ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>{suffix}</span>
      </div>
      <div className={`relative z-10 text-sm font-semibold tracking-wide uppercase mt-1 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
        {label}
      </div>
    </>
  );

  return onClick ? (
    <motion.div 
      whileHover={{ scale: 1.03, y: -4 }}
      whileTap={{ scale: 0.97 }}
      onClick={onClick}
      className={`
      rounded-2xl p-5 transition-colors group overflow-hidden relative cursor-pointer
      ${isDark ? 'bg-surface-800/40 backdrop-blur-md border border-white/5 hover:border-primary-500/30' : 'bg-white border border-surface-200 hover:border-primary-300 shadow-sm hover:shadow-xl'}
    `}>
      {innerContent}
    </motion.div>
  ) : (
    <motion.div 
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className={`
      rounded-2xl p-5 group overflow-hidden relative
      ${isDark ? 'bg-surface-800/40 backdrop-blur-md border border-white/5' : 'bg-white border border-surface-200 shadow-sm'}
    `}>
      {innerContent}
    </motion.div>
  );
}
