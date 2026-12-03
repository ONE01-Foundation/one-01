// The app's own AI functions (ai-chat, web-search, stt, realtime-token, ai-image), against the deployed ones.
// node --experimental-strip-types scripts/app-ai-flow.mts [wav-file] [--draw]
//   costs about a cent; --draw adds one picture (about 3.5 cents) and removes it after
import { readFileSync } from 'node:fs';
const s = readFileSync(new URL('../src/services/supabaseService.ts', import.meta.url), 'utf8'), w = readFileSync(new URL('../web/src/lib/supabase.ts', import.meta.url), 'utf8');
const url = s.match(/https:\/\/[a-z]+\.supabase\.co/)![0], pk = s.match(/sb_publishable_[A-Za-z0-9_-]+/)![0], jwt = w.match(/eyJ[A-Za-z0-9_.-]+/)![0];
const ok = (n: string, v: boolean, x?: unknown) => { if (!v) process.exitCode = 1; console.log((v ? 'ok   ' : 'FAIL ') + n + (v || x === undefined ? '' : ' :: ' + JSON.stringify(x).slice(0, 400))); };
const call = async (fn: string, body: unknown, key = pk, type = 'application/json') => {
  const t = Date.now();
  const r = await fetch(`${url}/functions/v1/${fn}`, { method: 'POST', headers: { 'Content-Type': type, apikey: key, Authorization: 'Bearer ' + key }, body: body instanceof Uint8Array ? body : JSON.stringify(body) });
  return { s: r.status, ms: Date.now() - t, ...(await r.json().catch(() => ({}))) } as any;
};

const old = await call('ai-chat', { messages: [{ role: 'user', content: 'Answer with one word: what color is the sky on a clear day?' }], model: 'gpt-4o-mini', temperature: 0.7, max_tokens: 20 });
ok(`chat: an old build asking for gpt-4o-mini gets an answer (${old.model}, ${old.ms}ms)`, old.s === 200 && /blue|כחול/i.test(old.text) && /luna/.test(old.model), old);
const big = await call('ai-chat', { messages: [{ role: 'user', content: 'Say: ok' }], model: 'gpt-6.2-astra', max_tokens: 99999 }, jwt);
ok('chat: nobody chooses an expensive model, and the web key works too', big.s === 200 && /luna/.test(big.model) && big.usage.completion_tokens <= 1500, big);
const js = await call('ai-chat', { messages: [{ role: 'system', content: 'Reply as JSON: {"reply": string, "kind": "chat"}' }, { role: 'user', content: 'שלום, מה שלומך?' }], max_tokens: 200, response_format: { type: 'json_object' } });
let parsed: any = null; try { parsed = JSON.parse(js.text); } catch { /* checked below */ }
ok(`chat: JSON mode, Hebrew (${js.ms}ms)`, js.s === 200 && typeof parsed?.reply === 'string', js);
ok('chat: a broken request is refused', (await call('ai-chat', { messages: [{ role: 'tool', content: 'x' }] })).s === 400);

const web = await call('web-search', { query: 'What is the capital of Australia?', lang: 'en' });
ok(`search: a live answer with sources (${web.ms}ms)`, web.s === 200 && /canberra/i.test(web.text), web);

const talk = await call('realtime-token', { instructions: 'Say hello.' });
ok(`talk: a short-lived key on ${talk.model} (${talk.ms}ms)`, talk.s === 200 && /^ek_|^[A-Za-z0-9_-]{20,}/.test(String(talk.secret)) && /realtime/.test(talk.model), { s: talk.s, model: talk.model, error: talk.error });

const wav = process.argv[2] && !process.argv[2].startsWith('--') ? new Uint8Array(readFileSync(process.argv[2])) : null;
if (wav) {
  const heard = await call('stt', wav, pk, 'audio/wav');
  ok(`stt: heard "${heard.text}" (${heard.ms}ms)`, heard.s === 200 && /haircut/i.test(heard.text), heard);
}

if (process.argv.includes('--draw')) {
  const prompt = `test drawing ${Date.now()}: a simple flat illustration of a paper calendar on a desk, soft colors`;
  const pic = await call('ai-image', { prompt });
  ok(`image: drawn and stored (${pic.ms}ms)`, pic.s === 200 && /unit-images\/.+\.jpg$/.test(pic.url), pic);
  const again = await call('ai-image', { prompt });
  ok('image: the same topic is not drawn twice', again.cached === true && again.url === pic.url, again);
  if (pic.url) console.log('REMOVE', pic.url.split('/unit-images/')[1]);
}
