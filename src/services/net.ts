/**
 * net — client for the `net` edge function: alerts, plans and the network, plus
 * the browser side of turning alerts on.
 */
import { Platform } from 'react-native';
import { call } from './rep';

export const CATEGORIES = [
  ['fitness', 'כושר ותנועה'], ['beauty', 'יופי וטיפוח'], ['home', 'בית ושיפוצים'], ['auto', 'רכב'], ['learn', 'שיעורים ולימודים'],
  ['health', 'בריאות וטיפול'], ['food', 'אוכל ואירועים'], ['digital', 'עיצוב ודיגיטל'], ['law', 'משפט וכספים'], ['other', 'אחר'],
] as const;

export interface NetWant { id: number; text: string; category: string; area: string; voices: number; created_at: string; reports?: number }
export interface NetOwner {
  category: string; area: string; listed: boolean; wants: NetWant[]; offers: { want_id: number; body: string }[];
  payments: { id: number; months: number; status: 'pending' | 'approved' | 'declined'; created_at: string }[];
  devices: number; price: string | null; pay_url: string | null;
}
export interface NetAdmin {
  reps: { id: number; slug: string; name: string; kind: string; status: 'demo' | 'live' | 'off'; plan_until: string; listed: boolean; category: string; created_at: string; week: number }[];
  payments: { id: number; profile_id: number; months: number; note: string; created_at: string }[];
  review: NetWant[];
  plan: { price?: string | null; pay_url?: string | null };
}

export const net = <T>(body: Record<string, unknown>) => call<T>('net', body);

/* ── alerts in the browser ── */

export type AlertState = 'on' | 'off' | 'denied' | 'install' | 'app' | 'none';
interface PushReg { pushManager: { getSubscription: () => Promise<PushSub | null>; subscribe: (o: object) => Promise<PushSub> } }
interface PushSub { endpoint: string }
type Web = {
  navigator: { serviceWorker?: { register: (u: string) => Promise<PushReg>; ready: Promise<PushReg>; getRegistration: () => Promise<PushReg | undefined> }; userAgent: string };
  Notification?: { permission: string; requestPermission: () => Promise<string> };
  PushManager?: unknown;
  atob: (s: string) => string;
};
const web = () => globalThis as unknown as Web;

/** 'install' = iPhone, where alerts work only after adding to the home screen. */
export async function alertState(): Promise<AlertState> {
  if (Platform.OS !== 'web') return 'app';
  const w = web();
  if (!w.navigator.serviceWorker || !w.PushManager || !w.Notification) return /iPhone|iPad/.test(w.navigator.userAgent) ? 'install' : 'none';
  if (w.Notification.permission === 'denied') return 'denied';
  const reg = await w.navigator.serviceWorker.getRegistration();
  return (await reg?.pushManager.getSubscription()) ? 'on' : 'off';
}

/** Ask the browser, then hand its push address to the server. `who` is the owner's or the operator's key. */
export async function turnAlertsOn(who: Record<string, unknown>): Promise<AlertState> {
  const w = web();
  if (!w.navigator.serviceWorker || !w.Notification) return 'none';
  if ((await w.Notification.requestPermission()) !== 'granted') return 'denied';
  await w.navigator.serviceWorker.register('/biz-sw.js');
  const reg = await w.navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    const { vapid } = await net<{ vapid: string }>({ action: 'info' });
    const raw = w.atob(vapid.replace(/-/g, '+').replace(/_/g, '/'));
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: Uint8Array.from(raw, (c) => c.charCodeAt(0)) });
  }
  await net({ action: 'sub', ...who, endpoint: sub.endpoint });
  return 'on';
}
export async function turnAlertsOff(who: Record<string, unknown>): Promise<void> {
  const reg = await web().navigator.serviceWorker?.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (sub) await net({ action: 'unsub', ...who, endpoint: sub.endpoint });
}
