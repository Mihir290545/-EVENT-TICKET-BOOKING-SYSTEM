const API_BASE =
  import.meta.env.VITE_API_BASE_URL ??
  (import.meta.env.PROD ? 'https://vyora-backend-lpt6.onrender.com/api' : '/api');

// Held strictly in JS memory (never localStorage or sessionStorage) to support cross-origin HTTPS deployments alongside HttpOnly cookies.
let inMemoryAccessToken: string | null = null;
let inMemoryCsrfToken: string | null = null;

export function clearInMemoryAuth(): void {
  inMemoryAccessToken = null;
  inMemoryCsrfToken = null;
}

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function getCsrfCookie(): string | null {
  if (typeof document === 'undefined') {
    return null;
  }
  const match = document.cookie
    .split('; ')
    .find((row) => row.startsWith('vyora_csrf='));
  return match ? decodeURIComponent(match.split('=')[1] ?? '') : null;
}

function syncSessionMetadata(data: Record<string, unknown>): void {
  if (typeof data.accessToken === 'string' && data.accessToken.length > 0) {
    inMemoryAccessToken = data.accessToken;
  }
  if (typeof data.csrfToken === 'string' && data.csrfToken.length > 0) {
    inMemoryCsrfToken = data.csrfToken;
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  retryOn401 = true,
): Promise<T> {
  const method = (options.method ?? 'GET').toUpperCase();
  const headers = new Headers(options.headers);

  if (!headers.has('Content-Type') && options.body !== undefined) {
    headers.set('Content-Type', 'application/json');
  }

  if (inMemoryAccessToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${inMemoryAccessToken}`);
  }

  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    const csrf = getCsrfCookie() ?? inMemoryCsrfToken;
    if (csrf) {
      headers.set('X-CSRF-Token', csrf);
    }
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    method,
    headers,
    credentials: 'include',
  });

  if (response.status === 401 && retryOn401 && !path.startsWith('/auth/')) {
    const csrf = getCsrfCookie() ?? inMemoryCsrfToken;
    const refreshRes = await fetch(`${API_BASE}/auth/refresh`, {
      method: 'POST',
      headers: csrf ? { 'X-CSRF-Token': csrf } : undefined,
      credentials: 'include',
    });
    if (refreshRes.ok) {
      const refreshText = await refreshRes.text();
      if (refreshText) {
        syncSessionMetadata(JSON.parse(refreshText) as Record<string, unknown>);
      }
      return apiRequest<T>(path, options, false);
    }
    clearInMemoryAuth();
  }

  const text = await response.text();
  const data = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  if (response.ok) {
    syncSessionMetadata(data);
  }
  if (path === '/auth/logout') {
    clearInMemoryAuth();
  }

  if (!response.ok) {
    const errObj = data.error as
      | { code?: string; message?: string; details?: unknown }
      | undefined;
    throw new ApiClientError(
      response.status,
      errObj?.code ?? 'REQUEST_FAILED',
      errObj?.message ?? 'Request failed. Please try again.',
      errObj?.details,
    );
  }

  return data as T;
}
