# Stimmly

Stimmly is an open-source-first text-to-speech studio using a self-hosted OpenVoice V2 and MeloTTS service. The web app uses Next.js, Supabase Auth/Postgres, and optional Stripe billing. It does not call ElevenLabs.

## Features in this branch

- Account sign-in and per-account usage credits.
- U.S. English preset speech synthesis through a separate model service.
- Consent-gated voice cloning for one sample, with server-side ownership checks.
- WAV downloads, recent generation history, and user voice deletion.
- Monthly and daily character limits checked on the server; credit deduction and history insertion happen in one database function.
- Optional Stripe checkout. Plan changes are never written directly from the browser.
- The engine service is separate from Vercel functions and stores user samples/embeddings in a persistent volume.

## Run locally

Requirements: Node.js 20.9 or newer, Docker, a Supabase project, and OpenVoice V2 checkpoints.

1. Copy `.env.local.example` to `.env.local`. Set the Supabase URL/keys and a long random `VOICE_ENGINE_TOKEN`.
2. Apply `supabase/schema.sql` to the Supabase project. For an existing installation, apply migrations in `supabase/migrations` in order.
3. Download the official OpenVoice V2 checkpoint archive following the OpenVoice upstream instructions. Extract it to `voice-engine/checkpoints_v2`; do not commit weights.
4. Build and start the model service:
   ```sh
   docker build -t stimmly-voice-engine -f voice-engine/Dockerfile .
   docker run --rm -p 8000:8000 \
     -e VOICE_ENGINE_TOKEN="$VOICE_ENGINE_TOKEN" \
     -v "$PWD/voice-engine/checkpoints_v2:/app/checkpoints_v2:ro" \
     -v stimmly-voice-data:/var/lib/stimmly-voice/voices \
     stimmly-voice-engine
   ```
5. Set `VOICE_ENGINE_URL=http://localhost:8000` with the same private token, then install and run the Next.js app:
   ```sh
   npm ci
   npm run dev
   ```

The browser can upload a sample of up to 4 MB through the Next.js route. Speech generation needs a running engine and downloaded checkpoints. CPU mode can be slow. Open-source software and weights do not make hosting, storage, or GPU compute free.

## Production setup

- Deploy Next.js to Vercel and the model API to a persistent Docker host. Do not run OpenVoice in a serverless function.
- Set `VOICE_ENGINE_URL` to the HTTPS engine URL and keep `VOICE_ENGINE_TOKEN` server-side in both environments.
- Configure Supabase Auth redirect URLs and apply the schema/migrations.
- Configure Stripe secret, webhook secret, and all three recurring price IDs only if enabling paid billing. Configure the webhook for checkout completion, invoice paid, subscription update, and subscription deletion events.
- Keep the engine's `VOICE_DATA_DIR` persistent and encrypted at rest. Define deletion, backup, abuse response, and retention policy before accepting customer samples.

## Voice model and privacy notes

Upstream OpenVoice and MeloTTS projects are MIT licensed. Verify the licenses and terms for the exact checkpoints and any voice data you deploy. The app requires the user to confirm they own a voice or have permission. It records the confirmation time and includes account-owned voice deletion. Users must not clone voices without permission.

## Known validation limits

This branch has not completed a Next.js build, container build, model inference QA, or connected Supabase/Stripe flow in this environment. Supabase for this project was found inactive, and checkpoints and a persistent inference host are not present here. GitHub Actions checks the web build and Python syntax; it cannot verify model quality or remote services.
