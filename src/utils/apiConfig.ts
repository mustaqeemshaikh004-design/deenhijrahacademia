/**
 * Optional API Base URL resolver.
 * When VITE_API_BASE_URL is configured (e.g., for split static hosting pointing
 * to a dedicated Express/Cloud Run backend), relative `/api/*` fetch requests
 * are transparently routed to `${VITE_API_BASE_URL}/api/*` with credentials.
 * Otherwise, relative `/api/*` requests stay same-origin (localhost / Vercel / Cloud Run).
 */
const RAW_BASE = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');

let installed = false;

export function installApiBaseUrlInterceptor(): void {
  if (installed || !RAW_BASE || typeof window === 'undefined' || typeof window.fetch !== 'function') {
    return;
  }
  installed = true;
  const nativeFetch = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    if (typeof input === 'string' && input.startsWith('/api/')) {
      return nativeFetch(`${RAW_BASE}${input}`, {
        credentials: 'include',
        ...init,
      });
    }
    if (input instanceof URL && input.origin === window.location.origin && input.pathname.startsWith('/api/')) {
      return nativeFetch(`${RAW_BASE}${input.pathname}${input.search}`, {
        credentials: 'include',
        ...init,
      });
    }
    return nativeFetch(input, init);
  };
}

export function getConfiguredApiBaseUrl(): string {
  return RAW_BASE;
}
