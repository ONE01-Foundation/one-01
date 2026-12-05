/** shop — client for the `shop` edge function: catalog, calendar, requests. Prices are in agorot. */
import { call } from './rep';

export type ShopMode = 'service' | 'shop';
export interface ItemOption { name: string; min: number; max: number; choices: { name: string; add: number }[] }
export interface ShopItem {
  id: number; kind: 'service' | 'product'; section: string; name: string; about: string; price: number | null; minutes: number | null;
  options: ItemOption[]; state: 'on' | 'out' | 'off'; photo?: string | null;
  /** a group class: how many places a new session has. null = one customer at a time */ cap?: number | null;
}
export interface ShopRules {
  hours: Record<string, [string, string][]>; step: number; notice: number; ahead: number; seats: number; auto: boolean;
  pickup: boolean; delivery: boolean; fee: number; min: number; area: string; address: string;
  /** the owner's own link for writing a review (Google); '' = none */ review?: string;
  /** hours before a confirmed appointment after which customers can't cancel or move it alone; 0 = until it starts */ cutoff?: number;
  /** named people, each on a chair of their own; empty = `seats` chairs with no names */ staff?: ShopStaff[];
  /** a deposit (agorot) for a new appointment, paid through the business's own link `pay`; ONE never sees the payment. 0 or no link = none */ deposit?: number; pay?: string;
  /** a health declaration before an appointment: the business's own questions (none = not asked), for `items` ([] = all services), good for `days` */
  health?: { q: string[]; items: number[]; days: number };
  /** gift vouchers on the page: whether customers can ask for one, and the sums offered (agorot) */ gifts?: { on: boolean; amounts: number[] };
}
/** A gift voucher. Asked for on the page (paid through the business's own link, then turned on by the business) or sold at the counter. */
export interface ShopGift {
  id: number; code: string; amount: number | null; items: number[]; what: string; from_name: string; to_name: string; greeting: string;
  buyer_name: string; buyer_phone: string | null; until: string; status: 'asked' | 'active' | 'used' | 'void'; by_owner: boolean;
  paid_said_at: string | null; active_at: string | null; used_at: string | null; created_at: string;
}
/** One health declaration as the business reads it: the questions as they were asked then. */
export interface ShopHealth { id: number; name: string; answers: { q: string; yes: boolean; more: string }[]; more: string; order_id: number | null; created_at: string }
/** A line of the month's vouchers: sold (became good) or used. */
export interface ShopGiftLine { date: string; code: string; what: string; amount: number | null; to: string; from: string; buyer: string; phone: string | null }
/** One person on the team. `not`: services they don't do (a new service is everybody's). `hours` null = the business hours. */
export interface ShopStaff { seat: number; name: string; not: number[]; hours: Record<string, [string, string][]> | null }
export const staffName = (rules: ShopRules, seat: number) => rules.staff?.find((s) => s.seat === seat)?.name ?? null;
export interface ShopOrder {
  id: number; kind: 'booking' | 'order' | 'block' | 'class'; lines: { id?: number; name: string; qty: number; picks: string[]; sum: number | null }[]; total: number; open_total: boolean;
  starts_at: string | null; ends_at: string | null; seat: number; how: 'pickup' | 'delivery' | null; address: string; name: string; phone: string | null;
  note: string; reply: string; status: 'new' | 'confirmed' | 'declined' | 'cancelled' | 'done' | 'noshow'; created_at: string; via: number | null;
  /** the customer pressed "I'll come" in the reminder link */ coming_at: string | null;
  /** the owner opened a reminder for it in WhatsApp */ reminded_at: string | null;
  /** code for that link, on upcoming appointments */ here?: string;
  /** the owner made it by phone or in person */ by_owner?: boolean;
  /** shared by a regular's appointments, so they can be cancelled together */ series?: string | null;
  cancelled_by?: 'customer' | 'business' | null;
  /** where it was before its last move */ moved_from?: string | null;
  /** when the customer moved it (an owner's move leaves this empty) */ moved_at?: string | null;
  /** the deposit asked (agorot), when the customer said they paid it, and when the owner saw it arrive */ deposit?: number; deposit_said_at?: string | null; deposit_at?: string | null;
  /** a place in this group class session */ class_id?: number | null;
  /** on a session (kind 'class'): how many places it has */ cap?: number | null;
  /** booked with this gift voucher (the business marks it used) */ gift_id?: number | null;
  /** the business asks for a health declaration: still needed, there, or there with a yes in it; and when it was signed */
  health?: 'need' | 'ok' | 'flag'; health_at?: string | null;
}
/** A free stretch in somebody's day, and the customers due again whose usual service fits in it. */
export interface ShopGap { date: string; seat: number; from: string; to: string; minutes: number; who: number[] }
/** One line of the month for the accountant: what took place as the calendar says, not receipts. */
export interface ShopMonthRow {
  id: number; date: string; time: string; kind: string; name: string; phone: string | null; what: string; seat: number; who: string | null;
  total: number; open: boolean; came: boolean; by_owner: boolean; deposit: number; card: string | null; class: boolean;
  /** paid with a gift voucher the business marked used (its code and sum): the money came when it was sold */ gift?: string | null;
}
export interface ShopMonth {
  month: string; rows: ShopMonthRow[]; cards: { date: string; name: string; phone: string; what: string; total: number; price: number }[];
  gifts?: { sold: ShopGiftLine[]; used: ShopGiftLine[] };
}
/** What `book` answers: without a time the free times of that day; with one, what was booked and what wasn't. */
export interface ShopBooked { times?: string[]; minutes?: number; made?: { id: number; starts_at: string; seat: number; here: string }[]; skipped?: { date: string; why: 'taken' | 'time' }[]; series?: string | null }
export interface ShopBoard {
  mode: ShopMode | null; shop: ShopRules; items: ShopItem[]; next: ShopOrder[]; recent: ShopOrder[]; cal: string; waits: ShopWait[]; partners: ShopPartner[]; missed: ShopMissed;
  week: { n: number; sum: number; closed: number; closed_sum: number };
  /** appointments that started in the last 36 hours and nobody marked: did they come? */ passed?: ShopPassed[];
  /** 30 days of appointments that started, and how many the owner marked "didn't come" */ shows?: ShopShows;
  /** for phones that are asking now: earlier visits here, and no-shows */ seen?: Record<string, { visits: number; noshow: number }>;
  /** customers who asked to hear when it's time again, and it is */ due?: ShopDue[];
  /** 90 days of invitations, and how many booked again after one */ invites?: { sent: number; back: number; sum: number };
  /** served this week and never asked for a review (everybody, not only happy ones); `sent`: opened in WhatsApp in 30 days */
  reviews?: { ask: ShopAsk[]; sent: number };
  /** open punch cards, with what they used counted from the calendar */ cards?: ShopCard[];
  /** a calendar link for each person on the team, with only their appointments */ cals?: { seat: number; name: string; url: string }[];
  /** the owner's own notes, by phone, for the people on the board */ notes?: Record<string, string>;
  /** last week (what took place) and this one (what is booked, and the free minutes left; null = no hours or a shop) */ weekly?: ShopWeekly;
  /** free stretches today and tomorrow, long enough for the shortest service */ gaps?: ShopGap[];
  /** gift vouchers asked for or good, and the ones used in the last month */ gifts?: ShopGift[];
}
export interface ShopWeekly {
  last: { from: string; to: string; n: number; sum: number; open: boolean; noshow: number; fresh: number };
  now: { from: string; to: string; n: number; sum: number; open: boolean; free: number | null };
}
/**
 * A punch card sold at the business (paid there, not through ONE). `used` counts visits that took place
 * between its opening and closing (or last day), plus `manual` corrections; `over`: visits past the end.
 */
export interface ShopCard {
  id: number; phone: string; name: string; items: number[]; what: string; total: number; price: number; manual: number; until: string | null;
  created_at: string; closed_at: string | null; used: number; over: number; ids: number[]; ended: boolean;
}
export interface ShopAsk { id: number; name: string; phone: string; what: string; at: string }
/** One line per phone, from the orders of the last year. `visits` and `spent` count only what took place. */
export interface ShopCustomer {
  phone: string; name: string; visits: number; spent: number; noshow: number; cancelled: number; last: string | null; next: string | null; again: boolean; since: string;
  history: { id: number; kind: 'booking' | 'order'; what: string; at: string; status: ShopOrder['status']; total: number }[];
  /** brought from the business's old system, nothing here yet */ imported?: boolean;
}
export interface ShopPassed { id: number; name: string; phone: string; what: string; starts_at: string; total: number }
export interface ShopShows { n: number; missed: number; missed_sum: number; reminded: { n: number; missed: number }; not: { n: number; missed: number } }
export interface ShopDue { id: number; name: string; phone: string; what: string; ids: number[]; days: number; gap: number; visits: number }
/** A business that customers are sent to, and sends back. `sent` and `got` count only people who booked. */
export interface ShopPartner { id: number; other: number; slug: string; name: string; status: 'asked' | 'on'; mine: boolean; sent: number; got: number }
/** Hours people asked for in the last 30 days and didn't get. No people in it. */
export interface ShopMissed { n: number; sum: number; sent: number; groups: { dow: number; part: 'day' | 'am' | 'noon' | 'pm'; kind: 'full' | 'closed'; n: number; sum: number }[] }
/** Somebody who wants to hear if a full day opens up. */
export interface ShopWait {
  id: number; what: string; ids: string; minutes: number; date: string; name: string; phone: string; created_at: string;
  /** the person they asked for (0 = anybody) */ seat?: number;
  /** times on that day that fit them and opened after they joined */ free?: string[];
}
/** Somebody brought from the business's old system: a name and a phone, no visits here yet. */
export interface ShopContact { phone: string; name: string; created_at: string }

export const shop = <T>(body: Record<string, unknown>) => call<T>('shop', body);
export const money = (a: number) => `${(a / 100).toFixed(a % 100 === 0 ? 0 : 2)} ₪`;
/** "59.90" → 5990; empty → null ("by arrangement"); nonsense → undefined */
export function agorot(v: string): number | null | undefined {
  const t = v.replace(/[₪,\s]/g, '');
  if (!t) return null;
  return /^\d{1,7}(\.\d{1,2})?$/.test(t) ? Math.round(Number(t) * 100) : undefined;
}

const TZ = 'Asia/Jerusalem';
export const dateOf = (iso: string | Date) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date(iso));
export const timeOf = (iso: string) => new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
export function dayLabel(date: string): string {
  const today = dateOf(new Date());
  const next = dateOf(new Date(Date.now() + 864e5));
  const t = new Date(`${date}T12:00:00Z`);
  const name = date === today ? 'היום' : date === next ? 'מחר' : new Intl.DateTimeFormat('he-IL', { weekday: 'long', timeZone: 'UTC' }).format(t);
  return `${name} ${t.getUTCDate()}.${t.getUTCMonth() + 1}`;
}

/** "מחר 4.12", but "ביום ראשון 6.12" */
export const onDay = (date: string): string => (date <= dateOf(new Date(Date.now() + 864e5)) ? '' : 'ב') + dayLabel(date);

/* ── hours as people write them: "9-13, 16:00-20:00" ── */
const clock = (v: string) => { const m = v.trim().match(/^(\d{1,2})(?::(\d{2}))?$/); return m && Number(m[1]) <= 24 && Number(m[2] ?? 0) < 60 ? `${m[1].padStart(2, '0')}:${m[2] ?? '00'}` : null; };
export const writeHours = (w: [string, string][] = []) => w.map(([a, b]) => `${a}-${b}`).join(', ');
/** null = not understood */
export function readHours(v: string): [string, string][] | null {
  if (!v.trim() || v.trim() === 'סגור') return [];
  const out: [string, string][] = [];
  for (const part of v.split(',')) {
    const [a, b] = part.split(/[-–]/).map(clock);
    if (!a || !b || a >= b) return null;
    out.push([a, b]);
  }
  return out;
}

/* ── choices, one in a line: "משפחתית +20" ── */
export const writeChoices = (o: ItemOption) => o.choices.map((c) => c.name + (c.add ? ` +${c.add / 100}` : '')).join('\n');
export const readChoices = (v: string) => v.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
  const m = l.match(/^(.*?)\s*\+\s*(\d+(?:\.\d{1,2})?)\s*₪?$/);
  return m && m[1] ? { name: m[1], add: Math.round(Number(m[2]) * 100) } : { name: l, add: 0 };
});

/** Names to start from. No prices: those are the owner's to write, and an item without one stays hidden. */
export const STARTERS: Record<ShopMode, { label: string; items: [string, string, number?][] }[]> = {
  service: [
    { label: 'ספרות', items: [['שיער', 'תספורת גבר', 30], ['שיער', 'תספורת ילד', 20], ['זקן', 'עיצוב זקן', 15], ['שיער', 'תספורת וזקן', 45]] },
    { label: 'יופי', items: [['ציפורניים', 'מניקור', 45], ['ציפורניים', 'לק ג׳ל', 60], ['פנים', 'טיפול פנים', 60], ['גבות', 'סידור גבות', 20]] },
    { label: 'טיפול', items: [['טיפולים', 'פגישת היכרות', 30], ['טיפולים', 'פגישה', 50], ['טיפולים', 'עיסוי', 60]] },
    { label: 'שיעורים', items: [['שיעורים', 'שיעור ניסיון', 45], ['שיעורים', 'שיעור פרטי', 60]] },
    { label: 'רכב ובית', items: [['שירותים', 'בדיקה', 30], ['שירותים', 'טיפול', 90], ['שירותים', 'ביקור בבית', 60]] },
  ],
  shop: [
    { label: 'פיצרייה', items: [['פיצות', 'מרגריטה'], ['פיצות', 'פיצה בהרכבה'], ['מאפים', 'לחם שום'], ['שתייה', 'שתייה גדולה']] },
    { label: 'בית קפה', items: [['שתייה חמה', 'הפוך'], ['מאפים', 'קרואסון'], ['ארוחות', 'ארוחת בוקר']] },
    { label: 'בגדים', items: [['חולצות', 'חולצה'], ['מכנסיים', 'ג׳ינס'], ['שמלות', 'שמלה']] },
    { label: 'מתנות ופרחים', items: [['זרים', 'זר קטן'], ['זרים', 'זר גדול'], ['מתנות', 'מארז מתנה']] },
  ],
};

/** The rules a new business starts with: the owner approves each request, and customers collect. No opening hours are assumed. */
export const SHOP_RULES: ShopRules = { hours: {}, step: 15, notice: 60, ahead: 21, seats: 1, auto: false, pickup: true, delivery: false, fee: 0, min: 0, area: '', address: '', review: '', cutoff: 0, deposit: 0, pay: '', staff: [] };
