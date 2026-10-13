import { client } from '@/config/api/client.gen';

/**
 * Admin integration feature flags API.
 *
 * Uses the shared client configured in `src/config/axios.config.ts` (base URL,
 * auth token injection and 401 → clear tokens → /login handling) instead of a
 * standalone axios instance, so session-expiry behaviour matches the rest of
 * the admin app. Once the admin backend is running these calls can be replaced
 * by generated SDK calls via `pnpm openapi`.
 */
export interface AdminIntegration {
  key: string;
  label: string;
  description: string;
  is_enabled: boolean;
  coming_soon: boolean;
  updated_by: string | null;
  updated_at: string | null;
}

export async function listIntegrations(): Promise<AdminIntegration[]> {
  const { data } = await client.instance.get<AdminIntegration[]>('/integrations');
  return data;
}

export async function setIntegrationFlag(
  key: string,
  enabled: boolean,
): Promise<AdminIntegration> {
  const { data } = await client.instance.put<AdminIntegration>(
    `/integrations/${key}`,
    { enabled },
  );
  return data;
}
