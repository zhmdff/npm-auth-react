"use client";

import React, { useState, useEffect } from "react";
import { useAuth } from "../context/AuthContext";
import { ConfirmLinkRequest } from "../types";

export interface ConfirmSocialLinkProps {
  provider: string;
  /** From takeCallbackTokens or AuthResult.LinkToken. Works for 10 minutes. */
  linkToken: string;
  email: string;
  onSuccess?: () => void;
  /** The password was right, but the user has 2FA. Ask for the code and call verifyMfa. */
  onRequiresTwoFactor: (mfaToken: string) => void;
  onCancel?: () => void;
  className?: string;
  title?: string;
  description?: string;
}

export const ConfirmSocialLink: React.FC<ConfirmSocialLinkProps> = ({
  provider,
  linkToken,
  email,
  onSuccess,
  onRequiresTwoFactor,
  onCancel,
  className = "",
  title = "Confirm Account Link",
  description,
}) => {
  const { confirmLink } = useAuth();
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError(null);

    const request: ConfirmLinkRequest = {
      LinkToken: linkToken,
      Password: password,
    };

    try {
      const result = await confirmLink(request);
      if (result.RequiresTwoFactor && result.MfaToken) {
        onRequiresTwoFactor(result.MfaToken);
      } else if (result.Success) {
        if (onSuccess) onSuccess();
      } else {
        setError(result.ErrorMessage || "Failed to link account. Please check your password.");
      }
    } catch (err) {
      setError("An unexpected error occurred.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className={`zhmdff-auth-confirm-link ${className}`} style={{ maxWidth: "400px", margin: "0 auto", padding: "20px", border: "1px solid #eee", borderRadius: "8px" }}>
      <h2 style={{ marginTop: 0 }}>{title}</h2>
      <p style={{ color: "#666", fontSize: "14px" }}>
        {description || `The email ${email} is already registered. To link your ${provider} account, please enter your password.`}
      </p>

      <form onSubmit={handleSubmit}>
        <div style={{ marginBottom: "15px" }}>
          <label htmlFor="zhmdff-confirm-password" style={{ display: "block", marginBottom: "5px", fontSize: "14px", fontWeight: "bold" }}>
            Password
          </label>
          <input
            id="zhmdff-confirm-password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            style={{ width: "100%", padding: "8px", border: "1px solid #ccc", borderRadius: "4px", boxSizing: "border-box" }}
            placeholder="Enter your local password"
          />
        </div>

        {error && (
          <div style={{ color: "#d93025", fontSize: "14px", marginBottom: "15px" }}>
            {error}
          </div>
        )}

        <div style={{ display: "flex", gap: "10px" }}>
          <button
            type="submit"
            disabled={isLoading}
            style={{
              flex: 1,
              padding: "10px",
              backgroundColor: "#1a73e8",
              color: "white",
              border: "none",
              borderRadius: "4px",
              cursor: isLoading ? "not-allowed" : "pointer",
              fontWeight: "bold"
            }}
          >
            {isLoading ? "Linking..." : "Confirm & Link"}
          </button>
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              style={{
                padding: "10px",
                backgroundColor: "transparent",
                color: "#666",
                border: "1px solid #ccc",
                borderRadius: "4px",
                cursor: "pointer"
              }}
            >
              Cancel
            </button>
          )}
        </div>
      </form>
    </div>
  );
};
