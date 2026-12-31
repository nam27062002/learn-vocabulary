"""Typed domain and application exceptions mapped to HTTP in views."""


class AppError(Exception):
    """Base application exception with an associated HTTP status code."""

    status_code: int = 500

    def __init__(self, message: str, status_code: int | None = None):
        super().__init__(message)
        self.message = message
        if status_code is not None:
            self.status_code = status_code


class DomainError(AppError):
    """Pure domain rule violation."""

    status_code = 400


class ValidationError(AppError):
    """Invalid client input or malformed payload."""

    status_code = 400


class ForbiddenError(AppError):
    """Authenticated user lacks permission for the target resource."""

    status_code = 403


class NotFoundError(AppError):
    """Requested resource does not exist or is not owned by the caller."""

    status_code = 404


class ConflictError(AppError):
    """Operation conflicts with existing state (e.g., duplicate deck name)."""

    status_code = 409


class ExternalServiceError(AppError):
    """Upstream external API returned an error or failed to respond."""

    status_code = 502


class ServiceUnavailableError(ExternalServiceError):
    """Upstream external service is unreachable (e.g., local server not running)."""

    status_code = 503
