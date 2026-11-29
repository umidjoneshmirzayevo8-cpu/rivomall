"""Unified DRF exception handling."""
from typing import Any

from rest_framework.response import Response
from rest_framework.views import exception_handler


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
            message = str(data["detail"])
        elif "non_field_errors" in data and data["non_field_errors"]:
            message = str(data["non_field_errors"][0])
        else:
            first_key = next(iter(data), None)
            if first_key:
                first_val = data[first_key]
                if isinstance(first_val, list) and first_val:
                    message = f"{first_key}: {first_val[0]}"
                else:
                    message = f"{first_key}: {first_val}"
    elif isinstance(data, list) and data:
        message = str(data[0])

    response.data = {
        "success": False,
        "error": {
            "status_code": response.status_code,
            "message": message,
            "details": data,
        },
    }
    return response
