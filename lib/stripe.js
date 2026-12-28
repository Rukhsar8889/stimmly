import Stripe from 'stripe'

let cached
export function getStripe() {
  const key = process.env.STRIPE_SECRET_KEY
  if (!key) throw new Error('Stripe billing is not configured.')
  cached ||= new Stripe(key)
  return cached
}
export const priceFor = plan => ({
  basic: process.env.STRIPE_PRICE_BASIC,
  premium: process.env.STRIPE_PRICE_PREMIUM,
  enterprise: process.env.STRIPE_PRICE_ENTERPRISE,
})[plan]
export const planForPrice = id => ['basic', 'premium', 'enterprise'].find(plan => priceFor(plan) === id)
