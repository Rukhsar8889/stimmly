import { NextResponse } from 'next/server'
import { supabaseServer } from '@/lib/supabase-server'
import { admin } from '@/lib/supabase-admin'
export const runtime = 'nodejs'
const err = (error, status) => NextResponse.json({ error }, { status })
const MODELS = ['eleven_multilingual_v2', 'eleven_turbo_v2_5', 'eleven_flash_v2_5']

export async function POST(req) {
  const sb = await supabaseServer()
  const { data: { user } } = await sb.auth.getUser()
  if (!user) return err('Sign in required.', 401)
  const { text, voiceId, voiceName, modelId } = await req.json().catch(() => ({}))
  if (typeof text !== 'string' || !text.trim() || text.length > 5000) return err('Text must be 1–5,000 characters.', 400)
  if (!/^[A-Za-z0-9]{10,40}$/.test(voiceId || '')) return err('Invalid voice.', 400)
  const model = MODELS.includes(modelId) ? modelId : MODELS[0]
  const chars = text.length

  const { data: profile } = await sb.from('profiles').select('credits').eq('id', user.id).single()
  if (!profile || profile.credits < chars) return err(`Not enough credits. Need ${chars}, have ${profile?.credits ?? 0}.`, 402)
  const { data: owner } = await admin.from('cloned_voices').select('user_id').eq('voice_id', voiceId).maybeSingle()
  if (owner && owner.user_id !== user.id) return err('Voice not available.', 403)

  const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}?output_format=mp3_44100_128`, {
    method: 'POST',
    headers: { 'xi-api-key': process.env.ELEVENLABS_API_KEY, 'Content-Type': 'application/json', Accept: 'audio/mpeg' },
    body: JSON.stringify({ text, model_id: model })
  })
  if (!r.ok) return err('Voice provider error. Please try again.', 502) // credits untouched on failure
  const audio = await r.arrayBuffer()

  const { data: balance } = await admin.rpc('consume_credits', { p_user: user.id, p_chars: chars, p_voice_id: voiceId, p_voice_name: voiceName || '', p_text: text })
  if (balance === -1) return err('Not enough credits.', 402)
  return new Response(audio, { headers: { 'Content-Type': 'audio/mpeg', 'x-credits-remaining': String(balance), 'Cache-Control': 'no-store' } })
}
