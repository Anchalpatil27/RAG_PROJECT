#!/usr/bin/env bash
# Publish a tested artifact without changing the main working tree or index.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
test "$(git branch --show-current)" = main
if [ -n "$(git status --porcelain)" ]; then
  echo "Use a clean main checkout to identify the release source." >&2
  exit 1
fi
(
  cd campus
  npm test
  npm run build
  npm run test:browser
)
out="$PWD/campus/dist"
touch "$out/.nojekyll"
test -s "$out/index.html"
work=$(mktemp -d)
trap 'rm -f "$work/index"; rmdir "$work"' EXIT
export GIT_INDEX_FILE="$work/index"
git --work-tree="$out" add -f -A -- .
tree=$(git write-tree)
parents=()
if [ -n "$(git ls-remote --heads origin refs/heads/gh-pages)" ]; then
  git fetch origin refs/heads/gh-pages
  parents=(-p "$(git rev-parse FETCH_HEAD)")
fi
release=$(git commit-tree "$tree" ${parents[@]+"${parents[@]}"} -m "Publish CampusIQ from $(git rev-parse --short HEAD)")
git push origin "$release:refs/heads/gh-pages"
