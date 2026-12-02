/**
 * oneStore — the single source of truth for the NEW "ONE, the outbound
 * representative" product (homeMode 'rep'). Built clean from scratch; shares
 * nothing with the demo stores (mvpStore / one01*).
 *
 * The model, in one line: you give ONE an INTENT → it becomes a PROCESS → ONE
 * drafts outbound outreach → you approve (disclosure-controlled) → ONE sends
 * from its own identity → replies route back into that process's thread.
 * "By process, not by recipient."
 *
 * P1 lays the data model + create/read. P2 adds the AI draft + approve + send
 * loop; P4 wires the real email channel. The shape here is forward-compatible
 * with all of that.
 */
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { storage } from '../utils/session';

export type ProcStatus =
  | 'drafting'   // ONE is composing / you haven't approved the outbound yet
  | 'awaiting'   // sent, waiting for a reply
  | 'reply'      // a reply came back and needs you
  | 'done';      // closed

export type MsgFrom =
  | 'you'    // you → your ONE
  | 'one'    // your ONE → you
  | 'out'    // what ONE sent OUT on your behalf (system-styled)
  | 'reply'  // a reply that came back from the other side
  | 'sys';   // a status line

export interface OneMsg {
  id: string;
  from: MsgFrom;
  text: string;
  ts: number;
  /** For 'reply': who it's from. For 'out': who it went to. */
  who?: string;
}

export type Tier = 'open' | 'ask' | 'private';

export interface OneFact {
  id: string;
  label: string;
  value: string;
  tier: Tier;
}

export interface OneProcess {
  id: string;
  title: string;
  intent: string;
  status: ProcStatus;
  createdAt: number;
  updatedAt: number;
  messages: OneMsg[];
  /** The outbound message ONE composed, awaiting your approval. */
  draft?: string;
  /** Channel ONE will send through ('email' for now). */
  channel?: 'email';
  /** Who ONE is reaching / dealing with on the other side. */
  counterpart?: string;
}

interface OneState {
  /** ONE's own outbound identity (what the world sees it send FROM). */
  oneHandle: string;
  /** Your name (how ONE refers to you / signs where allowed). */
  displayName: string;
  /** What ONE knows about you + the disclosure tier of each fact. */
  facts: OneFact[];
  /** Your processes, newest first. */
  processes: OneProcess[];

  // ── actions ──
  createProcess: (intent: string) => string;
  addMessage: (pid: string, from: MsgFrom, text: string, who?: string) => void;
  setDraft: (pid: string, draft: string) => void;
  setStatus: (pid: string, status: ProcStatus) => void;
  setCounterpart: (pid: string, who: string) => void;
  removeProcess: (pid: string) => void;

  setDisplayName: (n: string) => void;
  setOneHandle: (h: string) => void;
  addFact: (label: string, value: string, tier?: Tier) => void;
  setFactTier: (id: string, tier: Tier) => void;
  setFactValue: (id: string, value: string) => void;
  removeFact: (id: string) => void;

  resetAll: () => void;
}

const uid = (p: string) => `${p}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

/** A short title from a free-text intent (first clause, capped). */
function titleFromIntent(intent: string): string {
  const clean = intent.trim().replace(/\s+/g, ' ');
  const firstLine = clean.split(/[.\n!?·]/)[0] || clean;
  return firstLine.length > 34 ? firstLine.slice(0, 33).trim() + '…' : firstLine;
}

const DEFAULT_FACTS: OneFact[] = [
  { id: 'f_name', label: 'שם', value: '', tier: 'open' },
  { id: 'f_email', label: 'אימייל', value: '', tier: 'ask' },
  { id: 'f_phone', label: 'טלפון', value: '', tier: 'private' },
  { id: 'f_city', label: 'אזור', value: '', tier: 'open' },
];

/** Two seeded processes so the surface is alive at rest (demo-grade). */
function seedProcesses(): OneProcess[] {
  const now = Date.now();
  return [
    {
      id: 'p_seed_gym',
      title: 'למצוא מאמן ריצה',
      intent: 'אני רוצה מאמן שיעזור לי לרוץ 10 ק״מ עד הקיץ',
      status: 'reply',
      createdAt: now - 1000 * 60 * 60 * 20,
      updatedAt: now - 1000 * 60 * 14,
      channel: 'email',
      counterpart: 'דנה ל. · מאמנת ריצה',
      messages: [
        { id: 'm1', from: 'you', text: 'אני רוצה מאמן שיעזור לי לרוץ 10 ק״מ עד הקיץ', ts: now - 1000 * 60 * 60 * 20 },
        { id: 'm2', from: 'one', text: 'סגור. ניסחתי פנייה קצרה ואשלח ל-3 מאמנים מאומתים באזורך — בלי לחשוף את הטלפון שלך.', ts: now - 1000 * 60 * 60 * 20 },
        { id: 'm3', from: 'out', text: 'פנייה נשלחה בשמך', who: '3 מאמני ריצה', ts: now - 1000 * 60 * 60 * 19 },
        { id: 'm4', from: 'reply', text: 'שמחה לעזור! יש לי מקום ביום ג׳ בבוקר, מתאים להתחיל ב-5 ק״מ?', who: 'דנה ל.', ts: now - 1000 * 60 * 15 },
        { id: 'm5', from: 'one', text: 'דנה (4.9, 7 שנ׳) פנויה ביום ג׳. שאתאם פגישת היכרות?', ts: now - 1000 * 60 * 14 },
      ],
    },
    {
      id: 'p_seed_quote',
      title: 'הצעות מחיר לשיפוץ',
      intent: 'תביא לי הצעות מחיר לשיפוץ מטבח קטן',
      status: 'awaiting',
      createdAt: now - 1000 * 60 * 60 * 5,
      updatedAt: now - 1000 * 60 * 60 * 2,
      channel: 'email',
      counterpart: '4 קבלנים',
      messages: [
        { id: 'q1', from: 'you', text: 'תביא לי הצעות מחיר לשיפוץ מטבח קטן', ts: now - 1000 * 60 * 60 * 5 },
        { id: 'q2', from: 'one', text: 'יוצא לדרך. פונה ל-4 קבלנים מאומתים לפי התיאור בלבד — בלי הכתובת המדויקת.', ts: now - 1000 * 60 * 60 * 5 },
        { id: 'q3', from: 'out', text: 'פנייה נשלחה בשמך', who: '4 קבלנים מאומתים', ts: now - 1000 * 60 * 60 * 4 },
      ],
    },
  ];
}

export const useOneStore = create<OneState>()(
  persist(
    (set, get) => ({
      oneHandle: 'you.one@one.im',
      displayName: '',
      facts: DEFAULT_FACTS,
      processes: seedProcesses(),

      createProcess: (intent) => {
        const id = uid('p');
        const now = Date.now();
        const proc: OneProcess = {
          id,
          title: titleFromIntent(intent),
          intent: intent.trim(),
          status: 'drafting',
          createdAt: now,
          updatedAt: now,
          channel: 'email',
          messages: [{ id: uid('m'), from: 'you', text: intent.trim(), ts: now }],
        };
        set((s) => ({ processes: [proc, ...s.processes] }));
        return id;
      },

      addMessage: (pid, from, text, who) =>
        set((s) => ({
          processes: s.processes.map((p) =>
            p.id === pid
              ? {
                  ...p,
                  updatedAt: Date.now(),
                  messages: [...p.messages, { id: uid('m'), from, text, ts: Date.now(), who }],
                }
              : p,
          ),
        })),

      setDraft: (pid, draft) =>
        set((s) => ({ processes: s.processes.map((p) => (p.id === pid ? { ...p, draft, updatedAt: Date.now() } : p)) })),

      setStatus: (pid, status) =>
        set((s) => ({ processes: s.processes.map((p) => (p.id === pid ? { ...p, status, updatedAt: Date.now() } : p)) })),

      setCounterpart: (pid, who) =>
        set((s) => ({ processes: s.processes.map((p) => (p.id === pid ? { ...p, counterpart: who } : p)) })),

      removeProcess: (pid) => set((s) => ({ processes: s.processes.filter((p) => p.id !== pid) })),

      setDisplayName: (displayName) =>
        set((s) => ({
          displayName,
          facts: s.facts.map((f) => (f.id === 'f_name' ? { ...f, value: displayName } : f)),
        })),
      setOneHandle: (oneHandle) => set({ oneHandle }),

      addFact: (label, value, tier = 'ask') =>
        set((s) => ({ facts: [...s.facts, { id: uid('f'), label, value, tier }] })),
      setFactTier: (id, tier) => set((s) => ({ facts: s.facts.map((f) => (f.id === id ? { ...f, tier } : f)) })),
      setFactValue: (id, value) => set((s) => ({ facts: s.facts.map((f) => (f.id === id ? { ...f, value } : f)) })),
      removeFact: (id) => set((s) => ({ facts: s.facts.filter((f) => f.id !== id) })),

      resetAll: () =>
        set({ oneHandle: 'you.one@one.im', displayName: '', facts: DEFAULT_FACTS, processes: seedProcesses() }),
    }),
    {
      name: 'one_rep_v1',
      storage: createJSONStorage(() => storage),
      partialize: (s) => ({
        oneHandle: s.oneHandle,
        displayName: s.displayName,
        facts: s.facts,
        processes: s.processes,
      }),
    },
  ),
);
