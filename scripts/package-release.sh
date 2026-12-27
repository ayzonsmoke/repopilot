#!/usr/bin/env bash
# Run from the repository root after building and testing.
set -euo pipefail
version=$(node -p "require('./package.json').version")
[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]
if [[ -n "${GITHUB_REF_NAME:-}" && "${GITHUB_REF_TYPE:-}" == tag && "$GITHUB_REF_NAME" != "v$version" ]]; then
  echo 'The Git tag must match package.json.' >&2
  exit 1
fi
mkdir -p release
archive="RepoPilot-$version.zip"
if [[ -e "release/$archive" ]]; then
  echo "Move the existing release/$archive before packaging again." >&2
  exit 1
fi
zip -q -X "release/$archive" dist/index.html dist/repopilot.cjs dist/THIRD-PARTY.txt README.md CHANGELOG.md docs/{overview.png,map.png,roadmap.md,research.md}
cd release
unzip -tq "$archive"
sha256sum "$archive" > "$archive.sha256"
