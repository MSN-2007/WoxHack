export const API_BASE = (
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000'
).replace(/\/$/, '')

async function post(path, body) {
  let response
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
  } catch {
    throw new Error(
      `Cannot reach the backend at ${API_BASE}. Make sure it is running and allows CORS from this origin.`,
    )
  }

  const raw = await response.text()
  let data = null
  if (raw) {
    try {
      data = JSON.parse(raw)
    } catch {
      data = null
    }
  }

  if (!response.ok) {
    let message = ''
    const detail = data?.detail
    if (typeof detail === 'string') {
      message = detail
    } else if (Array.isArray(detail)) {
      message = detail
        .map((item) => item?.msg || JSON.stringify(item))
        .join('; ')
    } else if (detail && typeof detail === 'object') {
      message = JSON.stringify(detail)
    } else if (typeof data?.message === 'string') {
      message = data.message
    }
    throw new Error(message || `Request failed with status ${response.status}.`)
  }

  if (!data || typeof data !== 'object') {
    throw new Error('Backend returned an invalid JSON response.')
  }
  return data
}

export function startWarRoom(payload) {
  return post('/api/war-room/start', payload)
}

export function runAdversarialQA(payload) {
  return post('/api/qa/run', payload)
}

export function retestBug(payload) {
  return post('/api/qa/retest', payload)
}

export function resolveAssetUrl(path) {
  if (!path) return ''
  if (/^(https?:|data:|blob:)/i.test(path)) return path
  return `${API_BASE}${path.startsWith('/') ? '' : '/'}${path}`
}
