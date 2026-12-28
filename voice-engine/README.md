# Stimmly self-hosted voice engine

This service replaces the hosted ElevenLabs API path with OpenVoice V2 and MeloTTS. Their upstream projects publish MIT licenses. Keep upstream notices and review the licenses for each model checkpoint and voice dataset you actually deploy.

## Runtime

The model service is a separate Python process. It is not hosted inside a Vercel function. CPU mode is available for development but can be slow. A GPU or a persistent server is recommended for interactive production workloads. Open-source model weights do not make compute or storage free.

The service requires these OpenVoice V2 files in the mounted checkpoints_v2 directory:

- converter/config.json
- converter/checkpoint.pth
- base_speakers/ses/en-us.pth and the other U.S. English speaker embeddings you want to expose

Obtain the official OpenVoice V2 checkpoint archive from the upstream OpenVoice README and extract it without committing model weights to Git.

## Build and run locally

From the repository root:

1. Download and extract the official OpenVoice V2 checkpoints to voice-engine/checkpoints_v2.
2. Set VOICE_ENGINE_TOKEN to a long random secret in your local environment.
3. Build and start the service:

    docker build -t stimmly-voice-engine -f voice-engine/Dockerfile .
    docker run --rm -p 8000:8000 \
      -e VOICE_ENGINE_TOKEN="$VOICE_ENGINE_TOKEN" \
      -v "$PWD/voice-engine/checkpoints_v2:/app/checkpoints_v2:ro" \
      -v stimmly-voice-data:/var/lib/stimmly-voice/voices \
      stimmly-voice-engine

Configure the Next.js app with VOICE_ENGINE_URL=http://localhost:8000 and the same VOICE_ENGINE_TOKEN. Keep the token server-side. Never expose it as a NEXT_PUBLIC_ variable.

## API

- GET /health reports readiness after the model and checkpoints load.
- GET /v1/voices returns available U.S. English base voices.
- POST /v1/voices/clone accepts multipart user_id, name, consent=true, and exactly one WAV, MP3, M4A, FLAC, OGG, or WebM sample under 10 MB. The web app limits uploads to 4 MB for compatibility with serverless request limits.
- POST /v1/tts accepts JSON user_id, voice_id, text, and optional speed.
- DELETE /v1/voices/{voice_id}?user_id=... deletes a user's stored voice sample and embedding.

Every API request except /health requires Authorization: Bearer <VOICE_ENGINE_TOKEN>. The Next.js service must also check Supabase user ownership before calling the engine.

Voice samples and embeddings are saved in the persistent VOICE_DATA_DIR volume. Back up and delete this volume according to the product's retention policy. The app enforces an explicit consent checkbox, stores its confirmation time, and offers account-owned voice deletion. Production still needs a clear privacy notice, abuse handling, and a retention period.

## Current limitations

- The first implementation targets U.S. English and one reference file per voice. WebM recordings are normalized through FFmpeg before embedding extraction.
- Voice cloning is available only for audio the user owns or has explicit permission to use.
- Model output quality and latency need evaluation on the deployment hardware before setting public plans.
- This service has not yet been built or run in the repository's CI environment.
