from django.db import models
from django.contrib.auth.models import AbstractUser
import uuid
from .managers import CustomUserManager

class CustomUser(AbstractUser):
    ROLE_CHOICES = [
    ("student","Student"),
    ("instructor","Instructor"),
    ("admin","Admin"),
    ]
    role = models.CharField(max_length=20,choices=ROLE_CHOICES,default="student")
    email = models.EmailField(unique=True)
    balance = models.DecimalField(max_digits=10,decimal_places=2,default=100)

    USERNAME_FIELD="email"
    REQUIRED_FIELDS = ["username"]
    
    objects = CustomUserManager()

    def str(self):
        return self.username


class EmailConfirmation(models.Model):
    user = models.OneToOneField(CustomUser,on_delete=models.CASCADE,related_name='email_confirmation')
    token = models.UUIDField(default=uuid.uuid4,unique=True)
    code = models.CharField(max_length=6, blank=True, default="")
    is_confirmed = models.BooleanField(default=False)
    failed_attempts = models.PositiveSmallIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True, null=True)
    expires_at = models.DateTimeField(null=True, blank=True)
