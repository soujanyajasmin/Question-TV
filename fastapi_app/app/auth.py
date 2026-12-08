import hmac
import os
import random
from datetime import datetime, timedelta, timezone

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.database.database import get_connection

security = HTTPBearer()


def _get_jwt_secret() -> str:
    secret = os.getenv("JWT_SECRET_KEY", "")
    if not secret:
        raise RuntimeError("JWT_SECRET_KEY is not set in environment variables.")
    return secret


def verify_admin_credentials(email: str, password: str) -> bool:
    expected_email = os.getenv("ADMIN_EMAIL", "").strip().lower()
    expected_password = os.getenv("ADMIN_PASSWORD", "")
    if not expected_email or not expected_password:
        return False
    email_ok = hmac.compare_digest(email.strip().lower(), expected_email)
    password_ok = hmac.compare_digest(password, expected_password)
    return email_ok and password_ok


def generate_and_store_login_code(email: str, expiry_minutes: int = 5) -> str:
    normalized_email = email.strip().lower()
    code = f"{random.randint(0, 999):03d}"

    now = datetime.now(timezone.utc)
    expires_at = (now + timedelta(minutes=expiry_minutes)).isoformat()
    created_at = now.isoformat()

    conn = get_connection()
    cursor = conn.cursor()

    cursor.execute(
        "UPDATE admin_login_codes SET used = 1 WHERE email = ? AND used = 0",
        (normalized_email,),
    )
    cursor.execute(
        """
        INSERT INTO admin_login_codes (email, code, expires_at, used, created_at)
        VALUES (?, ?, ?, 0, ?)
        """,
        (normalized_email, code, expires_at, created_at),
    )

    conn.commit()
    conn.close()
    return code


def verify_and_consume_login_code(email: str, submitted_code: str) -> tuple[bool, str]:
    normalized_email = email.strip().lower()
    cleaned_code = submitted_code.strip()

    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute(
        """
        SELECT id, code, expires_at, used
        FROM admin_login_codes
        WHERE email = ? AND used = 0
        ORDER BY id DESC
        LIMIT 1
        """,
        (normalized_email,),
    )
    row = cursor.fetchone()

    if not row:
        conn.close()
        return False, "No active verification code found. Please request a new code."

    expires_at = datetime.fromisoformat(row["expires_at"])
    if datetime.now(timezone.utc) > expires_at:
        cursor.execute("UPDATE admin_login_codes SET used = 1 WHERE id = ?", (row["id"],))
        conn.commit()
        conn.close()
        return False, "Verification code has expired. Please request a new code."

    if not hmac.compare_digest(cleaned_code, str(row["code"])):
        conn.close()
        return False, "Invalid verification code."

    cursor.execute("UPDATE admin_login_codes SET used = 1 WHERE id = ?", (row["id"],))
    conn.commit()
    conn.close()
    return True, "Code verified."


def create_admin_token(email: str, expires_hours: int = 12) -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "sub": email.strip().lower(),
        "role": "admin",
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(hours=expires_hours)).timestamp()),
    }
    return jwt.encode(payload, _get_jwt_secret(), algorithm="HS256")


def require_admin(
    credentials: HTTPAuthorizationCredentials = Depends(security),
) -> dict:
    token = credentials.credentials
    try:
        payload = jwt.decode(token, _get_jwt_secret(), algorithms=["HS256"])
    except jwt.ExpiredSignatureError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Admin session expired. Please log in again.",
        )
    except jwt.PyJWTError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid admin token.",
        )

    if payload.get("role") != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin access required.",
        )
    return payload