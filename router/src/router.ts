/**
 * API router (docs/DECISIONS.md ADR-018).
 *
 * Sends /api/* traffic to the AWS backend when its readiness check passes, otherwise to the free backend.
 *
 * SAFETY PROPERTY: this code holds no cloud credentials and makes no cloud-provider API calls. It can only
 * OBSERVE the AWS backend over HTTPS. It cannot start, stop or otherwise control EC2 — that is done only by
 * a person running scripts/aws-demo-up. tests/no-aws-control.test.ts enforces this.
 *
 * Phase 1 scope: health-checked selection with a TTL cache, origin header, fail-over for idempotent requests.
 * Hysteresis and drain handling are added in Phase 18.
 */

export interface Env {
  /** Optional: when unset, all traffic goes to the free backend. */
  AWS_BACKEND_URL?: string
  FREE_BACKEND_URL?: string
  /** Sent as X-Origin-Auth so origins can reject traffic that bypasses the router. */
  ORIGIN_SHARED_SECRET?: string
  HEALTH_TTL_SECONDS?: string
  HEALTH_TIMEOUT_MS?: string
}

export type Target = 'aws' | 'free'

interface Deps {
  fetch: typeof fetch
  now: () => number
}

const READINESS_PATH = '/api/v1/health/ready'
const DEFAULT_TTL_SECONDS = 30
const DEFAULT_TIMEOUT_MS = 1500
const IDEMPOTENT = new Set(['GET', 'HEAD', 'OPTIONS'])

export function createRouter(deps: Deps = { fetch: (...args) => fetch(...args), now: Date.now }) {
  // Per-isolate cache. Each Cloudflare isolate probes independently; that is acceptable at this scale.
  let awsHealth: { healthy: boolean; checkedAt: number } | null = null

  async function isAwsHealthy(awsUrl: string, env: Env): Promise<boolean> {
    const ttlMs = positiveInt(env.HEALTH_TTL_SECONDS, DEFAULT_TTL_SECONDS) * 1000
    if (awsHealth && deps.now() - awsHealth.checkedAt < ttlMs) {
      return awsHealth.healthy
    }
    let healthy = false
    try {
      const response = await deps.fetch(`${awsUrl}${READINESS_PATH}`, {
        method: 'GET',
        headers: originHeaders(env),
        signal: AbortSignal.timeout(positiveInt(env.HEALTH_TIMEOUT_MS, DEFAULT_TIMEOUT_MS)),
      })
      healthy = response.status === 200
    } catch {
      healthy = false // stopped instance, DNS failure, TLS error or timeout
    }
    awsHealth = { healthy, checkedAt: deps.now() }
    return healthy
  }

  function markAwsDown() {
    awsHealth = { healthy: false, checkedAt: deps.now() }
  }

  async function forward(request: Request, origin: string, env: Env, target: Target) {
    const incoming = new URL(request.url)
    const headers = new Headers(request.headers)
    headers.delete('X-Origin-Auth') // never trust a client-supplied value
    for (const [key, value] of Object.entries(originHeaders(env))) headers.set(key, value)

    const upstream = await deps.fetch(`${origin}${incoming.pathname}${incoming.search}`, {
      method: request.method,
      headers,
      body: request.body,
      redirect: 'manual',
    })
    const response = new Response(upstream.body, upstream)
    response.headers.set('X-Served-By', target)
    return response
  }

  async function handle(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url)
    if (!pathname.startsWith('/api/')) {
      return problem(404, 'NOT_FOUND', 'Not found.')
    }

    const free = validOrigin(env.FREE_BACKEND_URL)
    const aws = validOrigin(env.AWS_BACKEND_URL)
    if (!free) {
      return problem(500, 'ROUTER_MISCONFIGURED', 'The service is misconfigured.')
    }

    if (aws && (await isAwsHealthy(aws, env))) {
      // Clone before the body is consumed so an idempotent request can be replayed on the free backend.
      const replay = IDEMPOTENT.has(request.method) ? request.clone() : null
      try {
        return await forward(request, aws, env, 'aws')
      } catch {
        markAwsDown()
        if (!replay) {
          return problem(
            502,
            'UPSTREAM_UNAVAILABLE',
            'The request could not be completed. Please retry.',
          )
        }
        request = replay
      }
    }

    try {
      return await forward(request, free, env, 'free')
    } catch {
      return problem(503, 'ALL_ORIGINS_DOWN', 'The service is offline right now.')
    }
  }

  return { handle }
}

function originHeaders(env: Env): Record<string, string> {
  return env.ORIGIN_SHARED_SECRET ? { 'X-Origin-Auth': env.ORIGIN_SHARED_SECRET } : {}
}

/** Only absolute http(s) origins from configuration are accepted — never a URL derived from the request. */
function validOrigin(value: string | undefined): string | null {
  if (!value) return null
  try {
    const url = new URL(value)
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
    return url.origin
  } catch {
    return null
  }
}

function positiveInt(value: string | undefined, fallback: number): number {
  const parsed = Number.parseInt(value ?? '', 10)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback
}

function problem(status: number, code: string, detail: string): Response {
  return new Response(JSON.stringify({ status, code, detail }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })
}
