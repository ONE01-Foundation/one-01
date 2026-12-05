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
  /** The representative shown on the home screen. */
  current: string | null;
  /** The last "what's new" card this device has seen. */
  seen: string | null;
  /** The ONE operator's key, only on the operator's own device. */
  operator: string | null;
  hydrated: boolean;
  add: (r: ManagedRep) => void;
  drop: (slug: string) => void;
  setOperator: (key: string | null) => void;
  setCurrent: (slug: string | null) => void;
  setSeen: (v: string) => void;
}

export const useBizStore = create<BizState>()(
  persist(
    (set) => ({
      reps: [],
      current: null,
      seen: null,
      operator: null,
      hydrated: false,
      add: (r) => set((s) => ({ reps: [r, ...s.reps.filter((x) => x.slug !== r.slug)], current: r.slug })),
      drop: (slug) => set((s) => ({ reps: s.reps.filter((x) => x.slug !== slug), current: s.current === slug ? null : s.current })),
      setCurrent: (current) => set({ current }),
      setSeen: (seen) => set({ seen }),
      setOperator: (operator) => set({ operator }),
    }),
    {
      name: 'one_biz_v1',
      storage: createJSONStorage(() => bigStorage),
      partialize: (s) => ({ reps: s.reps, operator: s.operator, current: s.current, seen: s.seen }),
      onRehydrateStorage: () => () => { useBizStore.setState({ hydrated: true }); },
    },
  ),
);
