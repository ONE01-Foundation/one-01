// stt — speech to text for hold-to-record: audio bytes in, { text } out.
// gpt-4o-transcribe and whisper-1 shut down on 2027-02-26 → gpt-transcribe, with
// the older ones kept as fallbacks while they still answer.
import { createClient } from 'npm:@supabase/supabase-js@2.93.1'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const MODELS = ['gpt-transcribe', 'gpt-4o-transcribe', 'whisper-1']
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

  try {
    const ct = req.headers.get('content-type') || 'audio/webm'
    const buf = new Uint8Array(await req.arrayBuffer())
    if (!buf.length) return json({ error: 'empty audio' }, 400)
    if (buf.length > 10_000_000) return json({ error: 'too long' }, 413)
    if (!(await allowed(req, 'stt', 150, 4000))) return json({ error: 'slow_down' }, 429)
    const ext = ct.includes('mp4') ? 'mp4' : ct.includes('wav') ? 'wav' : ct.includes('mpeg') ? 'mp3' : ct.includes('ogg') ? 'ogg' : 'webm'

    for (const model of MODELS) {
      const form = new FormData()
      form.append('file', new Blob([buf], { type: ct }), `audio.${ext}`)
      form.append('model', model)
      const r = await fetch('https://api.openai.com/v1/audio/transcriptions', {
        method: 'POST', headers: { Authorization: `Bearer ${key}` }, body: form, signal: AbortSignal.timeout(60000),
      }).catch((e) => { console.error('[stt] fetch', model, String(e)); return null })
      const d = await r?.json().catch(() => null)
      if (r?.ok) return json({ text: d?.text ?? '' })
      console.error('[stt] openai', model, r?.status, d?.error?.message)
      if (r && r.status < 500 && r.status !== 404 && !/model/i.test(String(d?.error?.message))) return json({ error: d?.error?.message ?? 'transcription failed' }, r.status) // the audio itself, not the model
    }
    return json({ error: 'transcription failed' }, 502)
  } catch (err) {
    console.error('[stt] error', String(err))
    return json({ error: 'server' }, 500)
  }
})
