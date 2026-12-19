// Axios instance with normalized /api base URL and auto-refresh interceptor.
import axios from 'axios';

function resolveApiBase() {
  const raw = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');
  if (!raw) {
    // Dev/same-origin proxy (Vite proxy, Vercel/Netlify rewrite, Nginx)
    return '/api';
  }
  return raw.endsWith('/api') ? raw : `${raw}/api`;
}

export const API_BASE = resolveApiBase();

export function resolveWsBase() {
  const explicit = (import.meta.env.VITE_WS_URL || '').trim().replace(/\/+$/, '');
  if (explicit) return explicit;
  const apiEnv = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');
  if (apiEnv) {
    return apiEnv.replace(/\/api$/, '').replace(/^http/, 'ws');
  }
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const port = window.location.port ? `:${window.location.port}` : '';
  return `${protocol}//${window.location.hostname}${port}`;
}

const api = axios.create({ baseURL: API_BASE, timeout: 45000 });

api.interceptors.request.use(async (config) => {
  const { useAuthStore } = await import('../store/authStore');
  const token = useAuthStore.getState().getToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

let refreshing = null;
api.interceptors.response.use(
  (res) => res,
  async (err) => {
    const url = err.config?.url || '';
    const isAuthCall =
      url.includes('auth/login') ||
      url.includes('auth/register') ||
      url.includes('auth/refresh');
    if (err.response?.status !== 401 || err.config?._retry || isAuthCall) {
      return Promise.reject(err);
    }
    err.config._retry = true;
    if (!refreshing) {
      const { useAuthStore } = await import('../store/authStore');
      refreshing = useAuthStore
        .getState()
        .refreshAccessToken()
        .finally(() => {
          refreshing = null;
        });
    }
    try {
      await refreshing;
      const { useAuthStore } = await import('../store/authStore');
      const newToken = useAuthStore.getState().getToken();
      if (newToken) err.config.headers.Authorization = `Bearer ${newToken}`;
      return api(err.config);
    } catch {
      const { useAuthStore } = await import('../store/authStore');
      await useAuthStore.getState().logout();
      if (window.location.pathname !== '/login') {
        window.location.href = '/login';
      }
      return Promise.reject(err);
    }
  }
);

export default api;
