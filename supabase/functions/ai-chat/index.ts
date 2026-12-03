// ai-chat — the app's own conversation with ONE (mobile app and web app).
//   POST { messages, model?, max_tokens?, response_format? } → { text, model, usage }
// Whatever model a client names, the answer comes from gpt-6-luna (gpt-5.6-luna
// when it fails): older app builds still send 'gpt-4o-mini', which shuts down on
// 2027-01-14, and nobody can spend the key on an expensive model.
// CORS headers must be on EVERY response, or the browser drops the answer.
import { createClient } from 'npm:@supabase/supabase-js@2.93.1'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const MODELS = ['gpt-6-luna', 'gpt-5.6-luna']
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json', ...CORS } })

/* ── a daily allowance: per connection, and for the whole app (rep_hit; numbers can be changed in rep_settings.limits) ── */
const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
const sha = async (s: string) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('')
async function allowed(req: Request, name: string, perIp: number, all: number): Promise<boolean> {
  const ip = (await sha('app:' + (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim())).slice(0, 24)
  const hit = async (bucket: string, n: number) => {
    const { data, error } = await db.rpc('rep_hit', { p_bucket: bucket, p_seconds: 86400, p_limit: n })
    if (error) console.error(`[${name}] limit`, error.message)
    return error ? true : data === true // the app keeps working if the counter can't be reached
  }
  return (await hit(`${name}:${ip}`, perIp)) && (await hit(`${name}:all`, all))
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (!req.headers.get('Authorization')) return json({ error: 'Missing authorization' }, 401)
  const key = Deno.env.get('OPENAI_API_KEY')
  if (!key) return json({ error: 'AI service not configured' }, 503)

  try {
    const raw = await req.text()
    if (raw.length > 80_000) return json({ error: 'too long' }, 413)
    const body = JSON.parse(raw || '{}')
    const messages = Array.isArray(body.messages) ? body.messages.slice(-60) : []
    if (messages.length === 0 || !messages.every((m: { role?: unknown; content?: unknown }) => ['system', 'user', 'assistant'].includes(String(m?.role)) && typeof m?.content === 'string')) {
      return json({ error: 'messages array is required' }, 400)
    }
    if (!(await allowed(req, 'chat', 400, 20000))) return json({ error: 'slow_down' }, 429)

    const wantsJson = body.response_format?.type === 'json_object'
    const max = Math.min(1500, Math.max(16, Math.round(Number(body.max_tokens) || 500)))
    for (const model of MODELS) {
      const r = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
        body: JSON.stringify({
          model, messages, max_completion_tokens: max, reasoning_effort: 'none',
          ...(wantsJson ? { response_format: { type: 'json_object' } } : {}),
        }),
        signal: AbortSignal.timeout(45000),
      }).catch((e) => { console.error('[ai-chat] fetch', model, String(e)); return null })
      const d = await r?.json().catch(() => null)
      const text = String(d?.choices?.[0]?.message?.content ?? '')
      if (!r?.ok || !text) {
        console.error('[ai-chat] openai', model, r?.status, d?.error?.message)
        continue
      }
      if (wantsJson) {
        try { JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)) } catch {
          console.error('[ai-chat] broken json', model)
          continue
        }
      }
      console.log('[ai-chat] ok', { model: d.model, in: d.usage?.prompt_tokens, out: d.usage?.completion_tokens })
      return json({ text, model: d.model, usage: d.usage })
    }
    return json({ error: 'AI provider error' }, 502)
  } catch (err) {
    console.error('[ai-chat] error', String(err))
    return json({ error: err instanceof SyntaxError ? 'bad json' : 'server' }, err instanceof SyntaxError ? 400 : 500)
  }
})
