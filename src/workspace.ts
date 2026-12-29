import { verifyNpmLock } from './npmLock'
import { parseDocument } from 'yaml'
import { scan, type Files, type Machine, type Report } from './engine'

export type Tree = {
  folders: (path: string) => Promise<string[]>
  // Only return data for a real package directory.
  member: (path: string) => Promise<Files | undefined>
}
const allowed = (s: string) =>
  /^[a-zA-Z0-9@_-][a-zA-Z0-9@_.-]*$/.test(s) && s.toLowerCase() !== 'node_modules'
function patterns(root: Files): string[] {
  let raw: unknown
  if (Object.hasOwn(root, 'pnpm-workspace.yaml')) {
    try {
      const doc = parseDocument(root['pnpm-workspace.yaml'], { schema: 'core', logLevel: 'silent' })
      if (doc.errors.length) throw Error()
      raw = doc.toJS({ maxAliasCount: 0 })?.packages
    } catch {
      throw Error('Unreadable pnpm-workspace.yaml. Check YAML syntax and remove aliases.')
    }
  } else {
    try {
      const w = JSON.parse((root['package.json'] || '{}').replace(/^\uFEFF/, '')).workspaces
      raw = Array.isArray(w) ? w : (w?.packages ?? w)
    } catch {
      return []
    } // The manifest rule reports parse errors.
  }
  if (raw === undefined) return []
  if (!Array.isArray(raw) || raw.length > 64)
    throw Error('Expected a list of up to 64 workspace patterns.')
  return raw.map((value) => {
    if (typeof value !== 'string') throw Error('Workspace paths must be strings.')
    const p = value.replace(/^\.\//, '').replace(/\/$/, '')
    const parts = p.replace(/^!/, '').split('/')
    if (
      parts.length > 6 ||
      parts.some((part, i) => !allowed(part) && !(part === '*' && i === parts.length - 1))
    )
      throw Error(
        'Unsupported workspace path. Use literal folders or a final /* wildcard, up to six levels deep. Turn off workspace scanning for root checks only.',
      )
    return p
  })
}
export async function discover(root: Files, tree: Tree) {
  const paths = new Set<string>()
  const rules = patterns(root)
  for (const rule of rules.filter((p) => !p.startsWith('!'))) {
    if (rule.endsWith('*')) {
      const prefix = rule.slice(0, -1)
      for (const name of await tree.folders(prefix.slice(0, -1)))
        if (allowed(name)) paths.add(prefix + name)
    } else paths.add(rule)
    if (paths.size > 256) throw Error('Over 256 candidate folders. Select a smaller workspace.')
  }
  const excluded = rules.filter((p) => p.startsWith('!')).map((p) => p.slice(1))
  const members = new Map<string, Files>()
  for (const path of [...paths].sort()) {
    if (
      excluded.some(
        (p) =>
          p === path ||
          (p.endsWith('*') &&
            path.startsWith(p.slice(0, -1)) &&
            !path.slice(p.length - 1).includes('/')),
      )
    )
      continue
    const data = await tree.member(path)
    if (data) {
      if (members.size >= 50) throw Error('Over 50 packages. Select a smaller workspace.')
      members.set(path, data)
    }
  }
  return members
}

export function workspace(
  name: string,
  files: Files,
  members: Map<string, Files>,
  machine?: (path: string) => Machine,
  demo = false,
) {
  const report = scan(name, files, machine?.(''), demo, undefined, members.size > 0)
  if (members.size) report.members = []
  for (const [path, local] of members) {
    const child = scan(path, local, machine?.(path), demo, { files, path })
    child.time = report.time
    report.members!.push(child)
  }
  verifyNpmLock(report, files, members)
  const blocked = report.members?.some((member) =>
    member.checks.some(
      (c) => (c.id === 'manifest' || c.id === 'manager') && c.status === 'Failed',
    ),
  )
  if (blocked) {
    for (const check of report.checks) {
      if ((check.id === 'deps' || check.id === 'lock') && check.command) {
        delete check.command
        check.fix = 'Resolve workspace manifest and package manager errors before installing dependencies.'
      }
    }
  }
  return report
}

export const scopes = (report: Report) => [report, ...(report.members || [])]
export function combined(report: Report): Report {
  if (!report.members) return report
  return {
    ...report,
    checks: [
      ...report.checks,
      ...report.members.flatMap((m) =>
        m.checks.map((c) => ({ ...c, id: m.name + ':' + c.id, title: m.name + ' / ' + c.title })),
      ),
    ],
  }
}
