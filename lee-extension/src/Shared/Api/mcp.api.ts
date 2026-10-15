import { clientV2 } from "./client.api";
import type { McpConnectionInfo } from "~Shared/Types";

/**
 * Raw backend shape. The backend serializes camelCase aliases, but older or
 * proxied responses may use snake_case; both are normalized to the canonical
 * ``McpConnectionInfo`` used across the extension.
 */
interface RawMcpConnectionInfo {
  enabled?: boolean;
  serverUrl?: string | null;
  server_url?: string | null;
  transport?: string;
  auth?: string;
  tools?: string[];
}

export const normalizeConnectionInfo = (
  raw: RawMcpConnectionInfo
): McpConnectionInfo => ({
  enabled: raw.enabled ?? false,
  serverUrl: raw.serverUrl ?? raw.server_url ?? null,
  transport: raw.transport ?? "http",
  auth: raw.auth ?? "oauth",
  tools: raw.tools ?? []
});

export const getMcpConnectionInfo = async (): Promise<McpConnectionInfo> => {
  const response = await clientV2.get<RawMcpConnectionInfo>(
    "/v2/mcp/connection-info"
  );
  return normalizeConnectionInfo(response.data ?? {});
};
