from fastapi import FastAPI
from app.routes import router

from fastapi.middleware.cors import CORSMiddleware

from app.database import Base, engine
from app import models

app = FastAPI(
    title="AI Notetaker API",
    description="Audio transcription and AI-powered meeting notes",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

Base.metadata.create_all(bind=engine)

app.include_router(router, prefix="/api")


@app.get("/")
def root():
    return {
        "message": "AI Notetaker API is running",
        "status": "healthy",
    }


@app.get("/health")
def health():
    return {"status": "ok"}