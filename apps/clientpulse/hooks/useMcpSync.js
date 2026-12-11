'use client';
import { useState, useEffect } from 'react';
import { api } from '../api/client';

export function useMcpSync(refreshAll) {
  const [mcpStatus, setMcpStatus] = useState('disconnected'); // 'disconnected' | 'connecting' | 'connected' | 'syncing'
  const [syncDetails, setSyncDetails] = useState(null);

  const beginSyncLoader = () => {
    setSyncDetails({
      is_syncing: true,
      progress: 0,
      processed: 0,
      total: 0,
      success_count: 0,
      failed_count: 0,
      current_client: null,
      message: 'Starting Data sync...',
      completed: false,
      error: null,
    });
  };

  const handleMcpConnect = async () => {
    try {
      setMcpStatus('connecting');
      const { sso_url } = await api.mcp.getSsoUrl();
      if (!sso_url) {
        alert('Failed to obtain authorization URL');
        setMcpStatus('disconnected');
        return;
      }

      // Open QuestionPro login in a popup window
      const width = 600, height = 700;
      const left = window.screenX + (window.outerWidth - width) / 2;
      const top = window.screenY + (window.outerHeight - height) / 2;
      const popup = window.open(
        sso_url,
        'QuestionPro Login',
        `width=${width},height=${height},left=${left},top=${top},toolbar=no,menubar=no,scrollbars=yes`
      );

      // Listen for the callback postMessage from the popup
      const handleMessage = async (event) => {
        if (event.data?.type === 'mcp-auth-success') {
          window.removeEventListener('message', handleMessage);
          setMcpStatus('connected');
          // Auto-trigger sync after successful auth
          try {
            setMcpStatus('syncing');
            beginSyncLoader();
            await api.mcp.triggerSync();
            if (refreshAll) await refreshAll();
            setMcpStatus('connected');
          } catch (syncErr) {
            console.error('Auto-sync failed:', syncErr);
            setMcpStatus('connected');
          }
        } else if (event.data?.type === 'mcp-auth-error') {
          window.removeEventListener('message', handleMessage);
          alert(`Authentication failed: ${event.data.error}`);
          setMcpStatus('disconnected');
        }
      };
      window.addEventListener('message', handleMessage);

      // Also poll in case postMessage fails (popup closes without sending)
      const pollInterval = setInterval(() => {
        if (popup && popup.closed) {
          clearInterval(pollInterval);
          // Check status from backend
          api.get('/mcp/status').then(status => {
            if (status.authenticated) {
              setMcpStatus('connected');
              window.removeEventListener('message', handleMessage);
            } else {
              setMcpStatus('disconnected');
              window.removeEventListener('message', handleMessage);
            }
          }).catch(() => {
            setMcpStatus('disconnected');
            window.removeEventListener('message', handleMessage);
          });
        }
      }, 1000);

    } catch (err) {
      console.error('Failed to start MCP OAuth:', err);
      alert('Failed to connect to Data Server. Is the backend running?');
      setMcpStatus('disconnected');
    }
  };

  // Poll for background sync status
  useEffect(() => {
    if (mcpStatus !== 'syncing') return;

    const checkSyncStatus = async () => {
      try {
        const res = await api.get('/mcp/sync/status');
        setSyncDetails(res);
        if (!res.is_syncing && mcpStatus === 'syncing') {
          setMcpStatus('connected');
          if (refreshAll) refreshAll();
        }
      } catch (err) {
        // ignore
      }
    };

    const interval = setInterval(checkSyncStatus, 3000);
    return () => clearInterval(interval);
  }, [mcpStatus, refreshAll]);

  const handleMcpSync = async () => {
    try {
      setMcpStatus('syncing');
      beginSyncLoader();
      await api.post('/mcp/sync/trigger');
    } catch (err) {
      console.error('Failed to trigger sync:', err);
      alert('Failed to trigger sync. Are you authenticated?');
      setMcpStatus(mcpStatus === 'connected' ? 'connected' : 'disconnected');
    }
  };

  return {
    mcpStatus,
    syncDetails,
    handleMcpConnect,
    handleMcpSync
  };
}
