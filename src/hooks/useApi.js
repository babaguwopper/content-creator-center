import { useState, useCallback, useMemo } from 'react';
import axios from 'axios';
import { buildAuthHeaders, clearStoredSession } from '../lib/auth';
import { API_BASE_URL, buildApiUrl } from '../lib/config';

export function useApi() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const request = useCallback(async (method, path, data, config = {}) => {
    setLoading(true);
    setError(null);
    try {
      const res = await axios({
        method,
        url: buildApiUrl(path),
        data,
        ...config,
        headers: {
          ...buildAuthHeaders(),
          ...(config.headers || {})
        }
      });
      return res.data;
    } catch (err) {
      if ([401, 403].includes(err.response?.status)) {
        clearStoredSession();
      }
      const msg = err.response?.data?.error || err.message;
      setError(msg);
      throw err;
    } finally {
      setLoading(false);
    }
  }, []);

  const get    = useCallback((path, config) => request('get', path, undefined, config), [request]);
  const post   = useCallback((path, data, config) => request('post', path, data, config), [request]);
  const put    = useCallback((path, data, config) => request('put', path, data, config), [request]);
  const del    = useCallback((path, config) => request('delete', path, undefined, config), [request]);

  return useMemo(() => ({ get, post, put, del, loading, error }), [get, post, put, del, loading, error]);
}

export { API_BASE_URL as API };
