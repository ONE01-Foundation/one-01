/**
 * sort — connects the pure rules in core.ts to the live AI, with a hard time
 * limit and an on-device fallback. It never throws and never loses the text.
 */
import { invokeAiChat } from '../../services/aiChat';
import { parseSort, SHRINK_LOCAL, SHRINK_PROMPT, sortOnDevice, sortPrompt, type SortResult, type Thing } from './core';

const MODEL = 'gpt-4.1';

function within<T>(ms: number, job: Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timeout')), ms);
    job.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
  });
}

/** `failed` is true when the AI was wanted but couldn't be used. */
export async function sortPour(text: string, onDevice: boolean): Promise<SortResult & { failed: boolean }> {
  const now = new Date();
  if (onDevice) return { ...sortOnDevice(text, now), failed: false };
  try {
    const reply = await within(30000, invokeAiChat(
      [{ role: 'system', content: sortPrompt(now) }, { role: 'user', content: text }],
      { model: MODEL, temperature: 0.2, maxTokens: 4000, json: true },
    ));
    return { ...parseSort(reply, text, now), failed: false };
  } catch (e) {
    console.warn('[now] AI sort unavailable, sorting on device:', e);
    return { ...sortOnDevice(text, now), failed: true };
  }
}

/** A first step small enough to start. */
export async function shrinkStep(t: Thing, onDevice: boolean): Promise<string> {
  if (onDevice) return SHRINK_LOCAL;
  try {
    const reply = await within(12000, invokeAiChat(
      [{ role: 'system', content: SHRINK_PROMPT }, { role: 'user', content: `משימה: ${t.title}\nהצעד הנוכחי: ${t.step}` }],
      { model: MODEL, temperature: 0.3, maxTokens: 80 },
    ));
    const line = reply.split('\n')[0].replace(/^["'״]|["'״]$/g, '').trim();
    return line.length > 2 && line.length < 140 ? line : SHRINK_LOCAL;
  } catch {
    return SHRINK_LOCAL;
  }
}
