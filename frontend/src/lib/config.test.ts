import { describe, expect, it } from 'vitest'
import { ConfigError, resolveApiBaseUrl } from './config'

describe('resolveApiBaseUrl', () => {
  it('normalises trailing slashes', () => {
    expect(resolveApiBaseUrl('https://api.example.com/')).toBe('https://api.example.com')
    expect(resolveApiBaseUrl(' http://localhost:8080 ')).toBe('http://localhost:8080')
  })

  it('rejects missing, invalid and non-http values', () => {
    expect(() => resolveApiBaseUrl(undefined)).toThrow(ConfigError)
    expect(() => resolveApiBaseUrl('')).toThrow(ConfigError)
    expect(() => resolveApiBaseUrl('not a url')).toThrow(ConfigError)
    expect(() => resolveApiBaseUrl('javascript:alert(1)')).toThrow(ConfigError)
  })
})
