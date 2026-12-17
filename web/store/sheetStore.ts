import { create } from "zustand";

type SheetState = {
  isOpen: boolean;
  sourceNodeId: string | null;
  openSheet: (sourceNodeId?: string) => void;
  closeSheet: () => void;
  toggleSheet: () => void;
};

export const useSheetStore = create<SheetState>((set) => ({
  isOpen: false,
  sourceNodeId: null,
  openSheet: (sourceNodeId) =>
    set({ isOpen: true, sourceNodeId: sourceNodeId ?? null }),
  closeSheet: () => set({ isOpen: false, sourceNodeId: null }),
  toggleSheet: () => set((s) => ({ isOpen: !s.isOpen })),
}));
