/**
 * The frontend knows exactly one API origin: the stable entry point (in production the router at
 * https://api.<domain>). It never knows whether AWS or the free backend is serving.
 */
export class ConfigError extends Error {}

export function resolveApiBaseUrl(raw: string | undefined): string {
  if (!raw || raw.trim() === '') {
    throw new ConfigError('VITE_API_BASE_URL is not set. Copy .env.example to .env.')
  }
  let url: URL
  try {
    url = new URL(raw.trim())
  } catch {
    throw new ConfigError(`VITE_API_BASE_URL is not a valid URL: ${raw}`)
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new ConfigError('VITE_API_BASE_URL must use http or https')
  }
  return `${url.origin}${url.pathname}`.replace(/\/+$/, '')
}

export function getApiBaseUrl(): string {
  return resolveApiBaseUrl(import.meta.env.VITE_API_BASE_URL)
}
