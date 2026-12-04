import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * Guard for the core safety rule: the router may observe AWS health but must never be able to control
 * EC2. Any AWS SDK import, EC2 API action name or credential variable in router code fails the build.
 */
const FORBIDDEN = [
  /@aws-sdk/i,
  /aws-sdk/i,
  /StartInstances/i,
  /StopInstances/i,
  /RebootInstances/i,
  /ec2\.[a-z0-9-]+\.amazonaws\.com/i,
  /AWS_ACCESS_KEY_ID/,
  /AWS_SECRET_ACCESS_KEY/,
  /AWS_SESSION_TOKEN/,
]

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    return entry.isDirectory() ? sourceFiles(path) : [path]
  })
}

describe('router safety', () => {
  const root = join(__dirname, '..')
  const files = [
    ...sourceFiles(join(root, 'src')),
    join(root, 'package.json'),
    join(root, 'wrangler.toml'),
  ]

  it.each(files)('%s contains no AWS control code or credentials', (file) => {
    const content = readFileSync(file, 'utf8')
    for (const pattern of FORBIDDEN) {
      expect(content, `${file} matches ${pattern}`).not.toMatch(pattern)
    }
  })
})
