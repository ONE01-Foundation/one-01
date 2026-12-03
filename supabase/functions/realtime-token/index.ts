// realtime-token — a short-lived key so the browser can talk live with the model
// (tap-to-talk) without ever seeing the real API key.
//   POST { instructions? } → { secret, model }
// gpt-realtime shuts down on 2027-01-20 → gpt-realtime-2.1. The user's speech is
// transcribed too, or the app never sees what was said; the transcription model
// is tried newest first, and an older pair stays as the last fallback.
import { createClient } from 'npm:@supabase/supabase-js@2.93.1'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const PAIRS: [string, string][] = [
  ['gpt-realtime-2.1', 'gpt-live-transcribe'],
  ['gpt-realtime-2.1', 'gpt-transcribe'],
  ['gpt-realtime', 'gpt-4o-mini-transcribe'],
]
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
  const key = Deno.env.get('OPENAI_API_KEY')
  if (!key) return json({ error: 'not configured' }, 503)

  const b = await req.json().catch(() => ({}))
  const instructions = typeof b?.instructions === 'string' && b.instructions.trim()
    ? b.instructions.trim().slice(0, 6000)
    : 'You are ONE — a warm, concise personal assistant. Keep spoken replies short and natural.'
  if (!(await allowed(req, 'talk', 20, 200))) return json({ error: 'slow_down' }, 429)

  try {
    for (const [model, hear] of PAIRS) {
      const r = await fetch('https://api.openai.com/v1/realtime/client_secrets', {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ session: { type: 'realtime', model, instructions, audio: { input: { transcription: { model: hear } } } } }),
        signal: AbortSignal.timeout(20000),
      }).catch((e) => { console.error('[realtime-token] fetch', model, String(e)); return null })
      const d = await r?.json().catch(() => null)
      const secret = d?.client_secret?.value ?? d?.value ?? null
      if (r?.ok && secret) {
        console.log('[realtime-token] ok', model, hear)
        return json({ secret, model: d?.session?.model ?? model })
      }
      console.error('[realtime-token] openai', model, hear, r?.status, d?.error?.message)
    }
    return json({ error: 'realtime unavailable' }, 502)
  } catch (err) {
    console.error('[realtime-token] error', String(err))
    return json({ error: 'server' }, 500)
  }
})
