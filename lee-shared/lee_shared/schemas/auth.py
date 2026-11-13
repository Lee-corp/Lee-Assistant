import re

from pydantic import BaseModel, Field, field_validator


class LoginRequest(BaseModel):
    username: str
    password: str = Field(min_length=6, max_length=100)


class RegisterRequest(BaseModel):
    # username: str # You cannot register with username anymore
    email: str
    password: str = Field(min_length=6, max_length=100)
    first_name: str = Field(alias="firstName")
    last_name: str = Field(alias="lastName")
    organization_website: str | None = Field(None, alias='organizationWebsite')


class TokenResponse(BaseModel):
    token: str


class AuthTokensResponse(BaseModel):
    access_token: str
    refresh_token: str
    requires_verification: bool = False


class AccessTokenResponse(BaseModel):
    access_token: str


class RefreshTokenResponse(BaseModel):
    access_token: str
    refresh_token: str


class ValidateResponse(BaseModel):
    username: str
    user_id: str


class RefreshTokenRequest(BaseModel):
    refresh_token: str


class ForgotPasswordRequest(BaseModel):
    email: str


class ResetPasswordRequest(BaseModel):
    token: str
    new_password: str = Field(min_length=8, max_length=100)

    @field_validator("new_password")
    @classmethod
    def validate_password_strength(cls, value: str) -> str:
        if not re.search(r"[A-Z]", value):
            raise ValueError("Password must contain at least one uppercase letter")
        if not re.search(r"[a-z]", value):
            raise ValueError("Password must contain at least one lowercase letter")
        if not re.search(r"[0-9]", value):
            raise ValueError("Password must contain at least one number")
        return value


class VerifyEmailRequest(BaseModel):
    otp_code: str


class GoogleLoginResponse(BaseModel):
    access_token: str
    refresh_token: str
    is_new_user: bool = False
