import { test, expect } from 'vitest'
import { combined, discover, workspace, type Tree } from './workspace'
import { actions, metrics, markdown, scan, type Files } from './engine'
import { oversized } from './npmLock'

const tree: Tree = {
  async folders() {
    return ['web', 'api', 'experimental', 'node_modules', '.git', '..']
  },
  async member() {
    return { 'package.json': '{}' }
  },
}
const env = {
  '.env.example': 'API_KEY=\nMETRICS_TOKEN=',
  '.env': 'API_KEY=fixture-private',
  '.gitignore': '.env',
}
const config = { '.repopilot.json': '{"optionalEnv":["METRICS_TOKEN"]}' }
const manifest = {
  'package.json': '{"packageManager":"npm@11.0.0","workspaces":["apps/*"]}',
  'README.md': '',
  node_modules: '',
}
test('discovers literal package paths and direct children once', async () => {
  const found = await discover(
    { 'package.json': '{"workspaces":{"packages":["apps/*","apps/api","!apps/experimental"]}}' },
    tree,
  )
  expect([...found.keys()]).toEqual(['apps/api', 'apps/web'])
})
test('pnpm declarations take priority and respect exclusions', async () => {
  const found = await discover(
    { ...manifest, 'pnpm-workspace.yaml': "packages:\n - 'libs/*'\n - '!libs/experimental'" },
    tree,
  )
  expect([...found.keys()]).toEqual(['libs/api', 'libs/web'])
})
test('rejects unsafe, ambiguous or unbounded paths before any reads', async () => {
  let reads = 0
  const deny = {
    async folders() {
      reads++
      return []
    },
    async member() {
      reads++
      return undefined
    },
  }
  for (const rule of [
    '../outside',
    'apps/../tools',
    '/absolute',
    'src/**',
    'apps/*/nested',
    'node_modules/*',
    'C:\\tmp',
    'packages/{a,b}',
  ]) {
    await expect(
      discover({ 'package.json': JSON.stringify({ workspaces: ['apps/*', rule] }) }, deny),
    ).rejects.toThrow('Unsupported workspace')
  }
  expect(reads).toBe(0)
})
test('workspace size cap does not silently truncate results', async () => {
  await expect(
    discover(manifest, {
      ...tree,
      async folders() {
        return Array.from({ length: 51 }, (_, i) => 'lib' + i)
      },
    }),
  ).rejects.toThrow('50 packages')
})
test('per-directory optional names never suppress a different package or expose values', () => {
  const r = workspace(
    'test',
    { ...manifest, ...env, ...config },
    new Map([['apps/api', { 'package.json': '{}', ...env }]]),
  )
  expect(r.checks.find((c) => c.id === 'env')?.status).toBe('Passed')
  expect(r.members![0].checks.find((c) => c.id === 'env')?.missing).toEqual(['METRICS_TOKEN'])
  expect(markdown(r)).toContain('apps/api')
  expect(JSON.stringify(r) + markdown(r)).not.toContain('fixture-private')
  expect(metrics(combined(r)).failed).toBe(1)
})
test('invalid config fails closed and does not echo its contents', () => {
  for (const bad of [
    'oops',
    'null',
    '{"other":true}',
    '{"optionalEnv":["not_present"]}',
    '{"optionalEnv":["API_KEY","API_KEY"]}',
  ]) {
    const r = scan('test', { ...env, '.repopilot.json': bad })
    expect(actions(r).map((c) => c.id)).toEqual(['config', 'env', 'docs'])
    expect(JSON.stringify(r)).not.toContain('not_present')
  }
})
test('shared lock, tools and install checks stay at the root', () => {
  const f = {
    ...manifest,
    'package-lock.json': JSON.stringify({ packages: { '': {}, 'apps/api': {} } }),
  }
  const r = workspace(
    'mono',
    f,
    new Map([['apps/api', { 'package.json': '{"scripts":{"dev":"vite"}}' }]]),
    () => ({ node: '22.14.0', git: '2.43' }),
  )
  expect(actions(combined(r))).toHaveLength(0)
  expect(r.members![0].checks.map((c) => c.id)).toEqual(['manifest', 'sync'])
  expect(r.members![0].start).toEqual('npm run dev')
})
test('mismatched workspaces block npm ci without leaking dependency specifiers', () => {
  const f = {
    'package.json': '{"dependencies":{"a":"1"}}',
    'package-lock.json': JSON.stringify({
      packages: {
        '': { dependencies: { a: '1' } },
        'apps/api': { dependencies: { a: 'do-not-show' } },
      },
    }),
  }
  const r = workspace(
    'mono',
    f,
    new Map([['apps/api', { 'package.json': '{"dependencies":{"a":"2"}}' }]]),
  )
  expect(r.checks.find((c) => c.id === 'deps')?.command).toBeUndefined()
  expect(r.members![0].checks.find((c) => c.id === 'sync')?.status).toBe('Failed')
  expect(JSON.stringify(r)).not.toContain('do-not-show')
  expect(metrics(combined(r)).failed).toBe(1)
})
test('distinguishes malformed, older and oversized lockfiles', () => {
  for (const [lock, status] of [
    ['{', 'Failed'],
    ['{"lockfileVersion":1}', 'Warning'],
    [oversized, 'Warning'],
    ['{"packages":{}}', 'Failed'],
  ]) {
    const report = workspace('x', { ...manifest, 'package-lock.json': lock }, new Map())
    expect(report.checks.find((c) => c.id === 'lock')?.status).toBe(status)
  }
})

test('accepts a leading BOM in settings without accepting malformed JSON', () => {
  const checks = (text: string) =>
    scan('x', { 'package.json': '{}', '.repopilot.json': text }).checks
  const valid = '{"optionalEnv":[]}'
  expect(checks('\uFEFF' + valid)).toEqual(checks(valid))
  expect(checks('\uFEFF{')).toContainEqual(expect.objectContaining({ id: 'config', status: 'Failed' }))
})

test('withholds root install commands for invalid members and manager conflicts', () => {
  const lock = '{"lockfileVersion":3,"packages":{"":{},"apps/api":{}}}'
  const commands = (member: string, locked: boolean) => {
    const files: Files = { 'package.json': manifest['package.json'] }
    if (locked) files['package-lock.json'] = lock
    const report = workspace('root', files, new Map([['apps/api', { 'package.json': member }]]))
    return report.checks.filter((c) => ['lock', 'deps'].includes(c.id)).map((c) => c.command)
  }
  for (const locked of [true, false]) {
    for (const member of ['{', '{"packageManager":"pnpm@9.0.0"}'])
      expect(commands(member, locked)).toEqual([undefined, undefined])
    expect(commands('{}', locked)).toContain(locked ? 'npm ci' : 'npm install')
  }
})
