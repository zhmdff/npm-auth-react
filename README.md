# `@zhmdff/auth-react` — React/Next.js Authentication Client

This package is the official React/Next.js client for the `Zhmdff.Auth` NuGet backend. It provides an `AuthProvider` context and `useAuth` hook to manage user sessions with high security (in-memory token storage + automatic refresh).

---

## 🏗 Core Concepts

- **In-Memory Storage**: The Access Token is stored **only in React state** (never localStorage/sessionStorage) to maximize protection against XSS.
- **Backend Alignment**: Works out-of-the-box with `Zhmdff.Auth` endpoints (`/auth/login`, `/auth/refresh`, `/auth/logout`, etc.).
- **Automatic Token Refresh**: The package handles transparent token rotation using HttpOnly cookies (provided by the backend).
- **Concurrent Refresh Protection**: Global locking mechanism ensures only one refresh call is made even if multiple requests fail with `401` simultaneously.

---

## 📦 Installation

```bash
npm install @zhmdff/auth-react
```

### Peer Dependencies
Ensure you have the following installed:
- `react >= 18`
- `react-dom >= 18`
- `next >= 13` (if using Next.js App Router)
- `framer-motion >= 10` (used for UI components like `GoogleLoginButton`)

---

## ⚙️ Setup: `<AuthProvider>`

The `AuthProvider` must wrap your component tree.

### Next.js (App Router)
Create a client-side provider wrapper.

**`app/providers.tsx`**
```tsx
"use client";
import { AuthProvider } from "@zhmdff/auth-react";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <AuthProvider
      authUrl={process.env.NEXT_PUBLIC_AUTH_URL!} // e.g., http://localhost:5000/auth
      apiUrl={process.env.NEXT_PUBLIC_API_URL!}   // e.g., http://localhost:5000/api
      // Optional: Override default endpoints if your backend uses different paths
      endpoints={{
        login: "/signin",
        logout: "/signout",
        refresh: "/refresh-token"
      }}
    >
      {children}
    </AuthProvider>
  );
}
```

---

## 🎣 Hook: `useAuth`

Use the `useAuth` hook in any component to access authentication state and methods.

```tsx
const { 
  user, 
  accessToken, 
  isLoading, 
  login,
  logout, 
  loginWithGoogle,
  updateProfile,
  setupMfa,
  verifyMfa 
} = useAuth();
```

### Example: Manual Login
```tsx
const handleLogin = async () => {
  const result = await login({ identifier: "user@example.com", password: "password123" });
  if (result.success) console.log("Logged in!");
};
```

### Example: Basic User Info
```tsx
if (isLoading) return <p>Checking session...</p>;
if (!user) return <button onClick={() => loginWithGoogle()}>Sign in with Google</button>;

return <p>Welcome, {user.fullName} ({user.roles.join(", ")})</p>;
```

### Profile Update
```tsx
const handleUpdate = async () => {
  await updateProfile({ fullName: "New Name", profilePhotoUrl: "https://..." });
};
```

### MFA Setup & Verification
```tsx
const handleMfaSetup = async () => {
  const { sharedKey, qrCodeUri } = await setupMfa();
  // Display QR code to user...
};

const handleMfaVerify = async (code: string) => {
  const result = await verifyMfa({ userId: user.id, code });
  if (result.success) alert("2FA Enabled!");
};
```

---

## 🌐 HTTP Helpers: `apiFetch` & `useAuthorizedFetch`

The package includes a robust fetch wrapper that automatically handles token injection and refresh-on-401.

```ts
const { fetch } = useAuth();

// Automatically attaches Bearer token and retries on 401
const data = await fetch("/admin/users", { method: "GET" });
```

### Advanced Usage: `useAuthorizedFetch`
If you need to use the fetch helper outside of the main `useAuth` hook context (but still within the provider), you can use `useAuthorizedFetch`.

```ts
import { useAuthorizedFetch } from "@zhmdff/auth-react";

const request = useAuthorizedFetch();
const data = await request("/data", apiUrl, authUrl);
```

---

## 🛡 Security & Best Practices

1.  **CORS Configuration**: Your backend **must** allow the frontend origin and enable `AllowCredentials` to support refresh cookies.
2.  **No Token Persistence**: Do not copy the `accessToken` to `localStorage`. Let `AuthProvider` manage it.
3.  **Global Logout Hook**: Use the `onLogout` prop in `AuthProvider` to clear sensitive caches (e.g., Apollo, React Query) when a user logs out.
4.  **SameSite Behavior**: The package handles cookie `SameSite` policies intelligently. By default, it uses `Lax` for development and `None` for production, though this is configurable on the backend (`Auth:Cookie:SameSite`).

---

## 📝 Types

- `User`: Detailed user metadata including roles and permissions.
- `AuthResult`: Response containing `success`, `accessToken`, and optionally `requiresTwoFactor`.
- `TwoFactorSetupResult`: Returns `sharedKey` and `qrCodeUri` for MFA setup.

---

## 📜 Version History (Consolidated)

### v3.4.0 (Current)
- **PascalCase Enforcement**: All DTOs and API responses now use PascalCase to achieve 100% compatibility with the NuGet backend.
- **Major Refactor**: Improved architecture by extracting core utilities and centralizing error parsing.
- **Component Consolidation**: Refactored social login buttons into a single `BaseSocialButton` to eliminate code duplication.
- **Endpoint Overrides**: Added support for custom API paths in `AuthConfig` via the `endpoints` property.
- **Better Naming**: Renamed `useApiRaw` to `useAuthorizedFetch` for better clarity.
- **Improved Sanitization**: Centralized and enhanced return URL sanitization for social logins.

### v3.3.1
- **Profile Management**: Added `updateProfile` method to `useAuth`.
- **Manual Login**: Added `login` method to `useAuth` for standard credentials.
- **Type Safety**: Improved TypeScript interfaces for all request/response payloads.

### v3.2.1
- **Social Login Fix**: Support for sentinel password hashes to prevent BCrypt verification failures on social accounts.
- **Error Handling**: Improved 5xx error handling in `apiFetch`.

### v3.2.0 (2026-04-03)
- **TOTP 2FA**: Full support for MFA setup and verification.
- **Global Logout Hook**: New `onLogout` callback in `AuthProvider`.
- **Concurrent Refresh**: Fixed race conditions during token rotation.

### v3.1.x
- **Namespace Alignment**: Unified branding with `Zhmdff.Auth` NuGet.
- **Multi-Role Support**: Direct decoding of roles from JWT.
- **Standardized Payloads**: Prefer `identifier` (Email/Username/Phone) for all auth actions.

---

## 📄 License
MIT License. Created and maintained by [Mahmud Ahmadov](https://github.com/zhmdff).
