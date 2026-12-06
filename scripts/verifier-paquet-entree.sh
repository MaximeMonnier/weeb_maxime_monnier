#!/usr/bin/env bash
# Échoue si le script d'entrée du build contient le rendu Markdown (micromark), chargé à la demande.
set -euo pipefail

dist="${1:?usage : verifier-paquet-entree.sh <dossier dist>}"
entree="$(grep -oE 'assets/index-[^"]+\.js' "$dist/index.html" | head -n 1)" || {
    echo "Script d'entrée introuvable dans $dist/index.html." >&2
    exit 1
}

# Sans lui nulle part, le motif ne prouverait plus rien.
if ! grep -qr --include='*.js' micromark "$dist/assets"; then
    echo "micromark n'est dans aucun paquet : le contrôle ne prouve plus rien." >&2
    exit 1
fi
if grep -q micromark "$dist/$entree"; then
    echo "Le rendu Markdown (micromark) est revenu dans le script d'entrée $entree." >&2
    exit 1
fi
