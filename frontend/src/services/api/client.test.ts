import { describe, expect, it, vi } from 'vitest'
import { ApiError, apiRequest } from './client'
import { getHealth } from './health'

function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  })
}

describe('apiRequest', () => {
  it('calls the configured API origin with the /api/v1 prefix', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        jsonResponse({ status: 'UP', service: 'backend', servedBy: 'local', version: '0.1.0' }),
      )
    vi.stubGlobal('fetch', fetchMock)

    const health = await getHealth()

    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.example.test/api/v1/health',
      expect.objectContaining({ headers: expect.objectContaining({ Accept: 'application/json' }) }),
    )
    expect(health.status).toBe('UP')
  })

  it('maps RFC 9457 problem details to ApiError', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          jsonResponse(
            { code: 'RATE_LIMITED', detail: 'Too many requests', requestId: 'req-1' },
            429,
          ),
        ),
    )

    const error = await apiRequest('/anything').catch((e: unknown) => e)

    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({
      status: 429,
      code: 'RATE_LIMITED',
      message: 'Too many requests',
      requestId: 'req-1',
    })
  })

  it('reports network failures without leaking internals', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))

    await expect(apiRequest('/health')).rejects.toMatchObject({ status: 0, code: 'NETWORK_ERROR' })
  })
})
