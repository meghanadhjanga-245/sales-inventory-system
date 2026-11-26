"""Domain errors, translated to JSON responses by the app's exception handlers."""

from typing import Any


class DomainError(Exception):
    status_code = 400

    def __init__(self, message: str, *, details: list[dict[str, Any]] | None = None) -> None:
        super().__init__(message)
        self.message = message
        self.details = details


class ValidationError(DomainError):
    status_code = 422


class NotFoundError(DomainError):
    status_code = 404


class ConflictError(DomainError):
    status_code = 409


class PermissionDenied(DomainError):
    status_code = 403
