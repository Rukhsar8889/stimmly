'use client'
import { useRef, useState, useEffect } from 'react'
const fmt = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
export default function AudioPlayer({ src, filename = 'speech.mp3' }) {
  const a = useRef(null)
  const [playing, setPlaying] = useState(false), [t, setT] = useState(0), [d, setD] = useState(0)
  useEffect(() => { setPlaying(false); setT(0); a.current?.play().catch(() => {}) }, [src])
  return (
    <div className="flex flex-wrap items-center gap-4 rounded-lg bg-ink p-4 text-surface">
      <audio ref={a} src={src} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)}
        onTimeUpdate={e => setT(e.currentTarget.currentTime)} onLoadedMetadata={e => setD(e.currentTarget.duration)} />
      <button onClick={() => (playing ? a.current.pause() : a.current.play())} aria-label={playing ? 'Pause' : 'Play'}
        className="h-11 w-11 shrink-0 rounded-full bg-secondary text-ink">{playing ? '❚❚' : '▶'}</button>
      <input type="range" aria-label="Seek" min="0" max={d || 0} step="0.01" value={t} onChange={e => (a.current.currentTime = +e.target.value)} className="min-w-32 flex-1 accent-[var(--color-secondary)]" />
      <span className="w-24 text-right text-sm tabular-nums">{fmt(t)} / {fmt(d || 0)}</span>
      <a href={src} download={filename} className="rounded border border-surface/30 px-3 py-2 text-sm font-bold">Download</a>
    </div>
  )
}
