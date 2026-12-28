import { NextResponse } from 'next/server'
import { supabaseServer } from '@/lib/supabase-server'
import { admin } from '@/lib/supabase-admin'
import { voiceEngineFetch, voiceEngineMessage } from '@/lib/voice-engine'

export const runtime = 'nodejs'

export async function DELETE(_request, { params }) {
  const { voiceId } = await params
  const sb = await supabaseServer()
  const { data: { user } } = await sb.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Sign in required.' }, { status: 401 })

  const { data: voice, error: findError } = await admin.from('cloned_voices')
    .select('voice_id').eq('user_id', user.id).eq('voice_id', voiceId).maybeSingle()
  if (findError) return NextResponse.json({ error: 'Could not load this voice.' }, { status: 503 })
  if (!voice) return NextResponse.json({ error: 'Voice not found.' }, { status: 404 })

  const engineResponse = await voiceEngineFetch('/v1/voices/' + encodeURIComponent(voiceId) + '?user_id=' + encodeURIComponent(user.id), { method: 'DELETE' })
  if (!engineResponse.ok && engineResponse.status !== 404) {
    return NextResponse.json({ error: await voiceEngineMessage(engineResponse, 'Could not delete voice sample.') }, { status: engineResponse.status })
  }

  const { error: deleteError } = await admin.from('cloned_voices')
    .delete().eq('user_id', user.id).eq('voice_id', voiceId)
  if (deleteError) return NextResponse.json({ error: 'Voice audio was removed, but its account record could not be deleted.' }, { status: 503 })
  return NextResponse.json({ deleted: true })
}
