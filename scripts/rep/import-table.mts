// Checks for reading a pasted customer table (no network).
// node --experimental-strip-types scripts/rep/import-table.mts
const t = await import(new URL('../../src/services/importTable.ts', import.meta.url).href);
let bad = 0;
const ok = (n: string, v: boolean, x?: unknown) => { if (!v) bad++; console.log((v ? 'ok   ' : 'FAIL ') + n + (v || x === undefined ? '' : ' :: ' + JSON.stringify(x))); };
const today = '2026-12-05';

ok('phones: 0-prefixed, +972, dashes, Excel dropped the 0, landlines', t.phone972('050-123-4567') === '972501234567' && t.phone972('+972 50 1234567') === '972501234567' && t.phone972('501234567') === '972501234567' && t.phone972('03-6123456') === '97236123456' && t.phone972('36123456') === '97236123456');
ok('phones: not a phone', t.phone972('12345') === null && t.phone972('') === null && t.phone972('061234567') === null && t.phone972('1501234567') === null);
ok('days: Israeli order, ISO, two-digit year, month-first when the month is over 12', t.readDay('3/12/2026', today) === '2026-12-03' && t.readDay('2026-12-03', today) === '2026-12-03' && t.readDay('03.12.26', today) === '2026-12-03' && t.readDay('12/25/2026', today) === '2026-12-25');
ok('days: no year = the next time it comes; nonsense is null', t.readDay('10/12', today) === '2026-12-10' && t.readDay('1/1', today) === '2027-01-01' && t.readDay('31/2/2026', today) === null && t.readDay('hello', today) === null);
ok('times: 9:30, 09:30, 9.30, PM, seconds', t.readTime('9:30') === '09:30' && t.readTime('09:30') === '09:30' && t.readTime('9.30') === '09:30' && t.readTime('2:15 PM') === '14:15' && t.readTime('10:00:00') === '10:00' && t.readTime('25:00') === null);
ok('date and time in one cell', JSON.stringify(t.readWhen('10/12/2026 16:30', today)) === '{"date":"2026-12-10","time":"16:30"}' && JSON.stringify(t.readWhen('2026-12-10T16:30', today)) === '{"date":"2026-12-10","time":"16:30"}');
ok('headers: what each names, and dates that are not appointments', t.headOf('טלפון נייד') === 'phone' && t.headOf('שם פרטי') === 'first' && t.headOf('שם משפחה') === 'last' && t.headOf('שם הלקוח') === 'name' && t.headOf('סוג טיפול') === 'service' && t.headOf('ספרית') === 'staff' && t.headOf('תאריך התור') === 'date' && t.headOf('שעה') === 'time'
  && t.headOf('תאריך לידה') === null && t.headOf('ביקור אחרון') === null && t.headOf('Last visit') === null && t.headOf('Last Name') === 'last' && t.headOf('מספר לקוח') === null && t.headOf('Created') === null);

const sheet = ['שם פרטי\tשם משפחה\tנייד\tהערות\tתאריך לידה\tתור הבא\tשעה\tטיפול\tמטפלת',
  'דנה\tכהן\t050-1234567\tמעדיפה בוקר\t1/2/1990\t10/12/2026\t10:00\tמניקור\tשירה',
  'יוסי\tלוי\t0521112222\t\t\t\t\t\t',
  'בלי\tטלפון\t\t\t\t\t\t\t',
  'דנה\tכהן\t0501234567\tשוב\t\t\t\t\t',
].join('\n');
const a = t.readTable(sheet, today);
ok('a spreadsheet: names joined, phone, note, the next appointment (not the birthday)', a.header !== null && a.lines.length === 2 && a.bad === 1 && a.twice === 1 && a.lines[0].name === 'דנה כהן' && a.lines[0].phone === '972501234567' && a.lines[0].note === 'מעדיפה בוקר' && a.lines[0].date === '2026-12-10' && a.lines[0].time === '10:00' && a.lines[0].service === 'מניקור' && a.lines[0].staff === 'שירה' && a.lines[1].date === null, a);

const csv = 'Name,Phone,Notes\n"Cohen, Dana",050-1234567,"says ""hi"""\nYossi,521112222,';
const b = t.readTable(csv, today);
ok('a CSV export with quotes and commas inside', b.lines.length === 2 && b.lines[0].name === 'Cohen, Dana' && b.lines[0].note === 'says "hi"' && b.lines[1].phone === '972521112222', b);

const bare = 'דנה כהן;0501234567;10/12/2026 10:30\nיוסי לוי;0521112222;11/12/2026 12:00\nרות;0531113333;';
const c = t.readTable(bare, today);
ok('no header: phone, day-and-time and name worked out from the cells', c.header === null && c.cols.phone === 1 && c.cols.when === 2 && c.cols.name === 0 && c.lines.length === 3 && c.lines[1].date === '2026-12-11' && c.lines[1].time === '12:00' && c.lines[2].date === null, c);

const items = [{ name: 'מניקור' }, { name: 'לק ג׳ל' }, { name: 'פדיקור רפואי' }];
ok('services: the same name, or the only one that contains it', t.matchName('מניקור', items)?.name === 'מניקור' && t.matchName('פדיקור', items)?.name === 'פדיקור רפואי' && t.matchName('תספורת', items) === null && t.matchName('', items) === null);

console.log(bad ? `${bad} FAILED` : 'all ok');
