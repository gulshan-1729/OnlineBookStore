"""Genre taxonomy."""

from django.db import models


class Genre(models.Model):
    """Book genre; deletion is blocked while any book references it (D5)."""

    name = models.CharField(max_length=40, unique=True)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name
