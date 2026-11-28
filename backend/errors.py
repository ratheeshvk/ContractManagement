"""Shared error types. Services raise them; main.py turns them into HTTP responses.
Body shape for every error: {"error": {"code", "message", "status"}}"""
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException

_HTTP_CODES = {401: "UNAUTHENTICATED", 403: "FORBIDDEN", 404: "NOT_FOUND",
               405: "METHOD_NOT_ALLOWED", 409: "CONFLICT"}


class DomainError(Exception):
    http_status = 400

    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code, self.message = code, message


class BusinessRuleError(DomainError):
    http_status = 400


class UnauthorizedError(DomainError):
    http_status = 401


class ForbiddenError(DomainError):
    http_status = 403


class NotFoundError(DomainError):
    http_status = 404


class ConflictError(DomainError):
    http_status = 409


def _body(status: int, code: str, message: str, fields=None) -> dict:
    err = {"code": code, "message": message, "status": status}
    if fields:
        err["fields"] = fields
    return {"error": err}


def install_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(DomainError)
    async def _domain(_: Request, exc: DomainError):
        return JSONResponse(status_code=exc.http_status,
                            content=_body(exc.http_status, exc.code, exc.message))

    @app.exception_handler(HTTPException)
    async def _http(_: Request, exc: HTTPException):
        code = _HTTP_CODES.get(exc.status_code, "ERROR")
        return JSONResponse(status_code=exc.status_code,
                            content=_body(exc.status_code, code, str(exc.detail)))

    @app.exception_handler(RequestValidationError)
    async def _validation(_: Request, exc: RequestValidationError):
        # The story asks for 400 (FastAPI's default is 422) and "show which field is wrong".
        fields = [{"field": ".".join(str(p) for p in e["loc"] if p not in ("body", "query", "path")),
                   "message": e["msg"].removeprefix("Value error, ")} for e in exc.errors()]
        msg = f'{fields[0]["field"] or "request"}: {fields[0]["message"]}'
        return JSONResponse(status_code=400, content=_body(400, "VALIDATION_ERROR", msg, fields))
