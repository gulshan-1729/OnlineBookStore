"""Structured audit log for admin mutations (D7, Phase 10 D5).

Console handler timestamps each record; messages stay key=value so they can be
parsed by log tooling. Actor is referenced by primary key only — no emails,
tokens, passwords or request bodies are logged.
"""

import logging

logger = logging.getLogger("apps.audit")


def log_admin_action(actor, action, target, outcome="success", **details):
    extra = " ".join(f"{key}={value}" for key, value in details.items())
    logger.info(
        "admin_action actor=%s action=%s target=%s outcome=%s%s",
        actor.pk,
        action,
        target,
        outcome,
        f" {extra}" if extra else "",
    )
