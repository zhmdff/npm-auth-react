import { useContext } from "react";
import { AuthContext } from "../context/AuthContext";
import { apiFetch, FetchOptions } from "../lib/apiFetch";

/**
 * A hook that provides a context-aware fetch function.
 * Automatically handles Bearer tokens and session refreshes.
 */
export const useAuthorizedFetch = () => {
  const { AccessToken, setAccessToken, logout } = useContext(AuthContext);

  const request = async (endpoint: string, apiUrl: string, authUrl: string, options: FetchOptions = {}) => {
    return apiFetch(endpoint, {
      ...options,
      token: AccessToken,
      apiUrl,
      authUrl,
      onTokenRefresh: (newToken) => {
        // Keep access tokens strictly in React state only
        // for better security (no localStorage / sessionStorage).
        setAccessToken(newToken);
      },
      onAuthFail: () => {
        logout();
      }
    });
  };

  return request;
};
