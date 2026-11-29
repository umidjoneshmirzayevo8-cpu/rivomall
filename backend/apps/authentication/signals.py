"""Signal handlers ensuring role profiles stay synchronized."""
from django.db.models.signals import post_save
from django.dispatch import receiver

from .models import CourierProfile, CustomerProfile, CustomUser, UserRole


@receiver(post_save, sender=CustomUser)
def ensure_role_profile(
    sender: type[CustomUser], instance: CustomUser, **kwargs
) -> None:
    """Create the matching profile record when a customer or courier is saved."""
    if instance.role == UserRole.CUSTOMER:
        CustomerProfile.objects.get_or_create(user=instance)
    elif instance.role == UserRole.COURIER:
        CourierProfile.objects.get_or_create(user=instance)
