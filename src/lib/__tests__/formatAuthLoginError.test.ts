import { describe, expect, it } from "vitest";
import {
  formatAuthLoginError,
  isAuthAccountLocked,
} from "../formatAuthLoginError";

describe("isAuthAccountLocked", () => {
  it("returns false when lockoutEnd is missing", () => {
    expect(isAuthAccountLocked(null)).toBe(false);
  });

  it("returns true when lockoutEnd is in the future", () => {
    const future = new Date(Date.now() + 60_000).toISOString();
    expect(isAuthAccountLocked(future)).toBe(true);
  });

  it("returns false when lockoutEnd is in the past", () => {
    const past = new Date(Date.now() - 60_000).toISOString();
    expect(isAuthAccountLocked(past)).toBe(false);
  });
});

describe("formatAuthLoginError", () => {
  it("shows lockout message instead of invalid credentials", () => {
    const lockoutEnd = new Date(Date.now() + 15 * 60_000).toISOString();
    const message = formatAuthLoginError({
      errorMessage: "Invalid credentials",
      lockoutEnd,
    });

    expect(message).toContain("Account temporarily locked");
    expect(message).not.toBe("Invalid credentials");
  });

  it("uses custom lockout formatter", () => {
    const lockoutEnd = new Date(Date.now() + 60_000).toISOString();
    const message = formatAuthLoginError({
      errorMessage: "Account is temporarily locked",
      lockoutEnd,
      formatLockout: (retryAfter) => `Blocked until ${retryAfter.toISOString()}`,
    });

    expect(message).toContain("Blocked until");
  });

  it("falls back when not locked", () => {
    expect(
      formatAuthLoginError({
        errorMessage: "Invalid credentials",
        fallback: "Wrong password.",
      }),
    ).toBe("Invalid credentials");
  });
});
