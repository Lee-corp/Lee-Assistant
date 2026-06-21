import base64
import logging
import asyncio
from pathlib import Path
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText

from google.auth.transport.requests import Request
from google.oauth2.credentials import Credentials
from googleapiclient.discovery import build
from googleapiclient.errors import HttpError
from jinja2 import Environment, FileSystemLoader, select_autoescape

from lee_shared.core.config import get_settings

logger = logging.getLogger(__name__)


# If modifying these scopes, delete the file token.json.
# 'gmail.send' allows sending emails but not reading inbox data (safer scope)
SCOPES = ["https://www.googleapis.com/auth/gmail.send"]


class EmailService:
    def __init__(self, templates_dir: str | Path):
        self._jinja = Environment(
            loader=FileSystemLoader(templates_dir),
            autoescape=select_autoescape(["html", "xml"]),
        )
        self._init_gmail_service()

    def render(self, template_name: str, **context) -> str:
        template = self._jinja.get_template(template_name)
        return template.render(**context)

    async def send_verification_otp(self, to_email: str, otp_code: str, first_name: str) -> None:
        html = self.render("emails/verification.html", otp_code=otp_code, first_name=first_name)
        subject = "Verify your email address"
        await self._send(to_email, subject, html)

    async def send_password_reset(self, to_email: str, reset_token: str, first_name: str) -> None:
        settings = get_settings()
        reset_url = f"{settings.app_url}/reset-password?token={reset_token}"
        html = self.render("emails/password_reset.html", reset_url=reset_url, first_name=first_name)
        subject = "Reset your password"
        await self._send(to_email, subject, html)

    async def send_welcome(self, to_email: str, first_name: str) -> None:
        html = self.render("emails/welcome.html", first_name=first_name)
        subject = "Welcome to Lee Corp!"
        await self._send(to_email, subject, html)

    def _init_gmail_service(self):
        """Authenticates the user and returns an authorized Gmail API service instance."""
        settings = get_settings()
        token_path = Path(settings.email.token_path)

        if not token_path.exists():
            raise RuntimeError(
                f"Gmail token file not found at {token_path}."
                "Run `uv run python scripts/generate_email_sending_token.py` first."
            )

        self.creds = Credentials.from_authorized_user_file(token_path, SCOPES)

        self.service = build("gmail", "v1", credentials=self.creds)

    def _send_sync(self, to_email: str, subject: str, html: str) -> None:
        settings = get_settings()
        msg = MIMEMultipart("alternative")
        msg["From"] = settings.email.from_address
        msg["To"] = to_email
        msg["Subject"] = subject
        msg.attach(MIMEText(html, "html"))

        try:
            raw_message = base64.urlsafe_b64encode(msg.as_bytes()).decode("utf-8")

            self.service.users().messages().send(userId="me", body={"raw": raw_message}).execute()

            logger.info("Email sent to %s: %s", to_email, subject)
        except Exception:
            logger.exception("Failed to send email to %s: %s", to_email, subject)
            raise

    async def _send(self, to_email: str, subject: str, html: str) -> None:
        await asyncio.to_thread(self._send_sync, to_email, subject, html)


_email_service: EmailService | None = None


def get_email_service() -> EmailService:
    global _email_service
    if _email_service is None:
        templates_dir = Path(__file__).parent.parent.parent.parent / "lee-backend-v2" / "lee_backend_v2" / "templates"
        _email_service = EmailService(templates_dir)
    return _email_service
