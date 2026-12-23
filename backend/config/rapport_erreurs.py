"""Rapport des erreurs 500 sans donnée personnelle : il quitte le serveur par email."""

from django.db import DatabaseError
from django.views.debug import ExceptionReporter, SafeExceptionReporterFilter

# Le Referer peut porter une adresse avec ses paramètres.
# QUERY_STRING et RAW_URI (posé par gunicorn) répètent les paramètres GET masqués par le rapport.
EN_TETES_MASQUES = frozenset({
    'REMOTE_ADDR', 'HTTP_X_REAL_IP', 'HTTP_X_FORWARDED_FOR', 'HTTP_FORWARDED', 'HTTP_CF_CONNECTING_IP',
    'HTTP_REFERER', 'QUERY_STRING', 'RAW_URI',
})


class FiltreSansDonneesPersonnelles(SafeExceptionReporterFilter):
    """Masque toutes les valeurs du corps POST, les adresses IP du visiteur et le Referer."""

    def get_post_parameters(self, request):
        # Toutes les clés, sans liste par vue : `logout/` est la vue de simplejwt, qu'on ne décore pas.
        if request is None:
            return {}
        corps = request.POST.copy()
        for cle in corps:
            corps[cle] = self.cleansed_substitute
        return corps

    def get_safe_request_meta(self, request):
        meta = super().get_safe_request_meta(request)
        for cle in EN_TETES_MASQUES & meta.keys():
            meta[cle] = self.cleansed_substitute
        return meta


class RapportSansUtilisateur(ExceptionReporter):
    """Retire la ligne USER, les valeurs GET et le message des erreurs de base de données."""

    def get_traceback_data(self):
        donnees = super().get_traceback_data()
        # `CustomUser.__str__` rend l'email du compte.
        donnees['user_str'] = None
        if self.request is not None:
            masque = self.filter.cleansed_substitute
            donnees['request_GET_items'] = [(cle, masque) for cle in self.request.GET]
            adresse, separateur, _ = donnees['request_insecure_uri'].partition('?')
            donnees['request_insecure_uri'] = adresse + separateur + (masque if separateur else '')
        # Le message de PostgreSQL cite la valeur en cause (« Key (email)=(…) »).
        if self.exc_type is not None and issubclass(self.exc_type, DatabaseError):
            donnees['exception_value'] = self.exc_type.__name__
        # Toute cause, à toute profondeur : l'erreur de psycopg que Django enveloppe n'est pas une DatabaseError.
        for cadre in donnees['frames']:
            if cadre.get('exc_cause') is not None:
                cadre['exc_cause'] = type(cadre['exc_cause']).__name__
        return donnees
