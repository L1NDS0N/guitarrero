#!/usr/bin/env bash
# tools/ci_prova.sh com um gh de mentira: só uma rodada verde, inteira e da casa dispensa os testes; na dúvida, nada
set -euo pipefail
cd "$(dirname "$0")/.."; T=$(mktemp -d); trap 'rm -rf "$T"' EXIT; A=$(printf 'a%.0s' {1..40})
cat >"$T/gh" <<'G'
#!/usr/bin/env bash
case "$2" in *artifacts*) f=$FAKE/arts ;; *) f=$FAKE/run-${2##*/} ;; esac
[ -f "$f" ] && jq -r "$4" "$f"
G
chmod +x "$T/gh"; export PATH="$T:$PATH" FAKE="$T" GITHUB_REPOSITORY=casa/jogo
art() { echo "{\"artifacts\":[{\"name\":\"${3:-verde-$A}\",\"expired\":${2:-false},\"workflow_run\":{\"id\":7,\"repository_id\":1,\"head_repository_id\":${1:-1}}}]}" >"$T/arts"; }
run() { echo "{\"event\":\"${1:-pull_request}\",\"status\":\"${2:-completed}\",\"conclusion\":\"${3:-success}\",\"path\":\"${4:-.github/workflows/build.yml}\"}" >"$T/run-7"; }
quer() { local got; got=$(tools/ci_prova.sh "${3-$A}"); [ "$got" = "$1" ] || { echo "  FALHOU prova: $2 deu '$got'"; exit 1; }; }
art; run; quer 7 "rodada verde"
quer "" "árvore torta" "abc"; quer "" "sem árvore" ""
art 2; quer "" "PR de uma cópia do repositório"
art 1 true; quer "" "artefato vencido"
art 1 false "verde-$(printf 'b%.0s' {1..40})"; quer "" "outra árvore"
art; run push; quer "" "rodada que não é de PR"
run pull_request in_progress; quer "" "rodada andando"
run pull_request completed failure; quer "" "rodada com falha"
run pull_request completed success outro.yml; quer "" "outro workflow"
rm "$T/run-7"; quer "" "consulta da rodada falhou"
rm "$T/arts"; quer "" "consulta falhou"
echo "  ok   prova: só rodada inteira, verde, da casa e com os mesmos arquivos dispensa os testes"
