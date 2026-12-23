import axios from 'axios';

function resolveApiBase() {
  const raw = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');
  if (!raw) {
    if (import.meta.env.PROD) {
      console.warn('[JANSEVASAMITI] VITE_API_URL is not set; falling back to same-origin /api.');
    }
    return '/api';
  }
  return raw.endsWith('/api') ? raw : `${raw}/api`;
}

const API_BASE = resolveApiBase();

// Keep access token & vault unlock token strictly in JS memory (never localStorage)
let inMemoryAccessToken = null;
let inMemoryVaultToken = null;
let onUnauthorizedCallback = null;

export function setAccessToken(token) {
  inMemoryAccessToken = token || null;
}

export function getAccessToken() {
  return inMemoryAccessToken;
}

export function setVaultToken(token) {
  inMemoryVaultToken = token || null;
}

export function getVaultToken() {
  return inMemoryVaultToken;
}

export function setUnauthorizedHandler(fn) {
  onUnauthorizedCallback = fn;
}

export const api = axios.create({
  baseURL: API_BASE,
  withCredentials: true,
  headers: {
    'X-Requested-With': 'JANSEVASAMITI',
  },
});

api.interceptors.request.use((config) => {
  if (inMemoryAccessToken) {
    config.headers.Authorization = `Bearer ${inMemoryAccessToken}`;
  }
  if (inMemoryVaultToken) {
    config.headers['X-Vault-Token'] = inMemoryVaultToken;
  }
  return config;
});

let refreshPromise = null;

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config;
    const status = error.response?.status;
    const code = error.response?.data?.code;

    // Attempt one silent refresh on expired access token (skip auth/refresh/login routes)
    if (
      status === 401 &&
      !original?._retry &&
      code !== 'INVALID_CREDENTIALS' &&
      code !== 'CONFIG_REQUIRED' &&
      !String(original?.url || '').includes('/auth/refresh') &&
      !String(original?.url || '').includes('/auth/login')
    ) {
      original._retry = true;
      try {
        if (!refreshPromise) {
          refreshPromise = api.post('/auth/refresh').finally(() => {
            refreshPromise = null;
          });
        }
        const res = await refreshPromise;
        const nextToken = res.data?.data?.accessToken;
        if (nextToken) {
          setAccessToken(nextToken);
          original.headers.Authorization = `Bearer ${nextToken}`;
          return api(original);
        }
      } catch {
        setAccessToken(null);
        setVaultToken(null);
        if (onUnauthorizedCallback) onUnauthorizedCallback();
      }
    }

    return Promise.reject(error);
  }
);

export function getApiErrorMessage(err, fallback = 'Something went wrong.') {
  return err?.response?.data?.message || err?.message || fallback;
}
