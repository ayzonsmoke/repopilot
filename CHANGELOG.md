# RepoPilot 0.2.0

The first packaged version includes the command line scanner and offline dashboard.

- Inspect Node.js, Python, Docker and environment setup without executing scripts from the target project.
- Use the workspace map to navigate declared npm, Yarn and pnpm packages and identify which checks failed.
- Compare direct dependency declarations in modern npm lockfiles with package manifests.
- Mark optional environment keys in a per-package `.repopilot.json`.
- Compare saved scans and export Markdown setup plans, JSON results and standalone interactive HTML reports.

## Getting started

Download the RepoPilot ZIP from the release assets, extract it, and open `dist/index.html` in a modern browser. For machine checks, use Node 22.13+ on the 22.x line or Node 24 and run the following from the extracted directory.

```sh
node dist/repopilot.cjs check /path/to/project --workspace --html report.html
```

Browser scans skip machine checks. Workspace scans support up to 50 packages and a subset of workspace path patterns. Reports include project metadata and key names. Review them before sharing.
