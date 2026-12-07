from django.db import migrations


def effacer_l_historique_des_messages_supprimes(apps, schema_editor):
    """Efface de l'historique de l'administration les lignes dont le message n'existe plus."""
    Contact = apps.get_model("contact", "Contact")
    LogEntry = apps.get_model("admin", "LogEntry")

    ids = {str(pk) for pk in Contact.objects.values_list("pk", flat=True)}
    LogEntry.objects.filter(
        content_type__app_label="contact", content_type__model="contact",
    ).exclude(object_id__in=ids).delete()


class Migration(migrations.Migration):

    dependencies = [
        ("contact", "0004_message_longueur_maximale"),
        ("admin", "0003_logentry_add_action_flag_choices"),
        ("contenttypes", "0002_remove_content_type_name"),
    ]

    operations = [
        migrations.RunPython(effacer_l_historique_des_messages_supprimes, migrations.RunPython.noop),
    ]
