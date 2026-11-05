import { NextResponse } from 'next/server'
import { supabaseServer } from '@/lib/supabase-server'
import { admin } from '@/lib/supabase-admin'
export const runtime = 'nodejs'
const err = (error, status) => NextResponse.json({ error }, { status })
const MODELS = ['eleven_multilingual_v2', 'eleven_turbo_v2_5', 'eleven_flash_v2_5']

export async function GET(req) {
  const sb = await supabaseServer()
  const { data: { user } } = await sb.auth.getUser()
  if (!user) return err('Sign in required.', 401)

  try {
    const r = await fetch('https://api.elevenlabs.io/v1/voices', {
      method: 'GET',
      headers: { 'xi-api-key': process.env.ELEVENLABS_API_KEY }
    })
    
    if (!r.ok) {
      const errDetail = await r.text()
      console.error('ElevenLabs Voices Fetch Error:', errDetail)
      return err('Failed to fetch voices from ElevenLabs.', 502)
    }
    
    const data = await r.json()

    if (data.voices && data.voices.length > 0) {
      const upsertPayload = data.voices.map(v => ({
        user_id: user.id,
        voice_id: v.voice_id,
        voice_name: v.name
      }))

      const { error: dbErr } = await admin.from('cloned_voices').upsert(upsertPayload, { onConflict: 'voice_id' })
      if (dbErr) {
        console.error('Supabase Voices Upsert Error:', dbErr)
      }
    }

    return NextResponse.json({ success: true, voices: data.voices })
  } catch (e) {
    console.error('GET /api/tts Exception:', e)
    return err(e.message || 'Internal server error.', 500)
  }
}

export async function POST(req) {
  const sb = await supabaseServer()
  const { data: { user } } = await sb.auth.getUser()
  if (!user) return err('Sign in required.', 401)

  const contentType = req.headers.get('content-type') || ''
  
  if (contentType.includes('multipart/form-data')) {
    try {
      const formData = await req.formData()
      const name = formData.get('name')
      const file = formData.get('file')

      const eloFormData = new FormData()
      eloFormData.append('name', name)
      eloFormData.append('files', file)
      eloFormData.append('description', 'Cloned via Studio')

      const eloRes = await fetch('https://api.elevenlabs.io/v1/voices/add', {
        method: 'POST',
        headers: { 'xi-api-key': process.env.ELEVENLABS_API_KEY },
        body: eloFormData
      })

      const eloData = await eloRes.json()
      if (!eloRes.ok) {
        console.error('ElevenLabs Clone Error:', eloData)
        return err(eloData.detail?.message || 'ElevenLabs voice cloning failed.', 502)
      }

      const newVoiceId = eloData.voice_id

      const { error: insertErr } = await admin.from('cloned_voices').insert({
        user_id: user.id,
        voice_id: newVoiceId,
        voice_name: name
      })

      if (insertErr) {
        console.error('Supabase Clone Insert Error:', insertErr)
      }

      return NextResponse.json({ success: true, voice_id: newVoiceId })
    } catch (e) {
      console.error('POST Clone Exception:', e)
      return err(e.message || 'Cloning failed.', 500)
    }
  }

  // Standard Text-to-Speech JSON Generation flow
  const { text, voiceId, voiceName, modelId } = await req.json().catch(() => ({}))
  if (typeof text !== 'string' || !text.trim() || text.length > 5000) return err('Text must be 1–5,000 characters.', 400)
  if (!/^[A-Za-z0-9]{10,40}$/.test(voiceId || '')) return err('Invalid voice.', 400)
  const model = MODELS.includes(modelId) ? modelId : MODELS[0]
  const chars = text.length

  const { data: profile } = await sb.from('profiles').select('credits').eq('id', user.id).single()
  if (!profile || profile.credits < chars) return err(`Not enough credits. Need ${chars}, have ${profile?.credits ?? 0}.`, 402)
  
  const { data: owner } = await admin.from('cloned_voices').select('user_id').eq('voice_id', voiceId).maybeSingle()
  if (owner && owner.user_id && owner.user_id !== user.id) return err('Voice not available.', 403)

  const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}?output_format=mp3_44100_128`, {
    method: 'POST',
    headers: { 'xi-api-key': process.env.ELEVENLABS_API_KEY, 'Content-Type': 'application/json', Accept: 'audio/mpeg' },
    body: JSON.stringify({ text, model_id: model })
  })

  if (!r.ok) {
    const errorText = await r.text()
    console.error('ElevenLabs TTS API Error Details:', errorText)
    return err(`Voice provider error: ${errorText}`, 502)
  }

  const audioBuffer = await r.arrayBuffer()
  
  // Deduct profile credits
  const { error: updateErr } = await sb.from('profiles').update({ credits: profile.credits - chars }).eq('id', user.id)
  if (updateErr) {
    console.error('Credit Deduction Error:', updateErr)
  }

  // Save entry to voice_requests so recent generations list populates correctly
  const { error: historyErr } = await admin.from('voice_requests').insert({
    user_id: user.id,
    voice_id: voiceId,
    voice_name: voiceName || 'Voice',
    text: text,
    status: 'completed'
  })
  if (historyErr) {
    console.error('Voice Request History Insert Error:', historyErr)
  }

  return new Response(audioBuffer, {
    status: 200,
    headers: { 
      'Content-Type': 'audio/mpeg',
      'x-credits-remaining': String(profile.credits - chars),
      'Cache-Control': 'no-store'
    }
  })
}