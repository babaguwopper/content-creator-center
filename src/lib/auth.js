export const AUTH_STORAGE_KEY = 'content-creator-center-auth-session';
export const AUTH_CHANGE_EVENT = 'content-creator-center-auth-change';

const dispatchAuthChange = () => {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(AUTH_CHANGE_EVENT));
};

export function getStoredSession() {
  if (typeof window === 'undefined') return null;

  try {
    const raw = window.localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;

    const parsed = JSON.parse(raw);
    if (!parsed?.token || !parsed?.user) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function setStoredSession(session) {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
  dispatchAuthChange();
}

export function clearStoredSession() {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(AUTH_STORAGE_KEY);
  dispatchAuthChange();
}

export function buildAuthHeaders(token = getStoredSession()?.token) {
  return token ? { Authorization: `Bearer ${token}` } : {};
}
