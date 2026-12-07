from django.db import migrations


def effacer_l_historique_des_comptes_supprimes(apps, schema_editor):
    """Efface de l'historique de l'administration les lignes dont le compte n'existe plus."""
    CustomUser = apps.get_model("accounts", "CustomUser")
    LogEntry = apps.get_model("admin", "LogEntry")

    comptes = list(CustomUser.objects.values_list("pk", "email"))
    ids = {str(pk) for pk, _ in comptes}
    emails = {email for _, email in comptes}

    LogEntry.objects.filter(
        content_type__app_label="accounts", content_type__model="customuser",
    ).exclude(object_id__in=ids).delete()

    jetons = LogEntry.objects.filter(
        content_type__app_label="token_blacklist", content_type__model="blacklistedtoken",
    )
    orphelins = [
        pk for pk, texte in jetons.values_list("pk", "object_repr")
        if texte.rsplit(" ", 1)[-1].lower() not in emails
    ]
    LogEntry.objects.filter(pk__in=orphelins).delete()


class Migration(migrations.Migration):

    dependencies = [
        ("accounts", "0002_email_en_minuscules"),
        ("admin", "0003_logentry_add_action_flag_choices"),
        ("contenttypes", "0002_remove_content_type_name"),
    ]

    operations = [
        migrations.RunPython(effacer_l_historique_des_comptes_supprimes, migrations.RunPython.noop),
    ]
