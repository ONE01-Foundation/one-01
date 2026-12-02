// base — what every action shares: the database, limits, hashing and the AI.
import { createClient } from 'npm:@supabase/supabase-js@2.93.1'

export const DAY = 86400
// The second one answers only when the first one fails.
const MODELS = ['gpt-6-luna', 'gpt-5.6-luna']
// A second look and small letters are worth a moment of thought; writing an answer isn't, and the first check
// caught 51 of 51 inventions without it.
const THINKS = new Set(['second', 'compare', 'shot'])

export class Fail extends Error {
  code: string
  status: number
  constructor(code: string, status = 400) {
    super(code)
    this.code = code
    this.status = status
  }
}

export const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
})
// deno-lint-ignore no-explicit-any
export async function must(q: PromiseLike<{ data: any; error: { message: string } | null }>): Promise<any> {
  const { data, error } = await q
  if (error) {
    console.error('[rep] db', error.message)
    throw new Fail('server', 500)
  }
  return data
}

const hex = (b: ArrayBuffer | Uint8Array) =>
  [...new Uint8Array(b as ArrayBuffer)].map((x) => x.toString(16).padStart(2, '0')).join('')
export const sha = async (s: string) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))
export const secret = (n: number) => hex(crypto.getRandomValues(new Uint8Array(n)))

export async function limit(bucket: string, seconds: number, max: number, code = 'slow_down') {
  const ok = await must(db.rpc('rep_hit', { p_bucket: bucket, p_seconds: seconds, p_limit: max }))
  if (!ok) throw new Fail(code, 429)
}

/** Only the ONE operator. The key itself is never stored, only its hash. */
export async function operator(key: unknown, ip: string) {
  await limit(`op:${ip}`, 60, 60)
  const have = (await must(db.from('rep_settings').select('value').eq('key', 'operator_hash').maybeSingle()))?.value
  if (!have || (await sha(typeof key === 'string' ? key.slice(0, 100) : '')) !== have) {
    await limit(`bad:${ip}`, 3600, 20)
    throw new Fail('wrong_key', 403)
  }
}

/* ── OpenAI ── */

async function openai(path: string, body: unknown, ms: number) {
  const key = Deno.env.get('OPENAI_API_KEY')
  if (!key) throw new Fail('server', 503)
  const r = await fetch(`https://api.openai.com/v1/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(ms),
  })
  const d = await r.json().catch(() => null)
  if (!r.ok || !d) {
    console.error('[rep] openai', path, r.status, d?.error?.message)
    throw new Fail('ai', 502)
  }
  return d
}

/** `what` names the call in the log, next to the tokens it used. No content is logged. */
export async function ask(messages: { role: string; content: unknown }[], maxTokens: number, what = 'chat'): Promise<string> {
  let text = ''
  for (const model of MODELS) {
    await limit('ai:all', DAY, 4000, 'busy')
    // deno-lint-ignore no-explicit-any
    let d: any
    try {
      d = await openai('chat/completions', {
        model, messages, reasoning_effort: THINKS.has(what) ? 'low' : 'none', response_format: { type: 'json_object' },
        max_completion_tokens: maxTokens + (THINKS.has(what) ? 2500 : 0), // thinking is counted too
      }, 60000)
    } catch (e) {
      if (model === MODELS[MODELS.length - 1]) throw e
      continue
    }
    console.log(`[rep] tokens ${what} ${model} in=${d.usage?.prompt_tokens} out=${d.usage?.completion_tokens}`)
    text = String(d.choices?.[0]?.message?.content ?? '')
    try {
      JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1))
      return text
    } catch { console.error(`[rep] ${what}: an answer that isn't JSON`) }
  }
  return text
}

/** A question to the web. Returns plain text; nothing here is trusted until the page itself is read. */
export async function searchWeb(input: string): Promise<string> {
  await limit('ai:all', DAY, 4000, 'busy')
  const body = (model: string) => ({
    model, input, reasoning: { effort: 'low' }, max_output_tokens: 4000, store: false,
    tools: [{ type: 'web_search', search_context_size: 'medium', user_location: { type: 'approximate', country: 'IL', timezone: 'Asia/Jerusalem' } }],
    tool_choice: 'required',
  })
  const d = await openai('responses', body(MODELS[0]), 70000).catch(() => openai('responses', body(MODELS[1]), 60000))
  console.log(`[rep] tokens search in=${d.usage?.input_tokens} out=${d.usage?.output_tokens}`)
  // deno-lint-ignore no-explicit-any
  return (d.output ?? []).filter((o: any) => o.type === 'message').flatMap((o: any) => o.content ?? []).map((c: any) => c.text ?? '').join('\n')
}

/** Text that is about to be shown to the public. Unchecked text is never published. */
export async function decent(text: string) {
  const d = await openai('moderations', { model: 'omni-moderation-latest', input: text.slice(0, 20000) }, 15000)
  if (!d.results?.[0]) throw new Fail('server', 503)
  if (d.results[0].flagged) throw new Fail('not_allowed')
}
