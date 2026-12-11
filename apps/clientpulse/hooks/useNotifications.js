'use client';
import { useEffect, useCallback } from 'react';

export function useNotifications() {
  useEffect(() => {
    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission();
    }
  }, []);

  const notify = useCallback((title, options = {}) => {
    if (!('Notification' in window)) return;
    
    // Ensure title always starts with "ClientPulse"
    const formattedTitle = title && title.toLowerCase().includes('clientpulse')
      ? title
      : `ClientPulse · ${title || 'Notification'}`;

    if (Notification.permission === 'granted') {
      try {
        const notification = new Notification(formattedTitle, {
          icon: '/favicon.svg',
          ...options
        });
        
        notification.onclick = () => {
          window.focus();
          notification.close();
        };
      } catch (e) {
        console.warn('Notification failed', e);
      }
    } else if (Notification.permission === 'default') {
      Notification.requestPermission().then(permission => {
        if (permission === 'granted') {
          notify(title, options);
        }
      });
    }
  }, []);

  return { notify };
}
