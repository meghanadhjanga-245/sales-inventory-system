"""SMTP delivery with an in-database outbox.

Delivery never raises: a failed send is recorded as ``failed`` so the order
transaction, which has already committed, is not affected.
"""

from __future__ import annotations

import logging
import smtplib
from email.message import EmailMessage
from email.utils import formataddr

from sqlalchemy.orm import Session

from ..config import settings
from ..models import EmailLog, EmailStatus

logger = logging.getLogger("app.mail")


def _deliver(to_email: str, subject: str, body: str) -> tuple[EmailStatus, str | None]:
    if not settings.smtp_configured:
        logger.info("email simulated to=%s subject=%s", to_email, subject)
        return EmailStatus.simulated, None

    message = EmailMessage()
    message["From"] = formataddr(("Northwind Home Goods", settings.smtp_from))
    message["To"] = to_email
    message["Subject"] = subject
    message.set_content(body)

    try:
        with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=10) as server:
            if settings.smtp_starttls:
                server.starttls()
            if settings.smtp_username:
                server.login(settings.smtp_username, settings.smtp_password)
            server.send_message(message)
    except (smtplib.SMTPException, OSError) as exc:  # network errors must not break the request
        logger.warning("email delivery failed to=%s error=%s", to_email, exc)
        return EmailStatus.failed, str(exc)[:500]

    return EmailStatus.sent, None


def send_email(
    db: Session,
    *,
    to_email: str,
    subject: str,
    body: str,
    category: str,
    order_id: int | None = None,
) -> EmailLog:
    status, error = _deliver(to_email, subject, body)
    log = EmailLog(
        order_id=order_id,
        to_email=to_email,
        subject=subject,
        body=body,
        category=category,
        status=status,
        error=error,
    )
    db.add(log)
    db.commit()
    return log
