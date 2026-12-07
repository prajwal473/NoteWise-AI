"""Structured domain exceptions and FastAPI exception handlers."""

from typing import Any
from fastapi import FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse


class NoteWiseError(Exception):
    """Base application error serialized into a consistent JSON response."""

    def __init__(
        self,
        error_code: str,
        message: str,
        status_code: int = status.HTTP_400_BAD_REQUEST,
        details: dict[str, Any] | None = None,
    ) -> None:
        self.error_code = error_code
        self.message = message
        self.status_code = status_code
        self.details = details or {}
        super().__init__(message)


class InvalidInputError(NoteWiseError):
    """Raised when request parameters or pasted text fail validation."""

    def __init__(self, error_code: str, message: str, details: dict[str, Any] | None = None) -> None:
        super().__init__(error_code, message, status.HTTP_400_BAD_REQUEST, details)


class UnsupportedFileError(NoteWiseError):
    """Raised when an uploaded file has an unsupported extension or format."""

    def __init__(self, message: str, details: dict[str, Any] | None = None) -> None:
        super().__init__("UNSUPPORTED_FILE_TYPE", message, status.HTTP_400_BAD_REQUEST, details)


class FileTooLargeError(NoteWiseError):
    """Raised when an uploaded file exceeds the configured size limit."""

    def __init__(self, message: str, details: dict[str, Any] | None = None) -> None:
        super().__init__("FILE_TOO_LARGE", message, status.HTTP_413_CONTENT_TOO_LARGE, details)


class DocumentParseError(NoteWiseError):
    """Raised when a PDF or TXT document cannot be parsed or contains no readable text."""

    def __init__(self, error_code: str, message: str, details: dict[str, Any] | None = None) -> None:
        super().__init__(error_code, message, status.HTTP_422_UNPROCESSABLE_CONTENT, details)


class AIConfigurationError(NoteWiseError):
    """Raised when required Gemini API configuration is missing or invalid."""

    def __init__(self, message: str = "Gemini API key is not configured.", details: dict[str, Any] | None = None) -> None:
        super().__init__("GEMINI_NOT_CONFIGURED", message, status.HTTP_503_SERVICE_UNAVAILABLE, details)


class AIRateLimitError(NoteWiseError):
    """Raised when the upstream Gemini API rejects a request due to rate or quota limits."""

    def __init__(self, message: str = "Gemini API rate limit exceeded. Please try again shortly.", details: dict[str, Any] | None = None) -> None:
        super().__init__("AI_RATE_LIMIT", message, status.HTTP_429_TOO_MANY_REQUESTS, details)


class AIAuthenticationError(NoteWiseError):
    """Raised when the upstream Gemini API rejects the configured credentials."""

    def __init__(self, message: str = "Gemini API authentication failed. Verify GEMINI_API_KEY.", details: dict[str, Any] | None = None) -> None:
        super().__init__("AI_AUTH_ERROR", message, status.HTTP_502_BAD_GATEWAY, details)


class AIServiceError(NoteWiseError):
    """Raised when an upstream Gemini API request fails unexpectedly."""

    def __init__(self, message: str = "Failed to communicate with Gemini API.", details: dict[str, Any] | None = None) -> None:
        super().__init__("AI_SERVICE_ERROR", message, status.HTTP_502_BAD_GATEWAY, details)


class AIInvalidResponseError(NoteWiseError):
    """Raised when Gemini returns empty, blocked, or schema-invalid output."""

    def __init__(self, message: str, details: dict[str, Any] | None = None) -> None:
        super().__init__("AI_INVALID_RESPONSE", message, status.HTTP_502_BAD_GATEWAY, details)


def register_exception_handlers(app: FastAPI) -> None:
    """Attach structured JSON exception handlers to the FastAPI application."""

    @app.exception_handler(NoteWiseError)
    async def notewise_error_handler(_: Request, exc: NoteWiseError) -> JSONResponse:
        return JSONResponse(
            status_code=exc.status_code,
            content={
                "error_code": exc.error_code,
                "message": exc.message,
                "details": exc.details,
            },
        )

    @app.exception_handler(RequestValidationError)
    async def validation_error_handler(_: Request, exc: RequestValidationError) -> JSONResponse:
        return JSONResponse(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            content={
                "error_code": "REQUEST_VALIDATION_ERROR",
                "message": "Invalid request payload.",
                "details": {"errors": exc.errors()},
            },
        )

    @app.exception_handler(Exception)
    async def unhandled_error_handler(_: Request, __: Exception) -> JSONResponse:
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content={
                "error_code": "INTERNAL_SERVER_ERROR",
                "message": "An unexpected server error occurred.",
                "details": {},
            },
        )
