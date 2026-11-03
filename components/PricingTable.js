'use client'
import { useState } from 'react'
import { PLANS, PAID } from '@/lib/plans'
export default function PricingTable({ current }) {
  const [busy, setBusy] = useState(null)
  async function choose(plan) {
    setBusy(plan)
    const r = await fetch('/api/stripe/checkout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ plan }) })
    if (r.status === 401) return (window.location.href = '/signup')
    const j = await r.json()
    if (j.url) window.location.href = j.url
    else { alert(j.error || 'Checkout failed'); setBusy(null) }
  }
  return (
    <div className="grid gap-6 md:grid-cols-3">
      {PAID.map(id => {
        const p = PLANS[id], hot = id === 'premium'
        return (
          <div key={id} className={`flex flex-col rounded-lg p-7 shadow-card ${hot ? 'bg-primary text-primary-contrast' : 'bg-surface'}`}>
            <h3 className="text-xl font-bold">{p.name}</h3>
            <p className="mt-3 font-heading text-5xl font-extrabold">${p.price}<span className="text-base font-normal opacity-70">/mo</span></p>
            <ul className="mt-6 flex-1 space-y-2 text-sm">{p.features.map(f => <li key={f}>{f}</li>)}</ul>
            <button onClick={() => choose(id)} disabled={busy || current === id}
              className={`mt-8 rounded px-4 py-3 font-bold disabled:opacity-60 ${hot ? 'bg-secondary text-ink' : 'bg-ink text-surface'}`}>
              {current === id ? 'Current plan' : busy === id ? 'Opening checkout…' : `Choose ${p.name}`}
            </button>
          </div>
        )
      })}
    </div>
  )
}
