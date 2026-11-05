'use client'
import { useEffect, useState, useRef } from 'react'
import { useRouter } from 'next/navigation'
import Logo from './Logo'
import AudioPlayer from './AudioPlayer'
import PricingTable from './PricingTable'
import { PLANS } from '@/lib/plans'
import { supabaseBrowser } from '@/lib/supabase-browser'

const input = 'w-full rounded border border-line bg-surface px-3 py-2.5 text-sm'

export default function Studio({ profile }) {
  const router = useRouter()
  const [credits, setCredits] = useState(profile.credits)
  const [voices, setVoices] = useState([]), [voiceId, setVoiceId] = useState('')
  const [model, setModel] = useState('eleven_multilingual_v2'), [text, setText] = useState('')
  const [audio, setAudio] = useState(null), [busy, setBusy] = useState(false), [error, setError] = useState('')
  
  const [history, setHistory] = useState([])
  const [page, setPage] = useState(1)
  const pageSize = 5

  const [showPlans, setShowPlans] = useState(false)
  const [cloneName, setCloneName] = useState('')
  const [cloneFiles, setCloneFiles] = useState([])
  const [consent, setConsent] = useState(false)
  const [cloneMsg, setCloneMsg] = useState('')

  // Voice Customization Parameters
  const [cloneAge, setCloneAge] = useState('adult')
  const [cloneGender, setCloneGender] = useState('neutral')
  const [cloneAccent, setCloneAccent] = useState('en-us')
  const [cloneStyle, setCloneStyle] = useState('professional')

  // Live Recording States
  const [isRecording, setIsRecording] = useState(false)
  const [recordedBlob, setRecordedBlob] = useState(null)
  const mediaRecorderRef = useRef(null)
  const audioChunksRef = useRef([])

  const canClone = PLANS[profile.plan]?.clone

  // Dynamically load all available voices from the database (synced from ElevenLabs)
  const loadVoices = async () => { 
    try {
      const res = await fetch('/api/tts')
      const data = await res.json()

      if (res.ok && data.voices) {
        const formattedVoices = data.voices.map(v => ({
          id: v.voice_id,
          name: `${v.name} ${v.category === 'cloned' || v.category === 'generated' ? '★ [Cloned]' : ''}`,
          cloned: v.category === 'cloned' || v.category === 'generated'
        }))
        setVoices(formattedVoices)
        if (!voiceId && formattedVoices.length > 0) {
          setVoiceId(formattedVoices[0].id)
        }
      }
    } catch (err) {
      console.error('Failed to load voices dynamically:', err)
    }
  }
  const loadHistory = async () => { 
  const sb = supabaseBrowser()
  const { data: { user } } = await sb.auth.getUser()
  if (!user) return

  const { data } = await sb
    .from('voice_requests')
    .select('id, voice_name, text, status, audio_url, created_at')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .limit(50)

  setHistory(data || []) 
}

  useEffect(() => { 
    loadVoices()
    loadHistory()
  }, [])

  const startRecording = async () => {
    audioChunksRef.current = []
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const mediaRecorder = new MediaRecorder(stream)
      mediaRecorderRef.current = mediaRecorder

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) audioChunksRef.current.push(event.data)
      }

      mediaRecorder.onstop = () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/mp3' })
        setRecordedBlob(audioBlob)
        const recordedFile = new File([audioBlob], `live-recording-${Date.now()}.mp3`, { type: 'audio/mp3' })
        setCloneFiles([recordedFile])
        setCloneMsg('✓ Live recording captured and ready to clone via ElevenLabs API!')
      }

      mediaRecorder.start()
      setIsRecording(true)
      setCloneMsg('Recording live voice... Speak clearly into your mic.')
    } catch (err) {
      setCloneMsg('Microphone permission denied or unavailable.')
    }
  }

  const stopRecording = () => {
    if (mediaRecorderRef.current) {
      mediaRecorderRef.current.stop()
      setIsRecording(false)
    }
  }

  // Generate speech through your backend route.js connecting to ElevenLabs API
  async function generate() {
    setBusy(true); setError('')
    const selectedVoice = voices.find(x => x.id === voiceId)
    
    const sb = supabaseBrowser()
    const { data: { session } } = await sb.auth.getSession()

    if (!session) {
      setError('You must be logged in to generate speech.')
      return setBusy(false)
    }

    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text,
          voiceId,
          voiceName: selectedVoice?.name || 'Voice',
          modelId: model
        })
      })

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}))
        throw new Error(errJson.error || 'Failed to generate speech.')
      }

      const remainingCredits = res.headers.get('x-credits-remaining')
      if (remainingCredits) setCredits(parseInt(remainingCredits, 10))

      const audioBlob = await res.blob()
      const generatedAudioUrl = URL.createObjectURL(audioBlob)
      setAudio(generatedAudioUrl)

      setText('')
      await loadHistory()
      setPage(1)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  // Call ElevenLabs API to create an Instant Voice Clone matching native workflow
  async function clone(e) {
    e.preventDefault()
    setCloneMsg('Creating cloned voice via ElevenLabs API…')
    
    try {
      const sb = supabaseBrowser()
      const { data: { session } } = await sb.auth.getSession()
      
      if (!session) throw new Error('You must be logged in.')
      if (cloneFiles.length === 0) throw new Error('Please select or record an audio file.')

      const file = cloneFiles[0]
      const formData = new FormData()
      formData.append('name', cloneName)
      formData.append('file', file)

      // Post to our secure backend route handler
      const res = await fetch('/api/tts', {
        method: 'POST',
        body: formData
      })

      const resData = await res.json()
      if (!res.ok) throw new Error(resData.error || 'Voice cloning failed.')

      await loadVoices()
      setVoiceId(resData.voice_id)
      
      setCloneMsg('✓ Voice successfully cloned via ElevenLabs and added to your Studio!')
      setCloneName('')
      setCloneFiles([])
      setRecordedBlob(null)
      
    } catch (err) {
      setCloneMsg(err.message || 'Failed to clone voice.')
    }
  }
  async function logout() { await supabaseBrowser().auth.signOut(); router.push('/'); router.refresh() }
  
  const totalPages = Math.ceil(history.length / pageSize) || 1
  const paginatedHistory = history.slice((page - 1) * pageSize, page * pageSize)

  return (
    <div className="mx-auto max-w-7xl px-2 sm:px-6 lg:px-8">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-surface px-2 py-2">
        <div className="flex items-center gap-2 text-sm text-muted">
          <span>Studio</span>
          <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" /></svg>
          <span className="font-medium text-ink">Voice Generation</span>
        </div>

        <div className="flex items-center gap-3 text-sm">
          <span className="mr-2 text-xs text-muted">{credits.toLocaleString()} credits remaining</span>
          <button onClick={() => setShowPlans(s => !s)} className="rounded-full bg-primary px-3 py-1.5 text-xs font-bold text-primary-contrast hover:opacity-90">{profile.plan === 'free' ? 'Upgrade' : 'Manage'}</button>
          
          <button onClick={logout} title="Log out" className="ml-2 flex h-8 w-8 items-center justify-center rounded-full bg-secondary font-bold text-ink hover:opacity-80">
            {profile.email?.charAt(0).toUpperCase() || 'U'}
          </button>
        </div>
      </header>
      {showPlans && <div className="mt-8"><PricingTable current={profile.plan} /></div>}
      
      <main className="mt-10 grid gap-8 md:grid-cols-[2fr_1fr]">
        <section className="space-y-4">
          <h1 className="text-3xl font-extrabold">Voice Studio</h1>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-medium">Voice
              <select className={input} value={voiceId} onChange={e => setVoiceId(e.target.value)}>
                {voices.map(v => <option key={v.id} value={v.id}>{v.name}</option>)}
              </select></label>
            <label className="text-sm font-medium">Model
              <select className={input} value={model} onChange={e => setModel(e.target.value)}>
                <option value="eleven_multilingual_v2">Multilingual v2 (best quality)</option>
                <option value="eleven_turbo_v2_5">Turbo v2.5 (faster)</option>
                <option value="eleven_flash_v2_5">Flash v2.5 (fastest)</option>
              </select></label>
          </div>
          <label className="block text-sm font-medium">Text
            <textarea className={`${input} h-48`} value={text} maxLength={5000} onChange={e => setText(e.target.value)} placeholder="Type what your selected voice should say using ElevenLabs API..." /></label>
          <div className="flex items-center justify-between">
            <span className={`text-sm ${text.length > credits ? 'text-danger' : 'text-muted'}`}>{text.length.toLocaleString()} / 5,000 characters</span>
            <button onClick={generate} disabled={busy || !text.trim() || !voiceId || text.length > credits} className="rounded bg-primary px-6 py-3 font-bold text-primary-contrast disabled:opacity-50">{busy ? 'Generating via ElevenLabs API…' : 'Generate speech'}</button>
          </div>
          {error && <p role="alert" className="text-sm text-danger">{error}</p>}
          {audio && typeof audio === 'string' && audio.trim() !== '' && (
            <div className="space-y-2 pt-2">
              <AudioPlayer src={audio} textToSpeak={text} />
              <div className="flex justify-end">
                <a href={audio} download="elevenlabs-speech.mp3" className="inline-flex items-center gap-1.5 text-xs font-bold text-primary hover:underline">
                  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" /></svg>
                  Download MP3
                </a>
              </div>
            </div>
          )}
        </section>

        {/* Voice Cloning Sidebar */}
        <aside className="space-y-8">
          <form onSubmit={clone} className="space-y-3 rounded-lg bg-surface p-5 shadow-card">
            <h2 className="text-xl font-bold">Clone a voice</h2>
            {canClone ? <>
              <input className={input} placeholder="Voice Name (e.g. My Cloned Voice)" value={cloneName} onChange={e => setCloneName(e.target.value)} required />
              
              <div className="grid grid-cols-2 gap-2">
                <label className="text-xs font-medium text-muted">Gender Profile
                  <select className={input} value={cloneGender} onChange={e => setCloneGender(e.target.value)}>
                    <option value="neutral">Neutral / Balanced</option>
                    <option value="male">Male Baritone</option>
                    <option value="female">Female Soprano</option>
                  </select>
                </label>
                <label className="text-xs font-medium text-muted">Age Category
                  <select className={input} value={cloneAge} onChange={e => setCloneAge(e.target.value)}>
                    <option value="child">Child (Young)</option>
                    <option value="young_adult">Young Adult</option>
                    <option value="adult">Adult</option>
                    <option value="middle_aged">Middle-Aged</option>
                    <option value="senior">Senior</option>
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="text-xs font-medium text-muted">Accent / Language
                  <select className={input} value={cloneAccent} onChange={e => setCloneAccent(e.target.value)}>
                    <option value="en-US">English (US)</option>
                    <option value="en-GB">English (UK)</option>
                    <option value="ur-PK">Urdu (Pakistan)</option>
                  </select>
                </label>
                <label className="text-xs font-medium text-muted">Delivery Style
                  <select className={input} value={cloneStyle} onChange={e => setCloneStyle(e.target.value)}>
                    <option value="professional">Professional</option>
                    <option value="conversational">Conversational</option>
                    <option value="narrative">Narrative Story</option>
                    <option value="energetic">Energetic / Upbeat</option>
                  </select>
                </label>
              </div>

              <div className="space-y-2 pt-1">
                <input type="file" accept="audio/*" onChange={e => setCloneFiles([...e.target.files])} className="text-xs w-full" />
                
                <div className="flex items-center justify-between border-t border-line pt-2">
                  <span className="text-xs font-medium text-muted">Or record sample:</span>
                  {!isRecording ? (
                    <button type="button" onClick={startRecording} className="rounded bg-secondary px-3 py-1 text-xs font-bold text-ink hover:opacity-80">
                      🔴 Record Live
                    </button>
                  ) : (
                    <button type="button" onClick={stopRecording} className="rounded bg-danger px-3 py-1 text-xs font-bold text-primary-contrast animate-pulse">
                      ⏹ Stop Recording
                    </button>
                  )}
                </div>
                {recordedBlob && <p className="text-xs text-primary font-medium">✓ Sample recorded successfully!</p>}
              </div>

              <label className="flex gap-2 text-xs text-muted pt-1"><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} />I own this voice or have permission to clone it.</label>
              <button disabled={!consent} className="w-full rounded bg-ink px-4 py-2.5 font-bold text-surface disabled:opacity-50">Create voice via API</button>
              {cloneMsg && <p className="text-xs text-muted mt-1">{cloneMsg}</p>}
            </> : <p className="text-sm text-muted">Voice cloning is included with Premium and Enterprise. <button type="button" onClick={() => setShowPlans(true)} className="font-bold text-primary">See plans</button></p>}
          </form>
        </aside>
      </main>

      <section className="mt-16 mb-20 border-t border-line pt-8">
        <h2 className="text-2xl font-bold mb-4">Recent generations</h2>
        {history.length === 0 ? (
          <p className="text-sm text-muted">Nothing generated yet. Write a line and press Generate speech.</p>
        ) : (
          <div className="space-y-4">
            <div className="space-y-3">
              {paginatedHistory.map(h => (
                <div key={h.id} className="rounded-lg bg-surface border border-line p-4 shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                  <div className="space-y-1 flex-1">
                    <span className="font-semibold text-xs text-primary">{h.voice_name}</span>
                    <p className="text-sm text-ink font-medium">{h.text}</p>
                  </div>
                  {h.audio_url && (
                    <div className="flex items-center gap-2">
                      <AudioPlayer src={h.audio_url} textToSpeak={h.text} />
                      <a href={h.audio_url} download={`generation-${h.id}.mp3`} className="rounded bg-primary/10 p-2 text-primary hover:bg-primary/20" title="Download MP3">
                        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" /></svg>
                      </a>
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* Pagination Controls */}
            {totalPages > 1 && (
              <div className="flex items-center justify-between pt-4 border-t border-line">
                <button 
                  onClick={() => setPage(p => Math.max(p - 1, 1))} 
                  disabled={page === 1}
                  className="rounded bg-secondary px-4 py-2 text-xs font-bold text-ink disabled:opacity-40"
                >
                  Previous
                </button>
                <span className="text-xs text-muted">Page {page} of {totalPages}</span>
                <button 
                  onClick={() => setPage(p => Math.min(p + 1, totalPages))} 
                  disabled={page === totalPages}
                  className="rounded bg-secondary px-4 py-2 text-xs font-bold text-ink disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  )
}