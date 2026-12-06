#!/usr/bin/env bash
# Lancé par la CI avec le SHA d'un commit de main : docs/deploiement.md, § « Déploiement automatique ».

set -euo pipefail

# Paquets de ce dépôt seulement : le VPS porte d'autres piles.
readonly SOURCE_DES_IMAGES="https://github.com/MaximeMonnier/weeb_maxime_monnier"

poser_image_tag() {
    if grep -q '^IMAGE_TAG=' .env; then
        sed -i "s/^IMAGE_TAG=.*/IMAGE_TAG=$1/" .env
    else
        echo "IMAGE_TAG=$1" >> .env
    fi
}

# Lit `ancien_head` et `ancien_tag`, locales de `deployer`.
revenir() {
    # Diagnostic seulement : son échec ne doit pas empêcher le retour.
    docker compose ps --all || true
    docker compose logs --tail 80 backend frontend || true

    if [[ -z "$ancien_tag" ]]; then
        echo "Premier déploiement : aucune version précédente où revenir." >&2
        exit 1
    fi

    echo "→ Retour à $ancien_tag"
    git reset --hard --quiet "$ancien_head"
    poser_image_tag "$ancien_tag"
    echo "Une migration déjà appliquée n'est pas défaite : l'image précédente doit tolérer le schéma neuf." >&2
    docker compose up -d --no-build --wait --wait-timeout 60
    exit 1
}

# Tout le corps dans une fonction : bash la lit en entier avant d'exécuter, et le
# `git merge` qui réécrit ce fichier ne change pas le script en cours de route.
deployer() {
    local sha="${1:-}"
    if [[ ! "$sha" =~ ^[0-9a-f]{40}$ ]]; then
        echo "Attendu : le SHA complet d'un commit, reçu « $sha »." >&2
        exit 2
    fi

    cd "$(dirname "$0")/.."

    # Verrou sur .git : il garde son inode quand le merge réécrit ce script.
    exec 9< .git
    flock -n 9 || { echo "Déploiement déjà en cours." >&2; exit 3; }

    local ancien_head ancien_tag
    ancien_head=$(git rev-parse HEAD)
    ancien_tag=$(sed -n 's/^IMAGE_TAG=//p' .env)

    echo "→ Mise à jour du clone sur $sha"
    git fetch --quiet origin main
    git merge --ff-only --quiet "$sha"

    # Dans le .env : un `docker compose up` lancé plus tard à la main garde la version en ligne.
    poser_image_tag "$sha"

    echo "→ Téléchargement des images"
    if ! docker compose pull --quiet; then
        revenir
    fi

    echo "→ Démarrage"
    if ! docker compose up -d --no-build --wait --wait-timeout 60; then
        revenir
    fi

    docker compose images

    echo "→ Purge des images de plus de sept jours"
    docker image prune -a -f --filter "label=org.opencontainers.image.source=$SOURCE_DES_IMAGES" --filter until=168h
}

# `exit` sur la même ligne : au retour, bash lirait la suite du fichier que le merge a réécrit.
deployer "$@"; exit
