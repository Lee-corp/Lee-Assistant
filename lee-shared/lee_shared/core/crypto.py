"""Symmetric encryption for third-party secrets stored in the database.

Used for OAuth refresh tokens (e.g. Gmail) so they are never persisted in
plaintext. The key comes from ``Settings.token_encryption_key``.
"""

from cryptography.fernet import Fernet, InvalidToken

from lee_shared.core.config import get_settings


class TokenCryptoError(Exception):
    """Raised when a token cannot be encrypted or decrypted."""


def _fernet() -> Fernet:
    key = get_settings().token_encryption_key
    if not key:
        raise TokenCryptoError(
            "TOKEN_ENCRYPTION_KEY is not configured; cannot store third-party tokens."
        )
    try:
        return Fernet(key.encode() if isinstance(key, str) else key)
    except (ValueError, TypeError) as exc:
        raise TokenCryptoError("TOKEN_ENCRYPTION_KEY is not a valid Fernet key.") from exc


def is_crypto_configured() -> bool:
    try:
        _fernet()
        return True
    except TokenCryptoError:
        return False


def encrypt_token(plaintext: str) -> str:
    return _fernet().encrypt(plaintext.encode()).decode()


def decrypt_token(ciphertext: str) -> str:
    try:
        return _fernet().decrypt(ciphertext.encode()).decode()
    except InvalidToken as exc:
        raise TokenCryptoError("Stored token could not be decrypted (key rotated?).") from exc

