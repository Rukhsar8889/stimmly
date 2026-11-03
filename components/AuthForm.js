'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { supabaseBrowser } from '@/lib/supabase-browser'
export default function AuthForm({ mode }) {
  const router = useRouter(), signup = mode === 'signup'
  const [email, setEmail] = useState(''), [password, setPassword] = useState('')
  const [msg, setMsg] = useState(''), [busy, setBusy] = useState(false)
  async function submit(e) {
    e.preventDefault(); setBusy(true); setMsg('')
    const sb = supabaseBrowser()
    const { data, error } = signup
      ? await sb.auth.signUp({ email, password, options: { emailRedirectTo: `${location.origin}/auth/callback` } })
      : await sb.auth.signInWithPassword({ email, password })
    setBusy(false)
    if (error) return setMsg(error.message)
    if (signup && !data.session) return setMsg('Check your inbox to confirm your email, then log in.')
    router.push('/dashboard'); router.refresh()
  }
  const field = 'w-full rounded border border-line bg-surface px-3 py-2.5'
  return (
    <form onSubmit={submit} className="mx-auto mt-16 w-full max-w-sm space-y-4 rounded-lg bg-surface p-8 shadow-card">
      <h1 className="text-3xl font-extrabold">{signup ? 'Create your account' : 'Log in'}</h1>
      <label className="block text-sm font-medium">Email<input className={field} type="email" required value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" /></label>
      <label className="block text-sm font-medium">Password<input className={field} type="password" required minLength={8} value={password} onChange={e => setPassword(e.target.value)} autoComplete={signup ? 'new-password' : 'current-password'} /></label>
      {msg && <p role="alert" className="text-sm text-danger">{msg}</p>}
      <button disabled={busy} className="w-full rounded bg-primary px-4 py-3 font-bold text-primary-contrast disabled:opacity-60">{busy ? 'Please wait…' : signup ? 'Sign up' : 'Log in'}</button>
      <p className="text-sm text-muted">{signup ? 'Have an account? ' : 'New here? '}<Link className="font-bold text-primary" href={signup ? '/login' : '/signup'}>{signup ? 'Log in' : 'Create an account'}</Link></p>
    </form>
  )
}
