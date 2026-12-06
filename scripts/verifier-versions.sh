#!/usr/bin/env bash
# Compare à .nvmrc et .python-version les copies des versions, et les tags postgres entre eux.

set -euo pipefail

cd "$(dirname "$0")/.."

node=$(<.nvmrc)
python=$(<.python-version)
ecarts=0

ecart() {
    echo "$1" >&2
    ecarts=$((ecarts + 1))
}

while read -r ligne; do
    [[ "$ligne" == *"node:$node-"* ]] || ecart "frontend/Dockerfile : « $ligne » ne suit pas .nvmrc ($node)."
done < <(grep '^FROM node:' frontend/Dockerfile)

while read -r ligne; do
    [[ "$ligne" == *"python:$python-"* ]] || ecart "backend/Dockerfile : « $ligne » ne suit pas .python-version ($python)."
done < <(grep '^FROM python:' backend/Dockerfile)

types=$(sed -n 's/^ *"@types\/node": *"\([^"]*\)".*/\1/p' frontend/package.json)
[[ "$types" == "^$node."* ]] || ecart "frontend/package.json : @types/node « $types » ne suit pas .nvmrc ($node)."

# Un tag différent donne plus d'une ligne distincte ; un fichier sans postgres manque au compte de `grep -l`.
postgres=$({ grep -h -o 'image: postgres:[^ ]*' compose.dev.yaml compose.prod.yaml .github/workflows/tests.yml .github/workflows/docker-images.yml || true; } | sort -u)
if [[ $(grep -c . <<< "$postgres") -ne 1 ]] || [[ $(grep -l 'image: postgres:' compose.dev.yaml compose.prod.yaml .github/workflows/tests.yml .github/workflows/docker-images.yml | wc -l) -ne 4 ]]; then
    ecart "Tags postgres divergents ou absents : $(tr '\n' ' ' <<< "$postgres")"
fi

[[ $ecarts -eq 0 ]] || exit 1
