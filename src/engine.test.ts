import { test, expect } from 'vitest'
import {
  actions,
  example,
  scan,
  metrics,
  markdown,
  projectPort,
  type Files,
  type Machine,
} from './engine'

const machine = { node: '22.13.1', git: '2.44.1', python: '3.12.1' }
function check(id: string, files: Files, host: Machine | undefined = machine) {
  const result = scan('sample', files, host).checks.find((c) => c.id === id)
  expect(result).toBeDefined()
  return result!
}
test('demo findings are produced by the same rules', () => {
  const r = example()
  expect(metrics(r)).toEqual({ score: 75, passed: 9, failed: 2, warnings: 1, total: 12 })
  expect(actions(r).map((c) => c.id)).toEqual(['env', 'port', 'docker'])
})
test('unknown runtimes never count as passing', () => {
  const r = scan('test', {
    'package.json': '{}',
    Dockerfile: '',
    'requirements.txt': '',
    'README.md': '',
  })
  expect(r.checks.filter((c) => c.status === 'Skipped').map((c) => c.id)).toEqual([
    'node',
    'docker',
    'python',
  ])
  expect(metrics(r).total).toEqual(3)
})
test('checks every Node range', () => {
  const f = { 'package.json': '{"engines":{"node":"^22 || ^24"}}', '.nvmrc': 'v22.13.1 # pinned' }
  expect(check('node', f).status).toBe('Passed')
  expect(check('node', { ...f, '.node-version': '20' }).status).toBe('Failed')
  expect(check('node', { '.nvmrc': 'lts/*' }).status).toBe('Warning')
})
test('invalid manifest gives a finding without quoting source', () => {
  const r = scan('x', { 'package.json': '{ "secret":"sensitive" ' })
  expect(JSON.stringify(r)).not.toContain('sensitive')
  expect(actions(r)[0].id).toBe('manifest')
})
test('respects Python constraints and handles invalid TOML', () => {
  const f = { 'pyproject.toml': '[project]\nrequires-python=">=3.10,<3.13"' }
  expect(check('python', f).status).toBe('Passed')
  expect(check('python', f, { ...machine, python: '3.13.0' }).status).toBe('Failed')
  expect(check('python', { 'pyproject.toml': '[bad' }).status).toBe('Failed')
})
test('only reports names for missing and blank assignments', () => {
  const r = scan('x', {
    '.env.example': 'export A=\nB=\nC=\nD=\nE=\nF=\nG=',
    '.env': 'A=hiddenValue\r\nB=\'x#y\'\nC=secret\nD= #comment\nE=3\nF="multiple\nG=value"\n',
    '.env.local': 'C=""\nE=4',
  })
  const c = r.checks.find((c) => c.id === 'env')!
  expect(c.missing).toEqual(['C', 'D', 'G'])
  const text = JSON.stringify(r) + markdown(r)
  expect(text).not.toContain('hiddenValue')
  expect(text).not.toContain('x#y')
  expect(text).toContain('C=\nD=\nG=')
})
test('does not trust tracked paths just because .env exists', () => {
  expect(check('ignore', { '.env': '', '.gitignore': '.env*\n!.env' }).status).toBe('Warning')
  expect(check('ignore', { '.env': '', '.gitignore': '.env*\n!.env.example' }).status).toBe(
    'Passed',
  )
})
test('port accepts only valid integers and honors overrides', () => {
  expect(projectPort({ '.env': 'PORT=1234', '.env.local': 'PORT=3456' })).toBe(3456)
  for (const port of ['65536', '-1', '0', '10.2', 'abc'])
    expect(projectPort({ '.env': 'PORT=' + port })).toBeUndefined()
  expect(check('port', { '.env': 'PORT=1234' }, { ...machine, portFree: false }).status).toBe(
    'Failed',
  )
})
test('a lockfile conflict blocks command suggestions', () => {
  const f = {
    'package.json':
      '{"packageManager":"pnpm@9.0.1","scripts":{"dev":"anything"},"dependencies":{"a":"1"}}',
    'yarn.lock': '',
  }
  expect(check('manager', f).status).toBe('Failed')
  expect(check('deps', f).command).toBeUndefined()
  expect(scan('x', f).start).toBeUndefined()
})
test('only generates fixed command names', () => {
  const f = {
    'package.json': '{"scripts":{"start":"anything"},"dependencies":{"a":"1"}}',
    'package-lock.json': '',
  }
  const r = scan('x', f)
  expect(r.start).toBe('npm run start')
  expect(check('deps', f).command).toBe('npm ci')
  expect(markdown(r)).not.toContain('anything')
})
test('empty and unsupported folders give actionable feedback', () => {
  expect(() => scan('empty', {})).toThrow('No supported project')
  expect(actions(scan('docs', { 'README.md': '' }))[0].id).toBe('stack')
})
