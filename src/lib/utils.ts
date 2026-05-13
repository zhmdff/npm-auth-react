import { User } from "../types";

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
