/**
 * nowStore — everything ONE is holding for the person in "ONE — דבר אחד".
 *
 * Lives only on this device (key `one_now_v1`). Starts EMPTY: there is no demo
 * content, so whatever is on screen is something the person really said.
 * `pours` keeps the original text of every unload, word for word.
 */
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { bigStorage } from '../utils/bigStorage';
import { addDays, dayKey, livedDay, type Thing } from '../screens/now/core';

export interface Pour { id: string; text: string; ts: number }
export interface Focus { id: string; start: number; minutes: number }

interface NowState {
  things: Thing[];
  pours: Pour[];
  /** Never send text to the AI; sort with the local rules only. */
  onDevice: boolean;
  /** The lived day (ends 05:00) that was closed. */
  closedDay: string | null;
  focus: Focus | null;
  hydrated: boolean;

  keepPour: (text: string) => void;
  take: (things: Thing[]) => void;
  done: (id: string) => void;
  letGo: (id: string) => void;
  patch: (id: string, p: Partial<Thing>) => void;
  snooze: (id: string, how: 'hours' | 'tomorrow' | 'week') => void;
  /** The message went out: hold it and come back to check in two days. */
  sent: (id: string) => void;
  bringNow: (id: string) => void;
  startFocus: (id: string, minutes: number) => void;
  endFocus: () => void;
  closeDay: () => void;
  openDay: () => void;
  setOnDevice: (v: boolean) => void;
  restore: (things: Thing[]) => void;
  wipe: () => void;
}

const edit = (things: Thing[], id: string, p: Partial<Thing>) =>
  things.map((t) => (t.id === id ? { ...t, ...p } : t));

export const useNowStore = create<NowState>()(
  persist(
    (set, get) => ({
      things: [],
      pours: [],
      onDevice: false,
      closedDay: null,
      focus: null,
      hydrated: false,

      keepPour: (text) =>
        set((s) => ({ pours: [{ id: `p_${Date.now().toString(36)}`, text, ts: Date.now() }, ...s.pours] })),
      take: (things) => set((s) => ({ things: [...s.things, ...things] })),
      done: (id) =>
        set((s) => ({ things: edit(s.things, id, { doneAt: Date.now() }), focus: s.focus?.id === id ? null : s.focus })),
      letGo: (id) => set((s) => ({ things: edit(s.things, id, { letGoAt: Date.now() }) })),
      patch: (id, p) => set((s) => ({ things: edit(s.things, id, p) })),
      snooze: (id, how) => {
        const now = new Date();
        const p: Partial<Thing> =
          how === 'hours'
            ? { snoozeUntil: now.getTime() + 2 * 3600 * 1000 }
            : { lane: 'later', snoozeUntil: undefined, wake: dayKey(addDays(now, how === 'tomorrow' ? 1 : 7)) };
        set((s) => ({ things: edit(s.things, id, p), focus: null }));
      },
      sent: (id) => {
        const t = get().things.find((x) => x.id === id);
        if (!t) return;
        set((s) => ({
          things: edit(s.things, id, {
            lane: 'waiting', wake: dayKey(addDays(new Date(), 2)), message: undefined, snoozeUntil: undefined,
            step: t.to ? `לבדוק אם הגיעה תשובה: ${t.to}.` : 'לבדוק אם הגיעה תשובה.', minutes: 2, why: undefined,
          }),
          focus: null,
        }));
      },
      bringNow: (id) =>
        set((s) => ({
          things: edit(s.things, id, { lane: 'now', wake: undefined, snoozeUntil: undefined, letGoAt: undefined, weight: 9 }),
        })),
      startFocus: (id, minutes) => set({ focus: { id, start: Date.now(), minutes } }),
      endFocus: () => set({ focus: null }),
      closeDay: () => set({ closedDay: livedDay(new Date()), focus: null }),
      openDay: () => set({ closedDay: null }),
      setOnDevice: (onDevice) => set({ onDevice }),
      restore: (things) => set({ things }),
      wipe: () => set({ things: [], pours: [], closedDay: null, focus: null }),
    }),
    {
      name: 'one_now_v1',
      storage: createJSONStorage(() => bigStorage),
      partialize: (s) => ({
        things: s.things, pours: s.pours, onDevice: s.onDevice, closedDay: s.closedDay, focus: s.focus,
      }),
      onRehydrateStorage: () => () => { useNowStore.setState({ hydrated: true }); },
    },
  ),
);
