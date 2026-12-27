# RepoPilot roadmap

## 0.2 · Workspace diagnostics

- Select a package or inspect a workspace from one interactive report.
- Keep shared installation checks at the root and scope optional environment keys to each package.
- Detect missing or changed dependency declarations in modern npm lockfiles.
- Compare member findings in history and include member failures in CLI exit codes.

## 0.3 · Regressions and adoption

1. Compare CLI results against a reviewed JSON baseline. Distinguish new failures, resolved issues, and missing packages in CI.
2. Add coverage for pnpm importer entries and additional workspace patterns. Report unsupported declarations explicitly.
3. Run a setup walkthrough with new contributors. Measure time to identify a blocker, missed checks, and false positives.

## Before public distribution

Choose a distribution license, review third-party notices and confirm hosted CI on both supported Node versions.
