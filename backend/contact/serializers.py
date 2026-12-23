from rest_framework import serializers
from .models import Contact


class ContactSerializer(serializers.ModelSerializer):
    class Meta:
        model = Contact
        fields = ("first_name", "last_name", "email", "subject", "message", "created_at")
        read_only_fields = ("created_at",)

