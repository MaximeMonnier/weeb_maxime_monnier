import html

from django.utils.html import strip_tags
from markdown_it import MarkdownIt

# CommonMark au coût linéaire, HTML écrit laissé en texte : comme react-markdown du détail, sans rehype-raw.
ANALYSEUR = MarkdownIt("commonmark", {"html": False})


def texte_brut(contenu):
    """Le contenu Markdown sans marque, espaces fusionnés : ce que l'extrait des listes coupe."""
    # Le rendu n'a plus que ses propres balises : strip_tags n'a rien de pathologique à refuser.
    return " ".join(html.unescape(strip_tags(ANALYSEUR.render(contenu))).split())
