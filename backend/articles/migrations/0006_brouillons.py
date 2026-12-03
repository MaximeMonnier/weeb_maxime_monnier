from django.db import migrations, models
from django.db.models import F


def dater_les_articles_existants(apps, schema_editor):
    """Les articles d'avant les brouillons sont publiés, à leur date de création."""
    Article = apps.get_model("articles", "Article")
    Article.objects.update(published_at=F("created_at"))


class Migration(migrations.Migration):

    dependencies = [
        ("articles", "0005_contenu_longueur_maximale"),
    ]

    operations = [
        migrations.AddField(
            model_name="article",
            name="status",
            field=models.CharField(
                choices=[("draft", "Brouillon"), ("published", "Publié")],
                default="published",
                max_length=10,
            ),
        ),
        migrations.AddField(
            model_name="article",
            name="published_at",
            field=models.DateTimeField(blank=True, editable=False, null=True),
        ),
        migrations.RunPython(dater_les_articles_existants, migrations.RunPython.noop),
    ]
