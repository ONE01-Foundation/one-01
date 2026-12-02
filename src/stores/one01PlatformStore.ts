/**
 * one01PlatformStore — persisted state for the ONE01 Platform demo so it behaves
 * like a real app: you onboard once, and a single virtual-credit balance ties
 * the surfaces together (mini-game matches and show bets settle against it,
 * Market purchases debit it, and you can invest it in projects like shares).
 * Every move is recorded as a transaction. Still virtual — no crypto.
 *
 * Separate from mvpStore / one01Store so the consumer ONE app and the venture
 * factory are untouched. Key `one01_platform_v1`.
 */
import { create } from 'zustand';
import { persist, createJSONStorage, type StateStorage } from 'zustand/middleware';
import { storage } from '../utils/session';
import type { ShellHero } from '../data/one01/platform';

const platStorage: StateStorage = {
  getItem: async (name) => (await storage.getItem(name)) ?? null,
  setItem: async (name, value) => { await storage.setItem(name, value); },
  removeItem: async (name) => { await storage.removeItem(name); },
};

export interface PlatformTx {
  id: string;
  label: string;
  /** Positive = credit, negative = debit. */
  amount: number;
  ts: number;
  /** Which app's wallet this belongs to (undefined = ONE01 / main). */
  app?: string;
}

/** Seed balances for the per-app wallets (ONE01 uses the main `balance`). */
export const APP_SEED_BALANCES: Record<string, number> = { one: 320, winzi: 1480, mixstar: 560, xit: 740, sodex: 210 };

/** A virtual "share" position in a project (its live price fluctuates). */
export interface Position {
  shares: number;
  /** Average credits paid per share. */
  avgCost: number;
}

/** Something you published from Creator — it earns credits over time. */
export interface UserCreation {
  id: string;
  title: string;
  emoji: string;
  /** Creator pillar id it was built from (e.g. 'agents'). */
  kind: string;
  /** Which product's Creator it was built in (display only). */
  surface: string;
  ts: number;
  /** Last time earnings were collected (accrual anchor). */
  lastCollected: number;
  /** Total credits collected so far. */
  collected: number;
  /** Credits earned per minute (deterministic per creation). */
  rate: number;
  /** Rarity tier (cosmetics only: common/rare/epic/legendary). */
  rarity?: string;
  /** Edition count minted (cosmetics). */
  editions?: number;
}

/** Uncollected earnings a creation has accrued since it was last collected. */
export function pendingEarnings(c: UserCreation, now = Date.now()): number {
  return Math.floor(((now - c.lastCollected) / 60000) * c.rate);
}

/** A venture you spun up on ONE01 (the factory) — shows in Projects with a status + page. */
export interface Venture {
  id: string;
  name: string;
  emoji: string;
  /** venture | product | role | site */
  kind: string;
  /** Style step choice (sector / function / type / look). */
  sector: string;
  /** Current stage (from the kind's ladder). */
  status: string;
  /** Credits raised so far / funding goal (ventures only; 0 otherwise). */
  raised: number;
  goal: number;
  /** Total credits you have put into this venture (launch + rounds + kit). */
  spent: number;
  ts: number;
}

/** Stage ladder per venture kind — advancing walks along it. */
export const VENTURE_LADDER: Record<string, string[]> = {
  venture: ['Pre-seed', 'Seed', 'Series A', 'Scaling', 'Live'],
  product: ['Alpha', 'Beta', 'Launched', 'Scaling'],
  role: ['Hiring', 'Interviewing', 'Offer', 'Filled'],
  site: ['Draft', 'Live'],
};

/* ───────────────────────── notifications ───────────────────────── */

/** Where tapping a notification or feed post takes you. */
export type NotifNav =
  | { kind: 'home'; homeId: string }
  | { kind: 'wallet' }
  | { kind: 'market' }
  | { kind: 'create' }
  | { kind: 'network' };

export interface Notif { id: string; emoji: string; title: string; body: string; ts: number; nav?: NotifNav; }

/** Infer a navigation target from a transaction/activity label. */
export function labelNav(label: string): NotifNav {
  if (label.startsWith('Market · ')) return { kind: 'market' };
  if (/match|practice/i.test(label)) return { kind: 'home', homeId: 'winzi' };
  if (/bet|vote/i.test(label)) return { kind: 'home', homeId: 'mixstar' };
  if (/earnings|published/i.test(label)) return { kind: 'create' };
  if (/follow/i.test(label)) return { kind: 'network' };
  return { kind: 'wallet' };
}

const NOTIF_T0 = Date.now();
const NOTIF_SEED: Notif[] = [
  { id: 's1', emoji: '🏆', title: 'You reached Level 13', body: 'Keep the streak going', ts: NOTIF_T0 - 2 * 60000 },
  { id: 's2', emoji: '💬', title: 'nova started following you', body: 'Now following your ONE', ts: NOTIF_T0 - 9 * 60000, nav: { kind: 'network' } },
  { id: 's3', emoji: '🎯', title: 'Winzi rank updated', body: 'You climbed to Gold II', ts: NOTIF_T0 - 24 * 60000, nav: { kind: 'home', homeId: 'winzi' } },
  { id: 's4', emoji: '📺', title: 'Episode 4 voting is open', body: 'MixStar · Survive', ts: NOTIF_T0 - 52 * 60000, nav: { kind: 'home', homeId: 'mixstar' } },
  { id: 's5', emoji: '🤝', title: 'A provider replied', body: 'Renew license · step 2', ts: NOTIF_T0 - 95 * 60000, nav: { kind: 'home', homeId: 'one' } },
  { id: 's6', emoji: '⚡', title: 'New on ONE01 Market', body: 'Fresh signals & feeds dropped', ts: NOTIF_T0 - 3 * 3600000, nav: { kind: 'market' } },
];

/** Merge seeded platform updates with the wallet's real transactions, newest first. */
export function buildNotifs(transactions: PlatformTx[]): Notif[] {
  const txn: Notif[] = transactions.map((t) => ({
    id: t.id,
    emoji: t.amount >= 0 ? '💰' : '🧾',
    title: t.label,
    body: `${t.amount >= 0 ? '+' : ''}⟡${t.amount.toLocaleString()}`,
    ts: t.ts,
    nav: labelNav(t.label),
  }));
  return [...txn, ...NOTIF_SEED].sort((a, b) => b.ts - a.ts).slice(0, 40);
}

const START_BALANCE = 0; // new users start empty and must deposit (credits are 1:1 with USD)
const rid = () => `tx_${Date.now()}_${Math.floor(Math.random() * 1e4)}`;

/* ───────────────────────── live price model (deterministic) ─────────────────────────
 * Each investable project has a base price; the live price gently oscillates over
 * time via a few summed sines, seeded per id, so prices feel alive and a chart can
 * be drawn for any past instant — all without storing a tick history. */

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return Math.abs(h);
}

const BASE_PRICE: Record<string, number> = {
  winzi: 128, mixstar: 86, xit: 42, sodex: 24, one: 310, one01: 500,
};

export function basePrice(id: string): number {
  return BASE_PRICE[id] ?? 30 + (hashStr(id) % 140);
}

function wave(id: string, t: number): number {
  const seed = (hashStr(id) % 1000) / 160;
  return (
    Math.sin(t / 6.5 + seed) * 0.06 +
    Math.sin(t / 19 + seed * 1.7) * 0.035 +
    Math.sin(t / 53 + seed * 0.5) * 0.02
  );
}

/** Current live price for a project id, in virtual credits. */
export function livePrice(id: string): number {
  const t = Date.now() / 1000;
  return Math.max(1, Math.round(basePrice(id) * (1 + wave(id, t))));
}

/** A series of recent prices (oldest → newest) for drawing a mini chart. */
export function priceSeries(id: string, n = 28, stepSec = 45): number[] {
  const now = Date.now() / 1000;
  const base = basePrice(id);
  const out: number[] = [];
  for (let i = n - 1; i >= 0; i--) out.push(Math.max(1, Math.round(base * (1 + wave(id, now - i * stepSec)))));
  return out;
}

/** Percent change across the recent series (≈ "today"). */
export function dayChangePct(id: string): number {
  const s = priceSeries(id);
  if (!s.length || s[0] === 0) return 0;
  return ((s[s.length - 1] - s[0]) / s[0]) * 100;
}

interface One01PlatformState {
  /** Platform onboarding (ONE01) completed. */
  entered: boolean;
  /** Product ids whose onboarding was completed. */
  onboarded: string[];
  /** Virtual credit balance (⟡) — the ONE01 / main wallet. */
  balance: number;
  /** Per-app wallet balances for the other shell apps (ONE01 uses `balance`). */
  appBalances: Record<string, number>;
  transactions: PlatformTx[];
  /** Project id → share position. */
  positions: Record<string, Position>;
  /** Things you published from Creator. */
  creations: UserCreation[];
  /** Ventures you spun up on ONE01 (the factory). */
  ventures: Venture[];
  /** Kit items a venture owns (ventureId → kit ids), bought from its page. */
  ventureKits: Record<string, string[]>;
  /** Per-product news-banner overrides edited via the News Banner add-on (productId → slides). */
  bannerSlides: Record<string, ShellHero[]>;
  /** Things you've bought from a Store/Market (your collection — shows in the profile). */
  inventory: { id: string; title: string; subtitle?: string; emoji?: string; bg?: [string, string]; ts: number }[];
  /** User-contributed chidushim on Sodex knowledge cards (topicId → notes, newest first). */
  contributions: Record<string, { by: string; text: string; ts: number }[]>;
  /** Add-ons installed per product/venture (entityId → addon ids). */
  productAddons: Record<string, string[]>;
  /** Your running record per game/show (item id → plays / best / wins). Makes the flagship
      experiences remember you — surfaced on their detail pages. */
  playRecords: Record<string, { plays: number; best: number; wins: number; ts: number }>;
  /** Show ONE's living figure (the draggable floating orb) across the shells. Off by default. */
  showOrb: boolean;
  /** ONE01 shell appearance (products keep their own dark theme). */
  appearance: 'light' | 'dark';
  /** UI language. */
  lang: 'en' | 'he';
  /** Timestamp notifications were last opened (for the unread badge). */
  notifsSeenAt: number;
  /** Per-person follow overrides (id → following?). Absent = use the seed default. */
  follows: Record<string, boolean>;
  /** User-set profile photo (data URI or file URI); null = default icon. */
  avatarUri: string | null;
  /** Chosen display name (from the name/photo step after first sign-in). */
  displayName: string | null;
  /** @handle derived from the name/email (no leading @). */
  handle: string | null;
  /** Email of the signed-in account (if any). */
  email: string | null;
  /** How the user signed in: 'google' | 'email' | 'whatsapp' | 'wallet' | 'guest'. */
  authMethod: string | null;
  /** Rewards: consecutive days the daily reward was claimed. */
  rewardStreak: number;
  /** Local 'YYYY-MM-DD' of the last daily claim (null = never). */
  lastClaimDay: string | null;
  /** Quest ids already claimed. */
  claimedQuests: string[];

  setEntered: (v: boolean) => void;
  /** Set (or clear) the profile photo. */
  setAvatar: (uri: string | null) => void;
  /** Merge identity fields (name/handle/email/method) set at first sign-in. */
  setProfile: (p: { displayName?: string | null; handle?: string | null; email?: string | null; authMethod?: string | null }) => void;
  /** Claim today's daily reward; returns the credited amount (0 if already claimed today). */
  claimDaily: () => number;
  /** Claim a completed quest's reward once; false if already claimed. */
  claimQuest: (id: string, amount: number) => boolean;
  setAppearance: (v: 'light' | 'dark') => void;
  /** Toggle ONE's living figure on/off. */
  setShowOrb: (v: boolean) => void;
  setLang: (v: 'en' | 'he') => void;
  markNotifsSeen: () => void;
  /** Follow or unfollow a person by id. */
  setFollow: (id: string, following: boolean) => void;
  markOnboarded: (id: string) => void;
  /** Add credits (e.g. a match won, a bet paid out). */
  credit: (amount: number, label: string) => void;
  /** Spend credits; returns false (and does nothing) if the balance is too low. */
  debit: (amount: number, label: string) => boolean;
  /** Deposit into a specific app's wallet (ONE01 → main balance). */
  depositApp: (appId: string, amount: number, label: string) => void;
  /** Withdraw/spend from a specific app's wallet; false if too low. */
  withdrawApp: (appId: string, amount: number, label: string) => boolean;
  /** Balance of a specific app's wallet (ONE01 → main balance). */
  appBalance: (appId: string) => number;
  /** Buy `shares` of a project at `price` each; false if balance too low. */
  invest: (id: string, shares: number, price: number, label: string) => boolean;
  /** Sell `shares` of a project at `price` each; false if not enough held. */
  divest: (id: string, shares: number, price: number, label: string) => boolean;
  /** Buy `qty` tokens of `id` at `price`, paid from app `appId`'s wallet (Xit); false if too low. */
  buyToken: (appId: string, id: string, qty: number, price: number, label: string) => boolean;
  /** Sell `qty` tokens of `id` at `price`, proceeds to app `appId`'s wallet (Xit); false if not held. */
  sellToken: (appId: string, id: string, qty: number, price: number, label: string) => boolean;
  /** Publish a creation from Creator (starts earning). */
  publishCreation: (input: { title: string; emoji: string; kind: string; surface: string; rarity?: string; editions?: number; rateMult?: number }) => void;
  /** Collect a creation's pending earnings into the balance; returns the amount. */
  collectEarnings: (id: string) => number;
  /** Spin up a venture on ONE01 — it lands in Projects with a starting stage. */
  createVenture: (input: { name: string; emoji: string; kind: string; sector: string; cost: number }) => void;
  /** Advance a venture to the next stage (raise funds + record the round cost). */
  advanceVenture: (id: string, cost: number) => void;
  /** Attach a bought kit item to a venture (funding boost + recorded spend). */
  buyVentureKit: (ventureId: string, kitId: string, boost: number, price: number) => void;
  /** Replace a product's news-banner slides (News Banner add-on). Empty array clears the override. */
  setBannerSlides: (productId: string, slides: ShellHero[]) => void;
  /** Add a bought item to your collection (inventory). Ignores duplicates. */
  addToInventory: (item: { id: string; title: string; subtitle?: string; emoji?: string; bg?: [string, string] }) => void;
  /** Add a chidush (novel insight) to a Sodex knowledge card — the "teach" side. */
  addChidush: (topicId: string, text: string) => void;
  /** Record a finished game/show run (plays++, best = max, wins += win). */
  notePlay: (id: string, patch: { score?: number; win?: boolean }) => void;
  /** Install an add-on onto a product/venture. */
  installAddon: (entityId: string, addonId: string) => void;
  /** Remove an add-on from a product/venture. */
  removeAddon: (entityId: string, addonId: string) => void;
  resetDemo: () => void;
}

/* ───────────────────────── rewards (daily streak + quests) ─────────────────────────
 * A light engagement loop that also bootstraps the economy: a new user starts at 0
 * credits, and the daily reward + one-off quests give them a way to earn without a
 * deposit, tying every surface together (play, create, invest, follow, deposit). */

/** Local calendar day key 'YYYY-MM-DD' for a timestamp (defaults to now). */
function dayKey(ts: number = Date.now()): string {
  const d = new Date(ts);
  const m = `${d.getMonth() + 1}`.padStart(2, '0');
  const day = `${d.getDate()}`.padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

/** Escalating daily reward by streak day (caps at day 7). */
const DAILY_LADDER = [25, 40, 60, 90, 120, 160, 250];
/** Number of days in the streak ladder (for the UI pip row). */
export const DAILY_MAX_DAY = DAILY_LADDER.length;
/** Reward amount for a given streak day (caps at the last ladder day). */
export function dailyRewardFor(streak: number): number {
  return DAILY_LADDER[Math.min(Math.max(streak, 1), DAILY_LADDER.length) - 1];
}

/** Is today's daily reward unclaimed? */
export function dailyClaimable(s: Pick<One01PlatformState, 'lastClaimDay'>): boolean {
  return s.lastClaimDay !== dayKey();
}

/** The streak the NEXT claim will land on (continues yesterday's, else resets to 1). */
export function nextStreak(s: Pick<One01PlatformState, 'lastClaimDay' | 'rewardStreak'>): number {
  if (s.lastClaimDay === dayKey()) return s.rewardStreak; // already claimed today
  return s.lastClaimDay === dayKey(Date.now() - 864e5) ? s.rewardStreak + 1 : 1;
}

/** Amount the next daily claim would grant. */
export function nextDailyAmount(s: Pick<One01PlatformState, 'lastClaimDay' | 'rewardStreak'>): number {
  return dailyRewardFor(nextStreak(s));
}

export interface Quest {
  id: string;
  emoji: string;
  title: string;
  hint: string;
  reward: number;
  done: (s: One01PlatformState) => boolean;
}

/** One-off quests — progress is derived from existing state, so they auto-complete. */
export const QUESTS: Quest[] = [
  { id: 'q_profile', emoji: '🪪', title: 'Complete your profile', hint: 'Add a name and a photo', reward: 50, done: (s) => !!s.displayName && !!s.avatarUri },
  { id: 'q_deposit', emoji: '💰', title: 'Make your first deposit', hint: 'Top up your wallet', reward: 100, done: (s) => s.transactions.some((t) => /deposit/i.test(t.label)) },
  { id: 'q_match', emoji: '🏓', title: 'Play a match', hint: 'Win or play any game', reward: 40, done: (s) => s.transactions.some((t) => /match|practice|pong|winzi|game/i.test(t.label)) },
  { id: 'q_create', emoji: '🎨', title: 'Publish a creation', hint: 'Mint something in Creator', reward: 75, done: (s) => s.creations.length > 0 },
  { id: 'q_invest', emoji: '📈', title: 'Invest in a project', hint: 'Buy shares from a project page', reward: 60, done: (s) => Object.keys(s.positions).length > 0 },
  { id: 'q_follow', emoji: '🤝', title: 'Follow 3 people', hint: 'Build your network', reward: 50, done: (s) => Object.values(s.follows).filter(Boolean).length >= 3 },
  { id: 'q_venture', emoji: '🚀', title: 'Launch a venture', hint: 'Spin one up on ONE01', reward: 120, done: (s) => s.ventures.length > 0 },
];

/** Any reward to collect? (daily unclaimed, or a completed-but-unclaimed quest.) */
export function rewardsAvailable(s: One01PlatformState): boolean {
  if (dailyClaimable(s)) return true;
  return QUESTS.some((q) => q.done(s) && !s.claimedQuests.includes(q.id));
}

export const useOne01PlatformStore = create<One01PlatformState>()(
  persist(
    (set, get) => ({
      entered: false,
      onboarded: [],
      balance: START_BALANCE,
      appBalances: { ...APP_SEED_BALANCES },
      transactions: [],
      positions: {},
      creations: [],
      ventures: [],
      ventureKits: {},
      bannerSlides: {},
      inventory: [],
      contributions: {},
      productAddons: {},
      playRecords: {},
      showOrb: false,
      appearance: 'light',
      lang: 'en',
      notifsSeenAt: 0,
      follows: {},
      avatarUri: null,
      displayName: null,
      handle: null,
      email: null,
      authMethod: null,
      rewardStreak: 0,
      lastClaimDay: null,
      claimedQuests: [],

      setEntered: (v) => set({ entered: v }),
      setAvatar: (uri) => set({ avatarUri: uri }),
      setProfile: (p) =>
        set((s) => ({
          displayName: p.displayName !== undefined ? p.displayName : s.displayName,
          handle: p.handle !== undefined ? p.handle : s.handle,
          email: p.email !== undefined ? p.email : s.email,
          authMethod: p.authMethod !== undefined ? p.authMethod : s.authMethod,
        })),

      claimDaily: () => {
        const today = dayKey();
        const { lastClaimDay, rewardStreak } = get();
        if (lastClaimDay === today) return 0; // already claimed today
        const streak = lastClaimDay === dayKey(Date.now() - 864e5) ? rewardStreak + 1 : 1; // continue or reset
        const amount = dailyRewardFor(streak);
        set((s) => ({
          rewardStreak: streak,
          lastClaimDay: today,
          balance: s.balance + amount,
          transactions: [{ id: rid(), label: `Daily reward · day ${streak}`, amount, ts: Date.now() }, ...s.transactions].slice(0, 40),
        }));
        return amount;
      },

      claimQuest: (id, amount) => {
        if (get().claimedQuests.includes(id)) return false;
        set((s) => ({
          claimedQuests: [...s.claimedQuests, id],
          balance: s.balance + amount,
          transactions: [{ id: rid(), label: `Quest reward · ${id}`, amount, ts: Date.now() }, ...s.transactions].slice(0, 40),
        }));
        return true;
      },
      setAppearance: (v) => set({ appearance: v }),
      setShowOrb: (v) => set({ showOrb: v }),
      setLang: (v) => set({ lang: v }),
      markNotifsSeen: () => set({ notifsSeenAt: Date.now() }),
      setFollow: (id, following) => set((s) => ({ follows: { ...s.follows, [id]: following } })),
      markOnboarded: (id) =>
        set((s) => (s.onboarded.includes(id) ? s : { onboarded: [...s.onboarded, id] })),

      credit: (amount, label) =>
        set((s) => ({
          balance: s.balance + amount,
          transactions: [{ id: rid(), label, amount, ts: Date.now() }, ...s.transactions].slice(0, 40),
        })),

      debit: (amount, label) => {
        if (get().balance < amount) return false;
        set((s) => ({
          balance: s.balance - amount,
          transactions: [{ id: rid(), label, amount: -amount, ts: Date.now() }, ...s.transactions].slice(0, 40),
        }));
        return true;
      },

      appBalance: (appId) => (appId === 'one01' ? get().balance : (get().appBalances?.[appId] ?? APP_SEED_BALANCES[appId] ?? 0)),

      depositApp: (appId, amount, label) =>
        set((s) => {
          const tx = { id: rid(), label, amount, ts: Date.now(), app: appId };
          if (appId === 'one01') return { balance: s.balance + amount, transactions: [tx, ...s.transactions].slice(0, 40) };
          const base = s.appBalances ?? { ...APP_SEED_BALANCES };
          const cur = base[appId] ?? APP_SEED_BALANCES[appId] ?? 0;
          return { appBalances: { ...base, [appId]: cur + amount }, transactions: [tx, ...s.transactions].slice(0, 40) };
        }),

      withdrawApp: (appId, amount, label) => {
        const cur = appId === 'one01' ? get().balance : (get().appBalances?.[appId] ?? APP_SEED_BALANCES[appId] ?? 0);
        if (cur < amount) return false;
        set((s) => {
          const tx = { id: rid(), label, amount: -amount, ts: Date.now(), app: appId };
          if (appId === 'one01') return { balance: s.balance - amount, transactions: [tx, ...s.transactions].slice(0, 40) };
          const base = s.appBalances ?? { ...APP_SEED_BALANCES };
          const c = base[appId] ?? APP_SEED_BALANCES[appId] ?? 0;
          return { appBalances: { ...base, [appId]: c - amount }, transactions: [tx, ...s.transactions].slice(0, 40) };
        });
        return true;
      },

      invest: (id, shares, price, label) => {
        const cost = Math.round(shares * price);
        if (shares <= 0 || get().balance < cost) return false;
        set((s) => {
          const prev = s.positions[id] ?? { shares: 0, avgCost: 0 };
          const total = prev.shares + shares;
          const avgCost = total > 0 ? (prev.avgCost * prev.shares + cost) / total : 0;
          return {
            balance: s.balance - cost,
            positions: { ...s.positions, [id]: { shares: total, avgCost } },
            transactions: [{ id: rid(), label, amount: -cost, ts: Date.now() }, ...s.transactions].slice(0, 40),
          };
        });
        return true;
      },

      divest: (id, shares, price, label) => {
        const pos = get().positions[id];
        if (!pos || shares <= 0 || pos.shares < shares) return false;
        const proceeds = Math.round(shares * price);
        set((s) => {
          const prev = s.positions[id]!;
          const remaining = prev.shares - shares;
          const positions = { ...s.positions };
          if (remaining <= 0) delete positions[id];
          else positions[id] = { shares: remaining, avgCost: prev.avgCost };
          return {
            balance: s.balance + proceeds,
            positions,
            transactions: [{ id: rid(), label, amount: proceeds, ts: Date.now() }, ...s.transactions].slice(0, 40),
          };
        });
        return true;
      },

      buyToken: (appId, id, qty, price, label) => {
        const cost = Math.round(qty * price);
        const cur = appId === 'one01' ? get().balance : (get().appBalances?.[appId] ?? APP_SEED_BALANCES[appId] ?? 0);
        if (qty <= 0 || cur < cost) return false;
        set((s) => {
          const prev = s.positions[id] ?? { shares: 0, avgCost: 0 };
          const total = prev.shares + qty;
          const avgCost = total > 0 ? (prev.avgCost * prev.shares + cost) / total : 0;
          const positions = { ...s.positions, [id]: { shares: total, avgCost } };
          const tx = { id: rid(), label, amount: -cost, ts: Date.now(), app: appId };
          const transactions = [tx, ...s.transactions].slice(0, 40);
          if (appId === 'one01') return { balance: s.balance - cost, positions, transactions };
          const base = s.appBalances ?? { ...APP_SEED_BALANCES };
          const c = base[appId] ?? APP_SEED_BALANCES[appId] ?? 0;
          return { appBalances: { ...base, [appId]: c - cost }, positions, transactions };
        });
        return true;
      },

      sellToken: (appId, id, qty, price, label) => {
        const pos = get().positions[id];
        if (!pos || qty <= 0 || pos.shares < qty) return false;
        const proceeds = Math.round(qty * price);
        set((s) => {
          const prev = s.positions[id]!;
          const remaining = prev.shares - qty;
          const positions = { ...s.positions };
          if (remaining <= 0) delete positions[id];
          else positions[id] = { shares: remaining, avgCost: prev.avgCost };
          const tx = { id: rid(), label, amount: proceeds, ts: Date.now(), app: appId };
          const transactions = [tx, ...s.transactions].slice(0, 40);
          if (appId === 'one01') return { balance: s.balance + proceeds, positions, transactions };
          const base = s.appBalances ?? { ...APP_SEED_BALANCES };
          const c = base[appId] ?? APP_SEED_BALANCES[appId] ?? 0;
          return { appBalances: { ...base, [appId]: c + proceeds }, positions, transactions };
        });
        return true;
      },

      publishCreation: (input) =>
        set((s) => {
          const now = Date.now();
          const mult = input.rateMult ?? 1;
          const rate = Math.round((30 + (hashStr(input.title + now) % 60)) * mult); // base 30–89 ×rarity
          const c: UserCreation = {
            id: `cr_${now}_${Math.floor(Math.random() * 1e4)}`,
            title: input.title, emoji: input.emoji, kind: input.kind, surface: input.surface,
            ts: now, lastCollected: now, collected: 0, rate,
            rarity: input.rarity, editions: input.editions,
          };
          return { creations: [c, ...s.creations].slice(0, 30) };
        }),

      collectEarnings: (id) => {
        const c = get().creations.find((x) => x.id === id);
        if (!c) return 0;
        const pending = pendingEarnings(c);
        if (pending <= 0) return 0;
        const now = Date.now();
        set((s) => ({
          balance: s.balance + pending,
          creations: s.creations.map((x) => (x.id === id ? { ...x, lastCollected: now, collected: x.collected + pending } : x)),
          transactions: [{ id: rid(), label: `${c.title} earnings`, amount: pending, ts: now }, ...s.transactions].slice(0, 40),
        }));
        return pending;
      },

      createVenture: (input) =>
        set((s) => {
          const now = Date.now();
          const ladder = VENTURE_LADDER[input.kind] ?? ['Live'];
          const goal = input.kind === 'venture' ? 4000 + (hashStr(input.name) % 6000) : 0;
          const v: Venture = {
            id: `vt_${now}_${Math.floor(Math.random() * 1e4)}`,
            name: input.name, emoji: input.emoji, kind: input.kind, sector: input.sector,
            status: ladder[0], raised: 0, goal, spent: input.cost, ts: now,
          };
          return { ventures: [v, ...s.ventures].slice(0, 30) };
        }),

      advanceVenture: (id, cost) =>
        set((s) => ({
          ventures: s.ventures.map((v) => {
            if (v.id !== id) return v;
            const ladder = VENTURE_LADDER[v.kind] ?? ['Live'];
            const i = ladder.indexOf(v.status);
            const next = i >= 0 && i < ladder.length - 1 ? ladder[i + 1] : v.status;
            const step = ladder.length > 1 ? Math.round(v.goal / (ladder.length - 1)) : v.goal;
            const raised = v.goal > 0 ? Math.min(v.goal, v.raised + step) : v.raised;
            return { ...v, status: next, raised, spent: (v.spent ?? 0) + cost };
          }),
        })),

      buyVentureKit: (ventureId, kitId, boost, price) =>
        set((s) => {
          const owned = s.ventureKits[ventureId] ?? [];
          if (owned.includes(kitId)) return {};
          return {
            ventureKits: { ...s.ventureKits, [ventureId]: [...owned, kitId] },
            ventures: s.ventures.map((v) => (v.id === ventureId ? { ...v, spent: (v.spent ?? 0) + price, raised: v.goal > 0 ? Math.min(v.goal, v.raised + boost) : v.raised } : v)),
          };
        }),

      setBannerSlides: (productId, slides) =>
        set((s) => {
          const next = { ...s.bannerSlides };
          if (!slides.length) delete next[productId];
          else next[productId] = slides;
          return { bannerSlides: next };
        }),

      addToInventory: (item) =>
        set((s) => (s.inventory.some((x) => x.id === item.id) ? {} : { inventory: [{ ...item, ts: Date.now() }, ...s.inventory].slice(0, 50) })),

      addChidush: (topicId, text) =>
        set((s) => {
          const t = text.trim();
          if (!t) return {};
          const by = s.displayName || (s.handle ? `@${s.handle}` : 'you');
          const prev = s.contributions[topicId] ?? [];
          return { contributions: { ...s.contributions, [topicId]: [{ by, text: t, ts: Date.now() }, ...prev].slice(0, 20) } };
        }),

      notePlay: (id, { score = 0, win = false }) =>
        set((s) => {
          const cur = s.playRecords[id] ?? { plays: 0, best: 0, wins: 0, ts: 0 };
          return { playRecords: { ...s.playRecords, [id]: { plays: cur.plays + 1, best: Math.max(cur.best, score), wins: cur.wins + (win ? 1 : 0), ts: Date.now() } } };
        }),

      installAddon: (entityId, addonId) =>
        set((s) => {
          const owned = s.productAddons[entityId] ?? [];
          if (owned.includes(addonId)) return {};
          return { productAddons: { ...s.productAddons, [entityId]: [...owned, addonId] } };
        }),

      removeAddon: (entityId, addonId) =>
        set((s) => {
          const owned = s.productAddons[entityId] ?? [];
          if (!owned.includes(addonId)) return {};
          return { productAddons: { ...s.productAddons, [entityId]: owned.filter((a) => a !== addonId) } };
        }),

      resetDemo: () => set({ entered: false, onboarded: [], balance: START_BALANCE, appBalances: { ...APP_SEED_BALANCES }, transactions: [], positions: {}, creations: [], ventures: [], ventureKits: {}, bannerSlides: {}, inventory: [], contributions: {}, productAddons: {}, playRecords: {}, showOrb: false, notifsSeenAt: 0, follows: {}, avatarUri: null, displayName: null, handle: null, email: null, authMethod: null, rewardStreak: 0, lastClaimDay: null, claimedQuests: [] }),
    }),
    { name: 'one01_platform_v1', version: 1, storage: createJSONStorage(() => platStorage) },
  ),
);
