import { NextResponse } from 'next/server'
import { supabaseServer } from '@/lib/supabase-server'
import { admin } from '@/lib/supabase-admin'
import { PLANS } from '@/lib/plans'
import { voiceEngineFetch, voiceEngineMessage } from '@/lib/voice-engine'

export const runtime = 'nodejs'
const err = (error, status) => NextResponse.json({ error }, { status })
const validVoiceId = /^[A-Za-z0-9_-]{8,80}$/

export async function GET() {
  const sb = await supabaseServer()
  const { data: { user } } = await sb.auth.getUser()
  if (!user) return err('Sign in required.', 401)

  const engineResponse = await voiceEngineFetch('/v1/voices')
  if (!engineResponse.ok) {
    return err(await voiceEngineMessage(engineResponse, 'Voice engine is unavailable.'), engineResponse.status)
  }
  const { voices: presets = [] } = await engineResponse.json()
  const { data: cloned, error } = await admin
    .from('cloned_voices')
    .select('voice_id,name')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
  if (error) return err('Could not load saved voices.', 500)

  return NextResponse.json({
    voices: [
      ...(cloned || []).map((voice) => ({ id: voice.voice_id, name: voice.name, cloned: true })),
      ...presets,
    ],
  })
}

export async function POST(req) {
  const sb = await supabaseServer()
  const { data: { user } } = await sb.auth.getUser()
  if (!user) return err('Sign in required.', 401)
  if ((req.headers.get('content-type') || '').includes('multipart/form-data')) {
    return err('Use /api/voices/clone to create a voice.', 400)
  }

  const input = await req.json().catch(() => ({}))
  const text = typeof input.text === 'string' ? input.text.trim() : ''
  const voiceId = typeof input.voiceId === 'string' ? input.voiceId : ''
  if (!text || text.length > 5000) return err('Text must be 1–5,000 characters.', 400)
  if (!validVoiceId.test(voiceId)) return err('Invalid voice.', 400)

  const { data: profile, error: profileError } = await sb
    .from('profiles')
    .select('plan,credits')
    .eq('id', user.id)
    .single()
  if (profileError || !profile) return err('Account profile is unavailable.', 503)
  const plan = PLANS[profile.plan]
  if (!plan) return err('Account plan is invalid.', 503)
  if (text.length > plan.maxPerRequest) {
    return err('This request exceeds your plan limit of ' + plan.maxPerRequest + ' characters.', 413)
  }
  if (profile.credits < text.length) {
    return err('Not enough credits. Need ' + text.length + ', have ' + profile.credits + '.', 402)
  }

  if (plan.dailyLimit !== null) {
    const now = new Date()
    const midnightUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())).toISOString()
    const { data: today, error: dailyError } = await admin
      .from('generations')
      .select('chars')
      .eq('user_id', user.id)
      .gte('created_at', midnightUtc)
    if (dailyError) return err('Could not verify your daily usage.', 503)
    const usedToday = (today || []).reduce((sum, row) => sum + (Number(row.chars) || 0), 0)
    if (usedToday + text.length > plan.dailyLimit) {
      return err('This request exceeds your remaining daily allowance of ' + Math.max(0, plan.dailyLimit - usedToday) + ' characters.', 429)
    }
  }

  const { data: cloned } = await admin
    .from('cloned_voices')
    .select('voice_id,name')
    .eq('user_id', user.id)
    .eq('voice_id', voiceId)
    .maybeSingle()
  const voiceName = cloned?.name || String(input.voiceName || 'U.S. English voice').slice(0, 80)

  const generated = await voiceEngineFetch('/v1/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      user_id: user.id,
      voice_id: voiceId,
      text,
      speed: input.speed ?? 1.0,
    }),
  })
  if (!generated.ok) {
    return err(await voiceEngineMessage(generated, 'Speech generation failed.'), generated.status)
  }

  const { data: remainingCredits, error: creditError } = await admin.rpc('consume_credits', {
    p_user: user.id,
    p_chars: text.length,
    p_voice_id: voiceId,
    p_voice_name: voiceName,
    p_text: text,
    p_daily_limit: plan.dailyLimit,
  })
  if (creditError) {
    console.error('Atomic credit deduction failed:', creditError.message)
    return err('Audio was generated, but the account ledger could not be saved. Contact support before retrying.', 503)
  }
  if (remainingCredits === -2) return err('Your daily generation allowance was reached by another request. Please try again tomorrow.', 429)
  if (remainingCredits < 0) return err('Your credits were used by another request. Please try again.', 402)

  const audioBuffer = await generated.arrayBuffer()
  return new Response(audioBuffer, {
    status: 200,
    headers: {
      'Content-Type': generated.headers.get('content-type') || 'audio/wav',
      'x-credits-remaining': String(remainingCredits),
      'Cache-Control': 'no-store',
    },
  })
}
