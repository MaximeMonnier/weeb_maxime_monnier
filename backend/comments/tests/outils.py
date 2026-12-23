from ..models import Comment


def commenter(article, author, content="Merci !", **champs):
    """Un commentaire écrit en base, sans passer par l'API."""
    return Comment.objects.create(article=article, author=author, content=content, **champs)
