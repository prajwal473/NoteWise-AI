"""FastAPI application factory and entrypoint for NoteWise AI."""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import evaluation, health, ingest, prompts, quiz, study
from app.core.config import get_settings
from app.core.errors import register_exception_handlers


def create_app() -> FastAPI:
    """Create and configure the FastAPI application instance."""
    settings = get_settings()

    app = FastAPI(
        title=settings.app_name,
        version=settings.app_version,
        description="NoteWise AI — Prompt Engineering Lecture-Notes Simplifier API",
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.allowed_origins_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    register_exception_handlers(app)

    app.include_router(health.router, prefix="/api")
    app.include_router(ingest.router, prefix="/api")
    app.include_router(prompts.router, prefix="/api")
    app.include_router(study.router, prefix="/api")
    app.include_router(evaluation.router, prefix="/api")
    app.include_router(quiz.router, prefix="/api")

    return app


app = create_app()
