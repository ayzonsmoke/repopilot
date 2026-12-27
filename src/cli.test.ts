import { test, expect, afterAll } from 'vitest'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, symlinkSync, rmSync, readFileSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { createServer } from 'node:net'
const dir = mkdtempSync(resolve('.test-'))
const root = resolve(dir, 'test-folder')
mkdirSync(root)
const run = (...args: string[]) =>
  spawnSync(process.execPath, ['--import', 'tsx', 'src/cli.ts', 'check', root, ...args], {
    encoding: 'utf8',
  })
afterAll(() => rmSync(dir, { recursive: true, force: true }))
test('CLI uses distinct exit codes and writes new reports only', () => {
  expect(run().status).toBe(2)
  writeFileSync(resolve(root, 'requirements.txt'), '')
  expect(run('--strict').status).toBe(1)
  writeFileSync(resolve(root, 'README.md'), '')
  const md = resolve(dir, 'setup.md')
  const result = run('--json', '--markdown', md)
  expect(result.status).toBe(0)
  expect(JSON.parse(result.stdout).name).toBe('test-folder')
  expect(readFileSync(md, 'utf8')).toContain('Setup plan')
  expect(run('--markdown', md).status).toBe(2)
}, 15000)
test('CLI ignores symlinks and never runs scripts', () => {
  writeFileSync(
    resolve(root, 'package.json'),
    JSON.stringify({ scripts: { start: 'echo never-execute-this' } }),
  )
  writeFileSync(resolve(dir, 'outside'), 'UNREADABLE_KEY=')
  symlinkSync(resolve(dir, 'outside'), resolve(root, '.env.example'))
  const out = run('--json')
  expect(out.status).toBe(0)
  expect(out.stdout).not.toContain('never-execute-this')
  expect(out.stdout).not.toContain('UNREADABLE_KEY')
})
test('CLI detects a real occupied local port', async () => {
  const server = createServer()
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok))
  try {
    const address = server.address()
    if (!address || typeof address === 'string') throw Error()
    writeFileSync(resolve(root, '.env'), 'PORT=' + address.port)
    const out = run('--json')
    expect(out.status).toBe(1)
    expect(out.stdout).toContain('Configured port unavailable')
  } finally {
    server.close()
  }
})
test('workspace exit reflects member failures and skips symlink ancestors', () => {
  const folder = resolve(dir, 'mono')
  const child = resolve(folder, 'apps/api')
  mkdirSync(child, { recursive: true })
  writeFileSync(resolve(folder, 'package.json'), '{"workspaces":["apps/*","external/apps/api"]}')
  writeFileSync(resolve(child, 'package.json'), '{}')
  writeFileSync(resolve(child, '.env.example'), 'TOKEN=')
  symlinkSync(folder, resolve(folder, 'external'), 'dir')
  const command = (...args: string[]) =>
    spawnSync(
      process.execPath,
      ['--import', 'tsx', 'src/cli.ts', 'check', folder, '--json', ...args],
      { encoding: 'utf8' },
    )
  expect(command().status).toBe(0)
  const result = command('--workspace')
  expect(result.status).toBe(1)
  const members = JSON.parse(result.stdout).members
  expect(members).toHaveLength(1)
  expect(members[0].name).toBe('apps/api')
})
