import { create } from 'zustand';

interface ThemeState {
  theme: 'dark' | 'light';
  toggleTheme: () => void;
  setTheme: (t: 'dark' | 'light') => void;
}

export const useThemeStore = create<ThemeState>((set) => ({
  theme: (typeof window !== 'undefined' ? localStorage.getItem('viewer-theme') as 'dark' | 'light' : 'dark') || 'dark',
  toggleTheme: () => set((state) => {
    const next = state.theme === 'dark' ? 'light' : 'dark';
    localStorage.setItem('viewer-theme', next);
    return { theme: next };
  }),
  setTheme: (theme) => {
    localStorage.setItem('viewer-theme', theme);
    set({ theme });
  },
}));
