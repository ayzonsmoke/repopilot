# Research and design decisions

The central question is whether a contributor can start a local checkout. A check needs to identify its evidence and state what it cannot verify. These are the primary references used for the first implementation.

| Reference | Effect on the implementation |
| --- | --- |
| [npm package.json](https://docs.npmjs.com/cli/v11/configuring-npm/package-json/) and [nvm](https://github.com/nvm-sh/nvm#nvmrc) | Inspect both version ranges and pins. Symbolic pins get a review warning. RepoPilot treats a mismatch as a preflight failure even though npm can treat engines as advisory. |
| [npm lockfiles](https://docs.npmjs.com/cli/v11/configuring-npm/package-lock-json/) and [npm ci](https://docs.npmjs.com/cli/v11/commands/npm-ci/) | Only suggest npm ci with an npm lockfile. Conflicting package managers suppress install commands. A lockfile alone cannot prove a clean install. |
| [Node environment files](https://nodejs.org/api/environment_variables.html) and [Vite env precedence](https://vite.dev/guide/env-and-mode) | Recognize quoted values, comments, and export prefixes. Use a conservative two-file model and state its scope. |
| [Docker interpolation](https://docs.docker.com/compose/how-tos/environment-variables/variable-interpolation/) and [Docker CLI versions](https://docs.docker.com/reference/cli/docker/version/) | Compose references can have fallbacks. Avoid treating every reference as mandatory. Docker CLI availability leaves daemon state unknown. |
| [Python metadata](https://packaging.python.org/en/latest/specifications/pyproject-toml/) and [version specifiers](https://packaging.python.org/en/latest/specifications/version-specifiers/) | Evaluate Python declarations with a PEP 440 implementation, separate from npm SemVer. |
| [Git ignore behavior](https://git-scm.com/docs/gitignore) | Warn that adding a rule leaves tracked files tracked. |
| [MDN directory access](https://developer.mozilla.org/en-US/docs/Web/API/Window/showDirectoryPicker) and [relative paths](https://developer.mozilla.org/en-US/docs/Web/API/File/webkitRelativePath) | Prefer permission-based directory handles. Fall back to a directory input where handles are unavailable. Require a new selection if a live handle is unavailable. |
| [WAI modal pattern](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/) | Use native modal dialogs, Escape dismissal, and focused command search. Pair status colors with icons and words. |
| [GitHub repository guidance](https://docs.github.com/en/repositories/creating-and-managing-repositories/best-practices-for-repositories) and [secure workflows](https://docs.github.com/en/actions/reference/security/secure-use) | Check for onboarding documentation, pin action revisions, and limit workflow permissions. |

## Visual direction

The mountain scene anchors the workspace header. The project name and two primary tasks stay on the dark side of the scene. Below it the checklist uses consistent row heights, recognizable tool marks, and text status badges. The dial doubles as a filter through the counts beneath it. On narrow screens the score moves above the checklist and the dial shrinks so issues are still visible without excessive scrolling.

The synthetic example is computed by the real rule engine. History, filters, and exports work on the same report structure for all three input modes. The illustration was generated for this project. Font, icon and library notices are included with the built files.

## Workspace scope in 0.2

- [npm workspaces](https://docs.npmjs.com/cli/v11/using-npm/workspaces/) and [pnpm workspace declarations](https://pnpm.io/pnpm-workspace_yaml) define the package boundaries. RepoPilot implements a bounded subset of their path syntax and never evaluates project code.
- [npm lockfile packages](https://docs.npmjs.com/cli/v11/configuring-npm/package-lock-json/#packages) use the empty string for the root and relative paths for package locations. Compare declaration strings for direct, dev, optional, and peer dependencies. Report differing names without printing the original specs.
- The workspace score uses the total count of passed checks divided by total measured checks across all scopes. A package with one passing check has less effect than a package with ten passing checks.
