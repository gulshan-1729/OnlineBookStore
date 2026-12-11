"""Provision the first administrator with a prompted password (D2)."""

import getpass

from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.core.management.base import BaseCommand, CommandError

from apps.accounts.models import User


class Command(BaseCommand):
    help = (
        "Create an ADMIN/superuser account, prompting for the password. "
        "No default or hardcoded credentials are used."
    )

    def add_arguments(self, parser):
        parser.add_argument("--email", required=True, help="Administrator email address.")
        parser.add_argument("--full-name", default="", help="Optional display name.")

    def handle(self, *args, **options):
        email = options["email"].strip().lower()
        full_name = options["full_name"].strip()

        if User.objects.filter(email=email).exists():
            self.stdout.write(f"User {email} already exists; nothing changed.")
            return

        password = getpass.getpass("Password: ")
        confirmation = getpass.getpass("Confirm password: ")
        if not password:
            raise CommandError("Password cannot be empty.")
        if password != confirmation:
            raise CommandError("Passwords do not match.")

        candidate = User(email=email, full_name=full_name, role=User.Role.ADMIN)
        try:
            validate_password(password, user=candidate)
        except ValidationError as exc:
            raise CommandError("Password rejected: " + " ".join(exc.messages)) from exc

        user = User.objects.create_superuser(
            email=email,
            password=password,
            full_name=full_name,
        )
        self.stdout.write(self.style.SUCCESS(f"Administrator {user.email} created."))
