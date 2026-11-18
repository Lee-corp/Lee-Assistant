from datetime import datetime
from pydantic import BaseModel, Field



class UserBase(BaseModel):
    first_name: str | None = None
    last_name: str | None = None
    organization_website: str | None = None


class UserCreate(UserBase):
    first_name: str
    last_name: str


class UserRead(UserBase):
    id: str
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class IntegrationStatus(BaseModel):
    key: str
    is_enabled: bool = Field(..., serialization_alias="isEnabled")
    is_available: bool = Field(..., serialization_alias="isAvailable")
    coming_soon: bool = Field(False, serialization_alias="comingSoon")


class UserInfoResponse(BaseModel):
    id: str
    is_connected_to_sf: bool = Field(..., serialization_alias="isConnectedToSF")
    sf_instance_url: str | None = Field(None, serialization_alias="SFInstanceUrl")
    org_id: str | None = Field(None, serialization_alias="orgId")
    has_modjo_access: bool = Field(False, serialization_alias="hasModjoAccess")
    has_google_account: bool = Field(False, serialization_alias="hasGoogleAccount")
    has_gmail_access: bool = Field(False, serialization_alias="hasGmailAccess")
    gmail_reauth_required: bool = Field(False, serialization_alias="gmailReauthRequired")
    gmail_account: str | None = Field(None, serialization_alias="gmailAccount")
    integrations: list[IntegrationStatus] = Field(default_factory=list)
    has_completed_onboarding: bool = Field(False, serialization_alias="hasCompletedOnboarding")
    created_at: datetime

