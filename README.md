# RepoPilot

[**Open the live dashboard**](https://ayzonsmoke.github.io/repopilot/) · https://ayzonsmoke.github.io/repopilot/

**Find out why a checkout won't start.** RepoPilot reads project setup files, checks your machine when you use the CLI, and turns each problem into a specific next step. It runs locally and never executes scripts from the project being scanned.

[![RepoPilot demo with a mountain panorama, local setup checks, and an interactive readiness gauge](docs/overview.png)](https://ayzonsmoke.github.io/repopilot/)

## Try it

Use the [live app](https://ayzonsmoke.github.io/repopilot/), open the bundled `docs/index.html` offline, or [build from source](#build-from-source) for the CLI. Open **dist/index.html** in a modern browser. Select **Open project → Choose folder**. The starting workspace, `orbit-web`, is a synthetic example with a missing Docker CLI, two blank environment keys, and a busy port. **Run scan** on the example repeats that simulation.

- Open a row to see which file led to the finding. Copy missing keys as blank assignments.
- Filter by status or search the check text. **Ctrl/⌘ K** opens the command menu.
- Use **Fix plan** to work through blockers before warnings. Commands are suggestions. Review the checkout before running anything.
- Repeat a scan and open **History**. Use the comparison icon on a previous report with the same project name to see which results changed. Names alone cannot distinguish unrelated folders with the same name.
- **Export** saves a Markdown setup guide or JSON. The dashboard works offline, including the fonts and artwork.

## Inspect a monorepo

Select **Workspace map** in the demo. Open **apps/api** to see a missing key, **apps/docs** for a TypeScript warning, or **packages/ui** for a passing package. The gauge and fix plan follow the selected package. The map, scan history, and CLI exit status cover the entire workspace. Export includes all scanned packages. **Copy plan** is scoped to the current one.

[![Workspace readiness with individual package checks](docs/map.png)](https://ayzonsmoke.github.io/repopilot/)

The browser includes declared packages by default. Uncheck **Include declared workspace packages** to read only the root. For the CLI, add `--workspace` explicitly.

```sh
node dist/repopilot.cjs check /path/to/monorepo --workspace --html workspace.html
```

RepoPilot reads the `packages` list in `pnpm-workspace.yaml` when present, otherwise `workspaces` or `workspaces.packages` in package.json. Literal paths, final wildcards like `apps/*`, and exclusions like `!apps/legacy` are supported. Each selected directory needs its own package.json. Hidden directories and node_modules are skipped. Use ordinary ASCII folder names. Discovery is bounded to 64 patterns, six levels per path, 256 candidates and 50 packages. Nested workspace declarations and recursive globs are outside this version.

Members share root installation checks and can inherit the declared package manager. In each member, RepoPilot checks local env files, manifest, tooling constraints and configuration. The root and package .gitignore rules are considered. Intermediate ignore files and global ignore rules are omitted.

### Declare optional environment variables

Save a `.repopilot.json` beside the package's env template. For example, if the template lists both DATABASE_URL and SENTRY_DSN, the following setting keeps DATABASE_URL required.

```json
{ "optionalEnv": ["SENTRY_DSN"] }
```

Only this field is supported. Names are case-sensitive and must occur once in the list and exist in the selected template. Invalid configuration produces a failure and leaves every template key required. Root settings apply to the root only.

## Check your machine

The CLI bundle needs Node.js 22.13+ on the 22.x line or Node 24. Keep the files in `dist/` together. No dependency install is needed for the built bundle.

```sh
node dist/repopilot.cjs check /path/to/project
node dist/repopilot.cjs check /path/to/project --html report.html --markdown setup.md
node dist/repopilot.cjs check /path/to/project --strict --json
```

Open the generated HTML report for an interactive snapshot. Run again with a new filename to refresh. Existing output files are protected against overwrites.

| Exit | Meaning |
| --- | --- |
| 0 | No failures. Warnings are allowed unless you set `--strict`. |
| 1 | At least one failure or a warning under `--strict`. Reports still get written. |
| 2 | Input or output error, including an unsupported empty folder. |

## What gets checked

| Area | Browser and CLI | CLI extras |
| --- | --- | --- |
| Node.js | Root package.json, engines.node, .nvmrc, .node-version, package manager declarations, lockfile conflicts, npm declaration drift, framework hints, install artifacts, TypeScript config | Compares the running Node version against declared ranges |
| Python | pyproject.toml, project.requires-python, requirements.txt | Compares the first available python3 or python interpreter against the constraint |
| Environment | Missing or empty template keys and root .gitignore rules | Tries a temporary bind on 127.0.0.1 for a numeric PORT in local env files |
| Tooling | Dockerfile or Compose presence and README presence | Git and Docker CLI versions, branch from a standard .git/HEAD when available |

Readiness is the rounded fraction of measured checks that pass. Skipped checks are excluded. Inspect the individual findings before relying on the score. A folder-only scan can score 100% while the machine is still unverified.

### Boundaries and privacy

- Root scans are independent of declared packages unless workspace mode is enabled. RepoPilot never installs packages, starts builds, or contacts the Docker daemon.
- The native directory picker reads supported files in the root and selected members. The compatibility picker enumerates nested paths and may omit hidden files or empty directories. Use the CLI for large trees. The CLI skips symbolic links to input files and uses system tools from PATH.
- Files read as text have a 1 MiB limit each, except root npm lockfiles up to 5 MiB. Larger npm lockfiles trigger a warning. The first available template is used in this order — `.env.example`, `.env.sample`, `.env.template`. Every parsed key is required by default. Simple NAME=value assignments are read from `.env` then `.env.local`. No shell expansion, mode files or injected secrets are considered. Team conventions can differ.
- The scanner reports missing and optional key names and presence, never their assigned values. Reports include filenames, project names, branch if available, and tooling details. Review them before sharing. Saving up to 20 scans in local browser storage is opt-in. Clear history from **History**.
- For modern npm lockfiles, RepoPilot compares direct dependency declaration strings against the root lockfile packages table, including selected members. npm-shrinkwrap.json takes precedence. It does not resolve version ranges, validate transitive dependencies or integrity, or prove a successful install. Other package managers get lockfile presence and conflict checks. See [design notes and research](docs/research.md).

## Build from source

```sh
npm ci
npm test
npm run build
npm start
```

Visit http://localhost:3000. For hot reload use `npm run dev`. Browser tests use a built bundle and installed Chrome. Run `npm run test:browser` or set `CHROME_PATH` to a Chromium executable. The suite exercises folder input, report export, filters, keyboard navigation, scan history, 12 viewport widths, and an automated axe check on the overview.

The [GitHub Actions workflow](.github/workflows/check.yml) builds and tests on Node 22 and 24, runs a strict self-check, and packages the dashboard, CLI and self-check report on Node 24. It can be adapted to check another trusted checkout by changing the scan directory. Never upload reports from sensitive projects without review.

## GitHub Pages

Run `npm run pages` to refresh the standalone dashboard in `docs/index.html`. Serve the `docs` directory from `main`. The dashboard bundles its assets and uses a relative base.

## Release packaging

On Linux, run `bash scripts/package-release.sh` after building and testing. This writes a portable ZIP and a SHA-256 checksum to `release/`. Verify the ZIP with `sha256sum -c RepoPilot-0.2.0.zip.sha256` from that directory. The CI artifact also contains a self-check report. Pushing a version tag matching package.json, such as `v0.2.0`, triggers a GitHub release after both test jobs pass. Only the release job gets write access. It verifies the checksum and uploads the ZIP and checksum with notes from CHANGELOG.md.

## Contributing

Start with a synthetic fixture and a test in `src/engine.test.ts`. Rules live in `src/engine.ts`, workspace discovery in `src/workspace.ts`, npm checks in `src/npmLock.ts`, file access in `src/input.ts` and `src/cli.ts`, and the React dashboard in `src/app.tsx`. Keep environment values out of reports and file access out of the rules. See the [roadmap](docs/roadmap.md).
