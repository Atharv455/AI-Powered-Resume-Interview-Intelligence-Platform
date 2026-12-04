import { createRouter, type Env } from './router'

const router = createRouter()

// Cloudflare Worker entry point (module syntax).
export default {
  fetch(request: Request, env: Env): Promise<Response> {
    return router.handle(request, env)
  },
}
