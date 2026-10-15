from pydantic import BaseModel, Field


class McpConnectionInfo(BaseModel):
    """Everything the client UI needs to connect an external AI tool to Lee.

    ``server_url`` is the public Streamable-HTTP endpoint an MCP client should
    point at; authentication is handled by the MCP OAuth flow, so no secret is
    returned here.
    """

    enabled: bool
    server_url: str | None = Field(None, serialization_alias="serverUrl")
    transport: str = "http"
    auth: str = "oauth"
    tools: list[str] = Field(default_factory=list)
