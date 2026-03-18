import { useState, useCallback } from 'react';

export interface NotificationPreferences {
  soundEnabled: boolean;
  browserEnabled: boolean;
  bookingNotifs: boolean;
  groupNotifs: boolean;
  messageNotifs: boolean;
  paymentNotifs: boolean;
}

const STORAGE_KEY = 'notification-preferences';

const defaults: NotificationPreferences = {
  soundEnabled: true,
  browserEnabled: true,
  bookingNotifs: true,
  groupNotifs: true,
  messageNotifs: true,
  paymentNotifs: true,
};

function load(): NotificationPreferences {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return { ...defaults, ...JSON.parse(raw) };
  } catch {
    // ignore
  }
  return defaults;
}

export function useNotificationPreferences() {
  const [prefs, setPrefs] = useState<NotificationPreferences>(load);

  const update = useCallback((patch: Partial<NotificationPreferences>) => {
    setPrefs(prev => {
      const next = { ...prev, ...patch };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const shouldNotify = useCallback((type: string): boolean => {
    const current = load();
    switch (type) {
      case 'booking': return current.bookingNotifs;
      case 'group': return current.groupNotifs;
      case 'message': return current.messageNotifs;
      case 'payment': return current.paymentNotifs;
      default: return true;
    }
  }, []);

  return { prefs, update, shouldNotify };
}
