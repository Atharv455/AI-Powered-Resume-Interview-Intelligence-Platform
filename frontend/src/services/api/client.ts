import { ConfigError, getApiBaseUrl } from '../../lib/config'

/** Error shape for every failed API call. `code` follows docs/API_SPEC.md §1.2. */
export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly requestId?: string

  constructor(status: number, code: string, message: string, requestId?: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.requestId = requestId
  }
}

export interface ApiRequestOptions extends Omit<RequestInit, 'signal'> {
  timeoutMs?: number
}

const API_PREFIX = '/api/v1'
const DEFAULT_TIMEOUT_MS = 15_000

/** The single place that performs HTTP calls. Components use the typed functions in this folder. */
export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const { timeoutMs = DEFAULT_TIMEOUT_MS, headers, ...init } = options

  let baseUrl: string
  try {
    baseUrl = getApiBaseUrl()
  } catch (error) {
    const message = error instanceof ConfigError ? error.message : 'API is not configured'
    throw new ApiError(0, 'CONFIG_ERROR', message)
  }

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  let response: Response
  try {
    response = await fetch(`${baseUrl}${API_PREFIX}${path}`, {
      ...init,
      headers: { Accept: 'application/json', ...headers },
      signal: controller.signal,
    })
  } catch {
    // Covers DNS failures, CORS rejections, offline, cold-start timeouts.
    throw new ApiError(0, 'NETWORK_ERROR', 'The server could not be reached.')
  } finally {
    clearTimeout(timer)
  }

  const body: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    throw toApiError(response, body)
  }
  return body as T
}

function toApiError(response: Response, body: unknown): ApiError {
  const problem = (body ?? {}) as { code?: unknown; detail?: unknown; requestId?: unknown }
  const requestId =
    typeof problem.requestId === 'string'
      ? problem.requestId
      : (response.headers.get('X-Request-Id') ?? undefined)
  return new ApiError(
    response.status,
    typeof problem.code === 'string' ? problem.code : `HTTP_${response.status}`,
    typeof problem.detail === 'string' ? problem.detail : 'The request failed.',
    requestId,
  )
}
