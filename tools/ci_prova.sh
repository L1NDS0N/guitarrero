#!/usr/bin/env bash
# Já houve uma rodada inteira verde com exatamente estes arquivos? Imprime o número dela, ou nada: aí a main roda todos os testes.
# A prova é o artefato verde-<árvore do git>, que o job "verde" só deixa depois de todos os outros passarem, sem nenhum pulado.
# Só vale rodada deste workflow, de PR deste repositório (não de cópia dele), terminada em sucesso. Qualquer erro na consulta é "não".
# Uso: ci_prova.sh <árvore>   (GH_TOKEN e GITHUB_REPOSITORY no ambiente)
set -uo pipefail
tree=${1:-}; R=${GITHUB_REPOSITORY:-}
[[ $tree =~ ^[0-9a-f]{40}$ && -n $R ]] || exit 0
runs=$(gh api "repos/$R/actions/artifacts?name=verde-$tree&per_page=20" --jq '.artifacts[] | select(.name == "verde-'"$tree"'" and .expired == false and .workflow_run.head_repository_id == .workflow_run.repository_id) | .workflow_run.id' 2>/dev/null) || exit 0
for run in $runs; do
  [[ $run =~ ^[0-9]+$ ]] || continue
  got=$(gh api "repos/$R/actions/runs/$run" --jq '"\(.event) \(.status) \(.conclusion) \(.path)"' 2>/dev/null) || continue
  [ "$got" = "pull_request completed success .github/workflows/build.yml" ] && { echo "$run"; exit 0; }
done
exit 0
