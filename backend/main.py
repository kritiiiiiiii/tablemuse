from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from mangum import Mangum

from config import get_settings
from routers import (
    arrangements_router,
    events_router,
    guests_router,
    seating_router,
    tables_router,
)
from services import (
    ConflictError,
    NotFoundError,
    RepositoryError,
    ValidationServiceError,
)

settings = get_settings()

app = FastAPI(
    title="TableMuse API",
    description="Intelligent event seating and guest management platform.",
    version="0.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=list(settings.cors_origins),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(NotFoundError)
async def not_found_handler(_request: Request, exc: NotFoundError) -> JSONResponse:
    return JSONResponse(status_code=404, content={"detail": str(exc)})


@app.exception_handler(ConflictError)
async def conflict_handler(_request: Request, exc: ConflictError) -> JSONResponse:
    return JSONResponse(status_code=409, content={"detail": str(exc)})


@app.exception_handler(ValidationServiceError)
async def validation_service_handler(
    _request: Request, exc: ValidationServiceError
) -> JSONResponse:
    content: dict[str, object] = {"detail": exc.message}
    if exc.details is not None:
        content["details"] = exc.details
    return JSONResponse(status_code=422, content=content)


@app.exception_handler(RepositoryError)
async def repository_error_handler(
    _request: Request, _exc: RepositoryError
) -> JSONResponse:
    return JSONResponse(
        status_code=500,
        content={"detail": "An internal persistence error occurred."},
    )


@app.get("/")
async def root():
    return {
        "message": "Welcome to TableMuse API",
        "status": "running",
    }


@app.get("/health")
async def health_check():
    return {
        "status": "healthy",
        "service": "tablemuse-api",
    }


app.include_router(events_router)
app.include_router(guests_router)
app.include_router(tables_router)
app.include_router(seating_router)
app.include_router(arrangements_router)

# AWS Lambda entry point
handler = Mangum(app)
