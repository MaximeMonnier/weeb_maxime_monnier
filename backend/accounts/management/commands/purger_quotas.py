from django.core.cache import caches
from django.core.cache.backends.db import DatabaseCache
from django.core.management.base import BaseCommand
from django.db import connections, router
from django.utils import timezone


class Command(BaseCommand):
    help = "Efface de la table du cache les quotas expirés, adresses IP comprises."

    def handle(self, *args, **options):
        cache = caches["default"]
        if not isinstance(cache, DatabaseCache):
            self.stdout.write("Le cache n'est pas en base : rien à purger.")
            return

        connection = connections[router.db_for_write(cache.cache_model_class)]
        table = connection.ops.quote_name(cache.cache_model_class._meta.db_table)
        expires = connection.ops.quote_name("expires")
        # Pas cache.clear() : il remettrait à zéro les quotas encore en cours.
        with connection.cursor() as cursor:
            cursor.execute(
                f"DELETE FROM {table} WHERE {expires} < %s",
                [connection.ops.adapt_datetimefield_value(timezone.now())],
            )
            supprimes = cursor.rowcount

        self.stdout.write(self.style.SUCCESS(f"{supprimes} quota(s) expiré(s) supprimé(s)."))
