// chars = monthly character credits. OpenVoice and MeloTTS local model estimates vary by voice and runtime.
export const PLANS = {
  free: { 
    name: 'Free', price: 0, chars: 1000, clone: true, maxVoiceClones: 1, dailyLimit: 200, maxPerRequest: 100, hasApi: false,
    features: [
      '1,000 characters / month (estimated ~1 minute)', 
      '100 chars max per generation',
      '200 chars daily limit',
      'Clone 1 custom voice', 
      'No API / MCP access'
    ] 
  },
  basic: { 
    name: 'Basic', price: 9, chars: 30000, clone: true, maxVoiceClones: 1, dailyLimit: 1000, maxPerRequest: 500, hasApi: false,
    features: [
      '30,000 characters / month (~30 min)', 
      '500 chars max per generation',
      '1,000 chars daily limit',
      'Clone 1 custom voice', 
      'No API / MCP access'
    ] 
  },
  premium: { 
    name: 'Premium', price: 29, chars: 100000, clone: true, maxVoiceClones: 5, dailyLimit: 5000, maxPerRequest: 2500, hasApi: true,
    features: [
      '100,000 characters / month (~100 min)', 
      '2,500 chars max per generation',
      '5,000 chars daily limit',
      'Clone up to 5 custom voices', 
      'Standard API Access'
    ] 
  },
  enterprise: { 
    name: 'Enterprise', price: 99, chars: 500000, clone: true, maxVoiceClones: 20, dailyLimit: null, maxPerRequest: 10000, hasApi: true,
    features: [
      '500,000 characters / month (~8 hours)', 
      '10,000 chars max per generation',
      'Unlimited daily generation',
      'Clone up to 20 custom voices', 
      'Advanced API & MCP Integration'
    ] 
  },
}

export const PAID = ['basic', 'premium', 'enterprise']