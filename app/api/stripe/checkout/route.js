import { NextResponse } from 'next/server'
import { supabaseServer } from '@/lib/supabase-server'
import { admin } from '@/lib/supabase-admin'
import { getStripe, priceFor } from '@/lib/stripe'
export const runtime = 'nodejs'

export async function POST(req) {
  let stripe
  try { stripe = getStripe() } catch { return NextResponse.json({ error: 'Billing is not configured.' }, { status: 503 }) }
  const sb = await supabaseServer()
  const { data: { user } } = await sb.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Sign in required.' }, { status: 401 })
  const { plan } = await req.json().catch(() => ({}))
  const price = priceFor(plan)
  if (!price) return NextResponse.json({ error: 'Unknown plan.' }, { status: 400 })
  const site = process.env.NEXT_PUBLIC_SITE_URL
  const { data: p } = await admin.from('profiles').select('plan,stripe_customer_id').eq('id', user.id).single()

  let customer = p?.stripe_customer_id
  if (!customer) {
    customer = (await stripe.customers.create({ email: user.email, metadata: { user_id: user.id } })).id
    await admin.from('profiles').update({ stripe_customer_id: customer }).eq('id', user.id)
  }
  if (p?.plan && p.plan !== 'free') { // existing subscriber → manage/switch in billing portal
    const portal = await stripe.billingPortal.sessions.create({ customer, return_url: `${site}/dashboard` })
    return NextResponse.json({ url: portal.url })
  }
  const s = await stripe.checkout.sessions.create({
    mode: 'subscription', customer, line_items: [{ price, quantity: 1 }],
    metadata: { user_id: user.id, plan }, subscription_data: { metadata: { user_id: user.id, plan } },
    success_url: `${site}/dashboard?upgraded=1`, cancel_url: `${site}/#pricing`, allow_promotion_codes: true
  })
  return NextResponse.json({ url: s.url })
}
