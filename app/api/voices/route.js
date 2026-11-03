import { NextResponse } from 'next/server'
import { supabaseServer } from '@/lib/supabase-server'
export const runtime = 'nodejs'
export async function GET() {
  const sb = await supabaseServer()
  const { data: { user } } = await sb.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Sign in required.' }, { status: 401 })
  const r = await fetch('https://api.elevenlabs.io/v1/voices', { headers: { 'xi-api-key': process.env.ELEVENLABS_API_KEY }, next: { revalidate: 3600 } })
  const j = r.ok ? await r.json() : { voices: [] }
  const standard = (j.voices || []).filter(v => v.category === 'premade').map(v => ({ id: v.voice_id, name: v.name, cloned: false }))
  const { data: mine } = await sb.from('cloned_voices').select('voice_id,name').order('created_at', { ascending: false })
  return NextResponse.json({ voices: [...(mine || []).map(v => ({ id: v.voice_id, name: v.name, cloned: true })), ...standard] })
}
