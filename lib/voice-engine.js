const engineBase = () => process.env.VOICE_ENGINE_URL?.replace(/\/+$/, '')
const engineToken = () => process.env.VOICE_ENGINE_TOKEN

export async function voiceEngineFetch(path, init = {}) {
  const base = engineBase()
  const token = engineToken()
  if (!base || !token) {
    return Response.json({ error: 'The self-hosted voice engine is not configured.' }, { status: 503 })
  }

  let url
  try {
    url = new URL(path.replace(/^\/+/, ''), base + '/')
  } catch {
    return Response.json({ error: 'The voice engine URL is invalid.' }, { status: 503 })
  }
  if (url.protocol !== 'https:' && process.env.NODE_ENV === 'production') {
    return Response.json({ error: 'The production voice engine URL must use HTTPS.' }, { status: 503 })
  }

  try {
    return await fetch(url, {
      ...init,
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(120000),
      headers: {
        Authorization: 'Bearer ' + token,
        ...(init.headers || {}),
      },
    })
  } catch {
    return Response.json({ error: 'The self-hosted voice engine is unavailable.' }, { status: 503 })
  }
}

export async function voiceEngineMessage(response, fallback) {
  try {
    const data = await response.json()
    return data.detail || data.error || fallback
  } catch {
    return fallback
  }
}
