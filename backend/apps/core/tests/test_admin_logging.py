"""Admin mutations emit structured audit records with actor, action and target."""

import logging

import pytest
from rest_framework import status

pytestmark = pytest.mark.django_db

ADMIN_BOOKS_URL = "/api/v1/admin/books/"
ADMIN_GENRES_URL = "/api/v1/admin/genres/"
ADMIN_STOCK_URL = "/api/v1/admin/stock/"
ADMIN_ORDERS_URL = "/api/v1/admin/orders/"


def audit_messages(caplog):
    return [record.getMessage() for record in caplog.records if record.name == "apps.audit"]


@pytest.fixture(autouse=True)
def capture_audit(caplog):
    caplog.set_level(logging.INFO, logger="apps.audit")
    return caplog


def test_book_create_is_logged(admin_client, admin_user, genre, caplog):
    response = admin_client.post(
        ADMIN_BOOKS_URL,
        {"title": "Dune", "author": "Frank Herbert", "price": "9.99", "genre": genre.pk},
        format="multipart",
    )
    assert response.status_code == status.HTTP_201_CREATED

    assert (
        f"admin_action actor={admin_user.pk} action=book.create "
        f"target=book:{response.data['id']} outcome=success"
    ) in audit_messages(caplog)


def test_book_update_and_archive_are_logged(admin_client, admin_user, book, caplog):
    updated = admin_client.put(
        f"{ADMIN_BOOKS_URL}{book.pk}/",
        {
            "title": "Pride",
            "author": "Jane Austen",
            "price": "12.99",
            "genre": book.genre_id,
        },
        format="multipart",
    )
    assert updated.status_code == status.HTTP_200_OK
    archived = admin_client.delete(f"{ADMIN_BOOKS_URL}{book.pk}/")
    assert archived.status_code == status.HTTP_200_OK

    messages = audit_messages(caplog)
    assert (
        f"admin_action actor={admin_user.pk} action=book.update "
        f"target=book:{book.pk} outcome=success"
    ) in messages
    assert (
        f"admin_action actor={admin_user.pk} action=book.archive "
        f"target=book:{book.pk} outcome=archived"
    ) in messages


def test_genre_create_update_delete_are_logged(admin_client, admin_user, caplog):
    created = admin_client.post(ADMIN_GENRES_URL, {"name": "Travel"}, format="json")
    assert created.status_code == status.HTTP_201_CREATED
    genre_id = created.data["id"]
    updated = admin_client.put(
        f"{ADMIN_GENRES_URL}{genre_id}/", {"name": "Travel Writing"}, format="json"
    )
    assert updated.status_code == status.HTTP_200_OK
    deleted = admin_client.delete(f"{ADMIN_GENRES_URL}{genre_id}/")
    assert deleted.status_code == status.HTTP_204_NO_CONTENT

    messages = audit_messages(caplog)
    assert (
        f"admin_action actor={admin_user.pk} action=genre.create "
        f"target=genre:{genre_id} outcome=success"
    ) in messages
    assert (
        f"admin_action actor={admin_user.pk} action=genre.update "
        f"target=genre:{genre_id} outcome=success"
    ) in messages
    assert (
        f"admin_action actor={admin_user.pk} action=genre.delete "
        f"target=genre:{genre_id} outcome=success"
    ) in messages


def test_blocked_genre_delete_is_logged(admin_client, admin_user, genre, book, caplog):
    response = admin_client.delete(f"{ADMIN_GENRES_URL}{genre.pk}/")

    assert response.status_code == status.HTTP_409_CONFLICT
    assert (
        f"admin_action actor={admin_user.pk} action=genre.delete "
        f"target=genre:{genre.pk} outcome=blocked reason=genre_in_use"
    ) in audit_messages(caplog)


def test_stock_set_is_logged(admin_client, admin_user, book, caplog):
    response = admin_client.put(
        f"{ADMIN_STOCK_URL}{book.pk}/", {"quantity": 42}, format="json"
    )
    assert response.status_code == status.HTTP_200_OK

    assert (
        f"admin_action actor={admin_user.pk} action=stock.set "
        f"target=book:{book.pk} outcome=success quantity=42"
    ) in audit_messages(caplog)


def test_order_status_change_is_logged(
    admin_client, admin_user, order, caplog, django_capture_on_commit_callbacks
):
    with django_capture_on_commit_callbacks(execute=True):
        response = admin_client.patch(
            f"{ADMIN_ORDERS_URL}{order.pk}/status/", {"status": "SHIPPED"}, format="json"
        )

    assert response.status_code == status.HTTP_200_OK
    assert (
        f"admin_action actor={admin_user.pk} action=order.status_change "
        f"target=order:{order.pk} outcome=success "
        "from_status=PENDING to_status=SHIPPED"
    ) in audit_messages(caplog)


def test_rejected_order_status_change_is_logged(admin_client, admin_user, order, caplog):
    response = admin_client.patch(
        f"{ADMIN_ORDERS_URL}{order.pk}/status/", {"status": "DELIVERED"}, format="json"
    )

    assert response.status_code == status.HTTP_409_CONFLICT
    assert (
        f"admin_action actor={admin_user.pk} action=order.status_change "
        f"target=order:{order.pk} outcome=rejected "
        "reason=invalid_transition requested=DELIVERED from_status=PENDING"
    ) in audit_messages(caplog)


def test_order_payment_update_is_logged(
    admin_client, admin_user, order, caplog, django_capture_on_commit_callbacks
):
    with django_capture_on_commit_callbacks(execute=True):
        response = admin_client.patch(
            f"{ADMIN_ORDERS_URL}{order.pk}/payment/", {"is_paid": True}, format="json"
        )

    assert response.status_code == status.HTTP_200_OK
    assert (
        f"admin_action actor={admin_user.pk} action=order.payment_update "
        f"target=order:{order.pk} outcome=success is_paid=True"
    ) in audit_messages(caplog)


def test_unchanged_order_payment_is_logged_without_success(
    admin_client, admin_user, order, caplog, django_capture_on_commit_callbacks
):
    with django_capture_on_commit_callbacks(execute=True):
        response = admin_client.patch(
            f"{ADMIN_ORDERS_URL}{order.pk}/payment/", {"is_paid": False}, format="json"
        )

    assert response.status_code == status.HTTP_200_OK
    assert (
        f"admin_action actor={admin_user.pk} action=order.payment_update "
        f"target=order:{order.pk} outcome=unchanged is_paid=False"
    ) in audit_messages(caplog)


def test_order_audit_messages_contain_no_sensitive_data(
    admin_client, order, caplog, django_capture_on_commit_callbacks
):
    with django_capture_on_commit_callbacks(execute=True):
        admin_client.patch(
            f"{ADMIN_ORDERS_URL}{order.pk}/status/", {"status": "SHIPPED"}, format="json"
        )

    messages = [m for m in audit_messages(caplog) if "action=order." in m]
    assert messages
    for message in messages:
        for forbidden in ("@", "bearer", "refresh", "csrftoken", "sessionid", "password"):
            assert forbidden not in message.lower()

    assert all(
        record.name == "apps.audit"
        for record in caplog.records
        if "action=order." in record.getMessage()
    )
