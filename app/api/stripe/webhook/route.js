import { NextResponse } from 'next/server'
import { getStripe, planForPrice } from '@/lib/stripe'
import { admin } from '@/lib/supabase-admin'
import { PLANS } from '@/lib/plans'
export const runtime = 'nodejs'

export async function POST(req) {
  let stripe
  try { stripe = getStripe() } catch { return NextResponse.json({ error: 'Billing is not configured.' }, { status: 503 }) }
  const body = await req.text()
  let ev
  try { ev = stripe.webhooks.constructEvent(body, req.headers.get('stripe-signature'), process.env.STRIPE_WEBHOOK_SECRET) }
  catch { return NextResponse.json({ error: 'Invalid signature' }, { status: 400 }) }
  const o = ev.data.object

  if (ev.type === 'checkout.session.completed' && o.mode === 'subscription') {
    const { user_id, plan } = o.metadata || {}
    if (user_id && PLANS[plan]) await admin.from('profiles').update({ plan, credits: PLANS[plan].chars, stripe_customer_id: o.customer }).eq('id', user_id)
  }
  if (ev.type === 'invoice.paid' && o.billing_reason === 'subscription_cycle') { // monthly renewal top-up
    const { data: p } = await admin.from('profiles').select('plan').eq('stripe_customer_id', o.customer).maybeSingle()
    if (p && PLANS[p.plan]) await admin.from('profiles').update({ credits: PLANS[p.plan].chars }).eq('stripe_customer_id', o.customer)
  }
  if (ev.type === 'customer.subscription.updated') { // plan switched in billing portal
    const plan = planForPrice(o.items?.data?.[0]?.price?.id)
    const { data: p } = await admin.from('profiles').select('plan').eq('stripe_customer_id', o.customer).maybeSingle()
    if (plan && p && p.plan !== plan && ['active', 'trialing'].includes(o.status))
      await admin.from('profiles').update({ plan, credits: PLANS[plan].chars }).eq('stripe_customer_id', o.customer)
  }
  if (ev.type === 'customer.subscription.deleted') await admin.from('profiles').update({ plan: 'free' }).eq('stripe_customer_id', o.customer)
  return NextResponse.json({ received: true })
}
