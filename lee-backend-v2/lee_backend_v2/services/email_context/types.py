from dataclasses import dataclass, field, asdict
from typing import Literal

EmailSource = Literal["salesforce", "gmail"]
EmailStatus = Literal["ok", "no_contact", "no_emails", "unavailable", "reauth_required", "error"]
EmailDirection = Literal["sent", "received", "unknown"]


@dataclass
class EmailItem:
    direction: EmailDirection
    sender: str
    recipients: list[str]
    date: str  # ISO-8601, UTC
    subject: str
    body: str
    external_id: str | None = None

    def to_dict(self) -> dict:
        return asdict(self)


@dataclass
class ContactInfo:
    emails: list[str] = field(default_factory=list)
    contact_ids: list[str] = field(default_factory=list)

