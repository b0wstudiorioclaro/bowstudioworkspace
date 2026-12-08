import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

export type ThemePreference = 'light' | 'dark' | 'system';
interface ThemeState { preference: ThemePreference; resolved: 'light' | 'dark'; setPreference: (value: ThemePreference) => void }

const ThemeContext = createContext<ThemeState | null>(null);
const KEY = 'bow-theme';
const media = () => window.matchMedia('(prefers-color-scheme: light)');

// Preferência de tema é o único tipo de dado que fica no localStorage.
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [preference, setPreferenceState] = useState<ThemePreference>(() => {
    const saved = localStorage.getItem(KEY);
    return saved === 'light' || saved === 'dark' || saved === 'system' ? saved : 'dark';
  });
  const [systemLight, setSystemLight] = useState(() => media().matches);
  useEffect(() => {
    const query = media();
    const listener = () => setSystemLight(query.matches);
    query.addEventListener('change', listener);
    return () => query.removeEventListener('change', listener);
  }, []);
  const resolved = preference === 'system' ? (systemLight ? 'light' : 'dark') : preference;
  useEffect(() => {
    document.documentElement.dataset.theme = resolved;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', resolved === 'light' ? '#f4f1ee' : '#0c0c0e');
  }, [resolved]);
  const setPreference = (value: ThemePreference) => { setPreferenceState(value); localStorage.setItem(KEY, value); };
  return <ThemeContext.Provider value={{ preference, resolved, setPreference }}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const value = useContext(ThemeContext);
  if (!value) throw new Error('useTheme precisa do ThemeProvider.');
  return value;
}
