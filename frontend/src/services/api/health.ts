import { apiRequest } from './client'

export interface HealthResponse {
  status: 'UP'
  service: string
  /** Which environment answered: local | free | aws. Informational only — the UI never branches on it. */
  servedBy: string
  version: string
}

export function getHealth(): Promise<HealthResponse> {
  return apiRequest<HealthResponse>('/health', { timeoutMs: 10_000 })
}
