"""Helpers for reading request data defensively.

Routes used to call ``request.get_json()`` and then ``.strip()`` fields
directly, so a missing body, a non-JSON content type, or a ``null`` field ended
in an unhandled exception and a 500. These helpers return safe defaults so the
route's own validation can answer with a 400.
"""
from typing import Any, Dict
from flask import request


def json_body() -> Dict[str, Any]:
    """Return the JSON body as a dict, or {} if absent/invalid/not an object."""
    data = request.get_json(silent=True)
    return data if isinstance(data, dict) else {}


def get_str(data: Dict[str, Any], key: str, default: str = '') -> str:
    """Return data[key] as a stripped string; non-strings become the default."""
    value = data.get(key, default)
    if value is None:
        return default
    if not isinstance(value, str):
        return default
    return value.strip()


def int_arg(name: str, default: int, minimum: int = 0, maximum: int = None) -> int:
    """Parse an integer query parameter, clamping it into [minimum, maximum]."""
    try:
        value = int(request.args.get(name, default))
    except (TypeError, ValueError):
        value = default
    value = max(minimum, value)
    if maximum is not None:
        value = min(maximum, value)
    return value
