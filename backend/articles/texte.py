import html

import markdown
from django.utils.html import strip_tags


def texte_brut(contenu):
    """Le contenu Markdown sans balise ni marque, espaces fusionnés : ce que l'extrait des listes coupe."""
    rendu = markdown.markdown(contenu)
    return " ".join(html.unescape(strip_tags(rendu)).split())
