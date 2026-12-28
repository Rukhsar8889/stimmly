import { NextResponse } from 'next/server'
import { supabaseServer } from '@/lib/supabase-server'
import { admin } from '@/lib/supabase-admin'
import { voiceEngineFetch, voiceEngineMessage } from '@/lib/voice-engine'

export const runtime = 'nodejs'

export async function GET() {
  const sb = await supabaseServer()
  const { data: { user } } = await sb.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Sign in required.' }, { status: 401 })

  const response = await voiceEngineFetch('/v1/voices')
  if (!response.ok) {
    const message = await voiceEngineMessage(response, 'Voice engine is unavailable.')
    return NextResponse.json({ error: message }, { status: response.status })
  }

  const { voices: presets = [] } = await response.json()
  const { data: mine, error } = await admin
    .from('cloned_voices')
    .select('voice_id,name')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })

  if (error) {
    console.error('Voice list database error:', error.message)
    return NextResponse.json({ error: 'Could not load saved voices.' }, { status: 500 })
  }

  const cloned = (mine || []).map((voice) => ({
    id: voice.voice_id,
    name: voice.name,
    cloned: true,
  }))
  return NextResponse.json({ voices: [...cloned, ...presets] })
}
