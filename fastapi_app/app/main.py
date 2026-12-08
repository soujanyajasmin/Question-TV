import os
from contextlib import asynccontextmanager
from pathlib import Path

from dotenv import load_dotenv
from fastapi import Depends, FastAPI, HTTPException, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from pydantic import BaseModel, EmailStr

ENV_PATH = Path(__file__).resolve().parent.parent / ".env"
load_dotenv(dotenv_path=ENV_PATH)

from app.auth import (
    create_admin_token,
    generate_and_store_login_code,
    require_admin,
    verify_admin_credentials,
    verify_and_consume_login_code,
)
from app.database.database import init_db
from app.email_service import send_smtp_email
from app.routers import questions


@asynccontextmanager
async def lifespan(app: FastAPI):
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
ADMIN_HTML_PATH = Path(__file__).resolve().parent.parent.parent / "admin.html"


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class VerifyCodeRequest(BaseModel):
    email: EmailStr
    code: str


class NotifyRequest(BaseModel):
    subject: str
    message: str


@app.get("/")
def read_root():
    return {"status": "ok", "message": "Question TV API is running successfully!"}


@app.get("/admin/link")
def generate_admin_link(request: Request):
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


@app.post("/api/v1/admin/login")
def admin_login(data: LoginRequest):
    if not verify_admin_credentials(data.email, data.password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid admin email or password.",
        )

    code = generate_and_store_login_code(data.email, expiry_minutes=5)

    notify_raw = os.getenv("NOTIFY_EMAILS", os.getenv("ADMIN_EMAIL", ""))
    recipients = [addr.strip() for addr in notify_raw.split(",") if addr.strip()]
    if data.email.strip() not in recipients:
        recipients.append(data.email.strip())

    sent, info = send_smtp_email(
        to_addresses=recipients,
        subject="Question TV Admin Verification Code",
        body=(
            f"Admin login verification requested for {data.email}.\n"
            f"Your 3-digit verification code is: {code}\n"
            f"This code expires in 5 minutes."
        ),
    )

    if not sent:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Failed to send verification code email: {info}",
        )

    return {
        "code_sent": True,
        "message": "3-digit verification code generated, saved, and sent via email.",
        "admin_email": data.email.strip().lower(),
    }


@app.post("/api/v1/admin/verify-code")
def admin_verify_code(data: VerifyCodeRequest):
    valid, message = verify_and_consume_login_code(data.email, data.code)
    if not valid:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=message,
        )

    token = create_admin_token(data.email)

    notify_raw = os.getenv("NOTIFY_EMAILS", os.getenv("ADMIN_EMAIL", ""))
    recipients = [addr.strip() for addr in notify_raw.split(",") if addr.strip()]
    if recipients:
        send_smtp_email(
            to_addresses=recipients,
            subject="Question TV Admin Login Alert",
            body=f"Admin login succeeded for {data.email} after code verification.",
        )

    return {
        "access_token": token,
        "token_type": "bearer",
        "admin_email": data.email.strip().lower(),
    }


@app.get("/api/v1/admin/me")
def admin_profile(admin: dict = Depends(require_admin)):
    return {"authenticated": True, "admin": admin["sub"], "role": admin["role"]}


@app.post("/api/v1/admin/send-test-email")
def admin_send_test_email(data: NotifyRequest, admin: dict = Depends(require_admin)):
    notify_raw = os.getenv("NOTIFY_EMAILS", os.getenv("ADMIN_EMAIL", ""))
    recipients = [addr.strip() for addr in notify_raw.split(",") if addr.strip()]
    ok, info = send_smtp_email(
        to_addresses=recipients,
        subject=data.subject,
        body=f"Sent by admin: {admin['sub']}\n\n{data.message}",
    )
    if not ok:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=info,
        )
    return {"sent": True, "detail": info, "recipients": recipients}