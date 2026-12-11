from rest_framework.exceptions import NotFound, ValidationError

from apps.core.exceptions import api_exception_handler


def test_validation_errors_are_moved_into_fields():
    response = api_exception_handler(ValidationError({"email": ["Already exists."]}), {})

    assert response.status_code == 400
    assert response.data["detail"] == "Validation error."
    assert response.data["code"] == "invalid"
    assert response.data["fields"] == {"email": ["Already exists."]}


def test_detail_errors_keep_their_message_and_code():
    response = api_exception_handler(NotFound(), {})

    assert response.status_code == 404
    assert response.data == {"detail": "Not found.", "code": "not_found"}
