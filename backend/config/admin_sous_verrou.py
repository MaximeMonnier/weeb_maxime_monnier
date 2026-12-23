"""L'admin n'écrit que ce que son formulaire a changé, sur la ligne relue sous verrou."""

from django.db import transaction
from django.shortcuts import get_object_or_404


class EnregistrementSousVerrou:
    """Premier parent d'un ModelAdmin : une modification ne défait pas une écriture survenue pendant sa requête."""

    # Limites acceptées : une page restée ouverte renvoie ses anciennes valeurs, qui comptent comme changées ;
    # le droit n'est pas rejoué sous le verrou ; une relation choisie puis supprimée au même instant rend une 500.

    def save_model(self, request, obj, form, change):
        if not change:
            return super().save_model(request, obj, form, change)
        with transaction.atomic():
            # 404 : supprimée depuis son chargement, save() la réinsérerait. no_key : l'historique, écrit
            # ensuite, pointe un compte ; deux administrateurs qui se modifient l'un l'autre s'attendraient.
            actuel = get_object_or_404(
                type(obj)._base_manager.select_for_update(no_key=True), pk=obj.pk
            )
            a_ecrire = set(form.changed_data)
            for champ in obj._meta.concrete_fields:
                if champ.name not in form.changed_data:
                    setattr(obj, champ.attname, getattr(actuel, champ.attname))
                elif getattr(obj, champ.attname) == getattr(actuel, champ.attname):
                    # Un autre vient d'y mettre la même valeur.
                    a_ecrire.discard(champ.name)
            # Django réécrit ensuite chaque relation restée dans cleaned_data.
            for relation in obj._meta.many_to_many:
                if relation.name not in form.changed_data:
                    form.cleaned_data.pop(relation.name, None)
            # Rien de changé : ne rien écrire, save() avancerait les dates automatiques.
            if a_ecrire:
                super().save_model(request, obj, form, change)
