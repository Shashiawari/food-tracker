import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Theme } from '../lib/types';
import { getPreferences, savePreferences } from '../lib/api';
import { useAuth } from './AuthContext';

const KEY = 'plate-theme';

interface ThemeValue {
  theme: Theme;
  setTheme: (t: Theme) => Promise<void>;
}

const ThemeContext = createContext<ThemeValue | null>(null);

function apply(theme: Theme) {
  const dark = theme === 'dark' || (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark', dark);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#09090b' : '#fafafa');
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [theme, setThemeState] = useState<Theme>(() => (localStorage.getItem(KEY) as Theme) || 'system');

  useEffect(() => {
    apply(theme);
    if (theme !== 'system') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => apply('system');
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [theme]);

  // Sync the saved preference from the account so it follows the user across devices.
  useEffect(() => {
    if (!user) return;
    getPreferences()
      .then((p) => {
        setThemeState(p.theme);
        localStorage.setItem(KEY, p.theme);
      })
      .catch(() => undefined);
  }, [user]);

  const setTheme = useCallback(
    async (t: Theme) => {
      setThemeState(t);
      localStorage.setItem(KEY, t);
      if (user) await savePreferences(t);
    },
    [user],
  );

  return <ThemeContext.Provider value={{ theme, setTheme }}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
}
