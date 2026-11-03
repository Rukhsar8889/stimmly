'use client'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Logo from './Logo'
import AudioPlayer from './AudioPlayer'
import PricingTable from './PricingTable'
import { PLANS } from '@/lib/plans'
import { supabaseBrowser } from '@/lib/supabase-browser'
const input = 'w-full rounded border border-line bg-surface px-3 py-2.5'

export default function Studio({ profile }) {
  const router = useRouter()
  const [credits, setCredits] = useState(profile.credits)
  const [voices, setVoices] = useState([]), [voiceId, setVoiceId] = useState('')
  const [model, setModel] = useState('eleven_multilingual_v2'), [text, setText] = useState('')
  const [audio, setAudio] = useState(null), [busy, setBusy] = useState(false), [error, setError] = useState('')
  const [history, setHistory] = useState([]), [showPlans, setShowPlans] = useState(false)
  const [cloneName, setCloneName] = useState(''), [cloneFiles, setCloneFiles] = useState([]), [consent, setConsent] = useState(false), [cloneMsg, setCloneMsg] = useState('')
  const canClone = PLANS[profile.plan]?.clone

  const loadVoices = async () => { const j = await (await fetch('/api/voices')).json(); setVoices(j.voices || []); setVoiceId(v => v || j.voices?.[0]?.id || '') }
  const loadHistory = async () => { const { data } = await supabaseBrowser().from('generations').select('id,voice_name,chars,text,created_at').order('created_at', { ascending: false }).limit(10); setHistory(data || []) }
  useEffect(() => { loadVoices(); loadHistory() }, [])

  async function generate() {
    setBusy(true); setError('')
    const v = voices.find(x => x.id === voiceId)
    const r = await fetch('/api/tts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, voiceId, voiceName: v?.name, modelId: model }) })
    if (!r.ok) { setError((await r.json().catch(() => ({}))).error || 'Generation failed.'); return setBusy(false) }
    const left = r.headers.get('x-credits-remaining'); if (left !== null) setCredits(+left)
    setAudio(URL.createObjectURL(await r.blob())); setBusy(false); loadHistory()
  }
  async function clone(e) {
    e.preventDefault(); setCloneMsg('Cloning…')
    const f = new FormData(); f.append('name', cloneName); f.append('consent', String(consent)); cloneFiles.forEach(x => f.append('files', x))
    const r = await fetch('/api/voices/clone', { method: 'POST', body: f }); const j = await r.json()
    if (!r.ok) return setCloneMsg(j.error)
    setCloneMsg('Voice ready.'); setCloneName(''); setCloneFiles([]); await loadVoices(); setVoiceId(j.voice.id)
  }
  async function logout() { await supabaseBrowser().auth.signOut(); router.push('/'); router.refresh() }

  return (
    <div className="mx-auto max-w-5xl px-6 py-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <Logo />
        <div className="flex items-center gap-4 text-sm">
          <span className="rounded bg-surface px-3 py-1.5 shadow-card"><b>{credits.toLocaleString()}</b> characters left · {PLANS[profile.plan]?.name}</span>
          <button onClick={() => setShowPlans(s => !s)} className="font-bold text-primary">{profile.plan === 'free' ? 'Upgrade' : 'Manage plan'}</button>
          <button onClick={logout} className="text-muted">Log out</button>
        </div>
      </header>
      {showPlans && <div className="mt-8"><PricingTable current={profile.plan} /></div>}
      <main className="mt-10 grid gap-8 md:grid-cols-[2fr_1fr]">
        <section className="space-y-4">
          <h1 className="text-3xl font-extrabold">Voice Studio</h1>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-medium">Voice
              <select className={input} value={voiceId} onChange={e => setVoiceId(e.target.value)}>
                {voices.map(v => <option key={v.id} value={v.id}>{v.cloned ? '★ ' : ''}{v.name}</option>)}
              </select></label>
            <label className="text-sm font-medium">Model
              <select className={input} value={model} onChange={e => setModel(e.target.value)}>
                <option value="eleven_multilingual_v2">Multilingual v2 (best quality)</option>
                <option value="eleven_turbo_v2_5">Turbo v2.5 (faster)</option>
                <option value="eleven_flash_v2_5">Flash v2.5 (fastest)</option>
              </select></label>
          </div>
          <label className="block text-sm font-medium">Text
            <textarea className={`${input} h-48`} value={text} maxLength={5000} onChange={e => setText(e.target.value)} placeholder="Type or paste what the voice should say." /></label>
          <div className="flex items-center justify-between">
            <span className={`text-sm ${text.length > credits ? 'text-danger' : 'text-muted'}`}>{text.length.toLocaleString()} / 5,000 characters</span>
            <button onClick={generate} disabled={busy || !text.trim() || !voiceId || text.length > credits} className="rounded bg-primary px-6 py-3 font-bold text-primary-contrast disabled:opacity-50">{busy ? 'Generating…' : 'Generate speech'}</button>
          </div>
          {error && <p role="alert" className="text-sm text-danger">{error}</p>}
          {audio && <AudioPlayer src={audio} />}
        </section>
        <aside className="space-y-8">
          <form onSubmit={clone} className="space-y-3 rounded-lg bg-surface p-5 shadow-card">
            <h2 className="text-xl font-bold">Clone a voice</h2>
            {canClone ? <>
              <input className={input} placeholder="Voice name" value={cloneName} onChange={e => setCloneName(e.target.value)} required />
              <input type="file" accept="audio/*" multiple required onChange={e => setCloneFiles([...e.target.files])} className="text-sm" />
              <label className="flex gap-2 text-xs text-muted"><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} />I own this voice or have the speaker’s permission to clone it.</label>
              <button disabled={!consent} className="w-full rounded bg-ink px-4 py-2.5 font-bold text-surface disabled:opacity-50">Create voice</button>
              {cloneMsg && <p className="text-sm text-muted">{cloneMsg}</p>}
            </> : <p className="text-sm text-muted">Voice cloning is included with Premium and Enterprise. <button type="button" onClick={() => setShowPlans(true)} className="font-bold text-primary">See plans</button></p>}
          </form>
          <div>
            <h2 className="mb-3 text-xl font-bold">Recent generations</h2>
            {history.length === 0 ? <p className="text-sm text-muted">Nothing generated yet. Write a line and press Generate speech.</p> :
              <ul className="divide-y divide-line text-sm">{history.map(h => (
                <li key={h.id} className="py-2"><p className="truncate">{h.text}</p><p className="text-xs text-muted">{h.voice_name} · {h.chars} chars</p></li>))}</ul>}
          </div>
        </aside>
      </main>
    </div>
  )
}
