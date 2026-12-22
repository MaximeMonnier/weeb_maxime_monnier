from django.db import migrations

from articles.texte import texte_brut


def remplir_le_texte(apps, schema_editor):
    """Pose le texte brut de chaque article existant, que save() n'a pas encore vu."""
    Article = apps.get_model("articles", "Article")
    for article in Article.objects.only("pk", "content").iterator():
        Article.objects.filter(pk=article.pk).update(texte=texte_brut(article.content))


class Migration(migrations.Migration):

    dependencies = [
        ("articles", "0011_article_texte"),
    ]

    operations = [
        migrations.RunPython(remplir_le_texte, migrations.RunPython.noop),
    ]
