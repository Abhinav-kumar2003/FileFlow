import { create } from "zustand";
import { persist } from "zustand/middleware";

interface RecentsState {
  recentSlugs: string[];
  pushRecent: (slug: string) => void;
  clear: () => void;
}

/** Recently used tools, kept locally on the device (no account needed). */
export const useRecents = create<RecentsState>()(
  persist(
    (set) => ({
      recentSlugs: [],
      pushRecent: (slug) =>
        set((s) => {
          const next = [slug, ...s.recentSlugs.filter((x) => x !== slug)].slice(0, 8);
          return { recentSlugs: next };
        }),
      clear: () => set({ recentSlugs: [] }),
    }),
    { name: "fileflow-recents" }
  )
);
