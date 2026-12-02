/**
 * bizStore — which representatives this device manages. The data itself lives
 * on the server; here are only the links and their secret management keys.
 */
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { bigStorage } from '../utils/bigStorage';

export interface ManagedRep { slug: string; key: string; name: string }

interface BizState {
  reps: ManagedRep[];
  hydrated: boolean;
  add: (r: ManagedRep) => void;
  drop: (slug: string) => void;
}

export const useBizStore = create<BizState>()(
  persist(
    (set) => ({
      reps: [],
      hydrated: false,
      add: (r) => set((s) => ({ reps: [r, ...s.reps.filter((x) => x.slug !== r.slug)] })),
      drop: (slug) => set((s) => ({ reps: s.reps.filter((x) => x.slug !== slug) })),
    }),
    {
      name: 'one_biz_v1',
      storage: createJSONStorage(() => bigStorage),
      partialize: (s) => ({ reps: s.reps }),
      onRehydrateStorage: () => () => { useBizStore.setState({ hydrated: true }); },
    },
  ),
);
