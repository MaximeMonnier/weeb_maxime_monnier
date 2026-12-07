from django.db import migrations


def effacer_l_historique_des_commentaires_supprimes(apps, schema_editor):
    """Efface de l'historique de l'administration les lignes dont le commentaire n'existe plus."""
    Comment = apps.get_model("comments", "Comment")
    LogEntry = apps.get_model("admin", "LogEntry")

    ids = {str(pk) for pk in Comment.objects.values_list("pk", flat=True)}
    LogEntry.objects.filter(
        content_type__app_label="comments", content_type__model="comment",
    ).exclude(object_id__in=ids).delete()


class Migration(migrations.Migration):

    dependencies = [
        ("comments", "0001_initial"),
        ("admin", "0003_logentry_add_action_flag_choices"),
        ("contenttypes", "0002_remove_content_type_name"),
    ]

    operations = [
        migrations.RunPython(effacer_l_historique_des_commentaires_supprimes, migrations.RunPython.noop),
    ]
