import semver from 'semver'
import { npmLocks } from './npmLock'
import * as pep from '@renovatebot/pep440'
import { parse as toml } from 'smol-toml'
import ignore from 'ignore'

export type Status = 'Passed' | 'Failed' | 'Warning' | 'Skipped'
export type Check = {
  id: string
  title: string
  status: Status
  summary: string
  source: string
  detail: string
  fix?: string
  command?: string
  missing?: string[]
}
export type Report = {
  name: string
  branch?: string
  kind: 'Demo' | 'Folder' | 'CLI'
  time: number
  checks: Check[]
  stack: string[]
  members?: Report[]
  start?: string
}
export type Files = Record<string, string>
export type Machine = {
  node: string
  python?: string
  docker?: string
  git?: string
  branch?: string
  portFree?: boolean
}
export const lockfiles: Files = {
  'package-lock.json': 'npm',
  'npm-shrinkwrap.json': 'npm',
  'pnpm-lock.yaml': 'pnpm',
  'yarn.lock': 'yarn',
  'bun.lock': 'bun',
  'bun.lockb': 'bun',
}
const compose = ['docker-compose.yml', 'docker-compose.yaml', 'compose.yaml', 'compose.yml']
const templates = ['.env.example', '.env.sample', '.env.template']
const locals = ['.env', '.env.local']
export const contentFiles = [
  ...npmLocks,
  '.repopilot.json',
  'pnpm-workspace.yaml',
  'package.json',
  '.nvmrc',
  '.node-version',
  '.gitignore',
  'pyproject.toml',
  ...templates,
  ...locals,
]
export const names = [
  ...contentFiles,
  ...Object.keys(lockfiles),
  ...compose,
  'Dockerfile',
  'README.md',
  'readme.md',
  'README',
  'requirements.txt',
  'tsconfig.json',
  '.pnp.cjs',
  'uv.lock',
]
export const maxSize = 1024 * 1024
const own = (obj: object, k: string) => Object.hasOwn(obj, k)
export const actions = (r: Report) =>
  r.checks
    .filter((c) => c.status === 'Failed' || c.status === 'Warning')
    .sort((a, b) => Number(b.status === 'Failed') - Number(a.status === 'Failed'))
export function metrics(r: Report) {
  const count = (s: Status) => r.checks.filter((c) => c.status === s).length
  const total = r.checks.length - count('Skipped'),
    passed = count('Passed')
  return {
    total,
    passed,
    score: total ? Math.round((100 * passed) / total) : 0,
    failed: count('Failed'),
    warnings: count('Warning'),
  }
}
// Read assignments without evaluating shell expressions or expanding references.
function variables(text: string) {
  const out = new Map<string, string>()
  for (const m of text
    .replaceAll('\r', '')
    .matchAll(
      /^[ \t]*(?:export[ \t]+)?([A-Za-z_][\w]*)[ \t]*=[ \t]*(?:"((?:\\.|[^"\\])*)"|'([^']*)'|`([^`]*)`|([^#\n]*))/gm,
    )) {
    out.set(m[1], (m[2] ?? m[3] ?? m[4] ?? m[5]).trim())
  }
  return out
}
const localVars = (f: Files) => new Map(locals.flatMap((n) => [...variables(f[n] || '')]))
export function projectPort(f: Files) {
  const v = localVars(f).get('PORT')
  return v && /^\d{1,5}$/.test(v) && +v > 0 && +v < 65536 ? +v : undefined
}
const object = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && !Array.isArray(v)
const cliHint = 'Run the CLI on your machine to verify this check.'
export function scan(
  name: string,
  f: Files,
  host?: Machine,
  demo = false,
  parent?: { files: Files; path: string },
  hasMembers = false,
): Report {
  const has = (k: string) => own(f, k)
  const checks: Check[] = [],
    stack: string[] = []
  const add = (
    id: string,
    title: string,
    status: Status,
    summary: string,
    source: string,
    detail: string,
    fix?: string,
    command?: string,
  ) => checks.push({ id, title, status, summary, source, detail, fix, command })
  if (hasMembers && !has('package.json'))
    add(
      'workspace',
      'Workspace',
      'Passed',
      'Declared packages discovered',
      'pnpm-workspace.yaml',
      'The package paths are listed in the workspace map.',
    )
  let start: string | undefined
  let pkg: Record<string, unknown> = {}
  if (has('package.json')) {
    try {
      const json = JSON.parse(f['package.json'].replace(/^\uFEFF/, ''))
      if (!object(json)) throw Error()
      pkg = json
      if (parent)
        add(
          'manifest',
          'Package manifest',
          'Passed',
          'Valid package.json',
          'package.json',
          'Parsed a JSON object at ' +
            parent.path +
            '. Shared tooling checks are shown at the root.',
        )
    } catch {
      add(
        'manifest',
        'Project manifest',
        'Failed',
        'Invalid package.json',
        'package.json',
        'The manifest must contain a JSON object.',
        'Validate package.json and remove comments or trailing commas.',
      )
    }
  }
  const node = has('package.json') || has('.nvmrc') || has('.node-version')
  const deps = {
    ...(object(pkg.dependencies) ? pkg.dependencies : {}),
    ...(object(pkg.devDependencies) ? pkg.devDependencies : {}),
  }
  const depCount = Object.keys(deps).length
  const pins = ['.nvmrc', '.node-version'].filter(has)
  const engines = object(pkg.engines) ? pkg.engines : {}
  const ranges = [
    ...(own(engines, 'node') ? [typeof engines.node === 'string' ? engines.node : ''] : []),
    ...pins.map((n) => f[n].split('#')[0].trim()),
  ]
  const range = ranges.join(' and ') || 'any version'
  if (node && (!parent || ranges.length)) {
    stack.push('Node.js')
    const valid = ranges.every((r) => r && r.length < 150 && semver.validRange(r))
    const current = host?.node
    const ok = valid && current && ranges.every((r) => semver.satisfies(current, r))
    add(
      'node',
      'Node.js',
      !valid ? 'Warning' : !host ? 'Skipped' : ok ? 'Passed' : 'Failed',
      !valid
        ? 'Unsupported version declaration'
        : current
          ? 'v' + current + ' installed' + (ranges.length ? ' · Requires ' + range : '')
          : 'Requires ' + range,
      [has('package.json') ? 'package.json' : null, ...pins].filter(Boolean).join(', '),
      !valid
        ? 'A pin is empty, symbolic, or outside npm range syntax.'
        : host
          ? 'The Node.js runtime is checked against every declared constraint.'
          : cliHint,
      !valid
        ? 'Review the Node.js declarations and resolve symbolic pins manually.'
        : !ok
          ? 'Select a Node.js version matching ' + range + ' with your version manager.'
          : undefined,
      !ok && valid && has('.nvmrc') ? 'nvm install' : undefined,
    )
  }
  let sharedManager: unknown
  if (parent) {
    try {
      sharedManager = JSON.parse(parent.files['package.json'].replace(/^\uFEFF/, '')).packageManager
    } catch {}
  }
  const localLocks = Object.keys(lockfiles).filter(has)
  const locks = Object.keys(lockfiles).filter((k) => has(k) || (!!parent && own(parent.files, k)))
  const declaration = pkg.packageManager ?? sharedManager
  const managers = new Set(locks.map((n) => lockfiles[n]))
  const pin =
    typeof declaration === 'string'
      ? declaration.match(/^(npm|yarn|pnpm|bun)@([0-9]+(?:\.[0-9]+){0,2})(?:\+.*)?$/)
      : null
  const pm = pin?.[1] ?? lockfiles[locks[0]] ?? 'npm'
  const conflict =
    (!!parent &&
      !!pkg.packageManager &&
      typeof sharedManager === 'string' &&
      sharedManager.split('@')[0] !== pm) ||
    managers.size > 1 ||
    (managers.size === 1 && !managers.has(pm))
  const install = pm === 'npm' && locks.length ? 'npm ci' : pm + ' install'
  if (has('package.json')) {
    const identified = pin || locks.length
    const uncertain = !identified || (!!declaration && !pin)
    if (!parent || localLocks.length || pkg.packageManager)
      add(
        'manager',
        'Package manager',
        conflict ? 'Failed' : uncertain ? 'Warning' : 'Passed',
        conflict
          ? 'Conflicting package managers'
          : uncertain
            ? 'Package manager unclear'
            : pm + (pin ? ' ' + pin[2] : '') + ' detected',
        ['package.json', ...locks].join(', '),
        'Compares the packageManager field with root lockfiles. This checks declarations only.',
        conflict
          ? 'Choose one package manager and reconcile the lockfiles with package.json.'
          : uncertain
            ? 'Pin the intended package manager in package.json.'
            : undefined,
      )
    if (identified) stack.push(pm)
    if (object(pkg.scripts) && !conflict && !uncertain) {
      const entry = ['dev', 'start', 'serve'].find(
        (key) => typeof (pkg.scripts as Files)[key] === 'string',
      )
      if (entry) start = pm + ' run ' + entry
    }
  }
  const template = templates.find(has)
  const keys = template ? [...variables(f[template]).keys()] : []
  let optional: string[] = []
  if (has('.repopilot.json')) {
    try {
      const config = JSON.parse(f['.repopilot.json'].replace(/^\uFEFF/, ''))
      if (!object(config) || Object.keys(config).some((k) => k !== 'optionalEnv')) throw Error()
      const list = config.optionalEnv === undefined ? [] : config.optionalEnv
      const declared = new Set(keys)
      if (
        !Array.isArray(list) ||
        list.some((k) => typeof k !== 'string' || !declared.has(k)) ||
        new Set(list).size !== list.length
      )
        throw Error()
      optional = list
    } catch {
      add(
        'config',
        'RepoPilot settings',
        'Failed',
        'Invalid .repopilot.json',
        '.repopilot.json',
        'No optional keys applied. Unknown settings, duplicate keys, and names absent from the template are rejected.',
        'Use a JSON object with only optionalEnv, an array of unique template key names.',
      )
    }
  }
  if (template) {
    const configured = localVars(f)
    const optionalSet = new Set(optional)
    const required = keys.filter((k) => !optionalSet.has(k))
    const missing = required.filter((k) => !configured.get(k))
    const note = optional.length
      ? ' Optional via .repopilot.json: ' + optional.join(', ') + '.'
      : ''
    add(
      'env',
      'Environment variables',
      !keys.length ? 'Warning' : missing.length ? 'Failed' : 'Passed',
      !keys.length
        ? 'No readable keys in template'
        : missing.length
          ? missing.length + ' missing variable' + (missing.length > 1 ? 's' : '')
          : optional.length
            ? required.length +
              ' required key' +
              (required.length === 1 ? '' : 's') +
              ' configured · ' +
              optional.length +
              ' optional'
            : 'All ' + keys.length + ' template keys configured',
      template + ' → .env, .env.local',
      !keys.length
        ? 'Expected NAME=value assignments.'
        : missing.length
          ? 'Missing or blank: ' +
            missing.join(', ') +
            '.' +
            (note || ' All template keys are treated as required.')
          : 'All required keys have nonempty local values. Values are not validated.' + note,
      !keys.length
        ? 'Review the template format.'
        : missing.length
          ? 'Set the missing keys in the appropriate local env file. Confirm which keys are required with your team. Never commit secrets.'
          : undefined,
    )
    if (missing.length) checks[checks.length - 1].missing = missing
  }
  const docker = [...compose, 'Dockerfile'].find(has)
  if (docker) {
    stack.push('Docker')
    add(
      'docker',
      'Docker',
      !host ? 'Skipped' : host.docker ? 'Passed' : 'Warning',
      !host
        ? 'Docker configuration found'
        : host.docker
          ? 'v' + host.docker + ' installed'
          : 'Docker CLI not found',
      docker,
      !host
        ? cliHint
        : 'Checks Docker CLI availability only. A running daemon and services are not verified.',
      host && !host.docker
        ? 'Install Docker if you use the container workflow, then verify the CLI.'
        : undefined,
      host && !host.docker ? 'docker --version' : undefined,
    )
  }
  if (!parent && host && (checks.length || has('requirements.txt') || has('pyproject.toml')))
    add(
      'git',
      'Git',
      host.git ? 'Passed' : 'Warning',
      host.git ? 'v' + host.git + ' installed' : 'Git not found',
      'System PATH',
      'Checks the installed Git CLI version.',
      !host.git ? 'Install Git and reopen your terminal.' : undefined,
      !host.git ? 'git --version' : undefined,
    )
  if (has('pyproject.toml') || has('requirements.txt')) {
    stack.push('Python')
    let spec = '',
      valid = true
    if (has('pyproject.toml')) {
      try {
        const p = toml(f['pyproject.toml']).project
        if (object(p) && own(p, 'requires-python')) {
          const v = p['requires-python']
          if (typeof v !== 'string' || v.length > 150 || !pep.validRange(v)) throw Error()
          spec = v
        }
      } catch {
        valid = false
      }
    }
    const match = host?.python && (!spec || pep.satisfies(host.python, spec))
    add(
      'python',
      'Python',
      !valid ? 'Failed' : !host ? 'Skipped' : match ? 'Passed' : 'Failed',
      !valid
        ? 'Invalid pyproject.toml or Python constraint'
        : (host
            ? host.python
              ? 'v' + host.python + ' installed'
              : 'Python not found'
            : 'Runtime not verified') + (spec ? ' · Requires ' + spec : ''),
      has('pyproject.toml') ? 'pyproject.toml' : 'requirements.txt',
      !host
        ? cliHint
        : 'Compares the system interpreter with project.requires-python when declared.',
      !valid
        ? 'Check TOML syntax and the requires-python specifier.'
        : !match
          ? 'Select a compatible Python interpreter and create a virtual environment.'
          : undefined,
    )
  }
  if (projectPort(f)) {
    const free = host?.portFree
    add(
      'port',
      'Development port',
      free === undefined ? 'Skipped' : free ? 'Passed' : 'Failed',
      free === undefined
        ? 'Local port check available in CLI'
        : free
          ? 'Configured port available'
          : 'Configured port unavailable',
      '.env / .env.local · PORT',
      free === undefined
        ? cliHint
        : 'Checks whether a temporary listener can bind the configured IPv4 loopback port.',
      free === false
        ? 'Stop the local service using the port or change PORT to an unused port, then scan again.'
        : undefined,
    )
  }
  if (own(deps, 'typescript') || has('tsconfig.json')) {
    stack.push('TypeScript')
    add(
      'ts',
      'TypeScript',
      has('tsconfig.json') ? 'Passed' : 'Warning',
      has('tsconfig.json') ? 'tsconfig.json detected' : 'No root tsconfig.json',
      'Project root',
      'Checks for a root configuration file without compiling code.',
      !has('tsconfig.json')
        ? 'Review the TypeScript settings and add a root tsconfig.json if needed.'
        : undefined,
    )
  }
  if (has('package.json')) {
    const frameworks = Object.entries({
      next: 'Next.js',
      nuxt: 'Nuxt',
      svelte: 'Svelte',
      vue: 'Vue',
      astro: 'Astro',
      react: 'React',
      vite: 'Vite',
      express: 'Express',
    }).filter(([k]) => own(deps, k))
    if (frameworks.length) {
      stack.push(...frameworks.map(([, n]) => n))
      add(
        'framework',
        'Framework',
        'Passed',
        frameworks.map(([, n]) => n).join(' · ') + ' detected',
        'package.json',
        'Detected in dependencies or devDependencies.',
      )
    }
    if (!parent || localLocks.length)
      add(
        'lock',
        'Lockfile',
        locks.length ? 'Passed' : 'Warning',
        locks.join(', ') || 'No lockfile found',
        'Project root',
        'A lockfile helps make installs reproducible. Only file presence is checked.',
        !locks.length
          ? 'Generate and commit a lockfile using the project package manager.'
          : undefined,
        !locks.length && pin ? install : undefined,
      )
    if (!parent && (depCount || hasMembers)) {
      const installed = has('node_modules') || has('.pnp.cjs')
      add(
        'deps',
        'Dependencies',
        installed ? 'Passed' : 'Warning',
        installed
          ? hasMembers
            ? 'Workspace install artifacts found'
            : 'Install artifacts found · ' + depCount + ' declared'
          : 'No install artifacts found',
        'node_modules / .pnp.cjs',
        'Presence does not guarantee that every package is installed or up to date.',
        !installed
          ? 'Review the project scripts, then install dependencies in a trusted checkout.'
          : undefined,
        !installed && !conflict && (pin || locks.length) ? install : undefined,
      )
    }
  }
  if (template || locals.some(has)) {
    let safe = false
    try {
      const rules = ignore().add(f['.gitignore'] || '')
      const rootRules = ignore().add(parent?.files['.gitignore'] || '')
      safe = ['.env', ...(has('.env.local') ? ['.env.local'] : [])].every((k) => {
        const local = rules.test(k)
        return (
          local.ignored ||
          (!local.unignored && !!parent && rootRules.ignores(parent.path + '/' + k))
        )
      })
    } catch {}
    add(
      'ignore',
      'Secret file exclusions',
      safe ? 'Passed' : 'Warning',
      safe ? 'Local env paths ignored' : 'Check .gitignore rules',
      '.gitignore',
      parent
        ? 'Checks root and package ignore rules. Already tracked files remain tracked.'
        : 'Root ignore rules only. Already tracked files remain tracked.',
      !safe
        ? 'Add .env and .env.local to .gitignore and check for already tracked secrets.'
        : undefined,
    )
  }
  const readme = ['README.md', 'README', 'readme.md'].find(has)
  if (!checks.length && !readme)
    throw Error(
      'No supported project files found. Choose the root of a Node, Python or Docker project.',
    )
  if (!checks.length)
    add(
      'stack',
      'Project type',
      'Warning',
      'No supported manifest found',
      'Project root',
      'Only documentation was detected.',
      'Select a folder with a Node, Python or Docker manifest.',
    )
  if (!parent || readme)
    add(
      'docs',
      'Documentation',
      readme ? 'Passed' : 'Warning',
      readme ? 'README found' : 'No README found',
      'Project root',
      'Checks for a root README file.',
      !readme ? 'Document prerequisites and startup steps in README.md.' : undefined,
    )
  return {
    name,
    kind: demo ? 'Demo' : host ? 'CLI' : 'Folder',
    branch: host?.branch,
    time: Date.now(),
    checks,
    stack,
    start,
  }
}
export function example() {
  const root = scan(
    'orbit-web',
    {
      'package.json': JSON.stringify({
        engines: { node: '>=20.0.0' },
        packageManager: 'pnpm@9.15.4',
        dependencies: { typescript: '5', next: '15', react: '19' },
        scripts: { dev: 'next dev' },
      }),
      'tsconfig.json': '',
      'pnpm-lock.yaml': '',
      '.env.example': 'DATABASE_URL=\nAUTH_SECRET=\nPORT=',
      '.env': 'PORT=3000',
      'compose.yaml': '',
      node_modules: '',
      '.gitignore': '.env',
      'README.md': '',
    },
    { node: '22.14.0', git: '2.48.1', portFree: false, branch: 'main' },
    true,
  )
  const files = {
    'pnpm-lock.yaml': '',
    'package.json': '{"packageManager":"pnpm@9.15.4"}',
    '.gitignore': '.env',
  }
  root.members = [
    scan(
      'apps/api',
      {
        'package.json':
          '{"engines":{"node":">=20"},"dependencies":{"express":"5"},"scripts":{"dev":"tsx"}}',
        '.env.example': 'DATABASE_URL=\nSENTRY_DSN=',
        '.repopilot.json': '{"optionalEnv":["SENTRY_DSN"]}',
      },
      { node: '22.14.0' },
      true,
      { files, path: 'apps/api' },
    ),
    scan(
      'apps/docs',
      { 'package.json': '{"dependencies":{"astro":"5","typescript":"5"}}' },
      { node: '22.14.0' },
      true,
      { files, path: 'apps/docs' },
    ),
    scan(
      'packages/ui',
      { 'package.json': '{"dependencies":{"react":"19","typescript":"5"}}', 'tsconfig.json': '' },
      { node: '22.14.0' },
      true,
      { files, path: 'packages/ui' },
    ),
  ]
  return root
}
export function markdown(r: Report): string {
  const m = metrics(r)
  const escape = (s: string) =>
    s.replace(/[\x00-\x1f\x7f]/g, ' ').replace(/[\\`*_{}\[\]()<>#+.!|~-]/g, '\\$&')
  return [
    '# ' + escape(r.name) + ' · RepoPilot',
    new Date(r.time).toISOString() +
      ' · ' +
      r.kind +
      ' · ' +
      m.passed +
      ' of ' +
      m.total +
      ' measured checks passed',
    ...(r.members?.length
      ? [
          'Root results appear first. Each package has its own section below. Run package commands from the directory in its heading.',
        ]
      : []),
    '## Setup plan',
    'Review commands before running them in a trusted project.',
    ...actions(r).map(
      (c) =>
        '- [ ] ' +
        escape(c.title) +
        ' — ' +
        escape(c.fix || c.summary) +
        (c.command ? ' (`' + c.command + '`)' : ''),
    ),
    ...(r.checks.some((c) => c.missing)
      ? [
          '## Missing environment keys',
          'Fill locally. Do not commit values.',
          '```dotenv\n' +
            r.checks
              .flatMap((c) => c.missing || [])
              .map((k) => k + '=')
              .join('\n') +
            '\n```',
        ]
      : []),
    ...(r.start ? ['After resolving blockers, start with `' + r.start + '`.'] : []),
    '## Checks',
    ...r.checks.map(
      (c) =>
        '### ' +
        c.status +
        ' · ' +
        escape(c.title) +
        '\n\n' +
        escape(c.summary) +
        '\n\n' +
        escape(c.detail) +
        '\n\nSource · ' +
        escape(c.source),
    ),
    ...(r.members || []).map((member) => '---\n\n' + markdown(member)),
  ].join('\n\n')
}
