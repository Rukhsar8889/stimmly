import Stripe from 'stripe'
export const stripe = new Stripe(process.env.STRIPE_SECRET_KEY)
export const priceFor = plan => ({ basic: process.env.STRIPE_PRICE_BASIC, premium: process.env.STRIPE_PRICE_PREMIUM, enterprise: process.env.STRIPE_PRICE_ENTERPRISE })[plan]
export const planForPrice = id => ['basic', 'premium', 'enterprise'].find(p => priceFor(p) === id)
