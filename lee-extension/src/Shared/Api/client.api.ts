import axios, { type AxiosInstance } from 'axios';
import { storage } from '~Shared/Config';
import { TOKEN_KEY, REFRESH_TOKEN_KEY } from '~Shared/Constants';

export const BASE_URL = process.env.PLASMO_PUBLIC_API_URL;
export const STATIC_BASE_URL = process.env.PLASMO_PUBLIC_API_STATIC_URL ?? 'https://lee-static.nabil-otsm.dev/';

if (!BASE_URL) {
  throw new Error("Unable to get PLASMO_PUBLIC_API_URL env variable.")
}

export const client: AxiosInstance = axios.create({
  baseURL: BASE_URL,
});

let isRefreshing = false;
let failedQueue: Array<{
  resolve: (value?: any) => void;
  reject: (reason?: any) => void;
}> = [];

const processQueue = (error: any = null, token: string | null = null) => {
  failedQueue.forEach(prom => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve(token);
    }
  });
  
  failedQueue = [];
};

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
  async (error) => {
    const originalRequest = error.config;
    
    if (
      error.response?.status === 401 &&
      !originalRequest._retry &&
      error.response?.data?.message === "Unauthorized"
    ) {
      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        }).then(token => {
          originalRequest.headers['Authorization'] = 'Bearer ' + token;
          return client(originalRequest);
        }).catch(err => {
          return Promise.reject(err);
        });
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        const refreshToken = await storage.get(REFRESH_TOKEN_KEY);
        
        if (!refreshToken) {
          throw new Error('No refresh token available');
        }

        const response = await axios.post(`${BASE_URL}/auth/refresh`, {
          refresh_token: refreshToken
        });

        const { access_token } = response.data;
        
        await storage.set(TOKEN_KEY, access_token);
        
        originalRequest.headers['Authorization'] = 'Bearer ' + access_token;
        
        processQueue(null, access_token);
        isRefreshing = false;
        
        return client(originalRequest);
      } catch (refreshError) {
        processQueue(refreshError, null);
        isRefreshing = false;
        
        await storage.remove(TOKEN_KEY);
        await storage.remove(REFRESH_TOKEN_KEY);
        
        return Promise.reject(refreshError);
      }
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
