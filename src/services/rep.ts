/**
 * rep — client for the `rep` edge function (ONE לעסקים: the digital
 * representative). Owner calls carry the representative's management key.
 */
import { Platform } from 'react-native';
import { supabaseService } from './supabaseService';

export type FactTier = 'open' | 'ask';
/** `src`: the public page it was read from, until a business takes the page over. */
export interface RepFact { id: string; topic: string; text: string; tier: FactTier; src?: string }
export interface RepProfile {
  slug: string; kind: 'business' | 'person'; status: 'demo' | 'live' | 'off'; name: string; tagline: string; greeting: string;
  phone: string | null; accent: string; facts: RepFact[]; suggestions: string[]; plan_until: string;
  verified?: 'site' | 'operator' | null;
}
export interface RepConversation {
  id: number; customer_name: string | null; customer_phone: string | null; need: string | null;
  status: 'open' | 'lead' | 'done'; customer_messages: number; last_at: string;
}
export interface RepQuestion { id: number; conversation_id: number | null; question: string; created_at: string }
export interface RepMessage { id: number; role: 'customer' | 'rep' | 'owner'; body: string; created_at: string }
export interface RepHome {
  profile: RepProfile; conversations: RepConversation[]; questions: RepQuestion[]; week: { conversations: number; leads: number };
}
export type RepDraft = Pick<RepProfile, 'name' | 'tagline' | 'greeting' | 'phone' | 'facts' | 'suggestions'>;
export interface RepRef { slug: string; key: string }

/** The function makes several database calls per request, so it runs beside the database. */
const DB_REGION = 'ap-southeast-2';

const MESSAGES: Record<string, string> = {
  slow_down: 'יותר מדי פעולות בזמן קצר. כדאי לנסות שוב בעוד כמה דקות.',
  busy: 'יש עומס על השירות היום. כדאי לנסות שוב מאוחר יותר.',
  too_short: 'צריך קצת יותר טקסט כדי לבנות ממנו נציג.',
  phone: 'מספר הטלפון לא נראה תקין. לדוגמה: 050-1234567.',
  name: 'חסר שם.',
  authorize: 'צריך לאשר שמותר לך לפעול בשם העסק.',
  wrong_key: 'קוד הניהול לא מתאים לנציג הזה.',
  not_found: 'הנציג לא נמצא. ייתכן שנמחק.',
  ai: 'ה-AI לא ענה. כדאי לנסות שוב.',
  not_allowed: 'אי אפשר לפרסם את הטקסט הזה ברשת.',
  no_partner: 'לא נמצא נציג בקישור הזה. צריך את הקישור של העסק, כמו שהוא שולח ללקוחות.',
  partner_kind: 'שותפות פתוחה בין עסקים רשמיים שקובעים תורים. אפשר להזמין את העסק להצטרף.',
  not_live: 'הרשת פתוחה לנציגים רשמיים ופעילים.',
  not_listed: 'כדי להציע צריך קודם להופיע ברשת.',
  pending: 'כבר יש בקשה שמחכה לאישור.',
  url: 'הקישור צריך להתחיל ב-https://',
  push: 'הדפדפן הזה לא נתמך להתראות.',
  closed: 'האתר הזה לא מרשה קריאה אוטומטית. אפשר להדביק את הטקסט, או לצרף צילום מסך.',
  site: 'לא הצלחתי לפתוח את האתר הזה. כדאי לבדוק את הקישור.',
  wrong_place: 'באתר הזה לא מופיע המקום שכתבת. ייתכן שזה עסק אחר.',
  taken: 'השעה הזאת כבר תפוסה.',
  staff: 'איש הצוות הזה לא עושה את השירות הזה, או שכבר לא בצוות.',
  cutoff: 'לפי מדיניות הביטול של העסק, כבר מאוחר מדי לשנות את התור בעצמך.',
  contacts_full: 'ברשימה יש כבר קרוב ל-5,000 לקוחות שיובאו, וזה המקסימום.',
  staff_busy: 'למי שיוצא מהצוות (או לכיסא שמבטלים) יש עוד תורים קדימה. קודם להעביר אותם לאיש צוות אחר, בטאב יומן עם ״להזיז״.',
  late: 'אי אפשר לשנות את הבקשה הזאת. ייתכן שהלקוח ביטל.',
  time: 'השעות לא נראות תקינות. לדוגמה: 13:00.',
  too_many: 'הגעת למספר הפריטים המרבי, 250.',
  thin: 'יש באתר מעט מדי מידע שאפשר לאמת. אפשר להדביק טקסט או לצרף צילום מסך.',
  image: 'לא הצלחתי להשתמש בתמונה הזאת. כדאי לנסות תמונה אחרת, ברורה וגדולה יותר.',
  too_long: 'התמונה גדולה מדי. כדאי לחתוך אותה ולנסות שוב.',
  claimed: 'הדף הזה כבר לא פתוח ללקיחה. ייתכן שכבר נלקח, שהוסר, או שהקישור פג.',
  mark: 'הטקסט לא נמצא בדף הבית של האתר. אם הוספת אותו עכשיו, לפעמים צריך לחכות כמה דקות.',
  removed: 'הדף הזה הוסר לבקשת העסק.',
  class: 'זה שיעור קבוצתי: נרשמים אליו דרך אחד המפגשים שלו, לא כתור רגיל.',
  not_class: 'השירות הזה לא מוגדר כשיעור קבוצתי. אפשר לסמן אותו כך בטאב הקטלוג.',
  full: 'אין יותר מקומות במפגש הזה.',
  gone: 'המפגש הזה בוטל או שכבר התחיל.',
  already: 'למספר הזה כבר יש מקום במפגש הזה.',
  cap: 'מספר המקומות צריך להיות בין 1 ל-200.',
  cap_low: 'כבר רשומים יותר אנשים ממספר המקומות הזה. קודם לבטל למישהו, אחר כך להקטין.',
  amount: 'הסכום צריך להיות בין 10 ל-10,000 ₪.',
  no_gifts: 'העסק לא מציע כרגע שוברי מתנה בעמוד.',
  answers: 'השאלות בהצהרה השתנו בינתיים. צריך לפתוח את הטופס מחדש.',
  agree: 'צריך לאשר שהפרטים נכונים.',
  no_health: 'העסק לא מבקש הצהרת בריאות.',
};
export class RepError extends Error {
  constructor(public code: string) { super(MESSAGES[code] ?? 'משהו לא עבד. כדאי לבדוק את החיבור ולנסות שוב.'); }
}

export const rep = <T>(body: Record<string, unknown>) => call<T>('rep', body);

export async function call<T>(fn: 'rep' | 'net' | 'media' | 'shop' | 'studio', body: Record<string, unknown>): Promise<T> {
  if (!supabaseService.getClient()) supabaseService.initialize();
  const cfg = supabaseService.getConfig();
  if (!cfg) throw new RepError('server');
  let res: Response;
  try {
    res = await fetch(`${cfg.url}/functions/v1/${fn}?forceFunctionRegion=${DB_REGION}`, {
      method: 'POST',
      // these functions check their own keys in the body. Without extra headers a browser skips its permission request, which costs half a second each time
      headers: Platform.OS === 'web' ? { 'Content-Type': 'text/plain' } : { 'Content-Type': 'application/json', apikey: cfg.anonKey, Authorization: `Bearer ${cfg.anonKey}` },
      body: JSON.stringify(body),
    });
  } catch {
    throw new RepError('network');
  }
  const json = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new RepError(json.error ?? 'server');
  return json;
}

/** A picture ONE drew, not a photo of the business. Said to customers as "illustration". */
export const isArt = (url?: string | null) => !!url && url.includes('/art-');

export const siteOrigin = () => (Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.origin : 'https://app.one01.io');
/** The link customers open. */
export const repLink = (slug: string) => `${siteOrigin()}/r/?${slug}`;
/** The link that lets a business take a page over. Whoever opens it can. */
export const claimLink = (slug: string, code: string) => `${siteOrigin()}/biz?claim=${slug}.${code}`;
export const prettyPhone = (p: string | null): string => (p ? `0${p.slice(3)}`.replace(/^(05\d|07\d)(\d{3})(\d{4})$/, '$1-$2$3') : '');
