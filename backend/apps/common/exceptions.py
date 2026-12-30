"""Unified DRF exception handling."""
from typing import Any

from rest_framework.response import Response
from rest_framework.views import exception_handler


def _extract_error_message(val: Any) -> str:
    """Recursively unwrap DRF ErrorDetail lists into a plain readable message."""
    if isinstance(val, list) and val:
        return _extract_error_message(val[0])
    if isinstance(val, dict):
        first_val = next(iter(val.values()), "")
        return _extract_error_message(first_val)
    return str(val)


def custom_exception_handler(
    exc: Exception, context: dict[str, Any]
) -> Response | None:
    """Wrap DRF error responses into a predictable JSON envelope."""
    response = exception_handler(exc, context)
    if response is None:
        return None

    data = response.data
    message = "Request failed."

    if isinstance(data, dict):
        if "detail" in data:
            message = _extract_error_message(data["detail"])
        elif "non_field_errors" in data and data["non_field_errors"]:
            message = _extract_error_message(data["non_field_errors"][0])
        else:
            first_key = next(iter(data), None)
            if first_key:
                first_val = data[first_key]
                extracted = _extract_error_message(first_val)
                message = (
                    extracted
                    if first_key in ("detail", "non_field_errors")
                    else f"{first_key}: {extracted}"
                )
    elif isinstance(data, list) and data:
        message = _extract_error_message(data[0])

    response.data = {
        "success": False,
        "error": {
            "status_code": response.status_code,
            "message": message,
            "details": data,
        },
    }
    return response
