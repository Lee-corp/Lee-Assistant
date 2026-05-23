from pydantic import BaseModel, Field


class LoginRequest(BaseModel):
    username: str
    password: str = Field(min_length=6, max_length=100)


class RegisterRequest(BaseModel):
    username: str
    password: str = Field(min_length=6, max_length=100)
    first_name: str = Field(alias="firstName")
    last_name: str = Field(alias="lastName")
    email: str | None = None
    organization_website: str | None = Field(None, alias='organizationWebsite')


class TokenResponse(BaseModel):
    token: str


class AuthTokensResponse(BaseModel):
    access_token: str
    refresh_token: str


class AccessTokenResponse(BaseModel):
    access_token: str


class ValidateResponse(BaseModel):
    username: str
    user_id: str


class RefreshTokenRequest(BaseModel):
    refresh_token: str
