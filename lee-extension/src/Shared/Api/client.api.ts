import axios, { type AxiosInstance } from 'axios';
import { storage } from '~Shared/Config';
import { TOKEN_KEY } from '~Shared/Constants';

export const BASE_URL = process.env.PLASMO_PUBLIC_API_URL;
export const STATIC_BASE_URL = process.env.PLASMO_PUBLIC_API_STATIC_URL ?? 'https://lee-static.nabil-otsm.dev/';

if (!BASE_URL) {
  throw new Error("Unable to get PLASMO_PUBLIC_API_URL env variable.")
}

export const client: AxiosInstance = axios.create({
  baseURL: BASE_URL,
});

// Inject the Authorization header to each request if possible
client.interceptors.request.use(async context => {
  const token = await storage.get(TOKEN_KEY);
  if (token) {
    context.headers['Authorization'] = `Bearer ${token}`
  }
  return context
})

client.interceptors.response.use(
  (response) => response,
  (error) => {
    if (
      error.response && 
      error.response.status === 401 &&
      error.response.data?.message === "Unauthorized"
    ) {
      storage.remove(TOKEN_KEY);
    }
    
    if (error.response?.data?.message) {
      const customError = new Error(error.response.data.message);
      customError.name = error.name;
      customError.stack = error.stack;
      return Promise.reject(customError);
    }
    
    return Promise.reject(error);
  }
);
