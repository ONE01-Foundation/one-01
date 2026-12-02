// One question to a model, for the evals. Goes through studio's operator-only
// "lab", so it needs one-admin.key next to the project. The key is never printed.
// MODEL=gpt-6-luna EFFORT=none node --experimental-strip-types scripts/rep/want-eval.mts
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../../src/services/supabaseService.ts', import.meta.url), 'utf8');
const url = src.match(/https:\/\/[a-z]+\.supabase\.co/)![0], pk = src.match(/sb_publishable_[A-Za-z0-9_-]+/)![0];
const op = readFileSync(new URL('../../one-admin.key', import.meta.url), 'utf8').trim().split('.')[1];
export const MODEL = process.env.MODEL ?? 'gpt-6-luna', EFFORT = process.env.EFFORT ?? 'none';
export const used = { calls: 0, input: 0, output: 0 };
let line = Promise.resolve();
/** The operator limit is 60 a minute, so calls leave 1.1 seconds apart. */
const turn = () => { const mine = line; line = line.then(() => new Promise((r) => setTimeout(r, 1100))); return mine; };
export async function ai(messages: { role: string; content: unknown }[], max: number, effort = EFFORT, model = MODEL): Promise<{ text: string; ms: number }> {
  await turn();
  const t = Date.now();
  const r = await fetch(url + '/functions/v1/studio?forceFunctionRegion=ap-southeast-2', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: pk, Authorization: 'Bearer ' + pk }, body: JSON.stringify({ action: 'lab', op, model, messages, max, effort }) });
  const j: any = await r.json();
  if (!r.ok) throw new Error(JSON.stringify(j));
  used.calls++; used.input += j.usage?.prompt_tokens ?? 0; used.output += j.usage?.completion_tokens ?? 0;
  return { text: j.text, ms: Date.now() - t };
}
