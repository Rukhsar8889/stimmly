'use client'
import { useRef, useState, useEffect } from 'react'

export default function AudioPlayer({ src, textToSpeak }) {
  const audioRef = useRef(null)
  const [isPlaying, setIsPlaying] = useState(false)
  const [progress, setProgress] = useState(0)
  const [duration, setDuration] = useState(0)

  useEffect(() => {
    const audio = audioRef.current
    if (!audio || !src || src.startsWith('blob:') === false && !src.startsWith('http')) return

    const updateProgress = () => {
      if (audio.duration && !isNaN(audio.duration)) {
        setProgress((audio.currentTime / audio.duration) * 100)
        setDuration(audio.duration)
      }
    }

    const handleEnded = () => setIsPlaying(false)

    audio.addEventListener('timeupdate', updateProgress)
    audio.addEventListener('ended', handleEnded)

    return () => {
      audio.removeEventListener('timeupdate', updateProgress)
      audio.removeEventListener('ended', handleEnded)
    }
  }, [src])

  const togglePlay = () => {
    // If it's a valid audio element with source, play it
    const audio = audioRef.current
    if (audio && src && (src.startsWith('blob:') || src.startsWith('http'))) {
      if (isPlaying) {
        audio.pause()
        setIsPlaying(false)
      } else {
        audio.play().then(() => {
          setIsPlaying(true)
        }).catch(() => {
          fallbackSpeechSynthesis()
        })
      }
    } else {
      fallbackSpeechSynthesis()
    }
  }

  const fallbackSpeechSynthesis = () => {
    if (!textToSpeak || !('speechSynthesis' in window)) return
    if (isPlaying) {
      window.speechSynthesis.cancel()
      setIsPlaying(false)
      return
    }

    window.speechSynthesis.cancel()
    const utterance = new SpeechSynthesisUtterance(textToSpeak)
    utterance.onstart = () => setIsPlaying(true)
    utterance.onend = () => setIsPlaying(false)
    utterance.onerror = () => setIsPlaying(false)
    window.speechSynthesis.speak(utterance)
  }

  const handleSeek = (e) => {
    const audio = audioRef.current
    if (!audio || !audio.duration || isNaN(audio.duration)) return
    const rect = e.currentTarget.getBoundingClientRect()
    const clickX = e.clientX - rect.left
    const width = rect.width
    const percentage = Math.max(0, Math.min(1, clickX / width))
    audio.currentTime = percentage * audio.duration
  }

  const formatTime = (secs) => {
    if (isNaN(secs) || secs < 0) return '0:00'
    const mins = Math.floor(secs / 60)
    const remainingSecs = Math.floor(secs % 60)
    return `${mins}:${remainingSecs < 10 ? '0' : ''}${remainingSecs}`
  }

  return (
    <div className="flex items-center gap-3 rounded-md bg-ink text-surface px-3 py-2 w-full">
      {src && (src.startsWith('blob:') || src.startsWith('http')) && (
        <audio ref={audioRef} src={src} preload="metadata" />
      )}
      
      <button 
        onClick={togglePlay} 
        type="button"
        aria-label={isPlaying ? 'Pause' : 'Play'}
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-primary-contrast hover:opacity-90 transition-opacity"
      >
        {isPlaying ? (
          <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 24 24"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>
        ) : (
          <svg className="h-4 w-4 translate-x-0.5" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
        )}
      </button>

      <div className="flex-1 flex items-center gap-2 cursor-pointer py-2" onClick={handleSeek}>
        <div className="relative h-1.5 flex-1 rounded-full bg-surface/20 overflow-hidden">
          <div 
            className="absolute top-0 left-0 h-full bg-primary transition-all duration-100" 
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>

      <span className="text-[11px] font-mono tracking-tight text-surface/80 min-w-[65px] text-right">
        {formatTime(audioRef.current?.currentTime || 0)} / {formatTime(duration || 1)}
      </span>
    </div>
  )
}