import { CallbackTokens, User } from "../types";

/**
 * Sanitizes a return URL to prevent open redirect vulnerabilities.
 * Only allows relative paths starting with a single '/'.
 */
export const sanitizeReturnUrl = (url: string | undefined): string => {
  if (!url) return "/";
  
  let sanitized = url;

  // 1. Convert absolute URLs to relative
  if (sanitized.startsWith("http") || sanitized.includes("://")) {
    try {
      const parsed = new URL(sanitized);
      sanitized = parsed.pathname + parsed.search + parsed.hash;
    } catch {
      return "/";
    }
  }

  // 2. Ensure it starts with / and NOT //
  if (!sanitized.startsWith("/")) {
    sanitized = "/" + sanitized;
  }
  
  while (sanitized.startsWith("//")) {
    sanitized = sanitized.slice(1);
  }

  return sanitized || "/";
};

/**
 * Reads the tokens a social login left after `#` in the address, and removes them from the address bar.
 * Returns null when there are none, so also on a second call. Call it in an effect on the page
 * that you pass as returnUrl.
 */
export const takeCallbackTokens = (): CallbackTokens | null => {
  if (typeof window === "undefined") return null;

  const { hash, pathname, search } = window.location;
  const values = new URLSearchParams(hash.slice(1));
  const linkToken = values.get("link_token");
  const mfaToken = values.get("mfa_token");
  if (!linkToken && !mfaToken) return null;

  // Keep the state, because routers store their own data there.
  window.history.replaceState(window.history.state, "", pathname + search);

  if (mfaToken) return { MfaToken: mfaToken };
  return {
    LinkToken: linkToken!,
    Email: values.get("email") ?? undefined,
    Provider: new URLSearchParams(search).get("provider") ?? undefined,
  };
};

/**
 * Decodes roles from a JWT token.
 * Specifically looks for Microsoft identity claims and standard 'role' claims.
 */
export const decodeJwtRoles = (token: string): string[] => {
  try {
    const base64Url = token.split(".")[1];
    if (!base64Url) return [];
    
    const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split("")
        .map((c) => "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2))
        .join("")
    );
    const payload = JSON.parse(jsonPayload);
    
    const roles = payload["http://schemas.microsoft.com/ws/2008/06/identity/claims/role"] || payload["role"] || [];
    return Array.isArray(roles) ? roles : [roles];
  } catch (e) {
    return [];
  }
};

/**
 * Safely extracts roles from a User object.
 */
export const extractUserRoles = (user: User | null | undefined): string[] => {
  if (!user) return [];
  return Array.isArray(user.Roles) ? user.Roles : [];
};
