'use client';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { useTheme } from '../../hooks/useTheme';
import { useNavigate } from '@/components/common/NavigationShim';
import { formatDate } from '../../utils/formatters';
import { CheckSquare, ArrowRight, AlertCircle, Calendar, ShieldCheck, CheckCircle2 } from 'lucide-react';

export function CheckpointReminderModal({ isOpen, onClose, pendingClients = [] }) {
  const { isDark } = useTheme();
  const navigate = useNavigate();

  return (
    <Modal
      id="csm_checkpoint_reminder_modal"
      isOpen={isOpen}
      onClose={onClose}
      title="Pending Cadence Checkpoints"
      size="lg"
    >
      <div id="csm_checkpoint_modal_content" className="space-y-4">
        <div id="csm_checkpoint_modal_header_banner" className={`p-4 rounded-xl border flex items-start gap-3 ${
          isDark ? 'bg-primary-950/30 border-primary-800/40' : 'bg-primary-50/70 border-primary-200'
        }`}>
          <AlertCircle className="w-5 h-5 text-primary-400 shrink-0 mt-0.5" />
          <div className="text-xs leading-relaxed">
            <strong className="block text-sm font-semibold text-primary-400 mb-0.5">
              Account Cadence Adherence Required
            </strong>
            The following {pendingClients.length} accounts require cadence checkpoint verification and milestone completion. Keeping checkpoints updated ensures accurate Customer Health Score (CHS) calculations.
          </div>
        </div>

        <div className="overflow-auto max-h-[380px] custom-scrollbar rounded-xl border border-surface-700/30">
          <table id="csm_checkpoint_pending_clients_table" className="w-full text-left text-sm">
            <thead className={`sticky top-0 z-10 backdrop-blur-md ${isDark ? 'bg-surface-900/90' : 'bg-surface-50'}`}>
              <tr>
                <th className={`px-4 py-2.5 text-[10px] font-bold uppercase tracking-wider ${isDark ? 'text-surface-400' : 'text-surface-600'}`}>Client</th>
                <th className={`px-3 py-2.5 text-[10px] font-bold uppercase tracking-wider ${isDark ? 'text-surface-400' : 'text-surface-600'}`}>Cadence</th>
                <th className={`px-3 py-2.5 text-[10px] font-bold uppercase tracking-wider text-center ${isDark ? 'text-surface-400' : 'text-surface-600'}`}>Health</th>
                <th className={`px-3 py-2.5 text-[10px] font-bold uppercase tracking-wider ${isDark ? 'text-surface-400' : 'text-surface-600'}`}>Last Contact</th>
                <th className={`px-3 py-2.5 text-[10px] font-bold uppercase tracking-wider text-right ${isDark ? 'text-surface-400' : 'text-surface-600'}`}>Action</th>
              </tr>
            </thead>
            <tbody className={`divide-y ${isDark ? 'divide-surface-700/30' : 'divide-surface-200/60'}`}>
              {pendingClients.map((client) => (
                <tr 
                  key={client.id}
                  className={`transition-colors ${isDark ? 'hover:bg-surface-800/50' : 'hover:bg-surface-100/60'}`}
                >
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <div className={`w-2 h-2 rounded-full ${
                        (client.health_score || 0) >= 70 ? 'bg-emerald-500' :
                        (client.health_score || 0) >= 40 ? 'bg-amber-500' : 'bg-rose-500'
                      }`} />
                      <span className={`font-semibold text-xs ${isDark ? 'text-surface-100' : 'text-surface-900'}`}>
                        {client.name}
                      </span>
                    </div>
                  </td>
                  <td className={`px-3 py-3 text-xs ${isDark ? 'text-surface-400' : 'text-surface-600'}`}>
                    {client.cadence || 'Monthly'}
                  </td>
                  <td className="px-3 py-3 text-center">
                    <span className={`inline-flex px-2 py-0.5 rounded-md text-xs font-bold ${
                      (client.health_score || 0) >= 70 ? 'bg-emerald-500/15 text-emerald-400' :
                      (client.health_score || 0) >= 40 ? 'bg-amber-500/15 text-amber-400' : 'bg-rose-500/15 text-rose-400'
                    }`}>
                      {client.health_score || 0}%
                    </span>
                  </td>
                  <td className={`px-3 py-3 text-xs ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                    {client.last_contact_date ? formatDate(client.last_contact_date) : 'Pending'}
                  </td>
                  <td className="px-3 py-3 text-right">
                    <Button
                      size="sm"
                      variant="primary"
                      icon={ArrowRight}
                      onClick={() => {
                        onClose();
                        navigate(`/client/${client.id}?tab=Checkpoints`);
                      }}
                      className="text-[11px] h-7 px-2.5"
                    >
                      Fill Checkpoints
                    </Button>
                  </td>
                </tr>
              ))}
              {pendingClients.length === 0 && (
                <tr>
                  <td colSpan="5" className="text-center py-8 text-xs opacity-50">
                    All assigned accounts have completed checkpoints 🎉
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="flex justify-end pt-2 border-t border-surface-700/30">
          <Button variant="ghost" onClick={onClose} className="text-xs">
            Close
          </Button>
        </div>
      </div>
    </Modal>
  );
}
