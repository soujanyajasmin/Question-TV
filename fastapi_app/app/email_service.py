import json
import os
import urllib.error
import urllib.request
from typing import Iterable


def send_smtp_email(
    to_addresses: Iterable[str],
    subject: str,
    body: str,
) -> tuple[bool, str]:
    api_key = os.getenv("RESEND_API_KEY", "").strip()
    from_addr = (
        os.getenv("SMTP_FROM", "").strip()
        or os.getenv("SMTP_USER", "").strip()
        or "onboarding@resend.dev"
    )

    recipients = [addr.strip() for addr in to_addresses if addr and addr.strip()]
    if not recipients:
        return False, "No recipient email addresses provided."

    if not api_key:
        return False, "RESEND_API_KEY is missing in environment variables."

    payload = {
        "from": from_addr,
        "to": recipients,
        "subject": subject,
        "text": body,
    }

    req = urllib.request.Request(
        "https://api.resend.com/emails",
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
            "User-Agent": "QuestionTV-Backend/1.0",
        },
        method="POST",
    )

    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            if 200 <= resp.status < 300:
                return True, "Email sent successfully."
            return False, f"Email API HTTP {resp.status}"
    except urllib.error.HTTPError as exc:
        err_body = exc.read().decode("utf-8", errors="replace")
        return False, f"Email API error {exc.code}: {err_body}"
    except Exception as exc:
        return False, f"Email request error: {exc}"