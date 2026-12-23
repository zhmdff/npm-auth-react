# 📖 @zhmdff/auth-react — Detailed Usage Guide

This guide provides step-by-step instructions and code examples for implementing the `@zhmdff/auth-react` library in React and Next.js applications.

---

## 🏗 Initial Setup

### 1. Installation
```bash
npm install @zhmdff/auth-react
# or
pnpm add @zhmdff/auth-react
```

### 2. Configure the AuthProvider
Wrap your application (usually in `layout.tsx` or `App.tsx`) with the `AuthProvider`. This enables the auth context globally.

```tsx
// app/layout.tsx (Next.js)
import { AuthProvider } from "@zhmdff/auth-react";

export default function RootLayout({ children }) {
  return (
    <html>
      <body>
        <AuthProvider 
          authUrl="https://api.myapp.com/auth" 
          apiUrl="https://api.myapp.com"
          loginPath="/login"
        >
          {children}
        </AuthProvider>
      </body>
    </html>
  );
}
```

---

## 🔐 Core Authentication

### 1. Login with MFA Support
The `login` method handles standard credentials and detects if the user requires 2FA.

```tsx
import { useAuth } from "@zhmdff/auth-react";

export function LoginForm() {
  const { login, verifyMfa } = useAuth();
  const [mfaToken, setMfaToken] = useState<string | null>(null);

  const handleSubmit = async (data) => {
    const res = await login({ Identifier: data.email, Password: data.password });
    
    if (res.Success) {
      if (res.RequiresTwoFactor) {
        setMfaToken(res.MfaToken);
      } else {
        // Redirect to home
      }
    }
  };

  if (mfaToken) {
    return <MfaInput onVerify={(code) => verifyMfa({ MfaToken: mfaToken, Code: code })} />;
  }

  return <form onSubmit={handleSubmit}>...</form>;
}
```

### 2. Social Authentication
Use the pre-built social buttons for zero-config OAuth redirects.

```tsx
import { GoogleLoginButton, GitHubLoginButton } from "@zhmdff/auth-react";

export function SocialGrid() {
  return (
    <div className="grid gap-2">
      <GoogleLoginButton returnUrl="/dashboard" />
      <GitHubLoginButton />
    </div>
  );
}
```

### 3. Social login that needs one more step
The server sends the browser back to `returnUrl` with a token after `#` when the email already has an account, or when the user has 2FA.

```tsx
import { useAuth, takeCallbackTokens, ConfirmSocialLink, type CallbackTokens } from "@zhmdff/auth-react";

export function SocialCallback() {
  const { verifyMfa } = useAuth();
  const [step, setStep] = useState<CallbackTokens | null>(null);

  // In an effect, because the server cannot see the part after #.
  useEffect(() => {
    const tokens = takeCallbackTokens();
    if (tokens) setStep(tokens);
  }, []);

  if (step?.MfaToken) {
    return <MfaInput onVerify={(code) => verifyMfa({ MfaToken: step.MfaToken!, Code: code })} />;
  }

  if (step?.LinkToken) {
    return (
      <ConfirmSocialLink
        provider={step.Provider ?? ""}
        email={step.Email ?? ""}
        linkToken={step.LinkToken}
        onRequiresTwoFactor={(mfaToken) => setStep({ MfaToken: mfaToken })}
        onSuccess={() => { /* redirect to home */ }}
      />
    );
  }

  return null;
}
```

### 4. Turning 2FA on and off
```tsx
const { setupMfa, enableMfa, disableMfa } = useAuth();

const setup = await setupMfa();          // show setup.QrCodeUri as a QR code
const result = await enableMfa("123456"); // the code from the user's app

await disableMfa("654321");              // turns it off, with a current code
```

---

## 🛡 Authorization & Protection

### 1. Protecting Routes with `AuthGuard`
The `AuthGuard` component simplifies client-side permission checks.

```tsx
import { AuthGuard } from "@zhmdff/auth-react";

// Only users with "Admin" role can see this
<AuthGuard roles={["Admin"]}>
  <AdminDashboard />
</AuthGuard>

// Only users with specific permission can see this
<AuthGuard permission="User.Delete">
  <DeleteButton />
</AuthGuard>
```

### 2. Manual Access Check
Use the `User` object for more complex logic.

```tsx
const { User, IsLoading } = useAuth();

if (IsLoading) return <Spinner />;
if (!User) return <Redirect to="/login" />;

return <div>Welcome, {User.FullName}</div>;
```

---

## 📡 Authenticated API Calls

The `fetch` method provided by `useAuth` is a wrapper around the native `fetch` API that handles:
- **JWT Injection**: Automatically adds `Authorization: Bearer <token>`.
- **Auto-Refresh**: If a request fails with `401`, it attempts to refresh the token and retries the original request once.
- **Base URL**: Automatically prepends the `apiUrl` defined in `AuthProvider`.

```tsx
const { fetch } = useAuth();

const loadData = async () => {
  // Path is relative to your apiUrl
  const data = await fetch<MyDataType>("/orders/recent");
  console.log(data);
};
```

---

## 🛠 Administrative Tasks

Use the `useAdmin` hook for building back-office panels.

```tsx
import { useAdmin } from "@zhmdff/auth-react";

export function UserList() {
  const { getUsers, setUserStatus } = useAdmin();
  const [users, setUsers] = useState([]);

  useEffect(() => {
    getUsers(1, 10).then(res => setUsers(res.Items));
  }, []);

  const toggleUser = async (user) => {
    await setUserStatus(user.Id, !user.IsActive);
    // Refresh list...
  };

  return (
    <ul>
      {users.map(u => (
        <li key={u.Id}>
          {u.Email} 
          <button onClick={() => toggleUser(u)}>
            {u.IsActive ? "Deactivate" : "Activate"}
          </button>
        </li>
      ))}
    </ul>
  );
}
```

---

## ⚙️ Advanced Configuration

### Custom User Types
If you extended `BaseAuthUser` on the backend, you can pass your custom type to the hooks.

```tsx
interface MyCustomUser extends User {
  CompanyName: string;
}

const { User } = useAuth<MyCustomUser>();
console.log(User?.CompanyName);
```

### Listening to Logout
```tsx
<AuthProvider 
  authUrl="..." 
  onLogout={() => {
    // Clear local storage, analytics, etc.
    window.location.href = "/login";
  }}
>
  ...
</AuthProvider>
```

---

## ⚠️ Security Best Practices
1. **Refresh Tokens**: Always use `Auth:Cookie:UseCookies: true` on the backend to keep refresh tokens out of JavaScript's reach.
2. **Access Tokens**: Access tokens are short-lived and stored in memory only. Never persist them to `localStorage`.
3. **SSR**: `useAuth` is a client-side hook. For Server Component protection, use Next.js Middleware to check for the session cookie.

---

For full-stack integration (backend + frontend together) see [docs/USAGE.md](../../docs/USAGE.md).
