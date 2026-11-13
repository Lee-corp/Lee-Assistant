"""Small encryption helpers for OAuth credentials at rest.

Tokens and client secrets are never stored in plaintext. A dedicated Fernet key
can be configured via ``KNOWLEDGE_BASE_OAUTH_ENCRYPTION_KEY``; when it is not
set, a key is derived from the existing session secret (matching the MCP OAuth
storage pattern).
"""

import base64
import hashlib
import logging

from cryptography.fernet import Fernet, InvalidToken

from lee_shared.core.config import get_settings

logger = logging.getLogger(__name__)


def _fernet() -> Fernet:
    settings = get_settings()
    configured = getattr(settings.knowledge_base_oauth, "encryption_key", None)
    if configured:
        return Fernet(configured.encode())

    derived = base64.urlsafe_b64encode(
        hashlib.sha256(settings.session.secret.encode()).digest()
    )
    return Fernet(derived)


def encrypt_secret(value: str | None) -> str | None:
    """Encrypt a secret for storage. ``None`` passes through unchanged."""
    if value is None:
        return None
    return _fernet().encrypt(value.encode()).decode()


def decrypt_secret(value: str | None) -> str | None:
    """Decrypt a stored secret. ``None`` passes through unchanged."""
    if value is None:
        return None
    try:
        return _fernet().decrypt(value.encode()).decode()
    except InvalidToken:
        logger.error(
            "Could not decrypt a knowledge base OAuth secret. The configured "
            "encryption key may have changed; the user must reconnect."
        )
        return None
