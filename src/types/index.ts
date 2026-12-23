export interface User {
  Id: string;
  Roles?: string[];
  Email?: string;
  UserName?: string;
  FullName?: string;
  ProfilePhotoUrl?: string;
  PhoneNumber?: string;
  IsActive?: boolean;
  IsDeleted?: boolean;
  CreatedAt?: string;
  LastLoginAt?: string;
  EmailConfirmed?: boolean;
  PhoneNumberConfirmed?: boolean;
  TwoFactorEnabled?: boolean;
  LockoutEnd?: string;
  SocialAccounts?: SocialAccount[];
}

export interface SocialAccount {
  Provider: string;
  Email?: string;
  LinkedAt: string;
}

export interface AuthResult<TUser = User> {
  Success: boolean;
  RequiresTwoFactor?: boolean;
  /** Set with RequiresTwoFactor. Send it to verifyMfa together with the code. */
  MfaToken?: string;
  LinkRequired?: boolean;
  /** Set with LinkRequired. Send it to confirmLink together with the password. */
  LinkToken?: string;
  Email?: string;
  AccessToken?: string;
  RefreshToken?: string;
  ErrorMessage?: string;
  Errors?: Record<string, string[]>;
  User?: TUser;
  Roles?: string[];
  Permissions?: string[];
  /** Set when ErrorMessage is a lockout failure — ISO datetime, use it to localize the message and show a countdown. */
  LockoutEnd?: string;
  /** Present when the caller opted into RememberDevice on login, or after a successful deviceLogin/redeem. Opaque — store and resubmit as-is. */
  DeviceToken?: string;
}

export interface ApiErrorPayload {
  Code?: string;
  Message: string;
  Status?: number;
}

export type AuthFetchOptions = {
  method?: "GET" | "POST" | "PUT" | "DELETE" | "PATCH";
  body?: unknown;
  headers?: Record<string, string>;
  disableAutoRefresh?: boolean;
  handleJsonResponse?: boolean;
  timeoutMs?: number;
  signal?: AbortSignal;
};

export interface TwoFactorSetupResult {
  Success: boolean;
  SharedKey?: string;
  QrCodeUri?: string;
  ErrorMessage?: string;
}

export type AuthContextType<TUser = User> = {
  AccessToken: string | null;
  setAccessToken: (token: string | null) => void;
  User: TUser | null;
  setUser: (user: TUser | null) => void;
  IsLoading: boolean;
  checkAuth: () => Promise<boolean>;
  logout: () => Promise<void>;
  login: (request: LoginRequest) => Promise<AuthResult<TUser>>;
  deviceLogin: (token: string) => Promise<AuthResult<TUser>>;
  forgetDevice: (token: string) => Promise<void>;
  register: (request: RegisterRequest) => Promise<AuthResult<TUser>>;
  emergencyLogin: (emergencyKey: string) => Promise<AuthResult<TUser>>;
  changePassword: (request: ChangePasswordRequest) => Promise<AuthResult<TUser>>;
  fetch: <T = unknown>(endpoint: string, options?: AuthFetchOptions) => Promise<T>;
  loginWithGoogle: (returnUrl?: string) => void;
  loginWithGitHub: (returnUrl?: string) => void;
  loginWithFacebook: (returnUrl?: string) => void;
  loginWithApple: (returnUrl?: string) => void;
  forgotPassword: (request: ForgotPasswordRequest) => Promise<AuthResult<TUser>>;
  verifyResetCode: (request: VerifyResetCodeRequest) => Promise<AuthResult<TUser>>;
  resetPassword: (request: ResetPasswordRequest) => Promise<AuthResult<TUser>>;
  setupMfa: () => Promise<TwoFactorSetupResult>;
  /** Turns 2FA on for the logged-in user, with a code from the app that scanned the setupMfa QR code. */
  enableMfa: (code: string) => Promise<AuthResult<TUser>>;
  /** Turns 2FA off for the logged-in user, with a current code. */
  disableMfa: (code: string) => Promise<AuthResult<TUser>>;
  verifyMfa: (request: MfaVerifyRequest) => Promise<AuthResult<TUser>>;
  updateProfile: (request: UpdateProfileRequest) => Promise<AuthResult<TUser>>;
  unlinkAccount: (provider: string) => Promise<AuthResult<TUser>>;
  confirmLink: (request: ConfirmLinkRequest) => Promise<AuthResult<TUser>>;
  loginPath?: string;
  onLogout?: () => void;
};

export interface SetUserStatusRequest {
  IsActive: boolean;
}

export interface UserRolesRequest {
  RoleId: string;
  Action: "Assign" | "Remove";
}

export interface CreateRoleRequest {
  Name: string;
  Description?: string;
}

export interface CreatePermissionRequest {
  Name: string;
  Description?: string;
}

export interface PagedResult<T> {
  Items: T[];
  TotalCount: number;
  Page: number;
  PageSize: number;
}


export interface AuditLog {
  Id: string;
  UserId?: string;
  ActionType: string;
  EntityName?: string;
  EntityId?: string;
  IPAddress?: string;
  UserAgent?: string;
  IsSuccess: boolean;
  FailureReason?: string;
  Timestamp: string;
}

export interface Role {
  Id: string;
  Name: string;
  Description?: string;
  IsSystem: boolean;
  CreatedAt: string;
}

export interface Permission {
  Id: string;
  Name: string;
  Description?: string;
  Resource?: string;
  Action?: string;
  CreatedAt: string;
}

export interface LoginRequest {
  Identifier: string;
  Password: string;
  RememberDevice?: boolean;
}

export interface RegisterRequest {
  Identifier: string;
  Password: string;
  FullName?: string;
  Email?: string;
  PhoneNumber?: string;
  UserName?: string;
  ProfilePhotoUrl?: string;
}

export interface UpdateProfileRequest {
  FullName?: string;
  ProfilePhotoUrl?: string;
  PhoneNumber?: string;
}

export interface ChangePasswordRequest {
  CurrentPassword: string;
  NewPassword: string;
}

export interface ForgotPasswordRequest {
  Identifier: string;
}

export interface VerifyResetCodeRequest {
  Identifier: string;
  Otp: string;
}

export interface ResetPasswordRequest {
  Identifier: string;
  Otp: string;
  NewPassword: string;
}

export interface MfaVerifyRequest {
  MfaToken: string;
  Code: string;
}

export interface ConfirmLinkRequest {
  LinkToken: string;
  Password: string;
}

/** What the server put after `#` when a social login needs one more step. */
export interface CallbackTokens {
  LinkToken?: string;
  /** The email that already has an account. */
  Email?: string;
  Provider?: string;
  MfaToken?: string;
}

export interface AuthConfig {
  authUrl: string;
  apiUrl?: string;
  loginPath?: string;
  storageKey?: string;
  onLogout?: () => void;
  /**
   * Optional overrides for authentication endpoints.
   * Defaults to standard Zhmdff.Auth paths if not provided.
   */
  endpoints?: {
    login?: string;
    register?: string;
    logout?: string;
    refresh?: string;
    forgotPassword?: string;
    verifyResetCode?: string;
    resetPassword?: string;
    verifyMfa?: string;
    setupMfa?: string;
    enableMfa?: string;
    disableMfa?: string;
    profile?: string;
    changePassword?: string;
    deviceLogin?: string;
    deviceForget?: string;
  };
}
