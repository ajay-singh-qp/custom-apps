'use client';
import { createContext, useState, useCallback, useEffect, useRef } from 'react';
import { api } from '../api/client';
import { useNotifications } from '../hooks/useNotifications';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';

export const AppContext = createContext();

export function AppProvider({ children }) {
  const [clients, setClients] = useState([]);
  const [selectedClientId, setSelectedClientId] = useState(null);
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [appConfig, setAppConfig] = useState(null);
  const { notify } = useNotifications();
  const { showToast } = useToast();
  const { user } = useAuth();
  const knownAlertIdsRef = useRef(new Set());
  const isInitialLoadRef = useRef(true);
  const hasNotifiedRenewalsRef = useRef(false);
  const hasGeneratedAlertsRef = useRef(false);

  const fetchConfig = useCallback(async () => {
    try {
      const data = await api.get('/config');
      setAppConfig(data);
    } catch (err) {
      console.error('Failed to fetch config:', err);
    }
  }, []);

  const fetchClients = useCallback(async () => {
    try {
      setLoading(true);
      const data = await api.get('/clients');
      setClients(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Failed to fetch clients:', err);
      setClients([]);
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchAlerts = useCallback(async () => {
    try {
      const data = await api.get('/alerts');
      const alertsArray = Array.isArray(data) ? data : [];
      setAlerts(alertsArray);

      // Single notification for upcoming/due renewals within 45 days (CSM & AM assigned clients only)
      const isCsmOrAm = user?.role === 'CSM' || user?.role === 'Account Manager';
      if (!hasNotifiedRenewalsRef.current && isCsmOrAm && alertsArray.length > 0) {
        const renewalAlerts = alertsArray.filter(
          (a) => (a.alert_type === 'Renewal' || a.alert_type === 'Renewal Overdue') && !a.is_read && !a.is_archived
        );
        if (renewalAlerts.length > 0) {
          hasNotifiedRenewalsRef.current = true;
          const count = renewalAlerts.length;
          const notifTitle = `ClientPulse · ${count} Renewals Due (45 Days)`;

          const getRenewalOffsetDays = (a) => {
            const title = a.title || '';
            const overdueMatch = title.match(/(\d+)d overdue/i);
            if (overdueMatch) return -parseInt(overdueMatch[1], 10);
            if (/due today/i.test(title)) return 0;
            const daysMatch = title.match(/\((\d+)d\)/);
            if (daysMatch) return parseInt(daysMatch[1], 10);
            return 999;
          };

          // Sort by nearest / most urgent renewal
          const sortedRenewals = [...renewalAlerts].sort((a, b) => getRenewalOffsetDays(a) - getRenewalOffsetDays(b));

          const topNames = sortedRenewals.slice(0, 2).map((a) => {
            if (a.client_name) return a.client_name;
            return a.title
              .replace(/^(Overdue Renewal|Renewal Due Today|Upcoming Renewal):\s*|^Upcoming Renewal\s*—\s*/i, '')
              .replace(/\s*\([^)]*\)\s*$/, '')
              .trim();
          });
          const extra = count > 2 ? ` (+${count - 2} more)` : '';
          const notifBody = `Next: ${topNames.join(', ')}${extra} within 45 days.`;

          // Single native desktop notification
          notify(notifTitle, { body: notifBody });
          // Single in-app toast
          showToast({
            title: notifTitle,
            message: notifBody,
            type: 'info'
          });
        }
      }

      if (isInitialLoadRef.current) {
        // Record initial alert IDs so we never flood toasts on load
        knownAlertIdsRef.current = new Set(alertsArray.map((a) => a.id));
        isInitialLoadRef.current = false;
      } else {
        // Check for new real-time escalation threads explicitly assigned to user
        const newEscalations = alertsArray.filter(
          (a) => !knownAlertIdsRef.current.has(a.id) &&
                 !a.is_read &&
                 !a.is_archived &&
                 (a.alert_type === 'Escalation' || a.alert_type === 'Management Escalation')
        );

        if (newEscalations.length > 0) {
          // At most ONE notification for the latest escalation
          const latestEsc = newEscalations[0];
          const escBody = latestEsc.message && latestEsc.message.length > 85 ? `${latestEsc.message.slice(0, 80)}...` : latestEsc.message;
          notify(latestEsc.title, { body: escBody });
          showToast({
            title: latestEsc.title,
            message: latestEsc.message,
            type: 'thread',
            clientId: latestEsc.client_id,
            clientName: latestEsc.client_name,
          });
        }

        // Record all current alerts as known — NEVER loop and fire desktop notifications for hundreds of batch alerts
        alertsArray.forEach((a) => knownAlertIdsRef.current.add(a.id));
      }
    } catch (err) {
      console.error('Failed to fetch alerts:', err);
      setAlerts([]);
    }
  }, [notify, showToast, user?.role]);

  const generateAlerts = useCallback(async () => {
    if (!user?.id || hasGeneratedAlertsRef.current) return;
    hasGeneratedAlertsRef.current = true;
    try {
      await api.post('/alerts/generate', {});
      await fetchAlerts();
    } catch (err) {
      console.error('Failed to generate alerts:', err);
      hasGeneratedAlertsRef.current = false; // allow retry on error
    }
  }, [user?.id, fetchAlerts]);

  const refreshAll = useCallback(async () => {
    await Promise.all([fetchClients(), fetchAlerts()]);
  }, [fetchClients, fetchAlerts]);

  useEffect(() => {
    fetchConfig();
  }, [fetchConfig]);

  useEffect(() => {
    if (!user?.id) return;
    isInitialLoadRef.current = true;
    hasNotifiedRenewalsRef.current = false;
    hasGeneratedAlertsRef.current = false;
    fetchClients();
    generateAlerts();

    // Background poll for alerts and thread notifications every 8 seconds
    const interval = setInterval(() => {
      fetchAlerts();
    }, 8000);
    return () => clearInterval(interval);
  }, [user?.id, fetchClients, generateAlerts, fetchAlerts]);

  const selectedClient = clients.find(c => c.id === selectedClientId) || null;

  return (
    <AppContext.Provider value={{
      clients,
      setClients,
      selectedClientId,
      setSelectedClientId,
      selectedClient,
      alerts,
      setAlerts,
      loading,
      fetchClients,
      fetchAlerts,
      refreshAll,
      commandPaletteOpen,
      setCommandPaletteOpen,
      appConfig,
    }}>
      {children}
    </AppContext.Provider>
  );
}
