import { clientV2 } from "./client.api";
import type { IntegrationInfo } from "~Shared/Types";

/**
 * Raw backend shape. The backend serializes camelCase aliases, but older or
 * proxied responses may use snake_case; both are normalized to the canonical
 * ``IntegrationInfo`` used across the extension.
 */
interface RawIntegrationStatus {
  key: string;
  isEnabled?: boolean;
  is_enabled?: boolean;
  isAvailable?: boolean;
  is_available?: boolean;
  comingSoon?: boolean;
  coming_soon?: boolean;
}

export const normalizeIntegration = (
  raw: RawIntegrationStatus
): IntegrationInfo => ({
  key: raw.key,
  // Fail-open defaults: treat unknown state as enabled/available so a failed
  // settings load never silently hides an integration.
  isEnabled: raw.isEnabled ?? raw.is_enabled ?? true,
  isAvailable: raw.isAvailable ?? raw.is_available ?? true,
  comingSoon: raw.comingSoon ?? raw.coming_soon ?? false
});

export const getIntegrations = async (): Promise<IntegrationInfo[]> => {
  const response = await clientV2.get<RawIntegrationStatus[]>("/v2/integrations");
  return (response.data ?? []).map(normalizeIntegration);
};

export const setIntegrationEnabled = async (
  key: string,
  enabled: boolean
): Promise<IntegrationInfo> => {
  const response = await clientV2.put<RawIntegrationStatus>(
    `/v2/integrations/${key}`,
    { enabled }
  );
  return normalizeIntegration(response.data);
};

export const completeOnboarding = async (): Promise<void> => {
  await clientV2.post("/v2/integrations/onboarding/complete");
};
