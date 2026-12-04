import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { routes } from './routes'

function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
}

describe('routes', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      // A fresh Response per call: a body can only be read once.
      vi.fn().mockImplementation(
        async () =>
          new Response(
            JSON.stringify({
              status: 'UP',
              service: 'backend',
              servedBy: 'local',
              version: '0.1.0',
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
      ),
    )
  })

  it('renders the landing page with the primary call to action', async () => {
    renderAt('/')

    expect(
      screen.getByRole('heading', {
        level: 1,
        name: 'AI-Powered Resume & Interview Intelligence Platform',
      }),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Analyze My Resume — Free' })).toHaveAttribute(
      'href',
      '/upload',
    )
    expect(await screen.findByText('API online · v0.1.0')).toBeInTheDocument()
  })

  it.each([
    ['/upload', 'Upload your resume'],
    ['/analysis', 'Resume analysis'],
    ['/login', 'Log in'],
    ['/register', 'Create a free account'],
    ['/dashboard', 'Dashboard'],
    ['/jobs', 'Job descriptions'],
    ['/interview', 'Interview practice'],
    ['/does-not-exist', 'Page not found'],
  ])('renders the placeholder for %s', (path, heading) => {
    renderAt(path)
    expect(screen.getByRole('heading', { level: 1, name: heading })).toBeInTheDocument()
  })

  it('shows an unreachable state when the API is down', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    renderAt('/')
    // The health query retries once (≈1 s back-off) before reporting an error.
    expect(await screen.findByText('API unreachable', {}, { timeout: 4000 })).toBeInTheDocument()
  })
})
