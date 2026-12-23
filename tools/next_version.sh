#!/usr/bin/env bash
# Próxima versão semântica pelos commits desde a última tag v*. Imprime nada se não houver o que lançar.
#   feat -> minor | "tipo!:" ou BREAKING CHANGE -> major (minor enquanto for 0.x) | fix/perf/outros -> patch
#   só docs/ci/test/chore/style -> sem versão nova
# Uso: next_version.sh [auto|patch|minor|major]
set -euo pipefail
bump="${1:-auto}"
last=$(git describe --tags --abbrev=0 --match 'v[0-9]*' 2>/dev/null || true)
[ -n "$last" ] || { echo v0.1.0; exit; }
IFS=. read -r M m p <<<"${last#v}"
if [ "$bump" = auto ]; then
  subj=$(git log --no-merges --format=%s "$last"..HEAD); body=$(git log --no-merges --format=%b "$last"..HEAD)
  subj=$(grep -vE '^(docs|ci|test|chore|style)(\([^)]*\))?: ' <<<"$subj" || true)
  [ -n "$subj" ] || exit 0
  if grep -qE '^[a-z]+(\([^)]*\))?!: ' <<<"$subj" || grep -q '^BREAKING CHANGE' <<<"$body"; then
    bump=major; [ "$M" != 0 ] || bump=minor
  elif grep -qE '^feat(\([^)]*\))?: ' <<<"$subj"; then bump=minor
  else bump=patch; fi
fi
case "$bump" in
  major) echo "v$((M + 1)).0.0" ;;
  minor) echo "v$M.$((m + 1)).0" ;;
  patch) echo "v$M.$m.$((p + 1))" ;;
  *) echo "uso: $0 [auto|patch|minor|major]" >&2; exit 1 ;;
esac
