"""Lecture des variables d'environnement pour les réglages."""

import os

from django.core.exceptions import ImproperlyConfigured

_OUI = ('1', 'true', 'yes', 'on')
_NON = ('0', 'false', 'no', 'off')


def _lire(name):
    """La variable sans ses blancs, ou None si elle est absente ou vide."""
    return os.environ.get(name, '').strip() or None


def env_required(name):
    """La variable d'environnement, ou l'arrêt au démarrage si elle manque ou est vide."""
    value = _lire(name)
    if value is None:
        raise ImproperlyConfigured(
            f"La variable d'environnement {name} est absente ou vide. "
            "Renseigne-la dans le fichier .env à la racine du dépôt "
            "(modèle : .env.example) ou dans l'environnement du conteneur."
        )
    return value


def env_bool(name, default=False):
    """Booléen ; absente ou vide, le défaut ; toute autre écriture arrête le démarrage."""
    value = _lire(name)
    if value is None:
        return default
    if value.lower() in _OUI:
        return True
    if value.lower() in _NON:
        return False
    raise ImproperlyConfigured(
        f"La variable d'environnement {name} doit valoir {', '.join(_OUI + _NON)}, "
        f"or elle vaut {value!r}."
    )


def env_int(name, default):
    """Entier ; absente ou vide, le défaut."""
    value = _lire(name)
    if value is None:
        return default
    try:
        return int(value)
    except ValueError:
        # from None : sinon la ValueError de int() noie le message sous la trace d'import.
        raise ImproperlyConfigured(
            f"La variable d'environnement {name} doit être un nombre entier, "
            f"or elle vaut {value!r}."
        ) from None


def env_str(name, default):
    """Chaîne ; absente ou vide, le défaut."""
    return _lire(name) or default


def env_list(name, default=None):
    """Liste séparée par des virgules ; absente ou vide, le défaut."""
    value = _lire(name)
    if value is None:
        return list(default or [])
    return [item.strip() for item in value.split(',') if item.strip()]
