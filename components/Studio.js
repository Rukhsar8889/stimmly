'use client'
import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import AudioPlayer from './AudioPlayer'
import PricingTable from './PricingTable'
import { PLANS } from '@/lib/plans'
import { supabaseBrowser } from '@/lib/supabase-browser'

const input = 'w-full rounded border border-line bg-surface px-3 py-2.5 text-sm'

export default function Studio({ profile }) {
  const router = useRouter()
  const [credits, setCredits] = useState(profile.credits || 0)
  const [voices, setVoices] = useState([])
  const [voiceId, setVoiceId] = useState('')
  const [text, setText] = useState('')
  const [speed, setSpeed] = useState(1)
  const [audio, setAudio] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [history, setHistory] = useState([])
  const [page, setPage] = useState(1)
  const [showPlans, setShowPlans] = useState(false)
  const [cloneName, setCloneName] = useState('')
  const [cloneFile, setCloneFile] = useState(null)
  const [consent, setConsent] = useState(false)
  const [cloneMsg, setCloneMsg] = useState('')
  const [recording, setRecording] = useState(false)
  const [recordedBlob, setRecordedBlob] = useState(null)
  const recorderRef = useRef(null)
  const chunksRef = useRef([])
  const pageSize = 5
  const plan = PLANS[profile.plan]
  const canClone = Boolean(plan?.clone)

  async function loadVoices() {
    try {
      const response = await fetch('/api/voices', { cache: 'no-store' })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Voice list unavailable.')
      const items = (data.voices || []).map(v => ({ id: v.id, name: v.name, cloned: v.cloned }))
      setVoices(items)
      setVoiceId(current => current && items.some(v => v.id === current) ? current : (items[0]?.id || ''))
    } catch (e) { setError(e.message) }
  }

  async function deleteVoice(id) {
    if (!window.confirm('Delete this cloned voice and its saved sample?')) return
    setError('')
    try {
      const response = await fetch('/api/voices/' + encodeURIComponent(id), { method: 'DELETE' })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error || 'Could not delete voice.')
      setVoices(current => current.filter(voice => voice.id !== id))
      setVoiceId(current => current === id ? '' : current)
      await loadVoices()
    } catch (e) { setError(e.message) }
  }

  async function loadHistory() {
    try {
      const sb = supabaseBrowser()
      const { data: { user } } = await sb.auth.getUser()
      if (!user) return
      const { data, error: queryError } = await sb.from('generations')
        .select('id,voice_id,voice_name,text,chars,created_at')
        .eq('user_id', user.id).order('created_at', { ascending: false }).limit(50)
      if (queryError) throw queryError
      setHistory(data || [])
    } catch (e) { setError(e.message || 'Could not load generation history.') }
  }

  useEffect(() => { loadVoices(); loadHistory() }, [])

  async function startRecording() {
    try {
      if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) throw new Error('Audio recording is not supported in this browser.')
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const preferred = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg'].find(type => MediaRecorder.isTypeSupported(type))
      const recorder = new MediaRecorder(stream, preferred ? { mimeType: preferred } : undefined)
      chunksRef.current = []
      recorder.ondataavailable = event => { if (event.data.size) chunksRef.current.push(event.data) }
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' })
        const ext = blob.type.includes('ogg') ? 'ogg' : blob.type.includes('mp4') ? 'm4a' : 'webm'
        setRecordedBlob(blob)
        setCloneFile(new File([blob], 'voice-sample.' + ext, { type: blob.type }))
        stream.getTracks().forEach(track => track.stop())
      }
      recorderRef.current = recorder
      recorder.start()
      setRecording(true)
      setCloneMsg('Recording. Speak clearly, then stop when finished.')
    } catch (e) { setCloneMsg(e.message || 'Microphone access failed.') }
  }

  function stopRecording() {
    recorderRef.current?.stop()
    setRecording(false)
  }

  async function generate() {
    setBusy(true); setError('')
    try {
      const response = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, voiceId, voiceName: voices.find(v => v.id === voiceId)?.name || 'U.S. English voice', speed }),
      })
      if (!response.ok) {
        const result = await response.json().catch(() => ({}))
        throw new Error(result.error || 'Speech generation failed.')
      }
      setCredits(Number(response.headers.get('x-credits-remaining') || credits))
      const url = URL.createObjectURL(await response.blob())
      setAudio(current => { if (current) URL.revokeObjectURL(current); return url })
      await loadHistory()
      setPage(1)
    } catch (e) { setError(e.message) }
    finally { setBusy(false) }
  }

  async function clone(event) {
    event.preventDefault()
    setCloneMsg('')
    if (!cloneFile) return setCloneMsg('Choose or record one voice sample.')
    if (!consent) return setCloneMsg('Confirm that you own this voice or have permission to clone it.')
    const form = new FormData()
    form.append('name', cloneName)
    form.append('files', cloneFile)
    form.append('consent', 'true')
    try {
      setBusy(true)
      const response = await fetch('/api/voices/clone', { method: 'POST', body: form })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Voice cloning failed.')
      await loadVoices()
      setVoiceId(result.voice.id)
      setCloneMsg('Voice created and saved to your account.')
      setCloneName(''); setCloneFile(null); setRecordedBlob(null); setConsent(false)
    } catch (e) { setCloneMsg(e.message) }
    finally { setBusy(false) }
  }

  async function logout() { await supabaseBrowser().auth.signOut(); router.push('/'); router.refresh() }
  const totalPages = Math.ceil(history.length / pageSize) || 1
  const rows = history.slice((page - 1) * pageSize, page * pageSize)

  return <div className="mx-auto max-w-7xl px-2 sm:px-6 lg:px-8">
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-surface px-2 py-2">
      <div className="text-sm text-muted">Studio <span className="px-2">›</span><span className="font-medium text-ink">Voice generation</span></div>
      <div className="flex items-center gap-3 text-sm"><span className="text-xs text-muted">{credits.toLocaleString()} credits remaining</span>
        <button onClick={() => setShowPlans(v => !v)} className="rounded-full bg-primary px-3 py-1.5 text-xs font-bold text-primary-contrast">{profile.plan === 'free' ? 'View plans' : 'Manage plan'}</button>
        <button onClick={logout} title="Log out" className="flex h-8 w-8 items-center justify-center rounded-full bg-secondary font-bold text-ink">{profile.email?.charAt(0).toUpperCase() || 'U'}</button>
      </div>
    </header>
    {showPlans && <div className="mt-8"><PricingTable current={profile.plan} /></div>}
    <main className="mt-10 grid gap-8 md:grid-cols-[2fr_1fr]">
      <section className="space-y-4">
        <h1 className="text-3xl font-extrabold">Voice Studio</h1>
        <p className="text-sm text-muted">Generate U.S. English speech with the self-hosted open-source voice engine.</p>
        <label className="block text-sm font-medium">Voice
          <select className={input} value={voiceId} onChange={e => setVoiceId(e.target.value)}>{voices.map(v => <option key={v.id} value={v.id}>{v.name}{v.cloned ? ' · Your clone' : ''}</option>)}</select>
          {voices.some(v => v.cloned) && <div className="mt-2 space-y-1">{voices.filter(v => v.cloned).map(v => <div key={v.id} className="flex items-center justify-between text-xs text-muted"><span>{v.name}</span><button type="button" onClick={() => deleteVoice(v.id)} className="text-danger underline">Delete</button></div>)}</div>}
        </label>
        <label className="block text-sm font-medium">Text
          <textarea className={input + ' h-48'} value={text} maxLength={plan?.maxPerRequest || 100} onChange={e => setText(e.target.value)} placeholder="Type the words you want to hear..." />
        </label>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-sm text-muted">{text.length.toLocaleString()} / {(plan?.maxPerRequest || 100).toLocaleString()} characters</span>
          <label className="text-xs text-muted">Speed {speed.toFixed(2)}× <input aria-label="Speech speed" type="range" min="0.75" max="1.25" step="0.05" value={speed} onChange={e => setSpeed(Number(e.target.value))} /></label>
          <button onClick={generate} disabled={busy || !text.trim() || !voiceId || text.length > credits || text.length > (plan?.maxPerRequest || 100)} className="rounded bg-primary px-6 py-3 font-bold text-primary-contrast disabled:opacity-50">{busy ? 'Working…' : 'Generate speech'}</button>
        </div>
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        {audio && <div className="space-y-2 pt-2"><AudioPlayer src={audio} textToSpeak={text} /><div className="flex justify-end"><a href={audio} download="stimmly-speech.wav" className="text-xs font-bold text-primary hover:underline">Download WAV</a></div></div>}
      </section>
      <aside>
        <form onSubmit={clone} className="space-y-3 rounded-lg bg-surface p-5 shadow-card">
          <h2 className="text-xl font-bold">Create a voice clone</h2>
          {canClone ? <>
            <input className={input} placeholder="Voice name" value={cloneName} onChange={e => setCloneName(e.target.value)} required maxLength={60} />
            <input type="file" accept="audio/wav,audio/mpeg,audio/mp4,audio/flac,audio/ogg,audio/webm" onChange={e => { setCloneFile(e.target.files?.[0] || null); setRecordedBlob(null) }} className="w-full text-xs" />
            <div className="flex items-center justify-between border-t border-line pt-2">
              <span className="text-xs text-muted">Or record a sample</span>
              {!recording ? <button type="button" onClick={startRecording} className="rounded bg-secondary px-3 py-1 text-xs font-bold text-ink">Record</button> : <button type="button" onClick={stopRecording} className="rounded bg-danger px-3 py-1 text-xs font-bold text-primary-contrast">Stop</button>}
            </div>
            {recordedBlob && <p className="text-xs text-primary">Recording ready.</p>}
            <label className="flex gap-2 pt-1 text-xs text-muted"><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} />I own this voice or have permission to clone it.</label>
            <button disabled={busy || !consent || !cloneFile} className="w-full rounded bg-ink px-4 py-2.5 font-bold text-surface disabled:opacity-50">Create voice</button>
            {cloneMsg && <p role="status" className="mt-1 text-xs text-muted">{cloneMsg}</p>}
          </> : <p className="text-sm text-muted">Voice cloning is unavailable on this plan. <button type="button" onClick={() => setShowPlans(true)} className="font-bold text-primary">View plans</button></p>}
        </form>
      </aside>
    </main>
    <section className="mb-20 mt-16 border-t border-line pt-8">
      <h2 className="mb-4 text-2xl font-bold">Recent generations</h2>
      {!history.length ? <p className="text-sm text-muted">Your generated speech history will appear here.</p> : <div className="space-y-3">
        {rows.map(row => <article key={row.id} className="flex flex-col gap-2 rounded-lg border border-line bg-surface p-4 sm:flex-row sm:items-center sm:justify-between">
          <div><span className="text-xs font-semibold text-primary">{row.voice_name}</span><p className="text-sm text-ink">{row.text}</p></div>
          <span className="shrink-0 text-xs text-muted">{Number(row.chars || row.text?.length || 0).toLocaleString()} chars · {new Date(row.created_at).toLocaleString()}</span>
        </article>)}
        {totalPages > 1 && <div className="flex items-center justify-between border-t border-line pt-4">
          <button onClick={() => setPage(p => Math.max(p - 1, 1))} disabled={page === 1} className="rounded bg-secondary px-4 py-2 text-xs font-bold text-ink disabled:opacity-40">Previous</button>
          <span className="text-xs text-muted">Page {page} of {totalPages}</span>
          <button onClick={() => setPage(p => Math.min(p + 1, totalPages))} disabled={page === totalPages} className="rounded bg-secondary px-4 py-2 text-xs font-bold text-ink disabled:opacity-40">Next</button>
        </div>}
      </div>}
    </section>
  </div>
}
