/**
 * Self-contained design tokens for the "ONE representative" surface (homeMode
 * 'rep'). Built clean from scratch so the new product has its own visual
 * language and never inherits the demo styling. Indigo = the system / ONE;
 * amber = the verified human on the other side.
 *
 * `oneTokens(scheme)` returns the palette for 'dark' | 'light'. The surface
 * reads the app's current scheme from themeStore and picks.
 */

export interface OneTokens {
  bg: string;
  bg2: string;
  panel: string;
  panel2: string;
  line: string;
  line2: string;
  fg: string;
  muted: string;
  faint: string;
  accent: string;
  accentSoft: string;
  onAccent: string;
  human: string;
  humanSoft: string;
  ok: string;
  okSoft: string;
  /** chat bubbles */
  bubbleYou: string;
  bubbleYouFg: string;
  bubbleOne: string;
}

const DARK: OneTokens = {
  bg: '#0A0B10',
  bg2: '#0D0F16',
  panel: '#13151E',
  panel2: '#1A1D28',
  line: 'rgba(255,255,255,0.09)',
  line2: 'rgba(255,255,255,0.16)',
  fg: '#EDEEF3',
  muted: '#9AA0B0',
  faint: '#6B7180',
  accent: '#8AA6FF',
  accentSoft: 'rgba(138,166,255,0.14)',
  onAccent: '#07122E',
  human: '#E7B670',
  humanSoft: 'rgba(231,182,112,0.14)',
  ok: '#6AD39B',
  okSoft: 'rgba(106,211,155,0.15)',
  bubbleYou: '#28386E',
  bubbleYouFg: '#EAF0FF',
  bubbleOne: '#1A1D28',
};

const LIGHT: OneTokens = {
  bg: '#F5F5F1',
  bg2: '#ECEBE6',
  panel: '#FFFFFF',
  panel2: '#F1F0EC',
  line: 'rgba(12,14,22,0.10)',
  line2: 'rgba(12,14,22,0.20)',
  fg: '#15171F',
  muted: '#555B68',
  faint: '#878D9A',
  accent: '#4A5FD0',
  accentSoft: 'rgba(74,95,208,0.10)',
  onAccent: '#FFFFFF',
  human: '#A9741F',
  humanSoft: 'rgba(169,116,31,0.12)',
  ok: '#2F8A5F',
  okSoft: 'rgba(47,138,95,0.12)',
  bubbleYou: '#DDE5FF',
  bubbleYouFg: '#1A2550',
  bubbleOne: '#FFFFFF',
};

export function oneTokens(scheme: 'dark' | 'light'): OneTokens {
  return scheme === 'dark' ? DARK : LIGHT;
}

/** Relative "when" label in Hebrew. */
export function whenHe(ts: number): string {
  const d = Math.max(0, Date.now() - ts);
  const m = Math.floor(d / 60000);
  if (m < 1) return 'עכשיו';
  if (m < 60) return `לפני ${m} ד׳`;
  const h = Math.floor(m / 60);
  if (h < 24) return `לפני ${h} ש׳`;
  const days = Math.floor(h / 24);
  if (days === 1) return 'אתמול';
  return `לפני ${days} ימים`;
}
