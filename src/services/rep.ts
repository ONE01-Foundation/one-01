/**
 * rep — client for the `rep` edge function (ONE לעסקים: the digital
 * representative). Owner calls carry the representative's management key.
 */
import { Platform } from 'react-native';
import { supabaseService } from './supabaseService';

export type FactTier = 'open' | 'ask';
export interface RepFact { id: string; topic: string; text: string; tier: FactTier }
export interface RepProfile {
  slug: string; kind: 'business' | 'person'; status: 'demo' | 'live' | 'off'; name: string; tagline: string; greeting: string;
  phone: string | null; accent: string; facts: RepFact[]; suggestions: string[]; plan_until: string;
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
  not_live: 'הרשת פתוחה לנציגים רשמיים ופעילים.',
  not_listed: 'כדי להציע צריך קודם להופיע ברשת.',
  pending: 'כבר יש בקשה שמחכה לאישור.',
  url: 'הקישור צריך להתחיל ב-https://',
  push: 'הדפדפן הזה לא נתמך להתראות.',
};
export class RepError extends Error {
  constructor(public code: string) { super(MESSAGES[code] ?? 'משהו לא עבד. כדאי לבדוק את החיבור ולנסות שוב.'); }
}

export const rep = <T>(body: Record<string, unknown>) => call<T>('rep', body);

export async function call<T>(fn: 'rep' | 'net', body: Record<string, unknown>): Promise<T> {
  if (!supabaseService.getClient()) supabaseService.initialize();
  const cfg = supabaseService.getConfig();
  if (!cfg) throw new RepError('server');
  let res: Response;
  try {
    res = await fetch(`${cfg.url}/functions/v1/${fn}?forceFunctionRegion=${DB_REGION}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: cfg.anonKey, Authorization: `Bearer ${cfg.anonKey}` },
      body: JSON.stringify(body),
    });
  } catch {
    throw new RepError('network');
  }
  const json = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new RepError(json.error ?? 'server');
  return json;
}

/** The link customers open. */
export function repLink(slug: string): string {
  const base = Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.origin : 'https://app.one01.io';
  return `${base}/r/?${slug}`;
}
export const prettyPhone = (p: string | null): string => (p ? `0${p.slice(3)}`.replace(/^(05\d|07\d)(\d{3})(\d{4})$/, '$1-$2$3') : '');
