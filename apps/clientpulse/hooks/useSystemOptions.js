'use client';
import { useState, useEffect, useCallback } from 'react';
import { api } from '@/api/client';

export function useSystemOptions(category, fallbackLabels = []) {
  const [options, setOptions] = useState(() => 
    fallbackLabels.map(label => ({ id: label, label, value: label, is_active: 1 }))
  );
  const [loading, setLoading] = useState(true);

  const fetchOptions = useCallback(async () => {
    try {
      const data = await api.get(`/admin/options?category=${encodeURIComponent(category)}&active_only=true`);
      if (Array.isArray(data) && data.length > 0) {
        setOptions(data);
      } else if (fallbackLabels.length > 0) {
        setOptions(fallbackLabels.map(label => ({ id: label, label, value: label, is_active: 1 })));
      }
    } catch {
      // Fallback on error/offline
      if (fallbackLabels.length > 0) {
        setOptions(fallbackLabels.map(label => ({ id: label, label, value: label, is_active: 1 })));
      }
    } finally {
      setLoading(false);
    }
  }, [category, fallbackLabels]);

  useEffect(() => {
    fetchOptions();
  }, [fetchOptions]);

  const labels = options.map(o => o.label || o.value);

  return { options, labels, loading, refetch: fetchOptions };
}
