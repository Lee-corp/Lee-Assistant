import axios, { type AxiosInstance } from 'axios';

import { getAccessToken } from '@/hooks/use-auth';

/**
 * Admin integration feature flags API.
 *
 * These are the global runtime switches managed from the admin app. This
 * module mirrors the generated client's auth/baseURL setup; once the admin
 * backend is running it can be replaced by generated SDK calls via
 * `pnpm openapi`.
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

const instance: AxiosInstance = axios.create({
  baseURL: import.meta.env.BACKEND_URL || '/api',
});

instance.interceptors.request.use((config) => {
  const token = getAccessToken();
  if (token) {
    config.headers.set('Authorization', `Bearer ${token}`);
  }
  return config;
});

export async function listIntegrations(): Promise<AdminIntegration[]> {
  const { data } = await instance.get<AdminIntegration[]>('/integrations');
  return data;
}

export async function setIntegrationFlag(
  key: string,
  enabled: boolean,
): Promise<AdminIntegration> {
  const { data } = await instance.put<AdminIntegration>(`/integrations/${key}`, {
    enabled,
  });
  return data;
}
