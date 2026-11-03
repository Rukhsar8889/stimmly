// chars = monthly character credits. ElevenLabs ≈ 1,000 chars/min of speech → Premium 100k ≈ 100 min (>= 1 hour).
export const PLANS = {
  free:       { name: 'Free',       price: 0,  chars: 1000,   clone: false },
  basic:      { name: 'Basic',      price: 9,  chars: 30000,  clone: false, features: ['30,000 characters / month (~30 min)', 'Standard preset voices', 'MP3 downloads'] },
  premium:    { name: 'Premium',    price: 29, chars: 100000, clone: true,  features: ['100,000 characters / month (~100 min)', 'Instant voice cloning', 'Priority generation', 'MP3 downloads'] },
  enterprise: { name: 'Enterprise', price: 99, chars: 500000, clone: true,  features: ['500,000 characters / month (~8 hours)', 'Instant voice cloning', 'Team seats & API access', 'Dedicated support'] }
}
export const PAID = ['basic', 'premium', 'enterprise']
