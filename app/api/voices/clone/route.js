import { NextResponse } from 'next/server'
import { supabaseServer } from '@/lib/supabase-server'
import { admin } from '@/lib/supabase-admin'
import { PLANS } from '@/lib/plans'
import { voiceEngineFetch, voiceEngineMessage } from '@/lib/voice-engine'

export const runtime = 'nodejs'
const err = (error, status) => NextResponse.json({ error }, { status })

export async function POST(req) {
  const sb = await supabaseServer()
  const { data: { user } } = await sb.auth.getUser()
  if (!user) return err('Sign in required.', 401)

  const { data: profile, error: profileError } = await sb
    .from('profiles')
    .select('plan')
    .eq('id', user.id)
    .single()
  if (profileError || !profile) return err('Account profile is unavailable.', 503)

  const plan = PLANS[profile.plan]
  if (!plan?.clone) return err('Voice cloning is not available on your plan.', 403)

  const form = await req.formData()
  const name = String(form.get('name') || '').trim().slice(0, 60)
  const files = form.getAll('files').filter((file) => file && typeof file.size === 'number' && file.size > 0)
  if (!name || !files.length) return err('Provide a name and at least one audio sample.', 400)
  if (form.get('consent') !== 'true') return err('Confirm you own this voice or have permission to clone it.', 400)
  if (files.length > 5 || files.some((file) => file.size > 10 * 1024 * 1024)) {
    return err('Upload no more than five samples, each under 10 MB.', 413)
  }

  const { count, error: countError } = await admin
    .from('cloned_voices')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', user.id)
  if (countError) return err('Could not verify your voice limit.', 503)
  if (Number.isFinite(plan.maxVoiceClones) && (count || 0) >= plan.maxVoiceClones) {
    return err('You have reached the voice-clone limit for your plan.', 409)
  }

  const engineForm = new FormData()
  engineForm.append('user_id', user.id)
  engineForm.append('name', name)
  engineForm.append('consent', 'true')
  files.forEach((file) => engineForm.append('files', file, file.name))

  const response = await voiceEngineFetch('/v1/voices/clone', {
    method: 'POST',
    body: engineForm,
  })
  if (!response.ok) {
    return err(await voiceEngineMessage(response, 'Voice cloning failed.'), response.status)
  }

  const result = await response.json()
  const voice = result.voice
  if (!voice?.id) return err('Voice engine returned an invalid response.', 502)

  const { error: insertError } = await admin.from('cloned_voices').insert({
    user_id: user.id,
    voice_id: voice.id,
    name: voice.name || name,
  })
  if (insertError) {
    const cleanupUrl = '/v1/voices/' + encodeURIComponent(voice.id) + '?user_id=' + encodeURIComponent(user.id)
    await voiceEngineFetch(cleanupUrl, { method: 'DELETE' })
    console.error('Voice record save failed:', insertError.message)
    return err('Could not save this voice to your account.', 503)
  }

  return NextResponse.json({ voice: { id: voice.id, name: voice.name || name, cloned: true } }, { status: 201 })
}
