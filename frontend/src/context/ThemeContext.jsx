import { createContext, useContext, useEffect, useState } from 'react';

const ThemeContext = createContext(null);

export const GLASS_SAMPLES = [
  {
    id: 'violet',
    name: 'Violet Nebula',
    desc: 'Deep space violet & neon indigo glass',
    swatch: 'from-violet-600 to-indigo-500',
  },
  {
    id: 'aurora',
    name: 'Aurora Cyber',
    desc: 'Midnight slate with cyan & emerald aurora glass',
    swatch: 'from-cyan-500 to-emerald-500',
  },
  {
    id: 'crystal',
    name: 'Crystal Prism',
    desc: 'Luminous frosted pearl & pastel prism glass',
    swatch: 'from-indigo-400 to-sky-300',
  },
];

export function ThemeProvider({ children }) {
  const [glassTheme, setGlassTheme] = useState(() => {
    return localStorage.getItem('agentops_glass_theme') || 'violet';
  });

  useEffect(() => {
    localStorage.setItem('agentops_glass_theme', glassTheme);
  }, [glassTheme]);

  return (
    <ThemeContext.Provider value={{ glassTheme, setGlassTheme, samples: GLASS_SAMPLES }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useGlassTheme() {
  return useContext(ThemeContext);
}
