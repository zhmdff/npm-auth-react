import React, { useEffect } from "react";
import { useAuth } from "../context/AuthContext";

export interface AuthGuardProps {
  children: React.ReactNode;
  /**
   * Component to show while checking authentication status.
   */
  loadingComponent?: React.ReactNode;
  /**
   * Called when the user is confirmed to be unauthenticated.
   * Use this to handle redirection (e.g., router.push('/login')).
   */
  onUnauthenticated?: () => void;
  /**
   * If true, the guard will allow access even if unauthenticated.
   * Useful for layout-level guards where some sub-paths are public.
   */
  isPublic?: boolean;
  /**
   * Optional array of roles allowed to access this component/route.
   * If the user is logged in but doesn't have one of these roles, 
   * the guard will not render children.
   */
  allowedRoles?: string[];
  /**
   * Fallback to show when a user is logged in but lacks required roles (forbidden).
   */
  forbiddenComponent?: React.ReactNode;
}

/**
 * A flexible component to protect routes or sections of an application.
 * It handles the loading state and unauthenticated callback automatically.
 */
export const AuthGuard = ({
  children,
  loadingComponent,
  onUnauthenticated,
  isPublic = false,
  allowedRoles,
  forbiddenComponent
}: AuthGuardProps) => {
  const { User, IsLoading, loginPath } = useAuth();

  const safeLoginPath = typeof loginPath === "string" && loginPath.startsWith("/") && !loginPath.startsWith("//")
    ? loginPath
    : "/login";

  useEffect(() => {
    if (!IsLoading && !User && !isPublic) {
      if (onUnauthenticated) {
        onUnauthenticated();
      } else {
        const currentPath = window.location.hash.startsWith("#/")
          ? window.location.hash.slice(1).split("?")[0]
          : window.location.pathname;
        if (currentPath !== safeLoginPath && currentPath !== `${safeLoginPath}/`) {
          if (window.location.hash.startsWith("#/")) {
            window.location.hash = safeLoginPath;
          } else {
            window.location.href = safeLoginPath;
          }
        }
      }
    }
  }, [User, IsLoading, isPublic, onUnauthenticated, safeLoginPath]);

  if (IsLoading) {
    return <>{loadingComponent || null}</>;
  }

  // If not public and not logged in, we are likely waiting for the redirect.
  // We return null (or loading) to prevent "flash" of protected content.
  if (!User && !isPublic) {
    return <>{loadingComponent || null}</>;
  }

  // If user is logged in but lacks required roles
  if (User && allowedRoles && allowedRoles.length > 0) {
     const roles = User.Roles || [];
     const hasRole = roles.some(r => 
        allowedRoles.some(ar => ar.toLowerCase() === r.toLowerCase())
     );
     if (!hasRole) {
        return <>{forbiddenComponent || null}</>;
     }
  }

  return <>{children}</>;
};
