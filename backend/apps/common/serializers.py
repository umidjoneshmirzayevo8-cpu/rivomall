"""Shared DRF serializer helpers."""
from django.db import models
from rest_framework import serializers


class SafeBooleanField(serializers.BooleanField):
    """Prevent omitted multipart/form-data keys from resetting booleans to False."""

    def get_value(self, dictionary):
        if self.field_name not in dictionary:
            return serializers.empty
        return super().get_value(dictionary)


class MultipartSafeModelSerializer(serializers.ModelSerializer):
    """ModelSerializer that preserves model defaults and partial PATCH booleans in multipart requests."""

    serializer_field_mapping = {
        **serializers.ModelSerializer.serializer_field_mapping,
        models.BooleanField: SafeBooleanField,
    }
