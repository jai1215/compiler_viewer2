import { create } from 'zustand';

interface LayoutState {
  isLeftMenuOpen: boolean;
  isRightPanelOpen: boolean;
  toggleLeftMenu: () => void;
  setLeftMenuOpen: (open: boolean) => void;
  toggleRightPanel: () => void;
  setRightPanelOpen: (open: boolean) => void;
}

export const useLayoutStore = create<LayoutState>((set) => ({
  isLeftMenuOpen: true,
  isRightPanelOpen: true,
  toggleLeftMenu: () => set((state) => ({ isLeftMenuOpen: !state.isLeftMenuOpen })),
  setLeftMenuOpen: (open) => set({ isLeftMenuOpen: open }),
  toggleRightPanel: () => set((state) => ({ isRightPanelOpen: !state.isRightPanelOpen })),
  setRightPanelOpen: (open) => set({ isRightPanelOpen: open }),
}));
