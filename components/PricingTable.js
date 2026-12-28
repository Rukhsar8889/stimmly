'use client'
import { useState } from 'react'
import { PLANS, PAID } from '@/lib/plans'

export default function PricingTable({ current }) {
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState('')

  async function choose(plan) {
    setBusy(plan); setError('')
    try {
      const response = await fetch('/api/stripe/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan }),
      })
      if (response.status === 401) { window.location.href = '/signup'; return }
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error || 'Checkout is unavailable.')
      if (!result.url) throw new Error('Checkout did not return a destination.')
      window.location.assign(result.url)
    } catch (e) { setError(e.message); setBusy(null) }
  }

  return <div>
    {error && <p role="alert" className="mb-4 text-sm text-danger">{error}</p>}
    <div className="grid gap-6 md:grid-cols-3">
      {PAID.map(id => {
        const p = PLANS[id], hot = id === 'premium'
        return <div key={id} className={`flex flex-col rounded-lg p-7 shadow-card ${hot ? 'bg-primary text-primary-contrast' : 'bg-surface'}`}>
          <h3 className="text-xl font-bold">{p.name}</h3>
          <p className="mt-3 font-heading text-5xl font-extrabold">${p.price}<span className="text-base font-normal opacity-70">/mo</span></p>
          <ul className="mt-6 flex-1 space-y-2 text-sm">{p.features.map(f => <li key={f}>{f}</li>)}</ul>
          <button onClick={() => choose(id)} disabled={Boolean(busy) || current === id} className={`mt-8 rounded px-4 py-3 font-bold disabled:opacity-60 ${hot ? 'bg-secondary text-ink' : 'bg-ink text-surface'}`}>
            {current === id ? 'Current plan' : busy === id ? 'Opening secure checkout…' : `Choose ${p.name}`}
          </button>
        </div>
      })}
    </div>
  </div>
}
