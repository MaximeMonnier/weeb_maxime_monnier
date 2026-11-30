import os

from django.core.wsgi import get_wsgi_application

# Production par défaut ; runserver le charge aussi, sous le development que pose manage.py.
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings.production')

application = get_wsgi_application()
