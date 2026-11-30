from django.db import migrations
from django.db.models import Count
from django.db.models.functions import Lower


def passer_en_minuscules(apps, schema_editor):
    """Passe chaque email en minuscules, ou s'arrête si deux comptes n'y diffèrent que par la casse."""
    CustomUser = apps.get_model("accounts", "CustomUser")

    doublons = (
        CustomUser.objects.annotate(minuscule=Lower("email"))
        .values("minuscule")
        .annotate(nombre=Count("pk"))
        .filter(nombre__gt=1)
        .values_list("minuscule", flat=True)
    )
    if doublons:
        raise RuntimeError(
            "Comptes dont l'email ne diffère que par la casse, à fusionner à la main avant de migrer : "
            + ", ".join(sorted(doublons))
        )

    CustomUser.objects.exclude(email=Lower("email")).update(email=Lower("email"))


class Migration(migrations.Migration):

    dependencies = [
        ("accounts", "0001_initial"),
    ]

    operations = [
        migrations.RunPython(passer_en_minuscules, migrations.RunPython.noop),
    ]
