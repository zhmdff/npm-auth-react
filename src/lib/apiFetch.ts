import { AuthResult } from "../types";

export type FetchOptions = {
  /**
   * HTTP method. PATCH is included to support admin endpoints
   * exposed by Zhmdff.Auth (e.g. /admin/users/{id}/roles).
   */
  method?: "GET" | "POST" | "PUT" | "DELETE" | "PATCH";
  body?: unknown;
  token?: string | null;
  onTokenRefresh?: (token: string) => void;
  onAuthFail?: () => void;
  apiUrl?: string;
  authUrl?: string;
  /**
   * Extra headers to merge into the request. Authorization and
   * Content-Type headers set by this helper take precedence.
   */
  headers?: Record<string, string>;
  /**
   * When true, disables the automatic refresh-on-401 behavior.
   * Useful for auth endpoints themselves (/auth/login, /auth/refresh, /auth/logout).
   */
  disableAutoRefresh?: boolean;
  /**
   * If true (default), returns res.json(). 
   * If false, returns the raw Response object (useful for blobs/files).
   */
  handleJsonResponse?: boolean;
  /** @internal */
  _retryCount?: number;
  timeoutMs?: number;
  signal?: AbortSignal;
};

const DEFAULT_TIMEOUT_MS = 15000;

/**
 * Thrown by refreshSession when the refresh request could not reach the server
 * (network drop, timeout, 5xx) — as opposed to the server explicitly rejecting
 * the refresh token. Callers must NOT treat this as "log the user out": the
 * session may still be valid, just unreachable right now.
 */
export class RefreshNetworkError extends Error {
  constructor() {
    super("Token refresh could not reach the server");
    this.name = "RefreshNetworkError";
  }
}

export async function apiFetch<T = unknown>(endpoint: string, options: FetchOptions = {}): Promise<T> {
  const { 
    method = "GET", 
    body, 
    token, 
    onTokenRefresh, 
    onAuthFail,
    apiUrl = "/api",
    authUrl = "/auth",
    headers: extraHeaders,
    disableAutoRefresh = false,
    handleJsonResponse = true,
    _retryCount = 0,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    signal,
  } = options;

  const isFormData = body instanceof FormData || (body && body.constructor && body.constructor.name === "FormData");

  const headers: Record<string, string> = {
    ...(!isFormData ? { "Content-Type": "application/json" } : {}),
    ...(extraHeaders || {}),
  };

  // CSRF Protection
  if (typeof document !== "undefined") {
    const xsrfToken = document.cookie
      .split("; ")
      .find((row) => row.startsWith("XSRF-TOKEN="))
      ?.split("=")[1];

    if (xsrfToken) {
      headers["X-CSRF-TOKEN"] = decodeURIComponent(xsrfToken);
    }
  }

  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const config: RequestInit = {
    method,
    headers,
    credentials: "include",
  };

  if (body && method !== "GET") {
    if (isFormData) {
      config.body = body as BodyInit;
    } else {
      config.body = typeof body === "string" ? body : JSON.stringify(body);
    }
  }

  const res = await fetchWithTimeout(`${apiUrl}${endpoint}`, config, timeoutMs, signal);

  if (!disableAutoRefresh && res.status === 401 && token && onTokenRefresh) {
    if (_retryCount >= 1) {
      onAuthFail?.();
      throw new Error("Session expired (retry limit reached)");
    }
    // Pass the original headers to handleTokenRefresh so it can update them for the retry
    return handleTokenRefresh<T>(endpoint, { ...options, _retryCount: _retryCount + 1 }, config, headers);
  }

  if (!res.ok) {
    throw await parseApiError(res);
  }

  if (!handleJsonResponse) {
    return res as unknown as T;
  }

  return parseSafeJson<T>(res);
}

/**
 * Safely parses JSON response, handling empty bodies.
 */
async function parseSafeJson<T>(res: Response): Promise<T> {
  const text = await res.text();
  if (!text) {
    // For void/empty responses, return a default success object
    return { Success: true } as T;
  }

  try {
    return JSON.parse(text) as T;
  } catch (err) {
    throw new Error("Failed to parse response JSON");
  }
}

/**
 * Parses an error response from the API, handling standard formats and validation problems.
 */
export class ApiError extends Error {
  status?: number;
  data?: unknown;

  constructor(message: string, status?: number, data?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.data = data;
  }
}

async function parseApiError(res: Response): Promise<Error> {
  if (res.status >= 500) {
    // Keep the user-facing message generic, but attach the (capped) server body as `data`
    // so error reporters can log what the server actually answered. Never shown to users.
    let raw: string | undefined;
    try {
      raw = (await res.text()).slice(0, 2000);
    } catch {
      raw = undefined;
    }
    return new ApiError("An unexpected error occurred. Please try again.", res.status, raw || undefined);
  }

  const errorText = await res.text();
  let errorMessage = "An error occurred";
  let errorData: unknown;

  try {
    const errorJson = JSON.parse(errorText);
    errorData = errorJson.Data ?? errorJson.data;

    // Prioritize the backend's standard "error" field (e.g. {"error": "..."})
    if (errorJson.error) {
      errorMessage = errorJson.error;
    }
    // Handle standard ASP.NET ValidationProblem (errors: { field: [ "err1" ] })
    else if (errorJson.Errors && typeof errorJson.Errors === 'object') {
      const errorEntries = Object.entries(errorJson.Errors);
      if (errorEntries.length > 0) {
        errorMessage = errorEntries
          .map(([field, msgs]) => `${field}: ${(msgs as string[]).join(", ")}`)
          .join("; ");
      }
    } else {
      errorMessage = errorJson.ErrorMessage || errorJson.Message || errorJson.Error || errorMessage;
    }
  } catch {
    errorMessage = errorText || errorMessage;
  }

  return new ApiError(errorMessage, res.status, errorData);
}

/**
 * Global promise-based lock for token refresh operations.
 * This ensures that multiple simultaneous 401 responses or mount-time checks
 * only trigger a single refresh request to the backend.
 */
const refreshLocks = new Map<string, Promise<AuthResult | null>>();

// ── Cross-tab refresh coordination ──────────────────────────────────────────

const LOCK_KEY_PREFIX = "auth_refresh_lock_";
const LOCK_TTL_MS = 5000;
const BROADCAST_CHANNEL_NAME = "auth_refresh";

const isBrowser =
  typeof window !== "undefined" && typeof localStorage !== "undefined";

function getLockKey(authUrl: string): string {
  return `${LOCK_KEY_PREFIX}${authUrl.trim().toLowerCase()}`;
}

function acquireLock(authUrl: string): boolean {
  if (!isBrowser) return true;
  const key = getLockKey(authUrl);
  const raw = localStorage.getItem(key);
  if (raw) {
    try {
      const { lockedAt } = JSON.parse(raw) as { lockedAt: number };
      if (Date.now() - lockedAt < LOCK_TTL_MS) return false;
    } catch {
      // corrupt entry — overwrite
    }
  }
  localStorage.setItem(key, JSON.stringify({ lockedAt: Date.now() }));
  return true;
}

function releaseLock(authUrl: string): void {
  if (!isBrowser) return;
  localStorage.removeItem(getLockKey(authUrl));
}

function waitForBroadcast(authUrl: string, timeoutMs: number): Promise<string | null> {
  return new Promise((resolve) => {
    let channel: InstanceType<typeof BroadcastChannel> | null = null;
    const timer = setTimeout(() => {
      channel?.close();
      resolve(null);
    }, timeoutMs);

    try {
      channel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
      channel.onmessage = (e: MessageEvent) => {
        const data = e.data as { type?: string; authUrl?: string; token?: string };
        if (
          data?.type === "token-refreshed" &&
          data.authUrl?.trim().toLowerCase() === authUrl.trim().toLowerCase()
        ) {
          clearTimeout(timer);
          channel?.close();
          resolve(data.token ?? null);
        }
      };
    } catch {
      clearTimeout(timer);
      resolve(null);
    }
  });
}

function broadcastToken(authUrl: string, token: string): void {
  try {
    const channel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
    channel.postMessage({ type: "token-refreshed", authUrl, token });
    channel.close();
  } catch {
    // silent fallback
  }
}

/**
 * Shared refresh logic used by both AuthContext (on mount) and apiFetch (on 401).
 * Ensures only one request is in-flight per tab (refreshLocks) and coordinates
 * across tabs via a localStorage mutex + BroadcastChannel token sharing.
 */
export async function refreshSession(
  authUrl: string,
  endpoint: string = "/refresh"
): Promise<AuthResult | null> {
  const lockKey = authUrl.trim().toLowerCase();

  // Fast path: already refreshing in this tab
  const existing = refreshLocks.get(lockKey);
  if (existing) return existing;

  // Cross-tab: check if another tab holds the lock
  if (isBrowser && !acquireLock(authUrl)) {
    const token = await waitForBroadcast(authUrl, LOCK_TTL_MS);
    if (token) return { AccessToken: token, Success: true } as AuthResult;
    // Timeout — fall through to own refresh (lock may now be stale)
  }

  const refreshPromise = (async () => {
    try {
      const refreshRes = await fetchWithTimeout(
        `${authUrl}${endpoint}`,
        { method: "POST", credentials: "include" },
        DEFAULT_TIMEOUT_MS
      );

      if (refreshRes.ok) {
        const result = await parseSafeJson<AuthResult>(refreshRes);
        if (result?.AccessToken && isBrowser) {
          broadcastToken(authUrl, result.AccessToken);
        }
        return result;
      }
      // Server explicitly rejected the refresh (expired/invalid/revoked) — real logout.
      // The /auth/refresh endpoint responds 400 for a rejected token (not 401/403).
      if (
        refreshRes.status === 400 ||
        refreshRes.status === 401 ||
        refreshRes.status === 403
      )
        return null;
      // Any other server response (5xx, etc.) is not proof the session is invalid —
      // matches RefreshNetworkError's documented contract (network drop, timeout, 5xx),
      // so both checkAuth's retry loop and handleTokenRefresh's onAuthFail guard treat
      // "backend unreachable/not ready" the same as "can't reach it at all" and don't
      // force a logout on a transient 503 (e.g. agent still mid DB-migration).
      console.error(`Token refresh request failed: server returned ${refreshRes.status}`);
      throw new RefreshNetworkError();
    } catch (err) {
      if (err instanceof RefreshNetworkError) throw err;
      // Network/timeout failure — session may still be valid, don't force logout.
      console.error("Token refresh request failed:", err);
      throw new RefreshNetworkError();
    } finally {
      refreshLocks.delete(lockKey);
      if (isBrowser) releaseLock(authUrl);
    }
  })();

  refreshLocks.set(lockKey, refreshPromise);
  return refreshPromise;
}

async function handleTokenRefresh<T>(
  endpoint: string,
  options: FetchOptions,
  config: RequestInit,
  headers: Record<string, string>
) {
  const { onTokenRefresh, onAuthFail, authUrl = "/auth", apiUrl = "/api", timeoutMs = DEFAULT_TIMEOUT_MS, signal } = options;

  let result: AuthResult | null;
  try {
    // 1. Wait for the shared refresh lock
    result = await refreshSession(authUrl);
  } catch (err) {
    if (err instanceof RefreshNetworkError) {
      // Couldn't reach the refresh endpoint — session may still be valid, don't log out.
      throw err;
    }
    onAuthFail?.();
    throw err;
  }

  const nextToken = result?.AccessToken;

  // 2. If refresh succeeded, retry the original request
  if (nextToken) {
    if (onTokenRefresh) onTokenRefresh(nextToken);

    headers["Authorization"] = `Bearer ${nextToken}`;
    const retryRes = await fetchWithTimeout(`${apiUrl}${endpoint}`, {
      ...config,
      headers,
    }, timeoutMs, signal);

    if (!retryRes.ok) {
      // The retried request itself failed (e.g. transient 5xx) — not an auth problem.
      throw await parseApiError(retryRes);
    }

    return options.handleJsonResponse !== false ? parseSafeJson<T>(retryRes) : (retryRes as T);
  }

  // 3. Server explicitly rejected the refresh — real logout.
  onAuthFail?.();
  throw new Error("Session expired");
}

function fetchWithTimeout(
  input: RequestInfo | URL,
  init: RequestInit,
  timeoutMs: number,
  signal?: AbortSignal
): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  const abortListener = () => controller.abort();
  signal?.addEventListener("abort", abortListener);

  return fetch(input, { ...init, signal: controller.signal }).finally(() => {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", abortListener);
  });
}
