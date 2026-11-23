"""Self-contained mailer for the weekly task summary email service.

Intentionally independent from ``lee_shared.services.email`` while reusing the
exact same noreply email configuration (``settings.email.token_path`` and
``settings.email.from_address``) used for password-reset and verification emails.
"""

import asyncio
import base64
import logging
from dataclasses import dataclass
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from email.utils import formataddr, parseaddr
from pathlib import Path

from google.auth.transport.requests import Request
from google.oauth2.credentials import Credentials
from googleapiclient.discovery import build
from jinja2 import Environment, FileSystemLoader, select_autoescape

from lee_shared.core.config import get_settings

logger = logging.getLogger(__name__)

GMAIL_SEND_SCOPES = ["https://www.googleapis.com/auth/gmail.send"]
DEFAULT_SENDER_NAME = "Lee Agent no reply"
DEFAULT_SENDER_EMAIL = "info@lee-agent.com"


def resolve_from_header(configured_from: str | None) -> str:
    """Format the From header as ``Lee Agent no reply <address>``.

    Reuses the address configured in ``settings.email.from_address`` (falling
    back to ``info@lee-agent.com`` if the placeholder ``yourdomain.com`` is
    still set) so Gmail does not override the sender with the account owner's
    personal display name.
    """
    _, parsed_addr = parseaddr(configured_from or "")
    addr = parsed_addr.strip()
    if not addr or addr.lower().endswith("@yourdomain.com"):
        addr = DEFAULT_SENDER_EMAIL
    return formataddr((DEFAULT_SENDER_NAME, addr))


class WeeklyDigestMailerError(Exception):
    """Raised when the weekly digest email cannot be rendered or delivered."""


@dataclass(frozen=True)
class DigestTaskItem:
    id: str
    title: str
    description: str
    date_label: str
    opportunity_name: str | None = None
    client_name: str | None = None


@dataclass(frozen=True)
class WeeklyDigestPayload:
    to_email: str
    first_name: str
    subject: str
    window_label: str
    completed_tasks: list[DigestTaskItem]
    upcoming_tasks: list[DigestTaskItem]
    overdue_tasks: list[DigestTaskItem]


def _default_templates_dir() -> Path:
    return Path(__file__).resolve().parents[2] / "templates"


class WeeklyDigestMailer:
    """Renders and delivers weekly task summary emails via the noreply Gmail token."""

    def __init__(self, templates_dir: str | Path | None = None) -> None:
        resolved_dir = Path(templates_dir) if templates_dir else _default_templates_dir()
        self._jinja = Environment(
            loader=FileSystemLoader(resolved_dir),
            autoescape=select_autoescape(["html", "xml"]),
        )

    def render_html(self, payload: WeeklyDigestPayload) -> str:
        template = self._jinja.get_template("emails/weekly_tasks.html")
        return template.render(
            subject=payload.subject,
            first_name=payload.first_name,
            window_label=payload.window_label,
            completed_tasks=payload.completed_tasks,
            upcoming_tasks=payload.upcoming_tasks,
            overdue_tasks=payload.overdue_tasks,
        )

    def render_text(self, payload: WeeklyDigestPayload) -> str:
        lines: list[str] = [
            f"Hi {payload.first_name or 'there'},",
            "",
            f"Here is your Lee Assistant weekly task recap ({payload.window_label}):",
            "",
            f"COMPLETED IN THE PAST 7 DAYS ({len(payload.completed_tasks)})",
        ]
        if payload.completed_tasks:
            for item in payload.completed_tasks:
                opp = f" [{item.opportunity_name}]" if item.opportunity_name else ""
                lines.append(f"- {item.title}{opp} (completed {item.date_label})")
        else:
            lines.append("- None")

        lines.extend(["", f"COMING UP IN THE NEXT 7 DAYS ({len(payload.upcoming_tasks)})"])
        if payload.upcoming_tasks:
            for item in payload.upcoming_tasks:
                opp = f" [{item.opportunity_name}]" if item.opportunity_name else ""
                lines.append(f"- {item.title}{opp} (due {item.date_label})")
        else:
            lines.append("- None")

        if payload.overdue_tasks:
            lines.extend(["", f"OVERDUE OPEN TASKS ({len(payload.overdue_tasks)})"])
            for item in payload.overdue_tasks:
                opp = f" [{item.opportunity_name}]" if item.opportunity_name else ""
                lines.append(f"- {item.title}{opp} (was due {item.date_label})")

        lines.extend(
            [
                "",
                "Manage this notification anytime in Lee Extension -> Settings.",
            ]
        )
        return "\n".join(lines)

    def _build_gmail_service(self):
        settings = get_settings()
        token_path = Path(settings.email.token_path)
        if not token_path.exists():
            raise WeeklyDigestMailerError(
                f"Noreply email token file not found at {token_path}. "
                "Ensure EMAIL_TOKEN_PATH is configured."
            )

        creds = Credentials.from_authorized_user_file(str(token_path), GMAIL_SEND_SCOPES)
        if creds.expired and creds.refresh_token:
            creds.refresh(Request())

        return build("gmail", "v1", credentials=creds, cache_discovery=False)

    def _send_sync(self, payload: WeeklyDigestPayload) -> None:
        settings = get_settings()
        html = self.render_html(payload)
        text_body = self.render_text(payload)

        msg = MIMEMultipart("alternative")
        msg["From"] = resolve_from_header(settings.email.from_address)
        msg["To"] = payload.to_email
        msg["Subject"] = payload.subject
        msg.attach(MIMEText(text_body, "plain", "utf-8"))
        msg.attach(MIMEText(html, "html", "utf-8"))

        try:
            service = self._build_gmail_service()
            raw_message = base64.urlsafe_b64encode(msg.as_bytes()).decode("utf-8")
            service.users().messages().send(
                userId="me", body={"raw": raw_message}
            ).execute()
            logger.info("Weekly digest email sent to %s: %s", payload.to_email, payload.subject)
        except WeeklyDigestMailerError:
            raise
        except Exception as exc:
            logger.exception("Failed to send weekly digest email to %s", payload.to_email)
            raise WeeklyDigestMailerError(f"Failed to send email: {exc}") from exc

    async def send(self, payload: WeeklyDigestPayload) -> None:
        await asyncio.to_thread(self._send_sync, payload)


_mailer: WeeklyDigestMailer | None = None


def get_weekly_digest_mailer() -> WeeklyDigestMailer:
    global _mailer
    if _mailer is None:
        _mailer = WeeklyDigestMailer()
    return _mailer
