import { client } from './api/client.gen';
import { clearTokens, getAccessToken } from '@/hooks/use-auth';

client.setConfig({
  baseURL: import.meta.env.BACKEND_URL || '/api',
});

client.instance.interceptors.request.use((config) => {
  const token = getAccessToken();
  if (token) {
    config.headers.set('Authorization', `Bearer ${token}`);
  }
  return config;
});

client.instance.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error?.response?.status === 401) {
      clearTokens();
      if (window.location.pathname !== '/login') {
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  },
);
