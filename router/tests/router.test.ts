import { describe, expect, it, vi } from 'vitest'
import { createRouter, type Env } from '../src/router'

const AWS = 'https://aws-origin.example.test'
const FREE = 'https://free-origin.example.test'
const env: Env = {
  AWS_BACKEND_URL: AWS,
  FREE_BACKEND_URL: FREE,
  ORIGIN_SHARED_SECRET: 'origin-secret',
}

type Upstream = (url: string, init?: RequestInit) => Response | Promise<Response>

function setup(upstream: Upstream, start = 0) {
  let now = start
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) =>
    upstream(String(input), init),
  )
  const router = createRouter({ fetch: fetchMock as unknown as typeof fetch, now: () => now })
  return { router, fetchMock, advance: (ms: number) => (now += ms) }
}

const ok = (body = 'ok') => new Response(body, { status: 200 })
const req = (path: string, init?: RequestInit) =>
  new Request(`https://api.example.test${path}`, init)
const calledUrls = (fetchMock: ReturnType<typeof vi.fn>) =>
  fetchMock.mock.calls.map((c) => String(c[0]))

describe('router', () => {
  it('routes to AWS when its readiness check passes, adding the origin header', async () => {
    const { router, fetchMock } = setup(() => ok())

    const response = await router.handle(req('/api/v1/health?x=1'), env)

    expect(response.headers.get('X-Served-By')).toBe('aws')
    expect(calledUrls(fetchMock)).toEqual([
      `${AWS}/api/v1/health/ready`,
      `${AWS}/api/v1/health?x=1`,
    ])
    const forwarded = fetchMock.mock.calls[1][1] as RequestInit
    expect(new Headers(forwarded.headers).get('X-Origin-Auth')).toBe('origin-secret')
  })

  it('falls back to the free backend when AWS readiness is not 200', async () => {
    const { router, fetchMock } = setup((url) =>
      url.startsWith(AWS) ? new Response('down', { status: 503 }) : ok(),
    )

    const response = await router.handle(req('/api/v1/health'), env)

    expect(response.headers.get('X-Served-By')).toBe('free')
    expect(calledUrls(fetchMock).at(-1)).toBe(`${FREE}/api/v1/health`)
  })

  it('falls back to the free backend when AWS is unreachable (stopped EC2)', async () => {
    const { router } = setup((url) => {
      if (url.startsWith(AWS)) throw new TypeError('connect ECONNREFUSED')
      return ok()
    })

    const response = await router.handle(req('/api/v1/health'), env)

    expect(response.headers.get('X-Served-By')).toBe('free')
  })

  it('uses only the free backend when no AWS backend is configured', async () => {
    const { router, fetchMock } = setup(() => ok())

    const response = await router.handle(req('/api/v1/health'), { FREE_BACKEND_URL: FREE })

    expect(response.headers.get('X-Served-By')).toBe('free')
    expect(calledUrls(fetchMock)).toEqual([`${FREE}/api/v1/health`])
  })

  it('caches the AWS health result for the TTL, then probes again', async () => {
    const { router, fetchMock, advance } = setup(() => ok())
    const probes = () =>
      calledUrls(fetchMock).filter((u) => u.endsWith('/api/v1/health/ready')).length

    await router.handle(req('/api/v1/a'), env)
    await router.handle(req('/api/v1/b'), env)
    expect(probes()).toBe(1)

    advance(31_000)
    await router.handle(req('/api/v1/c'), env)
    expect(probes()).toBe(2)
  })

  it('replays an idempotent request on the free backend if AWS fails mid-request', async () => {
    let awsCalls = 0
    const { router } = setup((url) => {
      if (url.startsWith(AWS)) {
        awsCalls += 1
        if (awsCalls === 1) return ok() // readiness passes...
        throw new TypeError('connection reset') // ...then the instance stops
      }
      return ok('from-free')
    })

    const response = await router.handle(req('/api/v1/dashboard'), env)

    expect(response.headers.get('X-Served-By')).toBe('free')
    expect(await response.text()).toBe('from-free')
  })

  it('does not replay a non-idempotent request', async () => {
    let awsCalls = 0
    const { router, fetchMock } = setup((url) => {
      if (url.startsWith(AWS) && ++awsCalls > 1) throw new TypeError('connection reset')
      return ok()
    })

    const response = await router.handle(req('/api/v1/things', { method: 'POST', body: '{}' }), env)

    expect(response.status).toBe(502)
    expect(calledUrls(fetchMock).some((u) => u.startsWith(FREE))).toBe(false)
  })

  it('returns 503 when both backends are down', async () => {
    const { router } = setup(() => {
      throw new TypeError('down')
    })

    const response = await router.handle(req('/api/v1/health'), env)

    expect(response.status).toBe(503)
    expect(await response.json()).toMatchObject({ code: 'ALL_ORIGINS_DOWN' })
  })

  it('only proxies /api/* paths', async () => {
    const { router, fetchMock } = setup(() => ok())

    expect((await router.handle(req('/internal/drain'), env)).status).toBe(404)
    expect((await router.handle(req('/'), env)).status).toBe(404)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('overwrites a client-supplied X-Origin-Auth header', async () => {
    const { router, fetchMock } = setup(() => ok())

    await router.handle(req('/api/v1/health', { headers: { 'X-Origin-Auth': 'forged' } }), {
      FREE_BACKEND_URL: FREE,
    })

    const forwarded = fetchMock.mock.calls[0][1] as RequestInit
    expect(new Headers(forwarded.headers).get('X-Origin-Auth')).toBeNull()
  })

  it('reports misconfiguration instead of guessing a backend', async () => {
    const { router, fetchMock } = setup(() => ok())

    const response = await router.handle(req('/api/v1/health'), { AWS_BACKEND_URL: AWS })

    expect(response.status).toBe(500)
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
