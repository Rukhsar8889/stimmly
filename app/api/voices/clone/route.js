import { NextResponse } from 'next/server'
import { supabaseServer } from '@/lib/supabase-server'
import { admin } from '@/lib/supabase-admin'
import { PLANS } from '@/lib/plans'
export const runtime = 'nodejs'
const err = (error, status) => NextResponse.json({ error }, { status })

export async function POST(req) {
  const sb = await supabaseServer()
  const { data: { user } } = await sb.auth.getUser()
  if (!user) return err('Sign in required.', 401)
  const { data: p } = await sb.from('profiles').select('plan').eq('id', user.id).single()
  if (!PLANS[p?.plan]?.clone) return err('Voice cloning requires the Premium or Enterprise plan.', 403)
  const form = await req.formData()
  const name = String(form.get('name') || '').trim().slice(0, 60)
  const files = form.getAll('files').filter(f => f && f.size)
  if (!name || !files.length) return err('Provide a name and at least one audio sample.', 400)
  if (files.some(f => f.size > 10 * 1024 * 1024)) return err('Each sample must be under 10 MB.', 400)
  if (form.get('consent') !== 'true') return err('You must confirm you have the right to clone this voice.', 400)

  const out = new FormData()
  out.append('name', `${name} (${user.id.slice(0, 8)})`)
  files.forEach(f => out.append('files', f, f.name))
  const r = await fetch('https://api.elevenlabs.io/v1/voices/add', { method: 'POST', headers: { 'xi-api-key': process.env.ELEVENLABS_API_KEY }, body: out })
  const j = await r.json().catch(() => ({}))
  if (!r.ok || !j.voice_id) return err('Cloning failed. Check sample quality and your ElevenLabs plan.', 502)
  await admin.from('cloned_voices').insert({ user_id: user.id, voice_id: j.voice_id, name })
  return NextResponse.json({ voice: { id: j.voice_id, name, cloned: true } })
}
