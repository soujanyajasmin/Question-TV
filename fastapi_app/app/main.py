import os
from pathlib import Path
from contextlib import asynccontextmanager
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from app.database.database import init_db
from app.routers import questions


@asynccontextmanager
async def lifespan(app: FastAPI):
    # initialize database tables, migrations, and sample data on startup
    init_db()
    yield


app = FastAPI(lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(questions.router)

ADMIN_PORTAL_URL = os.getenv("ADMIN_PORTAL_URL", "").strip()
ADMIN_HTML_PATH = Path(__file__).resolve().parent / "admin.html"


@app.get("/")
def read_root():
    return {"status": "ok", "message": "Question TV API is running successfully!"}


@app.get("/admin/link")
def generate_admin_link(request: Request):
    # Set ADMIN_PORTAL_URL in Render/env if admin.html is hosted on your frontend domain;
    # otherwise it generates the /admin route on the active backend URL.
    if ADMIN_PORTAL_URL:
        admin_url = ADMIN_PORTAL_URL
    else:
        base_url = str(request.base_url).rstrip("/")
        admin_url = f"{base_url}/admin"

    return {"admin_url": admin_url}


@app.get("/admin")
def serve_admin_desk():
    if ADMIN_HTML_PATH.exists():
        return FileResponse(ADMIN_HTML_PATH)
    return JSONResponse(
        status_code=404,
        content={"detail": "admin.html not found on backend. Open your hosted admin.html URL directly."},
    )