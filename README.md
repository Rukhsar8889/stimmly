# stimmly — AI Voice Cloning & TTS SaaS (Approach 1: API-based)

Next.js 15 (App Router) · Tailwind · Supabase (Auth + Postgres) · Stripe · ElevenLabs (proxied server-side; key never reaches the browser).

## 1. Install & configure
```bash
npm install
# .env.local is included with placeholders (also .env.local.example). Fill in every value.
```
1. **Supabase**: create a project → SQL Editor → run `supabase/schema.sql`. Copy URL, anon key and service-role key into `.env.local`. Authentication → URL Configuration: add `http://localhost:3000/auth/callback` and `https://YOUR-DOMAIN/auth/callback`.
2. **ElevenLabs**: create an API key (instant cloning requires a paid ElevenLabs plan).
3. **Stripe**: create 3 recurring monthly Products (Basic $9, Premium $29, Enterprise $99, or your prices); paste the `price_...` IDs. Enable the Customer Portal (Settings → Billing → Customer portal) with plan switching.

## 2. Run locally
```bash
npm run dev                                                   # http://localhost:3000
stripe listen --forward-to localhost:3000/api/stripe/webhook  # copy whsec_... into STRIPE_WEBHOOK_SECRET
```
Test card: `4242 4242 4242 4242`.

## 3. Git + Vercel
```bash
git init
git add .
git commit -m "Initial commit: stimmly SaaS"
git branch -M main
git remote add origin https://github.com/YOUR-USER/stimmly.git
git push -u origin main
npm i -g vercel
vercel login
vercel link
vercel env add NEXT_PUBLIC_SUPABASE_URL production   # repeat for every variable in .env.local
vercel --prod
```
Or: vercel.com → Add New → Project → import the GitHub repo → paste env vars → Deploy. Set `NEXT_PUBLIC_SITE_URL` to your production URL.
Then Stripe → Developers → Webhooks → add `https://YOUR-DOMAIN/api/stripe/webhook` with events `checkout.session.completed`, `invoice.paid`, `customer.subscription.updated`, `customer.subscription.deleted`; set its signing secret as `STRIPE_WEBHOOK_SECRET` in Vercel.

## Re-theming
Edit only `/branding`: `theme.json` (name, tagline, colors, fonts, logo filename), `theme.css` (radius, shadow, global styles), `logo.svg`. Colors/fonts are injected as CSS variables and consumed by Tailwind tokens (`bg-primary`, `text-ink`, `font-heading`).

## Credits
`lib/plans.js` holds allowances (Premium = 100,000 chars ≈ 100 min of speech). `/api/tts` checks the balance, calls ElevenLabs, and on success atomically deducts the exact character count via `consume_credits()` and logs the generation. Failed provider calls cost nothing. Credits reset to the plan allowance on each paid renewal. New users get 1,000 free characters.
