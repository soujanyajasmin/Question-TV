import os
import smtplib
from email.message import EmailMessage
from typing import Iterable


def send_smtp_email(
    to_addresses: Iterable[str],
    subject: str,
    body: str,
) -> tuple[bool, str]:
    smtp_host = os.getenv("SMTP_HOST", "smtp.gmail.com")
    smtp_port = int(os.getenv("SMTP_PORT", "587"))
    smtp_user = os.getenv("SMTP_USER", "")
    smtp_password = os.getenv("SMTP_PASSWORD", "")
    smtp_from = os.getenv("SMTP_FROM", smtp_user)

    recipients = [addr.strip() for addr in to_addresses if addr and addr.strip()]
    if not recipients:
        return False, "No recipient email addresses provided."

    if not smtp_user or not smtp_password:
        return False, "SMTP_USER or SMTP_PASSWORD is missing in environment variables."

    msg = EmailMessage()
    msg["From"] = smtp_from
    msg["To"] = ", ".join(recipients)
    msg["Subject"] = subject
    msg.set_content(body)

    try:
        if smtp_port == 465:
            with smtplib.SMTP_SSL(smtp_host, smtp_port, timeout=15) as server:
                server.login(smtp_user, smtp_password)
                server.send_message(msg)
        else:
            with smtplib.SMTP(smtp_host, smtp_port, timeout=15) as server:
                server.ehlo()
                server.starttls()
                server.ehlo()
                server.login(smtp_user, smtp_password)
                server.send_message(msg)
        return True, "Email sent successfully."
    except Exception as exc:
        return False, f"SMTP error: {exc}"