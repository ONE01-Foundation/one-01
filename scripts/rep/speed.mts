// How long does a customer wait? Uses the invented examples on the live functions.
// node --experimental-strip-types scripts/rep/speed.mts
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../../src/services/supabaseService.ts', import.meta.url), 'utf8');
const url = src.match(/https:\/\/[a-z]+\.supabase\.co/)![0];
// the way the page sends it: plain text, no extra headers, so a browser asks no permission first
const call = async (body: any) => {
  const t = Date.now();
  const r = await fetch(`${url}/functions/v1/rep?forceFunctionRegion=ap-southeast-2`, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(body) });
  return { s: r.status, ...(await r.json().catch(() => ({}))), ms: Date.now() - t } as any;
};
await call({ action: 'view', slug: 'barber-example' }); // a first call wakes the function up
for (const slug of ['barber-example', 'pizza-example']) {
  let v = await call({ action: 'view', slug, quick: true });
  if (Object.keys(v.quick).length < v.suggestions.length) { await new Promise((r) => setTimeout(r, 12000)); v = await call({ action: 'view', slug, quick: true }); }
  console.log(`\n${slug}: page ${v.ms}ms, ready before anybody asks: ${Object.keys(v.quick).length} of ${v.suggestions.length}`);
  for (const q of v.suggestions) console.log(`   ${v.quick[q] ? 'instant ' : 'long way'} ${q}  →  ${v.quick[q]?.reply ?? ''}${v.quick[q]?.want ? ' ' + JSON.stringify(v.quick[q].want.items) : ''}`);
  for (const q of slug === 'barber-example' ? ['כמה עולה תספורת וזקן?', 'תודה', 'אפשר להגיע עם הכלב?'] : ['כמה עולה מרגריטה?', 'אפשר להזמין לשעה 20:00?', v.suggestions[1]]) {
    const r = await call({ action: 'say', slug, text: q });
    console.log(`   ${String(r.ms).padStart(5)}ms  ${q}  →  ${r.reply ?? r.error}`);
  }
}
