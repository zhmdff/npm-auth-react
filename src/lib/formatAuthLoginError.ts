export function isAuthAccountLocked(lockoutEnd?: string | null): boolean {
  if (!lockoutEnd) return false;
  const end = new Date(lockoutEnd);
  return !Number.isNaN(end.getTime()) && end > new Date();
}

export function formatAuthLoginError(options: {
  errorMessage?: string | null;
  lockoutEnd?: string | null;
  fallback?: string;
  formatLockout?: (retryAfter: Date) => string;
}): string {
  const {
    errorMessage,
    lockoutEnd,
    fallback = "Invalid credentials.",
    formatLockout,
  } = options;

  const end = lockoutEnd ? new Date(lockoutEnd) : null;
  const locked =
    end !== null && !Number.isNaN(end.getTime()) && end > new Date();

  if (locked) {
    return (
      formatLockout?.(end) ??
      `Account temporarily locked. Try again after ${end.toLocaleString()}.`
    );
  }

  if (errorMessage === "Account is temporarily locked" && lockoutEnd) {
    const lockEnd = new Date(lockoutEnd);
    if (!Number.isNaN(lockEnd.getTime())) {
      return (
        formatLockout?.(lockEnd) ??
        `Account temporarily locked. Try again after ${lockEnd.toLocaleString()}.`
      );
    }
  }

  return errorMessage?.trim() || fallback;
}
