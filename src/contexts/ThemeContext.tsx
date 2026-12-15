import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { colorVariables, CUSTOM_VARIABLES, HEX, type ColorPrefs } from '@/utils/colors';

export type ThemePreference = 'light' | 'dark' | 'system';
interface ThemeState {
  preference: ThemePreference; resolved: 'light' | 'dark'; setPreference: (value: ThemePreference) => void;
  colors: ColorPrefs; setColors: (value: ColorPrefs) => void;
}

const ThemeContext = createContext<ThemeState | null>(null);
const KEY = 'bow-theme';
const COLORS_KEY = 'bow-colors';
const media = () => window.matchMedia('(prefers-color-scheme: light)');
const readColors = (): ColorPrefs => {
  try { const saved = JSON.parse(localStorage.getItem(COLORS_KEY) || '{}') as ColorPrefs; return saved && typeof saved === 'object' ? saved : {}; } catch { return {}; }
};

// Tema e cores são as únicas preferências que ficam no localStorage (por navegador).
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [preference, setPreferenceState] = useState<ThemePreference>(() => {
    const saved = localStorage.getItem(KEY);
    return saved === 'light' || saved === 'dark' || saved === 'system' ? saved : 'dark';
  });
  const [colors, setColorsState] = useState<ColorPrefs>(readColors);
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
  useEffect(() => {
    const root = document.documentElement;
    const vars = colorVariables(colors, resolved);
    for (const name of CUSTOM_VARIABLES) { if (vars[name]) root.style.setProperty(name, vars[name]); else root.style.removeProperty(name); }
  }, [colors, resolved]);
  const setPreference = (value: ThemePreference) => { setPreferenceState(value); localStorage.setItem(KEY, value); };
  const setColors = (value: ColorPrefs) => {
    const clean = Object.fromEntries(Object.entries(value).filter(([, hex]) => hex && HEX.test(hex))) as ColorPrefs;
    setColorsState(clean);
    localStorage.setItem(COLORS_KEY, JSON.stringify(clean));
  };
  return <ThemeContext.Provider value={{ preference, resolved, setPreference, colors, setColors }}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const value = useContext(ThemeContext);
  if (!value) throw new Error('useTheme precisa do ThemeProvider.');
  return value;
}
