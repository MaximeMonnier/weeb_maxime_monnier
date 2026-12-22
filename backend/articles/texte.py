import html

from django.core.exceptions import SuspiciousOperation
from django.utils.html import strip_tags
from markdown_it import MarkdownIt

# CommonMark, comme react-markdown au détail ; coût linéaire, que Python-Markdown n'a pas.
ANALYSEUR = MarkdownIt("commonmark")


def texte_brut(contenu):
    """Le contenu Markdown sans balise ni marque, espaces fusionnés : ce que l'extrait des listes coupe."""
    rendu = ANALYSEUR.render(contenu)
    try:
        sans_balise = strip_tags(rendu)
    except SuspiciousOperation:
        # strip_tags refuse un balisage pathologique : texte vide, l'extrait se replie sur le contenu.
        return ""
    return " ".join(html.unescape(sans_balise).split())
