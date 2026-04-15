const ENV_API_BASE_URL = (
  typeof import.meta !== 'undefined' && import.meta.env
    ? (import.meta.env.VITE_API_BASE_URL || import.meta.env.API_BASE_URL || '')
    : ''
) || (
  typeof process !== 'undefined'
    ? (process.env.VITE_API_BASE_URL || process.env.API_BASE_URL || '')
    : ''
);

const trimTrailingSlash = (value = '') => String(value || '').replace(/\/+$/, '');

export function resolveApiBaseUrl() {
  const configured = trimTrailingSlash(ENV_API_BASE_URL);
  if (configured) {
    return configured;
  }

  if (typeof window === 'undefined') {
    return 'http://127.0.0.1:3003';
  }

  const { protocol, hostname, port } = window.location;
  if (port === '3002') {
    return `${protocol}//${hostname}:3003`;
  }

  return '';
}

export const API_BASE_URL = resolveApiBaseUrl();

export function buildApiUrl(path = '') {
  return `${API_BASE_URL}${path}`;
}

export function buildAssetUrl(path = '') {
  if (!path) return '';
  if (/^https?:\/\//i.test(path)) return path;
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE_URL}${normalizedPath}`;
}
