'use client';
import { useContext } from 'react';
import { motion } from 'motion/react';
import { AppContext } from '../../context/AppContext';
import { useTheme } from '../../hooks/useTheme';
import { ChurnRiskBadge } from '../health/ChurnRiskBadge';
import { formatDate } from '../../utils/formatters';
import { useNavigate } from '@/components/common/NavigationShim';

export function StatDetailView({ activeStat, onClose }) {
  const { isDark } = useTheme();
  const { clients, setSelectedClientId } = useContext(AppContext);
  const navigate = useNavigate();

  const isClientChurned = (c) =>
    c.status === 'Churned' || c.renewal_status === 'Churned' || c.renewal_status === 'Cancelled';
  const isClientUpgraded = (c) =>
    c.status === 'Upgraded' || c.renewal_status === 'Upgraded' || c.license_change_type === 'Upgrade';

  let filteredClients = [];
  if (activeStat === 'Healthy') {
    filteredClients = clients.filter(c => c.health_score >= 60 && !isClientChurned(c));
  } else if (activeStat === 'At Risk') {
    filteredClients = clients.filter(c => !isClientChurned(c) && (c.status === 'At Risk' || c.churn_risk === 'High' || c.churn_risk === 'Critical' || c.health_score < 60));
  } else if (activeStat === 'Renewals Due') {
    filteredClients = clients.filter(c => {
      if (!c.renewal_date || isClientChurned(c)) return false;
      const days = (new Date(c.renewal_date) - new Date()) / (1000 * 60 * 60 * 24);
      return days <= 60 && days >= 0;
    }).sort((a, b) => new Date(a.renewal_date) - new Date(b.renewal_date));
  } else if (activeStat === 'Churned') {
    filteredClients = clients.filter(isClientChurned);
  } else if (activeStat === 'Upgraded') {
    filteredClients = clients.filter(isClientUpgraded);
  } else if (activeStat === 'Average') {
    filteredClients = clients.filter(c => 
      !isClientChurned(c) && 
      !isClientUpgraded(c) && 
      !(c.status === 'At Risk' || c.churn_risk === 'High' || c.churn_risk === 'Critical' || c.health_score < 60) &&
      !(c.health_score >= 60)
    );
  }

  const handleClientClick = (client) => {
    setSelectedClientId(client.id);
    navigate(`/client/${client.id}`);
  };

  return (
    <div className={`p-5 rounded-2xl ${isDark ? 'bg-surface-900 border border-surface-800' : 'bg-white border border-surface-200'}`}>
      <div className="flex items-center justify-between mb-4">
        <h2 className={`text-lg font-bold ${isDark ? 'text-surface-50' : 'text-surface-900'}`}>
          {activeStat} Clients
        </h2>
        <button
          onClick={onClose}
          className={`text-sm px-3 py-1 rounded-md transition-colors ${isDark ? 'bg-surface-800 hover:bg-surface-700 text-surface-300' : 'bg-surface-100 hover:bg-surface-200 text-surface-700'}`}
        >
          Close View
        </button>
      </div>

      {filteredClients.length === 0 ? (
        <div className={`py-8 text-center text-sm ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>
          No clients match this status.
        </div>
      ) : (
        <div className="space-y-3">
          {filteredClients.map((client, i) => (
            <motion.div
              key={client.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.05 }}
              onClick={() => handleClientClick(client)}
              className={`p-4 rounded-xl border transition-all cursor-pointer flex justify-between items-center ${isDark ? 'border-surface-800 bg-surface-800/40 hover:bg-surface-800' : 'border-surface-200 bg-surface-50 hover:bg-surface-100'}`}
            >
              <div>
                <h3 className={`font-semibold ${isDark ? 'text-surface-100' : 'text-surface-900'}`}>{client.name}</h3>
                <p className={`text-sm mt-1 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                  {activeStat === 'Churned' && (client.manual_risk_reason || 'No churn reason recorded')}
                  {activeStat === 'At Risk' && (client.manual_risk_reason || 'Needs immediate attention due to health factors')}
                  {activeStat === 'Renewals Due' && `Renewal Date: ${formatDate(client.renewal_date)}`}
                  {activeStat === 'Healthy' && `Health Score: ${client.health_score}`}
                  {activeStat === 'Upgraded' && `Top Features: ${client.ai_features_used || 'Not analyzed yet'}`}
                </p>
              </div>
              <div className="flex flex-col items-end gap-2">
                <ChurnRiskBadge risk={client.churn_risk} />
              </div>
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
}
