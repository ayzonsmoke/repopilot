#!/usr/bin/env node
import { npmLocks, lockLimit, oversized } from './npmLock'
import { Command } from 'commander'
import { readdirSync, lstatSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, resolve, join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { projectPort, contentFiles, names, maxSize, metrics, markdown, type Files } from './engine'

import { discover, workspace, combined } from './workspace'
function version(tool: string) {
  try {
    return execFileSync(
      tool,
      tool.startsWith('python') ? ['-I', '-S', '--version'] : ['--version'],
      { encoding: 'utf8', cwd: tmpdir(), timeout: 2500, stdio: ['ignore', 'pipe', 'ignore'] },
    ).match(/\d+\.\d+(?:\.\d+)?/)?.[0]
  } catch {
    return undefined
  }
}
function available(port: number) {
  return new Promise<boolean>((done) => {
    const server = createServer((c) => c.destroy())
    server.once('error', () => done(false))
    server.listen(port, '127.0.0.1', () => server.close(() => done(true)))
  })
}
function read(root: string) {
  if (!lstatSync(root).isDirectory()) throw Error('Select a project directory.')
  const files: Files = {}
  for (const n of [...names, 'node_modules']) {
    const path = join(root, n)
    const s = lstatSync(path, { throwIfNoEntry: false })
    if (!s) continue
    if (n === 'node_modules' && s.isDirectory()) {
      files[n] = ''
      continue
    }
    if (!s.isFile()) continue
    if (npmLocks.includes(n) && s.size > lockLimit) {
      files[n] = oversized
      continue
    }
    if (!npmLocks.includes(n) && contentFiles.includes(n) && s.size > maxSize)
      throw Error(n + ' exceeds 1 MiB.')
    files[n] = contentFiles.includes(n) ? readFileSync(path, 'utf8') : ''
  }
  return files
}
// Check each component so a symlinked ancestor cannot redirect a workspace read.
async function membersAt(root: string, files: Files) {
  function directory(path: string) {
    let current = root
    if (path)
      for (const part of path.split('/')) {
        current = join(current, part)
        if (!lstatSync(current, { throwIfNoEntry: false })?.isDirectory()) return
      }
    return current
  }
  return discover(files, {
    async folders(path) {
      const dir = directory(path)
      return dir
        ? readdirSync(dir, { withFileTypes: true })
            .filter((e) => e.isDirectory())
            .map((e) => e.name)
        : []
    },
    async member(path) {
      const dir = directory(path)
      if (dir && lstatSync(join(dir, 'package.json'), { throwIfNoEntry: false })?.isFile())
        return read(dir)
    },
  })
}
const app = new Command()
  .name('repopilot')
  .version('0.2.0')
  .description('Local project preflight checks')
app
  .command('check [folder]')
  .option('--workspace', 'Include declared workspace packages')
  .option('--json', 'Print a JSON report')
  .option('--html <file>', 'Save a standalone interactive dashboard')
  .option('--markdown <file>', 'Save a Markdown setup plan')
  .option('--strict', 'Fail on warnings too')
  .action(async (folder = '.', opts) => {
    const root = resolve(folder)
    const files = read(root)
    let branch: string | undefined
    if (lstatSync(join(root, '.git'), { throwIfNoEntry: false })?.isDirectory()) {
      const head = join(root, '.git', 'HEAD')
      const s = lstatSync(head, { throwIfNoEntry: false })
      if (s?.isFile() && s.size < 1024)
        branch = readFileSync(head, 'utf8').match(/^ref: refs\/heads\/([^\s]+)$/m)?.[1]
    }
    const members = opts.workspace ? await membersAt(root, files) : new Map<string, Files>()
    const all = new Map([['', files], ...members])
    const inputs = [...all.values()]
    const machine = {
      branch,
      node: process.versions.node,
      git: version('git'),
      python: inputs.some((f) => 'pyproject.toml' in f || 'requirements.txt' in f)
        ? version('python3') || version('python')
        : undefined,
      docker: inputs.some((f) => Object.keys(f).some((n) => /Dockerfile|compose/.test(n)))
        ? version('docker')
        : undefined,
    }
    const ports = new Map<string, boolean>()
    for (const [path, f] of all) {
      const port = projectPort(f)
      if (port) ports.set(path, await available(port))
    }
    const report = workspace(basename(root), files, members, (path) => ({
      ...machine,
      portFree: ports.get(path),
    }))
    const summary = combined(report)
    const m = metrics(summary)
    const json = JSON.stringify(report, null, 2)
    if (opts.html) {
      const path = resolve(typeof __dirname === 'string' ? __dirname : 'dist', 'index.html')
      const page = readFileSync(path, 'utf8')
      const data = Buffer.from(json).toString('base64')
      writeFileSync(
        opts.html,
        page.replace('<head>', '<head><meta name="repopilot" content="' + data + '">'),
        { flag: 'wx' },
      )
    }
    if (opts.markdown) writeFileSync(opts.markdown, markdown(report), { flag: 'wx' })
    if (opts.json) console.log(json)
    else {
      const plain = (s: string) => s.replace(/[\x00-\x1f\x7f-\x9f]/g, ' ')
      console.log('\nRepoPilot  /  ' + plain(report.name) + '    ' + m.score + '% ready\n')
      for (const c of summary.checks) {
        console.log(c.status.padEnd(10) + plain(c.title).padEnd(26) + ' ' + plain(c.summary))
        if (c.status !== 'Passed')
          console.log(
            '          ' + plain(c.detail) + '\n          → ' + plain(c.fix || 'Review manually.'),
          )
      }
      console.log(
        '\n' +
          m.passed +
          '/' +
          m.total +
          ' passed · ' +
          m.failed +
          ' failed · ' +
          m.warnings +
          ' warnings',
      )
    }
    if (m.failed || (opts.strict && m.warnings)) process.exitCode = 1
  })
app.parseAsync().catch((e) => {
  console.error('RepoPilot:', e.message)
  process.exitCode = 2
})
