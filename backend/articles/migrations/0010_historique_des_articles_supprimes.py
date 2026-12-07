from django.db import migrations


def effacer_l_historique_des_articles_supprimes(apps, schema_editor):
    """Efface de l'historique de l'administration les lignes dont l'article n'existe plus."""
    Article = apps.get_model("articles", "Article")
    LogEntry = apps.get_model("admin", "LogEntry")

    ids = {str(pk) for pk in Article.objects.values_list("pk", flat=True)}
    LogEntry.objects.filter(
        content_type__app_label="articles", content_type__model="article",
    ).exclude(object_id__in=ids).delete()


class Migration(migrations.Migration):

    dependencies = [
        ("articles", "0009_categories"),
        ("admin", "0003_logentry_add_action_flag_choices"),
        ("contenttypes", "0002_remove_content_type_name"),
    ]

    operations = [
        migrations.RunPython(effacer_l_historique_des_articles_supprimes, migrations.RunPython.noop),
    ]
