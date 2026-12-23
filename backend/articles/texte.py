import html

from django.utils.html import strip_tags
from markdown_it import MarkdownIt

# CommonMark au coût linéaire, HTML écrit laissé en texte : comme react-markdown du détail, sans rehype-raw.
ANALYSEUR = MarkdownIt("commonmark", {"html": False})


def sans_retour_chariot(texte):
    """Ramène le saut de ligne d'un formulaire (retour chariot + saut de ligne) à un seul caractère, comme les bornes le comptent."""
    return texte.replace("\r\n", "\n")


# Importée par la migration 0012 : la déplacer casserait `migrate` sur une base neuve.
def texte_brut(contenu):
    """Le contenu Markdown sans marque, espaces fusionnés : ce que l'extrait des listes coupe."""
    # Le rendu n'a plus que ses propres balises : strip_tags n'a rien de pathologique à refuser.
    return " ".join(html.unescape(strip_tags(ANALYSEUR.render(contenu))).split())
