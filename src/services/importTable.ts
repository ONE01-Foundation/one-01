/**
 * importTable — reads a customer list pasted from Excel, Google Sheets or an old booking system's export
 * (tab, semicolon or comma separated, with or without a header row). Pure functions, no network.
 * Only what the owner can check is taken: a name, a phone, a note, and for a future appointment its
 * date, time, service and person. Nothing is guessed that the table doesn't say.
 */

export type Col = 'name' | 'first' | 'last' | 'phone' | 'note' | 'date' | 'time' | 'when' | 'service' | 'staff';
export interface Line { name: string; phone: string; note: string; date: string | null; time: string | null; service: string; staff: string }
export interface Table {
  /** which column holds what (index into each row) */ cols: Partial<Record<Col, number>>;
  header: string[] | null;
  lines: Line[];
  /** rows with no usable phone or name */ bad: number;
  /** the same phone again further down (the first one is kept) */ twice: number;
}

/* ── cells ── */

/** Splits pasted text into rows of cells. Tabs win (that's what a spreadsheet copies); else ; or , with CSV quotes. */
export function cells(text: string): string[][] {
  const lines = text.replace(/\r\n?/g, '\n').split('\n').filter((l) => l.trim());
  if (lines.length === 0) return [];
  const head = lines.slice(0, 5).join('\n');
  const sep = head.includes('\t') ? '\t' : (head.match(/;/g)?.length ?? 0) > (head.match(/,/g)?.length ?? 0) ? ';' : ',';
  if (sep === '\t') return lines.map((l) => l.split('\t').map((c) => c.trim().replace(/^"(.*)"$/s, '$1').replace(/""/g, '"')));
  return lines.map((l) => {
    const out: string[] = [];
    let cur = '';
    let quoted = false;
    for (let i = 0; i < l.length; i++) {
      const ch = l[i];
      if (quoted) {
        if (ch === '"' && l[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') quoted = false; else cur += ch;
      } else if (ch === '"' && cur.trim() === '') { quoted = true; cur = ''; } else if (ch === sep) { out.push(cur.trim()); cur = ''; } else cur += ch;
    }
    out.push(cur.trim());
    return out;
  });
}

/** An Israeli phone as 972…, also when Excel dropped the leading 0 (501234567). Null if it isn't one. */
export function phone972(v: string): string | null {
  const d = String(v ?? '').replace(/\D/g, '');
  const n = d.startsWith('972') ? d : d.startsWith('0') ? `972${d.slice(1)}` : /^[57]\d{8}$/.test(d) || /^[23489]\d{7}$/.test(d) ? `972${d}` : '';
  return /^972(5\d{8}|7\d{8}|[23489]\d{7})$/.test(n) ? n : null;
}

const pad = (n: number) => String(n).padStart(2, '0');
const real = (y: number, m: number, d: number) => {
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
};
/**
 * A day as YYYY-MM-DD. Israeli order (day first); a "month" over 12 means it was written month first.
 * Two-digit years are 20xx. No year: the next time that day comes (from `today`). Null if not a real day.
 */
export function readDay(v: string, today: string): string | null {
  const s = v.trim();
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (m) return real(+m[1], +m[2], +m[3]) ? `${m[1]}-${pad(+m[2])}-${pad(+m[3])}` : null;
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})(?:[-/.](\d{2}|\d{4}))?$/);
  if (!m) return null;
  let [d, mo] = [+m[1], +m[2]];
  if (mo > 12 && d <= 12) [d, mo] = [mo, d];
  if (m[3]) {
    const y = m[3].length === 2 ? 2000 + +m[3] : +m[3];
    return real(y, mo, d) ? `${y}-${pad(mo)}-${pad(d)}` : null;
  }
  const y0 = +today.slice(0, 4);
  for (const y of [y0, y0 + 1]) {
    const iso = `${y}-${pad(mo)}-${pad(d)}`;
    if (real(y, mo, d) && iso >= today) return iso;
  }
  return null;
}
/** A time as HH:MM: "9:30", "09:30", "9.30", "9:30 PM". Null if it isn't one. */
export function readTime(v: string): string | null {
  const m = v.trim().toLowerCase().match(/^(\d{1,2})[:.](\d{2})(?::\d{2})?\s*(am|pm)?$/);
  if (!m) return null;
  let h = +m[1];
  if (m[3] === 'pm' && h < 12) h += 12;
  if (m[3] === 'am' && h === 12) h = 0;
  return h < 24 && +m[2] < 60 ? `${pad(h)}:${m[2]}` : null;
}
/** "3/12/2026 10:30" or "2026-12-03T10:30" → day and time. */
export function readWhen(v: string, today: string): { date: string | null; time: string | null } {
  const [a, ...rest] = v.trim().split(/[ T]+/);
  return { date: readDay(a ?? '', today), time: rest.length ? readTime(rest.join(' ')) : null };
}

/* ── columns ── */

// a date that isn't an appointment: a birthday, the last visit, when they joined
const NOT_WHEN = /הולד|לידה|birth|אחרון|קודם|last|previous|הצטרפ|נוצר|הרשמ|created|joined|registered|signup/i;
const HEADS: [Col, RegExp][] = [
  ['phone', /טלפון|נייד|פלאפון|סלולר|phone|mobile|cell|tel\b|whatsapp|וואטסאפ/i],
  ['service', /שירות|טיפול|service|treatment|סוג תור/i],
  ['staff', /איש צוות|אשת צוות|(^|\s)(עובד|עובדת|ספר|ספרית|מטפל|מטפלת|קוסמטיקאית)($|\s)|staff|employee|provider|stylist|barber|therapist/i],
  ['first', /שם פרטי|first/i],
  ['last', /שם משפחה|משפחה|last name|surname|family/i],
  ['name', /שם|לקוח|name|client|customer/i],
  ['note', /הער|note|remark|comment/i],
  ['date', /תאריך|date|יום|day/i], // a day column may hold the time too ("10/12/2026 16:30")
  ['when', /מועד|תור|start|התחלה|appointment|booking|next/i],
  ['time', /שעה|time|hour/i],
];
/** What a header cell names, if anything. */
export function headOf(h: string): Col | null {
  const s = h.trim();
  if (!s) return null;
  for (const [col, re] of HEADS) {
    if (!re.test(s)) continue;
    if ((col === 'date' || col === 'time' || col === 'when') && NOT_WHEN.test(s)) return null;
    if (col === 'last' && /last/i.test(s) && !/name/i.test(s)) continue; // "last visit" is not a surname
    if (col === 'name' && /מספר|מס['׳]|number|\bid\b|#|מזהה/i.test(s)) return null; // a customer number is not a name
    return col;
  }
  return null;
}

const share = (rows: string[][], i: number, test: (v: string) => boolean) => {
  const vals = rows.map((r) => r[i] ?? '').filter((v) => v.trim());
  return vals.length === 0 ? 0 : vals.filter(test).length / vals.length;
};

/** Which column is which: from a header row if there is one, else from what the cells look like. */
export function columns(rows: string[][], today: string): { cols: Partial<Record<Col, number>>; header: string[] | null } {
  const first = rows[0] ?? [];
  const named: Partial<Record<Col, number>> = {};
  first.forEach((h, i) => { const c = headOf(h); if (c && named[c] === undefined && !phone972(h)) named[c] = i; });
  if (named.phone !== undefined || ((named.name !== undefined || named.first !== undefined) && Object.keys(named).length >= 2)) return { cols: named, header: first };
  // no header: a column of phones, of days, of times, and the first column of words is the name
  const cols: Partial<Record<Col, number>> = {};
  const width = Math.max(...rows.map((r) => r.length));
  for (let i = 0; i < width; i++) {
    if (cols.phone === undefined && share(rows, i, (v) => !!phone972(v)) >= 0.6) cols.phone = i;
    else if (cols.when === undefined && cols.date === undefined && share(rows, i, (v) => !!readWhen(v, today).date && !!readWhen(v, today).time) >= 0.6) cols.when = i;
    else if (cols.date === undefined && cols.when === undefined && share(rows, i, (v) => !!readDay(v, today)) >= 0.6) cols.date = i;
    else if (cols.time === undefined && share(rows, i, (v) => !!readTime(v)) >= 0.6) cols.time = i;
    else if (cols.name === undefined && share(rows, i, (v) => /\p{L}/u.test(v) && !/\d{3}/.test(v)) >= 0.6) cols.name = i;
  }
  return { cols, header: null };
}

/** The whole table, read: one line per phone. */
export function readTable(text: string, today: string, given?: Partial<Record<Col, number>>): Table {
  const rows = cells(text);
  const found = columns(rows, today);
  const cols = given ?? found.cols;
  const body = found.header ? rows.slice(1) : rows;
  const at = (r: string[], c: Col) => (cols[c] === undefined ? '' : (r[cols[c] as number] ?? '').trim());
  const seen = new Set<string>();
  const lines: Line[] = [];
  let bad = 0;
  let twice = 0;
  for (const r of body) {
    const phone = phone972(at(r, 'phone'));
    const name = (at(r, 'name') || [at(r, 'first'), at(r, 'last')].filter(Boolean).join(' ')).replace(/\s+/g, ' ').slice(0, 60);
    if (!phone || !name || !/\p{L}/u.test(name)) { bad++; continue; }
    if (seen.has(phone)) { twice++; continue; }
    seen.add(phone);
    const w = cols.when !== undefined ? readWhen(at(r, 'when'), today) : { date: null, time: null };
    const date = cols.date !== undefined ? readWhen(at(r, 'date'), today).date : w.date;
    const time = cols.time !== undefined ? readTime(at(r, 'time')) : w.time ?? (cols.date !== undefined ? readWhen(at(r, 'date'), today).time : null);
    lines.push({ name, phone, note: at(r, 'note').slice(0, 300), date, time, service: at(r, 'service').slice(0, 80), staff: at(r, 'staff').slice(0, 60) });
  }
  return { cols, header: found.header, lines, bad, twice };
}

/** A service name from the old system matched to one here: the same name, or one inside the other. */
export function matchName<T extends { name: string }>(name: string, list: T[]): T | null {
  const n = name.trim().toLowerCase();
  if (!n) return null;
  return list.find((x) => x.name.trim().toLowerCase() === n)
    ?? (list.filter((x) => { const m = x.name.trim().toLowerCase(); return m.length >= 3 && (n.includes(m) || m.includes(n)); }).length === 1
      ? list.find((x) => { const m = x.name.trim().toLowerCase(); return m.length >= 3 && (n.includes(m) || m.includes(n)); }) ?? null
      : null);
}
