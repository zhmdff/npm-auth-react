"use client";

import React, { createContext, useContext, useState, useEffect, useRef, useCallback, useMemo, PropsWithChildren } from "react";
import { User, AuthContextType, AuthResult, LoginRequest, RegisterRequest, ChangePasswordRequest, ForgotPasswordRequest, VerifyResetCodeRequest, ResetPasswordRequest, MfaVerifyRequest, TwoFactorSetupResult, AuthFetchOptions, UpdateProfileRequest } from "../types";
import { apiFetch, refreshSession, RefreshNetworkError } from "../lib/apiFetch";
import { decodeJwtRoles, extractUserRoles, sanitizeReturnUrl } from "../lib/utils";

export const AuthContext = createContext<AuthContextType<any>>({
  AccessToken: null,
  setAccessToken: () => {},
  User: null,
  setUser: () => {},
  IsLoading: true,
  checkAuth: async () => false,
  logout: async () => {},
  login: async () => ({ Success: false, ErrorMessage: "AuthContext.login not implemented" }),
  deviceLogin: async () => ({ Success: false, ErrorMessage: "AuthContext.deviceLogin not implemented" }),
  forgetDevice: async () => {},
  register: async () => ({ Success: false, ErrorMessage: "AuthContext.register not implemented" }),
  emergencyLogin: async () => ({ Success: false, ErrorMessage: "AuthContext.emergencyLogin not implemented" }),
  changePassword: async () => ({ Success: false, ErrorMessage: "AuthContext.changePassword not implemented" }),
  fetch: async <T = unknown>() => { throw new Error("AuthContext.fetch not implemented"); },
  loginWithGoogle: () => { throw new Error("AuthContext.loginWithGoogle not implemented"); },
  loginWithGitHub: () => { throw new Error("AuthContext.loginWithGitHub not implemented"); },
  loginWithFacebook: () => { throw new Error("AuthContext.loginWithFacebook not implemented"); },
  loginWithApple: () => { throw new Error("AuthContext.loginWithApple not implemented"); },
  forgotPassword: async () => ({ Success: false, ErrorMessage: "AuthContext.forgotPassword not implemented" }),
  verifyResetCode: async () => ({ Success: false, ErrorMessage: "AuthContext.verifyResetCode not implemented" }),
  resetPassword: async () => ({ Success: false, ErrorMessage: "AuthContext.resetPassword not implemented" }),
  loginPath: "/login",
  setupMfa: async () => ({ Success: false, ErrorMessage: "AuthContext.setupMfa not implemented" }),
  enableMfa: async () => ({ Success: false, ErrorMessage: "AuthContext.enableMfa not implemented" }),
  disableMfa: async () => ({ Success: false, ErrorMessage: "AuthContext.disableMfa not implemented" }),
  verifyMfa: async () => ({ Success: false, ErrorMessage: "AuthContext.verifyMfa not implemented" }),
  updateProfile: async () => ({ Success: false, ErrorMessage: "AuthContext.updateProfile not implemented" }),
  unlinkAccount: async () => ({ Success: false, ErrorMessage: "AuthContext.unlinkAccount not implemented" }),
  confirmLink: async () => ({ Success: false, ErrorMessage: "AuthContext.confirmLink not implemented" }),
});

import { AuthConfig, ConfirmLinkRequest } from "../types";

export interface AuthProviderProps extends PropsWithChildren, AuthConfig {}

export const AuthProvider = <TUser extends User = User>({ 
  children, 
  authUrl, 
  apiUrl, 
  loginPath = "/login", 
  onLogout,
  endpoints 
}: AuthProviderProps) => {
  const [accessToken, setAccessTokenState] = useState<string | null>(null);
  const [user, setUserState] = useState<TUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const initialCheckRef = useRef(false);

  // Mirror latest state for handlers that need to read the current value
  // without taking a dependency on it (which would otherwise force their
  // identity to change on every state update, defeating memoization below).
  const accessTokenRef = useRef(accessToken);
  useEffect(() => {
    accessTokenRef.current = accessToken;
  }, [accessToken]);

  const userRef = useRef(user);
  useEffect(() => {
    userRef.current = user;
  }, [user]);

  const handleSetToken = useCallback((token: string | null, userData: TUser | null) => {
    const wasLoggedIn = !!accessTokenRef.current;
    const isLoggingOut = wasLoggedIn && !token;

    setAccessTokenState(token);
    setUserState(userData);

    if (isLoggingOut && onLogout) {
      onLogout();
    }
  }, [onLogout]);

  // Initial check on mount
  useEffect(() => {
    if (initialCheckRef.current) return;
    initialCheckRef.current = true;

    const init = async () => {
      await checkAuth();
      setIsLoading(false);
    };
    init();
  }, []);

  const customFetch = useCallback(async <T = unknown>(endpoint: string, options: AuthFetchOptions = {}): Promise<T> => {
    return apiFetch(endpoint, {
      ...options,
      token: accessToken,
      apiUrl: apiUrl || "",
      authUrl,
      onTokenRefresh: (newToken) => {
        handleSetToken(newToken, userRef.current);
      },
      onAuthFail: () => {
        handleSetToken(null, null); // Logout
      }
    });
  }, [accessToken, apiUrl, authUrl, handleSetToken]);

  // Cold-start network hiccups (DNS/TLS not warm yet, brief connectivity drop) must not force
  // a valid session to log out — retry a couple times before giving up, same distinction
  // RefreshNetworkError already gets in the on-demand 401 retry path (handleTokenRefresh).
  const CHECK_AUTH_NETWORK_RETRIES = 2;
  const CHECK_AUTH_RETRY_DELAY_MS = 700;

  const checkAuth = useCallback(async (): Promise<boolean> => {
    for (let attempt = 0; ; attempt++) {
      try {
        const data = await refreshSession(authUrl, endpoints?.refresh);

        if (data && data.Success && data.AccessToken && data.User) {
          const tokenRoles = decodeJwtRoles(data.AccessToken);
          const dataRoles = data.Roles ?? extractUserRoles(data.User);
          const allRoles = Array.from(new Set([...tokenRoles, ...dataRoles]));

          const enrichedUser = {
            ...data.User,
            Roles: allRoles,
          } as TUser;

          handleSetToken(data.AccessToken, enrichedUser);
          return true;
        }

        handleSetToken(null, null);
        return false;
      } catch (err) {
        if (err instanceof RefreshNetworkError && attempt < CHECK_AUTH_NETWORK_RETRIES) {
          await new Promise((r) => setTimeout(r, CHECK_AUTH_RETRY_DELAY_MS));
          continue;
        }
        handleSetToken(null, null);
        return false;
      }
    }
  }, [authUrl, endpoints?.refresh, handleSetToken]);

  const logout = useCallback(async () => {
    try {
      await apiFetch<void>(endpoints?.logout || "/logout", {
        method: "POST",
        authUrl,
        apiUrl: authUrl,
        token: accessToken,
        disableAutoRefresh: true,
      });
    } catch (err) {
      console.error("Logout failed:", err);
    } finally {
      handleSetToken(null, null);
    }
  }, [accessToken, authUrl, endpoints?.logout, handleSetToken]);

  const login = useCallback(async (request: LoginRequest): Promise<AuthResult<TUser>> => {
    try {
      const data = await apiFetch<AuthResult<TUser>>(endpoints?.login || "/login", {
        method: "POST",
        body: request,
        authUrl,
        apiUrl: authUrl,
        disableAutoRefresh: true,
      });
      if (data.Success && data.AccessToken && data.User) {
        handleSetToken(data.AccessToken, data.User);
      }
      return data;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Login failed";
      return { Success: false, ErrorMessage: message };
    }
  }, [authUrl, endpoints?.login, handleSetToken]);

  const deviceLogin = useCallback(async (token: string): Promise<AuthResult<TUser>> => {
    try {
      const data = await apiFetch<AuthResult<TUser>>(endpoints?.deviceLogin || "/device/login", {
        method: "POST",
        body: { DeviceToken: token },
        authUrl,
        apiUrl: authUrl,
        disableAutoRefresh: true,
      });
      if (data.Success && data.AccessToken && data.User) {
        handleSetToken(data.AccessToken, data.User);
      }
      return data;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Device login failed";
      return { Success: false, ErrorMessage: message };
    }
  }, [authUrl, endpoints?.deviceLogin, handleSetToken]);

  const forgetDevice = useCallback(async (token: string): Promise<void> => {
    try {
      await apiFetch<void>(endpoints?.deviceForget || "/device/forget", {
        method: "POST",
        body: { DeviceToken: token },
        authUrl,
        apiUrl: authUrl,
        disableAutoRefresh: true,
      });
    } catch (err) {
      console.error("forgetDevice failed:", err);
    }
  }, [authUrl, endpoints?.deviceForget]);

  const register = useCallback(async (request: RegisterRequest): Promise<AuthResult<TUser>> => {
    try {
      const data = await apiFetch<AuthResult<TUser>>(endpoints?.register || "/register", {
        method: "POST",
        body: request,
        authUrl,
        apiUrl: authUrl,
        disableAutoRefresh: true,
      });
      if (data.Success && data.AccessToken && data.User) {
        handleSetToken(data.AccessToken, data.User);
      }
      return data;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Registration failed";
      return { Success: false, ErrorMessage: message };
    }
  }, [authUrl, endpoints?.register, handleSetToken]);

  const emergencyLogin = useCallback(async (emergencyKey: string): Promise<AuthResult<TUser>> => {
    try {
      const data = await apiFetch<any>("/", {
        method: "GET",
        headers: { "X-Auth-Emergency": emergencyKey },
        authUrl,
        apiUrl: authUrl,
        disableAutoRefresh: true,
      });

      if (data.AccessToken) {
        const result: AuthResult<TUser> = {
          Success: true,
          AccessToken: data.AccessToken,
          User: { Id: "00000000-0000-0000-0000-000000000000", Roles: ["SuperAdmin"] } as any
        };
        handleSetToken(data.AccessToken, result.User!);
        return result;
      }
      return { Success: false, ErrorMessage: data.Error || "Emergency login failed" };
    } catch (err) {
      const message = err instanceof Error ? err.message : "Emergency login failed";
      return { Success: false, ErrorMessage: message };
    }
  }, [authUrl, handleSetToken]);

  const changePassword = useCallback(async (request: ChangePasswordRequest): Promise<AuthResult<TUser>> => {
    try {
      return await apiFetch<AuthResult<TUser>>(endpoints?.changePassword || "/change-password", {
        method: "POST",
        body: request,
        authUrl,
        apiUrl: authUrl,
        token: accessToken,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to change password";
      return { Success: false, ErrorMessage: message };
    }
  }, [accessToken, authUrl, endpoints?.changePassword]);

  const loginWithGoogle = useCallback((returnUrl?: string) => {
    const sanitized = sanitizeReturnUrl(returnUrl);
    const baseUrl = authUrl.endsWith("/") ? authUrl.slice(0, -1) : authUrl;
    window.location.href = `${baseUrl}/google?returnUrl=${encodeURIComponent(sanitized)}`;
  }, [authUrl]);

  const loginWithGitHub = useCallback((returnUrl?: string) => {
    const sanitized = sanitizeReturnUrl(returnUrl);
    const baseUrl = authUrl.endsWith("/") ? authUrl.slice(0, -1) : authUrl;
    window.location.href = `${baseUrl}/github?returnUrl=${encodeURIComponent(sanitized)}`;
  }, [authUrl]);

  const loginWithFacebook = useCallback((returnUrl?: string) => {
    const sanitized = sanitizeReturnUrl(returnUrl);
    const baseUrl = authUrl.endsWith("/") ? authUrl.slice(0, -1) : authUrl;
    window.location.href = `${baseUrl}/facebook?returnUrl=${encodeURIComponent(sanitized)}`;
  }, [authUrl]);

  const loginWithApple = useCallback((returnUrl?: string) => {
    const sanitized = sanitizeReturnUrl(returnUrl);
    const baseUrl = authUrl.endsWith("/") ? authUrl.slice(0, -1) : authUrl;
    window.location.href = `${baseUrl}/apple?returnUrl=${encodeURIComponent(sanitized)}`;
  }, [authUrl]);

  const forgotPassword = useCallback(async (request: ForgotPasswordRequest): Promise<AuthResult<TUser>> => {
    try {
      return await apiFetch<AuthResult<TUser>>(endpoints?.forgotPassword || "/forgot-password", {
        method: "POST",
        body: request,
        authUrl,
        apiUrl: authUrl,
        disableAutoRefresh: true,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to initiate password reset";
      return { Success: false, ErrorMessage: message };
    }
  }, [authUrl, endpoints?.forgotPassword]);

  const verifyResetCode = useCallback(async (request: VerifyResetCodeRequest): Promise<AuthResult<TUser>> => {
    try {
      return await apiFetch<AuthResult<TUser>>(endpoints?.verifyResetCode || "/verify-reset-code", {
        method: "POST",
        body: request,
        authUrl,
        apiUrl: authUrl,
        disableAutoRefresh: true,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to verify reset code";
      return { Success: false, ErrorMessage: message };
    }
  }, [authUrl, endpoints?.verifyResetCode]);

  const resetPassword = useCallback(async (request: ResetPasswordRequest): Promise<AuthResult<TUser>> => {
    try {
      return await apiFetch<AuthResult<TUser>>(endpoints?.resetPassword || "/reset-password", {
        method: "POST",
        body: request,
        authUrl,
        apiUrl: authUrl,
        disableAutoRefresh: true,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to reset password";
      return { Success: false, ErrorMessage: message };
    }
  }, [authUrl, endpoints?.resetPassword]);

  const setupMfa = useCallback(async (): Promise<TwoFactorSetupResult> => {
    try {
      return await apiFetch<TwoFactorSetupResult>(endpoints?.setupMfa || "/mfa/setup", {
        method: "POST",
        authUrl,
        apiUrl: authUrl,
        token: accessToken,
        onTokenRefresh: (newToken) => {
          handleSetToken(newToken, userRef.current);
        },
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to set up MFA";
      return { Success: false, ErrorMessage: message };
    }
  }, [accessToken, authUrl, endpoints?.setupMfa, handleSetToken]);

  const switchMfa = useCallback(async (endpoint: string, code: string, turnOn: boolean): Promise<AuthResult<TUser>> => {
    try {
      const data = await apiFetch<AuthResult<TUser>>(endpoint, {
        method: "POST",
        body: { Code: code },
        authUrl,
        apiUrl: authUrl,
        token: accessToken,
        onTokenRefresh: (newToken) => {
          handleSetToken(newToken, userRef.current);
        },
      });
      if (data.Success) {
        setUserState((current) => current && { ...current, TwoFactorEnabled: turnOn });
      }
      return data;
    } catch (err) {
      const message = err instanceof Error ? err.message : `Failed to turn ${turnOn ? "on" : "off"} MFA`;
      return { Success: false, ErrorMessage: message };
    }
  }, [accessToken, authUrl, handleSetToken]);

  const enableMfa = useCallback((code: string) => switchMfa(endpoints?.enableMfa || "/mfa/enable", code, true), [switchMfa, endpoints?.enableMfa]);
  const disableMfa = useCallback((code: string) => switchMfa(endpoints?.disableMfa || "/mfa/disable", code, false), [switchMfa, endpoints?.disableMfa]);

  const updateProfile = useCallback(async (request: UpdateProfileRequest): Promise<AuthResult<TUser>> => {
    try {
      const data = await apiFetch<AuthResult<TUser>>(endpoints?.profile || "/profile", {
        method: "PUT",
        body: request,
        authUrl,
        apiUrl: authUrl,
        token: accessToken,
        onTokenRefresh: (newToken) => {
          handleSetToken(newToken, userRef.current);
        },
      });
      if (data.Success && data.User) {
        handleSetToken(accessToken, data.User);
      }
      return data;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to update profile";
      return { Success: false, ErrorMessage: message };
    }
  }, [accessToken, authUrl, endpoints?.profile, handleSetToken]);

  const verifyMfa = useCallback(async (request: MfaVerifyRequest): Promise<AuthResult<TUser>> => {
    try {
      const data = await apiFetch<AuthResult<TUser>>(endpoints?.verifyMfa || "/mfa/verify", {
        method: "POST",
        body: request,
        authUrl,
        apiUrl: authUrl,
        disableAutoRefresh: true,
      });
      if (data.Success && data.AccessToken && data.User) {
        handleSetToken(data.AccessToken, data.User);
      }
      return data;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to verify MFA";
      return { Success: false, ErrorMessage: message };
    }
  }, [authUrl, endpoints?.verifyMfa, handleSetToken]);

  const unlinkAccount = useCallback(async (provider: string): Promise<AuthResult<TUser>> => {
    try {
      const data = await apiFetch<AuthResult<TUser>>("/unlink-social", {
        method: "POST",
        body: { Provider: provider },
        authUrl,
        apiUrl: authUrl,
        token: accessToken,
        onTokenRefresh: (newToken) => {
          handleSetToken(newToken, userRef.current);
        },
      });
      if (data.Success && data.User) {
        handleSetToken(accessToken, data.User);
      }
      return data;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to unlink account";
      return { Success: false, ErrorMessage: message };
    }
  }, [accessToken, authUrl, handleSetToken]);

  const confirmLink = useCallback(async (request: ConfirmLinkRequest): Promise<AuthResult<TUser>> => {
    try {
      const data = await apiFetch<AuthResult<TUser>>("/confirm-link", {
        method: "POST",
        body: request,
        authUrl,
        apiUrl: authUrl,
        disableAutoRefresh: true,
      });
      if (data.Success && data.AccessToken && data.User) {
        handleSetToken(data.AccessToken, data.User);
      }
      return data;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to confirm link";
      return { Success: false, ErrorMessage: message };
    }
  }, [authUrl, handleSetToken]);

  const setAccessToken = useCallback((token: string | null) => {
    handleSetToken(token, token ? userRef.current : null);
  }, [handleSetToken]);

  const setUser = useCallback((u: TUser | null) => setUserState(u), []);

  const value = useMemo<AuthContextType<TUser>>(() => ({
    AccessToken: accessToken,
    setAccessToken,
    User: user,
    setUser,
    IsLoading: isLoading,
    checkAuth,
    logout,
    login,
    deviceLogin,
    forgetDevice,
    register,
    emergencyLogin,
    changePassword,
    fetch: customFetch,
    loginWithGoogle,
    loginWithGitHub,
    loginWithFacebook,
    loginWithApple,
    forgotPassword,
    verifyResetCode,
    resetPassword,
    setupMfa,
    enableMfa,
    disableMfa,
    verifyMfa,
    updateProfile,
    unlinkAccount,
    confirmLink,
    loginPath,
  }), [
    accessToken,
    setAccessToken,
    user,
    setUser,
    isLoading,
    checkAuth,
    logout,
    login,
    deviceLogin,
    forgetDevice,
    register,
    emergencyLogin,
    changePassword,
    customFetch,
    loginWithGoogle,
    loginWithGitHub,
    loginWithFacebook,
    loginWithApple,
    forgotPassword,
    verifyResetCode,
    resetPassword,
    setupMfa,
    enableMfa,
    disableMfa,
    verifyMfa,
    updateProfile,
    unlinkAccount,
    confirmLink,
    loginPath,
  ]);

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = <TUser extends User = User>() => useContext(AuthContext) as AuthContextType<TUser>;
