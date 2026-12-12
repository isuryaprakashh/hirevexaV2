"""Outgoing email over SMTP.

Email is optional: when SMTP settings are incomplete every send is skipped and
reported as ``{"sent": False, "message": ...}`` instead of raising, so the
application flow never fails because of mail.
"""
from __future__ import annotations

import logging
import smtplib
from email.message import EmailMessage

from config import Config
from parsing.resume_parser import is_valid_email

logger = logging.getLogger(__name__)

_SMTP_TIMEOUT_SECONDS = 20


class EmailService:
    def is_configured(self) -> bool:
        return all([
            Config.SMTP_HOST,
            Config.SMTP_PORT,
            Config.SMTP_USERNAME,
            Config.SMTP_PASSWORD,
            Config.SMTP_FROM_EMAIL,
        ])

    def send_email_with_status(self, to_email: str, subject: str, body: str) -> dict:
        """Send one plain-text email. Never raises; returns ``{"sent", "message"}``."""
        if not to_email:
            return {"sent": False, "message": "Recipient email is empty"}
        # Also blocks header injection: a valid address cannot contain newlines.
        if not is_valid_email(to_email):
            return {"sent": False, "message": "Recipient email address is not valid"}
        if not self.is_configured():
            logger.info("Skipping email send: SMTP settings are incomplete")
            return {"sent": False, "message": "SMTP settings are incomplete"}

        message = EmailMessage()
        message["Subject"] = " ".join(subject.split())
        message["From"] = f"{Config.SMTP_FROM_NAME} <{Config.SMTP_FROM_EMAIL}>"
        message["To"] = to_email
        message.set_content(body)

        try:
            if Config.SMTP_USE_SSL:
                server_factory = smtplib.SMTP_SSL
            else:
                server_factory = smtplib.SMTP
            with server_factory(Config.SMTP_HOST, Config.SMTP_PORT, timeout=_SMTP_TIMEOUT_SECONDS) as server:
                if Config.SMTP_USE_TLS and not Config.SMTP_USE_SSL:
                    server.starttls()
                server.login(Config.SMTP_USERNAME, Config.SMTP_PASSWORD)
                server.send_message(message)
        except (smtplib.SMTPException, OSError) as error:
            logger.error("Email send failed: %s", error)
            return {"sent": False, "message": "Email could not be sent. Check the SMTP settings."}
        logger.info("Email sent")
        return {"sent": True, "message": "Email sent successfully"}


email_service = EmailService()
