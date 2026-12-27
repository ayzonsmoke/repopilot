import type { Files, Report, Check } from './engine'

export const npmLocks = ['npm-shrinkwrap.json', 'package-lock.json']
export const lockLimit = 5 * 1024 * 1024
export const oversized = '\0oversize'
const isObject = (s: unknown): s is Record<string, unknown> =>
  !!s && typeof s === 'object' && !Array.isArray(s)

// Compare declaration strings only. Dependency specs can contain credentials.
export function verifyNpmLock(report: Report, root: Files, members: Map<string, Files>) {
  const name = npmLocks.find((n) => Object.hasOwn(root, n))
  if (
    !name ||
    !root['package.json'] ||
    report.checks.some((c) => c.id === 'manifest' && c.status === 'Failed')
  )
    return
  const index = report.checks.findIndex((c) => c.id === 'lock')
  if (index === -1) return
  const source = name + ' ↔ package.json'
  const lock = report.checks[index]
  let entries: Record<string, unknown>
  const unavailable = (summary: string) => {
    Object.assign(lock, {
      source,
      status: 'Warning',
      summary,
      detail: 'Only presence was verified. Direct dependency declarations could not be compared.',
      fix: 'Check that the lockfile is current using your team’s npm version.',
    })
  }
  if (root[name] === oversized) return unavailable('Lockfile exceeds 5 MiB')
  try {
    const parsed = JSON.parse(root[name].replace(/^\uFEFF/, ''))
    if (parsed?.lockfileVersion === 1) return unavailable('Legacy npm lockfile')
    if (!isObject(parsed?.packages)) throw Error()
    entries = parsed.packages
  } catch {
    Object.assign(lock, {
      source,
      status: 'Failed',
      summary: 'Invalid npm lockfile',
      detail: 'Expected a JSON object with a packages table.',
      fix: 'Restore the lockfile or regenerate it in a trusted checkout.',
    })
    suppressInstall(report)
    return
  }
  for (const item of [report, ...(report.members || [])]) {
    const path = item === report ? '' : item.name
    if (item.checks.some((c) => c.id === 'manifest' && c.status === 'Failed')) continue
    const input = path ? members.get(path)! : root
    const pkg = JSON.parse(input['package.json'].replace(/^\uFEFF/, ''))
    const entry = Object.hasOwn(entries, path) ? entries[path] : undefined
    const changed: string[] = []
    if (isObject(entry)) {
      for (const key of [
        'dependencies',
        'devDependencies',
        'optionalDependencies',
        'peerDependencies',
      ]) {
        const expected = isObject(pkg[key]) ? pkg[key] : {}
        const actual = isObject(entry[key]) ? entry[key] : {}
        for (const dependency of new Set([...Object.keys(expected), ...Object.keys(actual)])) {
          if (
            !Object.hasOwn(expected, dependency) ||
            !Object.hasOwn(actual, dependency) ||
            expected[dependency] !== actual[dependency]
          )
            changed.push(key + '/' + dependency)
        }
      }
    }
    const failed = !isObject(entry) || changed.length > 0
    const result: Check = {
      id: path ? 'sync' : 'lock',
      title: path ? 'Workspace lockfile' : 'Lockfile',
      source: name + ' ↔ ' + (path ? path + '/' : '') + 'package.json',
      status: failed ? 'Failed' : 'Passed',
      summary: !isObject(entry)
        ? 'Missing manifest entry'
        : failed
          ? 'Dependency declarations differ'
          : name + ' matches manifest',
      detail: !isObject(entry)
        ? 'No matching record in the npm packages table.'
        : failed
          ? 'Review ' +
            changed.slice(0, 12).join(', ') +
            (changed.length > 12 ? ' and ' + (changed.length - 12) + ' more.' : '.')
          : 'Direct dependency declarations agree. Transitive versions and integrity were not checked.',
      fix: failed
        ? 'Review the manifest, then refresh the lockfile from the workspace root using the team’s npm version. Inspect the diff before committing.'
        : undefined,
    }
    if (path) item.checks.push(result)
    else report.checks[index] = result
    if (failed) suppressInstall(report)
  }
}
function suppressInstall(report: Report) {
  const install = report.checks.find((c) => c.id === 'deps')
  if (install?.command === 'npm ci') {
    delete install.command
    install.fix = 'Resolve lockfile issues before installing dependencies.'
  }
}
